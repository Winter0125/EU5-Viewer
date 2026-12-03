import React, { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { DlcBadge } from './DlcBadge';
import type { EntityRef, ModifierEntry } from '../../shared/types';
import {
  formatModifierEntry,
  getEntityDesc,
  getEntityName,
  type LocContext,
} from '../lib/locFormatter';

interface EntityBadgeProps {
  entityRef: EntityRef;
  locCtx: LocContext;
  label?: string;
  detail?: string;
  icon?: string;
  tone?: 'positive' | 'negative' | 'neutral';
  compact?: boolean;
  onNavigateEvent?: (eventId: string) => void;
}

const KIND_LABELS_KO: Record<EntityRef['kind'], string> = {
  law: '법률',
  policy: '정책',
  government_reform: '정부 개혁',
  estate_privilege: '계층 특권',
  societal_value: '사회적 가치관',
  modifier: '모디파이어',
  building: '건물',
  advance: '발전',
  unit: '유닛',
  country: '국가',
  culture: '문화',
  religion: '종교',
  estate: '계층',
  age: '시대',
  parliament_issue: '의회 안건',
  cabinet_action: '내각 행동',
  religious_aspect: '종교 양상',
  heir_selection: '후계자 선출',
  event: '이벤트',
};

function getEntityDetails(locCtx: LocContext, ref: EntityRef): {
  icon?: string;
  dlc?: string;
  meta?: string;
  modifiers?: ModifierEntry[];
  leftTitle?: string;
  leftModifiers?: ModifierEntry[];
  rightTitle?: string;
  rightModifiers?: ModifierEntry[];
} {
  const e = locCtx.entities;
  switch (ref.kind) {
    case 'law': {
      const item = e.laws[ref.id];
      return {
        icon: item?.icon,
        dlc: item?.dlc,
        meta: item
          ? [item.category, item.govGroup, `${item.policies.length} policies`]
              .filter(Boolean)
              .join(' · ')
          : undefined,
      };
    }
    case 'policy': {
      const item = e.policies[ref.id];
      const lawName = item?.lawId ? getEntityName(locCtx, 'law', item.lawId) : undefined;
      return {
        icon: item?.lawId ? e.laws[item.lawId]?.icon : undefined,
        dlc: item?.dlc,
        meta: lawName ? `${locCtx.lang === 'korean' ? '소속 법률' : 'Law'}: ${lawName}` : undefined,
        modifiers: item?.modifiers,
      };
    }
    case 'government_reform': {
      const item = e.government_reforms[ref.id];
      return {
        icon: item?.icon,
        dlc: item?.dlc,
        meta: [
          item?.age ? getEntityName(locCtx, 'age', item.age) : undefined,
          item?.government,
        ]
          .filter(Boolean)
          .join(' · '),
        modifiers: item?.modifiers,
      };
    }
    case 'estate_privilege': {
      const item = e.estate_privileges[ref.id];
      return {
        icon: item?.icon,
        dlc: item?.dlc,
        meta: item?.estate ? getEntityName(locCtx, 'estate', item.estate) : undefined,
        modifiers: item?.modifiers,
      };
    }
    case 'societal_value': {
      const item = e.societal_values[ref.id];
      if (!item) return {};
      return {
        icon: item.leftIcon ?? item.rightIcon,
        leftTitle: getEntityName(locCtx, 'societal_value', item.leftId),
        leftModifiers: item.leftModifiers,
        rightTitle: getEntityName(locCtx, 'societal_value', item.rightId),
        rightModifiers: item.rightModifiers,
      };
    }
    case 'modifier': {
      const item = e.modifiers[ref.id];
      return {
        icon: item?.icon,
        dlc: item?.dlc,
        modifiers: item?.modifiers,
      };
    }
    case 'building':
      return { dlc: e.buildings[ref.id]?.dlc, modifiers: e.buildings[ref.id]?.modifiers };
    case 'advance':
      return { dlc: e.advances[ref.id]?.dlc, modifiers: e.advances[ref.id]?.modifiers };
    case 'unit':
      return { dlc: e.units[ref.id]?.dlc, modifiers: e.units[ref.id]?.modifiers };
    default:
      return {};
  }
}

export const EntityBadge: React.FC<EntityBadgeProps> = ({
  entityRef,
  locCtx,
  label,
  detail,
  icon,
  tone = 'neutral',
  compact = false,
  onNavigateEvent,
}) => {
  const [hoverRect, setHoverRect] = useState<DOMRect | null>(null);
  const triggerRef = useRef<HTMLSpanElement | null>(null);

  const displayName = label ?? getEntityName(locCtx, entityRef.kind, entityRef.id);
  const info = getEntityDetails(locCtx, entityRef);
  const resolvedIcon = icon ?? info.icon;
  const desc = getEntityDesc(locCtx, entityRef.kind, entityRef.id);

  const isClickableEvent = entityRef.kind === 'event' && Boolean(onNavigateEvent);

  const toneClasses =
    tone === 'positive'
      ? 'bg-emerald-50 text-emerald-800 border-emerald-200/80 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/60'
      : tone === 'negative'
        ? 'bg-rose-50 text-rose-800 border-rose-200/80 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800/60'
        : 'bg-neutral-100 text-neutral-800 border-neutral-200/90 dark:bg-neutral-800/80 dark:text-neutral-200 dark:border-neutral-700/80';

  const handleEnter = () => {
    if (triggerRef.current) {
      setHoverRect(triggerRef.current.getBoundingClientRect());
    }
  };

  const tooltipPos = hoverRect
    ? {
        left: Math.min(Math.max(12, hoverRect.left), window.innerWidth - 360),
        top:
          hoverRect.bottom + 260 > window.innerHeight
            ? Math.max(12, hoverRect.top - 8)
            : hoverRect.bottom + 6,
        above: hoverRect.bottom + 260 > window.innerHeight,
      }
    : null;

  return (
    <>
      <span
        ref={triggerRef}
        onMouseEnter={handleEnter}
        onMouseLeave={() => setHoverRect(null)}
        onClick={(e) => {
          if (isClickableEvent && onNavigateEvent) {
            e.stopPropagation();
            setHoverRect(null);
            onNavigateEvent(entityRef.id);
          }
        }}
        className={`inline-flex items-center gap-1.5 rounded-md border font-medium transition-colors ${toneClasses} ${
          compact ? 'px-1.5 py-0.5 text-[11px]' : 'px-2 py-0.5 text-xs'
        } ${isClickableEvent ? 'cursor-pointer hover:ring-1 hover:ring-blue-500' : 'cursor-help'}`}
      >
        {resolvedIcon && (
          <img
            src={resolvedIcon}
            alt=""
            className={compact ? 'h-3.5 w-3.5 rounded-xs object-contain' : 'h-4 w-4 rounded-xs object-contain'}
            loading="lazy"
          />
        )}
        <span className="truncate max-w-[200px]">{displayName}</span>
        {detail && (
          <span className="text-[10px] opacity-75 font-mono shrink-0">{detail}</span>
        )}
      </span>

      {hoverRect &&
        tooltipPos &&
        createPortal(
          <div
            style={{
              position: 'fixed',
              left: tooltipPos.left,
              top: tooltipPos.top,
              transform: tooltipPos.above ? 'translateY(-100%)' : undefined,
              zIndex: 9999,
            }}
            className="pointer-events-none w-[340px] max-w-[calc(100vw-24px)] rounded-xl border border-neutral-200 bg-white/98 p-3.5 shadow-xl backdrop-blur-sm dark:border-neutral-700 dark:bg-neutral-900/98"
          >
            <div className="flex items-start gap-2.5">
              {resolvedIcon && (
                <img
                  src={resolvedIcon}
                  alt=""
                  className="h-8 w-8 shrink-0 rounded-md bg-neutral-100 p-0.5 object-contain dark:bg-neutral-800"
                />
              )}
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="rounded bg-neutral-100 px-1.5 py-0.5 text-[10px] font-medium text-neutral-600 dark:bg-neutral-800 dark:text-neutral-400">
                    {locCtx.lang === 'korean' ? KIND_LABELS_KO[entityRef.kind] : entityRef.kind}
                  </span>
                  {info.dlc && <DlcBadge dlcId={info.dlc} compact />}
                  <span className="truncate font-mono text-[10px] text-neutral-400">
                    {entityRef.id}
                  </span>
                </div>
                <div className="mt-0.5 text-sm font-semibold text-neutral-900 dark:text-neutral-100">
                  {displayName}
                </div>
                {info.meta && (
                  <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                    {info.meta}
                  </div>
                )}
              </div>
            </div>

            {desc && (
              <p className="mt-2 line-clamp-4 text-xs leading-relaxed text-neutral-600 dark:text-neutral-300">
                {desc}
              </p>
            )}

            {info.modifiers && info.modifiers.length > 0 && (
              <div className="mt-2.5 border-t border-neutral-100 pt-2 dark:border-neutral-800">
                <div className="space-y-1">
                  {info.modifiers.slice(0, 8).map((m, idx) => {
                    const fmt = formatModifierEntry(locCtx, m);
                    const colorCls =
                      fmt.polarity === 'positive'
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : fmt.polarity === 'negative'
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-neutral-700 dark:text-neutral-300';
                    return (
                      <div key={idx} className="flex items-center justify-between gap-2 text-xs">
                        <span className="truncate text-neutral-600 dark:text-neutral-300">
                          {fmt.label}
                        </span>
                        <span className={`font-mono font-semibold shrink-0 ${colorCls}`}>
                          {fmt.valueText}
                        </span>
                      </div>
                    );
                  })}
                  {info.modifiers.length > 8 && (
                    <div className="text-[10px] text-neutral-400">
                      +{info.modifiers.length - 8} more...
                    </div>
                  )}
                </div>
              </div>
            )}

            {info.leftModifiers && info.rightModifiers && (
              <div className="mt-2.5 grid grid-cols-2 gap-2 border-t border-neutral-100 pt-2 dark:border-neutral-800">
                <div>
                  <div className="mb-1 text-[11px] font-semibold text-neutral-800 dark:text-neutral-200">
                    ← {info.leftTitle}
                  </div>
                  <div className="space-y-0.5">
                    {info.leftModifiers.slice(0, 4).map((m, idx) => {
                      const fmt = formatModifierEntry(locCtx, m);
                      return (
                        <div key={idx} className="truncate text-[10px] text-neutral-500 dark:text-neutral-400">
                          {fmt.label}: <span className="font-mono font-medium">{fmt.valueText}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
                <div>
                  <div className="mb-1 text-[11px] font-semibold text-neutral-800 dark:text-neutral-200">
                    {info.rightTitle} →
                  </div>
                  <div className="space-y-0.5">
                    {info.rightModifiers.slice(0, 4).map((m, idx) => {
                      const fmt = formatModifierEntry(locCtx, m);
                      return (
                        <div key={idx} className="truncate text-[10px] text-neutral-500 dark:text-neutral-400">
                          {fmt.label}: <span className="font-mono font-medium">{fmt.valueText}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {isClickableEvent && (
              <div className="mt-2 border-t border-neutral-100 pt-1.5 text-[11px] font-medium text-blue-600 dark:border-neutral-800 dark:text-blue-400">
                {locCtx.lang === 'korean' ? '클릭하여 이벤트 상세로 이동 →' : 'Click to open event detail →'}
              </div>
            )}
          </div>,
          document.body
        )}
    </>
  );
};
