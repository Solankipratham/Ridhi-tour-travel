// ---------------------------------------------------------------------------
// Indian date/time formatting used across the admin UI. The contract:
//   formatDate      -> `DD MMM YYYY`
//   formatDateTime  -> `DD MMM YYYY, hh:mm AM/PM` (Asia/Kolkata)
// Admin pages (Users, Activity, Email Logs) depend on exactly these shapes.
// ---------------------------------------------------------------------------
import { describe, it, expect } from 'vitest';
import { formatDate, formatDateTime } from '../../src/lib/utils';

describe('formatDate', () => {
  it('formats a date-only string as DD MMM YYYY', () => {
    expect(formatDate('2026-01-05')).toBe('05 Jan 2026');
    expect(formatDate('2026-12-31')).toBe('31 Dec 2026');
    expect(formatDate('2026-09-01')).toBe('01 Sep 2026');
  });

  it('formats a full timestamp by local calendar day', () => {
    // Constructed from parts so the expectation does not depend on the host TZ.
    const d = new Date(2026, 3, 17, 9, 5); // 17 Apr 2026, 09:05 local
    expect(formatDate(d.toISOString())).toBe('17 Apr 2026');
  });

  it('zero-pads single-digit days', () => {
    const d = new Date(2026, 0, 2, 12, 0);
    expect(formatDate(d.toISOString())).toBe('02 Jan 2026');
  });

  it('returns the input unchanged when it cannot be parsed', () => {
    expect(formatDate('not-a-date')).toBe('not-a-date');
  });
});

describe('formatDateTime', () => {
  it('formats an ISO instant in Asia/Kolkata as DD MMM YYYY, hh:mm AM/PM', () => {
    // 2026-01-05T10:30:00Z = 16:00 IST (UTC+05:30) -> 04:00 PM
    expect(formatDateTime('2026-01-05T10:30:00.000Z')).toBe('05 Jan 2026, 04:00 PM');
    // 2026-01-05T00:00:00Z = 05:30 IST -> 05:30 AM
    expect(formatDateTime('2026-01-05T00:00:00.000Z')).toBe('05 Jan 2026, 05:30 AM');
  });

  it('rolls the calendar day over at IST midnight, not UTC', () => {
    // 2026-01-04T20:00:00Z = 01:30 IST on 5 Jan -> day rolls forward.
    expect(formatDateTime('2026-01-04T20:00:00.000Z')).toBe('05 Jan 2026, 01:30 AM');
  });

  it('uses a 12-hour clock with zero-padded hour and minute', () => {
    // 2026-06-15T12:05:00Z = 17:35 IST -> 05:35 PM
    expect(formatDateTime('2026-06-15T12:05:00.000Z')).toBe('15 Jun 2026, 05:35 PM');
    // 2026-06-15T07:00:00Z = 12:30 IST -> 12:30 PM (noon is 12, not 0)
    expect(formatDateTime('2026-06-15T07:00:00.000Z')).toBe('15 Jun 2026, 12:30 PM');
    // 2026-06-15T01:00:00Z = 06:30 IST -> 06:30 AM (midnight is 12, not 0)
    expect(formatDateTime('2026-06-15T01:00:00.000Z')).toBe('15 Jun 2026, 06:30 AM');
  });

  it('renders an em dash for empty input and echoes unparseable input', () => {
    expect(formatDateTime('')).toBe('—');
    expect(formatDateTime('nope')).toBe('nope');
  });

  it('always matches the admin-UI contract shape', () => {
    const shape = /^\d{2} [A-Z][a-z]{2} \d{4}, \d{2}:\d{2} (AM|PM)$/;
    expect(formatDateTime('2026-01-05T10:30:00.000Z')).toMatch(shape);
    expect(formatDateTime('2026-11-30T18:45:00.000Z')).toMatch(shape);
  });
});
