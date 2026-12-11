// Divergence timeframe recorded on a trade. Stored in the trade's existing
// `session` text field, so earlier session labels remain readable.
export const DIVERGENCES = ["15m", "30m", "1h", "4h", "D"] as const;

/** Sort known timeframes from shortest to longest; other saved values follow alphabetically. */
export function byDivergenceOrder(a: string, b: string) {
  const rank = (v: string) => {
    const i = (DIVERGENCES as readonly string[]).indexOf(v);
    return i === -1 ? (v === "Not recorded" ? DIVERGENCES.length + 1 : DIVERGENCES.length) : i;
  };
  return rank(a) - rank(b) || a.localeCompare(b);
}
