import React, { useState } from 'react';
import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';
import {
  ArrowUpRight,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  GitBranch,
  History,
  ShieldAlert,
  Sparkles,
  Star,
  Zap,
} from 'lucide-react';
import { humanizeSummaryBadge, type HumanizedLine } from '../../lib/astHumanizer';
import { getEntityName, type LocContext } from '../../lib/locFormatter';
import { DlcBadge } from '../DlcBadge';
import { EntityBadge } from '../EntityTooltip';
import type {
  BranchNodeData,
  ConditionNodeData,
  EventCoreNodeData,
  FollowupNodeData,
  OptionNodeData,
  UpstreamNodeData,
} from './buildEventGraph';

const handleCls =
  '!pointer-events-none !h-2 !w-2 !border-2 !border-white !bg-neutral-400 dark:!border-neutral-900 dark:!bg-neutral-500';

const LineList: React.FC<{
  lines: HumanizedLine[];
  locCtx: LocContext;
  onNavigateEvent: (eventId: string) => void;
}> = ({ lines, locCtx, onNavigateEvent }) => (
  <ul className="space-y-1.5">
    {lines.map((line, idx) => (
      <li
        key={idx}
        className={`flex items-start gap-1.5 text-xs leading-snug ${
          line.isPlumbing
            ? 'text-neutral-400 dark:text-neutral-500'
            : line.tone === 'positive'
              ? 'text-emerald-700 dark:text-emerald-300'
              : line.tone === 'negative'
                ? 'text-rose-700 dark:text-rose-300'
                : 'text-neutral-700 dark:text-neutral-300'
        }`}
      >
        <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-current opacity-50" />
        <div className="min-w-0 flex-1 break-words">
          {line.badgeTag && (
            <span className="mr-1.5 inline-block rounded bg-neutral-100 px-1 py-0.5 text-[10px] font-medium text-neutral-500 dark:bg-neutral-800 dark:text-neutral-400">
              {line.badgeTag}
            </span>
          )}
          {line.entityRef ? (
            <span className="inline-flex flex-wrap items-center gap-1">
              <span>{line.text}</span>
              <EntityBadge
                entityRef={line.entityRef}
                locCtx={locCtx}
                icon={line.icon}
                compact
                onNavigateEvent={onNavigateEvent}
              />
            </span>
          ) : (
            <span>{line.text}</span>
          )}
        </div>
      </li>
    ))}
  </ul>
);

export const UpstreamNode: React.FC<NodeProps<Node<UpstreamNodeData>>> = ({
  data,
  sourcePosition = Position.Right,
}) => (
  <div className="w-[260px] rounded-xl border border-indigo-200/80 bg-white p-3 shadow-xs dark:border-indigo-900/60 dark:bg-neutral-900">
    <Handle type="source" position={sourcePosition} isConnectable={false} className={handleCls} />
    <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold text-indigo-700 dark:text-indigo-300">
      <History className="h-3.5 w-3.5" />
      <span>{data.ui.upstreamCallers}</span>
    </div>

    <div className="space-y-1">
      {data.events.map((ev) => (
        <button
          key={ev.id}
          type="button"
          onClick={() => data.onNavigateEvent(ev.id)}
          className="flex w-full items-center justify-between gap-1.5 rounded-md border border-neutral-200/80 bg-neutral-50 px-2 py-1 text-left text-xs text-neutral-800 transition-colors hover:border-indigo-400 hover:bg-indigo-50/50 dark:border-neutral-800 dark:bg-neutral-950 dark:text-neutral-200 dark:hover:border-indigo-600"
        >
          <span className="truncate font-medium">{ev.title}</span>
          <ArrowUpRight className="h-3 w-3 shrink-0 text-indigo-500" />
        </button>
      ))}
      {data.onActions.map((oa) => (
        <div
          key={oa}
          className="truncate rounded-md bg-neutral-100 px-2 py-1 font-mono text-[10px] text-neutral-500 dark:bg-neutral-800 dark:text-neutral-400"
        >
          on_action: {oa}
        </div>
      ))}
    </div>
  </div>
);

