/**
 * The booking widget stores `custom` as a select value and `custom:<hours>`
 * once the user enters a number. Only the numeric part is ever sent to the
 * database, so a stray select label can never become `NaN` in the payload.
 */
export function normalizeDurationHours(value: string): string {
  const raw = String(value ?? '').trim();
  if (/^\d+$/.test(raw)) return raw;
  const custom = raw.match(/^custom\s*:\s*(\d+)$/i);
  return custom?.[1] ?? '';
}
