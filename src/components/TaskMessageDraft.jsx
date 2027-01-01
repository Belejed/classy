import React,{useState} from 'react';
import {Check, ClipboardPenLine, Sparkles, X} from 'lucide-react';
import {taskDraft,missingDraftFields} from '../utils/taskDraft';

const example='Teman-teman, buat kelompok isi 4 orang. Analisis jurnal tentang sistem informasi, kumpulkan PDF Jumat depan lewat Drive.';

export default function TaskMessageDraft({courses,message,onMessage,onApply,onCancel}) {
  const [preview,setPreview]=useState(null);
  function edit(next) {
    setPreview(null);
    onMessage(next);
  }

  const missing=preview && missingDraftFields(preview);
  return <section aria-label="Isi dari pesan dosen" className="min-w-0 space-y-3">
    <div className="flex items-center justify-between gap-2">
      <h3 className="flex items-center gap-2 text-base"><ClipboardPenLine size={18}/>Pesan dosen</h3>
      <button type="button" aria-label="Tutup pesan dosen" onClick={onCancel} className="p-2"><X size={17}/></button>
    </div>
    {!preview && <>
    <textarea autoFocus value={message} maxLength={3000} rows={5}
      aria-label="Pesan dosen" placeholder="Tempel pesan dari WhatsApp atau grup kelas di sini"
      className="block w-full resize-y rounded-2xl border border-stone-200 p-3 text-base font-normal leading-relaxed"
      onChange={event=>edit(event.target.value)}/>
    <div className="flex justify-between text-xs text-slate-600">
      <button type="button" className="underline underline-offset-2" onClick={()=>edit(message?'':example)}>{message?'Kosongkan':'Coba contoh pesan'}</button>
      <span>{message.length} / 3.000</span>
    </div>
      <p className="text-xs font-normal text-slate-700">Pesan diolah di perangkat ini. Periksa draf sebelum mengisi formulir.</p>
      <button type="button" disabled={!message.trim()} onClick={()=>setPreview(taskDraft(message,courses))}
        className="w-full bg-[#292534] text-white rounded-2xl px-4 py-3.5 disabled:opacity-50 flex justify-center gap-2 items-center">
        <Sparkles size={17}/>Susun di perangkat
      </button>
    </>}
    {preview && <>
      <div className="flex items-center justify-between gap-3 text-xs text-slate-700">
        <span>{message.length} karakter</span>
        <button type="button" className="underline underline-offset-2 p-1" onClick={()=>edit(message)}>Ubah pesan</button>
      </div>
      <section className="rounded-2xl p-4 bg-[#f6f3ed] space-y-2 [overflow-wrap:anywhere]">
        <p className="text-xs text-slate-600">Draf dari perangkat</p>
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
