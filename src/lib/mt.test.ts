import { describe, expect, it } from 'vitest';
import { formatCount, formatMT, parseMT, sumMT } from './mt';

describe('MT formatting', () => {
  it.each([[7923.73, '7,923.730'], [10524, '10,524.000'], [10313.046, '10,313.046'], [0.5, '0.500']])('formats %s', (value, expected) => expect(formatMT(Number(value) * 1000)).toBe(expected));
  it('sums exact integer kilograms', () => expect(formatMT(sumMT([7923730, 10524000, 500]))).toBe('18,448.230'));
  it.each(['10.313,046', '10,31.3', '1,0313.046', '10313.0461', ''])('rejects malformed input %s', (value) => expect(parseMT(value).kg).toBeNull());
  it('round trips formatted values', () => { const value = '10,313.046'; const parsed = parseMT(value); expect(parsed.kg).toBe(10313046); expect(formatMT(parsed.kg!)).toBe(value); });
  it('displays unavailable numeric values as a dash', () => expect(formatCount(null)).toBe('-'));
});
