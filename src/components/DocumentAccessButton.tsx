import { useState, type ReactNode } from 'react';
import { Download } from 'lucide-react';
import type { Document } from '@/types';
import { getShipmentDocumentBlob } from '@/services/documentStorage';
import './DocumentAccessButton.css';

export function DocumentAccessButton({ document, children, compact = false }: {
  document: Document;
  children?: ReactNode;
  compact?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const isPdf = document.extension.toLowerCase() === 'pdf';

  const openDocument = (): void => {
    if (!document.storagePath) return;
    const viewer = window.open('about:blank', '_blank');
    if (!viewer) {
      setError('Izinkan pop-up browser untuk membuka dokumen.');
      return;
    }

    viewer.opener = null;
    viewer.document.title = 'Menyiapkan dokumen';
    setBusy(true);
    setError('');
    void getShipmentDocumentBlob(document.storagePath)
      .then((blob) => {
        const url = URL.createObjectURL(blob);
        viewer.addEventListener('pagehide', () => URL.revokeObjectURL(url), { once: true });
        viewer.location.replace(url);
      })
      .catch((reason: unknown) => {
        viewer.close();
        setError(reason instanceof Error ? reason.message : 'Dokumen tidak dapat dibuka.');
      })
      .finally(() => setBusy(false));
  };

  return <span className={`document-access${compact ? ' compact' : ''}`}>
    <button
      type="button"
      className="document-access-button"
      disabled={!document.storagePath || busy}
      title={document.storagePath
        ? isPdf ? 'Buka PDF; unduh atau cetak dari toolbar viewer' : 'Unduh dokumen'
        : 'File fisik belum tersimpan'}
      aria-label={document.storagePath
        ? isPdf ? `Buka ${document.fileName}; unduh atau cetak PDF` : `Unduh ${document.fileName}`
        : `File ${document.fileName} belum tersimpan`}
      onClick={openDocument}
    >
      {children ?? (busy ? 'Menyiapkan...' : <Download size={16} />)}
    </button>
    {error && <span className="document-access-error" role="alert">{error}</span>}
  </span>;
}
