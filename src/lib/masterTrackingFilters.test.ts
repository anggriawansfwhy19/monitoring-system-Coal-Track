import { describe, expect, it } from 'vitest';
import { matchesMasterTrackingFilters } from './masterTrackingFilters';
import type { Shipment } from '@/types';

const shipment: Pick<Shipment, 'fileNumber' | 'barge' | 'origin' | 'status' | 'initialDraftStart' | 'cargoLoadingPortKg' | 'cargoDischargePortKg'> & { remarks: string } = {
  fileNumber: '1234',
  barge: 'BG. TEST',
  origin: 'Indexim Coalindo',
  status: 'Complete',
  initialDraftStart: '2026-10-07T14:30:00',
  cargoLoadingPortKg: 10000000,
  cargoDischargePortKg: 10000000,
  remarks: 'secret hidden remark',
};

describe('Master Tracking filters', () => {
  it('does not match searches against hidden remarks', () => {
    expect(matchesMasterTrackingFilters(shipment, 'secret hidden remark', 'Semua status', 'Semua origin', '', '')).toBe(false);
  });

  it('continues matching file number and barge searches', () => {
    expect(matchesMasterTrackingFilters(shipment, '1234', 'Semua status', 'Semua origin', '', '')).toBe(true);
    expect(matchesMasterTrackingFilters(shipment, 'bg. test', 'Semua status', 'Semua origin', '', '')).toBe(true);
  });

  it('excludes rows without a source date when a date filter is active', () => {
    expect(matchesMasterTrackingFilters(
      { ...shipment, initialDraftStart: null },
      '',
      'Semua status',
      'Semua origin',
      '2026-10-01',
      '',
    )).toBe(false);
  });

  it('filters only shipments outside the cargo tolerance', () => {
    expect(matchesMasterTrackingFilters(
      { ...shipment, cargoDischargePortKg: 10100000 },
      '',
      'Semua status',
      'Semua origin',
      '',
      '',
      true,
    )).toBe(true);
    expect(matchesMasterTrackingFilters(shipment, '', 'Semua status', 'Semua origin', '', '', true)).toBe(false);
    expect(matchesMasterTrackingFilters(
      { ...shipment, cargoLoadingPortKg: null, cargoDischargePortKg: 10100000 },
      '',
      'Semua status',
      'Semua origin',
      '',
      '',
      true,
    )).toBe(false);
  });
});
