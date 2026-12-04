import { useEffect, useMemo, useState } from 'react';
import { Archive, Download, Filter, MoreHorizontal, RotateCcw, Search, Trash2 } from 'lucide-react';
import { ALLOW_PERMANENT_DELETE, SHOW_REMARKS_COLUMN, SHOW_TIME_IN_TABLES } from '@/config/app';
import { ORIGINS } from '@/config/origins';
import { STATUSES } from '@/config/status';
import { formatCargoVarianceTooltip, getCargoVariance } from '@/lib/cargoVariance';
import { formatDate } from '@/lib/date';
import { buildChartFiltersText } from '@/lib/chartImage';
import { matchesMasterTrackingFilters } from '@/lib/masterTrackingFilters';
import { formatMT } from '@/lib/mt';
import { repository } from '@/services/repository';
import type { Shipment, User } from '@/types';
import { DateValue } from '@/components/DateValue';
import { DateTimeField } from '@/components/DateTimeField';
import { DocumentCell } from '@/components/DocumentCell';
import { PageIntro } from '@/components/PageIntro';
import { StatusBadge } from '@/components/StatusBadge';
import { ExportDialog } from '@/pages/ExportDialog';

const MASTER_TRACKING_DOCUMENT_COLUMNS = [
  { label: 'LP', title: 'LP Provisional Report', type: 'LP_PROVISIONAL' },
  { label: 'DP', title: 'DP Provisional Report', type: 'DP_PROVISIONAL' },
  { label: 'COA', title: undefined, type: 'COA' },
  { label: 'BAST TTD', title: undefined, type: 'BAST_SIGNED' },
] as const;

const ROW_INTERACTIVE_TARGETS = 'a, button, input, select, textarea, [role="button"], [role="checkbox"], [contenteditable="true"]';

function isInteractiveTarget(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest(ROW_INTERACTIVE_TARGETS) !== null;
}

