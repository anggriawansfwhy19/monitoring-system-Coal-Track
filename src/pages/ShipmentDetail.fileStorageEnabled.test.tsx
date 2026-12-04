// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/config/app', async (importOriginal) => ({
  ...await importOriginal<typeof import('@/config/app')>(),
  FILE_STORAGE_ENABLED: true,
}));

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
  it('keeps the download button active and calls the provided download handler', () => {
    const onDownload = vi.fn();
    act(() => root.render(<DocumentRow
      doc={{ id: 'local-doc', type: 'BAST_SIGNED', fileName: 'signed.pdf', extension: 'pdf' }}
      onDownload={onDownload}
    />));

    const button = container.querySelector<HTMLButtonElement>('.document-row button');
    if (!button) throw new Error('Expected the document download control');
    expect(button.disabled).toBe(false);
    act(() => button.click());
    expect(onDownload).toHaveBeenCalledOnce();
  });
});
