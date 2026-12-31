import React, { useEffect, useState, useRef } from 'react';
import { Sparkles, ShieldCheck, Power } from 'lucide-react';
import { auth } from '../firebase.js';

const features = {drive:'Google Drive Manager',tasks:'Task Manager',schedule:'Schedule Manager',summaries:'Material Summaries',exam_prep:'Exam Preparation',reports:'Daily Reports'};

async function request(method, body) {
  const user = auth?.currentUser;
  if (!user) throw new Error('Sesi login tidak tersedia.');
  const token = await user.getIdToken();
  const response = await fetch('/api/ai-office-admin', {
    method, cache:'no-store',
    headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
    ...(body ? {body:JSON.stringify(body)} : {})
  });
  if (!response.ok) throw new Error(response.status === 403 ? 'Akses admin ditolak.' : 'Backend AI belum siap atau tidak dapat diakses.');
  return response.json();
}

export default function AIControlCenter() {
  const [saved,setSaved] = useState(null);
  const [draft,setDraft] = useState(null);
  const [busy,setBusy] = useState(true);
  const [error,setError] = useState('');
  const [notice,setNotice] = useState('');
  const lock = useRef(false);
  async function load() {
    if (lock.current) return;
    lock.current=true; setBusy(true); setError(''); setNotice('');
    try { const data=await request('GET'); setSaved(data); setDraft(data); }
    catch(e) { setSaved(null); setDraft(null); setError(e.message); }
    finally { lock.current=false; setBusy(false); }
  }
  useEffect(()=>{load();},[]);
  async function save(next) {
    if (lock.current || !next) return;
    if (next.enabled && !saved?.enabled && !window.confirm('Aktifkan gateway AI? Izin agent akan mengikuti konfigurasi yang disimpan.')) return;
    lock.current=true; setBusy(true); setError(''); setNotice('');
    try { const data=await request('PUT',next); setSaved(data); setDraft(data); setNotice('Pengaturan tersimpan.'); }
    catch(e) { setSaved(null); setDraft(null); setError(e.message+' Muat ulang untuk memastikan status server.'); }
    finally { lock.current=false; setBusy(false); }
  }
  return <section className="space-y-4" aria-label="AI Control Center">
    <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#151D2F]">
      <div className="flex items-center gap-3"><Sparkles className="text-indigo-600" size={24}/><div className="flex-1"><h3 className="text-lg font-extrabold">AI Control Center</h3><p className="text-xs text-slate-500">Classy AI Office</p></div><button type="button" disabled={busy} onClick={load} className="rounded-xl border px-3 py-2 text-xs disabled:opacity-50">Muat ulang</button></div>
      {error && <p role="alert" className="mt-3 text-sm text-rose-600">{error}</p>}
      {notice && <p role="status" className="mt-3 text-sm text-emerald-600">{notice}</p>}
      {busy && <p role="status" className="mt-3 text-sm text-slate-500">Memproses...</p>}
    </div>
    <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#151D2F]">
      <div className="flex items-center justify-between gap-3"><div className="flex items-center gap-2"><Power size={18}/><strong>Master AI Switch</strong></div><span className="text-xs font-bold">{saved ? (saved.enabled?'ON':'OFF'):'Status tidak diketahui'}</span></div>
      <button type="button" disabled={busy || !saved} onClick={()=>save({...saved,enabled:!saved.enabled})} className="mt-3 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">{saved?.enabled?'Nonaktifkan AI':'Aktifkan AI'}</button>
      <p className="mt-2 text-xs text-slate-500">Master switch langsung menyimpan ke server. Tidak menghentikan pekerjaan Dots di luar Classy.</p>
      <div className="mt-4 flex items-center gap-2 text-sm"><ShieldCheck size={18}/> Approval wajib · Provider rencana: Dots (belum terhubung)</div>
    </div>
    <div className="grid gap-3 sm:grid-cols-2">{Object.entries(features).map(([key,name])=><label key={key} className="flex items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#151D2F]"><span className="text-sm font-semibold">{name}</span><input type="checkbox" disabled={busy || !draft} checked={draft?.permissions?.[key]===true} onChange={e=>{const checked=e.target.checked;setDraft(old=>({...old,permissions:{...old.permissions,[key]:checked}}));}}/></label>)}</div>
    <button type="button" disabled={busy || !draft || JSON.stringify(saved)===JSON.stringify(draft)} onClick={()=>save(draft)} className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">Simpan izin agent</button>
    <p className="text-xs text-slate-500">Izin tersimpan sebagai konfigurasi; endpoint pekerjaan agent belum tersedia.</p>
  </section>;
}
