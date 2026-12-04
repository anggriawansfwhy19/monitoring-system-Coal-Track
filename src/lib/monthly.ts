import { getShortMonthNames } from '@/lib/date';
import type { Shipment } from '@/types';

export type MonthlySeriesItem = {
  key: string;
  label: string;
  count: number;
};

export function buildMonthlySeries(shipments: readonly Pick<Shipment, 'initialDraftStart'>[]): MonthlySeriesItem[] {
  const counts = new Map<string, number>();

  shipments.forEach(({ initialDraftStart }) => {
    if (!initialDraftStart) return;
    const date = new Date(initialDraftStart);
    if (Number.isNaN(date.getTime())) return;
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  });

  if (counts.size === 0) return [];

  const keys = Array.from(counts.keys()).sort();
  const [startYear, startMonth] = keys[0].split('-').map(Number);
  const [endYear, endMonth] = keys[keys.length - 1].split('-').map(Number);
  const shortMonthNames = getShortMonthNames();
  const series: MonthlySeriesItem[] = [];

  for (let year = startYear, month = startMonth; year < endYear || (year === endYear && month <= endMonth);) {
    const key = `${year}-${String(month).padStart(2, '0')}`;
    series.push({
      key,
      label: `${shortMonthNames[month - 1]} ${year}`,
      count: counts.get(key) ?? 0,
    });
    month += 1;
    if (month > 12) {
      year += 1;
      month = 1;
    }
  }

  return series;
}
