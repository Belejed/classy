import React,{useState} from 'react';
import {BookOpen,ExternalLink,Check,ArrowRight} from 'lucide-react';
import {materialUrl,quizProgress} from '../../utils/examStudy';
import {folderOf} from '../../utils/materialLibrary';

export default function ExamLibrary({files,loading,quizzes,materials,storagePrefix,open}) {
  const key=storagePrefix+'_read';
  const [query,setQuery]=useState('');
  const [unread,setUnread]=useState(false);
  const [warning,setWarning]=useState(false);
  const [read,setRead]=useState(()=>{
    try { return new Set(JSON.parse(localStorage.getItem(key) || '[]')); }
    catch { return new Set(); }
  });
  function toggle(id) {
    const next=new Set(read);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setRead(next);
    try {localStorage.setItem(key,JSON.stringify([...next]));} catch {setWarning(true);}
  }
  const courses=[...new Set([...files,...materials,...quizzes].map(f=>f.course).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'id'));
  const completed=files.filter(f=>read.has(f.id)).length;
  const search=query.trim().toLowerCase();
  const visible=files.filter(f=>(!unread || !read.has(f.id)) &&
    [f.course,f.name,folderOf(f)].some(text=>String(text).toLowerCase().includes(search)));
  const shown=courses.filter(course=>visible.some(f=>f.course===course) || (!unread && course.toLowerCase().includes(search)));
  return <section className="space-y-3">
    <header className="rounded-3xl bg-[#fffdf9] p-5">
      <h2 className="text-lg font-bold">Materi semester ini</h2>
      <p className="text-sm text-slate-600">{loading?'Memuat berkas…':completed+' dari '+files.length+' materi sudah dipelajari'} · Progres di perangkat ini</p>
      {files.length>0 && <progress className="w-full accent-indigo-600" max={files.length} value={completed} aria-label="Progres materi"/>}
      {warning && <p role="alert">Progres hanya tersimpan selama halaman ini terbuka.</p>}
      {courses.length>0 && <div className="flex flex-wrap gap-2 mt-3">
        <input type="search" aria-label="Cari bahan belajar" value={query} onChange={e=>setQuery(e.target.value)}
          placeholder="Cari materi atau mata kuliah" className="flex-1 min-w-[180px] rounded-xl border border-stone-200 p-3 text-sm"/>
        <button aria-pressed={unread} onClick={()=>setUnread(!unread)}
          className={'rounded-xl px-3 py-2 text-sm font-semibold '+(unread?'bg-[#a9c8f4]':'bg-[#f3f0ef]')}>Belum dipelajari ({files.length-completed})</button>
      </div>}
      {courses.length>0 && !shown.length && <p className="mt-3 text-sm">{unread && !search?'Semua materi sudah dipelajari.':'Tidak ada bahan yang cocok.'}</p>}
      {!loading && !courses.length && <p className="mt-2 text-sm">Belum ada bahan belajar. Berkas dari kategori Materi akan muncul di sini.</p>}
    </header>
    {shown.map(course=>{
      const rows=visible.filter(f=>f.course===course);
      const questions=quizzes.filter(q=>q.course===course);
      const count=questions.length;
      const progress=quizProgress(storagePrefix,course,questions);
      const total=files.filter(f=>f.course===course);
      const done=total.filter(f=>read.has(f.id)).length;
      return <article key={course} className="rounded-3xl bg-[#fffdf9] p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-bold break-words">{course}</h3>
          {total.length>0 && <span className="text-xs text-slate-600">{done}/{total.length} materi</span>}
        </div>
        {progress.score!=null && <p className="text-sm text-slate-700">Kuis terakhir {progress.score}% · Terbaik {progress.best}%</p>}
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
          {count>0 && <button className="rounded-full bg-[#a9c8f4] px-4 py-2 text-sm flex items-center gap-2" onClick={()=>open('quiz',course)}>{progress.session ? 'Lanjutkan kuis' : 'Latihan '+count+' soal'} <ArrowRight size={15}/></button>}
        </div>
      </article>;
    })}
  </section>;
}
