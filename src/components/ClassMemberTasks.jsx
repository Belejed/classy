import ClassySelect from './ClassySelect';
import {DirectorySearch} from './ClassDirectory';
import {participants,samePerson} from '../utils/submissionReview';
import './classOps.css';
import React, { useState, useMemo } from 'react';
import { 
  CheckCircle2, 
  ChevronDown, 
  Copy, 
  Check, 
  Share2, 
  MessageSquare, 
  X, 
  Crown, 
  Shield, 
  Layers, 
  GraduationCap, 
} from 'lucide-react';
import toast from 'react-hot-toast';
import ModalPortal from './ModalPortal';
import { isTaskOverdue } from '../utils/taskStatus';
import { isSuperAdminEmail } from '../utils/db';
import { normalizeRole, ROLES } from '../utils/permissions';

// Helper to check if a member matches a task submission
const isMemberMatchingSubmission = (sub, member) => {
  return Boolean(sub && member && participants(sub).some(p=>samePerson(p,member)));
};

// Format deadline nicely
const formatDueDate = (dueDate, dueTime = '23:59') => {
  if (!dueDate) return 'Tanpa Tenggat';
  try {
    const [y, m, d] = dueDate.split('-').map(Number);
    const date = new Date(y, m - 1, d);
    const dateStr = date.toLocaleDateString('id-ID', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: 'numeric'
    });
    return `${dateStr} · ${dueTime || '23:59'} WIB`;
  } catch {
    return `${dueDate} ${dueTime || ''}`;
  }
};

