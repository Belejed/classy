import {conflicts,validTime} from '../utils/scheduleTools';
import WeeklyAgenda from './WeeklyAgenda';
import {localDay} from '../utils/taskStatus';
import { isTaskOverdue } from '../utils/taskStatus';
import React, { useState, useMemo } from 'react';
import { 
  Calendar, 
  CalendarDays,
  Clock, 
  MapPin, 
  Plus, 
  X, 
  Trash2, 
  ChevronLeft, 
  ChevronRight, 
  User, 
  BookOpen, 
  Info, 
  Edit2, 
  Phone, 
  MessageCircle,
  CheckCircle2,
  AlertTriangle,
  FileText,
  ArrowRight,
  ExternalLink,
  Filter,
  Check,
  Bookmark,
  Zap
} from 'lucide-react';
import toast from 'react-hot-toast';
import ModalPortal from './ModalPortal';
import ConfirmModal from './ConfirmModal';
import { parseLecturerInfo } from '../utils/db';
import { canManageSchedule, canDeleteAnything } from '../utils/permissions';

const DAYS_OF_WEEK = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'];
const DEFAULT_START_HOUR = 6;  // 06:00
const DEFAULT_END_HOUR = 18;   // 18:00
const COMPACT_HOUR_HEIGHT = 42; // px per hour (fits 06:00-18:00 completely within 1 screen without scrolling)

const COURSE_PALETTES = [
  {
    // 0. Emerald (Mint Green)
    bg: 'bg-emerald-50/90 hover:bg-emerald-100 text-emerald-950 border-l-4 border-l-emerald-600 border border-emerald-200/90 shadow-2xs',
    badge: 'bg-emerald-100 text-emerald-800 border border-emerald-200',
    dot: 'bg-emerald-600'
  },
  {
    // 1. Violet (Purple)
    bg: 'bg-violet-50/90 hover:bg-violet-100 text-violet-950 border-l-4 border-l-violet-600 border border-violet-200/90 shadow-2xs',
    badge: 'bg-violet-100 text-violet-800 border border-violet-200',
    dot: 'bg-violet-600'
  },
  {
    // 2. Amber (Warm Amber / Gold)
    bg: 'bg-amber-50/90 hover:bg-amber-100 text-amber-950 border-l-4 border-l-amber-600 border border-amber-200/90 shadow-2xs',
    badge: 'bg-amber-100 text-amber-800 border border-amber-200',
    dot: 'bg-amber-600'
  },
  {
    // 3. Sky (Cyan / Light Blue)
    bg: 'bg-sky-50/90 hover:bg-sky-100 text-sky-950 border-l-4 border-l-sky-600 border border-sky-200/90 shadow-2xs',
    badge: 'bg-sky-100 text-sky-800 border border-sky-200',
    dot: 'bg-sky-600'
  },
  {
    // 4. Rose (Coral Pink)
    bg: 'bg-rose-50/90 hover:bg-rose-100 text-rose-950 border-l-4 border-l-rose-600 border border-rose-200/90 shadow-2xs',
    badge: 'bg-rose-100 text-rose-800 border border-rose-200',
    dot: 'bg-rose-600'
  },
  {
    // 5. Orange (Terracotta / Warm Orange)
    bg: 'bg-orange-50/90 hover:bg-orange-100 text-orange-950 border-l-4 border-l-orange-600 border border-orange-200/90 shadow-2xs',
    badge: 'bg-orange-100 text-orange-800 border border-orange-200',
    dot: 'bg-orange-600'
  },
  {
    // 6. Teal (Aqua Teal)
    bg: 'bg-teal-50/90 hover:bg-teal-100 text-teal-950 border-l-4 border-l-teal-600 border border-teal-200/90 shadow-2xs',
    badge: 'bg-teal-100 text-teal-800 border border-teal-200',
    dot: 'bg-teal-600'
  },
  {
    // 7. Indigo (Royal Indigo)
    bg: 'bg-indigo-50/90 hover:bg-indigo-100 text-indigo-950 border-l-4 border-l-indigo-600 border border-indigo-200/90 shadow-2xs',
    badge: 'bg-indigo-100 text-indigo-800 border border-indigo-200',
    dot: 'bg-indigo-600'
  },
  {
    // 8. Fuchsia (Bright Fuchsia)
    bg: 'bg-fuchsia-50/90 hover:bg-fuchsia-100 text-fuchsia-950 border-l-4 border-l-fuchsia-600 border border-fuchsia-200/90 shadow-2xs',
    badge: 'bg-fuchsia-100 text-fuchsia-800 border border-fuchsia-200',
    dot: 'bg-fuchsia-600'
  },
  {
    // 9. Blue (Classic Blue)
    bg: 'bg-blue-50/90 hover:bg-blue-100 text-blue-950 border-l-4 border-l-blue-600 border border-blue-200/90 shadow-2xs',
    badge: 'bg-blue-100 text-blue-800 border border-blue-200',
    dot: 'bg-blue-600'
  }
];


const hasUserSubmitted = (task, user) => {
  if (!task?.submissions || !Array.isArray(task.submissions)) return false;
  const uid = user?.uid || user?.id;
  const email = (user?.email || '').toLowerCase().trim();
  const name = (user?.displayName || '').toLowerCase().trim();

  return task.submissions.some(s => {
    if (uid && s.userId === uid) return true;
    if (email && ((s.userEmail && s.userEmail.toLowerCase().trim() === email) || (s.email && s.email.toLowerCase().trim() === email))) return true;
    if (name && s.userName && s.userName.toLowerCase().trim() === name) return true;

    if (Array.isArray(s.groupMembers)) {
      return s.groupMembers.some(m => {
        const mUid = m.userId || m.uid || m.id;
        const mEmail = (m.userEmail || m.email || '').toLowerCase().trim();
        const mName = (m.userName || m.name || '').toLowerCase().trim();
        return (uid && mUid === uid) || (email && mEmail === email) || (name && mName === name);
      });
    }
    return false;
  });
};

