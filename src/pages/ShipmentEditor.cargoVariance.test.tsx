// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { repository } from '@/services/repository';
import type { Shipment } from '@/types';
import { ShipmentEditor } from './ShipmentEditor';

vi.mock('@/services/repository', () => ({
  repository: { editShipment: vi.fn(() => true), changeStatus: vi.fn() },
}));

const shipment: Shipment = {
  id: 'shipment-edit',
  fileNumber: '1234',
  gar: 4000,
  origin: 'Indexim Coalindo',
  tugboat: 'TB. Test',
  barge: 'BG. Test',
  initialDraftStart: '2026-11-25T08:00',
  finalDraftStart: '2026-11-25T12:00',
  cargoLoadingPortKg: 10000000,
  cargoDischargePortKg: 10000000,
  commencedDischarge: null,
  completedDischarge: null,
  subLots: [{ id: 'lot-1', tonnageKg: 1000000, incrementCount: 10, incrementTaken: 10, actualSampleKg: 250 }],
  status: 'Sampling',
  remarks: '',
  revisionNote: '',
  createdBy: 'Surveyor',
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

function setValue(input: HTMLInputElement | HTMLTextAreaElement, value: string): void {
  act(() => {
    const prototype = input instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(prototype, 'value')?.set?.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
}

function clickSave(): void {
  const button = Array.from(container.querySelectorAll('button'))
    .find((candidate) => candidate.textContent?.includes('Simpan perubahan'));
  if (!button) throw new Error('Expected the save changes button');
  act(() => button.click());
}

beforeEach(() => {
  (globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.clearAllMocks();
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => root.render(<ShipmentEditor
    shipment={shipment}
    user={{ id: 'admin', name: 'Admin', role: 'admin' }}
    onCancel={() => undefined}
    onSaved={() => undefined}
  />));
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe('ShipmentEditor cargo variance', () => {
  it('shows a live warning and saves then clears the optional note', () => {
    const inputs = Array.from(container.querySelectorAll<HTMLInputElement>('input'))
      .filter((input) => input.closest('label')?.textContent?.includes('(MT)'));
    if (!inputs[0] || !inputs[1]) throw new Error('Expected Cargo LP and DP inputs');
    setValue(inputs[0], '10,313.500');
    setValue(inputs[1], '10,412.700');

    expect(container.textContent).toContain('Selisih DP terhadap LP: +99.200 MT (0.96%). Batas: 0.5%.');
    const note = container.querySelector<HTMLTextAreaElement>('.cargo-variance-note textarea');
    if (!note) throw new Error('Expected the optional cargo variance note');
    setValue(note, 'Catatan dari admin');
    clickSave();
    expect(repository.editShipment).toHaveBeenNthCalledWith(1, shipment.id, expect.objectContaining({
      cargoLoadingPortKg: 10313500,
      cargoDischargePortKg: 10412700,
      cargoVarianceNote: 'Catatan dari admin',
      subLots: [expect.objectContaining({ id: 'lot-1', actualSampleKg: 250 })],
    }), expect.objectContaining({ role: 'admin' }));

    setValue(inputs[1], '10,365.000');
    expect(container.querySelector('.cargo-variance-note textarea')).toBeNull();
    clickSave();
    expect(repository.editShipment).toHaveBeenNthCalledWith(2, shipment.id, expect.objectContaining({
      cargoVarianceNote: undefined,
    }), expect.objectContaining({ role: 'admin' }));
  });
});
