import React from 'react';
import {
  ArrowUpRight,
  Calendar,
  CheckCircle2,
  GitBranch,
  History,
  Sparkles,
  Star,
  Zap,
} from 'lucide-react';
import type { EffectNode, EventDetail } from '../../shared/types';
import {
  humanizeEffectLeaf,
  humanizeScope,
  humanizeSummaryBadge,
} from '../lib/astHumanizer';
import type { UiStrings } from '../lib/i18nUi';
import { formatLocPlain, getEntityName, type LocContext } from '../lib/locFormatter';
import { DlcBadge } from './DlcBadge';
import { EntityBadge } from './EntityTooltip';
import { LogicTreeBlock } from './LogicTreeBlock';

const EffectTreeList: React.FC<{
  effects: EffectNode[];
  locCtx: LocContext;
  ui: UiStrings;
  showInternal: boolean;
  onNavigateEvent: (eventId: string) => void;
  dedupeBadgeEntityKeys?: Set<string>;
  dedupeStatAndDip?: boolean;
}> = ({
  effects,
  locCtx,
  ui,
  showInternal,
  onNavigateEvent,
  dedupeBadgeEntityKeys,
  dedupeStatAndDip,
}) => {
  const ko = locCtx.lang === 'korean';

  const hasVisibleEffect = (n: EffectNode): boolean => {
    if (n.isPlumbing && !showInternal) return false;
    if (n.kind === 'hidden') return (n.children ?? []).some(hasVisibleEffect);
    if (n.kind === 'if' || n.kind === 'else_if' || n.kind === 'else' || n.kind === 'random') {
      return (
        (n.children ?? []).some(hasVisibleEffect) ||
        Boolean(n.elseBranch && hasVisibleEffect(n.elseBranch))
      );
    }
    return true;
  };

  const renderNode = (eff: EffectNode, idx: number): React.ReactNode => {
    if (eff.isPlumbing && !showInternal) return null;

    if (eff.kind === 'hidden') {
      const inner = (eff.children ?? []).filter(hasVisibleEffect);
      if (inner.length === 0) return null;
      if (!showInternal) {
        return (
          <React.Fragment key={idx}>
            {inner.map((ch, i) => renderNode(ch, i))}
          </React.Fragment>
        );
      }
      return (
        <div
          key={idx}
          className="rounded-lg border border-dashed border-neutral-300/80 bg-neutral-50/70 p-2.5 dark:border-neutral-700 dark:bg-neutral-950/50"
        >
          <div className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-neutral-400">
            {ko ? '숨겨진 효과 (hidden_effect)' : 'Hidden effect'}
          </div>
          <div className="space-y-1.5">{inner.map((ch, i) => renderNode(ch, i))}</div>
        </div>
      );
    }

    if (eff.kind === 'trigger_event' && eff.triggeredEventId) {
      const targetTitle = getEntityName(locCtx, 'event', eff.triggeredEventId);
      return (
        <button
          key={idx}
          type="button"
          onClick={() => onNavigateEvent(eff.triggeredEventId!)}
          className="group flex w-full items-center justify-between gap-2 rounded-lg border border-indigo-200/80 bg-indigo-50/40 px-3 py-2 text-left transition-colors hover:border-indigo-400 hover:bg-indigo-50 dark:border-indigo-900/60 dark:bg-indigo-950/30 dark:hover:border-indigo-500"
        >
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 text-[10px] font-semibold text-indigo-600 dark:text-indigo-400">
              <span>{ui.followupEvent}</span>
              {eff.delay && <span className="font-mono">· {eff.delay}</span>}
              {eff.scope && <span>· {humanizeScope(locCtx, eff.scope)}</span>}
            </div>
            <div className="mt-0.5 truncate text-xs font-semibold text-neutral-900 dark:text-neutral-100">
              {targetTitle}
            </div>
            <div className="font-mono text-[10px] text-neutral-400">{eff.triggeredEventId}</div>
          </div>
          <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-indigo-500 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
        </button>
      );
    }

    if (eff.kind === 'if' || eff.kind === 'else_if' || eff.kind === 'else' || eff.kind === 'random') {
      if (!hasVisibleEffect(eff)) return null;
      const isElse = eff.kind === 'else';
      const isRandom = eff.kind === 'random';
      const headerLabel = isElse
        ? ui.otherwise
        : isRandom
          ? ko
            ? '확률 분기 (Random)'
            : 'Random outcome'
          : eff.kind === 'else_if'
            ? ko
              ? '그렇지 않고 아래 조건 충족 시'
              : 'Else if'
            : ui.conditionMet;

      return (
        <div key={idx} className="space-y-2">
          <div
            className={`rounded-lg border p-3 ${
              isElse
                ? 'border-neutral-200/90 bg-neutral-50/70 dark:border-neutral-700/80 dark:bg-neutral-950/50'
                : 'border-blue-200/80 bg-blue-50/35 dark:border-blue-900/50 dark:bg-blue-950/20'
            }`}
          >
            <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold text-blue-700 dark:text-blue-300">
              <GitBranch className="h-3.5 w-3.5" />
              <span>{headerLabel}</span>
            </div>

            {eff.condition && (
              <div className="mb-2.5 rounded-md bg-white/80 p-2 dark:bg-neutral-900/70">
                <LogicTreeBlock
                  node={eff.condition}
                  locCtx={locCtx}
                  onOpenEvent={onNavigateEvent}
                  showInternal={showInternal}
                />
              </div>
            )}

            <div className="space-y-1.5">
              {(eff.children ?? []).map((ch, i) => renderNode(ch, i))}
            </div>
          </div>

          {eff.elseBranch && renderNode(eff.elseBranch, idx + 1000)}
        </div>
      );
    }

    if (eff.kind === 'scope') {
      const inner = (eff.children ?? []).filter(hasVisibleEffect);
      if (inner.length === 0) return null;
      const scopeName = humanizeScope(locCtx, eff.scope ?? '');
      return (
        <div
          key={idx}
          className="rounded-lg border border-indigo-200/70 bg-indigo-50/30 p-2.5 dark:border-indigo-900/50 dark:bg-indigo-950/20"
        >
          <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold text-indigo-700 dark:text-indigo-300">
            <span className="rounded bg-indigo-100 px-1.5 py-0.5 font-mono text-[10px] dark:bg-indigo-900/70">
              {eff.weight ? `×${eff.weight}` : 'TARGET'}
            </span>
            <span>{scopeName}</span>
          </div>
          <div className="space-y-1.5 pl-1">{inner.map((ch, i) => renderNode(ch, i))}</div>
        </div>
      );
    }

    if (eff.kind === 'tooltip') {
      const innerFollowups = (eff.children ?? []).filter((c) => c.kind === 'trigger_event');
      return (
        <div key={idx} className="space-y-1.5">
          {eff.tooltipKey && (
            <div className="flex items-start gap-1.5 text-xs leading-relaxed text-neutral-700 dark:text-neutral-300">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-neutral-400/70" />
              <span>{formatLocPlain(locCtx, eff.tooltipKey, true)}</span>
            </div>
          )}
          {showInternal && eff.children
            ? eff.children.map((ch, i) => renderNode(ch, i))
            : innerFollowups.map((ch, i) => renderNode(ch, i))}
        </div>
      );
    }

    // Standard action / scripted leaf
    const line = humanizeEffectLeaf(locCtx, eff);

    // Skip lines already displayed as clean summary badges at the top of Option card
    if (!showInternal) {
      if (
        line.entityRef &&
        dedupeBadgeEntityKeys?.has(`${line.entityRef.kind}:${line.entityRef.id}`)
      ) {
        return null;
      }
      if (
        dedupeStatAndDip &&
        (line.badgeTag === '수치' ||
          line.badgeTag === 'Stat' ||
          line.badgeTag === '외교' ||
          line.badgeTag === 'Diplomacy')
      ) {
        return null;
      }
    }

    return (
      <div
        key={idx}
        className={`flex items-start gap-1.5 text-xs leading-relaxed ${
          line.isPlumbing
            ? 'text-neutral-400 dark:text-neutral-500'
            : line.tone === 'positive'
              ? 'text-emerald-700 dark:text-emerald-300'
              : line.tone === 'negative'
                ? 'text-rose-700 dark:text-rose-300'
                : 'text-neutral-700 dark:text-neutral-300'
        }`}
      >
        <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-current opacity-50" />
        <div className="min-w-0 flex-1 break-words">
          {line.badgeTag && (
            <span className="mr-1.5 inline-block rounded bg-neutral-100 px-1 py-0.5 text-[10px] font-medium text-neutral-500 dark:bg-neutral-800 dark:text-neutral-400">
              {line.badgeTag}
            </span>
          )}
          <span>{line.text}</span>
          {line.entityRef && (
            <span className="ml-1.5 inline-block align-middle">
              <EntityBadge
                entityRef={line.entityRef}
                locCtx={locCtx}
                icon={line.icon}
                compact
                onNavigateEvent={onNavigateEvent}
              />
            </span>
          )}
        </div>
      </div>
    );
  };

  return <div className="space-y-2">{effects.map((e, idx) => renderNode(e, idx))}</div>;
};

