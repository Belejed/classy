import ClassySelect from './ClassySelect';
import React, { useEffect, useState } from 'react';
import { Sparkles, ShieldCheck, RefreshCw, Check } from 'lucide-react';
import { auth } from '../firebase';
import { features, providers, validSettings } from '../utils/aiOffice';

const panel = 'rounded-3xl border border-slate-200 bg-white p-4 sm:p-5 dark:bg-slate-900 dark:border-slate-700';
const input = 'w-full rounded-xl border border-slate-300 bg-transparent p-3 mt-2 text-base dark:bg-slate-800';
const format = n => Number(n).toLocaleString('id-ID');
const initial = {enabled:false,provider:'dots',permissions:{},monthly_requests:0,monthly_idr:0};
const offline = 'Pengaturan belum terhubung. Periksa koneksi server ke Firestore, lalu coba lagi.';

async function request(settings, signal) {
  const token = await auth.currentUser?.getIdToken();
  if (!token) throw Error('Silakan masuk kembali.');
  const res = await fetch('/api/ai-office-admin',{signal,method:settings?'PUT':'GET',
    headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(settings)});
  if (res.status===409) throw Error('Pengaturan sudah berubah. Muat ulang sebelum mengedit lagi.');
  if (res.status===403) throw Error('Gunakan email Superadmin yang sudah terverifikasi.');
  if (res.status===401) throw Error('Sesi berakhir. Silakan masuk kembali.');
  if (!res.ok || !res.headers.get('content-type')?.includes('application/json')) throw Error(offline);
  return res.json();
}

