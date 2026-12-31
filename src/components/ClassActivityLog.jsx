import ClassySelect from './ClassySelect';
import React,{useState} from 'react';
import {Calendar,CheckSquare,FileCheck,Folder,History,Megaphone,RefreshCw,Settings,Users} from 'lucide-react';
import toast from 'react-hot-toast';
import {DirectorySearch} from './ClassDirectory';
import {logCategories,logCategory,logDay,filterActivity} from '../utils/activityFilters';
import './classOps.css';

const icons={member:Users,submission:FileCheck,task:CheckSquare,announcement:Megaphone,class:Settings,file:Folder,schedule:Calendar};

export default function ClassActivityLog({logs=[],onRefresh,failed}) {
  const [query,search]=useState('');
  const [category,filter]=useState('all');
  const [day,setDay]=useState('');
  const [busy,setBusy]=useState(false);
  const [limit,setLimit]=useState(30);
  async function refresh(){
    setBusy(true);
    try {await onRefresh();toast.success('Log diperbarui');}
    catch {toast.error('Gagal memuat log. Coba lagi.');}
    finally {setBusy(false);}
  }
  const rows=filterActivity(logs,category,day,query);
  const today=logDay(Date.now());
  const yesterday=new Date();
  yesterday.setDate(yesterday.getDate()-1);
  function heading(date){
    if(!date) return 'Tanggal tidak tersedia';
    if(date===today) return 'Hari ini';
    if(date===logDay(yesterday)) return 'Kemarin';
    return new Date(date+'T12:00').toLocaleDateString('id-ID',{dateStyle:'full'});
  }
  return <div className="cd-page ops-page">
    <header className="cd-heading">
      <div><h1>Log aktivitas</h1><p>Seluruh semester · Maksimal 150 aktivitas terbaru</p></div>
      <button className="cd-primary" disabled={busy} onClick={refresh}><RefreshCw size={16} className={busy?'animate-spin':''}/>Muat ulang</button>
    </header>
    <section className="ops-filters">
      <DirectorySearch value={query} onChange={search} label="Cari nama, tugas, atau aktivitas"/>
      <ClassySelect aria-label="Kategori aktivitas" value={category} onChange={e=>filter(e.target.value)}>{Object.entries(logCategories).map(([id,title])=><option key={id} value={id}>{title}</option>)}</ClassySelect>
      <input aria-label="Tanggal aktivitas" type="date" value={day} onChange={e=>setDay(e.target.value)}/>
    </section>
    <div className="ops-line"><strong aria-live="polite">{rows.length} aktivitas</strong>
      <div className="ops-buttons"><button aria-pressed={day===today} onClick={()=>setDay(day===today?'':today)}>Hari ini</button>
        <button onClick={()=>{filter('all');search('');setDay('');}}>Reset filter</button></div>
    </div>
    {failed && <p role="alert">Log gagal dimuat. Coba muat ulang.</p>}
    {!failed && !rows.length && <div className="cd-empty"><History/>{logs.length?'Tidak ada aktivitas yang cocok.':'Belum ada aktivitas kelas.'}</div>}
    <div className="ops-timeline">{rows.slice(0,limit).map((row,i)=>{
      const date=logDay(row.timestamp);
      const kind=logCategory(row.actionType);
      const Icon=icons[kind] || History;
      return <React.Fragment key={row.id}>
        {(!i || date!==logDay(rows[i-1].timestamp)) && <h2>{heading(date)}</h2>}
        <article><span className="ops-symbol" data-kind={kind}><Icon size={18}/></span>
          <div><div className="ops-line"><small>{logCategories[kind]}{row.semester?' · Semester '+row.semester:''}</small>
            {date && <time dateTime={row.timestamp}>{new Date(row.timestamp).toLocaleTimeString('id-ID',{hour:'2-digit',minute:'2-digit'})}</time>}</div>
            <h3>{row.title || row.actionType}</h3>
            <p>{row.actorName || 'Pengguna'}{row.actorRole?' · '+row.actorRole:''}</p>
            {row.details && <details><summary>Rincian</summary><p>{row.details}</p></details>}
          </div>
        </article>
      </React.Fragment>;
    })}</div>
    {rows.length>limit && <button className="cd-link mx-auto" onClick={()=>setLimit(n=>n+30)}>Tampilkan lebih banyak</button>}
  </div>;
}
