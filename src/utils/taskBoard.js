import { isTaskOverdue, isUserMatchingSubmission, isSubmissionLate, localDay } from './taskStatus.js';

export function boardRows(tasks,user,missing,now) {
  const today=localDay(now);
  return tasks.map(task=>{
    const sub=task.submissions?.find(s=>isUserMatchingSubmission(s,user));
    const lost=Boolean(sub && missing(sub));
    const done=Boolean(sub && !lost);
    const late=done && isSubmissionLate(task.dueDate,task.dueTime,sub.submittedAt);
    const overdue=!done && isTaskOverdue(task.dueDate,task.dueTime,now.getTime());
    const dueToday=!done && task.dueDate===today;
    const deadline=(task.dueDate || '9999-12-31')+(task.dueTime || '23:59');
    return {task,sub,lost,done,late,overdue,dueToday,deadline};
  });
}

export function taskSections(rows,{query,course,status,order}) {
  const search=query.trim().toLowerCase();
  const filtered=rows.filter(({task,done,lost,overdue,dueToday})=>{
    if(course && (task.course||'').trim()!==course) return false;
    if(![task.title,task.course].some(text=>(text||'').toLowerCase().includes(search))) return false;
    return {all:true,today:dueToday,open:!done,done,overdue,lost}[status];
  });
  const groups=new Map();
  const priority=r=>r.done?2:r.overdue?1:0;
  filtered.sort((a,b)=>{
    const diff=priority(a)-priority(b);
    if(diff) return diff;
    if(a.done) return (b.sub.submittedAt||'').localeCompare(a.sub.submittedAt||'');
    return a.overdue ? b.deadline.localeCompare(a.deadline) : a.deadline.localeCompare(b.deadline);
  });
  for(const row of filtered){
    const name=order==='course' ? row.task.course?.trim() || 'Tanpa mata kuliah'
      : row.done?'Sudah dikumpulkan':row.overdue?'Terlewat':row.task.dueDate?'Tenggat terdekat':'Tanpa tenggat';
    if(!groups.has(name)) groups.set(name,[]);
    groups.get(name).push(row);
  }
  return [...groups.entries()];
}
