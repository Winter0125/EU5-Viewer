import dagre from '@dagrejs/dagre';
import { MarkerType, Position, type Edge, type Node } from '@xyflow/react';
import type {
  EffectNode,
  EffectSummaryBadge,
  EntityRef,
  EventDetail,
  LogicNode,
} from '../../../shared/types';
import {
  humanizeEffectLeaf,
  humanizeLogicLeaf,
  humanizeScope,
  type HumanizedLine,
} from '../../lib/astHumanizer';
import type { UiStrings } from '../../lib/i18nUi';
import { formatLocPlain, getEntityName, type LocContext } from '../../lib/locFormatter';

export type LayoutDirection = 'LR' | 'TB';

export interface UpstreamNodeData extends Record<string, unknown> {
  kind: 'upstream';
  events: Array<{ id: string; title: string }>;
  onActions: string[];
  locCtx: LocContext;
  ui: UiStrings;
  onNavigateEvent: (eventId: string) => void;
}

export interface ConditionNodeData extends Record<string, unknown> {
  kind: 'condition';
  title: string;
  op: 'AND' | 'OR' | 'NOT' | 'NAND' | 'NOR' | 'CALC_TRUE_IF' | 'SCOPE';
  scopeLabel?: string;
  count?: string;
  lines: HumanizedLine[];
  locCtx: LocContext;
  onNavigateEvent: (eventId: string) => void;
}

export interface EventCoreNodeData extends Record<string, unknown> {
  kind: 'eventCore';
  event: EventDetail;
  title: string;
  desc: string;
  immediateLines: HumanizedLine[];
  afterLines: HumanizedLine[];
  locCtx: LocContext;
  ui: UiStrings;
  onNavigateEvent: (eventId: string) => void;
}

export interface OptionNodeData extends Record<string, unknown> {
  kind: 'option';
  letter: string;
  title: string;
  historicalOption?: boolean;
  aiChance?: string;
  triggerLines: HumanizedLine[];
  summaryBadges: EffectSummaryBadge[];
  actionLines: HumanizedLine[];
  hasOutgoing?: boolean;
  locCtx: LocContext;
  ui: UiStrings;
  onNavigateEvent: (eventId: string) => void;
}

export interface BranchNodeData extends Record<string, unknown> {
  kind: 'branch';
  branchKind: 'if' | 'else_if' | 'else' | 'random' | 'scope';
  title: string;
  conditionLines: HumanizedLine[];
  actionLines: HumanizedLine[];
  hasOutgoing?: boolean;
  locCtx: LocContext;
  ui: UiStrings;
  onNavigateEvent: (eventId: string) => void;
}

export interface FollowupNodeData extends Record<string, unknown> {
  kind: 'followup';
  eventId: string;
  title: string;
  delay?: string;
  silent?: boolean;
  scope?: string;
  locCtx: LocContext;
  ui: UiStrings;
  onNavigateEvent: (eventId: string) => void;
}

export type FlowNodeData =
  | UpstreamNodeData
  | ConditionNodeData
  | EventCoreNodeData
  | OptionNodeData
  | BranchNodeData
  | FollowupNodeData;

function flattenLogicLines(
  node: LogicNode | null | undefined,
  ctx: LocContext,
  showInternal: boolean,
  prefix = ''
): HumanizedLine[] {
  if (!node) return [];
  if (node.isPlumbing && !showInternal) return [];

  if (node.kind === 'leaf') {
    const h = humanizeLogicLeaf(ctx, node);
    return [{ ...h, text: prefix ? `${prefix}${h.text}` : h.text }];
  }

  if (node.kind === 'scope') {
    const scopeName = humanizeScope(ctx, node.scope ?? '');
    const out: HumanizedLine[] = [];
    for (const ch of node.children ?? []) {
      out.push(...flattenLogicLines(ch, ctx, showInternal, `${scopeName} → `));
    }
    return out;
  }

  // Group
  const op = node.op ?? 'AND';
  const opTag =
    op === 'NOT' || op === 'NOR'
      ? ctx.lang === 'korean'
        ? '[불충족] '
        : '[NOT] '
      : op === 'OR'
        ? ctx.lang === 'korean'
          ? '[택1] '
          : '[OR] '
        : '';

  const out: HumanizedLine[] = [];
  for (const ch of node.children ?? []) {
    out.push(...flattenLogicLines(ch, ctx, showInternal, `${prefix}${opTag}`));
  }
  return out;
}

