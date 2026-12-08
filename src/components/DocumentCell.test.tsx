import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { DocumentCell } from './DocumentCell';
import type { Shipment } from '@/types';

const shipment = (documents: Shipment['documents']): Shipment => ({
  id: 'shipment-test',
  fileNumber: '1234',
  gar: 4000,
  origin: 'Indexim Coalindo',
  tugboat: 'TB. TEST',
  barge: 'BG. TEST',
  initialDraftStart: '',
  initialDraftEnd: '',
  finalDraftStart: '',
  finalDraftEnd: '',
  cargoLoadingPortKg: null,
  cargoDischargePortKg: null,
  commencedDischarge: null,
  completedDischarge: null,
  subLots: [],
  status: 'Complete',
  remarks: '',
  revisionNote: '',
  createdBy: 'Test',
  createdAt: '2026-10-07T10:00:00',
  updatedAt: '2026-10-07T10:00:00',
  documents,
  timeline: [],
  archivedAt: null,
  archivedBy: null,
  archiveReason: null,
});

describe('DocumentCell', () => {
  it('renders a dash when the shipment has no document of that type', () => {
    expect(renderToStaticMarkup(<DocumentCell shipment={shipment([])} type="LP_PROVISIONAL" />)).toBe('-');
  });

  it('links to the newest document and displays the count of other versions', () => {
    const markup = renderToStaticMarkup(
      <DocumentCell
        shipment={shipment([
          {
            id: 'old', type: 'LP_PROVISIONAL', fileName: 'lp-old.pdf', extension: 'pdf', size: 1, mimeType: 'application/pdf',
            uploadedBy: 'Test', uploadedAt: '2026-10-12T00:00:00', version: 3, driveUrl: 'https://drive.example/old',
          },
          {
            id: 'latest-upload', type: 'LP_PROVISIONAL', fileName: 'lp-latest.pdf', extension: 'pdf', size: 1, mimeType: 'application/pdf',
            uploadedBy: 'Test', uploadedAt: '2026-10-13T00:00:00', version: 3, driveUrl: 'https://drive.example/latest',
          },
          {
            id: 'highest-version', type: 'LP_PROVISIONAL', fileName: 'lp-v4.pdf', extension: 'pdf', size: 1, mimeType: 'application/pdf',
            uploadedBy: 'Test', uploadedAt: '2026-10-01T00:00:00', version: 4, driveUrl: 'https://drive.example/v4',
          },
        ])}
        type="LP_PROVISIONAL"
      />,
    );

    expect(markup).toContain('href="https://drive.example/v4"');
    expect(markup).toContain('target="_blank"');
    expect(markup).toContain('rel="noopener noreferrer"');
    expect(markup).toContain('title="lp-v4.pdf"');
    expect(markup).toContain('(+2)');
    expect(markup).not.toContain('drive.example/latest');
  });

  it('keeps the indicator when a document has no drive link', () => {
    const markup = renderToStaticMarkup(
      <DocumentCell
        shipment={shipment([{
          id: 'lp', type: 'LP_PROVISIONAL', fileName: 'lp.pdf', extension: 'pdf', size: 1, mimeType: 'application/pdf',
          uploadedBy: 'Test', uploadedAt: '2026-10-10T00:00:00', version: 1,
        }])}
        type="LP_PROVISIONAL"
      />,
    );
    expect(markup).toContain('title="lp.pdf"');
    expect(markup).toContain('aria-label="Dokumen lp.pdf; isi file belum tersimpan"');
    expect(markup).not.toContain('Buka dokumen lp.pdf');
    expect(markup).not.toContain('<a ');
  });

  it('renders an authorized document action for Storage-backed uploads', () => {
    const markup = renderToStaticMarkup(
      <DocumentCell
        shipment={shipment([{
          id: 'lp', type: 'LP_PROVISIONAL', fileName: 'lp.pdf', extension: 'pdf',
          storagePath: 'shipments/surveyor-1/shipment-test/lp',
        }])}
        type="LP_PROVISIONAL"
      />,
    );
    expect(markup).toContain('Buka lp.pdf; unduh atau cetak PDF');
    expect(markup).not.toContain('disabled');
  });
});
