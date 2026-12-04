// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Shipment } from '@/types';
import { MasterTracking } from './MasterTracking';

vi.mock('@/services/repository', () => ({
  repository: { listArchived: vi.fn(() => []) },
}));

const shipment: Shipment = {
  id: 'shipment-navigation-test',
  fileNumber: 'FILE-123',
  gar: 4000,
  origin: 'Indexim Coalindo',
  tugboat: 'TB. Test',
  barge: 'BG. Test',
  initialDraftStart: '2026-10-07T08:00',
  finalDraftStart: '2026-10-09T08:00',
  cargoLoadingPortKg: 10000000,
  cargoDischargePortKg: 10300000,
  commencedDischarge: null,
  completedDischarge: null,
  subLots: [],
  status: 'Sampling',
  remarks: '',
  revisionNote: '',
  createdBy: 'Test',
  createdAt: '2026-10-07T08:00',
  updatedAt: '2026-10-07T08:00',
  documents: [{
    id: 'lp-doc',
    type: 'LP_PROVISIONAL',
    fileName: 'lp-report.pdf',
    extension: 'pdf',
    size: 10,
    mimeType: 'application/pdf',
    uploadedBy: 'Test',
    uploadedAt: '2026-10-07T08:00',
    version: 1,
    driveUrl: 'https://drive.example/lp-report',
  }],
  timeline: [],
  archivedAt: null,
  archivedBy: null,
  archiveReason: null,
};

let container: HTMLDivElement;
let root: Root;
const onOpen = vi.fn<(id: string) => void>();
const onEdit = vi.fn<(id: string) => void>();

function renderTable(item: Shipment = shipment): void {
  act(() => root.render(<MasterTracking
    shipments={[item]}
    user={{ id: 'admin', name: 'Admin', role: 'admin' }}
    notify={() => undefined}
    onOpen={onOpen}
    onEdit={onEdit}
    onChanged={() => undefined}
  />));
}

function getActiveRow(): HTMLTableRowElement {
  const row = container.querySelector<HTMLTableRowElement>('.master-table tbody tr');
  if (!row) throw new Error('Expected an active shipment row');
  return row;
}

beforeEach(() => {
  (globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.clearAllMocks();
  onOpen.mockClear();
  onEdit.mockClear();
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  renderTable();
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  window.getSelection()?.removeAllRanges();
});

describe('MasterTracking row navigation', () => {
  it('opens the shipment detail on row click, Enter, and Space', () => {
    const row = getActiveRow();
    expect(row.tabIndex).toBe(0);
    expect(row.classList.contains('master-row-clickable')).toBe(true);

    act(() => row.dispatchEvent(new MouseEvent('click', { bubbles: true })));
    act(() => row.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })));
    act(() => row.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true })));

    expect(onOpen).toHaveBeenCalledTimes(3);
    expect(onOpen).toHaveBeenCalledWith(shipment.id);
  });

  it('does not navigate when a document link, action menu, or menu button is used', () => {
    const row = getActiveRow();
    const documentLink = row.querySelector<HTMLAnchorElement>('a[href="https://drive.example/lp-report"]');
    const actionMenu = row.querySelector<HTMLButtonElement>('button[aria-label^="Aksi shipment"]');
    if (!documentLink || !actionMenu) throw new Error('Expected document and action links in the row');
    documentLink.addEventListener('click', (event) => event.preventDefault(), { once: true });

    act(() => documentLink.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })));
    act(() => actionMenu.click());
    const editButton = Array.from(row.querySelectorAll<HTMLButtonElement>('.row-action-menu button'))
      .find((button) => button.textContent?.includes('Edit'));
    if (!editButton) throw new Error('Expected the row Edit action');
    act(() => editButton.click());

    expect(onOpen).not.toHaveBeenCalled();
    expect(onEdit).toHaveBeenCalledWith(shipment.id);
  });

  it('does not navigate while text in the row is selected', () => {
    const row = getActiveRow();
    const cell = row.querySelector('td');
    const selection = window.getSelection();
    if (!cell || !selection) throw new Error('Expected a row cell and browser text selection');
    const range = document.createRange();
    range.selectNodeContents(cell);
    selection.removeAllRanges();
    selection.addRange(range);
    expect(selection.toString()).not.toBe('');

    act(() => row.dispatchEvent(new MouseEvent('click', { bubbles: true })));

    expect(onOpen).not.toHaveBeenCalled();
  });

  it('shows the empty File No placeholder and opens that shipment row', () => {
    renderTable({ ...shipment, fileNumber: '' });
    const row = getActiveRow();
    expect(row.cells[0]?.textContent).toBe('(belum ada)');
    expect(row.cells[0]?.querySelector('.muted')).not.toBeNull();

    act(() => row.dispatchEvent(new MouseEvent('click', { bubbles: true })));

    expect(onOpen).toHaveBeenCalledWith(shipment.id);
  });
});
