import { localDay, isUserMatchingSubmission } from './taskStatus.js';
import { onDate } from './scheduleTools.js';

export function scheduleKind(item) {
  if (item.type==='deadline' || /ujian|kuis/i.test(item.temporaryType || '')) return 'exam';
  if (item.type==='other' || item.temporaryType==='Lainnya') return 'activity';
  return 'class';
}

export function examSlots(exams) {
  if (!Array.isArray(exams)) return [];
  return exams.filter(exam=>exam?.date && exam.course).map((exam,index)=>{
    const times = [...String(exam.time || '').matchAll(/\b([01]?\d|2[0-3])[.:]([0-5]\d)\b/g)]
      .map(m=>m[1].padStart(2,'0')+':'+m[2]);
    return {
      id:'uts-'+(exam.id ?? index), title:exam.course, type:'deadline', exam,
      temporaryDate:exam.date.trim(), startTime:times[0] || '', endTime:times[1] || '', room:exam.room
    };
  });
}

export function academicMonth(day,schedules,tasks,exams,user) {
  const first = new Date(day.slice(0,7)+'-01T12:00:00');
  const year=first.getFullYear(), month=first.getMonth();
  const offset=(first.getDay()+6)%7;
  const size=offset+new Date(year,month+1,0).getDate()>35 ? 42 : 35;
  const due=new Map();
  for (const task of tasks) {
    if (!task.dueDate) continue;
    if (!due.has(task.dueDate)) due.set(task.dueDate,[]);
    due.get(task.dueDate).push({
      key:'task-'+task.id,kind:'task',title:task.title,time:task.dueTime || '23:59',data:task,
      done:task.submissions?.some(sub=>isUserMatchingSubmission(sub,user))
    });
  }
  return Array.from({length:size},(_,index)=>{
    const date=new Date(year,month,1-offset+index);
    const id=localDay(date);
    const entries=[...(due.get(id) || [])];
    for (const data of schedules) {
      if (!onDate(data,id)) continue;
      entries.push({key:'slot-'+data.id,kind:scheduleKind(data),title:data.title || data.course,time:data.startTime,data});
    }
    for (const slot of exams) {
      if (slot.temporaryDate!==id) continue;
      const same=entries.find(e=>e.kind==='exam' && e.time===slot.startTime &&
        e.title?.trim().toLowerCase()===slot.title.trim().toLowerCase());
      if (same) same.exam=slot.exam;
      else entries.push({key:slot.id,kind:'exam',title:slot.title,time:slot.startTime,data:slot,exam:slot.exam});
    }
    entries.sort((a,b)=>(a.time || '99').localeCompare(b.time || '99'));
    return {id,number:date.getDate(),inMonth:date.getMonth()===month,entries};
  });
}
