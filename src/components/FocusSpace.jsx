import ClassySelect from './ClassySelect';
import React,{createContext,useContext,useEffect,useState} from 'react';
import {ArrowUpRight,Check,Pause,Pencil,Play,Plus,RotateCcw,Timer,Trash2,X} from 'lucide-react';
import toast from 'react-hot-toast';
import ModalPortal from './ModalPortal';
import {useConfirmation} from './useConfirmation';
import {localDay} from '../utils/taskStatus';
import {clockText,durations,newPlan,newTimer,remaining,settle,toggleTimer} from '../utils/focus';

const FocusContext=createContext(null);
const labels={focus:'Fokus',rest:'Istirahat',long:'Jeda panjang'};
const row='flex items-center justify-between gap-2';
const icon='p-2 rounded-xl hover:bg-white/80 shrink-0';
const primary='rounded-xl bg-slate-900 text-white px-4 py-3 text-sm inline-flex items-center justify-center gap-2 font-semibold disabled:opacity-50';

function load(key) {
  try {
    const plan=JSON.parse(localStorage.getItem(key));
    if (Array.isArray(plan?.todos) && plan.minutes && durations[plan.timer?.mode]) return plan;
  } catch { /* Storage may be unavailable in private browsing. */ }
  return newPlan();
}

export function FocusProvider({uid,children}) {
  const key='classy:focus:v1:'+uid;
  const [plan,setPlan]=useState(()=>load(key));
  const [open,setOpen]=useState(false);
  const [day,setDay]=useState(localDay);
  const [temporary,setTemporary]=useState(false);
  useEffect(()=>{
    function sync(e) {
      if (e.key===key || e.key===null) setPlan(load(key));
    }
    window.addEventListener('storage',sync);
    return ()=>window.removeEventListener('storage',sync);
  },[key]);
  useEffect(()=>{
    try {
      const serialized=JSON.stringify(plan);
      if(localStorage.getItem(key)!==serialized) localStorage.setItem(key,serialized);
      setTemporary(false);
    } catch {setTemporary(true);}
  },[key,plan]);
  useEffect(()=>{
    let timer;
    function check() {
      clearTimeout(timer);
      const now=Date.now();
      setDay(localDay(new Date(now)));
      if(plan.timer.end!==null && plan.timer.end<=now) {
        setPlan(p=>settle(p,now));
        if(now-plan.timer.end<60000) toast.success(plan.timer.mode==='focus'?'Sesi fokus selesai. Saatnya istirahat!':'Istirahat selesai. Siap fokus lagi?',{id:'focus-finished'});
        return;
      }
      const midnight=new Date(now);
      midnight.setHours(24,0,0,0);
      timer=setTimeout(check,Math.min(plan.timer.end ?? Infinity,+midnight)-now);
    }
    check();
    document.addEventListener('visibilitychange',check);
    return ()=>{clearTimeout(timer);document.removeEventListener('visibilitychange',check);};
  },[plan.timer]);
  const value={plan,setPlan,day,minutes:plan.minutes[day] || 0,show:()=>setOpen(true)};
  return <FocusContext.Provider value={value}>
    {children}
    {open && <FocusPanel close={()=>setOpen(false)} temporary={temporary}/>}
  </FocusContext.Provider>;
}

function Countdown({timer}) {
  const [now,setNow]=useState(Date.now);
  useEffect(()=>{
    if(timer.end===null) return;
    const tick=()=>setNow(Date.now());
    tick();
    const id=setInterval(tick,1000);
    document.addEventListener('visibilitychange',tick);
    return ()=>{clearInterval(id);document.removeEventListener('visibilitychange',tick);};
  },[timer.end]);
  return <span className="tabular-nums">{clockText(remaining(timer,now))}</span>;
}

export function FocusShortcut() {
  const context=useContext(FocusContext);
  if(!context) return null;
  const {plan:{timer},show}=context;
  return <button onClick={show} aria-label="Buka ruang fokus" title="Ruang fokus"
    className={'flex items-center justify-center gap-1 h-10 rounded-full text-xs font-semibold '+(timer.end?'bg-violet-200 px-2':'w-9 hover:bg-white')}>
    {timer.end?<Countdown timer={timer}/>:<Timer size={18}/>}
  </button>;
}

