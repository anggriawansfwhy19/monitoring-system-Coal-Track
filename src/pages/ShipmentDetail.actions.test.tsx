// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MAX_FILE_SIZE } from '@/config/app';
import { repository } from '@/services/repository';
import type { Shipment, User } from '@/types';
import { DocumentRow, ShipmentDetail } from './ShipmentDetail';

vi.mock('@/services/repository', () => ({
  repository: {
    addDocument: vi.fn(),
    changeStatus: vi.fn(),
    update: vi.fn(),
  },
}));

const admin: User = { id: 'admin', name: 'Admin Operasional', role: 'admin' };

function shipment(status: Shipment['status'] = 'Menunggu BAST Kosong'): Shipment {
  return {
    id: 'shipment-1',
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
    subLots: [],
    status,
    remarks: '',
    revisionNote: '',
    createdBy: 'Surveyor',
    createdAt: '2026-11-25T08:00',
    updatedAt: '2026-11-25T08:00',
    documents: [
      { id: 'bast-v1', type: 'BAST_BLANK', fileName: 'bast-v1.pdf', extension: 'pdf', size: 10, mimeType: 'application/pdf', uploadedBy: 'Admin', uploadedAt: '2026-11-25T08:00', version: 1 },
      { id: 'bast-v2', type: 'BAST_BLANK', fileName: 'bast-v2.pdf', extension: 'pdf', size: 10, mimeType: 'application/pdf', uploadedBy: 'Admin', uploadedAt: '2026-11-25T09:00', version: 2 },
    ],
    timeline: [],
    archivedAt: null,
    archivedBy: null,
    archiveReason: null,
  };
}

let container: HTMLDivElement;
let root: Root;

function renderDetail(item = shipment(), user = admin, notify = () => undefined): void {
  act(() => root.render(<ShipmentDetail
    shipment={item}
    user={user}
    onBack={() => undefined}
    onContinue={() => undefined}
    onEdit={() => undefined}
    onChange={() => undefined}
    notify={notify}
  />));
}

