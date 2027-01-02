import ClassySelect from './ClassySelect';
import './analytics.css';
import { Trophy, ChartColumn, Grid3X3, History } from 'lucide-react';
import React,{useState,useEffect} from 'react';
import {requestAnalytics} from '../utils/usage';
import {screens} from '../utils/analytics';

function duration(s) {
  if(s<60) return s+' dtk';
  return (s>=3600 ? Math.floor(s/3600)+' jam ' : '')+Math.floor(s%3600/60)+' mnt';
}

export default function ClassAnalytics({classId,uid,load=requestAnalytics}) {
  const [days,setDays]=useState(7);
  const [report,setReport]=useState(null);
  const [error,setError]=useState('');
  const [sort,setSort]=useState('seconds');
  const [refresh,setRefresh]=useState(0);
  useEffect(()=>{
    let active=true;
    setError('');
    setReport(null);
    load({action:'report',classId,days},uid)
      .then(data=>{if(active)setReport(data);})
      .catch(e=>{if(active)setError(e.message);});
    return ()=>{active=false;};
  },[classId,uid,days,refresh,load]);
  // A new class can open this report before its first activity sample is stored.
  useEffect(()=>{
    if (!report || report.users.length) return;
    function reload({detail}) {
      if (detail?.classId!==classId || detail.uid!==uid) return;
      if (detail.error) setError(detail.error);
      else setRefresh(n=>n+1);
    }
    window.addEventListener('classy:usage-result',reload);
    return ()=>window.removeEventListener('classy:usage-result',reload);
  },[classId,uid,report]);
  const users=[...(report?.users || [])].sort((a,b)=>b[sort]-a[sort]);
  const sum=k=>users.reduce((n,u)=>n+u[k],0);
  return <div className="space-y-4 text-slate-900">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="text-2xl font-bold">Analitik kelas</h2>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" disabled={!error && !report} onClick={()=>setRefresh(n=>n+1)}
          className="rounded-xl bg-white px-4 py-3 text-sm font-semibold cursor-pointer disabled:opacity-50">
          {error ? 'Coba lagi' : 'Muat ulang'}
        </button>
        <ClassySelect className="rounded-xl p-3 bg-white" aria-label="Periode" value={days} onChange={e=>setDays(Number(e.target.value))}>
          <option value="1">Hari ini</option><option value="7">7 hari terakhir</option><option value="30">30 hari terakhir</option>
        </ClassySelect>
      </div>
    </div>
    <p className="text-sm">Laporan mencakup anggota dengan aktivitas yang tercatat. Periode mengikuti WIB. Waktu aktif adalah perkiraan saat tab fokus dan tidak menganggur lebih dari satu menit.</p>
    {error ? <div role="alert">{error}</div> :
      !report ? <p>Memuat analitik…</p> : !users.length ? <p>Belum ada aktivitas yang tercatat pada periode ini. Biarkan tab ini terbuka selama beberapa detik, lalu pilih Muat ulang.</p> : <>
        <div className="grid gap-3 sm:grid-cols-3">
          {[['Anggota aktif',users.length,'bg-[var(--cl-blue)]'],['Kunjungan',sum('visits'),'bg-[var(--cl-gold)]'],['Total waktu aktif',duration(sum('seconds')),'bg-[var(--cl-lilac)]']].map(([label,value,color])=>
            <div key={label} className={color+' rounded-3xl p-5 text-sm'}>{label}<strong className="block mt-3 text-2xl">{value}</strong></div>)}
        </div>
        <UsageCharts key={days} report={report}/>
        <section className="bg-white rounded-3xl p-4">
          <div className="flex flex-wrap justify-between gap-2 items-center"><h3 className="font-bold">Aktivitas anggota</h3>
            <ClassySelect aria-label="Urutkan" className="p-2 rounded-xl bg-slate-100" value={sort} onChange={e=>setSort(e.target.value)}>
              <option value="seconds">Waktu terlama</option><option value="visits">Paling sering</option><option value="last">Terakhir aktif</option>
            </ClassySelect></div>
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

const weekdays=['Sen','Sel','Rab','Kam','Jum','Sab','Min'];
const colors=['#f0edf6','#e0d4fb','#c1a5f5','#9870df','#6645ae'];
const labelDay=day=>new Date(day+'T00:00Z').toLocaleDateString('id-ID',{day:'numeric',month:'short',timeZone:'UTC'});
const hourText=n=>String(n).padStart(2,'0')+'.00';

function UsageCharts({report}) {
  const [selected,setSelected]=useState(null);
  const [limit,setLimit]=useState(5);
  const [focus,setFocus]=useState(null);
  const daily=report.daily || [];
  const heat=weekdays.map(()=>Array(24).fill(0));
  const log=[];
  let missing=0;
  for (const date of daily) {
    const dow=(new Date(date.day).getUTCDay()+6)%7;
    missing+=date.seconds;
    for (const [key,h] of Object.entries(date.hours)) {
      heat[dow][key]+=h.seconds;
      missing-=h.seconds;
      log.push({...h,day:date.day,hour:Number(key)});
    }
  }
  log.reverse();
  const peak=Math.max(0,...heat.flat());
  const max=Math.max(1,...daily.map(d=>d.seconds));
  const point=daily[selected] || daily.find(d=>d.seconds===max) || daily[0];
  const top=[...report.users].sort((a,b)=>b.seconds-a.seconds).slice(0,3);
  const chosen=focus || (peak && [Math.floor(heat.flat().indexOf(peak)/24),heat.flat().indexOf(peak)%24]);
  return <div className="usage-charts">
    <section>
      <h3><ChartColumn/>Aktivitas harian</h3>
      {point && <p aria-live="polite">{labelDay(point.day)} · {duration(point.seconds)} aktif</p>}
      <div className="daily-bars">
        {daily.map((d,i)=><button key={d.day} type="button" aria-label={labelDay(d.day)+' '+duration(d.seconds)}
          aria-pressed={point===d} onClick={()=>setSelected(i)} onMouseEnter={()=>setSelected(i)}>
          <span style={{height:(d.seconds/max*100)+'%'}}/>
          {(daily.length<=7 || i%5===0) && <small>{daily.length===1?labelDay(d.day):d.day.slice(-2)}</small>}
        </button>)}
      </div>
    </section>
    <section>
      <h3><Trophy/>Podium kelas</h3><p>Berdasarkan total waktu aktif</p>
      <div className="podium">{top.map((u,i)=><div key={i} style={{order:[2,1,3][i]}}>
        <b>{u.name.split(' ').map(w=>w[0]).slice(0,2).join('')}</b>
        <strong>{u.name}</strong><small>{duration(u.seconds)}</small><span>{i+1}</span>
      </div>)}</div>
    </section>
    <section className="wide">
      <h3><Grid3X3/>Jam ramai</h3>
      {peak ? <>
        <p aria-live="polite">{weekdays[chosen[0]]} · {hourText(chosen[1])}–{hourText(chosen[1]+1)} WIB · {duration(heat[chosen[0]][chosen[1]])} aktif</p>
        <div className="heat-scroll">
          <div className="heat"><span/>{heat[0].map((_,i)=><small key={i}>{i%3===0?hourText(i).slice(0,2):''}</small>)}</div>
          {heat.map((row,i)=><div key={i} className="heat"><small>{weekdays[i]}</small>
            {row.map((v,j)=><button key={j} aria-label={weekdays[i]+' '+hourText(j)+' '+duration(v)}
              aria-pressed={chosen[0]===i && chosen[1]===j}
              style={{background:colors[Math.ceil(v/peak*4)]}}
              onClick={()=>setFocus([i,j])} onMouseEnter={()=>setFocus([i,j])}/>)}
          </div>)}
        </div>
        <div className="legend">Sepi {colors.map(c=><span key={c} style={{background:c}}/>)} Ramai</div>
      </> : <p>Belum ada rincian per jam.</p>}
      {missing>0 && <p>Data lama tanpa jam hanya masuk total harian dan peringkat.</p>}
    </section>
    <section className="wide">
      <h3><History/>Log aktivitas kelas</h3><p>Ringkasan per jam, terbaru di atas · WIB</p>
      {log.slice(0,limit).map(h=><details key={h.day+h.hour}>
        <summary>{labelDay(h.day)} · {hourText(h.hour)} — {h.count} anggota · {duration(h.seconds)}</summary>
        <div className="feature-log">{Object.entries(h.features).sort((a,b)=>b[1]-a[1]).map(([k,v])=>
          <span key={k}>{screens[k]} · {duration(v)}</span>)}</div>
      </details>)}
      {!log.length && <p>Belum ada log.</p>}
      {log.length>limit && <button className="mt-3 underline" onClick={()=>setLimit(limit+10)}>Lihat lebih banyak</button>}
    </section>
  </div>;
}
