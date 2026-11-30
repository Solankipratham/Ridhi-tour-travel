/**
 * Public and admin ratings are stored as one-decimal numbers between 1.0 and
 * 5.0. Parsing is strict so invalid input can never become `NaN` in a payload
 * or silently turn a fractional rating into a whole star count.
 */
export const MIN_RATING = 1;
export const MAX_RATING = 5;

export function parseRating(value: unknown): number | null {
  const numeric = typeof value === 'number' ? value : Number(String(value ?? '').trim());
  if (!Number.isFinite(numeric)) return null;

  const rounded = Math.round(numeric * 10) / 10;
  if (rounded < MIN_RATING || rounded > MAX_RATING) return null;
  return rounded;
}

export function normalizeRating(value: unknown, fallback = MAX_RATING): number {
  return parseRating(value) ?? fallback;
}

export function formatRating(value: unknown): string {
  return normalizeRating(value).toFixed(1);
}

/** Fraction of a single star (0–1) that should be filled for `index` (0–4). */
export function starFill(rating: number, index: number): number {
  const normalized = normalizeRating(rating, 0);
  return Math.max(0, Math.min(1, normalized - index));
}
