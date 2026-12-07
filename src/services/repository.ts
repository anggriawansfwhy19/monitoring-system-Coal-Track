import seed from '@/data/seed-shipments.json';
import { ALLOW_PERMANENT_DELETE, SHOW_ACTUAL_SAMPLE } from '@/config/app';
import { formatDiffMT, formatPercent, formatTolerancePercent, getCargoVariance } from '@/lib/cargoVariance';
import { buildEditTimelineText } from '@/lib/timelineText';
import type { Activity, Document, Shipment, ShipmentEditPatch, ShipmentRepository, Status, User } from '@/types';
import {
  collection,
  doc,
  getDocs,
  onSnapshot,
  query,
  runTransaction,
  setDoc,
  where,
  type Firestore,
  type Query,
} from 'firebase/firestore';
import { db } from '@/services/firebase';
import type { Role } from '@/types';

const KEY = 'coaltrack-kai-2026-shipments';
const LEGACY_OWNER_KEY = `${KEY}:legacy-owner`;
const clone = (items: Shipment[]): Shipment[] => JSON.parse(JSON.stringify(items)) as Shipment[];

const EDITABLE_FIELD_KEYS: Array<keyof ShipmentEditPatch> = [
  'fileNumber',
  'gar',
  'origin',
  'barge',
  'tugboat',
  'initialDraftStart',
  'finalDraftStart',
  'cargoLoadingPortKg',
  'cargoDischargePortKg',
  'cargoVarianceNote',
  'commencedDischarge',
  'completedDischarge',
  'subLots',
  'documents',
  'remarks',
];

function assertAdmin(actor: User): void {
  if (actor.role !== 'admin') throw new Error('Hanya admin yang dapat melakukan tindakan ini.');
}

function equalValue(left: unknown, right: unknown): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}

function buildCargoVarianceAction(previous: Shipment, next: Shipment): string | null {
  const pairChanged = previous.cargoLoadingPortKg !== next.cargoLoadingPortKg ||
    previous.cargoDischargePortKg !== next.cargoDischargePortKg;
  if (!pairChanged) return null;

  const variance = getCargoVariance(next.cargoLoadingPortKg, next.cargoDischargePortKg);
  if (variance.state === 'outside') {
    const note = next.cargoVarianceNote?.trim();
    return `Selisih Cargo DP terhadap LP di luar batas ${formatTolerancePercent()}: ${formatDiffMT(variance.diffKg)} (${formatPercent(variance.percentHundredths)})${note ? `; Keterangan: ${note}` : ''}`;
  }
  if (variance.state === 'ok' && getCargoVariance(previous.cargoLoadingPortKg, previous.cargoDischargePortKg).state === 'outside') {
    return `Selisih Cargo kembali dalam batas ${formatTolerancePercent()}`;
  }
  return null;
}

function createActivity(actor: string, action: string): Activity {
  return { id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, actor, at: new Date().toISOString(), action };
}

function preserveStoredActualSamples(previous: Shipment, nextLots: Shipment['subLots']): Shipment['subLots'] {
  if (SHOW_ACTUAL_SAMPLE) return nextLots;
  const actualSamples = new Map(previous.subLots.map((lot) => [lot.id, lot.actualSampleKg]));
  return nextLots.map((lot) => {
    const actualSampleKg = actualSamples.get(lot.id);
    return actualSampleKg === undefined ? lot : { ...lot, actualSampleKg };
  });
}

export class LocalStorageShipmentRepository implements ShipmentRepository {
  private userId: string | null = null;

  constructor(private readonly storage: Storage = localStorage) {}

  setUserScope(userId: string | null): void {
    this.userId = userId;
  }

  private storageKey(): string {
    return this.userId ? `${KEY}:user:${encodeURIComponent(this.userId)}` : KEY;
  }

