import React,{useState,useEffect} from 'react';
import {requestAnalytics} from '../utils/usage';
import {screens} from '../utils/analytics';

function duration(s) {
  if(s<60) return s+' dtk';
  return (s>=3600 ? Math.floor(s/3600)+' jam ' : '')+Math.floor(s%3600/60)+' mnt';
}

export default function ClassAnalytics({classId,uid}) {
  const [days,setDays]=useState(7);
  const [report,setReport]=useState(null);
  const [error,setError]=useState('');
  const [sort,setSort]=useState('seconds');
  const [refresh,setRefresh]=useState(0);
  useEffect(()=>{
    let active=true;
    setError('');
    setReport(null);
    requestAnalytics({action:'report',classId,days},uid)
      .then(data=>{if(active)setReport(data);})
      .catch(e=>{if(active)setError(e.message);});
    return ()=>{active=false;};
  },[classId,uid,days,refresh]);
  const users=[...(report?.users || [])].sort((a,b)=>b[sort]-a[sort]);
  const sum=k=>users.reduce((n,u)=>n+u[k],0);
  return <div className="space-y-4 text-slate-900">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="text-2xl font-bold">Analitik kelas</h2>
      <select className="rounded-xl p-3 bg-white" aria-label="Periode" value={days} onChange={e=>setDays(Number(e.target.value))}>
        <option value="1">Hari ini</option><option value="7">7 hari terakhir</option><option value="30">30 hari terakhir</option>
      </select>
    </div>
    <p className="text-sm">Hanya anggota yang memilih berbagi. Periode mengikuti WIB. Waktu aktif adalah perkiraan saat tab fokus dan tidak menganggur lebih dari satu menit.</p>
    {error ? <div role="alert">{error} <button className="underline" onClick={()=>setRefresh(n=>n+1)}>Coba lagi</button></div> :
      !report ? <p>Memuat analitik…</p> : !users.length ? <p>Belum ada aktivitas yang dibagikan pada periode ini.</p> : <>
        <div className="grid gap-3 sm:grid-cols-3">
          {[['Anggota aktif',users.length,'bg-[#a6c5f1]'],['Kunjungan',sum('visits'),'bg-[#f3d09d]'],['Total waktu aktif',duration(sum('seconds')),'bg-[#cea9eb]']].map(([label,value,color])=>
            <div key={label} className={color+' rounded-3xl p-5 text-sm'}>{label}<strong className="block mt-3 text-2xl">{value}</strong></div>)}
        </div>
        <section className="bg-white rounded-3xl p-4">
          <div className="flex flex-wrap justify-between gap-2 items-center"><h3 className="font-bold">Aktivitas anggota</h3>
            <select aria-label="Urutkan" className="p-2 rounded-xl bg-slate-100" value={sort} onChange={e=>setSort(e.target.value)}>
              <option value="seconds">Waktu terlama</option><option value="visits">Paling sering</option><option value="last">Terakhir aktif</option>
            </select></div>
          {users.map((u,i)=><div key={i} className="flex flex-wrap justify-between gap-2 py-4 border-b text-sm">
            <div className="break-all">{u.name}<p className="text-xs text-slate-600">Terakhir aktif {new Date(u.last).toLocaleString('id-ID',{timeZone:'Asia/Jakarta',dateStyle:'medium',timeStyle:'short'})} WIB</p></div>
            <span>{u.visits} kunjungan · {duration(u.seconds)}</span>
          </div>)}
          <p className="text-xs mt-3">Kunjungan baru dihitung saat hari berganti atau setelah jeda 30 menit.</p>
        </section>
        <section className="bg-white rounded-3xl p-5"><h3 className="font-bold">Waktu per fitur</h3>
          {Object.entries(report.features).sort((a,b)=>b[1]-a[1]).map(([key,value])=><div key={key} className="mt-3 text-sm">
            <div className="flex justify-between">{screens[key]}<span>{duration(value)}</span></div>
            <progress className="w-full h-2 accent-indigo-500" aria-label={screens[key]} value={value} max={sum('seconds')}/>
          </div>)}
        </section>
      </>}
  </div>;
}
