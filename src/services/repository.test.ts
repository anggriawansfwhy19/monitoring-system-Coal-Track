import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LocalStorageShipmentRepository, seedShipments } from './repository';
import type { Shipment, User } from '@/types';
import { buildExportRows } from './export';

const admin: User = { id: 'admin-1', name: 'Rina', role: 'admin' };
const surveyor: User = { id: 'surveyor-1', name: 'Budi', role: 'surveyor' };

const shipment = (overrides: Partial<Shipment> = {}): Shipment => ({
  id: 'shipment-1',
  fileNumber: '1234',
  gar: 4000,
  origin: 'Indexim Coalindo',
  tugboat: 'TB. A',
  barge: 'BG. A',
  initialDraftStart: '2026-10-07T08:00',
  initialDraftEnd: '2026-10-07T12:00',
  finalDraftStart: '2026-10-09T08:00',
  finalDraftEnd: '2026-10-09T14:00',
  cargoLoadingPortKg: 10000000,
  cargoDischargePortKg: 9004440,
  commencedDischarge: '2026-10-08T06:00',
  completedDischarge: '2026-10-09T12:00',
  subLots: [],
  status: 'Complete',
  remarks: '',
  revisionNote: '',
  createdBy: 'Budi',
  createdAt: '2026-10-07T10:00',
  updatedAt: '2026-10-07T10:00',
  documents: [],
  timeline: [],
  archivedAt: null,
  archivedBy: null,
  archiveReason: null,
  ...overrides,
});

function createStorage(initial: unknown[] = [shipment()]): Storage {
  const values = new Map<string, string>([['coaltrack-kai-2026-shipments', JSON.stringify(initial)]]);
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); },
    removeItem: (key: string) => { values.delete(key); },
    clear: () => { values.clear(); },
    key: (index: number) => Array.from(values.keys())[index] ?? null,
    get length() { return values.size; },
  };
}

