// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DateTimeField } from './DateTimeField';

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

function renderField(props: Partial<Parameters<typeof DateTimeField>[0]> = {}, onChange = vi.fn()) {
  act(() => {
    root.render(<DateTimeField label="Draft *" value="" onChange={onChange} {...props} />);
  });
  return onChange;
}

function setInput(label: string, value: string): HTMLInputElement {
  const input = container.querySelector<HTMLInputElement>(`input[aria-label="${label}"]`);
  if (!input) throw new Error(`Missing ${label} input`);
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
  return input;
}

describe('DateTimeField', () => {
  it('starts empty with a native date and time input and no preview', () => {
    renderField();
    const date = container.querySelector<HTMLInputElement>('input[type="date"]');
    const time = container.querySelector<HTMLInputElement>('input[type="time"]');

    expect(date?.value).toBe('');
    expect(date?.min).toBe('2020-01-01');
    expect(date?.max).toBe('2099-12-31');
    expect(time?.value).toBe('');
    expect(time?.step).toBe('60');
    expect(container.querySelector('.input-preview')).toBeNull();
  });

  it('keeps a partial date locally and emits the local ISO only when date and time are set', () => {
    const onChange = renderField();

    setInput('Tanggal', '2026-11-25');
    expect(onChange).toHaveBeenLastCalledWith('');
    expect(container.querySelector<HTMLInputElement>('input[type="date"]')?.value).toBe('2026-11-25');
    expect(container.textContent).toContain('Jam wajib diisi');

    setInput('Jam', '08:00');
    expect(onChange).toHaveBeenLastCalledWith('2026-11-25T08:00');
    expect(container.querySelector('.input-preview')?.textContent).toBe('= 25 November 2026, 08:00 LT');
  });

  it('updates both inputs when the value prop changes externally', () => {
    const onChange = vi.fn();
    renderField({ value: '2026-11-25T08:00' }, onChange);

    act(() => {
      root.render(<DateTimeField label="Draft *" value="2026-12-01T14:30" onChange={onChange} />);
    });

    expect(container.querySelector<HTMLInputElement>('input[type="date"]')?.value).toBe('2026-12-01');
    expect(container.querySelector<HTMLInputElement>('input[type="time"]')?.value).toBe('14:30');
  });

  it('renders only the date input in date-only mode and preserves the selected date', () => {
    const onChange = renderField({ withTime: false });

    expect(container.querySelector('input[type="time"]')).toBeNull();
    setInput('Tanggal', '2026-11-25');

    expect(container.querySelector<HTMLInputElement>('input[type="date"]')?.value).toBe('2026-11-25');
    expect(onChange).toHaveBeenLastCalledWith('2026-11-25T00:00');
  });

  it('shows the date-required message when a required time is entered without a date', () => {
    renderField();
    setInput('Jam', '08:00');
    expect(container.textContent).toContain('Tanggal wajib diisi');
  });
});
