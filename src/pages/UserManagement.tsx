import { useCallback, useEffect, useState } from 'react';
import { RefreshCw, ShieldCheck, UserRoundCog } from 'lucide-react';
import { PageIntro } from '@/components/PageIntro';
import { listSurveyors, setSurveyorActive, type SurveyorRecord } from '@/services/auth';

export function UserManagement() {
  const [surveyors, setSurveyors] = useState<SurveyorRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingUid, setSavingUid] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const refresh = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setSurveyors(await listSurveyors());
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Daftar Surveyor gagal dimuat.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  const changeAccess = async (surveyor: SurveyorRecord) => {
    setSavingUid(surveyor.uid);
    setError('');
    setNotice('');
    try {
      await setSurveyorActive(surveyor.uid, !surveyor.isActive);
      setNotice(`Akses Surveyor ${surveyor.npp} berhasil ${surveyor.isActive ? 'dinonaktifkan' : 'diaktifkan'}.`);
      await refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Status akses gagal disimpan.');
    } finally {
      setSavingUid(null);
    }
  };

  return <>
    <PageIntro title="Manajemen Pengguna" description="Tinjau profil Surveyor dan atur status aksesnya." />
    <section className="panel user-list-panel">
      <div className="panel-heading">
        <div><h3>Profil Surveyor</h3><p>Akun dibuat melalui pendaftaran mandiri dan disimpan di Firestore.</p></div>
        <button className="button secondary small" type="button" onClick={() => void refresh()} disabled={loading}>
          <RefreshCw size={14} /> Muat ulang
        </button>
      </div>
      {error && <p className="login-feedback error" role="alert">{error}</p>}
      {notice && <p className="login-feedback success" role="status">{notice}</p>}
      {loading ? <p className="muted" role="status">Memuat daftar Surveyor...</p> : surveyors.length === 0
        ? <p className="muted">Belum ada profil Surveyor yang terdaftar.</p>
        : <div className="table-wrap">
          <table className="user-table">
            <thead><tr><th>NPP / Nama</th><th>Role</th><th>Status akun</th><th>Akses</th></tr></thead>
            <tbody>{surveyors.map((surveyor) => <tr key={surveyor.uid}>
              <td><strong>{surveyor.npp}</strong><span>{surveyor.name}</span></td>
              <td>Surveyor</td>
              <td>
                <span className={`employee-status ${surveyor.isActive ? 'active' : 'disabled'}`}>
                  <ShieldCheck size={13} /> {surveyor.isActive ? 'Aktif' : 'Dinonaktifkan'}
                </span>
              </td>
              <td>
                <button
                  className={`button small ${surveyor.isActive ? 'secondary' : 'primary'}`}
                  type="button"
                  disabled={savingUid === surveyor.uid}
                  onClick={() => void changeAccess(surveyor)}
                >
                  <UserRoundCog size={14} /> {surveyor.isActive ? 'Nonaktifkan' : 'Aktifkan'}
                </button>
              </td>
            </tr>)}</tbody>
          </table>
        </div>}
    </section>
  </>;
}
