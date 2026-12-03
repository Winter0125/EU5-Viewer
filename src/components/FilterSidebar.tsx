import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  FlaskConical,
  GitBranch,
  RotateCcw,
  Scale,
  Sparkles,
  TrendingUp,
  Unlock,
} from 'lucide-react';
import type { DatasetManifest, EventIndexItem, UnlockKind } from '../../shared/types';
import type { UiStrings } from '../lib/i18nUi';
import { getEntityName, getStatLabel, type LocContext } from '../lib/locFormatter';
import { countActiveFilters, DEFAULT_FILTER, type EventSearchFilter } from '../lib/searchEngine';
import { SearchableSelect, type SelectOption } from './SearchableSelect';

interface FilterSidebarProps {
  filter: EventSearchFilter;
  onChange: (next: EventSearchFilter) => void;
  manifest: DatasetManifest;
  eventsIndex: EventIndexItem[];
  locCtx: LocContext;
  ui: UiStrings;
  onOpenLab: () => void;
}

const UNLOCK_KINDS: UnlockKind[] = [
  'law',
  'policy',
  'government_reform',
  'estate_privilege',
  'modifier',
  'building',
  'advance',
  'unit',
  'parliament_issue',
  'cabinet_action',
  'religious_aspect',
  'heir_selection',
];

const COMMON_STATS = [
  'stability',
  'prestige',
  'legitimacy',
  'gold',
  'manpower',
  'sailors',
  'estate_satisfaction',
  'opinion',
  'diplomats',
  'army_tradition',
  'navy_tradition',
  'inflation',
  'war_exhaustion',
  'government_power',
  'devotion',
  'republican_tradition',
  'research_progress',
];

interface SectionProps {
  title: string;
  icon: React.ReactNode;
  defaultOpen?: boolean;
  badge?: string;
  children: React.ReactNode;
}

const FilterSection: React.FC<SectionProps> = ({
  title,
  icon,
  defaultOpen = true,
  badge,
  children,
}) => {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="border-b border-neutral-200/70 py-3 dark:border-neutral-800/80">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center justify-between text-left"
      >
        <div className="flex items-center gap-1.5 text-xs font-semibold tracking-tight text-neutral-700 dark:text-neutral-200">
          <span className="text-neutral-400">{icon}</span>
          <span>{title}</span>
          {badge && (
            <span className="rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-medium text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
              {badge}
            </span>
          )}
        </div>
        {open ? (
          <ChevronDown className="h-3.5 w-3.5 text-neutral-400" />
        ) : (
          <ChevronRight className="h-3.5 w-3.5 text-neutral-400" />
        )}
      </button>
      {open && <div className="mt-2.5 space-y-2.5">{children}</div>}
    </div>
  );
};

