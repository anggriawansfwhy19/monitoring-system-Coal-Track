import { deleteObject, getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { storage } from '@/services/firebase';
import { getDocumentFileError } from '@/lib/documentFile';
import type { Document } from '@/types';

const CONTENT_TYPES: Record<string, string> = {
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
};

function requireStorage() {
  if (!storage) throw new Error('Firebase Storage belum dikonfigurasi.');
  return storage;
}

function documentPath(ownerUid: string, shipmentId: string, documentId: string): string {
  if (!ownerUid || !shipmentId || !documentId) throw new Error('Identitas pemilik, shipment, atau dokumen tidak tersedia.');
  return `shipments/${ownerUid}/${shipmentId}/${documentId}`;
}

export async function uploadShipmentDocument(file: File, ownerUid: string, shipmentId: string, documentId: string): Promise<string> {
  const fileError = getDocumentFileError(file);
  if (fileError) throw new Error(fileError);

  const extension = file.name.split('.').pop()?.toLowerCase() ?? '';
  const contentType = CONTENT_TYPES[extension];
  if (!contentType) throw new Error('Format file harus PDF, DOC, atau DOCX.');

  const path = documentPath(ownerUid, shipmentId, documentId);
  const fileName = file.name.replace(/["\\\r\n]/g, '_');
  await uploadBytes(ref(requireStorage(), path), file, {
    contentType,
    contentDisposition: `${extension === 'pdf' ? 'inline' : 'attachment'}; filename="${fileName}"`,
    customMetadata: { ownerUid, shipmentId, documentId, originalFileName: file.name },
  });
  return path;
}

export async function uploadPendingShipmentDocuments(
  documents: Document[],
  files: ReadonlyMap<string, File>,
  ownerUid: string,
  shipmentId: string,
): Promise<{ documents: Document[]; uploadedPaths: string[] }> {
  const uploadedPaths: string[] = [];
  try {
    const updatedDocuments: Document[] = [];
    for (const document of documents) {
      const file = files.get(document.id);
      if (!file) {
        updatedDocuments.push(document);
        continue;
      }
      const storagePath = await uploadShipmentDocument(file, ownerUid, shipmentId, document.id);
      uploadedPaths.push(storagePath);
      updatedDocuments.push({ ...document, storagePath });
    }
    return { documents: updatedDocuments, uploadedPaths };
  } catch (reason) {
    try {
      await deleteUploadedShipmentDocuments(uploadedPaths);
    } catch (cleanupError) {
      const message = reason instanceof Error ? reason.message : 'Dokumen tidak dapat diunggah.';
      const cleanupMessage = cleanupError instanceof Error ? cleanupError.message : 'File sementara tidak dapat dibersihkan.';
      throw new Error(`${message} ${cleanupMessage}`);
    }
    throw reason;
  }
}

export async function deleteUploadedShipmentDocuments(storagePaths: string[]): Promise<void> {
  const failures: string[] = [];
  for (const storagePath of storagePaths) {
    try {
      await deleteShipmentDocument(storagePath);
    } catch (reason) {
      failures.push(reason instanceof Error ? reason.message : `Gagal menghapus ${storagePath}.`);
    }
  }
  if (failures.length) throw new Error(`Pembersihan file gagal: ${failures.join('; ')}`);
}

export async function getShipmentDocumentDownloadUrl(storagePath: string): Promise<string> {
  if (!storagePath.startsWith('shipments/') || storagePath.split('/').length !== 4) throw new Error('Lokasi dokumen tidak valid.');
  return getDownloadURL(ref(requireStorage(), storagePath));
}

export async function deleteShipmentDocument(storagePath: string): Promise<void> {
  if (!storagePath.startsWith('shipments/') || storagePath.split('/').length !== 4) throw new Error('Lokasi dokumen tidak valid.');
  await deleteObject(ref(requireStorage(), storagePath));
}
