const weekdays=['Minggu','Senin','Selasa','Rabu','Kamis','Jumat','Sabtu'];
const weekday=date=>weekdays[new Date(date+'T12:00:00Z').getUTCDay()];
export const onDate=(s,date)=>s.temporaryDate ? s.temporaryDate===date : s.day===weekday(date);
export const validTime=s=>[s.startTime,s.endTime].every(t=>/^([01]\d|2[0-3]):[0-5]\d$/.test(t)) && s.startTime<s.endTime;

export function conflicts(schedules,draft,exclude) {
  if (!validTime(draft)) return [];
  return schedules.filter(s=>{
    if ((exclude!=null && s.id===exclude) || !validTime(s) || s.endTime<=draft.startTime || s.startTime>=draft.endTime) return false;
    if (draft.temporaryDate) return onDate(s,draft.temporaryDate);
    return s.temporaryDate ? onDate(draft,s.temporaryDate) : s.day===draft.day;
  });
}

export function wibDate(now) {
  return new Date(now+7*3600000).toISOString().slice(0,10);
}
export function upcoming(schedules,now,minutes) {
  if (!minutes) return [];
  const dates=new Set([wibDate(now),wibDate(now+minutes*60000)]);
  return [...dates].flatMap(date=>schedules.filter(s=>onDate(s,date) && validTime(s)).map(s=>({
    item:s,date,left:Math.ceil((Date.parse(date+'T'+s.startTime+':00+07:00')-now)/60000)
  })).filter(e=>e.left>0 && e.left<=minutes));
}
export const reminderKey=(uid,id)=>'classy-reminder:'+JSON.stringify([uid,id]);

export function timetableWeek(day,schedules,tasks,filter='Semua'){
  const monday=new Date(day+'T12:00:00Z');
  monday.setUTCDate(monday.getUTCDate()-(monday.getUTCDay()+6)%7);
  return Array.from({length:7},(_,i)=>{
    const id=new Date(+monday+i*86400000).toISOString().slice(0,10);
    const all=schedules.filter(s=>onDate(s,id));
    const lessons=all.filter(s=>filter==='Semua'||(filter==='Sementara')===Boolean(s.isTemporary))
      .sort((a,b)=>(a.startTime||'').localeCompare(b.startTime||''));
    const due=tasks.filter(t=>t.dueDate===id).sort((a,b)=>(a.dueTime||'23:59').localeCompare(b.dueTime||'23:59'));
    return {id,day:weekday(id),all,lessons,due};
  });
}
