import React, { useRef, useState } from 'react';
import { ArrowRight, ImagePlus, X } from 'lucide-react';
import { categories } from '../utils/announcementBoard';
import ModalPortal from './ModalPortal';
import { useConfirmation } from './useConfirmation';

const steps = ['Pesan','Pengaturan','Periksa'];
const input = 'block w-full rounded-xl bg-white border border-stone-200 p-3 mt-2 font-normal text-base sm:text-sm';
const row = 'flex items-center justify-between gap-2';
const primary = 'flex items-center gap-2 px-4 py-3 bg-slate-900 text-white rounded-xl disabled:opacity-50';

export default function AnnouncementWizard({ publish, close, blocked, className, author }) {
  const [step,setStep] = useState(0);
  const [title,setTitle] = useState('');
  const [message,setMessage] = useState('');
  const [type,setType] = useState('general');
  const [pinned,setPinned] = useState(false);
  const [email,setEmail] = useState(!blocked);
  const [photo,setPhoto] = useState(null);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const [ask,confirmation] = useConfirmation();
  const body = useRef(null);
  async function dismiss() {
    if (busy) return;
    if ((!title && !message && !photo) || await ask('Pesan dan lampiran belum disimpan.',{
      title:'Buang pengumuman?',confirmText:'Buang',cancelText:'Lanjut menulis',type:'warning'
    })) close();
  }
  function move(to) {
    if (to>step && (!title.trim() || !message.trim())) return setError('Isi judul dan pesan sebelum lanjut.');
    setError('');
    setStep(to);
    body.current.scrollTop=0;
    body.current.focus();
  }
  function attach(e) {
    const file=e.target.files?.[0];
    e.target.value='';
    if (!file) return;
    if (!file.type.startsWith('image/') || file.size>6*1024*1024) return setError('Pilih gambar berukuran maksimal 6 MB.');
    setBusy(true);
    setError('');
    const reader=new FileReader();
    reader.onload=()=>setPhoto({url:reader.result,name:file.name,type:file.type,size:(file.size/1024).toFixed(1)+' KB'});
    reader.onerror=()=>setError('Gambar gagal dibaca. Coba pilih ulang.');
    reader.onloadend=()=>setBusy(false);
    reader.readAsDataURL(file);
  }
  async function send() {
    if (busy) return;
    setBusy(true);
    try {
      await publish({ title:title.trim(), message:message.trim(), author, type, pinned,
        attachment:photo, sendEmail:email && !blocked });
    } catch (err) {
      setError(err.message || 'Gagal memublikasikan pengumuman.');
      setBusy(false);
    }
  }
  return <>
    <ModalPortal onClose={busy?undefined:dismiss} maxWidth="max-w-xl">
      <div className="bg-white overflow-hidden flex flex-col text-sm font-semibold">
        <header className="bg-gradient-to-r from-blue-100 to-purple-100 p-4 sm:p-6">
          <div className={row}>
            <h2 className="font-bold text-lg">Buat pengumuman</h2>
            <span className="ml-auto text-xs">{step+1} dari 3</span>
            <button aria-label="Tutup pengumuman" className="rounded-full bg-white/80 p-2" disabled={busy} onClick={dismiss}><X size={17}/></button>
          </div>
          <nav className="mt-4 flex gap-2" aria-label="Langkah pengumuman">
            {steps.map((label,i)=><button key={label} aria-current={i===step?'step':undefined} disabled={busy || i>=step}
              onClick={()=>move(i)} className={'flex-1 text-xs border-t-4 pt-2 '+(i<=step?'border-indigo-600 text-indigo-900':'border-white text-slate-600')}>{label}</button>)}
          </nav>
        </header>
        <div ref={body} tabIndex={-1} className="overflow-y-auto outline-none space-y-4 p-4 sm:p-6" onChange={()=>setError('')}>
          {!step && <>
            <label className="block">Judul<input className={input} value={title} onChange={e=>setTitle(e.target.value)} placeholder="Contoh: Perubahan ruang praktikum"/></label>
            <label className="block">Pesan<textarea className={input} rows={5} value={message} onChange={e=>setMessage(e.target.value)} placeholder="Tulis informasi yang perlu diketahui teman sekelas…"/></label>
            <fieldset><legend className="mb-2">Kategori</legend>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {Object.entries(categories).map(([id,label])=><button key={id} aria-pressed={id===type}
                  onClick={()=>{setType(id);setPinned(id==='important');}}
                  className="bg-white border border-stone-200 rounded-xl px-2 py-2.5 aria-pressed:border-indigo-400 aria-pressed:bg-indigo-100">{label}</button>)}
              </div>
            </fieldset>
          </>}
          {step===1 && <>
            <label className="flex gap-2 items-center justify-center p-5 bg-blue-50 border border-dashed border-blue-300 rounded-2xl cursor-pointer focus-within:ring">
              <ImagePlus size={18}/>{photo?'Ganti gambar':'Tambah gambar'} · maks. 6 MB
              <input type="file" className="sr-only" disabled={busy} accept="image/*" onChange={attach}/>
            </label>
            {photo && <div><img className="mx-auto rounded-xl max-h-40" src={photo.url} alt={photo.name}/>
              <button onClick={()=>setPhoto(null)} className="text-rose-700 p-2">Hapus gambar</button></div>}
            <label className="flex gap-3 rounded-xl p-4 bg-orange-100"><input type="checkbox" checked={pinned} onChange={e=>setPinned(e.target.checked)}/>Sematkan di atas daftar pengumuman</label>
            <label className="flex gap-3 rounded-xl p-4 bg-violet-100"><input type="checkbox" disabled={blocked} checked={!blocked && email} onChange={e=>setEmail(e.target.checked)}/>{blocked?'Email dinonaktifkan untuk kelas ini':'Kirim notifikasi email ke anggota kelas'}</label>
          </>}
          {step===2 && <>
            <section className="bg-white border border-stone-200 rounded-2xl p-4 space-y-3 [overflow-wrap:anywhere]">
              <div className={row}><span className="text-xs text-indigo-800">{categories[type]}{pinned && ' · Disematkan'}</span>
                <button className="text-indigo-800" disabled={busy} onClick={()=>move(0)}>Ubah</button></div>
              <h3 className="text-lg font-bold">{title}</h3>
              <p className="text-xs text-slate-600">{author} · {className}</p>
              <p className="font-normal whitespace-pre-wrap">{message}</p>
              {photo && <img className="max-h-48 rounded-xl mx-auto" src={photo.url} alt={photo.name}/>}
            </section>
            <p className="bg-violet-50 p-3 rounded-xl">{email && !blocked?'Notifikasi email akan dikirim ke anggota kelas.':'Publikasi di Classy saja, tanpa email.'}</p>
          </>}
        </div>
        <footer className="p-4 border-t border-stone-200">
          {error && <p role="alert" className="mb-2 text-rose-700">{error}</p>}
          <div className={row}>
            <button disabled={busy} onClick={()=>step?move(step-1):dismiss()}>{step?'Kembali':'Batal'}</button>
            {step===2 ? <button key="publish" disabled={busy} onClick={send} className={primary}>{busy?'Menyimpan…':'Publikasikan'}</button>
              : <button key="next" disabled={busy} onClick={()=>move(step+1)} className={primary}>{step?'Periksa':'Lanjut'}<ArrowRight size={15}/></button>}
          </div>
        </footer>
      </div>
    </ModalPortal>
    {confirmation}
  </>;
}