export default function ClassMemberTasks({
  currentClass,
  tasks = [],
  schedules = [],
  onNavigateToTask
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCourse, setSelectedCourse] = useState('all');
  const [statusFilter, setStatusFilter] = useState('uncompleted'); // 'uncompleted' | 'all' | 'overdue' | 'completed'
  const [taskId,setTaskId]=useState('all');
  const [sortBy, setSortBy] = useState('uncompleted_desc'); // 'uncompleted_desc' | 'name_asc' | 'progress_asc' | 'progress_desc'
  const [expandedMembers, setExpandedMembers] = useState({}); // { [memberId]: boolean }
  const [memberTaskSubTab, setMemberTaskSubTab] = useState({}); // { [memberId]: 'incomplete' | 'completed' }
  const [copiedTaskId, setCopiedTaskId] = useState(null);

  // Broadcast / Rekap Modal state
  const [showRekapModal, setShowRekapModal] = useState(false);
  const [rekapCourse, setRekapCourse] = useState('all');
  const [rekapOnlyOverdue, setRekapOnlyOverdue] = useState(false);
  const [copiedRekap, setCopiedRekap] = useState(false);

  // 1. Normalized active members of the class
  const activeMembers = useMemo(() => {
    const rawList = currentClass?.members || [];
    return rawList
      .filter(m => m && typeof m === 'object' && (m.status || 'approved') === 'approved' && m.role !== 'superadmin' && !isSuperAdminEmail(m.email))
      .map(m => {
        const id = m.userId || m.uid || m.id || (m.email ? `email_${m.email.toLowerCase()}` : '');
        const name = (m.name || m.displayName || m.userName || m.email || 'Mahasiswa').trim();
        const nim = (m.studentId || m.nim || '').trim();
        const email = (m.email || '').trim();
        const phone = (m.phoneNumber || m.phone || '').trim();
        return {
          ...m,
          userId: id,
          id,
          name,
          displayName: name,
          userName: name,
          nim,
          studentId: nim,
          email,
          phone
        };
      })
      .filter(m => Boolean(m.userId))
      .sort((a, b) => a.name.localeCompare(b.name, 'id'));
  }, [currentClass?.members]);

  // 2. Available courses list
  const availableCourses = useMemo(() => {
    const set = new Set();
    (tasks || []).forEach(t => {
      if (!t) return;
      const c = (t.subject || t.course || '').trim();
      if (c) set.add(c);
    });
    (schedules || []).forEach(s => {
      if (!s) return;
      const c = (s.subject || s.course || s.title || '').trim();
      if (c) set.add(c);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'id'));
  }, [tasks, schedules]);

  // 3. Filter active tasks based on selected course
  const scopedTasks = useMemo(() => {
    if (!Array.isArray(tasks)) return [];
    return tasks.filter(t => {
      if (!t || typeof t !== 'object') return false;
      if(taskId!=='all' && taskId!==t.id) return false;
      if (selectedCourse === 'all') return true;
      const c = (t.subject || t.course || '').trim().toLowerCase();
      return c === selectedCourse.trim().toLowerCase();
    });
  }, [tasks, selectedCourse,taskId]);

  // 4. Calculate member task statistics & details
  const memberProgressList = useMemo(() => {
    const now = new Date();
    const oneDayLater = new Date(now.getTime() + 24 * 60 * 60 * 1000);

    return activeMembers.map(member => {
      const completedTasks = [];
      const incompleteTasks = [];

      scopedTasks.forEach(task => {
        const hasSubmitted = task.submissions?.some(sub => isMemberMatchingSubmission(sub, member));
        
        let isOverdue = false;
        let isUrgent = false;

        if (task.dueDate) {
          isOverdue = isTaskOverdue(task.dueDate, task.dueTime);
          try {
            const [y, m, d] = task.dueDate.split('-').map(Number);
            const [hr, min] = (task.dueTime || '23:59').split(':').map(Number);
            const dueDateTime = new Date(y, m - 1, d, hr, min);
            isUrgent = !isOverdue && dueDateTime > now && dueDateTime <= oneDayLater;
          } catch {}
        }

        const taskItem = {
          ...task,
          formattedDueDate: formatDueDate(task.dueDate, task.dueTime),
          isOverdue,
          isUrgent
        };

        if (hasSubmitted) {
          completedTasks.push(taskItem);
        } else {
          incompleteTasks.push(taskItem);
        }
      });

      // Sort incomplete: Overdue first, then Urgent, then nearest deadline
      incompleteTasks.sort((a, b) => {
        if (a.isOverdue && !b.isOverdue) return -1;
        if (!a.isOverdue && b.isOverdue) return 1;
        if (a.isUrgent && !b.isUrgent) return -1;
        if (!a.isUrgent && b.isUrgent) return 1;
        return (a.dueDate || '9999').localeCompare(b.dueDate || '9999');
      });

      const total = scopedTasks.length;
      const completedCount = completedTasks.length;
      const incompleteCount = incompleteTasks.length;
      const overdueCount = incompleteTasks.filter(t => t.isOverdue).length;
      const urgentCount = incompleteTasks.filter(t => t.isUrgent).length;
      const percent = total > 0 ? Math.round((completedCount / total) * 100) : 0;

      return {
        member,
        total,
        completedCount,
        incompleteCount,
        overdueCount,
        urgentCount,
        percent,
        completedTasks,
        incompleteTasks,
        isCompletedAll: total > 0 ? completedCount === total : false
      };
    });
  }, [activeMembers, scopedTasks]);

  // 5. Overall Class Metrics
  const stats = useMemo(() => {
    const totalMembers = activeMembers.length;
    const withIncomplete = memberProgressList.filter(item => item.incompleteCount > 0).length;
    const fullyCompleted = memberProgressList.filter(item => item.total > 0 && item.incompleteCount === 0).length;
    const totalAvailableTasks = scopedTasks.length;
    const totalOverdueMembers = memberProgressList.filter(item => item.overdueCount > 0).length;

    return {
      totalMembers,
      withIncomplete,
      fullyCompleted,
      totalAvailableTasks,
      totalOverdueMembers
    };
  }, [activeMembers, memberProgressList, scopedTasks]);

  // 6. Filter & Sort Member Progress List
  const filteredList = useMemo(() => {
    return memberProgressList.filter(item => {
      // Status Filter
      if (statusFilter === 'uncompleted' && item.incompleteCount === 0) return false;
      if (statusFilter === 'overdue' && item.overdueCount === 0) return false;
      if (statusFilter === 'completed' && !item.isCompletedAll) return false;

      // Search Filter
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const m = item.member;
        const matchName = m.name?.toLowerCase().includes(q);
        const matchNim = m.nim?.toLowerCase().includes(q);
        const matchEmail = m.email?.toLowerCase().includes(q);
        return matchName || matchNim || matchEmail;
      }

      return true;
    }).sort((a, b) => {
      if (sortBy === 'uncompleted_desc') {
        if (b.incompleteCount !== a.incompleteCount) return b.incompleteCount - a.incompleteCount;
        if (b.overdueCount !== a.overdueCount) return b.overdueCount - a.overdueCount;
        return a.member.name.localeCompare(b.member.name, 'id');
      }
      if (sortBy === 'name_asc') {
        return a.member.name.localeCompare(b.member.name, 'id');
      }
      if (sortBy === 'progress_asc') {
        return a.percent - b.percent;
      }
      if (sortBy === 'progress_desc') {
        return b.percent - a.percent;
      }
      return 0;
    });
  }, [memberProgressList, statusFilter, searchQuery, sortBy]);

  // Toggle Member Details Expansion
  const toggleExpand = (memberId) => {
    setExpandedMembers(prev => ({
      ...prev,
      [memberId]: !prev[memberId]
    }));
  };

  // Expand / Collapse All
  const handleToggleExpandAll = () => {
    const isAnyExpanded = Object.values(expandedMembers).some(Boolean);
    if (isAnyExpanded) {
      setExpandedMembers({});
    } else {
      const all = {};
      filteredList.forEach(item => {
        all[item.member.userId] = true;
      });
      setExpandedMembers(all);
    }
  };

  // Copy Reminder Message for a specific student and task
  const handleCopyTaskReminder = async (member, task) => {
    const text = `Halo ${member.name}, jangan lupa ya untuk mengumpulkan tugas:\n📌 *${task.title}* (${task.subject || task.course || 'Tugas Kelas'})\n⏰ Tenggat: ${task.formattedDueDate}\n\nSemangat mengerjakannya! 🙏`;
    try { await navigator.clipboard.writeText(text); } catch { toast.error('Gagal menyalin pesan. Periksa izin clipboard.'); return; }
    setCopiedTaskId(`${member.userId}_${task.id}`);
    toast.success(`Teks pengingat untuk ${member.name} disalin!`);
    setTimeout(() => setCopiedTaskId(null), 2500);
  };

  // Copy All Incomplete Tasks for a Member
  const handleCopyMemberIncompleteList = async (item) => {
    const { member, incompleteTasks } = item;
    if (incompleteTasks.length === 0) {
      toast.success(`${member.name} sudah menyelesaikan semua tugas!`);
      return;
    }
    const tasksListStr = incompleteTasks.map((t, idx) => {
      const statusNote = t.isOverdue ? ' (⚠️ Terlewat)' : t.isUrgent ? ' (⏳ Segera)' : '';
      return `${idx + 1}. ${t.title} [${t.subject || t.course || 'Tugas'}] - ${t.formattedDueDate}${statusNote}`;
    }).join('\n');

    const text = `Halo ${member.name}, berikut daftar tugas yang belum kamu kumpulkan:\n\n${tasksListStr}\n\nYuk segera diselesaikan yaa teman-teman! Semangat! 💪`;
    try { await navigator.clipboard.writeText(text); } catch { toast.error('Gagal menyalin pesan. Periksa izin clipboard.'); return; }
    toast.success(`Daftar tugas tertunggak ${member.name} disalin!`);
  };

  // Open Direct WhatsApp Reminder
  const handleOpenWhatsApp = async (member, task = null) => {
    const rawPhone = member.phone || '';
    const cleanPhone = rawPhone.replace(/\D/g, '');
    let formattedPhone = cleanPhone;
    if (formattedPhone.startsWith('0')) {
      formattedPhone = '62' + formattedPhone.slice(1);
    }

    let text = '';
    if (task) {
      text = `Halo ${member.name}, mengingatkan untuk pengumpulan tugas *${task.title}* mata kuliah *${task.subject || task.course || 'Kelas'}*. Tenggatnya pada ${task.formattedDueDate}. Terima kasih!`;
    } else {
      text = `Halo ${member.name}, mengingatkan untuk tugas kelas yang belum dikumpulkan yaa. Mohon segera dicek di web Classy. Terima kasih!`;
    }

    if (formattedPhone) {
      window.open(`https://wa.me/${formattedPhone}?text=${encodeURIComponent(text)}`, '_blank');
    } else {
      try { await navigator.clipboard.writeText(text); } catch { toast.error('Gagal menyalin pesan. Periksa izin clipboard.'); return; }
      toast.success(`Nomor WA belum dicantumkan. Pesan pengingat telah disalin ke clipboard!`);
    }
  };

  // Generate WhatsApp Class Broadcast Rekap Text
  const generateRekapText = () => {
    const targetCourse = rekapCourse === 'all' ? null : rekapCourse;
    const titleHeader = taskId!=='all' ? '📋 *REKAP · '+tasks.find(t=>t.id===taskId)?.title+'*' : targetCourse
      ? `📋 *REKAP TUGAS BELUM SELESAI - ${targetCourse.toUpperCase()}*` 
      : `📋 *REKAP TUGAS BELUM SELESAI - KELAS ${currentClass?.name?.toUpperCase() || ''}*`;
    
    const todayStr = new Date().toLocaleDateString('id-ID', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    });

    const studentsWithIncomplete = [];

    activeMembers.forEach(member => {
      const studentIncomplete = [];
      tasks.forEach(t => {
        if(taskId!=='all' && t.id!==taskId) return;
        if (targetCourse && (t.subject || t.course || '').trim().toLowerCase() !== targetCourse.trim().toLowerCase()) {
          return;
        }
        const hasSubmitted = t.submissions?.some(sub => isMemberMatchingSubmission(sub, member));
        if (!hasSubmitted) {
          const isOverdue = isTaskOverdue(t.dueDate, t.dueTime);
          if (rekapOnlyOverdue && !isOverdue) return;
          studentIncomplete.push({
            title: t.title,
            course: t.subject || t.course || '',
            dueDate: formatDueDate(t.dueDate, t.dueTime),
            isOverdue
          });
        }
      });

      if (studentIncomplete.length > 0) {
        studentsWithIncomplete.push({
          member,
          tasks: studentIncomplete
        });
      }
    });

    if (studentsWithIncomplete.length === 0) {
      return `${titleHeader}\nPer tanggal: ${todayStr}\n\nTidak ada tunggakan untuk pilihan ini.`;
    }

    let body = `${titleHeader}\n📅 Per: ${todayStr}\n\nBerikut daftar mahasiswa yang belum mengumpulkan tugas:\n`;

    studentsWithIncomplete.forEach((item, idx) => {
      const { member, tasks } = item;
      const nimStr = member.nim ? ` (${member.nim})` : '';
      body += `\n*${idx + 1}. ${member.name}${nimStr}* — ${tasks.length} Tugas:`;
      tasks.forEach(t => {
        const warn = t.isOverdue ? ' [TERLEWAT]' : '';
        const cStr = targetCourse ? '' : ` [${t.course}]`;
        body += `\n   • ${t.title}${cStr} (Tenggat: ${t.dueDate})${warn}`;
      });
    });

    body += `\n\n📌 *Total:* ${studentsWithIncomplete.length} mahasiswa belum selesai.\nMohon segera dikerjakan dan dikumpulkan ya teman-teman! Terima kasih. 🙏✨`;
    return body;
  };

  const handleCopyRekap = async () => {
    const text = generateRekapText();
    try { await navigator.clipboard.writeText(text); } catch { toast.error('Gagal menyalin pesan. Periksa izin clipboard.'); return; }
    setCopiedRekap(true);
    toast.success('Rekap tugas berhasil disalin ke clipboard! Siap di-paste ke WhatsApp.');
    setTimeout(() => setCopiedRekap(false), 2500);
  };

  // Get Role Badge for Member
  const renderMemberRoleBadge = (mRole) => {
    const r = normalizeRole(mRole);
    if (r === ROLES.KOMTI) {
      return (
        <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-200">
          <Crown size={10} /> Komti
        </span>
      );
    }
    if (r === ROLES.VICE_KOMTI) {
      return (
        <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-900 border border-indigo-200">
          <Shield size={10} /> Wakil Komti
        </span>
      );
    }
    if (r === ROLES.DIVISION_HEAD) {
      return (
        <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-violet-100 text-violet-900 border border-violet-200">
          <Layers size={10} /> PJ
        </span>
      );
    }
    if (r === ROLES.LECTURER) {
      return (
        <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-900 border border-emerald-200">
          <GraduationCap size={10} /> Dosen
        </span>
      );
    }
    return null;
  };

  const filters=[['all','Semua',stats.totalMembers],['uncompleted','Belum tuntas',stats.withIncomplete],['overdue','Terlambat',stats.totalOverdueMembers],['completed','Tuntas',stats.fullyCompleted]];
  return (
    <div className="cd-page ops-page">
      <header className="cd-heading">
        <div><h1>Cek tugas anggota</h1><p>{stats.totalAvailableTasks} tugas · {stats.totalMembers} mahasiswa</p></div>
        <button className="cd-primary" onClick={()=>{setRekapCourse(selectedCourse);setRekapOnlyOverdue(statusFilter==='overdue');setShowRekapModal(true);}}><Share2 size={16}/>Rekap WhatsApp</button>
      </header>
      <div className="ops-counts">{filters.map(([id,title,n])=>
        <button key={id} aria-pressed={statusFilter===id} onClick={()=>setStatusFilter(id)}>{title}<b>{n}</b></button>)}</div>
      <section className="ops-filters">
        <DirectorySearch label="Cari nama, NIM, atau email" value={searchQuery} onChange={setSearchQuery}/>
        <ClassySelect aria-label="Mata kuliah" value={selectedCourse} onChange={e=>{setSelectedCourse(e.target.value);setTaskId('all');}}>
          <option value="all">Semua matkul</option>{availableCourses.map(c=><option key={c}>{c}</option>)}</ClassySelect>
        <ClassySelect aria-label="Tugas" value={taskId} onChange={e=>setTaskId(e.target.value)}>
          <option value="all">Semua tugas</option>{tasks.filter(t=>selectedCourse==='all'||(t.subject || t.course || '').trim()===selectedCourse).map(t=><option key={t.id} value={t.id}>{t.title}</option>)}</ClassySelect>
      </section>
      <div className="ops-line"><ClassySelect aria-label="Urutan mahasiswa" value={sortBy} onChange={e=>setSortBy(e.target.value)}>
        <option value="uncompleted_desc">Tunggakan terbanyak</option><option value="name_asc">Nama A–Z</option>
        <option value="progress_asc">Progres terendah</option><option value="progress_desc">Progres tertinggi</option>
      </ClassySelect><button onClick={handleToggleExpandAll}>{Object.values(expandedMembers).some(Boolean)?'Tutup semua':'Buka semua'}</button></div>
      {!filteredList.length && <div className="cd-empty"><CheckCircle2/>
        {!scopedTasks.length?'Belum ada tugas untuk pilihan ini.':'Tidak ada anggota yang cocok dengan filter.'}
        <button className="cd-link" onClick={()=>{setSearchQuery('');setSelectedCourse('all');setTaskId('all');setStatusFilter('all');}}>Reset filter</button>
      </div>}
      <div className="ops-list">{filteredList.map(item=>{
        const {member,total,completedCount,incompleteCount,overdueCount,percent,completedTasks,incompleteTasks}=item;
        const id=member.userId;
        const open=!!expandedMembers[id];
        const done=memberTaskSubTab[id] ? memberTaskSubTab[id]==='completed' : !incompleteCount;
        return <article key={id} className="ops-entry">
          <button className="ops-person" aria-expanded={open} onClick={()=>toggleExpand(id)}>
            <b className="cd-avatar">{member.name.slice(0,1).toUpperCase()}</b>
            <span><strong>{member.name}</strong><small>{member.nim} {renderMemberRoleBadge(member.role)}</small></span>
            <span className="ops-progress">{total?completedCount+' / '+total+' tuntas':'Belum ada tugas'}
              <progress max="100" value={percent} aria-label={'Progres '+member.name}/></span>
            <ChevronDown size={18} className={open?'rotate-180':''}/>
          </button>
          {incompleteCount>0 && <div className="ops-line">
            <span className="ops-tag" data-alert={overdueCount>0}>{overdueCount?overdueCount+' terlambat':incompleteCount+' belum tuntas'}</span>
            <div className="ops-buttons"><button aria-label={'Salin daftar '+member.name} onClick={()=>handleCopyMemberIncompleteList(item)}><Copy size={15}/>Salin</button>
              <button onClick={()=>handleOpenWhatsApp(member,scopedTasks.length===1?scopedTasks[0]:null)}><MessageSquare size={15}/>Ingatkan</button></div>
          </div>}
          {open && <section className="ops-breakdown">
            <div className="ops-buttons">{['incomplete','completed'].map((mode,i)=>
              <button key={mode} aria-pressed={done===Boolean(i)} onClick={()=>setMemberTaskSubTab(prev=>({...prev,[id]:mode}))}>
                {i?'Tuntas · '+completedCount:'Belum · '+incompleteCount}
              </button>)}</div>
            {!(done?completedCount:incompleteCount) && <p>Tidak ada tugas di bagian ini.</p>}
            {(done?completedTasks:incompleteTasks).map(t=><div className="ops-line" key={t.id}>
              <div><button className="ops-title" onClick={()=>onNavigateToTask(t.id)}>{t.title}</button>
                <small>{[t.course,t.formattedDueDate,!done && (t.isOverdue?'Terlambat':t.isUrgent?'Kurang dari 24 jam':'')].filter(Boolean).join(' · ')}</small></div>
              {!done && <div className="ops-buttons">
                <button aria-label={'Salin pengingat '+t.title} onClick={()=>handleCopyTaskReminder(member,t)}>{copiedTaskId===id+'_'+t.id?<Check size={16}/>:<Copy size={16}/>}</button>
                <button onClick={()=>handleOpenWhatsApp(member,t)}><MessageSquare size={15}/>WhatsApp</button>
              </div>}
            </div>)}
          </section>}
        </article>;
      })}</div>
      {/* 4. Modal: Salin Rekap Broadcast WhatsApp */}
      {showRekapModal && (
        <ModalPortal onClose={()=>setShowRekapModal(false)} maxWidth="max-w-xl">
            <div className="bg-white rounded-3xl max-w-xl w-full p-5 sm:p-6 shadow-2xl border border-slate-200 space-y-4 max-h-[90vh] flex flex-col">
              
              {/* Modal Header */}
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center font-bold">
                    <Share2 size={16} />
                  </div>
                  <div>
                    <h2 className="text-base font-extrabold text-slate-900">Salin Rekap untuk WhatsApp</h2>
                    <p className="text-[11px] text-slate-500">{taskId==='all'?'Semua tugas':tasks.find(t=>t.id===taskId)?.title}</p>
                  </div>
                </div>
                <button
                  onClick={() => setShowRekapModal(false)}
                  className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>

              {/* Options */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">Filter Mata Kuliah Rekap</label>
                  <ClassySelect
                    disabled={taskId!=='all'} value={rekapCourse}
                    onChange={(e) => setRekapCourse(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-800 bg-white focus:outline-none focus:border-indigo-500"
                  >
                    <option value="all">Semua Mata Kuliah</option>
                    {availableCourses.map(c => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </ClassySelect>
                </div>

                <div className="flex items-end pb-1">
                  <label className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={rekapOnlyOverdue}
                      onChange={(e) => setRekapOnlyOverdue(e.target.checked)}
                      className="w-4 h-4 rounded text-rose-600 accent-rose-600 cursor-pointer"
                    />
                    <span>Hanya tugas yang sudah terlewat (overdue)</span>
                  </label>
                </div>
              </div>

              {/* Preview Box */}
              <div className="flex-1 min-h-[90px] overflow-hidden flex flex-col space-y-1.5">
                <label className="text-xs font-bold text-slate-700">Preview Teks WhatsApp:</label>
                <div className="flex-1 p-3.5 bg-slate-50 rounded-2xl border border-slate-200 overflow-y-auto font-mono text-xs text-slate-800 whitespace-pre-wrap leading-relaxed custom-scrollbar">
                  {generateRekapText()}
                </div>
              </div>

              {/* Modal Footer */}
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowRekapModal(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
                >
                  Tutup
                </button>
                <button
                  type="button"
                  onClick={handleCopyRekap}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs flex items-center gap-1.5 transition-all cursor-pointer"
                >
                  {copiedRekap ? (
                    <>
                      <Check size={14} />
                      <span>Berhasil Disalin!</span>
                    </>
                  ) : (
                    <>
                      <Copy size={14} />
                      <span>Salin Pesan WhatsApp</span>
                    </>
                  )}
                </button>
              </div>

            </div>
        </ModalPortal>
      )}

    </div>
  );
}
