import ClassySelect from './ClassySelect';
import React,{useState} from 'react';
import {X,ChevronRight,Trash2} from 'lucide-react';
import ModalPortal from './ModalPortal';
import {DirectorySearch} from './ClassDirectory';
import {samePerson,participants,groupTask} from '../utils/submissionReview';

export default function SubmissionReview({item,tasks,students,save,close,canDelete}) {
  const {sub,task}=item;
  const [target,setTarget]=useState(task.id);
  const [group,setGroup]=useState(item.group ?? groupTask(task));
  const [name,setName]=useState(sub?.groupName || '');
  const [label,setLabel]=useState(sub ? sub.fileName || sub.files?.[0]?.name || '' : 'Tugas fisik');
  const [members,setMembers]=useState(item.members || []);
  const [query,setQuery]=useState('');
  const [guest,setGuest]=useState('');
  const [nim,setNim]=useState('');
  const [step,setStep]=useState('edit');
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const selected=tasks.find(t=>t.id===target);
  const used=(selected?.submissions || []).filter(s=>!(sub && task.id===target && (sub.id?s.id===sub.id:s.userId===sub.userId && s.submittedAt===sub.submittedAt))).flatMap(participants);
  const taken=p=>used.some(m=>samePerson(p,m));
  const chosen=p=>members.some(m=>samePerson(p,m));
  const locked=p=>sub && samePerson(p,{...sub,id:undefined});
  const filtered=students.filter(p=>[p.userName,p.studentId,p.userEmail].join(' ').toLowerCase().includes(query.toLowerCase().trim()));
  const conflict=members.filter(taken);
  const removed=(item.members || []).filter(p=>!chosen(p));
  const added=members.filter(p=>!(item.members || []).some(m=>samePerson(p,m)));
  const remove=step==='remove';
  const allowed=selected && members.length && !conflict.length && !guest.trim() && !nim.trim();
  function toggle(p) {
    if (locked(p)) return;
    setMembers(chosen(p)?members.filter(m=>!samePerson(m,p)):[...members,p]);
  }
  function addGuest(){
    const entry={userId:'manual_'+crypto.randomUUID(),userName:guest.trim(),studentId:nim.trim(),userEmail:''};
    if(!entry.userName || chosen(entry) || taken(entry)) return setError('Periksa nama dan NIM. Anggota tidak boleh kosong atau ganda.');
    setMembers([...members,entry]);setGuest('');setNim('');setError('');
  }
  async function confirm(){
    if(busy || (!remove && !allowed)) return;
    setBusy(true);
    try {
      const now=new Date().toISOString();
      const entries=remove?[]:(sub || group?[members]:members.map(p=>[p])).map(list=>{
        const details={isGroup:group,groupName:group?name.trim():'',fileName:label.trim() || sub?.fileName || 'Tugas fisik',
          groupMembers:!group && list.length===1?[]:list.map((p,i)=>({...p,name:p.userName,nim:p.studentId,isSubmitter:sub?Boolean(locked(p)):i===0}))};
        return sub ? details : {...details,...list[0],id:'sub_'+crypto.randomUUID(),submittedAt:now,
          fileUrl:'',files:[],fileSize:'Fisik / Offline',isManualKomti:true};
      });
      await save({taskId:sub?task.id:target,targetId:remove?task.id:target,original:sub,entries,remove,
        summary:[(remove?item.members:members).map(p=>p.userName).join(', '),
          !remove && removed.length && 'Dilepas dari catatan: '+removed.map(p=>p.userName).join(', '),
          !remove && sub && label.trim() && sub.fileName!==label.trim() && 'Nama tampilan: '+label.trim()
        ].filter(Boolean).join(' · ')});
      close();
    } catch(err){setError(err.message || 'Gagal menyimpan. Coba lagi.');setBusy(false);}
  }
  return <ModalPortal maxWidth="max-w-xl" onClose={()=>!busy && close()}>
    <div className="ops-sheet">
      <header><div><small>{sub?.userName || 'Pengumpulan tanpa berkas'}</small>
        <h2>{remove?'Hapus catatan ini?':step==='review'?'Periksa perubahan':sub?'Rapikan pengumpulan':'Catat manual'}</h2></div>
        <button aria-label="Tutup" disabled={busy} onClick={close}><X size={18}/></button>
      </header>
      <section key={step}>
        {remove ? <><strong>{task.title} · {sub.userName}</strong><p>Catatan ini akan dihapus untuk seluruh anggota yang tercantum. Berkas asli di Drive tetap ada.</p>
          <p>{item.members.map(p=>p.userName).join(', ')}</p></> : step==='edit'? <>
          {sub && <small>{task.title} · {task.course}</small>}
          <details open={!sub || !item.reason}>
            <summary>{sub?'Tugas tujuan dan nama berkas':'Tugas dan catatan'}</summary>
          <label>Tugas tujuan<ClassySelect value={target} onChange={e=>{
            setTarget(e.target.value);
            if(!sub){setGroup(groupTask(tasks.find(t=>t.id===e.target.value)));setMembers([]);setName('');}
          }}>{tasks.map(t=><option key={t.id} value={t.id}>{t.title} · {t.course || t.subject || 'Umum'}</option>)}</ClassySelect></label>
          <label>{sub?'Nama tampilan di Classy':'Catatan'}<input value={label} onChange={e=>setLabel(e.target.value)}/></label>
          </details>
          <div className="ops-buttons">{['Individu','Kelompok'].map((text,i)=><button key={text} aria-pressed={group===Boolean(i)} onClick={()=>setGroup(Boolean(i))}>{text}</button>)}</div>
          {group && <label>Nama kelompok (opsional)<input value={name} onChange={e=>setName(e.target.value)} placeholder="Nama kelompok"/></label>}
          <div className="ops-line"><strong>Terpilih · {members.length}</strong>
            <button onClick={()=>setMembers(members.filter(locked))}>Reset pilihan</button></div>
          <div className="ops-selected">{members.map((p,i)=><button key={i} disabled={Boolean(locked(p))} onClick={()=>toggle(p)}>
            {p.userName}{locked(p)?' · Pengirim':<X size={13}/>}</button>)}</div>
          <DirectorySearch value={query} onChange={setQuery} label="Cari nama atau NIM"/>
          <div className="ops-line"><small>{filtered.length} anggota kelas</small>
            <button onClick={()=>setMembers([...members,...filtered.filter(p=>!chosen(p)&&!taken(p))])}>Pilih semua yang belum</button></div>
          <div className="ops-people">{filtered.map(p=><label key={p.userId}>
            <input type="checkbox" checked={chosen(p)} disabled={Boolean(locked(p) || (taken(p)&&!chosen(p)))} onChange={()=>toggle(p)}/>
            <span>{p.userName}<small>{p.studentId}</small></span>{taken(p)&&<small>Sudah tercatat</small>}
          </label>)}</div>
          {sub && <details><summary>Tambah anggota di luar daftar</summary>
            <input placeholder="Nama lengkap" aria-label="Nama lengkap" value={guest} onChange={e=>setGuest(e.target.value)}/>
            <input placeholder="NIM" aria-label="NIM" value={nim} onChange={e=>setNim(e.target.value)}/>
            <button onClick={addGuest}>Tambahkan anggota</button></details>}
          {(guest.trim() || nim.trim()) && <small>Tambahkan anggota atau kosongkan nama dan NIM sebelum melanjutkan.</small>}
          {sub && canDelete && <button className="ops-danger" onClick={()=>{setError('');setStep('remove');}}><Trash2 size={15}/>Hapus catatan pengumpulan</button>}
        </> : <>
          <div className="ops-summary"><small>{sub && target!==task.id?'Pindah dari '+task.title:'Tugas'}</small><h3>{selected?.title}</h3>
            <p>{selected?.course} · {group?name.trim() || 'Kelompok':'Individu'}</p></div>
          <p>{sub?.fileName && sub.fileName!==label.trim()?sub.fileName+' → ':''}{label.trim() || sub?.fileName || 'Tugas fisik'}</p>
          <strong>{members.length} mahasiswa akan tercatat sudah mengumpulkan</strong>
          <p>{members.map(p=>p.userName).join(', ')}</p>
          {sub && added.length>0 && <p>Ditambahkan · {added.map(p=>p.userName).join(', ')}</p>}
          {removed.length>0 && <p role="alert">Dilepas dari pengumpulan · {removed.map(p=>p.userName).join(', ')}</p>}
          {sub && <small>Perubahan hanya berlaku di Classy. Lokasi dan nama berkas di Drive tetap sama.</small>}
          {!sub && <small>{group?'Satu catatan kelompok akan dibuat.':'Setiap mahasiswa mendapat satu catatan terpisah.'}</small>}
        </>}
        {!remove && conflict.length>0 && <p role="alert">{conflict.map(p=>p.userName).join(', ')} sudah tercatat di tugas tujuan.</p>}
        {error && <p role="alert">{error}</p>}
      </section>
      <footer><button disabled={busy} onClick={()=>{setError('');if(step==='edit') close();else setStep('edit');}}>{step==='edit'?'Batal':'Kembali'}</button>
        <button disabled={busy || (!remove && !allowed)} className={remove?'ops-danger':'cd-primary'} onClick={()=>{setError('');if(step==='edit') setStep('review');else confirm();}}>
          {busy?'Menyimpan…':remove?'Hapus catatan':step==='edit'?'Tinjau':'Simpan'}<ChevronRight size={16}/></button></footer>
    </div>
  </ModalPortal>;
}
