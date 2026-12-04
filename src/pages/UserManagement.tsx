import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Copy, Plus, RefreshCw, ShieldCheck, UserRoundCog } from 'lucide-react';
import { PageIntro } from '@/components/PageIntro';
import { createEmployee, listEmployees, updateEmployee, type EmployeeRecord } from '@/services/auth';

const ADMIN_NPPS = new Set(['B827994', 'B827995', 'B827996']);

export function UserManagement() {
  const [employees, setEmployees] = useState<EmployeeRecord[]>([]);
  const [npp, setNpp] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<'ADMIN' | 'SURVEYOR'>('SURVEYOR');
  const [activation, setActivation] = useState<{ npp: string; code: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const refresh = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setEmployees(await listEmployees());
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Daftar pegawai gagal dimuat.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  const addEmployee = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');
    setActivation(null);
    try {
      const code = await createEmployee({ npp: npp.trim().toUpperCase(), name: name.trim(), email: email.trim(), role });
      setActivation({ npp: npp.trim().toUpperCase(), code });
      setNpp('');
      setName('');
      setEmail('');
      await refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Pegawai gagal ditambahkan.');
    } finally {
      setSaving(false);
    }
  };

  const changeEmployee = async (employee: EmployeeRecord, updates: { role?: 'ADMIN' | 'SURVEYOR'; isActive?: boolean }) => {
    setError('');
    setNotice('');
    try {
      await updateEmployee(employee.npp, updates);
      setNotice(`Perubahan akun ${employee.npp} berhasil disimpan.`);
      await refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Perubahan akun gagal disimpan.');
    }
  };

  const copyActivationCode = async () => {
    if (!activation) return;
    try {
      await navigator.clipboard.writeText(activation.code);
      setNotice('Kode aktivasi berhasil disalin.');
    } catch {
      setError('Kode tidak dapat disalin otomatis. Salin kode yang ditampilkan secara manual.');
    }
  };

  return <>
    <PageIntro title="Manajemen Pengguna" description="Atur identitas pegawai, role, dan status akses CoalTrack." />
    <section className="user-management-grid">
      <form className="panel user-create-panel" onSubmit={(event) => void addEmployee(event)}>
        <div className="panel-heading"><div><h3>Tambah pegawai</h3><p>Akun hanya dapat diaktivasi dengan kode yang dibuat Admin.</p></div><div className="metric-icon"><Plus size={18} /></div></div>
        <div className="user-form-grid">
          <label>NPP<input value={npp} onChange={(event) => setNpp(event.target.value.toUpperCase())} maxLength={20} autoComplete="off" required /></label>
          <label>Nama pegawai<input value={name} onChange={(event) => setName(event.target.value)} maxLength={120} required /></label>
          <label>Email pegawai<input type="email" value={email} onChange={(event) => setEmail(event.target.value)} maxLength={254} autoComplete="email" required /></label>
          <label>Role<select value={role} onChange={(event) => setRole(event.target.value as 'ADMIN' | 'SURVEYOR')}><option value="SURVEYOR">Surveyor</option><option value="ADMIN" disabled={!ADMIN_NPPS.has(npp.trim().toUpperCase())}>Admin (khusus tiga NPP)</option></select></label>
        </div>
        <button className="button primary" type="submit" disabled={saving}><Plus size={16} /> {saving ? 'Menyimpan...' : 'Tambah pegawai'}</button>
        {activation && <div className="activation-code-box" role="status">
          <strong>Kode aktivasi untuk {activation.npp}</strong>
          <p>Berikan kode ini langsung kepada pegawai. Kode hanya ditampilkan sekali.</p>
          <code>{activation.code}</code>
          <button type="button" className="button secondary small" onClick={() => void copyActivationCode()}><Copy size={14} /> Salin kode</button>
        </div>}
      </form>

      <section className="panel user-list-panel">
        <div className="panel-heading"><div><h3>Daftar pegawai</h3><p>Perubahan role dan status langsung diterapkan oleh server.</p></div><button className="button secondary small" type="button" onClick={() => void refresh()} disabled={loading}><RefreshCw size={14} /> Muat ulang</button></div>
        {error && <p className="login-feedback error" role="alert">{error}</p>}
        {notice && <p className="login-feedback success" role="status">{notice}</p>}
        {loading ? <p className="muted" role="status">Memuat daftar pegawai...</p> : employees.length === 0 ? <p className="muted">Belum ada data pegawai.</p> : <div className="table-wrap">
          <table className="user-table">
            <thead><tr><th>NPP / Nama</th><th>Email</th><th>Role</th><th>Status akun</th><th>Akses</th></tr></thead>
            <tbody>{employees.map((employee) => <tr key={employee.npp}>
              <td><strong>{employee.npp}</strong><span>{employee.name}</span></td>
              <td>{employee.email}</td>
              <td><select aria-label={`Role ${employee.npp}`} value={employee.role} onChange={(event) => void changeEmployee(employee, { role: event.target.value as 'ADMIN' | 'SURVEYOR' })}><option value="ADMIN" disabled={!ADMIN_NPPS.has(employee.npp)}>Admin (khusus tiga NPP)</option><option value="SURVEYOR">Surveyor</option></select></td>
              <td><span className={`employee-status ${employee.activationStatus}`}><ShieldCheck size={13} /> {employee.activationStatus === 'active' ? 'Aktif' : employee.activationStatus === 'disabled' ? 'Dinonaktifkan' : 'Belum aktivasi'}</span></td>
              <td><button className={`button small ${employee.isActive ? 'secondary' : 'primary'}`} type="button" onClick={() => void changeEmployee(employee, { isActive: !employee.isActive })}><UserRoundCog size={14} /> {employee.isActive ? 'Nonaktifkan' : 'Aktifkan'}</button></td>
            </tr>)}</tbody>
          </table>
        </div>}
      </section>
    </section>
  </>;
}
