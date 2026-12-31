import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Plus, X } from 'lucide-react';
import { academicMonth } from '../utils/academicCalendar';
import { isTaskOverdue, localDay } from '../utils/taskStatus';
import ModalPortal from './ModalPortal';

const kinds={
  class:['Kuliah','bg-blue-100 text-blue-950','bg-blue-500'],
  task:['Tugas','bg-orange-100 text-orange-950','bg-orange-500'],
  exam:['Ujian','bg-rose-100 text-rose-950','bg-rose-500'],
  activity:['Kegiatan','bg-violet-100 text-violet-950','bg-violet-500']
};
const priority = entry => entry.done ? 4 : {exam:0, task:1, activity:2, class:3}[entry.kind];
const dateOf=id=>new Date(id+'T12:00:00');
const fullDate=id=>dateOf(id).toLocaleDateString('id-ID',{dateStyle:'full'});
const btn='rounded-xl bg-white border border-stone-200 p-2.5 text-xs font-semibold hover:border-indigo-400';

export default function AcademicCalendar({day,select,schedules,tasks,exams,user,openEvent,openTask,add}) {
  const [filter,setFilter]=useState('all');
  const [exam,setExam]=useState(null);
  const [adding,setAdding]=useState(false);
  const month=day.slice(0,7);
  const cells=useMemo(()=>academicMonth(month,schedules,tasks,exams,user),[month,schedules,tasks,exams,user]);
  const today=localDay();
  const visible=e=>filter==='all'||e.kind===filter;
  const entries=cells.find(c=>c.id===day).entries.filter(visible);
  const events=cells.filter(c=>c.inMonth).flatMap(c=>c.entries);
  const matches=cells.filter(c=>c.inMonth && c.entries.some(visible));
  const next=matches.find(c=>c.id>day) || matches[0];
  function shift(delta) {
    const d=dateOf(day);
    select(localDay(new Date(d.getFullYear(),d.getMonth()+delta,1)));
  }
  function open(e) {
    if (e.kind==='task') openTask(e.data);
    else if (e.data.exam) setExam(e.exam);
    else openEvent(e.data);
  }
  return <div className="space-y-3 text-slate-900">
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
      {Object.entries(kinds).map(([id,[label,color,dot]])=>
        <button key={id} className={'rounded-2xl p-3 sm:p-4 flex items-center gap-2 text-xs sm:text-sm font-semibold aria-pressed:ring-2 aria-pressed:ring-inset aria-pressed:ring-slate-800 '+color}
          aria-pressed={filter===id} onClick={()=>setFilter(filter===id?'all':id)}>
          <span className={'w-2 h-2 rounded-full '+dot}/>{label}
          <strong className="ml-auto text-lg">{events.filter(e=>e.kind===id).length}</strong>
        </button>)}
    </div>
    <div className="grid gap-3 xl:grid-cols-[minmax(0,1.85fr)_minmax(285px,1fr)] items-start">
      <section className="rounded-3xl bg-[#fffdf9] p-3 sm:p-5 min-w-0 space-y-3">
        <div className="flex items-center flex-wrap gap-2">
          <h3 className="font-bold text-base sm:text-xl mr-auto capitalize">{dateOf(day).toLocaleDateString('id-ID',{month:'long',year:'numeric'})}</h3>
          <button className={btn} onClick={()=>select(today)}>Hari ini</button>
          <div className="flex gap-1">
            <button className={btn} aria-label="Bulan sebelumnya" onClick={()=>shift(-1)}><ChevronLeft size={15}/></button>
            <button className={btn} aria-label="Bulan berikutnya" onClick={()=>shift(1)}><ChevronRight size={15}/></button>
          </div>
        </div>
        {filter!=='all' && <button className="text-xs text-indigo-800 font-semibold" onClick={()=>setFilter('all')}>Tampilkan semua kategori ×</button>}
        <div className="grid grid-cols-7 gap-1 sm:gap-1.5 text-xs">
          {['Sen','Sel','Rab','Kam','Jum','Sab','Min'].map(d=><div key={d} className="text-center py-1 text-slate-600 font-semibold">{d}</div>)}
          {cells.map(cell=>{
            const list=cell.entries.filter(visible).sort((a,b)=>priority(a)-priority(b));
            const colors=[...new Set(list.map(e=>e.kind))];
            return <button key={cell.id} aria-label={fullDate(cell.id)+', '+list.length+' agenda'} aria-current={cell.id===today?'date':undefined}
              aria-pressed={cell.id===day} onClick={()=>select(cell.id)}
              className={'min-w-0 min-h-11 sm:min-h-[82px] rounded-xl py-1 sm:p-1 flex flex-col gap-1 items-center sm:items-stretch hover:ring-1 hover:ring-indigo-400 aria-pressed:bg-slate-900 aria-pressed:text-white '+(cell.inMonth?'bg-stone-100/80':'text-slate-500')}>
              <span className={'grid place-items-center w-6 h-6 rounded-full font-semibold '+(cell.id===today?'bg-indigo-200 text-indigo-950':'')}>{cell.number}</span>
              <span className="flex gap-0.5 sm:hidden">{colors.map(k=><span key={k} className={'size-1.5 rounded-full '+kinds[k][2]}/>)}</span>
              {list.slice(0,2).map(e=><span key={e.key} className={'hidden sm:block truncate px-1 py-0.5 rounded-md text-left text-[10px] font-semibold '+kinds[e.kind][1]}>{e.done?'✓ ':''}{e.title}</span>)}
              {list.length>2 && <span className="hidden sm:block text-[10px]">+{list.length-2} lagi</span>}
            </button>;
          })}
        </div>
      </section>
      <section className="rounded-3xl bg-[#fffdf9] p-4 sm:p-5 min-w-0 space-y-3">
        <div className="flex justify-between items-center gap-2">
          <div><p className="text-xs text-slate-600 mb-1">{entries.length} agenda</p>
            <h3 className="font-bold text-base">{fullDate(day)}</h3></div>
          {add && <button className="rounded-xl bg-slate-900 p-3 text-white" aria-label="Tambah agenda" aria-expanded={adding} onClick={()=>setAdding(!adding)}><Plus size={16}/></button>}
        </div>
        {adding && add && <div className="grid grid-cols-2 gap-2">
          {Object.entries({regular:'Kuliah rutin',temporary:'Kuliah pengganti',exam:'Ujian',activity:'Kegiatan'}).map(([id,label])=>
            <button key={id} className={btn} onClick={()=>{setAdding(false);setFilter('all');add(id);}}>{label}</button>)}
        </div>}
        {!entries.length && <div className="text-sm p-4 bg-stone-100 rounded-2xl text-slate-600">
          <p>{filter==='all'?'Tidak ada agenda pada tanggal ini.':'Tidak ada agenda untuk kategori ini.'}</p>
          {next && <button className="text-xs font-semibold text-indigo-800 mt-3" onClick={()=>select(next.id)}>Lihat {fullDate(next.id)} →</button>}
        </div>}
        {entries.map(e=>{
          const [label,color]=kinds[e.kind];
          const status=e.kind==='task' ? e.done?'Selesai':isTaskOverdue(day,e.time)?'Terlewat':'Belum dikumpulkan' : e.data.room;
          return <button key={e.key} onClick={()=>open(e)} className={'block text-left w-full p-3.5 rounded-2xl hover:ring-1 hover:ring-indigo-400 [overflow-wrap:anywhere] '+color}>
            <span className="flex items-center flex-wrap justify-between gap-1 text-xs font-semibold">
              <span>{e.exam?'UTS':label}</span>
              <span>{e.time ? e.time+(e.data.endTime?' – '+e.data.endTime:'') : 'Jam belum diatur'}</span>
            </span>
            <strong className="block text-sm mt-2">{e.title}</strong>
            <span className="block text-xs mt-1">{[e.kind==='task' && e.data.course,status,e.exam?.nature].filter(Boolean).join(' · ')}</span>
          </button>;
        })}
      </section>
    </div>
    {exam && <ModalPortal onClose={()=>setExam(null)} maxWidth="max-w-md">
      <div className="bg-white overflow-y-auto p-5 space-y-3 text-sm [overflow-wrap:anywhere]">
        <div className="flex justify-between items-center"><strong>Ujian tengah semester</strong><button className={btn} aria-label="Tutup ujian" onClick={()=>setExam(null)}><X size={16}/></button></div>
        <h3 className="text-xl font-bold">{exam.course}</h3>
        <p className="bg-rose-100 rounded-xl p-3">{[fullDate(exam.date.trim()),exam.time,exam.room].filter(Boolean).join(' · ')}</p>
        <p>{[exam.lecturer,exam.type,exam.nature].filter(Boolean).join(' · ')}</p>
        {exam.topics && <p className="whitespace-pre-wrap">{exam.topics}</p>}
      </div>
    </ModalPortal>}
  </div>;
}
