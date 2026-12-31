import ClassySelect from './ClassySelect';
import React,{useEffect,useState} from 'react';
import {AlarmClock,ArrowUpRight,BookOpen,CheckCircle2,ChevronRight,Clock,Edit2,FileWarning,Inbox,Paperclip,Search,Users,X} from 'lucide-react';
import {boardRows,taskSections} from '../utils/taskBoard';
import {localDay} from '../utils/taskStatus';
import './taskBoard.css';

function dueLabel(task,now){
  if(!task.dueDate) return 'Tanpa tenggat';
  const tomorrow=new Date(now);
  tomorrow.setDate(now.getDate()+1);
  const date=new Date(task.dueDate+'T00:00');
  const label=task.dueDate===localDay(now)?'Hari ini':task.dueDate===localDay(tomorrow)?'Besok':
    date.toLocaleDateString('id-ID',{day:'numeric',month:'short',year:date.getFullYear()!==now.getFullYear()?'numeric':undefined});
  return label+' · '+(task.dueTime||'23:59');
}

function TaskRow({row,now,open,edit,counts,description,drive}){
  const {task,sub,lost,done,late,overdue,dueToday}=row;
  const url=sub?.fileUrl || sub?.files?.[0]?.url;
  const stats=edit && counts(task);
  const Icon=lost?FileWarning:done?CheckCircle2:overdue?AlarmClock:task.submissionType==='group'?Users:BookOpen;
  const label=lost?'File hilang':late?'Dikumpulkan terlambat':done?'Dikumpulkan':overdue?'Terlewat':dueToday?'Hari ini':'Belum dikumpulkan';
  const by=done && sub.isGroup && sub.userName;
  const text=description(task.description);
  return <article className="tb-row" data-state={lost||overdue?'late':done?'done':dueToday?'today':'open'}>
    <button className="tb-main" onClick={()=>open(task)}>
      <span className="tb-symbol"><Icon size={20}/></span>
      <span className="tb-body">
        <span className="tb-meta">{task.course || 'Tanpa mata kuliah'}
          {task.submissionType==='group' && <span><Users size={13}/>Kelompok</span>}
          {task.submissionRequired===false && <span>Kertas</span>}
          {!!task.attachments?.length && <span><Paperclip size={13}/>{task.attachments.length}</span>}
        </span>
        <strong>{task.title}</strong>
        {text && <span className="tb-note">{text}</span>}
        {by && <span className="tb-note">Dikumpulkan oleh {by}</span>}
      </span>
      <span className="tb-due"><span><Clock size={13}/>{dueLabel(task,now)}</span><span className="tb-badge">{label}</span></span>
      <ChevronRight className="tb-arrow" size={17}/>
    </button>
    {(stats || (done && drive(url))) && <div className="tb-actions">
      {done && drive(url) && <a href={url} target="_blank" rel="noopener noreferrer">{sub.isLink?'Buka tautan':'Drive'} <ArrowUpRight size={14}/></a>}
      {stats && <><span>{stats.submittedCount}/{stats.totalCount} terkumpul</span>
        <button aria-label={'Edit '+task.title} onClick={()=>edit(task)}><Edit2 size={15}/> Edit</button></>}
    </div>}
  </article>;
}

export default function TaskBoard({tasks,user,missing,...actions}){
  const [now,setNow]=useState(()=>new Date());
  const [query,setQuery]=useState('');
  const [course,setCourse]=useState('');
  const [status,setStatus]=useState('all');
  const [order,setOrder]=useState('due');
  useEffect(()=>{
    let timer;
    const tick=()=>{
      clearTimeout(timer);
      setNow(new Date());
      timer=setTimeout(tick,60000-Date.now()%60000);
    };
    tick();
    document.addEventListener('visibilitychange',tick);
    return ()=>{clearTimeout(timer);document.removeEventListener('visibilitychange',tick);};
  },[]);
  const rows=boardRows(tasks,user,missing,now);
  const courses=[...new Set(tasks.map(t=>t.course?.trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'id'));
  const groups=taskSections(rows,{query,course,status,order});
  const count=key=>rows.filter(r=>r[key]).length;
  const reset=()=>{setStatus('all');setQuery('');setCourse('');};
  const filters=[
    ['open','Belum selesai',rows.length-count('done'),Inbox],
    ['today','Hari ini',count('dueToday'),Clock],
    ['overdue','Terlewat',count('overdue'),AlarmClock],
    ['done','Selesai',count('done'),CheckCircle2]
  ];
  return <div className="task-board">
    <div className="tb-stats">{filters.map(([id,label,n,Icon])=>
      <button key={id} aria-pressed={status===id} onClick={()=>setStatus(status===id?'all':id)}>
        <span><Icon size={16}/>{label}</span><strong>{n}</strong>
      </button>)}
    </div>
    <section className="tb-list">
      <div className="tb-tools">
        <label><Search size={17}/><input type="search" aria-label="Cari tugas" placeholder="Cari tugas atau mata kuliah" value={query} onChange={e=>setQuery(e.target.value)}/></label>
        <ClassySelect aria-label="Mata kuliah" value={course} onChange={e=>setCourse(e.target.value)}>
          <option value="">Semua mata kuliah</option>
          {courses.map(c=><option key={c}>{c}</option>)}
        </ClassySelect>
        <ClassySelect aria-label="Kelompokkan tugas" value={order} onChange={e=>setOrder(e.target.value)}>
          <option value="due">Per tenggat</option><option value="course">Per mata kuliah</option>
        </ClassySelect>
      </div>
      <div className="tb-options">
        <button aria-pressed={status==='all'} onClick={()=>setStatus('all')}>Semua tugas</button>
        {(count('lost')>0 || status==='lost') && <button aria-pressed={status==='lost'} onClick={()=>setStatus('lost')}>File hilang ({count('lost')})</button>}
        {(status!=='all'||course||query) && <button onClick={reset}><X size={13}/>Reset filter</button>}
        <span aria-live="polite">{groups.reduce((sum,[,items])=>sum+items.length,0)} tugas</span>
      </div>
      {groups.map(([name,items])=><details key={JSON.stringify([order,status,course,Boolean(query),name])} open>
        <summary><ChevronRight size={16}/>{name}<span>{items.length}</span></summary>
        {items.map(row=><TaskRow key={row.task.id} row={row} now={now} {...actions}/>)}
      </details>)}
      {!groups.length && <p className="py-10 text-center">{!tasks.length?'Belum ada tugas di kelas ini.':status==='today'&&!course&&!query?'Tidak ada tugas tersisa untuk hari ini.':'Tidak ada tugas yang cocok dengan filter.'}</p>}
    </section>
  </div>;
}
