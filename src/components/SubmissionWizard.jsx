import React, { useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Link2, Upload, X } from 'lucide-react';
import ModalPortal from './ModalPortal';
import { useConfirmation } from './useConfirmation';
import { PreviewFile, TimeLeft } from './SubmissionTools';
import { isTaskOverdue, submissionUrl } from '../utils/taskStatus';

const row = 'flex items-center justify-between gap-2';
const primary = 'rounded-xl bg-slate-900 text-white px-4 py-3 flex items-center gap-2 disabled:opacity-50';
const options = [
  ['file', Upload, 'Berkas', 'PDF, gambar, dokumen, atau beberapa berkas sekaligus.'],
  ['link', Link2, 'Tautan', 'Google Drive, Canva, Figma, YouTube, atau situs lain.']
];

export default function SubmissionWizard({
  task, revising, method, setMethod, files, url, title, groupName, members,
  groupForm, linkForm, fileForm, onClose, onSend, busy
}) {
  const paper = task.submissionRequired === false;
  const group = task.submissionType === 'group';
  const link = !paper && method === 'link';
  const steps = [...(group ? ['Anggota'] : []), ...(!paper ? ['Metode'] : []), paper ? 'Lampiran' : 'Isi', 'Periksa'];
  const [index,setIndex] = useState(0);
  const [error,setError] = useState('');
  const [ask,confirmation] = useConfirmation();
  const body = useRef(null);
  const step = steps[index];
  const review = step === 'Periksa';
  const markOnly = paper && !files.length;
  const target = submissionUrl(url);
  async function dismiss() {
    if (busy) return;
    if (files.length || url || title || groupName || members.length > 1) {
      const discard = await ask('Semua isian di formulir ini akan dihapus. Pengumpulan sebelumnya tetap tersimpan.', {
        title: 'Batalkan pengumpulan?', confirmText: 'Buang isian', cancelText: 'Lanjut mengisi', type: 'warning'
      });
      if (!discard) return;
    }
    onClose();
  }
  function move(next) {
    if (next > index && step === 'Isi') {
      if (link && !target) return setError('Masukkan tautan yang valid, misalnya https://drive.google.com/…');
      if (!link && !files.length) return setError('Pilih minimal satu berkas sebelum lanjut.');
    }
    setError('');
    setIndex(next);
    body.current.scrollTop = 0;
    body.current.focus();
  }
  return <>
    <ModalPortal maxWidth="max-w-xl" onClose={busy ? undefined : dismiss}>
      <div className="bg-white flex flex-col overflow-hidden text-sm">
        <header className="bg-gradient-to-r from-blue-100 to-purple-100 p-4 sm:p-6">
          <div className={row}>
            <h2 className="font-bold text-lg">{revising ? 'Kirim ulang tugas' : 'Kumpulkan tugas'}</h2>
            <span className="ml-auto text-xs font-semibold">{index+1} dari {steps.length}</span>
            <button aria-label="Tutup pengumpulan" className="rounded-full bg-white/80 p-2" disabled={busy} onClick={dismiss}><X size={17}/></button>
          </div>
          <p className="truncate text-slate-600 text-xs">{task.title}</p>
          <nav aria-label="Tahapan pengumpulan" className="flex gap-1.5 mt-4">
            {steps.map((label,i) => <button key={label} aria-current={index===i?'step':undefined}
              disabled={busy || i>=index} onClick={() => move(i)}
              className={'flex-1 font-semibold text-xs border-t-4 pt-2 '+(i<=index?'border-indigo-600 text-indigo-900':'border-white text-slate-600')}>
              {label}
            </button>)}
          </nav>
        </header>
        <div ref={body} tabIndex={-1} className="space-y-3 p-4 sm:p-6 overflow-y-auto outline-none" onChange={() => setError('')}>
          {step === 'Anggota' && groupForm}
          {step === 'Metode' && <>
            <h3 className="font-bold">Bagaimana kamu akan mengumpulkan tugas?</h3>
            {options.map(([id,Icon,label,hint]) => <button key={id} aria-pressed={method===id} onClick={() => setMethod(id)}
              className="w-full flex items-center gap-3 text-left bg-white border border-stone-200 rounded-2xl p-4 aria-pressed:bg-indigo-50 aria-pressed:border-indigo-400">
              <Icon size={20} className="shrink-0 text-indigo-700"/>
              <span className="flex-1"><strong>{label}</strong><span className="block text-xs text-slate-600 mt-1">{hint}</span></span>
              {method===id && <Check size={18} className="text-indigo-700"/>}
            </button>)}
          </>}
          {step === 'Isi' && (link ? linkForm : fileForm)}
          {step === 'Lampiran' && <>
            <p className="rounded-xl p-3 bg-amber-100 text-amber-950">Tugas ini dikumpulkan di kertas. Kamu bisa lanjut tanpa berkas untuk menandai tugas selesai.</p>
            {fileForm}
          </>}
          {review && <>
            <div className={row+' flex-wrap'}><strong>Periksa sebelum kirim</strong><TimeLeft task={task}/></div>
            <section className="p-4 rounded-2xl bg-violet-50 break-words space-y-1">
              <div className={row}><strong>{group ? groupName.trim() || 'Kelompok' : 'Individu'}</strong>
                {group && <button disabled={busy} className="text-indigo-700" onClick={() => move(0)}>Ubah anggota</button>}
              </div>
              <p>{members.join(', ')}</p>
              {group && members.length===1 && <p className="text-amber-800">Hanya namamu yang tercantum.</p>}
            </section>
            <section className="p-4 rounded-2xl bg-blue-50 space-y-2 [overflow-wrap:anywhere]">
              <div className={row}><strong>{markOnly ? 'Kertas tanpa lampiran' : link ? 'Tautan' : files.length+' berkas'}</strong>
                <button className="text-indigo-700" disabled={busy} onClick={() => move(index-1)}>Ubah</button>
              </div>
              {link ? <><p>{title}</p><a className="text-indigo-800 underline" href={target} target="_blank" rel="noopener noreferrer">{target}</a>
                <p className="text-xs">Pastikan dosen dan PJ bisa membuka tautan ini.</p></>
                : files.map((file,i) => <div key={i} className={row}><span>{file.name}</span><PreviewFile file={file}/></div>)}
            </section>
            {isTaskOverdue(task.dueDate,task.dueTime) && <p className="text-rose-800">Pengumpulan akan tercatat terlambat.</p>}
            {revising && <p className="text-amber-900">Kiriman ini akan menggantikan pengumpulan sebelumnya.</p>}
          </>}
        </div>
        <footer className="p-4 border-t border-stone-200 font-semibold">
          {error && <p role="alert" className="text-rose-700 mb-3">{error}</p>}
          <div className={row}>
            <button disabled={busy} onClick={() => index ? move(index-1) : dismiss()} className="flex items-center gap-1 py-3">
              {index ? <><ArrowLeft size={15}/> Kembali</> : 'Batal'}
            </button>
            {review ? <button key="send" disabled={busy} onClick={() => onSend(markOnly ? 'paper' : link ? 'link' : 'file')} className={primary}>
              {busy ? 'Menyimpan…' : markOnly ? 'Tandai selesai' : revising ? 'Kirim ulang' : 'Kumpulkan'}
            </button> : <button key="next" onClick={() => move(index+1)} className={primary}>
              {index===steps.length-2 ? 'Periksa' : 'Lanjut'} <ArrowRight size={15}/>
            </button>}
          </div>
        </footer>
      </div>
    </ModalPortal>
    {confirmation}
  </>;
}
