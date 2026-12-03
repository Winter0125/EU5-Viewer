import fs from 'node:fs';
import path from 'node:path';
import type {
  DisasterEntry,
  EventIndexItem,
  ModifierEntry,
  SituationEntry,
  SituationOutcome,
} from '../shared/types.ts';
import {
  findPositiveHasDlc,
  getDlcRoots,
  resolveNumericValue,
  type ScriptValueMap,
} from './entities.ts';
import { parseLogicBlock } from './events.ts';
import type { IconManifest } from './extract-icons.ts';
import {
  getBlock,
  getEntries,
  getString,
  isBlock,
  parseJomini,
  type JominiBlock,
} from './jomini.ts';

function collectFilesWithDlc(
  gameDir: string,
  subDir: string
): Array<{ fullPath: string; relPath: string; dlc?: string }> {
  const out: Array<{ fullPath: string; relPath: string; dlc?: string }> = [];

  const scan = (dir: string, prefix: string, dlc?: string) => {
    if (!fs.existsSync(dir)) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (!entry.isFile() || !entry.name.endsWith('.txt')) continue;
      if (entry.name.toLowerCase() === 'readme.txt') continue;
      out.push({
        fullPath: path.join(dir, entry.name),
        relPath: `${prefix}${entry.name}`,
        dlc,
      });
    }
  };

  scan(path.join(gameDir, subDir), '');
  for (const dlcRoot of getDlcRoots(gameDir)) {
    scan(path.join(dlcRoot.fullPath, subDir), `dlc/${dlcRoot.folderName}/`, dlcRoot.dlcId);
  }
  out.sort((a, b) => a.relPath.localeCompare(b.relPath));
  return out;
}

function extractTriggeredEventIds(block: JominiBlock | undefined, out: Set<string>): void {
  if (!block) return;
  for (const e of block.entries) {
    if (!e.key) continue;
    if (
      e.key === 'trigger_event_silently' ||
      e.key === 'trigger_event_non_silently' ||
      e.key === 'trigger_event'
    ) {
      if (typeof e.value === 'string' && e.value.includes('.')) {
        out.add(e.value);
      } else if (isBlock(e.value)) {
        const id = getString(e.value, 'id');
        if (id && id.includes('.')) out.add(id);
      }
    } else if (isBlock(e.value)) {
      extractTriggeredEventIds(e.value, out);
    }
  }
}

function extractSimpleModifiers(
  block: JominiBlock | undefined,
  scriptValues: ScriptValueMap
): ModifierEntry[] {
  if (!block) return [];
  const mods: ModifierEntry[] = [];
  for (const e of block.entries) {
    if (!e.key || isBlock(e.value)) continue;
    if (e.key.startsWith('@')) continue;
    const num = resolveNumericValue(e.value, scriptValues);
    mods.push({
      key: e.key,
      value: num !== null ? num : e.value,
      rawValue: e.value,
    });
  }
  return mods;
}

export interface ParsedSituationsDisastersOutput {
  situations: SituationEntry[];
  disasters: DisasterEntry[];
  usedLocKeys: Set<string>;
}