function collectFlatEffectLines(
  effects: EffectNode[],
  ctx: LocContext,
  showInternal: boolean
): {
  lines: HumanizedLine[];
  branches: EffectNode[];
  followups: Array<{ eventId: string; delay?: string; silent?: boolean; scope?: string }>;
} {
  const lines: HumanizedLine[] = [];
  const branches: EffectNode[] = [];
  const followups: Array<{ eventId: string; delay?: string; silent?: boolean; scope?: string }> = [];

  const visit = (list: EffectNode[], scopePrefix = '') => {
    for (const eff of list) {
      if (eff.isPlumbing && !showInternal) continue;

      if (eff.kind === 'hidden') {
        if (!showInternal) {
          // Unwrap hidden_effect: still show meaningful non-plumbing children (e.g. triggered events)
          visit(eff.children ?? [], scopePrefix);
        } else {
          visit(eff.children ?? [], `${scopePrefix}[hidden] `);
        }
        continue;
      }

      if (eff.kind === 'trigger_event' && eff.triggeredEventId) {
        followups.push({
          eventId: eff.triggeredEventId,
          delay: eff.delay,
          silent: eff.silent,
          scope: eff.scope,
        });
        continue;
      }

      if (eff.kind === 'if' || eff.kind === 'else_if' || eff.kind === 'else' || eff.kind === 'random') {
        // Check if this branch has any visible non-plumbing content
        const hasVisibleContent = (n: EffectNode): boolean => {
          if (n.isPlumbing && !showInternal) return false;
          if (n.kind === 'trigger_event') return true;
          if (n.kind === 'action' || n.kind === 'scripted' || n.kind === 'tooltip') return true;
          if ((n.children ?? []).some(hasVisibleContent)) return true;
          if (n.elseBranch && hasVisibleContent(n.elseBranch)) return true;
          return false;
        };
        if (hasVisibleContent(eff)) {
          branches.push(eff);
        }
        continue;
      }

      if (eff.kind === 'tooltip') {
        if (eff.tooltipKey) {
          const h = humanizeEffectLeaf(ctx, eff);
          lines.push({ ...h, text: scopePrefix ? `${scopePrefix}${h.text}` : h.text });
        }
        if (eff.children) {
          // Only descend into tooltip's children for followups/branches or when showInternal is on
          for (const ch of eff.children) {
            if (ch.kind === 'trigger_event' && ch.triggeredEventId) {
              followups.push({
                eventId: ch.triggeredEventId,
                delay: ch.delay,
                silent: ch.silent,
                scope: ch.scope,
              });
            } else if (showInternal) {
              visit([ch], scopePrefix);
            }
          }
        }
        continue;
      }

      if (eff.kind === 'scope') {
        const sLabel = humanizeScope(ctx, eff.scope ?? '');
        const sub = collectFlatEffectLines(eff.children ?? [], ctx, showInternal);
        for (const l of sub.lines) {
          lines.push({ ...l, text: `${scopePrefix}${sLabel}: ${l.text}` });
        }
        followups.push(...sub.followups);
        branches.push(...sub.branches);
        continue;
      }

      const h = humanizeEffectLeaf(ctx, eff);
      lines.push({ ...h, text: scopePrefix ? `${scopePrefix}${h.text}` : h.text });
    }
  };

  visit(effects);

  // Deduplicate followups by eventId
  const uniqueFollowups = followups.filter(
    (f, i, arr) => arr.findIndex((x) => x.eventId === f.eventId) === i
  );

  return { lines, branches, followups: uniqueFollowups };
}

function estimateNodeSize(node: Node<FlowNodeData>): { width: number; height: number } {
  const d = node.data;
  switch (d.kind) {
    case 'upstream':
      return {
        width: 260,
        height: 68 + Math.min(d.events.length + d.onActions.length, 8) * 28,
      };
    case 'condition':
      return {
        width: 300,
        height: 66 + Math.min(d.lines.length, 10) * 28,
      };
    case 'eventCore': {
      const descLines = Math.min(Math.ceil((d.desc?.length ?? 0) / 42), 7);
      const immLines = Math.min(d.immediateLines.length + d.afterLines.length, 6);
      return {
        width: 360,
        height: 118 + descLines * 19 + (immLines > 0 ? 34 + immLines * 24 : 0),
      };
    }
    case 'option': {
      const badgeRows = Math.ceil(Math.min(d.summaryBadges.length, 12) / 2);
      const actLines = Math.min(d.actionLines.length, 8);
      const trigLines = Math.min(d.triggerLines.length, 4);
      return {
        width: 340,
        height:
          90 +
          badgeRows * 30 +
          (trigLines > 0 ? 28 + trigLines * 22 : 0) +
          (actLines > 0 ? 16 + actLines * 24 : 0),
      };
    }
    case 'branch':
      return {
        width: 300,
        height:
          72 +
          Math.min(d.conditionLines.length, 5) * 24 +
          Math.min(d.actionLines.length, 6) * 24,
      };
    case 'followup':
      return { width: 250, height: 84 };
  }
}

