import { useState, type FormEvent } from 'react';
import { ArrowLeft, ArrowRight, KeyRound, LockKeyhole, Mail, ShieldCheck } from 'lucide-react';
import { APP_NAME } from '@/config/app';
import { registerSurveyor, requestPasswordReset, signInWithEmail } from '@/services/auth';
import { isFirebaseConfigured } from '@/services/firebase';
import type { User } from '@/types';

type Mode = 'login' | 'register' | 'reset';
type LoginRole = 'ADMIN' | 'SURVEYOR';

export function Login({ onLogin, authError = '' }: { onLogin: (user: User) => void | Promise<void>; authError?: string }) {
  const [mode, setMode] = useState<Mode>('login');
  const [loginRole, setLoginRole] = useState<LoginRole>('SURVEYOR');
  const [npp, setNpp] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const changeMode = (next: Mode) => {
    setMode(next);
    setError('');
    setMessage('');
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    setMessage('');
    if (!isFirebaseConfigured) {
      setError('Firebase belum dikonfigurasi. Lengkapi environment variables terlebih dahulu.');
      return;
    }

    setBusy(true);
    try {
      if (mode === 'login') {
        await onLogin(await signInWithEmail(email, password, loginRole));
      } else if (mode === 'register') {
        if (password !== confirmPassword) throw new Error('Konfirmasi password tidak sama.');
        if (password.length < 10) throw new Error('Password minimal 10 karakter.');
        await onLogin(await registerSurveyor({ npp, name, email, password }));
      } else {
        await requestPasswordReset(email);
        setMessage('Jika email terdaftar, tautan reset password akan dikirim.');
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Permintaan tidak dapat diproses. Silakan coba kembali.');
    } finally {
      setBusy(false);
    }
  };

  const title = mode === 'login'
    ? loginRole === 'ADMIN' ? 'Login Admin' : 'Login Surveyor'
    : mode === 'register' ? 'Daftar akun Surveyor' : 'Atur ulang password';
  const description = mode === 'login'
    ? 'Masuk menggunakan email dan password akun CoalTrack.'
    : mode === 'register'
      ? 'Buat akun Surveyor. Role Surveyor ditetapkan oleh aturan keamanan Firestore.'
      : 'Masukkan email akun untuk menerima tautan pengaturan password.';

  return <main className="login-page">
    <div className="login-frame">
      <section className="login-brand-panel">
        <div className="login-brand-lockup">
          <div className="login-brand-mark"><img src="/logo-coaltrack-icon.png" alt="" /></div>
          <div className="login-brand-wordmark"><strong>CoalTrack</strong><span>COAL SHIPMENT MONITORING</span></div>
        </div>
        <p className="login-brand-eyebrow">PORTAL OPERASIONAL TERPADU</p>
        <h1>Monitoring shipment, lebih terarah.</h1>
        <p className="login-brand-description">Kelola pelaporan dan pantau perjalanan shipment coal dalam satu ruang kerja yang aman dan terhubung.</p>
        <div className="login-trust"><ShieldCheck size={18} /><span>Akses pegawai dengan hak yang dibatasi aturan Firestore</span></div>
        <div className="login-brand-footer">{APP_NAME}</div>
      </section>

      <section className="login-panel">
        <div className="login-copy">
          <p className="eyebrow">{mode === 'login' ? 'AKSES PEGAWAI' : mode === 'register' ? 'PENDAFTARAN SURVEYOR' : 'BANTUAN AKUN'}</p>
          <h2>{title}</h2>
          <p className="muted">{description}</p>
        </div>

        {mode === 'login' && <div className="login-role-picker" role="group" aria-label="Pilih halaman login">
          <button type="button" aria-pressed={loginRole === 'ADMIN'} onClick={() => setLoginRole('ADMIN')}>Login Admin</button>
          <button type="button" aria-pressed={loginRole === 'SURVEYOR'} onClick={() => setLoginRole('SURVEYOR')}>Login Surveyor</button>
        </div>}

        <form className="login-form" onSubmit={(event) => void submit(event)}>
          {mode === 'register' && <>
            <label htmlFor="register-name">Nama lengkap</label>
            <input id="register-name" autoComplete="name" maxLength={120} placeholder="Masukkan nama lengkap" value={name} onChange={(event) => setName(event.target.value)} required />
            <label htmlFor="register-npp">NPP</label>
            <input id="register-npp" autoComplete="off" maxLength={20} placeholder="Masukkan NPP" value={npp} onChange={(event) => setNpp(event.target.value.toUpperCase())} required />
          </>}

          <label htmlFor={mode === 'register' ? 'register-email' : 'login-email'}>Email</label>
          <input
            id={mode === 'register' ? 'register-email' : 'login-email'}
            type="email"
            autoComplete="email"
            maxLength={254}
            placeholder="nama@email.com"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />

          {mode !== 'reset' && <>
            <label htmlFor="login-password">{mode === 'register' ? 'Buat password' : 'Password'}</label>
            <input
              id="login-password"
              type="password"
              autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
              minLength={mode === 'register' ? 10 : undefined}
              placeholder={mode === 'register' ? 'Minimal 10 karakter' : 'Masukkan password'}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />
          </>}

          {mode === 'register' && <>
            <label htmlFor="confirm-password">Konfirmasi password</label>
            <input id="confirm-password" type="password" autoComplete="new-password" minLength={10} placeholder="Ulangi password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} required />
          </>}

          {authError && <p className="login-feedback error" role="alert">{authError}</p>}
          {error && <p className="login-feedback error" role="alert">{error}</p>}
          {message && <p className="login-feedback success" role="status">{message}</p>}
          <button className="button primary wide login-submit" type="submit" disabled={busy}>
            {mode === 'login'
              ? <><LockKeyhole size={17} /> Masuk ke CoalTrack</>
              : mode === 'register'
                ? <><KeyRound size={17} /> Daftar akun Surveyor</>
                : <><Mail size={17} /> Kirim tautan reset</>}
            {!busy && <ArrowRight size={16} />}
            {busy && <span className="login-spinner" aria-hidden="true" />}
          </button>
        </form>

        <div className="login-links">
          {mode === 'login' ? <>
            <button type="button" onClick={() => changeMode('reset')}>Lupa password?</button>
            <span>Belum punya akun?</span>
            <button type="button" onClick={() => changeMode('register')}>Daftar Surveyor <ArrowRight size={14} /></button>
          </> : <button type="button" onClick={() => changeMode('login')}><ArrowLeft size={14} /> Kembali ke login</button>}
        </div>
        <p className="login-security"><ShieldCheck size={14} /> Role Admin dibatasi pada NPP yang ditetapkan; pendaftaran umum hanya membuat akun Surveyor.</p>
        <p className="login-storage-notice">Progress tersimpan di browser ini dan dipisah per akun. Data tidak tersinkron ke perangkat lain dan dapat hilang jika data browser dihapus.</p>
      </section>
    </div>
  </main>;
}
