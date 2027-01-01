import TaskMessageDraft from './TaskMessageDraft';
import {missingDraftFields} from '../utils/taskDraft';
import React, { useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Paperclip, Sparkles, X } from 'lucide-react';
import ModalPortal from './ModalPortal';
import { useConfirmation } from './useConfirmation';
import { localDay, isTaskOverdue } from '../utils/taskStatus';
import { taskDestination } from '../utils/driveFolders';
import { uploadToGoogleDrive } from '../utils/driveUpload';

const steps = ['Info tugas', 'Pengumpulan', 'Materi', 'Periksa'];
const field = 'block w-full min-w-0 mt-1.5 rounded-xl border border-stone-200 bg-white p-3 text-base sm:text-sm font-normal focus:outline-indigo-500';
const chip = 'rounded-xl bg-white border border-stone-200 px-3 py-2 font-medium hover:bg-indigo-50';
const row = 'flex items-center justify-between gap-2';

function Choices({ label, options, value, change }) {
  return <fieldset>
    <legend className="mb-2">{label}</legend>
    <div className="grid grid-cols-2 gap-2">
      {options.map(([key, text]) => <button key={String(key)} aria-pressed={key === value}
        className={chip + ' aria-pressed:bg-indigo-100 aria-pressed:border-indigo-400'}
        onClick={() => change(key)}>{text}</button>)}
    </div>
  </fieldset>;
}