  private read(): Shipment[] {
    const storageKey = this.storageKey();
    let raw = this.storage.getItem(storageKey);
    if (!raw && this.userId) {
      const legacyRaw = this.storage.getItem(KEY);
      const legacyOwner = this.storage.getItem(LEGACY_OWNER_KEY);
      // The old global key had no owner, so migrate it to only the first account.
      if (legacyRaw && (!legacyOwner || legacyOwner === this.userId)) {
        raw = legacyRaw;
        this.storage.setItem(storageKey, legacyRaw);
        if (!legacyOwner) this.storage.setItem(LEGACY_OWNER_KEY, this.userId);
      }
    }
    const items = raw ? JSON.parse(raw) as Shipment[] : clone(seed as Shipment[]);
    const normalized = items.map((shipment) => {
      const initialDraftStart = shipment.initialDraftStart || shipment.initialDraftEnd || null;
      let finalDraftStart = shipment.finalDraftStart || shipment.finalDraftEnd || null;
      let finalDraftRangeStart = shipment.finalDraftRangeStart ?? null;
      if (
        raw &&
        !shipment.finalDraftRangeStart &&
        shipment.finalDraftStart &&
        shipment.finalDraftEnd &&
        shipment.finalDraftStart !== shipment.finalDraftEnd
      ) {
        finalDraftRangeStart = shipment.finalDraftStart;
        finalDraftStart = shipment.finalDraftEnd;
      }
      return {
      ...shipment,
      initialDraftStart,
      finalDraftStart,
      ...(finalDraftRangeStart ? { finalDraftRangeStart } : {}),
      archivedAt: shipment.archivedAt ?? null,
      archivedBy: shipment.archivedBy ?? null,
      archiveReason: shipment.archiveReason ?? null,
      };
    });
    if (raw && JSON.stringify(normalized) !== JSON.stringify(items)) this.write(normalized);
    return normalized;
  }
  private write(items: Shipment[]): void { this.storage.setItem(this.storageKey(), JSON.stringify(items)); }
  all(): Shipment[] { return this.read(); }
  replace(items: Shipment[]): void { this.write(clone(items)); }
  list(): Shipment[] { return this.read().filter((shipment) => !shipment.archivedAt); }
  listArchived(): Shipment[] { return this.read().filter((shipment) => Boolean(shipment.archivedAt)); }
  get(id: string): Shipment | undefined { return this.list().find((shipment) => shipment.id === id); }
  create(shipment: Shipment): void { const items = this.read(); items.unshift({ ...shipment, archivedAt: null, archivedBy: null, archiveReason: null }); this.write(items); }
  update(id: string, patch: Partial<Shipment>, actor = 'System'): void {
    if ('archivedAt' in patch || 'archivedBy' in patch || 'archiveReason' in patch) {
      throw new Error('Gunakan operasi arsip atau pemulihan untuk mengubah metadata arsip.');
    }
    const items = this.read().map((shipment) => {
      if (shipment.id !== id || shipment.archivedAt) return shipment;
      const safePatch = patch.subLots
        ? { ...patch, subLots: preserveStoredActualSamples(shipment, patch.subLots) }
        : patch;
      const next = { ...shipment, ...safePatch, updatedAt: new Date().toISOString() };
      const varianceAction = buildCargoVarianceAction(shipment, next);
      if (!varianceAction) return next;
      const timeline = safePatch.timeline ?? shipment.timeline;
      return { ...next, timeline: [...timeline, createActivity(actor, varianceAction)] };
    });
    this.write(items);
  }
  editShipment(id: string, patch: ShipmentEditPatch, actor: User): boolean {
    assertAdmin(actor);
    const allowedKeys = new Set(EDITABLE_FIELD_KEYS);
    const invalidKey = Object.keys(patch).find((key) => !allowedKeys.has(key as keyof ShipmentEditPatch));
    if (invalidKey) throw new Error(`Field ${invalidKey} tidak dapat diedit.`);
    const items = this.read();
    const index = items.findIndex((shipment) => shipment.id === id && !shipment.archivedAt);
    if (index < 0) throw new Error('Shipment aktif tidak ditemukan.');
    const previous = items[index];
    const safePatch = patch.subLots
      ? { ...patch, subLots: preserveStoredActualSamples(previous, patch.subLots) }
      : patch;
    const changed = EDITABLE_FIELD_KEYS.some((key) =>
      Object.prototype.hasOwnProperty.call(safePatch, key) && !equalValue(previous[key], safePatch[key]),
    );
    if (!changed) return false;
    const action = buildEditTimelineText(previous, safePatch, actor);
    const next = { ...previous, ...safePatch };
    const varianceAction = buildCargoVarianceAction(previous, next);
    const timeline = [...previous.timeline];
    if (action) timeline.push(createActivity(actor.name, action));
    if (varianceAction) timeline.push(createActivity(actor.name, varianceAction));
    items[index] = {
      ...next,
      updatedAt: new Date().toISOString(),
      timeline,
    };
    this.write(items);
    return true;
  }
  archive(id: string, actor: User, reason: string): void {
    assertAdmin(actor);
    if (reason.trim().length < 3) throw new Error('Alasan pengarsipan minimal 3 karakter.');
    const items = this.read();
    const index = items.findIndex((shipment) => shipment.id === id && !shipment.archivedAt);
    if (index < 0) throw new Error('Shipment aktif tidak ditemukan.');
    const timestamp = new Date().toISOString();
    const previous = items[index];
    items[index] = {
      ...previous,
      archivedAt: timestamp,
      archivedBy: actor.name,
      archiveReason: reason.trim(),
      updatedAt: timestamp,
      timeline: [...previous.timeline, createActivity(actor.name, `Diarsipkan oleh ${actor.name}: ${reason.trim()}`)],
    };
    this.write(items);
  }
  restore(id: string, actor: User): void {
    assertAdmin(actor);
    const items = this.read();
    const index = items.findIndex((shipment) => shipment.id === id && Boolean(shipment.archivedAt));
    if (index < 0) throw new Error('Shipment arsip tidak ditemukan.');
    const previous = items[index];
    items[index] = {
      ...previous,
      archivedAt: null,
      archivedBy: null,
      archiveReason: null,
      updatedAt: new Date().toISOString(),
      timeline: [...previous.timeline, createActivity(actor.name, `Dipulihkan dari arsip oleh ${actor.name}`)],
    };
    this.write(items);
  }
  remove(id: string, actor: User): void {
    assertAdmin(actor);
    if (!ALLOW_PERMANENT_DELETE) throw new Error('Penghapusan permanen dinonaktifkan.');
    const items = this.read();
    if (!items.some((shipment) => shipment.id === id && Boolean(shipment.archivedAt))) throw new Error('Hanya shipment arsip yang dapat dihapus permanen.');
    this.write(items.filter((shipment) => shipment.id !== id));
  }
  addDocument(id: string, document: Document): void { const shipment = this.get(id); if (!shipment) return; this.update(id, { documents: [...shipment.documents, document] }); }
  changeStatus(id: string, status: Status, actor: string, action: string): void {
    const shipment = this.get(id); if (!shipment) return;
    const activity = createActivity(actor, action);
    this.update(id, { status, timeline: [...shipment.timeline, activity] });
  }
  reset(): void { this.storage.setItem(this.storageKey(), JSON.stringify(clone(seed as Shipment[]))); }
}

