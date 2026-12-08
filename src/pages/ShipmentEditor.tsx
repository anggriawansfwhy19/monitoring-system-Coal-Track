import { useState, type ChangeEvent } from 'react';
import { ArrowLeft, Plus, Trash2 } from 'lucide-react';
import { SHOW_ACTUAL_SAMPLE } from '@/config/app';
import { formatDiffMT, formatPercent, formatTolerancePercent, getCargoVariance } from '@/lib/cargoVariance';
import { ORIGINS } from '@/config/origins';
import { formatDateTime } from '@/lib/date';
import { getDocumentFileError } from '@/lib/documentFile';
import { formatMT, parseMT } from '@/lib/mt';
import { validateShipmentEdit } from '@/lib/shipmentEdit';
import { deleteUploadedShipmentDocuments, uploadPendingShipmentDocuments } from '@/services/documentStorage';
import { repository } from '@/services/repository';
import type { Document, DocumentType, Shipment, ShipmentEditPatch, SubLot, User } from '@/types';
import { DocumentAccessButton } from '@/components/DocumentAccessButton';
import { DateTimeField } from '@/components/DateTimeField';
import { Input } from '@/components/Input';
import { MTInput } from '@/components/MTInput';
import { Select } from '@/components/Select';
import { UploadField } from '@/components/UploadField';

type ShipmentEditDraft = {
  fileNumber: string;
  gar: string;
  origin: string;
  barge: string;
  tugboat: string;
  initialStart: string;
  finalStart: string;
  cargoLP: string;
  cargoDP: string;
  cargoVarianceNote: string;
  commenced: string;
  completed: string;
  lots: SubLot[];
  lotMTValues: Record<string, { tonnage: string; actualSample?: string }>;
  documents: Document[];
  remarks: string;
};

const DOCUMENT_TYPES: Array<{ type: DocumentType; label: string }> = [
  { type: 'LP_PROVISIONAL', label: 'LP Provisional Report' },
  { type: 'DP_PROVISIONAL', label: 'DP Provisional Report' },
  { type: 'DOC_INITIAL_FINAL', label: 'Dokumentasi Initial dan Final' },
  { type: 'BAST_BLANK', label: 'BAST Kosong' },
  { type: 'BAST_SIGNED', label: 'BAST TTD' },
  { type: 'COA', label: 'COA' },
];

function createDraft(shipment: Shipment): ShipmentEditDraft {
  return {
    fileNumber: shipment.fileNumber,
    gar: String(shipment.gar ?? ''),
    origin: shipment.origin,
    barge: shipment.barge,
    tugboat: shipment.tugboat,
    initialStart: shipment.initialDraftStart || shipment.initialDraftEnd || '',
    finalStart: shipment.finalDraftStart || shipment.finalDraftEnd || '',
    cargoLP: shipment.cargoLoadingPortKg === null ? '' : formatMT(shipment.cargoLoadingPortKg),
    cargoDP: shipment.cargoDischargePortKg === null ? '' : formatMT(shipment.cargoDischargePortKg),
    cargoVarianceNote: shipment.cargoVarianceNote ?? '',
    commenced: shipment.commencedDischarge ?? '',
    completed: shipment.completedDischarge ?? '',
    lots: shipment.subLots.map((lot) => ({ ...lot })),
    lotMTValues: Object.fromEntries(shipment.subLots.map((lot) => [lot.id, {
      tonnage: lot.tonnageKg ? formatMT(lot.tonnageKg) : '',
      ...(SHOW_ACTUAL_SAMPLE ? { actualSample: lot.actualSampleKg ? formatMT(lot.actualSampleKg) : '' } : {}),
    }])),
    documents: shipment.documents.map((document) => ({ ...document })),
    remarks: shipment.remarks,
  };
}

