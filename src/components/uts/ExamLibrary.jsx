import React,{useState} from 'react';
import {BookOpen,ExternalLink,Check,ArrowRight} from 'lucide-react';
import {materialUrl} from '../../utils/examStudy';
import {folderOf} from '../../utils/materialLibrary';

export default function ExamLibrary({files,loading,quizzes,materials,storagePrefix,open}) {
  const key=storagePrefix+'_read';
  const [read,setRead]=useState(()=>{
    try { return new Set(JSON.parse(localStorage.getItem(key) || '[]')); }
    catch { return new Set(); }
  });
  function toggle(id) {
    const next=new Set(read);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setRead(next);
    try {localStorage.setItem(key,JSON.stringify([...next]));} catch {}
  }
  const courses=[...new Set([...files,...materials,...quizzes].map(f=>f.course).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'id'));
  const completed=files.filter(f=>read.has(f.id)).length;
  return <section className="space-y-3">
    <header className="rounded-3xl bg-[#fffdf9] p-5">
      <h2 className="text-lg font-bold">Materi semester ini</h2>
      <p className="text-sm text-slate-600">{loading?'Memuat berkas…':completed+' dari '+files.length+' materi sudah dipelajari'} · Progres di perangkat ini</p>
      {files.length>0 && <progress className="w-full accent-indigo-600" max={files.length} value={completed} aria-label="Progres materi"/>}
      {!loading && !courses.length && <p className="mt-2 text-sm">Belum ada bahan belajar. Berkas dari kategori Materi akan muncul di sini.</p>}
    </header>
    {courses.map(course=>{
      const rows=files.filter(f=>f.course===course);
      const count=quizzes.filter(q=>q.course===course).length;
      return <article key={course} className="rounded-3xl bg-[#fffdf9] p-4 sm:p-5 space-y-3">
        <h3 className="font-bold break-words">{course}</h3>
        {rows.map(f=>{
          const url=materialUrl(f);
          return <div key={f.id} className="flex items-center gap-3 rounded-2xl bg-[#f3f0ef] p-3 text-sm">
            <button aria-pressed={read.has(f.id)} aria-label={'Tandai sudah dipelajari '+f.name}
              onClick={()=>toggle(f.id)} className={'grid place-items-center shrink-0 rounded-xl w-10 h-10 '+(read.has(f.id)?'bg-[#bce7cf]':'bg-white')}>
              {read.has(f.id)?<Check size={18}/>:<BookOpen size={18}/>}
            </button>
            <div className="min-w-0 flex-1 break-words">
              {url?<a href={url} target="_blank" rel="noopener noreferrer" className="font-semibold underline underline-offset-2">{f.name} <ExternalLink className="inline" size={14}/></a>:<span>{f.name} · Buka di menu Materi</span>}
              <p className="text-xs text-slate-600">{folderOf(f)}</p>
            </div>
          </div>
        })}
        <div className="flex flex-wrap gap-2">
          {materials.some(m=>m.course===course) && <button className="rounded-full bg-[#f3d09d] px-4 py-2 text-sm" onClick={()=>open('materials',course)}>Kisi-kisi</button>}
          {count>0 && <button className="rounded-full bg-[#a9c8f4] px-4 py-2 text-sm flex items-center gap-2" onClick={()=>open('quiz',course)}>Latihan {count} soal <ArrowRight size={15}/></button>}
        </div>
      </article>;
    })}
  </section>;
}
