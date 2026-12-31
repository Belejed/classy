import ClassySelect from './ClassySelect';
import {useConfirmation} from './useConfirmation';
import ProfileCard from './ProfileCard';
import React, { useState } from 'react';
import {
  Users, Search, GraduationCap, UserCheck, Copy, Check, Mail, Settings, X, LogOut,
  History, Phone, Layers, KeyRound, MessageCircle, Flame
} from 'lucide-react';
import toast from 'react-hot-toast';
import ModalPortal from './ModalPortal';

import { isSuperAdminEmail, authService } from '../utils/db';
import {
  normalizeRole,
  isClassManager, 
  canDeleteAnything,
  getRoleDisplayName 
} from '../utils/permissions';

import { directory, filterMembers, roles } from '../utils/memberDirectory';

const action = 'inline-flex items-center justify-center gap-1.5 rounded-xl bg-white border border-stone-200 hover:bg-stone-50 text-xs font-semibold px-3 py-2.5 disabled:opacity-50';
const primary = 'rounded-xl bg-slate-900 text-white text-xs font-semibold px-4 py-3 disabled:opacity-50';

export default function ClassMembers({
  onOpenProfile,
  currentClass,
  currentUser,
  onUpdateMemberRole,
  onRemoveMember,
  onApproveMember,
  onDenyMember,
  onUpdateClassSettings,
  onNavigateTab
}) {
  const [ask,confirmation] = useConfirmation();
  const [profileId, setProfileId] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState('all'); // 'all' | 'pending' | 'komti' | 'vice_komti' | 'division_head' | 'lecturer' | 'student'
  const [sortBy, setSortBy] = useState('name_asc'); // 'name_asc' | 'name_desc' | 'role_hierarchy' | 'newest'
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedEmailId, setCopiedEmailId] = useState(null);
  const [copiedPhoneId, setCopiedPhoneId] = useState(null);
  const [processingId, setProcessingId] = useState(null);

  // Dedicated Reset Password Modal State
  const [resetTargetMember, setResetTargetMember] = useState(null);
  const [sendingReset, setSendingReset] = useState(false);
  const [resetSuccessInfo, setResetSuccessInfo] = useState(null);
  const [copiedWaMessage, setCopiedWaMessage] = useState(false);

  // Settings Modal State (Komti & Dosen only)
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [settingName, setSettingName] = useState('');
  const [settingClassIdentifier, setSettingClassIdentifier] = useState('');
  const [settingLecturer, setSettingLecturer] = useState('');
  const [settingAcademicPeriod, setSettingAcademicPeriod] = useState('');
  const [settingWaGroupLink, setSettingWaGroupLink] = useState('');
  const [savingSettings, setSavingSettings] = useState(false);

  // Superadmin is in ghost mode (never displayed in member list or counted)
  const rawMembers = currentClass?.members || [];

  const myRole = currentClass?.userRole || 'student';
  const isOwner = !!currentUser?.uid && currentClass?.ownerId === currentUser?.uid;
  const isManager = isClassManager(myRole, isOwner);
  const canKickMember = canDeleteAnything(myRole, isOwner);

  const [manageId,setManageId] = useState(null);
  const [nextRole,setNextRole] = useState('');
  const members = directory(rawMembers.filter(m => m && normalizeRole(m.role) !== 'superadmin' && !isSuperAdminEmail(m.email)),
    currentClass?.structure, currentUser?.uid, isManager);
  const approvedMembers = members.filter(m => m.status !== 'pending');
  const pendingMembers = members.filter(m => m.status === 'pending');
  const viewed = profileId && approvedMembers.find(m => m.userId === profileId);
  const managed = isManager && manageId && approvedMembers.find(m =>
    m.userId === manageId && manageId !== currentClass.ownerId && manageId !== currentUser.uid);
  const filteredMembers = filterMembers(members,searchQuery,roleFilter,sortBy);
  function changeFilter(value) {
    setRoleFilter(value);
  }

  const handleToggleUTS = async () => {
    if (!onUpdateClassSettings || !currentClass?.id) return;
    const isCurrentlyEnabled = Boolean(currentClass?.uts?.enabled);
    const newEnabled = !isCurrentlyEnabled;
    const toastId = toast.loading(newEnabled ? 'Mengaktifkan Mode Minggu UTS...' : 'Menonaktifkan Mode UTS...');
    try {
      await onUpdateClassSettings(currentClass.id, {
        uts: {
          ...(currentClass.uts || {}),
          enabled: newEnabled,
          title: currentClass?.uts?.title || 'Persiapan UTS Terpadu',
          banner: currentClass?.uts?.banner || '🔥 MINGGU UTS TELAH TIBA! Tetap semangat, jaga kesehatan, dan maksimalkan persiapan ujian! 🔥',
          updatedAt: new Date().toISOString()
        }
      });
      toast.success(newEnabled ? 'Mode UTS berhasil diaktifkan! Tema merah, sepanduk & tab UTS telah aktif.' : 'Mode UTS dinonaktifkan. Ruang kelas kembali normal.', { id: toastId });
    } catch (err) {
      console.error('Error toggling UTS:', err);
      toast.error(err.message || 'Gagal mengubah Mode UTS.', { id: toastId });
    }
  };

  const handleCopyCode = () => {
    if (!currentClass?.joinCode) return;
    navigator.clipboard.writeText(currentClass.joinCode);
    setCopiedCode(true);
    toast.success('Kode kelas disalin ke clipboard!');
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const handleCopyEmail = (email, id, e) => {
    if (e) e.stopPropagation();
    if (!email) return;
    navigator.clipboard.writeText(email);
    setCopiedEmailId(id);
    toast.success(`Email ${email} disalin!`);
    setTimeout(() => setCopiedEmailId(null), 2000);
  };

  const handleCopyPhone = (phone, id, e) => {
    if (e) e.stopPropagation();
    if (!phone) return;
    navigator.clipboard.writeText(phone);
    setCopiedPhoneId(id);
    toast.success(`No. WA ${phone} disalin!`);
    setTimeout(() => setCopiedPhoneId(null), 2000);
  };

  const handleCopyMemberList = async () => {
    if (!approvedMembers.length) {
      toast.error('Belum ada data anggota kelas.');
      return;
    }
    const lines = [
      `DAFTAR ANGGOTA KELAS: ${currentClass?.name || 'Classy'}`,
      `Total: ${approvedMembers.length} Orang`,
      `Tanggal: ${new Date().toLocaleDateString('id-ID', { dateStyle: 'full' })}`,
      '==================================================',
      ...approvedMembers.map((m, idx) => {
        const roleLabel = getRoleDisplayName(m.role);
        const wa = m.phoneNumber ? ` | WA: ${m.phoneNumber}` : '';
        return `${idx + 1}. ${m.name || 'Tanpa Nama'}${m.email ? ' ('+m.email+')' : ''}${wa} [${roleLabel}]`;
      })
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      toast.success(`Daftar ${approvedMembers.length} anggota disalin.`);
    } catch {
      toast.error('Tidak bisa menyalin daftar. Periksa izin clipboard.');
    }
  };

  const handleOpenResetModal = (member) => {
    setResetTargetMember(member);
    setResetSuccessInfo(null);
    setCopiedWaMessage(false);
  };

  const handleCloseResetModal = () => {
    if (sendingReset) return;
    setResetTargetMember(null);
    setResetSuccessInfo(null);
    setCopiedWaMessage(false);
  };

  const getWaResetNoticeText = (target) => {
    if (!target) return '';
    const studentName = target.name || target.email.split('@')[0];
    const email = target.email;
    const className = currentClass?.name || 'Kelas';
    const portalUrl = typeof window !== 'undefined' ? window.location.origin : 'https://classy.web.app';

    return `Halo *${studentName}*!\n\nPengurus kelas *${className}* telah mengirimkan *tautan perubahan kata sandi (reset password)* ke alamat email kamu:\n📧 *${email}*\n\n⚠️ *Penting*: Email dikirim dari *noreply@noted-7deda.firebaseapp.com*. Jika tidak ada di Kotak Masuk (Inbox), silakan periksa folder *Spam / Sampah* atau cari kata *noted-7deda* di aplikasi Gmail kamu.\n\nSetelah berhasil mengganti sandi, kamu bisa langsung login ke portal kelas di:\n🔗 ${portalUrl}\n\nTerima kasih! 🙏`;
  };

  const handleSendResetPassword = async () => {
    if (!resetTargetMember?.email) {
      toast.error('Anggota ini tidak memiliki alamat email yang valid.');
      return;
    }
    setSendingReset(true);
    const toastId = toast.loading(`Mengirim link perubahan password ke ${resetTargetMember.email}...`);
    try {
      await authService.resetPassword(resetTargetMember.email);
      setResetSuccessInfo({
        name: resetTargetMember.name || resetTargetMember.email.split('@')[0],
        email: resetTargetMember.email,
        phone: resetTargetMember.phoneNumber || ''
      });
      toast.success(`Tautan reset password berhasil dikirim ke ${resetTargetMember.email}!`, { id: toastId, duration: 5000 });
    } catch (err) {
      toast.error(err.message || 'Gagal mengirim email reset password', { id: toastId });
    } finally {
      setSendingReset(false);
    }
  };

  const handleCopyWaNotice = () => {
    if (!resetSuccessInfo) return;
    const text = getWaResetNoticeText(resetSuccessInfo);
    navigator.clipboard.writeText(text);
    setCopiedWaMessage(true);
    toast.success('Template pesan WhatsApp berhasil disalin!');
    setTimeout(() => setCopiedWaMessage(false), 2500);
  };

  const handleOpenSettings = () => {
    if (!isManager) {
      toast.error('Hanya Komti atau Dosen yang dapat mengakses pengaturan kelas.');
      return;
    }
    setSettingName(currentClass?.name || '');
    setSettingClassIdentifier(currentClass?.classIdentifier || '');
    setSettingLecturer(currentClass?.lecturer || '');
    setSettingAcademicPeriod(currentClass?.academicPeriod || '');
    setSettingWaGroupLink(currentClass?.waGroupLink || '');
    setShowSettingsModal(true);
  };

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    if (!isManager) {
      toast.error('Hanya Komti atau Dosen yang dapat mengubah pengaturan kelas.');
      return;
    }
    if (!settingName.trim()) {
      toast.error('Nama kelas wajib diisi!');
      return;
    }
    setSavingSettings(true);
    try {
      if (onUpdateClassSettings) {
        await onUpdateClassSettings(currentClass.id, {
          name: settingName.trim(),
          classIdentifier: settingClassIdentifier.trim(),
          lecturer: settingLecturer.trim(),
          academicPeriod: settingAcademicPeriod.trim(),
          waGroupLink: settingWaGroupLink.trim()
        });
      }
      setShowSettingsModal(false);
      toast.success('Pengaturan kelas berhasil disimpan!');
    } catch (err) {
      console.error(err);
      toast.error('Gagal menyimpan pengaturan kelas');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleApprove = async (member) => {
    if (!isManager || !onApproveMember) return;
    setProcessingId(member.userId);
    try {
      await onApproveMember(currentClass.id, member.userId);
      toast.success(`${member.name || member.email} berhasil disetujui masuk kelas!`);

      const cleanPhone = String(member.phoneNumber || '').replace(/[^0-9]/g, '').replace(/^0/, '62');
      if (cleanPhone) {
        const waText = `Halo ${member.name || ''}! Permintaan pendaftaran Anda ke kelas *${currentClass?.name || 'Classy'}* telah DISETUJUI oleh Komti/Dosen. Silakan akses portal kelas: ${typeof window !== 'undefined' ? window.location.origin : ''}`;
        window.open(`https://wa.me/${cleanPhone}?text=${encodeURIComponent(waText)}`, '_blank');
      } else if (member.email) {
        const mailSubject = `[Persetujuan Kelas] Pendaftaran Anda ke ${currentClass?.name || 'Classy'} Disetujui`;
        const mailBody = `Halo ${member.name || ''},\n\nPermintaan pendaftaran Anda ke kelas ${currentClass?.name || 'Classy'} telah disetujui oleh Pengurus Kelas.\nSilakan akses kelas di: ${typeof window !== 'undefined' ? window.location.origin : ''}\n\nSalam,\nPengurus Kelas`;
        window.open(`mailto:${member.email}?subject=${encodeURIComponent(mailSubject)}&body=${encodeURIComponent(mailBody)}`, '_blank');
      }
    } catch (err) {
      toast.error(err.message || 'Gagal menyetujui anggota');
    } finally {
      setProcessingId(null);
    }
  };

  const handleDeny = async (member) => {
    if (!isManager || !onDenyMember) return;
    if (!await ask(`Tolak permintaan ${member.name || member.email} untuk masuk kelas?`, {
      title:'Tolak permintaan?', confirmText:'Tolak'
    })) return;
    setProcessingId(member.userId);
    try {
      await onDenyMember(currentClass.id, member.userId);
      toast.success(`Permintaan ${member.name || member.email} telah ditolak.`);
    } catch (err) {
      toast.error(err.message || 'Gagal menolak anggota');
    } finally {
      setProcessingId(null);
    }
  };

  const handleRoleChange = async (targetUserId, newRole) => {
    if (!isManager) {
      toast.error('Hanya Komti atau Dosen yang dapat mengubah peran.');
      return;
    }
    if (!managed || managed.userId !== targetUserId || !roles[newRole]) return;
    if (!await ask(`Ubah peran ${managed.name || managed.email} menjadi ${roles[newRole][0]}?`, {
      title:'Konfirmasi perubahan peran',confirmText:'Ubah peran',type:'warning'
    })) return;
    setProcessingId(targetUserId);
    try {
      await onUpdateMemberRole(currentClass.id, targetUserId, newRole);
      setManageId(null);
      toast.success(`Peran anggota berhasil diubah ke ${getRoleDisplayName(newRole)}!`);
    } catch (err) {
      toast.error(err.message || 'Gagal memperbarui peran');
    } finally {
      setProcessingId(null);
    }
  };

  const handleKickMember = async (member) => {
    if (!canKickMember) {
      toast.error('Wakil Komti dan Kepala Divisi tidak memiliki izin mengeluarkan anggota.');
      return;
    }
    if (member.userId === currentUser?.uid) {
      toast.error('Anda tidak dapat mengeluarkan diri sendiri.');
      return;
    }
    if (member.userId === currentClass?.ownerId) {
      toast.error('Tidak dapat mengeluarkan pembuat kelas.');
      return;
    }

    if (!await ask(`Keluarkan ${member.name || member.email} dari kelas ini?`)) {
      return;
    }

    setProcessingId(member.userId);
    try {
      await onRemoveMember(currentClass.id, member.userId);
      setManageId(null);
      toast.success(`${member.name || 'Anggota'} berhasil dikeluarkan`);
    } catch (err) {
      toast.error(err.message || 'Gagal mengeluarkan anggota');
    } finally {
      setProcessingId(null);
    }
  };

  const handleLeaveClass = async () => {
    if (!await ask(`Yakin ingin keluar dari kelas "${currentClass?.name || 'Classy'}"? Anda harus mendaftar ulang jika ingin masuk kembali.`)) {
      return;
    }
    setProcessingId(currentUser?.uid);
    try {
      await onRemoveMember(currentClass.id, currentUser.uid);
      toast.success('Anda telah keluar dari kelas.');
    } catch (err) {
      toast.error(err.message || 'Gagal keluar dari kelas');
    } finally {
      setProcessingId(null);
    }
  };


  return (<>
    <div className="space-y-4 sm:space-y-6 font-sans">
      
      {viewed && <ProfileCard key={viewed.userId} room={currentClass}
        member={{name:viewed.name,role:viewed.role,userId:viewed.userId}} onClose={()=>setProfileId(null)}/>}
      <header className="flex flex-wrap gap-3 items-center justify-between">
        <div>
          <h2 className="font-bold text-2xl tracking-tight">Anggota kelas</h2>
          <p className="text-sm text-slate-600">{currentClass.name} · {approvedMembers.length} anggota aktif</p>
        </div>
        <div className="flex gap-2 flex-wrap">
          {currentClass.joinCode && <button onClick={handleCopyCode} className={action}>
            {copiedCode ? <Check size={15}/> : <Copy size={15}/>} {copiedCode ? 'Disalin' : currentClass.joinCode}
          </button>}
          <button className={action} onClick={handleCopyMemberList}><Copy size={15}/>Salin daftar</button>
          {isManager && <button className={action} onClick={handleOpenSettings}><Settings size={15}/>Pengaturan</button>}
        </div>
      </header>
      <div className={'grid grid-cols-2 gap-2 sm:gap-3 '+(isManager?'md:grid-cols-4':'md:grid-cols-3')}>
        {[
          ['all','Anggota aktif',approvedMembers.length,Users,'bg-[var(--cl-gold)]'],
          ['pj','Penanggung jawab',approvedMembers.filter(m=>m.pj).length,Layers,'bg-[var(--cl-lilac)]'],
          ['lecturer','Dosen',approvedMembers.filter(m=>m.role==='lecturer').length,GraduationCap,'bg-[var(--cl-blue)]'],
          ...(isManager ? [['pending','Permintaan',pendingMembers.length,UserCheck,'bg-[#f9d4dc]']] : [])
        ].map(([id,label,count,Icon,color])=>
          <button key={id} aria-pressed={roleFilter===id} onClick={()=>changeFilter(id)}
            className={(!isManager && id==='all'?'col-span-2 md:col-span-1 ':'')+'p-4 text-left rounded-3xl aria-pressed:ring-2 aria-pressed:ring-inset aria-pressed:ring-slate-800 '+color}>
            <span className="flex items-center justify-between gap-1 font-bold text-2xl">{count}<Icon size={19}/></span>
            <span className="mt-2 block text-xs font-semibold">{label}</span>
          </button>)}
      </div>
      <div className="rounded-3xl bg-white/65 p-3 space-y-3">
        <div className="flex flex-wrap gap-2">
          <label className="bg-white rounded-xl px-3 flex flex-auto items-center gap-2 focus-within:ring-2 focus-within:ring-indigo-300">
            <Search size={16}/>
            <input className="py-3 w-full min-w-0 outline-none text-sm" aria-label="Cari anggota" type="search"
              value={searchQuery} onChange={e=>setSearchQuery(e.target.value)} placeholder={isManager?'Cari nama, NIM, email, atau WA':'Cari nama anggota'}/>
          </label>
          <div className="flex gap-2 flex-auto sm:flex-initial">
            <ClassySelect className={action+' min-w-0 flex-1'} aria-label="Filter peran" value={roleFilter} onChange={e=>changeFilter(e.target.value)}>
              <option value="all">Semua peran</option>
              {Object.entries(roles).map(([id,[label]])=><option key={id} value={id}>{label}</option>)}
              <option value="pj">PJ</option>
              {isManager && <option value="pending">Permintaan</option>}
            </ClassySelect>
            <ClassySelect className={action+' min-w-0 flex-1'} aria-label="Urutan anggota" value={sortBy} onChange={e=>setSortBy(e.target.value)}>
              <option value="name_asc">Nama A–Z</option><option value="name_desc">Nama Z–A</option>
              <option value="role_hierarchy">Peran</option><option value="newest">Terbaru</option>
            </ClassySelect>
          </div>
        </div>
        <div className="flex flex-wrap justify-between items-center gap-2 px-1">
          <h3 className="text-sm font-bold">{roleFilter==='pending'?'Permintaan masuk':'Direktori'} · {filteredMembers.length}</h3>
          {onNavigateTab && <button className="text-indigo-800 text-xs font-semibold py-2" onClick={()=>onNavigateTab('structure')}>Struktur kelas ↗</button>}
        </div>
        {!filteredMembers.length && <div className="p-5 text-center text-sm">
          <p>{roleFilter==='pending' && !pendingMembers.length?'Tidak ada permintaan masuk.':'Tidak ada anggota yang cocok.'}</p>
          <button className="text-indigo-800 py-3 font-semibold" onClick={()=>{changeFilter('all');setSearchQuery('');}}>Lihat semua anggota</button>
        </div>}
        {filteredMembers.map(member=>{
          const id=member.userId;
          const me=id===currentUser.uid;
          const owner=id===currentClass.ownerId;
          const pending=member.status==='pending';
          const canManage=isManager && !me && !owner && id;
          const label=member.name || member.email || 'Anggota';
          return <article key={id || member.email} className="rounded-2xl bg-white p-3 sm:p-4 flex items-center flex-wrap gap-3">
            <div className={'h-10 w-10 rounded-full grid place-items-center font-bold '+(member.pj?'bg-violet-100 text-violet-900':me?'bg-orange-100':'bg-blue-100 text-blue-900')}>
              {label[0].toUpperCase()}
            </div>
            <div className="min-w-0 flex-1 basis-36">
              <button className="font-bold text-sm text-left [overflow-wrap:anywhere] enabled:hover:underline" disabled={pending || !id}
                onClick={()=>me ? onOpenProfile() : setProfileId(id)}>{label}{me && ' (kamu)'}</button>
              <div className="flex gap-1.5 flex-wrap mt-1 text-[11px] font-semibold">
                <span className="px-2 py-1 rounded-lg bg-stone-100">{pending?'Menunggu':roles[member.role]?.[0] || 'Mahasiswa'}</span>
                {owner && <span className="px-2 py-1 bg-amber-100 rounded-lg">Pemilik</span>}
                {member.pj && <span className="px-2 py-1 bg-violet-100 text-violet-900 rounded-lg">PJ</span>}
                {member.nim && <span className="py-1 text-slate-600">{member.nim}</span>}
              </div>
              {(member.email || member.phoneNumber) && <div className="mt-1 flex flex-wrap gap-x-3 text-xs text-slate-600">
                {member.email && <button className="flex items-center gap-1 min-w-0 py-1" onClick={e=>handleCopyEmail(member.email,id,e)}>
                  {copiedEmailId===id?<Check size={13}/>:<Mail size={13}/>}<span className="truncate">{member.email}</span></button>}
                {member.phoneNumber && <button className="flex items-center gap-1 py-1" onClick={e=>handleCopyPhone(member.phoneNumber,id,e)}>
                  {copiedPhoneId===id?<Check size={13}/>:<Phone size={13}/>}{member.phoneNumber}</button>}
              </div>}
            </div>
            <div className="flex flex-wrap gap-2 items-center ml-auto">
              {pending && isManager ? <>
                <button className={action+' text-rose-700'} disabled={!!processingId || !id} onClick={()=>handleDeny(member)}>Tolak</button>
                <button className={primary} disabled={!!processingId || !id} onClick={()=>handleApprove(member)}>Setujui</button>
              </> : <>
                {member.phoneNumber && <a className={action} aria-label={'WhatsApp '+label} href={'https://wa.me/'+String(member.phoneNumber).replace(/\D/g,'').replace(/^0/,'62')} target="_blank" rel="noreferrer"><MessageCircle size={16}/></a>}
                {member.email && <a className={action} aria-label={'Email '+label} href={'mailto:'+member.email}><Mail size={16}/></a>}
                {canManage && <button className={action} disabled={!!processingId} onClick={()=>{setManageId(id);setNextRole(member.role);}}>Kelola</button>}
              </>}
            </div>
          </article>;
        })}
      </div>
      <div className="flex gap-2 flex-wrap">
        {currentClass.waGroupLink && <a className={action} href={currentClass.waGroupLink} target="_blank" rel="noreferrer"><MessageCircle size={15}/>Grup WhatsApp</a>}
        {isManager && onNavigateTab && <button className={action} onClick={()=>onNavigateTab('logs')}><History size={15}/>Log kelas</button>}
        {isManager && <button className={action} onClick={handleToggleUTS}><Flame size={15}/>{currentClass.uts?.enabled?'Matikan mode UTS':'Aktifkan mode UTS'}</button>}
      </div>

      {managed && <ModalPortal onClose={processingId?undefined:()=>setManageId(null)} maxWidth="max-w-md">
        <div className="bg-white overflow-hidden flex flex-col">
          <div className="bg-gradient-to-r from-blue-100 to-purple-100 p-5 flex items-center justify-between gap-2">
            <div className="min-w-0"><h3 className="text-lg font-bold truncate">{managed.name || managed.email}</h3>
              <p className="text-xs">Peran saat ini · {roles[managed.role]?.[0] || 'Mahasiswa'}</p></div>
            <button className={action} aria-label="Tutup" disabled={!!processingId} onClick={()=>setManageId(null)}><X size={16}/></button>
          </div>
          <div className="overflow-auto p-4 space-y-2 text-sm">
            <h4 className="font-bold">Pilih peran</h4>
            {Object.entries(roles).map(([id,[label,desc]])=><button key={id} aria-pressed={nextRole===id} disabled={!!processingId}
              onClick={()=>setNextRole(id)} className="block w-full rounded-xl border border-stone-200 aria-pressed:border-indigo-400 aria-pressed:bg-indigo-50 p-3 text-left">
              <strong>{label}</strong><span className="block text-xs text-slate-600">{desc}</span>
            </button>)}
            <div className="flex flex-wrap gap-2 pt-2">
              {managed.email && <button className={action} disabled={!!processingId} onClick={()=>{setManageId(null); handleOpenResetModal(managed);}}><KeyRound size={14}/>Reset kata sandi</button>}
              {canKickMember && <button disabled={!!processingId} className={action+' text-rose-700'} onClick={()=>handleKickMember(managed)}>Keluarkan</button>}
            </div>
          </div>
          <div className="p-4 border-t border-stone-200 flex justify-end">
            <button className={primary} disabled={!!processingId || nextRole===managed.role} onClick={()=>handleRoleChange(managed.userId,nextRole)}>Simpan peran</button>
          </div>
        </div>
      </ModalPortal>}

      {/* 5. Leave Class Option for Non-Owners */}
      {currentUser?.uid !== currentClass?.ownerId && (
        <div className="p-4 rounded-2xl bg-white border border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs">
          <div>
            <p className="text-xs font-bold text-[#0F172A]">Ingin berpindah ruang kelas?</p>
            <p className="text-[11px] text-[#64748B]">
              Setiap akun mahasiswa/dosen terdaftar di ruang kelas ini. Jika Anda ingin berpindah rombel atau kelas lain, silakan keluar terlebih dahulu.
            </p>
          </div>
          <button
            onClick={handleLeaveClass}
            disabled={processingId === currentUser?.uid}
            className="px-4 py-2 rounded-xl border border-rose-200 text-rose-600 hover:bg-rose-50 text-xs font-bold flex items-center gap-1.5 transition-colors self-start sm:self-auto shrink-0 disabled:opacity-50 cursor-pointer"
          >
            <LogOut size={14} />
            <span>Keluar dari Kelas</span>
          </button>
        </div>
      )}

      <details className="rounded-2xl bg-white/70 p-4 text-sm">
        <summary className="font-semibold cursor-pointer">Panduan peran kelas</summary>
        {Object.values(roles).map(([label,desc])=><p key={label} className="mt-2"><strong>{label}</strong> · {desc}</p>)}
      </details>
      {/* 7. Settings Modal (Komti & Dosen only) */}
      {showSettingsModal && isManager && (
        <ModalPortal onClose={() => !savingSettings && setShowSettingsModal(false)} maxWidth="max-w-lg">
          <div className="bg-white rounded-2xl sm:rounded-3xl border border-[#E2E8F0] shadow-2xl w-full p-5 sm:p-7 space-y-5 max-h-[88vh] sm:max-h-[85vh] overflow-y-auto">
              
              {/* Header */}
              <div className="flex items-center justify-between pb-3 border-b border-[#E2E8F0]">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-[#0F172A] text-white flex items-center justify-center shadow-xs">
                    <Settings size={18} />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-[#0F172A]">Pengaturan Ruang Kelas</h3>
                    <p className="text-xs text-[#64748B]">Khusus Komti & Dosen Pengajar</p>
                  </div>
                </div>
                <button 
                  onClick={() => setShowSettingsModal(false)}
                  disabled={savingSettings}
                  className="min-w-[40px] min-h-[40px] flex items-center justify-center p-2 rounded-xl text-[#64748B] hover:text-[#0F172A] hover:bg-slate-100 transition-colors cursor-pointer"
                  title="Tutup"
                >
                  <X size={18} />
                </button>
              </div>

              {/* Form */}
              <form onSubmit={handleSaveSettings} className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-[#0F172A]">
                    Nama Kelas / Workspace <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={settingName}
                    onChange={(e) => setSettingName(e.target.value)}
                    placeholder="Contoh: Kelas 26B"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] text-xs font-semibold text-[#0F172A] focus:outline-none focus:border-[#0F172A] focus:ring-2 focus:ring-[#0F172A]/10 transition-all bg-white"
                  />
                  <p className="text-[10px] text-[#64748B]">Nama ini akan tampil di dashboard, sidebar, dan header ruang kelas.</p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-[#0F172A]">Kode / Identitas Kelas</label>
                    <input
                      type="text"
                      value={settingClassIdentifier}
                      onChange={(e) => setSettingClassIdentifier(e.target.value)}
                      placeholder="Contoh: 26B (S1 - M.Log)"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] text-xs font-semibold text-[#0F172A] focus:outline-none focus:border-[#0F172A] focus:ring-2 focus:ring-[#0F172A]/10 transition-all bg-white"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-[#0F172A]">Periode / Semester</label>
                    <input
                      type="text"
                      value={settingAcademicPeriod}
                      onChange={(e) => setSettingAcademicPeriod(e.target.value)}
                      placeholder="Contoh: Semester 1 (2026/2027)"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] text-xs font-semibold text-[#0F172A] focus:outline-none focus:border-[#0F172A] focus:ring-2 focus:ring-[#0F172A]/10 transition-all bg-white"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-[#0F172A]">Dosen Pengajar / Pembimbing Utama</label>
                  <input
                    type="text"
                    value={settingLecturer}
                    onChange={(e) => setSettingLecturer(e.target.value)}
                    placeholder="Contoh: Erni Pratiwi Perwitasari, SE, MM"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] text-xs text-[#0F172A] focus:outline-none focus:border-[#0F172A] focus:ring-2 focus:ring-[#0F172A]/10 transition-all bg-white"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-[#0F172A] flex items-center justify-between">
                    <span>Link Undangan Grup WhatsApp Kelas</span>
                    <span className="text-[10px] font-normal text-emerald-600">Opsional</span>
                  </label>
                  <input
                    type="url"
                    value={settingWaGroupLink}
                    onChange={(e) => setSettingWaGroupLink(e.target.value)}
                    placeholder="https://chat.whatsapp.com/..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] text-xs text-[#0F172A] focus:outline-none focus:border-[#0F172A] focus:ring-2 focus:ring-[#0F172A]/10 transition-all bg-white font-mono text-[11px]"
                  />
                  <p className="text-[10px] text-[#64748B]">
                    Jika diisi, tombol langsung gabung ke Grup WhatsApp kelas akan tampil di Dashboard dan Kontak.
                  </p>
                </div>

                {/* Join Code info */}
                <div className="p-3.5 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] flex items-center justify-between">
                  <div>
                    <span className="text-[10px] font-bold text-[#64748B] uppercase tracking-wider block">Kode Gabung Kelas</span>
                    <span className="text-sm font-mono font-black text-[#0F172A] tracking-wider">{currentClass?.joinCode || '------'}</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyCode}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-[#CBD5E1] hover:border-[#0F172A] text-xs font-semibold text-[#0F172A] shadow-2xs transition-colors cursor-pointer"
                  >
                    {copiedCode ? <Check size={13} className="text-emerald-600" /> : <Copy size={13} />}
                    <span>{copiedCode ? 'Disalin' : 'Salin'}</span>
                  </button>
                </div>

                {/* Actions */}
                <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[#E2E8F0]">
                  <button
                    type="button"
                    onClick={() => setShowSettingsModal(false)}
                    disabled={savingSettings}
                    className="px-4 py-2.5 rounded-xl border border-[#CBD5E1] hover:bg-slate-50 text-xs font-bold text-[#475569] transition-colors cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={savingSettings}
                    className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0F172A] hover:bg-[#1E293B] text-white text-xs font-bold shadow-xs transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    {savingSettings && <span className="w-3 h-3 border-2 border-white/30 border-t-white rounded-full animate-spin" />}
                    <span>Simpan Perubahan</span>
                  </button>
                </div>
              </form>
          </div>
        </ModalPortal>
      )}

      {/* 8. Dedicated Reset Password Modal (Komti & Wakil Komti only) */}
      {resetTargetMember && (
        <ModalPortal onClose={handleCloseResetModal} maxWidth="max-w-md">
          <div className="bg-white rounded-2xl sm:rounded-3xl border border-[#E2E8F0] shadow-2xl w-full p-5 sm:p-6 space-y-4 text-left">
            
            {/* Header */}
            <div className="flex items-center justify-between pb-3 border-b border-[#E2E8F0]">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-amber-500/10 text-amber-700 border border-amber-500/20 flex items-center justify-center shrink-0">
                  <KeyRound size={20} className="text-amber-600" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-[#0F172A] tracking-tight">Kirim Perubahan Password</h3>
                  <p className="text-xs text-[#64748B]">Bantuan lupa sandi akun mahasiswa</p>
                </div>
              </div>
              <button 
                onClick={handleCloseResetModal}
                disabled={sendingReset}
                className="min-w-[36px] min-h-[36px] flex items-center justify-center p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
                title="Tutup"
              >
                <X size={18} />
              </button>
            </div>

            {/* Target Member Card */}
            <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-slate-900 text-white font-bold flex items-center justify-center shrink-0">
                {resetTargetMember.name ? resetTargetMember.name[0].toUpperCase() : 'U'}
              </div>
              <div className="min-w-0 flex-1">
                <h4 className="font-bold text-xs sm:text-sm text-slate-900 truncate">
                  {resetTargetMember.name || resetTargetMember.email?.split('@')[0]}
                </h4>
                <p className="text-[11px] text-slate-500 truncate mt-0.5">
                  📧 {resetTargetMember.email}
                </p>
                {resetTargetMember.phoneNumber && (
                  <p className="text-[11px] font-mono text-emerald-700 mt-0.5">
                    📱 {resetTargetMember.phoneNumber}
                  </p>
                )}
              </div>
            </div>

            {/* State A: NOT yet sent */}
            {!resetSuccessInfo ? (
              <div className="space-y-4">
                <div className="p-3.5 rounded-2xl bg-amber-50/70 border border-amber-200/80 text-xs text-amber-950 space-y-1.5">
                  <p className="font-bold flex items-center gap-1.5 text-amber-900">
                    <span>💡 Cara Kerja:</span>
                  </p>
                  <p className="text-[11px] leading-relaxed text-amber-900/90">
                    Sistem akan mengirimkan email resmi dari <strong>Classy</strong> berisi tautan aman untuk membuat kata sandi baru ke alamat email <strong>{resetTargetMember.email}</strong>.
                  </p>
                  <p className="text-[11px] leading-relaxed text-amber-900/80">
                    Mahasiswa cukup membuka email tersebut dan mengklik tautan untuk mengetikkan password baru mereka.
                  </p>
                </div>

                <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={handleCloseResetModal}
                    disabled={sendingReset}
                    className="px-4 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-600 transition-colors cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="button"
                    onClick={handleSendResetPassword}
                    disabled={sendingReset}
                    className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold shadow-md hover:shadow-lg transition-all cursor-pointer disabled:opacity-50"
                  >
                    {sendingReset ? (
                      <>
                        <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                        <span>Mengirim Tautan...</span>
                      </>
                    ) : (
                      <>
                        <Mail size={14} />
                        <span>Kirim Tautan Reset</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            ) : (
              /* State B: ALREADY sent successfully */
              <div className="space-y-4 animate-in fade-in zoom-in-95 duration-200">
                <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 space-y-2">
                  <div className="flex items-center gap-2">
                    <div className="w-6 h-6 rounded-full bg-emerald-600 text-white flex items-center justify-center shrink-0">
                      <Check size={14} />
                    </div>
                    <h5 className="font-extrabold text-xs sm:text-sm text-emerald-950">
                      Tautan Berhasil Dikirim!
                    </h5>
                  </div>
                  <p className="text-[11px] text-emerald-800 leading-relaxed pl-8">
                    Email instruksi reset kata sandi telah dikirim ke <strong>{resetSuccessInfo.email}</strong>. Ingatkan mahasiswa untuk mengecek folder <strong>Kotak Masuk (Inbox)</strong> atau <strong>Spam</strong>.
                  </p>
                </div>

                {/* Follow up: Notify via WhatsApp */}
                <div className="space-y-2 pt-1">
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 block">
                    Pemberitahuan Instan ke Mahasiswa:
                  </span>
                  
                  {resetSuccessInfo.phone ? (
                    <a
                      href={`https://wa.me/${resetSuccessInfo.phone.replace(/[^0-9]/g, '').replace(/^0/, '62')}?text=${encodeURIComponent(getWaResetNoticeText(resetSuccessInfo))}`}
                      target="_blank"
                      rel="noreferrer"
                      className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-md hover:shadow-lg transition-all cursor-pointer"
                    >
                      <MessageCircle size={15} />
                      <span>Kirim Pesan Konfirmasi ke WhatsApp</span>
                    </a>
                  ) : null}

                  <button
                    type="button"
                    onClick={handleCopyWaNotice}
                    className="w-full flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition-colors cursor-pointer border border-slate-200"
                  >
                    {copiedWaMessage ? <Check size={13} className="text-emerald-600" /> : <Copy size={13} />}
                    <span>{copiedWaMessage ? 'Pesan WA Disalin!' : 'Salin Teks Pemberitahuan WA'}</span>
                  </button>
                </div>

                <div className="pt-2 border-t border-slate-100 flex justify-end">
                  <button
                    type="button"
                    onClick={handleCloseResetModal}
                    className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition-colors cursor-pointer"
                  >
                    Selesai
                  </button>
                </div>
              </div>
            )}

          </div>
        </ModalPortal>
      )}

    </div>
    {confirmation}
    </>
  );
}