export const ConditionNode: React.FC<NodeProps<Node<ConditionNodeData>>> = ({
  data,
  sourcePosition = Position.Right,
}) => {
  const palette =
    data.op === 'OR'
      ? {
          border: 'border-amber-200/90 dark:border-amber-900/60',
          header: 'text-amber-700 dark:text-amber-300',
          pill: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300',
        }
      : data.op === 'NOT' || data.op === 'NOR' || data.op === 'NAND'
        ? {
            border: 'border-rose-200/90 dark:border-rose-900/60',
            header: 'text-rose-700 dark:text-rose-300',
            pill: 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300',
          }
        : data.op === 'SCOPE'
          ? {
              border: 'border-indigo-200/90 dark:border-indigo-900/60',
              header: 'text-indigo-700 dark:text-indigo-300',
              pill: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300',
            }
          : {
              border: 'border-emerald-200/90 dark:border-emerald-900/60',
              header: 'text-emerald-700 dark:text-emerald-300',
              pill: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300',
            };

  return (
    <div className={`w-[300px] rounded-xl border bg-white p-3 shadow-xs dark:bg-neutral-900 ${palette.border}`}>
      <Handle type="source" position={sourcePosition} isConnectable={false} className={handleCls} />
      <div className={`mb-2 flex items-center justify-between gap-2 text-[11px] font-semibold ${palette.header}`}>
        <div className="flex items-center gap-1.5 min-w-0">
          {data.op === 'NOT' || data.op === 'NOR' ? (
            <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
          ) : (
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
          )}
          <span className="truncate">{data.title}</span>
        </div>
        <span className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold ${palette.pill}`}>
          {data.op}
        </span>
      </div>
      <LineList lines={data.lines} locCtx={data.locCtx} onNavigateEvent={data.onNavigateEvent} />
    </div>
  );
};

export const EventCoreNode: React.FC<NodeProps<Node<EventCoreNodeData>>> = ({
  data,
  targetPosition = Position.Left,
  sourcePosition = Position.Right,
}) => {
  const [expanded, setExpanded] = useState(false);
  const { event } = data;
  const isLongDesc = data.desc.length > 210;

  return (
    <div className="w-[360px] rounded-2xl border-2 border-neutral-900/90 bg-white p-4 shadow-md dark:border-neutral-200/80 dark:bg-neutral-900">
      <Handle type="target" position={targetPosition} isConnectable={false} className={handleCls} />
      <Handle type="source" position={sourcePosition} isConnectable={false} className={handleCls} />

      <div className="flex flex-wrap items-center gap-1.5">
        <span className="rounded bg-neutral-900 px-1.5 py-0.5 font-mono text-[10px] font-medium text-white dark:bg-neutral-100 dark:text-neutral-950">
          {event.id}
        </span>
        {event.isDhe && (
          <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 dark:bg-amber-950 dark:text-amber-300">
            DHE
          </span>
        )}
        {event.dlc && <DlcBadge dlcId={event.dlc} compact />}
        {event.fireOnlyOnce && (
          <span className="rounded bg-neutral-100 px-1.5 py-0.5 text-[10px] text-neutral-600 dark:bg-neutral-800 dark:text-neutral-400">
            {data.ui.fireOnlyOnce}
          </span>
        )}
      </div>

      <h2 className="mt-1.5 text-base font-bold leading-snug text-neutral-900 dark:text-neutral-50">
        {data.title}
      </h2>

      {event.dhe && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px] text-neutral-500 dark:text-neutral-400">
          {event.dhe.tags.map((tag) => (
            <span
              key={tag}
              className="rounded bg-neutral-100 px-1.5 py-0.5 font-medium text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300"
            >
              {getEntityName(data.locCtx, 'country', tag)} ({tag})
            </span>
          ))}
          {event.dhe.fromYear && (
            <span className="inline-flex items-center gap-1 font-mono">
              <Calendar className="h-3 w-3" />
              {event.dhe.fromYear}–{event.dhe.toYear ?? '∞'}
            </span>
          )}
          {event.dhe.monthlyChance !== undefined && (
            <span className="font-mono">
              · {data.ui.monthlyChance} {event.dhe.monthlyChance}%
            </span>
          )}
        </div>
      )}

      {data.desc && (
        <div className="mt-2.5 border-t border-neutral-100 pt-2.5 dark:border-neutral-800">
          <p
            className={`whitespace-pre-line text-xs leading-relaxed text-neutral-600 dark:text-neutral-300 ${
              !expanded && isLongDesc ? 'line-clamp-5' : ''
            }`}
          >
            {data.desc}
          </p>
          {isLongDesc && (
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className="mt-1 inline-flex items-center gap-0.5 text-[11px] font-medium text-blue-600 hover:underline dark:text-blue-400"
            >
              {expanded ? (
                <>
                  <ChevronUp className="h-3 w-3" /> {data.locCtx.lang === 'korean' ? '접기' : 'Collapse'}
                </>
              ) : (
                <>
                  <ChevronDown className="h-3 w-3" /> {data.locCtx.lang === 'korean' ? '전문 보기' : 'Read more'}
                </>
              )}
            </button>
          )}
        </div>
      )}

      {data.immediateLines.length > 0 && (
        <div className="mt-3 rounded-lg bg-neutral-50 p-2.5 dark:bg-neutral-950/70">
          <div className="mb-1.5 flex items-center gap-1 text-[11px] font-semibold text-neutral-600 dark:text-neutral-300">
            <Zap className="h-3 w-3 text-amber-500" />
            <span>{data.ui.immediateEffects}</span>
          </div>
          <LineList
            lines={data.immediateLines.slice(0, 6)}
            locCtx={data.locCtx}
            onNavigateEvent={data.onNavigateEvent}
          />
        </div>
      )}

      {data.afterLines.length > 0 && (
        <div className="mt-2 rounded-lg bg-neutral-50 p-2.5 dark:bg-neutral-950/70">
          <div className="mb-1.5 flex items-center gap-1 text-[11px] font-semibold text-neutral-600 dark:text-neutral-300">
            <Sparkles className="h-3 w-3 text-blue-500" />
            <span>{data.ui.afterEffects}</span>
          </div>
          <LineList
            lines={data.afterLines.slice(0, 5)}
            locCtx={data.locCtx}
            onNavigateEvent={data.onNavigateEvent}
          />
        </div>
      )}
    </div>
  );
};

export const OptionNode: React.FC<NodeProps<Node<OptionNodeData>>> = ({
  data,
  targetPosition = Position.Left,
  sourcePosition = Position.Right,
}) => (
  <div
    className={`w-[340px] rounded-xl border bg-white p-3.5 shadow-xs dark:bg-neutral-900 ${
      data.historicalOption
        ? 'border-amber-300/90 ring-1 ring-amber-200/50 dark:border-amber-700/80 dark:ring-amber-900/40'
        : 'border-neutral-200/90 dark:border-neutral-800'
    }`}
  >
    <Handle type="target" position={targetPosition} isConnectable={false} className={handleCls} />
    {data.hasOutgoing && (
      <Handle type="source" position={sourcePosition} isConnectable={false} className={handleCls} />
    )}

    {/* Option Header */}
    <div className="flex items-start gap-2">
      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-neutral-900 text-xs font-bold text-white dark:bg-neutral-100 dark:text-neutral-950">
        {data.letter}
      </span>
      <div className="min-w-0 flex-1">
        <div className="text-sm font-semibold leading-snug text-neutral-900 dark:text-neutral-100">
          {data.title}
        </div>
        <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
          {data.historicalOption && (
            <span className="inline-flex items-center gap-0.5 rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
              <Star className="h-2.5 w-2.5 fill-current" />
              {data.ui.historicalOption}
            </span>
          )}
          {data.aiChance && (
            <span className="font-mono text-[10px] text-neutral-400">AI {data.aiChance}</span>
          )}
        </div>
      </div>
    </div>

    {/* Option-specific trigger condition */}
    {data.triggerLines.length > 0 && (
      <div className="mt-2.5 rounded-lg border border-amber-200/70 bg-amber-50/50 p-2 dark:border-amber-900/50 dark:bg-amber-950/20">
        <div className="mb-1 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
          {data.ui.optionTrigger}
        </div>
        <LineList
          lines={data.triggerLines}
          locCtx={data.locCtx}
          onNavigateEvent={data.onNavigateEvent}
        />
      </div>
    )}

    {/* Core Summary Badges (unlocks, societal shifts, stat changes) */}
    {data.summaryBadges.length > 0 && (
      <div className="mt-2.5 flex flex-wrap gap-1.5 border-t border-neutral-100 pt-2.5 dark:border-neutral-800">
        {data.summaryBadges.map((badge, idx) => {
          const h = humanizeSummaryBadge(data.locCtx, badge);
          if (h.entityRef) {
            return (
              <EntityBadge
                key={idx}
                entityRef={h.entityRef}
                locCtx={data.locCtx}
                label={h.label}
                detail={h.detail}
                icon={h.icon}
                tone={h.tone}
                onNavigateEvent={data.onNavigateEvent}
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
              {h.icon && <img src={h.icon} alt="" className="h-3.5 w-3.5 object-contain" />}
              <span>{h.label}</span>
              {h.detail && <span className="font-mono text-[10px] opacity-80">{h.detail}</span>}
            </span>
          );
        })}
      </div>
    )}

    {/* Remaining clean action lines */}
    {data.actionLines.length > 0 && (
      <div className="mt-2.5 border-t border-neutral-100 pt-2 dark:border-neutral-800">
        <LineList
          lines={data.actionLines}
          locCtx={data.locCtx}
          onNavigateEvent={data.onNavigateEvent}
        />
      </div>
    )}
  </div>
);

export const BranchNode: React.FC<NodeProps<Node<BranchNodeData>>> = ({
  data,
  targetPosition = Position.Left,
  sourcePosition = Position.Right,
}) => (
  <div
    className={`w-[300px] rounded-xl border bg-white p-3 shadow-xs dark:bg-neutral-900 ${
      data.branchKind === 'else'
        ? 'border-neutral-200 dark:border-neutral-800'
        : 'border-blue-200/90 dark:border-blue-900/60'
    }`}
  >
    <Handle type="target" position={targetPosition} isConnectable={false} className={handleCls} />
    {data.hasOutgoing && (
      <Handle type="source" position={sourcePosition} isConnectable={false} className={handleCls} />
    )}

    <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold text-blue-700 dark:text-blue-300">
      <GitBranch className="h-3.5 w-3.5" />
      <span>{data.title}</span>
    </div>

    {data.conditionLines.length > 0 && (
      <div className="mb-2 rounded-md bg-blue-50/60 p-2 dark:bg-blue-950/30">
        <LineList
          lines={data.conditionLines}
          locCtx={data.locCtx}
          onNavigateEvent={data.onNavigateEvent}
        />
      </div>
    )}

    {data.actionLines.length > 0 && (
      <LineList
        lines={data.actionLines}
        locCtx={data.locCtx}
        onNavigateEvent={data.onNavigateEvent}
      />
    )}
  </div>
);

export const FollowupNode: React.FC<NodeProps<Node<FollowupNodeData>>> = ({
  data,
  targetPosition = Position.Left,
}) => (
  <button
    type="button"
    onClick={() => data.onNavigateEvent(data.eventId)}
    className="group w-[250px] rounded-xl border border-indigo-200/90 bg-indigo-50/40 p-3 text-left shadow-xs transition-all hover:border-indigo-400 hover:bg-indigo-50 dark:border-indigo-900/70 dark:bg-indigo-950/30 dark:hover:border-indigo-600"
  >
    <Handle type="target" position={targetPosition} isConnectable={false} className={handleCls} />
    <div className="flex items-center justify-between gap-1 text-[10px] font-semibold text-indigo-600 dark:text-indigo-400">
      <span>
        {data.ui.followupEvent}
        {data.delay ? ` · ${data.delay}` : ''}
      </span>
      <ArrowUpRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
    </div>
    <div className="mt-1 text-xs font-semibold text-neutral-900 dark:text-neutral-100">
      {data.title}
    </div>
    <div className="mt-0.5 flex items-center gap-1.5 font-mono text-[10px] text-neutral-500 dark:text-neutral-400">
      <span>{data.eventId}</span>
      {data.scope && <span>· {data.scope}</span>}
    </div>
  </button>
);

export const FLOW_NODE_TYPES = {
  upstream: UpstreamNode,
  condition: ConditionNode,
  eventCore: EventCoreNode,
  option: OptionNode,
  branch: BranchNode,
  followup: FollowupNode,
};
