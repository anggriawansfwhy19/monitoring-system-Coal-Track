// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { repository } from '@/services/repository';
import type { Shipment } from '@/types';
import { ShipmentWizard } from './ShipmentWizard';

vi.mock('@/services/repository', () => ({
  repository: {
    create: vi.fn(),
    get: vi.fn(() => undefined),
    update: vi.fn(),
    changeStatus: vi.fn(),
  },
}));

vi.mock('@/services/documentStorage', () => ({
  deleteUploadedShipmentDocuments: vi.fn(),
  uploadPendingShipmentDocuments: vi.fn(async (documents: Array<{ id: string }>, files: Map<string, File>, ownerUid: string, shipmentId: string) => {
    const uploadedPaths: string[] = [];
    const storedDocuments = documents.map((document) => {
      if (!files.has(document.id)) return document;
      const storagePath = `shipments/${ownerUid}/${shipmentId}/${document.id}`;
      uploadedPaths.push(storagePath);
      return { ...document, storagePath };
    });
    return { documents: storedDocuments, uploadedPaths };
  }),
}));

let container: HTMLDivElement;
let root: Root;

function stepFourShipment(): Shipment {
  return {
    id: 'existing-shipment',
    fileNumber: '1234',
    gar: 4000,
    origin: 'Indexim Coalindo',
    tugboat: 'TB. TEST',
    barge: 'BG. TEST',
    initialDraftStart: '2026-11-25T08:00',
    finalDraftStart: '2026-11-25T12:00',
    cargoLoadingPortKg: 10000000,
    cargoDischargePortKg: 10000000,
    commencedDischarge: null,
    completedDischarge: null,
    subLots: [{ id: 'lot-1', tonnageKg: 10000000, incrementCount: 10, incrementTaken: 10, actualSampleKg: 250 }],
    status: 'Dokumen Diunggah',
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
}

function cargoStepShipment(status: Shipment['status'] = 'Initial Draft'): Shipment {
  return {
    ...stepFourShipment(),
    status,
    cargoLoadingPortKg: 10000000,
    cargoDischargePortKg: 10000000,
  };
}

function renderWizard(shipment?: Shipment): void {
  act(() => {
    root.render(<ShipmentWizard
      user={{ id: 'surveyor', uid: 'surveyor-uid', name: 'Surveyor', role: 'surveyor' }}
      shipment={shipment}
      onCancel={() => undefined}
      onSaved={() => undefined}
    />);
  });
}

beforeEach(() => {
  (globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.clearAllMocks();
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  renderWizard();
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

function setValue(input: HTMLInputElement, value: string): void {
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
}

function setTextareaValue(input: HTMLTextAreaElement, value: string): void {
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set?.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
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

describe('ShipmentWizard draft date fields', () => {
  it('requires one Initial Draft field and reports an error when saving step 1 empty', async () => {
    expect(container.querySelectorAll('input[type="date"]')).toHaveLength(1);
    expect(container.querySelectorAll('input[type="time"]')).toHaveLength(1);
    expect(container.textContent).toContain('Initial Draft *');
    expect(container.textContent?.toLowerCase()).not.toContain('mulai');
    expect(container.textContent?.toLowerCase()).not.toContain('selesai');

    await clickButton('Simpan & Lanjut');
    expect(container.textContent).toContain('File no dan waktu Initial Draft wajib diisi.');
  });

  describe('ShipmentWizard document uploads', () => {
    it('uploads selected document bytes before saving Storage paths to the shipment', async () => {
      const shipment = { ...stepFourShipment(), status: 'Final Draft' as const };
      vi.mocked(repository.get).mockReturnValueOnce(shipment);
      act(() => root.unmount());
      root = createRoot(container);
      renderWizard(shipment);

      for (const label of ['LP Provisional Report', 'DP Provisional Report', 'Dokumentasi Initial dan Final']) {
        const row = Array.from(container.querySelectorAll('.upload-field'))
          .find((candidate) => candidate.textContent?.includes(label));
        const input = row?.querySelector<HTMLInputElement>('input[type="file"]');
        if (!input) throw new Error(`Expected upload control for ${label}`);
        const file = new File(['document bytes'], `${label}.pdf`, { type: 'application/pdf' });
        Object.defineProperty(input, 'files', { configurable: true, value: [file] });
        await act(async () => {
          input.dispatchEvent(new Event('change', { bubbles: true }));
        });
      }

      await clickButton('Simpan & Lanjut');

      expect(repository.update).toHaveBeenCalledWith('existing-shipment', expect.objectContaining({
        documents: expect.arrayContaining([
          expect.objectContaining({ type: 'LP_PROVISIONAL', storagePath: expect.stringMatching(/^shipments\/surveyor-uid\/existing-shipment\/doc-/) }),
          expect.objectContaining({ type: 'DP_PROVISIONAL', storagePath: expect.stringMatching(/^shipments\/surveyor-uid\/existing-shipment\/doc-/) }),
          expect.objectContaining({ type: 'DOC_INITIAL_FINAL', storagePath: expect.stringMatching(/^shipments\/surveyor-uid\/existing-shipment\/doc-/) }),
        ]),
      }), 'Surveyor');
    });
  });

  it('saves the canonical Initial Draft and requires one Final Draft field in step 2', async () => {
    const fileNumber = container.querySelector<HTMLInputElement>('.reg-identity-fields input');
    const date = container.querySelector<HTMLInputElement>('input[type="date"]');
    const time = container.querySelector<HTMLInputElement>('input[type="time"]');
    if (!fileNumber || !date || !time) throw new Error('Expected the step 1 fields to render');

    setValue(fileNumber, '1234');
    setValue(date, '2026-11-25');
    setValue(time, '08:00');
    await clickButton('Simpan & Lanjut');

    expect(repository.create).toHaveBeenCalledWith(expect.objectContaining({
      fileNumber: '1234',
      initialDraftStart: '2026-11-25T08:00',
    }));
    expect(container.querySelectorAll('input[type="date"]')).toHaveLength(1);
    expect(container.querySelectorAll('input[type="time"]')).toHaveLength(1);
    expect(container.textContent).toContain('Final Draft *');
    expect(container.textContent?.toLowerCase()).not.toContain('mulai');
    expect(container.textContent?.toLowerCase()).not.toContain('selesai');

    await clickButton('Simpan & Lanjut');
    expect(container.textContent).toContain('Final Draft serta Cargo LP dan DP wajib diisi.');
  });

  it('requires Commenced to save step 4 and Completed before submit', async () => {
    const shipment = stepFourShipment();
    vi.mocked(repository.get).mockReturnValue(shipment);
    act(() => root.unmount());
    root = createRoot(container);
    renderWizard(shipment);

    await clickButton('Simpan & Lanjut');
    expect(container.textContent).toContain('Commenced Discharged wajib diisi.');
    expect(container.textContent).not.toContain('Actual Sample');

    const dates = container.querySelectorAll<HTMLInputElement>('input[type="date"]');
    const times = container.querySelectorAll<HTMLInputElement>('input[type="time"]');
    if (!dates[0] || !times[0]) throw new Error('Expected Commenced Discharge inputs to render');
    setValue(dates[0], '2026-11-25');
    setValue(times[0], '09:00');
    await clickButton('Simpan & Lanjut');
    expect(container.textContent).not.toContain('Actual Sample');

    await clickButton('Submit Complete Discharge');
    expect(container.textContent).toContain('Completed Discharged wajib diisi sebelum submit.');
  });

  it('blocks Completed Discharge earlier than Commenced Discharge', async () => {
    const shipment = stepFourShipment();
    vi.mocked(repository.get).mockReturnValue(shipment);
    act(() => root.unmount());
    root = createRoot(container);
    renderWizard(shipment);

    const dates = container.querySelectorAll<HTMLInputElement>('input[type="date"]');
    const times = container.querySelectorAll<HTMLInputElement>('input[type="time"]');
    if (!dates[0] || !dates[1] || !times[0] || !times[1]) throw new Error('Expected both discharge date fields to render');
    setValue(dates[0], '2026-11-25');
    setValue(times[0], '09:00');
    setValue(dates[1], '2026-11-25');
    setValue(times[1], '08:30');

    await clickButton('Simpan & Lanjut');
    expect(container.textContent).toContain('Completed Discharged harus setelah Commenced Discharged.');
  });

  it('keeps the last sub lot editable and saves its typed tonnage as kilograms', async () => {
    const shipment = stepFourShipment();
    vi.mocked(repository.get).mockReturnValue(shipment);
    act(() => root.unmount());
    root = createRoot(container);
    renderWizard(shipment);

    const tonnage = Array.from(container.querySelectorAll<HTMLInputElement>('input'))
      .find((input) => input.closest('label')?.textContent?.includes('Tonnage (MT)'));
    if (!tonnage) throw new Error('Expected an editable tonnage input');
    expect(tonnage.disabled).toBe(false);
    expect(container.textContent?.toLowerCase()).not.toContain('otomatis');
    setValue(tonnage, '5000.78');

    const dates = container.querySelectorAll<HTMLInputElement>('input[type="date"]');
    const times = container.querySelectorAll<HTMLInputElement>('input[type="time"]');
    if (!dates[0] || !times[0]) throw new Error('Expected Commenced Discharge inputs to render');
    setValue(dates[0], '2026-11-25');
    setValue(times[0], '09:00');
    await clickButton('Simpan');

    expect(repository.update).toHaveBeenCalledWith('existing-shipment', expect.objectContaining({
      subLots: [expect.objectContaining({ id: 'lot-1', tonnageKg: 5000780, actualSampleKg: 250 })],
    }), 'Surveyor');
  });

  it('saves sub lot totals independently of Cargo DP without warnings or errors', async () => {
    const shipment = stepFourShipment();
    vi.mocked(repository.get).mockReturnValue(shipment);
    act(() => root.unmount());
    root = createRoot(container);
    renderWizard(shipment);

    const tonnage = Array.from(container.querySelectorAll<HTMLInputElement>('input'))
      .find((input) => input.closest('label')?.textContent?.includes('Tonnage (MT)'));
    if (!tonnage) throw new Error('Expected an editable tonnage input');
    setValue(tonnage, '9,500.000');

    const dates = container.querySelectorAll<HTMLInputElement>('input[type="date"]');
    const times = container.querySelectorAll<HTMLInputElement>('input[type="time"]');
    if (!dates[0] || !times[0]) throw new Error('Expected Commenced Discharge inputs');
    setValue(dates[0], '2026-11-25');
    setValue(times[0], '09:00');
    await clickButton('Simpan');

    expect(container.querySelector('.form-error')).toBeNull();
    expect(container.querySelector('.warning-note')).toBeNull();
    expect(container.textContent).not.toContain('Selisih terhadap Cargo DP');
    expect(repository.update).toHaveBeenCalledWith('existing-shipment', expect.objectContaining({
      subLots: [expect.objectContaining({ id: 'lot-1', tonnageKg: 9500000 })],
    }), 'Surveyor');
    const savedPatch = vi.mocked(repository.update).mock.calls[0]?.[1];
    expect(savedPatch).not.toHaveProperty('cargoDischargePortKg');
    expect(shipment.cargoDischargePortKg).toBe(10000000);
  });

  it('blocks saving when any sub lot tonnage is empty', async () => {
    const shipment = stepFourShipment();
    vi.mocked(repository.get).mockReturnValue(shipment);
    act(() => root.unmount());
    root = createRoot(container);
    renderWizard(shipment);

    const tonnage = Array.from(container.querySelectorAll<HTMLInputElement>('input'))
      .find((input) => input.closest('label')?.textContent?.includes('Tonnage (MT)'));
    if (!tonnage) throw new Error('Expected an editable tonnage input');
    setValue(tonnage, '');
    await clickButton('Simpan');

    expect(container.textContent).toContain('Tonnage Sub Lot 1 wajib diisi.');
    expect(repository.update).not.toHaveBeenCalled();
  });

  it('shows live cargo variance, saves a trimmed note, and clears it when values return in range', async () => {
    const shipment = cargoStepShipment();
    vi.mocked(repository.get).mockReturnValue(shipment);
    act(() => root.unmount());
    root = createRoot(container);
    renderWizard(shipment);

    const cargoInputs = Array.from(container.querySelectorAll<HTMLInputElement>('input'))
      .filter((input) => input.closest('label')?.textContent?.includes('(MT)'));
    if (!cargoInputs[0] || !cargoInputs[1]) throw new Error('Expected Cargo LP and DP inputs');
    setValue(cargoInputs[0], '10,313.500');
    setValue(cargoInputs[1], '10,412.700');

    expect(container.textContent).toContain('Selisih DP terhadap LP: +99.200 MT (0.96%). Batas: 0.5%.');
    expect(container.textContent).toContain('Selisih Cargo DP terhadap LP di luar batas 0.5%.');
    const note = container.querySelector<HTMLTextAreaElement>('.cargo-variance-note textarea');
    if (!note) throw new Error('Expected the optional cargo variance note');
    setTextareaValue(note, '  Timbang ulang  ');
    await clickButton('Simpan');

    expect(repository.update).toHaveBeenNthCalledWith(1, shipment.id, expect.objectContaining({
      cargoLoadingPortKg: 10313500,
      cargoDischargePortKg: 10412700,
      cargoVarianceNote: 'Timbang ulang',
    }), 'Surveyor');

    setValue(cargoInputs[1], '10,365.000');
    expect(container.textContent).toContain('Selisih DP terhadap LP: +51.500 MT (0.50%). Batas: 0.5%.');
    expect(container.textContent).not.toContain('Selisih Cargo DP terhadap LP di luar batas');
    expect(container.querySelector('.cargo-variance-note textarea')).toBeNull();
    await clickButton('Simpan');
    expect(repository.update).toHaveBeenNthCalledWith(2, shipment.id, expect.objectContaining({
      cargoVarianceNote: undefined,
    }), 'Surveyor');
  });

  it('allows saving an outside pair without a note and shows the warning on review', async () => {
    const shipment = cargoStepShipment();
    vi.mocked(repository.get).mockReturnValue(shipment);
    act(() => root.unmount());
    root = createRoot(container);
    renderWizard(shipment);

    const cargoInputs = Array.from(container.querySelectorAll<HTMLInputElement>('input'))
      .filter((input) => input.closest('label')?.textContent?.includes('(MT)'));
    if (!cargoInputs[0] || !cargoInputs[1]) throw new Error('Expected Cargo LP and DP inputs');
    setValue(cargoInputs[1], '10,412.700');
    await clickButton('Simpan');
    expect(repository.update).toHaveBeenCalledWith(shipment.id, expect.objectContaining({
      cargoVarianceNote: '',
    }), 'Surveyor');

    const reviewShipment = { ...shipment, status: 'Sampling' as const, cargoDischargePortKg: 10412700, cargoVarianceNote: 'Cek ulang' };
    act(() => root.unmount());
    root = createRoot(container);
    renderWizard(reviewShipment);
    expect(container.textContent).toContain('Selisih Cargo DP terhadap LP di luar batas 0.5%.');
    expect(container.textContent).toContain('Keterangan: Cek ulang');
  });
});
