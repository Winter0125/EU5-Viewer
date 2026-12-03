import type { EventIndexItem, UnlockKind } from '../../shared/types';
import { extractChosung, isChosungOnlyQuery, matchesTextOrChosung } from './hangul';
import { formatLocPlain, getEntityName, type LocContext } from './locFormatter';

export interface EventSearchFilter {
  query: string;
  categories: string[];
  onlyDhe: boolean;
  includeHidden: boolean;
  dlc: string; // '' | 'base' | 'any_dlc' | specific dlc id
  tag: string;
  culture: string;
  religion: string;
  age: string;
  yearFrom: number | null;
  yearTo: number | null;
  // Detailed unlock filters
  unlockKind: UnlockKind | '';
  unlockQuery: string; // matches unlock ID or localized name
  // Detailed societal value filters
  societalValueId: string;
  societalDirection: 'any' | 'left' | 'right';
  societalMinAmount: number | null;
  // Detailed stat change filters
  statKey: string;
  statDirection: 'any' | 'positive' | 'negative';
  // Event chain filter
  onlyWithChain: boolean;
  sortBy: 'relevance' | 'id' | 'year' | 'unlocks' | 'societal';
}

export const DEFAULT_FILTER: EventSearchFilter = {
  query: '',
  categories: [],
  onlyDhe: false,
  includeHidden: false,
  dlc: '',
  tag: '',
  culture: '',
  religion: '',
  age: '',
  yearFrom: null,
  yearTo: null,
  unlockKind: '',
  unlockQuery: '',
  societalValueId: '',
  societalDirection: 'any',
  societalMinAmount: null,
  statKey: '',
  statDirection: 'any',
  onlyWithChain: false,
  sortBy: 'relevance',
};

export interface PreparedEventRow {
  item: EventIndexItem;
  title: string;
  titleLower: string;
  titleChosung: string;
  englishTitleLower: string;
  idLower: string;
  optionsLower: string;
  optionsChosung: string;
  unlockSearchLower: string;
  unlockSearchChosung: string;
  countrySearchLower: string;
  countrySearchChosung: string;
}

export function prepareEventRows(items: EventIndexItem[], ctx: LocContext): PreparedEventRow[] {
  return items.map((item) => {
    const title = formatLocPlain(ctx, item.titleKey, true);
    const titleLower = title.toLowerCase();
    const titleChosung = extractChosung(titleLower);
    const englishTitleLower = (ctx.fallback[item.titleKey] ?? '').toLowerCase();

    const optTexts = item.optionTitleKeys.map((k) => formatLocPlain(ctx, k, true)).join(' ');
    const optionsLower = optTexts.toLowerCase();
    const optionsChosung = extractChosung(optionsLower);

    const unlockParts: string[] = [];
    for (const u of item.unlocks) {
      unlockParts.push(u.id);
      unlockParts.push(getEntityName(ctx, u.kind === 'other' ? 'law' : u.kind, u.id));
    }
    const unlockSearchLower = unlockParts.join(' ').toLowerCase();
    const unlockSearchChosung = extractChosung(unlockSearchLower);

    const countryParts: string[] = [];
    for (const t of item.tags) {
      countryParts.push(t);
      countryParts.push(getEntityName(ctx, 'country', t));
    }
    const countrySearchLower = countryParts.join(' ').toLowerCase();
    const countrySearchChosung = extractChosung(countrySearchLower);

    return {
      item,
      title,
      titleLower,
      titleChosung,
      englishTitleLower,
      idLower: item.id.toLowerCase(),
      optionsLower,
      optionsChosung,
      unlockSearchLower,
      unlockSearchChosung,
      countrySearchLower,
      countrySearchChosung,
    };
  });
}

