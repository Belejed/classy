import AcademicCalendar from './AcademicCalendar';
import { examSlots } from '../utils/academicCalendar';
import { useNotificationTarget } from './useNotificationTarget';
import {useConfirmation} from './useConfirmation';
import Timetable from './Timetable';
import {conflicts,validTime} from '../utils/scheduleTools';
import WeeklyAgenda from './WeeklyAgenda';
import {localDay,isUserMatchingSubmission} from '../utils/taskStatus';
import { isTaskOverdue } from '../utils/taskStatus';
import React, { useState, useMemo } from 'react';
import { 
  X, 
  Trash2, 
  Edit2, 
  Phone, 
  MessageCircle,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  Zap
} from 'lucide-react';
import toast from 'react-hot-toast';
import ModalPortal from './ModalPortal';
import ConfirmModal from './ConfirmModal';
import { parseLecturerInfo } from '../utils/db';
import { canManageSchedule, canDeleteAnything } from '../utils/permissions';

const DAYS_OF_WEEK = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'];

const hasUserSubmitted = (task,user) => task.submissions?.some(s=>isUserMatchingSubmission(s,user));

const MONTH_NAMES_ID = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];

const formatDateIndonesian = (dateStr) => {
  if (!dateStr) return '';
  try {
    const [y, m, d] = dateStr.split('-').map(Number);
    const date = new Date(y, m - 1, d);
    const dayName = DAYS_OF_WEEK[(date.getDay() + 6) % 7];
    return `${dayName}, ${d} ${MONTH_NAMES_ID[m - 1]} ${y}`;
  } catch {
    return dateStr;
  }
};