describe('LocalStorageShipmentRepository admin edits and archive', () => {
  let repository: LocalStorageShipmentRepository;

  beforeEach(() => {
    vi.stubGlobal('localStorage', createStorage());
    repository = new LocalStorageShipmentRepository();
  });

  it('refuses surveyor edits and archives', () => {
    expect(() => repository.editShipment('shipment-1', { barge: 'BG. B' }, surveyor)).toThrow('Hanya admin');
    expect(() => repository.archive('shipment-1', surveyor, 'Alasan valid')).toThrow('Hanya admin');
  });

  it('does not allow status changes through the edit operation', () => {
    expect(() => repository.editShipment('shipment-1', { status: 'Sampling' } as never, admin)).toThrow('Field status tidak dapat diedit');
  });

  it('preserves stored Actual Sample values and omits them from edit timeline changes', () => {
    const lot = { id: 'lot-1', tonnageKg: 1000000, incrementCount: 10, incrementTaken: 10, actualSampleKg: 250 };
    vi.stubGlobal('localStorage', createStorage([shipment({ subLots: [lot] })]));
    repository = new LocalStorageShipmentRepository();

    expect(repository.editShipment('shipment-1', {
      subLots: [{ ...lot, tonnageKg: 2000000, actualSampleKg: 0 }],
    }, admin)).toBe(true);
    expect(repository.get('shipment-1')?.subLots[0].actualSampleKg).toBe(250);
    expect(repository.get('shipment-1')?.timeline[0].action).not.toContain('Actual Sample');

    repository.update('shipment-1', {
      subLots: [{ ...lot, actualSampleKg: 0 }],
    });
    expect(repository.get('shipment-1')?.subLots[0].actualSampleKg).toBe(250);
    expect(repository.get('shipment-1')?.timeline.map((activity) => activity.action).join(' ')).not.toContain('Actual Sample');
  });

  it('writes edit and cargo variance timeline entries when the pair changes outside tolerance', () => {
    expect(repository.editShipment('shipment-1', { cargoDischargePortKg: 9040440, barge: 'BG. B' }, admin)).toBe(true);
    const saved = repository.get('shipment-1');
    expect(saved?.timeline).toHaveLength(2);
    expect(saved?.timeline[0].action).toBe('Diedit oleh Rina: Barge BG. A -> BG. B; Cargo Discharge Port 9,004.440 MT -> 9,040.440 MT');
    expect(saved?.timeline[1].action).toBe('Selisih Cargo DP terhadap LP di luar batas 0.5%: -959.560 MT (9.60%)');
    expect(repository.editShipment('shipment-1', { barge: 'BG. B' }, admin)).toBe(false);
    expect(repository.get('shipment-1')?.timeline).toHaveLength(2);
  });

  it('adds an in-range entry only when changed cargo values return from outside tolerance', () => {
    const outside = shipment({ cargoDischargePortKg: 10100000, cargoVarianceNote: 'Periksa timbang' });
    vi.stubGlobal('localStorage', createStorage([outside]));
    repository = new LocalStorageShipmentRepository();

    repository.editShipment('shipment-1', { cargoDischargePortKg: 10050000, cargoVarianceNote: '' }, admin);
    expect(repository.get('shipment-1')?.timeline.map((activity) => activity.action)).toEqual([
      'Diedit oleh Rina: Cargo Discharge Port 10,100.000 MT -> 10,050.000 MT; Keterangan Selisih Cargo Periksa timbang -> -',
      'Selisih Cargo kembali dalam batas 0.5%',
    ]);

    repository.editShipment('shipment-1', { remarks: 'Data diperiksa' }, admin);
    expect(repository.get('shipment-1')?.timeline.filter((activity) => activity.action.startsWith('Selisih Cargo'))).toHaveLength(1);
  });

  it('adds a variance timeline item for wizard updates and includes its optional note', () => {
    repository.update('shipment-1', {
      cargoDischargePortKg: 10100000,
      cargoVarianceNote: 'Periksa timbang',
    }, surveyor.name);

    expect(repository.get('shipment-1')?.timeline).toHaveLength(1);
    expect(repository.get('shipment-1')?.timeline[0]).toEqual(expect.objectContaining({
      actor: surveyor.name,
      action: 'Selisih Cargo DP terhadap LP di luar batas 0.5%: +100.000 MT (1.00%); Keterangan: Periksa timbang',
    }));
  });

  it('excludes archived shipments from active lists and exports, then restores them', () => {
    repository.archive('shipment-1', admin, 'Duplikat data');
    const activeShipments = repository.list();
    const dashboardTotal = activeShipments.length;
    const queueItems = activeShipments.filter((item) => ['Discharge Selesai', 'Menunggu BAST Kosong', 'Verifikasi Admin', 'Perlu Revisi', 'Menunggu COA'].includes(item.status));
    expect(dashboardTotal).toBe(0);
    expect(queueItems).toHaveLength(0);
    expect(repository.listArchived()).toHaveLength(1);
    expect(repository.listArchived()[0].timeline[0].action).toBe('Diarsipkan oleh Rina: Duplikat data');
    expect(buildExportRows(activeShipments, { cargoAsText: false })).toHaveLength(0);
    repository.restore('shipment-1', admin);
    expect(repository.list()).toHaveLength(1);
    expect(repository.listArchived()).toHaveLength(0);
    expect(repository.get('shipment-1')?.timeline).toHaveLength(2);
    expect(repository.get('shipment-1')?.timeline[1].action).toBe('Dipulihkan dari arsip oleh Rina');
  });

  it('loads legacy stored shipments without archive fields as active', () => {
    const legacy = shipment() as Partial<Shipment>;
    delete legacy.archivedAt;
    delete legacy.archivedBy;
    delete legacy.archiveReason;
    vi.stubGlobal('localStorage', createStorage([legacy]));
    repository = new LocalStorageShipmentRepository();
    expect(repository.list()).toHaveLength(1);
    expect(repository.list()[0].archivedAt).toBeNull();
  });

  it('fills empty canonical draft fields from legacy end values without deleting them', () => {
    const legacy = shipment({
      initialDraftStart: null,
      initialDraftEnd: '2026-10-07T12:00',
      finalDraftStart: null,
      finalDraftEnd: '2026-10-09T14:00',
    });
    vi.stubGlobal('localStorage', createStorage([legacy]));
    repository = new LocalStorageShipmentRepository();

    const migrated = repository.get('shipment-1');
    expect(migrated?.initialDraftStart).toBe('2026-10-07T12:00');
    expect(migrated?.finalDraftStart).toBe('2026-10-09T14:00');
    expect(migrated?.initialDraftEnd).toBe('2026-10-07T12:00');
    expect(migrated?.finalDraftEnd).toBe('2026-10-09T14:00');
  });

  it('preserves the prior Master Final value and original range start during migration', () => {
    const legacy = shipment({
      finalDraftStart: '2026-10-09T08:00',
      finalDraftEnd: '2026-10-09T14:00',
    });
    const storage = createStorage([legacy]);
    vi.stubGlobal('localStorage', storage);
    repository = new LocalStorageShipmentRepository();

    const migrated = repository.get('shipment-1');
    expect(migrated?.finalDraftStart).toBe('2026-10-09T14:00');
    expect(migrated?.finalDraftEnd).toBe('2026-10-09T14:00');
    expect(migrated?.finalDraftRangeStart).toBe('2026-10-09T08:00');
    expect(JSON.parse(storage.getItem('coaltrack-kai-2026-shipments') ?? '[]')[0].finalDraftRangeStart).toBe('2026-10-09T08:00');
  });

  it('uses the imported seed instead of legacy dummy data in the old storage key', () => {
    const storage = createStorage();
    storage.removeItem('coaltrack-kai-2026-shipments');
    storage.setItem('coaltrack-demo-shipments', JSON.stringify([shipment()]));
    vi.stubGlobal('localStorage', storage);
    repository = new LocalStorageShipmentRepository();

    expect(repository.list()).toHaveLength(seedShipments.length);
    expect(repository.list()[0].id).toBe(seedShipments[0].id);
  });

  it('keeps each account progress after logout and prevents another account from seeing it', () => {
    const storage = createStorage([shipment({ id: 'legacy-progress' })]);
    vi.stubGlobal('localStorage', storage);
    repository = new LocalStorageShipmentRepository();

    repository.setUserScope('uid-surveyor-a');
    expect(repository.get('legacy-progress')).toBeDefined();
    repository.create(shipment({ id: 'surveyor-a-progress' }));

    repository.setUserScope(null);
    repository.setUserScope('uid-surveyor-b');
    expect(repository.get('surveyor-a-progress')).toBeUndefined();
    expect(repository.get('legacy-progress')).toBeUndefined();

    repository.setUserScope('uid-surveyor-a');
    expect(repository.get('surveyor-a-progress')).toBeDefined();
  });
});
