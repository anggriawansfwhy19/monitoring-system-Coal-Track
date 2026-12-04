import seed from '@/data/seed-shipments.json';
import { ALLOW_PERMANENT_DELETE, SHOW_ACTUAL_SAMPLE } from '@/config/app';
import { formatDiffMT, formatPercent, formatTolerancePercent, getCargoVariance } from '@/lib/cargoVariance';
import { buildEditTimelineText } from '@/lib/timelineText';
import type { Activity, Document, Shipment, ShipmentEditPatch, ShipmentRepository, Status, User } from '@/types';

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

  setUserScope(userId: string | null): void {
    this.userId = userId;
  }

  private storageKey(): string {
    return this.userId ? `${KEY}:user:${encodeURIComponent(this.userId)}` : KEY;
  }

  private read(): Shipment[] {
    const storageKey = this.storageKey();
    let raw = localStorage.getItem(storageKey);
    if (!raw && this.userId) {
      const legacyRaw = localStorage.getItem(KEY);
      const legacyOwner = localStorage.getItem(LEGACY_OWNER_KEY);
      // The old global key had no owner, so migrate it to only the first account.
      if (legacyRaw && (!legacyOwner || legacyOwner === this.userId)) {
        raw = legacyRaw;
        localStorage.setItem(storageKey, legacyRaw);
        if (!legacyOwner) localStorage.setItem(LEGACY_OWNER_KEY, this.userId);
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
  private write(items: Shipment[]): void { localStorage.setItem(this.storageKey(), JSON.stringify(items)); }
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
  reset(): void { localStorage.setItem(this.storageKey(), JSON.stringify(clone(seed as Shipment[]))); }
}

export const repository = new LocalStorageShipmentRepository();
export const seedShipments = seed as Shipment[];
