import { ORIGINS } from '@/config/origins';
import { STATUSES } from '@/config/status';
import { formatMonthYear } from '@/lib/date';
import { sumMT } from '@/lib/mt';
import { buildMonthlySeries, type MonthlySeriesItem } from '@/lib/monthly';
import type { Shipment, Status } from '@/types';

export interface DashboardFilters {
  month?: string;
  status?: string;
}

export interface DashboardCount {
  name: string;
  count: number;
}

export interface DashboardStats {
  totalShipment: number;
  totalCargoKg: number;
  active: number;
  complete: number;
  monthly: MonthlySeriesItem[];
  byOrigin: DashboardCount[];
  byStatus: Array<DashboardCount & { name: Status }>;
}

export function buildDashboardStats(shipments: readonly Shipment[], filters: DashboardFilters = {}): DashboardStats {
  const month = filters.month ?? 'Semua bulan';
  const status = filters.status ?? 'Semua status';
  const filtered = shipments.filter((shipment) =>
    (month === 'Semua bulan' || formatMonthYear(shipment.initialDraftStart) === month) &&
    (status === 'Semua status' || shipment.status === status),
  );
  const complete = filtered.filter((shipment) => shipment.status === 'Complete').length;
  const unavailable = filtered.filter((shipment) => shipment.status === 'Status tidak tersedia').length;
  const originNames = [...ORIGINS, ...new Set(shipments.map((shipment) => shipment.origin).filter((origin) => !ORIGINS.includes(origin as (typeof ORIGINS)[number])))];

  return {
    totalShipment: filtered.length,
    totalCargoKg: sumMT(filtered.map((shipment) => shipment.cargoDischargePortKg ?? 0)),
    active: filtered.length - complete - unavailable,
    complete,
    monthly: buildMonthlySeries(shipments),
    byOrigin: originNames
      .map((name) => ({ name, count: filtered.filter((shipment) => shipment.origin === name).length }))
      .filter((item) => item.count > 0),
    byStatus: STATUSES.map((name) => ({
      name,
      count: filtered.filter((shipment) => shipment.status === name).length,
    })),
  };
}
