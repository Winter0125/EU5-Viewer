import React from 'react';
import { getDlcDisplayName } from '../lib/dlcLabels';

export { getDlcDisplayName };

interface DlcBadgeProps {
  dlcId: string;
  compact?: boolean;
}

/**
 * Styled directly from the user-provided purple swatch (#4a2c5f & #b658c4),
 * matching the pill rhythm of the DHE badge.
 */
export const DlcBadge: React.FC<DlcBadgeProps> = ({ dlcId, compact = false }) => {
  const label = getDlcDisplayName(dlcId);
  return (
    <span
      className={`inline-flex items-center gap-1 rounded border border-[#b658c4]/45 bg-[#b658c4]/15 font-semibold text-[#4a2c5f] dark:border-[#b658c4]/60 dark:bg-[#4a2c5f]/85 dark:text-[#eab5f2] ${
        compact ? 'px-1.5 py-0.5 text-[10px]' : 'px-1.5 py-0.5 text-[10px]'
      }`}
      title={`DLC: ${label}`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-[#b658c4]" />
      <span>{label}</span>
    </span>
  );
};
