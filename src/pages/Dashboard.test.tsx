import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Dashboard } from './Dashboard';

describe('Dashboard', () => {
  it('keeps the summary and three charts without the Shipment Terbaru panel', () => {
    const markup = renderToStaticMarkup(<Dashboard shipments={[]} />);

    expect(markup).not.toContain('Shipment Terbaru');
    expect(markup).toContain('Total Shipment');
    expect(markup).toContain('Monthly Shipment Volume');
    expect(markup).toContain('Shipment by Origin');
    expect(markup).toContain('Shipment by Status');
  });
});
