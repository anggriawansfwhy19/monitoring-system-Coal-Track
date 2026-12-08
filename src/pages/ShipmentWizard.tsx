import { useRef, useState, type ChangeEvent } from 'react';
import { ArrowLeft, Check, ChevronRight, Plus } from 'lucide-react';
import { formatDiffMT, formatPercent, formatTolerancePercent, getCargoVariance } from '@/lib/cargoVariance';
import { getDocumentFileError } from '@/lib/documentFile';
import { ORIGINS } from '@/config/origins';
import { RESUME_STEP_BY_STATUS, STATUSES } from '@/config/status';
import { formatDateTime } from '@/lib/date';
import { formatMT, parseMT } from '@/lib/mt';
import { deleteUploadedShipmentDocuments, uploadPendingShipmentDocuments } from '@/services/documentStorage';
import { repository } from '@/services/repository';
import type { Document, DocumentType, Shipment, Status, SubLot, User } from '@/types';
import { DateTimeField } from '@/components/DateTimeField';
import { Input } from '@/components/Input';
import { MTInput } from '@/components/MTInput';
import { SectionTitle } from '@/components/SectionTitle';
import { Select } from '@/components/Select';
import { UploadField } from '@/components/UploadField';

export function ShipmentWizard({ user, shipment, onCancel, onSaved }: { user: User; shipment?: Shipment; onCancel: () => void; onSaved: (id: string) => void }) {
  const initialSavedStep = shipment ? (RESUME_STEP_BY_STATUS[shipment.status] ?? 1) - 1 : 0; const [step, setStep] = useState(shipment ? RESUME_STEP_BY_STATUS[shipment.status] ?? 1 : 1); const [savedStep, setSavedStep] = useState(initialSavedStep); const [shipmentId, setShipmentId] = useState<string | null>(shipment?.id ?? null); const [error, setError] = useState(''); const [cargoError, setCargoError] = useState(''); const [dateWarning, setDateWarning] = useState(''); const [warnConfirmed, setWarnConfirmed] = useState(false);
  const [draft, setDraft] = useState(() => shipment ? {
    fileNumber: shipment.fileNumber, gar: String(shipment.gar ?? ''), origin: shipment.origin, tugboat: shipment.tugboat, barge: shipment.barge,
    initialStart: shipment.initialDraftStart || shipment.initialDraftEnd || '', finalStart: shipment.finalDraftStart || shipment.finalDraftEnd || '',
    commenced: shipment.commencedDischarge ?? '', completed: shipment.completedDischarge ?? '',
    cargoLP: shipment.cargoLoadingPortKg === null ? '' : formatMT(shipment.cargoLoadingPortKg), cargoDP: shipment.cargoDischargePortKg === null ? '' : formatMT(shipment.cargoDischargePortKg), cargoVarianceNote: shipment.cargoVarianceNote ?? '',
    documents: shipment.documents, lots: shipment.subLots.length ? shipment.subLots : [{ id: 'lot-new-1', tonnageKg: 0, incrementCount: 10, incrementTaken: 10, actualSampleKg: 250 }] as SubLot[], remarks: shipment.remarks,
  } : {
    fileNumber: '', gar: '', origin: ORIGINS[0], tugboat: 'TB. BAHARI JAYA 01', barge: 'BG. NUSANTARA 301', initialStart: '', finalStart: '', commenced: '', completed: '', cargoLP: '', cargoDP: '', cargoVarianceNote: '', documents: [] as Document[], lots: [{ id: 'lot-new-1', tonnageKg: 0, incrementCount: 10, incrementTaken: 10, actualSampleKg: 250 }] as SubLot[], remarks: '',
  });
  const [lotTonnageText, setLotTonnageText] = useState<Record<string, string>>(() => shipment
    ? Object.fromEntries(shipment.subLots.map((lot) => [lot.id, lot.tonnageKg ? formatMT(lot.tonnageKg) : '']))
    : {});
  const lotIdCounter = useRef(0);
  const [saving, setSaving] = useState(false);
  const [pendingFiles, setPendingFiles] = useState<Map<string, File>>(() => new Map());
  const update = (key: keyof typeof draft, value: string): void => {
    if (key === 'commenced' || key === 'completed') {
      setWarnConfirmed(false);
      setDateWarning('');
    }
    setDraft((current) => ({ ...current, [key]: value }));
  };
  const cargo = parseMT(draft.cargoDP); const cargoLp = parseMT(draft.cargoLP);
  const cargoVariance = getCargoVariance(cargoLp.kg, cargo.kg);
  const tonnageResults = draft.lots.map((lot) => parseMT(lotTonnageText[lot.id] ?? ''));
  const addFile = (event: ChangeEvent<HTMLInputElement>, type: DocumentType): void => { const file = event.target.files?.[0]; if (!file) return; const fileError = getDocumentFileError(file); if (fileError) { setError(fileError); return; } const id = `doc-${crypto.randomUUID()}`; setPendingFiles((current) => { const next = new Map(current); for (const doc of draft.documents.filter((item) => item.type === type)) next.delete(doc.id); next.set(id, file); return next; }); setDraft((current) => ({ ...current, documents: [...current.documents.filter((doc) => doc.type !== type), { id, type, fileName: file.name, extension: file.name.split('.').pop()?.toLowerCase() ?? '', size: file.size, mimeType: file.type, uploadedBy: user.name, uploadedAt: new Date().toISOString(), version: 1 }] })); setError(''); };
  const validateStep = (): boolean => {
    setError('');
    setCargoError('');
    setDateWarning('');
    if (step === 1 && (!draft.fileNumber || !draft.initialStart)) { setError('File no dan waktu Initial Draft wajib diisi.'); return false; }
    if (step === 2 && (!draft.finalStart || !cargo.kg || !cargoLp.kg)) { setCargoError('Final Draft serta Cargo LP dan DP wajib diisi.'); return false; }
    if (step === 2 && (cargo.error || cargoLp.error)) { setCargoError(cargo.error ?? cargoLp.error ?? 'Format Cargo tidak valid.'); return false; }
    if (step === 3 && ['LP_PROVISIONAL','DP_PROVISIONAL','DOC_INITIAL_FINAL'].some((type) => !draft.documents.some((doc) => doc.type === type))) { setError('LP, DP, dan Dokumentasi Initial dan Final wajib diunggah.'); return false; }
    if (step === 4) {
      const emptyTonnageIndex = draft.lots.findIndex((lot) => !lotTonnageText[lot.id]?.trim());
      if (emptyTonnageIndex >= 0) { setError(`Tonnage Sub Lot ${emptyTonnageIndex + 1} wajib diisi.`); return false; }
      const invalidTonnageIndex = tonnageResults.findIndex((result) => result.error);
      if (invalidTonnageIndex >= 0) { setError(`Tonnage Sub Lot ${invalidTonnageIndex + 1}: ${tonnageResults[invalidTonnageIndex].error}`); return false; }
      if (!draft.commenced) { setError('Commenced Discharged wajib diisi.'); return false; }
      const commencedAt = Date.parse(draft.commenced);
      const completedAt = draft.completed ? Date.parse(draft.completed) : null;
      if (completedAt !== null && completedAt <= commencedAt) { setError('Completed Discharged harus setelah Commenced Discharged.'); return false; }
      const warnings: string[] = [];
      if (commencedAt < Date.parse(draft.initialStart)) warnings.push('Commenced Discharged sebelum Initial Draft.');
      if (completedAt !== null && completedAt > Date.parse(draft.finalStart)) warnings.push('Completed Discharged setelah Final Draft.');
      if (warnings.length) {
        setDateWarning(`Peringatan: ${warnings.join(' ')}`);
        if (!warnConfirmed) { setWarnConfirmed(true); return false; }
      }
    }
    if (step === 5) {
      if (!draft.completed) { setError('Completed Discharged wajib diisi sebelum submit.'); return false; }
      if (draft.commenced && Date.parse(draft.completed) <= Date.parse(draft.commenced)) { setError('Completed Discharged harus setelah Commenced Discharged.'); return false; }
    }
    return true;
  };
  const saveStep = async (): Promise<string | null> => {
    if (!validateStep()) return null;
    const stepStatuses: Record<number, Status> = { 1: 'Initial Draft', 2: 'Final Draft', 3: 'Dokumen Diunggah', 4: 'Sampling', 5: 'Menunggu BAST Kosong' };
    const targetStatus = stepStatuses[step];
    setSaving(true);
    try {
      if (step === 1 && !shipmentId) {
        const id = `shp-${crypto.randomUUID()}`;
        const createdAt = new Date().toISOString();
        await repository.create({
          id, fileNumber: draft.fileNumber, gar: Number(draft.gar) || 4000, origin: draft.origin, tugboat: draft.tugboat, barge: draft.barge,
          initialDraftStart: draft.initialStart, finalDraftStart: null,
          cargoLoadingPortKg: null, cargoDischargePortKg: null, commencedDischarge: null, completedDischarge: null,
          subLots: [], status: 'Initial Draft', remarks: '', revisionNote: '', createdBy: user.name, createdByUid: user.uid, createdAt, updatedAt: createdAt,
          documents: [], timeline: [{ id: `act-${Date.now()}`, actor: user.name, at: createdAt, action: 'Langkah 1 disimpan' }],
          archivedAt: null, archivedBy: null, archiveReason: null,
        });
        setShipmentId(id);
        setSavedStep(1);
        return id;
      }
      if (!shipmentId) { setError('Simpan langkah 1 terlebih dahulu.'); return null; }
      const currentShipment = repository.get(shipmentId);
      if (!currentShipment) { setError('Shipment yang disimpan tidak ditemukan.'); return null; }
      const patch: Partial<Shipment> = step === 1
        ? { fileNumber: draft.fileNumber, gar: Number(draft.gar) || 4000, origin: draft.origin, tugboat: draft.tugboat, barge: draft.barge, initialDraftStart: draft.initialStart }
        : step === 2
          ? {
            finalDraftStart: draft.finalStart,
            cargoLoadingPortKg: cargoLp.kg,
            cargoDischargePortKg: cargo.kg,
            cargoVarianceNote: cargoVariance.state === 'outside' ? draft.cargoVarianceNote.trim().slice(0, 300) : undefined,
          }
          : step === 3
            ? { documents: draft.documents }
            : step === 4
              ? { commencedDischarge: draft.commenced, completedDischarge: draft.completed || null, subLots: draft.lots.map((lot, index) => ({ ...lot, tonnageKg: tonnageResults[index].kg ?? 0 })) }
              : { remarks: draft.remarks };
      let patchToSave = patch;
      let uploadedPaths: string[] = [];
      if (step === 3 && pendingFiles.size > 0) {
        const ownerUid = currentShipment.createdByUid ?? (user.role === 'surveyor' ? user.uid : undefined);
        if (!ownerUid) throw new Error('Shipment ini tidak memiliki UID Surveyor pemilik; dokumen tidak dapat dibagikan dengan aman.');
        const uploaded = await uploadPendingShipmentDocuments(draft.documents, pendingFiles, ownerUid, shipmentId);
        uploadedPaths = uploaded.uploadedPaths;
        patchToSave = { ...patch, documents: uploaded.documents };
      }
      try {
        await repository.update(shipmentId, patchToSave, user.name);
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
      if (step === 3 && uploadedPaths.length) {
        const uploadedIds = new Set(draft.documents.filter((doc) => uploadedPaths.some((path) => path.endsWith(`/${doc.id}`))).map((doc) => doc.id));
        setDraft((current) => ({ ...current, documents: patchToSave.documents ?? current.documents }));
        setPendingFiles((current) => new Map([...current].filter(([id]) => !uploadedIds.has(id))));
      }
      if (STATUSES.indexOf(currentShipment.status) < STATUSES.indexOf(targetStatus)) {
        await repository.changeStatus(shipmentId, targetStatus, user.name, step === 5 ? 'Shipment disubmit' : `Langkah ${step} disimpan`);
      }
      setSavedStep((current) => Math.max(current, step));
      return shipmentId;
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Shipment tidak dapat disimpan ke Firestore.');
      return null;
    } finally {
      setSaving(false);
    }
  };
  const next = async (): Promise<void> => {
    const id = await saveStep();
    if (!id) return;
    setStep((value) => Math.min(5, value + 1));
  };
  const saveAndClose = async (): Promise<void> => {
    const id = await saveStep();
    if (id) onSaved(id);
  };
  const submit = async (): Promise<void> => { const id = await saveStep(); if (id) onSaved(id); };
  const labels = ['Registrasi & Initial Draft','Final Draft & Cargo LP/DP','Upload Dokumen','Sampling & Sub Lot','Review & Submit'];
  return <>
    <div className="wizard-head">
      <div>
        <button className="back-link" onClick={onCancel}><ArrowLeft size={16} /> Batal</button>
        <h1>Shipment Baru</h1>
        <p className="muted">Setiap langkah bisa disimpan dan dilanjutkan nanti.</p>
      </div>
      <span className="step-count">Langkah {step} dari 5</span>
    </div>
    <div className="stepper">
      {labels.map((label, index) => {
        const stepNumber = index + 1;
        return <button type="button" className={`step ${stepNumber <= step ? 'active' : ''}`} key={label} disabled={stepNumber > savedStep} onClick={() => setStep(stepNumber)}>
          <span>{stepNumber < step ? <Check size={14} /> : stepNumber}</span>
          <b>{label}</b>
        </button>;
      })}
    </div>
    <section key={step} className="panel wizard-panel">
      {step === 1 && <>
        <SectionTitle title="Registrasi & Initial Draft" text="Masukkan identitas shipment dan waktu pelaksanaan initial draft." />
        <div className="registration-grid">
          <div className="reg-identity">
            <div className="reg-identity-fields">
              <Input label="File No *" value={draft.fileNumber} onChange={(value) => update('fileNumber', value)} placeholder="Contoh: 1121" />
              <Input label="GAR" value={draft.gar} onChange={(value) => update('gar', value)} inputMode="numeric" placeholder="Contoh: 4,500" />
              <Select label="Origin *" value={draft.origin} onChange={(value) => update('origin', value)} options={ORIGINS as unknown as string[]} />
              <Input label="Barge *" value={draft.barge} onChange={(value) => update('barge', value)} />
            </div>
            <div className="reg-tugboat">
              <Input label="Tugboat *" value={draft.tugboat} onChange={(value) => update('tugboat', value)} />
            </div>
          </div>
          <div className="reg-dates">
            <DateTimeField label="Initial Draft *" value={draft.initialStart} onChange={(value) => update('initialStart', value)} />
          </div>
        </div>
      </>}
      {step === 2 && <>
        <SectionTitle title="Final Draft & Cargo" text="Gunakan titik sebagai desimal dan koma sebagai pemisah ribuan." />
        <div className="form-grid">
          <DateTimeField label="Final Draft *" value={draft.finalStart} onChange={(value) => update('finalStart', value)} />
          <MTInput label="Cargo Loading Port (MT) *" value={draft.cargoLP} result={cargoLp} onChange={(value) => update('cargoLP', value)} />
          <MTInput label="Cargo Discharge Port (MT) *" value={draft.cargoDP} result={cargo} onChange={(value) => update('cargoDP', value)} />
        </div>
        {cargoError && <p className="form-error">{cargoError}</p>}
        {cargoVariance.state !== 'unknown' && <p className={`cargo-variance-line${cargoVariance.state === 'outside' ? ' outside' : ''}`}>
          Selisih DP terhadap LP: {formatDiffMT(cargoVariance.diffKg)} ({formatPercent(cargoVariance.percentHundredths)}). Batas: {formatTolerancePercent()}.
        </p>}
        {cargoVariance.state === 'outside' && <>
          <p className="warning-note cargo-variance-warning">Selisih Cargo DP terhadap LP di luar batas {formatTolerancePercent()}. Periksa kembali angka, atau isi keterangan.</p>
          <label className="input-label cargo-variance-note">Keterangan selisih (opsional)<textarea maxLength={300} value={draft.cargoVarianceNote} onChange={(event) => update('cargoVarianceNote', event.target.value)} /></label>
        </>}
      </>}
      {step === 3 && <>
        <SectionTitle title="Upload Dokumen" text="PDF, DOC, atau DOCX · maksimal 10 MB per file. File diunggah saat langkah ini disimpan." />
        <div className="upload-list">
          <UploadField label="LP Provisional Report *" type="LP_PROVISIONAL" docs={draft.documents} onUpload={addFile} />
          <UploadField label="DP Provisional Report *" type="DP_PROVISIONAL" docs={draft.documents} onUpload={addFile} />
          <UploadField label="Dokumentasi Initial dan Final *" type="DOC_INITIAL_FINAL" docs={draft.documents} onUpload={addFile} />
        </div>
      </>}
      {step === 4 && <>
        <SectionTitle title="Sampling & Sub Lot" text="Isi waktu bongkar, lalu tambahkan Sub Lot dan isi tonnage tiap Sub Lot secara manual." />
        <div className="form-grid">
          <DateTimeField label="Commenced Discharged *" value={draft.commenced} onChange={(value) => update('commenced', value)} />
          <DateTimeField label="Completed Discharged *" value={draft.completed} onChange={(value) => update('completed', value)} />
        </div>
        {dateWarning && <p className="warning-note">{dateWarning}</p>}
        <div className="sampling-head">
          <span>{draft.lots.length} Sub Lot</span>
          <button className="button secondary small" onClick={() => {
            let id: string;
            do {
              lotIdCounter.current += 1;
              id = `lot-new-${lotIdCounter.current}`;
            } while (draft.lots.some((lot) => lot.id === id));
            setDraft((current) => ({ ...current, lots: [...current.lots, { id, tonnageKg: 0, incrementCount: 10, incrementTaken: 10, actualSampleKg: 250 }] }));
          }}>
            <Plus size={15} /> Tambah Sub Lot
          </button>
        </div>
        <div className="lot-editor">
          {draft.lots.map((lot, index) => <div className="lot-row" key={lot.id}>
            <b>Sub Lot {index + 1}</b>
            <MTInput label="Tonnage (MT)" value={lotTonnageText[lot.id] ?? ''} result={tonnageResults[index]} onChange={(value) => {
              const parsed = parseMT(value);
              setLotTonnageText((current) => ({ ...current, [lot.id]: value }));
              setDraft((current) => ({ ...current, lots: current.lots.map((item) => item.id === lot.id ? { ...item, tonnageKg: parsed.kg ?? 0 } : item) }));
            }} />
            <Input label="Jumlah increment" value={String(lot.incrementCount)} inputMode="numeric" onChange={(value) => setDraft((current) => ({ ...current, lots: current.lots.map((item) => item.id === lot.id ? { ...item, incrementCount: Number(value) } : item) }))} />
            <Input label="Increment diambil" value={String(lot.incrementTaken)} inputMode="numeric" onChange={(value) => setDraft((current) => ({ ...current, lots: current.lots.map((item) => item.id === lot.id ? { ...item, incrementTaken: Number(value) } : item) }))} />
          </div>)}
        </div>
      </>}
      {step === 5 && <>
        <SectionTitle title="Review & Submit Complete Discharge" text="Periksa kembali data sebelum disimpan." />
        <div className="review-summary">
          <div><span>File No</span><b>#{draft.fileNumber || '-'}</b></div>
          <div><span>Barge</span><b>{draft.barge}</b></div>
          <div><span>Tugboat</span><b>{draft.tugboat}</b></div>
          <div><span>Origin</span><b>{draft.origin}</b></div>
          <div><span>Initial Draft</span><b>{formatDateTime(draft.initialStart)}</b></div>
          <div><span>Commenced Discharge</span><b>{formatDateTime(draft.commenced)}</b></div>
          <div><span>Completed Discharge</span><b>{formatDateTime(draft.completed)}</b></div>
          <div><span>Final Draft</span><b>{formatDateTime(draft.finalStart)}</b></div>
          <div className="review-cargo">
            <span>Cargo Discharge Port</span>
            <strong>{cargo.kg ? formatMT(cargo.kg) : '-'} <small>MT</small></strong>
            {cargoVariance.state === 'outside' && <>
              <em className="cargo-variance-review-warning">Selisih Cargo DP terhadap LP di luar batas {formatTolerancePercent()}. Periksa kembali angka, atau isi keterangan.</em>
              {draft.cargoVarianceNote.trim() && <small className="cargo-variance-review-note">Keterangan: {draft.cargoVarianceNote.trim()}</small>}
            </>}
          </div>
          <div><span>Dokumen</span><b>{draft.documents.length ? draft.documents.map((doc) => doc.fileName).join(', ') : '-'}</b></div>
        </div>
        <label className="input-label">Remarks<textarea value={draft.remarks} onChange={(event) => update('remarks', event.target.value)} placeholder="Catatan tambahan (opsional)" /></label>
      </>}
      {error && <p className="form-error">{error}</p>}
      <div className="wizard-actions">
        {step > 1 && <button className="button secondary" onClick={() => setStep((value) => value - 1)}>Kembali</button>}
        {step < 5
          ? <>
            <button className="button secondary" disabled={saving} onClick={() => void saveAndClose()}>{saving ? 'Menyimpan...' : 'Simpan'}</button>
            <button className="button primary" disabled={saving} onClick={() => void next()}>{saving ? 'Menyimpan...' : <>Simpan & Lanjut <ChevronRight size={16} /></>}</button>
          </>
          : <button className="button primary" disabled={saving} onClick={() => void submit()}><Check size={16} /> {saving ? 'Menyimpan...' : 'Submit Complete Discharge'}</button>}
      </div>
    </section>
  </>;
}
