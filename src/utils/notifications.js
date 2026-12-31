import { isUserMatchingSubmission } from './taskStatus.js';
import { upcoming, wibDate } from './scheduleTools.js';

const day = 86400000;
const dateLabel = date => new Date(date+'T12:00:00Z').toLocaleDateString('id-ID',{day:'numeric',month:'short',timeZone:'UTC'});
const signature = s => JSON.stringify([s.temporaryDate || s.day,s.startTime,s.endTime,s.room || '',s.title || s.course]);

// Compare against the last schedule loaded on this device, without treating the first visit as a change.
export function scheduleSnapshot(previous, schedules, now) {
  return Object.fromEntries(schedules.map(s=>{
    const value = signature(s);
    const old = previous?.[s.id];
    return [s.id,{value,changed:old && old.value!==value ? now : old?.changed || 0}];
  }));
}

export function notifications({tasks=[], schedules=[], announcements=[], user, now, snapshot={}, minutes=0}) {
  const items=[];
  const today=wibDate(now);
  for (const t of tasks) {
    if (t.submissions?.some(s=>isUserMatchingSubmission(s,user))) continue;
    const due=Date.parse(t.dueDate+'T'+(t.dueTime || '23:59'));
    const left=due+60000-now;
    const recent=Date.parse(t.createdAt)>=now-7*day;
    if (left<=-day || (!(left<=7*day) && !recent)) continue;
    const phase=left<=0?'Terlewat':left<=3600000?'Segera berakhir':left<=day?'Tenggat dekat':recent?'Tugas baru':'Minggu ini';
    const when=Number.isFinite(due)?dateLabel(t.dueDate)+' · '+(t.dueTime || '23:59'):'Tanpa tenggat';
    items.push({tab:'tasks',id:t.id,key:JSON.stringify(['task',t.id,due,phase]),
      title:t.title, label:phase, body:[t.course,when].filter(Boolean).join(' · '),
      urgent:left<=day, time:left<=day ? due : Date.parse(t.createdAt) || 0});
  }
  const next=upcoming(schedules,now,1440);
  const soonIds=new Set();
  for(const {item:s,date,left} of next) {
    soonIds.add(s.id);
    const soon=minutes>0 && left<=minutes;
    const changed=!!snapshot[s.id]?.changed && snapshot[s.id].changed>now-day*7;
    items.push({tab:'schedule',id:s.id,key:JSON.stringify(['class',s.id,date,signature(s),soon]),
      title:s.title || s.course,label:soon?left+' menit lagi':changed?'Jadwal berubah':s.isTemporary?'Kelas sementara':'Kelas berikutnya',
      body:[date===today?'Hari ini':'Besok',s.startTime+' WIB',s.room].filter(Boolean).join(' · '),
      urgent:true,time:Date.parse(date+'T'+s.startTime+':00+07:00')});
  }
  for(const s of schedules) {
    const change=snapshot[s.id];
    if (!change?.changed || change.changed<now-day*7 || soonIds.has(s.id) || (s.temporaryDate && s.temporaryDate<today)) continue;
    items.push({tab:'schedule',id:s.id,key:JSON.stringify(['change',s.id,change.changed]),
      title:s.title || s.course,label:'Jadwal berubah',body:[s.temporaryDate?dateLabel(s.temporaryDate):s.day,s.startTime+' WIB',s.room].filter(Boolean).join(' · '),
      time:change.changed});
  }
  for(const a of announcements) {
    items.push({tab:'announcements',id:a.id,key:a.id,title:a.title,label:a.pinned?'Disematkan':'Pengumuman',
      body:a.message, time:Date.parse(a.createdAt) || 0});
  }
  return items.sort((a,b)=>a.urgent && b.urgent ? a.time-b.time : a.urgent ? -1 : b.urgent ? 1 : b.time-a.time);
}
