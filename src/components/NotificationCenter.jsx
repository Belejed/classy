import React, { useEffect, useMemo, useState } from 'react';
import { Bell, Calendar, CheckCheck, ChevronRight, ClipboardList, Megaphone, X } from 'lucide-react';
import ModalPortal from './ModalPortal';
import { notifications, scheduleSnapshot } from '../utils/notifications';
import { reminderKey } from '../utils/scheduleTools';
import { useReadItems } from './useReadItems';

const tabs = {all:'Semua', tasks:'Tugas', schedule:'Jadwal', announcements:'Pengumuman'};
const icons = {
  tasks:[ClipboardList,'bg-orange-100 text-orange-900'],
  schedule:[Calendar,'bg-blue-100 text-blue-900'],
  announcements:[Megaphone,'bg-violet-100 text-violet-900']
};
function stored(key) {
  try {return JSON.parse(localStorage.getItem(key));} catch {return null;}
}

export default function NotificationCenter({user,classId,semester=1,tasks,schedules,announcements,visit}) {
  const scope=user.uid+':'+classId;
  const [open,setOpen]=useState(false);
  const [filter,setFilter]=useState('all');
  const [onlyNew,setOnlyNew]=useState(false);
  const [now,setNow]=useState(Date.now);
  const [seen,mark]=useReadItems('classy:alerts:'+scope);
  const [read,markAnnouncements]=useReadItems('classy:read:'+scope);
  // During a class switch the previous class may still be in the parent state.
  const scoped=useMemo(()=>{
    const belongs=item=>item.classId==null || item.classId===classId;
    return {
      tasks:tasks?.filter(belongs) || [],
      schedules:schedules?.filter(belongs) || [],
      announcements:announcements?.filter(belongs) || []
    };
  },[tasks,schedules,announcements,classId]);
  const snapshotKey='classy:lessons:'+scope+(semester>1?':s'+semester:'');
  const [snapshot,setSnapshot]=useState(()=>stored(snapshotKey) || {});
  useEffect(()=>{
    if(!scoped.schedules.length) return;
    const next=scheduleSnapshot(stored(snapshotKey),scoped.schedules,Date.now());
    setSnapshot(next);
    try {localStorage.setItem(snapshotKey,JSON.stringify(next));} catch { /* storage unavailable */ }
  },[scoped.schedules,snapshotKey]);
  useEffect(()=>{
    const refresh=()=>setNow(Date.now());
    const timer=setInterval(refresh,30000);
    document.addEventListener('visibilitychange',refresh);
    window.addEventListener('classy-reminder',refresh);
    return ()=>{
      clearInterval(timer);
      document.removeEventListener('visibilitychange',refresh);
      window.removeEventListener('classy-reminder',refresh);
    };
  },[]);
  const items=useMemo(()=>notifications({user,...scoped,
    now,snapshot,minutes:Number(stored(reminderKey(user.uid,classId))) || 0}),
    [user,classId,scoped,now,snapshot]);
  const isNew=item=>!(item.tab==='announcements'?read:seen).has(item.key);
  const count=items.filter(isNew).length;
  function markRead(rows) {
    markAnnouncements(rows.filter(a=>a.tab==='announcements').map(a=>a.key));
    mark(rows.filter(a=>a.tab!=='announcements').map(a=>a.key));
  }
  const visible=items.filter(a=>(filter==='all'||a.tab===filter) && (!onlyNew || isNew(a)));
  const close=()=>setOpen(false);
  return <>
    <button aria-label={'Pusat notifikasi, '+count+' belum dibaca'} title="Pusat notifikasi" aria-expanded={open}
      onClick={()=>{setNow(Date.now());setFilter('all');setOnlyNew(false);setOpen(true);}}
      className="relative h-11 w-11 flex items-center justify-center rounded-full hover:bg-white text-slate-800">
      <Bell size={19}/>
      {count>0 && <span className="absolute right-0 top-0 min-w-4 rounded-full bg-rose-700 text-white text-[10px] font-bold px-1">{count>99?'99+':count}</span>}
    </button>
    {open && <ModalPortal onClose={close} maxWidth="max-w-xl">
      <div className="bg-white flex flex-col overflow-hidden text-slate-900">
        <header className="bg-gradient-to-r from-blue-100 to-purple-100 p-4 sm:p-5 space-y-3">
          <div className="flex justify-between items-center gap-2">
            <div><h2 className="font-bold text-xl">Pusat notifikasi</h2>
              <p className="text-xs text-slate-600 mt-1">{count ? count+' belum dibaca':'Semua sudah dibaca'}</p></div>
            <button onClick={close} aria-label="Tutup notifikasi" className="rounded-full p-2 bg-white/80"><X size={18}/></button>
          </div>
          <div className="flex gap-1 flex-wrap">
            {Object.entries(tabs).map(([key,label])=><button key={key} aria-pressed={key===filter} onClick={()=>setFilter(key)}
              className="flex-auto rounded-xl bg-white/70 text-xs font-semibold px-2 py-2.5 aria-pressed:bg-slate-900 aria-pressed:text-white">{label}</button>)}
          </div>
        </header>
        <div className="flex justify-between flex-wrap items-center px-4 sm:px-5 py-2 gap-1 border-b border-stone-100 text-xs">
          <label className="flex items-center gap-2 py-2"><input type="checkbox" checked={onlyNew} onChange={e=>setOnlyNew(e.target.checked)}/>Belum dibaca</label>
          <button className="flex items-center gap-1 text-indigo-800 font-semibold py-2 disabled:opacity-50" disabled={!count} onClick={()=>markRead(items)}><CheckCheck size={15}/>Tandai semua dibaca</button>
        </div>
        <div className="p-3 sm:p-4 overflow-y-auto space-y-4 max-h-[57dvh]">
          {!visible.length && <div className="text-center py-8 text-sm text-slate-600"><Bell className="mx-auto mb-3 text-indigo-600"/>{onlyNew?'Tidak ada notifikasi yang belum dibaca.':'Belum ada notifikasi.'}</div>}
          {['Perlu perhatian','Pembaruan'].map((label,i)=>{
            const list=visible.filter(a=>Boolean(a.urgent)===(i===0));
            if(!list.length) return null;
            return <section key={label}>
              <h3 className="font-bold text-sm mb-2 px-1">{label}</h3>
              <div className="space-y-1.5">{list.map(item=>{
                const [Icon,color]=icons[item.tab];
                const unread=isNew(item);
                return <button key={item.tab+item.key} onClick={()=>{markRead([item]);close();visit?.(item);}}
                  className={'flex w-full text-left items-start rounded-2xl p-3 gap-3 hover:ring-1 hover:ring-indigo-200 '+(unread?'bg-[#f4f2fc]':'bg-stone-50')}>
                  <span className={'rounded-xl p-2 '+color}><Icon size={17}/></span>
                  <span className="block min-w-0 flex-1 space-y-1 [overflow-wrap:anywhere]">
                    <span className="flex items-center gap-2 text-xs text-slate-600">
                      {unread && <span aria-label="Belum dibaca" className="w-2 h-2 rounded-full bg-indigo-600"/>}
                      {item.label}
                      {item.tab==='announcements' && !!item.time && <span className="ml-auto">{new Date(item.time).toLocaleDateString('id-ID',{day:'numeric',month:'short'})}</span>}
                    </span>
                    <strong className="block text-sm leading-snug">{item.title}</strong>
                    <span className="line-clamp-2 text-xs text-slate-600">{item.body}</span>
                  </span>
                  <ChevronRight size={15} className="self-center text-slate-500"/>
                </button>;
              })}</div>
            </section>;
          })}
        </div>
      </div>
    </ModalPortal>}
  </>;
}