export default function TaskWizard({ task, courses, schedules, currentClass, onSave, onClose }) {
  const teacher = course => schedules?.find(s => (s.course || s.title) === course)?.lecturer?.split(',')[0]?.trim() || '';
  const [data, setData] = useState(() => ({
    title: task?.title || '', course: task?.course || courses[0] || '',
    lecturer: task ? task.lecturer || '' : teacher(courses[0]) || currentClass?.lecturer || '',
    dueDate: task?.dueDate || localDay(), dueTime: task?.dueTime || '23:59',
    submissionType: task?.submissionType || 'individual', submissionRequired: task?.submissionRequired !== false,
    description: task?.description || '', instructions: task?.instructions || '',
    attachments: Array.isArray(task?.attachments) ? task.attachments : [],
    ...(!task && { sendEmailNotification: true })
  }));
  const [original,setOriginal]=useState('');
  const [message,setMessage]=useState('');
  const [drafting,setDrafting]=useState(false);
  const [applied,setApplied]=useState(false);
  const [verified,setVerified]=useState(false);
  const [step, setStep] = useState(0);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [link, setLink] = useState('');
  const [name, setName] = useState('');
  const [ask, confirmation] = useConfirmation();
  const uploads = useRef(new WeakMap());
  const driveTask = useRef(task?.driveTask);
  const body = useRef(null);

  function update(patch) {
    if (!Object.hasOwn(patch,'sendEmailNotification')) setVerified(false);
    setData(prev => ({ ...prev, ...patch }));
    setDirty(true);
    setError('');
  }
  async function applyDraft(draft) {
    const course=draft.course;
    if (dirty && !await ask('Draf akan mengganti isian tugas. Berkas dan tautan yang sudah dilampirkan tetap ada.',{
      title:'Gunakan draf baru?',confirmText:'Gunakan draf',cancelText:'Batal',type:'warning'
    })) return;
    update({...draft,lecturer:course?teacher(course):'',sendEmailNotification:false});
    setOriginal(message);
    setApplied(true);
    setDrafting(false);
    body.current.scrollTop=0;

  }
  function input(key) {
    return { className: field, value: data[key], onChange: e => update({ [key]: e.target.value }) };
  }
  async function dismiss() {
    if ((!dirty && !link && !name && !message.trim()) || await ask('Isian yang belum disimpan akan hilang.', {
      title: 'Buang perubahan?', cancelText: 'Lanjut mengisi', confirmText: 'Buang perubahan', type: 'warning'
    })) onClose();
  }
  function move(index) {
    if (drafting) return;
    if (index > step) {
      if (step===1 && !data.submissionType) return setError('Pilih individu atau kelompok.');
      if (step===1 && data.submissionRequired==null) return setError('Pilih cara pengumpulan tugas.');
      if (!data.title.trim()) return setError('Isi judul tugas terlebih dahulu.');
      if (!data.course.trim()) return setError('Isi mata kuliah terlebih dahulu.');
      if (step === 1 && (!data.dueDate || !data.dueTime)) return setError('Lengkapi tanggal dan jam pengumpulan.');
      if (step === 2 && (link || name)) return setError('Lampirkan atau kosongkan tautan sebelum lanjut.');
    }
    setError('');
    setStep(index);
    body.current.scrollTop = 0;
    body.current.focus();
  }
  function addLink(inline) {
    let url;
    try { url = new URL(link.trim()); } catch { /* invalid URL */ }
    if (!url || !['https:', 'http:'].includes(url.protocol)) return setError('Masukkan tautan lengkap dengan https:// atau http://');
    const label = name.trim() || url.hostname;
    if (inline) {
      update({ description: [data.description, '[' + label + '](' + url.href + ')'].filter(Boolean).join('\n') });
    } else {
      update({ attachments: [...data.attachments, { id: 'link_' + Date.now(), name: label, url: url.href, type: 'link', size: 'Tautan Link', isLink: true }] });
    }
    setLink('');
    setName('');
  }

  async function save() {
    if (busy || (applied && (!verified || missingDraftFields(data).length))) return;
    setBusy(true);
    setError('');
    try {
      const payload = { ...data, attachments: [] };
      for (const key of ['title','course','lecturer','description','instructions']) payload[key] = data[key].trim();
      driveTask.current ??= {
        id: task?.id || crypto.randomUUID(), title: payload.title, course: payload.course
      };
      payload.driveTask = driveTask.current;
      for (const item of data.attachments) {
        if (!(item instanceof File)) {
          payload.attachments.push(item);
          continue;
        }
        if (!uploads.current.has(item)) {
          const result = await uploadToGoogleDrive({
            file: item, name: item.name, destination: taskDestination(currentClass, payload)
          });
          const url = result.webViewLink || result.previewUrl;
          if (!url) throw new Error('Gagal mengunggah ' + item.name);
          const fileId = result.fileId || null;
          uploads.current.set(item, {
            id: 'att_' + crypto.randomUUID(), name: item.name, type: item.type,
            size: result.fileSize || (item.size / 1048576).toFixed(2) + ' MB',
            url, fileId, isImage: item.type.startsWith('image/'),
            directUrl: fileId ? 'https://lh3.googleusercontent.com/d/' + fileId : url
          });
        }
        payload.attachments.push(uploads.current.get(item));
      }
      await onSave(payload);
    } catch (err) {
      setError(err.message || 'Gagal menyimpan tugas. Coba lagi.');
      setBusy(false);
    }
  }

  const mode = data.submissionType === 'group' ? 'Kelompok' : 'Individu';
  const method = data.submissionRequired ? 'Unggah file' : 'Kertas';
  const deadline = new Date(data.dueDate + 'T00:00').toLocaleDateString('id-ID', {dateStyle:'long'}) + ' · ' + data.dueTime;
  return <>
    <ModalPortal onClose={busy ? undefined : dismiss} maxWidth="max-w-xl">
      <div className="bg-white overflow-hidden flex flex-col text-sm font-semibold">
        <header className="bg-gradient-to-r from-[#e0edff] to-[#f1e6fc] p-4 sm:p-6">
          <div className={row}>
            <h2 className="text-xl font-bold">{task ? 'Edit tugas' : 'Tambah tugas'}</h2>
            <span className="ml-auto text-xs">{drafting?"Draf tugas":"Langkah "+(step+1)+" dari 4"}</span>
            <button disabled={busy} aria-label="Tutup" className="rounded-full bg-white/70 p-2" onClick={dismiss}><X size={17}/></button>
          </div>
          {!drafting && <nav aria-label="Tahapan tugas" className="flex mt-4 gap-1.5">
            {steps.map((label, i) => <button key={label} disabled={busy || i >= step} onClick={() => move(i)}
              aria-current={i === step ? 'step' : undefined}
              className={'flex-1 text-[10px] sm:text-xs border-t-4 pt-2 ' + (i <= step ? 'border-indigo-600 text-indigo-900' : 'border-white text-slate-600')}>
              {label}
            </button>)}
          </nav>}
        </header>
        <div ref={body} tabIndex={-1} className="overflow-y-auto outline-none p-4 sm:p-6 space-y-4">
          {drafting && error && <p role="alert">{error}</p>}
          {drafting && <TaskMessageDraft courses={courses} message={message}
            onMessage={setMessage} onApply={applyDraft} onCancel={()=>{setDrafting(false);setError('')}}/>}
          {applied && !drafting && <details className="rounded-2xl bg-[#f3effb] px-4 py-3">
            <summary className="cursor-pointer">Pesan asli dosen</summary>
            <p className="whitespace-pre-wrap break-words mt-2 font-normal">{original}</p>
          </details>}
          {step === 0 && !drafting && <>
            {!task && <button type="button" className="w-full flex items-center gap-2 rounded-2xl bg-[#eae2fb] px-4 py-3 text-[#392b54] hover:bg-[#dfd5fa]"
              onClick={()=>{setError('');setDrafting(true);body.current.scrollTop=0;}}>
              <Sparkles size={18}/>Isi dari pesan dosen<ArrowRight size={16} className="ml-auto"/>
            </button>}
            <label className="block">Judul tugas<input {...input('title')} placeholder="Contoh: Laporan praktikum 3" required/></label>
            <label className="block">Mata kuliah
              <input {...input('course')} list="task-courses" required placeholder="Pilih atau ketik mata kuliah"
                onChange={e => update({course:e.target.value, lecturer:teacher(e.target.value) || (data.lecturer === teacher(data.course) ? '' : data.lecturer)})}/>
            </label>
            <datalist id="task-courses">{courses.map(c => <option key={c} value={c}/>)}</datalist>
            <label className="block">Dosen (opsional)<input {...input('lecturer')} placeholder="Nama dosen"/></label>
          </>}
          {step === 1 && <>
            <Choices label="Dikerjakan oleh" options={[['individual','Individu'],['group','Kelompok']]} value={data.submissionType} change={submissionType => update({submissionType})}/>
            <Choices label="Cara pengumpulan" options={[[true,'Unggah file'],[false,'Kertas']]} value={data.submissionRequired} change={submissionRequired => update({submissionRequired})}/>
            {data.submissionRequired===false && <p className="font-normal">Mahasiswa menandai tugas selesai sendiri tanpa mengunggah file.</p>}
            {applied && data.instructions && <p className="bg-amber-50 p-3 rounded-xl font-normal break-words">{data.instructions}</p>}
            <div className="grid grid-cols-[minmax(0,3fr)_minmax(0,2fr)] gap-2">
              <label className="min-w-0">Tenggat<input {...input('dueDate')} type="date"/></label>
              <label className="min-w-0">Jam<input {...input('dueTime')} type="time"/></label>
            </div>
            <div className="flex gap-1 flex-wrap text-xs">
              {[[0,'Hari ini'],[1,'Besok'],[7,'7 hari lagi']].map(([days,label]) => {
                const date = new Date();
                date.setDate(date.getDate()+days);
                return <button key={days} className={chip + ' aria-pressed:bg-indigo-100'} aria-pressed={data.dueDate === localDay(date)} onClick={() => update({dueDate:localDay(date)})}>{label}</button>;
              })}
            </div>
          </>}
          {step === 2 && <>
            <label className="block">Deskripsi (opsional)<textarea {...input('description')} placeholder="Apa yang perlu dikerjakan?"/></label>
            <label className="block">Petunjuk (opsional)<textarea {...input('instructions')} placeholder="Format, nama file, atau tempat pengumpulan"/></label>
            <label className="block">Tautan (opsional)
              <input className={field} value={link} onChange={e => setLink(e.target.value)} type="url" placeholder="https://…"/>
            </label>
            {(link || name) && <>
              <input className={field} value={name} onChange={e => setName(e.target.value)} aria-label="Nama tautan" placeholder="Nama tautan (opsional)"/>
              <div className="flex gap-2 flex-wrap text-xs">
                <button className={chip} onClick={() => addLink(false)}>Lampirkan</button>
                <button className={chip} onClick={() => addLink(true)}>Sisipkan ke deskripsi</button>
                <button onClick={() => {setName(''); setLink(''); setError('');}}>Batal</button>
              </div>
            </>}
            <label className="flex items-center justify-center gap-2 border border-dashed border-indigo-300 rounded-xl p-3 cursor-pointer focus-within:ring">
              <Paperclip size={16}/> Tambah berkas
              <input className="sr-only" type="file" multiple accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.zip,.rar"
                onChange={e => {update({attachments:[...data.attachments,...e.target.files]}); e.target.value='';}}/>
            </label>
            {data.attachments.map((a,i) => <div key={i} className={row}>
              <span className="truncate">{a.name}</span>
              <button aria-label={'Hapus ' + a.name} className="p-2" onClick={() => update({attachments:data.attachments.filter((_,j) => j !== i)})}><X size={16}/></button>
            </div>)}
          </>}
          {step === 3 && <>
            {[[data.title,data.course,data.lecturer],[deadline,mode + ' · ' + method],
              [data.description,data.instructions,...data.attachments.map(a => a.name)].filter(Boolean)].map((lines,i) =>
              <section key={i} className="rounded-2xl bg-stone-100 p-3 [overflow-wrap:anywhere]">
                <div className={row + ' mb-1 text-xs text-indigo-800'}>{steps[i]}<button disabled={busy} className="px-2 py-1" onClick={() => move(i)}>Ubah</button></div>
                {lines.length ? lines.map((line,j) => <p key={j} className="whitespace-pre-wrap font-normal">{line}</p>) : 'Tanpa materi tambahan'}
              </section>)}
            {applied && <label className="flex items-start gap-2 rounded-xl bg-[#e2efdb] p-3">
              <input type="checkbox" disabled={busy} className="mt-1 shrink-0" checked={verified} onChange={e=>setVerified(e.target.checked)}/>
              Saya sudah mencocokkan semua isian dengan pesan dosen.
            </label>}
            {!task && <label className="flex items-center gap-2"><input type="checkbox" disabled={busy} checked={data.sendEmailNotification} onChange={e => update({sendEmailNotification:e.target.checked})}/>Kirim notifikasi email ke kelas</label>}
          </>}
          {(step === 1 || step === 3) && isTaskOverdue(data.dueDate,data.dueTime) && <p className="text-amber-900 bg-amber-100 p-3 rounded-xl">Tenggat ini sudah lewat.</p>}
        </div>
        {!drafting && <footer className="border-t border-stone-200 p-4">
          {error && <p role="alert" className="text-red-700 mb-3 break-words">{error}</p>}
          <div className={row}>
            <button disabled={busy} className="flex items-center gap-1 py-3" onClick={() => step ? move(step-1) : dismiss()}>
              {step ? <><ArrowLeft size={15}/> Kembali</> : 'Batal'}
            </button>
            {step === 3 ? <button disabled={busy || (applied && !verified)} className="disabled:opacity-50 rounded-xl bg-slate-900 text-white px-4 py-3" onClick={save}>
              {busy ? 'Menyimpan…' : task ? 'Simpan perubahan' : 'Publikasikan'}
            </button> : <button className="rounded-xl bg-slate-900 text-white px-5 py-3 flex items-center gap-2" onClick={() => move(step+1)}>
              {step === 2 ? 'Periksa tugas' : 'Lanjut'} <ArrowRight size={15}/>
            </button>}
          </div>
        </footer>}
      </div>
    </ModalPortal>
    {confirmation}
  </>;
}
