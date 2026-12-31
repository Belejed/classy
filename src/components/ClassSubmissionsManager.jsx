import ClassySelect from './ClassySelect';
import React,{useEffect,useState,useRef,useMemo} from 'react';
import {Shield,Lock,Unlock,KeyRound,CheckCircle2,ExternalLink,Edit3,X,Plus,Eye,EyeOff,HelpCircle,Key} from 'lucide-react';
import toast from 'react-hot-toast';
import ModalPortal from './ModalPortal';
import {canDeleteAnything} from '../utils/permissions';
import {isSuperAdminEmail} from '../utils/db';
import {submissionQueue,person} from '../utils/submissionReview';
import {DirectorySearch} from './ClassDirectory';
import SubmissionReview from './SubmissionReview';
import './classOps.css';

export default function ClassSubmissionsManager({currentClass,currentUser,tasks=[],onOrganize,onUpdateClassSettings}) {
  const classId = currentClass?.id;
  const storageKey = `komti_unlocked_${classId}_${currentUser.uid}`;
  const canDeleteSubmission = canDeleteAnything(currentClass?.userRole, currentClass?.ownerId === currentUser?.uid);

  // 1. PIN / Authentication State
  const [isUnlocked, setIsUnlocked] = useState(() => {
    try {
      return sessionStorage.getItem(storageKey) === 'true';
    } catch {
      return false;
    }
  });

  const [pinInput, setPinInput] = useState('');
  const [showPinText, setShowPinText] = useState(false);
  const [isShaking, setIsShaking] = useState(false);
  const pinInputRef = useRef(null);

  // Settings PIN Modal
  const [showPinModal, setShowPinModal] = useState(false);
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [isSavingPin, setIsSavingPin] = useState(false);

  // 2. Filter & Search State
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCourse, setSelectedCourse] = useState('all');
  const [selectedTaskId, setSelectedTaskId] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'needs_fixing' | 'group' | 'individual'

  // Determine active PIN for the class (custom PIN or default 123456 / joinCode)
  const currentPin = useMemo(() => {
    return (currentClass?.komtiPin || '').trim();
  }, [currentClass?.komtiPin]);

  const defaultJoinCode = (currentClass?.joinCode || '').trim().toUpperCase();

  // Focus PIN input on load if not unlocked
  useEffect(() => {
    if (!isUnlocked) {
      const timer=setTimeout(() => pinInputRef.current?.focus(), 150);
      return ()=>clearTimeout(timer);
    }
  }, [isUnlocked]);

  // Handle PIN Unlock Submission
  const handleUnlock = (e) => {
    if (e) e.preventDefault();
    const cleanInput = pinInput.trim();
    if (!cleanInput) {
      toast.error('Masukkan PIN atau Password keamanan.');
      return;
    }

    let isValid = false;
    if (currentPin) {
      isValid = cleanInput === currentPin;
    } else {
      // If no custom PIN set yet, accept '123456' OR the class join code
      isValid = cleanInput === '123456' || cleanInput.toUpperCase() === defaultJoinCode;
    }

    if (isValid) {
      setIsUnlocked(true);
      try {
        sessionStorage.setItem(storageKey, 'true');
      } catch {}
      setPinInput('');

    } else {
      setIsShaking(true);
      setTimeout(() => setIsShaking(false), 500);
      toast.error('PIN / Password salah! Silakan coba lagi.');
    }
  };

  // Lock Tab Again
  const handleLock = () => {
    setIsUnlocked(false);
    try {
      sessionStorage.removeItem(storageKey);
    } catch {}
    setPinInput('');
    toast.success('Tab berhasil dikunci kembali.');
  };

  // Handle Save New PIN
  const handleSavePin = async (e) => {
    e.preventDefault();
    const cleanNew = newPin.trim();
    if (cleanNew.length < 4) {
      toast.error('PIN minimal harus 4 karakter/angka!');
      return;
    }
    if (cleanNew !== confirmPin.trim()) {
      toast.error('Konfirmasi PIN tidak cocok!');
      return;
    }

    setIsSavingPin(true);
    try {
      if (onUpdateClassSettings) {
        await onUpdateClassSettings(classId, {
          komtiPin: cleanNew
        });
      }
      setShowPinModal(false);
      setNewPin('');
      setConfirmPin('');
      toast.success('PIN keamanan Komti berhasil diperbarui!');
    } catch (err) {
      toast.error(err.message || 'Gagal menyimpan PIN baru.');
    } finally {
      setIsSavingPin(false);
    }
  };

  const [editing,setEditing]=useState(null);
  const [limit,setLimit]=useState(20);
  const queue=useMemo(()=>submissionQueue(tasks),[tasks]);
  const students=useMemo(()=>(currentClass.members || []).filter(m=>m && (m.status || 'approved')==='approved' &&
    m.role!=='superadmin' && !isSuperAdminEmail(m.email)).map(m=>{
      const p=person(m);
      return {...p,userId:p.userId || (p.userEmail?'email_'+p.userEmail:'')};
    }).filter(m=>m.userId).sort((a,b)=>a.userName.localeCompare(b.userName,'id')),[currentClass.members]);
  const courses=[...new Set(tasks.map(t=>t.course || t.subject).filter(Boolean))];
  const options=tasks.filter(t=>selectedCourse==='all' || (t.course || t.subject)===selectedCourse);
  const results=queue.filter(({task,sub,members})=>
    (selectedCourse==='all' || (task.course || task.subject)===selectedCourse) &&
    (selectedTaskId==='all' || task.id===selectedTaskId) &&
    [task.title,task.course,sub.groupName,sub.fileName,...members.flatMap(p=>[p.userName,p.studentId]),...(sub.files || []).map(f=>f.name)]
      .join(' ').toLowerCase().includes(searchQuery.toLowerCase().trim()));
  const filters=[
    ['all','Semua',()=>true],['needs_fixing','Perlu dicek',row=>row.reason],
    ['group','Kelompok',row=>row.group],['individual','Individu',row=>!row.group]
  ];
  const visible=results.filter(filters.find(([key])=>key===statusFilter)[2]);
  const reset=()=>{setSearchQuery('');setSelectedTaskId('all');setSelectedCourse('all');setStatusFilter('all');};
  const manualTask=options.find(t=>t.id===selectedTaskId) || options[0];
  const save=async change=>{
    await onOrganize(change);
    toast.success(change.remove?'Catatan dihapus':'Pengumpulan tersimpan');
  };

  if (!isUnlocked) {
    return (
      <div className="max-w-md mx-auto py-10 sm:py-16 px-4">
        <div className={`bg-white border border-slate-200/90 rounded-3xl p-6 sm:p-8 shadow-xl text-center space-y-6 transition-all ${isShaking ? 'animate-shake ring-2 ring-rose-500/50' : ''}`}>
          
          {/* Lock Icon Emblem */}
          <div className="w-16 h-16 rounded-3xl bg-indigo-50 border border-indigo-100/80 flex items-center justify-center text-indigo-600 mx-auto shadow-xs">
            <Lock size={28} />
          </div>

          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-[11px] font-bold">
              <Shield size={12} />
              <span>Akses Khusus Komti / Pengelola</span>
            </div>
            <h2 className="text-xl font-bold text-slate-900 tracking-tight">
              Rapikan tugas
            </h2>
            <p className="text-xs text-slate-500 leading-relaxed max-w-xs mx-auto">
              Masukkan PIN kelas untuk memeriksa kelompok, memindahkan pengumpulan, atau mencatat tugas fisik.
            </p>
          </div>

          {/* PIN Input Form */}
          <form onSubmit={handleUnlock} className="space-y-4">
            <div className="relative">
              <div className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400">
                <KeyRound size={16} />
              </div>
              <input
                ref={pinInputRef}
                type={showPinText ? 'text' : 'password'}
                placeholder="Masukkan PIN / Password..."
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value)}
                maxLength={30}
                className="w-full pl-10 pr-11 py-3 rounded-2xl bg-slate-50 border border-slate-200 text-center text-base sm:text-lg font-mono font-bold tracking-widest text-slate-900 placeholder:text-xs placeholder:font-sans placeholder:tracking-normal placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 shadow-2xs transition-all"
              />
              <button
                type="button"
                onClick={() => setShowPinText(!showPinText)}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
                title={showPinText ? 'Sembunyikan' : 'Tampilkan'}
              >
                {showPinText ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>

            {/* Numeric Keypad for fast touch input */}
            <div className="grid grid-cols-3 gap-2 pt-1">
              {[1, 2, 3, 4, 5, 6, 7, 8, 9].map(num => (
                <button
                  key={num}
                  type="button"
                  onClick={() => setPinInput(prev => prev + num)}
                  className="py-2.5 rounded-xl bg-slate-50 hover:bg-indigo-50 hover:text-indigo-700 active:scale-95 text-slate-800 font-bold text-sm border border-slate-100 shadow-2xs transition-all cursor-pointer"
                >
                  {num}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setPinInput('')}
                className="py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 active:scale-95 text-slate-600 font-bold text-xs transition-all cursor-pointer"
              >
                Hapus
              </button>
              <button
                type="button"
                onClick={() => setPinInput(prev => prev + '0')}
                className="py-2.5 rounded-xl bg-slate-50 hover:bg-indigo-50 hover:text-indigo-700 active:scale-95 text-slate-800 font-bold text-sm border border-slate-100 shadow-2xs transition-all cursor-pointer"
              >
                0
              </button>
              <button
                type="button"
                onClick={() => setPinInput(prev => prev.slice(0, -1))}
                className="py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 active:scale-95 text-slate-600 font-bold text-xs transition-all cursor-pointer"
              >
                ⌫
              </button>
            </div>

            <button
              type="submit"
              className="w-full py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm shadow-md hover:shadow-indigo-500/20 active:scale-[0.99] transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              <Unlock size={16} />
              <span>Buka pengumpulan</span>
            </button>
          </form>

          {!currentPin && (
          <div className="pt-2 border-t border-slate-100 text-[11px] text-slate-400 space-y-1">
            <p className="flex items-center justify-center gap-1">
              <HelpCircle size={12} className="text-indigo-500" />
              <span>PIN bawaan: <strong className="text-slate-700">123456</strong> atau <strong className="text-slate-700">Kode Kelas ({defaultJoinCode || '------'})</strong></span>
            </p>
            <p className="text-[10px] text-slate-400">Komti dapat mengubah PIN ini setelah berhasil masuk.</p>
          </div>)}
        </div>
      </div>
    );
  }

  return (
    <div className="cd-page ops-page">
      <header className="cd-heading"><div><h1>Rapikan tugas</h1><p>Pengumpulan yang perlu dicek tampil paling atas.</p></div>
        <div className="ops-buttons">
          <button title="Ganti PIN" onClick={()=>setShowPinModal(true)}><Key size={16}/>Ganti PIN</button>
          <button title="Kunci" onClick={handleLock}><Lock size={16}/>Kunci</button>
          <button className="cd-primary" disabled={!manualTask} onClick={()=>setEditing({task:manualTask})}><Plus size={16}/>Catat manual</button>
        </div>
      </header>
      <section className="ops-filters">
        <DirectorySearch label="Cari mahasiswa, NIM, atau berkas" value={searchQuery} onChange={setSearchQuery}/>
        <ClassySelect aria-label="Mata kuliah" value={selectedCourse} onChange={e=>{setSelectedCourse(e.target.value);setSelectedTaskId('all');}}>
          <option value="all">Semua matkul</option>{courses.map(c=><option key={c}>{c}</option>)}</ClassySelect>
        <ClassySelect aria-label="Tugas" value={selectedTaskId} onChange={e=>setSelectedTaskId(e.target.value)}>
          <option value="all">Semua tugas</option>{options.map(t=><option key={t.id} value={t.id}>{t.title}</option>)}</ClassySelect>
      </section>
      <div className="ops-counts">{filters.map(([id,title,match])=>
        <button key={id} aria-pressed={id===statusFilter} onClick={()=>setStatusFilter(id)}>{title}<b>{results.filter(match).length}</b></button>)}</div>
      <div className="ops-line"><h2>{visible.length} pengumpulan</h2>
        <button onClick={reset}>Reset filter</button></div>
      {!visible.length && <div className="cd-empty"><CheckCircle2/>{!tasks.length?'Belum ada tugas di semester ini.':statusFilter==='needs_fixing'?'Tidak ada pengumpulan yang perlu dicek dalam pilihan ini.':'Belum ada pengumpulan yang cocok.'}</div>}
      <div className="ops-list">{visible.slice(0,limit).map((item,i)=>{
        const {task,sub,reason,group,members}=item;
        const links=sub.files?.length ? sub.files : sub.fileUrl?[{url:sub.fileUrl,name:sub.fileName}]:[];
        return <article className="ops-entry" key={task.id+':'+(sub.id || i)}>
          <div className="ops-line"><span className="ops-tag" data-alert={!!reason}>{reason || (group?'Kelompok':'Individu')}</span>
            <small>{sub.submittedAt && new Date(sub.submittedAt).toLocaleString('id-ID',{dateStyle:'medium',timeStyle:'short'})}</small></div>
          <h3>{task.title}</h3><small>{task.course || task.subject} · Dikirim oleh {sub.userName}</small>
          {(members.length>1 || sub.groupName) && <p>{sub.groupName && <strong>{sub.groupName} · </strong>}{members.map(p=>p.userName).join(', ')}</p>}
          <div className="ops-line"><div className="ops-files">
            {links.length ? links.map((f,j)=>/^https?:\/\//i.test(f.url)?
              <a key={j} href={f.url} target="_blank" rel="noreferrer"><ExternalLink size={15}/>{f.name || sub.fileName || 'Buka berkas'}</a>:
              <span key={j}>{f.name || sub.fileName}</span>):<small>{sub.fileName || 'Tanpa berkas'}</small>}
          </div><button className={reason?'cd-primary':'ops-edit'} onClick={()=>setEditing(item)}><Edit3 size={15}/>{reason?'Periksa':'Edit'}</button></div>
        </article>;
      })}</div>
      {limit<visible.length && <button className="cd-link mx-auto" onClick={()=>setLimit(n=>n+20)}>Lihat lebih banyak</button>}
      {editing && <SubmissionReview item={editing} tasks={tasks} students={students} canDelete={canDeleteSubmission} close={()=>setEditing(null)} save={save}/>}
      {showPinModal && (
        <ModalPortal onClose={() => !isSavingPin && setShowPinModal(false)} maxWidth="max-w-md">
          <div className="bg-white border border-slate-200/90 rounded-3xl w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600 shrink-0">
                  <Key size={17} />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-slate-900">Ubah PIN Keamanan Komti</h3>
                  <p className="text-[11px] text-slate-400">PIN ini dipakai untuk membuka tab Rapikan Tugas</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowPinModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSavePin} className="space-y-3.5">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">PIN / Password Baru *</label>
                <input
                  type="password"
                  placeholder="Minimal 4 karakter atau angka"
                  value={newPin}
                  onChange={(e) => setNewPin(e.target.value)}
                  required
                  maxLength={30}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs sm:text-sm font-mono tracking-widest text-slate-900 focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">Konfirmasi PIN Baru *</label>
                <input
                  type="password"
                  placeholder="Ketik ulang PIN baru"
                  value={confirmPin}
                  onChange={(e) => setConfirmPin(e.target.value)}
                  required
                  maxLength={30}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs sm:text-sm font-mono tracking-widest text-slate-900 focus:outline-none focus:border-indigo-500"
                />
              </div>

              <p className="text-[10px] text-slate-400 leading-tight">
                Catatan: Jangan lupakan PIN ini. Jika lupa, Anda tetap dapat menggunakan Kode Undangan Kelas ({defaultJoinCode}) untuk mereset.
              </p>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowPinModal(false)}
                  className="px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSavingPin || !newPin.trim()}
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition-all cursor-pointer disabled:opacity-50"
                >
                  {isSavingPin ? 'Menyimpan...' : 'Simpan PIN'}
                </button>
              </div>
            </form>
          </div>
        </ModalPortal>
      )}

    </div>
  );
}
