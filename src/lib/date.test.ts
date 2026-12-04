import { describe, expect, it } from 'vitest';
import { formatDate, formatDateTime, formatDateTimeRange, formatMonthYear } from './date';

describe('formatDate', () => {
  it('formats a mid-year date', () => {
    expect(formatDate('2026-10-07T14:30:00')).toBe('07 Oktober 2026');
  });
  it('formats a Date using the browser local calendar date', () => {
    expect(formatDate(new Date(2026, 9, 7, 12))).toBe('07 Oktober 2026');
  });
  it('formats last day of year', () => {
    expect(formatDate('2026-12-31T23:59:00')).toBe('31 Desember 2026');
  });
  it('formats first days of year', () => {
    expect(formatDate('2026-01-05T00:00:00')).toBe('05 Januari 2026');
  });
  it('handles null and undefined', () => {
    expect(formatDate(null)).toBe('-');
    expect(formatDate(undefined)).toBe('-');
  });
  it('handles invalid input', () => {
    expect(formatDate('not-a-date')).toBe('-');
    expect(formatDate('')).toBe('-');
  });
  it('formats 30 September (widest month name)', () => {
    expect(formatDate('2026-09-30T10:00:00')).toBe('30 September 2026');
  });
});

describe('formatDateTime', () => {
  it('formats date with time', () => {
    expect(formatDateTime('2026-10-07T14:30:00')).toBe('07 Oktober 2026, 14:30 LT');
  });
  it('shows 00:00 at midnight', () => {
    expect(formatDateTime('2026-01-05T00:00:00')).toBe('05 Januari 2026, 00:00 LT');
  });
  it('handles null', () => {
    expect(formatDateTime(null)).toBe('-');
  });
  it('handles last minute of day', () => {
    expect(formatDateTime('2026-12-31T23:59:00')).toBe('31 Desember 2026, 23:59 LT');
  });
});

describe('formatDateTimeRange', () => {
  it('same day range', () => {
    expect(formatDateTimeRange('2026-10-07T00:05:00', '2026-10-07T00:30:00')).toBe('07 Oktober 2026, 00:05 - 00:30 LT');
  });
  it('across days range', () => {
    expect(formatDateTimeRange('2026-10-07T22:00:00', '2026-10-08T01:30:00')).toBe('07 Oktober 2026, 22:00 - 08 Oktober 2026, 01:30 LT');
  });
  it('across months range', () => {
    expect(formatDateTimeRange('2026-09-30T22:00:00', '2026-10-01T02:00:00')).toBe('30 September 2026, 22:00 - 01 Oktober 2026, 02:00 LT');
  });
  it('across years range', () => {
    expect(formatDateTimeRange('2026-12-31T23:00:00', '2027-01-01T01:00:00')).toBe('31 Desember 2026, 23:00 - 01 Januari 2027, 01:00 LT');
  });
  it('no end date falls back to formatDateTime', () => {
    expect(formatDateTimeRange('2026-10-07T14:30:00', null)).toBe('07 Oktober 2026, 14:30 LT');
  });
  it('null start returns dash', () => {
    expect(formatDateTimeRange(null, '2026-10-07T14:30:00')).toBe('-');
  });
});

describe('formatMonthYear', () => {
  it('formats full month year', () => {
    expect(formatMonthYear('2026-10-07T14:30:00')).toBe('Oktober 2026');
  });
  it('formats short month year', () => {
    expect(formatMonthYear('2026-10-07T14:30:00', true)).toBe('Okt 2026');
  });
  it('handles null', () => {
    expect(formatMonthYear(null)).toBe('-');
  });
});

describe('all 12 months (id-long default)', () => {
  const expected = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  it.each(expected.map((name, i) => [name, i]))('formats month %s', (name, monthIndex) => {
    const iso = `2026-${String(monthIndex + 1).padStart(2, '0')}-15T10:00:00`;
    expect(formatDate(iso)).toBe(`15 ${name} 2026`);
  });
});
