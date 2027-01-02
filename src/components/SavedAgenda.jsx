import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { agendaKey, readAgenda } from '../utils/agendaCache';
import { weekdays } from '../utils/scheduleDraft';
import { wibDate } from '../utils/scheduleTools';

const date = new Intl.DateTimeFormat('id-ID', {day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
const synced = new Intl.DateTimeFormat('id-ID', {dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Jakarta'});

function formatDay(value) {
  const day = new Date(value+'T00:00:00Z');
  return Number.isFinite(day.getTime()) ? date.format(day) : value;
}

const pageSize = 3;

function SavedDeadlines({tasks, now}) {
  const [past, setPast] = useState(false);
  const [page, setPage] = useState(0);
  const minute = new Date(now + 7 * 3600000).toISOString().slice(0,16);
  const upcoming = [];
  const expired = [];
  for (const task of tasks) {
    const time = (task.dueTime || '23:59').slice(0,5);
    const deadline = task.dueDate + 'T' + time;
    const list = deadline < minute ? expired : upcoming;
    list.push({...task, time, deadline});
  }
  const ordered = past ? expired : upcoming;
  ordered.sort((a,b) => past ? b.deadline.localeCompare(a.deadline) : a.deadline.localeCompare(b.deadline));
  // The first task in each course determines its position in the list.
  const courses = new Map();
  for (const task of ordered) {
    const name = task.course?.trim() || 'Tanpa mata kuliah';
    const key = name.toLocaleLowerCase('id-ID');
    if (!courses.has(key)) courses.set(key, {name, tasks:[]});
    courses.get(key).tasks.push(task);
  }
  const grouped = Array.from(courses.values()).flatMap(course =>
    course.tasks.map(task => ({...task, course:course.name})));
  const pages = Math.ceil(grouped.length / pageSize);
  const current = Math.min(page, Math.max(0,pages-1));
  const visible = grouped.slice(current * pageSize, (current+1) * pageSize);

  return (
    <section className="min-w-0">
      <h4 className="rounded-xl bg-[var(--cl-gold)] px-3 py-2 font-semibold">Tenggat tugas</h4>
      {!tasks.length ? <p className="mt-2 text-sm">Belum ada tenggat tersimpan.</p> : <>
        <div className="mt-3 grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
          {[false,true].map(value => (
            <button key={String(value)} type="button" aria-pressed={past===value}
              className="min-h-10 rounded-lg px-1 text-xs font-semibold aria-pressed:bg-white aria-pressed:shadow-sm"
              onClick={()=>{ setPast(value); setPage(0); }}>
              {value ? 'Lewat' : 'Mendatang'} ({value ? expired.length : upcoming.length})
            </button>
          ))}
        </div>
        <ul className="divide-y divide-slate-100">
          {visible.map((task,index) => (
            <li key={index} className="py-3 text-sm">
              {visible[index-1]?.course !== task.course && (
                <h5 className="mb-2 break-words text-xs font-bold text-violet-800">{task.course}</h5>
              )}
              <div className="flex items-start justify-between gap-3">
                <strong className="min-w-0 break-words font-semibold">{task.title}</strong>
                <time dateTime={task.deadline+'+07:00'} className="shrink-0 text-right text-xs">
                  <span className="block font-semibold">{task.dueDate===minute.slice(0,10) ? 'Hari ini' : formatDay(task.dueDate)}</span>
                  <span className="text-slate-600">{task.time} WIB</span>
                </time>
              </div>
            </li>
          ))}
        </ul>
        {!visible.length && <p className="py-3 text-sm">Belum ada tenggat {past ? 'yang lewat' : 'mendatang'}.</p>}
        {pages > 1 && <div className="flex items-center justify-between border-t border-slate-100 pt-2">
          <button type="button" aria-label="Tenggat sebelumnya" disabled={current===0} onClick={()=>setPage(current-1)}
            className="grid h-11 w-11 place-items-center rounded-xl bg-slate-100 disabled:opacity-40"><ChevronLeft size={18}/></button>
          <span aria-live="polite" className="text-xs font-medium">Halaman {current+1} dari {pages}</span>
          <button type="button" aria-label="Tenggat berikutnya" disabled={current===pages-1} onClick={()=>setPage(current+1)}
            className="grid h-11 w-11 place-items-center rounded-xl bg-slate-100 disabled:opacity-40"><ChevronRight size={18}/></button>
        </div>}
      </>}
    </section>
  );
}

function ClassAgenda({entry}) {
  const now = Date.now();
  const today = wibDate(now);
  const lessons = entry.schedules.filter(s => !s.temporaryDate || s.temporaryDate >= today)
    .sort((a,b) => weekdays.indexOf(a.day)-weekdays.indexOf(b.day) || String(a.startTime || '').localeCompare(b.startTime || ''));
  return (
    <article className="mt-4 rounded-3xl bg-white p-2 text-slate-900 sm:p-5">
      <h3 className="text-lg font-bold">{entry.name} · Semester {entry.semester}</h3>
      <p className="text-xs text-slate-600">Terakhir disinkronkan {synced.format(entry.savedAt)} WIB</p>
      <div className="mt-4 grid gap-5 md:grid-cols-2">
        <section className="min-w-0">
          <h4 className="rounded-xl bg-[var(--cl-blue)] px-3 py-2 font-semibold">Jadwal kuliah</h4>
          <ul className="divide-y divide-slate-100">
            {lessons.map((s,i) => <li key={i} className="break-words py-3 text-sm">
              <strong>{s.title}</strong>
              <p>{s.day} {s.temporaryDate && formatDay(s.temporaryDate)} · {s.startTime}–{s.endTime} WIB</p>
              <p className="text-slate-600">{[s.room,s.temporaryType].filter(Boolean).join(' · ')}</p>
            </li>)}
          </ul>
          {!lessons.length && <p className="mt-2 text-sm">Belum ada jadwal mendatang.</p>}
        </section>
        <SavedDeadlines tasks={entry.tasks} now={now}/>
      </div>
    </article>
  );
}

export default function SavedAgenda({uid, classId, semester}) {
  const [,refresh] = useState(0);
  useEffect(() => {
    const update = () => refresh(value => value+1);
    const onStorage = event => { if (!event.key || event.key===agendaKey) update(); };
    const timer = setInterval(update,60000);
    window.addEventListener('storage',onStorage);
    return () => {
      clearInterval(timer);
      window.removeEventListener('storage',onStorage);
    };
  }, []);
  const entries = readAgenda(uid).filter(item => !classId || (item.id===classId && item.semester===semester));
  if (!entries.length) return <p className="mt-3 text-sm">Belum ada salinan jadwal dan tenggat dalam 24 jam terakhir di perangkat ini.</p>;
  return (
    <div className="mt-4">
      <h2 className="text-lg font-bold">Agenda tersimpan · Baca saja</h2>
      <p className="text-sm">Perubahan setelah waktu sinkronisasi belum terlihat.</p>
      {entries.map(entry => <ClassAgenda key={entry.id+':'+entry.semester} entry={entry}/>)}
    </div>
  );
}
