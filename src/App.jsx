import {useSemester} from './utils/useSemester';
import {classFiles} from './utils/classFiles';
import {classResource} from './utils/classResource';
import React, { useState, useEffect, useRef, useMemo, lazy, Suspense } from 'react';
import { Routes, Route, Navigate, useNavigate, useParams, useLocation } from 'react-router-dom';
import { Toaster, toast } from 'react-hot-toast';
import { authService, dbService, isSuperAdmin, isClassBlocked } from './utils/db';
import { extractDriveFileId, moveFileToDriveTrash, moveFilesToDriveTrash, ensureDriveTaskFolder } from './utils/driveUpload';
import { unlockBodyScroll } from './components/ModalPortal';
import { Wrench } from 'lucide-react';

// Keep login available while class-specific screens load on demand.
import Auth from './components/Auth';
const ClassLobby = lazy(() => import('./components/ClassLobby'));
import { DashboardSkeleton } from './components/SkeletonLoader';
import { setupGlobalUpdateListeners } from './utils/appUpdater';
import { canManageAnnouncements, canDeleteAnything } from './utils/permissions';
import { shouldShowChangelogAuto, markChangelogSeen } from './utils/changelogHelper';
import ChangeTemporaryPasswordModal from './components/ChangeTemporaryPasswordModal';
import InputNimModal from './components/InputNimModal';
import { setupIdleSessionWatcher, resetActivityEpoch, clearActivityEpoch } from './utils/sessionTimeout';

const ClassWorkspace = lazy(() => import('./ClassWorkspace'));
const UserProfileModal = lazy(() => import('./components/UserProfileModal'));
const SuperadminDashboardModal = lazy(() => import('./components/SuperadminDashboardModal'));
const ChangelogModal = lazy(() => import('./components/ChangelogModal'));
const MaintenanceScreen = lazy(() => import('./components/MaintenanceScreen'));

