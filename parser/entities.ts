import fs from 'node:fs';
import path from 'node:path';
import type {
  EntityRegistry,
  EstatePrivilegeEntity,
  GovernmentReformEntity,
  LawEntity,
  ModifierEntry,
  ModifierTypeDef,
  PolicyEntity,
  SimpleEntity,
  SocietalValueEntity,
  StaticModifierEntity,
} from '../shared/types.ts';
import type { IconManifest } from './extract-icons.ts';
import { getBlock, getString, isBlock, parseJomini, type JominiBlock } from './jomini.ts';

export interface DlcRootInfo {
  dlcId: string; // normalized lowercase e.g. 'd008_fate_of_the_phoenix', 'd009_across_the_pillars'
  folderName: string;
  fullPath: string;
}

export function getDlcRoots(gameDir: string): DlcRootInfo[] {
  const dlcDir = path.join(gameDir, 'dlc');
  if (!fs.existsSync(dlcDir)) return [];
  return fs
    .readdirSync(dlcDir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && d.name.toLowerCase() !== 'd000_shared')
    .map((d) => ({
      dlcId: d.name.toLowerCase(),
      folderName: d.name,
      fullPath: path.join(dlcDir, d.name),
    }))
    .sort((a, b) => a.folderName.localeCompare(b.folderName));
}

export function findPositiveHasDlc(block: JominiBlock | undefined): string | undefined {
  if (!block) return undefined;
  for (const e of block.entries) {
    if (!e.key) continue;
    const keyUpper = e.key.toUpperCase();
    // Skip negated blocks so `NOT = { has_dlc = ... }` is NOT tagged as requiring the DLC
    if (keyUpper === 'NOT' || keyUpper === 'NOR' || keyUpper === 'NAND') continue;
    if (e.key === 'has_dlc' && typeof e.value === 'string') {
      return e.value.toLowerCase();
    }
    if (isBlock(e.value)) {
      const found = findPositiveHasDlc(e.value);
      if (found) return found;
    }
  }
  return undefined;
}

function collectTxtFilesWithDlc(
  gameDir: string,
  subPaths: string[]
): Array<{ file: string; dlc?: string }> {
  const out: Array<{ file: string; dlc?: string }> = [];
  for (const sub of subPaths) {
    for (const file of collectTxtFiles(path.join(gameDir, sub))) {
      out.push({ file });
    }
  }
  for (const dlcRoot of getDlcRoots(gameDir)) {
    for (const sub of subPaths) {
      for (const file of collectTxtFiles(path.join(dlcRoot.fullPath, sub))) {
        out.push({ file, dlc: dlcRoot.dlcId });
      }
    }
  }
  return out;
}

function collectTxtFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const results: string[] = [];
  const walk = (d: string) => {
    for (const entry of fs.readdirSync(d, { withFileTypes: true })) {
      const full = path.join(d, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith('.txt')) results.push(full);
    }
  };
  walk(dir);
  results.sort();
  return results;
}

export type ScriptValueMap = Record<string, number>;

/**
 * Resolves constant numeric script values (e.g. societal_value_move_to_left = -10,
 * stability_mild_bonus = 5, small_permanent_target_satisfaction = 0.05) and @vars.
 */
export function loadScriptValues(gameDir: string): ScriptValueMap {
  const rawExprs: Record<string, string> = {};
  const numeric: ScriptValueMap = {};

  const files = collectTxtFilesWithDlc(gameDir, [
    path.join('main_menu', 'common', 'script_values'),
    path.join('in_game', 'common', 'script_values'),
  ]);

  for (const { file } of files) {
      const src = fs.readFileSync(file, 'utf-8');
      const root = parseJomini(src);
      const localVars: Record<string, number> = {};

      for (const entry of root.entries) {
        if (!entry.key) continue;
        if (typeof entry.value === 'string') {
          const num = Number(entry.value);
          if (entry.key.startsWith('@')) {
            if (!Number.isNaN(num)) localVars[entry.key] = num;
          } else if (!Number.isNaN(num)) {
            numeric[entry.key] = num;
          } else if (entry.value.startsWith('@') && entry.value in localVars) {
            numeric[entry.key] = localVars[entry.value];
          } else {
            rawExprs[entry.key] = entry.value;
          }
        } else if (isBlock(entry.value)) {
          // Simple block with just `value = N`
          const v = getString(entry.value, 'value');
          if (v !== undefined) {
            const num = Number(v);
            if (!Number.isNaN(num)) {
              numeric[entry.key] = num;
            } else if (v.startsWith('@') && v in localVars) {
              numeric[entry.key] = localVars[v];
            } else {
              rawExprs[entry.key] = v;
            }
          }
        }
      }
    }

  // Multi-pass alias resolution (e.g. a = b where b = -10)
  for (let pass = 0; pass < 4; pass++) {
    let changed = false;
    for (const [k, ref] of Object.entries(rawExprs)) {
      if (k in numeric) continue;
      if (ref in numeric) {
        numeric[k] = numeric[ref];
        changed = true;
      } else if (ref.startsWith('-') && ref.slice(1) in numeric) {
        numeric[k] = -numeric[ref.slice(1)];
        changed = true;
      }
    }
    if (!changed) break;
  }

  return numeric;
}