export function parseSituationsAndDisasters(
  gameDir: string,
  scriptValues: ScriptValueMap,
  iconManifest: IconManifest,
  eventsIndex: EventIndexItem[]
): ParsedSituationsDisastersOutput {
  const usedLocKeys = new Set<string>();
  const validEventIds = new Set(eventsIndex.map((e) => e.id));

  // Pre-index events by namespace and sourceFile stem to link associated situation/disaster events
  const eventsByNamespace = new Map<string, string[]>();
  for (const ev of eventsIndex) {
    const list = eventsByNamespace.get(ev.namespace) ?? [];
    list.push(ev.id);
    eventsByNamespace.set(ev.namespace, list);
  }

  // 1. Parse Situations
  const sitIcons = iconManifest.situations ?? {};
  const sitMap = new Map<string, SituationEntry>();

  for (const file of collectFilesWithDlc(gameDir, path.join('in_game', 'common', 'situations'))) {
    const src = fs.readFileSync(file.fullPath, 'utf-8');
    const root = parseJomini(src);

    for (const top of root.entries) {
      if (!top.key || !isBlock(top.value) || top.key.startsWith('@')) continue;
      const id = top.key;
      const blk = top.value;

      usedLocKeys.add(id);
      usedLocKeys.add(`${id}_desc`);

      const canStartBlk = getBlock(blk, 'can_start');
      const canEndBlk = getBlock(blk, 'can_end');
      const dlc = file.dlc ?? findPositiveHasDlc(canStartBlk);

      const tags = new Set<string>();
      const cultures = new Set<string>();
      const religions = new Set<string>();
      const ages = new Set<string>();

      const canStart = canStartBlk
        ? parseLogicBlock(canStartBlk, { tags, cultures, religions, ages, locKeys: usedLocKeys })
        : null;
      const canEnd = canEndBlk
        ? parseLogicBlock(canEndBlk, { tags, cultures, religions, ages, locKeys: usedLocKeys })
        : null;

      const startSet = new Set<string>();
      const monthlySet = new Set<string>();
      const endSet = new Set<string>();
      extractTriggeredEventIds(getBlock(blk, 'on_start'), startSet);
      extractTriggeredEventIds(getBlock(blk, 'on_monthly'), monthlySet);
      extractTriggeredEventIds(getBlock(blk, 'on_ended') ?? getBlock(blk, 'on_end'), endSet);

      const outcomes: SituationOutcome[] = [];
      for (const outEntry of getEntries(blk, 'outcome')) {
        if (!isBlock(outEntry.value)) continue;
        const nameKey = getString(outEntry.value, 'name') ?? `${id}_outcome`;
        const descKey = getString(outEntry.value, 'desc');
        usedLocKeys.add(nameKey);
        if (descKey) usedLocKeys.add(descKey);

        const trigBlk = getBlock(outEntry.value, 'trigger');
        const trigAst = trigBlk
          ? parseLogicBlock(trigBlk, { tags, cultures, religions, ages, locKeys: usedLocKeys })
          : null;

        const outEvents = new Set<string>();
        extractTriggeredEventIds(getBlock(outEntry.value, 'immediate'), outEvents);
        extractTriggeredEventIds(getBlock(outEntry.value, 'effect'), outEvents);
        for (const evId of outEvents) endSet.add(evId);

        outcomes.push({
          nameKey,
          descKey,
          trigger: trigAst,
          triggeredEvents: Array.from(outEvents).filter((e) => validEventIds.has(e)),
        });
      }

      // Combine all directly triggered events + matching namespace events
      const relatedSet = new Set<string>();
      for (const s of [startSet, monthlySet, endSet]) {
        for (const evId of s) {
          if (validEventIds.has(evId)) relatedSet.add(evId);
        }
      }
      for (const evId of eventsByNamespace.get(id) ?? []) {
        relatedSet.add(evId);
      }

      const rawChance = getString(blk, 'monthly_spawn_chance');
      const chanceNum = rawChance ? resolveNumericValue(rawChance, scriptValues) : null;

      sitMap.set(id, {
        id,
        sourceFile: file.relPath,
        dlc,
        icon: sitIcons[id.toLowerCase()],
        monthlySpawnChance: rawChance,
        monthlySpawnChanceNum: chanceNum,
        tags: Array.from(tags),
        ages: Array.from(ages),
        canStart,
        canEnd,
        outcomes,
        startEvents: Array.from(startSet).filter((e) => validEventIds.has(e)),
        monthlyEvents: Array.from(monthlySet).filter((e) => validEventIds.has(e)),
        endEvents: Array.from(endSet).filter((e) => validEventIds.has(e)),
        relatedEvents: Array.from(relatedSet),
        rawScript: src.slice(top.start, top.end).trim(),
      });
    }
  }

  // 2. Parse Disasters
  const disIcons = iconManifest.disasters ?? {};
  const disMap = new Map<string, DisasterEntry>();

  for (const file of collectFilesWithDlc(gameDir, path.join('in_game', 'common', 'disasters'))) {
    const src = fs.readFileSync(file.fullPath, 'utf-8');
    const root = parseJomini(src);

    for (const top of root.entries) {
      if (!top.key || !isBlock(top.value) || top.key.startsWith('@')) continue;
      const id = top.key;
      const blk = top.value;

      usedLocKeys.add(id);
      usedLocKeys.add(`${id}_desc`);

      const canStartBlk = getBlock(blk, 'can_start');
      const canEndBlk = getBlock(blk, 'can_end');
      const dlc = file.dlc ?? findPositiveHasDlc(canStartBlk);

      const tags = new Set<string>();
      const cultures = new Set<string>();
      const religions = new Set<string>();
      const ages = new Set<string>();

      const canStart = canStartBlk
        ? parseLogicBlock(canStartBlk, { tags, cultures, religions, ages, locKeys: usedLocKeys })
        : null;
      const canEnd = canEndBlk
        ? parseLogicBlock(canEndBlk, { tags, cultures, religions, ages, locKeys: usedLocKeys })
        : null;

      const modifiers = extractSimpleModifiers(getBlock(blk, 'modifier'), scriptValues);

      const startSet = new Set<string>();
      const monthlySet = new Set<string>();
      const endSet = new Set<string>();
      extractTriggeredEventIds(getBlock(blk, 'on_start'), startSet);
      extractTriggeredEventIds(getBlock(blk, 'on_monthly'), monthlySet);
      extractTriggeredEventIds(getBlock(blk, 'on_end') ?? getBlock(blk, 'on_ended'), endSet);

      const relatedSet = new Set<string>();
      for (const s of [startSet, monthlySet, endSet]) {
        for (const evId of s) {
          if (validEventIds.has(evId)) relatedSet.add(evId);
        }
      }
      for (const evId of eventsByNamespace.get(id) ?? []) {
        relatedSet.add(evId);
      }

      const rawChance = getString(blk, 'monthly_spawn_chance');
      const chanceNum = rawChance ? resolveNumericValue(rawChance, scriptValues) : null;

      disMap.set(id, {
        id,
        sourceFile: file.relPath,
        dlc,
        icon: disIcons[id.toLowerCase()],
        monthlySpawnChance: rawChance,
        monthlySpawnChanceNum: chanceNum,
        tags: Array.from(tags),
        ages: Array.from(ages),
        canStart,
        canEnd,
        modifiers,
        startEvents: Array.from(startSet).filter((e) => validEventIds.has(e)),
        monthlyEvents: Array.from(monthlySet).filter((e) => validEventIds.has(e)),
        endEvents: Array.from(endSet).filter((e) => validEventIds.has(e)),
        relatedEvents: Array.from(relatedSet),
        rawScript: src.slice(top.start, top.end).trim(),
      });
    }
  }

  return {
    situations: Array.from(sitMap.values()),
    disasters: Array.from(disMap.values()),
    usedLocKeys,
  };
}
