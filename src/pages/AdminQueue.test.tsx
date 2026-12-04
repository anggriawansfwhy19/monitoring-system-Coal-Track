// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Shipment } from '@/types';
import { AdminQueue } from './AdminQueue';

function shipment(id: string, status: Shipment['status'], dpKg: number, archivedAt: string | null = null): Shipment {
  return {
    id,
    fileNumber: id,
    gar: 4000,
    origin: 'Indexim Coalindo',
    tugboat: 'TB. Test',
    barge: `BG. ${id}`,
    initialDraftStart: '2026-10-07T08:00',
    finalDraftStart: '2026-10-09T08:00',
    cargoLoadingPortKg: 10000000,
    cargoDischargePortKg: dpKg,
    commencedDischarge: null,
    completedDischarge: null,
    subLots: [],
    status,
    remarks: '',
    revisionNote: '',
    createdBy: 'Test',
    createdAt: '2026-10-07T08:00',
    updatedAt: '2026-10-07T08:00',
    documents: [],
    timeline: [],
    archivedAt,
    archivedBy: archivedAt ? 'Admin' : null,
    archiveReason: archivedAt ? 'Archived test' : null,
  };
}

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  (globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe('AdminQueue cargo variance group', () => {
  it('counts and opens only outside, active, non-Complete shipments', () => {
    const onOpen = vi.fn();
    act(() => root.render(<AdminQueue
      shipments={[
        shipment('outside-sampling', 'Sampling', 10100000),
        shipment('outside-complete', 'Complete', 10100000),
        shipment('outside-archived', 'Sampling', 10100000, '2026-10-10T08:00'),
        shipment('within-range', 'Sampling', 10000000),
      ]}
      onOpen={onOpen}
    />));

    const group = Array.from(container.querySelectorAll('.queue-panel'))
      .find((panel) => panel.querySelector('h2')?.textContent === 'Selisih Cargo di Luar Batas');
    if (!group) throw new Error('Expected the cargo variance queue group');
    expect(group.textContent).toContain('1 shipment di luar batas');
    const row = group.querySelector<HTMLButtonElement>('.queue-item');
    expect(row?.textContent).toContain('outside-sampling');
    expect(group.querySelectorAll('.queue-item')).toHaveLength(1);

    act(() => row?.click());
    expect(onOpen).toHaveBeenCalledWith('outside-sampling');
  });
});

describe('AdminQueue BAST group', () => {
  it('lists shipments that need a blank BAST action', () => {
    act(() => root.render(<AdminQueue
      shipments={[
        shipment('legacy-discharge', 'Discharge Selesai', 10000000),
        shipment('waiting-blank-bast', 'Menunggu BAST Kosong', 10000000),
        shipment('waiting-signature', 'Menunggu BAST TTD', 10000000),
      ]}
      onOpen={() => undefined}
    />));

    const group = Array.from(container.querySelectorAll('.queue-panel'))
      .find((panel) => panel.querySelector('h2')?.textContent === 'BAST Kosong menunggu tindakan');
    if (!group) throw new Error('Expected the BAST Kosong queue group');
    expect(group.querySelectorAll('.queue-item')).toHaveLength(2);
    expect(group.textContent).toContain('legacy-discharge');
    expect(group.textContent).toContain('waiting-blank-bast');
    expect(group.textContent).not.toContain('waiting-signature');
  });
});
