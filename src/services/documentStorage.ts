import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { db } from '@/services/firebase';
import { getDocumentFileError } from '@/lib/documentFile';
import type { Document } from '@/types';

const FILES_COLLECTION = 'shipmentFiles';
const FILE_PATH_PREFIX = 'firestore-files/';
const CHUNK_COLLECTION = 'chunks';
const CHUNK_SIZE = 512 * 1024;
const MAX_CHUNKS = 20;
const MAX_ENCODED_CHUNK_SIZE = 699052;
const CONTENT_TYPES: Record<string, string> = {
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
};

function requireFirestore() {
  if (!db) throw new Error('Firestore belum dikonfigurasi.');
  return db;
}

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  }
  return btoa(binary);
}

function fromBase64(encoded: string): Uint8Array {
  const binary = atob(encoded);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

function fileIdFromPath(storagePath: string): string {
  if (storagePath.startsWith('shipments/')) {
    throw new Error('Dokumen ini memakai Firebase Storage lama. Pilih ulang dan unggah file agar tersimpan di Firestore.');
  }
  if (!storagePath.startsWith(FILE_PATH_PREFIX)) throw new Error('Lokasi dokumen tidak valid.');
  const fileId = storagePath.slice(FILE_PATH_PREFIX.length);
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(fileId)) throw new Error('Lokasi dokumen tidak valid.');
  return fileId;
}

function filePath(fileId: string): string {
  return `${FILE_PATH_PREFIX}${fileId}`;
}

export async function uploadShipmentDocument(file: File, ownerUid: string, shipmentId: string, documentId: string): Promise<string> {
  const fileError = getDocumentFileError(file);
  if (fileError) throw new Error(fileError);
  if (!ownerUid || !shipmentId || !documentId) throw new Error('Identitas pemilik, shipment, atau dokumen tidak tersedia.');

  const extension = file.name.split('.').pop()?.toLowerCase() ?? '';
  const contentType = CONTENT_TYPES[extension];
  if (!contentType) throw new Error('Format file harus PDF, DOC, atau DOCX.');

  const firestore = requireFirestore();
  const fileRef = doc(collection(firestore, FILES_COLLECTION));
  const storagePath = filePath(fileRef.id);
  const chunkCount = Math.ceil(file.size / CHUNK_SIZE);
  if (chunkCount < 1 || chunkCount > MAX_CHUNKS) throw new Error('Ukuran file melebihi batas penyimpanan.');

  await setDoc(fileRef, {
    ownerUid,
    shipmentId,
    documentId,
    fileName: file.name,
    contentType,
    size: file.size,
    chunkCount,
    state: 'uploading',
    createdAt: new Date().toISOString(),
  });

  try {
    for (let index = 0; index < chunkCount; index += 1) {
      const start = index * CHUNK_SIZE;
      const bytes = new Uint8Array(await file.slice(start, start + CHUNK_SIZE).arrayBuffer());
      const payload = toBase64(bytes);
      if (payload.length > MAX_ENCODED_CHUNK_SIZE) throw new Error('Potongan dokumen melebihi batas penyimpanan.');
      await setDoc(doc(fileRef, CHUNK_COLLECTION, `chunk-${String(index).padStart(2, '0')}`), {
        index,
        payload,
      });
    }
    await updateDoc(fileRef, { state: 'ready' });
  } catch (reason) {
    try {
      await deleteShipmentDocument(storagePath);
    } catch (cleanupError) {
      const uploadMessage = reason instanceof Error ? reason.message : 'Dokumen tidak dapat diunggah.';
      const cleanupMessage = cleanupError instanceof Error ? cleanupError.message : 'File sementara tidak dapat dibersihkan.';
      throw new Error(`${uploadMessage} ${cleanupMessage}`);
    }
    throw reason;
  }
  return storagePath;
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

export async function getShipmentDocumentBlob(storagePath: string): Promise<Blob> {
  const firestore = requireFirestore();
  const fileRef = doc(firestore, FILES_COLLECTION, fileIdFromPath(storagePath));
  const fileSnapshot = await getDoc(fileRef);
  if (!fileSnapshot.exists()) throw new Error('Dokumen tidak ditemukan di Firestore.');

  const file = fileSnapshot.data();
  if (
    file.state !== 'ready'
    || typeof file.contentType !== 'string'
    || !Object.values(CONTENT_TYPES).includes(file.contentType)
    || !Number.isInteger(file.chunkCount)
    || file.chunkCount < 1
    || file.chunkCount > MAX_CHUNKS
    || !Number.isInteger(file.size)
    || file.size < 1
  ) {
    throw new Error('Data dokumen tidak lengkap atau belum siap diunduh.');
  }

  const chunks: Array<Uint8Array | undefined> = Array.from({ length: file.chunkCount });
  for (let index = 0; index < file.chunkCount; index += 1) {
    const chunkSnapshot = await getDoc(doc(fileRef, CHUNK_COLLECTION, `chunk-${String(index).padStart(2, '0')}`));
    if (!chunkSnapshot.exists()) throw new Error('Dokumen tersimpan tidak lengkap. Unggah ulang dokumen.');
    const chunk = chunkSnapshot.data();
    if (
      !Number.isInteger(chunk.index)
      || chunk.index !== index
      || typeof chunk.payload !== 'string'
      || chunk.payload.length > MAX_ENCODED_CHUNK_SIZE
    ) {
      throw new Error('Data potongan dokumen tidak valid. Unggah ulang dokumen.');
    }
    try {
      chunks[index] = fromBase64(chunk.payload);
    } catch {
      throw new Error('Data potongan dokumen rusak. Unggah ulang dokumen.');
    }
  }

  const completeChunks: Uint8Array[] = [];
  for (const chunk of chunks) {
    if (!chunk) throw new Error('Dokumen tersimpan tidak lengkap. Unggah ulang dokumen.');
    completeChunks.push(chunk);
  }
  const actualSize = completeChunks.reduce((total, chunk) => total + chunk.length, 0);
  if (actualSize !== file.size) throw new Error('Ukuran dokumen tersimpan tidak cocok. Unggah ulang dokumen.');
  return new Blob(completeChunks, { type: file.contentType });
}

export async function deleteShipmentDocument(storagePath: string): Promise<void> {
  const firestore = requireFirestore();
  const fileRef = doc(firestore, FILES_COLLECTION, fileIdFromPath(storagePath));
  await updateDoc(fileRef, { state: 'deleting' });
  const fileSnapshot = await getDoc(fileRef);
  if (!fileSnapshot.exists()) throw new Error('Dokumen tidak ditemukan di Firestore.');
  const file = fileSnapshot.data();
  if (!Number.isInteger(file.chunkCount) || file.chunkCount < 1 || file.chunkCount > MAX_CHUNKS) {
    throw new Error('Jumlah potongan dokumen tidak valid.');
  }
  for (let index = 0; index < file.chunkCount; index += 1) {
    const chunkSnapshot = await getDoc(doc(fileRef, CHUNK_COLLECTION, `chunk-${String(index).padStart(2, '0')}`));
    if (chunkSnapshot.exists()) await deleteDoc(chunkSnapshot.ref);
  }
}
