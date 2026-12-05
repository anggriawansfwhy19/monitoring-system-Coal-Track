// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppShell } from './AppShell';
import type { User } from '@/types';

let container: HTMLDivElement;
let root: Root;

const admin: User = { id: 'JP07327', uid: 'admin-uid', name: 'Admin CoalTrack', role: 'admin' };
const surveyor: User = { id: 'SURV001', uid: 'surveyor-uid', name: 'Surveyor CoalTrack', role: 'surveyor' };

function renderShell(user: User, onLogout = vi.fn()) {
  act(() => root.render(
    <AppShell user={user} page="dashboard" setPage={() => undefined} onLogout={onLogout} queueCount={0}>
      <div>Halaman saat ini</div>
    </AppShell>,
  ));
  return onLogout;
}

function openLogoutDialog() {
  act(() => container.querySelector<HTMLButtonElement>('button[aria-label="Keluar"]')?.click());
  return container.querySelector<HTMLElement>('[role="dialog"]');
}

function finishDialogExit() {
  act(() => vi.advanceTimersByTime(180));
}

beforeEach(() => {
  vi.useFakeTimers();
  (globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.useRealTimers();
});

describe('logout confirmation', () => {
  it.each([admin, surveyor])('requires explicit confirmation for the $role role', (user) => {
    const onLogout = renderShell(user);
    const dialog = openLogoutDialog();

    expect(dialog?.textContent).toContain('Yakin Anda ingin keluar dari akun?');
    expect(dialog?.textContent).toContain('Ya, Keluar');
    expect(dialog?.textContent).toContain('Tidak, Kembali');
    expect(onLogout).not.toHaveBeenCalled();

    act(() => [...container.querySelectorAll('button')].find((button) => button.textContent?.includes('Ya, Keluar'))?.click());
    expect(onLogout).toHaveBeenCalledOnce();
  });

  it('keeps the session when the dialog is cancelled with its button, Escape, or backdrop', () => {
    const onLogout = renderShell(surveyor);

    openLogoutDialog();
    act(() => [...container.querySelectorAll('button')].find((button) => button.textContent?.includes('Tidak, Kembali'))?.click());
    finishDialogExit();
    expect(container.querySelector('[role="dialog"]')).toBeNull();

    openLogoutDialog();
    act(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })));
    finishDialogExit();
    expect(container.querySelector('[role="dialog"]')).toBeNull();

    openLogoutDialog();
    act(() => container.querySelector('.logout-confirm-backdrop')?.dispatchEvent(new MouseEvent('click', { bubbles: true })));
    finishDialogExit();
    expect(container.querySelector('[role="dialog"]')).toBeNull();
    expect(onLogout).not.toHaveBeenCalled();
  });
});
