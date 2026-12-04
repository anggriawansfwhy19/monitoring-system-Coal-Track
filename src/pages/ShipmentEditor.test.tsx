import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import seed from '@/data/seed-shipments.json';
import type { Shipment } from '@/types';
import { ShipmentEditor } from './ShipmentEditor';

vi.mock('@/services/repository', () => ({
  repository: { editShipment: vi.fn() },
}));

const shipment = (seed as Shipment[])[0];
const user = { id: 'admin', name: 'Admin', role: 'admin' as const };

function getSubLotLabels(markup: string): string[] {
  return (markup.match(/<b>Sub Lot \d+<\/b>/g) ?? []).map((label) => label.replace(/<\/?b>/g, ''));
}

describe('ShipmentEditor sub lot labels', () => {
  it('renders one field for each draft and no start/end labels', () => {
    const markup = renderToStaticMarkup(
      <ShipmentEditor shipment={shipment} user={user} onCancel={() => undefined} onSaved={() => undefined} />,
    );

    expect(markup).toContain('Initial Draft');
    expect(markup).toContain('Final Draft');
    expect(markup).not.toContain('Actual Sample');
    expect(markup.toLowerCase()).not.toContain('mulai');
    expect(markup.toLowerCase()).not.toContain('selesai');
    expect(markup.match(/type="date"/g)).toHaveLength(4);
    expect(markup.match(/type="time"/g)).toHaveLength(4);
  });

  it('numbers three cards and renumbers after the second is removed', () => {
    const subLots = Array.from({ length: 3 }, (_, index) => ({
      id: `test-lot-${index + 1}`,
      tonnageKg: 1000000,
      incrementCount: 10,
      incrementTaken: 10,
      actualSampleKg: 250,
    }));
    const renderEditor = (lots: Shipment['subLots']): string => renderToStaticMarkup(
      <ShipmentEditor shipment={{ ...shipment, subLots: lots }} user={user} onCancel={() => undefined} onSaved={() => undefined} />,
    );

    expect(getSubLotLabels(renderEditor(subLots))).toEqual(['Sub Lot 1', 'Sub Lot 2', 'Sub Lot 3']);
    expect(getSubLotLabels(renderEditor(subLots.filter((_, index) => index !== 1)))).toEqual(['Sub Lot 1', 'Sub Lot 2']);
  });
});
