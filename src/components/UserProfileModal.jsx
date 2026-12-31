import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  X, 
  User, 
  Phone, 
  Mail, 
  Bell, 
  Lock, 
  LogOut, 
  Edit2,
  Check,
  AlertCircle,
  CheckCircle2,
  RefreshCw,
  Send,
  Sparkles
} from 'lucide-react';
import toast from 'react-hot-toast';
import { authService, dbService, isSuperAdmin, DEFAULT_NOTIFICATION_PREFERENCES } from '../utils/db';
import ProfileCard from './ProfileCard';
import ModalPortal from './ModalPortal';

export default function UserProfileModal({
  tasks,
  currentUser,
  currentClass,
  onClose,
  onLogout,
  onUpdateUser,
  onOpenChangelog
}) {
  const [fullName, setFullName] = useState(currentUser?.displayName || '');
  const [phoneNumber, setPhoneNumber] = useState(currentUser?.phoneNumber || '+62 ');
  const [isEditingContact, setIsEditingContact] = useState(false);
  const [prefs, setPrefs] = useState(currentUser?.notificationPreferences || DEFAULT_NOTIFICATION_PREFERENCES);
  const [isSaving, setIsSaving] = useState(false);

  // Email change state
  const [isChangingEmail, setIsChangingEmail] = useState(false);
  const [newEmail, setNewEmail] = useState('');
  const [confirmNewEmail, setConfirmNewEmail] = useState('');
  const [isUpdatingEmail, setIsUpdatingEmail] = useState(false);
  const [emailChangeStatus, setEmailChangeStatus] = useState(null); // { type: 'pending' | 'success', email: string, message: string }

  const togglePref = (key) => {
    setPrefs(prev => ({
      ...prev,
      [key]: !prev[key]
    }));
  };

  const handleSaveProfile = async () => {
    setIsSaving(true);
    try {
      const updated = await authService.updateProfile({
        fullName: fullName.trim(),
        phoneNumber: phoneNumber.trim(),
        notificationPreferences: prefs
      });
      if (currentClass?.id && currentUser?.uid) {
        dbService.classes.syncMemberPhone(currentClass.id, currentUser.uid, phoneNumber.trim()).catch(() => {});
      }
      toast.success('Pengaturan profil & notifikasi disimpan!');
      if (onUpdateUser) onUpdateUser(updated);
      setIsEditingContact(false);
    } catch (err) {
      toast.error('Gagal menyimpan profil: ' + err.message);
    } finally {
      setIsSaving(false);
    }
  };

  const handleUpdateEmail = async (e) => {
    e?.preventDefault();
    const clean = newEmail.trim().toLowerCase();
    const confirmClean = confirmNewEmail.trim().toLowerCase();

    if (!clean || !clean.includes('@') || !clean.includes('.')) {
      toast.error('Masukkan alamat email baru yang valid');
      return;
    }

    if (clean === currentUser?.email?.toLowerCase()) {
      toast.error('Email baru sama dengan email yang digunakan saat ini');
      return;
    }

    if (clean !== confirmClean) {
      toast.error('Konfirmasi email baru tidak cocok');
      return;
    }

    setIsUpdatingEmail(true);
    try {
      const res = await authService.updateEmail(clean);
      const isPendingConfirm = !!res?.user?.new_email || res?.user?.email !== clean;

      if (isPendingConfirm) {
        setEmailChangeStatus({
          type: 'pending',
          email: clean,
          message: `Tautan verifikasi telah dikirim ke ${clean}. Silakan periksa kotak masuk (inbox) atau spam pada email baru Anda dan klik tautan untuk mengaktifkan email baru.`
        });
        toast.success(`Tautan verifikasi telah dikirim ke ${clean}!`, { duration: 6000 });
      } else {
        // Updated immediately without email confirmation required
        setEmailChangeStatus({
          type: 'success',
          email: clean,
          message: `Email akun Anda berhasil diperbarui menjadi ${clean}.`
        });
        if (currentUser?.uid) {
          await dbService.classes.syncMemberEmail(currentUser.uid, clean);
        }
        if (onUpdateUser) {
          onUpdateUser({
            ...currentUser,
            email: clean
          });
        }
        toast.success('Alamat email berhasil diperbarui!');
        setIsChangingEmail(false);
        setNewEmail('');
        setConfirmNewEmail('');
      }
    } catch (err) {
      console.error('Update email error:', err);
      toast.error(err.message || 'Gagal mengubah email');
    } finally {
      setIsUpdatingEmail(false);
    }
  };

  const userInitial = currentUser?.displayName ? currentUser.displayName[0].toUpperCase() : 'U';

  const navigate = useNavigate();

  const [settings, setSettings] = useState(false);
  if (!settings) return <ProfileCard key={currentClass?.id || 'lobby'} user={currentUser} room={currentClass}
    tasks={tasks} onClose={onClose} onSettings={() => setSettings(true)}/>;

  return (
    <ModalPortal onClose={onClose} maxWidth="max-w-md">
      <div className="bg-white border border-slate-200 text-slate-900 rounded-3xl w-full p-6 space-y-5 shadow-2xl max-h-[90vh] overflow-y-auto">
        
        {/* Header */}
        <div className="flex items-center justify-between pb-2 border-b border-slate-100">
          <h3 className="font-bold text-base text-slate-900"><button onClick={() => setSettings(false)}>← Profil saya</button></h3>
          <button 
            onClick={onClose} 
            className="min-w-[40px] min-h-[40px] flex items-center justify-center p-2 rounded-xl text-slate-400 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
            title="Tutup"
          >
            <X size={18} />
          </button>
        </div>

        {/* Profile Header Box */}
        <div className="flex items-center gap-4 p-4 rounded-2xl bg-slate-50 border border-slate-200/80">
          <div className="w-14 h-14 rounded-2xl bg-slate-900 text-white flex items-center justify-center font-bold text-xl shrink-0 shadow-2xs">
            {userInitial}
          </div>
          <div className="min-w-0 flex-1">
            <h4 className="font-bold text-base text-slate-900 truncate">
              {currentUser?.displayName || 'Student'}
            </h4>
            <p className="text-xs text-slate-500 truncate">{currentUser?.email}</p>
            <div className="flex items-center gap-2 flex-wrap mt-1">
              <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-slate-200 text-slate-800 inline-block">
                {isSuperAdmin(currentUser) 
                  ? '⚡ Superadmin (Ghost Mode)' 
                  : (currentClass?.userRole === 'komti' || currentClass?.userRole === 'coordinator' 
                      ? '👑 Komti' 
                      : (currentClass?.userRole === 'lecturer' ? '🎓 Dosen' : '👤 Mahasiswa'))}
              </span>
              <button
                type="button"
                onClick={() => {
                  setIsChangingEmail(prev => !prev);
                  setEmailChangeStatus(null);
                }}
                className="text-[11px] font-semibold text-indigo-600 hover:text-indigo-800 hover:underline flex items-center gap-1 cursor-pointer"
              >
                <Edit2 size={11} />
                <span>{isChangingEmail ? 'Tutup Ganti Email' : 'Ganti Email'}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Change Email Card / Form */}
        {isChangingEmail && (
          <div className="p-4 rounded-2xl border-2 border-indigo-200/80 bg-indigo-50/30 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="font-bold text-xs uppercase tracking-wider text-indigo-950 flex items-center gap-1.5">
                <Mail size={13} className="text-indigo-600" />
                <span>Ganti Alamat Email Akun</span>
              </h4>
              <button
                type="button"
                onClick={() => {
                  setIsChangingEmail(false);
                  setEmailChangeStatus(null);
                  setNewEmail('');
                  setConfirmNewEmail('');
                }}
                className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
                title="Tutup"
              >
                <X size={14} />
              </button>
            </div>

            {emailChangeStatus && (
              <div className={`p-3 rounded-xl text-xs space-y-1 ${
                emailChangeStatus.type === 'pending'
                  ? 'bg-amber-50 border border-amber-200 text-amber-900'
                  : 'bg-emerald-50 border border-emerald-200 text-emerald-900'
              }`}>
                <div className="flex items-center gap-1.5 font-bold">
                  {emailChangeStatus.type === 'pending' ? (
                    <>
                      <AlertCircle size={14} className="text-amber-600 shrink-0" />
                      <span>Menunggu Konfirmasi Email</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 size={14} className="text-emerald-600 shrink-0" />
                      <span>Email Berhasil Diperbarui</span>
                    </>
                  )}
                </div>
                <p className="text-[11px] leading-relaxed">{emailChangeStatus.message}</p>
              </div>
            )}

            <form onSubmit={handleUpdateEmail} className="space-y-3 pt-1">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#334155] block">
                  Email Saat Ini
                </label>
                <input
                  type="text"
                  value={currentUser?.email || ''}
                  disabled
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-100 text-xs text-slate-500 font-medium cursor-not-allowed"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#334155] block">
                  Alamat Email Baru
                </label>
                <input
                  type="email"
                  required
                  placeholder="contoh: nama.baru@gmail.com"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] bg-white text-xs sm:text-sm text-[#0F172A] placeholder-[#94A3B8] focus:outline-none focus:border-[#0F172A] focus:ring-2 focus:ring-[#0F172A]/10 shadow-2xs transition-all font-medium"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#334155] block">
                  Konfirmasi Email Baru
                </label>
                <input
                  type="email"
                  required
                  placeholder="Ulangi alamat email baru"
                  value={confirmNewEmail}
                  onChange={(e) => setConfirmNewEmail(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] bg-white text-xs sm:text-sm text-[#0F172A] placeholder-[#94A3B8] focus:outline-none focus:border-[#0F172A] focus:ring-2 focus:ring-[#0F172A]/10 shadow-2xs transition-all font-medium"
                />
              </div>

              <p className="text-[10px] text-slate-500 leading-relaxed">
                Email baru akan digunakan untuk login ke Classy dan menerima notifikasi tugas serta pengumuman kelas.
              </p>

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setIsChangingEmail(false);
                    setEmailChangeStatus(null);
                    setNewEmail('');
                    setConfirmNewEmail('');
                  }}
                  className="flex-1 py-2.5 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 text-xs font-semibold transition-colors cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isUpdatingEmail}
                  className="flex-1 py-2.5 rounded-xl bg-[#0F172A] hover:bg-[#1E293B] text-white text-xs font-semibold shadow-xs disabled:opacity-50 transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {isUpdatingEmail ? (
                    <>
                      <RefreshCw size={13} className="animate-spin" />
                      <span>Menyimpan...</span>
                    </>
                  ) : (
                    <>
                      <Send size={13} />
                      <span>Simpan Email Baru</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Contact Information (WhatsApp Number) */}
        <div className="p-4 rounded-2xl border border-slate-200 space-y-2.5">
          <div className="flex items-center justify-between">
            <h4 className="font-bold text-xs uppercase tracking-wider text-[#475569]">
              Contact Information
            </h4>
            <button
              onClick={() => setIsEditingContact(!isEditingContact)}
              className="text-xs font-bold text-[#0F172A] hover:underline flex items-center gap-1"
            >
              <Edit2 size={12} />
              <span>{isEditingContact ? 'Cancel' : 'Edit'}</span>
            </button>
          </div>

          {isEditingContact ? (
            <div className="space-y-3 pt-1">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#334155] flex items-center gap-1.5">
                  <User size={13} className="text-[#64748B]" />
                  <span>Full Name</span>
                </label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Masukkan nama lengkap"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] bg-white text-xs sm:text-sm text-[#0F172A] placeholder-[#94A3B8] focus:outline-none focus:border-[#0F172A] focus:ring-2 focus:ring-[#0F172A]/10 shadow-2xs transition-all font-medium"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#334155] flex items-center gap-1.5">
                  <Phone size={13} className="text-[#64748B]" />
                  <span>WhatsApp Number</span>
                </label>
                <input
                  type="tel"
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                  placeholder="e.g. +628123456789"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] bg-white text-xs sm:text-sm text-[#0F172A] placeholder-[#94A3B8] focus:outline-none focus:border-[#0F172A] focus:ring-2 focus:ring-[#0F172A]/10 shadow-2xs transition-all font-mono font-medium"
                />
              </div>

              <button
                onClick={handleSaveProfile}
                disabled={isSaving}
                className="w-full py-2.5 rounded-xl bg-[#0F172A] text-white text-xs font-semibold hover:bg-[#1E293B] shadow-xs disabled:opacity-50 transition-all flex items-center justify-center gap-1.5 cursor-pointer mt-1"
              >
                {isSaving ? 'Menyimpan...' : 'Save Contact'}
              </button>
            </div>
          ) : (
            <div className="flex items-center justify-between text-xs pt-1">
              <span className="text-[#64748B]">WhatsApp:</span>
              <span className="font-mono font-bold text-[#0F172A]">{phoneNumber || 'Not set'}</span>
            </div>
          )}

          <p className="text-[10px] text-[#94A3B8]">
            Your phone number is only used for class notifications and is not publicly visible to other students.
          </p>
        </div>

        {/* WhatsApp Notification Settings */}
        <div className="p-4 rounded-2xl border border-[#E2E8F0] space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="font-bold text-xs uppercase tracking-wider text-[#475569]">
              Notifications
            </h4>
            <span className="text-[10px] text-[#64748B]">WhatsApp Alerts</span>
          </div>

          <div className="space-y-2 pt-1 text-xs">
            {/* Master Toggle */}
            <label className="flex items-center justify-between py-1 cursor-pointer font-bold text-[#0F172A] border-b border-[#F1F5F9]">
              <span>WhatsApp Notifications</span>
              <input
                type="checkbox"
                checked={prefs.whatsappEnabled}
                onChange={() => togglePref('whatsappEnabled')}
                className="w-4 h-4 rounded text-[#0F172A] focus:ring-0 cursor-pointer"
              />
            </label>

            {/* Sub Toggles */}
            <label className="flex items-center justify-between py-1 cursor-pointer text-[#475569]">
              <span>Assignment Updates</span>
              <input
                type="checkbox"
                checked={prefs.assignmentUpdates}
                onChange={() => togglePref('assignmentUpdates')}
                disabled={!prefs.whatsappEnabled}
                className="w-4 h-4 rounded text-[#0F172A] focus:ring-0 cursor-pointer disabled:opacity-30"
              />
            </label>

            <label className="flex items-center justify-between py-1 cursor-pointer text-[#475569]">
              <span>New Announcements</span>
              <input
                type="checkbox"
                checked={prefs.newAnnouncements}
                onChange={() => togglePref('newAnnouncements')}
                disabled={!prefs.whatsappEnabled}
                className="w-4 h-4 rounded text-[#0F172A] focus:ring-0 cursor-pointer disabled:opacity-30"
              />
            </label>

            <label className="flex items-center justify-between py-1 cursor-pointer text-[#475569]">
              <span>Upcoming Deadlines</span>
              <input
                type="checkbox"
                checked={prefs.upcomingDeadlines}
                onChange={() => togglePref('upcomingDeadlines')}
                disabled={!prefs.whatsappEnabled}
                className="w-4 h-4 rounded text-[#0F172A] focus:ring-0 cursor-pointer disabled:opacity-30"
              />
            </label>

            <label className="flex items-center justify-between py-1 cursor-pointer text-[#475569]">
              <span>Schedule Changes</span>
              <input
                type="checkbox"
                checked={prefs.scheduleChanges}
                onChange={() => togglePref('scheduleChanges')}
                disabled={!prefs.whatsappEnabled}
                className="w-4 h-4 rounded text-[#0F172A] focus:ring-0 cursor-pointer disabled:opacity-30"
              />
            </label>

            <label className="flex items-center justify-between py-1 cursor-pointer text-[#475569]">
              <span>Important Class Information</span>
              <input
                type="checkbox"
                checked={prefs.importantClassInfo}
                onChange={() => togglePref('importantClassInfo')}
                disabled={!prefs.whatsappEnabled}
                className="w-4 h-4 rounded text-[#0F172A] focus:ring-0 cursor-pointer disabled:opacity-30"
              />
            </label>
          </div>

          <button
            onClick={handleSaveProfile}
            disabled={isSaving}
            className="w-full py-2 rounded-xl bg-[#F1F5F9] hover:bg-[#E2E8F0] text-xs font-semibold text-[#0F172A] transition-colors mt-2"
          >
            {isSaving ? 'Saving...' : 'Update Notification Settings'}
          </button>
        </div>

        {/* Account Section: Email, Password & Logout */}
        <div className="pt-2 border-t border-slate-100 flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2.5">
            <button
              onClick={() => {
                setIsChangingEmail(true);
                setEmailChangeStatus(null);
              }}
              className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 cursor-pointer flex items-center gap-1"
            >
              <Mail size={12} />
              <span>Ganti Email</span>
            </button>
            <span className="text-slate-300">·</span>
            <button
              onClick={() => {
                onClose();
                navigate('/reset-password');
              }}
              className="text-xs font-semibold text-slate-500 hover:text-slate-900 cursor-pointer flex items-center gap-1"
            >
              <Lock size={12} />
              <span>Ganti Kata Sandi</span>
            </button>
            {onOpenChangelog && (
              <>
                <span className="text-slate-300">·</span>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenChangelog();
                  }}
                  className="text-xs font-bold text-sky-600 hover:text-sky-800 cursor-pointer flex items-center gap-1"
                >
                  <Sparkles size={12} className="text-amber-500" />
                  <span>Apa yang Baru?</span>
                </button>
              </>
            )}
          </div>

          <button
            onClick={onLogout}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
          >
            <LogOut size={13} />
            <span>Keluar</span>
          </button>
        </div>

      </div>
    </ModalPortal>
  );
}