async function clickButton(text: string): Promise<void> {
  const button = Array.from(container.querySelectorAll('button'))
    .find((candidate) => candidate.textContent?.includes(text));
  if (!button) throw new Error(`Missing button containing "${text}"`);
  await act(async () => {
    button.click();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

beforeEach(() => {
  (globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.clearAllMocks();
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.restoreAllMocks();
});

describe('admin BAST Kosong actions', () => {
  it('disables local-file downloads and does not invoke a download handler', () => {
    const notify = vi.fn();
    const onDownload = vi.fn(() => notify('Download placeholder'));
    act(() => root.render(<DocumentRow
      doc={{ id: 'local-doc', type: 'BAST_SIGNED', fileName: 'signed.pdf', extension: 'pdf' }}
      onDownload={onDownload}
    />));

    const button = container.querySelector<HTMLButtonElement>('.document-row button');
    if (!button) throw new Error('Expected the document download control');
    const explanation = 'Unduh aktif setelah penyimpanan file tersambung (tahap berikutnya)';
    expect(button.disabled).toBe(true);
    expect(button.getAttribute('aria-disabled')).toBe('true');
    expect(button.title).toBe(explanation);
    expect(button.getAttribute('aria-label')).toBe(explanation);
    act(() => button.click());
    expect(onDownload).not.toHaveBeenCalled();
    expect(notify).not.toHaveBeenCalled();
  });

  it('shows both actions only to admins in eligible statuses', () => {
    for (const status of ['Discharge Selesai', 'Menunggu BAST Kosong'] as const) {
      renderDetail(shipment(status));
      const panel = container.querySelector('.bast-preparation-panel');
      expect(panel?.textContent).toContain('Upload BAST Kosong');
      expect(panel?.textContent).toContain('Tandai dikirim manual (WA)');
    }

    renderDetail(shipment('Menunggu BAST TTD'));
    expect(container.querySelector('.bast-preparation-panel')).toBeNull();

    renderDetail(shipment('Menunggu BAST Kosong'), { id: 'surveyor', name: 'Surveyor', role: 'surveyor' });
    expect(container.querySelector('.bast-preparation-panel')).toBeNull();
  });

  it('uploads a new BAST version and advances the status with the timeline action', async () => {
    const notify = vi.fn();
    renderDetail(shipment(), admin, notify);
    const input = container.querySelector<HTMLInputElement>('.bast-preparation-panel input[type="file"]');
    if (!input) throw new Error('Expected the BAST Kosong upload control');
    expect(input.accept).toBe('.pdf,.doc,.docx');
    expect(container.textContent).toContain('bast-v2.pdf · isi file belum tersimpan');
    const file = new File(['pdf'], 'bast-v3.pdf', { type: 'application/pdf' });
    Object.defineProperty(input, 'files', { configurable: true, value: [file] });
    await act(async () => {
      input.dispatchEvent(new Event('change', { bubbles: true }));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(repository.addDocument).toHaveBeenCalledWith('shipment-1', expect.objectContaining({
      type: 'BAST_BLANK',
      fileName: 'bast-v3.pdf',
      version: 3,
      uploadedBy: admin.name,
    }));
    expect(repository.changeStatus).toHaveBeenCalledWith(
      'shipment-1',
      'Menunggu BAST TTD',
      admin.name,
      `BAST kosong diunggah oleh ${admin.name}`,
    );
    expect(notify).toHaveBeenCalledWith('Informasi dokumen dicatat, tetapi isi file belum tersimpan karena penyimpanan file belum terhubung.');
  });

  it('rejects unsupported extensions and files larger than 10 MB', () => {
    const notify = vi.fn();
    renderDetail(shipment(), admin, notify);
    const input = container.querySelector<HTMLInputElement>('.bast-preparation-panel input[type="file"]');
    if (!input) throw new Error('Expected the BAST Kosong upload control');

    for (const file of [
      new File(['bad'], 'bast.exe', { type: 'application/octet-stream' }),
      new File([new Uint8Array(MAX_FILE_SIZE + 1)], 'bast.docx', { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }),
    ]) {
      Object.defineProperty(input, 'files', { configurable: true, value: [file] });
      act(() => input.dispatchEvent(new Event('change', { bubbles: true })));
    }

    expect(notify).toHaveBeenNthCalledWith(1, 'Format file harus PDF, DOC, atau DOCX.');
    expect(notify).toHaveBeenNthCalledWith(2, 'Ukuran file maksimal 10 MB.');
    expect(repository.addDocument).not.toHaveBeenCalled();
  });

  it('rejects unsupported and oversized COA files before changing shipment status', () => {
    const notify = vi.fn();
    renderDetail(shipment('Menunggu COA'), admin, notify);
    const input = container.querySelector<HTMLInputElement>('.upload-coa input[type="file"]');
    if (!input) throw new Error('Expected the COA upload control');

    for (const file of [
      new File(['bad'], 'coa.exe', { type: 'application/octet-stream' }),
      new File([new Uint8Array(MAX_FILE_SIZE + 1)], 'coa.pdf', { type: 'application/pdf' }),
    ]) {
      Object.defineProperty(input, 'files', { configurable: true, value: [file] });
      act(() => input.dispatchEvent(new Event('change', { bubbles: true })));
    }

    expect(notify).toHaveBeenNthCalledWith(1, 'Format file harus PDF, DOC, atau DOCX.');
    expect(notify).toHaveBeenNthCalledWith(2, 'Ukuran file maksimal 10 MB.');
    expect(repository.addDocument).not.toHaveBeenCalled();
    expect(repository.changeStatus).not.toHaveBeenCalled();
  });

  it('requires confirmation before marking the BAST as manually sent', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
    renderDetail();

    await clickButton('Tandai dikirim manual (WA)');
    expect(confirm).toHaveBeenLastCalledWith('BAST kosong tidak diunggah dan dikirim manual ke surveyor. Lanjutkan?');
    expect(repository.changeStatus).not.toHaveBeenCalled();

    await clickButton('Tandai dikirim manual (WA)');
    expect(repository.changeStatus).toHaveBeenCalledWith(
      'shipment-1',
      'Menunggu BAST TTD',
      admin.name,
      'BAST kosong dikirim manual',
    );
  });
});
