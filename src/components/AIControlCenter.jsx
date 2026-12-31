import React from 'react';
import { Sparkles, ShieldCheck, Power } from 'lucide-react';

const features = ['Google Drive Manager', 'Task Manager', 'Schedule Manager', 'Material Summaries', 'Exam Preparation', 'Daily Reports'];

export default function AIControlCenter() {
  return (
    <section className="space-y-4" aria-label="AI Control Center">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#151D2F]">
        <div className="flex items-center gap-3">
          <Sparkles className="text-indigo-600" size={24} />
          <div><h3 className="text-lg font-extrabold">AI Control Center</h3><p className="text-xs text-slate-500">Classy AI Office · Preview</p></div>
        </div>
        <p className="mt-3 text-sm text-slate-500">Konfigurasi awal belum terhubung ke database. Status di bawah adalah default rancangan, bukan status sistem live.</p>
      </div>
      <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#151D2F]">
        <div className="flex items-center justify-between gap-3"><div className="flex items-center gap-2"><Power size={18}/><strong>Master AI Switch</strong></div><span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-600">Default: OFF</span></div>
        <p className="mt-2 text-xs text-slate-500">Kontrol belum tersedia sampai API admin terautentikasi dan migrasi database siap.</p>
        <div className="mt-4 flex items-center gap-2 text-sm"><ShieldCheck size={18}/> Approval wajib · Provider rencana: Dots</div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {features.map(name => <div key={name} className="flex items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#151D2F]"><span className="text-sm font-semibold">{name}</span><span className="text-xs text-slate-500">Belum aktif</span></div>)}
      </div>
    </section>
  );
}
