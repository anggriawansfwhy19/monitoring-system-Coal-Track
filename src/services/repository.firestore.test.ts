import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FirestoreShipmentRepository } from './repository';
import type { Shipment } from '@/types';

const firestoreMocks = vi.hoisted(() => ({
  collection: vi.fn((...parts: unknown[]) => parts),
  doc: vi.fn((...parts: unknown[]) => parts),
  getDocs: vi.fn(),
  onSnapshot: vi.fn(),
  query: vi.fn((...parts: unknown[]) => parts),
  runTransaction: vi.fn(),
  setDoc: vi.fn(),
  where: vi.fn((...parts: unknown[]) => parts),
}));

vi.mock('firebase/firestore', () => firestoreMocks);
vi.mock('@/services/firebase', () => ({ db: {} }));

const shipment: Shipment = {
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
  status: 'Initial Draft',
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

function createStorage(): Storage {
  const values = new Map<string, string>();
  return {
    get length() { return values.size; },
    clear: () => values.clear(),
    getItem: (key) => values.get(key) ?? null,
    key: (index) => Array.from(values.keys())[index] ?? null,
    removeItem: (key) => values.delete(key),
    setItem: (key, value) => { values.set(key, value); },
  };
}

describe('FirestoreShipmentRepository', () => {
  let repository: FirestoreShipmentRepository;

  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('localStorage', createStorage());
    firestoreMocks.getDocs.mockResolvedValue({
      docs: [{ id: shipment.id, data: () => shipment }],
    });
    firestoreMocks.onSnapshot.mockReturnValue(() => undefined);
    firestoreMocks.runTransaction.mockImplementation(async (_db, callback) => callback({
      get: async () => ({ exists: () => true, data: () => shipment }),
      set: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    }));
    repository = new FirestoreShipmentRepository();
  });

  it('loads the signed-in Surveyor scope and persists shipment updates to Firestore', async () => {
    await repository.connect('surveyor-uid', 'surveyor', vi.fn(), vi.fn());
    await repository.update(shipment.id, { remarks: 'Saved in cloud' }, 'Surveyor');

    expect(firestoreMocks.where).toHaveBeenCalledWith('createdByUid', '==', 'surveyor-uid');
    expect(firestoreMocks.runTransaction).toHaveBeenCalled();
    expect(repository.get(shipment.id)?.remarks).toBe('Saved in cloud');
  });

  it('restores the cached value and propagates a Firestore write failure', async () => {
    await repository.connect('surveyor-uid', 'surveyor', vi.fn(), vi.fn());
    firestoreMocks.runTransaction.mockRejectedValueOnce(new Error('permission-denied'));

    await expect(repository.update(shipment.id, { remarks: 'Not persisted' }, 'Surveyor'))
      .rejects.toThrow('permission-denied');
    expect(repository.get(shipment.id)?.remarks).toBe('');
  });

  it('creates a shipment without reading the not-yet-existing document', async () => {
    firestoreMocks.getDocs.mockResolvedValue({ docs: [] });
    await repository.connect('surveyor-uid', 'surveyor', vi.fn(), vi.fn());

    await repository.create(shipment);

    expect(firestoreMocks.doc).toHaveBeenCalledWith(expect.any(Object), 'shipments', shipment.id);
    expect(firestoreMocks.setDoc).toHaveBeenCalledWith(expect.anything(), shipment);
    expect(firestoreMocks.runTransaction).not.toHaveBeenCalled();
    expect(repository.get(shipment.id)).toEqual(shipment);
  });

  it('restores the cache and propagates a shipment creation failure', async () => {
    firestoreMocks.getDocs.mockResolvedValue({ docs: [] });
    await repository.connect('surveyor-uid', 'surveyor', vi.fn(), vi.fn());
    firestoreMocks.setDoc.mockRejectedValueOnce(new Error('permission-denied'));

    await expect(repository.create(shipment)).rejects.toThrow('permission-denied');

    expect(repository.get(shipment.id)).toBeUndefined();
  });
});
