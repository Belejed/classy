import ChangeTemporaryPasswordModal from './ChangeTemporaryPasswordModal';
import './login.css';
import {normalizeNim,deviceLoginEmail,rememberDeviceLogin,temporaryPassword} from '../utils/nim';
import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { authService, getFriendlyAuthErrorMessage } from '../utils/db';
import { resetActivityEpoch } from '../utils/sessionTimeout';
import toast from 'react-hot-toast';
import {
  ArrowRight,
  ArrowLeft,
  IdCard,
  Mail,
  Lock,

  CheckCircle2,
  KeyRound,
  RotateCcw,
  Eye,
  EyeOff
} from 'lucide-react';

export default function Auth({ onAuthSuccess, initialMode = 'login' }) {
  const navigate = useNavigate();
  const location = useLocation();

  const [mode, setMode] = useState(() => {
    if (location.pathname === '/reset-password') return 'update_password';
    if (location.pathname === '/forgot-password') return 'forgot';
    return initialMode;
  }); // 'login' | 'forgot' | 'reset_sent' | 'update_password'

  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  // Form Fields
  const [email, setEmail] = useState('');
  const [nim, setNim] = useState('');
  const [staff,setStaff] = useState(false);
  const [needsEmail,setNeedsEmail] = useState(false);
  const [saveShortcut,setSaveShortcut] = useState(false);
  const [quotaLimited,setQuotaLimited] = useState(false);
  const [password, setPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');

  const [changing,setChanging]=useState(false);
  const [firstLogin,setFirstLogin]=useState(false);

  async function requestNim(id,pass,newPassword) {
    const response=await fetch('/api/nim-login',{
      method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({nim:id,password:pass,newPassword})
    });
    if (response.status===429) throw Error('Terlalu banyak percobaan. Coba lagi dalam satu menit.');
    if (response.status===401) throw Error('NIM atau password salah. Periksa kembali atau hubungi Komti.');
    return response;
  }

  async function finishActivation(next) {
    const response=await requestNim(normalizeNim(nim),password,next);
    if (response.status===400) throw Error('Password ditolak. Pilih password lain yang lebih kuat.');
    if (!response.ok || !(await response.json()).email) throw Error('Password belum bisa disimpan. Coba lagi.');
  }

  // Sync mode with route changes
  useEffect(() => {
    if (location.pathname === '/reset-password') {
      setMode('update_password');
    } else if (location.pathname === '/forgot-password') {
      setMode(previous=>previous==='reset_sent' ? previous : 'forgot');
    } else if (location.pathname === '/login') {
      setMode('login');
    }
  }, [location.pathname]);

  // Detect recovery event or URL hash / query on load
  useEffect(() => {
    const hash = window.location.hash || '';
    const search = window.location.search || '';
    if (
      hash.includes('type=recovery') ||
      hash.includes('reset') ||
      hash.includes('oobCode') ||
      search.includes('type=recovery') ||
      search.includes('mode=resetPassword') ||
      search.includes('oobCode')
    ) {
      setMode('update_password');
      if (location.pathname !== '/reset-password') {
        navigate('/reset-password' + search + hash, { replace: true });
      }
    }
  }, [location.pathname,navigate]);

  const handleSendResetEmail = async (e) => {
    if (e) e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) {
      toast.error('Masukkan alamat email terdaftar');
      return;
    }

    setLoading(true);
    try {
      await authService.resetPassword(cleanEmail);
      toast.success('Tautan reset password berhasil dikirim!');
      setMode('reset_sent');
    } catch (err) {
      console.error('Reset password error:', err);
      toast.error(getFriendlyAuthErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const handleUpdatePassword = async (e) => {
    e.preventDefault();
    if (newPassword.length < 6) {
      toast.error('Password baru minimal 6 karakter');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      toast.error('Konfirmasi password tidak cocok');
      return;
    }

    setLoading(true);
    try {
      // Check if URL contains Firebase oobCode (from email reset link)
      const searchParams = new URLSearchParams(window.location.search);
      const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, '?'));
      const oobCode = searchParams.get('oobCode') || hashParams.get('oobCode') || searchParams.get('code') || hashParams.get('code');

      if (oobCode) {
        await authService.confirmPasswordReset(oobCode, newPassword);
        toast.success('Password berhasil diperbarui! Silakan login dengan password baru.');
        setMode('login');
        navigate('/login');
        return;
      }

      // If user is already authenticated in session
      const currentUser = await authService.getCurrentUser();
      if (currentUser) {
        await authService.updatePassword(newPassword);
        toast.success('Password berhasil diperbarui!');
        if (onAuthSuccess) {
          onAuthSuccess(currentUser);
        } else {
          navigate('/lobby');
        }
        return;
      }

      toast.error('Tautan reset password tidak valid atau kedaluwarsa. Silakan minta tautan baru.');
    } catch (err) {
      console.error('Update password error:', err);
      const msg = err.message || '';
      if (msg.toLowerCase().includes('session') || msg.toLowerCase().includes('token') || msg.toLowerCase().includes('code') || msg.toLowerCase().includes('expired')) {
        toast.error('Tautan pemulihan tidak valid atau kedaluwarsa. Silakan minta tautan baru di Lupa Password.');
      } else {
        toast.error(msg || 'Gagal memperbarui password');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);

    try {
      if (mode === 'login') {
        let cleanEmail = email.trim().toLowerCase();
        const cleanPass = password.trim();
        if (!cleanPass) throw Error('Masukkan password.');
        if (!staff) {
          const id=normalizeNim(nim);
          if (!id) throw Error('Periksa kembali format NIM.');
          if (cleanPass.toUpperCase()===id || cleanPass==='123456') {
            if (firstLogin) throw Error('Masukkan password sementara unik dari admin.');
            setPassword('');
            setShowPassword(false);
            setFirstLogin(true);
            return;
          }
          const localEmail=temporaryPassword(cleanPass)?'':deviceLoginEmail(id,cleanPass);
          let result={email:localEmail};
          if (!localEmail) {
            const response=await requestNim(id,cleanPass);
            if (response.status>=500) {
              setQuotaLimited(response.headers.get('x-classy-diagnostic')==='directory-quota');
              setShowPassword(false);
              if (temporaryPassword(cleanPass)) throw Error('Aktivasi sedang terganggu. Coba lagi nanti.');
              setNeedsEmail(true);
              setStaff(true);
              return;
            }
            result=response.ok && response.headers.get('content-type')?.includes('application/json')
              ? await response.json() : {};
          }
          if (result.changeRequired) {
            setPassword(cleanPass);
            setShowPassword(false);
            setChanging(true);
            return;
          }
          if (!result.email) throw Error('Login NIM gagal.');
          cleanEmail=result.email;
        }

        if (staff && temporaryPassword(cleanPass)) throw Error('Gunakan NIM untuk mengaktifkan akun.');
        const nowEpoch = Date.now().toString();
        try {
          localStorage.setItem('classy_last_login_epoch', nowEpoch);
          sessionStorage.setItem('classy_last_login_epoch', nowEpoch);
          resetActivityEpoch();
          if (cleanPass === '123456') {
            localStorage.setItem('classy_must_change_temp_password', 'true');
            sessionStorage.setItem('classy_must_change_temp_password', 'true');
          } else {
            localStorage.removeItem('classy_must_change_temp_password');
            sessionStorage.removeItem('classy_must_change_temp_password');
          }
        } catch {}

        let user;
        try {
          user = await authService.login(cleanEmail, cleanPass);
        } catch (loginErr) {
          try {
            localStorage.removeItem('classy_last_login_epoch');
            sessionStorage.removeItem('classy_last_login_epoch');
            localStorage.removeItem('classy_must_change_temp_password');
            sessionStorage.removeItem('classy_must_change_temp_password');
          } catch {}
          if (!staff && loginErr.message?.includes('Email atau password salah'))
            throw Error('NIM atau password salah. Coba masuk dengan email terdaftar.');
          throw loginErr;
        }

        if (staff && needsEmail && saveShortcut && user?.email && user.email.toLowerCase()===cleanEmail) {
          if (!rememberDeviceLogin(nim,user.email))
            toast('NIM gagal disimpan. Periksa izin penyimpanan browser.');
        }
        toast.success(`Selamat datang kembali!`);
        if (onAuthSuccess) onAuthSuccess(user);
      }
    } catch (err) {
      toast.error(getFriendlyAuthErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  if (changing && mode==='login') return <ChangeTemporaryPasswordModal
    nim={normalizeNim(nim)} savePassword={finishActivation}
    onLogout={()=>{setChanging(false);setPassword('')}}
    onSuccess={()=>{setChanging(false);setFirstLogin(false);setPassword('');setShowPassword(false)}}/>;

  if (mode==='login') return (
    <main className="cl-login">
      <div className="cl-login-inner">
        <div className="cl-brand"><img src="/icon-192.png" alt=""/>Classy</div>
        <section className="cl-login-panel">
            <h1>{staff?'Masuk dengan email':'Masuk ke kelas'}</h1>
            <p>{staff?(needsEmail?(quotaLimited?'Kuota baca kelas habis. Lengkapi email akunmu untuk masuk. Data kelas bisa tertunda.':'Pencarian NIM sedang terganggu. Lengkapi email akunmu untuk masuk.'):'Gunakan email yang terdaftar di Classy.'):firstLogin?'Masukkan password sementara yang diberikan admin secara pribadi. Setelah masuk, kamu bisa langsung membuat password baru.':'Masuk dengan NIM dan password pribadi. Untuk akun baru, gunakan password sementara dari admin.'}</p>
            <form onSubmit={handleSubmit}>
              <fieldset disabled={loading}>
                <label htmlFor="login-id">{staff?'Email':'NIM'}</label>
                <div className="cl-field">
                  {staff?<Mail size={19}/>:<IdCard size={20}/>}
                  <input id="login-id" autoComplete="username" autoCapitalize="none" spellCheck={false}
                    type={staff?'email':'text'} value={staff?email:nim} required maxLength={staff?254:40}
                    onChange={e=>(staff?setEmail:setNim)(e.target.value)}
                    placeholder={staff?'Email terdaftar':'Nomor induk mahasiswa'}/>
                </div>
                <div className="cl-line">
                  <label htmlFor="login-password">Password</label>
                  <button type="button" onClick={()=>{setPassword('');navigate('/forgot-password')}}>Lupa password?</button>
                </div>
                <div className="cl-field">
                  <Lock size={18}/>
                  <input id="login-password" type={showPassword?'text':'password'} required
                    autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)} placeholder={firstLogin && !staff?'Password sementara dari admin':'Masukkan password'}/>
                  <button type="button" className="py-3" aria-label={showPassword?'Sembunyikan password':'Tampilkan password'}
                    onClick={()=>setShowPassword(!showPassword)}>{showPassword?<EyeOff size={19}/>:<Eye size={19}/>}</button>
                </div>
                {staff && needsEmail && <label className="cl-remember">
                  <input type="checkbox" checked={saveShortcut} onChange={e=>setSaveShortcut(e.target.checked)}/>
                  <span>Ingat NIM {normalizeNim(nim)} di browser pribadi ini agar berikutnya cukup pakai NIM dan password.</span>
                </label>}
                <button className="cl-submit">{loading?'Memproses…':!staff && nim.trim() && password.trim().toUpperCase()===normalizeNim(nim)?'Lanjutkan aktivasi':'Masuk'}</button>
                <button className="cl-alt" type="button" onClick={()=>{setFirstLogin(false);setNeedsEmail(false);setSaveShortcut(false);setStaff(!staff);setPassword('');setShowPassword(false)}}>
                  {staff?'Masuk dengan NIM':'Masuk dengan email'}
                </button>
              </fieldset>
            </form>
            <p className="cl-privacy">Kunjungan dan waktu aktif di kelas dicatat. Hanya Komti dan Wakomti yang bisa melihat laporan 30 hari terakhir.</p>
        </section>
      </div>
    </main>
  );

  return (
    <div className="min-h-screen w-full classy-canvas flex flex-col justify-between p-4 sm:p-6 font-sans">
      <div className="w-full max-w-md mx-auto my-auto py-6">
        <div className="bg-white border border-[#E2E8F0] rounded-3xl p-8 sm:p-10 shadow-sm space-y-6">
          {/* VIEW 3: FORGOT PASSWORD (REQUEST RESET LINK) */}
          {mode === 'forgot' && (
            <div className="space-y-5">
              <div className="space-y-1.5">
                <div className="w-11 h-11 rounded-2xl bg-slate-100 text-[#0F172A] flex items-center justify-center mb-3">
                  <KeyRound size={20} />
                </div>
                <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">
                  Reset password
                </h1>
                <p className="text-xs text-[#64748B] leading-relaxed">
                  Masukkan alamat email yang terdaftar pada akun Classy Anda. Kami akan mengirimkan tautan untuk membuat password baru.
                </p>
              </div>

              <form onSubmit={handleSendResetEmail} className="space-y-4">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#334155] block">Alamat Email</label>
                  <div className="relative">
                    <Mail size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#94A3B8]" />
                    <input
                      type="email"
                      placeholder="name@university.ac.id"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                      autoFocus
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck="false"
                      className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#CBD5E1] text-sm text-[#0F172A] placeholder-[#94A3B8] focus:outline-none focus:border-[#0F172A] transition-colors"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 px-4 rounded-xl bg-[#0F172A] text-white text-sm font-semibold hover:bg-[#1E293B] active:scale-[0.99] transition-all flex items-center justify-center gap-2 shadow-xs disabled:opacity-50 mt-2 cursor-pointer"
                >
                  <span>{loading ? 'Mengirim link...' : 'Kirim Tautan Reset Password'}</span>
                  {!loading && <ArrowRight size={15} />}
                </button>
              </form>

              <div className="pt-2 border-t border-[#F1F5F9] text-center">
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    navigate('/login');
                  }}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#475569] hover:text-[#0F172A] transition-colors cursor-pointer"
                >
                  <ArrowLeft size={14} />
                  <span>Kembali ke halaman Log in</span>
                </button>
              </div>
            </div>
          )}

          {/* VIEW 4: RESET LINK SENT CONFIRMATION */}
          {mode === 'reset_sent' && (
            <div className="space-y-4 text-center">
              <div className="w-14 h-14 rounded-3xl bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center mx-auto shadow-2xs">
                <CheckCircle2 size={28} />
              </div>

              <div className="space-y-1.5">
                <h2 className="text-xl font-bold tracking-tight text-[#0F172A]">
                  Tautan Telah Dikirim!
                </h2>
                <p className="text-xs text-[#64748B] leading-relaxed max-w-sm mx-auto">
                  Instruksi reset password telah dikirim ke <strong className="text-[#0F172A] font-mono">{email}</strong>.
                </p>
              </div>

              <div className="p-3.5 rounded-2xl bg-amber-50/70 border border-amber-200/80 text-[11px] text-amber-900 text-left space-y-1.5">
                <p className="font-bold flex items-center gap-1.5 text-amber-800">
                  <span>⚠️</span> Wajib Cek Folder SPAM / JUNK / PROMOSI:
                </p>
                <p className="leading-relaxed">
                  Email dikirim oleh sistem Google dengan pengirim <strong>noreply@noted-7deda.firebaseapp.com</strong>.
                </p>
                <p className="leading-relaxed">
                  Jika tidak ada di Inbox utama, buka folder <strong>Spam / Junk</strong> atau ketik <code className="bg-amber-100 px-1 py-0.5 rounded font-mono text-[10px]">in:spam noted-7deda</code> di pencarian Gmail Anda.
                </p>
              </div>

              <div className="p-3 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] text-[11px] text-[#475569] text-left space-y-1">
                <p className="font-semibold text-[#0F172A]">Langkah Selanjutnya:</p>
                <p>1. Buka email dari <strong>noreply@noted-7deda.firebaseapp.com</strong>.</p>
                <p>2. Klik link reset password di dalam email tersebut.</p>
                <p>3. Buat password baru Anda dan login kembali.</p>
              </div>

              <div className="space-y-2 pt-2">
                <button
                  type="button"
                  disabled={loading}
                  onClick={handleSendResetEmail}
                  className="w-full py-2.5 px-4 rounded-xl border border-[#CBD5E1] bg-white hover:bg-slate-50 text-[#0F172A] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                >
                  <RotateCcw size={13} className={loading ? 'animate-spin' : ''} />
                  <span>{loading ? 'Mengirim ulang...' : 'Kirim Ulang Email'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    navigate('/login');
                  }}
                  className="w-full py-2.5 px-4 rounded-xl bg-[#0F172A] text-white text-xs font-semibold hover:bg-[#1E293B] transition-colors cursor-pointer"
                >
                  Kembali ke Log in
                </button>
              </div>
            </div>
          )}

          {/* VIEW 5: UPDATE / SET NEW PASSWORD */}
          {mode === 'update_password' && (
            <div className="space-y-5">
              <div className="space-y-1.5">
                <div className="w-11 h-11 rounded-2xl bg-indigo-50 text-indigo-700 flex items-center justify-center mb-3">
                  <Lock size={20} />
                </div>
                <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">
                  Buat Password Baru
                </h1>
                <p className="text-xs text-[#64748B] leading-relaxed">
                  Silakan tentukan password baru yang aman untuk akun Classy Anda (minimal 6 karakter).
                </p>
              </div>

              <form onSubmit={handleUpdatePassword} className="space-y-4">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#334155] block">Password Baru</label>
                  <div className="relative">
                    <Lock size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#94A3B8]" />
                    <input
                      type="password"
                      placeholder="Minimal 6 karakter"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      required
                      autoFocus
                      className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#CBD5E1] text-sm text-[#0F172A] placeholder-[#94A3B8] focus:outline-none focus:border-[#0F172A] transition-colors"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#334155] block">Konfirmasi Password Baru</label>
                  <div className="relative">
                    <Lock size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#94A3B8]" />
                    <input
                      type="password"
                      placeholder="Ulangi password baru"
                      value={confirmNewPassword}
                      onChange={(e) => setConfirmNewPassword(e.target.value)}
                      required
                      className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#CBD5E1] text-sm text-[#0F172A] placeholder-[#94A3B8] focus:outline-none focus:border-[#0F172A] transition-colors"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 px-4 rounded-xl bg-[#0F172A] text-white text-sm font-semibold hover:bg-[#1E293B] active:scale-[0.99] transition-all flex items-center justify-center gap-2 shadow-xs disabled:opacity-50 mt-2 cursor-pointer"
                >
                  <span>{loading ? 'Menyimpan...' : 'Perbarui Password & Masuk'}</span>
                  {!loading && <ArrowRight size={15} />}
                </button>
              </form>

              <div className="pt-2 border-t border-[#F1F5F9] text-center">
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await authService.logout();
                    } catch {}
                    setMode('login');
                    navigate('/login');
                  }}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#475569] hover:text-[#0F172A] transition-colors cursor-pointer"
                >
                  <ArrowLeft size={14} />
                  <span>Batal & Kembali ke Log in</span>
                </button>
              </div>
            </div>
          )}

        </div>
      </div>

      {/* Minimal Footer */}
      <div className="w-full max-w-5xl mx-auto py-4 text-center text-xs text-[#94A3B8]">
        Classy · Modern College Class Portal
      </div>
    </div>
  );
}
