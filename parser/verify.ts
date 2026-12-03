import fs from 'node:fs';
import path from 'node:path';
import type {
  DisasterEntry,
  EntityRegistry,
  EventDetail,
  EventIndexItem,
  LocalizationMap,
  SituationEntry,
} from '../shared/types.ts';
import { buildEventFlowGraph } from '../src/components/flowchart/buildEventGraph.ts';
import { getUiStrings } from '../src/lib/i18nUi.ts';
import { formatLocPlain, getEntityName, type LocContext } from '../src/lib/locFormatter.ts';
import { DEFAULT_FILTER, filterAndSortEvents, prepareEventRows } from '../src/lib/searchEngine.ts';

const entities = JSON.parse(fs.readFileSync('public/data/entities.json', 'utf8')) as EntityRegistry;
const index = JSON.parse(fs.readFileSync('public/data/events-index.json', 'utf8')) as EventIndexItem[];
const ko = JSON.parse(fs.readFileSync('public/data/loc/korean.json', 'utf8')) as LocalizationMap;
const en = JSON.parse(fs.readFileSync('public/data/loc/english.json', 'utf8')) as LocalizationMap;

const ctx: LocContext = { lang: 'korean', primary: ko, fallback: en, entities };
const ui = getUiStrings('korean');

// 1. Verify Korean rich loc formatting on flavor_kor.1 & flavor_kor.17
const k1Title = formatLocPlain(ctx, 'flavor_kor.1.title', true);
const k1Desc = formatLocPlain(ctx, 'flavor_kor.1.desc', true);
const k17Title = formatLocPlain(ctx, 'flavor_kor.17.title', true);
console.log('[1] Localization resolution:');
console.log('  flavor_kor.1.title =', k1Title);
console.log('  flavor_kor.1.desc  =', k1Desc.slice(0, 120));
console.log('  flavor_kor.17.title =', k17Title);

if (k1Desc.includes('[GetCountry') || k1Desc.includes('[ShowGovernmentReformName')) {
  throw new Error('Unresolved bracket token in flavor_kor.1.desc!');
}
if (k17Title.includes('$')) {
  throw new Error('Unresolved $key$ reference in flavor_kor.17.title!');
}

// 2. Verify search engine: chosung, unlock filter, societal value filter, stat filter
const rows = prepareEventRows(index, ctx);
const resChosung = filterAndSortEvents(rows, { ...DEFAULT_FILTER, query: 'ㅅㅅ' });
const resSamsa = filterAndSortEvents(rows, {
  ...DEFAULT_FILTER,
  unlockKind: 'government_reform',
  unlockQuery: '삼사',
});
const resSv = filterAndSortEvents(rows, {
  ...DEFAULT_FILTER,
  societalValueId: 'centralization_vs_decentralization',
  societalDirection: 'left',
  societalMinAmount: 10,
});
const resKor = filterAndSortEvents(rows, { ...DEFAULT_FILTER, tag: 'KOR', onlyDhe: true });
const resStab = filterAndSortEvents(rows, {
  ...DEFAULT_FILTER,
  statKey: 'stability',
  statDirection: 'positive',
});

console.log('[2] Search & detailed filter tests:');
console.log(
  '  Chosung "ㅅㅅ":',
  resChosung.length,
  'top:',
  resChosung.slice(0, 3).map((r) => `${r.item.id}:${r.title}`)
);
console.log(
  '  Unlock government_reform + "삼사":',
  resSamsa.length,
  resSamsa.map((r) => `${r.item.id}:${r.title}`)
);
console.log('  Societal Centralization >=10:', resSv.length);
console.log('  KOR DHE events:', resKor.length);
console.log('  Stability positive events:', resStab.length);

if (resSamsa.length === 0) throw new Error('Expected unlock filter for 삼사 to match flavor_kor.17!');
if (resSv.length === 0) throw new Error('Expected societal filter to return matches!');

// 3. Verify Flowchart Graph Builder (Clean vs Internal mode)
const chunk = JSON.parse(fs.readFileSync('public/data/events/dhe-f-k.json', 'utf8')) as Record<
  string,
  EventDetail
