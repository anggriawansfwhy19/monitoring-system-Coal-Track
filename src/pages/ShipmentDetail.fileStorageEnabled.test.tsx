// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { DocumentRow } from './ShipmentDetail';

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  (globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe('DocumentRow with file storage enabled', () => {
  it('enables download and print access only for a file with a Storage path', () => {
    act(() => root.render(<DocumentRow
      doc={{ id: 'local-doc', type: 'BAST_SIGNED', fileName: 'signed.pdf', extension: 'pdf', storagePath: 'shipments/surveyor-1/shipment-1/local-doc' }}
    />));

    const button = container.querySelector<HTMLButtonElement>('.document-row button');
    if (!button) throw new Error('Expected the document download control');
    expect(button.disabled).toBe(false);
    expect(button.title).toContain('unduh atau cetak');
    expect(button.getAttribute('aria-label')).toContain('cetak PDF');
  });
});