class MemoryStorage implements Storage {
  private values = new Map<string, string>();
  get length(): number { return this.values.size; }
  clear(): void { this.values.clear(); }
  getItem(key: string): string | null { return this.values.get(key) ?? null; }
  key(index: number): string | null { return Array.from(this.values.keys())[index] ?? null; }
  removeItem(key: string): void { this.values.delete(key); }
  setItem(key: string, value: string): void { this.values.set(key, String(value)); }
}

const SEED_ID_SET = new Set((seed as Shipment[]).map((shipment) => shipment.id));
const SURVEYOR_MIGRATABLE_STATUSES = new Set<Status>([
  'Initial Draft',
  'Final Draft',
  'Dokumen Diunggah',
  'Sampling',
  'Discharge Selesai',
  'Menunggu BAST Kosong',
  'Menunggu BAST TTD',
  'Verifikasi Admin',
]);
const SURVEYOR_STATUS_SEQUENCE: Status[] = [
  'Initial Draft',
  'Final Draft',
  'Dokumen Diunggah',
  'Sampling',
  'Discharge Selesai',
  'Menunggu BAST Kosong',
  'Menunggu BAST TTD',
  'Verifikasi Admin',
];
const LOCAL_MIGRATION_KEY = `${KEY}:cloud-migrated:`;
const SEED_MARKER_PATH = 'shipmentMetadata/seed-v1';

function assertFirestore(): Firestore {
  if (!db) throw new Error('Firebase Firestore belum dikonfigurasi.');
  return db;
}

function shipmentFromDocument(id: string, data: Record<string, unknown>): Shipment {
  return { ...data, id } as Shipment;
}

function sameValue(left: unknown, right: unknown): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}

function readLocalMigrationData(uid: string): Shipment[] {
  const scopedKey = `${KEY}:user:${encodeURIComponent(uid)}`;
  let raw = localStorage.getItem(scopedKey);
  if (!raw) {
    const legacyOwner = localStorage.getItem(LEGACY_OWNER_KEY);
    if (legacyOwner === uid || (!legacyOwner && localStorage.getItem(KEY))) {
      raw = localStorage.getItem(KEY);
      if (raw && !legacyOwner) {
        localStorage.setItem(scopedKey, raw);
        localStorage.setItem(LEGACY_OWNER_KEY, uid);
      }
    }
  }
  if (!raw) return [];
  const temporaryStorage = new MemoryStorage();
  temporaryStorage.setItem(scopedKey, raw);
  const localRepository = new LocalStorageShipmentRepository(temporaryStorage);
  localRepository.setUserScope(uid);
  return localRepository.all();
}