export function MasterTracking({ shipments, user, notify, onOpen, onEdit, onChanged }: {
  shipments: Shipment[];
  user: User;
  notify: (message: string) => void;
  onOpen: (id: string) => void;
  onEdit: (id: string) => void;
  onChanged: () => void;
}) {
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('Semua status');
  const [origin, setOrigin] = useState('Semua origin');
  const [page, setPage] = useState(1);
  const [exportOpen, setExportOpen] = useState(false);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [outsideCargoVarianceOnly, setOutsideCargoVarianceOnly] = useState(false);
  const [showDateFilter, setShowDateFilter] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const [archivedShipments, setArchivedShipments] = useState(() => repository.listArchived());
  const [openActionId, setOpenActionId] = useState<string | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<Shipment | null>(null);
  const [archiveReason, setArchiveReason] = useState('');
  const [removeTarget, setRemoveTarget] = useState<Shipment | null>(null);
  const [fileNumberConfirmation, setFileNumberConfirmation] = useState('');
  const [dialogError, setDialogError] = useState('');
  const pageSize = 12;
  const isAdmin = user.role === 'admin';
  const activeColumnCount = 10 + MASTER_TRACKING_DOCUMENT_COLUMNS.length +
    (SHOW_REMARKS_COLUMN ? 1 : 0) + (isAdmin ? 1 : 0);

  useEffect(() => {
    setArchivedShipments(repository.listArchived());
  }, [shipments, showArchived]);

  const filteredActive = useMemo(() => shipments.filter((shipment) => matchesMasterTrackingFilters(shipment, query, status, origin, dateFrom, dateTo, outsideCargoVarianceOnly)), [shipments, query, status, origin, dateFrom, dateTo, outsideCargoVarianceOnly]);
  const filteredArchived = useMemo(() => archivedShipments.filter((shipment) => matchesMasterTrackingFilters(shipment, query, status, origin, dateFrom, dateTo, outsideCargoVarianceOnly)), [archivedShipments, query, status, origin, dateFrom, dateTo, outsideCargoVarianceOnly]);
  const filtered = showArchived ? filteredArchived : filteredActive;
  const exportShipments = showArchived ? [...filteredActive, ...filteredArchived] : filteredActive;
  const exportFiltersText = [
    buildChartFiltersText({ month: 'Semua bulan', status, origin }),
    ...(query ? [`Pencarian: ${query}`] : []),
    ...(dateFrom || dateTo ? [`Tanggal: ${dateFrom || 'awal'} - ${dateTo || 'akhir'}`] : []),
  ].join(' | ');
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const shown = filtered.slice((page - 1) * pageSize, page * pageSize);

  const archive = async (): Promise<void> => {
    if (!archiveTarget) return;
    if (archiveReason.trim().length < 3) {
      setDialogError('Alasan minimal 3 karakter.');
      return;
    }
    try {
      await repository.archive(archiveTarget.id, user, archiveReason);
      setArchiveTarget(null);
      setArchiveReason('');
      setDialogError('');
      setPage(1);
      setArchivedShipments(repository.listArchived());
      onChanged();
      notify('Shipment berhasil diarsipkan.');
    } catch (error) {
      setDialogError(error instanceof Error ? error.message : 'Shipment tidak dapat diarsipkan.');
    }
  };

  const restore = async (shipment: Shipment): Promise<void> => {
    try {
      await repository.restore(shipment.id, user);
      setPage(1);
      setArchivedShipments(repository.listArchived());
      onChanged();
      notify('Shipment berhasil dipulihkan.');
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Shipment tidak dapat dipulihkan.');
    }
  };

  const removePermanently = async (): Promise<void> => {
    if (!removeTarget || !showArchived) return;
    if (fileNumberConfirmation !== removeTarget.fileNumber) {
      setDialogError('File No tidak cocok.');
      return;
    }
    try {
      await repository.remove(removeTarget.id, user);
      setArchivedShipments(repository.listArchived());
      setRemoveTarget(null);
      setFileNumberConfirmation('');
      setDialogError('');
      setPage(1);
      onChanged();
      notify('Shipment dihapus permanen.');
    } catch (error) {
      setDialogError(error instanceof Error ? error.message : 'Shipment tidak dapat dihapus.');
    }
  };

  return <>
    <PageIntro
      title={showArchived ? 'Arsip Shipment' : 'Master Shipment Tracking'}
      description={showArchived ? 'Shipment yang diarsipkan dapat dipulihkan dari halaman ini.' : 'Data terpusat seluruh shipment untuk monitoring dan pelaporan.'}
      action={<button className="button primary" onClick={() => setExportOpen(true)}><Download size={17} /> Export</button>}
    />
    <section className="panel table-panel">
      <div className="table-toolbar">
        <div className="search-box"><Search size={17} /><input value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); }} placeholder="Cari file no atau barge" /></div>
        <div className="filter-row">
          <select value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }}><option>Semua status</option>{STATUSES.map((item) => <option key={item}>{item}</option>)}</select>
          <select value={origin} onChange={(event) => { setOrigin(event.target.value); setPage(1); }}><option>Semua origin</option>{ORIGINS.map((item) => <option key={item}>{item}</option>)}</select>
          <button className="button secondary small" onClick={() => setShowDateFilter((value) => !value)}><Filter size={16} /> Filter Tanggal</button>
          <label className="check-row variance-filter"><input type="checkbox" checked={outsideCargoVarianceOnly} onChange={(event) => { setOutsideCargoVarianceOnly(event.target.checked); setPage(1); }} /> Selisih cargo di luar batas</label>
          {isAdmin && <label className="check-row archive-toggle"><input type="checkbox" checked={showArchived} onChange={(event) => { setShowArchived(event.target.checked); setPage(1); }} /> Tampilkan arsip</label>}
        </div>
      </div>
      {showDateFilter && <div className="date-filter-row"><DateTimeField label="Dari tanggal" value={dateFrom} onChange={setDateFrom} withTime={false} /><DateTimeField label="Sampai tanggal" value={dateTo} onChange={setDateTo} withTime={false} />{(dateFrom || dateTo) && <button className="button secondary small" onClick={() => { setDateFrom(''); setDateTo(''); }}>Hapus filter tanggal</button>}</div>}
      <div className="table-wrap">
        <table className="master-table">
          {showArchived ? <>
            <thead><tr><th>File No</th><th>Barge</th><th>Tugboat</th><th>Origin</th><th>Tanggal Arsip</th><th>Diarsipkan oleh</th><th>Alasan</th><th>Status</th><th>Aksi</th></tr></thead>
            <tbody>{shown.map((shipment) => <tr key={shipment.id}>
              <td className="link-cell">{shipment.fileNumber || '-'}</td><td>{shipment.barge}</td><td>{shipment.tugboat || '-'}</td><td>{shipment.origin}</td>
              <td>{formatDate(shipment.archivedAt)}</td><td>{shipment.archivedBy || '-'}</td><td>{shipment.archiveReason || '-'}</td><td><StatusBadge status={shipment.status} /></td>
              <td><div className="archive-actions"><button className="button secondary small" onClick={() => void restore(shipment)}><RotateCcw size={14} /> Pulihkan</button>{isAdmin && ALLOW_PERMANENT_DELETE && <button className="icon-button danger-icon" aria-label="Hapus permanen" onClick={() => { setRemoveTarget(shipment); setFileNumberConfirmation(''); setDialogError(''); }}><Trash2 size={16} /></button>}</div></td>
            </tr>)}
              {shown.length === 0 && <tr><td colSpan={9} className="empty-table">Tidak ada shipment di arsip.</td></tr>}
            </tbody>
          </> : <>
            <thead><tr><th>File No</th><th>Barge</th><th>Tugboat</th><th>Origin</th><th className="date-col">Initial</th><th className="date-col">Commenced</th><th className="date-col">Completed</th><th className="date-col">Final</th><th>Cargo (MT)</th>{SHOW_REMARKS_COLUMN && <th>Remarks</th>}{MASTER_TRACKING_DOCUMENT_COLUMNS.map(({ label, title, type }) => <th key={type} title={title}>{label}</th>)}<th>Status</th>{isAdmin && <th>Aksi</th>}</tr></thead>
            <tbody>{shown.map((shipment) => <tr
              key={shipment.id}
              className="master-row-clickable"
              tabIndex={0}
              aria-label={`Buka detail shipment ${shipment.fileNumber || shipment.barge}`}
              onClick={(event) => {
                if (isInteractiveTarget(event.target) || window.getSelection()?.toString()) return;
                onOpen(shipment.id);
              }}
              onKeyDown={(event) => {
                if (isInteractiveTarget(event.target) || (event.key !== 'Enter' && event.key !== ' ')) return;
                event.preventDefault();
                onOpen(shipment.id);
              }}
            >
              <td className={shipment.fileNumber ? 'link-cell' : ''}>{shipment.fileNumber || <span className="muted">(belum ada)</span>}</td><td>{shipment.barge}</td><td>{shipment.tugboat || '-'}</td><td>{shipment.origin}</td>
              <td className="date-cell"><DateValue value={shipment.initialDraftStart} showTime={SHOW_TIME_IN_TABLES} /></td>
              <td className="date-cell"><DateValue value={shipment.commencedDischarge} showTime={SHOW_TIME_IN_TABLES} /></td>
              <td className="date-cell"><DateValue value={shipment.completedDischarge} showTime={SHOW_TIME_IN_TABLES} /></td>
              <td className="date-cell"><DateValue value={shipment.finalDraftStart} showTime={SHOW_TIME_IN_TABLES} /></td>
              <td className="number-cell">
                {shipment.cargoDischargePortKg ? formatMT(shipment.cargoDischargePortKg) : '-'}
                {(() => {
                  const variance = getCargoVariance(shipment.cargoLoadingPortKg, shipment.cargoDischargePortKg);
                  return variance.state === 'outside' && <span className="cargo-variance-badge" title={formatCargoVarianceTooltip(variance, shipment.cargoVarianceNote)}>Selisih</span>;
                })()}
              </td>{SHOW_REMARKS_COLUMN && <td>{shipment.remarks || '-'}</td>}
              {MASTER_TRACKING_DOCUMENT_COLUMNS.map(({ type }) => <td key={type}><DocumentCell shipment={shipment} type={type} /></td>)}<td><StatusBadge status={shipment.status} /></td>
              {isAdmin && <td><div className="row-action-wrap"><button type="button" className="icon-button" aria-label={`Aksi shipment ${shipment.fileNumber || 'tanpa File No'}`} onClick={() => setOpenActionId((current) => current === shipment.id ? null : shipment.id)}><MoreHorizontal size={18} /></button>{openActionId === shipment.id && <div className="row-action-menu"><button onClick={() => { setOpenActionId(null); onEdit(shipment.id); }}><span>Edit</span></button><button onClick={() => { setOpenActionId(null); setArchiveTarget(shipment); setArchiveReason(''); setDialogError(''); }}><Archive size={14} /><span>Hapus</span></button></div>}</div></td>}
            </tr>)}
              {shown.length === 0 && <tr><td colSpan={activeColumnCount} className="empty-table">Tidak ada shipment sesuai filter.</td></tr>}
            </tbody>
          </>}
        </table>
      </div>
      <div className="pagination"><span>Menampilkan {shown.length} dari {filtered.length} shipment</span><div><button disabled={page === 1} onClick={() => setPage((value) => value - 1)}>Sebelumnya</button><b>{page} / {pageCount}</b><button disabled={page === pageCount} onClick={() => setPage((value) => value + 1)}>Berikutnya</button></div></div>
    </section>
    {exportOpen && <ExportDialog shipments={exportShipments} filtersText={exportFiltersText} onClose={() => setExportOpen(false)} notify={notify} />}
    {archiveTarget && <div className="modal-backdrop"><div className="modal archive-modal">
      <div className="modal-heading"><div><h2>Arsipkan Shipment</h2><p>Shipment #{archiveTarget.fileNumber}</p></div><button onClick={() => setArchiveTarget(null)} aria-label="Tutup">×</button></div>
      <p className="archive-warning">Shipment akan diarsipkan: hilang dari tabel, antrean tindakan, dashboard, dan export. Bisa dipulihkan dari Master Shipment Tracking &gt; Arsip.</p>
      <label className="input-label">Alasan *<textarea value={archiveReason} onChange={(event) => setArchiveReason(event.target.value)} placeholder="Masukkan alasan (minimal 3 karakter)" /></label>
      {dialogError && <p className="form-error">{dialogError}</p>}
      <div className="modal-actions"><button className="button secondary" onClick={() => setArchiveTarget(null)}>Batal</button><button className="button danger-button" disabled={archiveReason.trim().length < 3} onClick={() => void archive()}>Arsipkan</button></div>
    </div></div>}
    {removeTarget && showArchived && <div className="modal-backdrop"><div className="modal">
      <div className="modal-heading"><div><h2>Hapus permanen</h2><p>Tindakan ini tidak dapat dibatalkan.</p></div><button onClick={() => setRemoveTarget(null)} aria-label="Tutup">×</button></div>
      <label className="input-label">Ketik File No {removeTarget.fileNumber} untuk mengonfirmasi<input value={fileNumberConfirmation} onChange={(event) => setFileNumberConfirmation(event.target.value)} /></label>
      {dialogError && <p className="form-error">{dialogError}</p>}
      <div className="modal-actions"><button className="button secondary" onClick={() => setRemoveTarget(null)}>Batal</button><button className="button danger-button" onClick={() => void removePermanently()}>Hapus permanen</button></div>
    </div></div>}
  </>;
}
