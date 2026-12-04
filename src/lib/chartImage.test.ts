import { describe, expect, it } from 'vitest';
import { buildChartFilename, buildChartFiltersText } from '@/lib/chartImage';

describe('chart image helpers', () => {
  it('builds filters text with normalized all-options', () => {
    expect(buildChartFiltersText({ month: 'Semua bulan', status: 'Semua status', origin: 'Semua origin' }))
      .toBe('Bulan: Semua bulan | Status: Semua | Origin: Semua');
  });

  it('builds a dated PNG file name', () => {
    expect(buildChartFilename('monthly-shipment-volume', new Date(2026, 10, 26)))
      .toBe('monthly-shipment-volume_2026-11-26.png');
  });
});
