// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { repository } from '@/services/repository';
import type { Shipment, User } from '@/types';
import { ShipmentEditor } from './ShipmentEditor';

vi.mock('@/services/repository', () => ({
  repository: {
    editShipment: vi.fn(() => true),
    changeStatus: vi.fn(),
  },
}));

vi.mock('@/services/documentStorage', () => ({
  deleteUploadedShipmentDocuments: vi.fn(),
  uploadPendingShipmentDocuments: vi.fn(async (documents: Array<{ id: string }>) => ({
    documents: documents.map((document) => ({ ...document, storagePath: `shipments/surveyor-uid/shipment-1/${document.id}` })),
    uploadedPaths: documents.map((document) => `shipments/surveyor-uid/shipment-1/${document.id}`),
  })),
}));

const admin: User = { id: 'admin', name: 'Admin Operasional', role: 'admin' };
const item: Shipment = {
  id: 'shipment-1',
  fileNumber: '1234',
  gar: 4000,
  origin: 'Indexim Coalindo',
  tugboat: 'TB. Test',
  barge: 'BG. Test',
  initialDraftStart: '2026-11-25T08:00',
  finalDraftStart: null,
  cargoLoadingPortKg: null,
  cargoDischargePortKg: null,
  commencedDischarge: null,
  completedDischarge: null,
  subLots: [],
  status: 'Menunggu BAST Kosong',
  remarks: '',
  revisionNote: '',
  createdBy: 'Surveyor',
  createdByUid: 'surveyor-uid',
  createdAt: '2026-11-25T08:00',
  updatedAt: '2026-11-25T08:00',
  documents: [],
  timeline: [],
  archivedAt: null,
  archivedBy: null,
  archiveReason: null,
};

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  (globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.clearAllMocks();
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => root.render(<ShipmentEditor shipment={item} user={admin} onCancel={() => undefined} onSaved={() => undefined} />));
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe('ShipmentEditor BAST upload', () => {
  it('advances eligible shipments when BAST Kosong is uploaded through the document controls', async () => {
    const uploadRow = Array.from(container.querySelectorAll('.upload-field'))
      .find((row) => row.textContent?.includes('BAST Kosong'));
    const input = uploadRow?.querySelector<HTMLInputElement>('input[type="file"]');
    if (!input) throw new Error('Expected the BAST Kosong document control');
    const file = new File(['pdf'], 'bast.pdf', { type: 'application/pdf' });
    Object.defineProperty(input, 'files', { configurable: true, value: [file] });
    act(() => input.dispatchEvent(new Event('change', { bubbles: true })));

    const saveButton = Array.from(container.querySelectorAll('button'))
      .find((button) => button.textContent?.includes('Simpan perubahan'));
    if (!saveButton) throw new Error('Expected the save changes button');
    await act(async () => {
      saveButton.click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(repository.editShipment).toHaveBeenCalledWith('shipment-1', expect.objectContaining({
      documents: [expect.objectContaining({ type: 'BAST_BLANK', fileName: 'bast.pdf', version: 1 })],
    }), admin);
    expect(repository.changeStatus).toHaveBeenCalledWith(
      'shipment-1',
      'Menunggu BAST TTD',
      admin.name,
      `BAST kosong diunggah oleh ${admin.name}`,
    );
  });
});