>;
const ev1 = chunk['flavor_kor.1'];
const gClean = buildEventFlowGraph(ev1, ctx, ui, {
  showInternal: false,
  direction: 'LR',
  onNavigateEvent: () => {},
});
const gInternal = buildEventFlowGraph(ev1, ctx, ui, {
  showInternal: true,
  direction: 'LR',
  onNavigateEvent: () => {},
});
const coreClean = gClean.nodes.find((n) => n.id === 'event_core')!.data as {
  immediateLines: unknown[];
};
const coreInternal = gInternal.nodes.find((n) => n.id === 'event_core')!.data as {
  immediateLines: unknown[];
};
console.log('[3] Flowchart flavor_kor.1:');
console.log('  Clean nodes/edges:', gClean.nodes.length, '/', gClean.edges.length);
console.log('  Internal nodes/edges:', gInternal.nodes.length, '/', gInternal.edges.length);
console.log(
  '  Immediate lines Clean vs Internal:',
  coreClean.immediateLines.length,
  'vs',
  coreInternal.immediateLines.length
);

// Also test flavor_kor.17 (with government reform unlock)
const ev17 = chunk['flavor_kor.17'];
const g17 = buildEventFlowGraph(ev17, ctx, ui, {
  showInternal: false,
  direction: 'LR',
  onNavigateEvent: () => {},
});
console.log('  flavor_kor.17 flowchart nodes/edges:', g17.nodes.length, '/', g17.edges.length);

// 4. Verify ZERO broken icon paths across all entities
let iconCount = 0;
let missingIcons = 0;
const checkIcon = (p?: string) => {
  if (!p) return;
  iconCount++;
  if (!fs.existsSync(path.join('public', p))) missingIcons++;
};
Object.values(entities.laws).forEach((x) => checkIcon(x.icon));
Object.values(entities.government_reforms).forEach((x) => checkIcon(x.icon));
Object.values(entities.estate_privileges).forEach((x) => checkIcon(x.icon));
Object.values(entities.societal_values).forEach((x) => {
  checkIcon(x.leftIcon);
  checkIcon(x.rightIcon);
});
Object.values(entities.modifiers).forEach((x) => checkIcon(x.icon));
Object.values(entities.resourceIcons).forEach(checkIcon);
console.log('[4] Icon integrity:', iconCount, 'checked,', missingIcons, 'missing');
if (missingIcons > 0) {
  throw new Error(`${missingIcons} icon paths missing on disk!`);
}

// 5. Verify ALL 17 societal values (34 sides) resolve to official Korean _focus translations (no English fallback, no 참신한/돈의 힘!)
console.log('[5] Societal values (all 17 pairs in Korean):');
for (const sv of Object.values(entities.societal_values)) {
  const l = getEntityName(ctx, 'societal_value', sv.leftId);
  const r = getEntityName(ctx, 'societal_value', sv.rightId);
  console.log(`  ${sv.id}: ${l} ↔ ${r}`);
  if (/^[A-Za-z\s]+$/.test(l) || /^[A-Za-z\s]+$/.test(r)) {
    throw new Error(`Untranslated societal value side: ${sv.id} -> ${l} / ${r}`);
  }
  if (l === '참신한' || r === '참신한' || l === '돈의 힘' || r === '돈의 힘') {
    throw new Error(`Wrong translation key used for ${sv.id}: ${l} / ${r}`);
  }
}

// 6. Verify flavor_fra.7, pirate_events.2, and flavor_mal.12 (Estate satisfaction + dedup)
const fra7 = formatLocPlain(ctx, 'flavor_fra.7.title', true);
const pir2 = formatLocPlain(ctx, 'pirate_events.2.title', true);
console.log('[6] Title & Option polish checks:');
console.log('  flavor_fra.7.title =', fra7);
console.log('  pirate_events.2.title =', pir2);
if (fra7.includes('NameWithNoTooltip') || pir2.includes('NameWithNoTooltip')) {
  throw new Error(`NameWithNoTooltip leaked: ${fra7} | ${pir2}`);
}

const malChunk = JSON.parse(fs.readFileSync('public/data/events/dhe-l-p.json', 'utf8')) as Record<
  string,
  EventDetail
>;
const mal12 = malChunk['flavor_mal.12'];
const gMal = buildEventFlowGraph(mal12, ctx, ui, {
  showInternal: false,
  direction: 'LR',
  onNavigateEvent: () => {},
});
const optA = gMal.nodes.find((n) => n.id === 'option_0')!.data as {
  summaryBadges: any[];
  actionLines: any[];
  hasOutgoing?: boolean;
};
console.log('  flavor_mal.12 optA hasOutgoing:', optA.hasOutgoing, 'actionLines:', optA.actionLines.length);

