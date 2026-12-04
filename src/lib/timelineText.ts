import { formatDateTime } from '@/lib/date';
import { formatCount, formatMT } from '@/lib/mt';
import type { Document, DocumentType, Shipment, ShipmentEditPatch, SubLot, User } from '@/types';

const FIELD_CHANGES: Array<{ key: keyof ShipmentEditPatch; label: string }> = [
  { key: 'fileNumber', label: 'File No' },
  { key: 'gar', label: 'GAR' },
  { key: 'origin', label: 'Origin' },
  { key: 'barge', label: 'Barge' },
  { key: 'tugboat', label: 'Tugboat' },
  { key: 'initialDraftStart', label: 'Initial Draft' },
  { key: 'finalDraftStart', label: 'Final Draft' },
  { key: 'cargoLoadingPortKg', label: 'Cargo Loading Port' },
  { key: 'cargoDischargePortKg', label: 'Cargo Discharge Port' },
  { key: 'cargoVarianceNote', label: 'Keterangan Selisih Cargo' },
  { key: 'commencedDischarge', label: 'Commenced Discharge' },
  { key: 'completedDischarge', label: 'Completed Discharge' },
  { key: 'remarks', label: 'Catatan' },
];

const DOCUMENT_LABELS: Record<DocumentType, string> = {
  LP_PROVISIONAL: 'LP Provisional Report',
  DP_PROVISIONAL: 'DP Provisional Report',
  DOC_INITIAL_FINAL: 'Dokumentasi Initial dan Final',
  BAST_BLANK: 'BAST Kosong',
  BAST_SIGNED: 'BAST TTD',
  COA: 'COA',
};

function equalValue(left: unknown, right: unknown): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}

function formatFieldValue(key: keyof ShipmentEditPatch, value: unknown): string {
  if (key === 'initialDraftStart' || key === 'finalDraftStart' || key === 'commencedDischarge' || key === 'completedDischarge') {
    return formatDateTime(typeof value === 'string' ? value : null);
  }
  if (key === 'cargoLoadingPortKg' || key === 'cargoDischargePortKg') {
    return typeof value === 'number' ? `${formatMT(value)} MT` : '-';
  }
  if (key === 'gar') return typeof value === 'number' ? formatCount(value) : '-';
  if (key === 'cargoVarianceNote') return typeof value === 'string' && value.trim() ? value.trim() : '-';
  return typeof value === 'string' && value.trim() ? value : '-';
}

function buildSubLotChanges(previous: SubLot[], next: SubLot[]): string[] {
  const previousById = new Map(previous.map((lot, index) => [lot.id, { lot, index }]));
  const nextIds = new Set(next.map((lot) => lot.id));
  const changes = previous
    .map((lot, index) => !nextIds.has(lot.id) ? `Sub Lot ${index + 1} dihapus` : '')
    .filter(Boolean);
  const addedCount = next.filter((lot) => !previousById.has(lot.id)).length;
  if (addedCount) changes.push(`Sub Lot ditambah (jadi ${next.length} Sub Lot)`);

  for (const [index, lot] of next.entries()) {
    const previousLot = previousById.get(lot.id)?.lot;
    if (!previousLot) continue;
    const subLotNumber = index + 1;
    if (previousLot.tonnageKg !== lot.tonnageKg) {
      changes.push(`Sub Lot ${subLotNumber} Tonnage ${formatMT(previousLot.tonnageKg)} MT -> ${formatMT(lot.tonnageKg)} MT`);
    }
    if (previousLot.incrementCount !== lot.incrementCount) {
      changes.push(`Sub Lot ${subLotNumber} Jumlah increment ${previousLot.incrementCount} -> ${lot.incrementCount}`);
    }
    if (previousLot.incrementTaken !== lot.incrementTaken) {
      changes.push(`Sub Lot ${subLotNumber} Increment diambil ${previousLot.incrementTaken} -> ${lot.incrementTaken}`);
    }
  }
  return changes;
}

function formatDocumentVersion(document: Document): string {
  return `v${document.version ?? 1}`;
}

function buildDocumentChanges(previous: Document[], next: Document[]): string[] {
  const previousIds = new Set(previous.map((document) => document.id));
  const nextIds = new Set(next.map((document) => document.id));
  const removed = previous.filter((document) => !nextIds.has(document.id));
  const added = next.filter((document) => !previousIds.has(document.id));
  const changes: string[] = [];

  for (const addedDocument of added) {
    const replacedIndex = removed.findIndex((document) => document.type === addedDocument.type);
    if (replacedIndex < 0) {
      changes.push(`Dokumen ${DOCUMENT_LABELS[addedDocument.type]} ${formatDocumentVersion(addedDocument)} ditambahkan`);
      continue;
    }
    const [replacedDocument] = removed.splice(replacedIndex, 1);
    changes.push(`Dokumen ${DOCUMENT_LABELS[addedDocument.type]} diganti (${formatDocumentVersion(replacedDocument)} -> ${formatDocumentVersion(addedDocument)})`);
  }

  for (const removedDocument of removed) {
    changes.push(`Dokumen ${DOCUMENT_LABELS[removedDocument.type]} ${formatDocumentVersion(removedDocument)} dihapus`);
  }
  return changes;
}

export function buildEditTimelineText(previous: Shipment, patch: ShipmentEditPatch, actor: User): string | null {
  const changes = FIELD_CHANGES
    .filter(({ key }) => Object.prototype.hasOwnProperty.call(patch, key) && !equalValue(previous[key], patch[key]))
    .map(({ key, label }) => `${label} ${formatFieldValue(key, previous[key])} -> ${formatFieldValue(key, patch[key])}`);

  if (patch.subLots) changes.push(...buildSubLotChanges(previous.subLots, patch.subLots));
  if (patch.documents) changes.push(...buildDocumentChanges(previous.documents, patch.documents));
  if (!changes.length) return null;

  const visibleChanges = changes.slice(0, 6);
  if (changes.length > 6) visibleChanges.push(`dan ${changes.length - 6} perubahan lain`);
  return `Diedit oleh ${actor.name}: ${visibleChanges.join('; ')}`;
}
