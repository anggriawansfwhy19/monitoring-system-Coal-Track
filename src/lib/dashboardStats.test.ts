import { describe, expect, it } from 'vitest';
import { buildDashboardStats } from './dashboardStats';
import type { Shipment } from '@/types';

const shipment = (overrides: Partial<Shipment> = {}): Shipment => ({
  id: 'one',
  fileNumber: '1001',
  gar: 4000,
  origin: 'Indexim Coalindo',
  tugboat: 'TB. Test',
  barge: 'BG. Test',
  initialDraftStart: '2026-06-07T08:00',
  initialDraftEnd: '2026-06-07T12:00',
  finalDraftStart: '2026-06-09T08:00',
  finalDraftEnd: '2026-06-09T14:00',
  cargoLoadingPortKg: 10313046,
  cargoDischargePortKg: 7923730,
  commencedDischarge: null,
  completedDischarge: null,
  subLots: [],
  status: 'Complete',
  remarks: '',
  revisionNote: '',
  createdBy: 'Test',
  createdAt: '2026-06-07T08:00',
  updatedAt: '2026-06-07T08:00',
  documents: [],
  timeline: [],
  archivedAt: null,
  archivedBy: null,
  archiveReason: null,
  ...overrides,
});

describe('buildDashboardStats', () => {
  it('uses shared card, monthly, origin, and ordered status calculations', () => {
    const stats = buildDashboardStats([
      shipment(),
      shipment({ id: 'two', origin: 'Lamindo (Bunyu)', status: 'Sampling', initialDraftStart: '2026-08-07T08:00', cargoDischargePortKg: null }),
    ]);

    expect(stats.totalShipment).toBe(2);
    expect(stats.totalCargoKg).toBe(7923730);
    expect(stats.active).toBe(1);
    expect(stats.complete).toBe(1);
    expect(stats.monthly.map(({ key, count }) => [key, count])).toEqual([
      ['2026-06', 1], ['2026-07', 0], ['2026-08', 1],
    ]);
    expect(stats.byOrigin).toContainEqual({ name: 'Lamindo (Bunyu)', count: 1 });
    expect(stats.byStatus.map(({ name }) => name).slice(0, 3)).toEqual(['Initial Draft', 'Final Draft', 'Dokumen Diunggah']);
  });

  it('keeps chart filtering separate from all-period monthly volume', () => {
    const stats = buildDashboardStats([
      shipment(),
      shipment({ id: 'two', status: 'Sampling', initialDraftStart: '2026-07-07T08:00' }),
    ], { month: 'Juni 2026', status: 'Complete' });

    expect(stats.totalShipment).toBe(1);
    expect(stats.byStatus.find((item) => item.name === 'Sampling')?.count).toBe(0);
    expect(stats.monthly.map((item) => item.count)).toEqual([1, 1]);
  });

  it('does not count unavailable imported statuses as active workflow shipments', () => {
    const stats = buildDashboardStats([
      shipment({ status: 'Status tidak tersedia', initialDraftStart: null, gar: null }),
    ]);

    expect(stats.totalShipment).toBe(1);
    expect(stats.active).toBe(0);
    expect(stats.complete).toBe(0);
    expect(stats.monthly).toEqual([]);
    expect(stats.byStatus.find((item) => item.name === 'Status tidak tersedia')?.count).toBe(1);
  });

  it('keeps Dashboard statistics unchanged by a cargo variance note', () => {
    expect(buildDashboardStats([shipment({ cargoVarianceNote: 'Periksa timbang' })]))
      .toEqual(buildDashboardStats([shipment()]));
  });
});