// 7. Verify DLC events, reforms, laws, and Korean localization
const dlcPhoenixEvents = filterAndSortEvents(rows, { ...DEFAULT_FILTER, dlc: 'd008_fate_of_the_phoenix' });
const dlcPillarsEvents = filterAndSortEvents(rows, { ...DEFAULT_FILTER, dlc: 'd009_across_the_pillars' });
const dlcReforms = Object.values(entities.government_reforms).filter((r) => r.dlc);
const dlcLaws = Object.values(entities.laws).filter((l) => l.dlc);
const dlcPrivileges = Object.values(entities.estate_privileges).filter((p) => p.dlc);
console.log('[7] DLC verification:');
console.log('  Fate of the Phoenix events:', dlcPhoenixEvents.length, 'sample:', dlcPhoenixEvents.slice(0, 2).map((r) => `${r.item.id}:${r.title}`));
console.log('  Across the Pillars events:', dlcPillarsEvents.length, 'sample:', dlcPillarsEvents.slice(0, 2).map((r) => `${r.item.id}:${r.title}`));
console.log('  DLC entities:', { reforms: dlcReforms.length, laws: dlcLaws.length, privileges: dlcPrivileges.length });
if (dlcPhoenixEvents.length === 0 || dlcPillarsEvents.length === 0) {
  throw new Error('Expected both Fate of the Phoenix and Across the Pillars events to be parsed!');
}

// 8. Verify Situations & Disasters parsing, Korean loc, DLC tagging, and icons
const situations = JSON.parse(fs.readFileSync('public/data/situations.json', 'utf8')) as SituationEntry[];
const disasters = JSON.parse(fs.readFileSync('public/data/disasters.json', 'utf8')) as DisasterEntry[];
console.log('[8] Situations & Disasters verification:');
console.log('  Situations count:', situations.length, 'DLC:', situations.filter((s) => s.dlc).map((s) => `${s.id}(${s.dlc})`));
console.log('  Disasters count:', disasters.length, 'DLC:', disasters.filter((d) => d.dlc).map((d) => `${d.id}(${d.dlc})`));
const rtr = situations.find((s) => s.id === 'red_turban_rebellions');
const fop = disasters.find((d) => d.id === 'fate_of_the_phoenix');
console.log('  red_turban_rebellions:', formatLocPlain(ctx, 'red_turban_rebellions', true), 'outcomes:', rtr?.outcomes.length, 'events:', rtr?.relatedEvents.length);
console.log('  fate_of_the_phoenix:', formatLocPlain(ctx, 'fate_of_the_phoenix', true), 'dlc:', fop?.dlc, 'mods:', fop?.modifiers.length, 'events:', fop?.relatedEvents.length);
for (const s of [...situations, ...disasters]) {
  if (s.icon && !fs.existsSync(path.join('public', s.icon))) {
    throw new Error(`Missing icon for ${s.id}: ${s.icon}`);
  }
}
if (situations.length < 20 || disasters.length < 30) {
  throw new Error('Unexpectedly low situation or disaster count!');
}

// 9. Verify ownerTags separation (strict country-owned events vs merely referenced)
const korOwned = index.filter((e) => !e.hidden && e.ownerTags.includes('KOR'));
const korOwnedIds = new Set(korOwned.map((e) => e.id));
console.log('[9] ownerTags verification:');
console.log('  KOR owned count:', korOwned.length, '(vs all tag refs:', index.filter((e) => !e.hidden && e.tags.includes('KOR')).length, ')');
console.log('  BYZ owned count:', index.filter((e) => !e.hidden && e.ownerTags.includes('BYZ')).length, '(vs all tag refs:', index.filter((e) => !e.hidden && e.tags.includes('BYZ')).length, ')');
console.log('  CAS owned count:', index.filter((e) => !e.hidden && e.ownerTags.includes('CAS')).length, '(vs all tag refs:', index.filter((e) => !e.hidden && e.tags.includes('CAS')).length, ')');
for (const shouldInclude of ['flavor_kor.1', 'flavor_kor.6', 'flavor_kor.17', 'flavor_kor.18', 'flavor_kor.24']) {
  if (!korOwnedIds.has(shouldInclude)) {
    throw new Error(`Expected KOR ownerTags to include ${shouldInclude}`);
  }
}
for (const shouldExclude of ['flavor_kor.7', 'flavor_jap.13', 'flavor_jap_kor.1', 'flavor_chi.39', 'red_turban_rebellions.33']) {
  if (korOwnedIds.has(shouldExclude)) {
    throw new Error(`Expected KOR ownerTags to EXCLUDE foreign event ${shouldExclude}`);
  }
}

console.log('ALL VERIFICATION CHECKS PASSED!');
