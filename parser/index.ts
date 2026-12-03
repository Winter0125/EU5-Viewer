import fs from 'node:fs';
import path from 'node:path';
import {
  SUPPORTED_LANGUAGES,
  type DatasetManifest,
  type EntityRegistry,
  type SupportedLanguage,
} from '../shared/types.ts';
import { loadScriptValues, parseEntities } from './entities.ts';
import { parseAllEvents } from './events.ts';
import { DEFAULT_GAME_DIR, extractIcons } from './extract-icons.ts';
import {
  expandReferencedLocKeys,
  loadLanguageLocalization,
  pruneLocalization,
} from './localization.ts';
import { parseSituationsAndDisasters } from './situations_disasters.ts';

function ensureDir(dir: string): void {
  fs.mkdirSync(dir, { recursive: true });
}

function collectEntityLocKeys(entities: EntityRegistry, keys: Set<string>): void {
  const addIdVariants = (id: string) => {
    keys.add(id);
    keys.add(`${id}_desc`);
    keys.add(`${id}_name`);
  };

  for (const id of Object.keys(entities.laws)) addIdVariants(id);
  for (const id of Object.keys(entities.policies)) addIdVariants(id);
  for (const id of Object.keys(entities.government_reforms)) addIdVariants(id);
  for (const id of Object.keys(entities.estate_privileges)) addIdVariants(id);
  for (const sv of Object.values(entities.societal_values)) {
    addIdVariants(sv.id);
    addIdVariants(sv.leftId);
    addIdVariants(sv.rightId);
    keys.add(`${sv.leftId}_focus`);
    keys.add(`${sv.rightId}_focus`);
    keys.add(`${sv.leftId}_focus_desc`);
    keys.add(`${sv.rightId}_focus_desc`);
  }
  for (const id of Object.keys(entities.modifiers)) {
    addIdVariants(id);
    keys.add(`STATIC_MODIFIER_NAME_${id}`);
    keys.add(`STATIC_MODIFIER_DESC_${id}`);
  }
  for (const id of Object.keys(entities.buildings)) addIdVariants(id);
  for (const id of Object.keys(entities.advances)) addIdVariants(id);
  for (const id of Object.keys(entities.units)) addIdVariants(id);
  for (const id of Object.keys(entities.countries)) {
    keys.add(id);
    keys.add(`${id}_ADJ`);
    keys.add(`${id}_long`);
  }
  for (const id of Object.keys(entities.cultures)) addIdVariants(id);
  for (const id of Object.keys(entities.religions)) addIdVariants(id);
  for (const id of Object.keys(entities.ages)) addIdVariants(id);
  for (const id of Object.keys(entities.other)) addIdVariants(id);

  // Modifier types & concepts
  for (const id of Object.keys(entities.modifierTypes)) {
    keys.add(`MODIFIER_TYPE_NAME_${id}`);
    keys.add(`MODIFIER_TYPE_DESC_${id}`);
    keys.add(id);
  }

  // Common resource & estate keys used in summaries
  const extraCommonKeys = [
    'stability',
    'prestige',
    'legitimacy',
    'republican_tradition',
    'devotion',
    'horde_unity',
    'government_power',
    'gold',
    'manpower',
    'sailors',
    'diplomats',
    'army_tradition',
    'navy_tradition',
    'inflation',
    'war_exhaustion',
    'research_progress',
    'estate_satisfaction',
    'opinion',
    'nobles_estate',
    'clergy_estate',
    'burghers_estate',
    'peasants_estate',
    'crown_estate',
    'cossacks_estate',
    'dhimmi_estate',
    'tribes_estate',
    'fate_of_the_phoenix_key',
    'across_the_pillars_key',
  ];
  for (const k of extraCommonKeys) {
    keys.add(k);
    keys.add(`concept_${k}`);
  }
}

