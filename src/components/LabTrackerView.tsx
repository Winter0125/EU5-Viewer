import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpDown,
  ArrowUpRight,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Flame,
  FlaskConical,
  GitBranch,
  Loader2,
  Pin,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import type { DatasetManifest, EventDetail, EventIndexItem } from '../../shared/types';
import { loadEventDetail } from '../lib/dataLoader';
import { extractChosung, isChosungOnlyQuery, matchesTextOrChosung } from '../lib/hangul';
import { formatLocPlain, getEntityName, type LocContext } from '../lib/locFormatter';
import { DlcBadge, getDlcDisplayName } from './DlcBadge';
import { EntityBadge } from './EntityTooltip';
import { LogicTreeBlock } from './LogicTreeBlock';
import { SearchableSelect, type SelectOption } from './SearchableSelect';

const STORAGE_KEY = 'eu5-viewer-lab-v1';

interface CountryLabProfile {
  year: number;
  completedIds: string[];
  pinnedIds: string[];
  notes: Record<string, string>;
  customIds: string[];
}

interface LabPersistedState {
  selectedTag: string;
  enabledDlcs: Record<string, boolean>;
  profiles: Record<string, CountryLabProfile>;
}

const DEFAULT_PROFILE: CountryLabProfile = {
  year: 1337,
  completedIds: [],
  pinnedIds: [],
  notes: {},
  customIds: [],
};

function loadLabState(manifest: DatasetManifest): LabPersistedState {
  const defaultDlcs: Record<string, boolean> = {};
  for (const d of manifest.dlcs ?? []) defaultDlcs[d.id] = true;

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<LabPersistedState>;
      const profiles = parsed.profiles ?? {};
      let selectedTag = parsed.selectedTag ?? '';
      // Clear legacy auto-default 'KOR' if user has not recorded any progress on it
      if (selectedTag === 'KOR') {
        const korProf = profiles['KOR'];
        const hasActivity =
          korProf &&
          (korProf.completedIds.length > 0 ||
            korProf.pinnedIds.length > 0 ||
            korProf.customIds.length > 0 ||
            korProf.year !== 1337);
        if (!hasActivity) selectedTag = '';
      }
      return {
        selectedTag,
        enabledDlcs: { ...defaultDlcs, ...(parsed.enabledDlcs ?? {}) },
        profiles,
      };
    }
  } catch {
    // ignore storage errors
  }
  return {
    selectedTag: '',
    enabledDlcs: defaultDlcs,
    profiles: {},
  };
}

type TrackerBucket = 'all' | 'pinned' | 'available' | 'upcoming' | 'completed' | 'missed';

type LabSortMode = 'default' | 'remaining' | 'name' | 'chance' | 'id';

type EventStatus = 'completed' | 'available' | 'upcoming' | 'missed' | 'anytime';

function classifyEventStatus(
  ev: EventIndexItem,
  currentYear: number,
  isCompleted: boolean
): EventStatus {
  if (isCompleted) return 'completed';
  const from = ev.dhe?.fromYear;
  const to = ev.dhe?.toYear;
  if (from !== undefined && currentYear < from) return 'upcoming';
  if (to !== undefined && currentYear > to) return 'missed';
  if (from !== undefined || to !== undefined) return 'available';
  return 'anytime';
}

interface LabTrackerViewProps {
  manifest: DatasetManifest;
  eventsIndex: EventIndexItem[];
  eventMap: Map<string, EventIndexItem>;
  query: string;
  locCtx: LocContext;
  onOpenEvent: (eventId: string) => void;
}

