import React,{useState,useEffect,useRef} from 'react';
import {ChevronLeft,ChevronRight,Plus,Clock} from 'lucide-react';
import {conflicts,timetableWeek,wibDate} from '../utils/scheduleTools';
import {parseLecturerInfo} from '../utils/db';
import './timetable.css';

const fmt=(id,options)=>new Date(id+'T12:00Z').toLocaleDateString('id-ID',{...options,timeZone:'UTC'});
const hourOf=s=>Number((s.startTime||'00:00').split(':')[0])||0;
function lastHour(s) {
  const [hour,minute]=String(s.endTime||'00:00').split(':').map(Number);
  return Math.max(hourOf(s),(hour||0)-(minute?0:1));
}
const hh=n=>String(n).padStart(2,'0')+':00';

export default function Timetable({day,select,schedules,tasks,openEvent,openTask,add,slot,agenda}){
  const [filter,setFilter]=useState('Semua');
  const [now,setNow]=useState(Date.now);
  const scroll=useRef(null);
  useEffect(()=>{
    const timer=setInterval(()=>setNow(Date.now()),30000);
    return ()=>clearInterval(timer);
  },[]);
  useEffect(()=>{
    const box=scroll.current;
    const col=box.querySelector('[aria-pressed=true]');
    if(col) {
      const x=col.getBoundingClientRect().left-box.getBoundingClientRect().left+box.scrollLeft;
      const clockWidth=box.querySelector('th').offsetWidth;
      box.scrollLeft=Math.max(0,x+(col.clientWidth-box.clientWidth-clockWidth)/2);
    }
  },[day]);
  const week=timetableWeek(day,schedules,tasks,filter);
  const today=wibDate(now);
  const time=new Date(now+7*3600000).toISOString().slice(11,16);
  const events=week.flatMap(w=>w.lessons);
  const first=Math.min(7,...events.map(hourOf));
  const last=Math.max(17,...events.map(lastHour));
  const hours=Array.from({length:Math.min(24,last+1)-first},(_,i)=>first+i);
  function shift(days){
    const d=new Date(day+'T12:00:00Z');
    d.setUTCDate(d.getUTCDate()+days);
    select(d.toISOString().slice(0,10));
  }
  return <section className="tt">
    <div className="tt-head">
      <h3>{fmt(week[0].id,{day:'numeric',month:'short',year:week[0].id.slice(0,4)!==week[6].id.slice(0,4)?'numeric':undefined})} – {fmt(week[6].id,{day:'numeric',month:'short',year:'numeric'})}</h3>
      <div className="tt-step">
        <button aria-label="Pekan sebelumnya" onClick={()=>shift(-7)}><ChevronLeft size={16}/></button>
        <button onClick={()=>select(today)}>Hari ini</button>
        <button aria-label="Pekan berikutnya" onClick={()=>shift(7)}><ChevronRight size={16}/></button>
      </div>
    </div>
    <div className="tt-head">
      <div className="wa-filter">{['Semua','Reguler','Sementara'].map(f=><button key={f} aria-pressed={filter===f} onClick={()=>setFilter(f)}>{f}</button>)}</div>
      <span>{events.length} jadwal · {week.reduce((n,w)=>n+w.due.length,0)} tenggat</span>
      {add && <div className="tt-step"><button onClick={()=>add(false)}><Plus size={14}/>Reguler</button><button onClick={()=>add(true)}><Plus size={14}/>Sementara</button></div>}
    </div>
    <p className="tt-help">Pilih tanggal untuk membuka agenda.{slot && ' Pilih jam kosong untuk menambah jadwal.'}</p>
    <div className="tt-scroll" ref={scroll} tabIndex={0} role="region" aria-label="Jadwal pekanan, geser untuk melihat hari lain">
      <table>
        <thead><tr><th scope="col"><Clock size={16} className="mx-auto mb-1"/>WIB</th>
          {week.map(w=><th key={w.id} scope="col">
            <button aria-pressed={w.id===day} aria-current={w.id===today?'date':undefined} onClick={()=>agenda(w.id)}>
              {w.day} <b>{Number(w.id.slice(-2))}</b>
            </button>
          </th>)}
        </tr></thead>
        <tbody>
          {week.some(w=>w.due.length>0) && <tr><th scope="row">Tugas</th>
            {week.map(w=><td key={w.id}>{w.due.map(t=><button key={t.id} className="tt-due" onClick={()=>openTask(t)}>{t.dueTime||'23:59'} · {t.title}</button>)}</td>)}
          </tr>}
          {hours.map(hour=><tr key={hour}><th scope="row">{hh(hour)}</th>
            {week.map((w,i)=>{
              const items=w.lessons.filter(s=>hourOf(s)===hour);
              const current=w.id===today && Number(time.slice(0,2))===hour;
              const occupied=w.lessons.some(s=>s.startTime<hh(hour) && s.endTime>hh(hour));
              return <td key={w.id} className={current?'tt-now':w.id===day?'tt-focus':''}>
                {current && <small>{time} · Sekarang</small>}
                {items.map(s=>{
                  const info=parseLecturerInfo(s.lecturerRaw||s.lecturer,s.description,s.lecturerPhone);
                  return <button key={s.id} className="tt-card" data-tone={s.isTemporary?'temp':i%4} onClick={()=>openEvent(s)}>
                    <small>{s.startTime} – {s.endTime}</small>
                    <strong>{s.title||s.course}</strong>
                    {s.room && <span>{s.room}</span>}
                    {info.name && <span>{info.name}</span>}
                    {s.isTemporary && <em>{s.temporaryType||'Sementara'}</em>}
                    {conflicts(w.all,s,s.id).length>0 && <em>Bentrok</em>}
                  </button>;
                })}
                {!items.length && (occupied ? <span className="tt-cont">Berlanjut</span> :
                  slot && <button className="tt-slot" aria-label={'Tambah '+w.day+' '+hh(hour)} onClick={()=>slot(w,hour)}>+</button>)}
              </td>;
            })}
          </tr>)}
        </tbody>
      </table>
    </div>
  </section>;
}