interface EventStructuredViewProps {
  event: EventDetail;
  locCtx: LocContext;
  ui: UiStrings;
  showInternal: boolean;
  onNavigateEvent: (eventId: string) => void;
}

export const EventStructuredView: React.FC<EventStructuredViewProps> = ({
  event,
  locCtx,
  ui,
  showInternal,
  onNavigateEvent,
}) => {
  const ko = locCtx.lang === 'korean';
  const title = formatLocPlain(locCtx, event.titleKey, true);
  const desc = formatLocPlain(locCtx, event.descKey, true);

  const hasImmediate = event.immediate.some((e) => showInternal || !e.isPlumbing);
  const hasAfter = event.after.some((e) => showInternal || !e.isPlumbing);
  const hasUpstream =
    event.triggeredByEvents.length > 0 || event.triggeredByOnActions.length > 0;

  return (
    <div className="h-full overflow-y-auto px-4 py-5 sm:px-8">
      <div className="mx-auto max-w-5xl space-y-5 pb-12">
        {/* 1. Event Overview & Flavor Description Card */}
        <div className="rounded-xl border border-neutral-200/80 bg-white p-5 dark:border-neutral-800 dark:bg-neutral-900">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="rounded bg-neutral-900 px-1.5 py-0.5 font-mono text-[11px] font-medium text-white dark:bg-neutral-100 dark:text-neutral-950">
              {event.id}
            </span>
            <span className="rounded bg-neutral-100 px-2 py-0.5 text-[11px] font-medium text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300">
              {ui.categoryNames[event.category] ?? event.category}
            </span>
            {event.isDhe && (
              <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
                DHE
              </span>
            )}
            {event.dlc && <DlcBadge dlcId={event.dlc} />}
            {event.fireOnlyOnce && (
              <span className="rounded bg-neutral-100 px-1.5 py-0.5 text-[10px] text-neutral-600 dark:bg-neutral-800 dark:text-neutral-400">
                {ui.fireOnlyOnce}
              </span>
            )}
          </div>

          <h2 className="mt-2.5 text-lg font-bold tracking-tight text-neutral-900 dark:text-neutral-50">
            {title}
          </h2>

          {event.dhe && (
            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-neutral-500 dark:text-neutral-400">
              {event.dhe.tags.map((tag) => (
                <span
                  key={tag}
                  className="rounded-md bg-neutral-100 px-2 py-0.5 font-medium text-neutral-700 dark:bg-neutral-800 dark:text-neutral-200"
                >
                  {getEntityName(locCtx, 'country', tag)}{' '}
                  <span className="font-mono text-[10px] opacity-60">{tag}</span>
                </span>
              ))}
              {event.dhe.fromYear && (
                <span className="inline-flex items-center gap-1 font-mono">
                  <Calendar className="h-3.5 w-3.5 opacity-70" />
                  {event.dhe.fromYear}–{event.dhe.toYear ?? '∞'}
                </span>
              )}
              {event.dhe.monthlyChance !== undefined && (
                <span className="font-mono">
                  · {ui.monthlyChance} {event.dhe.monthlyChance}%
                </span>
              )}
            </div>
          )}

          {desc && desc !== event.descKey && (
            <p className="mt-3.5 whitespace-pre-line border-t border-neutral-100 pt-3.5 text-sm leading-relaxed text-neutral-700 dark:border-neutral-800 dark:text-neutral-300">
              {desc}
            </p>
          )}
        </div>

        {/* 2. Upstream Callers + Trigger Conditions + Immediate/After Effects */}
        <div className="grid gap-4 lg:grid-cols-2">
          {/* Trigger Conditions Card */}
          <div className="rounded-xl border border-neutral-200/80 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-900">
            <div className="mb-3 flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 className="h-4 w-4" />
              <span>{ui.triggerConditions}</span>
            </div>
            {event.trigger ? (
              <LogicTreeBlock
                node={event.trigger}
                locCtx={locCtx}
                onOpenEvent={onNavigateEvent}
                showInternal={showInternal}
              />
            ) : (
              <div className="text-xs text-neutral-400">{ui.noCondition}</div>
            )}
          </div>

          {/* Right column: Upstream Callers & Immediate / After effects */}
          <div className="space-y-4">
            {hasUpstream && (
              <div className="rounded-xl border border-neutral-200/80 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-900">
                <div className="mb-3 flex items-center gap-1.5 text-xs font-semibold text-indigo-700 dark:text-indigo-300">
                  <History className="h-4 w-4" />
                  <span>{ui.upstreamCallers}</span>
                </div>
                <div className="space-y-1.5">
                  {event.triggeredByEvents.map((evId) => (
                    <button
                      key={evId}
                      type="button"
                      onClick={() => onNavigateEvent(evId)}
                      className="group flex w-full items-center justify-between gap-2 rounded-lg border border-neutral-200/80 bg-neutral-50 px-3 py-1.5 text-left text-xs transition-colors hover:border-indigo-400 hover:bg-indigo-50/50 dark:border-neutral-800 dark:bg-neutral-950/70 dark:hover:border-indigo-500"
                    >
                      <div className="min-w-0">
                        <div className="truncate font-semibold text-neutral-800 group-hover:text-indigo-600 dark:text-neutral-200 dark:group-hover:text-indigo-300">
                          {getEntityName(locCtx, 'event', evId)}
                        </div>
                        <div className="font-mono text-[10px] text-neutral-400">{evId}</div>
                      </div>
                      <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-indigo-500" />
                    </button>
                  ))}
                  {event.triggeredByOnActions.map((oa) => (
                    <div
                      key={oa}
                      className="rounded-md bg-neutral-100 px-2.5 py-1.5 font-mono text-[11px] text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300"
                    >
                      on_action: {oa}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {hasImmediate && (
              <div className="rounded-xl border border-neutral-200/80 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-900">
                <div className="mb-3 flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-300">
                  <Zap className="h-4 w-4" />
                  <span>{ui.immediateEffects}</span>
                </div>
                <EffectTreeList
                  effects={event.immediate}
                  locCtx={locCtx}
                  ui={ui}
                  showInternal={showInternal}
                  onNavigateEvent={onNavigateEvent}
                />
              </div>
            )}

            {hasAfter && (
              <div className="rounded-xl border border-neutral-200/80 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-900">
                <div className="mb-3 flex items-center gap-1.5 text-xs font-semibold text-blue-700 dark:text-blue-300">
                  <Sparkles className="h-4 w-4" />
                  <span>{ui.afterEffects}</span>
                </div>
                <EffectTreeList
                  effects={event.after}
                  locCtx={locCtx}
                  ui={ui}
                  showInternal={showInternal}
                  onNavigateEvent={onNavigateEvent}
                />
              </div>
            )}
          </div>
        </div>

        {/* 3. Options Section */}
        {event.options.length > 0 && (
          <div className="space-y-3">
            <div className="text-xs font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
              {ko ? `선택지 (${event.options.length})` : `Options (${event.options.length})`}
            </div>

            <div className="grid gap-3.5 md:grid-cols-2">
              {event.options.map((opt) => {
                const letter = String.fromCharCode(65 + opt.index);
                const optTitle = formatLocPlain(locCtx, opt.nameKey, true);
                const badgeEntityKeys = new Set(
                  opt.summaryBadges
                    .filter((b) => b.entityRef)
                    .map((b) => `${b.entityRef!.kind}:${b.entityRef!.id}`)
                );
                const hasStatOrDip = opt.summaryBadges.some(
                  (b) => b.category === 'stat' || b.category === 'diplomacy'
                );

                return (
                  <div
                    key={opt.index}
                    className={`flex flex-col rounded-xl border bg-white p-4 dark:bg-neutral-900 ${
                      opt.historicalOption
                        ? 'border-amber-300/90 ring-1 ring-amber-200/50 dark:border-amber-700/70 dark:ring-amber-900/30'
                        : 'border-neutral-200/80 dark:border-neutral-800'
                    }`}
                  >
                    {/* Option Header */}
                    <div className="flex items-start gap-2.5">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-neutral-900 text-xs font-bold text-white dark:bg-neutral-100 dark:text-neutral-950">
                        {letter}
                      </span>
                      <div className="min-w-0 flex-1">
                        <h3 className="text-sm font-semibold leading-snug text-neutral-900 dark:text-neutral-100">
                          {optTitle}
                        </h3>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          {opt.historicalOption && (
                            <span className="inline-flex items-center gap-0.5 rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
                              <Star className="h-2.5 w-2.5 fill-current" />
                              {ui.historicalOption}
                            </span>
                          )}
                          {opt.aiChance && (
                            <span className="font-mono text-[10px] text-neutral-400">
                              AI {opt.aiChance}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Option-specific trigger */}
                    {opt.trigger && (
                      <div className="mt-3 rounded-lg border border-amber-200/70 bg-amber-50/40 p-2.5 dark:border-amber-900/50 dark:bg-amber-950/20">
                        <div className="mb-1.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                          {ui.optionTrigger}
                        </div>
                        <LogicTreeBlock
                          node={opt.trigger}
                          locCtx={locCtx}
                          onOpenEvent={onNavigateEvent}
                          showInternal={showInternal}
                        />
                      </div>
                    )}

                    {/* Core Summary Badges */}
                    {opt.summaryBadges.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-1.5 border-t border-neutral-100 pt-3 dark:border-neutral-800">
                        {opt.summaryBadges.map((badge, idx) => {
                          const h = humanizeSummaryBadge(locCtx, badge);
                          if (h.entityRef) {
                            return (
                              <EntityBadge
                                key={idx}
                                entityRef={h.entityRef}
                                locCtx={locCtx}
                                label={h.label}
                                detail={h.detail}
                                icon={h.icon}
                                tone={h.tone}
                                onNavigateEvent={onNavigateEvent}
                              />
                            );
                          }
                          const toneCls =
                            h.tone === 'positive'
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200/80 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/60'
                              : h.tone === 'negative'
                                ? 'bg-rose-50 text-rose-800 border-rose-200/80 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800/60'
                                : 'bg-neutral-100 text-neutral-800 border-neutral-200 dark:bg-neutral-800 dark:text-neutral-200 dark:border-neutral-700';
                          return (
                            <span
                              key={idx}
                              className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium ${toneCls}`}
                            >
                              {h.icon && (
                                <img src={h.icon} alt="" className="h-3.5 w-3.5 object-contain" />
                              )}
                              <span>{h.label}</span>
                              {h.detail && (
                                <span className="font-mono text-[10px] opacity-80">{h.detail}</span>
                              )}
                            </span>
                          );
                        })}
                      </div>
                    )}

                    {/* Detailed Effects / Branches / Follow-up Events */}
                    {opt.effects.length > 0 && (
                      <div className="mt-3 border-t border-neutral-100 pt-3 dark:border-neutral-800">
                        <EffectTreeList
                          effects={opt.effects}
                          locCtx={locCtx}
                          ui={ui}
                          showInternal={showInternal}
                          onNavigateEvent={onNavigateEvent}
                          dedupeBadgeEntityKeys={badgeEntityKeys}
                          dedupeStatAndDip={hasStatOrDip}
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
