import React from 'react';
import type { EntityRef } from '../../shared/types';
import { getEntityName, type LocContext } from '../lib/locFormatter';
import { EntityBadge } from './EntityTooltip';

interface InlineHumanizedTextProps {
  text: string;
  entityRef?: EntityRef;
  icon?: string;
  locCtx: LocContext;
  onNavigateEvent?: (eventId: string) => void;
}

/**
 * Renders humanized condition/effect text while replacing the in-sentence entity name
 * with a hoverable EntityBadge instead of duplicating the entity name at the end.
 */
export const InlineHumanizedText: React.FC<InlineHumanizedTextProps> = ({
  text,
  entityRef,
  icon,
  locCtx,
  onNavigateEvent,
}) => {
  if (!entityRef) {
    return <span>{text}</span>;
  }

  const entityName = getEntityName(locCtx, entityRef.kind, entityRef.id);
  const badge = (
    <span className="inline-block align-middle">
      <EntityBadge
        entityRef={entityRef}
        locCtx={locCtx}
        icon={icon}
        compact
        onNavigateEvent={onNavigateEvent}
      />
    </span>
  );

  const idx = entityName ? text.indexOf(entityName) : -1;
  if (idx >= 0) {
    const before = text.slice(0, idx);
    const after = text.slice(idx + entityName.length);
    return (
      <span>
        {before}
        {badge}
        {after}
      </span>
    );
  }

  // Fallback only when the sentence does not already contain the entity name (e.g. custom tooltip text)
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      <span>{text}</span>
      {badge}
    </span>
  );
};
