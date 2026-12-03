const KNOWN_DLC_LABELS: Record<string, string> = {
  d008_fate_of_the_phoenix: 'Fate of the Phoenix',
  d009_across_the_pillars: 'Across the Pillars',
};

export function getDlcDisplayName(dlcId: string): string {
  const key = dlcId.toLowerCase();
  if (key in KNOWN_DLC_LABELS) return KNOWN_DLC_LABELS[key];
  return key
    .replace(/^d\d+_/, '')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}