export default function App() {
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);

  // Class Management State
  const [classes, setClasses] = useState([]);
  const [currentClass, setCurrentClass] = useState(null);
  const [classesLoading, setClassesLoading] = useState(true);

  // Class Domain Data (null until fetched from database to prevent flashing 0s)
  const [schedules, setSchedules] = useState(null);
  const [tasks, setTasks] = useState(null);
  const [materials, setMaterials] = useState(null);
  const [announcements, setAnnouncements] = useState(null);
  const [logs, setLogs] = useState(null);
  const [contentLoading, setContentLoading] = useState(false);

  // Modals
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [showGlobalSuperadminModal, setShowGlobalSuperadminModal] = useState(false);

  // System Maintenance Mode State
  const [maintenanceConfig, setMaintenanceConfig] = useState({
    enabled: false,
    title: 'Sistem Sedang Dalam Pemeliharaan',
    message: 'Classy sedang menjalani pemeliharaan sistem berkala untuk peningkatan performa dan pembaruan fitur. Kami akan segera kembali!',
    estimatedEndTime: ''
  });

  // App Update Changelog Modal (shows every Monday on first open, or on new release)
  const [showChangelogModal, setShowChangelogModal] = useState(() => shouldShowChangelogAuto());

  // Automatically pop up Changelog every Monday when user logs in / opens the app
  useEffect(() => {
    if (user && shouldShowChangelogAuto()) {
      setShowChangelogModal(true);
    }
  }, [user]);

  const handleCloseChangelog = () => {
    markChangelogSeen();
    setShowChangelogModal(false);
  };

  // Mandatory Change Password state for temporary password users (123456)
  const [mustChangePassword, setMustChangePassword] = useState(() => {
    try {
      return localStorage.getItem('classy_must_change_temp_password') === 'true' || 
             sessionStorage.getItem('classy_must_change_temp_password') === 'true';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (user) {
      const needed = localStorage.getItem('classy_must_change_temp_password') === 'true' || 
                     sessionStorage.getItem('classy_must_change_temp_password') === 'true';
      setMustChangePassword(needed);
    } else {
      setMustChangePassword(false);
    }
  }, [user]);

  // Mandatory NIM input state: prompt user once if they have no NIM registered
  const [mustInputNim, setMustInputNim] = useState(false);

  useEffect(() => {
    if (!user || mustChangePassword) {
      setMustInputNim(false);
      return;
    }

    // 1. Check local cache first
    const cachedNim = localStorage.getItem(`classy_user_nim_${user.uid}`) || 
                      (user.email ? localStorage.getItem(`classy_user_nim_${user.email.toLowerCase()}`) : '');
    if (cachedNim && cachedNim.trim().length >= 3) {
      setMustInputNim(false);
      return;
    }

    // 2. Check if any class membership already has user's NIM
    if (Array.isArray(classes) && classes.length > 0) {
      let foundNim = '';
      for (const cls of classes) {
        const members = cls.members || [];
        const m = members.find(mem => 
          mem && (mem.userId === user.uid || mem.uid === user.uid || (user.email && mem.email?.toLowerCase() === user.email.toLowerCase()))
        );
        const memberNim = m?.studentId || m?.nim || '';
        if (memberNim && memberNim.trim().length >= 3) {
          foundNim = memberNim.trim();
          break;
        }
      }

      if (foundNim) {
        try {
          localStorage.setItem(`classy_user_nim_${user.uid}`, foundNim);
          if (user.email) localStorage.setItem(`classy_user_nim_${user.email.toLowerCase()}`, foundNim);
        } catch {}
        setMustInputNim(false);
      } else {
        setMustInputNim(true);
      }
    }
  }, [user, classes, mustChangePassword]);

  const handleQuickDisableMaintenance = async () => {
    const toastId = toast.loading('Mematikan mode pemeliharaan...');
    try {
      const updated = await dbService.system.setMaintenanceConfig({
        ...maintenanceConfig,
        enabled: false,
        updatedBy: user?.displayName || user?.email || 'Superadmin'
      });
      setMaintenanceConfig(updated);
      toast.success('Mode pemeliharaan berhasil dimatikan. Website kembali normal!', { id: toastId });
    } catch (err) {
      console.error(err);
      toast.error('Gagal mematikan mode pemeliharaan', { id: toastId });
    }
  };

  const navigate = useNavigate();
  const location = useLocation();

  // Clean old cached keys and reset any dark mode flags
  useEffect(() => {
    try {
      localStorage.removeItem('noted_files');
      localStorage.removeItem('app_theme');
      localStorage.removeItem('classy_theme');
      document.documentElement.classList.remove('dark', 'theme-dark');
      unlockBodyScroll(true);
    } catch {}
  }, []);

  // Failsafe: Always ensure body scroll is unlocked when navigating between routes
  useEffect(() => {
    unlockBodyScroll(true);
  }, [location.pathname]);

  // Maintenance Mode Initial Load and Realtime Listener
  useEffect(() => {
    let unsub = null;
    const initMaintenance = async () => {
      try {
        const config = await dbService.system.getMaintenanceConfig();
        if (config) setMaintenanceConfig(config);
      } catch (err) {
        console.warn('Error loading maintenance config:', err);
      }
    };
    unsub = dbService.system.subscribeToMaintenance((updated) => {
      if (updated) {
        setMaintenanceConfig(updated);
      }
    }, initMaintenance);
    return () => {
      if (unsub) unsub();
    };
  }, []);

  // 1. Auth Listener with Mobile Network Safety Timeout (Instant Reveal once resolved) & Global Force Logout Guard
  useEffect(() => {
    // Safety timeout: Ensure users on cellular data or poor connections are never trapped on splash screen
    const safetyTimer = setTimeout(() => {
      setAuthLoading(false);
    }, 800);

    const unsubscribe = authService.onAuthStateChanged(async (currentUser) => {
      clearTimeout(safetyTimer);

      if (currentUser) {
        // Sync mustChangePassword state immediately
        const isMustChange = localStorage.getItem('classy_must_change_temp_password') === 'true' || 
                             sessionStorage.getItem('classy_must_change_temp_password') === 'true';
        if (isMustChange) {
          setMustChangePassword(true);
        }
      }

      setUser(currentUser);
      setAuthLoading(false);
    });

    return () => {
      clearTimeout(safetyTimer);
      if (typeof unsubscribe === 'function') unsubscribe();
    };
  }, [navigate]);

  // 20-Minute Inactivity / Idle Auto-Logout Watcher (Session Expired)
  useEffect(() => {
    if (!user) return;

    const cleanup = setupIdleSessionWatcher({
      enabled: Boolean(user),
      onTimeout: async () => {
        console.warn('[Security] User idle for 20 minutes. Terminating session.');
        try {
          await authService.logout();
        } catch (err) {
          console.error('Idle timeout logout error:', err);
        }
        try {
          clearActivityEpoch();
          localStorage.removeItem('classy_must_change_temp_password');
          sessionStorage.removeItem('classy_must_change_temp_password');
        } catch {}

        setUser(null);
        setCurrentClass(null);
        setClasses([]);
        toast('Sesi Anda telah berakhir karena tidak ada aktivitas selama 20 menit. Silakan login kembali.', {
          icon: '⏰',
          duration: 8000,
          id: 'session-timeout-toast'
        });
        navigate('/login', { replace: true });
      }
    });

    return () => {
      cleanup();
    };
  }, [user, navigate]);

  // Intercept recovery tokens arriving on any path (Firebase oobCode or reset tokens)
  useEffect(() => {
    const hash = window.location.hash || '';
    const search = window.location.search || '';
    if (
      hash.includes('type=recovery') || 
      hash.includes('reset') || 
      hash.includes('oobCode') ||
      search.includes('type=recovery') || 
      search.includes('mode=resetPassword') ||
      search.includes('oobCode')
    ) {
      navigate('/reset-password' + search + hash, { replace: true });
    }
  }, []);

  // 2. Load Classes when user is authenticated
  const loadUserClasses = async () => {
    if (!user) return;
    setClassesLoading(true);
    try {
      // Instant SWR cache read so users never see an empty screen on slow cellular connections
      const cacheKey = `classy_cached_user_classes_${user.uid}`;
      try {
        const cached = localStorage.getItem(cacheKey);
        if (cached) {
          const parsed = JSON.parse(cached);
          if (Array.isArray(parsed) && parsed.length > 0) {
            setClasses(parsed);
          }
        }
      } catch {}

      const userClasses = await dbService.classes.list(user.uid, user.email, user.phoneNumber);
      setClasses(userClasses);

      try {
        localStorage.setItem(cacheKey, JSON.stringify(userClasses));
      } catch {}

      if (currentClass) {
        const stillValid = userClasses.find(c => c.id === currentClass.id);
        if (stillValid) setCurrentClass(stillValid);
      }
    } catch (err) {
      console.error('Failed to load classes:', err);
    } finally {
      setClassesLoading(false);
    }
  };

  useEffect(() => {
    if (user) {
      loadUserClasses();
    } else {
      setClasses([]);
      setCurrentClass(null);
    }
  }, [user]);

  // Core data powers the dashboard, the notification bell and schedule reminders.
  const term=useSemester(location.pathname.startsWith('/class/') ? currentClass?.id : null,user?.uid);
  const semester=term.number;
  const scope=JSON.stringify([currentClass?.id,user?.uid,semester]);
  const scopeRef=useRef(scope);
  React.useLayoutEffect(()=>{scopeRef.current=scope;},[scope]);
  const contentRequest = useRef(0);
  const [loadedClass,setLoadedClass] = useState(null);
  const [refreshExtra,setRefreshExtra] = useState(0);
  const extra = classResource(location.pathname);
  const files = useMemo(() => extra === 'files' && materials && tasks
    ? classFiles(materials,tasks) : null, [extra,materials,tasks]);

  const loadClassContent = async (cls, silent = false) => {
    if (!cls?.id || !semester || scopeRef.current!==scope) return;
    const request = ++contentRequest.current;
    if (!silent) setContentLoading(true);
    try {
      const result = await Promise.allSettled([
        dbService.schedules.list(cls.id,semester),
        dbService.tasks.list(cls.id,semester),
        dbService.announcements.list(cls.id,semester)
      ]);
      if (request !== contentRequest.current) return;
      [setSchedules,setTasks,setAnnouncements].forEach((set,i)=>{
        if (result[i].status === 'fulfilled') set(result[i].value || []);
        else if (!silent) set([]);
      });
      setLoadedClass(scope);
      if (silent) setRefreshExtra(n=>n+1);
      if (user?.uid && user.phoneNumber && cls.members?.find(m=>m.userId===user.uid)?.phoneNumber !== user.phoneNumber) {
        dbService.classes.syncMemberPhone(cls.id,user.uid,user.phoneNumber).catch(()=>{});
      }
    } finally {
      if (request === contentRequest.current) setContentLoading(false);
    }
  };

  const handleRefreshLogs = () => {
    if (extra === 'logs') setRefreshExtra(n=>n+1);
  };

  useEffect(()=>{
    setLoadedClass(null);
    setSchedules(null);
    setTasks(null);
    setAnnouncements(null);
    if (currentClass?.id) loadClassContent(currentClass);
    return ()=>{contentRequest.current++;};
  },[currentClass?.id,user?.uid,semester]);

  // Discard stale requests on navigation. Background refresh leaves the active page mounted.
  useEffect(()=>{
    setMaterials(null);
    setLogs(null);
  },[extra,currentClass?.id,user?.uid,semester]);

  useEffect(()=>{
    const id=currentClass?.id;
    if (!id || !extra || !semester) return;
    let active=true;
    const set=extra==='files'?setMaterials:setLogs;
    const load=extra==='files'?dbService.files.listMaterials:dbService.logs.list;
    load(id,semester).then(rows=>{if(active) set(rows || []);}).catch(err=>{
      if (!active) return;
      console.warn('Class resource unavailable',err);
      set(prev=>prev || []);
    });
    return ()=>{active=false;};
  },[extra,currentClass?.id,user?.uid,semester,refreshExtra]);

  // Auto-Update & Background Refresh on Tab Focus / Entry
  useEffect(() => {
    let active = true;
    const cleanup = setupGlobalUpdateListeners({
      onRefreshData: async () => {
        if (user) {
          await loadUserClasses();
          if (active && currentClass?.id) {
            await loadClassContent(currentClass, true);
          }
        }
      }
    });
    return () => { active = false; cleanup(); };
  }, [user, currentClass?.id,semester]);

  // Helper to send class notifications via serverless Resend endpoint
  const sendClassNotificationEmail = async ({ subject, type = 'announcement', title, subtitle, message, metaRows = [], photoUrl = null, sendIndividual = true }) => {
    if (semester!==term.active) return;
    try {
      if (isClassBlocked(currentClass)) {
        console.warn('[sendClassNotificationEmail] Pengiriman email di-pause karena kelas terblokir:', currentClass?.name);
        return { success: false, paused: true, message: 'Pengiriman email di-pause karena kelas sedang terblokir.' };
      }

      const recipients = (currentClass?.members || [])
        .filter(m => (m.status || 'approved') === 'approved' && m.email)
        .map(m => m.email);

      const res = await fetch('/api/send-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          classId: currentClass?.id,
          recipients,
          sendIndividual,
          subject,
          type,
          title,
          subtitle: subtitle || `Ruang Kelas ${currentClass?.name || 'Classy'}`,
          message,
          metaRows,
          photoUrl
        })
      });
      return await res.json();
    } catch (err) {
      console.warn('Could not send notification email:', err);
      return null;
    }
  };

  // Handlers for Data Mutations
  const handleAddSchedule = async (item) => {
    const created = await dbService.schedules.create(currentClass.id, item,semester);
    if (scopeRef.current===scope) setSchedules(prev => [...prev, created]);

    const isTemp = Boolean(created.isTemporary);
    const tempType = created.temporaryType || 'Jadwal Sementara';
    const subj = created.subject || created.title || 'Mata Kuliah';

    // Log creation
    try {
      await dbService.logs.create(currentClass.id, {
        actionType: 'schedule_create',
        title: isTemp ? `Jadwal Sementara: ${subj}` : `Jadwal baru: ${subj}`,
        details: `${user?.displayName || 'Komti'} menambahkan ${isTemp ? `jadwal sementara (${tempType})` : 'jadwal perkuliahan'} "${subj}" pada hari ${created.day} jam ${created.startTime}-${created.endTime} WIB${created.room ? ` di ${created.room}` : ''}.${created.temporaryReason ? ` Alasan: ${created.temporaryReason}` : ''}`,
        actor: { name: user?.displayName, email: user?.email, role: currentClass?.userRole },
        targetName: subj,
        color: isTemp ? 'amber' : 'indigo'
      });
      handleRefreshLogs();
    } catch {}

    // Send email notification for new class schedule
    sendClassNotificationEmail({
      subject: `${isTemp ? `[JADWAL SEMENTARA: ${tempType}] ` : '[Jadwal Baru] '}${subj} - Ruang ${created.room || 'Kelas'}`,
      type: 'schedule_update',
      title: `${isTemp ? `⚡ ${tempType}: ` : 'Jadwal Kuliah Baru: '}${subj}`,
      subtitle: `Jadwal Kuliah ${currentClass?.name || 'Classy'}`,
      message: isTemp
        ? `Terdapat jadwal kuliah sementara / pengganti baru untuk mata kuliah ${subj}.${created.temporaryReason ? ` Alasan/Keterangan: ${created.temporaryReason}` : ''}`
        : `Jadwal perkuliahan baru telah ditambahkan untuk mata kuliah ${subj}.`,
      metaRows: [
        ['Mata Kuliah', subj],
        ...(isTemp ? [
          ['Status Jadwal', `⚠️ ${tempType}`],
          ...(created.temporaryDate ? [['Tanggal Berlaku', created.temporaryDate]] : []),
          ...(created.temporaryReason ? [['Keterangan Alasan', created.temporaryReason]] : [])
        ] : []),
        ['Dosen Pengajar', created.lecturer || 'Dosen Pengajar'],
        ['Hari & Jam', `${created.day}, ${created.startTime} - ${created.endTime || 'Selesai'} WIB`],
        ['Ruang Kuliah', created.room || 'Ruang Kelas / Online'],
        ['Kelas / Rombel', currentClass?.name || 'Classy'],
        ...(created.description || created.notes ? [['Catatan', created.description || created.notes]] : [])
      ]
    });

    return created;
  };

  const handleUpdateSchedule = async (scheduleId, updates) => {
    const updated = await dbService.schedules.update(scheduleId, updates);
    if (scopeRef.current===scope) setSchedules(prev => prev.map(s => s.id === scheduleId ? { ...s, ...updated } : s));

    const isTemp = Boolean(updated.isTemporary);
    const tempType = updated.temporaryType || 'Jadwal Sementara';

    // Send email notification for schedule/room update
    const sch = { ...schedules?.find(s => s.id === scheduleId), ...updated };
    if (sch?.subject || sch?.title) {
      const subjectName = sch.subject || sch.title;
      sendClassNotificationEmail({
        subject: `${isTemp ? `[Update Jadwal Sementara] ` : '[Update Jadwal / Ruangan] '}${subjectName} - Ruang ${sch.room || 'Kelas'}`,
        type: 'schedule_update',
        title: `${isTemp ? `⚡ Update ${tempType}: ` : 'Pembaruan Jadwal: '}${subjectName}`,
        subtitle: `Pembaruan Jadwal Kelas ${currentClass?.name || 'Classy'}`,
        message: `Terdapat pembaruan informasi jadwal ${isTemp ? `sementara (${tempType})` : ''} atau ruangan pada mata kuliah ${subjectName}. Mohon periksa jadwal terbaru sebelum perkuliahan dimulai.${sch.temporaryReason ? ` Keterangan: ${sch.temporaryReason}` : ''}`,
        metaRows: [
          ['Mata Kuliah', subjectName],
          ...(isTemp ? [
            ['Status Jadwal', `⚠️ ${tempType}`],
            ...(sch.temporaryDate ? [['Tanggal Berlaku', sch.temporaryDate]] : []),
            ...(sch.temporaryReason ? [['Keterangan Alasan', sch.temporaryReason]] : [])
          ] : []),
          ['Dosen Pengajar', sch.lecturer || 'Dosen Pengajar'],
          ['Hari & Jam', `${sch.day}, ${sch.startTime} - ${sch.endTime || 'Selesai'} WIB`],
          ['Ruangan Terkini', sch.room || 'Ruang Kelas / Online'],
          ['Kelas / Rombel', currentClass?.name || 'Classy'],
          ...(sch.description || sch.notes ? [['Catatan Khusus', sch.description || sch.notes]] : [])
        ]
      });
    }

    return updated;
  };

  const handleDeleteSchedule = async (scheduleId) => {
    const isOwner = currentClass?.ownerId === user?.uid;
    if (!canDeleteAnything(currentClass?.userRole, isOwner)) {
      toast.error('Wakil Komti dan Kepala Divisi tidak memiliki izin menghapus jadwal.');
      return;
    }
    await dbService.schedules.delete(scheduleId);
    if (scopeRef.current===scope) setSchedules(prev => prev.filter(s => s.id !== scheduleId));
  };

  const handleCreateTask = async (item) => {
    const created = await dbService.tasks.create(currentClass.id, item,semester);
    if (scopeRef.current===scope) setTasks(prev => [created, ...prev]);

    // Automatically create designated task folder in Google Drive
    ensureDriveTaskFolder(item.title, currentClass?.name || 'M.Log B').catch(err => {
      console.warn('Gagal menyiapkan folder Drive untuk tugas baru:', err);
    });

    try {
      const typeLabel = item.submissionType === 'group' ? ' (Tugas Kelompok)' : '';
      const attInfo = item.attachments?.length ? ` [${item.attachments.length} Lampiran]` : '';
      await dbService.logs.create(currentClass.id, {
        actionType: 'task_create',
        title: `Tugas baru: ${item.title}${typeLabel}`,
        details: `${user?.displayName || 'Komti'} menambahkan tugas "${item.title}"${typeLabel}${attInfo} untuk mata kuliah ${item.course || '-'}. Tenggat: ${item.dueDate} ${item.dueTime || '23:59'}.`,
        actor: { name: user?.displayName, email: user?.email, role: currentClass?.userRole },
        targetName: item.title,
        color: 'blue'
      });
      handleRefreshLogs();
    } catch {}

    // Send email notification if enabled
    if (item.sendEmailNotification !== false) {
      const isGroup = item.submissionType === 'group';
      const isPaper = item.submissionRequired === false;
      const metaRows = [
        ['Mata Kuliah', item.course || 'Perkuliahan'],
        ['Judul Tugas', item.title],
        ['Jenis Pengerjaan', isGroup ? '👥 Tugas Kelompok (1 Perwakilan Kumpul)' : '👤 Tugas Individu'],
        ['Format Pengumpulan', isPaper ? '📝 Tugas Fisik / Kertas (Paper di Kelas)' : '📁 Upload Berkas (Google Drive)'],
        ['Batas Pengumpulan', `${item.dueDate} pukul ${item.dueTime || '23:59'} WIB`],
        ['Dosen Pengajar', item.lecturer || '-'],
        ['Ruang Kelas', currentClass?.name || 'Classy']
      ];
      if (item.attachments?.length) {
        metaRows.push(['Lampiran Soal', `${item.attachments.length} berkas/foto terlampir di portal`]);
      }

      sendClassNotificationEmail({
        subject: `[TUGAS KULIAH BARU: ${item.course || currentClass?.name || 'Classy'}] ${item.title}`,
        type: 'task_new',
        title: item.title,
        subtitle: `Tugas Kuliah Baru - ${item.course || currentClass?.name || 'Classy'}`,
        message: item.description ? item.description : `Telah ditambahkan penugasan baru untuk mata kuliah ${item.course || '-'}. Harap periksa detail tugas dan instruksi pengumpulan.`,
        metaRows
      }).catch(err => console.warn('Gagal mengirim notifikasi email tugas baru:', err));
    }

    return created;
  };

  const handleUpdateTask = async (taskId, updates) => {
    const updated = await dbService.tasks.update(taskId, updates);
    if (scopeRef.current===scope) setTasks(prev => prev.map(t => t.id === taskId ? { ...t, ...updated } : t));

    try {
      const typeLabel = updated.submissionType === 'group' ? ' (Tugas Kelompok)' : '';
      const attInfo = updated.attachments?.length ? ` [${updated.attachments.length} Lampiran]` : '';
      await dbService.logs.create(currentClass.id, {
        actionType: 'task_update',
        title: `Tugas diperbarui: ${updated.title}${typeLabel}`,
        details: `${user?.displayName || 'Komti'} memperbarui rincian tugas "${updated.title}"${typeLabel}${attInfo} untuk mata kuliah ${updated.course || '-'}. Tenggat: ${updated.dueDate} ${updated.dueTime || '23:59'}.`,
        actor: { name: user?.displayName, email: user?.email, role: currentClass?.userRole },
        targetName: updated.title,
        color: 'indigo'
      });
      handleRefreshLogs();
    } catch {}

    return updated;
  };

  const handleSubmitAssignment = async (taskId, submissionData) => {
    // If student previously submitted files with different URLs, move the old ones to Trash in Drive
    const currentTask = tasks?.find(t => t.id === taskId);
    const existingSub = currentTask?.submissions?.find(s => s.userId === submissionData.userId || s.groupMembers?.some(m => m.userId === submissionData.userId));
    
    const sub = await dbService.tasks.submit(taskId, submissionData);
    if (existingSub && !existingSub.isLink && existingSub.userId === submissionData.userId) {
      const keep = new Set([sub.fileUrl, ...sub.files.map(f => f.url)].map(extractDriveFileId));
      // Only remove uploads with a recorded Drive ID, never external links.
      const itemsToTrash = (existingSub.files || [])
        .filter(f => !f.isLink && f.fileId && !keep.has(f.fileId))
        .map(f => f.fileId);
      if (itemsToTrash.length > 0) {
        try {
          await moveFilesToDriveTrash(itemsToTrash);
        } catch (trashErr) {
          console.warn('Gagal memindahkan berkas tugas lama ke folder Trash di Drive:', trashErr);
        }
      }
    }

    const refreshed = await dbService.tasks.list(currentClass.id,semester);
    if (scopeRef.current===scope) setTasks(refreshed);

    try {
      const targetTask = refreshed.find(t => t.id === taskId);
      const isGroup = Boolean(submissionData.isGroup);
      const isPaper = !submissionData.fileUrl && (!submissionData.files || submissionData.files.length === 0);
      const groupName = (submissionData.groupName || '').trim();
      const groupList = Array.isArray(submissionData.groupMembers) && submissionData.groupMembers.length > 0
        ? submissionData.groupMembers.map(m => m.userName || m.name).filter(Boolean).join(', ')
        : '';
      const fileCountInfo = Array.isArray(submissionData.files) && submissionData.files.length > 1
        ? `${submissionData.files.length} berkas`
        : submissionData.fileName;

      const logTitle = isGroup
        ? `${submissionData.userName} ${isPaper ? 'menandai tugas kelompok selesai' : 'mengumpulkan tugas kelompok'} ${groupName ? `[${groupName}]` : ''}`
        : `${submissionData.userName} ${isPaper ? 'menandai tugas selesai' : 'mengumpulkan tugas'}`;

      const logDetails = isGroup
        ? `${submissionData.userName} ${isPaper ? 'menandai tugas fisik (paper/kertas)' : 'mengumpulkan berkas'} kelompok ${groupName ? `"${groupName}" ` : ''}${fileCountInfo ? `("${fileCountInfo}")` : ''}${groupList ? ` bersama: ${groupList}` : ''} untuk tugas "${targetTask?.title || 'Tugas Kuliah'}".`
        : `${submissionData.userName} ${isPaper ? 'menandai tugas fisik (paper/kertas) selesai dikerjakan' : `mengumpulkan berkas "${fileCountInfo}"`} untuk tugas "${targetTask?.title || 'Tugas Kuliah'}".`;

      await dbService.logs.create(currentClass.id, {
        actionType: 'task_submit',
        title: logTitle,
        details: logDetails,
        actor: { name: submissionData.userName, email: user?.email, role: 'student' },
        targetName: targetTask?.title || '',
        color: 'sky'
      });
      handleRefreshLogs();
    } catch {}

    return sub;
  };

  const handleDeleteSubmission = async (taskId, userId) => {
    const currentTask = tasks?.find(t => t.id === taskId);
    const existingSub = currentTask?.submissions?.find(s => s.userId === userId || s.groupMembers?.some(m => m.userId === userId));
    const urlsToTrash = [
      ...(existingSub?.files?.filter(f => !f.isLink)?.map(f => f.url) || []),
      (!existingSub?.isLink ? existingSub?.fileUrl : null)
    ].filter(Boolean);

    if (urlsToTrash.length > 0) {
      try {
        await moveFilesToDriveTrash(urlsToTrash);
      } catch (trashErr) {
        console.warn('Gagal memindahkan berkas tugas ke folder Trash di Drive:', trashErr);
      }
    }

    await dbService.tasks.unsubmit(taskId, userId);
    const refreshed = await dbService.tasks.list(currentClass.id,semester);
    if (scopeRef.current===scope) setTasks(refreshed);

    try {
      await dbService.logs.create(currentClass.id, {
        actionType: 'task_unsubmit',
        title: `Pengumpulan tugas dibatalkan`,
        details: `${user?.displayName || 'Mahasiswa'} membatalkan pengumpulan tugas "${currentTask?.title || taskId}". Berkas tugas telah dihapus.`,
        actor: { name: user?.displayName, email: user?.email, role: currentClass?.userRole },
        targetName: currentTask?.title || '',
        color: 'rose'
      });
      handleRefreshLogs();
    } catch {}
  };

  const handleAdminUpdateSubmission = async (taskId, submissionId, updates) => {
    await dbService.tasks.updateSubmission(taskId, submissionId, updates);
    const refreshed = await dbService.tasks.list(currentClass.id,semester);
    if (scopeRef.current===scope) setTasks(refreshed);

    try {
      const targetTask = refreshed.find(t => t.id === taskId);
      const groupNames = Array.isArray(updates.groupMembers) && updates.groupMembers.length > 0
        ? updates.groupMembers.map(m => m.userName || m.name).join(', ')
        : '';
      await dbService.logs.create(currentClass.id, {
        actionType: 'task_submit_cleanup',
        title: `Pengumpulan tugas dirapikan oleh Komti`,
        details: `${user?.displayName || 'Komti'} merapikan pengumpulan tugas "${targetTask?.title || taskId}"${groupNames ? ` (Anggota kelompok: ${groupNames})` : ''}.`,
        actor: { name: user?.displayName, email: user?.email, role: currentClass?.userRole },
        targetName: targetTask?.title || '',
        color: 'indigo'
      });
      handleRefreshLogs();
    } catch {}
  };

  const handleAdminMoveSubmission = async (fromTaskId, toTaskId, submissionId) => {
    await dbService.tasks.moveSubmission(fromTaskId, toTaskId, submissionId);
    const refreshed = await dbService.tasks.list(currentClass.id,semester);
    if (scopeRef.current===scope) setTasks(refreshed);

    try {
      const toTask = refreshed.find(t => t.id === toTaskId);
      await dbService.logs.create(currentClass.id, {
        actionType: 'task_submit_move',
        title: `Pengumpulan tugas dipindahkan oleh Komti`,
        details: `${user?.displayName || 'Komti'} memindahkan pengumpulan tugas ke "${toTask?.title || toTaskId}".`,
        actor: { name: user?.displayName, email: user?.email, role: currentClass?.userRole },
        targetName: toTask?.title || '',
        color: 'sky'
      });
      handleRefreshLogs();
    } catch {}
  };

  const handleRefreshSubmissionsData = async () => {
    const refreshedTasks = await dbService.tasks.list(currentClass.id,semester);
    if (scopeRef.current===scope) setTasks(refreshedTasks);
  };

  const handleDeleteTask = async (taskId) => {
    const isOwner = currentClass?.ownerId === user?.uid;
    if (!canDeleteAnything(currentClass?.userRole, isOwner)) {
      toast.error('Wakil Komti dan Kepala Divisi tidak memiliki izin menghapus tugas.');
      return;
    }
    const taskToDelete = tasks?.find(t => t.id === taskId);

    // If this task has submissions with Google Drive URLs, move them to Trash in Drive
    if (taskToDelete?.submissions && taskToDelete.submissions.length > 0) {
      const subUrls = [];
      taskToDelete.submissions.forEach(s => {
        if (Array.isArray(s.files)) {
          s.files.forEach(f => f.url && !subUrls.includes(f.url) && subUrls.push(f.url));
        }
        if (s.fileUrl && !subUrls.includes(s.fileUrl)) {
          subUrls.push(s.fileUrl);
        }
      });
      if (subUrls.length > 0) {
        try {
          await moveFilesToDriveTrash(subUrls);
        } catch (trashErr) {
          console.warn('Gagal memindahkan berkas tugas ke folder Trash di Drive:', trashErr);
        }
      }
    }

    await dbService.tasks.delete(taskId);
    if (scopeRef.current===scope) setTasks(prev => prev.filter(t => t.id !== taskId));

    try {
      await dbService.logs.create(currentClass.id, {
        actionType: 'task_delete',
        title: `Tugas dihapus`,
        details: `${user?.displayName || 'Komti'} menghapus tugas "${taskToDelete?.title || taskId}".`,
        actor: { name: user?.displayName, email: user?.email, role: currentClass?.userRole },
        targetName: taskToDelete?.title || '',
        color: 'rose'
      });
      handleRefreshLogs();
    } catch {}
  };

  const handleUploadFile = async (fileData) => {
    const created = await dbService.files.create(currentClass.id, fileData,semester);
    if (scopeRef.current===scope) setMaterials(prev => prev ? [created, ...prev] : prev);
    return created;
  };

  const handleDeleteFile = async (fileId, fileObj = null) => {
    const isOwner = currentClass?.ownerId === user?.uid;
    if (!canDeleteAnything(currentClass?.userRole, isOwner)) {
      toast.error('Wakil Komti dan Kepala Divisi tidak memiliki izin menghapus berkas.');
      return;
    }
    const targetFile = fileObj || files?.find(f => f.id === fileId);

    // Extract storageUrl or drive fileId
    const targetUrlOrId = targetFile?.driveFileId || targetFile?.storageUrl || (typeof fileId === 'object' ? (fileId?.driveFileId || fileId?.storageUrl) : null);

    // If file has a Google Drive link, move it to 'Trash' folder in Drive instead of permanent deletion
    if (targetUrlOrId) {
      try {
        const trashResult = await moveFileToDriveTrash(targetUrlOrId);
        console.log('Moved file to Drive Trash:', trashResult);
      } catch (trashErr) {
        console.warn('Gagal memindahkan file ke folder Trash di Drive:', trashErr);
      }
    }

    const idToDelete = typeof fileId === 'string' ? fileId : targetFile?.id;
    if (idToDelete) {
      await dbService.files.delete(idToDelete);
      if (scopeRef.current===scope) setMaterials(prev => prev?.filter(f => f.id !== idToDelete) ?? null);

      // If deleted file was a task submission, refresh tasks so task cards reflect it immediately!
      if (targetFile?.isSubmission || (typeof idToDelete === 'string' && idToDelete.startsWith('sub_'))) {
        try {
          const freshTasks = await dbService.tasks.list(currentClass.id,semester);
          if (scopeRef.current===scope) setTasks(freshTasks);
        } catch (taskErr) {
          console.warn('Could not refresh tasks after submission file deletion:', taskErr);
        }
      }
    }

    try {
      await dbService.logs.create(currentClass.id, {
        actionType: 'file_delete',
        title: `Berkas dihapus`,
        details: `${user?.displayName || 'Komti'} menghapus berkas "${targetFile?.name || idToDelete}".`,
        actor: { name: user?.displayName, email: user?.email, role: currentClass?.userRole },
        targetName: targetFile?.name || '',
        color: 'rose'
      });
      handleRefreshLogs();
    } catch {}
  };

  const handleRefreshFiles = async () => {
    if (!currentClass?.id) return;
    try {
      const [freshFiles, freshTasks] = await Promise.all([
        dbService.files.listMaterials(currentClass.id,semester),
        dbService.tasks.list(currentClass.id,semester)
      ]);
      if (scopeRef.current===scope) {
        setMaterials(freshFiles);
        setTasks(freshTasks);
      }
      return classFiles(freshFiles,freshTasks);
    } catch (err) {
      console.error('Error refreshing files:', err);
    }
  };

  const handleCreateAnnouncement = async (item) => {
    const created = await dbService.announcements.create(currentClass.id, item,semester);
    if (scopeRef.current===scope) setAnnouncements(prev => [created, ...prev]);

    try {
      await dbService.logs.create(currentClass.id, {
        actionType: 'announcement_create',
        title: `Pengumuman baru: ${item.title}`,
        details: `${item.author || user?.displayName || 'Komti'} memposting pengumuman: "${item.title}".`,
        actor: { name: item.author || user?.displayName, email: user?.email, role: currentClass?.userRole },
        targetName: item.title,
        color: 'amber'
      });
      handleRefreshLogs();
    } catch {}

    return created;
  };

  const handlePinAnnouncement = async (id, pinned) => {
    if (!canManageAnnouncements(currentClass.userRole, !!user?.uid && user.uid === currentClass.ownerId)) {
      throw new Error('Kamu tidak memiliki izin mengubah sematan.');
    }
    await dbService.announcements.pin(currentClass.id, id, pinned);
    if (scopeRef.current===scope) setAnnouncements(prev => prev?.map(a => a.id === id ? { ...a, pinned } : a));
  };

  const handleDeleteAnnouncement = async (id) => {
    const isOwner = currentClass?.ownerId === user?.uid;
    if (!canDeleteAnything(currentClass?.userRole, isOwner)) {
      toast.error('Wakil Komti tidak memiliki izin menghapus pengumuman.');
      return;
    }
    const annToDelete = announcements?.find(a => a.id === id);
    await dbService.announcements.delete(id);
    if (scopeRef.current===scope) setAnnouncements(prev => prev.filter(a => a.id !== id));

    try {
      await dbService.logs.create(currentClass.id, {
        actionType: 'announcement_delete',
        title: `Pengumuman dihapus`,
        details: `${user?.displayName || 'Komti'} menghapus pengumuman "${annToDelete?.title || id}".`,
        actor: { name: user?.displayName, email: user?.email, role: currentClass?.userRole },
        color: 'slate'
      });
      handleRefreshLogs();
    } catch {}
  };

  const handleUpdateMemberRole = async (classId, targetUserId, newRole) => {
    const targetMember = currentClass?.members?.find(m => m.userId === targetUserId);
    const updatedMembers = await dbService.classes.updateMemberRole(classId, targetUserId, newRole);
    setCurrentClass(prev => {
      if (!prev) return null;
      const isSelf = targetUserId === user?.uid;
      return {
        ...prev,
        members: updatedMembers,
        userRole: isSelf ? newRole : prev.userRole
      };
    });

    try {
      await dbService.logs.create(classId, {
        actionType: 'member_role',
        title: `Peran ${targetMember?.name || 'anggota'} diubah`,
        details: `${user?.displayName || 'Komti'} mengubah peran ${targetMember?.name || 'anggota'} (${targetMember?.email || ''}) menjadi "${newRole}".`,
        actor: { name: user?.displayName, email: user?.email, role: currentClass?.userRole },
        targetName: targetMember?.name || '',
        color: 'purple'
      });
      handleRefreshLogs();
    } catch {}

    await loadUserClasses();
  };

  const handleApproveMember = async (classId, targetUserId) => {
    const updatedMembers = await dbService.classes.approveMember(classId, targetUserId);
    setCurrentClass(prev => {
      if (!prev) return null;
      return {
        ...prev,
        members: updatedMembers,
        memberCount: updatedMembers.filter(m => (m.status || 'approved') === 'approved').length
      };
    });
    await loadUserClasses();
    handleRefreshLogs();
  };

  const handleDenyMember = async (classId, targetUserId) => {
    const updatedMembers = await dbService.classes.denyMember(classId, targetUserId);
    setCurrentClass(prev => {
      if (!prev) return null;
      return {
        ...prev,
        members: updatedMembers,
        memberCount: updatedMembers.filter(m => (m.status || 'approved') === 'approved').length
      };
    });
    await loadUserClasses();
    handleRefreshLogs();
  };

  const handleCancelJoinRequest = async (classId) => {
    if (!user?.uid) return;
    await dbService.classes.cancelJoinRequest(classId, user.uid);
    await loadUserClasses();
    toast.success('Permintaan bergabung telah dibatalkan.');
  };

  const handleRemoveMember = async (classId, targetUserId) => {
    const isSelf = targetUserId === user?.uid;
    const isOwner = currentClass?.ownerId === user?.uid;
    if (!isSelf && !canDeleteAnything(currentClass?.userRole, isOwner)) {
      toast.error('Wakil Komti dan Kepala Divisi tidak memiliki izin mengeluarkan anggota.');
      return;
    }
    const targetMember = currentClass?.members?.find(m => m.userId === targetUserId);
    const updatedMembers = await dbService.classes.removeMember(classId, targetUserId);

    try {
      await dbService.logs.create(classId, {
        actionType: isSelf ? 'member_leave' : 'member_kick',
        title: isSelf ? `${user?.displayName || 'Anggota'} keluar dari kelas` : `${targetMember?.name || 'Anggota'} dikeluarkan dari kelas`,
        details: isSelf 
          ? `Mahasiswa ${user?.displayName || user?.email} telah keluar dari ruang kelas.` 
          : `${user?.displayName || 'Komti'} mengeluarkan ${targetMember?.name || 'anggota'} (${targetMember?.email || ''}) dari ruang kelas.`,
        actor: { name: user?.displayName, email: user?.email, role: currentClass?.userRole },
        targetName: targetMember?.name || '',
        color: isSelf ? 'amber' : 'rose'
      });
      handleRefreshLogs();
    } catch {}

    if (isSelf) {
      setCurrentClass(null);
      await loadUserClasses();
      navigate('/lobby');
      toast.success('Anda telah keluar dari kelas.');
      return;
    }
    setCurrentClass(prev => {
      if (!prev) return null;
      return {
        ...prev,
        members: updatedMembers,
        memberCount: updatedMembers.length
      };
    });
    await loadUserClasses();
  };

  const handleUpdateClassSettings = async (classId, updates) => {
    const updatedClass = await dbService.classes.update(classId, updates, semester);
    setCurrentClass(prev => {
      if (!prev) return null;
      return {
        ...prev,
        ...updatedClass,
        uts: updatedClass.uts || updates.uts || prev.uts,
        userRole: prev.userRole
      };
    });

    try {
      await dbService.logs.create(classId, {
        actionType: 'class_update',
        title: `Pengaturan ruang kelas diperbarui`,
        details: `${user?.displayName || 'Komti'} memperbarui informasi ruang kelas (${updates.name || currentClass?.name}).`,
        actor: { name: user?.displayName, email: user?.email, role: currentClass?.userRole },
        color: 'indigo'
      });
      handleRefreshLogs();
    } catch {}

    await loadUserClasses();
    return updatedClass;
  };

  const handleLogout = async () => {
    try {
      clearActivityEpoch();
      await authService.logout();
    } catch {}
    setUser(null);
    setCurrentClass(null);
    setClasses([]);
    setShowProfileModal(false);
    navigate('/login');
    toast.success('Berhasil keluar.');
  };

  // Loading Screen: Visible loading spinner and logo with manual bypass if connection lags
  if (authLoading) {
    return (
      <div className="min-h-screen w-full bg-[#FDFBF7] flex flex-col items-center justify-center font-sans select-none p-4">
        <div className="flex flex-col items-center gap-3">
          <img 
            src="/icon-192.png"
            alt="Classy" 
            className="w-12 h-12 object-contain" 
            onError={(e) => { e.target.style.display = 'none'; }} 
          />
          <div className="w-5 h-5 border-2 border-slate-200 border-t-indigo-600 rounded-full animate-spin" />
          <span className="text-xs text-slate-500 font-medium tracking-tight">Memuat Classy...</span>
          <button
            type="button"
            onClick={() => setAuthLoading(false)}
            className="mt-3 px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-100 text-[11px] font-semibold text-slate-600 transition-colors cursor-pointer shadow-2xs"
          >
            Lanjut ke Halaman Login &rarr;
          </button>
        </div>
      </div>
    );
  }

  // System Maintenance Mode Guard (Non-superadmins are blocked from the application)
  if (maintenanceConfig.enabled && !isSuperAdmin(user)) {
    return (
      <>
        <Toaster position="top-right" />
        <Suspense fallback={null}>
          <MaintenanceScreen
            config={maintenanceConfig}
            onRefreshStatus={async () => {
              const cfg = await dbService.system.getMaintenanceConfig();
              if (cfg) setMaintenanceConfig(cfg);
            }}
            onSuperadminLogin={(u) => {
              setUser(u);
            }}
          />
        </Suspense>
      </>
    );
  }

  return (
    <>
      <Toaster 
        position="top-right" 
        gutter={8}
        containerStyle={{
          top: 20,
          right: 20,
          zIndex: 99999,
        }}
        toastOptions={{ 
          duration: 3500,
          className: 'classy-toast',
          style: {
            background: '#FFFFFF',
            color: '#0F172A',
            borderRadius: '14px',
            padding: '10px 16px',
            fontSize: '13px',
            fontWeight: '600',
            letterSpacing: '-0.01em',
            boxShadow: '0 10px 25px -4px rgba(15, 23, 42, 0.08), 0 4px 10px -2px rgba(15, 23, 42, 0.04)',
            maxWidth: '440px',
            border: '1px solid #E2E8F0',
          },
          success: {
            duration: 3000,
            iconTheme: {
              primary: '#10B981',
              secondary: '#ECFDF5',
            },
            style: {
              border: '1px solid #D1FAE5',
              background: '#FFFFFF',
              color: '#065F46',
            },
          },
          error: {
            duration: 4000,
            iconTheme: {
              primary: '#EF4444',
              secondary: '#FEF2F2',
            },
            style: {
              border: '1px solid #FFE4E6',
              background: '#FFFFFF',
              color: '#9F1239',
            },
          },
          loading: {
            iconTheme: {
              primary: '#0F172A',
              secondary: '#E2E8F0',
            },
            style: {
              border: '1px solid #E2E8F0',
              background: '#FFFFFF',
              color: '#334155',
            },
          },
        }} 
      />

      {/* Global Superadmin Maintenance Alert Banner */}
      {isSuperAdmin(user) && maintenanceConfig.enabled && (
        <div className="sticky top-0 z-[99999] bg-gradient-to-r from-amber-600 via-orange-600 to-rose-600 text-white px-4 py-2.5 shadow-md flex items-center justify-between gap-3 text-xs font-bold font-sans">
          <div className="flex items-center gap-2">
            <Wrench size={16} className="animate-bounce shrink-0" />
            <span className="truncate">
              ⚠️ MODE PEMELIHARAAN AKTIF: Pengguna biasa saat ini diblokir dari web.
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={handleQuickDisableMaintenance}
              className="px-3 py-1 rounded-lg bg-white text-slate-900 font-extrabold hover:bg-slate-100 transition-colors cursor-pointer text-xs shadow-xs"
            >
              Matikan Pemeliharaan
            </button>
            <button
              onClick={() => setShowGlobalSuperadminModal(true)}
              className="px-3 py-1 rounded-lg bg-black/25 hover:bg-black/35 text-white font-semibold transition-colors cursor-pointer text-xs"
            >
              Kelola
            </button>
          </div>
        </div>
      )}

      {/* Global Superadmin Command Center Modal */}
      {showGlobalSuperadminModal && isSuperAdmin(user) && (
        <Suspense fallback={null}>
          <SuperadminDashboardModal
            isOpen={showGlobalSuperadminModal}
            onClose={() => setShowGlobalSuperadminModal(false)}
            currentUser={user}
            onRefreshParentClasses={loadUserClasses}
          />
        </Suspense>
      )}

      {/* Mandatory Change Temporary Password Modal */}
      {user && mustChangePassword && (
        <ChangeTemporaryPasswordModal
          user={user}
          onSuccess={() => setMustChangePassword(false)}
          onLogout={handleLogout}
        />
      )}

      {/* Mandatory Input NIM Modal (Prompted once when user has no NIM registered) */}
      {user && !mustChangePassword && mustInputNim && (
        <InputNimModal
          user={user}
          classes={classes}
          onSuccess={(savedNim) => {
            setMustInputNim(false);
            loadUserClasses();
          }}
        />
      )}

      <Suspense fallback={<DashboardSkeleton/>}>
      <Routes>
        {/* Reset & Forgot Password - ALWAYS accessible regardless of auth state */}
        <Route 
          path="/reset-password" 
          element={
            <Auth 
              initialMode="update_password"
              onAuthSuccess={(u) => { 
                setUser(u); 
                resetActivityEpoch();
                setMustChangePassword(localStorage.getItem('classy_must_change_temp_password') === 'true');
                navigate('/lobby'); 
              }} 
            />
          } 
        />
        <Route 
          path="/forgot-password" 
          element={
            <Auth 
              initialMode="forgot"
              onAuthSuccess={(u) => { 
                setUser(u); 
                resetActivityEpoch();
                setMustChangePassword(localStorage.getItem('classy_must_change_temp_password') === 'true');
                navigate('/lobby'); 
              }} 
            />
          } 
        />

        {/* Not Logged In */}
        {!user ? (
          <>
            <Route 
              path="/login" 
              element={
                <Auth onAuthSuccess={(u) => { 
                  setUser(u); 
                  resetActivityEpoch();
                  setMustChangePassword(localStorage.getItem('classy_must_change_temp_password') === 'true');
                  navigate('/lobby'); 
                }} />
              } 
            />
            <Route path="*" element={<Navigate to="/login" replace />} />
          </>
        ) : (
          <>
            {/* Redirect / and /login to /lobby */}
            <Route path="/" element={<Navigate to="/lobby" replace />} />
            <Route path="/login" element={<Navigate to="/lobby" replace />} />

            {/* Class Lobby */}
            <Route
              path="/lobby"
              element={
                <ClassLobby
                  currentUser={user}
                  classes={classes}
                  classesLoading={classesLoading}
                  onSelectClass={(cls) => {
                    setCurrentClass(cls);
                    navigate(`/class/${cls.id}/dashboard`);
                  }}
                  onRefreshClasses={loadUserClasses}
                  onCancelJoinRequest={handleCancelJoinRequest}
                  onOpenProfile={() => setShowProfileModal(true)}
                  onLogout={handleLogout}
                />
              }
            />

            {/* Class Workspace Redirect: /class/:classId -> /class/:classId/dashboard */}
            <Route 
              path="/class/:classId" 
              element={<ClassRedirect />} 
            />

            {/* Class Workspace with Tab in URL */}
            <Route
              path="/class/:classId/:tab"
              element={
                <ClassWorkspace
                  term={term}
                  user={user}
                  classes={classes}
                  currentClass={currentClass}
                  setCurrentClass={setCurrentClass}
                  contentLoading={contentLoading}
                  schedules={loadedClass===scope?schedules:null}
                  tasks={loadedClass===scope?tasks:null}
                  files={files}
                  announcements={loadedClass===scope?announcements:null}
                  onRefreshLogs={handleRefreshLogs}
                  handleAddSchedule={handleAddSchedule}
                  handleUpdateSchedule={handleUpdateSchedule}
                  handleDeleteSchedule={handleDeleteSchedule}
                  handleCreateTask={handleCreateTask}
                  handleUpdateTask={handleUpdateTask}
                  handleSubmitAssignment={handleSubmitAssignment}
                  handleDeleteSubmission={handleDeleteSubmission}
                  handleDeleteTask={handleDeleteTask}
                  handleUploadFile={handleUploadFile}
                  handleDeleteFile={handleDeleteFile}
                  handleRefreshFiles={handleRefreshFiles}
                  handlePinAnnouncement={handlePinAnnouncement}
                  handleCreateAnnouncement={handleCreateAnnouncement}
                  handleDeleteAnnouncement={handleDeleteAnnouncement}
                  handleUpdateMemberRole={handleUpdateMemberRole}
                  handleRemoveMember={handleRemoveMember}
                  handleApproveMember={handleApproveMember}
                  handleDenyMember={handleDenyMember}
                  handleUpdateClassSettings={handleUpdateClassSettings}
                  classesLoading={classesLoading}
                  logs={logs}
                  onRefreshClasses={loadUserClasses}
                  handleAdminUpdateSubmission={handleAdminUpdateSubmission}
                  handleAdminMoveSubmission={handleAdminMoveSubmission}
                  handleRefreshSubmissionsData={handleRefreshSubmissionsData}
                  onOpenProfile={() => setShowProfileModal(true)}
                  onLogout={handleLogout}
                />
              }
            />

            {/* Fallback to /lobby */}
            <Route path="*" element={<Navigate to="/lobby" replace />} />
          </>
        )}
      </Routes>
      </Suspense>

      {/* Global User Profile Modal */}
      {showProfileModal && (
        <Suspense fallback={null}>
          <UserProfileModal
            tasks={tasks}
            currentUser={user}
            currentClass={currentClass}
            onClose={() => setShowProfileModal(false)}
            onLogout={handleLogout}
            onUpdateUser={(updated) => setUser(updated)}
            onOpenChangelog={() => setShowChangelogModal(true)}
          />
        </Suspense>
      )}

      {/* Global Changelog / What's New Modal (shows once per version when dismissed) */}
      {user && showChangelogModal && (
        <Suspense fallback={null}>
          <ChangelogModal
            isOpen={showChangelogModal}
            onClose={handleCloseChangelog}
          />
        </Suspense>
      )}
    </>
  );
}

// Helper: Redirect /class/:classId to /class/:classId/dashboard
function ClassRedirect() {
  const { classId } = useParams();
  return <Navigate to={`/class/${classId}/dashboard`} replace />;
}
