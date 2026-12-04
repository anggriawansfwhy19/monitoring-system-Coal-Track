import { describe, expect, it } from 'vitest';
import { formatDiffMT, formatPercent, getCargoVariance } from './cargoVariance';

describe('cargo variance', () => {
  it('allows exactly 0.5% in both directions and rejects values beyond the boundary', () => {
    expect(getCargoVariance(10000000, 10050000).state).toBe('ok');
    expect(getCargoVariance(10000000, 9950000).state).toBe('ok');
    expect(getCargoVariance(10000000, 10050001).state).toBe('outside');
    expect(getCargoVariance(10000000, 9949999).state).toBe('outside');
  });

  it('formats the client example with integer-based values', () => {
    const variance = getCargoVariance(10313500, 10412700);

    expect(variance).toEqual({ state: 'outside', diffKg: 99200, percentHundredths: 96 });
    expect(formatDiffMT(variance.diffKg!)).toBe('+99.200 MT');
    expect(formatPercent(variance.percentHundredths!)).toBe('0.96%');
    expect(formatDiffMT(-99200)).toBe('-99.200 MT');
    expect(formatDiffMT(0)).toBe('0.000 MT');
  });

  it.each([
    [null, 10000000],
    [10000000, null],
    [0, 10000000],
  ])('returns unknown without dividing for LP %s and DP %s', (lpKg, dpKg) => {
    expect(getCargoVariance(lpKg, dpKg)).toEqual({
      state: 'unknown',
      diffKg: null,
      percentHundredths: null,
    });
  });
});