export function ShipmentEditor({ shipment, user, onCancel, onSaved }: {
  shipment: Shipment;
  user: User;
  onCancel: () => void;
  onSaved: (id: string, bastNeedsRegeneration: boolean, changed: boolean) => void;
}) {
  const [originalDraft] = useState(() => createDraft(shipment));
  const [draft, setDraft] = useState(() => createDraft(shipment));
  const [error, setError] = useState('');
  const [pendingFiles, setPendingFiles] = useState<Map<string, File>>(() => new Map());
  const isDirty = JSON.stringify(draft) !== JSON.stringify(originalDraft);
  const cargoLP = parseMT(draft.cargoLP);
  const cargoDP = parseMT(draft.cargoDP);
  const cargoVariance = getCargoVariance(cargoLP.kg, cargoDP.kg);

  const update = <K extends keyof ShipmentEditDraft>(key: K, value: ShipmentEditDraft[K]): void => {
    setDraft((current) => ({ ...current, [key]: value }));
  };

  const updateLot = (id: string, field: 'tonnage' | 'actualSample', value: string): void => {
    const parsed = value.trim() ? parseMT(value) : { kg: null };
    setDraft((current) => ({
      ...current,
      lotMTValues: { ...current.lotMTValues, [id]: { ...current.lotMTValues[id], [field]: value } },
      lots: current.lots.map((lot) => lot.id === id
        ? { ...lot, [field === 'tonnage' ? 'tonnageKg' : 'actualSampleKg']: parsed.kg ?? 0 }
        : lot),
    }));
  };

  const addLot = (): void => {
    const id = `lot-edit-${Date.now()}`;
    setDraft((current) => ({
      ...current,
      lots: [...current.lots, { id, tonnageKg: 0, incrementCount: 10, incrementTaken: 10, actualSampleKg: 0 }],
      lotMTValues: { ...current.lotMTValues, [id]: { tonnage: '', ...(SHOW_ACTUAL_SAMPLE ? { actualSample: '' } : {}) } },
    }));
  };

  const removeLot = (id: string): void => {
    if (!window.confirm('Hapus Sub Lot ini?')) return;
    setDraft((current) => {
      const lotMTValues = { ...current.lotMTValues };
      delete lotMTValues[id];
      return { ...current, lots: current.lots.filter((lot) => lot.id !== id), lotMTValues };
    });
  };

  const addFile = (event: ChangeEvent<HTMLInputElement>, type: DocumentType): void => {
    const file = event.target.files?.[0];
    if (!file) return;
    const fileError = getDocumentFileError(file);
    if (fileError) {
      setError(fileError);
      return;
    }
    const version = Math.max(0, ...draft.documents.filter((document) => document.type === type).map((document) => document.version ?? 0)) + 1;
    const document: Document = {
      id: `doc-${crypto.randomUUID()}`,
      type,
      fileName: file.name,
      extension: file.name.split('.').pop()?.toLowerCase() ?? '',
      size: file.size,
      mimeType: file.type,
      uploadedBy: user.name,
      uploadedAt: new Date().toISOString(),
      version,
    };
    setPendingFiles((current) => {
      const next = new Map(current);
      for (const existing of draft.documents.filter((item) => item.type === type)) next.delete(existing.id);
      next.set(document.id, file);
      return next;
    });
    update('documents', [...draft.documents.filter((item) => item.type !== type), document]);
    setError('');
  };

  const removeDocument = (document: Document): void => {
    if (!window.confirm(`Hapus dokumen ${document.fileName}?`)) return;
    update('documents', draft.documents.filter((item) => item.id !== document.id));
  };

  const cancel = (): void => {
    if (isDirty && !window.confirm('Ada perubahan yang belum disimpan. Batalkan edit?')) return;
    onCancel();
  };

  const save = async (): Promise<void> => {
    const validation = validateShipmentEdit({
      fileNumber: draft.fileNumber,
      initialStart: draft.initialStart,
      finalStart: draft.finalStart,
      cargoLP: draft.cargoLP,
      cargoDP: draft.cargoDP,
      commenced: draft.commenced,
      completed: draft.completed,
      lots: draft.lots,
      lotMTValues: draft.lots.flatMap((lot) => [
        draft.lotMTValues[lot.id]?.tonnage ?? '',
        ...(SHOW_ACTUAL_SAMPLE ? [draft.lotMTValues[lot.id]?.actualSample ?? ''] : []),
      ]),
      allowIncompleteData: shipment.status === 'Status tidak tersedia',
    });
    if (validation.error) {
      setError(validation.error);
      return;
    }
    let patch: ShipmentEditPatch = {
      fileNumber: draft.fileNumber,
      gar: draft.gar.trim() ? Number(draft.gar) : null,
      origin: draft.origin,
      barge: draft.barge,
      tugboat: draft.tugboat,
      initialDraftStart: draft.initialStart || null,
      finalDraftStart: draft.finalStart || null,
      cargoLoadingPortKg: cargoLP.kg,
      cargoDischargePortKg: cargoDP.kg,
      cargoVarianceNote: cargoVariance.state === 'outside' ? draft.cargoVarianceNote.trim().slice(0, 300) : undefined,
      commencedDischarge: draft.commenced || null,
      completedDischarge: draft.completed || null,
      subLots: draft.lots,
      documents: draft.documents,
      remarks: draft.remarks,
    };
    const bastNeedsReview = shipment.documents.some((document) => document.type === 'BAST_BLANK') && (
      patch.fileNumber !== shipment.fileNumber ||
      patch.barge !== shipment.barge ||
      patch.tugboat !== shipment.tugboat ||
      patch.origin !== shipment.origin ||
      patch.commencedDischarge !== shipment.commencedDischarge ||
      patch.completedDischarge !== shipment.completedDischarge ||
      patch.cargoDischargePortKg !== shipment.cargoDischargePortKg
    );
    const newBastBlankUploaded = draft.documents.some((document) =>
      document.type === 'BAST_BLANK' && !shipment.documents.some((existing) => existing.id === document.id),
    );
    try {
      let uploadedPaths: string[] = [];
      if (pendingFiles.size > 0) {
        const ownerUid = shipment.createdByUid ?? (user.role === 'surveyor' ? user.uid : undefined);
        if (!ownerUid) throw new Error('Shipment ini tidak memiliki UID Surveyor pemilik; dokumen tidak dapat dibagikan dengan aman.');
        const uploaded = await uploadPendingShipmentDocuments(draft.documents, pendingFiles, ownerUid, shipment.id);
        uploadedPaths = uploaded.uploadedPaths;
        patch = { ...patch, documents: uploaded.documents };
      }
      let changed: boolean;
      try {
        changed = await repository.editShipment(shipment.id, patch, user);
      } catch (persistError) {
        if (uploadedPaths.length) {
          try {
            await deleteUploadedShipmentDocuments(uploadedPaths);
          } catch (cleanupError) {
            const persistMessage = persistError instanceof Error ? persistError.message : 'Metadata dokumen tidak dapat disimpan.';
            const cleanupMessage = cleanupError instanceof Error ? cleanupError.message : 'File sementara tidak dapat dibersihkan.';
            throw new Error(`${persistMessage} ${cleanupMessage}`);
          }
        }
        throw persistError;
      }
      if (changed && newBastBlankUploaded && ['Discharge Selesai', 'Menunggu BAST Kosong'].includes(shipment.status)) {
        await repository.changeStatus(shipment.id, 'Menunggu BAST TTD', user.name, `BAST kosong diunggah oleh ${user.name}`);
      }
      onSaved(shipment.id, changed && bastNeedsReview, changed);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Perubahan tidak dapat disimpan.');
    }
  };

  if (user.role !== 'admin') return <section className="panel wizard-panel"><p className="form-error">Hanya admin yang dapat mengedit shipment.</p><button className="button secondary" onClick={onCancel}>Kembali</button></section>;

  return <>
    <div className="wizard-head">
      <div>
        <button className="back-link" onClick={cancel}><ArrowLeft size={16} /> Batal</button>
        <h1>Edit Shipment #{shipment.fileNumber || '-'}</h1>
        <p className="muted">Perbarui data tanpa mengubah status shipment.</p>
      </div>
    </div>
    {shipment.status === 'Complete' && <div className="warning-note">Shipment sudah Complete. Perubahan akan dicatat di riwayat.</div>}
    <div className="edit-grid">
      <section className="panel wizard-panel edit-panel">
        <h2>Identitas</h2>
        <div className="form-grid">
          <Input label={shipment.status === 'Status tidak tersedia' ? 'File No' : 'File No *'} value={draft.fileNumber} onChange={(value) => update('fileNumber', value)} />
          <Input label="GAR" value={draft.gar} onChange={(value) => update('gar', value)} inputMode="numeric" />
          <Select label="Origin" value={draft.origin} onChange={(value) => update('origin', value)} options={ORIGINS as unknown as string[]} />
          <Input label="Barge" value={draft.barge} onChange={(value) => update('barge', value)} />
          <Input label="Tugboat" value={draft.tugboat} onChange={(value) => update('tugboat', value)} />
        </div>
      </section>
      <section className="panel wizard-panel edit-panel">
        <h2>Initial Draft</h2>
        <div className="form-grid">
          <DateTimeField label={shipment.status === 'Status tidak tersedia' ? 'Initial Draft' : 'Initial Draft *'} value={draft.initialStart} onChange={(value) => update('initialStart', value)} />
        </div>
      </section>
      <section className="panel wizard-panel edit-panel">
        <h2>Final Draft &amp; Cargo LP/DP</h2>
        <p className="muted">Gunakan titik sebagai desimal dan koma sebagai pemisah ribuan.</p>
        <div className="form-grid">
          <DateTimeField label="Final Draft" value={draft.finalStart} onChange={(value) => update('finalStart', value)} />
          <MTInput label="Cargo Loading Port (MT)" value={draft.cargoLP} result={draft.cargoLP.trim() ? cargoLP : { kg: null }} onChange={(value) => update('cargoLP', value)} />
          <MTInput label="Cargo Discharge Port (MT)" value={draft.cargoDP} result={draft.cargoDP.trim() ? cargoDP : { kg: null }} onChange={(value) => update('cargoDP', value)} />
        </div>
        {cargoVariance.state !== 'unknown' && <p className={`cargo-variance-line${cargoVariance.state === 'outside' ? ' outside' : ''}`}>
          Selisih DP terhadap LP: {formatDiffMT(cargoVariance.diffKg)} ({formatPercent(cargoVariance.percentHundredths)}). Batas: {formatTolerancePercent()}.
        </p>}
        {cargoVariance.state === 'outside' && <>
          <p className="warning-note cargo-variance-warning">Selisih Cargo DP terhadap LP di luar batas {formatTolerancePercent()}. Periksa kembali angka, atau isi keterangan.</p>
          <label className="input-label cargo-variance-note">Keterangan selisih (opsional)<textarea maxLength={300} value={draft.cargoVarianceNote} onChange={(event) => update('cargoVarianceNote', event.target.value)} /></label>
        </>}
      </section>
      <section className="panel wizard-panel edit-panel">
        <div className="sampling-head"><h2>Sampling &amp; Sub Lot</h2><span>{draft.lots.length} Sub Lot</span></div>
        <div className="form-grid">
          <DateTimeField label="Commenced Discharged" value={draft.commenced} onChange={(value) => update('commenced', value)} />
          <DateTimeField label="Completed Discharged" value={draft.completed} onChange={(value) => update('completed', value)} />
        </div>
        <div className="sampling-head edit-lots-heading"><span>Sub Lot</span><button type="button" className="button secondary small" onClick={addLot}><Plus size={15} /> Tambah Sub Lot</button></div>
        <div className="lot-editor">{draft.lots.map((lot, index) => {
          const values = draft.lotMTValues[lot.id] ?? { tonnage: '' };
          return <div className={`edit-lot-row${SHOW_ACTUAL_SAMPLE ? '' : ' without-actual-sample'}`} key={lot.id}>
            <b>Sub Lot {index + 1}</b>
            <MTInput label="Tonnage (MT)" value={values.tonnage} result={parseMT(values.tonnage)} onChange={(value) => updateLot(lot.id, 'tonnage', value)} />
            <Input label="Jumlah increment" value={String(lot.incrementCount)} inputMode="numeric" onChange={(value) => update('lots', draft.lots.map((item) => item.id === lot.id ? { ...item, incrementCount: Number(value) } : item))} />
            <Input label="Increment diambil" value={String(lot.incrementTaken)} inputMode="numeric" onChange={(value) => update('lots', draft.lots.map((item) => item.id === lot.id ? { ...item, incrementTaken: Number(value) } : item))} />
            {SHOW_ACTUAL_SAMPLE && <MTInput label="Actual Sample (MT)" value={values.actualSample ?? ''} result={parseMT(values.actualSample ?? '')} onChange={(value) => updateLot(lot.id, 'actualSample', value)} />}
            <button type="button" className="icon-button danger-icon" aria-label={`Hapus Sub Lot ${index + 1}`} onClick={() => removeLot(lot.id)}><Trash2 size={16} /></button>
          </div>;
        })}</div>
      </section>
      <section className="panel wizard-panel edit-panel">
        <h2>Dokumen</h2>
        <div className="upload-list">{DOCUMENT_TYPES.map(({ type, label }) => <UploadField key={type} label={label} type={type} docs={draft.documents} onUpload={addFile} />)}</div>
        <div className="document-list edit-document-list">{draft.documents.map((document) => <div className="document-row" key={document.id}>
          <div><b>{document.fileName}</b><span>{[document.version ? `Versi ${document.version}` : '', formatDateTime(document.uploadedAt)].filter(Boolean).join(' · ') || 'Metadata tidak tersedia'}</span></div>
          <DocumentAccessButton document={document} />
          <button type="button" className="danger-text-button" onClick={() => removeDocument(document)}>Hapus</button>
        </div>)}</div>
      </section>
      <section className="panel wizard-panel edit-panel">
        <h2>Catatan</h2>
        <label className="input-label">Remarks<textarea value={draft.remarks} onChange={(event) => update('remarks', event.target.value)} placeholder="Catatan tambahan (opsional)" /></label>
      </section>
    </div>
    {error && <p className="form-error">{error}</p>}
    <div className="wizard-actions edit-actions">
      <button type="button" className="button secondary" onClick={cancel}>Batal</button>
      <button type="button" className="button primary" onClick={() => void save()}>Simpan perubahan</button>
    </div>
  </>;
}
