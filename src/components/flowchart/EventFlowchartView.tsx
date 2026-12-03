import React, { useEffect, useMemo, useState } from 'react';
import {
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
} from '@xyflow/react';
import {
  ArrowLeft,
  Check,
  Code2,
  Copy,
  Eye,
  EyeOff,
  LayoutList,
  Maximize2,
  MoveHorizontal,
  MoveVertical,
  Network,
  X,
} from 'lucide-react';
import type { EventDetail } from '../../../shared/types';
import type { UiStrings } from '../../lib/i18nUi';
import { formatLocPlain, type LocContext } from '../../lib/locFormatter';
import { EventStructuredView } from '../EventStructuredView';
import { buildEventFlowGraph, type LayoutDirection } from './buildEventGraph';
import { FLOW_NODE_TYPES } from './FlowNodes';

export type EventViewMode = 'card' | 'flowchart';

interface EventFlowchartViewProps {
  event: EventDetail;
  locCtx: LocContext;
  ui: UiStrings;
  theme: 'light' | 'dark';
  viewMode: EventViewMode;
  onViewModeChange: (mode: EventViewMode) => void;
  historyStack: string[];
  onBackToList: () => void;
  onNavigateEvent: (eventId: string) => void;
  onPopHistory: () => void;
}

const FlowCanvasInner: React.FC<{
  event: EventDetail;
  locCtx: LocContext;
  ui: UiStrings;
  theme: 'light' | 'dark';
  showInternal: boolean;
  direction: LayoutDirection;
  onNavigateEvent: (eventId: string) => void;
}> = ({ event, locCtx, ui, theme, showInternal, direction, onNavigateEvent }) => {
  const { fitView } = useReactFlow();

  const { nodes, edges } = useMemo(
    () =>
      buildEventFlowGraph(event, locCtx, ui, {
        showInternal,
        direction,
        onNavigateEvent,
      }),
    [event, locCtx, ui, showInternal, direction, onNavigateEvent]
  );

  useEffect(() => {
    const timer = window.setTimeout(() => {
      fitView({ padding: 0.14, duration: 220 });
    }, 30);
    return () => window.clearTimeout(timer);
  }, [event.id, showInternal, direction, fitView]);

  return (
    <ReactFlow
      nodes={nodes}
      edges={edges}
      nodeTypes={FLOW_NODE_TYPES}
      nodesConnectable={false}
      connectOnClick={false}
      fitView
      fitViewOptions={{ padding: 0.14 }}
      minZoom={0.2}
      maxZoom={1.6}
      proOptions={{ hideAttribution: true }}
    >
      <Background
        variant={BackgroundVariant.Dots}
        gap={18}
        size={1}
        color={theme === 'dark' ? '#3a3f4a' : '#e5e5e5'}
      />
      <Controls showInteractive={false} />
      <MiniMap
        pannable
        zoomable
        nodeColor={(n) => {
          if (n.type === 'eventCore') return theme === 'dark' ? '#e5e5e5' : '#171717';
          if (n.type === 'condition') return '#10b981';
          if (n.type === 'option') return '#3b82f6';
          if (n.type === 'followup' || n.type === 'upstream') return '#6366f1';
          return '#a3a3a3';
        }}
      />
    </ReactFlow>
  );
};