const getTaskDayOfWeek = (dueDate) => {
  if (!dueDate) return null;
  try {
    const [y, m, d] = dueDate.split('-').map(Number);
    const date = new Date(y, m - 1, d);
    const idx = (date.getDay() + 6) % 7;
    return DAYS_OF_WEEK[idx];
  } catch {
    return null;
  }
};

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
  const [calendarDate, setCalendarDate] = useState(() => new Date());
  const [selectedCalendarDateStr, setSelectedCalendarDateStr] = useState(() => {
    const today = new Date();
    const y = today.getFullYear();
    const m = String(today.getMonth() + 1).padStart(2, '0');
    const d = String(today.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  });
  const [calendarFilter, setCalendarFilter] = useState('all'); // 'all' | 'tasks' | 'classes'
  const [selectedTaskDetail, setSelectedTaskDetail] = useState(null);
  const [mobileTab, setMobileTab] = useState('agenda'); // 'agenda' | 'table'

  // In-app Delete Confirmation Modal
  const [eventToDelete, setEventToDelete] = useState(null);
  const [isDeletingEvent, setIsDeletingEvent] = useState(false);

  const calYear = calendarDate.getFullYear();
  const calMonth = calendarDate.getMonth(); // 0-indexed

  const handlePrevMonth = () => {
    setCalendarDate(new Date(calYear, calMonth - 1, 1));
  };
  const handleNextMonth = () => {
    setCalendarDate(new Date(calYear, calMonth + 1, 1));
  };
  const handleGoToday = () => {
    const today = new Date();
    setCalendarDate(today);
    const y = today.getFullYear();
    const m = String(today.getMonth() + 1).padStart(2, '0');
    const d = String(today.getDate()).padStart(2, '0');
    setSelectedCalendarDateStr(`${y}-${m}-${d}`);
  };

  const calendarGrid = useMemo(() => {
    const firstDayIndex = new Date(calYear, calMonth, 1).getDay();
    const startOffset = (firstDayIndex + 6) % 7; // 0 for Monday, 6 for Sunday

    const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
    const daysInPrevMonth = new Date(calYear, calMonth, 0).getDate();

    const todayObj = new Date();
    const todayStr = `${todayObj.getFullYear()}-${String(todayObj.getMonth() + 1).padStart(2, '0')}-${String(todayObj.getDate()).padStart(2, '0')}`;

    const cells = [];

    // 1. Prev month trailing days
    for (let i = startOffset - 1; i >= 0; i--) {
      const dayNum = daysInPrevMonth - i;
      const prevDate = new Date(calYear, calMonth - 1, dayNum);
      const dateStr = `${prevDate.getFullYear()}-${String(prevDate.getMonth() + 1).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
      const dayName = DAYS_OF_WEEK[(prevDate.getDay() + 6) % 7];
      cells.push({
        dateNum: dayNum,
        dateStr,
        dayName,
        isCurrentMonth: false,
        isToday: dateStr === todayStr
      });
    }

    // 2. Current month days
    for (let day = 1; day <= daysInMonth; day++) {
      const dateStr = `${calYear}-${String(calMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const dayIndex = (new Date(calYear, calMonth, day).getDay() + 6) % 7;
      const dayName = DAYS_OF_WEEK[dayIndex];
      cells.push({
        dateNum: day,
        dateStr,
        dayName,
        isCurrentMonth: true,
        isToday: dateStr === todayStr
      });
    }

    // 3. Next month leading days (to fill 35 or 42 grid slots)
    const targetLength = cells.length > 35 ? 42 : 35;
    let nextDay = 1;
    while (cells.length < targetLength) {
      const nextDate = new Date(calYear, calMonth + 1, nextDay);
      const dateStr = `${nextDate.getFullYear()}-${String(nextDate.getMonth() + 1).padStart(2, '0')}-${String(nextDay).padStart(2, '0')}`;
      const dayName = DAYS_OF_WEEK[(nextDate.getDay() + 6) % 7];
      cells.push({
        dateNum: nextDay,
        dateStr,
        dayName,
        isCurrentMonth: false,
        isToday: dateStr === todayStr
      });
      nextDay++;
    }

    return cells;
  }, [calYear, calMonth]);

  const selectedDateTasks = useMemo(() => {
    return (tasks || []).filter(t => t.dueDate === selectedCalendarDateStr);
  }, [tasks, selectedCalendarDateStr]);

  const selectedDateDayName = useMemo(() => {
    if (!selectedCalendarDateStr) return 'Senin';
    try {
      const [y, m, d] = selectedCalendarDateStr.split('-').map(Number);
      const date = new Date(y, m - 1, d);
      return DAYS_OF_WEEK[(date.getDay() + 6) % 7];
    } catch {
      return 'Senin';
    }
  }, [selectedCalendarDateStr]);

  const selectedDateClasses = useMemo(() => {
    return (schedules || []).filter(s => {
      if (s.isTemporary && s.temporaryDate) {
        return s.temporaryDate === selectedCalendarDateStr;
      }
      return s.day === selectedDateDayName && !s.temporaryDate;
    });
  }, [schedules, selectedCalendarDateStr, selectedDateDayName]);

  // Current Day & Time calculation
  const todayIndex = (new Date().getDay() + 6) % 7; // 0 = Senin, 6 = Minggu
  const todayDayName = DAYS_OF_WEEK[todayIndex] || 'Senin';
  const selectedDay = selectedDateDayName;
  const [agenda,setAgenda] = useState(true);
  
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingSchedule, setEditingSchedule] = useState(null);

  // Filter state for schedule view: 'all' | 'regular' | 'temporary'
  const [scheduleTypeFilter, setScheduleTypeFilter] = useState('all');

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

  const temporaryCount = useMemo(() => (schedules || []).filter(s => s.isTemporary).length, [schedules]);
  const regularCount = useMemo(() => (schedules || []).filter(s => !s.isTemporary).length, [schedules]);

  const role = currentClass?.userRole;
  const isOwner = currentClass?.ownerId === currentUser?.uid;
  const isManager = canManageSchedule(role, isOwner);
  const canDeleteSchedule = canDeleteAnything(role, isOwner);

  // Dynamic schedule boundaries to fit cleanly on 1 screen without unnecessary vertical scrolling
  const { startHour, endHour } = useMemo(() => {
    let minH = DEFAULT_START_HOUR;
    let maxH = DEFAULT_END_HOUR;

    (schedules || []).forEach(s => {
      if (s.startTime) {
        const [h] = s.startTime.split(':').map(Number);
        if (!isNaN(h) && h < minH) minH = Math.max(6, h);
      }
      if (s.endTime) {
        const [h, m] = s.endTime.split(':').map(Number);
        if (!isNaN(h)) {
          const ceilH = m > 0 ? h + 1 : h;
          if (ceilH > maxH) maxH = Math.min(22, ceilH);
        }
      }
    });

    return { startHour: minH, endHour: maxH };
  }, [schedules]);

  const hoursArray = useMemo(() => {
    return Array.from({ length: endHour - startHour }, (_, i) => startHour + i);
  }, [startHour, endHour]);

  const totalMinutes = useMemo(() => {
    return Math.max((endHour - startHour) * 60, 60);
  }, [startHour, endHour]);

  // Real-time current time indicator
  const now = new Date();
  const currentHour = now.getHours();
  const currentMinute = now.getMinutes();
  const isWithinScheduleHours = currentHour >= startHour && currentHour < endHour;
  const currentTimeTopPercent = isWithinScheduleHours 
    ? (((currentHour - startHour) * 60 + currentMinute) / totalMinutes) * 100 
    : null;

  // Calculate top offset and height for events on the time grid (percentage-based to fill full screen)
  const calculatePosition = (startTimeStr, endTimeStr) => {
    const [rawStartH, rawStartM] = String(startTimeStr || '08:00').split(':').map(Number);
    const [rawEndH, rawEndM] = String(endTimeStr || '09:40').split(':').map(Number);

    const startH = isNaN(rawStartH) ? 8 : rawStartH;
    const startM = isNaN(rawStartM) ? 0 : rawStartM;
    const endH = isNaN(rawEndH) ? 10 : rawEndH;
    const endM = isNaN(rawEndM) ? 0 : rawEndM;

    const startMinutes = Math.max(startH * 60 + startM, startHour * 60);
    const endMinutes = Math.min(endH * 60 + endM, endHour * 60);

    const topOffsetMinutes = startMinutes - (startHour * 60);
    const durationMinutes = Math.max(endMinutes - startMinutes, 25);

    const top = `${(topOffsetMinutes / totalMinutes) * 100}%`;
    const height = `${Math.max((durationMinutes / totalMinutes) * 100, 5.5)}%`;

    return { top, height };
  };

  const getEventTypeStyles = (evt) => {
    const type = typeof evt === 'string' ? evt : evt?.type;
    const title = typeof evt === 'object' ? (evt.title || evt.course || evt.subject || evt.code || '') : '';
    const code = typeof evt === 'object' ? (evt.code || '') : '';

    if (type === 'deadline') {
      return {
        bg: 'bg-rose-50 hover:bg-rose-100/90 text-rose-950 border-l-4 border-l-rose-600 border border-rose-200 shadow-2xs',
        badge: 'bg-rose-200/80 text-rose-900',
        dot: 'bg-rose-600'
      };
    }
    if (type === 'assignment') {
      return {
        bg: 'bg-amber-50 hover:bg-amber-100/90 text-amber-950 border-l-4 border-l-amber-600 border border-amber-200 shadow-2xs',
        badge: 'bg-amber-200/80 text-amber-900',
        dot: 'bg-amber-600'
      };
    }

    // Direct distinctive color assignment per course
    const lower = (title + ' ' + code).toLowerCase();
    if (lower.includes('manajemen') || lower.includes('b10pra11')) {
      return COURSE_PALETTES[0]; // Emerald
    }
    if (lower.includes('inovasi') || lower.includes('bisnis') || lower.includes('b10pbi11')) {
      return COURSE_PALETTES[7]; // Indigo
    }
    if (lower.includes('akuntansi') || lower.includes('b10pak11')) {
      return COURSE_PALETTES[2]; // Amber
    }
    if (lower.includes('transportasi') || lower.includes('b10ptr11')) {
      return COURSE_PALETTES[3]; // Sky
    }
    if (lower.includes('logistik') || lower.includes('b10plo11')) {
      return COURSE_PALETTES[5]; // Orange
    }
    if (lower.includes('matematika') || lower.includes('b10mte11')) {
      return COURSE_PALETTES[1]; // Violet
    }
    if (lower.includes('mikro') || lower.includes('b10emi11')) {
      return COURSE_PALETTES[6]; // Teal
    }
    if (lower.includes('pancasila') || lower.includes('b10ppa11')) {
      return COURSE_PALETTES[4]; // Rose
    }

    // Deterministic hash fallback for any other course
    let hash = 0;
    const str = title || code || type || 'class';
    for (let i = 0; i < str.length; i++) {
      hash = ((hash << 5) - hash) + str.charCodeAt(i) * (i + 1);
      hash |= 0;
    }
    return COURSE_PALETTES[Math.abs(hash) % COURSE_PALETTES.length];
  };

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
    setTemporaryType(isTempOverride ? 'Kuliah Pengganti' : 'Kuliah Pengganti');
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

  const handleOpenAddAtSlot = (dayName, hour) => {
    if (!isManager) return;
    const formattedHour = String(hour).padStart(2, '0');
    const nextHour = String(hour + 2).padStart(2, '0');
    handleOpenAdd(dayName, `${formattedHour}:00`, `${nextHour}:00`);
  };

  const draftSlot = {
    day:eventDay, startTime:eventStartTime, endTime:eventEndTime,
    temporaryDate:isTemporary && temporaryScope==='specific_date' ? temporaryDate : null
  };
  const collisions = showAddModal ? conflicts(schedules || [],draftSlot,editingSchedule?.id) : [];

  const handleFormSubmit = async (e) => {
    e.preventDefault();
    if (!eventTitle.trim()) {
      toast.error('Judul mata kuliah / agenda wajib diisi');
      return;
    }
    if (!validTime(draftSlot)) return toast.error('Jam selesai harus setelah jam mulai.');
    if (collisions.length && !window.confirm('Bentrok dengan '+collisions.map(s=>s.title).join(', ')+'. Tetap simpan jadwal?')) return;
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
    } catch (err) {
      toast.error('Gagal menghapus jadwal');
    } finally {
      setIsDeletingEvent(false);
    }
  };

  return (
    <div className="space-y-3 font-sans">
      
      <div className="flex justify-between items-center flex-wrap gap-2">
        <h2 className="text-xl font-bold text-slate-900">Jadwal kuliah</h2>
        <div className="wa-filter">
          <button aria-pressed={agenda} onClick={()=>setAgenda(true)}>Agenda</button>
          <button aria-pressed={!agenda} onClick={()=>setAgenda(false)}>Kalender & tabel</button>
        </div>
      </div>
      {agenda ? <WeeklyAgenda uid={currentUser.uid} classId={currentClass.id} day={selectedCalendarDateStr}
        select={date=>{setSelectedCalendarDateStr(localDay(date));setCalendarDate(date);}}
        schedules={schedules || []} tasks={tasks || []}
        openTask={setSelectedTaskDetail} openEvent={setSelectedEvent}
        submitted={task=>hasUserSubmitted(task,currentUser)}
        add={isManager ? temporary=>handleOpenAdd(selectedDay,undefined,undefined,temporary) : null}
      /> : <>
      {/* Top Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2.5 border-b border-[#E2E8F0]">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-xl font-bold tracking-tight text-[#0F172A]">Kalender & tabel mingguan</h2>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200 whitespace-nowrap shrink-0">
              {String(startHour).padStart(2, '0')}:00 – {String(endHour).padStart(2, '0')}:00 WIB
            </span>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 whitespace-nowrap shrink-0">
              {regularCount} Jadwal Reguler
            </span>
            {temporaryCount > 0 && (
              <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-300 whitespace-nowrap shrink-0 inline-flex items-center gap-1 animate-pulse">
                <Zap size={10} className="text-amber-600 fill-amber-500" />
                {temporaryCount} Jadwal Sementara
              </span>
            )}
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 whitespace-nowrap shrink-0">
              {(tasks || []).length} Tenggat Tugas
            </span>
          </div>
          <p className="text-xs text-[#64748B] mt-0.5">
            Jadwal perkuliahan mingguan, jadwal sementara / kuliah pengganti, dan kalender tenggat tugas kuliah dalam 1 layar.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          {/* Filter Pills for Schedule Type */}
          <div className="flex items-center p-0.5 rounded-xl bg-slate-100 border border-slate-200 text-xs">
            <button
              type="button"
              onClick={() => setScheduleTypeFilter('all')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all cursor-pointer ${
                scheduleTypeFilter === 'all'
                  ? 'bg-white text-[#0F172A] shadow-2xs font-bold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Semua
            </button>
            <button
              type="button"
              onClick={() => setScheduleTypeFilter('regular')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all cursor-pointer ${
                scheduleTypeFilter === 'regular'
                  ? 'bg-white text-[#0F172A] shadow-2xs font-bold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Reguler
            </button>
            <button
              type="button"
              onClick={() => setScheduleTypeFilter('temporary')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all cursor-pointer flex items-center gap-1 ${
                scheduleTypeFilter === 'temporary'
                  ? 'bg-amber-500 text-white shadow-2xs font-bold'
                  : 'text-amber-800 hover:text-amber-950'
              }`}
            >
              <span>⚡ Sementara</span>
              {temporaryCount > 0 && (
                <span className={`text-[9px] px-1 rounded-full ${scheduleTypeFilter === 'temporary' ? 'bg-amber-600 text-white' : 'bg-amber-200 text-amber-900'}`}>
                  {temporaryCount}
                </span>
              )}
            </button>
          </div>

          {/* Add Buttons for Komti / Lecturer */}
          {isManager && (
            <div className="flex items-center gap-1.5 w-full sm:w-auto">
              <button
                onClick={() => handleOpenAdd(selectedDay, undefined, undefined, true)}
                className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold shadow-2xs transition-colors shrink-0 cursor-pointer min-h-[36px]"
                title="Tambah Jadwal Sementara atau Kuliah Pengganti"
              >
                <Clock size={13} />
                <span>+ Jadwal Sementara</span>
              </button>
              <button
                onClick={() => handleOpenAdd(selectedDay, undefined, undefined, false)}
                className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0F172A] text-white text-xs font-semibold hover:bg-[#1E293B] shadow-2xs transition-colors shrink-0 cursor-pointer min-h-[36px]"
              >
                <Plus size={13} />
                <span>+ Jadwal Reguler</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Mobile View Mode Switcher (Agenda vs Timetable) */}
      <div className="lg:hidden flex items-center p-1 rounded-2xl bg-slate-100 border border-[#E2E8F0] shadow-2xs">
        <button
          type="button"
          onClick={() => setMobileTab('agenda')}
          className={`flex-1 py-2 rounded-xl text-xs font-bold transition-all text-center cursor-pointer ${
            mobileTab === 'agenda' 
              ? 'bg-[#0F172A] text-white shadow-2xs' 
              : 'text-[#64748B] hover:text-[#0F172A]'
          }`}
        >
          📋 Agenda & Hari Ini
        </button>
        <button
          type="button"
          onClick={() => setMobileTab('table')}
          className={`flex-1 py-2 rounded-xl text-xs font-bold transition-all text-center cursor-pointer ${
            mobileTab === 'table' 
              ? 'bg-[#0F172A] text-white shadow-2xs' 
              : 'text-[#64748B] hover:text-[#0F172A]'
          }`}
        >
          🗓️ Tabel Mingguan
        </button>
      </div>

      {/* UNIFIED 1-SCREEN LAYOUT: LEFT SIDEBAR & RIGHT MAIN */}
      <div className="flex flex-col lg:flex-row gap-4 items-start w-full">

        {/* LEFT SIDEBAR: MINI-CALENDAR & SELECTED DATE AGENDA */}
        <div className={`w-full lg:w-[320px] xl:w-[340px] shrink-0 space-y-4 ${mobileTab === 'agenda' ? 'block' : 'hidden lg:block'}`}>
          
          {/* Card 1: Compact Mini-Calendar Widget */}
          <div className="bg-white border border-[#E2E8F0] rounded-2xl p-4 shadow-2xs space-y-3.5">
            {/* Header: Month & Year Navigator */}
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#F1F5F9]">
              <div className="flex items-center gap-1.5">
                <div className="flex items-center rounded-xl border border-[#CBD5E1] bg-slate-50 p-0.5">
                  <button
                    onClick={handlePrevMonth}
                    className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-[#475569] hover:text-[#0F172A] hover:bg-white transition-colors cursor-pointer"
                    title="Bulan Sebelumnya"
                  >
                    <ChevronLeft size={16} />
                  </button>
                  <button
                    onClick={handleNextMonth}
                    className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-[#475569] hover:text-[#0F172A] hover:bg-white transition-colors cursor-pointer"
                    title="Bulan Berikutnya"
                  >
                    <ChevronRight size={16} />
                  </button>
                </div>
                <h4 className="font-bold text-sm text-[#0F172A]">
                  {MONTH_NAMES_ID[calMonth]} {calYear}
                </h4>
              </div>

              <button
                onClick={handleGoToday}
                className="px-3 py-1.5 min-h-[36px] flex items-center justify-center rounded-xl text-[11px] font-semibold bg-slate-100 hover:bg-slate-200 text-[#0F172A] border border-slate-200 transition-colors cursor-pointer active:scale-95"
              >
                Hari Ini
              </button>
            </div>

            {/* Filter Pills */}
            <div className="flex items-center p-1 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] text-xs gap-1">
              <button
                onClick={() => setCalendarFilter('all')}
                className={`flex-1 py-1.5 min-h-[34px] rounded-lg font-semibold transition-colors cursor-pointer text-center text-[11px] flex items-center justify-center ${
                  calendarFilter === 'all' ? 'bg-[#0F172A] text-white shadow-2xs' : 'text-[#64748B] hover:text-[#0F172A]'
                }`}
              >
                Semua
              </button>
              <button
                onClick={() => setCalendarFilter('tasks')}
                className={`flex-1 py-1.5 min-h-[34px] rounded-lg font-semibold transition-colors cursor-pointer text-center text-[11px] flex items-center justify-center gap-1 ${
                  calendarFilter === 'tasks' ? 'bg-rose-600 text-white shadow-2xs' : 'text-rose-700 hover:bg-rose-50'
                }`}
              >
                <span>📝 Tugas</span>
                <span className="text-[10px] px-1 rounded-full bg-rose-100 text-rose-800 font-bold">
                  {(tasks || []).length}
                </span>
              </button>
              <button
                onClick={() => setCalendarFilter('classes')}
                className={`flex-1 py-1.5 min-h-[34px] rounded-lg font-semibold transition-colors cursor-pointer text-center text-[11px] flex items-center justify-center gap-1 ${
                  calendarFilter === 'classes' ? 'bg-indigo-600 text-white shadow-2xs' : 'text-indigo-700 hover:bg-indigo-50'
                }`}
              >
                <span>📚 Kuliah</span>
                <span className="text-[10px] px-1 rounded-full bg-indigo-100 text-indigo-800 font-bold">
                  {(schedules || []).length}
                </span>
              </button>
            </div>

            {/* Mini Calendar Month Grid */}
            <div className="space-y-1">
              {/* 7 Days Header */}
              <div className="grid grid-cols-7 text-center">
                {DAYS_OF_WEEK.map((dayName) => (
                  <div key={dayName} className="py-1 text-[11px] font-bold text-[#64748B]">
                    {dayName.slice(0, 3)}
                  </div>
                ))}
              </div>

              {/* Grid of Days (Compact aspect-square cells) */}
              <div className="grid grid-cols-7 gap-1">
                {calendarGrid.map((cell, idx) => {
                  const cellTasks = (tasks || []).filter(t => t.dueDate === cell.dateStr);
                  const cellClasses = (schedules || []).filter(s => {
                    if (s.isTemporary && s.temporaryDate) {
                      return s.temporaryDate === cell.dateStr;
                    }
                    return s.day === cell.dayName && !s.temporaryDate;
                  });

                  const hasTasks = cellTasks.length > 0 && (calendarFilter === 'all' || calendarFilter === 'tasks');
                  const hasClasses = cellClasses.length > 0 && (calendarFilter === 'all' || calendarFilter === 'classes');
                  const hasTempClasses = cellClasses.some(s => s.isTemporary);
                  const isSelected = cell.dateStr === selectedCalendarDateStr;

                  return (
                    <button
                      key={cell.dateStr + '_' + idx}
                      type="button"
                      onClick={() => setSelectedCalendarDateStr(cell.dateStr)}
                      className={`aspect-square w-full rounded-xl flex flex-col items-center justify-center relative transition-all cursor-pointer text-xs font-semibold ${
                        isSelected
                          ? 'bg-[#0F172A] text-white shadow-xs font-bold ring-2 ring-[#0F172A]/30 scale-[1.03] z-10'
                          : cell.isToday
                          ? 'bg-sky-50 text-sky-700 font-bold border border-sky-300'
                          : cell.isCurrentMonth
                          ? 'text-[#1E293B] hover:bg-slate-100'
                          : 'text-[#CBD5E1] hover:bg-slate-50'
                      }`}
                      title={`${cell.dayName}, ${cell.dateStr}${cellTasks.length ? ` (${cellTasks.length} tugas)` : ''}${cellClasses.length ? ` (${cellClasses.length} perkuliahan)` : ''}`}
                    >
                      <span className="leading-none">{cell.dateNum}</span>
                      
                      {/* Colored Indicator Dots */}
                      <div className="flex items-center gap-0.5 h-1.5 mt-1">
                        {hasTasks && (
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              isSelected ? 'bg-rose-400' : 'bg-rose-500'
                            }`}
                          />
                        )}
                        {hasTempClasses ? (
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              isSelected ? 'bg-amber-300' : 'bg-amber-500'
                            }`}
                            title="Ada Jadwal Sementara"
                          />
                        ) : hasClasses ? (
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              isSelected ? 'bg-indigo-300' : 'bg-indigo-500'
                            }`}
                          />
                        ) : null}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Bottom Legend */}
            <div className="pt-2.5 border-t border-[#F1F5F9] flex flex-wrap items-center justify-between text-[11px] text-[#64748B] gap-2">
              <div className="flex items-center gap-2.5 flex-wrap">
                <span className="flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-rose-500 inline-block" />
                  <span>Tugas</span>
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-indigo-500 inline-block" />
                  <span>Kuliah</span>
                </span>
                <span className="flex items-center gap-1 font-semibold text-amber-800">
                  <span className="w-2 h-2 rounded-full bg-amber-500 inline-block" />
                  <span>Sementara</span>
                </span>
              </div>
              <span className="text-[10px] text-[#94A3B8]">Pilih tanggal</span>
            </div>
          </div>

          {/* Card 2: Selected Date Agenda Details */}
          <div className="bg-white border border-[#E2E8F0] rounded-2xl p-4 shadow-2xs space-y-3">
            {/* Header */}
            <div className="pb-2.5 border-b border-[#F1F5F9] space-y-1.5">
              {/* Top Row: Tag Label & Badges */}
              <div className="flex items-center justify-between gap-2">
                <span className="text-[9px] font-extrabold uppercase tracking-wider text-[#94A3B8] px-1.5 py-0.5 rounded bg-slate-100 shrink-0">
                  Agenda Terpilih
                </span>
                <div className="flex items-center gap-1.5 text-[10px] shrink-0">
                  <span className="px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 font-bold border border-rose-200 whitespace-nowrap shrink-0 inline-flex items-center gap-1">
                    {selectedDateTasks.length} Tugas
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 font-bold border border-indigo-200 whitespace-nowrap shrink-0 inline-flex items-center gap-1">
                    {selectedDateClasses.length} Kuliah
                  </span>
                </div>
              </div>

              {/* Full-width Date Title: Never truncated */}
              <h4 className="font-bold text-xs sm:text-sm text-[#0F172A] flex items-center gap-1.5 leading-snug">
                <Calendar size={13} className="text-[#0F172A] shrink-0" />
                <span>{formatDateIndonesian(selectedCalendarDateStr)}</span>
              </h4>
            </div>

            {/* Scrollable list of tasks and classes for selected date */}
            <div className="space-y-3 max-h-[380px] overflow-y-auto custom-scrollbar pr-1">
              {/* Tenggat Tugas */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h5 className="font-bold text-[11px] uppercase tracking-wider text-rose-700 flex items-center gap-1">
                    <span>📝 Tenggat Tugas</span>
                    <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-rose-100 font-bold">
                      {selectedDateTasks.length}
                    </span>
                  </h5>
                </div>

                {selectedDateTasks.length === 0 ? (
                  <div className="p-3 rounded-xl border border-dashed border-[#CBD5E1] text-center bg-[#F8FAFC]">
                    <p className="text-[11px] font-medium text-[#64748B]">Tidak ada tugas jatuh tempo</p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {selectedDateTasks.map((t) => {
                      const isOverdue = isTaskOverdue(t.dueDate, t.dueTime);
                      const isSubmitted = hasUserSubmitted(t, currentUser);

                      return (
                        <div
                          key={t.id}
                          onClick={() => setSelectedTaskDetail(t)}
                          className={`p-2.5 rounded-xl border transition-all space-y-1.5 cursor-pointer hover:shadow-2xs ${
                            isSubmitted
                              ? 'bg-emerald-50/40 border-emerald-200'
                              : isOverdue
                              ? 'bg-rose-50/40 border-rose-300'
                              : 'bg-amber-50/40 border-amber-200'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              {t.course && (
                                <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-white border border-[#CBD5E1] text-[#475569] truncate inline-block">
                                  {t.course}
                                </span>
                              )}
                              <h6 className="font-bold text-xs text-[#0F172A] mt-0.5 line-clamp-2 leading-snug">{t.title}</h6>
                            </div>

                            <div className="shrink-0">
                              {isSubmitted ? (
                                <span className="text-[9px] font-bold px-1.5 py-0.2 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200 flex items-center gap-0.5">
                                  <Check size={9} />
                                  <span>Sudah</span>
                                </span>
                              ) : isOverdue ? (
                                <span className="text-[9px] font-bold px-1.5 py-0.2 rounded-full bg-rose-100 text-rose-800 border border-rose-200 flex items-center gap-0.5">
                                  <AlertTriangle size={9} />
                                  <span>Terlewat</span>
                                </span>
                              ) : (
                                <span className="text-[9px] font-bold px-1.5 py-0.2 rounded-full bg-amber-100 text-amber-800 border border-amber-200">
                                  Belum
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center justify-between text-[11px] text-[#64748B] pt-0.5">
                            <span className="flex items-center gap-1 font-mono">
                              <Clock size={11} className="text-[#94A3B8]" />
                              <span>{t.dueTime || '23:59'} WIB</span>
                            </span>

                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                if (onNavigateToTask) {
                                  onNavigateToTask(t.id);
                                }
                              }}
                              className="px-2 py-0.5 rounded-lg bg-[#0F172A] text-white text-[10px] font-semibold hover:bg-[#1E293B] flex items-center gap-1 transition-colors cursor-pointer"
                            >
                              <span>Buka</span>
                              <ArrowRight size={10} />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Jadwal Kuliah */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h5 className="font-bold text-[11px] uppercase tracking-wider text-indigo-700 flex items-center gap-1">
                    <span>📚 Jadwal Kuliah ({selectedDateDayName})</span>
                    <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-indigo-100 font-bold">
                      {selectedDateClasses.length}
                    </span>
                  </h5>
                </div>

                {selectedDateClasses.length === 0 ? (
                  <div className="p-3 rounded-xl border border-dashed border-[#CBD5E1] text-center bg-[#F8FAFC]">
                    <p className="text-[11px] font-medium text-[#64748B]">Tidak ada jadwal perkuliahan</p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {selectedDateClasses
                      .sort((a, b) => (a.startTime || '00:00').localeCompare(b.startTime || '00:00'))
                      .map((cls) => {
                        const styles = getEventTypeStyles(cls);
                        return (
                          <div
                            key={cls.id}
                            onClick={() => setSelectedEvent(cls)}
                            className={`p-2.5 rounded-xl border transition-all space-y-1.5 cursor-pointer hover:shadow-2xs ${styles.bg} ${cls.isTemporary ? 'ring-2 ring-amber-400/80 border-dashed' : ''}`}
                          >
                            <div className="flex items-center justify-between gap-1.5 flex-wrap">
                              <span className="font-mono text-[11px] font-bold px-1.5 py-0.2 rounded bg-white border border-[#CBD5E1]">
                                {cls.startTime} – {cls.endTime}
                              </span>
                              <div className="flex items-center gap-1">
                                {cls.isTemporary && (
                                  <span className="text-[9px] font-extrabold px-1.5 py-0.2 rounded bg-amber-500 text-white shadow-2xs inline-flex items-center gap-0.5">
                                    ⚡ {cls.temporaryType || 'Sementara'}
                                  </span>
                                )}
                                <span className={`text-[9px] font-bold px-1.5 py-0.2 rounded uppercase ${styles.badge}`}>
                                  {cls.code || cls.type}
                                </span>
                              </div>
                            </div>

                            <h6 className="font-bold text-xs text-[#0F172A] leading-snug">{cls.title || cls.course}</h6>

                            {cls.isTemporary && cls.temporaryReason && (
                              <p className="text-[10px] text-amber-900 bg-amber-100/80 px-1.5 py-0.5 rounded border border-amber-200 line-clamp-2">
                                <span className="font-bold">Ket:</span> {cls.temporaryReason}
                              </p>
                            )}

                            <div className="flex items-center gap-2.5 text-[10px] opacity-85">
                              {cls.room && <span className="flex items-center gap-1"><MapPin size={10} /> {cls.room}</span>}
                              {cls.lecturer && <span className="flex items-center gap-1 truncate"><User size={10} /> {cls.lecturer.split(',')[0]}</span>}
                            </div>
                          </div>
                        );
                      })}
                  </div>
                )}
              </div>
            </div>
          </div>

        </div>

        {/* RIGHT MAIN AREA: TIMETABLE JAM GRID */}
        <div className={`flex-1 min-w-0 w-full bg-white border border-[#E2E8F0] rounded-2xl shadow-2xs overflow-hidden ${
          mobileTab === 'table' ? 'block' : 'hidden lg:block'
        }`}>
          {/* Mobile Scroll Hint */}
          <div className="lg:hidden px-3.5 py-2 bg-amber-50/70 border-b border-amber-200/60 flex items-center justify-between text-[11px] text-amber-900 font-medium">
            <span>👉 Geser ke samping (scroll) untuk melihat jadwal hari lainnya</span>
            <span className="font-bold text-amber-700">Senin - Minggu</span>
          </div>
          
          {/* Scrollable Container with horizontal scroll on mobile/tablet */}
          <div className="overflow-x-auto custom-scrollbar w-full">
            <div className="min-w-[880px]">
              
              {/* Table Header: Days of the Week */}
              <div className="grid grid-cols-8 border-b border-[#E2E8F0] bg-[#F8FAFC]">
                
                {/* Top-Left Corner (Time marker label) */}
                <div className="p-2.5 border-r border-[#E2E8F0] flex flex-col items-center justify-center text-center">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#475569]">
                    Jam
                  </span>
                  <span className="text-[10px] text-[#94A3B8]">WIB</span>
                </div>

                {/* 7 Days Columns */}
                {DAYS_OF_WEEK.map((dayName) => {
                  const isToday = dayName === todayDayName;
                  const dayEvents = schedules.filter(s => {
                    if (scheduleTypeFilter === 'regular' && s.isTemporary) return false;
                    if (scheduleTypeFilter === 'temporary' && !s.isTemporary) return false;
                    return s.day === dayName;
                  });
                  const dayTasks = (tasks || []).filter(t => getTaskDayOfWeek(t.dueDate) === dayName);

                  return (
                    <div
                      key={dayName}
                      className={`p-2 text-center border-r border-[#E2E8F0] last:border-r-0 transition-colors ${
                        isToday ? 'bg-amber-50/40' : ''
                      }`}
                    >
                      <div className="flex items-center justify-center gap-1">
                        <span className={`text-xs sm:text-sm font-bold px-2.5 py-0.5 rounded-lg ${
                          isToday 
                            ? 'bg-[#0F172A] text-white shadow-2xs' 
                            : 'text-[#0F172A]'
                        }`}>
                          {dayName}
                        </span>
                      </div>
                      <span className="text-[10px] sm:text-[11px] text-[#64748B] block mt-0.5 font-medium">
                        {dayEvents.length} jadwal
                      </span>
                      {dayTasks.length > 0 && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (dayTasks.length === 1) {
                              setSelectedTaskDetail(dayTasks[0]);
                            } else if (dayTasks[0]?.dueDate) {
                              setSelectedCalendarDateStr(dayTasks[0].dueDate);
                            }
                          }}
                          className="text-[9px] font-bold px-1.5 py-0.2 rounded-full bg-rose-100 text-rose-700 border border-rose-200 block mt-0.5 mx-auto cursor-pointer hover:bg-rose-200 transition-colors"
                          title={`${dayTasks.length} tugas jatuh tempo pada hari ${dayName}`}
                        >
                          📝 {dayTasks.length} tugas
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Timetable Body Grid with Dynamic Screen Height */}
              <div 
                className="relative grid grid-cols-8 h-[calc(100vh-210px)] min-h-[580px] max-h-[850px]"
              >
                {/* Left Time Column (07:00, 08:00, ...) */}
                <div className="border-r border-[#E2E8F0] bg-[#F8FAFC]/60 select-none flex flex-col h-full">
                  {hoursArray.map((hr) => (
                    <div
                      key={hr}
                      className="border-b border-[#E2E8F0] flex-1 flex flex-col items-center justify-start pt-1.5 text-xs font-mono font-bold text-[#475569] relative"
                    >
                      <span>{String(hr).padStart(2, '0')}:00</span>
                      {/* :30 Subtle Marker */}
                      <span className="text-[9px] text-[#94A3B8] font-normal mt-1 opacity-60">
                        :30
                      </span>
                    </div>
                  ))}
                </div>

                {/* 7 Day Columns with Events Placed at Exact Positions */}
                {DAYS_OF_WEEK.map((dayName) => {
                  const isToday = dayName === todayDayName;
                  const dayEvents = schedules.filter(s => {
                    if (scheduleTypeFilter === 'regular' && s.isTemporary) return false;
                    if (scheduleTypeFilter === 'temporary' && !s.isTemporary) return false;
                    return s.day === dayName;
                  });

                  return (
                    <div
                      key={dayName}
                      className={`relative border-r border-[#E2E8F0] last:border-r-0 flex flex-col h-full ${
                        isToday ? 'bg-amber-50/15' : ''
                      }`}
                    >
                      {/* Background Hourly & Half-Hour Grid Lines */}
                      {hoursArray.map((hr) => (
                        <div
                          key={hr}
                          onClick={() => handleOpenAddAtSlot(dayName, hr)}
                          title={isManager ? `Klik untuk tambah jadwal ${dayName} jam ${String(hr).padStart(2, '0')}:00` : ''}
                          className={`border-b border-[#E2E8F0] w-full flex-1 relative group ${
                            isManager ? 'cursor-pointer hover:bg-slate-50/80 transition-colors' : ''
                          }`}
                        >
                          {/* Half-Hour Dashed Guide Line */}
                          <div className="absolute left-0 right-0 top-1/2 border-b border-dashed border-[#F1F5F9]" />
                          
                          {/* Manager slot hover indicator */}
                          {isManager && (
                            <span className="hidden group-hover:block absolute right-1.5 top-1 text-[9px] text-[#94A3B8] font-mono">
                              + {String(hr).padStart(2, '0')}:00
                            </span>
                          )}
                        </div>
                      ))}

                      {/* Current Time Indicator Line (Only on Today column) */}
                      {isToday && currentTimeTopPercent !== null && (
                        <div 
                          className="absolute left-0 right-0 z-20 pointer-events-none flex items-center"
                          style={{ top: `${currentTimeTopPercent}%` }}
                        >
                          <span className="w-2.5 h-2.5 rounded-full bg-rose-500 -ml-1 ring-2 ring-white" />
                          <div className="flex-1 border-b-2 border-rose-500 shadow-sm" />
                        </div>
                      )}

                      {/* Placed Schedule Event Cards */}
                      {dayEvents.map((evt) => {
                        const { top, height } = calculatePosition(evt.startTime, evt.endTime);
                        const styles = getEventTypeStyles(evt);

                        return (
                          <div
                            key={evt.id}
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedEvent(evt);
                            }}
                            className={`absolute left-1 right-1 rounded-xl p-2 sm:p-2.5 z-10 cursor-pointer transition-all overflow-hidden flex flex-col justify-between hover:z-20 hover:shadow-lg ${styles.bg} ${
                              evt.isTemporary ? 'ring-2 ring-amber-400/90 shadow-xs border-dashed' : ''
                            }`}
                            style={{
                              top,
                              height
                            }}
                          >
                            <div className="space-y-1 min-w-0">
                              <div className="flex items-center justify-between gap-1 leading-none flex-wrap">
                                <span className="font-mono text-[10px] sm:text-[11px] font-bold tracking-tight">
                                  {evt.startTime} – {evt.endTime}
                                </span>
                                <div className="flex items-center gap-1">
                                  {evt.isTemporary && (
                                    <span className="text-[8px] sm:text-[9px] font-extrabold px-1.5 py-0.5 rounded bg-amber-500 text-white shadow-2xs inline-flex items-center gap-0.5 shrink-0">
                                      ⚡ {evt.temporaryType || 'Sementara'}
                                    </span>
                                  )}
                                  <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded uppercase shrink-0 ${styles.badge}`}>
                                    {evt.code || evt.type}
                                  </span>
                                </div>
                              </div>

                              <h4 className="font-bold text-xs sm:text-[13px] leading-snug line-clamp-2 mt-0.5" title={evt.title}>
                                {evt.title}
                              </h4>

                              {evt.isTemporary && evt.temporaryDate && (
                                <span className="inline-block text-[9px] font-mono font-semibold px-1.5 py-0.2 rounded bg-amber-100/90 text-amber-900 border border-amber-300 w-fit">
                                  📅 {evt.temporaryDate}
                                </span>
                              )}
                            </div>

                            {/* Footer info (Room & Lecturer) */}
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] sm:text-[11px] opacity-90 truncate pt-1 border-t border-black/5">
                              {evt.room && (
                                <span className="flex items-center gap-1 font-semibold truncate">
                                  <MapPin size={11} className="shrink-0 text-slate-600" />
                                  <span>Ruang {evt.room}</span>
                                </span>
                              )}
                              {evt.lecturer && (
                                <span className="flex items-center gap-1 truncate text-slate-700">
                                  <User size={11} className="shrink-0 text-slate-500" />
                                  <span>{evt.lecturer.split(',')[0]}</span>
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  );
                })}
              </div>

            </div>
          </div>

          {/* Timetable Footer Legend */}
          <div className="px-3 py-1.5 bg-[#F8FAFC] border-t border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2 text-xs text-[#64748B]">
            <div className="flex items-center gap-3 text-[10px]">
              <span className="font-semibold text-[#0F172A]">Keterangan:</span>
              <span className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-indigo-600" />
                <span>Mata Kuliah (Warna Berbeda)</span>
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-amber-600" />
                <span>Tugas / Praktikum</span>
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-rose-600" />
                <span>Deadline / Ujian</span>
              </span>
            </div>

            {isManager && (
              <span className="text-[10px] text-[#94A3B8] italic hidden sm:inline">
                Klik slot kosong untuk tambah jadwal.
              </span>
            )}
          </div>
        </div>

      </div>
      </>}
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
                    Detail {selectedEvent.type}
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
                  {editingSchedule ? 'Edit Jadwal Kuliah' : 'Tambah Jadwal Kuliah'}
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
                          onChange={(e) => setTemporaryType(e.target.value)}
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
                    onChange={(e) => setEventType(e.target.value)}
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
  );
}
