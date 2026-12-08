export type Role = 'surveyor' | 'admin';
export type Status = 'Initial Draft' | 'Final Draft' | 'Dokumen Diunggah' | 'Sampling' | 'Discharge Selesai' | 'Menunggu BAST Kosong' | 'Menunggu BAST TTD' | 'Verifikasi Admin' | 'Perlu Revisi' | 'Menunggu COA' | 'Complete' | 'Status tidak tersedia';
export type DocumentType = 'LP_PROVISIONAL' | 'DP_PROVISIONAL' | 'DOC_INITIAL_FINAL' | 'BAST_BLANK' | 'BAST_SIGNED' | 'COA';

export interface User { id: string; uid?: string; name: string; role: Role; }
export interface SubLot { id: string; tonnageKg: number; incrementCount: number; incrementTaken: number; actualSampleKg: number; }
export interface Document { id: string; type: DocumentType; fileName: string; extension: string; size?: number; mimeType?: string; uploadedBy?: string; uploadedAt?: string; version?: number; driveUrl?: string; storagePath?: string; }
export interface Activity { id: string; actor: string; at: string; action: string; }
export interface Shipment {
  id: string; fileNumber: string; gar: number | null; origin: string; tugboat: string; barge: string;
  initialDraftStart: string | null; initialDraftEnd?: string | null;
  finalDraftStart: string | null; finalDraftEnd?: string | null; finalDraftRangeStart?: string | null;
  cargoLoadingPortKg: number | null; cargoDischargePortKg: number | null; cargoVarianceNote?: string; commencedDischarge: string | null; completedDischarge: string | null;
  subLots: SubLot[]; status: Status; remarks: string; revisionNote: string; createdBy: string; createdAt: string; updatedAt: string;
  documents: Document[]; timeline: Activity[]; archivedAt: string | null; archivedBy: string | null; archiveReason: string | null;
  createdByUid?: string;
}

export type ShipmentEditPatch = Partial<Pick<Shipment,
  'fileNumber' | 'gar' | 'origin' | 'tugboat' | 'barge' |
  'initialDraftStart' | 'finalDraftStart' |
  'cargoLoadingPortKg' | 'cargoDischargePortKg' | 'cargoVarianceNote' | 'commencedDischarge' | 'completedDischarge' |
  'subLots' | 'documents' | 'remarks'
>>;

export interface ShipmentRepository {
  list(): Shipment[];
  listArchived(): Shipment[];
  get(id: string): Shipment | undefined;
  create(shipment: Shipment): void | Promise<void>;
  update(id: string, patch: Partial<Shipment>, actor?: string): void | Promise<void>;
  editShipment(id: string, patch: ShipmentEditPatch, actor: User): boolean | Promise<boolean>;
  archive(id: string, actor: User, reason: string): void | Promise<void>;
  restore(id: string, actor: User): void | Promise<void>;
  remove(id: string, actor: User): void | Promise<void>;
  addDocument(id: string, document: Document): void | Promise<void>;
  changeStatus(id: string, status: Status, actor: string, action: string): void | Promise<void>;
  reset(): void | Promise<void>;
}
