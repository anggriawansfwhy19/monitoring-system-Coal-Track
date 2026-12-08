import { MAX_FILE_SIZE } from '@/config/app';

const SUPPORTED_EXTENSIONS = new Set(['pdf', 'doc', 'docx']);

export function getDocumentFileError(file: Pick<File, 'name' | 'size'>): string | null {
  if (file.size === 0) return 'File tidak boleh kosong.';
  if (file.size > MAX_FILE_SIZE) return 'Ukuran file maksimal 10 MB.';
  const extension = file.name.split('.').pop()?.toLowerCase();
  if (!extension || !SUPPORTED_EXTENSIONS.has(extension)) return 'Format file harus PDF, DOC, atau DOCX.';
  return null;
}
