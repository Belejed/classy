import React, { useMemo, useState } from 'react';
import { Calendar, ChevronRight, FileText, Megaphone, Pin, Plus, Search, BellRing, Paperclip } from 'lucide-react';
import { announcementRows, categories } from '../utils/announcementBoard';

const visuals = {
  general: [Megaphone, 'bg-violet-100 text-violet-900'],
  important: [BellRing, 'bg-rose-100 text-rose-900'],
  schedule: [Calendar, 'bg-blue-100 text-blue-900'],
  assignment: [FileText, 'bg-amber-100 text-amber-900']
};
const chip = 'text-xs font-semibold rounded-xl px-3 py-2.5 bg-white/80 aria-pressed:bg-slate-900 aria-pressed:text-white';

export default function AnnouncementBoard({ items, storageKey, create, open }) {
  const [query,setQuery] = useState('');
  const [category,setCategory] = useState('');
  const [unreadOnly,setUnreadOnly] = useState(false);
  const [read,setRead] = useState(() => {
    try { return new Set(JSON.parse(localStorage.getItem(storageKey))); }
    catch { return new Set(); }
  });
  const rows = useMemo(() => announcementRows(items,read,query,category,unreadOnly),
    [items,read,query,category,unreadOnly]);
  const unread = items.filter(a => !read.has(a.id)).length;
  function markRead(ids) {
    const next = new Set([...read,...ids]);
    setRead(next);
    try { localStorage.setItem(storageKey, JSON.stringify([...next])); }
    catch { /* State remains available while the board is mounted. */ }
  }
  return <section className="space-y-4 text-slate-900">
    <header className="flex items-center justify-between gap-3 flex-wrap">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Pengumuman</h1>
        <p className="text-sm text-slate-600">{items.length} pengumuman · {unread} belum dibaca</p>
      </div>
      {create && <button onClick={create} className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-white text-xs font-semibold"><Plus size={16}/>Buat pengumuman</button>}
    </header>
    <div className="bg-white/60 rounded-3xl p-3 space-y-3">
      <div className="flex flex-wrap gap-2">
        <label className="flex flex-1 min-w-40 focus-within:ring-2 focus-within:ring-indigo-300 gap-2 items-center bg-white px-3 py-2.5 rounded-xl">
          <Search size={17} className="text-slate-500"/>
          <input type="search" aria-label="Cari pengumuman" placeholder="Cari pengumuman" value={query} onChange={e=>setQuery(e.target.value)} className="min-w-0 w-full text-sm outline-none"/>
        </label>
        <button className={chip} aria-pressed={unreadOnly} onClick={()=>setUnreadOnly(!unreadOnly)}>Belum dibaca ({unread})</button>
      </div>
      <div className="flex gap-1.5 flex-wrap items-center">
        {Object.entries({'':'Semua',...categories}).map(([id,label]) =>
          <button key={id} className={chip} aria-pressed={category===id} onClick={()=>setCategory(id)}>{label}</button>)}
        {unread>0 && <button className="sm:ml-auto px-2 py-2 text-xs text-indigo-800 font-semibold" onClick={()=>markRead(items.map(a=>a.id))}>Tandai semua dibaca</button>}
      </div>
    </div>
    {!rows.length && <div className="rounded-3xl bg-white/70 p-8 text-center text-sm">
      <Megaphone className="mx-auto mb-3 text-violet-600"/>
      {!items.length ? 'Belum ada pengumuman kelas.' : <>
        <p>Tidak ada pengumuman yang cocok.</p>
        <button className="mt-3 font-semibold text-indigo-800" onClick={()=>{setQuery(''); setCategory(''); setUnreadOnly(false);}}>Hapus filter</button>
      </>}
    </div>}
    {['Disematkan','Terbaru'].map((label,i) => {
      const list = rows.filter(a=>!!a.pinned===(i===0));
      if (!list.length) return null;
      return <section key={label} className="space-y-2">
        <h2 className="flex gap-2 items-center font-bold text-sm px-1">{!i && <Pin size={15}/>}{label} · {list.length}</h2>
        {list.map(a=>{
          const [Icon,color] = visuals[a.type] || visuals.general;
          return <button key={a.id} onClick={()=>{markRead([a.id]);open(a);}}
            className={'flex w-full items-start gap-3 text-left rounded-3xl p-4 sm:p-5 border border-white hover:border-indigo-300 transition-colors '+(a.pinned?'bg-gradient-to-r from-[#fce0ce] to-[#fff2dd]':'bg-white/80')}>
            <span className={'p-3 rounded-2xl hidden sm:block '+color}><Icon size={21}/></span>
            <span className="min-w-0 flex-1 space-y-2 block">
              <span className="flex gap-2 items-center text-xs flex-wrap">
                <span className={'px-2.5 py-1 rounded-full font-semibold '+color}>{categories[a.type] || 'Umum'}</span>
                {!read.has(a.id) && <span className="text-indigo-800 font-semibold">● Belum dibaca</span>}
                <time className="sm:ml-auto text-slate-600">{new Date(a.createdAt).toLocaleString('id-ID',{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'})}</time>
              </span>
              <strong className="block text-base sm:text-lg leading-snug [overflow-wrap:anywhere]">{a.title}</strong>
              <span className="line-clamp-2 text-sm text-slate-600 [overflow-wrap:anywhere]">{a.message}</span>
              <span className="flex items-center gap-2 text-xs text-slate-600"><span className="truncate">{a.author}</span>{a.attachment && <Paperclip size={14}/>}<ChevronRight className="ml-auto shrink-0" size={16}/></span>
            </span>
          </button>;
        })}
      </section>;
    })}
  </section>;
}
