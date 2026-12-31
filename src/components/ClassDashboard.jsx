import { FocusCard } from './FocusSpace';
import React, { useEffect, useState } from 'react';
import { ArrowUpRight, BookOpen, CalendarDays, ChartNoAxesColumn, ChevronDown,
  Clock, GraduationCap, LayoutDashboard, ListChecks, MapPin, Megaphone,
  NotebookPen, Phone, Users } from 'lucide-react';
import { parseLecturerInfo } from '../utils/db';
import { dashboardFor } from '../utils/dashboard';
import './dashboard.css';

function Heading({ icon: Icon, children, action }) {
  return <h3><span className="orb"><Icon size={16}/></span>{children}
    {action && <button className="jump" aria-label={'Lihat semua ' + children} onClick={action}><ArrowUpRight size={18}/></button>}
  </h3>;
}

function Lecturer({ item }) {
  const info = parseLecturerInfo(item.lecturerRaw || item.lecturer, item.description, item.lecturerPhone);
  if (!info.name && !info.cleanPhone) return null;
  return info.cleanPhone
    ? <a className="lecturer" href={'https://wa.me/' + info.cleanPhone} target="_blank" rel="noreferrer"><Phone size={14}/>{info.name || 'Hubungi dosen'}</a>
    : <small>{info.name}</small>;
}

