import React,{useEffect,useRef,useState} from 'react';
import {Check, ClipboardPenLine, Sparkles, X} from 'lucide-react';
import {auth} from '../firebase';
import {taskDraft,missingDraftFields} from '../utils/taskDraft';

const example='Teman-teman, buat kelompok isi 4 orang. Analisis jurnal tentang sistem informasi, kumpulkan PDF Jumat depan lewat Drive.';

export default function TaskMessageDraft({classId,courses,message,onMessage,onApply,onCancel}) {
  const [preview,setPreview]=useState(null);
  const [online,setOnline]=useState(false);
  const [pending,setPending]=useState(false);
  const [notice,setNotice]=useState('');
  const controller=useRef(null);
  useEffect(()=>()=>controller.current?.abort(),[]);

  function edit(next) {
    setOnline(false);
    setPreview(null);
    setNotice('');
    onMessage(next);
  }

  async function extract() {
    if (pending || !message.trim()) return;
    setNotice('');
    if (!online) {
      setPreview(taskDraft(message,courses));
      return;
    }
    setPending(true);
    const active=new AbortController();
    controller.current=active;
    try {
      const token=await auth.currentUser?.getIdToken();
      if (!token || active.signal.aborted) throw Error();
      const response=await fetch('/api/ai-task-draft',{
        method:'POST',signal:active.signal,
        headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},
        body:JSON.stringify({classId,message:message.trim(),approved:true,provider:'openai'})
      });
      if (!response.ok) {
        const reason={403:'Izin AI untuk tugas belum aktif atau akses kelas terbatas.',429:'Batas pemakaian AI bulan ini sudah tercapai.'};
        setOnline(false);
        setNotice(reason[response.status] || 'AI Office belum tersedia. Coba susun di perangkat.');
        return;
      }
      const result=await response.json();
      if (!result?.title || !result.description) throw Error();
      setPreview(taskDraft(message,courses,result));
    } catch {
      if (!active.signal.aborted) setOnline(false);
      if (!active.signal.aborted) setNotice('Gagal memuat draf AI. Coba susun di perangkat.');
    } finally {
      if (!active.signal.aborted) setPending(false);
    }
  }

  const missing=preview && missingDraftFields(preview);
  return <section aria-label="Isi dari pesan dosen" className="min-w-0 space-y-3">
    <div className="flex items-center justify-between gap-2">
      <h3 className="flex items-center gap-2 text-base"><ClipboardPenLine size={18}/>Pesan dosen</h3>
      <button type="button" aria-label="Tutup pesan dosen" onClick={onCancel} className="p-2"><X size={17}/></button>
    </div>
    {!preview && <>
    <textarea autoFocus value={message} maxLength={3000} rows={5} disabled={pending}
      aria-label="Pesan dosen" placeholder="Tempel pesan dari WhatsApp atau grup kelas di sini"
      className="block w-full resize-y rounded-2xl border border-stone-200 p-3 text-base font-normal leading-relaxed"
      onChange={event=>edit(event.target.value)}/>
    <div className="flex justify-between text-xs text-slate-600">
      <button type="button" disabled={pending} className="underline underline-offset-2" onClick={()=>edit(message?'':example)}>{message?'Kosongkan':'Coba contoh pesan'}</button>
      <span>{message.length} / 3.000</span>
    </div>
      <div className="rounded-2xl bg-[#f3effb] p-3 text-sm">
        <label className="flex items-start gap-2 cursor-pointer">
          <input type="checkbox" disabled={pending} checked={online} className="mt-1 accent-indigo-700" onChange={e=>{setOnline(e.target.checked);setNotice('')}}/>
          <span>Izinkan AI Office merapikan judul dan deskripsi</span>
        </label>
        <p className="mt-2 font-normal text-xs leading-relaxed text-slate-700">{online?
          'Saat kamu menekan Susun dengan AI, isi pesan dikirim ke OpenAI. Hapus nama, NIM, nomor HP, dan tautan privat dulu.':
          'Pesan diolah di perangkat ini. Kamu bisa memeriksa draf sebelum mengisi formulir.'}</p>
      </div>
      {notice && <p role="alert" className="text-amber-900 font-normal">{notice}</p>}
      <button type="button" disabled={pending || !message.trim()} onClick={extract}
        className="w-full bg-[#292534] text-white rounded-2xl px-4 py-3.5 disabled:opacity-50 flex justify-center gap-2 items-center">
        <Sparkles size={17}/>{pending?'Menyusun…':online?'Susun dengan AI':'Susun di perangkat'}
      </button>
    </>}
    {preview && <>
      <div className="flex items-center justify-between gap-3 text-xs text-slate-700">
        <span>{message.length} karakter</span>
        <button type="button" className="underline underline-offset-2 p-1" onClick={()=>edit(message)}>Ubah pesan</button>
      </div>
      <section className="rounded-2xl p-4 bg-[#f6f3ed] space-y-2 [overflow-wrap:anywhere]">
        <p className="text-xs text-slate-600">{online?'Draf AI Office':'Draf dari perangkat'}</p>
        <h3 className="text-lg leading-tight">{preview.title || 'Judul belum tersedia'}</h3>
        <p className="whitespace-pre-wrap font-normal max-h-36 overflow-y-auto">{preview.description}</p>
        {preview.instructions && <p className="text-sm text-indigo-950">{preview.instructions}</p>}
        <dl className="grid gap-1 text-sm">
          {[['Mata kuliah',preview.course],['Jenis',({group:'Kelompok',individual:'Individu'})[preview.submissionType]],
            ['Pengumpulan',preview.submissionRequired===null?'':preview.submissionRequired?'Unggah file atau tautan':'Kertas'],
            ['Tanggal',preview.dueDate],['Jam',preview.dueTime]].map(([label,value])=>
            <div key={label} className="flex gap-3 justify-between"><dt className="font-normal">{label}</dt>
              <dd className={'min-w-0 text-right '+(value?'':'text-amber-900')}>{value || 'Perlu dikonfirmasi'}</dd></div>)}
        </dl>
      </section>
      {missing.length>0 && <p className="text-xs leading-relaxed text-amber-900">Lengkapi {missing.join(', ')} di formulir sebelum menerbitkan.</p>}
      <button type="button" onClick={()=>onApply(preview)} className="w-full flex items-center justify-center gap-2 rounded-2xl bg-[#292534] py-3.5 text-white">
        <Check size={17}/>Gunakan draf
      </button>
    </>}
    <button type="button" className="block p-2 mx-auto text-sm text-slate-600" onClick={onCancel}>Kembali ke formulir</button>
  </section>;
}
