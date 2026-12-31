import React,{useState} from 'react';
import {X,ChevronRight} from 'lucide-react';
import ModalPortal from './ModalPortal';
import {contactPhone} from '../utils/lecturerContacts';

export default function LecturerEditor({initial,courses,onClose,onSave,busy,error}) {
  const [draft,setDraft]=useState(initial);
  const [review,setReview]=useState(false);
  const phone=contactPhone(draft.phone);
  const field = name=>({value:draft[name],onChange:e=>setDraft({...draft,[name]:e.target.value})});
  return <ModalPortal onClose={()=>!busy && onClose()} maxWidth="max-w-lg">
    <form className="lecturer-form" onSubmit={e=>{
      e.preventDefault();
      if (!phone || !draft.lecturer.trim() || busy) return;
      if (!review) setReview(true);
      else onSave(draft);
    }}>
      <header><div><small>Kontak dosen · Langkah {review?2:1} dari 2</small>
        <h2>{review?'Periksa kontak':initial.fromSchedule?'Edit nomor dosen':initial.id?'Edit kontak dosen':'Tambah dosen'}</h2></div>
        <button type="button" disabled={busy} aria-label="Tutup" onClick={onClose}><X size={18}/></button>
      </header>
      <section>{review ? <>
        <h3>{draft.lecturer.trim()}</h3>
        <p>{draft.course.trim() || 'Tanpa mata kuliah'}</p><strong>+{phone}</strong>
        <small>Nomor ini akan terlihat oleh anggota kelas. Jika nama dan mata kuliah cocok, nomor ini ditampilkan pada semua pertemuan terkait di Kontak Dosen. Jadwal asli tetap sama.</small>
        {error && <p role="alert">{error}</p>}
      </> : <>
        {initial.fromSchedule && <small>Nama dan mata kuliah mengikuti jadwal. Ubah keduanya di menu Jadwal.</small>}
        <label>Nama dosen<input readOnly={initial.fromSchedule} required maxLength={120} placeholder="Contoh: Dr. Fitri Ayu" {...field('lecturer')}/></label>
        <label>Mata kuliah (opsional)<input readOnly={initial.fromSchedule} list="lecturer-courses" maxLength={120} placeholder="Pilih atau ketik mata kuliah" {...field('course')}/></label>
        <datalist id="lecturer-courses">{courses.map(c=><option key={c} value={c}/>)}</datalist>
        <label>Nomor WhatsApp<input type="tel" required maxLength={25} placeholder="0812 3456 7890" {...field('phone')}/></label>
        {draft.phone && !phone && <p role="alert">Gunakan nomor Indonesia yang diawali 08 atau +628.</p>}
      </>}</section>
      <footer><button type="button" disabled={busy} onClick={()=>review?setReview(false):onClose()}>{review?'Kembali':'Batal'}</button>
        <button className="cd-primary" disabled={busy || !phone || !draft.lecturer.trim()}>{busy?'Menyimpan…':review?'Simpan kontak':'Lanjut'}<ChevronRight size={16}/></button>
      </footer>
    </form>
  </ModalPortal>;
}