export default function ClassDashboard({ currentClass, currentUser, schedules, tasks,
  announcements, onNavigateTab, onOpenTaskDetail, onOpenAnnouncementDetail }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    let timer;
    function tick() {
      clearTimeout(timer);
      setNow(new Date());
      timer = setTimeout(tick, 60000 - Date.now() % 60000);
    }
    tick();
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', tick);
    };
  }, []);
  const {day, classes, featured, minutes, today, remaining, pending, late, done, total}
    = dashboardFor(now, schedules || [], tasks || [], currentUser);
  const name = (currentUser?.displayName || currentUser?.name || '').trim().split(' ')[0];
  const hour = now.getHours();
  const greeting = hour < 4 || hour >= 18 ? 'malam' : hour < 11 ? 'pagi' : hour < 15 ? 'siang' : 'sore';
  const goTasks = () => onNavigateTab('tasks');
  const goSchedule = () => onNavigateTab('schedule');
  const komti = currentClass?.members?.find(m => ['komti','coordinator'].includes(m.role));
  const urgent = pending.filter(t => t.dueDate &&
    new Date(t.dueDate + 'T' + (t.dueTime || '23:59')).getTime() <= now.getTime() + 86400000);
  const taskRow = t => <button className="entry" key={t.id} onClick={() => onOpenTaskDetail(t.id)}>
    <span className="orb"><BookOpen size={16}/></span>
    <span className="grow">{t.title}<small>{t.course}</small></span>
    <span className="chip">{t.dueDate ? (t.dueDate === day ? 'Hari ini' :
      new Date(t.dueDate + 'T00:00').toLocaleDateString('id-ID', {day:'numeric', month:'short'}))
      + ' · ' + (t.dueTime || '23:59') : 'Tanpa tenggat'}</span>
  </button>;

  return <div className="daily">
    <h2>Selamat {greeting}{name && ', ' + name}!</h2>
    <small>{now.toLocaleDateString('id-ID', {dateStyle:'full'})}</small>
    <section>
      <h3><span className="orb"><LayoutDashboard size={16}/></span>Hari ini
        <small className="ml-auto">{now.toLocaleTimeString('id-ID', {hour:'2-digit',minute:'2-digit',timeZoneName:'short'})}</small>
      </h3>
      <div className="overview">
        <div className="lesson">
          <div className="label"><Clock size={17}/>{minutes ? 'Kelas berikutnya' : featured ? 'Sedang berlangsung' : 'Jadwal hari ini'}
            {minutes > 0 && <span className="chip">{minutes} menit lagi</span>}
          </div>
          <button onClick={goSchedule}>
            <strong>{featured ? featured.title || featured.course : classes.length ? 'Kuliah hari ini selesai' : 'Tidak ada kuliah hari ini'}</strong>
            {featured ? <>
              <span className="label"><CalendarDays size={16}/>{featured.startTime} – {featured.endTime}</span>
              <span className="label"><MapPin size={16}/>{featured.room || 'Lokasi belum diatur'}</span>
              {featured.isTemporary && <small>{featured.temporaryType || 'Jadwal sementara'}</small>}
            </> : <span className="label">Lihat jadwal minggu ini <ArrowUpRight size={16}/></span>}
          </button>
          {featured && <Lecturer item={featured}/>}
        </div>
        <button className="metric" onClick={() => today.length ? onOpenTaskDetail(today[0].id) : goTasks()}>
          <span className="label"><NotebookPen size={16}/>Tenggat hari ini</span>
          <strong>{today.length} tugas</strong>
          <small>{today.length ? today[0].title + ' · ' + (today[0].dueTime || '23:59') : 'Tidak ada tenggat tersisa'}</small>
        </button>
        <button className="metric" onClick={goTasks}>
          <span className="label"><ChartNoAxesColumn size={16}/>Tugas minggu ini</span>
          <strong>{total ? done + ' dari ' + total : '0 tugas'}</strong>
          {total > 0 && <progress aria-label="Tugas dikumpulkan minggu ini" value={done} max={total}/>}
          <small>{total ? 'Sudah dikumpulkan' : 'Tidak ada tenggat'}</small>
        </button>
      </div>
    </section>
    <FocusCard/>
    <div className="duo">
      <section>
        <Heading icon={ListChecks} action={goTasks}>Tenggat terdekat</Heading>
        {urgent.length > 0 && <button className="urgent" onClick={() => onOpenTaskDetail(urgent[0].id)}>
          <Clock size={14}/>{urgent.length} tenggat dalam 24 jam
        </button>}
        {pending.slice(0,3).map(taskRow)}
        {!pending.length && <p>Tidak ada tugas mendatang.</p>}
        {late.length > 0 && <details><summary>{late.length} tugas terlewat <ChevronDown size={16}/></summary>
          {late.slice(0,4).map(taskRow)}<button className="more" onClick={goTasks}>Semua tugas →</button>
        </details>}
      </section>
      <section>
        <Heading icon={CalendarDays} action={goSchedule}>Jadwal hari ini</Heading>
        {remaining.map(s => <div key={s.id} className="entry">
          <span className="chip">{s.startTime}</span>
          <div className="grow"><button onClick={goSchedule}>{s.title || s.course}</button>
            <small>{s.room} {s.isTemporary && '· Jadwal sementara'}</small><Lecturer item={s}/></div>
          <small>s.d. {s.endTime}</small>
        </div>)}
        {!remaining.length && <p>{classes.length ? 'Tidak ada kelas lain hari ini.' : 'Hari ini bebas kuliah.'}</p>}
      </section>
    </div>
    <section>
      <Heading icon={Megaphone} action={onOpenAnnouncementDetail}>Pengumuman</Heading>
      {announcements?.length ? announcements.slice(0,3).map(a => <details key={a.id}>
        <summary>{a.type?.toLowerCase() === 'important' && <span className="chip">Penting</span>}{a.title}<ChevronDown size={16}/></summary>
        <p className="whitespace-pre-wrap">{a.message}</p><small>{a.author} {a.createdAt && new Date(a.createdAt).toLocaleDateString('id-ID', {dateStyle:'medium'})}</small>
      </details>) : <p>Belum ada pengumuman.</p>}
    </section>
    <details className="contacts"><summary><Users size={17}/>Kontak & info kelas<ChevronDown size={16}/></summary>
      <p>{currentClass?.name} · {currentClass?.classIdentifier} · {currentClass?.academicPeriod} · {currentClass?.memberCount ?? currentClass?.members?.length ?? 0} anggota</p>
      {komti && <p>Komti · {komti.name} {komti.phoneNumber && <a href={'https://wa.me/' + komti.phoneNumber.replace(/\D/g,'')}>{komti.phoneNumber}</a>}</p>}
      {currentClass?.waGroupLink && <a className="more" href={currentClass.waGroupLink} target="_blank" rel="noreferrer">Grup WhatsApp</a>}
      <button className="more" onClick={() => onNavigateTab('contacts')}><GraduationCap size={16}/>Direktori dosen →</button>
    </details>
  </div>;
}
