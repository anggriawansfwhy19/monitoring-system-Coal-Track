// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';

const storageMocks = vi.hoisted(() => ({
  deleteObject: vi.fn(),
  getDownloadURL: vi.fn(),
  ref: vi.fn((_storage: unknown, path: string) => ({ path })),
  storage: {},
  uploadBytes: vi.fn(),
}));

vi.mock('@/services/firebase', () => ({ storage: storageMocks.storage }));
vi.mock('firebase/storage', () => ({
  deleteObject: storageMocks.deleteObject,
  getDownloadURL: storageMocks.getDownloadURL,
  ref: storageMocks.ref,
  uploadBytes: storageMocks.uploadBytes,
}));

import {
  getShipmentDocumentDownloadUrl,
  uploadPendingShipmentDocuments,
  uploadShipmentDocument,
} from './documentStorage';

describe('shipment document storage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    storageMocks.uploadBytes.mockResolvedValue({});
    storageMocks.getDownloadURL.mockResolvedValue('https://storage.example/file');
  });

  it('stores the file bytes with a private shipment path and the correct PDF viewer metadata', async () => {
    const file = new File(['pdf bytes'], 'report.pdf', { type: 'application/pdf' });

    await expect(uploadShipmentDocument(file, 'owner-1', 'shipment-1', 'doc-1'))
      .resolves.toBe('shipments/owner-1/shipment-1/doc-1');
    expect(storageMocks.uploadBytes).toHaveBeenCalledWith(
      { path: 'shipments/owner-1/shipment-1/doc-1' },
      file,
      expect.objectContaining({
        contentType: 'application/pdf',
        contentDisposition: 'inline; filename="report.pdf"',
        customMetadata: {
          ownerUid: 'owner-1',
          shipmentId: 'shipment-1',
          documentId: 'doc-1',
          originalFileName: 'report.pdf',
        },
      }),
    );
  });

  it('adds Storage paths to only the newly selected shipment documents', async () => {
    const file = new File(['doc bytes'], 'report.docx', { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
    const result = await uploadPendingShipmentDocuments([
      { id: 'new-doc', type: 'COA', fileName: file.name, extension: 'docx' },
      { id: 'old-doc', type: 'BAST_SIGNED', fileName: 'old.pdf', extension: 'pdf' },
    ], new Map([['new-doc', file]]), 'owner-1', 'shipment-1');

    expect(result.documents[0].storagePath).toBe('shipments/owner-1/shipment-1/new-doc');
    expect(result.documents[1].storagePath).toBeUndefined();
    expect(result.uploadedPaths).toEqual(['shipments/owner-1/shipment-1/new-doc']);
    expect(storageMocks.uploadBytes).toHaveBeenCalledWith(
      expect.objectContaining({ path: 'shipments/owner-1/shipment-1/new-doc' }),
      file,
      expect.objectContaining({ contentDisposition: 'attachment; filename="report.docx"' }),
    );
  });

  it('validates stored paths before returning download URLs', async () => {
    await expect(getShipmentDocumentDownloadUrl('shipments/owner-1/shipment-1/doc-1'))
      .resolves.toBe('https://storage.example/file');
    await expect(getShipmentDocumentDownloadUrl('unrelated/private/file')).rejects.toThrow('Lokasi dokumen tidak valid.');
    expect(storageMocks.getDownloadURL).toHaveBeenCalledOnce();
  });

  it('rejects invalid files before uploading bytes', async () => {
    await expect(uploadShipmentDocument(
      new File(['bad'], 'report.exe', { type: 'application/octet-stream' }),
      'owner-1',
      'shipment-1',
      'doc-1',
    )).rejects.toThrow('Format file harus PDF, DOC, atau DOCX.');
    expect(storageMocks.uploadBytes).not.toHaveBeenCalled();
  });
});
