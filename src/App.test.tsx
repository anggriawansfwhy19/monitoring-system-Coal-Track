// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import App from './App';

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  (globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  localStorage.clear();
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => root.render(<App />));
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  localStorage.clear();
});

describe('authentication gate', () => {
  it('does not expose a dashboard or offer demo access on the login screen', () => {
    expect(container.querySelector('input#login-email')).not.toBeNull();
    expect(container.querySelector('.app-shell')).toBeNull();
    expect(container.textContent).not.toContain('Autentikasi belum aktif.');
    expect(container.querySelector<HTMLButtonElement>('.login-submit')?.disabled).toBe(false);
    expect(container.querySelector('select')).toBeNull();
  });
});
