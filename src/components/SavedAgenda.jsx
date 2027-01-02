import React, { useEffect, useState } from 'react';
import { agendaKey, readAgenda } from '../utils/agendaCache';
import { weekdays } from '../utils/scheduleDraft';
import { wibDate } from '../utils/scheduleTools';

const date = new Intl.DateTimeFormat('id-ID', {day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
const synced = new Intl.DateTimeFormat('id-ID', {dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Jakarta'});

function formatDay(value) {
  const day = new Date(value+'T00:00:00Z');
  return Number.isFinite(day.getTime()) ? date.format(day) : value;
}

function ClassAgenda({entry}) {
  const today = wibDate(Date.now());
  const lessons = entry.schedules.filter(s => !s.temporaryDate || s.temporaryDate >= today)
    .sort((a,b) => weekdays.indexOf(a.day)-weekdays.indexOf(b.day) || String(a.startTime || '').localeCompare(b.startTime || ''));
  const tasks = [...entry.tasks].sort((a,b) => a.dueDate.localeCompare(b.dueDate) || String(a.dueTime || '').localeCompare(b.dueTime || ''));
  return (
    <article className="mt-4 rounded-3xl bg-white p-5 text-slate-900">
      <h3 className="text-lg font-bold">{entry.name} · Semester {entry.semester}</h3>
      <p className="text-xs text-slate-600">Terakhir disinkronkan {synced.format(entry.savedAt)} WIB</p>
      <div className="mt-4 grid gap-5 sm:grid-cols-2">
        <section>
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
        <section>
          <h4 className="rounded-xl bg-[var(--cl-gold)] px-3 py-2 font-semibold">Tenggat tugas</h4>
          <ul className="divide-y divide-slate-100">
            {tasks.map((t,i) => <li key={i} className="break-words py-3 text-sm">
              <strong>{t.title}</strong>
              <p>{t.course}</p>
              <p className="text-slate-600">{formatDay(t.dueDate)} · {t.dueTime} WIB</p>
            </li>)}
          </ul>
          {!tasks.length && <p className="mt-2 text-sm">Belum ada tenggat tersimpan.</p>}
        </section>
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
