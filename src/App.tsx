import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { onIdTokenChanged, signOut } from 'firebase/auth';
import { repository } from '@/services/repository';
import type { Shipment, Status, User } from '@/types';
import { Toast } from '@/components/Toast';
import { AdminQueue } from '@/pages/AdminQueue';
import { MasterTracking } from '@/pages/MasterTracking';
import { SettingsPage } from '@/pages/SettingsPage';
import { ShipmentDetail } from '@/pages/ShipmentDetail';
import { AppShell } from '@/pages/AppShell';
import { Login } from '@/pages/Login';
import { ShipmentWizard } from '@/pages/ShipmentWizard';
import { ShipmentEditor } from '@/pages/ShipmentEditor';
import { SurveyorHome } from '@/pages/SurveyorHome';
import { UserManagement } from '@/pages/UserManagement';
import { canAccessPage, canAccessShipment } from '@/lib/accessControl';
import { isSurveyorRegistrationPending, loadAuthorizedUser } from '@/services/auth';
import { auth, isFirebaseConfigured } from '@/services/firebase';

const Dashboard = lazy(() => import('@/pages/Dashboard').then(({ Dashboard: component }) => ({ default: component })));

function App() {
  const [user, setUser] = useState<User | null>(null);
  const currentUser = useRef<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState('');
  const [shipments, setShipments] = useState<Shipment[]>([]);
  const [page, setPage] = useState('dashboard');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const notify = (message: string): void => { setToast(message); window.setTimeout(() => setToast(null), 3200); };
  const refresh = (): void => setShipments(repository.list());

  useEffect(() => {
    const activeAuth = auth;
    if (!activeAuth || !isFirebaseConfigured) {
      setAuthReady(true);
      return;
    }

    let active = true;
    const unsubscribe = onIdTokenChanged(activeAuth, async (firebaseUser) => {
      if (!active) return;
      if (!firebaseUser) {
        currentUser.current = null;
        repository.disconnect();
        setUser(null);
        setAuthReady(true);
        return;
      }

      try {
        const profile = await loadAuthorizedUser(firebaseUser);
        if (active) {
          const accountChanged = !currentUser.current || currentUser.current.uid !== profile.uid;
          if (accountChanged || currentUser.current?.role !== profile.role) {
            setPage(profile.role === 'admin' ? 'dashboard' : 'shipments');
            setSelectedId(null);
          }
          if (accountChanged || currentUser.current?.role !== profile.role) {
            await repository.connect(
              profile.uid ?? profile.id,
              profile.role,
              () => setShipments(repository.list()),
              (error) => setToast(error.message),
            );
            if (!active) return;
            setShipments(repository.list());
          }
          currentUser.current = profile;
          setUser(profile);
          setAuthError('');
          setAuthReady(true);
        }
      } catch (reason) {
        if (active) {
          if (isSurveyorRegistrationPending()) {
            setAuthError('');
            setAuthReady(true);
            return;
          }
          currentUser.current = null;
          repository.disconnect();
          setUser(null);
          setAuthError(reason instanceof Error ? reason.message : 'Akun tidak memiliki akses yang sah.');
          setAuthReady(true);
          await signOut(activeAuth);
        }
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const login = async (selectedUser: User): Promise<void> => {
    await repository.connect(
      selectedUser.uid ?? selectedUser.id,
      selectedUser.role,
      () => setShipments(repository.list()),
      (error) => setToast(error.message),
    );
    setShipments(repository.list());
    currentUser.current = selectedUser;
    setSelectedId(null);
    setPage(selectedUser.role === 'admin' ? 'dashboard' : 'shipments');
    setUser(selectedUser);
    setAuthError('');
  };
  const logout = async (): Promise<void> => {
    if (auth) {
      try {
        await signOut(auth);
      } catch {
        notify('Tidak dapat keluar dari akun. Silakan coba kembali.');
        return;
      }
    }
    setSelectedId(null);
    setPage('dashboard');
    currentUser.current = null;
    repository.disconnect();
    setUser(null);
  };
  const navigate = (nextPage: string, id: string | null = null): void => {
    if (!user || !canAccessPage(user.role, nextPage)) {
      notify('Anda tidak memiliki akses ke halaman tersebut.');
      return;
    }
    if (id) {
      const target = shipments.find((shipment) => shipment.id === id);
      if (!target || !canAccessShipment(user, target)) {
        notify('Anda tidak memiliki akses ke shipment tersebut.');
        return;
      }
    }
    setSelectedId(id);
    setPage(nextPage);
  };
  if (!authReady) return <main className="login-page"><section className="login-panel" role="status">Memeriksa sesi CoalTrack...</section></main>;
  if (!user) return <Login onLogin={login} authError={authError} />;

  const visibleShipments = user.role === 'admin'
    ? shipments
    : shipments.filter((shipment) => canAccessShipment(user, shipment));
  const selected = selectedId
    ? visibleShipments.find((shipment) => shipment.id === selectedId) ?? null
    : null;
  const queueStatuses: Status[] = ['Discharge Selesai', 'Menunggu BAST Kosong', 'Verifikasi Admin', 'Perlu Revisi', 'Menunggu COA'];
  const queueCount = visibleShipments.filter((shipment) => queueStatuses.includes(shipment.status)).length;

  return <AppShell user={user} page={page} setPage={(next) => navigate(next)} onLogout={() => void logout()} queueCount={queueCount}>
    {page === 'dashboard' && user.role === 'admin' && <Suspense fallback={<div className="panel" role="status">Memuat dashboard...</div>}><Dashboard shipments={visibleShipments} /></Suspense>}
    {page === 'dashboard' && user.role === 'surveyor' && <SurveyorHome shipments={visibleShipments} onOpen={(id) => navigate('detail', id)} onNew={() => navigate('wizard')} onContinue={(id) => navigate('wizard', id)} />}
    {page === 'shipments' && user.role === 'surveyor' && <SurveyorHome shipments={visibleShipments} onOpen={(id) => navigate('detail', id)} onNew={() => navigate('wizard')} onContinue={(id) => navigate('wizard', id)} />}
    {page === 'queue' && user.role === 'admin' && <AdminQueue shipments={visibleShipments} onOpen={(id) => navigate('detail', id)} />}
    {page === 'master' && user.role === 'admin' && <MasterTracking shipments={visibleShipments} user={user} notify={notify} onOpen={(id) => navigate('detail', id)} onEdit={(id) => navigate('edit', id)} onChanged={refresh} />}
    {page === 'users' && user.role === 'admin' && <UserManagement />}
    {page === 'detail' && selected && <ShipmentDetail shipment={selected} user={user} onBack={() => navigate(user.role === 'admin' ? 'queue' : 'shipments')} onContinue={() => navigate('wizard', selected.id)} onEdit={() => navigate('edit', selected.id)} onChange={refresh} notify={notify} />}
    {page === 'edit' && selected && user.role === 'admin' && <ShipmentEditor shipment={selected} user={user} onCancel={() => navigate('detail', selected.id)} onSaved={(id, bastNeedsReview, changed) => { refresh(); navigate('detail', id); notify(bastNeedsReview ? 'Periksa kembali BAST Kosong yang tersimpan setelah perubahan data.' : changed ? 'Perubahan shipment tersimpan.' : 'Tidak ada perubahan untuk disimpan.'); }} />}
    {page === 'wizard' && user.role === 'surveyor' && <ShipmentWizard user={user} shipment={selectedId ? selected ?? undefined : undefined} onCancel={() => navigate('shipments')} onSaved={(id) => { refresh(); navigate('detail', id); notify('Shipment berhasil disimpan.'); }} />}
    {page === 'settings' && user.role === 'admin' && <SettingsPage />}
    {toast && <Toast message={toast} />}
  </AppShell>;
}

export default App;