export function filterAndSortEvents(
  rows: PreparedEventRow[],
  filter: EventSearchFilter
): PreparedEventRow[] {
  const q = filter.query.trim().toLowerCase();
  const qChosung = isChosungOnlyQuery(q);
  const uq = filter.unlockQuery.trim().toLowerCase();
  const uqChosung = isChosungOnlyQuery(uq);
  const tagFilter = filter.tag.trim().toUpperCase();

  const catSet = filter.categories.length > 0 ? new Set(filter.categories) : null;

  const scored: Array<{ row: PreparedEventRow; score: number }> = [];

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const ev = row.item;

    if (!filter.includeHidden && ev.hidden) continue;
    if (filter.onlyDhe && !ev.isDhe) continue;
    if (filter.dlc === 'base' && ev.dlc) continue;
    if (filter.dlc === 'any_dlc' && !ev.dlc) continue;
    if (filter.dlc && filter.dlc !== 'base' && filter.dlc !== 'any_dlc' && ev.dlc !== filter.dlc) {
      continue;
    }
    if (catSet && !catSet.has(ev.category)) continue;

    if (tagFilter && !ev.tags.includes(tagFilter)) continue;
    if (filter.culture && !ev.cultures.includes(filter.culture)) continue;
    if (filter.religion && !ev.religions.includes(filter.religion)) continue;
    if (filter.age && !ev.ages.includes(filter.age)) continue;

    if (filter.yearFrom !== null || filter.yearTo !== null) {
      const evFrom = ev.dhe?.fromYear;
      const evTo = ev.dhe?.toYear;
      if (evFrom === undefined && evTo === undefined) continue;
      if (filter.yearFrom !== null && evTo !== undefined && evTo < filter.yearFrom) continue;
      if (filter.yearTo !== null && evFrom !== undefined && evFrom > filter.yearTo) continue;
    }

    // Detailed unlock filter
    if (filter.unlockKind || uq) {
      if (ev.unlocks.length === 0) continue;
      if (filter.unlockKind) {
        const hasKind = ev.unlocks.some((u) => u.kind === filter.unlockKind);
        if (!hasKind) continue;
      }
      if (uq) {
        if (filter.unlockKind) {
          // Match specifically within the selected unlockKind
          const matchedKind = ev.unlocks.some(
            (u) =>
              u.kind === filter.unlockKind &&
              (u.id.toLowerCase().includes(uq) ||
                matchesTextOrChosung(row.unlockSearchLower, row.unlockSearchChosung, uq, uqChosung))
          );
          if (!matchedKind) continue;
        } else if (
          !matchesTextOrChosung(row.unlockSearchLower, row.unlockSearchChosung, uq, uqChosung)
        ) {
          continue;
        }
      }
    }

    // Detailed societal value filter
    if (filter.societalValueId || filter.societalDirection !== 'any' || filter.societalMinAmount !== null) {
      if (ev.societalChanges.length === 0) continue;
      const matchSv = ev.societalChanges.some((sc) => {
        if (filter.societalValueId && sc.valueId !== filter.societalValueId) return false;
        if (filter.societalDirection !== 'any' && sc.direction !== filter.societalDirection) return false;
        if (filter.societalMinAmount !== null) {
          if (sc.amount === null || sc.amount < filter.societalMinAmount) return false;
        }
        return true;
      });
      if (!matchSv) continue;
    }

    // Detailed stat change filter
    if (filter.statKey || filter.statDirection !== 'any') {
      if (ev.statChanges.length === 0) continue;
      const matchStat = ev.statChanges.some((st) => {
        if (filter.statKey && st.stat !== filter.statKey) return false;
        if (filter.statDirection !== 'any' && st.direction !== filter.statDirection) return false;
        return true;
      });
      if (!matchStat) continue;
    }

    // Chain filter
    if (
      filter.onlyWithChain &&
      ev.triggersEvents.length === 0 &&
      ev.triggeredByEvents.length === 0
    ) {
      continue;
    }

    // Full-text / chosung / ID search
    let score = 0;
    if (q) {
      if (row.idLower === q) score += 100;
      else if (row.idLower.startsWith(q)) score += 70;
      else if (row.idLower.includes(q)) score += 45;

      if (row.titleLower === q) score += 90;
      else if (row.titleLower.startsWith(q)) score += 60;
      else if (matchesTextOrChosung(row.titleLower, row.titleChosung, q, qChosung)) score += 40;

      if (row.englishTitleLower.includes(q)) score += 30;
      if (matchesTextOrChosung(row.countrySearchLower, row.countrySearchChosung, q, qChosung))
        score += 25;
      if (matchesTextOrChosung(row.unlockSearchLower, row.unlockSearchChosung, q, qChosung))
        score += 20;
      if (matchesTextOrChosung(row.optionsLower, row.optionsChosung, q, qChosung)) score += 12;

      if (score === 0) continue;
    } else {
      // Mild default prioritization: DHEs and events with rich unlocks/societal shifts
      score = (ev.isDhe ? 10 : 0) + Math.min(ev.unlocks.length * 3, 15) + Math.min(ev.societalChanges.length, 5);
    }

    scored.push({ row, score });
  }

  scored.sort((a, b) => {
    switch (filter.sortBy) {
      case 'id':
        return a.row.item.id.localeCompare(b.row.item.id);
      case 'year': {
        const ay = a.row.item.dhe?.fromYear ?? 9999;
        const by = b.row.item.dhe?.fromYear ?? 9999;
        return ay - by || a.row.item.id.localeCompare(b.row.item.id);
      }
      case 'unlocks':
        return (
          b.row.item.unlocks.length - a.row.item.unlocks.length ||
          a.row.item.id.localeCompare(b.row.item.id)
        );
      case 'societal':
        return (
          b.row.item.societalChanges.length - a.row.item.societalChanges.length ||
          a.row.item.id.localeCompare(b.row.item.id)
        );
      case 'relevance':
      default:
        return b.score - a.score || a.row.item.id.localeCompare(b.row.item.id);
    }
  });

  return scored.map((s) => s.row);
}

export function countActiveFilters(filter: EventSearchFilter): number {
  let count = 0;
  if (filter.categories.length > 0) count++;
  if (filter.onlyDhe) count++;
  if (filter.includeHidden) count++;
  if (filter.dlc) count++;
  if (filter.tag) count++;
  if (filter.culture) count++;
  if (filter.religion) count++;
  if (filter.age) count++;
  if (filter.yearFrom !== null || filter.yearTo !== null) count++;
  if (filter.unlockKind || filter.unlockQuery) count++;
  if (filter.societalValueId || filter.societalDirection !== 'any' || filter.societalMinAmount !== null)
    count++;
  if (filter.statKey || filter.statDirection !== 'any') count++;
  if (filter.onlyWithChain) count++;
  return count;
}
