import type { Shipment } from '@/types';
import { getCargoVariance } from '@/lib/cargoVariance';

type MasterTrackingFilterable = Pick<Shipment, 'fileNumber' | 'barge' | 'status' | 'origin' | 'initialDraftStart' | 'cargoLoadingPortKg' | 'cargoDischargePortKg'>;

export function matchesMasterTrackingFilters(
  shipment: MasterTrackingFilterable,
  query: string,
  status: string,
  origin: string,
  dateFrom: string,
  dateTo: string,
  outsideCargoVarianceOnly = false,
): boolean {
  const hasDateFilter = Boolean(dateFrom || dateTo);
  return `${shipment.fileNumber} ${shipment.barge}`.toLowerCase().includes(query.toLowerCase()) &&
    (status === 'Semua status' || shipment.status === status) &&
    (origin === 'Semua origin' || shipment.origin === origin) &&
    (!outsideCargoVarianceOnly || getCargoVariance(shipment.cargoLoadingPortKg, shipment.cargoDischargePortKg).state === 'outside') &&
    (!hasDateFilter || Boolean(shipment.initialDraftStart)) &&
    (!dateFrom || new Date(shipment.initialDraftStart ?? '') >= new Date(dateFrom)) &&
    (!dateTo || new Date(shipment.initialDraftStart ?? '') <= new Date(dateTo + 'T23:59'));
}