export class FirestoreShipmentRepository implements ShipmentRepository {
  private readonly cache = new LocalStorageShipmentRepository(new MemoryStorage());
  private unsubscribe: (() => void) | null = null;
  private connectedKey: string | null = null;
  private pendingKey: string | null = null;
  private pendingConnection: Promise<void> | null = null;
  private onChange: (() => void) | null = null;
  private onError: ((error: Error) => void) | null = null;

  async connect(uid: string, role: Role, onChange: () => void, onError: (error: Error) => void): Promise<void> {
    const key = `${uid}:${role}`;
    this.onChange = onChange;
    this.onError = onError;
    if (this.connectedKey === key && this.unsubscribe) return;
    if (this.pendingKey === key && this.pendingConnection) return this.pendingConnection;
    this.disconnect();
    this.onChange = onChange;
    this.onError = onError;
    this.pendingKey = key;
    const connection = this.openConnection(uid, role, key);
    this.pendingConnection = connection;
    try {
      await connection;
    } finally {
      if (this.pendingKey === key) {
        this.pendingKey = null;
        this.pendingConnection = null;
      }
    }
  }

  disconnect(): void {
    this.unsubscribe?.();
    this.unsubscribe = null;
    this.connectedKey = null;
    this.pendingKey = null;
    this.pendingConnection = null;
    this.cache.replace([]);
    this.onChange?.();
  }

  private async openConnection(uid: string, role: Role, key: string): Promise<void> {
    const firestore = assertFirestore();
    if (role === 'admin') await this.ensureSeedData(firestore, uid);
    await this.migrateLocalSurveyorData(firestore, uid, role);
    if (this.pendingKey !== key) return;
    const shipmentQuery: Query = role === 'admin'
      ? collection(firestore, 'shipments')
      : query(collection(firestore, 'shipments'), where('createdByUid', '==', uid));
    const snapshot = await getDocs(shipmentQuery);
    if (this.pendingKey !== key) return;
    this.cache.replace(snapshot.docs.map((item) => shipmentFromDocument(item.id, item.data())));
    this.onChange?.();
    this.unsubscribe = onSnapshot(shipmentQuery, (updated) => {
      this.cache.replace(updated.docs.map((item) => shipmentFromDocument(item.id, item.data())));
      this.onChange?.();
    }, (reason) => {
      this.onError?.(reason instanceof Error ? reason : new Error('Gagal menerima pembaruan shipment dari Firestore.'));
    });
    this.connectedKey = key;
  }

  private async ensureSeedData(firestore: Firestore, uid: string): Promise<void> {
    const markerRef = doc(firestore, SEED_MARKER_PATH);
    const seedRecords = readLocalMigrationData(uid);
    const records = seedRecords.length ? seedRecords : seed as Shipment[];
    await runTransaction(firestore, async (transaction) => {
      const marker = await transaction.get(markerRef);
      if (marker.exists()) return;
      const references = records.map((shipment) => doc(firestore, 'shipments', shipment.id));
      const existing = await Promise.all(references.map((reference) => transaction.get(reference)));
      existing.forEach((snapshot, index) => {
        if (!snapshot.exists()) transaction.set(references[index], records[index]);
      });
      transaction.set(markerRef, { version: 1, initializedAt: new Date() });
    });
  }

  private async migrateLocalSurveyorData(firestore: Firestore, uid: string, role: Role): Promise<void> {
    if (role !== 'surveyor' || localStorage.getItem(`${LOCAL_MIGRATION_KEY}${uid}`) === 'true') return;
    const records = readLocalMigrationData(uid).filter((shipment) =>
      !SEED_ID_SET.has(shipment.id) && !shipment.archivedAt && SURVEYOR_MIGRATABLE_STATUSES.has(shipment.status),
    );
    if (!records.length) {
      localStorage.setItem(`${LOCAL_MIGRATION_KEY}${uid}`, 'true');
      return;
    }
    for (const shipment of records) {
      const reference = doc(firestore, 'shipments', shipment.id);
      await runTransaction(firestore, async (transaction) => {
        const existing = await transaction.get(reference);
        if (!existing.exists()) {
          transaction.set(reference, {
            ...shipment,
            createdByUid: uid,
            status: 'Initial Draft',
            archivedAt: null,
            archivedBy: null,
            archiveReason: null,
          });
        }
      });

      const targetIndex = SURVEYOR_STATUS_SEQUENCE.indexOf(shipment.status);
      for (let index = 1; index <= targetIndex; index += 1) {
        const nextStatus = SURVEYOR_STATUS_SEQUENCE[index];
        await runTransaction(firestore, async (transaction) => {
          const current = await transaction.get(reference);
          if (!current.exists() || current.data().createdByUid !== uid) return;
          const currentIndex = SURVEYOR_STATUS_SEQUENCE.indexOf(current.data().status as Status);
          if (currentIndex >= 0 && currentIndex < index) {
            transaction.update(reference, {
              status: nextStatus,
              updatedAt: new Date().toISOString(),
            });
          }
        });
      }
    }
    localStorage.setItem(`${LOCAL_MIGRATION_KEY}${uid}`, 'true');
  }

