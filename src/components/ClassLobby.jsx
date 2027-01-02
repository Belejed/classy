import SavedAgenda from './SavedAgenda';
import React, { useState, useRef, lazy, Suspense } from 'react';
import { dbService, isSuperAdmin, isClassBlocked } from '../utils/db';
import { getRoleDisplayName } from '../utils/permissions';
import toast from 'react-hot-toast';
import ModalPortal from './ModalPortal';
import { readAgenda } from '../utils/agendaCache';
const SuperadminDashboardModal = lazy(() => import('./SuperadminDashboardModal'));
import {
  Plus, CalendarDays, ChevronDown, Users, ArrowRight, Copy, Check, X, BookOpen,
  LogOut, Clock, AlertCircle, RefreshCw, Lock, Mail, ShieldAlert
} from 'lucide-react';

export default function ClassLobby({ 
  currentUser, 
  classes = [], 
  classLoadError = '',
  agendaFallback = false,
  classesLoading = false,
  onSelectClass, 
  onRefreshClasses, 
  onCancelJoinRequest,
  onOpenProfile,
  onLogout 
}) {
  const [showJoinModal, setShowJoinModal] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showSuperadminModal, setShowSuperadminModal] = useState(false);
  const [createdClassInfo, setCreatedClassInfo] = useState(null);

  // Gabung kelas Form State
  const previewRequest = useRef(0);
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [previewClass, setPreviewClass] = useState(null);
  const [isCheckingCode, setIsCheckingCode] = useState(false);
  const [isJoining, setIsJoining] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);

  // Buat kelas Form State
  const [newClassName, setNewClassName] = useState('');
  const [newClassId, setNewClassId] = useState('TI-3A');
  const [newLecturer, setNewLecturer] = useState('');
  const [newPeriod, setNewPeriod] = useState('2026/2027 Ganjil');
  const [creatorRole, setCreatorRole] = useState('komti'); // 'komti' | 'lecturer'
  const [isCreating, setIsCreating] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [blockingClassId, setBlockingClassId] = useState(null);

  // Determine greeting based on local time
  const hour = new Date().getHours();
  const greeting = hour < 11 ? 'Selamat pagi' : hour < 15 ? 'Selamat siang' : hour < 18 ? 'Selamat sore' : 'Selamat malam';
  const isSuper = isSuperAdmin(currentUser);
  const canJoin = !classesLoading && !classLoadError && (!classes.length || isSuper);
  const saved = !classLoadError && !classesLoading && readAgenda(currentUser?.uid).length > 0;
  const orderedClasses = [...classes].sort((a,b) =>
    Number(a.membershipStatus === 'pending' || isClassBlocked(a)) -
    Number(b.membershipStatus === 'pending' || isClassBlocked(b)));
  const firstName = currentUser?.displayName ? currentUser.displayName.split(' ')[0] : 'Mahasiswa';

  // Handle checking join code
  const handleCheckCode = async (code) => {
    const request = ++previewRequest.current;
    setJoinCodeInput(code.toUpperCase());
    setPreviewClass(null);
    setIsCheckingCode(code.trim().length >= 5);
    if (code.trim().length < 5) return;
    try {
      const preview = await dbService.classes.previewByCode(code.trim());
      if (request === previewRequest.current) setPreviewClass(preview);
    } catch {
      if (request === previewRequest.current) setPreviewClass(null);
    } finally {
      if (request === previewRequest.current) setIsCheckingCode(false);
    }
  };

  const handleConfirmJoin = async () => {
    if (!joinCodeInput.trim()) return;
    if (previewClass && previewClass.isBlocked && !isSuperAdmin(currentUser)) {
      toast.error('Kelas ini saat ini diblokir. Hubungi arya@exars.my.id untuk meminta aktivasi.');
      return;
    }
    setIsJoining(true);
    try {
      const joined = await dbService.classes.joinByCode(
        currentUser.uid,
        currentUser.email,
        currentUser.displayName,
        joinCodeInput.trim(),
        'student',
        currentUser.phoneNumber || ''
      );
      setShowJoinModal(false);
      setJoinCodeInput('');
      setPreviewClass(null);
      await onRefreshClasses();

      if (joined.membershipStatus === 'pending') {
        toast.success(`Permintaan terkirim! Mohon tunggu persetujuan Komti/Dosen untuk masuk ke ${joined.name}.`, { duration: 5000 });
      } else {
        toast.success(`Berhasil bergabung ke ${joined.name}!`);
        onSelectClass(joined);
      }
    } catch (err) {
      toast.error(err.message || 'Gagal bergabung ke kelas');
    } finally {
      setIsJoining(false);
    }
  };

  const handleToggleBlock = async (classId, newBlockedState) => {
    setBlockingClassId(classId);
    const toastId = toast.loading(newBlockedState ? 'Memblokir kelas...' : 'Membuka blokir kelas...');
    try {
      await dbService.classes.updateBlockStatus(classId, newBlockedState);
      await onRefreshClasses();
      toast.success(newBlockedState ? 'Kelas berhasil diblokir!' : 'Kelas berhasil dibuka blokirnya / diaktifkan!', { id: toastId });
    } catch (err) {
      toast.error(err.message || 'Gagal memperbarui status kelas', { id: toastId });
    } finally {
      setBlockingClassId(null);
    }
  };

  const handleCancelRequest = async (classId) => {
    if (!onCancelJoinRequest) return;
    setIsCancelling(true);
    try {
      await onCancelJoinRequest(classId);
    } finally {
      setIsCancelling(false);
    }
  };

  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    if (!newClassName.trim()) {
      toast.error('Nama kelas wajib diisi');
      return;
    }
    setIsCreating(true);
    try {
      const created = await dbService.classes.create(
        currentUser.uid,
        currentUser.email,
        currentUser.displayName,
        {
          name: newClassName.trim(),
          classIdentifier: newClassId.trim(),
          lecturer: newLecturer.trim(),
          academicPeriod: newPeriod.trim(),
          creatorRole,
          phoneNumber: currentUser.phoneNumber || ''
        }
      );
      toast.success('Kelas baru berhasil dibuat!');
      setCreatedClassInfo(created);
      await onRefreshClasses();
    } catch (err) {
      toast.error(err.message || 'Gagal membuat kelas');
    } finally {
      setIsCreating(false);
    }
  };

  const handleCopyCode = (code) => {
    navigator.clipboard.writeText(code);
    setCopiedCode(true);
    toast.success('Kode kelas disalin ke clipboard!');
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const actionStyle = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-2xl px-4 py-2 text-sm font-semibold';
  const primary = actionStyle + ' bg-slate-900 text-white';
  const secondary = actionStyle + ' bg-white text-slate-800 hover:bg-slate-100';

  return (
    <div className="classy-lobby classy-canvas min-h-screen font-sans">
      <header className="classy-chrome border-b">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-2 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2 text-xl font-bold tracking-tight">
            <img src="/icon-192.png" alt="" className="h-8 w-8"/>Classy
          </div>
          <div className="flex min-w-0 items-center gap-1">
            {isSuper && <button type="button" className="p-2 text-sm font-semibold" onClick={()=>setShowSuperadminModal(true)}>Admin</button>}
            <button type="button" onClick={onOpenProfile} aria-label="Buka profil" className="flex min-w-0 items-center gap-2 rounded-full p-2 text-sm font-semibold">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[var(--cl-lilac)]">{firstName[0]?.toUpperCase()}</span>
              <span className="hidden max-w-40 truncate sm:block">{currentUser.displayName}</span>
            </button>
            <button type="button" aria-label="Keluar" title="Keluar" onClick={onLogout} className="grid h-11 w-11 shrink-0 place-items-center rounded-full hover:bg-slate-100">
              <LogOut size={18}/>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-7 sm:px-6 sm:py-10">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0 break-words">
            <p className="text-sm font-medium text-slate-600">{greeting}, {firstName}</p>
            <h1 className="mt-1 text-3xl font-bold tracking-tight">Ruang kelas</h1>
          </div>
          {canJoin && <div className="flex flex-wrap gap-2">
            <button type="button" className={primary} onClick={()=>{
              handleCheckCode('');
              setShowJoinModal(true);
            }}><Plus size={17}/>Gabung kelas</button>
            <button type="button" className={secondary} onClick={()=>{
              setNewClassName('');
              setNewLecturer('');
              setCreatedClassInfo(null);
              setShowCreateModal(true);
            }}>Buat kelas</button>
          </div>}
        </div>

        {classesLoading ? (
          <div role="status" className="rounded-3xl bg-white p-6 text-sm">Memuat kelas…</div>
        ) : classLoadError ? (
          <section className="rounded-3xl bg-white p-5 sm:p-7">
            <h2 className="flex items-center gap-2 text-lg font-bold">
              <AlertCircle size={20} className="text-amber-700"/>Kelas belum bisa dimuat
            </h2>
            <p role="alert" className="mt-2 text-sm">{classLoadError}</p>
            <button type="button" className={primary+' mt-4'} onClick={()=>onRefreshClasses()}>
              <RefreshCw size={16}/>Coba lagi
            </button>
            {agendaFallback && <SavedAgenda uid={currentUser.uid}/>}
          </section>
        ) : !classes.length ? (
          <section className="rounded-3xl bg-white p-6">
            <h2 className="text-lg font-bold">Belum ada kelas</h2>
            <p className="mt-2 text-sm text-slate-600">Pilih Gabung kelas dan masukkan kode dari Komti atau dosen.</p>
            <button type="button" className={secondary+' mt-3'} onClick={()=>onRefreshClasses()}>
              <RefreshCw size={16}/>Muat ulang
            </button>
          </section>
        ) : (
          <div className={classes.length>1 ? 'grid gap-4 md:grid-cols-2' : 'grid gap-4'}>
            {orderedClasses.map(cls=>{
              const pending = cls.membershipStatus==='pending';
              const blocked = isClassBlocked(cls);
              const color = pending ? 'bg-[var(--cl-gold)]' : blocked ? 'bg-rose-100' : 'bg-[var(--cl-blue)]';
              return (
                <article key={cls.id} className="flex min-w-0 flex-col rounded-3xl bg-white p-3">
                  <div className={color+' flex-1 rounded-2xl p-5 sm:p-6'}>
                    <div className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                      {pending ? <><Clock size={17}/>Menunggu persetujuan</> : blocked ?
                        <><Lock size={17}/>Akses dibatasi</> : <><BookOpen size={17}/>Semester {cls.activeSemester ?? 1}</>}
                    </div>
                    <h2 className="mt-3 break-words text-2xl font-bold tracking-tight">{cls.name}</h2>
                    {pending ? <p className="mt-2 text-sm">Komti atau dosen perlu menyetujui permintaanmu.</p> : (
                      <>
                        <p className="mt-1 break-words text-sm">{[cls.classIdentifier,cls.academicPeriod].filter(Boolean).join(' · ')}</p>
                        <p className="mt-2 break-words text-sm">{cls.lecturer}</p>
                      </>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-3 p-3 pb-1 pt-4">
                    {pending ? <>
                      <button type="button" disabled={isCancelling} onClick={()=>handleCancelRequest(cls.id)} className={actionStyle+' text-rose-700 disabled:opacity-50'}>
                        Batalkan permintaan
                      </button>
                      <button type="button" className={primary} onClick={()=>onRefreshClasses()}><RefreshCw size={16}/>Cek status</button>
                    </> : <>
                      <div className="flex flex-wrap items-center gap-3 text-sm">
                        <span>{getRoleDisplayName(cls.userRole)}</span>
                        <span className="flex items-center gap-1"><Users size={16}/>{cls.memberCount} anggota</span>
                      </div>
                      <div className="flex flex-wrap gap-2 max-sm:w-full">
                        {isSuper && <button type="button" className={secondary} disabled={blockingClassId===cls.id}
                          onClick={()=>handleToggleBlock(cls.id,!blocked)}>
                          {blockingClassId===cls.id ? 'Memproses…' : blocked ? 'Buka blokir' : 'Blokir'}
                        </button>}
                        {blocked && !isSuper ? (
                          <a href={`mailto:arya@exars.my.id?subject=${encodeURIComponent(`Permintaan Buka Blokir Kelas: ${cls.name} (${cls.classIdentifier || ''})`)}&body=${encodeURIComponent(`Halo Superadmin Arya,\n\nSaya ingin meminta pembukaan blokir / verifikasi kelas berikut di Classy:\n- Nama Kelas: ${cls.name}\n- Kode/Rombel: ${cls.classIdentifier || '-'}\n- Dosen: ${cls.lecturer || '-'}\n- Pemohon: ${currentUser?.displayName || '-'} (${currentUser?.email || '-'})\n\nMohon bantuannya untuk membuka blokir kelas ini agar mahasiswa dapat mengaksesnya. Terima kasih.`)}`}
                            className={primary+' flex-1'}><Mail size={16}/>Hubungi admin</a>
                        ) : (
                          <button type="button" className={primary+' flex-1 whitespace-nowrap'} onClick={()=>onSelectClass(cls)}>
                            Masuk kelas <ArrowRight size={17}/>
                          </button>
                        )}
                      </div>
                    </>}
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {saved && <details className="group mt-4 rounded-3xl bg-white p-5">
          <summary className="flex cursor-pointer list-none items-center gap-3 font-semibold">
            <CalendarDays size={19}/>Agenda tersimpan
            <ChevronDown className="ml-auto group-open:rotate-180" size={18}/>
          </summary>
          <SavedAgenda uid={currentUser.uid}/>
        </details>}
      </main>

      {/* MODAL 1: JOIN CLASS */}
      {showJoinModal && (
        <ModalPortal onClose={() => setShowJoinModal(false)} maxWidth="max-w-md">
          <div className="bg-white border border-[#E2E8F0] rounded-3xl w-full p-6 space-y-5 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-2 border-b border-[#F1F5F9]">
              <h3 className="font-bold text-base text-[#0F172A]">Gabung kelas</h3>
              <button 
                onClick={() => setShowJoinModal(false)} 
                className="min-w-[40px] min-h-[40px] flex items-center justify-center p-2 rounded-xl text-[#94A3B8] hover:text-[#0F172A] hover:bg-slate-100 transition-colors cursor-pointer"
                title="Tutup"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-4">
              <div className="space-y-1">
                <label htmlFor="join-code" className="text-xs font-semibold text-[#334155]">Kode kelas</label>
                <input
                  type="text"
                  id="join-code"
                  maxLength={32}
                  placeholder="Contoh A7K29P"
                  value={joinCodeInput}
                  onChange={(e) => handleCheckCode(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-[#CBD5E1] text-center font-mono font-bold tracking-widest text-lg uppercase text-[#0F172A] focus:outline-none focus:border-[#0F172A]"
                />
              </div>

              {/* Class Preview Card */}
              {isCheckingCode && (
                <p className="text-xs text-center text-[#64748B]">Mengecek kode kelas...</p>
              )}

              {!isCheckingCode && !previewClass && joinCodeInput.trim().length >= 5 && (
                <p role="alert" className="text-sm text-rose-700">Kode belum bisa diverifikasi. Periksa kode atau koneksi internet.</p>
              )}
              {previewClass && (
                <div className="p-4 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-2 animate-in fade-in">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold uppercase text-[#64748B]">Kelas ditemukan</span>
                    {previewClass.isBlocked && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 border border-rose-200 flex items-center gap-1">
                        <Lock size={10} />
                        <span>Terblokir</span>
                      </span>
                    )}
                  </div>
                  <div className="space-y-1">
                    <h4 className="font-bold text-sm text-[#0F172A]">{previewClass.name}</h4>
                    <p className="text-xs text-[#475569]">{[previewClass.classIdentifier,previewClass.academicPeriod].filter(Boolean).join(' · ')}</p>
                  </div>

                  {previewClass.isBlocked && !isSuperAdmin(currentUser) && (
                    <div className="mt-2 p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-[11px] text-rose-800 space-y-1">
                      <p className="font-semibold flex items-center gap-1 text-rose-700">
                        <AlertCircle size={13} className="shrink-0" />
                        <span>Kelas Belum Diaktivasi</span>
                      </p>
                      <p className="leading-relaxed">
                        Kelas ini diblokir atau belum disetujui Superadmin. Silakan hubungi Arya di <strong className="font-mono">arya@exars.my.id</strong>.
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowJoinModal(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-[#64748B] hover:bg-[#F1F5F9]"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={!previewClass || isJoining || (previewClass.isBlocked && !isSuperAdmin(currentUser))}
                onClick={handleConfirmJoin}
                className="px-4 py-2 rounded-xl bg-[#0F172A] text-white text-xs font-semibold hover:bg-[#1E293B] disabled:opacity-50 shadow-xs cursor-pointer"
              >
                {isJoining ? 'Mengirim…' : 'Gabung kelas'}
              </button>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* MODAL 2: CREATE CLASS */}
      {showCreateModal && (
        <ModalPortal onClose={() => setShowCreateModal(false)} maxWidth="max-w-md">
          <div className="bg-white border border-[#E2E8F0] rounded-3xl w-full p-6 space-y-5 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-2 border-b border-[#F1F5F9]">
              <h3 className="font-bold text-base text-[#0F172A]">
                {createdClassInfo ? (isClassBlocked(createdClassInfo) ? 'Permintaan Terkirim' : 'Kelas Berhasil Dibuat') : 'Buat kelas'}
              </h3>
              <button 
                onClick={() => setShowCreateModal(false)} 
                className="min-w-[40px] min-h-[40px] flex items-center justify-center p-2 rounded-xl text-[#94A3B8] hover:text-[#0F172A] hover:bg-slate-100 transition-colors cursor-pointer"
                title="Tutup"
              >
                <X size={18} />
              </button>
            </div>

            {createdClassInfo ? (
              <div className="space-y-4 text-center py-2">
                {isClassBlocked(createdClassInfo) ? (
                  <>
                    <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center mx-auto border border-amber-200">
                      <Clock size={24} />
                    </div>

                    <div className="space-y-1">
                      <h4 className="font-bold text-lg text-[#0F172A]">{createdClassInfo.name}</h4>
                      <p className="text-xs text-[#64748B]">{createdClassInfo.classIdentifier || 'Rombel Baru'}</p>
                    </div>

                    <div className="p-3.5 rounded-2xl bg-amber-50/80 border border-amber-200 text-left space-y-1.5">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-amber-800">
                        <ShieldAlert size={14} className="text-amber-600 shrink-0" />
                        <span>Menunggu Persetujuan Admin</span>
                      </div>
                      <p className="text-[11px] text-amber-700 leading-relaxed">
                        Email notifikasi telah otomatis dikirimkan ke <strong className="font-mono">arya@exars.my.id</strong>. Ruang kelas ini otomatis diblokir sampai disetujui / diaktivasi oleh Superadmin.
                      </p>
                    </div>

                    <div className="p-4 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-1">
                      <span className="text-[11px] font-semibold text-[#64748B] block">Kode Undangan Kelas</span>
                      <div className="flex items-center justify-center gap-2">
                        <span className="font-mono font-extrabold text-2xl tracking-widest text-[#0F172A]">
                          {createdClassInfo.joinCode}
                        </span>
                        <button
                          onClick={() => handleCopyCode(createdClassInfo.joinCode)}
                          className="p-1.5 rounded-lg border border-[#CBD5E1] text-[#475569] hover:bg-white"
                          title="Salin kode"
                        >
                          {copiedCode ? <Check size={16} className="text-emerald-600" /> : <Copy size={16} />}
                        </button>
                      </div>
                      <p className="text-[10px] text-[#64748B] pt-1">
                        Simpan kode ini. Anggota dapat bergabung setelah kelas dibuka blokirnya oleh Superadmin.
                      </p>
                    </div>

                    <div className="space-y-2 pt-2">
                      <a
                        href={`mailto:arya@exars.my.id?subject=${encodeURIComponent(`Pengajuan Aktivasi Kelas: ${createdClassInfo.name}`)}&body=${encodeURIComponent(`Halo Superadmin Arya,\n\nSaya telah membuat kelas baru di Classy:\n- Nama Kelas: ${createdClassInfo.name}\n- Kode: ${createdClassInfo.joinCode}\n- Pembuat: ${currentUser?.displayName || '-'} (${currentUser?.email || '-'})\n\nMohon bantuannya untuk menyetujui dan membuka blokir kelas ini. Terima kasih!`)}`}
                        className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 shadow-xs transition-colors cursor-pointer"
                      >
                        <Mail size={14} />
                        <span>Kirim Email Konfirmasi ke arya@exars.my.id</span>
                      </a>
                      <button
                        type="button"
                        onClick={() => {
                          setShowCreateModal(false);
                          setCreatedClassInfo(null);
                        }}
                        className="w-full py-2 rounded-xl text-xs font-semibold text-[#64748B] hover:bg-[#F1F5F9] transition-colors cursor-pointer"
                      >
                        Selesai & Kembali ke Lobby
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto">
                      <Check size={24} />
                    </div>

                    <div className="space-y-1">
                      <h4 className="font-bold text-lg text-[#0F172A]">{createdClassInfo.name}</h4>
                      <p className="text-xs text-[#64748B]">{createdClassInfo.classIdentifier}</p>
                    </div>

                    <div className="p-4 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-1">
                      <span className="text-[11px] font-semibold text-[#64748B] block">Kode kelas</span>
                      <div className="flex items-center justify-center gap-2">
                        <span className="font-mono font-extrabold text-2xl tracking-widest text-[#0F172A]">
                          {createdClassInfo.joinCode}
                        </span>
                        <button
                          onClick={() => handleCopyCode(createdClassInfo.joinCode)}
                          className="p-1.5 rounded-lg border border-[#CBD5E1] text-[#475569] hover:bg-white"
                          title="Salin kode"
                        >
                          {copiedCode ? <Check size={16} className="text-emerald-600" /> : <Copy size={16} />}
                        </button>
                      </div>
                      <p className="text-[10px] text-[#64748B] pt-1">
                        Share this code with your classmates so they can join.
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setShowCreateModal(false);
                        onSelectClass(createdClassInfo);
                      }}
                      className="w-full py-2.5 rounded-xl bg-[#0F172A] text-white text-xs font-semibold hover:bg-[#1E293B] shadow-xs cursor-pointer"
                    >
                      Masuk kelas
                    </button>
                  </>
                )}
              </div>
            ) : (
              <form onSubmit={handleCreateSubmit} className="space-y-3.5">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#334155]">Nama kelas</label>
                  <input
                    type="text"
                    placeholder="Contoh Pemrograman Web"
                    value={newClassName}
                    onChange={(e) => setNewClassName(e.target.value)}
                    required
                    className="w-full px-3.5 py-2 rounded-xl border border-[#CBD5E1] text-xs text-[#0F172A] focus:outline-none focus:border-[#0F172A]"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#334155]">Peran Anda di Kelas Ini</label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setCreatorRole('komti')}
                      className={`p-2.5 rounded-xl border text-left transition-all ${
                        creatorRole === 'komti'
                          ? 'border-[#0F172A] bg-[#F8FAFC] ring-1 ring-[#0F172A]'
                          : 'border-[#CBD5E1] bg-white hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 font-bold text-xs text-[#0F172A]">
                        <span>👑</span>
                        <span>Komti (Admin)</span>
                      </div>
                      <p className="text-[10px] text-[#64748B] mt-0.5">Ketua kelas / pengurus</p>
                    </button>
                    <button
                      type="button"
                      onClick={() => setCreatorRole('lecturer')}
                      className={`p-2.5 rounded-xl border text-left transition-all ${
                        creatorRole === 'lecturer'
                          ? 'border-[#0F172A] bg-[#F8FAFC] ring-1 ring-[#0F172A]'
                          : 'border-[#CBD5E1] bg-white hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 font-bold text-xs text-[#0F172A]">
                        <span>🎓</span>
                        <span>Dosen (Lecturer)</span>
                      </div>
                      <p className="text-[10px] text-[#64748B] mt-0.5">Dosen pengajar mata kuliah</p>
                    </button>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#334155]">Kode rombel</label>
                  <input
                    type="text"
                    placeholder="Contoh TI-3A"
                    value={newClassId}
                    onChange={(e) => setNewClassId(e.target.value)}
                    required
                    className="w-full px-3.5 py-2 rounded-xl border border-[#CBD5E1] text-xs text-[#0F172A] focus:outline-none focus:border-[#0F172A]"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#334155]">Dosen pengajar</label>
                  <input
                    type="text"
                    placeholder="Contoh Pak Budi Raharjo, M.T."
                    value={newLecturer}
                    onChange={(e) => setNewLecturer(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-[#CBD5E1] text-xs text-[#0F172A] focus:outline-none focus:border-[#0F172A]"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#334155]">Periode akademik</label>
                  <input
                    type="text"
                    placeholder="Contoh 2026/2027 Ganjil"
                    value={newPeriod}
                    onChange={(e) => setNewPeriod(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-[#CBD5E1] text-xs text-[#0F172A] focus:outline-none focus:border-[#0F172A]"
                  />
                </div>

                {/* Admin Approval Notice */}
                <div className="p-3 rounded-xl bg-amber-50/90 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 space-y-1">
                  <div className="flex items-center gap-1.5 font-bold text-amber-800 dark:text-amber-300">
                    <ShieldAlert size={14} className="text-amber-600 dark:text-amber-400 shrink-0" />
                    <span>Konfirmasi Admin Diperlukan</span>
                  </div>
                  <p className="text-[11px] leading-relaxed text-amber-700 dark:text-amber-300/90">
                    Setiap pembuatan kelas baru akan otomatis dikonfirmasi via email ke <strong>arya@exars.my.id</strong> dan berstatus terblokir sementara hingga disetujui oleh Superadmin.
                  </p>
                </div>

                <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#F1F5F9]">
                  <button
                    type="button"
                    onClick={() => setShowCreateModal(false)}
                    className="px-4 py-2 rounded-xl text-xs font-semibold text-[#64748B] hover:bg-[#F1F5F9]"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={isCreating}
                    className="px-4 py-2 rounded-xl bg-[#0F172A] text-white text-xs font-semibold hover:bg-[#1E293B] shadow-xs disabled:opacity-50"
                  >
                    {isCreating ? 'Membuat…' : 'Buat kelas'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </ModalPortal>
      )}

      {/* MODAL 3: SUPERADMIN COMMAND CENTER */}
      {showSuperadminModal && (
        <Suspense fallback={null}>
          <SuperadminDashboardModal
            currentUser={currentUser}
            isOpen={showSuperadminModal}
            onClose={() => setShowSuperadminModal(false)}
            onSelectClass={onSelectClass}
            onRefreshParentClasses={onRefreshClasses}
          />
        </Suspense>
      )}

    </div>
  );
}