export function buildEventFlowGraph(
  event: EventDetail,
  locCtx: LocContext,
  ui: UiStrings,
  options: {
    showInternal: boolean;
    direction: LayoutDirection;
    onNavigateEvent: (eventId: string) => void;
  }
): { nodes: Node<FlowNodeData>[]; edges: Edge[] } {
  const { showInternal, direction, onNavigateEvent } = options;
  const nodes: Node<FlowNodeData>[] = [];
  const edges: Edge[] = [];
  let idCounter = 0;
  const nextId = (prefix: string) => `${prefix}_${++idCounter}`;

  const edgeDefaults = {
    type: 'smoothstep',
    markerEnd: { type: MarkerType.ArrowClosed, width: 14, height: 14 },
  };

  // 1. Core Event Node
  const coreId = 'event_core';
  const imm = collectFlatEffectLines(event.immediate, locCtx, showInternal);
  const aft = collectFlatEffectLines(event.after, locCtx, showInternal);
  const title = formatLocPlain(locCtx, event.titleKey, true);
  const desc = formatLocPlain(locCtx, event.descKey, true);

  nodes.push({
    id: coreId,
    type: 'eventCore',
    position: { x: 0, y: 0 },
    data: {
      kind: 'eventCore',
      event,
      title,
      desc,
      immediateLines: imm.lines,
      afterLines: aft.lines,
      locCtx,
      ui,
      onNavigateEvent,
    },
  });

  // 2. Upstream callers node (if any)
  if (event.triggeredByEvents.length > 0 || event.triggeredByOnActions.length > 0) {
    const upId = 'upstream_callers';
    nodes.push({
      id: upId,
      type: 'upstream',
      position: { x: 0, y: 0 },
      data: {
        kind: 'upstream',
        events: event.triggeredByEvents.slice(0, 10).map((evId) => ({
          id: evId,
          title: getEntityName(locCtx, 'event', evId),
        })),
        onActions: event.triggeredByOnActions.slice(0, 6),
        locCtx,
        ui,
        onNavigateEvent,
      },
    });
    edges.push({
      ...edgeDefaults,
      id: `e_${upId}_${coreId}`,
      source: upId,
      target: coreId,
      style: { stroke: '#6366f1', strokeWidth: 1.5, strokeDasharray: '4 3' },
    });
  }

  // 3. Trigger Condition Nodes (smart split: top-level complex OR/NOT/Scope blocks become dedicated condition cards!)
  if (event.trigger) {
    const topChildren =
      event.trigger.kind === 'group' && event.trigger.op === 'AND'
        ? event.trigger.children ?? []
        : [event.trigger];

    const simpleLeaves: HumanizedLine[] = [];
    const complexGroups: LogicNode[] = [];

    for (const ch of topChildren) {
      if (ch.isPlumbing && !showInternal) continue;
      if (ch.kind === 'leaf') {
        simpleLeaves.push(humanizeLogicLeaf(locCtx, ch));
      } else if (ch.kind === 'group' || ch.kind === 'scope') {
        complexGroups.push(ch);
      }
    }

    if (simpleLeaves.length > 0) {
      const condId = nextId('cond');
      nodes.push({
        id: condId,
        type: 'condition',
        position: { x: 0, y: 0 },
        data: {
          kind: 'condition',
          title: ui.triggerConditions,
          op: 'AND',
          lines: simpleLeaves,
          locCtx,
          onNavigateEvent,
        },
      });
      edges.push({
        ...edgeDefaults,
        id: `e_${condId}_${coreId}`,
        source: condId,
        target: coreId,
        style: { stroke: '#10b981', strokeWidth: 1.6 },
      });
    }

    // Create clean separate cards for complex OR / NOT / Scope blocks instead of nesting 5 vertical bars!
    for (const grp of complexGroups.slice(0, 6)) {
      const lines = flattenLogicLines(
        grp.kind === 'scope' ? { kind: 'group', op: 'AND', children: grp.children } : grp,
        locCtx,
        showInternal
      );
      if (lines.length === 0) continue;

      const condId = nextId('cond_grp');
      const isScope = grp.kind === 'scope';
      const op = isScope ? 'SCOPE' : grp.op ?? 'AND';
      const scopeLabel = isScope ? humanizeScope(locCtx, grp.scope ?? '') : undefined;

      const ko = locCtx.lang === 'korean';
      const grpTitle = isScope
        ? scopeLabel ?? ui.triggerConditions
        : op === 'OR'
          ? ko
            ? '다음 중 하나 이상 충족 (OR)'
            : 'At least one (OR)'
          : op === 'NOT' || op === 'NOR'
            ? ko
              ? '다음 조건 불충족 (NOT)'
              : 'Must NOT meet (NOT)'
            : op === 'NAND'
              ? ko
                ? '모두 충족하면 안 됨 (NAND)'
                : 'Not all (NAND)'
              : ui.triggerConditions;

      nodes.push({
        id: condId,
        type: 'condition',
        position: { x: 0, y: 0 },
        data: {
          kind: 'condition',
          title: grpTitle,
          op,
          scopeLabel,
          count: grp.count,
          lines: lines.slice(0, 12),
          locCtx,
          onNavigateEvent,
        },
      });

      const stroke =
        op === 'OR'
          ? '#f59e0b'
          : op === 'NOT' || op === 'NOR' || op === 'NAND'
            ? '#f43f5e'
            : op === 'SCOPE'
              ? '#6366f1'
              : '#10b981';

      edges.push({
        ...edgeDefaults,
        id: `e_${condId}_${coreId}`,
        source: condId,
        target: coreId,
        style: { stroke, strokeWidth: 1.6 },
      });
    }
  }

  // Immediate follow-up events (if any)
  for (const f of imm.followups.slice(0, 4)) {
    const fId = nextId('followup');
    nodes.push({
      id: fId,
      type: 'followup',
      position: { x: 0, y: 0 },
      data: {
        kind: 'followup',
        eventId: f.eventId,
        title: getEntityName(locCtx, 'event', f.eventId),
        delay: f.delay,
        silent: f.silent,
        scope: f.scope ? humanizeScope(locCtx, f.scope) : undefined,
        locCtx,
        ui,
        onNavigateEvent,
      },
    });
    edges.push({
      ...edgeDefaults,
      id: `e_${coreId}_${fId}`,
      source: coreId,
      target: fId,
      label: f.delay ?? (locCtx.lang === 'korean' ? '즉시' : 'Immediate'),
      style: { stroke: '#6366f1', strokeWidth: 1.5, strokeDasharray: '4 3' },
    });
  }

  // 4. Option Nodes + Conditional Branch Nodes + Follow-up Event Nodes
  event.options.forEach((opt, idx) => {
    const optNodeId = `option_${idx}`;
    const letter = String.fromCharCode(65 + idx);
    const optTitle = formatLocPlain(locCtx, opt.nameKey, true);
    const triggerLines = flattenLogicLines(opt.trigger, locCtx, showInternal);
    const collected = collectFlatEffectLines(opt.effects, locCtx, showInternal);

    // Filter out action lines that are already cleanly shown as summary badges to eliminate duplicate noise!
    const badgeEntityKeys = new Set(
      opt.summaryBadges
        .filter((b) => b.entityRef)
        .map((b) => `${b.entityRef!.kind}:${b.entityRef!.id}`)
    );
    const hasStatOrDipBadges = opt.summaryBadges.some(
      (b) => b.category === 'stat' || b.category === 'diplomacy'
    );
    const dedupedActions = collected.lines.filter((line) => {
      if (showInternal) return true;
      if (line.entityRef && badgeEntityKeys.has(`${line.entityRef.kind}:${line.entityRef.id}`)) {
        return false;
      }
      if (
        hasStatOrDipBadges &&
        (line.badgeTag === '수치' ||
          line.badgeTag === 'Stat' ||
          line.badgeTag === '외교' ||
          line.badgeTag === 'Diplomacy')
      ) {
        return false;
      }
      return true;
    });

    const hasOutgoing = collected.branches.length > 0 || collected.followups.length > 0;

    nodes.push({
      id: optNodeId,
      type: 'option',
      position: { x: 0, y: 0 },
      data: {
        kind: 'option',
        letter,
        title: optTitle,
        historicalOption: opt.historicalOption,
        aiChance: opt.aiChance,
        triggerLines,
        summaryBadges: opt.summaryBadges,
        actionLines: dedupedActions.slice(0, 10),
        hasOutgoing,
        locCtx,
        ui,
        onNavigateEvent,
      },
    });

    edges.push({
      ...edgeDefaults,
      id: `e_${coreId}_${optNodeId}`,
      source: coreId,
      target: optNodeId,
      style: {
        stroke: opt.historicalOption ? '#d97706' : '#737373',
        strokeWidth: opt.historicalOption ? 2 : 1.5,
      },
    });

    // Conditional branches spawned from this option
    const addBranchChain = (parentId: string, branch: EffectNode, depth = 0) => {
      if (depth > 2) return;
      const bId = nextId('branch');
      const condLines = flattenLogicLines(branch.condition, locCtx, showInternal).slice(0, 5);
      const sub = collectFlatEffectLines(branch.children ?? [], locCtx, showInternal);

      const branchKind: BranchNodeData['branchKind'] =
        branch.kind === 'else'
          ? 'else'
          : branch.kind === 'else_if'
            ? 'else_if'
            : branch.kind === 'random'
              ? 'random'
              : 'if';

      const bTitle =
        branchKind === 'else'
          ? ui.otherwise
          : branchKind === 'random'
            ? locCtx.lang === 'korean'
              ? '확률 분기'
              : 'Random outcome'
            : ui.conditionMet;

      nodes.push({
        id: bId,
        type: 'branch',
        position: { x: 0, y: 0 },
        data: {
          kind: 'branch',
          branchKind,
          title: bTitle,
          conditionLines: condLines,
          actionLines: sub.lines.slice(0, 8),
          hasOutgoing: sub.followups.length > 0,
          locCtx,
          ui,
          onNavigateEvent,
        },
      });

      edges.push({
        ...edgeDefaults,
        id: `e_${parentId}_${bId}`,
        source: parentId,
        target: bId,
        style: {
          stroke: branchKind === 'else' ? '#a3a3a3' : '#3b82f6',
          strokeWidth: 1.5,
        },
      });

      // Follow-up events inside this branch
      for (const f of sub.followups.slice(0, 3)) {
        const fId = nextId('followup');
        nodes.push({
          id: fId,
          type: 'followup',
          position: { x: 0, y: 0 },
          data: {
            kind: 'followup',
            eventId: f.eventId,
            title: getEntityName(locCtx, 'event', f.eventId),
            delay: f.delay,
            silent: f.silent,
            scope: f.scope ? humanizeScope(locCtx, f.scope) : undefined,
            locCtx,
            ui,
            onNavigateEvent,
          },
        });
        edges.push({
          ...edgeDefaults,
          id: `e_${bId}_${fId}`,
          source: bId,
          target: fId,
          label: f.delay,
          style: { stroke: '#6366f1', strokeWidth: 1.5 },
        });
      }

      if (branch.elseBranch) {
        addBranchChain(parentId, branch.elseBranch, depth + 1);
      }
    };

    for (const br of collected.branches.slice(0, 4)) {
      addBranchChain(optNodeId, br);
    }

    // Direct follow-up events triggered by this option
    for (const f of collected.followups.slice(0, 4)) {
      const fId = nextId('followup');
      nodes.push({
        id: fId,
        type: 'followup',
        position: { x: 0, y: 0 },
        data: {
          kind: 'followup',
          eventId: f.eventId,
          title: getEntityName(locCtx, 'event', f.eventId),
          delay: f.delay,
          silent: f.silent,
          scope: f.scope ? humanizeScope(locCtx, f.scope) : undefined,
          locCtx,
          ui,
          onNavigateEvent,
        },
      });
      edges.push({
        ...edgeDefaults,
        id: `e_${optNodeId}_${fId}`,
        source: optNodeId,
        target: fId,
        label: f.delay,
        style: { stroke: '#6366f1', strokeWidth: 1.6 },
      });
    }
  });

  // 5. Auto-layout via Dagre
  const g = new dagre.graphlib.Graph();
  g.setDefaultEdgeLabel(() => ({}));
  g.setGraph({
    rankdir: direction,
    nodesep: direction === 'LR' ? 28 : 36,
    ranksep: direction === 'LR' ? 68 : 54,
    marginx: 24,
    marginy: 24,
  });

  const sizes = new Map<string, { width: number; height: number }>();
  for (const n of nodes) {
    const sz = estimateNodeSize(n);
    sizes.set(n.id, sz);
    g.setNode(n.id, sz);
  }
  for (const e of edges) {
    g.setEdge(e.source, e.target);
  }

  dagre.layout(g);

  const isHorizontal = direction === 'LR';
  const positionedNodes = nodes.map((n) => {
    const pos = g.node(n.id);
    const sz = sizes.get(n.id)!;
    return {
      ...n,
      targetPosition: isHorizontal ? Position.Left : Position.Top,
      sourcePosition: isHorizontal ? Position.Right : Position.Bottom,
      position: {
        x: pos.x - sz.width / 2,
        y: pos.y - sz.height / 2,
      },
    };
  });

  return { nodes: positionedNodes, edges };
}
