import { Check } from 'lucide-react';
import { getDocumentsByType } from '@/lib/documents';
import { DocumentAccessButton } from '@/components/DocumentAccessButton';
import type { DocumentType, Shipment } from '@/types';

export function DocumentCell({ shipment, type }: { shipment: Shipment; type: DocumentType }) {
  const documents = getDocumentsByType(shipment, type);
  const latest = documents[0];
  if (!latest) return <>-</>;

  const indicator = <><Check size={16} className="green-text" aria-hidden="true" />{documents.length > 1 && <span> (+{documents.length - 1})</span>}</>;
  if (latest.storagePath) return <DocumentAccessButton document={latest} compact>{indicator}</DocumentAccessButton>;
  const label = latest.driveUrl ? `Buka dokumen ${latest.fileName}` : `Dokumen ${latest.fileName}; isi file belum tersimpan`;
  return latest.driveUrl
    ? <a href={latest.driveUrl} target="_blank" rel="noopener noreferrer" title={latest.fileName} aria-label={label}>{indicator}</a>
    : <span title={latest.fileName} aria-label={label}>{indicator}</span>;
}
