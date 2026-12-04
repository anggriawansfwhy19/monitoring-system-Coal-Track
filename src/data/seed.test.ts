import { describe, expect, it } from 'vitest';
import seed from './seed-shipments.json';
import type { Shipment } from '@/types';

const shipments = seed as Shipment[];

describe('KAI workbook seed', () => {
  it('imports only unique shipment rows and keeps their status unavailable', () => {
    expect(shipments).toHaveLength(387);
    expect(new Set(shipments.map((shipment) => shipment.id)).size).toBe(387);
    expect(shipments.every((shipment) => shipment.status === 'Status tidak tersedia')).toBe(true);
    expect(shipments.every((shipment) => shipment.createdBy === 'Imported from Monitoring DP KAI 2026')).toBe(true);
    expect(shipments.filter((shipment) => !shipment.fileNumber)).toHaveLength(28);
  });

  it('preserves actual workbook fields and maps only supplied documents', () => {
    const first = shipments[0];
    expect(first).toMatchObject({
      id: 'kai-row-4',
      fileNumber: '',
      barge: 'BG. AZAMARA 3',
      tugboat: '',
      origin: 'Indexim Coalindo',
      initialDraftStart: '2025-12-25T14:30',
      cargoDischargePortKg: 7527474,
      gar: null,
      cargoLoadingPortKg: null,
      subLots: [],
    });

    const documentCounts = shipments.flatMap((shipment) => shipment.documents)
      .reduce<Record<string, number>>((counts, document) => {
        counts[document.type] = (counts[document.type] ?? 0) + 1;
        return counts;
      }, {});
    expect(documentCounts).toEqual({
      COA: 342,
      BAST_SIGNED: 151,
      LP_PROVISIONAL: 24,
      DOC_INITIAL_FINAL: 23,
    });
    expect(shipments.find((shipment) => shipment.id === 'kai-row-67')?.commencedDischarge).toBeNull();
    expect(shipments.find((shipment) => shipment.id === 'kai-row-67')?.documents.every((document) =>
      document.size === undefined &&
      document.mimeType === undefined &&
      document.uploadedBy === undefined &&
      document.uploadedAt === undefined &&
      document.version === undefined,
    )).toBe(true);
    const linkedDocument = shipments.flatMap((shipment) => shipment.documents).find((document) => document.driveUrl);
    expect(linkedDocument?.fileName).toBeTruthy();
    expect(linkedDocument?.size).toBeUndefined();
  });

  it('keeps the existing Master Final value for the imported range sample', () => {
    const sample = shipments.find((shipment) => shipment.id === 'kai-row-20');
    expect(sample?.finalDraftStart).toBe('2026-02-02T16:25');
    expect(sample?.finalDraftEnd).toBe('2026-02-02T16:25');
    expect(sample?.finalDraftRangeStart).toBe('2026-02-02T15:55');
  });
});
