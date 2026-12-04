// @vitest-environment jsdom
import { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { parseMT } from '@/lib/mt';
import { MTInput } from './MTInput';

let container: HTMLDivElement;
let root: Root;

function Harness() {
  const [value, setValue] = useState('');
  return <MTInput label="Tonnage (MT)" value={value} result={parseMT(value)} onChange={setValue} />;
}

function setValue(input: HTMLInputElement, value: string): void {
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
}

beforeEach(() => {
  (globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => root.render(<Harness />));
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe('MTInput', () => {
  it('shows previews without plausibility warnings while retaining format errors', () => {
    const values = [
      { label: 'Cargo Loading Port (MT)', value: '403.223' },
      { label: 'Cargo Discharge Port (MT)', value: '999.999' },
      { label: 'Tonnage (MT)', value: '25,000.000' },
      { label: 'Format check', value: '10.313,046' },
    ];
    const markup = renderToStaticMarkup(<>
      {values.map(({ label, value }) => <MTInput key={label} label={label} value={value} result={parseMT(value)} onChange={() => undefined} />)}
    </>);

    expect(markup).not.toContain('input-warning');
    expect(markup).not.toContain('tidak wajar');
    expect(markup).toContain('= 403.223 MT');
    expect(markup).toContain('= 999.999 MT');
    expect(markup).toContain('= 25,000.000 MT');
    expect(markup).toContain('Format salah. Gunakan koma untuk ribuan dan titik untuk desimal');
  });

  it('keeps raw text through typing and blur while showing the formatted preview', () => {
    const input = container.querySelector<HTMLInputElement>('input');
    if (!input) throw new Error('Expected the tonnage input to render');

    expect(input.value).toBe('');
    setValue(input, '5');
    expect(input.value).toBe('5');

    setValue(input, '');
    for (const character of '5000.78') setValue(input, `${input.value}${character}`);
    expect(input.value).toBe('5000.78');
    expect(container.textContent).toContain('= 5,000.780 MT');

    act(() => input.dispatchEvent(new Event('blur', { bubbles: true })));
    expect(input.value).toBe('5000.78');
  });
});
