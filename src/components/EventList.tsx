import React, { useEffect, useState } from 'react';
import { ArrowRight, Calendar, EyeOff, GitBranch, Sparkles, Unlock } from 'lucide-react';
import type { EventIndexItem } from '../../shared/types';
import type { UiStrings } from '../lib/i18nUi';
import { getEntityName, type LocContext } from '../lib/locFormatter';
import type { EventSearchFilter, PreparedEventRow } from '../lib/searchEngine';
import { DlcBadge } from './DlcBadge';
import { EntityBadge } from './EntityTooltip';

interface EventListProps {
  rows: PreparedEventRow[];
  totalCount: number;
  filter: EventSearchFilter;
  onFilterChange: (next: EventSearchFilter) => void;
  onSelectEvent: (item: EventIndexItem) => void;
  locCtx: LocContext;
  ui: UiStrings;
}

const PAGE_SIZE = 48;

export const EventList: React.FC<EventListProps> = ({
  rows,
  totalCount,
  filter,
  onFilterChange,
  onSelectEvent,
  locCtx,
  ui,
}) => {
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  // Reset pagination whenever results change
  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [rows]);

  const visibleRows = rows.slice(0, visibleCount);
  const hasMore = visibleCount < rows.length;

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* Sub-header toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-200/70 bg-white/60 px-5 py-2.5 dark:border-neutral-800/80 dark:bg-neutral-950/60">
        <div className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
          {ui.resultsCount(rows.length, totalCount)}
        </div>

        <div className="flex items-center gap-2">
          <select
            value={filter.sortBy}
            onChange={(e) =>
              onFilterChange({
                ...filter,
                sortBy: e.target.value as EventSearchFilter['sortBy'],
              })
            }
            className="h-7 rounded-md border border-neutral-200 bg-white px-2 text-xs text-neutral-700 focus:border-neutral-400 focus:outline-none dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-300"
          >
            <option value="relevance">{ui.sortRelevance}</option>
            <option value="id">{ui.sortId}</option>
            <option value="year">{ui.sortYear}</option>
            <option value="unlocks">{ui.sortUnlocks}</option>
            <option value="societal">{ui.sortSocietal}</option>
          </select>
        </div>
      </div>

      {/* Results body */}
      <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-6">
        {rows.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-24 text-center">
            <div className="rounded-full bg-neutral-100 p-3 text-neutral-400 dark:bg-neutral-900">
              <Sparkles className="h-5 w-5" />
            </div>
            <h3 className="mt-3 text-sm font-semibold text-neutral-800 dark:text-neutral-200">
              {ui.noResults}
            </h3>
            <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
              {ui.noResultsHint}
            </p>
          </div>
        ) : (
          <div className="mx-auto max-w-5xl space-y-2">
            {visibleRows.map(({ item, title }) => {
              // Deduplicate unlocks & societal changes for compact card preview
              const uniqueUnlocks = item.unlocks.filter(
                (u, i, arr) => arr.findIndex((x) => x.kind === u.kind && x.id === u.id) === i
              );
              const uniqueSv = item.societalChanges.filter(
                (s, i, arr) =>
                  arr.findIndex(
                    (x) => x.valueId === s.valueId && x.direction === s.direction
                  ) === i
              );

              return (
                <div
                  key={item.id}
                  onClick={() => onSelectEvent(item)}
                  className="group cursor-pointer rounded-xl border border-neutral-200/80 bg-white p-3.5 transition-all hover:border-neutral-400/80 hover:shadow-xs dark:border-neutral-800/90 dark:bg-neutral-900/50 dark:hover:border-neutral-600 dark:hover:bg-neutral-900"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      {/* Top line: Title + ID + Badges */}
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h3 className="text-sm font-semibold text-neutral-900 group-hover:text-blue-600 dark:text-neutral-100 dark:group-hover:text-blue-400">
                          {title}
                        </h3>
                        <span className="rounded bg-neutral-100 px-1.5 py-0.5 font-mono text-[11px] text-neutral-500 dark:bg-neutral-800 dark:text-neutral-400">
                          {item.id}
                        </span>
                        {item.isDhe && (
                          <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
                            DHE
                          </span>
                        )}
                        {item.dlc && <DlcBadge dlcId={item.dlc} compact />}
                        {item.hidden && (
                          <span className="inline-flex items-center gap-0.5 rounded bg-neutral-100 px-1.5 py-0.5 text-[10px] text-neutral-500 dark:bg-neutral-800 dark:text-neutral-400">
                            <EyeOff className="h-2.5 w-2.5" />
                            {ui.hiddenEvent}
                          </span>
                        )}
                      </div>

                      {/* Meta line: Category, Tags, Years, Chains */}
                      <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-neutral-500 dark:text-neutral-400">
                        <span>{ui.categoryNames[item.category] ?? item.category}</span>

                        {item.tags.length > 0 && (
                          <>
                            <span className="opacity-30">·</span>
                            <div className="flex flex-wrap items-center gap-1">
                              {item.tags.slice(0, 4).map((tag) => (
                                <span
                                  key={tag}
                                  className="rounded bg-neutral-100 px-1.5 py-0.5 font-medium text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300"
                                >
                                  {getEntityName(locCtx, 'country', tag)}{' '}
                                  <span className="font-mono text-[10px] opacity-60">{tag}</span>
                                </span>
                              ))}
                              {item.tags.length > 4 && (
                                <span className="text-[10px] opacity-60">+{item.tags.length - 4}</span>
                              )}
                            </div>
                          </>
                        )}

                        {item.dhe?.fromYear && (
                          <>
                            <span className="opacity-30">·</span>
                            <span className="inline-flex items-center gap-1 font-mono">
                              <Calendar className="h-3 w-3 opacity-60" />
                              {item.dhe.fromYear}–{item.dhe.toYear ?? '∞'}
                            </span>
                          </>
                        )}

                        {(item.triggeredByEvents.length > 0 || item.triggersEvents.length > 0) && (
                          <>
                            <span className="opacity-30">·</span>
                            <span className="inline-flex items-center gap-1 text-indigo-600 dark:text-indigo-400">
                              <GitBranch className="h-3 w-3" />
                              {item.triggeredByEvents.length > 0 && `←${item.triggeredByEvents.length}`}
                              {item.triggeredByEvents.length > 0 && item.triggersEvents.length > 0 && ' '}
                              {item.triggersEvents.length > 0 && `→${item.triggersEvents.length}`}
                            </span>
                          </>
                        )}
                      </div>

                      {/* Highlight badges: Unlocks & Societal Values */}
                      {(uniqueUnlocks.length > 0 || uniqueSv.length > 0) && (
                        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                          {uniqueUnlocks.slice(0, 4).map((u, idx) => (
                            <EntityBadge
                              key={`${u.kind}-${u.id}-${idx}`}
                              entityRef={{ kind: u.kind === 'other' ? 'law' : u.kind, id: u.id }}
                              locCtx={locCtx}
                              detail={ui.unlockKindNames[u.kind]}
                              tone="positive"
                              compact
                            />
                          ))}
                          {uniqueUnlocks.length > 4 && (
                            <span className="inline-flex items-center gap-0.5 rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
                              <Unlock className="h-2.5 w-2.5" />+{uniqueUnlocks.length - 4}
                            </span>
                          )}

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
                          {uniqueSv.length > 3 && (
                            <span className="text-[10px] text-neutral-400">+{uniqueSv.length - 3}</span>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="mt-0.5 shrink-0 text-neutral-300 transition-transform group-hover:translate-x-0.5 group-hover:text-neutral-600 dark:text-neutral-700 dark:group-hover:text-neutral-300">
                      <ArrowRight className="h-4 w-4" />
                    </div>
                  </div>
                </div>
              );
            })}

            {hasMore && (
              <div className="flex justify-center pt-4 pb-8">
                <button
                  type="button"
                  onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
                  className="rounded-lg border border-neutral-200 bg-white px-5 py-2 text-xs font-medium text-neutral-700 transition-colors hover:bg-neutral-50 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-200 dark:hover:bg-neutral-800"
                >
                  {ui.loadMore} ({(rows.length - visibleCount).toLocaleString()})
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