export function FocusCard() {
  const context=useContext(FocusContext);
  if(!context) return null;
  const {plan,minutes,show}=context;
  const pending=plan.todos.filter(t=>!t.done);
  return <button onClick={show} className="mt-3 w-full flex items-center gap-3 rounded-3xl bg-gradient-to-r from-[#ded6f8] to-[#cedffb] p-4">
    <span className="orb"><Timer size={17}/></span>
    <span className="min-w-0 flex-1">
      <strong className="text-base">Fokus hari ini</strong>
      <small>{minutes} / {plan.goal} menit · {pending.length} rencana tersisa</small>
      <progress className="block mt-2" max={plan.goal} value={Math.min(minutes,plan.goal)} aria-label="Progres fokus hari ini"/>
    </span>
    <span className="rounded-full bg-white/75 p-2"><ArrowUpRight size={18}/></span>
  </button>;
}

function FocusPanel({close,temporary}) {
  const {plan,setPlan,minutes,day}=useContext(FocusContext);
  const {timer,todos,goal}=plan;
  const [ask,confirmation]=useConfirmation();
  const [text,setText]=useState('');
  const [edit,setEdit]=useState(null);
  const running=timer.end!==null;
  const week=Array.from({length:7},(_,i)=>{
    const date=new Date(day+'T12:00:00');
    date.setDate(date.getDate()+i-6);
    return {day:date.toLocaleDateString('id-ID',{weekday:'short'}),minutes:plan.minutes[localDay(date)] || 0};
  });
  const peak=Math.max(goal,...week.map(d=>d.minutes));
  function patch(data){setPlan(prev=>({...prev,...data}));}
  async function changeMode(mode) {
    if ((running || timer.remaining!==durations[timer.mode]*60000) &&
      !await ask('Waktu sesi ini belum masuk target harian.',{title:'Mulai ulang timer?',confirmText:'Mulai ulang',type:'warning'})) return;
    patch({timer:newTimer(mode)});
  }
  function clear(){setEdit(null);setText('');}
  function submit(e) {
    e.preventDefault();
    const title=text.trim();
    if (!title) return;
    patch({todos:edit?todos.map(t=>t.id===edit?{...t,title}:t):[{id:crypto.randomUUID(),title,done:false},...todos]});
    clear();
  }
  async function remove(todo) {
    if (!await ask(todo.title,{title:'Hapus rencana ini?',confirmText:'Hapus'})) return;
    setPlan(p=>({...p,todos:p.todos.filter(t=>t.id!==todo.id)}));
    if(edit===todo.id) clear();
  }
  async function dismiss(){
    if (!text.trim() || await ask('Teks rencana belum disimpan.',{title:'Tutup ruang fokus?',confirmText:'Buang teks',cancelText:'Lanjut menulis'})) close();
  }
  return <>
    <ModalPortal maxWidth="max-w-3xl" onClose={dismiss}>
      <div className="bg-white flex flex-col overflow-hidden text-sm text-slate-900">
        <header className={row+' px-5 py-4'}>
          <div><h2 className="text-xl font-bold">Ruang fokus</h2>
            <p className="text-xs text-slate-600">{temporary?'Penyimpanan tidak tersedia. Data hanya sementara.':'Pribadi · Tersimpan di browser ini'}</p></div>
          <button aria-label="Tutup ruang fokus" className={icon} onClick={dismiss}><X size={18}/></button>
        </header>
        <div className="overflow-auto grid md:grid-cols-2 items-start gap-4 px-4 pb-5">
          <div className="space-y-3 min-w-0">
            <section className="rounded-3xl bg-gradient-to-br from-violet-100 to-blue-100 p-3.5 text-center">
              <div className="flex gap-1 bg-white/50 rounded-xl p-1">
                {Object.entries(labels).map(([id,label])=><button key={id} aria-pressed={timer.mode===id}
                  onClick={()=>changeMode(id)} disabled={id===timer.mode} className="flex-1 text-xs py-2 rounded-lg font-semibold aria-pressed:bg-white">{label}</button>)}
              </div>
              <div className="text-6xl font-bold tracking-tight py-5"><Countdown timer={timer}/></div>
              <div className="flex items-center justify-center gap-2">
                <button className={primary+' min-w-32'} onClick={()=>{const now=Date.now();setPlan(p=>toggleTimer(p,now));}}>
                  {running?<Pause size={15}/>:<Play size={15}/>}{running?'Jeda':timer.remaining<durations[timer.mode]*60000?'Lanjutkan':'Mulai'}
                </button>
                <button className={icon} aria-label="Atur ulang timer" onClick={()=>changeMode(timer.mode)}><RotateCcw size={17}/></button>
              </div>
            </section>
            <section className="bg-orange-100/70 rounded-3xl p-4 space-y-2">
              <div className={row}><h3 className="font-bold">Target harian</h3>
                <ClassySelect aria-label="Target harian" className="rounded-xl bg-white p-2 text-xs" value={goal} onChange={e=>patch({goal:Number(e.target.value)})}>
                  {[25,50,75,100,125,150,200].map(n=><option key={n} value={n}>{n} menit</option>)}
                </ClassySelect>
              </div>
              <progress aria-label="Menit belajar" max={goal} value={Math.min(minutes,goal)} className="w-full h-2 rounded-full overflow-hidden accent-orange-600 [&::-webkit-progress-bar]:bg-white/80 [&::-webkit-progress-value]:bg-orange-500"/>
              <p className="text-xs">{minutes} / {goal} menit · {minutes>=goal?'Target tercapai!':'Satu sesi fokus penuh menambah 25 menit.'}</p>
              <details><summary className="cursor-pointer py-1 text-xs font-semibold">7 hari terakhir · {week.reduce((n,d)=>n+d.minutes,0)} menit</summary>
                <div className="flex gap-1 mt-2">
                  {week.map((d,i)=><div key={d.day} className="flex-1 text-center text-xs">
                    <strong>{d.minutes}</strong>
                    <div className="mx-auto my-1 flex items-end w-3 h-12 rounded-full bg-white/80">
                      <div className={'w-full rounded-full '+(i===6?'bg-indigo-500':'bg-orange-400')} style={{height:(100*d.minutes/peak)+'%'}}/>
                    </div>
                    {d.day}
                  </div>)}
                </div>
              </details>
            </section>
          </div>
          <section className="min-w-0 rounded-3xl bg-stone-100/80 p-4 space-y-3">
            <div className={row}><h3 className="font-bold">Rencana pribadi</h3><span className="text-xs">{todos.filter(t=>t.done).length}/{todos.length} selesai</span></div>
            <form className="flex gap-1.5" onSubmit={submit}>
              <input className="flex-1 min-w-0 rounded-xl p-2.5 bg-white text-base md:text-sm" aria-label="Rencana pribadi" placeholder="Mau belajar apa?" maxLength={200} value={text} onChange={e=>setText(e.target.value)}/>
              <button aria-label={edit?'Simpan rencana':'Tambah rencana'} className={primary+' !px-3'} disabled={!text.trim()}>{edit?<Check size={16}/>:<Plus size={16}/>}</button>
              {edit && <button type="button" aria-label="Batal edit" className={icon} onClick={clear}><X size={15}/></button>}
            </form>
            {!todos.length && <p className="text-sm text-slate-600">Mulai dari satu hal kecil, misalnya membaca satu bab sebelum kelas.</p>}
            {[...todos].sort((a,b)=>Number(a.done)-Number(b.done)).map(t=><div key={t.id} className="flex items-center gap-1 rounded-xl bg-white p-2">
              <label className="flex items-center gap-2 min-w-0 flex-1 py-1">
                <input type="checkbox" className="accent-indigo-600 size-4 shrink-0" checked={t.done} onChange={()=>patch({todos:todos.map(item=>item.id===t.id?{...item,done:!item.done}:item)})}/>
                <span className={'[overflow-wrap:anywhere] '+(t.done?'text-slate-500 line-through':'')}>{t.title}</span>
              </label>
              <button disabled={!!edit || !!text.trim()} aria-label={'Edit '+t.title} className={icon+' disabled:opacity-40'} onClick={()=>{setEdit(t.id);setText(t.title);}}><Pencil size={14}/></button>
              <button aria-label={'Hapus '+t.title} className={icon+' text-rose-700'} onClick={()=>remove(t)}><Trash2 size={14}/></button>
            </div>)}
          </section>
        </div>
      </div>
    </ModalPortal>
    {confirmation}
  </>;
}
