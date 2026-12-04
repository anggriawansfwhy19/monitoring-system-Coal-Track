// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Login } from './Login';

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  (globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => root.render(<Login onLogin={() => undefined} />));
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe('employee login page', () => {
  it('offers separate Admin and Surveyor login modes using Firebase email authentication', () => {
    expect(container.textContent).toContain('Masuk menggunakan email dan password akun CoalTrack.');
    expect(container.querySelector('input#login-email')).not.toBeNull();
    expect(container.querySelector('input#login-password')).not.toBeNull();
    expect(container.textContent).toContain('Login Admin');
    expect(container.textContent).toContain('Login Surveyor');
    expect(container.textContent).toContain('Lupa password?');
    expect(container.querySelector('select')).toBeNull();
  });

  it('offers public Surveyor registration without activation codes', () => {
    const registerLink = [...container.querySelectorAll('button')]
      .find((button) => button.textContent?.includes('Daftar Surveyor'));
    expect(registerLink).toBeDefined();
    act(() => registerLink?.click());

    expect(container.querySelector('input#register-name')).not.toBeNull();
    expect(container.querySelector('input#register-email')).not.toBeNull();
    expect(container.querySelector('input#register-npp')).not.toBeNull();
    expect(container.querySelector('input#activation-code')).toBeNull();
    expect(container.textContent).toContain('Role Surveyor ditetapkan oleh aturan keamanan Firestore.');
    expect(container.querySelector('select')).toBeNull();
  });
});
