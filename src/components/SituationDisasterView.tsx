import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  Flame,
  GitBranch,
  Globe2,
  ScrollText,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import type {
  DisasterEntry,
  EventIndexItem,
  ModifierEntry,
  SituationEntry,
} from '../../shared/types';
import { extractChosung, isChosungOnlyQuery, matchesTextOrChosung } from '../lib/hangul';
import {
  formatLocPlain,
  formatModifierEntry,
  getEntityName,
  type LocContext,
} from '../lib/locFormatter';
import { DlcBadge, getDlcDisplayName } from './DlcBadge';
import { LogicTreeBlock } from './LogicTreeBlock';
import { SearchableSelect, type SelectOption } from './SearchableSelect';

const EventLinkChip: React.FC<{
  eventId: string;
  eventMap: Map<string, EventIndexItem>;
  locCtx: LocContext;
  onOpenEvent: (eventId: string) => void;
}> = ({ eventId, eventMap, locCtx, onOpenEvent }) => {
  const ev = eventMap.get(eventId);
  const title = ev
    ? formatLocPlain(locCtx, ev.titleKey, true)
    : getEntityName(locCtx, 'event', eventId);

  return (
    <button
      type="button"
      onClick={() => onOpenEvent(eventId)}
      className="group flex items-center justify-between gap-2 rounded-lg border border-neutral-200/80 bg-white px-3 py-2 text-left transition-all hover:border-blue-400 hover:bg-blue-50/40 dark:border-neutral-800 dark:bg-neutral-900 dark:hover:border-blue-500/70 dark:hover:bg-neutral-800"
    >
      <div className="min-w-0 flex-1">
        <div className="truncate text-xs font-semibold text-neutral-900 group-hover:text-blue-600 dark:text-neutral-100 dark:group-hover:text-blue-400">
          {title}
        </div>
        <div className="mt-0.5 flex items-center gap-1.5 font-mono text-[10px] text-neutral-400">
          <span>{eventId}</span>
          {ev?.dlc && <DlcBadge dlcId={ev.dlc} compact />}
        </div>
      </div>
      <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-neutral-400 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-blue-500" />
    </button>
  );
};

