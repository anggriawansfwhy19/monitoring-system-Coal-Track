import { describe, expect, it } from 'vitest';
import { MAX_FILE_SIZE } from '@/config/app';
import { getDocumentFileError } from './documentFile';

describe('document file validation', () => {
  it('accepts supported extensions regardless of casing at the size limit', () => {
    expect(getDocumentFileError({ name: 'document.DOCX', size: MAX_FILE_SIZE })).toBeNull();
  });

  it('rejects unsupported extensions and files above the size limit', () => {
    expect(getDocumentFileError({ name: 'document.exe', size: 12 })).toBe('Format file harus PDF, DOC, atau DOCX.');
    expect(getDocumentFileError({ name: 'document.pdf', size: MAX_FILE_SIZE + 1 })).toBe('Ukuran file maksimal 10 MB.');
  });

  it('rejects empty documents', () => {
    expect(getDocumentFileError({ name: 'empty.pdf', size: 0 })).toBe('File tidak boleh kosong.');
  });
});
