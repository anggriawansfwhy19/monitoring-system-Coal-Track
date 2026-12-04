import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { Shipment } from '@/types';

vi.mock('@/config/app', async (importOriginal) => ({
  ...await importOriginal<typeof import('@/config/app')>(),
  SHOW_REMARKS_COLUMN: true,
}));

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
  commencedDischarge: '2026-10-08T06:00:00',
  completedDischarge: '2026-10-09T12:00:00',
  subLots: [],
  status: 'Complete',
  remarks: 'Remarks visible when enabled',
  revisionNote: '',
  createdBy: 'Test',
  createdAt: '2026-10-07T10:00:00',
  updatedAt: '2026-10-07T10:00:00',
  documents: [],
  timeline: [],
  archivedAt: null,
  archivedBy: null,
  archiveReason: null,
};

describe('MasterTracking with Remarks enabled', () => {
  it('renders Remarks after Cargo (MT) and before LP/DP', async () => {
    const { MasterTracking } = await import('./MasterTracking');
    const markup = renderToStaticMarkup(
      <MasterTracking
        shipments={[shipment]}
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
    const cargoIndex = headers.indexOf('Cargo (MT)');
    const row = table.match(/<tbody>([\s\S]*?)<\/tbody>/)?.[1].match(/<tr[^>]*>([\s\S]*?)<\/tr>/)?.[1] ?? '';

    expect(headers.slice(cargoIndex, cargoIndex + 6)).toEqual(['Cargo (MT)', 'Remarks', 'LP', 'DP', 'COA', 'BAST TTD']);
    expect(row).toContain('Remarks visible when enabled');
    expect((row.match(/<td\b/g) ?? []).length).toBe(headers.length);
  });
});