const ModifierListCard: React.FC<{
  modifiers: ModifierEntry[];
  locCtx: LocContext;
  title: string;
}> = ({ modifiers, locCtx, title }) => {
  if (modifiers.length === 0) return null;
  return (
    <div className="rounded-xl border border-neutral-200/80 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-900">
      <div className="mb-3 flex items-center gap-1.5 text-xs font-semibold text-neutral-800 dark:text-neutral-200">
        <Sparkles className="h-3.5 w-3.5 text-amber-500" />
        <span>{title}</span>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        {modifiers.map((m, idx) => {
          const fmt = formatModifierEntry(locCtx, m);
          const colorCls =
            fmt.polarity === 'positive'
              ? 'text-emerald-600 dark:text-emerald-400'
              : fmt.polarity === 'negative'
                ? 'text-rose-600 dark:text-rose-400'
                : 'text-neutral-700 dark:text-neutral-300';
          return (
            <div
              key={idx}
              className="flex items-center justify-between gap-2 rounded-lg bg-neutral-50 px-3 py-2 text-xs dark:bg-neutral-950/70"
            >
              <span className="truncate text-neutral-600 dark:text-neutral-300">{fmt.label}</span>
              <span className={`shrink-0 font-mono font-semibold ${colorCls}`}>{fmt.valueText}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
};

interface SituationDisasterViewProps {
  mode: 'situations' | 'disasters';
  situations: SituationEntry[];
  disasters: DisasterEntry[];
  selectedId: string | null;
  query: string;
  eventMap: Map<string, EventIndexItem>;
  locCtx: LocContext;
  onSelectItem: (id: string) => void;
  onBackToList: () => void;
  onOpenEvent: (eventId: string) => void;
}

export const SituationDisasterView: React.FC<SituationDisasterViewProps> = ({
  mode,
  situations,
  disasters,
  selectedId,
  query,
  eventMap,
  locCtx,
  onSelectItem,
  onBackToList,
  onOpenEvent,
}) => {
  const ko = locCtx.lang === 'korean';
  const [dlcFilter, setDlcFilter] = useState<string>('');
  const [tagFilter, setTagFilter] = useState<string>('');
  const [showRawScript, setShowRawScript] = useState(false);
  const [copied, setCopied] = useState(false);

  const items: Array<SituationEntry | DisasterEntry> = mode === 'situations' ? situations : disasters;

  const availableDlcs = useMemo(() => {
    const set = new Set<string>();
    for (const item of items) {
      if (item.dlc) set.add(item.dlc);
    }
    return Array.from(set).sort();
  }, [items]);

  const countryOptions: SelectOption[] = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of items) {
      for (const t of item.tags) counts.set(t, (counts.get(t) ?? 0) + 1);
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
  }, [items, locCtx]);

  const prepared = useMemo(() => {
    return items.map((item) => {
      const title = formatLocPlain(locCtx, item.id, true);
      const desc = formatLocPlain(locCtx, `${item.id}_desc`, true);
      const enTitle = (locCtx.fallback[item.id] ?? '').toLowerCase();
      const countryText = item.tags
        .map((t) => `${t} ${getEntityName(locCtx, 'country', t)}`)
        .join(' ');
      const searchLower = `${title} ${enTitle} ${item.id} ${countryText}`.toLowerCase();
      return {
        item,
        title,
        desc: desc === `${item.id}_desc` ? '' : desc,
        searchLower,
        searchChosung: extractChosung(searchLower),
      };
    });
  }, [items, locCtx]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const isCho = isChosungOnlyQuery(q);
    return prepared.filter((row) => {
      if (dlcFilter === 'base' && row.item.dlc) return false;
      if (dlcFilter && dlcFilter !== 'base' && row.item.dlc !== dlcFilter) return false;
      if (tagFilter && !row.item.tags.includes(tagFilter)) return false;
      if (q && !matchesTextOrChosung(row.searchLower, row.searchChosung, q, isCho)) return false;
      return true;
    });
  }, [prepared, query, dlcFilter, tagFilter]);

  const selectedEntry = useMemo(
    () => (selectedId ? prepared.find((r) => r.item.id === selectedId) ?? null : null),
    [prepared, selectedId]
  );

  // DETAIL VIEW
  if (selectedEntry) {
    const { item, title, desc } = selectedEntry;
    const isSituation = mode === 'situations';
    const sit = isSituation ? (item as SituationEntry) : null;
    const dis = !isSituation ? (item as DisasterEntry) : null;

    const handleCopy = async () => {
      try {
        await navigator.clipboard.writeText(item.rawScript);
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      } catch {
        // ignore clipboard error
      }
    };

    const groupedSet = new Set([
      ...item.startEvents,
      ...item.monthlyEvents,
      ...item.endEvents,
    ]);
    const extraRelated = item.relatedEvents.filter((id) => !groupedSet.has(id));

    return (
      <div className="flex h-full flex-col overflow-hidden bg-neutral-50/60 dark:bg-neutral-950">
        {/* Detail top toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-200/80 bg-white px-4 py-2.5 dark:border-neutral-800 dark:bg-neutral-900">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                setShowRawScript(false);
                onBackToList();
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-neutral-200 bg-white px-2.5 py-1 text-xs font-medium text-neutral-700 hover:bg-neutral-100 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-700"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>{ko ? '목록으로' : 'Back'}</span>
            </button>

            <div className="h-4 w-px bg-neutral-200 dark:bg-neutral-800" />

            {item.icon && (
              <img
                src={item.icon}
                alt=""
                className="h-8 w-8 shrink-0 rounded-lg bg-neutral-100 p-0.5 object-contain dark:bg-neutral-800"
              />
            )}

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <h1 className="truncate text-sm font-bold text-neutral-900 dark:text-neutral-100">
                  {title}
                </h1>
                <span className="rounded bg-neutral-100 px-1.5 py-0.5 font-mono text-[11px] text-neutral-500 dark:bg-neutral-800 dark:text-neutral-400">
                  {item.id}
                </span>
                {item.dlc && <DlcBadge dlcId={item.dlc} />}
              </div>
              <div className="truncate font-mono text-[10px] text-neutral-400">
                in_game/common/{mode}/{item.sourceFile}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowRawScript((v) => !v)}
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
              showRawScript
                ? 'border-neutral-900 bg-neutral-900 text-white dark:border-neutral-100 dark:bg-neutral-100 dark:text-neutral-950'
                : 'border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-100 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-700'
            }`}
          >
            <Code2 className="h-3.5 w-3.5" />
            <span>{ko ? '원문 스크립트' : 'Raw script'}</span>
          </button>
        </div>

        {/* Body + optional raw script drawer */}
        <div className="relative flex flex-1 overflow-hidden">
          <div className="flex-1 overflow-y-auto px-4 py-5 sm:px-8">
            <div className="mx-auto max-w-5xl space-y-5 pb-12">
              {/* Overview & Description Card */}
              <div className="rounded-xl border border-neutral-200/80 bg-white p-5 dark:border-neutral-800 dark:bg-neutral-900">
                <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-500 dark:text-neutral-400">
                  <span className="inline-flex items-center gap-1 rounded-md bg-neutral-100 px-2 py-0.5 font-medium text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300">
                    {isSituation ? (
                      <>
                        <Globe2 className="h-3.5 w-3.5 text-blue-500" />
                        {ko ? '상황 (Situation)' : 'Situation'}
                      </>
                    ) : (
                      <>
                        <Flame className="h-3.5 w-3.5 text-rose-500" />
                        {ko ? '재앙 (Disaster)' : 'Disaster'}
                      </>
                    )}
                  </span>

                  {item.ages.map((age) => (
                    <span
                      key={age}
                      className="rounded-md bg-neutral-100 px-2 py-0.5 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300"
                    >
                      {getEntityName(locCtx, 'age', age)}
                    </span>
                  ))}

                  {item.tags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded-md bg-neutral-100 px-2 py-0.5 font-medium text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300"
                    >
                      {getEntityName(locCtx, 'country', tag)}{' '}
                      <span className="font-mono text-[10px] opacity-60">{tag}</span>
                    </span>
                  ))}

                  {item.monthlySpawnChance && (
                    <span className="ml-auto font-mono text-[11px] text-neutral-500 dark:text-neutral-400">
                      {ko ? '월간 발생 확률' : 'Monthly chance'}:{' '}
                      <strong className="text-neutral-800 dark:text-neutral-200">
                        {item.monthlySpawnChanceNum !== null && item.monthlySpawnChanceNum !== undefined
                          ? `${(item.monthlySpawnChanceNum * 100).toFixed(1).replace(/\.0$/, '')}%`
                          : item.monthlySpawnChance}
                      </strong>
                    </span>
                  )}
                </div>

                {desc && (
                  <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-neutral-700 dark:text-neutral-300">
                    {desc}
                  </p>
                )}
              </div>

              {/* Disaster Ongoing Modifiers */}
              {dis && dis.modifiers.length > 0 && (
                <ModifierListCard
                  modifiers={dis.modifiers}
                  locCtx={locCtx}
                  title={ko ? '재앙 진행 중 국가 모디파이어' : 'Active Disaster Modifiers'}
                />
              )}

              {/* Start & End Conditions */}
              <div className="grid gap-4 lg:grid-cols-2">
                <div className="rounded-xl border border-neutral-200/80 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-900">
                  <div className="mb-3 flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                    <CheckCircle2 className="h-4 w-4" />
                    <span>{ko ? '시작 조건 (can_start)' : 'Start Conditions (can_start)'}</span>
                  </div>
                  {item.canStart ? (
                    <LogicTreeBlock
                      node={item.canStart}
                      locCtx={locCtx}
                      onOpenEvent={onOpenEvent}
                    />
                  ) : (
                    <div className="text-xs text-neutral-400">
                      {ko ? '별도 시작 조건 없음 (이벤트/스크립트 발동)' : 'No start trigger'}
                    </div>
                  )}
                </div>

                <div className="rounded-xl border border-neutral-200/80 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-900">
                  <div className="mb-3 flex items-center gap-1.5 text-xs font-semibold text-rose-700 dark:text-rose-400">
                    <ShieldAlert className="h-4 w-4" />
                    <span>{ko ? '종료 조건 (can_end)' : 'End Conditions (can_end)'}</span>
                  </div>
                  {item.canEnd ? (
                    <LogicTreeBlock
                      node={item.canEnd}
                      locCtx={locCtx}
                      onOpenEvent={onOpenEvent}
                    />
                  ) : sit && sit.outcomes.length > 0 ? (
                    <div className="text-xs text-neutral-500 dark:text-neutral-400">
                      {ko
                        ? `아래 ${sit.outcomes.length}가지 결말 조건 중 하나가 충족되면 종료됩니다.`
                        : `Ends when any of the ${sit.outcomes.length} outcomes below is reached.`}
                    </div>
                  ) : (
                    <div className="text-xs text-neutral-400">
                      {ko ? '별도 종료 조건 없음' : 'No explicit end trigger'}
                    </div>
                  )}
                </div>
              </div>

              {/* Situation Outcomes */}
              {sit && sit.outcomes.length > 0 && (
                <div className="space-y-3">
                  <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                    <GitBranch className="h-3.5 w-3.5" />
                    <span>
                      {ko ? `가능한 결말 (${sit.outcomes.length})` : `Possible Outcomes (${sit.outcomes.length})`}
                    </span>
                  </div>
                  <div className="grid gap-3 md:grid-cols-2">
                    {sit.outcomes.map((out, idx) => {
                      const outName = formatLocPlain(locCtx, out.nameKey, true);
                      const outDesc = out.descKey ? formatLocPlain(locCtx, out.descKey, true) : '';
                      return (
                        <div
                          key={idx}
                          className="rounded-xl border border-neutral-200/80 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-900"
                        >
                          <div className="flex items-center gap-2">
                            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded bg-neutral-900 text-[10px] font-bold text-white dark:bg-neutral-100 dark:text-neutral-950">
                              {idx + 1}
                            </span>
                            <h3 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
                              {outName}
                            </h3>
                          </div>
                          {outDesc && outDesc !== out.descKey && (
                            <p className="mt-2 text-xs leading-relaxed text-neutral-600 dark:text-neutral-300">
                              {outDesc}
                            </p>
                          )}
                          {out.trigger && (
                            <div className="mt-3 border-t border-neutral-100 pt-2.5 dark:border-neutral-800">
                              <LogicTreeBlock
                                node={out.trigger}
                                locCtx={locCtx}
                                onOpenEvent={onOpenEvent}
                              />
                            </div>
                          )}
                          {out.triggeredEvents.length > 0 && (
                            <div className="mt-3 space-y-1.5 border-t border-neutral-100 pt-2.5 dark:border-neutral-800">
                              {out.triggeredEvents.map((evId) => (
                                <EventLinkChip
                                  key={evId}
                                  eventId={evId}
                                  eventMap={eventMap}
                                  locCtx={locCtx}
                                  onOpenEvent={onOpenEvent}
                                />
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Related Events (clickable straight into Event Card View) */}
              {item.relatedEvents.length > 0 && (
                <div className="rounded-xl border border-neutral-200/80 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-900">
                  <div className="mb-3 flex items-center gap-1.5 text-xs font-semibold text-neutral-800 dark:text-neutral-200">
                    <ScrollText className="h-4 w-4 text-blue-500" />
                    <span>
                      {ko
                        ? `연관 이벤트 (${item.relatedEvents.length}개 · 클릭 시 이벤트 상세 이동)`
                        : `Related Events (${item.relatedEvents.length})`}
                    </span>
                  </div>

                  <div className="space-y-4">
                    {[
                      {
                        label: ko ? '시작 시 발생 이벤트' : 'On Start Events',
                        list: item.startEvents,
                      },
                      {
                        label: ko ? '월간 / 진행 중 이벤트' : 'Monthly / Ongoing Events',
                        list: item.monthlyEvents,
                      },
                      {
                        label: ko ? '종료 / 결말 이벤트' : 'On End / Outcome Events',
                        list: item.endEvents,
                      },
                      {
                        label: ko ? '관련 네임스페이스 이벤트' : 'Other Associated Events',
                        list: extraRelated,
                      },
                    ]
                      .filter((g) => g.list.length > 0)
                      .map((group) => (
                        <div key={group.label}>
                          <div className="mb-2 text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
                            {group.label} ({group.list.length})
                          </div>
                          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                            {group.list.map((evId) => (
                              <EventLinkChip
                                key={evId}
                                eventId={evId}
                                eventMap={eventMap}
                                locCtx={locCtx}
                                onOpenEvent={onOpenEvent}
                              />
                            ))}
                          </div>
                        </div>
                      ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Raw Script Slide-over Drawer */}
          {showRawScript && (
            <div className="flex w-full max-w-md flex-col border-l border-neutral-200 bg-white shadow-xl dark:border-neutral-800 dark:bg-neutral-900">
              <div className="flex items-center justify-between border-b border-neutral-200 px-3.5 py-2.5 dark:border-neutral-800">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-neutral-700 dark:text-neutral-200">
                  <Code2 className="h-3.5 w-3.5" />
                  <span>{ko ? '원문 스크립트' : 'Raw script'}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="inline-flex items-center gap-1 rounded-md border border-neutral-200 px-2 py-1 text-[11px] font-medium text-neutral-600 hover:bg-neutral-100 dark:border-neutral-700 dark:text-neutral-300 dark:hover:bg-neutral-800"
                  >
                    {copied ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                    <span>{copied ? (ko ? '복사됨' : 'Copied') : ko ? '복사' : 'Copy'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowRawScript(false)}
                    className="rounded-md p-1 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-700 dark:hover:bg-neutral-800 dark:hover:text-neutral-200"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>
              <pre className="flex-1 overflow-auto p-3.5 font-mono text-[11px] leading-relaxed text-neutral-700 dark:text-neutral-300">
                {item.rawScript}
              </pre>
            </div>
          )}
        </div>
      </div>
    );
  }

  // LIST VIEW
  return (
    <div className="flex h-full flex-col overflow-hidden bg-neutral-50/50 dark:bg-neutral-950">
      {/* Sub-toolbar with DLC pills + Country searchable combobox */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-neutral-200/80 bg-white/80 px-5 py-2.5 dark:border-neutral-800 dark:bg-neutral-900/70">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
            {ko
              ? `${filtered.length} / ${items.length}개 ${mode === 'situations' ? '상황' : '재앙'}`
              : `${filtered.length} / ${items.length} ${mode}`}
          </span>

          {availableDlcs.length > 0 && (
            <div className="flex flex-wrap items-center gap-1 pl-2">
              {[
                { value: '', label: ko ? '전체' : 'All' },
                { value: 'base', label: ko ? '본편' : 'Base' },
                ...availableDlcs.map((d) => ({ value: d, label: getDlcDisplayName(d) })),
              ].map((opt) => {
                const active = dlcFilter === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setDlcFilter(opt.value)}
                    className={`rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors ${
                      active
                        ? 'border-neutral-900 bg-neutral-900 text-white dark:border-neutral-100 dark:bg-neutral-100 dark:text-neutral-950'
                        : 'border-neutral-200 bg-white text-neutral-600 hover:bg-neutral-50 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-300 dark:hover:bg-neutral-800'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {countryOptions.length > 0 && (
          <div className="w-56">
            <SearchableSelect
              value={tagFilter}
              onChange={setTagFilter}
              options={countryOptions}
              placeholder={ko ? '관련 국가 검색...' : 'Filter by country...'}
              allLabel={ko ? '전체 국가' : 'All countries'}
              emptyLabel={ko ? '일치하는 국가 없음' : 'No matching countries'}
            />
          </div>
        )}
      </div>

      {/* Cards Grid */}
      <div className="flex-1 overflow-y-auto px-4 py-5 sm:px-6">
        <div className="mx-auto grid max-w-6xl gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map(({ item, title, desc }) => {
            const sit = mode === 'situations' ? (item as SituationEntry) : null;
            const dis = mode === 'disasters' ? (item as DisasterEntry) : null;

            return (
              <div
                key={item.id}
                onClick={() => onSelectItem(item.id)}
                className="group flex cursor-pointer flex-col rounded-xl border border-neutral-200/80 bg-white p-4 transition-all hover:border-neutral-400/90 hover:shadow-xs dark:border-neutral-800 dark:bg-neutral-900 dark:hover:border-neutral-600"
              >
                <div className="flex items-start gap-3">
                  {item.icon ? (
                    <img
                      src={item.icon}
                      alt=""
                      className="h-11 w-11 shrink-0 rounded-lg bg-neutral-100 p-1 object-contain dark:bg-neutral-800"
                      loading="lazy"
                    />
                  ) : (
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-neutral-100 text-neutral-400 dark:bg-neutral-800">
                      {mode === 'situations' ? (
                        <Globe2 className="h-5 w-5" />
                      ) : (
                        <Flame className="h-5 w-5" />
                      )}
                    </div>
                  )}

                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-1.5">
                      <h3 className="text-sm font-semibold leading-snug text-neutral-900 group-hover:text-blue-600 dark:text-neutral-100 dark:group-hover:text-blue-400">
                        {title}
                      </h3>
                      <ArrowRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-neutral-300 transition-transform group-hover:translate-x-0.5 group-hover:text-neutral-600 dark:text-neutral-600 dark:group-hover:text-neutral-300" />
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-1">
                      <span className="rounded bg-neutral-100 px-1.5 py-0.5 font-mono text-[10px] text-neutral-500 dark:bg-neutral-800 dark:text-neutral-400">
                        {item.id}
                      </span>
                      {item.dlc && <DlcBadge dlcId={item.dlc} compact />}
                    </div>
                  </div>
                </div>

                {desc && (
                  <p className="mt-2.5 line-clamp-2 text-xs leading-relaxed text-neutral-600 dark:text-neutral-400">
                    {desc}
                  </p>
                )}

                {/* Disaster modifier preview chips */}
                {dis && dis.modifiers.length > 0 && (
                  <div className="mt-2.5 flex flex-wrap gap-1">
                    {dis.modifiers.slice(0, 3).map((m, idx) => {
                      const fmt = formatModifierEntry(locCtx, m);
                      const cls =
                        fmt.polarity === 'positive'
                          ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                          : fmt.polarity === 'negative'
                            ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300'
                            : 'bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300';
                      return (
                        <span
                          key={idx}
                          className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium ${cls}`}
                        >
                          <span className="max-w-[130px] truncate">{fmt.label}</span>
                          <span className="font-mono font-semibold">{fmt.valueText}</span>
                        </span>
                      );
                    })}
                    {dis.modifiers.length > 3 && (
                      <span className="text-[10px] text-neutral-400">+{dis.modifiers.length - 3}</span>
                    )}
                  </div>
                )}

                {/* Footer meta */}
                <div className="mt-auto flex flex-wrap items-center gap-1.5 pt-3 text-[11px] text-neutral-500 dark:text-neutral-400">
                  {item.tags.slice(0, 3).map((tag) => (
                    <span
                      key={tag}
                      className="rounded bg-neutral-100 px-1.5 py-0.5 font-medium text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300"
                    >
                      {getEntityName(locCtx, 'country', tag)}
                    </span>
                  ))}
                  {item.tags.length > 3 && (
                    <span className="text-[10px] opacity-70">+{item.tags.length - 3}</span>
                  )}

                  <div className="ml-auto flex items-center gap-2 font-mono text-[10px]">
                    {sit && sit.outcomes.length > 0 && (
                      <span>{ko ? `결말 ${sit.outcomes.length}` : `${sit.outcomes.length} outcomes`}</span>
                    )}
                    {item.relatedEvents.length > 0 && (
                      <span className="text-blue-600 dark:text-blue-400">
                        {ko ? `이벤트 ${item.relatedEvents.length}` : `${item.relatedEvents.length} events`}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
