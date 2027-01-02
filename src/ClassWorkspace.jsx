import SavedAgenda from './components/SavedAgenda';
import {semesterUts} from './utils/semesters';
import SemesterBar from './components/SemesterBar';
import React, { useState, useEffect, lazy, Suspense } from 'react';
import { useNavigate, useParams, useLocation } from 'react-router-dom';
import { toast } from 'react-hot-toast';
import { dbService, isSuperAdmin, isClassBlocked } from './utils/db';
import { canAccessMemberTasks, canAccessSubmissionsManager, canDeleteAnything } from './utils/permissions';
import { Lock, ShieldCheck, Mail, ArrowLeft, ArrowRight, ShieldAlert, Copy, Check } from 'lucide-react';
import { FocusProvider } from './components/FocusSpace';
import ClassReminder from './components/ClassReminder';
import { canViewAnalytics } from './utils/analytics';
import { useUsage } from './utils/usage';
import { unlockBodyScroll } from './components/ModalPortal';
import ClassSidebar from './components/ClassSidebar';
import ClassDashboard from './components/ClassDashboard';
import ErrorBoundary from './components/ErrorBoundary';
import ClassTopHeader from './components/ClassTopHeader';
import { DashboardSkeleton, TasksSkeleton, ScheduleSkeleton } from './components/SkeletonLoader';

const ClassForum = lazy(() => import('./components/ClassForum'));
const SuperadminDashboardModal = lazy(() => import('./components/SuperadminDashboardModal'));
const ClassAnalytics = lazy(() => import('./components/ClassAnalytics'));
const ClassMembers = lazy(() => import('./components/ClassMembers'));
const ClassUTS = lazy(() => import('./components/ClassUTS'));
const ClassSchedule = lazy(() => import('./components/ClassSchedule'));
const ClassTasks = lazy(() => import('./components/ClassTasks'));
const ClassFiles = lazy(() => import('./components/ClassFiles'));
const ClassAnnouncements = lazy(() => import('./components/ClassAnnouncements'));
const ClassContacts = lazy(() => import('./components/ClassContacts'));

// Heavy modals and non-critical sub-tabs: Lazy loaded for optimal mobile performance and small bundle
const ClassMemberTasks = lazy(() => import('./components/ClassMemberTasks'));
const ClassSubmissionsManager = lazy(() => import('./components/ClassSubmissionsManager'));
const ClassActivityLog = lazy(() => import('./components/ClassActivityLog'));
const ClassStructure = lazy(() => import('./components/ClassStructure'));