export default function AIControlCenter() {
  const [data,setData] = useState(null);
  const [draft,setDraft] = useState(initial);
  const [busy,setBusy] = useState(true);
  const [message,setMessage] = useState('');
  const [revision,reload] = useState(0);
  const dirty = data && JSON.stringify(data.settings)!==JSON.stringify(draft);
  useEffect(()=>{
    const controller = new AbortController();
    setBusy(true);
    request(undefined,controller.signal).then(result=>{
      if (controller.signal.aborted) return;
      setData(result);
      setDraft(result.settings);
    }).catch(err=>{
      if (!controller.signal.aborted) { setData(null); setDraft(initial); setMessage(err.message); }
    }).finally(()=>{if (!controller.signal.aborted) setBusy(false);});
    return ()=>controller.abort();
  },[revision]);
  function edit(patch) {
    setMessage('');
    setDraft(prev=>({...prev,...patch}));
  }
  async function save() {
    setBusy(true);
    try {
      await request(draft);
      setMessage('Pengaturan tersimpan.');
      reload(n=>n+1);
    } catch (err) { setMessage(err.message); setBusy(false); }
  }
  return <section className="space-y-4 text-sm text-slate-900 dark:text-slate-100" aria-label="AI Office">
    <header className="flex items-center gap-3">
      <span className="rounded-2xl bg-violet-200 p-3 text-violet-950"><Sparkles/></span>
      <div className="flex-1"><h3 className="text-xl font-bold">AI Office</h3>
        <p className="text-xs">{data ? (data.settings.enabled?'Izin AI aktif':'Izin AI nonaktif') : busy?'Memuat pengaturan…':'Status belum tersedia'}</p>
      </div>
      <button type="button" aria-label="Muat ulang pengaturan" disabled={busy} className="rounded-full border p-3"
        onClick={()=>{if (!dirty || window.confirm('Buang perubahan yang belum disimpan?')) {setMessage('');reload(n=>n+1);}}}><RefreshCw size={16} className={busy?'animate-spin':''}/></button>
    </header>
    {message && !data && <p role="status" className="rounded-xl bg-amber-100 p-3 text-amber-950">{message} Gunakan tombol muat ulang di atas untuk mencoba lagi.</p>}
    <p className="text-xs leading-relaxed">{data && <strong>{data.taskProviderReady?'Konfigurasi server tersedia. ':'Konfigurasi server belum lengkap. '}</strong>}Untuk draf tugas, pilih OpenAI dan aktifkan Kelola tugas. Server memerlukan kunci OpenAI dan anggaran per permintaan. Pengolahan di perangkat bisa dipakai tanpa biaya API.</p>
    <p className="text-xs leading-relaxed">Biaya merupakan estimasi anggaran yang dicadangkan per percobaan, termasuk jika koneksi terputus.</p>
    <div className="grid gap-3 sm:grid-cols-2">
      {['monthly_requests','monthly_idr'].map((key,i)=>{
        const used = i ? data?.usage.cost_idr : data?.usage.requests;
        const limit = data?.settings[key];
        return <div key={key} className={'rounded-3xl p-5 text-slate-950 '+(i?'bg-orange-100':'bg-indigo-100')}>
          <p>{i?'Biaya':'Permintaan'} bulan ini · WIB</p>
          <strong className="my-2 block break-words text-2xl tabular-nums">{data?(i?'Rp ':'')+format(used):'—'}</strong>
          <div className="mb-2 h-1.5 overflow-hidden rounded-full bg-white/70"><div className="h-full bg-slate-800" style={{width:(limit?Math.min(100,100*used/limit):0)+'%'}}/></div>
          <small>{data?'Batas '+(i?'Rp ':'')+format(limit):'Data belum tersedia'}</small>
        </div>;
      })}
    </div>
    <fieldset disabled={busy || !data} className={panel+' min-w-0 space-y-4'}>
      <label className="flex items-center justify-between gap-2 font-bold">Izinkan akses AI
        <input type="checkbox" role="switch" checked={draft.enabled} onChange={e=>edit({enabled:e.target.checked})} className="h-6 w-11 cursor-pointer appearance-none rounded-full bg-slate-300 p-1 before:block before:h-4 before:w-4 before:rounded-full before:bg-white checked:bg-indigo-600 checked:before:translate-x-5"/>
      </label>
      <div className="grid gap-3 sm:grid-cols-3">
        <label>Penyedia<ClassySelect className={input} value={draft.provider} onChange={e=>edit({provider:e.target.value})}>
          {Object.entries(providers).map(([key,title])=><option key={key} value={key}>{title}</option>)}</ClassySelect></label>
        {['monthly_requests','monthly_idr'].map((key,i)=><label key={key}>{i?'Anggaran (Rp)':'Batas permintaan'}
          <input className={input} type="number" min="0" max={i?1000000000:1000000} inputMode="numeric" value={draft[key]} onChange={e=>edit({[key]:e.target.value===''?'':Number(e.target.value)})}/></label>)}
      </div>
      <h4 className="font-bold">Izin fitur</h4>
      <div className="grid gap-2 sm:grid-cols-2">{Object.entries(features).map(([key,name])=>
        <label key={key} className="flex items-center gap-3 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
          <input type="checkbox" className="h-5 w-5 accent-indigo-600" checked={!!draft.permissions[key]} onChange={e=>edit({permissions:{...draft.permissions,[key]:e.target.checked}})}/>{name}
        </label>)}</div>
      <p className="flex items-center gap-2 text-xs"><ShieldCheck className="shrink-0" size={18}/>Perubahan data kelas selalu memerlukan persetujuan.</p>
      {data && !validSettings(draft) && <p role="alert">Isi batas dengan bilangan bulat sesuai rentang. Untuk mengaktifkan AI, kedua batas harus lebih dari nol dan minimal satu fitur dipilih.</p>}
      <button type="button" onClick={save} disabled={!dirty || !validSettings(draft)} className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 font-bold text-white disabled:opacity-50"><Check size={16}/>Simpan pengaturan</button>
    </fieldset>
    {message && data && <p role="status" className="rounded-xl bg-amber-100 p-3 text-amber-950">{message}</p>}
    <div className={panel}><h4 className="mb-3 font-bold">Aktivitas terbaru</h4>
      {!data ? 'Riwayat belum tersedia.' : !data.events.length ? 'Belum ada aktivitas.' : data.events.map(row=>
        <div key={row.id} className="border-t py-3">
          <strong>{row.kind==='settings'?'Pengaturan diubah':(features[row.feature] || 'Permintaan AI')+' · Rp '+format(row.cost_idr)}</strong>
          <p className="break-words text-xs">{row.actor} · {providers[row.provider] || row.provider} · {new Date(row.created_at).toLocaleString('id-ID',{timeZone:'Asia/Jakarta'})} WIB</p>
        </div>)}
    </div>
  </section>;
}
