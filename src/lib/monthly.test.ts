import { describe, expect, it } from 'vitest';
import { buildMonthlySeries } from '@/lib/monthly';

const shipment = (initialDraftStart: string) => ({ initialDraftStart });

describe('buildMonthlySeries', () => {
  it('sorts Indonesian month names chronologically, not alphabetically', () => {
    const result = buildMonthlySeries([
      shipment('2026-08-01T12:00:00'),
      shipment('2026-07-01T12:00:00'),
      shipment('2026-06-01T12:00:00'),
      shipment('2026-05-01T12:00:00'),
      shipment('2026-10-01T12:00:00'),
      shipment('2026-09-01T12:00:00'),
    ]);

    expect(result.map(({ label }) => label)).toEqual(['Mei 2026', 'Jun 2026', 'Jul 2026', 'Agu 2026', 'Sep 2026', 'Okt 2026']);
  });

  it('fills missing months with zero counts', () => {
    const result = buildMonthlySeries([
      shipment('2026-06-01T12:00:00'),
      shipment('2026-08-01T12:00:00'),
      shipment('2026-08-15T12:00:00'),
    ]);

    expect(result).toEqual([
      { key: '2026-06', label: 'Jun 2026', count: 1 },
      { key: '2026-07', label: 'Jul 2026', count: 0 },
      { key: '2026-08', label: 'Agu 2026', count: 2 },
    ]);
  });

  it('orders and fills months across year rollover', () => {
    const result = buildMonthlySeries([
      shipment('2027-01-01T12:00:00'),
      shipment('2026-12-01T12:00:00'),
    ]);

    expect(result.map(({ key, label }) => [key, label])).toEqual([
      ['2026-12', 'Des 2026'],
      ['2027-01', 'Jan 2027'],
    ]);
  });

  it('returns an empty series for empty input', () => {
    expect(buildMonthlySeries([])).toEqual([]);
  });
});
