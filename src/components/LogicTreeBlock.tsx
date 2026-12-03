import React from 'react';
import type { LogicNode } from '../../shared/types';
import { humanizeLogicLeaf, humanizeScope } from '../lib/astHumanizer';
import type { LocContext } from '../lib/locFormatter';
import { EntityBadge } from './EntityTooltip';

interface LogicTreeBlockProps {
  node: LogicNode;
  locCtx: LocContext;
  onOpenEvent: (eventId: string) => void;
  showInternal?: boolean;
  depth?: number;
}

export const LogicTreeBlock: React.FC<LogicTreeBlockProps> = ({
  node,
  locCtx,
  onOpenEvent,
  showInternal = false,
  depth = 0,
}) => {
  const ko = locCtx.lang === 'korean';

  if (node.isPlumbing && !showInternal) return null;

  if (node.kind === 'leaf') {
    const h = humanizeLogicLeaf(locCtx, node);
    return (
      <div
        className={`flex items-start gap-1.5 text-xs leading-relaxed ${
          node.isPlumbing
            ? 'text-neutral-400 dark:text-neutral-500'
            : 'text-neutral-700 dark:text-neutral-300'
        }`}
      >
        <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-current opacity-50" />
        <div className="min-w-0 flex-1 break-words">
          <span>{h.text}</span>
          {h.entityRef && (
            <span className="ml-1.5 inline-block align-middle">
              <EntityBadge
                entityRef={h.entityRef}
                locCtx={locCtx}
                compact
                onNavigateEvent={onOpenEvent}
              />
            </span>
          )}
        </div>
      </div>
    );
  }

  if (node.kind === 'scope') {
    const visibleChildren = (node.children ?? []).filter((ch) => showInternal || !ch.isPlumbing);
    if (visibleChildren.length === 0) return null;
    const scopeName = humanizeScope(locCtx, node.scope ?? '');
    return (
      <div className="rounded-lg border border-indigo-200/70 bg-indigo-50/40 p-2.5 dark:border-indigo-900/50 dark:bg-indigo-950/25">
        <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold text-indigo-700 dark:text-indigo-300">
          <span className="rounded bg-indigo-100 px-1.5 py-0.5 font-mono text-[10px] dark:bg-indigo-900/70">
            SCOPE
          </span>
          <span>{scopeName}</span>
        </div>
        <div className="space-y-1.5 pl-1">
          {visibleChildren.map((ch, idx) => (
            <LogicTreeBlock
              key={idx}
              node={ch}
              locCtx={locCtx}
              onOpenEvent={onOpenEvent}
              showInternal={showInternal}
              depth={depth + 1}
            />
          ))}
        </div>
      </div>
    );
  }

  const op = node.op ?? 'AND';
  const visibleChildren = (node.children ?? []).filter((ch) => showInternal || !ch.isPlumbing);
  if (visibleChildren.length === 0) return null;

  if (op === 'AND' && depth === 0) {
    return (
      <div className="space-y-2">
        {visibleChildren.map((ch, idx) => (
          <LogicTreeBlock
            key={idx}
            node={ch}
            locCtx={locCtx}
            onOpenEvent={onOpenEvent}
            showInternal={showInternal}
            depth={depth + 1}
          />
        ))}
      </div>
    );
  }

  const palette =
    op === 'OR'
      ? {
          box: 'border-amber-200/80 bg-amber-50/40 dark:border-amber-900/50 dark:bg-amber-950/20',
          pill: 'bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-200',
          label: ko ? '하나 이상 충족 (OR)' : 'At least one (OR)',
        }
      : op === 'NOT' || op === 'NOR' || op === 'NAND'
        ? {
            box: 'border-rose-200/80 bg-rose-50/40 dark:border-rose-900/50 dark:bg-rose-950/20',
            pill: 'bg-rose-100 text-rose-800 dark:bg-rose-900/60 dark:text-rose-200',
            label: ko ? `조건 불충족 (${op})` : `Must NOT meet (${op})`,
          }
        : {
            box: 'border-emerald-200/80 bg-emerald-50/35 dark:border-emerald-900/50 dark:bg-emerald-950/20',
            pill: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-200',
            label: ko ? '모두 충족 (AND)' : 'All must hold (AND)',
          };

  return (
    <div className={`rounded-lg border p-2.5 ${palette.box}`}>
      <div className="mb-1.5 flex items-center gap-1.5">
        <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${palette.pill}`}>
          {palette.label}
        </span>
      </div>
      <div className="space-y-1.5 pl-1">
        {visibleChildren.map((ch, idx) => (
          <LogicTreeBlock
            key={idx}
            node={ch}
            locCtx={locCtx}
            onOpenEvent={onOpenEvent}
            showInternal={showInternal}
            depth={depth + 1}
          />
        ))}
      </div>
    </div>
  );
};
