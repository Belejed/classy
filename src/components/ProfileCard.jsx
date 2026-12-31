import { consentKey } from '../utils/usage';
import React, {useEffect, useState} from 'react';
import {doc, getDocFromServer, setDoc, deleteDoc} from 'firebase/firestore';
import {ChartNoAxesColumn, LockKeyhole, Settings, Users, X, Eye, Pencil} from 'lucide-react';
import {db} from '../firebase';
import {getRoleDisplayName} from '../utils/permissions';
import {avatars, skies, profileFields, progressFor} from '../utils/profile';
import ModalPortal from './ModalPortal';
import './profile.css';

async function compress(file, cover) {
  if (!['image/png','image/jpeg','image/webp'].includes(file.type) || file.size > 8000000)
    throw Error('Pilih JPG, PNG atau WebP hingga 8 MB.');
  const image = await createImageBitmap(file);
  const canvas = document.createElement('canvas');
  canvas.width = cover ? 960 : 256;
  canvas.height = cover ? 240 : 256;
  const scale = Math.max(canvas.width/image.width,canvas.height/image.height);
  const w = image.width*scale, h = image.height*scale;
  canvas.getContext('2d').drawImage(image,(canvas.width-w)/2,(canvas.height-h)/2,w,h);
  image.close();
  const data = canvas.toDataURL('image/jpeg',0.78);
  if (data.length > 220000) throw Error('Gambar terlalu besar. Coba gambar lain.');
  return data;
}

function Progress({tasks,user}) {
  const {submitted,timed,punctual,missed}=progressFor(tasks,user);
  return <section><h3><ChartNoAxesColumn size={18}/>Progres kelas <small><LockKeyhole size={12}/>Hanya saya</small></h3>
    <div className="pc-stats">
      <div>Dikumpulkan<strong>{submitted}/{tasks.length}</strong>tugas</div>
      <div>Tepat waktu<strong>{timed ? Math.round(100*punctual/timed)+'%' : '—'}</strong>{timed ? punctual+' dari '+timed : 'Belum ada data'}</div>
      <div>Terlewat<strong>{missed}</strong>tugas</div>
    </div></section>;
}

const storage = {
  async load(id,uid) {
    const snap = await getDocFromServer(doc(db,'workspaces',id,'profileCards',uid));
    return snap.exists() ? snap.data() : null;
  },
  async save(id,uid,fields) {
    const ref = doc(db,'workspaces',id,'profileCards',uid);
    if (fields) await setDoc(ref,fields);
    else await deleteDoc(ref);
  }
};

