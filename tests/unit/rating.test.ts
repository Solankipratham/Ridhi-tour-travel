import { describe, expect, it } from 'vitest';
import { formatRating, parseRating, starFill } from '../../src/lib/rating';

describe('parseRating', () => {
  it('accepts decimal ratings from 1.0 to 5.0', () => {
    expect(parseRating('1.0')).toBe(1);
    expect(parseRating('3.5')).toBe(3.5);
    expect(parseRating(4.1)).toBe(4.1);
    expect(parseRating(' 5 ')).toBe(5);
  });

  it('rounds to one decimal place', () => {
    expect(parseRating('4.36')).toBe(4.4);
    expect(parseRating('3.64')).toBe(3.6);
  });

  it('rejects empty, non-numeric and out-of-range values', () => {
    expect(parseRating('')).toBeNull();
    expect(parseRating('abc')).toBeNull();
    expect(parseRating(Number.NaN)).toBeNull();
    expect(parseRating('0.9')).toBeNull();
    expect(parseRating(5.1)).toBeNull();
  });
});

describe('formatRating', () => {
  it('always shows one decimal place', () => {
    expect(formatRating(4)).toBe('4.0');
    expect(formatRating('3.6')).toBe('3.6');
    expect(formatRating('4.85')).toBe('4.9');
  });
});

describe('starFill', () => {
  it('fills whole stars and a fractional final star', () => {
    expect(starFill(4.3, 0)).toBe(1);
    expect(starFill(4.3, 3)).toBe(1);
    expect(starFill(4.3, 4)).toBeCloseTo(0.3);
    expect(starFill(3.6, 3)).toBeCloseTo(0.6);
    expect(starFill(3.6, 4)).toBe(0);
  });
});