async function main(): Promise<void> {
  const startTime = Date.now();
  const gameDir = process.env.EU5_GAME_DIR || process.argv[2] || DEFAULT_GAME_DIR;
  if (!fs.existsSync(gameDir)) {
    console.error(`EU5 game directory not found: ${gameDir}`);
    process.exit(1);
  }

  const publicDir = path.resolve(process.cwd(), 'public');
  const dataDir = path.join(publicDir, 'data');
  const eventsDir = path.join(dataDir, 'events');
  const locDir = path.join(dataDir, 'loc');
  const iconsDir = path.join(publicDir, 'icons');

  ensureDir(eventsDir);
  ensureDir(locDir);

  console.log(`[1/5] Extracting lightweight UI icons from ${gameDir}...`);
  const iconManifest = extractIcons(gameDir, iconsDir);
  const totalIcons = Object.values(iconManifest).reduce((acc, m) => acc + Object.keys(m).length, 0);

  console.log('[2/5] Parsing script values and entity definitions...');
  const scriptValues = loadScriptValues(gameDir);
  console.log(`      Resolved ${Object.keys(scriptValues).length} numeric script values.`);
  const entities = parseEntities(gameDir, scriptValues, iconManifest);
  console.log(
    `      Parsed ${Object.keys(entities.laws).length} laws, ${Object.keys(entities.policies).length} policies, ` +
      `${Object.keys(entities.government_reforms).length} reforms, ${Object.keys(entities.estate_privileges).length} privileges, ` +
      `${Object.keys(entities.societal_values).length} societal values, ${Object.keys(entities.modifiers).length} modifiers.`
  );

  console.log('[3/5] Parsing EU5 events, situations, disasters, ASTs, and call graphs...');
  const { index, chunks, usedLocKeys } = parseAllEvents(gameDir, scriptValues, entities);
  console.log(`      Parsed ${index.length} events across ${chunks.size} chunks.`);

  const {
    situations,
    disasters,
    usedLocKeys: sdLocKeys,
  } = parseSituationsAndDisasters(gameDir, scriptValues, iconManifest, index);
  for (const k of sdLocKeys) usedLocKeys.add(k);
  console.log(`      Parsed ${situations.length} situations and ${disasters.length} disasters.`);

  // Write entities.json
  fs.writeFileSync(path.join(dataDir, 'entities.json'), JSON.stringify(entities));

  // Write events-index.json, situations.json, disasters.json
  fs.writeFileSync(path.join(dataDir, 'events-index.json'), JSON.stringify(index));
  fs.writeFileSync(path.join(dataDir, 'situations.json'), JSON.stringify(situations));
  fs.writeFileSync(path.join(dataDir, 'disasters.json'), JSON.stringify(disasters));

  // Write chunked event details
  for (const [chunkId, chunkMap] of chunks.entries()) {
    fs.writeFileSync(path.join(eventsDir, `${chunkId}.json`), JSON.stringify(chunkMap));
  }

  console.log('[4/5] Extracting multilingual localization bundles (11 languages)...');
  collectEntityLocKeys(entities, usedLocKeys);

  // Load English first to expand transitive references ($key$, [Show...Name('id')], [concept|e])
  const availableLangs: SupportedLanguage[] = [];
  const englishFull = loadLanguageLocalization(gameDir, 'english');
  const expandedKeys = expandReferencedLocKeys(usedLocKeys, englishFull);

  // Also expand with Korean in case Korean has language-specific keys
  const koreanFull = loadLanguageLocalization(gameDir, 'korean');
  const finalKeys = expandReferencedLocKeys(expandedKeys, koreanFull);
  console.log(`      Total pruned localization keys per language: ${finalKeys.size}`);

  for (const langMeta of SUPPORTED_LANGUAGES) {
    const langDir = path.join(gameDir, 'main_menu', 'localization', langMeta.code);
    if (!fs.existsSync(langDir)) continue;

    const fullMap =
      langMeta.code === 'english'
        ? englishFull
        : langMeta.code === 'korean'
          ? koreanFull
          : loadLanguageLocalization(gameDir, langMeta.code);

    const pruned = pruneLocalization(fullMap, finalKeys);
    fs.writeFileSync(path.join(locDir, `${langMeta.code}.json`), JSON.stringify(pruned));
    availableLangs.push(langMeta.code);
    const kb = (fs.statSync(path.join(locDir, `${langMeta.code}.json`)).size / 1024).toFixed(0);
    console.log(`      - ${langMeta.code}: ${Object.keys(pruned).length} keys (${kb} KB)`);
  }

  console.log('[5/5] Writing manifest.json...');
  const catCounts = new Map<string, number>();
  const dlcCounts = new Map<string, number>();
  let visibleCount = 0;
  let dheCount = 0;
  for (const ev of index) {
    catCounts.set(ev.category, (catCounts.get(ev.category) ?? 0) + 1);
    if (ev.dlc) dlcCounts.set(ev.dlc, (dlcCounts.get(ev.dlc) ?? 0) + 1);
    if (!ev.hidden) visibleCount++;
    if (ev.isDhe) dheCount++;
  }

  const DLC_DISPLAY: Record<string, { nameKey: string; label: string }> = {
    d008_fate_of_the_phoenix: { nameKey: 'fate_of_the_phoenix_key', label: 'Fate of the Phoenix' },
    d009_across_the_pillars: { nameKey: 'across_the_pillars_key', label: 'Across the Pillars' },
  };

  const dlcs = Array.from(dlcCounts.entries())
    .map(([id, eventCount]) => {
      const known = DLC_DISPLAY[id];
      const fallbackLabel = id
        .replace(/^d\d+_/, '')
        .replace(/_/g, ' ')
        .replace(/\b\w/g, (c) => c.toUpperCase());
      return {
        id,
        nameKey: known?.nameKey ?? `${id}_key`,
        label: known?.label ?? fallbackLabel,
        eventCount,
      };
    })
    .sort((a, b) => a.id.localeCompare(b.id));

  const manifest: DatasetManifest = {
    generatedAt: new Date().toISOString(),
    eventCount: index.length,
    visibleEventCount: visibleCount,
    dheCount,
    situationCount: situations.length,
    disasterCount: disasters.length,
    languages: availableLangs,
    dlcs,
    categories: Array.from(catCounts.entries())
      .map(([id, count]) => ({ id, count }))
      .sort((a, b) => b.count - a.count),
    chunks: Array.from(chunks.keys()).sort(),
    stats: {
      laws: Object.keys(entities.laws).length,
      policies: Object.keys(entities.policies).length,
      government_reforms: Object.keys(entities.government_reforms).length,
      estate_privileges: Object.keys(entities.estate_privileges).length,
      societal_values: Object.keys(entities.societal_values).length,
      modifiers: Object.keys(entities.modifiers).length,
      icons: totalIcons,
    },
  };

  fs.writeFileSync(path.join(dataDir, 'manifest.json'), JSON.stringify(manifest, null, 2));

  const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
  console.log(`Done in ${elapsed}s! Dataset written to ${dataDir}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
