import React, {useEffect, useMemo, useState} from 'react';
import {Calendar, Clock, MapPin, SearchX, Plus, Pencil, Trash2} from 'lucide-react';
import {DirectorySearch, ContactActions} from './ClassDirectory';
import {canManageSchedule,canDeleteAnything} from '../utils/permissions';
import {mergeLecturers} from '../utils/lecturerContacts';
import LecturerEditor from './LecturerEditor';
import ConfirmModal from './ConfirmModal';
import toast from 'react-hot-toast';
import { dbService, parseLecturerInfo } from '../utils/db';

const DAYS_LIST = ['Semua', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'];

export default function ClassContacts({
  currentClass,
  currentUser,
  schedules = [],
  onNavigateTab
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDayFilter, setSelectedDayFilter] = useState('Semua');


  const [contacts,setContacts]=useState([]);
  const [draft,setDraft]=useState(null);
  const [deleting,setDeleting]=useState(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [unavailable,setUnavailable]=useState(false);
  const owner=Boolean(currentUser?.uid && currentUser.uid===currentClass?.ownerId);
  const canEdit=canManageSchedule(currentClass?.userRole,owner);
  const canDelete=canDeleteAnything(currentClass?.userRole,owner);
  useEffect(()=>{
    if (!currentClass?.id) return;
    return dbService.lecturerContacts.subscribe(currentClass.id,setContacts,()=>setUnavailable(true));
  },[currentClass?.id]);

  function openEditor(row) {
    setError('');
    setDraft({
      ...(row?.manual || {lecturer:row?.lecturer || '',course:row?.course || '',phone:row?.phone || ''}),
      fromSchedule:Boolean(row && (!row.manual || row.day))
    });
  }
  async function save(row,remove=false) {
    if (busy || !canEdit || (remove && !canDelete)) return;
    setBusy(true);
    setError('');
    try {
      await dbService.lecturerContacts.save(currentClass.id,row,remove);
      setDraft(null);
      setDeleting(null);
      setSearchQuery('');
      setSelectedDayFilter('Semua');
      toast.success(remove?'Kontak manual dihapus':'Kontak dosen tersimpan');
    } catch (err) {
      const message=err.code?'Gagal menyimpan. Periksa koneksi dan izin kelas.':err.message;
      if (remove) toast.error(message);
      else setError(message);
    } finally { setBusy(false); }
  }

  // Identify class coordinator / komti (excluding superadmin)
  const coordinatorMember = useMemo(() => {
    return (currentClass?.members || []).find(m => 
      m && m.role !== 'superadmin' && (
        m.role === 'komti' || 
        m.role === 'coordinator' || 
        m.userId === currentClass?.ownerId
      )
    );
  }, [currentClass]);

  // Aggregate and clean lecturer data from schedules
  const meetings = useMemo(() => {
    const list = [];
    const seen = new Set();

    (schedules || []).forEach(sch => {
      const parsed = parseLecturerInfo(sch.lecturerRaw || sch.lecturer, sch.description, sch.lecturerPhone);
      const lecturerName = (parsed.name || sch.lecturer || '').trim();
      const courseName = (sch.title || sch.course || '').trim();

      if (!lecturerName && !courseName) return;

      const key = JSON.stringify([lecturerName.toLowerCase(), courseName.toLowerCase(), sch.day, sch.startTime, sch.endTime, sch.room, sch.lecturerPhone || parsed.phone]);
      if (!seen.has(key)) {
        seen.add(key);
        list.push({
          id: key,
          lecturer: lecturerName || 'Dosen Pengajar',
          role: parsed.role || 'Pengajar Utama',
          phone: sch.lecturerPhone || parsed.phone || '',
          cleanPhone: sch.lecturerCleanPhone || parsed.cleanPhone || '',
          course: courseName || 'Mata Kuliah',
          day: sch.day || '',
          time: [sch.startTime,sch.endTime].filter(Boolean).join(' – '),
          room: sch.room || ''
        });
      }
    });

    return list;
  }, [schedules]);

  const courseLecturers=useMemo(()=>mergeLecturers(meetings,contacts),[meetings,contacts]);
  const courses=[...new Set(courseLecturers.map(row=>row.course).filter(Boolean))];

  // Filtered lecturers
  const filteredLecturers = useMemo(() => {
    return courseLecturers.filter(lec => {
      // Day filter
      if (selectedDayFilter !== 'Semua' && lec.day !== selectedDayFilter) {
        return false;
      }

      // Query filter
      if (!searchQuery.trim()) return true;
      const q = searchQuery.trim().toLowerCase();
      return (
        lec.lecturer.toLowerCase().includes(q) ||
        lec.course.toLowerCase().includes(q) ||
        lec.day.toLowerCase().includes(q) ||
        (lec.room && lec.room.toLowerCase().includes(q)) ||
        (lec.phone && String(lec.phone).includes(q))
      );
    });
  }, [courseLecturers, searchQuery, selectedDayFilter]);

  const getLecturerInitials = (name = '') => {
    return name
      .split(' ')
      .filter(w => !['dr.', 'dr', 'se', 'mm', 'mmtr', 's.pd', 'm.pd', 'ir.', 'm.kom', 'm.ti'].includes(w.toLowerCase().replace(/,/g, '')))
      .slice(0, 2)
      .map(w => w[0]?.toUpperCase())
      .join('') || 'D';
  };

  const filtered = searchQuery.trim() || selectedDayFilter !== 'Semua';
  const scheduleButton = onNavigateTab && <button className="cd-link" onClick={()=>onNavigateTab('schedule')}><Calendar size={15}/>Buka jadwal</button>;
  return <div className="cd-page">
    <header className="cd-heading">
      <div><h1>Kontak dosen</h1><p>Kontak kelas dan dosen dari jadwal kuliah.</p></div>
      <div className="flex flex-wrap gap-2">{scheduleButton}
        {canEdit && <button className="cd-primary" onClick={()=>openEditor()}><Plus size={16}/>Tambah dosen</button>}
      </div>
    </header>
    {unavailable && <p role="alert">Kontak manual gagal dimuat. Muat ulang untuk mencoba lagi.</p>}
    {coordinatorMember && <aside className="cd-coordinator">
      <div className="cd-id"><b className="cd-avatar">{getLecturerInitials(coordinatorMember.name || "Komti")}</b>
        <div><small>Koordinator kelas</small><h3>{coordinatorMember.name || 'Komti'}</h3></div>
      </div>
      <ContactActions name={coordinatorMember.name || 'Komti'} phone={coordinatorMember.phoneNumber}
        message={'Halo '+(coordinatorMember.name || 'Komti')+', saya dari kelas '+currentClass.name+'. Mohon izin bertanya tentang jadwal.'}/>
    </aside>}
    <div className="cd-bar">
      <DirectorySearch value={searchQuery} onChange={setSearchQuery} label="Cari dosen, mata kuliah, atau ruang"/>
      <div className="cd-pills cd-days" aria-label="Hari kuliah">{DAYS_LIST.map(day=>
        <button key={day} aria-pressed={day===selectedDayFilter} onClick={()=>setSelectedDayFilter(day)}>{day}</button>)}</div>
    </div>
    <div className="cd-caption" aria-live="polite">{filteredLecturers.length} entri
      {filtered && <button className="cd-link" onClick={()=>{setSelectedDayFilter('Semua');setSearchQuery('');}}>Reset filter</button>}
    </div>
    <div className="cd-grid">{filteredLecturers.map(lec=>
      <article className="cd-card" key={lec.id}>
        <div className="cd-id"><b className="cd-avatar">{getLecturerInitials(lec.lecturer)}</b>
          <div className="flex-1 min-w-0"><small>{lec.role}</small><h3>{lec.lecturer}</h3></div>
          {canEdit && <button className="lecturer-action" aria-label={'Edit kontak '+lec.lecturer} onClick={()=>openEditor(lec)}><Pencil size={16}/></button>}
          {canDelete && lec.manual && <button className="lecturer-action text-rose-600" aria-label={'Hapus kontak '+lec.lecturer} onClick={()=>setDeleting(lec.manual)}><Trash2 size={16}/></button>}
        </div>
        <section className="cd-course"><strong>{lec.course || "Tanpa mata kuliah"}</strong>
          <p><Clock size={14}/>{[lec.day,lec.time && lec.time+' WIB'].filter(Boolean).join(' · ') || 'Belum ada jadwal'}</p>
          {lec.room && <p><MapPin size={14}/>{lec.room}</p>}
        </section>
        <ContactActions name={lec.lecturer} phone={lec.phone} number={lec.cleanPhone}
          message={'Halo Bapak/Ibu '+lec.lecturer+', saya mahasiswa kelas '+(currentClass?.name || '')+'. Mohon izin bertanya'+(lec.course?' tentang '+lec.course:'')+'.'}>
          {scheduleButton}
        </ContactActions>
      </article>
    )}</div>
    {!filteredLecturers.length && <div className="cd-empty"><SearchX size={26}/>{filtered?'Tidak ada kontak yang cocok. Coba nama atau hari lain.':'Belum ada kontak dosen.'}</div>}
    {canEdit && draft && <LecturerEditor initial={draft} courses={courses} onSave={save} onClose={()=>setDraft(null)} busy={busy} error={error}/>}
    {canDelete && deleting && <ConfirmModal isOpen title="Hapus kontak manual?"
      message={'Kontak '+deleting.lecturer+' akan dihapus. Data asli dari jadwal tetap tersedia.'}
      onClose={()=>!busy && setDeleting(null)} onConfirm={()=>save(deleting,true)} isLoading={busy} confirmText="Hapus kontak"/>}
  </div>;
}
