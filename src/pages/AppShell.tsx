import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Archive, ArrowRight, Bell, LayoutDashboard, LogOut, Menu, Settings, Ship, Users, X } from 'lucide-react';
import { APP_NAME } from '@/config/app';
import { formatDate } from '@/lib/date';
import type { User } from '@/types';

const logoIcon = '/Logo_Aplikasi_CoalTrack_Minimalis.png';

export function AppShell({ user, page, setPage, onLogout, queueCount, children }: { user: User; page: string; setPage: (page: string) => void; onLogout: () => void; queueCount: number; children: ReactNode }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [logoutDialogOpen, setLogoutDialogOpen] = useState(false);
  const [logoutDialogClosing, setLogoutDialogClosing] = useState(false);
  const closeTimer = useRef<number | null>(null);
  const adminNav = [{ id: 'dashboard', label: 'Dashboard Monitoring', icon: LayoutDashboard }, { id: 'queue', label: 'Perlu Tindakan', icon: Bell }, { id: 'master', label: 'Master Shipment Tracking', icon: Archive }, { id: 'users', label: 'Manajemen Pengguna', icon: Users }];
  const surveyorNav = [{ id: 'shipments', label: 'Shipment Saya', icon: Ship }];
  const nav = user.role === 'admin' ? adminNav : surveyorNav;
  const closeLogoutDialog = useCallback(() => {
    setLogoutDialogClosing(true);
    if (closeTimer.current !== null) window.clearTimeout(closeTimer.current);
    closeTimer.current = window.setTimeout(() => {
      setLogoutDialogOpen(false);
      setLogoutDialogClosing(false);
      closeTimer.current = null;
    }, 180);
  }, []);
  useEffect(() => () => {
    if (closeTimer.current !== null) window.clearTimeout(closeTimer.current);
  }, []);
  useEffect(() => {
    if (!logoutDialogOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeLogoutDialog();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [closeLogoutDialog, logoutDialogOpen]);
  const showLogoutDialog = () => {
    setLogoutDialogClosing(false);
    setLogoutDialogOpen(true);
  };

  return <div className="app-shell"><aside className={`sidebar ${mobileOpen ? 'open' : ''}`}><div className="brand"><img src={logoIcon} alt="" /><div><strong>Sistem Pelaporan dan</strong><strong>Monitoring Shipment Coal</strong></div><button className="close-menu" onClick={() => setMobileOpen(false)} aria-label="Tutup menu"><X size={20} /></button></div><nav>{nav.map((item) => { const Icon = item.icon; return <button key={item.id} className={page === item.id ? 'selected' : ''} onClick={() => { setPage(item.id); setMobileOpen(false); }}><Icon size={18} /><span>{item.label}</span>{item.id === 'queue' && queueCount > 0 && <span className="nav-count">{queueCount}</span>}</button>; })}</nav><div className="sidebar-bottom">{user.role === 'admin' && <button className={page === 'settings' ? 'selected' : ''} onClick={() => setPage('settings')}><Settings size={18} /> Pengaturan</button>}<div className="user-mini"><div className="avatar">{user.name.split(' ').map((part) => part[0]).join('').slice(0, 2)}</div><div><strong>{user.name}</strong><span>{user.role === 'admin' ? 'Admin Operasional' : 'Surveyor'}</span></div><button onClick={showLogoutDialog} aria-label="Keluar"><LogOut size={16} /></button></div></div></aside><div className="main-area"><header className="topbar"><button className="menu-button" onClick={() => setMobileOpen(true)} aria-label="Buka menu"><Menu size={22} /></button><div><p className="topbar-kicker">{user.role === 'admin' ? 'ADMIN OPERASIONAL' : 'SURVEYOR'}</p><h2>{page === 'dashboard' ? 'Dashboard Monitoring' : page === 'shipments' ? 'Shipment Saya' : page === 'queue' ? 'Perlu Tindakan' : page === 'master' ? 'Master Shipment Tracking' : page === 'users' ? 'Manajemen Pengguna' : page === 'settings' ? 'Pengaturan' : page === 'detail' ? 'Detail Shipment' : page === 'edit' ? 'Edit Shipment' : 'Shipment Baru'}</h2></div><div className="topbar-right"><span className="date-chip">{formatDate(new Date())}</span><div className="avatar" aria-label={`${user.name}, ${user.role === 'admin' ? 'Admin Operasional' : 'Surveyor'}`}>{user.name.split(' ').map((part) => part[0]).join('').slice(0, 2)}</div></div></header><div key={page} className="route-sweep" aria-hidden="true" /><main className="content"><div key={page} className="page-enter">{children}</div></main><footer className="app-footer">{APP_NAME}</footer></div>
    {logoutDialogOpen && <div
      className={`logout-confirm-backdrop${logoutDialogClosing ? ' is-closing' : ''}`}
      onClick={(event) => {
        if (event.target === event.currentTarget) closeLogoutDialog();
      }}
    >
      <section className="logout-confirm-dialog" role="dialog" aria-modal="true" aria-labelledby="logout-confirm-title" aria-describedby="logout-confirm-description">
        <div className="logout-confirm-icon"><LogOut size={22} aria-hidden="true" /></div>
        <h2 id="logout-confirm-title">Konfirmasi Logout</h2>
        <p id="logout-confirm-description">Yakin Anda ingin keluar dari akun?</p>
        <div className="logout-confirm-actions">
          <button className="button secondary" type="button" onClick={closeLogoutDialog}>Tidak, Kembali</button>
          <button className="button danger" type="button" onClick={() => { onLogout(); closeLogoutDialog(); }}><LogOut size={16} aria-hidden="true" /> Ya, Keluar <ArrowRight size={15} aria-hidden="true" /></button>
        </div>
      </section>
    </div>}
  </div>;
}
