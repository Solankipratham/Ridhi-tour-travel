import { describe, expect, it } from 'vitest';
import { normalizeDurationHours } from '../../src/lib/duration';

describe('normalizeDurationHours', () => {
  it('accepts preset numeric durations', () => {
    expect(normalizeDurationHours('4')).toBe('4');
    expect(normalizeDurationHours(' 12 ')).toBe('12');
  });

  it('extracts custom duration hours', () => {
    expect(normalizeDurationHours('custom:6')).toBe('6');
    expect(normalizeDurationHours('CUSTOM : 720')).toBe('720');
  });

  it('rejects the bare custom select value and invalid text', () => {
    expect(normalizeDurationHours('custom')).toBe('');
    expect(normalizeDurationHours('')).toBe('');
    expect(normalizeDurationHours('abc')).toBe('');
    expect(normalizeDurationHours('custom:-2')).toBe('');
  });
});
