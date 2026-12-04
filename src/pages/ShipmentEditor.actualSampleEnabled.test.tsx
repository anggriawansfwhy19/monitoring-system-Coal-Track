import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import seed from '@/data/seed-shipments.json';
import type { Shipment } from '@/types';

vi.mock('@/config/app', async (importOriginal) => ({
  ...await importOriginal<typeof import('@/config/app')>(),
  SHOW_ACTUAL_SAMPLE: true,
}));

import { ShipmentEditor } from './ShipmentEditor';

describe('ShipmentEditor with Actual Sample enabled', () => {
  it('renders the Actual Sample field when the feature flag is enabled', () => {
    const shipment = {
      ...(seed as Shipment[])[0],
      subLots: [{ id: 'lot-1', tonnageKg: 1000000, incrementCount: 10, incrementTaken: 10, actualSampleKg: 250 }],
    };
    const markup = renderToStaticMarkup(
      <ShipmentEditor shipment={shipment} user={{ id: 'admin', name: 'Admin', role: 'admin' }} onCancel={() => undefined} onSaved={() => undefined} />,
    );

    expect(markup).toContain('Actual Sample (MT)');
  });
});
