// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { repository } from '@/services/repository';
import type { Shipment } from '@/types';
import { MasterTracking } from './MasterTracking';

vi.mock('@/services/repository', () => ({
  repository: { listArchived: vi.fn(() => []) },
}));

function shipment(id: string, cargoLoadingPortKg: number | null, cargoDischargePortKg: number | null): Shipment {
  return {
    id,
    fileNumber: id,
    gar: 4000,
    origin: 'Indexim Coalindo',
    tugboat: 'TB. Test',
    barge: `BG. ${id}`,
    initialDraftStart: '2026-10-07T08:00',
    finalDraftStart: '2026-10-09T08:00',
    cargoLoadingPortKg,
    cargoDischargePortKg,
    commencedDischarge: null,
    completedDischarge: null,
    subLots: [],
    status: 'Sampling',
    remarks: '',
    revisionNote: '',
    createdBy: 'Test',
    createdAt: '2026-10-07T08:00',
    updatedAt: '2026-10-07T08:00',
    documents: [],
    timeline: [],
    archivedAt: null,
    archivedBy: null,
    archiveReason: null,
  };
}

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  (globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.clearAllMocks();
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => root.render(<MasterTracking
    shipments={[
      shipment('outside', 10000000, 10100000),
      shipment('ok', 10000000, 10000000),
      shipment('unknown', null, 10100000),
    ]}
    user={{ id: 'admin', name: 'Admin', role: 'admin' }}
    notify={() => undefined}
    onOpen={() => undefined}
    onEdit={() => undefined}
    onChanged={() => undefined}
  />));
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe('MasterTracking cargo variance filter', () => {
  it('filters the existing table rows to outside shipments without changing its columns', () => {
    const table = container.querySelector<HTMLTableElement>('.master-table');
    const filter = Array.from(container.querySelectorAll('label'))
      .find((label) => label.textContent?.includes('Selisih cargo di luar batas'))
      ?.querySelector<HTMLInputElement>('input');
    if (!table || !filter) throw new Error('Expected the Master table and cargo variance filter');
    const headersBefore = table.querySelectorAll('thead th').length;
    expect(table.querySelectorAll('tbody tr')).toHaveLength(3);

    act(() => filter.click());

    expect(table.querySelectorAll('tbody tr')).toHaveLength(1);
    expect(table.querySelector('tbody tr')?.textContent).toContain('outside');
    expect(table.querySelectorAll('thead th')).toHaveLength(headersBefore);
    expect(repository.listArchived).toHaveBeenCalled();
  });
});
