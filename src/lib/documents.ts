import type { Document, DocumentType, Shipment } from '@/types';

export const hasDoc = (shipment: Shipment, type: DocumentType): boolean => shipment.documents.some((doc) => doc.type === type);

export function getDocumentsByType(shipment: Shipment, type: DocumentType): Document[] {
  return shipment.documents
    .filter((document) => document.type === type)
    .sort((left, right) =>
      (right.version ?? 0) - (left.version ?? 0) ||
      (right.uploadedAt ?? '').localeCompare(left.uploadedAt ?? ''),
    );
}
