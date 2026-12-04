import type { ChangeEvent } from 'react';
import { Upload } from 'lucide-react';
import { FILE_STORAGE_ENABLED } from '@/config/app';
import type { Document, DocumentType } from '@/types';

export function UploadField({ label, type, docs, onUpload }: { label: string; type: DocumentType; docs: Document[]; onUpload: (event: ChangeEvent<HTMLInputElement>, type: DocumentType) => void }) {
  const doc = docs
    .filter((item) => item.type === type)
    .reduce<Document | undefined>((latest, item) => !latest || (item.version ?? 0) > (latest.version ?? 0) ? item : latest, undefined);
  return <div className="upload-field"><div><b>{label}</b><p>{doc ? `${doc.fileName} · ${FILE_STORAGE_ENABLED ? 'siap diunggah' : 'isi file belum tersimpan'}` : 'Belum ada file dipilih'}</p></div><label className="button secondary small"><Upload size={15} /> {doc ? 'Ganti file' : 'Pilih file'}<input type="file" accept=".pdf,.doc,.docx" hidden onChange={(event) => onUpload(event, type)} /></label></div>;
}