export default function ClassWorkspace({
  user,
  classes,
  currentClass: baseClass,
  term,
  setCurrentClass,
  contentLoading, contentErrors, retryContent,
  schedules,
  tasks,
  files,
  announcements,
  handleAddSchedule,
  handleUpdateSchedule,
  handleDeleteSchedule,
  handleCreateTask,
  handleUpdateTask,
  handleSubmitAssignment,
  handleDeleteSubmission,
  handleDeleteTask,
  handleUploadFile,
  handleDeleteFile,
  handleRefreshFiles,
  handlePinAnnouncement,
  handleCreateAnnouncement,
  handleDeleteAnnouncement,
  handleUpdateMemberRole,
  handleRemoveMember,
  handleApproveMember,
  handleDenyMember,
  handleUpdateClassSettings,
  onOrganize,
  logError,
  classesLoading,
  classLoadError,
  agendaFallback,
  logs,
  onRefreshClasses,
  onRefreshLogs,
  onOpenProfile,
  onLogout
}) {
  const currentClass=React.useMemo(()=>baseClass && ({
    ...baseClass, semester:term.number,
    uts:semesterUts(baseClass,term.number)
  }),[baseClass,term.number]);

  const { classId, tab } = useParams();
  const {state} = useLocation();
  const notificationTarget = state?.notification;
  const startCreate = state?.createSemester === term.number && term.number === term.active;
  const navigate = useNavigate();
  const [isTogglingBlock, setIsTogglingBlock] = useState(false);
  const [showSuperadminModal, setShowSuperadminModal] = useState(false);

  const handleToggleClassBlock = async (targetClassId, newBlockedState) => {
    setIsTogglingBlock(true);
    const toastId = toast.loading(newBlockedState ? 'Memblokir kelas...' : 'Membuka blokir kelas...');
    try {
      const updated = await dbService.classes.updateBlockStatus(targetClassId, newBlockedState);
      setCurrentClass(prev => prev && prev.id === targetClassId ? { ...prev, isBlocked: updated.isBlocked, status: updated.status } : prev);
      if (typeof onRefreshClasses === 'function') {
        await onRefreshClasses();
      }
      toast.success(newBlockedState ? 'Kelas berhasil diblokir!' : 'Kelas berhasil diaktifkan / dibuka blokirnya!', { id: toastId });
    } catch (err) {
      toast.error(err.message || 'Gagal memperbarui status kelas', { id: toastId });
    } finally {
      setIsTogglingBlock(false);
    }
  };

  const validTabs = ['dashboard', 'schedule', 'tasks', 'files', 'announcements', 'forum', 'structure', 'contacts', 'members', 'logs', 'submissions', 'member-tasks', 'uts'];
  if (canViewAnalytics(currentClass?.userRole)) validTabs.push('analytics');
  const owner=Boolean(user?.uid && currentClass?.ownerId===user.uid);
  const isUtsActive = Boolean(currentClass?.uts?.enabled);
  const activeTab = validTabs.includes(tab) && (tab!=='uts' || isUtsActive) ? tab : 'dashboard';

  const [toolsClass,setToolsClass]=useState(null);
  useEffect(()=>{
    if (activeTab==='forum') setToolsClass(classId);
  },[activeTab,classId]);

  const tracking=!agendaFallback && Boolean(classId) && currentClass?.id===classId && !isClassBlocked(currentClass);
  useUsage(user?.uid,tracking && currentClass.analyticsEnabled ? classId : null,activeTab);

  // Ensure currentClass matches the URL classId
  useEffect(() => {
    if (!classId || classesLoading) return;

    if (currentClass && currentClass.id === classId) {
      return;
    }

    if (classLoadError) {
      navigate('/lobby',{replace:true});
      return;
    }

    // Try finding from loaded classes
    const matched = classes.find(c => c.id === classId);
    if (matched) {
      if (isSuperAdmin(user)) {
        matched.userRole = 'superadmin';
        matched.membershipStatus = 'approved';
        setCurrentClass(matched);
        return;
      }
      if (matched.membershipStatus && matched.membershipStatus !== 'approved') {
        toast.error('Keanggotaan Anda masih menunggu persetujuan Komti/Dosen.');
        navigate('/lobby');
        return;
      }
      setCurrentClass(matched);
    } else {
      // Direct load via URL: fetch from db
      dbService.classes.get(classId).then((cls) => {
        if (cls) {
          const isSuper = isSuperAdmin(user);
          const isOwner = cls.ownerId === user?.uid;
          const memberObj = (cls.members || []).find(m => m.userId === user?.uid || m.email?.toLowerCase() === user?.email?.toLowerCase());
          const isApproved = isSuper || isOwner || (memberObj && (memberObj.status || 'approved') === 'approved');

          if (!isApproved) {
            toast.error('Keanggotaan Anda masih menunggu persetujuan Komti/Dosen.');
            navigate('/lobby');
            return;
          }

          if (isSuper) {
            cls.userRole = 'superadmin';
            cls.membershipStatus = 'approved';
            setCurrentClass(cls);
          } else if (isOwner || memberObj) {
            cls.userRole = memberObj?.role || (isOwner ? 'komti' : 'student');
            cls.membershipStatus = 'approved';
            setCurrentClass(cls);
          } else {
            toast.error('Anda bukan anggota kelas ini.');
            navigate('/lobby');
          }
        } else {
          toast.error('Kelas tidak ditemukan.');
          navigate('/lobby');
        }
      }).catch(error => {
        if (error?.code==='firestore-quota') toast.error(error.message,{id:'class-quota'});
        navigate('/lobby');
      });
    }
  }, [classId, classes, classesLoading, classLoadError, currentClass, user]);

  // Scroll to top cleanly and ensure body scroll is unlocked when switching tabs
  useEffect(() => {
    unlockBodyScroll(true);
    window.scrollTo(0, 0);
  }, [activeTab]);

  // Realtime Presence Heartbeat (Who's Online)
  useEffect(() => {
    if (!tracking || !currentClass?.id || !user) return;

    // Send immediate heartbeat
    dbService.presence.heartbeat(currentClass.id, user);

    const interval = setInterval(() => {
      dbService.presence.heartbeat(currentClass.id, user);
    }, 25000);

    const handleUnload = () => {
      dbService.presence.setOffline(currentClass.id, user.uid || user.id);
    };
    window.addEventListener('beforeunload', handleUnload);

    return () => {
      clearInterval(interval);
      window.removeEventListener('beforeunload', handleUnload);
      dbService.presence.setOffline(currentClass.id, user.uid || user.id);
    };
  }, [currentClass?.id, user, tracking]);

  const isDataReady = currentClass?.id === classId && schedules !== null && tasks !== null && announcements !== null;

  if (!currentClass || currentClass.id!==classId) {
    return (
      <div className="h-screen w-screen classy-canvas flex items-center justify-center font-sans select-none">
        <div className="w-20 h-20 flex items-center justify-center animate-classy-breathing">
          <img src="/icon-192.png" alt="Classy" className="w-full h-full object-contain" />
        </div>
      </div>
    );
  }

  // Non-superadmin blocked class screen
  if (!isSuperAdmin(user) && isClassBlocked(currentClass)) {
    return (
      <ClassBlockedScreen
        currentClass={currentClass}
        user={user}
        onBackToLobby={() => {
          setCurrentClass(null);
          navigate('/lobby');
        }}
      />
    );
  }

  if (agendaFallback) {
    return (
      <main className="classy-canvas min-h-screen p-4 sm:p-8">
        <div className="mx-auto max-w-3xl">
          <h1 className="text-xl font-bold">Kelas belum bisa dimuat</h1>
          <p role="alert" className="mt-1 text-sm">{classLoadError || 'Jadwal atau tenggat terbaru belum bisa dimuat.'}</p>
          <div className="mt-4 flex flex-wrap gap-3">
            <button type="button" onClick={retryContent} disabled={contentLoading} className="rounded-xl bg-slate-900 px-4 py-3 text-sm text-white">
              {contentLoading ? 'Memuat…' : 'Coba lagi'}
            </button>
            <button type="button" onClick={()=>navigate('/lobby')} className="rounded-xl bg-white px-4 py-3 text-sm">Kembali ke lobi</button>
            <button type="button" onClick={onLogout} className="px-4 py-3 text-sm">Keluar</button>
          </div>
          <SavedAgenda uid={user.uid} classId={classId} semester={term.number}/>
        </div>
      </main>
    );
  }

  return (
    <FocusProvider key={user.uid} uid={user.uid}>
    <div className="classy-dashboard min-h-screen w-full flex flex-col md:flex-row font-sans overflow-x-hidden">
      {term.number===term.active && currentClass.id === classId && <ClassReminder uid={user.uid} classId={classId} schedules={schedules}/>}
      {/* Left Navigation Sidebar */}
      <ClassSidebar
        currentClass={currentClass}
        classes={classes}
        activeTab={activeTab}
        onSelectTab={(newTab) => navigate(`/class/${currentClass.id}/${newTab}`)}
        onSelectClass={(cls) => {
          setCurrentClass(cls);
          navigate(`/class/${cls.id}/dashboard`);
        }}
        onBackToLobby={() => {
          setCurrentClass(null);
          navigate('/lobby');
        }}
        currentUser={user}
        onOpenProfile={onOpenProfile}
        onLogout={onLogout}
      />

      {/* Main Workspace Content Column */}
      <div className="classy-canvas flex-1 min-w-0 min-h-screen flex flex-col">
        {/* Sticky Superadmin Block/Unblock Control Banner */}
        {isSuperAdmin(user) && (
          <div className={`w-full px-4 sm:px-6 py-2.5 border-b flex items-center justify-between gap-3 flex-wrap text-xs font-semibold z-30 transition-colors ${
            isClassBlocked(currentClass)
              ? 'bg-rose-50 dark:bg-rose-950/80 border-rose-200 dark:border-rose-900 text-rose-900 dark:text-rose-200'
              : 'bg-indigo-50 dark:bg-indigo-950/80 border-indigo-200 dark:border-indigo-900 text-indigo-900 dark:text-indigo-200'
          }`}>
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-current text-[10px] font-extrabold uppercase tracking-wide">
                ⚡ Superadmin Control
              </span>
              <span className="text-xs">
                Status Kelas: <strong className={isClassBlocked(currentClass) ? 'text-rose-600 dark:text-rose-400 font-extrabold' : 'text-emerald-600 dark:text-emerald-400 font-extrabold'}>
                  {isClassBlocked(currentClass) ? '🔒 Terblokir (Pending Aktivasi)' : '✅ Aktif (Dapat Diakses Mahasiswa)'}
                </strong>
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowSuperadminModal(true)}
                className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-500 text-white text-xs font-bold transition-all flex items-center gap-1.5 shadow-2xs cursor-pointer"
                title="Buka Pusat Kendali Superadmin"
              >
                <ShieldCheck size={14} />
                <span>📊 Command Center</span>
              </button>

              <button
                type="button"
                onClick={() => handleToggleClassBlock(currentClass.id, !isClassBlocked(currentClass))}
                disabled={isTogglingBlock}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shadow-2xs cursor-pointer disabled:opacity-50 ${
                  isClassBlocked(currentClass)
                    ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                    : 'bg-rose-600 hover:bg-rose-700 text-white'
                }`}
              >
                {isClassBlocked(currentClass) ? (
                  <>
                    <ShieldCheck size={14} />
                    <span>{isTogglingBlock ? 'Memproses...' : '⚡ Buka Blokir / Setujui Kelas Ini'}</span>
                  </>
                ) : (
                  <>
                    <Lock size={14} />
                    <span>{isTogglingBlock ? 'Memproses...' : '🔒 Blokir Kelas Ini'}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        {/* Sticky Top Workspace Header */}
        <ClassTopHeader
          tasks={tasks} schedules={schedules} announcements={announcements}
          onNotification={({tab,id}) => navigate(`/class/${currentClass.id}/${tab}`, {
            state: { notification: { id, tab } }
          })}
          currentClass={currentClass}
          activeTab={activeTab}
          currentUser={user}
          onOpenProfile={onOpenProfile}
        />

        {term.number && term.number!==term.active && <div role="status" className="px-4 pt-3 text-sm">Arsip semester · Buka semester aktif untuk menyimpan perubahan.</div>}
        {currentClass.id===classId && <SemesterBar key={classId} term={term} workspace={currentClass} user={user}/>}

        {/* Continuous Scrolling Banner for UTS Week */}
        {isUtsActive && (
          <div className="w-full bg-gradient-to-r from-red-600 via-rose-600 to-amber-600 text-white shadow-sm overflow-hidden relative z-20 border-b border-red-700/30 select-none py-2 px-3">
            <div className="max-w-6xl mx-auto flex items-center justify-between gap-3">
              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-black/25 text-white text-[10px] font-black uppercase tracking-wider shrink-0 shadow-inner">
                <span className="w-2 h-2 rounded-full bg-yellow-300 animate-ping shrink-0" />
                <span>INFO UTS</span>
              </div>
              <div className="overflow-hidden flex-1 relative mask-scroll-fade">
                <div className="animate-classy-marquee whitespace-nowrap text-xs font-bold tracking-wide flex items-center gap-8 text-white">
                  <span>{currentClass?.uts?.banner || '🔥 MINGGU UTS TELAH TIBA! Tetap semangat, jaga kesehatan, dan maksimalkan persiapan ujian! 🔥'}</span>
                  <span className="text-yellow-300 font-black">•</span>
                  <span>Kunjungi tab khusus <strong>UTS</strong> untuk melihat rangkuman materi, flashcard & quiz latihan!</span>
                  <span className="text-yellow-300 font-black">•</span>
                  <span>{currentClass?.uts?.banner || '🔥 MINGGU UTS TELAH TIBA! Tetap semangat, jaga kesehatan, dan maksimalkan persiapan ujian! 🔥'}</span>
                  <span className="text-yellow-300 font-black">•</span>
                  <span>Kunjungi tab khusus <strong>UTS</strong> untuk melihat rangkuman materi, flashcard & quiz latihan!</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => navigate(`/class/${currentClass.id}/uts`)}
                className="shrink-0 px-3 py-1 rounded-lg bg-white text-red-700 hover:bg-yellow-300 hover:text-red-950 text-[11px] font-black transition-all shadow-xs cursor-pointer flex items-center gap-1 active:scale-95"
              >
                <span>Buka UTS</span>
                <ArrowRight size={12} />
              </button>
            </div>
          </div>
        )}

        <ErrorBoundary>
          <main className={`flex-1 min-w-0 w-full pb-[calc(5.5rem+env(safe-area-inset-bottom,0px))] md:pb-8 px-3.5 sm:px-8 py-4 sm:py-6 mx-auto ${activeTab === 'schedule' ? 'max-w-[1500px]' : 'max-w-6xl'}`}>
            <Suspense fallback={<DashboardSkeleton/>}>
            {toolsClass === classId && (
              <div className={activeTab === 'forum' ? 'contents' : 'hidden'}>
                <ClassForum key={classId} semester={term.number} currentClass={currentClass} currentUser={user} schedules={schedules || []}/>
              </div>
            )}

            </Suspense>
            {contentErrors.length > 0 && <div role="alert" className="rounded-2xl bg-amber-50 p-4 text-sm text-amber-950">
              Gagal memuat {contentErrors.join(', ')}. Data mungkin belum lengkap.
              <button className="ml-2 font-bold underline" disabled={contentLoading} onClick={retryContent}>
                {contentLoading ? 'Memuat…' : 'Coba lagi'}
              </button>
            </div>}
            {term.failed ? null : !isDataReady ? (
              activeTab === 'tasks' ? <TasksSkeleton /> :
              activeTab === 'schedule' ? <ScheduleSkeleton /> :
              <DashboardSkeleton />
            ) : (
              <Suspense fallback={
                activeTab === 'tasks' ? <TasksSkeleton /> :
                activeTab === 'schedule' ? <ScheduleSkeleton /> : <DashboardSkeleton />
              }>
                {activeTab === 'dashboard' && !contentErrors.length && (
                  <ClassDashboard
                    currentClass={currentClass}
                    currentUser={user}
                    activeSemester={term.active}
                    schedules={schedules}
                    tasks={tasks}
                    announcements={announcements}
                    onNavigateTab={(targetTab, create) => navigate(`/class/${currentClass.id}/${targetTab}`, {
                      state: create ? {createSemester:term.number} : null
                    })}
                    onOpenTaskDetail={id => navigate(`/class/${currentClass.id}/tasks?task=${encodeURIComponent(id)}`)}
                    onOpenAnnouncementDetail={() => navigate(`/class/${currentClass.id}/announcements`)}
                  />
                )}

            {activeTab === 'uts' && isUtsActive && (
              <ClassUTS key={JSON.stringify([classId,user.uid,term.number])} files={files}
                currentClass={currentClass}
                currentUser={user}
                schedules={schedules || []}
                tasks={tasks || []}
                onUpdateClassSettings={handleUpdateClassSettings}
              />
            )}

            {activeTab === 'schedule' && (
              <ClassSchedule startCreate={startCreate}
                notificationTarget={notificationTarget?.tab === activeTab ? notificationTarget : null}
                currentClass={currentClass}
                currentUser={user}
                schedules={schedules}
                tasks={tasks}
                onAddSchedule={handleAddSchedule}
                onUpdateSchedule={handleUpdateSchedule}
                onDeleteSchedule={handleDeleteSchedule}
                onNavigateToTask={(taskId) => navigate(`/class/${currentClass.id}/tasks${taskId ? '?task=' + taskId : ''}`)}
              />
            )}

            {activeTab === 'tasks' && (
              <ClassTasks startCreate={startCreate}
                notificationTarget={notificationTarget?.tab === activeTab ? notificationTarget : null}
                currentClass={currentClass}
                currentUser={user}
                tasks={tasks}
                schedules={schedules}
                onCreateTask={handleCreateTask}
                onUpdateTask={handleUpdateTask}
                onSubmitAssignment={handleSubmitAssignment}
                onDeleteSubmission={handleDeleteSubmission}
                onDeleteTask={handleDeleteTask}
              />
            )}

            {activeTab === 'files' && (files===null ? <DashboardSkeleton/> :
              <ClassFiles
                semester={term.number}
                currentClass={currentClass}
                currentUser={user}
                files={files}
                schedules={schedules}
                tasks={tasks}
                onUploadFile={handleUploadFile}
                onDeleteFile={handleDeleteFile}
                onRefreshFiles={handleRefreshFiles}
              />
            )}

            {activeTab === 'announcements' && (
              <ClassAnnouncements startCreate={startCreate}
                notificationTarget={notificationTarget?.tab === activeTab ? notificationTarget : null}
                currentClass={currentClass}
                currentUser={user}
                announcements={announcements}
                onPinAnnouncement={handlePinAnnouncement}
                onCreateAnnouncement={handleCreateAnnouncement}
                onDeleteAnnouncement={handleDeleteAnnouncement}
              />
            )}

            {activeTab === 'structure' && (
              <Suspense fallback={<DashboardSkeleton />}>
                <ClassStructure
                  currentClass={currentClass}
                  currentUser={user}
                  schedules={schedules}
                />
              </Suspense>
            )}

            {activeTab === 'contacts' && (
              <ClassContacts key={classId}
                currentClass={currentClass}
                currentUser={user}
                schedules={schedules}
                onNavigateTab={(targetTab) => navigate(`/class/${currentClass.id}/${targetTab}`)}
              />
            )}

            {activeTab === 'members' && (
              <ClassMembers
                onOpenProfile={onOpenProfile}
                currentClass={currentClass}
                currentUser={user}
                onUpdateMemberRole={handleUpdateMemberRole}
                onRemoveMember={handleRemoveMember}
                onApproveMember={handleApproveMember}
                onDenyMember={handleDenyMember}
                onUpdateClassSettings={handleUpdateClassSettings}
                onNavigateTab={(targetTab) => navigate(`/class/${currentClass.id}/${targetTab}`)}
              />
            )}

            {activeTab === 'analytics' && currentClass.id === classId && (
              currentClass.analyticsEnabled ? (
                <ClassAnalytics key={classId + ':' + user.uid} classId={classId} uid={user.uid}/>
              ) : (
                <section className="rounded-3xl bg-white p-6">
                  <h2 className="text-xl font-bold">Analitik kelas dijeda</h2>
                  <p className="mt-2 text-sm">Pencatatan aktivitas dijeda untuk menghemat kuota kelas. Riwayat yang sudah tersimpan tetap ada.</p>
                </section>
              )
            )}
            {activeTab === 'logs' && (!canDeleteAnything(currentClass.userRole,owner) ? <p>Akses log terbatas untuk Komti dan dosen.</p> : logs===null ? <DashboardSkeleton/> :
              <Suspense fallback={<DashboardSkeleton />}>
                <ClassActivityLog
                  currentClass={currentClass}
                  currentUser={user}
                  logs={logs || []} failed={logError}
                  loading={contentLoading}
                  onRefresh={onRefreshLogs}
                />
              </Suspense>
            )}

            {activeTab === 'submissions' && (!canAccessSubmissionsManager(currentClass.userRole,owner) ? <p>Akses pengumpulan terbatas untuk pengurus kelas.</p> :
              <Suspense fallback={<TasksSkeleton />}>
                <ClassSubmissionsManager
                  currentClass={currentClass}
                  currentUser={user}
                  tasks={tasks || []}
                  onOrganize={onOrganize}
                  onUpdateClassSettings={handleUpdateClassSettings}
                />
              </Suspense>
            )}

            {activeTab === 'member-tasks' && (
              <Suspense fallback={<TasksSkeleton />}>
                {canAccessMemberTasks(currentClass?.userRole, currentClass?.ownerId === user?.uid, currentClass, user) ? (
                  <ClassMemberTasks
                    currentClass={currentClass}
                    currentUser={user}
                    tasks={tasks || []}
                    schedules={schedules || []}
                    onNavigateToTask={(taskId) => {
                      navigate(`/class/${classId}/tasks?task=${encodeURIComponent(taskId)}`);
                    }}
                  />
                ) : (
                  <div className="bg-white rounded-3xl p-8 text-center border border-slate-200 max-w-md mx-auto my-12 space-y-3 shadow-sm">
                    <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
                      <ShieldAlert size={24} />
                    </div>
                    <h3 className="font-extrabold text-base text-slate-900">Akses Terbatas</h3>
                    <p className="text-xs text-slate-500 leading-relaxed">
                      Halaman monitoring progres tugas per anggota hanya dapat diakses oleh Komti, Wakil Komti, dan Penanggung Jawab (PJ) kelas.
                    </p>
                    <button
                      onClick={() => navigate(`/class/${classId}/dashboard`)}
                      className="px-4 py-2 bg-slate-900 text-white text-xs font-bold rounded-xl hover:bg-slate-800 transition-colors cursor-pointer"
                    >
                      Kembali ke Dashboard
                    </button>
                  </div>
                )}
              </Suspense>
            )}
              </Suspense>
            )}
          </main>
        </ErrorBoundary>
      </div>

      {/* Superadmin Command Center Modal */}
      {showSuperadminModal && (
        <Suspense fallback={null}>
          <SuperadminDashboardModal
            currentUser={user}
            isOpen={showSuperadminModal}
            onClose={() => setShowSuperadminModal(false)}
            onSelectClass={(cls) => {
              setCurrentClass(cls);
              navigate(`/class/${cls.id}/dashboard`);
            }}
            onRefreshParentClasses={async () => {
              if (typeof onRefreshClasses === 'function') {
                await onRefreshClasses();
              }
            }}
          />
        </Suspense>
      )}
    </div>
    </FocusProvider>
  );
}

// Screen displayed when a non-superadmin attempts to access a blocked class
function ClassBlockedScreen({ currentClass, user, onBackToLobby }) {
  const [copiedEmail, setCopiedEmail] = useState(false);

  const handleCopyEmail = () => {
    navigator.clipboard.writeText('arya@exars.my.id');
    setCopiedEmail(true);
    toast.success('Email admin (arya@exars.my.id) disalin ke clipboard!');
    setTimeout(() => setCopiedEmail(false), 2500);
  };

  const mailtoHref = `mailto:arya@exars.my.id?subject=${encodeURIComponent(`Permintaan Buka Blokir Kelas: ${currentClass?.name || ''} (${currentClass?.classIdentifier || ''})`)}&body=${encodeURIComponent(`Halo Superadmin Arya,\n\nSaya ingin mengajukan pembukaan blokir / aktivasi kelas berikut di Classy:\n- Nama Kelas: ${currentClass?.name || '-'}\n- Kode/Rombel: ${currentClass?.classIdentifier || '-'}\n- Dosen: ${currentClass?.lecturer || '-'}\n- Pemohon: ${user?.displayName || '-'} (${user?.email || '-'})\n\nMohon bantuannya untuk memeriksa dan membuka blokir kelas ini agar kami dapat mengakses ruang kelas. Terima kasih.`)}`;

  return (
    <div className="min-h-screen w-screen classy-canvas dark:bg-[#0B0F19] text-[#1E293B] dark:text-slate-100 flex flex-col items-center justify-center p-4 sm:p-6 font-sans">
      <div className="max-w-md w-full bg-white dark:bg-[#151D2F] border border-rose-200 dark:border-rose-900/60 rounded-3xl p-6 sm:p-8 shadow-xl text-center space-y-6 relative overflow-hidden">
        {/* Top accent line */}
        <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-rose-500 via-red-500 to-amber-500" />

        {/* Lock Icon Badge */}
        <div className="w-16 h-16 rounded-3xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-900 text-rose-600 dark:text-rose-400 flex items-center justify-center mx-auto shadow-sm">
          <Lock size={32} />
        </div>

        <div className="space-y-2">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-100 dark:bg-rose-950/80 text-rose-700 dark:text-rose-300 text-xs font-bold border border-rose-200 dark:border-rose-800">
            <ShieldAlert size={13} />
            <span>Akses Kelas Dibatasi / Menunggu Aktivasi</span>
          </div>

          <h2 className="text-xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            {currentClass?.name || 'Ruang Kelas'}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {currentClass?.classIdentifier} {currentClass?.lecturer ? `· ${currentClass.lecturer}` : ''}
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-rose-50/80 dark:bg-rose-950/30 border border-rose-200/80 dark:border-rose-900/40 text-left space-y-2 text-xs text-rose-900 dark:text-rose-200">
          <p className="leading-relaxed">
            Ruang kelas ini berstatus terblokir atau memerlukan verifikasi dan persetujuan dari <strong>Superadmin</strong> sebelum dapat diakses oleh anggota kelas.
          </p>
          <p className="leading-relaxed text-[11px] text-rose-800 dark:text-rose-300">
            Silakan kirim email konfirmasi ke Superadmin untuk meminta pembukaan blokir kelas ini.
          </p>
        </div>

        {/* Admin Contact Box */}
        <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/60 text-xs flex items-center justify-between gap-2">
          <div className="text-left">
            <span className="text-[10px] uppercase font-bold text-slate-400 dark:text-slate-500 block">Email Superadmin</span>
            <span className="font-mono font-bold text-slate-800 dark:text-slate-200 text-xs">arya@exars.my.id</span>
          </div>
          <button
            type="button"
            onClick={handleCopyEmail}
            className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-white dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition-colors cursor-pointer"
            title="Salin Email"
          >
            {copiedEmail ? <Check size={16} className="text-emerald-600" /> : <Copy size={16} />}
          </button>
        </div>

        {/* Action Buttons */}
        <div className="space-y-2.5 pt-2">
          <a
            href={mailtoHref}
            className="w-full py-3 px-4 rounded-2xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs transition-all flex items-center justify-center gap-2 shadow-sm cursor-pointer"
          >
            <Mail size={16} />
            <span>Kirim Email ke arya@exars.my.id</span>
          </a>

          <button
            type="button"
            onClick={onBackToLobby}
            className="w-full py-2.5 px-4 rounded-2xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-semibold text-xs transition-all flex items-center justify-center gap-2 cursor-pointer"
          >
            <ArrowLeft size={14} />
            <span>Kembali ke Class Lobby</span>
          </button>
        </div>
      </div>
    </div>
  );
}