export default function ClassSchedule({
  notificationTarget,
  currentClass,
  currentUser,
  schedules = [],
  tasks = [],
  onAddSchedule,
  onUpdateSchedule,
  onDeleteSchedule,
  onNavigateToTask
}) {
  const [ask,confirmation] = useConfirmation();
  // Calendar View State
  const [selectedCalendarDateStr, setSelectedCalendarDateStr] = useState(() => localDay());
  const exams = useMemo(()=>examSlots(currentClass?.uts?.examSchedule),[currentClass?.uts?.examSchedule]);
  const [selectedTaskDetail, setSelectedTaskDetail] = useState(null);
  // In-app Delete Confirmation Modal
  const [eventToDelete, setEventToDelete] = useState(null);
  const [isDeletingEvent, setIsDeletingEvent] = useState(false);

  const selectedDay = DAYS_OF_WEEK[(new Date(selectedCalendarDateStr+'T12:00:00').getDay()+6)%7];
  const [view,setView] = useState('Agenda');
  const selectDate = setSelectedCalendarDateStr;

  const [selectedEvent, setSelectedEvent] = useState(null);
  useNotificationTarget(notificationTarget, schedules, setSelectedEvent);
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingSchedule, setEditingSchedule] = useState(null);

  // Form State for Add / Edit Event
  const [eventTitle, setEventTitle] = useState('');
  const [eventType, setEventType] = useState('class'); // 'class' | 'assignment' | 'deadline' | 'other'
  const [eventDay, setEventDay] = useState(selectedDay);
  const [eventStartTime, setEventStartTime] = useState('08:00');
  const [eventEndTime, setEventEndTime] = useState('09:40');
  const [eventRoom, setEventRoom] = useState('');
  const [eventLecturer, setEventLecturer] = useState(currentClass?.lecturer || '');
  const [eventLecturerPhone, setEventLecturerPhone] = useState('');
  const [eventDesc, setEventDesc] = useState('');

  // Temporary Schedule specific states
  const [isTemporary, setIsTemporary] = useState(false);
  const [temporaryType, setTemporaryType] = useState('Kuliah Pengganti');
  const [temporaryScope, setTemporaryScope] = useState('specific_date'); // 'specific_date' | 'weekly'
  const [temporaryDate, setTemporaryDate] = useState(() => {
    const today = new Date();
    const y = today.getFullYear();
    const m = String(today.getMonth() + 1).padStart(2, '0');
    const d = String(today.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  });
  const [temporaryReason, setTemporaryReason] = useState('');

  const role = currentClass?.userRole;
  const isOwner = !!currentUser?.uid && currentClass?.ownerId === currentUser?.uid;
  const isManager = canManageSchedule(role, isOwner);
  const canDeleteSchedule = canDeleteAnything(role, isOwner);

  const handleStartEdit = (schedule) => {
    setEditingSchedule(schedule);
    setEventTitle(schedule.title || schedule.course || '');
    setEventType(schedule.type || 'class');
    setEventDay(schedule.day || selectedDay);
    setEventStartTime(schedule.startTime || '08:00');
    setEventEndTime(schedule.endTime || '09:40');
    setEventRoom(schedule.room || '');
    const parsed = parseLecturerInfo(schedule.lecturer || '', schedule.description || '', schedule.lecturerPhone || '');
    setEventLecturer(parsed.lecturerName || schedule.lecturer || '');
    setEventLecturerPhone(schedule.lecturerPhone || parsed.lecturerPhone || '');
    setEventDesc(schedule.description || '');
    setIsTemporary(Boolean(schedule.isTemporary));
    setTemporaryType(schedule.temporaryType || 'Kuliah Pengganti');
    setTemporaryScope(schedule.temporaryDate ? 'specific_date' : 'weekly');
    setTemporaryDate(schedule.temporaryDate || selectedCalendarDateStr || '');
    setTemporaryReason(schedule.temporaryReason || '');
    setSelectedEvent(null);
    setShowAddModal(true);
  };

  const handleOpenAdd = (dayOverride, startTimeOverride, endTimeOverride, isTempOverride = false) => {
    setEditingSchedule(null);
    setEventTitle('');
    setEventType('class');
    const defaultDate = selectedCalendarDateStr || new Date().toISOString().split('T')[0];
    let resolvedDay = dayOverride || selectedDay;
    if (isTempOverride && defaultDate) {
      try {
        const [y, m, d] = defaultDate.split('-').map(Number);
        const dt = new Date(y, m - 1, d);
        const dayIdx = (dt.getDay() + 6) % 7;
        const dayName = DAYS_OF_WEEK[dayIdx];
        if (dayName) resolvedDay = dayName;
      } catch {}
    }
    setEventDay(resolvedDay);
    setEventStartTime(startTimeOverride || '08:00');
    setEventEndTime(endTimeOverride || '09:40');
    setEventRoom('');
    setEventLecturer(currentClass?.lecturer || '');
    setEventLecturerPhone('');
    setEventDesc('');
    setIsTemporary(Boolean(isTempOverride));
    setTemporaryType('Kuliah Pengganti');
    setTemporaryScope('specific_date');
    setTemporaryDate(defaultDate);
    setTemporaryReason('');
    setShowAddModal(true);
  };

  const handleTemporaryDateChange = (dateVal) => {
    setTemporaryDate(dateVal);
    if (dateVal) {
      try {
        const [y, m, d] = dateVal.split('-').map(Number);
        const dt = new Date(y, m - 1, d);
        const dayIdx = (dt.getDay() + 6) % 7;
        const dayName = DAYS_OF_WEEK[dayIdx];
        if (dayName) setEventDay(dayName);
      } catch {}
    }
  };

  const draftSlot = {
    day:eventDay, startTime:eventStartTime, endTime:eventEndTime,
    temporaryDate:isTemporary && temporaryScope==='specific_date' ? temporaryDate : null
  };
  const collisions = showAddModal ? conflicts([...(schedules || []),...exams],draftSlot,editingSchedule?.id) : [];

  const handleFormSubmit = async (e) => {
    e.preventDefault();
    if (!eventTitle.trim()) {
      toast.error('Judul mata kuliah / agenda wajib diisi');
      return;
    }
    if (!validTime(draftSlot)) return toast.error('Jam selesai harus setelah jam mulai.');
    if (collisions.length && !await ask('Bentrok dengan '+collisions.map(s=>s.title).join(', ')+'. Tetap simpan jadwal?', {title:'Jadwal bentrok',type:'warning',confirmText:'Tetap simpan'})) return;
    const schedulePayload = {
      title: eventTitle.trim(),
      course: eventTitle.trim(),
      type: eventType,
      day: eventDay,
      startTime: eventStartTime,
      endTime: eventEndTime,
      room: eventRoom.trim(),
      lecturer: eventLecturer.trim(),
      lecturerPhone: eventLecturerPhone.trim(),
      description: eventDesc.trim(),
      isTemporary: Boolean(isTemporary),
      temporaryType: isTemporary ? temporaryType : null,
      temporaryDate: isTemporary && temporaryScope === 'specific_date' ? temporaryDate : null,
      temporaryReason: isTemporary ? temporaryReason.trim() : null
    };

    try {
      if (editingSchedule) {
        await onUpdateSchedule(editingSchedule.id, schedulePayload);
        toast.success(isTemporary ? 'Jadwal sementara berhasil diperbarui!' : 'Jadwal berhasil diperbarui!');
      } else {
        await onAddSchedule(schedulePayload);
        toast.success(isTemporary ? 'Jadwal sementara berhasil ditambahkan!' : 'Jadwal berhasil ditambahkan!');
      }
      if (schedulePayload.temporaryDate) selectDate(schedulePayload.temporaryDate);
      setShowAddModal(false);
      setEditingSchedule(null);
      setEventTitle('');
      setEventRoom('');
      setEventLecturerPhone('');
      setEventDesc('');
      setIsTemporary(false);
      setTemporaryReason('');
    } catch (err) {
      toast.error(err.message || 'Gagal menyimpan jadwal');
    }
  };

  const handleConfirmDeleteEvent = async () => {
    if (!eventToDelete) return;
    if (!canDeleteSchedule) {
      toast.error('Hanya Komti atau Dosen yang dapat menghapus jadwal.');
      setEventToDelete(null);
      return;
    }
    setIsDeletingEvent(true);
    try {
      await onDeleteSchedule(eventToDelete.id);
      setSelectedEvent(null);
      setEventToDelete(null);
      toast.success('Jadwal berhasil dihapus');
    } catch {
      toast.error('Gagal menghapus jadwal');
    } finally {
      setIsDeletingEvent(false);
    }
  };

  return (<>
    <div className="space-y-3 font-sans">
      
      <div className="flex justify-between items-center flex-wrap gap-2">
        <h2 className="text-xl font-bold text-slate-900">{view==='Kalender'?'Kalender akademik':'Jadwal kuliah'}</h2>
        <div className="wa-filter">
          {['Agenda','Tabel','Kalender'].map(v=><button key={v} aria-pressed={view===v} onClick={()=>setView(v)}>{v}</button>)}
        </div>
      </div>
      {view==='Agenda' ? <WeeklyAgenda uid={currentUser.uid} classId={currentClass.id} day={selectedCalendarDateStr}
        select={date=>selectDate(localDay(date))}
        schedules={schedules || []} tasks={tasks || []}
        openTask={setSelectedTaskDetail} openEvent={setSelectedEvent}
        submitted={task=>hasUserSubmitted(task,currentUser)}
        add={isManager ? temporary=>handleOpenAdd(selectedDay,undefined,undefined,temporary) : null}
      /> : view==='Tabel' ? <Timetable
        day={selectedCalendarDateStr} select={selectDate}
        schedules={schedules || []} tasks={tasks || []}
        openTask={setSelectedTaskDetail} openEvent={setSelectedEvent}
        agenda={id=>{selectDate(id);setView('Agenda');}}
        add={isManager ? temporary=>handleOpenAdd(selectedDay,undefined,undefined,temporary) : null}
        slot={isManager ? (w,hour)=>{
          selectDate(w.id);
          handleOpenAdd(w.day,String(hour).padStart(2,'0')+':00',hour>=22?'23:59':String(hour+2).padStart(2,'0')+':00');
          setTemporaryDate(w.id);
        } : null}
      /> : <AcademicCalendar
        day={selectedCalendarDateStr} select={selectDate}
        tasks={tasks || []} schedules={schedules || []} exams={exams} user={currentUser}
        openEvent={setSelectedEvent} openTask={setSelectedTaskDetail}
        add={isManager ? kind=>{
          handleOpenAdd(selectedDay,undefined,undefined,kind!=='regular');
          if (kind==='exam' || kind==='activity') {
            setEventType(kind==='exam'?'deadline':'other');
            setTemporaryType(kind==='exam'?'Jadwal Ujian / Kuis':'Lainnya');
            setEventLecturer('');
          }
        } : null}
      />}
      {/* MODAL 1: EVENT DETAIL MODAL */}
      {selectedEvent && (() => {
        const selectedLecturerInfo = parseLecturerInfo(selectedEvent.lecturer, selectedEvent.description, selectedEvent.lecturerPhone);
        return (
          <ModalPortal onClose={() => setSelectedEvent(null)} maxWidth="max-w-md">
            <div className="bg-white border border-[#E2E8F0] rounded-3xl w-full shadow-2xl max-h-[88vh] sm:max-h-[85vh] flex flex-col overflow-hidden font-sans">
              {/* Modal Header */}
              <div className="flex items-start justify-between gap-3 p-5 sm:p-6 pb-3.5 border-b border-[#F1F5F9] shrink-0">
                <div className="min-w-0 flex-1">
                  <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-100 inline-block mb-1.5">
                    {selectedEvent.isTemporary ? 'Jadwal sementara' : 'Detail jadwal'}
                  </span>
                  <h3 className="font-bold text-base sm:text-lg text-[#0F172A] leading-snug break-words">
                    {selectedEvent.title}
                  </h3>
                </div>
                <button 
                  onClick={() => setSelectedEvent(null)} 
                  className="min-w-[36px] min-h-[36px] flex items-center justify-center p-1.5 -mr-1 rounded-xl text-[#94A3B8] hover:text-[#0F172A] hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
                  title="Tutup"
                >
                  <X size={18} />
                </button>
              </div>

              {/* Scrollable Modal Content */}
              <div className="p-5 sm:p-6 space-y-4 overflow-y-auto flex-1 custom-scrollbar">
                {selectedEvent.isTemporary && (
                  <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 space-y-1.5 shadow-2xs">
                    <div className="flex items-center gap-1.5 font-bold text-xs text-amber-800">
                      <Zap size={14} className="text-amber-600 fill-amber-500 shrink-0" />
                      <span>{selectedEvent.temporaryType || 'JADWAL SEMENTARA / PENGGANTI'}</span>
                    </div>
                    <div className="text-[11px] text-amber-800/90 leading-relaxed space-y-0.5">
                      {selectedEvent.temporaryDate && (
                        <p><span className="font-semibold text-amber-900">Tanggal Berlaku:</span> {formatDateIndonesian(selectedEvent.temporaryDate)}</p>
                      )}
                      {selectedEvent.temporaryReason && (
                        <p><span className="font-semibold text-amber-900">Alasan/Keterangan:</span> {selectedEvent.temporaryReason}</p>
                      )}
                    </div>
                  </div>
                )}

                <div className="p-3.5 sm:p-4 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-2.5 text-xs text-[#334155]">
                  <div className="flex items-center justify-between">
                    <span className="text-[#64748B]">Hari:</span>
                    <strong className="text-[#0F172A]">{selectedEvent.day}</strong>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#64748B]">Jam Kuliah:</span>
                    <strong className="font-mono text-[#0F172A]">{selectedEvent.startTime} – {selectedEvent.endTime} WIB</strong>
                  </div>
                  {selectedEvent.room && (
                    <div className="flex items-center justify-between">
                      <span className="text-[#64748B]">Ruangan:</span>
                      <strong className="text-[#0F172A]">{selectedEvent.room}</strong>
                    </div>
                  )}
                  {selectedEvent.lecturer && (
                    <div className="flex items-start justify-between gap-2 pt-1.5 border-t border-slate-200/50">
                      <span className="text-[#64748B] shrink-0">Dosen:</span>
                      <div className="text-right">
                        <strong className="text-[#0F172A] block">{selectedLecturerInfo.lecturerName || selectedEvent.lecturer}</strong>
                        {selectedLecturerInfo.lecturerRole && (
                          <span className="text-[10px] text-slate-500 font-medium">({selectedLecturerInfo.lecturerRole})</span>
                        )}
                      </div>
                    </div>
                  )}
                  {selectedLecturerInfo.lecturerPhone && (
                    <div className="pt-2 border-t border-slate-200/60 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-xs">
                        <Phone size={13} className="text-emerald-600 shrink-0" />
                        <span className="font-mono text-[#0F172A] font-bold">{selectedLecturerInfo.lecturerPhone}</span>
                      </div>
                      {selectedLecturerInfo.cleanPhone && (
                        <a
                          href={`https://wa.me/${selectedLecturerInfo.cleanPhone}?text=${encodeURIComponent(`Halo Bapak/Ibu ${selectedLecturerInfo.lecturerName || 'Dosen'}, saya mahasiswa kelas ${currentClass?.name || 'ini'} terkait perkuliahan ${selectedEvent.title}...`)}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold transition-colors shadow-2xs"
                        >
                          <MessageCircle size={12} />
                          <span>Chat WA</span>
                        </a>
                      )}
                    </div>
                  )}
                </div>

                {selectedEvent.description && (
                  <div className="space-y-1">
                    <span className="text-xs font-bold text-[#0F172A]">Catatan Tambahan:</span>
                    <div className="p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] text-xs text-[#334155] whitespace-pre-wrap leading-relaxed">
                      {selectedEvent.description}
                    </div>
                  </div>
                )}
              </div>

              {/* Modal Footer */}
              <div className="p-4 sm:p-5 border-t border-[#F1F5F9] shrink-0 bg-white space-y-2">
                {/* Primary Action: WhatsApp Share */}
                <a
                  href={`https://api.whatsapp.com/send?text=${encodeURIComponent(
                    `*${selectedEvent.isTemporary ? '⚡ INFORMASI JADWAL SEMENTARA / KELAS PENGGANTI' : 'INFORMASI JADWAL / RUANGAN KULIAH'}*\n*Kelas:* ${currentClass?.name || 'Kuliah'}\n\n*Mata Kuliah:* ${selectedEvent.title || selectedEvent.course || '-'}${selectedEvent.isTemporary ? `\n*Status:* ${selectedEvent.temporaryType || 'Jadwal Sementara'}${selectedEvent.temporaryDate ? ` (${formatDateIndonesian(selectedEvent.temporaryDate)})` : ''}` : ''}\n*Hari/Waktu:* ${selectedEvent.day}, ${selectedEvent.startTime || ''} – ${selectedEvent.endTime || ''} WIB\n*Ruangan:* ${selectedEvent.room || '-'}\n*Dosen:* ${selectedLecturerInfo.lecturerName || selectedEvent.lecturer || '-'}${selectedEvent.temporaryReason ? `\n*Keterangan Alasan:* ${selectedEvent.temporaryReason}` : ''}${selectedEvent.description ? `\n*Catatan:* ${selectedEvent.description}` : ''}\n\nPortal Kelas: ${typeof window !== 'undefined' ? window.location.origin : ''}`
                  )}`}
                  target="_blank"
                  rel="noreferrer"
                  className="w-full py-2.5 px-4 rounded-xl text-xs font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200/80 flex items-center justify-center gap-2 transition-all cursor-pointer shadow-2xs min-h-[40px]"
                >
                  <MessageCircle size={15} />
                  <span>Bagikan Jadwal ke WhatsApp</span>
                </a>

                {/* Secondary Action Row: Manager controls + Tutup */}
                <div className="flex items-center gap-2">
                  {isManager && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleStartEdit(selectedEvent)}
                        className="flex-1 py-2 px-3 rounded-xl text-xs font-semibold text-[#0F172A] border border-[#CBD5E1] hover:bg-slate-50 flex items-center justify-center gap-1.5 transition-all cursor-pointer shadow-2xs min-h-[38px]"
                      >
                        <Edit2 size={13} />
                        <span>Edit Jadwal</span>
                      </button>
                      {canDeleteSchedule && (
                        <button
                          type="button"
                          onClick={() => setEventToDelete(selectedEvent)}
                          className="py-2 px-3 rounded-xl text-xs font-semibold text-rose-600 hover:bg-rose-50 border border-rose-200 flex items-center justify-center gap-1 cursor-pointer transition-colors min-h-[38px]"
                          title="Hapus Jadwal"
                        >
                          <Trash2 size={13} />
                          <span>Hapus</span>
                        </button>
                      )}
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => setSelectedEvent(null)}
                    className={`py-2 px-4 rounded-xl border border-[#CBD5E1] text-xs font-semibold text-[#475569] hover:text-[#0F172A] hover:bg-slate-50 transition-colors cursor-pointer min-h-[38px] ${
                      isManager ? '' : 'flex-1 text-center'
                    }`}
                  >
                    Tutup
                  </button>
                </div>
              </div>
            </div>
        </ModalPortal>
        );
      })()}

      {/* MODAL: TASK DETAIL MODAL WITHIN SCHEDULE */}
      {selectedTaskDetail && (
        <ModalPortal onClose={() => setSelectedTaskDetail(null)} maxWidth="max-w-md">
          <div className="bg-white border border-[#E2E8F0] rounded-3xl w-full p-6 space-y-4 shadow-2xl max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-2 border-b border-[#F1F5F9]">
              <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 border border-rose-200 flex items-center gap-1">
                <span>📝 Detail Tugas Kuliah</span>
              </span>
              <button 
                onClick={() => setSelectedTaskDetail(null)} 
                className="min-w-[40px] min-h-[40px] flex items-center justify-center p-2 rounded-xl text-[#94A3B8] hover:text-[#0F172A] hover:bg-slate-100 transition-colors cursor-pointer"
                title="Tutup"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-3">
              {selectedTaskDetail.course && (
                <span className="text-xs font-bold px-2.5 py-1 rounded-lg bg-slate-100 text-slate-800 border border-slate-200 inline-block break-words max-w-full">
                  {selectedTaskDetail.course}
                </span>
              )}

              <h3 className="font-bold text-lg text-[#0F172A] leading-snug">
                {selectedTaskDetail.title}
              </h3>

              {/* Status and Deadline Card */}
              <div className="p-3.5 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-2.5 text-xs text-[#334155]">
                <div className="flex items-center justify-between">
                  <span className="text-[#64748B]">Tenggat Waktu:</span>
                  <strong className="text-[#0F172A] font-mono">
                    {formatDateIndonesian(selectedTaskDetail.dueDate)} · {selectedTaskDetail.dueTime || '23:59'} WIB
                  </strong>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-[#64748B]">Status Kamu:</span>
                  {hasUserSubmitted(selectedTaskDetail, currentUser) ? (
                    <span className="font-bold text-emerald-700 flex items-center gap-1">
                      <CheckCircle2 size={13} />
                      <span>Sudah Dikumpulkan</span>
                    </span>
                  ) : isTaskOverdue(selectedTaskDetail.dueDate, selectedTaskDetail.dueTime) ? (
                    <span className="font-bold text-rose-600 flex items-center gap-1">
                      <AlertTriangle size={13} />
                      <span>Melewati Deadline (Terlewat)</span>
                    </span>
                  ) : (
                    <span className="font-bold text-amber-600">
                      Belum Mengumpulkan
                    </span>
                  )}
                </div>
              </div>

              {/* Description / Instructions if available */}
              {(selectedTaskDetail.description || selectedTaskDetail.instructions) && (
                <div className="space-y-1 pt-1">
                  <span className="text-xs font-semibold text-[#64748B]">Deskripsi & Petunjuk:</span>
                  <p className="text-xs text-[#334155] p-3 rounded-xl bg-slate-50 border border-slate-200/70 whitespace-pre-line max-h-36 overflow-y-auto">
                    {selectedTaskDetail.description || selectedTaskDetail.instructions}
                  </p>
                </div>
              )}
            </div>

            {/* Modal Actions */}
            <div className="flex items-center justify-between pt-3 border-t border-[#F1F5F9]">
              <button
                onClick={() => setSelectedTaskDetail(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-[#64748B] hover:text-[#0F172A] hover:bg-slate-50 transition-colors"
              >
                Tutup
              </button>

              <button
                onClick={() => {
                  const id = selectedTaskDetail.id;
                  setSelectedTaskDetail(null);
                  if (onNavigateToTask) {
                    onNavigateToTask(id);
                  }
                }}
                className="px-4 py-2 rounded-xl bg-[#0F172A] text-white text-xs font-semibold hover:bg-[#1E293B] shadow-2xs flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <span>Buka di Halaman Tugas</span>
                <ArrowRight size={13} />
              </button>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* MODAL 2: ADD / EDIT EVENT MODAL (Komti / Dosen) */}
      {showAddModal && (
        <ModalPortal onClose={() => { setShowAddModal(false); setEditingSchedule(null); }} maxWidth="max-w-md">
          <div className="bg-white border border-[#E2E8F0] rounded-3xl w-full p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-2 border-b border-[#F1F5F9]">
              <div>
                <h3 className="font-bold text-base text-[#0F172A]">
                  {editingSchedule ? 'Edit' : 'Tambah'} {eventType==='deadline'?'ujian':eventType==='other'?'kegiatan':'jadwal kuliah'}
                </h3>
                {editingSchedule && (
                  <p className="text-[11px] text-[#64748B]">Perbarui informasi slot mata kuliah atau agenda</p>
                )}
              </div>
              <button 
                onClick={() => { setShowAddModal(false); setEditingSchedule(null); }} 
                className="min-w-[40px] min-h-[40px] flex items-center justify-center p-2 rounded-xl text-[#94A3B8] hover:text-[#0F172A] hover:bg-slate-100 transition-colors cursor-pointer"
                title="Tutup"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleFormSubmit} className="space-y-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#334155]">Mata Kuliah / Judul Agenda</label>
                <input
                  type="text"
                  placeholder="e.g. Pemrograman Berorientasi Objek"
                  value={eventTitle}
                  onChange={(e) => setEventTitle(e.target.value)}
                  required
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] bg-white text-xs sm:text-sm text-[#0F172A] placeholder-[#94A3B8] focus:outline-none focus:border-[#0F172A] focus:ring-2 focus:ring-[#0F172A]/10 shadow-2xs transition-all"
                />
              </div>

              {/* Temporary / Makeup Schedule Section */}
              <div className={`p-3.5 rounded-2xl border transition-all ${
                isTemporary 
                  ? 'border-amber-300 bg-amber-50/60 shadow-2xs' 
                  : 'border-slate-200 bg-slate-50/60 hover:bg-slate-50'
              }`}>
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <div className={`p-1.5 rounded-xl shrink-0 ${isTemporary ? 'bg-amber-100 text-amber-700' : 'bg-slate-200/70 text-slate-500'}`}>
                      <Zap size={15} className={isTemporary ? 'fill-amber-500 text-amber-600' : ''} />
                    </div>
                    <div>
                      <label htmlFor="toggle-temporary-schedule" className="text-xs font-bold text-slate-800 cursor-pointer block">
                        Jadwal Sementara / Pengganti
                      </label>
                      <p className="text-[11px] text-slate-500 leading-snug">
                        Untuk kuliah pengganti, perubahan jam darurat, atau jadwal khusus
                      </p>
                    </div>
                  </div>
                  <input
                    id="toggle-temporary-schedule"
                    type="checkbox"
                    checked={isTemporary}
                    onChange={(e) => setIsTemporary(e.target.checked)}
                    className="w-4 h-4 text-amber-600 rounded border-slate-300 focus:ring-amber-500 cursor-pointer accent-amber-600 shrink-0"
                  />
                </div>

                {isTemporary && (
                  <div className="space-y-3 pt-3 mt-2.5 border-t border-amber-200/70">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div className="space-y-1">
                        <label className="text-[11px] font-semibold text-slate-700">Tipe Perubahan</label>
                        <select
                          value={temporaryType}
                          onChange={e=>{
                            const value=e.target.value;
                            setTemporaryType(value);
                            setEventType(value==='Jadwal Ujian / Kuis'?'deadline':value==='Lainnya'?'other':'class');
                          }}
                          className="w-full px-3 py-2 rounded-xl border border-amber-300 bg-white text-xs text-slate-800 focus:outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 shadow-2xs cursor-pointer"
                        >
                          <option value="Kuliah Pengganti">Kuliah Pengganti</option>
                          <option value="Jadwal Sementara">Jadwal Sementara</option>
                          <option value="Kelas Tambahan">Kelas Tambahan</option>
                          <option value="Jadwal Ujian / Kuis">Jadwal Ujian / Kuis</option>
                          <option value="Lainnya">Lainnya</option>
                        </select>
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-semibold text-slate-700">Cakupan Jadwal</label>
                        <select
                          value={temporaryScope}
                          onChange={(e) => setTemporaryScope(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl border border-amber-300 bg-white text-xs text-slate-800 focus:outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 shadow-2xs cursor-pointer"
                        >
                          <option value="specific_date">Khusus Tanggal Tertentu</option>
                          <option value="weekly">Berlaku Mingguan Sementara</option>
                        </select>
                      </div>
                    </div>

                    {temporaryScope === 'specific_date' && (
                      <div className="space-y-1">
                        <div className="flex items-center justify-between">
                          <label className="text-[11px] font-semibold text-slate-700">Tanggal Pelaksanaan</label>
                          <span className="text-[10px] text-amber-700 font-medium">Hari otomatis terisi</span>
                        </div>
                        <input
                          type="date"
                          value={temporaryDate}
                          onChange={(e) => handleTemporaryDateChange(e.target.value)}
                          required={temporaryScope === 'specific_date'}
                          className="w-full px-3 py-2 rounded-xl border border-amber-300 bg-white text-xs text-slate-800 focus:outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 shadow-2xs"
                        />
                      </div>
                    )}

                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-slate-700">Keterangan / Alasan (Opsional)</label>
                      <input
                        type="text"
                        placeholder="Contoh: Dosen berhalangan di hari reguler, dimajukan"
                        value={temporaryReason}
                        onChange={(e) => setTemporaryReason(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-amber-300 bg-white text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 shadow-2xs"
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#334155]">Tipe Agenda</label>
                  <select
                    value={eventType}
                    onChange={e=>{
                      const value=e.target.value;
                      setEventType(value);
                      if (value==='deadline') setTemporaryType('Jadwal Ujian / Kuis');
                      else if (value==='other') setTemporaryType('Lainnya');
                      else if (['Jadwal Ujian / Kuis','Lainnya'].includes(temporaryType)) setTemporaryType('Jadwal Sementara');
                    }}
                    className="w-full px-3.5 py-2 rounded-xl border border-[#CBD5E1] text-xs text-[#0F172A] bg-white focus:outline-none focus:border-[#0F172A] focus:ring-2 focus:ring-[#0F172A]/10 shadow-2xs transition-all cursor-pointer"
                  >
                    <option value="class">Kuliah (Class)</option>
                    <option value="assignment">Tugas / Praktikum</option>
                    <option value="deadline">Deadline / Ujian</option>
                    <option value="other">Agenda Lainnya</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#334155]">Hari</label>
                  <select
                    value={eventDay}
                    disabled={isTemporary && temporaryScope==='specific_date'}
                    onChange={(e) => setEventDay(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-[#CBD5E1] text-xs text-[#0F172A] bg-white focus:outline-none focus:border-[#0F172A] focus:ring-2 focus:ring-[#0F172A]/10 shadow-2xs transition-all cursor-pointer"
                  >
                    {DAYS_OF_WEEK.map(d => (
                      <option key={d} value={d}>{d}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#334155]">Jam Mulai</label>
                  <input
                    type="time"
                    value={eventStartTime}
                    onChange={(e) => setEventStartTime(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] bg-white text-xs text-[#0F172A] focus:outline-none focus:border-[#0F172A] focus:ring-2 focus:ring-[#0F172A]/10 shadow-2xs transition-all"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#334155]">Jam Selesai</label>
                  <input
                    type="time"
                    value={eventEndTime}
                    onChange={(e) => setEventEndTime(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] bg-white text-xs text-[#0F172A] focus:outline-none focus:border-[#0F172A] focus:ring-2 focus:ring-[#0F172A]/10 shadow-2xs transition-all"
                  />
                </div>
              </div>

              {!validTime(draftSlot) && <p role="alert" className="text-sm text-rose-800">Jam selesai harus setelah jam mulai.</p>}
              {collisions.length>0 && <div role="alert" className="rounded-xl bg-amber-100 text-amber-950 text-sm p-3">
                <strong>Jadwal bentrok</strong>
                {collisions.map(s=><p key={s.id}>{s.title} · {s.temporaryDate || s.day} · {s.startTime}–{s.endTime}</p>)}
              </div>}
              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#334155]">Ruangan / Lab</label>
                <input
                  type="text"
                  placeholder="e.g. Lab Komputer 2"
                  value={eventRoom}
                  onChange={(e) => setEventRoom(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-[#CBD5E1] bg-white text-xs text-[#0F172A] placeholder-[#94A3B8] focus:outline-none focus:border-[#0F172A] focus:ring-2 focus:ring-[#0F172A]/10 shadow-2xs transition-all"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#334155]">Dosen Pengajar</label>
                  <input
                    type="text"
                    placeholder="e.g. Dr. Budi Santoso, M.Kom."
                    value={eventLecturer}
                    onChange={(e) => setEventLecturer(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-[#CBD5E1] bg-white text-xs text-[#0F172A] placeholder-[#94A3B8] focus:outline-none focus:border-[#0F172A] focus:ring-2 focus:ring-[#0F172A]/10 shadow-2xs transition-all"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#334155] flex items-center justify-between">
                    <span>No. WhatsApp Dosen</span>
                    <span className="text-[10px] text-[#64748B] font-normal">Opsional</span>
                  </label>
                  <div className="relative">
                    <Phone className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={13} />
                    <input
                      type="tel"
                      placeholder="e.g. 081234567890"
                      value={eventLecturerPhone}
                      onChange={(e) => setEventLecturerPhone(e.target.value)}
                      className="w-full pl-8 pr-3 py-2 rounded-xl border border-[#CBD5E1] bg-white text-xs text-[#0F172A] placeholder-[#94A3B8] focus:outline-none focus:border-[#0F172A] focus:ring-2 focus:ring-[#0F172A]/10 shadow-2xs transition-all font-mono"
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#334155]">Catatan Tambahan (Opsional)</label>
                <textarea
                  rows={2}
                  placeholder="e.g. Membawa laptop dan install Node.js..."
                  value={eventDesc}
                  onChange={(e) => setEventDesc(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-[#CBD5E1] bg-white text-xs text-[#0F172A] placeholder-[#94A3B8] focus:outline-none focus:border-[#0F172A] focus:ring-2 focus:ring-[#0F172A]/10 shadow-2xs transition-all"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#F1F5F9]">
                <button
                  type="button"
                  onClick={() => { setShowAddModal(false); setEditingSchedule(null); }}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-[#64748B] hover:bg-[#F1F5F9] cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-[#0F172A] text-white text-xs font-semibold hover:bg-[#1E293B] shadow-2xs transition-colors cursor-pointer"
                >
                  {editingSchedule ? 'Simpan Perubahan' : 'Simpan Jadwal'}
                </button>
              </div>
            </form>
          </div>
        </ModalPortal>
      )}

      {/* CONFIRM DELETE MODAL (In-App, Non-native) */}
      <ConfirmModal
        isOpen={Boolean(eventToDelete)}
        onClose={() => !isDeletingEvent && setEventToDelete(null)}
        onConfirm={handleConfirmDeleteEvent}
        title="Hapus Jadwal Kuliah?"
        message={`Jadwal "${eventToDelete?.course || eventToDelete?.title || ''}" akan dihapus permanen dari kelas.`}
        confirmText="Ya, Hapus Jadwal"
        cancelText="Batal"
        type="danger"
        isLoading={isDeletingEvent}
      />

    </div>
    {confirmation}
    </>
  );
}
