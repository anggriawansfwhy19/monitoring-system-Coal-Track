import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { SHOW_REMARKS_COLUMN } from '@/config/app';
import { MasterTracking } from './MasterTracking';
import type { Shipment } from '@/types';

vi.mock('@/services/repository', () => ({
  repository: { listArchived: vi.fn(() => []) },
}));

const shipment: Shipment = {
  id: 'shipment-test',
  fileNumber: '1234',
  gar: 4000,
  origin: 'Indexim Coalindo',
  tugboat: 'TB. TEST',
  barge: 'BG. TEST',
  initialDraftStart: '2026-10-07T14:30:00',
  initialDraftEnd: '2026-10-07T18:00:00',
  finalDraftStart: '2026-10-09T08:00:00',
  finalDraftEnd: '2026-10-09T14:00:00',
  cargoLoadingPortKg: 10000000,
  cargoDischargePortKg: 10313046,
  cargoVarianceNote: 'Periksa timbang',
  commencedDischarge: '2026-10-08T06:00:00',
  completedDischarge: '2026-10-09T12:00:00',
  subLots: [],
  status: 'Complete',
  remarks: 'secret hidden remark',
  revisionNote: '',
  createdBy: 'Test',
  createdAt: '2026-10-07T10:00:00',
  updatedAt: '2026-10-07T10:00:00',
  documents: [
    {
      id: 'lp', type: 'LP_PROVISIONAL', fileName: 'lp.pdf', extension: 'pdf', size: 1, mimeType: 'application/pdf',
      uploadedBy: 'Test', uploadedAt: '2026-10-10T00:00:00', version: 1, driveUrl: 'https://drive.example/lp',
    },
    {
      id: 'dp', type: 'DP_PROVISIONAL', fileName: 'dp.pdf', extension: 'pdf', size: 1, mimeType: 'application/pdf',
      uploadedBy: 'Test', uploadedAt: '2026-10-10T00:00:00', version: 1, driveUrl: 'https://drive.example/dp',
    },
    {
      id: 'coa', type: 'COA', fileName: 'coa.pdf', extension: 'pdf', size: 1, mimeType: 'application/pdf',
      uploadedBy: 'Test', uploadedAt: '2026-10-10T00:00:00', version: 1, driveUrl: 'https://drive.example/coa',
    },
    {
      id: 'bast', type: 'BAST_SIGNED', fileName: 'bast.pdf', extension: 'pdf', size: 1, mimeType: 'application/pdf',
      uploadedBy: 'Test', uploadedAt: '2026-10-10T00:00:00', version: 1, driveUrl: 'https://drive.example/bast',
    },
  ],
  timeline: [],
  archivedAt: null,
  archivedBy: null,
  archiveReason: null,
};

describe('MasterTracking document columns', () => {
  it('hides Remarks by default and keeps document columns and data cells aligned', () => {
    const importedShipment: Shipment = {
      ...shipment,
      id: 'shipment-imported',
      fileNumber: '5678',
      cargoLoadingPortKg: null,
      cargoVarianceNote: undefined,
    };
    const markup = renderToStaticMarkup(
      <MasterTracking
        shipments={[shipment, importedShipment, { ...shipment, id: 'shipment-no-file-number', fileNumber: '', documents: [] }]}
        user={{ id: 'admin', name: 'Admin', role: 'admin' }}
        notify={() => undefined}
        onOpen={() => undefined}
        onEdit={() => undefined}
        onChanged={() => undefined}
      />,
    );
    const table = markup.slice(markup.indexOf('<table class="master-table">'), markup.indexOf('</table>') + '</table>'.length);
    const headers = (table.match(/<th[^>]*>[\s\S]*?<\/th>/g) ?? [])
      .map((header) => header.replace(/<[^>]*>/g, ''));
    const rows = table.match(/<tbody>([\s\S]*?)<\/tbody>/)?.[1].match(/<tr[^>]*>([\s\S]*?)<\/tr>/g) ?? [];
    const row = rows[0] ?? '';

    expect(SHOW_REMARKS_COLUMN).toBe(false);
    expect(headers).toEqual(['File No', 'Barge', 'Tugboat', 'Origin', 'Initial', 'Commenced', 'Completed', 'Final', 'Cargo (MT)', 'LP', 'DP', 'COA', 'BAST TTD', 'Status', 'Aksi']);
    expect((row.match(/<td\b/g) ?? []).length).toBe(headers.length);
    expect(rows).toHaveLength(3);
    expect(rows[2]).toContain('(belum ada)');
    expect(row).toContain('class="cargo-variance-badge" title="DP - LP = +313.046 MT (3.13%), batas 0.5%; Keterangan: Periksa timbang"');
    expect(rows[1]).not.toContain('cargo-variance-badge');
    expect(rows.every((dataRow) => (dataRow.match(/<td\b/g) ?? []).length === headers.length)).toBe(true);
    expect(markup).not.toContain('Remarks');
    expect(markup).not.toContain('secret hidden remark');
    expect(markup).toContain('<th title="LP Provisional Report">LP</th>');
    expect(markup).toContain('<th title="DP Provisional Report">DP</th>');
    expect(markup).toContain('09 Oktober 2026, 08:00 LT');
    expect((markup.match(/<a href="https:\/\/drive\.example\//g) ?? [])).toHaveLength(8);
    expect(markup).toContain('title="lp.pdf"');
    expect(markup).toContain('title="dp.pdf"');
    expect(markup).toContain('title="coa.pdf"');
    expect(markup).toContain('title="bast.pdf"');
  });

  it('spans the empty state across every visible active-table column', () => {
    const markup = renderToStaticMarkup(
      <MasterTracking
        shipments={[]}
        user={{ id: 'admin', name: 'Admin', role: 'admin' }}
        notify={() => undefined}
        onOpen={() => undefined}
        onEdit={() => undefined}
        onChanged={() => undefined}
      />,
    );
    const table = markup.slice(markup.indexOf('<table class="master-table">'), markup.indexOf('</table>') + '</table>'.length);
    const headerCount = (table.match(/<th\b/g) ?? []).length;
    const emptyCell = table.match(/<td\b(?=[^>]*class="empty-table")([^>]*)>/i)?.[1];
    const emptyColSpan = emptyCell?.match(/colspan="(\d+)"/i);

    expect(emptyColSpan).not.toBeNull();
    expect(Number(emptyColSpan?.[1])).toBe(headerCount);
  });
});
