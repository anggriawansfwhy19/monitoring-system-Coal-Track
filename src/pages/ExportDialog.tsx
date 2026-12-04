import { useState } from 'react';
import { Download, X } from 'lucide-react';
import { exportCsv, exportExcel } from '@/services/export';
import type { Shipment } from '@/types';

export function ExportDialog({ shipments, filtersText, onClose, notify }: {
  shipments: Shipment[];
  filtersText: string;
  onClose: () => void;
  notify: (message: string) => void;
}) {
  const [text, setText] = useState(false);
  const [includeDashboard, setIncludeDashboard] = useState(true);
  const [generating, setGenerating] = useState(false);

  const downloadExcel = async (): Promise<void> => {
    setGenerating(true);
    try {
      const chartImagesFailed = await exportExcel(shipments, { cargoAsText: text, includeDashboard, filtersText });
      notify('File Excel berhasil dibuat.');
      if (chartImagesFailed) notify('Peringatan: gambar grafik tidak dapat dibuat. Gunakan tombol Unduh PNG di Dashboard.');
      onClose();
    } catch (error) {
      notify(error instanceof Error ? `Export Excel gagal: ${error.message}` : 'Export Excel gagal.');
    } finally {
      setGenerating(false);
    }
  };

  const downloadCsv = (): void => {
    try {
      exportCsv(shipments);
      notify('File CSV berhasil dibuat.');
      onClose();
    } catch (error) {
      notify(error instanceof Error ? `Export CSV gagal: ${error.message}` : 'Export CSV gagal.');
    }
  };

  return <div className="modal-backdrop"><div className="modal">
    <div className="modal-heading"><div><h2>Export Master Tracking</h2><p>{shipments.length} shipment mengikuti filter aktif.</p></div><button onClick={onClose} disabled={generating} aria-label="Tutup"><X size={19} /></button></div>
    <label className="check-row"><input type="checkbox" checked={text} onChange={(event) => setText(event.target.checked)} disabled={generating} /> Tulis Cargo sebagai teks (untuk komputer dengan pengaturan regional Indonesia)</label>
    <label className="check-row"><input type="checkbox" checked={includeDashboard} onChange={(event) => setIncludeDashboard(event.target.checked)} disabled={generating} /> Sertakan sheet Dashboard</label>
    <p className="export-note">Kolom tanggal disertakan sebagai teks dan tanggal Excel untuk sorting. Untuk Cargo, gunakan export Excel.</p>
    <div className="modal-actions">
      <button className="button secondary" onClick={downloadCsv} disabled={generating}>Export CSV</button>
      <button className="button primary" onClick={() => { void downloadExcel(); }} disabled={generating}>
        <Download size={16} /> {generating ? 'Menyiapkan file...' : 'Export Excel'}
      </button>
    </div>
  </div></div>;
}
