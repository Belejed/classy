import React, { useEffect, useState } from 'react';
import { Clock, Download, Eye, X } from 'lucide-react';
import toast from 'react-hot-toast';
import ModalPortal from './ModalPortal';
import { isSubmissionLate } from '../utils/taskStatus';

const stamp = value => value ? new Date(value).toLocaleString('id-ID') : '—';
const button = 'inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold bg-indigo-100 text-indigo-900 rounded-xl hover:bg-indigo-200';

export function TimeLeft({ task }) {
  const [now,setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(timer);
  }, []);
  const minutes = Math.ceil((Date.parse(task.dueDate+'T'+(task.dueTime || '23:59')) + 60000 - now)/60000);
  if (!Number.isFinite(minutes)) return null;
  const text = minutes <= 0 ? 'Lewat tenggat' : minutes >= 1440
    ? Math.floor(minutes/1440)+' hari '+Math.floor(minutes%1440/60)+' jam lagi'
    : (minutes >= 60 ? Math.floor(minutes/60)+' jam ' : '') + minutes%60+' menit lagi';
  return <span className={button + (minutes < 180 ? ' !bg-orange-100 !text-orange-900' : '')}><Clock size={14}/>{text}</span>;
}

export function PreviewFile({ file }) {
  const [url,setUrl] = useState('');
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  const pdf = file.type === 'application/pdf';
  if (!pdf && !/^image\/(png|jpeg|gif|webp|avif|bmp)$/.test(file.type)) return null;
  const close = () => setUrl('');
  return <>
    <button className="p-2 bg-blue-50 text-blue-800 rounded-lg" aria-label={'Pratinjau '+file.name}
      onClick={() => setUrl(URL.createObjectURL(file))}><Eye size={17}/></button>
    {url && <ModalPortal maxWidth="max-w-3xl" onClose={close}>
      <div className="bg-white p-4 space-y-3 overflow-auto">
        <div className="flex items-center gap-2 justify-between"><strong className="truncate">{file.name}</strong>
          <button className={button} onClick={close} aria-label="Tutup pratinjau"><X size={18}/></button>
        </div>
        {pdf ? <iframe title="Pratinjau PDF" src={url} className="w-full h-[60dvh]"/>
          : <img src={url} alt={file.name} className="mx-auto max-h-[65dvh] object-contain"/>}
        {pdf && <a className={button} href={url} target="_blank" rel="noopener noreferrer">Buka PDF di tab baru</a>}
      </div>
    </ModalPortal>}
  </>;
}

export function Receipt({ task, submission:s, user }) {
  const history = Array.isArray(s.revisions) ? s.revisions : [];
  function download() {
    const lines = ['Classy · Bukti pengumpulan',task.course,task.title,
      'Mahasiswa · '+user.displayName, 'Dikirim oleh · '+s.userName, stamp(s.submittedAt),
      isSubmissionLate(task.dueDate,task.dueTime,s.submittedAt) ? 'Terlambat' : 'Tepat waktu',
      s.fileName, 'ID pengumpulan · '+s.id];
    const url = URL.createObjectURL(new Blob([lines.join('\n')],{type:'text/plain;charset=utf-8'}));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Bukti-'+task.title+'.txt';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }
  return <div className="flex flex-wrap items-start gap-2 text-xs">
    <button onClick={download} className={button}><Download size={15}/>Unduh bukti</button>
    {history.length > 0 && <details className="min-w-0">
      <summary className={button}>Riwayat revisi ({history.length})</summary>
      {history.map((r,i) => <p key={i} className="mt-2 break-words">{stamp(r.submittedAt)} · {r.fileName}</p>)}
    </details>}
  </div>;
}

export function ExportReport({ task, status }) {
  async function download() {
    try {
      const {utils,writeFile} = await import('xlsx');
      const rows = [['Mata kuliah', task.course],['Tugas',task.title],['Tenggat',task.dueDate,task.dueTime],
        ['Nama','Email','Status','Waktu pengumpulan','Pengirim','Berkas','Jumlah revisi']];
      for (const [list,done] of [[status.submittedList,true],[status.unsubmittedList,false]]) {
        for (const {member,submission:s} of list) {
          const label = !done ? 'Belum terkumpul' : isSubmissionLate(task.dueDate,task.dueTime,s.submittedAt) ? 'Terlambat' : 'Tepat waktu';
          rows.push([member.name,member.email,label,...(done ? [stamp(s.submittedAt),s.userName,s.fileName,s.revisions?.length || 0] : [])]);
        }
      }
      const book = utils.book_new();
      const sheet = utils.aoa_to_sheet(rows);
      sheet['!cols'] = [30,35,22,26,30,45,18].map(wch => ({wch}));
      utils.book_append_sheet(book,sheet,'Pengumpulan');
      writeFile(book,'Rekap-'+task.title+'.xlsx');
    } catch { toast.error('Rekap gagal diunduh. Coba lagi.'); }
  }
  return <button className={button} onClick={download}><Download size={14}/>Unduh rekap Excel</button>;
}