export default function ProfileCard({user,room,tasks,member,onClose,onSettings,store=storage}) {
  const own = !member;
  const uid = member?.userId || user?.uid;
  const key = 'classy_card_' + JSON.stringify([room?.id || null, uid]);
  const [fields,setFields] = useState(profileFields);
  const [shared,setShared] = useState(false);
  const [preview,setPreview] = useState(false);
  const [draft,setDraft] = useState(null);
  const [busy,setBusy] = useState(false);
  const [message,setMessage] = useState('');
  const [ready,setReady] = useState(false);
  const self = room?.members?.find(m => m.userId === uid);
  const canShare = Boolean(room?.id && self && self.status !== 'pending' && uid);
  const privateView = own && !preview;
  const data = draft || fields;
  const name = privateView ? user.displayName : (member || self)?.name || 'Mahasiswa';
  const [offline,setOffline] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      if (own) {
        try { setFields(profileFields(JSON.parse(localStorage.getItem(key) || '{}'))); } catch { /* No local draft */ }
      }
      try {
        if (canShare) {
          const snap = await store.load(room.id,uid);
          if (active && snap) {
            setFields(profileFields(snap));
            setShared(true);
          }
        }
      } catch {
        if (active) setOffline(true);
      } finally {
        if (active) setReady(true);
      }
    }
    load();
    return () => { active = false; };
  },[key,own,room?.id,uid,canShare,store]);

  async function save(e) {
    e.preventDefault();
    if (busy) return;
    const clean = profileFields(draft);
    const publish = canShare && draft.publish;
    setBusy(true);
    try {
      if (publish || shared) await store.save(room.id,uid,publish ? clean : null);
      setFields(clean);
      setShared(publish);
      setDraft(null);
      try {
        localStorage.setItem(key,JSON.stringify(clean));
        setMessage(publish ? 'Profil dibagikan di kelas ini.' : 'Personalisasi tersimpan di perangkat ini.');
      } catch { setMessage('Penyimpanan lokal penuh. Perubahan tidak tersimpan di perangkat.'); }
    } catch { setMessage('Gagal memperbarui profil kelas. Periksa koneksi dan izin Firebase.'); }
    finally { setBusy(false); }
  }

  async function upload(event,field) {
    const file=event.target.files[0];
    if (!file) return;
    event.target.value='';
    setBusy(true);
    try {
      const value=await compress(file,field==='cover');
      setDraft(prev=>({...prev,[field]:value}));
      setMessage('');
    } catch(err){setMessage(err.message);}
    finally {setBusy(false);}
  }

  const visible = privateView || shared;
  return <ModalPortal maxWidth="max-w-2xl" onClose={onClose}>
    <div className="profile-card" role="dialog" aria-label="Profil">
      <div className="pc-head"><h2>{draft ? 'Edit profil' : privateView ? 'Profil saya' : 'Profil teman'}</h2>
        {own && !draft && ready && !offline && canShare && <button onClick={()=>setPreview(!preview)}><Eye size={16}/>{preview?'Kembali':'Tampilan teman'}</button>}
        <button aria-label="Tutup profil" onClick={onClose}><X size={19}/></button>
      </div>
      <section>
        <div className="pc-cover" style={{backgroundColor:visible ? data.sky : skies[0]}}>
          {visible && data.cover ? <img src={data.cover} alt=""/> :
          <svg viewBox="0 0 600 110" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
            <circle cx="413" cy="46" r="29" fill="#ffdf9e"/>
            <path fill="#c7aded" d="M0 25Q86 4 168 60T375 72T600 46V110H0"/>
            <path fill="#faafb5" d="M0 64Q136 139 260 67T467 86T600 35V110H0"/>
            <path fill="#ffe0ac" d="M0 102Q170 59 265 99T490 90T600 79V110H0"/>
            <path d="M80 19q42 75 123 10t48 4q-8 20-22 9t55-18" stroke="white" strokeWidth="2" strokeDasharray="5 6" fill="none"/>
            <path d="m283 23 40-11-23 30-2-13z" fill="white"/>
          </svg>}
        </div>
        <div className="pc-person"><div className="pc-avatar">{visible && data.photo ? <img src={data.photo} alt=""/> : (visible && data.avatar) || name?.[0]?.toUpperCase() || '?'}</div>
          <div><h2>{name || 'Mahasiswa'}</h2><p>{[getRoleDisplayName(member?.role || room?.userRole), visible && data.program,visible && data.year && 'Angkatan '+data.year].filter(Boolean).join(' · ')}</p>
            {visible && data.bio && <p>{data.bio}</p>}</div>
        </div>
        {privateView && !draft && <div className="pc-actions">
          <button disabled={!ready} onClick={()=>setDraft({...fields,publish:shared})}><Pencil size={15}/>Edit profil</button>
          <button onClick={onSettings}><Settings size={15}/>Pengaturan akun</button>
        </div>}
      </section>
      {offline && <p role="status">Profil kelas tidak dapat dimuat. Status berbagi belum diketahui. Buka ulang untuk mencoba lagi.</p>}
      {!ready && <p>Memuat profil…</p>}
      {message && !preview && <p role="status">{message}</p>}
      {draft && <form onSubmit={save}><fieldset disabled={busy}>
        <label>Bio<textarea maxLength={160} value={draft.bio} onChange={e=>setDraft({...draft,bio:e.target.value})}/></label>
        <label>Program studi<input maxLength={60} value={draft.program} onChange={e=>setDraft({...draft,program:e.target.value})}/></label>
        <label>Angkatan<input inputMode="numeric" pattern="[0-9]{4}" placeholder="2025" maxLength={4} value={draft.year} onChange={e=>setDraft({...draft,year:e.target.value})}/></label>
        Avatar<div className="pc-actions">{avatars.map(a=><button type="button" key={a} aria-pressed={!draft.photo && draft.avatar===a} onClick={()=>setDraft({...draft,photo:'',avatar:a})}>{a || 'Inisial'}</button>)}</div>
        Warna sampul<div className="pc-actions">{skies.map((sky,i)=><button key={sky} type="button" style={{background:sky}} aria-label={['Biru','Ungu','Hijau','Salem'][i]} aria-pressed={!draft.cover && draft.sky===sky} onClick={()=>setDraft({...draft,sky,cover:''})}/>)}</div>
        {['photo','cover'].map(field=><label key={field}>{field==='photo'?'Foto profil':'Gambar sampul'}<input type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>upload(e,field)}/></label>)}
        {canShare && !offline && <label><input type="checkbox" checked={draft.publish} onChange={e=>setDraft({...draft,publish:e.target.checked})}/> Bagikan foto, sampul, bio, program studi dan angkatan ke {room.name}</label>}
        <p>Tanpa berbagi, personalisasi hanya disimpan di perangkat ini. Nama dan peran tetap terlihat di daftar kelas.</p>
        <div className="pc-actions"><button type="button" onClick={()=>setDraft(null)}>Batalkan edit</button><button className="save">{busy?'Memproses…':'Simpan'}</button></div>
      </fieldset></form>}
      {!draft && privateView && <>
        {room && tasks && <Progress tasks={tasks} user={user}/>}
        <section><h3><LockKeyhole size={16}/>Data pribadi</h3>
          <div className="pc-info"><div>NIM<p>{self?.studentId || self?.nim || localStorage.getItem('classy_user_nim_'+uid) || '—'}</p></div>
          <div>Email<p>{user.email}</p></div><div>WhatsApp<p>{user.phoneNumber || self?.phoneNumber || '—'}</p></div></div>
        </section>
      </>}
      {privateView && !draft && room?.id && <section>
        <h3>Privasi aktivitas</h3>
        <label><input type="checkbox" defaultChecked={localStorage.getItem(consentKey(uid,room.id))==='yes'}
          onChange={e=>{
            localStorage.setItem(consentKey(uid,room.id),e.target.checked?'yes':'no');
            window.dispatchEvent(new Event('classy-usage'));
          }}/> Bagikan aktivitas di {room.name} dari perangkat ini</label>
        <p>Komti dan Wakomti kelas ini dapat melihat nama, kunjungan, waktu aktif, dan terakhir aktif selama 30 hari. Durasi per fitur dicatat untuk ringkasan kelas. Matikan untuk menghentikan pencatatan berikutnya.</p>
      </section>}
      {!privateView && <section><h3><Users size={17}/>Kelas bersama</h3>{room.name} · {room.academicPeriod}</section>}
    </div>
  </ModalPortal>;
}