export function resolveNumericValue(raw: string, scriptValues: ScriptValueMap): number | null {
  const direct = Number(raw);
  if (!Number.isNaN(direct)) return direct;
  if (raw in scriptValues) return scriptValues[raw];
  if (raw.startsWith('-') && raw.slice(1) in scriptValues) {
    return -scriptValues[raw.slice(1)];
  }
  return null;
}

const NON_MODIFIER_KEYS = new Set([
  'potential',
  'allow',
  'locked',
  'game_data',
  'scale',
  'years',
  'months',
  'days',
  'estate',
  'estate_preferences',
  'on_activate',
  'on_deactivate',
  'on_fully_activated',
  'ai_will_do',
  'can_keep',
  'age',
  'government',
  'unique',
  'major',
  'icon',
  'societal_values',
  'law_category',
  'law_gov_group',
  'custom_tags',
  'tags',
  'color',
  'country_modifier',
  'location_modifier',
  'province_modifier',
  'character_modifier',
  'religion_modifier',
  'opinion_importance_multiplier',
]);

function extractModifiersFromBlock(
  block: JominiBlock | undefined,
  scriptValues: ScriptValueMap
): ModifierEntry[] {
  if (!block) return [];
  const mods: ModifierEntry[] = [];
  for (const e of block.entries) {
    if (!e.key || isBlock(e.value)) continue;
    if (NON_MODIFIER_KEYS.has(e.key)) continue;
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

const LAW_META_KEYS = new Set([
  'law_category',
  'law_gov_group',
  'potential',
  'allow',
  'locked',
  'unique',
  'requires_vote',
  'type',
  'custom_tags',
  'icon',
  'color',
  'ai_will_do',
  'on_activate',
  'on_deactivate',
]);

export function parseEntities(
  gameDir: string,
  scriptValues: ScriptValueMap,
  iconManifest: IconManifest
): EntityRegistry {
  const registry: EntityRegistry = {
    laws: {},
    policies: {},
    government_reforms: {},
    estate_privileges: {},
    societal_values: {},
    modifiers: {},
    buildings: {},
    advances: {},
    units: {},
    countries: {},
    cultures: {},
    religions: {},
    ages: {},
    other: {},
    modifierTypes: {},
    resourceIcons: iconManifest.resources ?? {},
  };

  // 1. Modifier type definitions
  for (const { file } of collectTxtFilesWithDlc(gameDir, [
    path.join('main_menu', 'common', 'modifier_type_definitions'),
  ])) {
    const root = parseJomini(fs.readFileSync(file, 'utf-8'));
    for (const e of root.entries) {
      if (!e.key || !isBlock(e.value)) continue;
      const color = getString(e.value, 'color');
      const percent = getString(e.value, 'percent') === 'yes';
      const boolean = getString(e.value, 'boolean') === 'yes';
      const decStr = getString(e.value, 'decimals');
      const def: ModifierTypeDef = {
        id: e.key,
        percent: percent || undefined,
        boolean: boolean || undefined,
        color: color === 'good' || color === 'bad' || color === 'neutral' ? color : undefined,
        decimals: decStr !== undefined && !Number.isNaN(Number(decStr)) ? Number(decStr) : undefined,
      };
      registry.modifierTypes[e.key] = def;
    }
  }

  // 2. Societal values
  const svIcons = iconManifest.societal_values ?? {};
  for (const { file } of collectTxtFilesWithDlc(gameDir, [
    path.join('in_game', 'common', 'societal_values'),
  ])) {
    const root = parseJomini(fs.readFileSync(file, 'utf-8'));
    for (const e of root.entries) {
      if (!e.key || !isBlock(e.value)) continue;
      const parts = e.key.split('_vs_');
      const leftId = parts[0] || `${e.key}_left`;
      const rightId = parts[1] || `${e.key}_right`;

      const entity: SocietalValueEntity = {
        id: e.key,
        kind: 'societal_value',
        leftId,
        rightId,
        leftIcon: svIcons[`${e.key.toLowerCase()}_left`] ?? svIcons[leftId.toLowerCase()],
        rightIcon: svIcons[`${e.key.toLowerCase()}_right`] ?? svIcons[rightId.toLowerCase()],
        leftModifiers: extractModifiersFromBlock(getBlock(e.value, 'left_modifier'), scriptValues),
        rightModifiers: extractModifiersFromBlock(getBlock(e.value, 'right_modifier'), scriptValues),
      };
      registry.societal_values[e.key] = entity;
    }
  }

  // 3. Laws & nested policies
  const lawIcons = iconManifest.laws ?? {};
  for (const { file, dlc: fileDlc } of collectTxtFilesWithDlc(gameDir, [
    path.join('in_game', 'common', 'laws'),
  ])) {
    const root = parseJomini(fs.readFileSync(file, 'utf-8'));
    for (const e of root.entries) {
      if (!e.key || !isBlock(e.value) || e.key.startsWith('@')) continue;
      const lawId = e.key;
      const lawDlc =
        fileDlc ??
        findPositiveHasDlc(getBlock(e.value, 'potential')) ??
        findPositiveHasDlc(getBlock(e.value, 'allow'));
      const existingLaw = registry.laws[lawId];
      const policyIds: string[] = existingLaw ? [...existingLaw.policies] : [];

      for (const child of e.value.entries) {
        if (!child.key || !isBlock(child.value)) continue;
        if (LAW_META_KEYS.has(child.key)) continue;

        const policyId = child.key;
        if (!policyIds.includes(policyId)) policyIds.push(policyId);
        const modBlock =
          getBlock(child.value, 'country_modifier') ??
          getBlock(child.value, 'location_modifier') ??
          getBlock(child.value, 'international_organization_modifier');

        const policyDlc =
          fileDlc ??
          findPositiveHasDlc(getBlock(child.value, 'potential')) ??
          findPositiveHasDlc(getBlock(child.value, 'allow')) ??
          lawDlc;

        const policy: PolicyEntity = {
          id: policyId,
          kind: 'policy',
          lawId,
          unique: getString(child.value, 'unique') === 'yes' || undefined,
          dlc: policyDlc,
          modifiers: extractModifiersFromBlock(modBlock, scriptValues),
        };
        registry.policies[policyId] = policy;
      }

      const law: LawEntity = {
        id: lawId,
        kind: 'law',
        category: getString(e.value, 'law_category') ?? existingLaw?.category,
        govGroup: getString(e.value, 'law_gov_group') ?? existingLaw?.govGroup,
        icon: lawIcons[lawId.toLowerCase()] ?? existingLaw?.icon,
        dlc: lawDlc ?? existingLaw?.dlc,
        policies: policyIds,
      };
      registry.laws[lawId] = law;
    }
  }

  // 4. Government reforms
  const reformIcons = iconManifest.government_reforms ?? {};
  for (const { file, dlc: fileDlc } of collectTxtFilesWithDlc(gameDir, [
    path.join('in_game', 'common', 'government_reforms'),
  ])) {
    const root = parseJomini(fs.readFileSync(file, 'utf-8'));
    for (const e of root.entries) {
      if (!e.key || !isBlock(e.value) || e.key.startsWith('@')) continue;
      const modBlock =
        getBlock(e.value, 'country_modifier') ?? getBlock(e.value, 'location_modifier');
      const reformDlc =
        fileDlc ??
        findPositiveHasDlc(getBlock(e.value, 'potential')) ??
        findPositiveHasDlc(getBlock(e.value, 'allow'));
      const reform: GovernmentReformEntity = {
        id: e.key,
        kind: 'government_reform',
        age: getString(e.value, 'age'),
        government: getString(e.value, 'government'),
        unique: getString(e.value, 'unique') === 'yes' || undefined,
        icon: reformIcons[e.key.toLowerCase()] ?? lawIcons[e.key.toLowerCase()],
        dlc: reformDlc,
        modifiers: extractModifiersFromBlock(modBlock, scriptValues),
      };
      registry.government_reforms[e.key] = reform;
    }
  }

  // 5. Estate privileges
  const privIcons = iconManifest.privileges ?? {};
  for (const { file, dlc: fileDlc } of collectTxtFilesWithDlc(gameDir, [
    path.join('in_game', 'common', 'estate_privileges'),
  ])) {
    const root = parseJomini(fs.readFileSync(file, 'utf-8'));
    for (const e of root.entries) {
      if (!e.key || !isBlock(e.value) || e.key.startsWith('@')) continue;
      const modBlock =
        getBlock(e.value, 'country_modifier') ?? getBlock(e.value, 'location_modifier');
      const privDlc =
        fileDlc ??
        findPositiveHasDlc(getBlock(e.value, 'potential')) ??
        findPositiveHasDlc(getBlock(e.value, 'allow'));
      const priv: EstatePrivilegeEntity = {
        id: e.key,
        kind: 'estate_privilege',
        estate: getString(e.value, 'estate'),
        icon: privIcons[e.key.toLowerCase()],
        dlc: privDlc,
        modifiers: extractModifiersFromBlock(modBlock, scriptValues),
      };
      registry.estate_privileges[e.key] = priv;
    }
  }

  // 6. Static / auto / bias modifiers
  const modIcons = iconManifest.modifiers ?? {};
  for (const { file, dlc: fileDlc } of collectTxtFilesWithDlc(gameDir, [
    path.join('main_menu', 'common', 'static_modifiers'),
    path.join('in_game', 'common', 'auto_modifiers'),
    path.join('in_game', 'common', 'biases'),
  ])) {
    const root = parseJomini(fs.readFileSync(file, 'utf-8'));
    for (const e of root.entries) {
      if (!e.key || !isBlock(e.value) || e.key.startsWith('@')) continue;
      const mods = extractModifiersFromBlock(e.value, scriptValues);
      // Handle biases with `value = -50` & `yearly_decay = 2`
      const biasVal = getString(e.value, 'value');
      if (biasVal !== undefined && mods.length === 0) {
        const num = resolveNumericValue(biasVal, scriptValues);
        mods.push({ key: 'opinion', value: num ?? biasVal, rawValue: biasVal });
        const decay = getString(e.value, 'yearly_decay');
        if (decay) {
          const dNum = resolveNumericValue(decay, scriptValues);
          mods.push({ key: 'yearly_decay', value: dNum ?? decay, rawValue: decay });
        }
      }
      const entity: StaticModifierEntity = {
        id: e.key,
        kind: 'modifier',
        icon: modIcons[e.key.toLowerCase()],
        dlc: fileDlc,
        modifiers: mods,
      };
      registry.modifiers[e.key] = entity;
    }
  }

  // 7. Simple entity tables (buildings, advances, units, cultures, religions, ages, etc.)
  const parseSimpleDir = (
    relDir: string,
    kind: SimpleEntity['kind'],
    target: Record<string, SimpleEntity>,
    iconsMap?: Record<string, string>
  ) => {
    for (const { file, dlc: fileDlc } of collectTxtFilesWithDlc(gameDir, [relDir])) {
      const root = parseJomini(fs.readFileSync(file, 'utf-8'));
      for (const e of root.entries) {
        if (!e.key || !isBlock(e.value) || e.key.startsWith('@')) continue;
        const modBlock =
          getBlock(e.value, 'country_modifier') ??
          getBlock(e.value, 'modifier') ??
          getBlock(e.value, 'location_modifier');
        const mods = extractModifiersFromBlock(modBlock, scriptValues);
        const itemDlc =
          fileDlc ??
          findPositiveHasDlc(getBlock(e.value, 'potential')) ??
          findPositiveHasDlc(getBlock(e.value, 'allow'));
        const item: SimpleEntity = {
          id: e.key,
          kind,
          icon: iconsMap?.[e.key.toLowerCase()],
          dlc: itemDlc,
          modifiers: mods.length > 0 ? mods : undefined,
        };
        target[e.key] = item;
      }
    }
  };

  parseSimpleDir(path.join('in_game', 'common', 'building_types'), 'building', registry.buildings);
  parseSimpleDir(path.join('in_game', 'common', 'advances'), 'advance', registry.advances);
  parseSimpleDir(path.join('in_game', 'common', 'unit_types'), 'unit', registry.units);
  parseSimpleDir(path.join('in_game', 'common', 'cultures'), 'culture', registry.cultures);
  parseSimpleDir(path.join('in_game', 'common', 'religions'), 'religion', registry.religions);
  parseSimpleDir(path.join('in_game', 'common', 'age'), 'age', registry.ages, iconManifest.age);
  parseSimpleDir(path.join('in_game', 'common', 'parliament_issues'), 'parliament_issue', registry.other);
  parseSimpleDir(path.join('in_game', 'common', 'cabinet_actions'), 'cabinet_action', registry.other);
  parseSimpleDir(path.join('in_game', 'common', 'religious_aspects'), 'religious_aspect', registry.other);
  parseSimpleDir(path.join('in_game', 'common', 'heir_selections'), 'heir_selection', registry.other);

  // Countries from setup/countries
  const countriesDir = path.join(gameDir, 'in_game', 'setup', 'countries');
  for (const file of collectTxtFiles(countriesDir)) {
    const root = parseJomini(fs.readFileSync(file, 'utf-8'));
    for (const e of root.entries) {
      if (!e.key || !isBlock(e.value) || e.key.startsWith('@')) continue;
      registry.countries[e.key] = { id: e.key, kind: 'country' };
    }
  }

  return registry;
}
