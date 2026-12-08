import { useState, type ChangeEvent } from 'react';
import { ArrowLeft, Check, FileText, RefreshCcw, Upload } from 'lucide-react';
import { SHOW_ACTUAL_SAMPLE } from '@/config/app';
import { formatCargoVarianceTooltip, formatDiffMT, formatPercent, formatTolerancePercent, getCargoVariance } from '@/lib/cargoVariance';
import { RESUME_STEP_BY_STATUS } from '@/config/status';
import { formatDate, formatDateTime } from '@/lib/date';
import { hasDoc } from '@/lib/documents';
import { getDocumentFileError } from '@/lib/documentFile';
import { formatCount, formatMT, sumMT } from '@/lib/mt';
import { DocumentAccessButton } from '@/components/DocumentAccessButton';
import { deleteUploadedShipmentDocuments, uploadShipmentDocument } from '@/services/documentStorage';
import { repository } from '@/services/repository';
import type { Document, DocumentType, Shipment, SubLot, User } from '@/types';
import { Field } from '@/components/Field';
import { StatusBadge } from '@/components/StatusBadge';
import { UploadField } from '@/components/UploadField';

export function ShipmentDetail({ shipment, user, onBack, onContinue, onEdit, onChange, notify }: { shipment: Shipment; user: User; onBack: () => void; onContinue: () => void; onEdit: () => void; onChange: () => void; notify: (message: string) => void }) {
  const [note, setNote] = useState(''); const [uploadType, setUploadType] = useState<DocumentType>('BAST_SIGNED');
  const storeDocument = async (file: File, doc: Document): Promise<void> => {
    const ownerUid = shipment.createdByUid ?? (user.role === 'surveyor' ? user.uid : undefined);
    if (!ownerUid) throw new Error('Shipment ini tidak memiliki UID Surveyor pemilik; dokumen tidak dapat dibagikan dengan aman.');
    const storagePath = await uploadShipmentDocument(file, ownerUid, shipment.id, doc.id);
    try {
      await repository.addDocument(shipment.id, { ...doc, storagePath });
    } catch (persistError) {
      try {
        await deleteUploadedShipmentDocuments([storagePath]);
      } catch (cleanupError) {
        const persistMessage = persistError instanceof Error ? persistError.message : 'Metadata dokumen tidak dapat disimpan.';
        const cleanupMessage = cleanupError instanceof Error ? cleanupError.message : 'File sementara tidak dapat dibersihkan.';
        throw new Error(`${persistMessage} ${cleanupMessage}`);
      }
      throw persistError;
    }
  };
  const upload = async (event: ChangeEvent<HTMLInputElement>, type: DocumentType): Promise<void> => {
    const file = event.target.files?.[0];
    if (!file) return;
    const fileError = getDocumentFileError(file);
    if (fileError) { notify(fileError); return; }
    const extension = file.name.split('.').pop()?.toLowerCase() ?? '';
    const version = Math.max(0, ...shipment.documents.filter((document) => document.type === type).map((document) => document.version ?? 0)) + 1;
    const doc: Document = { id: `doc-${crypto.randomUUID()}`, type, fileName: file.name, extension, size: file.size, mimeType: file.type, uploadedBy: user.name, uploadedAt: new Date().toISOString(), version };
    try {
      await storeDocument(file, doc);
    } catch (reason) {
      notify(reason instanceof Error ? reason.message : 'Dokumen tidak dapat disimpan ke Storage.');
      return;
    }
    try {
      if (type === 'BAST_BLANK') await repository.changeStatus(shipment.id, 'Menunggu BAST TTD', user.name, `BAST kosong diunggah oleh ${user.name}`);
      if (type === 'BAST_SIGNED') await repository.changeStatus(shipment.id, 'Verifikasi Admin', user.name, 'BAST TTD diunggah oleh Surveyor');
    } catch (reason) {
      onChange();
      notify(`Dokumen sudah diunggah, tetapi status shipment tidak berubah: ${reason instanceof Error ? reason.message : 'gagal memperbarui status.'}`);
      return;
    }
    onChange();
    notify(type === 'BAST_BLANK' ? 'BAST Kosong berhasil diunggah.' : 'Dokumen berhasil diunggah.');
  };
  const sendBastManually = async (): Promise<void> => {
    if (!window.confirm('BAST kosong tidak diunggah dan dikirim manual ke surveyor. Lanjutkan?')) return;
    try {
      await repository.changeStatus(shipment.id, 'Menunggu BAST TTD', user.name, 'BAST kosong dikirim manual');
      onChange();
      notify('BAST kosong ditandai dikirim manual.');
    } catch (reason) {
      notify(reason instanceof Error ? reason.message : 'Status shipment tidak dapat disimpan.');
    }
  };
  const verify = async (complete: boolean): Promise<void> => {
    if (!complete && !note.trim()) { notify('Catatan revisi wajib diisi.'); return; }
    try {
      await repository.changeStatus(shipment.id, complete ? 'Menunggu COA' : 'Perlu Revisi', user.name, complete ? 'Verifikasi dokumen dinyatakan lengkap' : `Dikembalikan ke Surveyor: ${note}`);
      await repository.update(shipment.id, { revisionNote: complete ? '' : note });
      onChange();
      notify(complete ? 'Dokumen lengkap, menunggu COA.' : 'Shipment dikembalikan ke Surveyor.');
    } catch (reason) {
      notify(reason instanceof Error ? reason.message : 'Verifikasi tidak dapat disimpan.');
    }
  };
  const uploadCoa = async (event: ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = event.target.files?.[0];
    if (!file) return;
    const fileError = getDocumentFileError(file);
    if (fileError) { notify(fileError); return; }
    const doc: Document = { id: `doc-${crypto.randomUUID()}`, type: 'COA', fileName: file.name, extension: file.name.split('.').pop()?.toLowerCase() ?? '', size: file.size, mimeType: file.type, uploadedBy: user.name, uploadedAt: new Date().toISOString(), version: Math.max(0, ...shipment.documents.filter((document) => document.type === 'COA').map((document) => document.version ?? 0)) + 1 };
    try {
      await storeDocument(file, doc);
    } catch (reason) {
      notify(reason instanceof Error ? reason.message : 'COA tidak dapat disimpan ke Storage.');
      return;
    }
    try {
      await repository.changeStatus(shipment.id, 'Complete', user.name, 'COA diunggah, shipment Complete');
    } catch (reason) {
      onChange();
      notify(`COA sudah diunggah, tetapi status Complete tidak tersimpan: ${reason instanceof Error ? reason.message : 'gagal memperbarui status.'}`);
      return;
    }
    onChange();
    notify('COA tersimpan. Shipment Complete.');
  };
  const subLotsUnavailable = shipment.status === 'Status tidak tersedia' && shipment.subLots.length === 0;
  const cargoVariance = getCargoVariance(shipment.cargoLoadingPortKg, shipment.cargoDischargePortKg);
  const canPrepareBast = user.role === 'admin' && ['Discharge Selesai', 'Menunggu BAST Kosong'].includes(shipment.status);
  return <>
    <button className="back-link" onClick={onBack}><ArrowLeft size={16} /> Kembali</button>
    <div className="detail-head">
      <div>
        <p className="eyebrow">{shipment.fileNumber ? `SHIPMENT DETAIL · #${shipment.fileNumber}` : 'SHIPMENT DETAIL · File No belum ada'}</p>
        <h1>{shipment.barge}</h1>
        <p className="muted">{shipment.origin} · {shipment.tugboat || '-'}</p>
      </div>
      <div className="detail-head-actions">
        {user.role === 'admin' && <button className="button secondary" onClick={onEdit}>Edit</button>}
        <StatusBadge status={shipment.status} />
      </div>
    </div>
    {user.role === 'surveyor' && RESUME_STEP_BY_STATUS[shipment.status] !== undefined && <button className="button secondary small shipment-resume-button" onClick={onContinue}>Lanjutkan pengisian</button>}
    {shipment.status === 'Perlu Revisi' && <div className="revision-alert"><RefreshCcw size={18} /><div><b>Perlu revisi dari Admin Operasional</b><p>{shipment.revisionNote}</p></div></div>}
    <div className="detail-grid">
      <section className="panel">
        <div className="panel-heading"><div><h2>Ringkasan Shipment</h2><p>Data utama pelaporan</p></div></div>
        <div className="detail-fields">
          <Field label="File No" value={shipment.fileNumber || '(belum ada)'} />
          <Field label="GAR" value={formatCount(shipment.gar)} />
          <Field label="Origin" value={shipment.origin} />
          <Field label="Barge" value={shipment.barge} />
          <Field label="Tugboat" value={shipment.tugboat} />
          <Field label="Initial Draft" value={formatDateTime(shipment.initialDraftStart)} />
          <Field label="Final Draft" value={formatDateTime(shipment.finalDraftStart)} />
          <Field label="Commenced Discharge" value={formatDateTime(shipment.commencedDischarge)} />
          <Field label="Completed Discharge" value={formatDateTime(shipment.completedDischarge)} />
          <Field label="Cargo LP" value={shipment.cargoLoadingPortKg ? `${formatMT(shipment.cargoLoadingPortKg)} MT` : '-'} />
          <Field label="Cargo DP" value={shipment.cargoDischargePortKg ? `${formatMT(shipment.cargoDischargePortKg)} MT` : '-'} />
          {cargoVariance.state !== 'unknown' && <div className="cargo-variance-detail">
            <span>Selisih DP terhadap LP</span>
            <div><b>{formatDiffMT(cargoVariance.diffKg)} ({formatPercent(cargoVariance.percentHundredths)})</b>
              {cargoVariance.state === 'outside' && <span className="cargo-variance-badge" title={formatCargoVarianceTooltip(cargoVariance, shipment.cargoVarianceNote)}>Selisih</span>}
            </div>
            {cargoVariance.state === 'outside' && <p className="cargo-variance-detail-warning">
              Selisih Cargo DP terhadap LP di luar batas {formatTolerancePercent()}.
              {shipment.cargoVarianceNote?.trim() && <><br />Keterangan: {shipment.cargoVarianceNote.trim()}</>}
            </p>}
          </div>}
          <Field label="Remarks" value={shipment.remarks} />
        </div>
      </section>
      <section className="panel">
        <div className="panel-heading">
          <div>
            <h2>Sub Lot</h2>
            <p>{subLotsUnavailable ? 'Data Sub Lot tidak tersedia di workbook.' : `${shipment.subLots.length} Sub Lot · total tonnage`}</p>
          </div>
        </div>
        {subLotsUnavailable ? <p className="muted">Data Sub Lot tidak tersedia.</p> : <SubLotTable lots={shipment.subLots} />}
      </section>
    </div>
    <section className="panel">
      <div className="panel-heading"><div><h2>Dokumen</h2><p>Dokumen tersimpan dapat dibuka oleh Surveyor pemilik dan Admin. PDF terbuka di viewer browser untuk diunduh atau dicetak.</p></div></div>
      <div className="document-list">
        {shipment.documents.map((doc) => <DocumentRow key={doc.id} doc={doc} />)}
        {shipment.documents.length === 0 && <p className="muted">Belum ada dokumen.</p>}
      </div>
      {user.role === 'surveyor' && <div className="upload-actions">
        <select value={uploadType} onChange={(event) => setUploadType(event.target.value as DocumentType)}>
          <option value="BAST_SIGNED">BAST TTD</option>
          <option value="LP_PROVISIONAL">LP Provisional Report</option>
          <option value="DP_PROVISIONAL">DP Provisional Report</option>
          <option value="DOC_INITIAL_FINAL">Dokumentasi Initial dan Final</option>
        </select>
        <label className="button secondary"><Upload size={16} /> Upload file<input type="file" accept=".pdf,.doc,.docx" onChange={(event) => upload(event, uploadType)} hidden /></label>
      </div>}
      {canPrepareBast && <section className="panel bast-preparation-panel">
        <div className="panel-heading"><div><h2>BAST Kosong</h2></div></div>
        <UploadField label="Upload BAST Kosong" type="BAST_BLANK" docs={shipment.documents} onUpload={upload} />
        <button className="button secondary" onClick={() => void sendBastManually()}>Tandai dikirim manual (WA)</button>
      </section>}
      {user.role === 'admin' && ['Verifikasi Admin', 'Perlu Revisi'].includes(shipment.status) && <div className="verification-box">
        <h3>Checklist verifikasi</h3>
        {[
          ['LP Provisional Report', 'LP_PROVISIONAL'],
          ['DP Provisional Report', 'DP_PROVISIONAL'],
          ['Dokumentasi Initial dan Final', 'DOC_INITIAL_FINAL'],
          ['BAST TTD', 'BAST_SIGNED'],
        ].map(([label, type]) => <label className="check-row" key={type}><input type="checkbox" checked={hasDoc(shipment, type as DocumentType)} readOnly /> {label}</label>)}
        <textarea placeholder="Catatan revisi (wajib jika dikembalikan)" value={note} onChange={(event) => setNote(event.target.value)} />
        <div className="modal-actions">
          <button className="button secondary danger-button" onClick={() => void verify(false)}>Kembalikan ke Surveyor</button>
          <button className="button primary" onClick={() => void verify(true)}><Check size={16} /> Lengkap</button>
        </div>
      </div>}
      {user.role === 'admin' && shipment.status === 'Menunggu COA' && <label className="button primary upload-coa"><Upload size={16} /> Upload COA<input type="file" accept=".pdf,.doc,.docx" onChange={uploadCoa} hidden /></label>}
    </section>
    <section className="panel timeline-panel">
      <div className="panel-heading"><div><h2>Activity Timeline</h2><p>Riwayat perubahan shipment</p></div></div>
      {shipment.timeline.slice().reverse().map((item) => <div className="timeline-item" key={item.id}>
        <div className="timeline-line"><span /></div>
        <div><b>{item.action}</b><p>{item.actor} · {formatDateTime(item.at)}</p></div>
      </div>)}
    </section>
  </>;
}
export function SubLotTable({ lots }: { lots: SubLot[] }) {
  const total = sumMT(lots.map((lot) => lot.tonnageKg));
  return <div className="table-wrap"><table>
    <thead><tr><th>Sub Lot</th><th>Tonnage (MT)</th><th>Increments</th><th>Diambil</th>{SHOW_ACTUAL_SAMPLE && <th>Actual Sample (MT)</th>}</tr></thead>
    <tbody>{lots.map((lot, index) => <tr key={lot.id}>
      <td>{index + 1}</td><td>{formatMT(lot.tonnageKg)}</td><td>{lot.incrementCount}</td><td>{lot.incrementTaken}</td>
      {SHOW_ACTUAL_SAMPLE && <td>{formatMT(lot.actualSampleKg)}</td>}
    </tr>)}</tbody>
    <tfoot><tr><th>Total</th><th>{formatMT(total)}</th><th colSpan={SHOW_ACTUAL_SAMPLE ? 3 : 2} /></tr></tfoot>
  </table></div>;
}
export function DocumentRow({ doc }: { doc: Document }) {
  const labels: Record<DocumentType, string> = {
    LP_PROVISIONAL: 'LP Provisional Report',
    DP_PROVISIONAL: 'DP Provisional Report',
    DOC_INITIAL_FINAL: 'Dokumentasi Initial dan Final',
    BAST_BLANK: 'BAST Kosong',
    BAST_SIGNED: 'BAST TTD',
    COA: 'COA',
  };
  const metadata = [
    doc.size === undefined ? '' : `${(doc.size / 1024).toFixed(0)} KB`,
    doc.version ? `v${doc.version}` : '',
    doc.uploadedAt ? formatDate(doc.uploadedAt) : '',
  ].filter(Boolean);

  return <div className="document-row">
    {doc.driveUrl
      ? <a className="file-icon" href={doc.driveUrl} target="_blank" rel="noopener noreferrer" aria-label={`Buka dokumen ${doc.fileName}`}><FileText size={18} /></a>
      : <div className="file-icon"><FileText size={18} /></div>}
    <div>
      <b>{labels[doc.type]}</b>
      <span>{doc.driveUrl ? <a href={doc.driveUrl} target="_blank" rel="noopener noreferrer">{doc.fileName}</a> : doc.fileName}{metadata.length > 0 ? ` · ${metadata.join(' · ')}` : ''}</span>
    </div>
    {!doc.driveUrl && <DocumentAccessButton document={doc} />}
  </div>;
}