export const EventFlowchartView: React.FC<EventFlowchartViewProps> = ({
  event,
  locCtx,
  ui,
  theme,
  viewMode,
  onViewModeChange,
  historyStack,
  onBackToList,
  onNavigateEvent,
  onPopHistory,
}) => {
  const [showInternal, setShowInternal] = useState(false);
  const [direction, setDirection] = useState<LayoutDirection>('LR');
  const [showRawScript, setShowRawScript] = useState(false);
  const [copied, setCopied] = useState(false);

  const ko = locCtx.lang === 'korean';
  const title = formatLocPlain(locCtx, event.titleKey, true);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(event.rawScript);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // ignore clipboard restrictions
    }
  };

  return (
    <div className="flex h-full flex-col overflow-hidden bg-neutral-50/70 dark:bg-neutral-950">
      {/* Top detail toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-200/80 bg-white px-4 py-2.5 dark:border-neutral-800 dark:bg-neutral-900/90">
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={historyStack.length > 0 ? onPopHistory : onBackToList}
            className="inline-flex items-center gap-1 rounded-lg border border-neutral-200 bg-white px-2.5 py-1 text-xs font-medium text-neutral-700 transition-colors hover:bg-neutral-100 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-700"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{historyStack.length > 0 ? historyStack[historyStack.length - 1] : ui.backToList}</span>
          </button>

          {historyStack.length > 0 && (
            <button
              type="button"
              onClick={onBackToList}
              className="text-xs text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200"
            >
              {ui.backToList}
            </button>
          )}

          <div className="h-4 w-px bg-neutral-200 dark:bg-neutral-800" />

          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="truncate text-sm font-semibold text-neutral-900 dark:text-neutral-100">
                {title}
              </h1>
              <span className="shrink-0 rounded bg-neutral-100 px-1.5 py-0.5 font-mono text-[11px] text-neutral-500 dark:bg-neutral-800 dark:text-neutral-400">
                {event.id}
              </span>
            </div>
            <div className="truncate font-mono text-[10px] text-neutral-400">
              in_game/events/{event.sourceFile}
            </div>
          </div>
        </div>

        {/* Right view controls */}
        <div className="flex flex-wrap items-center gap-1.5">
          {/* Segmented View Mode Switcher: Card View (default) vs Flowchart View */}
          <div className="inline-flex items-center rounded-lg border border-neutral-200/90 bg-neutral-100/80 p-0.5 dark:border-neutral-700 dark:bg-neutral-950/80">
            <button
              type="button"
              onClick={() => onViewModeChange('card')}
              className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition-all ${
                viewMode === 'card'
                  ? 'bg-white text-neutral-950 shadow-xs dark:bg-neutral-800 dark:text-neutral-50'
                  : 'text-neutral-500 hover:text-neutral-800 dark:text-neutral-400 dark:hover:text-neutral-200'
              }`}
            >
              <LayoutList className="h-3.5 w-3.5" />
              <span>{ko ? '카드 뷰' : 'Card view'}</span>
            </button>
            <button
              type="button"
              onClick={() => onViewModeChange('flowchart')}
              className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition-all ${
                viewMode === 'flowchart'
                  ? 'bg-white text-neutral-950 shadow-xs dark:bg-neutral-800 dark:text-neutral-50'
                  : 'text-neutral-500 hover:text-neutral-800 dark:text-neutral-400 dark:hover:text-neutral-200'
              }`}
            >
              <Network className="h-3.5 w-3.5" />
              <span>{ko ? '플로우차트' : 'Flowchart'}</span>
            </button>
          </div>

          {/* Clean View vs Internal Logic toggle */}
          <button
            type="button"
            onClick={() => setShowInternal((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
              showInternal
                ? 'border-blue-600 bg-blue-600 text-white dark:border-blue-500 dark:bg-blue-500'
                : 'border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-100 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-700'
            }`}
          >
            {showInternal ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
            <span>{showInternal ? ui.showInternal : ui.cleanView}</span>
          </button>

          {/* Layout direction toggle (only in Flowchart mode) */}
          {viewMode === 'flowchart' && (
            <button
              type="button"
              onClick={() => setDirection((d) => (d === 'LR' ? 'TB' : 'LR'))}
              className="inline-flex items-center gap-1 rounded-lg border border-neutral-200 bg-white px-2.5 py-1 text-xs font-medium text-neutral-700 transition-colors hover:bg-neutral-100 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-700"
              title={direction === 'LR' ? ui.layoutVertical : ui.layoutHorizontal}
            >
              {direction === 'LR' ? (
                <MoveHorizontal className="h-3.5 w-3.5" />
              ) : (
                <MoveVertical className="h-3.5 w-3.5" />
              )}
              <span className="hidden sm:inline">
                {direction === 'LR' ? ui.layoutHorizontal : ui.layoutVertical}
              </span>
            </button>
          )}

          {/* Raw Script drawer toggle */}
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
            <span>{ui.rawScript}</span>
          </button>
        </div>
      </div>

      {/* Main Content (Card View or Flowchart Canvas) + optional Raw Script drawer */}
      <div className="relative flex flex-1 overflow-hidden">
        <div className="flex-1 overflow-hidden">
          {viewMode === 'card' ? (
            <EventStructuredView
              event={event}
              locCtx={locCtx}
              ui={ui}
              showInternal={showInternal}
              onNavigateEvent={onNavigateEvent}
            />
          ) : (
            <ReactFlowProvider>
              <FlowCanvasInner
                event={event}
                locCtx={locCtx}
                ui={ui}
                theme={theme}
                showInternal={showInternal}
                direction={direction}
                onNavigateEvent={onNavigateEvent}
              />
            </ReactFlowProvider>
          )}
        </div>

        {/* Raw Script Slide-over Drawer */}
        {showRawScript && (
          <div className="flex w-full max-w-md flex-col border-l border-neutral-200 bg-white shadow-xl dark:border-neutral-800 dark:bg-neutral-900">
            <div className="flex items-center justify-between border-b border-neutral-200 px-3.5 py-2.5 dark:border-neutral-800">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-neutral-700 dark:text-neutral-200">
                <Code2 className="h-3.5 w-3.5" />
                <span>{ui.rawScript}</span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex items-center gap-1 rounded-md border border-neutral-200 px-2 py-1 text-[11px] font-medium text-neutral-600 hover:bg-neutral-100 dark:border-neutral-700 dark:text-neutral-300 dark:hover:bg-neutral-800"
                >
                  {copied ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                  <span>{copied ? ui.copied : ui.copyScript}</span>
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
              {event.rawScript}
            </pre>
          </div>
        )}
      </div>

      {/* Subtle hint bar at bottom (flowchart mode only) */}
      {viewMode === 'flowchart' && (
        <div className="flex items-center justify-between border-t border-neutral-200/70 bg-white/80 px-4 py-1 text-[11px] text-neutral-400 dark:border-neutral-800/80 dark:bg-neutral-900/70">
          <span className="inline-flex items-center gap-1">
            <Maximize2 className="h-3 w-3" />
            {ko
              ? '드래그하여 이동 · 마우스 휠로 확대/축소 · 해금/가치관 배지에 마우스를 올리면 상세 효과 확인'
              : 'Drag to pan · Scroll to zoom · Hover unlock/societal badges for full modifiers'}
          </span>
        </div>
      )}
    </div>
  );
};