export const FilterSidebar: React.FC<FilterSidebarProps> = ({
  filter,
  onChange,
  manifest,
  eventsIndex,
  locCtx,
  ui,
  onOpenLab,
}) => {
  const activeCount = countActiveFilters(filter);
  const ko = locCtx.lang === 'korean';

  // Build facet option lists sorted by frequency, with English fallback included in searchExtra
  const facetOptions = useMemo(() => {
    const tagCounts = new Map<string, number>();
    const cultureCounts = new Map<string, number>();
    const religionCounts = new Map<string, number>();
    const ageCounts = new Map<string, number>();

    for (const ev of eventsIndex) {
      for (const t of ev.tags) tagCounts.set(t, (tagCounts.get(t) ?? 0) + 1);
      for (const c of ev.cultures) cultureCounts.set(c, (cultureCounts.get(c) ?? 0) + 1);
      for (const r of ev.religions) religionCounts.set(r, (religionCounts.get(r) ?? 0) + 1);
      for (const a of ev.ages) ageCounts.set(a, (ageCounts.get(a) ?? 0) + 1);
    }

    const tags: SelectOption[] = Array.from(tagCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([id, count]) => ({
        value: id,
        label: getEntityName(locCtx, 'country', id),
        subLabel: id,
        searchExtra: locCtx.fallback[id] ?? '',
        count,
      }));

    const cultures: SelectOption[] = Array.from(cultureCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([id, count]) => ({
        value: id,
        label: getEntityName(locCtx, 'culture', id),
        searchExtra: locCtx.fallback[id] ?? '',
        count,
      }));

    const religions: SelectOption[] = Array.from(religionCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([id, count]) => ({
        value: id,
        label: getEntityName(locCtx, 'religion', id),
        searchExtra: locCtx.fallback[id] ?? '',
        count,
      }));

    const ages = Array.from(ageCounts.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([id, count]) => ({
        id,
        count,
        label: getEntityName(locCtx, 'age', id),
      }));

    return { tags, cultures, religions, ages };
  }, [eventsIndex, locCtx]);

  const societalValues = useMemo(() => {
    return Object.values(locCtx.entities.societal_values).map((sv) => ({
      ...sv,
      title: getEntityName(locCtx, 'societal_value', sv.id),
      leftLabel: getEntityName(locCtx, 'societal_value', sv.leftId),
      rightLabel: getEntityName(locCtx, 'societal_value', sv.rightId),
    }));
  }, [locCtx]);

  const societalOptions: SelectOption[] = useMemo(
    () =>
      societalValues.map((sv) => ({
        value: sv.id,
        label: `${sv.leftLabel} ↔ ${sv.rightLabel}`,
        icon: sv.leftIcon,
        rightIcon: sv.rightIcon,
        searchExtra: `${locCtx.fallback[`${sv.leftId}_focus`] ?? ''} ${locCtx.fallback[`${sv.rightId}_focus`] ?? ''} ${sv.id}`,
      })),
    [societalValues, locCtx.fallback]
  );

  const statOptions: SelectOption[] = useMemo(
    () =>
      COMMON_STATS.map((s) => ({
        value: s,
        label: getStatLabel(locCtx, s),
        icon: locCtx.entities.resourceIcons[s],
        searchExtra: s,
      })),
    [locCtx]
  );

  const selectedSv = societalValues.find((s) => s.id === filter.societalValueId);

  const toggleCategory = (catId: string) => {
    const exists = filter.categories.includes(catId);
    onChange({
      ...filter,
      categories: exists
        ? filter.categories.filter((c) => c !== catId)
        : [...filter.categories, catId],
    });
  };

  const selectClass =
    'h-8 w-full rounded-md border border-neutral-200 bg-white px-2 text-xs text-neutral-800 focus:border-neutral-400 focus:outline-none dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-200 dark:focus:border-neutral-600';

  const inputClass =
    'h-8 w-full rounded-md border border-neutral-200 bg-white px-2.5 text-xs text-neutral-800 placeholder:text-neutral-400 focus:border-neutral-400 focus:outline-none dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-200 dark:placeholder:text-neutral-500 dark:focus:border-neutral-600';

  const emptySearchLabel = ko ? '일치하는 항목 없음' : 'No matching options';

  return (
    <aside className="flex h-full w-full flex-col overflow-y-auto px-3.5 py-2">
      {/* Sidebar header */}
      <div className="flex items-center justify-between border-b border-neutral-200/70 pb-2.5 pt-1 dark:border-neutral-800/80">
        <div className="flex items-center gap-1.5">
          <span className="text-xs font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
            {ui.filters}
          </span>
          {activeCount > 0 && (
            <span className="rounded-full bg-neutral-900 px-1.5 py-0.5 text-[10px] font-semibold text-white dark:bg-neutral-100 dark:text-neutral-950">
              {activeCount}
            </span>
          )}
        </div>
        {activeCount > 0 && (
          <button
            type="button"
            onClick={() => onChange({ ...DEFAULT_FILTER, query: filter.query, sortBy: filter.sortBy })}
            className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-neutral-500 hover:bg-neutral-100 hover:text-neutral-800 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-neutral-200"
          >
            <RotateCcw className="h-3 w-3" />
            {ui.resetFilters}
          </button>
        )}
      </div>

      {/* 1. Target Country / Era / Year / Religion / Culture (Photo 1 order!) */}
      <FilterSection
        title={ui.targetSection}
        icon={<Sparkles className="h-3.5 w-3.5" />}
        defaultOpen={true}
        badge={
          filter.tag || filter.age || filter.culture || filter.religion || filter.yearFrom || filter.yearTo
            ? 'ON'
            : undefined
        }
      >
        <div>
          <label className="mb-1 block text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
            {ui.country}
          </label>
          <SearchableSelect
            value={filter.tag}
            onChange={(val) => onChange({ ...filter, tag: val })}
            options={facetOptions.tags}
            placeholder={ko ? '국가 이름, 태그, 초성 검색...' : 'Search country...'}
            allLabel={ui.allCountries}
            emptyLabel={emptySearchLabel}
          />
        </div>

        <div>
          <label className="mb-1 block text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
            {ui.age}
          </label>
          <select
            value={filter.age}
            onChange={(e) => onChange({ ...filter, age: e.target.value })}
            className={selectClass}
          >
            <option value="">{ui.allAges}</option>
            {facetOptions.ages.map((a) => (
              <option key={a.id} value={a.id}>
                {a.label} ({a.count})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1 block text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
            {ui.yearRange}
          </label>
          <div className="grid grid-cols-2 gap-1.5">
            <input
              type="number"
              min={1337}
              max={1837}
              placeholder="1337"
              value={filter.yearFrom ?? ''}
              onChange={(e) =>
                onChange({
                  ...filter,
                  yearFrom: e.target.value ? Number(e.target.value) : null,
                })
              }
              className={inputClass}
            />
            <input
              type="number"
              min={1337}
              max={1837}
              placeholder="1837"
              value={filter.yearTo ?? ''}
              onChange={(e) =>
                onChange({
                  ...filter,
                  yearTo: e.target.value ? Number(e.target.value) : null,
                })
              }
              className={inputClass}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          <div>
            <label className="mb-1 block text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
              {ui.religion}
            </label>
            <SearchableSelect
              value={filter.religion}
              onChange={(val) => onChange({ ...filter, religion: val })}
              options={facetOptions.religions}
              placeholder={ko ? '종교 검색...' : 'Search...'}
              allLabel={ui.all}
              emptyLabel={emptySearchLabel}
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
              {ui.culture}
            </label>
            <SearchableSelect
              value={filter.culture}
              onChange={(val) => onChange({ ...filter, culture: val })}
              options={facetOptions.cultures}
              placeholder={ko ? '문화 검색...' : 'Search...'}
              allLabel={ui.all}
              emptyLabel={emptySearchLabel}
            />
          </div>
        </div>
      </FilterSection>

      {/* 2. Unlocks & Grants Reverse Search */}
      <FilterSection
        title={ui.unlockSection}
        icon={<Unlock className="h-3.5 w-3.5" />}
        defaultOpen={true}
        badge={filter.unlockKind || filter.unlockQuery ? 'ON' : undefined}
      >
        <div>
          <label className="mb-1 block text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
            {ui.unlockKindLabel}
          </label>
          <select
            value={filter.unlockKind}
            onChange={(e) =>
              onChange({ ...filter, unlockKind: e.target.value as UnlockKind | '' })
            }
            className={selectClass}
          >
            <option value="">{ui.all}</option>
            {UNLOCK_KINDS.map((k) => (
              <option key={k} value={k}>
                {ui.unlockKindNames[k]}
              </option>
            ))}
          </select>
        </div>

        <div>
          <input
            type="text"
            value={filter.unlockQuery}
            onChange={(e) => onChange({ ...filter, unlockQuery: e.target.value })}
            placeholder={ui.unlockSearchPlaceholder}
            className={inputClass}
          />
        </div>
      </FilterSection>

      {/* 3. Societal Values Detailed Search */}
      <FilterSection
        title={ui.societalSection}
        icon={<Scale className="h-3.5 w-3.5" />}
        defaultOpen={true}
        badge={
          filter.societalValueId || filter.societalDirection !== 'any' || filter.societalMinAmount !== null
            ? 'ON'
            : undefined
        }
      >
        <div>
          <label className="mb-1 block text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
            {ui.societalValueLabel}
          </label>
          <SearchableSelect
            value={filter.societalValueId}
            onChange={(val) =>
              onChange({
                ...filter,
                societalValueId: val,
                societalDirection: val ? filter.societalDirection : 'any',
              })
            }
            options={societalOptions}
            placeholder={ko ? '가치관 검색 (예: 혁신주의, 자본 경제)...' : 'Search societal value...'}
            allLabel={ui.all}
            emptyLabel={emptySearchLabel}
          />
        </div>

        {/* Direction buttons with live Korean left/right names & icons */}
        <div>
          <label className="mb-1 block text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
            {ui.directionLabel}
          </label>
          <div className="grid grid-cols-3 gap-1">
            <button
              type="button"
              onClick={() => onChange({ ...filter, societalDirection: 'any' })}
              className={`rounded-md border px-1.5 py-1 text-[11px] font-medium transition-colors ${filter.societalDirection === 'any'
                  ? 'border-neutral-900 bg-neutral-900 text-white dark:border-neutral-100 dark:bg-neutral-100 dark:text-neutral-950'
                  : 'border-neutral-200 text-neutral-600 hover:bg-neutral-50 dark:border-neutral-800 dark:text-neutral-400 dark:hover:bg-neutral-800/70'
                }`}
            >
              {ui.all}
            </button>
            <button
              type="button"
              onClick={() => onChange({ ...filter, societalDirection: 'left' })}
              className={`flex items-center justify-center gap-1 truncate rounded-md border px-1.5 py-1 text-[11px] font-medium transition-colors ${filter.societalDirection === 'left'
                  ? 'border-blue-600 bg-blue-600 text-white dark:border-blue-500 dark:bg-blue-500'
                  : 'border-neutral-200 text-neutral-600 hover:bg-neutral-50 dark:border-neutral-800 dark:text-neutral-400 dark:hover:bg-neutral-800/70'
                }`}
              title={selectedSv ? selectedSv.leftLabel : 'Left'}
            >
              {selectedSv?.leftIcon && (
                <img src={selectedSv.leftIcon} alt="" className="h-3.5 w-3.5 shrink-0" />
              )}
              <span className="truncate">{selectedSv ? selectedSv.leftLabel : '← 좌측'}</span>
            </button>
            <button
              type="button"
              onClick={() => onChange({ ...filter, societalDirection: 'right' })}
              className={`flex items-center justify-center gap-1 truncate rounded-md border px-1.5 py-1 text-[11px] font-medium transition-colors ${filter.societalDirection === 'right'
                  ? 'border-amber-600 bg-amber-600 text-white dark:border-amber-500 dark:bg-amber-500'
                  : 'border-neutral-200 text-neutral-600 hover:bg-neutral-50 dark:border-neutral-800 dark:text-neutral-400 dark:hover:bg-neutral-800/70'
                }`}
              title={selectedSv ? selectedSv.rightLabel : 'Right'}
            >
              {selectedSv?.rightIcon && (
                <img src={selectedSv.rightIcon} alt="" className="h-3.5 w-3.5 shrink-0" />
              )}
              <span className="truncate">{selectedSv ? selectedSv.rightLabel : '우측 →'}</span>
            </button>
          </div>
        </div>

        {/* Min shift amount */}
        <div>
          <label className="mb-1 block text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
            {ui.minAmountLabel}
          </label>
          <div className="grid grid-cols-5 gap-1">
            {[null, 5, 10, 20, 33].map((amt) => (
              <button
                key={String(amt)}
                type="button"
                onClick={() => onChange({ ...filter, societalMinAmount: amt })}
                className={`rounded-md border py-1 text-[11px] font-mono font-medium transition-colors ${filter.societalMinAmount === amt
                    ? 'border-neutral-900 bg-neutral-900 text-white dark:border-neutral-100 dark:bg-neutral-100 dark:text-neutral-950'
                    : 'border-neutral-200 text-neutral-600 hover:bg-neutral-50 dark:border-neutral-800 dark:text-neutral-400 dark:hover:bg-neutral-800/70'
                  }`}
              >
                {amt === null ? ui.all : `≥${amt}`}
              </button>
            ))}
          </div>
        </div>
      </FilterSection>

      {/* 4. Stat / Resource Change Filter */}
      <FilterSection
        title={ui.statSection}
        icon={<TrendingUp className="h-3.5 w-3.5" />}
        defaultOpen={true}
        badge={filter.statKey || filter.statDirection !== 'any' ? 'ON' : undefined}
      >
        <div>
          <label className="mb-1 block text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
            {ui.statLabel}
          </label>
          <SearchableSelect
            value={filter.statKey}
            onChange={(val) => onChange({ ...filter, statKey: val })}
            options={statOptions}
            placeholder={ko ? '스탯/자원 검색...' : 'Search stat...'}
            allLabel={ui.all}
            emptyLabel={emptySearchLabel}
          />
        </div>

        <div className="grid grid-cols-3 gap-1">
          {(['any', 'positive', 'negative'] as const).map((dir) => (
            <button
              key={dir}
              type="button"
              onClick={() => onChange({ ...filter, statDirection: dir })}
              className={`rounded-md border py-1 text-[11px] font-medium transition-colors ${filter.statDirection === dir
                  ? 'border-neutral-900 bg-neutral-900 text-white dark:border-neutral-100 dark:bg-neutral-100 dark:text-neutral-950'
                  : 'border-neutral-200 text-neutral-600 hover:bg-neutral-50 dark:border-neutral-800 dark:text-neutral-400 dark:hover:bg-neutral-800/70'
                }`}
            >
              {dir === 'any' ? ui.all : dir === 'positive' ? ui.statPositive : ui.statNegative}
            </button>
          ))}
        </div>
      </FilterSection>

      {/* 5. Scope, DLC & Categories */}
      <FilterSection
        title={ui.basicSection}
        icon={<GitBranch className="h-3.5 w-3.5" />}
        defaultOpen={true}
        badge={filter.dlc ? 'DLC' : undefined}
      >
        {manifest.dlcs && manifest.dlcs.length > 0 && (
          <div>
            <label className="mb-1 block text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
              DLC
            </label>
            <select
              value={filter.dlc}
              onChange={(e) => onChange({ ...filter, dlc: e.target.value })}
              className={selectClass}
            >
              <option value="">{ko ? '전체 (본편 + DLC)' : 'All (Base + DLC)'}</option>
              <option value="base">{ko ? '본편 전용 (Base)' : 'Base game only'}</option>
              <option value="any_dlc">{ko ? 'DLC 이벤트만 전체' : 'All DLC events'}</option>
              {manifest.dlcs.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.label} ({d.eventCount})
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="space-y-1.5 text-xs">
          <label className="flex cursor-pointer items-center gap-2 text-neutral-700 dark:text-neutral-300">
            <input
              type="checkbox"
              checked={filter.onlyDhe}
              onChange={(e) => onChange({ ...filter, onlyDhe: e.target.checked })}
              className="rounded border-neutral-300 accent-neutral-900 dark:border-neutral-700 dark:accent-neutral-100"
            />
            <span>{ui.onlyDhe}</span>
          </label>
          <label className="flex cursor-pointer items-center gap-2 text-neutral-700 dark:text-neutral-300">
            <input
              type="checkbox"
              checked={filter.onlyWithChain}
              onChange={(e) => onChange({ ...filter, onlyWithChain: e.target.checked })}
              className="rounded border-neutral-300 accent-neutral-900 dark:border-neutral-700 dark:accent-neutral-100"
            />
            <span>{ui.onlyWithChain}</span>
          </label>
          <label className="flex cursor-pointer items-center gap-2 text-neutral-700 dark:text-neutral-300">
            <input
              type="checkbox"
              checked={filter.includeHidden}
              onChange={(e) => onChange({ ...filter, includeHidden: e.target.checked })}
              className="rounded border-neutral-300 accent-neutral-900 dark:border-neutral-700 dark:accent-neutral-100"
            />
            <span>{ui.includeHidden}</span>
          </label>
        </div>

        <div className="pt-1">
          <div className="mb-1.5 text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
            {ui.categories}
          </div>
          <div className="flex flex-wrap gap-1">
            {manifest.categories.map((cat) => {
              const active = filter.categories.includes(cat.id);
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => toggleCategory(cat.id)}
                  className={`rounded-md border px-2 py-0.5 text-[11px] transition-colors ${active
                      ? 'border-neutral-900 bg-neutral-900 font-medium text-white dark:border-neutral-100 dark:bg-neutral-100 dark:text-neutral-950'
                      : 'border-neutral-200 bg-neutral-50/70 text-neutral-600 hover:bg-neutral-100 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-400 dark:hover:bg-neutral-800'
                    }`}
                >
                  {ui.categoryNames[cat.id] ?? cat.id}{' '}
                  <span className="opacity-60">{cat.count}</span>
                </button>
              );
            })}
          </div>
        </div>
      </FilterSection>

      {/* 6. Lab (Playthrough Event Tracker) shortcut right below Basic Scope */}
      <div className="py-3">
        <button
          type="button"
          onClick={onOpenLab}
          className="group flex w-full items-center gap-2.5 rounded-xl border border-emerald-200/80 bg-emerald-50/50 p-3 text-left transition-all hover:border-emerald-400 hover:bg-emerald-50 dark:border-emerald-900/60 dark:bg-emerald-950/25 dark:hover:border-emerald-600/80 dark:hover:bg-emerald-950/40"
        >
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-600 text-white shadow-xs dark:bg-emerald-500 dark:text-neutral-950">
            <FlaskConical className="h-4 w-4" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-semibold text-neutral-900 dark:text-neutral-100">
                {ui.lab}
              </span>
              <span className="rounded bg-emerald-100 px-1 py-0.25 text-[9px] font-semibold text-emerald-700 dark:bg-emerald-900/70 dark:text-emerald-300">
                BETA
              </span>
            </div>
          </div>
        </button>
      </div>
    </aside>
  );
};