export const LabTrackerView: React.FC<LabTrackerViewProps> = ({
  manifest,
  eventsIndex,
  eventMap,
  query,
  locCtx,
  onOpenEvent,
}) => {
  const ko = locCtx.lang === 'korean';
  const [state, setState] = useState<LabPersistedState>(() => loadLabState(manifest));
  const [bucket, setBucket] = useState<TrackerBucket>('available');
  const [sortMode, setSortMode] = useState<LabSortMode>('default');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [detailCache, setDetailCache] = useState<Record<string, EventDetail>>({});
  const [loadingDetailId, setLoadingDetailId] = useState<string | null>(null);
  const [addEventValue, setAddEventValue] = useState('');

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore quota errors
    }
  }, [state]);

  const profileKey = state.selectedTag || '__DEFAULT__';
  const profile: CountryLabProfile = state.profiles[profileKey] ?? DEFAULT_PROFILE;
  const completedSet = useMemo(() => new Set(profile.completedIds), [profile.completedIds]);
  const pinnedSet = useMemo(() => new Set(profile.pinnedIds), [profile.pinnedIds]);
  const customSet = useMemo(() => new Set(profile.customIds), [profile.customIds]);

  const updateProfile = (updater: (prev: CountryLabProfile) => CountryLabProfile) => {
    setState((prev) => {
      const key = prev.selectedTag || '__DEFAULT__';
      const cur = prev.profiles[key] ?? DEFAULT_PROFILE;
      return {
        ...prev,
        profiles: {
          ...prev.profiles,
          [key]: updater(cur),
        },
      };
    });
  };

  // Country dropdown options sorted by event count (strictly owned events)
  const countryOptions: SelectOption[] = useMemo(() => {
    const counts = new Map<string, number>();
    for (const ev of eventsIndex) {
      if (ev.hidden) continue;
      for (const t of ev.ownerTags) {
        counts.set(t, (counts.get(t) ?? 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([id, count]) => ({
        value: id,
        label: getEntityName(locCtx, 'country', id),
        subLabel: id,
        searchExtra: locCtx.fallback[id] ?? '',
        count,
      }));
  }, [eventsIndex, locCtx]);

  // Events tracked for the selected country (strictly ownerTags + custom added)
  const trackedEvents = useMemo(() => {
    const tag = state.selectedTag;
    const list: EventIndexItem[] = [];
    const seen = new Set<string>();

    for (const ev of eventsIndex) {
      if (ev.hidden && !customSet.has(ev.id)) continue;
      if (ev.dlc && state.enabledDlcs[ev.dlc] === false && !customSet.has(ev.id)) continue;

      const belongsToCountry = Boolean(tag) && ev.ownerTags.includes(tag);
      if (belongsToCountry || customSet.has(ev.id)) {
        if (!seen.has(ev.id)) {
          seen.add(ev.id);
          list.push(ev);
        }
      }
    }
    return list;
  }, [eventsIndex, state.selectedTag, state.enabledDlcs, customSet]);

  // All-events options for manually adding extra events to this campaign
  const addableEventOptions: SelectOption[] = useMemo(() => {
    const trackedIds = new Set(trackedEvents.map((e) => e.id));
    return eventsIndex
      .filter((e) => !e.hidden && !trackedIds.has(e.id))
      .map((e) => ({
        value: e.id,
        label: formatLocPlain(locCtx, e.titleKey, true),
        subLabel: e.id,
        searchExtra: locCtx.fallback[e.titleKey] ?? '',
      }));
  }, [eventsIndex, trackedEvents, locCtx]);

  // Prepare rows with status & search text
  const preparedRows = useMemo(() => {
    return trackedEvents.map((ev) => {
      const title = formatLocPlain(locCtx, ev.titleKey, true);
      const isCompleted = completedSet.has(ev.id);
      const isPinned = pinnedSet.has(ev.id);
      const status = classifyEventStatus(ev, profile.year, isCompleted);
      const enTitle = (locCtx.fallback[ev.titleKey] ?? '').toLowerCase();
      const searchLower = `${title} ${enTitle} ${ev.id}`.toLowerCase();
      return {
        ev,
        title,
        isCompleted,
        isPinned,
        status,
        isCustom: customSet.has(ev.id),
        searchLower,
        searchChosung: extractChosung(searchLower),
      };
    });
  }, [trackedEvents, locCtx, completedSet, pinnedSet, customSet, profile.year]);

  // Counts per bucket
  const stats = useMemo(() => {
    let available = 0;
    let upcoming = 0;
    let completed = 0;
    let missed = 0;
    let pinned = 0;
    for (const r of preparedRows) {
      if (r.isPinned) pinned++;
      if (r.status === 'completed') completed++;
      else if (r.status === 'available' || r.status === 'anytime') available++;
      else if (r.status === 'upcoming') upcoming++;
      else if (r.status === 'missed') missed++;
    }
    const total = preparedRows.length;
    const pct = total > 0 ? Math.round((completed / total) * 100) : 0;
    return { total, available, upcoming, completed, missed, pinned, pct };
  }, [preparedRows]);

  // Filter by bucket + search query + smart sorting
  const visibleRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const isCho = isChosungOnlyQuery(q);

    const filtered = preparedRows.filter((r) => {
      if (bucket === 'pinned' && !r.isPinned) return false;
      if (bucket === 'available' && r.status !== 'available' && r.status !== 'anytime') return false;
      if (bucket === 'upcoming' && r.status !== 'upcoming') return false;
      if (bucket === 'completed' && r.status !== 'completed') return false;
      if (bucket === 'missed' && r.status !== 'missed') return false;
      if (q && !matchesTextOrChosung(r.searchLower, r.searchChosung, q, isCho)) return false;
      return true;
    });

    const statusOrder: Record<EventStatus, number> = {
      available: 0,
      anytime: 1,
      upcoming: 2,
      missed: 3,
      completed: 4,
    };

    filtered.sort((a, b) => {
      if (sortMode === 'remaining') {
        const getRem = (r: (typeof filtered)[number]) => {
          const from = r.ev.dhe?.fromYear;
          const to = r.ev.dhe?.toYear;
          // Active window: sort by years left until expiration (smallest first)
          if (r.status === 'available' && to !== undefined) return to - profile.year;
          // Upcoming window: sort by years until start (soonest first)
          if (r.status === 'upcoming' && from !== undefined) return 10000 + (from - profile.year);
          // Expired: most recently expired first
          if (r.status === 'missed' && to !== undefined) return 20000 + (profile.year - to);
          // Anytime / completed without deadline go after timed events
          return 30000;
        };
        const ra = getRem(a);
        const rb = getRem(b);
        if (ra !== rb) return ra - rb;
        return a.title.localeCompare(b.title, ko ? 'ko' : 'en');
      }

      if (sortMode === 'name') {
        return a.title.localeCompare(b.title, ko ? 'ko' : 'en') || a.ev.id.localeCompare(b.ev.id);
      }

      if (sortMode === 'chance') {
        const ca = a.ev.dhe?.monthlyChance ?? -1;
        const cb = b.ev.dhe?.monthlyChance ?? -1;
        if (ca !== cb) return cb - ca;
        return a.title.localeCompare(b.title, ko ? 'ko' : 'en');
      }

      if (sortMode === 'id') {
        return a.ev.id.localeCompare(b.ev.id, undefined, { numeric: true });
      }

      // Default sort (unchanged): Pinned first -> status -> earliest start year -> end year -> ID
      if (bucket !== 'completed' && a.isPinned !== b.isPinned) {
        return a.isPinned ? -1 : 1;
      }
      if (statusOrder[a.status] !== statusOrder[b.status]) {
        return statusOrder[a.status] - statusOrder[b.status];
      }
      const ay = a.ev.dhe?.fromYear ?? 9999;
      const by = b.ev.dhe?.fromYear ?? 9999;
      if (ay !== by) return ay - by;
      const ato = a.ev.dhe?.toYear ?? 9999;
      const bto = b.ev.dhe?.toYear ?? 9999;
      return ato - bto || a.ev.id.localeCompare(b.ev.id);
    });

    return filtered;
  }, [preparedRows, bucket, query, sortMode, profile.year, ko]);

  const toggleExpandCondition = async (ev: EventIndexItem) => {
    if (expandedId === ev.id) {
      setExpandedId(null);
      return;
    }
    setExpandedId(ev.id);
    if (!detailCache[ev.id]) {
      setLoadingDetailId(ev.id);
      try {
        const detail = await loadEventDetail(ev.chunkId, ev.id);
        if (detail) {
          setDetailCache((prev) => ({ ...prev, [ev.id]: detail }));
        }
      } catch (err) {
        console.error('Failed loading event condition detail:', err);
      } finally {
        setLoadingDetailId((cur) => (cur === ev.id ? null : cur));
      }
    }
  };

  const toggleCompleted = (eventId: string) => {
    updateProfile((p) => {
      const exists = p.completedIds.includes(eventId);
      return {
        ...p,
        completedIds: exists
          ? p.completedIds.filter((id) => id !== eventId)
          : [...p.completedIds, eventId],
      };
    });
  };

  const togglePinned = (eventId: string) => {
    updateProfile((p) => {
      const exists = p.pinnedIds.includes(eventId);
      return {
        ...p,
        pinnedIds: exists
          ? p.pinnedIds.filter((id) => id !== eventId)
          : [...p.pinnedIds, eventId],
      };
    });
  };

  const setYear = (next: number) => {
    const clamped = Math.max(1337, Math.min(1837, next));
    updateProfile((p) => ({ ...p, year: clamped }));
  };

  const setNote = (eventId: string, text: string) => {
    updateProfile((p) => ({
      ...p,
      notes: { ...p.notes, [eventId]: text },
    }));
  };

  const addCustomEvent = (eventId: string) => {
    if (!eventId) return;
    updateProfile((p) => ({
      ...p,
      customIds: p.customIds.includes(eventId) ? p.customIds : [...p.customIds, eventId],
    }));
    setAddEventValue('');
  };

  const removeCustomEvent = (eventId: string) => {
    updateProfile((p) => ({
      ...p,
      customIds: p.customIds.filter((id) => id !== eventId),
      completedIds: p.completedIds.filter((id) => id !== eventId),
      pinnedIds: p.pinnedIds.filter((id) => id !== eventId),
    }));
  };

  const resetCountryProgress = () => {
    updateProfile((p) => ({
      ...DEFAULT_PROFILE,
      year: 1337,
      customIds: p.customIds,
    }));
  };

  const bucketTabs: Array<{ id: TrackerBucket; label: string; count: number; accent?: string }> = [
    { id: 'available', label: ko ? '지금 발생 가능' : 'Available now', count: stats.available, accent: 'emerald' },
    { id: 'upcoming', label: ko ? '다가올 예정' : 'Upcoming', count: stats.upcoming, accent: 'blue' },
    { id: 'pinned', label: ko ? '목표 핀' : 'Pinned', count: stats.pinned, accent: 'amber' },
    { id: 'completed', label: ko ? '발생 완료' : 'Completed', count: stats.completed },
    { id: 'missed', label: ko ? '기간 지남' : 'Expired', count: stats.missed, accent: 'rose' },
    { id: 'all', label: ko ? '전체' : 'All', count: stats.total },
  ];

  return (
    <div className="flex h-full flex-col overflow-hidden bg-neutral-50/50 dark:bg-neutral-950">
      {/* Top Campaign Control Dashboard */}
      <div className="shrink-0 border-b border-neutral-200/80 bg-white px-4 py-3.5 sm:px-6 dark:border-neutral-800 dark:bg-neutral-900">
        <div className="mx-auto max-w-6xl space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            {/* Title + Country picker */}
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-600 text-white dark:bg-emerald-500 dark:text-neutral-950">
                  <FlaskConical className="h-4 w-4" />
                </div>
                <div>
                  <div className="flex items-center gap-1.5">
                    <h1 className="text-sm font-bold text-neutral-900 dark:text-neutral-100">
                      {ko ? '실험실' : 'Experimental'}
                    </h1>
                    <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-900/60 dark:text-emerald-300">
                      LAB
                    </span>
                  </div>
                </div>
              </div>

              <div className="w-56">
                <SearchableSelect
                  value={state.selectedTag}
                  onChange={(val) => {
                    setState((s) => ({ ...s, selectedTag: val }));
                    setExpandedId(null);
                  }}
                  options={countryOptions}
                  placeholder={ko ? '플레이 국가 선택...' : 'Select country...'}
                  allLabel={ko ? '국가 선택 안 함' : 'No country selected'}
                  emptyLabel={ko ? '일치하는 국가 없음' : 'No matching country'}
                />
              </div>
            </div>

            {/* Current Year Controller */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 rounded-lg border border-neutral-200 bg-neutral-50 p-1 dark:border-neutral-700 dark:bg-neutral-950">
                <Calendar className="ml-1.5 h-3.5 w-3.5 text-neutral-400" />
                <button
                  type="button"
                  onClick={() => setYear(profile.year - 10)}
                  className="rounded px-1.5 py-0.5 font-mono text-[11px] text-neutral-600 hover:bg-neutral-200/70 dark:text-neutral-300 dark:hover:bg-neutral-800"
                >
                  -10
                </button>
                <button
                  type="button"
                  onClick={() => setYear(profile.year - 1)}
                  className="rounded px-1.5 py-0.5 font-mono text-[11px] text-neutral-600 hover:bg-neutral-200/70 dark:text-neutral-300 dark:hover:bg-neutral-800"
                >
                  -1
                </button>
                <input
                  type="number"
                  min={1337}
                  max={1837}
                  value={profile.year}
                  onChange={(e) => setYear(Number(e.target.value) || 1337)}
                  className="w-16 rounded border border-neutral-200 bg-white px-1.5 py-0.5 text-center font-mono text-xs font-bold text-neutral-900 focus:border-neutral-400 focus:outline-none dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100"
                />
                <button
                  type="button"
                  onClick={() => setYear(profile.year + 1)}
                  className="rounded px-1.5 py-0.5 font-mono text-[11px] text-neutral-600 hover:bg-neutral-200/70 dark:text-neutral-300 dark:hover:bg-neutral-800"
                >
                  +1
                </button>
                <button
                  type="button"
                  onClick={() => setYear(profile.year + 10)}
                  className="rounded px-1.5 py-0.5 font-mono text-[11px] text-neutral-600 hover:bg-neutral-200/70 dark:text-neutral-300 dark:hover:bg-neutral-800"
                >
                  +10
                </button>
              </div>

              <input
                type="range"
                min={1337}
                max={1837}
                value={profile.year}
                onChange={(e) => setYear(Number(e.target.value))}
                className="hidden w-28 accent-emerald-600 md:block dark:accent-emerald-400"
                aria-label="Current year slider"
              />
            </div>
          </div>

          {/* Second row: Progress bar + DLC toggles + Add custom event + Reset */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-neutral-100 pt-2.5 dark:border-neutral-800">
            <div className="flex flex-wrap items-center gap-3">
              {/* Progress indicator */}
              <div className="flex items-center gap-2">
                <div className="h-2 w-28 overflow-hidden rounded-full bg-neutral-200 dark:bg-neutral-800">
                  <div
                    className="h-full rounded-full bg-emerald-500 transition-all"
                    style={{ width: `${stats.pct}%` }}
                  />
                </div>
                <span className="font-mono text-xs font-semibold text-neutral-700 dark:text-neutral-200">
                  {stats.completed}/{stats.total} ({stats.pct}%)
                </span>
              </div>

              {/* DLC ownership toggles */}
              {manifest.dlcs && manifest.dlcs.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] text-neutral-400">DLC:</span>
                  {manifest.dlcs.map((d) => {
                    const enabled = state.enabledDlcs[d.id] !== false;
                    return (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() =>
                          setState((s) => ({
                            ...s,
                            enabledDlcs: { ...s.enabledDlcs, [d.id]: !enabled },
                          }))
                        }
                        className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-semibold transition-colors ${enabled
                          ? 'border-[#b658c4]/55 bg-[#b658c4]/15 text-[#4a2c5f] dark:border-[#b658c4]/60 dark:bg-[#4a2c5f]/80 dark:text-[#eab5f2]'
                          : 'border-neutral-200 bg-neutral-100 text-neutral-400 line-through dark:border-neutral-800 dark:bg-neutral-950 dark:text-neutral-500'
                          }`}
                      >
                        {enabled && <Check className="h-2.5 w-2.5" />}
                        <span>{getDlcDisplayName(d.id)}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Add custom event + Reset */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1">
                <div className="w-52">
                  <SearchableSelect
                    value={addEventValue}
                    onChange={(val) => addCustomEvent(val)}
                    options={addableEventOptions}
                    placeholder={ko ? '+ 다른 이벤트 직접 추가...' : '+ Add any event...'}
                    emptyLabel={ko ? '이벤트 없음' : 'No events'}
                  />
                </div>
              </div>

              {(stats.completed > 0 || stats.pinned > 0 || profile.year !== 1337) && (
                <button
                  type="button"
                  onClick={resetCountryProgress}
                  className="inline-flex items-center gap-1 rounded-md border border-neutral-200 px-2 py-1 text-[11px] font-medium text-neutral-500 hover:bg-neutral-100 hover:text-neutral-800 dark:border-neutral-700 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-neutral-200"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>{ko ? '진행 초기화' : 'Reset'}</span>
                </button>
              )}
            </div>
          </div>

          {/* Bucket Filter Tabs + Sort Selector */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
            <div className="flex flex-wrap items-center gap-1.5">
              {bucketTabs.map((t) => {
                const active = bucket === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setBucket(t.id)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-all ${active
                      ? 'border-neutral-900 bg-neutral-900 text-white dark:border-neutral-100 dark:bg-neutral-100 dark:text-neutral-950'
                      : 'border-neutral-200 bg-white text-neutral-600 hover:bg-neutral-50 dark:border-neutral-800 dark:bg-neutral-950/60 dark:text-neutral-300 dark:hover:bg-neutral-800'
                      }`}
                  >
                    <span>{t.label}</span>
                    <span
                      className={`rounded px-1.5 py-0.25 font-mono text-[10px] ${active
                        ? 'bg-white/20 text-white dark:bg-neutral-900/20 dark:text-neutral-950'
                        : 'bg-neutral-100 text-neutral-500 dark:bg-neutral-800 dark:text-neutral-400'
                        }`}
                    >
                      {t.count}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="relative flex items-center">
              <ArrowUpDown className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-neutral-400" />
              <select
                value={sortMode}
                onChange={(e) => setSortMode(e.target.value as LabSortMode)}
                aria-label={ko ? '정렬 기준' : 'Sort order'}
                className="h-7 rounded-lg border border-neutral-200 bg-white pl-8 pr-6 text-xs font-medium text-neutral-700 transition-colors hover:border-neutral-300 focus:border-neutral-400 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-200 dark:hover:border-neutral-600"
              >
                <option value="default">{ko ? '기본 정렬 (시작 연도순)' : 'Default (Start year)'}</option>
                <option value="remaining">{ko ? '남은 시간 순 (마감 임박순)' : 'Time remaining (Soonest)'}</option>
                <option value="name">{ko ? '가나다 순' : 'Name (A–Z)'}</option>
                <option value="chance">{ko ? '발생 확률 높은순' : 'Monthly chance (High)'}</option>
                <option value="id">{ko ? '이벤트 ID 순' : 'Event ID'}</option>
              </select>
            </div>
          </div>
        </div>
      </div>

      {/* Tracked Event Checklist Body */}
      <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-6">
        <div className="mx-auto max-w-6xl space-y-2.5 pb-12">
          {visibleRows.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-neutral-300/80 py-16 text-center dark:border-neutral-800">
              <FlaskConical className="h-6 w-6 text-neutral-400" />
              <p className="mt-2.5 text-sm font-semibold text-neutral-700 dark:text-neutral-300">
                {!state.selectedTag && stats.total === 0
                  ? ko
                    ? '플레이할 국가를 선택해 주세요'
                    : 'Select a country to start tracking'
                  : ko
                    ? '이 분류에 해당하는 이벤트가 없습니다'
                    : 'No events in this bucket'}
              </p>
              <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
                {!state.selectedTag && stats.total === 0
                  ? ko
                    ? '상단에서 플레이 국가를 선택하면 해당 국가의 모든 이벤트 타임라인과 조건을 체크할 수 있습니다.'
                    : 'Choose a country above to load its event timeline and conditions, or add individual events.'
                  : ko
                    ? '상단에서 연도를 조정하거나 다른 탭(전체 / 다가올 예정)을 확인해 보세요.'
                    : 'Adjust the current year or switch to another tab above.'}
              </p>
            </div>
          ) : (
            visibleRows.map(({ ev, title, isCompleted, isPinned, status, isCustom }) => {
              const isExpanded = expandedId === ev.id;
              const detail = detailCache[ev.id];
              const isLoading = loadingDetailId === ev.id;
              const fromY = ev.dhe?.fromYear;
              const toY = ev.dhe?.toYear;
              const yearsUntil = fromY !== undefined && profile.year < fromY ? fromY - profile.year : null;
              const yearsLeft =
                toY !== undefined && profile.year <= toY && (fromY === undefined || profile.year >= fromY)
                  ? toY - profile.year
                  : null;

              const uniqueUnlocks = ev.unlocks.filter(
                (u, i, arr) => arr.findIndex((x) => x.kind === u.kind && x.id === u.id) === i
              );
              const uniqueSv = ev.societalChanges.filter(
                (s, i, arr) =>
                  arr.findIndex((x) => x.valueId === s.valueId && x.direction === s.direction) === i
              );

              const statusPill =
                status === 'completed'
                  ? {
                    cls: 'bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/60',
                    label: ko ? '완료됨' : 'Done',
                  }
                  : status === 'available'
                    ? {
                      cls: 'bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/60',
                      label:
                        yearsLeft !== null
                          ? ko
                            ? `발생 가능 · ${yearsLeft}년 남음`
                            : `Active · ${yearsLeft}y left`
                          : ko
                            ? '지금 발생 가능'
                            : 'Active now',
                    }
                    : status === 'anytime'
                      ? {
                        cls: 'bg-sky-50 text-sky-700 border-sky-200/80 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800/60',
                        label: ko ? '상시 / 조건·연계 발동' : 'Anytime / Triggered',
                      }
                      : status === 'upcoming'
                        ? {
                          cls: 'bg-blue-50 text-blue-700 border-blue-200/80 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-800/60',
                          label: yearsUntil !== null ? `D-${yearsUntil}${ko ? '년' : 'y'}` : ko ? '예정' : 'Upcoming',
                        }
                        : {
                          cls: 'bg-rose-50 text-rose-700 border-rose-200/80 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800/60',
                          label: ko ? '기간 지남' : 'Expired',
                        };

              return (
                <div
                  key={ev.id}
                  className={`rounded-xl border transition-all ${isCompleted
                    ? 'border-neutral-200/70 bg-white/60 opacity-75 dark:border-neutral-800/70 dark:bg-neutral-900/50'
                    : isPinned
                      ? 'border-amber-300/90 bg-white shadow-xs ring-1 ring-amber-200/50 dark:border-amber-700/70 dark:bg-neutral-900 dark:ring-amber-900/30'
                      : 'border-neutral-200/80 bg-white dark:border-neutral-800 dark:bg-neutral-900'
                    }`}
                >
                  <div className="flex items-start gap-3 p-3.5">
                    {/* Big Checkbox */}
                    <button
                      type="button"
                      onClick={() => toggleCompleted(ev.id)}
                      className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors ${isCompleted
                        ? 'border-emerald-600 bg-emerald-600 text-white dark:border-emerald-500 dark:bg-emerald-500 dark:text-neutral-950'
                        : 'border-neutral-300 bg-white hover:border-emerald-500 dark:border-neutral-600 dark:bg-neutral-950 dark:hover:border-emerald-400'
                        }`}
                      aria-label="Mark event completed"
                      title={ko ? '발생 완료 체크' : 'Toggle completed'}
                    >
                      {isCompleted && <Check className="h-3.5 w-3.5 stroke-[3]" />}
                    </button>

                    {/* Event Info */}
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-semibold ${statusPill.cls}`}
                        >
                          {status === 'available' && <Flame className="h-2.5 w-2.5" />}
                          {status === 'upcoming' && <Clock className="h-2.5 w-2.5" />}
                          {statusPill.label}
                        </span>

                        <h3
                          className={`text-sm font-semibold ${isCompleted
                            ? 'text-neutral-400 line-through dark:text-neutral-500'
                            : 'text-neutral-900 dark:text-neutral-100'
                            }`}
                        >
                          {title}
                        </h3>

                        <span className="rounded bg-neutral-100 px-1.5 py-0.5 font-mono text-[10px] text-neutral-500 dark:bg-neutral-800 dark:text-neutral-400">
                          {ev.id}
                        </span>

                        {ev.dlc && <DlcBadge dlcId={ev.dlc} compact />}

                        {fromY !== undefined && (
                          <span className="font-mono text-[11px] text-neutral-500 dark:text-neutral-400">
                            {fromY}–{toY ?? '∞'}
                            {ev.dhe?.monthlyChance !== undefined && ` · ${ev.dhe.monthlyChance}%`}
                          </span>
                        )}
                      </div>

                      {/* Upstream prerequisite indicator */}
                      {ev.triggeredByEvents.length > 0 && (
                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] text-neutral-500 dark:text-neutral-400">
                          <GitBranch className="h-3 w-3 text-indigo-500" />
                          <span>{ko ? '선행 이벤트:' : 'Triggered by:'}</span>
                          {ev.triggeredByEvents.slice(0, 3).map((parentId) => {
                            const parentDone = completedSet.has(parentId);
                            const parentEv = eventMap.get(parentId);
                            const parentTitle = parentEv
                              ? formatLocPlain(locCtx, parentEv.titleKey, true)
                              : parentId;
                            return (
                              <button
                                key={parentId}
                                type="button"
                                onClick={() => onOpenEvent(parentId)}
                                className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium transition-colors hover:underline ${parentDone
                                  ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                                  : 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300'
                                  }`}
                              >
                                {parentDone && <Check className="h-2.5 w-2.5" />}
                                <span>{parentTitle}</span>
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {/* Key rewards preview (Unlocks & Societal Values) */}
                      {(uniqueUnlocks.length > 0 || uniqueSv.length > 0) && (
                        <div className="mt-2 flex flex-wrap items-center gap-1.5">
                          {uniqueUnlocks.slice(0, 4).map((u, idx) => (
                            <EntityBadge
                              key={`${u.kind}-${u.id}-${idx}`}
                              entityRef={{ kind: u.kind === 'other' ? 'law' : u.kind, id: u.id }}
                              locCtx={locCtx}
                              tone="positive"
                              compact
                            />
                          ))}
                          {uniqueSv.slice(0, 3).map((sv, idx) => {
                            const svDef = locCtx.entities.societal_values[sv.valueId];
                            const sideId = sv.direction === 'left' ? svDef?.leftId : svDef?.rightId;
                            const sideIcon =
                              sv.direction === 'left' ? svDef?.leftIcon : svDef?.rightIcon;
                            const sideLabel = sideId
                              ? getEntityName(locCtx, 'societal_value', sideId)
                              : getEntityName(locCtx, 'societal_value', sv.valueId);
                            return (
                              <EntityBadge
                                key={`${sv.valueId}-${sv.direction}-${idx}`}
                                entityRef={{ kind: 'societal_value', id: sv.valueId }}
                                locCtx={locCtx}
                                label={sideLabel}
                                detail={sv.amount !== null ? `+${sv.amount}` : undefined}
                                icon={sideIcon}
                                tone="neutral"
                                compact
                              />
                            );
                          })}
                        </div>
                      )}

                      {/* Saved note preview when collapsed */}
                      {!isExpanded && profile.notes[ev.id] && (
                        <div className="mt-2 text-[11px] text-amber-700 dark:text-amber-300">
                          📝 {profile.notes[ev.id]}
                        </div>
                      )}
                    </div>

                    {/* Right Card Actions */}
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => toggleExpandCondition(ev)}
                        className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors ${isExpanded
                          ? 'border-emerald-500 bg-emerald-50 text-emerald-800 dark:border-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-200'
                          : 'border-neutral-200 bg-white text-neutral-600 hover:bg-neutral-50 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-700'
                          }`}
                      >
                        <CheckCircle2 className="h-3 w-3" />
                        <span>{ko ? '조건' : 'Trigger'}</span>
                        {isExpanded ? (
                          <ChevronUp className="h-3 w-3" />
                        ) : (
                          <ChevronDown className="h-3 w-3" />
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => togglePinned(ev.id)}
                        className={`rounded-lg border p-1.5 transition-colors ${isPinned
                          ? 'border-amber-400 bg-amber-50 text-amber-600 dark:border-amber-600 dark:bg-amber-950/50 dark:text-amber-300'
                          : 'border-neutral-200 bg-white text-neutral-400 hover:bg-neutral-50 hover:text-neutral-700 dark:border-neutral-700 dark:bg-neutral-800 dark:hover:text-neutral-200'
                          }`}
                        title={ko ? '목표 이벤트로 핀 고정' : 'Pin target event'}
                      >
                        <Pin className="h-3.5 w-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => onOpenEvent(ev.id)}
                        className="rounded-lg border border-neutral-200 bg-white p-1.5 text-neutral-500 transition-colors hover:border-blue-400 hover:text-blue-600 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-300 dark:hover:border-blue-500 dark:hover:text-blue-400"
                        title={ko ? '이벤트 상세 보기' : 'Open event detail'}
                      >
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </button>

                      {isCustom && (
                        <button
                          type="button"
                          onClick={() => removeCustomEvent(ev.id)}
                          className="rounded-lg border border-neutral-200 bg-white p-1.5 text-neutral-400 hover:border-rose-300 hover:text-rose-600 dark:border-neutral-700 dark:bg-neutral-800"
                          title={ko ? '추가 목록에서 제거' : 'Remove custom event'}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Inline Expanded Trigger Conditions & Campaign Note */}
                  {isExpanded && (
                    <div className="border-t border-neutral-100 bg-neutral-50/70 px-4 py-3 dark:border-neutral-800 dark:bg-neutral-950/50">
                      {isLoading ? (
                        <div className="flex items-center gap-2 py-2 text-xs text-neutral-400">
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          <span>{ko ? '발생 조건 불러오는 중...' : 'Loading conditions...'}</span>
                        </div>
                      ) : detail ? (
                        <div className="space-y-3">
                          <div>
                            <div className="mb-2 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                              {ko ? '맞춰야 할 발생 조건 (trigger)' : 'Trigger Conditions'}
                            </div>
                            {detail.trigger ? (
                              <LogicTreeBlock
                                node={detail.trigger}
                                locCtx={locCtx}
                                onOpenEvent={onOpenEvent}
                              />
                            ) : (
                              <div className="text-xs text-neutral-400">
                                {ko
                                  ? '별도 발생 조건 없음 (선행 이벤트나 on_action에서 직접 발동)'
                                  : 'No trigger conditions (fired directly by parent event or on_action)'}
                              </div>
                            )}
                          </div>

                          {/* Personal memo input */}
                          <div className="flex items-center gap-2 border-t border-neutral-200/70 pt-2.5 dark:border-neutral-800">
                            <Plus className="h-3.5 w-3.5 shrink-0 text-neutral-400" />
                            <input
                              type="text"
                              value={profile.notes[ev.id] ?? ''}
                              onChange={(e) => setNote(ev.id, e.target.value)}
                              placeholder={
                                ko
                                  ? '메모 남기기 (예: A 선택지 골라야 삼사제 해금 / 1380년 전까지 안정도 유지)'
                                  : 'Add a quick campaign note...'
                              }
                              className="h-7 flex-1 rounded-md border border-neutral-200 bg-white px-2.5 text-xs text-neutral-800 placeholder:text-neutral-400 focus:border-neutral-400 focus:outline-none dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-200 dark:placeholder:text-neutral-500"
                            />
                          </div>
                        </div>
                      ) : null}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
