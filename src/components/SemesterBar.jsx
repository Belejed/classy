import ClassySelect from './ClassySelect';
import React,{useState} from 'react';
import {GraduationCap,Plus,X} from 'lucide-react';
import {semesterManager} from '../utils/semesters';
import ModalPortal from './ModalPortal';

export default function SemesterBar({term,workspace,user}) {
  const [pending,setPending]=useState(null);
  const [saving,setSaving]=useState(false);
  const [error,setError]=useState('');
  const {count,active,number,select,activate}=term;
  function ask(target) {
    setPending({target,count,active});
    setError('');
  }
  async function confirm() {
    setSaving(true);
    try {
      await activate(pending,pending.target);
      setPending(null);
    } catch(err) {
      const messages={
        'permission-denied':'Firebase menolak perubahan. Periksa izin pengelola kelas.',
        'resource-exhausted':'Kuota Firestore habis. Coba lagi setelah kuota pulih.',
        unavailable:'Sambungkan kembali internet untuk mengaktifkan semester.'
      };
      setError(messages[err.code] || err.message || 'Gagal mengaktifkan semester.');
    } finally {setSaving(false);}
  }
  if(term.failed) return <div role="alert" className="p-4">Pengaturan semester gagal dimuat. <button className="underline" onClick={term.retry}>Coba lagi</button></div>;
  if(!number) return null;
  const manage=semesterManager(workspace,user);
  return <div className="flex flex-wrap items-center gap-2 px-3.5 sm:px-8 pt-3 text-sm font-medium text-slate-800 dark:text-white">
    <label className="flex items-center gap-2 rounded-full bg-[#e2dbfa] semester-choice text-[#302842] px-3">
      <GraduationCap size={18}/>
      <ClassySelect className="max-w-[55vw] h-10 bg-transparent font-semibold" aria-label="Lihat semester" value={number} onChange={e=>select(Number(e.target.value))}>
        {Array.from({length:count},(_,i)=>i+1).map(n=><option key={n} value={n}>Semester {n}{n===active?' · Aktif':''}</option>)}
      </ClassySelect>
    </label>
    {number!==active && <button className="underline p-2" onClick={()=>select(active)}>Kembali ke semester {active}</button>}
    {manage && <div className="flex flex-wrap gap-2 sm:ml-auto">
      {number!==active && <button className="rounded-full bg-[#cce9df] text-[#224838] px-4 py-2" onClick={()=>ask(number)}>Jadikan aktif</button>}
      <button className="flex items-center gap-1 rounded-full bg-[#292534] text-white px-4 py-2.5" onClick={()=>ask(count+1)}><Plus size={16}/>Buat Semester {count+1}</button>
    </div>}
    {!manage && count===1 && <p className="text-xs text-slate-600">Semester 2 belum dibuat. Hubungi Komti untuk mengaktifkannya.</p>}
    {number!==active && <p className="basis-full text-xs text-slate-600 dark:text-slate-300">
      Kamu sedang melihat Semester {number}. Semester {active} tetap aktif untuk kelas.
    </p>}
    {manage && pending && <ModalPortal maxWidth="max-w-md" onClose={()=>!saving && setPending(null)}>
      <div className="p-5 space-y-4 bg-white rounded-3xl overflow-auto text-slate-900">
        <header className="flex items-center justify-between">
          <h2 className="text-xl">{pending.target>pending.count?'Buat dan aktifkan':'Aktifkan'} Semester {pending.target}?</h2>
          <button className="grid place-items-center shrink-0" aria-label="Tutup" disabled={saving} onClick={()=>setPending(null)}><X size={18}/></button>
        </header>
        <p>Semua anggota akan masuk ke Semester {pending.target} saat membuka kelas ini. Anggota dan kode kelas tetap sama.</p>
        {pending.target>pending.count && <p className="p-4 rounded-2xl bg-[#ede8fa]">Jadwal, tugas, pengumpulan, materi, dan pengumuman mulai kosong. Semester sebelumnya tetap bisa dibuka dari daftar semester.</p>}
        {error && <p role="alert" className="text-rose-700">{error}</p>}
        <footer className="flex justify-between gap-2">
          <button disabled={saving} onClick={()=>setPending(null)}>Batal</button>
          <button className="rounded-full bg-[#292534] text-white px-4 py-3" disabled={saving} onClick={confirm}>{saving?'Menyimpan…':'Aktifkan Semester '+pending.target}</button>
        </footer>
      </div>
    </ModalPortal>}
  </div>;
}