  private all(): Shipment[] { return this.cache.all(); }
  list(): Shipment[] { return this.cache.list(); }
  listArchived(): Shipment[] { return this.cache.listArchived(); }
  get(id: string): Shipment | undefined { return this.cache.get(id); }

  private async mutate<T>(action: () => T): Promise<T> {
    const before = this.all();
    let result: T;
    try {
      result = action();
      const after = this.all();
      const beforeById = new Map(before.map((shipment) => [shipment.id, shipment]));
      const afterById = new Map(after.map((shipment) => [shipment.id, shipment]));
      const changedIds = new Set([...beforeById.keys(), ...afterById.keys()]);
      const firestore = assertFirestore();
      for (const id of changedIds) {
        const previous = beforeById.get(id);
        const next = afterById.get(id);
        if (previous && next && sameValue(previous, next)) continue;
        const reference = doc(firestore, 'shipments', id);
        if (!previous && next) {
          await setDoc(reference, next);
          continue;
        }
        await runTransaction(firestore, async (transaction) => {
          const currentSnapshot = await transaction.get(reference);
          if (!next) {
            if (currentSnapshot.exists()) transaction.delete(reference);
            return;
          }
          if (!currentSnapshot.exists()) {
            if (previous) throw new Error(`Shipment ${id} tidak lagi tersedia di Firestore.`);
            transaction.set(reference, next);
            return;
          }
          const current = shipmentFromDocument(id, currentSnapshot.data());
          const merged = previous ? this.mergeConcurrentUpdate(previous, next, current) : next;
          transaction.set(reference, merged);
        });
      }
      this.cache.replace(after);
      this.onChange?.();
      return result;
    } catch (reason) {
      this.cache.replace(before);
      throw reason;
    }
  }

  private mergeConcurrentUpdate(previous: Shipment, next: Shipment, current: Shipment): Shipment {
    const merged = { ...current };
    for (const key of Object.keys(next) as Array<keyof Shipment>) {
      if (key === 'id' || sameValue(previous[key], next[key])) continue;
      if (key === 'timeline' && next.timeline.length >= previous.timeline.length) {
        const appended = next.timeline.slice(previous.timeline.length);
        merged.timeline = [...current.timeline, ...appended.filter((activity) =>
          !current.timeline.some((existing) => existing.id === activity.id),
        )];
      } else {
        Object.assign(merged, { [key]: next[key] });
      }
    }
    return merged;
  }

  create(shipment: Shipment): Promise<void> {
    return this.mutate(() => {
      if (this.cache.get(shipment.id)) throw new Error('ID shipment sudah digunakan.');
      this.cache.create(shipment);
    });
  }
  update(id: string, patch: Partial<Shipment>, actor?: string): Promise<void> {
    return this.mutate(() => this.cache.update(id, patch, actor));
  }
  editShipment(id: string, patch: ShipmentEditPatch, actor: User): Promise<boolean> {
    return this.mutate(() => this.cache.editShipment(id, patch, actor));
  }
  archive(id: string, actor: User, reason: string): Promise<void> {
    return this.mutate(() => this.cache.archive(id, actor, reason));
  }
  restore(id: string, actor: User): Promise<void> {
    return this.mutate(() => this.cache.restore(id, actor));
  }
  remove(id: string, actor: User): Promise<void> {
    return this.mutate(() => this.cache.remove(id, actor));
  }
  addDocument(id: string, document: Document): Promise<void> {
    return this.mutate(() => this.cache.addDocument(id, document));
  }
  changeStatus(id: string, status: Status, actor: string, action: string): Promise<void> {
    return this.mutate(() => this.cache.changeStatus(id, status, actor, action));
  }
  reset(): Promise<void> {
    return Promise.reject(new Error('Data Firestore tidak dapat dipulihkan massal dari aplikasi.'));
  }
}

export const repository = new FirestoreShipmentRepository();
export const seedShipments = seed as Shipment[];
