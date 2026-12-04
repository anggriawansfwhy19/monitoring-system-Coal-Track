import { describe, expect, it } from 'vitest';
import { formatDateTime } from '@/lib/date';
import type { Shipment, User } from '@/types';
import { buildEditTimelineText } from './timelineText';

const actor: User = { id: 'admin', name: 'Rina', role: 'admin' };

function shipment(overrides: Partial<Shipment> = {}): Shipment {
  return {
    id: 'shipment-1',
    fileNumber: '1234',
    gar: 4000,
    origin: 'Indexim Coalindo',
    tugboat: 'TB. Test',
    barge: 'BG. Test',
    initialDraftStart: '2026-10-07T08:00',
    finalDraftStart: '2026-10-09T08:00',
    cargoLoadingPortKg: 10000000,
    cargoDischargePortKg: 10000000,
    commencedDischarge: null,
    completedDischarge: null,
    subLots: [],
    status: 'Sampling',
    remarks: '',
    revisionNote: '',
    createdBy: 'Surveyor',
    createdAt: '2026-10-07T08:00',
    updatedAt: '2026-10-07T08:00',
    documents: [],
    timeline: [],
    archivedAt: null,
    archivedBy: null,
    archiveReason: null,
    ...overrides,
  };
}

describe('buildEditTimelineText', () => {
  it('keeps date edit values in the shared date-time format', () => {
    const before = '2026-10-07T08:00';
    const after = '2026-10-08T09:30';
    const text = buildEditTimelineText(shipment({ initialDraftStart: before }), { initialDraftStart: after }, actor);

    expect(text).toContain(`Initial Draft ${formatDateTime(before)} -> ${formatDateTime(after)}`);
  });

  it('describes documents added, replaced, and removed without listing files', () => {
    const oldDocument = { id: 'bast-v1', type: 'BAST_SIGNED' as const, fileName: 'signed-v1.pdf', extension: 'pdf', version: 1 };
    const newDocument = { id: 'bast-v2', type: 'BAST_SIGNED' as const, fileName: 'signed-v2.pdf', extension: 'pdf', version: 2 };
    const removedDocument = { id: 'coa-v1', type: 'COA' as const, fileName: 'coa.pdf', extension: 'pdf', version: 1 };
    const addedDocument = { id: 'lp-v1', type: 'LP_PROVISIONAL' as const, fileName: 'lp.pdf', extension: 'pdf', version: 1 };

    expect(buildEditTimelineText(shipment(), { documents: [addedDocument] }, actor))
      .toContain('Dokumen LP Provisional Report v1 ditambahkan');
    expect(buildEditTimelineText(shipment({ documents: [oldDocument] }), { documents: [newDocument] }, actor))
      .toContain('Dokumen BAST TTD diganti (v1 -> v2)');
    expect(buildEditTimelineText(shipment({ documents: [removedDocument] }), { documents: [] }, actor))
      .toContain('Dokumen COA v1 dihapus');

    const text = buildEditTimelineText(shipment(), { documents: [addedDocument] }, actor) ?? '';
    expect(text).not.toContain('lp.pdf');
    expect(text).not.toContain('Dokumen LP Provisional Report v1,');
  });

  it('describes sub lot tonnage and increment changes without totals', () => {
    const first = { id: 'lot-1', tonnageKg: 5000000, incrementCount: 9, incrementTaken: 8, actualSampleKg: 250 };
    const second = { id: 'lot-2', tonnageKg: 1000000, incrementCount: 10, incrementTaken: 10, actualSampleKg: 250 };
    const nextFirst = { ...first, tonnageKg: 5000780, incrementCount: 10 };
    const text = buildEditTimelineText(shipment({ subLots: [first, second] }), { subLots: [nextFirst, second] }, actor);

    expect(text).toContain('Sub Lot 1 Tonnage 5,000.000 MT -> 5,000.780 MT');
    expect(text).toContain('Sub Lot 1 Jumlah increment 9 -> 10');
    expect(text).not.toContain('Sub Lot 2 Sub Lot');
    expect(text).not.toContain('Total');
  });

  it('reports sub lot addition and removal with short labels', () => {
    const first = { id: 'lot-1', tonnageKg: 5000000, incrementCount: 10, incrementTaken: 10, actualSampleKg: 250 };
    const second = { ...first, id: 'lot-2' };
    const added = { ...first, id: 'lot-3' };

    expect(buildEditTimelineText(shipment({ subLots: [first, second] }), { subLots: [first, added] }, actor))
      .toContain('Sub Lot 2 dihapus');
    expect(buildEditTimelineText(shipment({ subLots: [first, second] }), { subLots: [first, second, added] }, actor))
      .toContain('Sub Lot ditambah (jadi 3 Sub Lot)');
  });

  it('limits detailed changes to six and summarizes the rest', () => {
    const text = buildEditTimelineText(shipment(), {
      fileNumber: '5678',
      gar: 4100,
      origin: 'Other Origin',
      barge: 'BG. Changed',
      tugboat: 'TB. Changed',
      initialDraftStart: '2026-10-08T08:00',
      finalDraftStart: '2026-10-10T08:00',
      remarks: 'Updated',
    }, actor);

    expect(text).toContain('dan 2 perubahan lain');
    expect(text).not.toContain('Catatan');
  });
});
