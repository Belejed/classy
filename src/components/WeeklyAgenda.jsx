import CalendarTools from './CalendarTools';
import {conflicts} from '../utils/scheduleTools';
import React, {useState,useEffect} from 'react';
import {ChevronLeft,ChevronRight,MapPin,CalendarDays,NotebookPen,Clock,BookOpen} from 'lucide-react';
import {isTaskOverdue,localDay} from '../utils/taskStatus';
import {parseLecturerInfo} from '../utils/db';
import './agenda.css';

const dateAt=(day,delta=0)=>{
  const date=new Date(day+'T12:00:00');
  date.setDate(date.getDate()+delta);
  return date;
};
const fmt=(date,options)=>date.toLocaleDateString('id-ID',options);

export default function WeeklyAgenda({uid,classId,day,select,schedules,tasks,openEvent,openTask,submitted,add}) {
  const [filter,setFilter]=useState('Semua');
  const [now,setNow]=useState(()=>new Date());
  useEffect(()=>{
    const tick=()=>setNow(new Date());
    const timer=setInterval(tick,15000);
    document.addEventListener('visibilitychange',tick);
    return ()=>{clearInterval(timer); document.removeEventListener('visibilitychange',tick);};
  },[]);
  const today=localDay(now);
  const date=dateAt(day);
  const offset=(date.getDay()+6)%7;
  const week=Array.from({length:7},(_,i)=>{
    const d=dateAt(day,i-offset), id=localDay(d), weekday=fmt(d,{weekday:'long'});
    return {id,d,weekday,lessons:schedules.filter(s=>s.temporaryDate?s.temporaryDate===id:s.day===weekday),
      due:tasks.filter(t=>t.dueDate===id)};
  });
  const first=week[0].d, last=week[6].d;
  const period=first.getMonth()===last.getMonth()
    ? fmt(date,{month:'long',year:'numeric'})
    : fmt(first,{month:'short',year:first.getFullYear()===last.getFullYear()?undefined:'numeric'})+' – '+fmt(last,{month:'short',year:'numeric'});
  const {lessons,due}=week[offset];
  const clock=now.toTimeString().slice(0,5);
  const events=[
    ...lessons.map(item=>({item,time:item.startTime||'00:00',kind:'Kuliah'})),
    ...due.map(item=>({item,time:item.dueTime||'23:59',kind:'Tugas'}))
  ].sort((a,b)=>a.time.localeCompare(b.time));
  const next=events.find(e=>e.kind==='Kuliah' && e.time>clock && day===today);
  const visible=events.filter(e=>filter==='Semua'||filter===e.kind);
  return <div className="weekly-agenda">
    <section>
      <div className="wa-head"><h3>{period}</h3>
        <button aria-label="Pekan sebelumnya" onClick={()=>select(dateAt(day,-7))}><ChevronLeft size={17}/></button>
        <button onClick={()=>select(new Date())}>Hari ini</button>
        <button aria-label="Pekan berikutnya" onClick={()=>select(dateAt(day,7))}><ChevronRight size={17}/></button>
      </div>
      <div className="wa-week">{week.map(w=><button key={w.id} aria-pressed={w.id===day}
        aria-current={w.id===today?'date':undefined} aria-label={w.weekday+' '+w.id+', '+w.lessons.length+' kuliah, '+w.due.length+' tugas'} onClick={()=>select(w.d)}>
        {w.weekday.slice(0,3)}<strong>{w.d.getDate()}</strong>
        <span>{w.lessons.length>0 && <i/>}{w.due.length>0 && <i className="due"/>}</span>
      </button>)}</div>
      <div className="wa-key"><i/>Kuliah<i className="due"/>Tenggat tugas</div>
    </section>
    <div className="wa-layout">
      <section>
        <div className="wa-head"><h3>{fmt(date,{weekday:'long',day:'numeric',month:'long'})}</h3>
          <div className="wa-filter">{['Semua','Kuliah','Tugas'].map(f=><button key={f} aria-pressed={filter===f} onClick={()=>setFilter(f)}>{f}</button>)}</div>
        </div>
        {!visible.length && <p className="py-8 text-center">Tidak ada {filter==='Semua'?'agenda':filter.toLowerCase()} pada tanggal ini.</p>}
        {visible.map(e=>{
          const {item,time,kind}=e;
          const task=kind==='Tugas';
          const active=!task && day===today && time<=clock && clock<item.endTime;
          const status=task ? submitted(item)?'Dikumpulkan':isTaskOverdue(day,time)?'Terlewat':'Tenggat tugas'
            :active?'Berlangsung':e===next?'Berikutnya':day<today || (day===today && clock>=item.endTime)?'Selesai':'Kuliah';
          const overlap=!task && conflicts(lessons,item,item.id).length>0;
          const lecturer=!task && parseLecturerInfo(item.lecturerRaw || item.lecturer,item.description,item.lecturerPhone).name;
          return <button className="wa-entry" key={kind+item.id} onClick={()=>task?openTask(item):openEvent(item)}>
            <span className="wa-hour">{time}{!task && <small>{item.endTime}</small>}</span>
            <span className={'wa-content '+(task?'assignment':active?'live':item.isTemporary?'temporary':'')}>
              <span className="wa-label">{task?<NotebookPen size={15}/>:<BookOpen size={15}/>}{status}
                {item.isTemporary && ' · '+(item.temporaryType || 'Sementara')}
                <ChevronRight size={16} className="ml-auto"/></span>
              {overlap && <span className="wa-warning">Jam bentrok</span>}
              <strong>{item.title || item.course}</strong>
              {task?<span>{item.course}</span>:<span className="wa-label"><MapPin size={14}/>{[item.room||'Lokasi belum diatur',lecturer].filter(Boolean).join(' · ')}</span>}
            </span>
          </button>;
        })}
      </section>
      <div>
        <section><h3>{day===today?'Ringkasan hari ini':'Ringkasan hari terpilih'}</h3>
          <div className="wa-stats"><div><CalendarDays size={18}/><strong>{lessons.length}</strong>Kuliah</div>
            <div><NotebookPen size={18}/><strong>{due.filter(t=>!submitted(t)).length}</strong>Tugas tersisa</div></div>
          {next && <p className="wa-label"><Clock size={16}/>Kelas berikutnya dalam {Math.ceil((new Date(day+'T'+next.time)-now)/60000)} menit</p>}
          {add && <div className="wa-add"><button onClick={()=>add(false)}>+ Jadwal reguler</button><button onClick={()=>add(true)}>+ Jadwal sementara</button></div>}
        </section>
        <CalendarTools key={JSON.stringify([uid,classId])} week={week} uid={uid} classId={classId}/>
        <section><h3>Tenggat pekan ini</h3>
          {week.flatMap(w=>w.due).filter(t=>!submitted(t)).sort((a,b)=>(a.dueDate+(a.dueTime||'23:59')).localeCompare(b.dueDate+(b.dueTime||'23:59'))).map(t=>
            <button className="wa-task" key={t.id} onClick={()=>openTask(t)}>{t.title}<small>{fmt(dateAt(t.dueDate),{weekday:'short',day:'numeric',month:'short'})} · {t.dueTime||'23:59'}{isTaskOverdue(t.dueDate,t.dueTime)?' · Terlewat':''}</small></button>)}
          {week.every(w=>w.due.every(submitted)) && <p className="mt-3">Tidak ada tugas tersisa.</p>}
        </section>
      </div>
    </div>
  </div>;
}
