import AcademicCalendar from './AcademicCalendar';
import { examSlots } from '../utils/academicCalendar';
import { useNotificationTarget } from './useNotificationTarget';
import ScheduleWizard from './ScheduleWizard';
import Timetable from './Timetable';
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
  startCreate,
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
  // Calendar View State
  const [selectedCalendarDateStr, setSelectedCalendarDateStr] = useState(() => localDay());
  const exams = useMemo(()=>examSlots(currentClass?.uts?.examSchedule),[currentClass?.uts?.examSchedule]);
  const [selectedTaskDetail, setSelectedTaskDetail] = useState(null);
  // In-app Delete Confirmation Modal
  const [eventToDelete, setEventToDelete] = useState(null);
  const [isDeletingEvent, setIsDeletingEvent] = useState(false);

  const [view,setView] = useState('Agenda');
  const selectDate = setSelectedCalendarDateStr;

  const [selectedEvent, setSelectedEvent] = useState(null);
  useNotificationTarget(notificationTarget, schedules, setSelectedEvent);


  const role = currentClass?.userRole;
  const isOwner = !!currentUser?.uid && currentClass?.ownerId === currentUser?.uid;
  const isManager = canManageSchedule(role, isOwner);
  const [draft,setDraft] = useState(() => startCreate && isManager
    ? {kind:'regular', date:selectedCalendarDateStr, lecturer:currentClass?.lecturer} : null);
  const canDeleteSchedule = canDeleteAnything(role, isOwner);

  function handleStartEdit(schedule) {
    const info = parseLecturerInfo(schedule.lecturer || '', schedule.description || '', schedule.lecturerPhone || '');
    setDraft({date:selectedCalendarDateStr,event:{
      ...schedule, lecturer:info.lecturerName || schedule.lecturer || '',
      lecturerPhone:schedule.lecturerPhone || info.lecturerPhone || ''
    }});
    setSelectedEvent(null);
  }

  function startSchedule(kind, date=selectedCalendarDateStr, hour) {
    setDraft({kind,date,hour,lecturer:currentClass?.lecturer});
  }

  async function saveSchedule(payload) {
    if (draft.event) await onUpdateSchedule(draft.event.id,payload);
    else await onAddSchedule(payload);
    if (payload.temporaryDate) selectDate(payload.temporaryDate);
    toast.success(draft.event?'Jadwal diperbarui':'Jadwal ditambahkan');
    setDraft(null);
  }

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
        add={isManager ? temporary=>startSchedule(temporary?'temporary':'regular') : null}
      /> : view==='Tabel' ? <Timetable
        day={selectedCalendarDateStr} select={selectDate}
        schedules={schedules || []} tasks={tasks || []}
        openTask={setSelectedTaskDetail} openEvent={setSelectedEvent}
        agenda={id=>{selectDate(id);setView('Agenda');}}
        add={isManager ? temporary=>startSchedule(temporary?'temporary':'regular') : null}
        slot={isManager ? (w,hour)=>{
          selectDate(w.id);
          startSchedule('regular',w.id,hour);
        } : null}
      /> : <AcademicCalendar
        day={selectedCalendarDateStr} select={selectDate}
        tasks={tasks || []} schedules={schedules || []} exams={exams} user={currentUser}
        openEvent={setSelectedEvent} openTask={setSelectedTaskDetail}
        add={isManager ? startSchedule : null}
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

      {draft && isManager && <ScheduleWizard
        initial={draft} slots={[...(schedules || []),...exams]}
        close={()=>setDraft(null)} save={saveSchedule}
      />}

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
    </>
  );
}
