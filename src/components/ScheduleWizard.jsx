import ClassySelect from './ClassySelect';
import React, {useRef,useState} from 'react';
import {ArrowLeft,ArrowRight,X} from 'lucide-react';
import ModalPortal from './ModalPortal';
import {useConfirmation} from './useConfirmation';
import {conflicts} from '../utils/scheduleTools';
import {categories,createDraft,dayName,frequencies,scheduleError,schedulePayload,weekdays} from '../utils/scheduleDraft';

const steps=['Agenda','Waktu','Detail','Periksa'];
const field='mt-1.5 block w-full min-w-0 bg-white rounded-xl p-3 border border-stone-200 text-base sm:text-sm font-normal focus:outline-indigo-500';
const row='flex items-center justify-between gap-2';
const primary='inline-flex items-center gap-2 bg-slate-900 text-white px-4 py-3 rounded-xl disabled:opacity-50';
const dateLabel=date=>new Date(date+'T12:00:00').toLocaleDateString('id-ID',{dateStyle:'full'});
const temporaryTypes=['Kuliah Pengganti','Jadwal Sementara','Kelas Tambahan','Jadwal Ujian / Kuis','Lainnya'];

export default function ScheduleWizard({initial,slots,close,save}) {
  const [draft,setDraft]=useState(()=>createDraft(initial));
  const [step,setStep]=useState(0);
  const [dirty,setDirty]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [ask,confirmation]=useConfirmation();
  const body=useRef(null);
  const editing=!!initial.event;
  const once=draft.frequency==='once';
  const payload=schedulePayload(draft);
  const clashes=step===1 || step===3 ? conflicts(slots,payload,initial.event?.id) : [];
  const heading=draft.type==='other'?'kegiatan':draft.type==='deadline'?'ujian':'jadwal kuliah';

  function update(patch) {
    setDraft(prev=>({...prev,...patch}));
    setDirty(true);
    setError('');
  }
  function input(key) {
    return {className:field,value:draft[key],onChange:e=>update({[key]:e.target.value})};
  }
  function choose(type) {
    if (type===draft.type) return;
    const special=type==='deadline'||type==='other';
    const temporaryType=type==='deadline'?'Jadwal Ujian / Kuis':type==='other'?'Lainnya':
      ['Jadwal Ujian / Kuis','Lainnya'].includes(draft.temporaryType)?'Jadwal Sementara':draft.temporaryType;
    update({type,temporaryType,...(!editing && special && {frequency:'once'})});
  }
  function move(next) {
    const issue=next>step && scheduleError(draft,step);
    if (issue) return setError(issue);
    setError('');
    setStep(next);
    body.current.scrollTop=0;
    body.current.focus();
  }
  async function dismiss() {
    if (busy) return;
    if (!dirty || await ask('Isian yang belum disimpan akan hilang.',{
      title:'Buang perubahan?',confirmText:'Buang perubahan',cancelText:'Lanjut mengisi',type:'warning'
    })) close();
  }
  async function submit() {
    if (busy) return;
    const issue=scheduleError(draft,step);
    if (issue) return setError(issue);
    if (clashes.length && !await ask('Bentrok dengan '+clashes.map(s=>s.title).join(', ')+'. Tetap simpan jadwal?',{
      title:'Jadwal bentrok',type:'warning',confirmText:'Tetap simpan',cancelText:'Batal'
    })) return;
    setBusy(true);
    try { await save(payload); }
    catch (err) {
      setError(err.message || 'Gagal menyimpan jadwal. Coba lagi.');
      setBusy(false);
    }
  }

  return <>
    <ModalPortal onClose={busy?undefined:dismiss} maxWidth="max-w-xl">
      <div className="bg-white flex flex-col overflow-hidden text-sm font-semibold">
        <header className="bg-gradient-to-r from-blue-100 to-purple-100 p-4 sm:p-6">
          <div className={row}>
            <h2 className="font-bold text-lg">{editing?'Edit':'Tambah'} {heading}</h2>
            <span className="text-xs ml-auto shrink-0">{step+1} dari 4</span>
            <button aria-label="Tutup formulir" disabled={busy} onClick={dismiss} className="rounded-full bg-white/80 p-2"><X size={17}/></button>
          </div>
          <nav className="flex gap-1.5 mt-4" aria-label="Langkah jadwal">
            {steps.map((label,i)=><button key={label} disabled={busy || i>=step} onClick={()=>move(i)}
              aria-current={i===step?'step':undefined} className={'flex-1 border-t-4 pt-2 text-xs '+(i<=step?'border-indigo-600 text-indigo-900':'border-white text-slate-600')}>{label}</button>)}
          </nav>
        </header>
        <div ref={body} tabIndex={-1} className="p-4 sm:p-6 overflow-y-auto space-y-4 outline-none">
          {step===0 && <>
            <fieldset>
              <legend className="mb-2">Jenis agenda</legend>
              <div className="grid grid-cols-2 gap-2">
                {Object.entries(categories).map(([id,label])=><button key={id} aria-pressed={draft.type===id} onClick={()=>choose(id)}
                  className="text-xs sm:text-sm p-3 bg-white border border-stone-200 rounded-xl aria-pressed:border-indigo-400 aria-pressed:bg-indigo-100">{label}</button>)}
              </div>
            </fieldset>
            <label className="block">Judul agenda
              <input {...input('title')} required placeholder={draft.type==='other'?'Contoh: Rapat kelas':draft.type==='deadline'?'Contoh: UAS Basis Data':'Contoh: Pemrograman Web'}/>
            </label>
            <label className="block">Frekuensi
              <ClassySelect {...input('frequency')}>
                {Object.entries(frequencies).map(([id,text])=><option value={id} key={id}>{text}</option>)}
              </ClassySelect>
            </label>
            {payload.isTemporary && ['class','assignment'].includes(draft.type) && <label className="block">Jenis jadwal sementara
              <ClassySelect {...input('temporaryType')}>
                {temporaryTypes.filter(t=>!['Jadwal Ujian / Kuis','Lainnya'].includes(t) || t===draft.temporaryType).map(t=><option key={t}>{t}</option>)}
              </ClassySelect>
            </label>}
          </>}
          {step===1 && <>
            {once ? <label className="block">Tanggal pelaksanaan {payload.day && '· '+payload.day}
              <input {...input('date')} type="date" required onChange={e=>update({date:e.target.value,day:dayName(e.target.value)||draft.day})}/>
            </label> : <label className="block">Hari setiap minggu
              <ClassySelect {...input('day')}>{weekdays.map(day=><option key={day}>{day}</option>)}</ClassySelect>
            </label>}
            <div className="grid grid-cols-2 gap-2">
              <label className="min-w-0">Mulai (WIB)<input type="time" {...input('startTime')} required/></label>
              <label className="min-w-0">Selesai (WIB)<input type="time" {...input('endTime')} required/></label>
            </div>
            <label className="block">Lokasi (opsional)<input {...input('room')} placeholder="Ruang A.302 atau tautan kelas"/></label>
          </>}
          {step===2 && <>
            <p className="rounded-xl bg-blue-50 p-3 text-blue-950 font-normal">Semua isian di langkah ini opsional.</p>
            <label className="block">Dosen atau penanggung jawab<input {...input('lecturer')} placeholder="Nama lengkap"/></label>
            <label className="block">Nomor WhatsApp<input type="tel" {...input('lecturerPhone')} placeholder="08…"/></label>
            {payload.isTemporary && <label className="block">Keterangan jadwal<input {...input('temporaryReason')} placeholder="Contoh: Perubahan ruangan"/></label>}
            <label className="block">Catatan<textarea {...input('description')} rows={2} placeholder="Contoh: Bawa laptop dan kartu ujian"/></label>
          </>}
          {step===3 && [
            [payload.title,categories[payload.type],frequencies[draft.frequency],['class','assignment'].includes(payload.type) && payload.temporaryType],
            [once?dateLabel(draft.date):'Setiap '+payload.day,
              payload.startTime+' – '+payload.endTime+' WIB',payload.room],
            [payload.lecturer,payload.lecturerPhone,payload.temporaryReason,payload.description]
          ].map((lines,i)=><section key={i} className="bg-stone-100 rounded-2xl p-3 [overflow-wrap:anywhere]">
            <div className={row+' text-xs text-indigo-800 mb-1'}>{steps[i]}<button disabled={busy} onClick={()=>move(i)} className="px-2 py-1">Ubah</button></div>
            {lines.some(Boolean)?lines.map((line,j)=>line && <p key={j} className="font-normal whitespace-pre-wrap">{line}</p>):'Tanpa detail tambahan'}
          </section>)}
          {!!clashes.length && <div role="alert" className="rounded-xl bg-amber-100 text-amber-950 p-3 text-xs">
            <strong>Jadwal bentrok</strong>
            {clashes.map(s=><p key={s.id} className="mt-1 font-normal">{s.title} · {s.temporaryDate?dateLabel(s.temporaryDate):s.day} · {s.startTime}–{s.endTime}</p>)}
          </div>}
        </div>
        <footer className="p-4 border-t border-stone-200">
          {error && <p role="alert" className="text-rose-700 mb-3">{error}</p>}
          <div className={row}>
            <button disabled={busy} className="flex items-center gap-1 py-3" onClick={()=>step?move(step-1):dismiss()}>
              {step?<><ArrowLeft size={15}/> Kembali</>:'Batal'}
            </button>
            {step===3 ? <button key="save" disabled={busy} className={primary} onClick={submit}>
              {busy?'Menyimpan…':editing?'Simpan perubahan':'Simpan jadwal'}
            </button> : <button key="next" className={primary} onClick={()=>move(step+1)}>{step===2?'Periksa':'Lanjut'}<ArrowRight size={15}/></button>}
          </div>
        </footer>
      </div>
    </ModalPortal>
    {confirmation}
  </>;
}
