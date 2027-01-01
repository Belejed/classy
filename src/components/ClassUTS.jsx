import ExamLibrary from './uts/ExamLibrary';
import {studyFiles} from '../utils/examStudy';
import React, { useState } from 'react';
import { 
  BookOpen, 
  Brain, 
  HelpCircle, 
  Calendar, 
  Layers,
} from 'lucide-react';
import { isClassManager } from '../utils/permissions';

// Subcomponents
import UtsScheduleCountdown from './uts/UtsScheduleCountdown';
import UtsMaterialsHub from './uts/UtsMaterialsHub';
import UtsFlashcardsPro from './uts/UtsFlashcardsPro';
import UtsQuizEngine from './uts/UtsQuizEngine';
import UtsManageModal from './uts/UtsManageModal';
import { 
  initialUtsMaterials, 
  initialUtsFlashcards, 
  initialUtsQuizzes,
  initialUtsExamSchedule
} from '../data/utsData';

export default function ClassUTS({ 
  currentClass, 
  currentUser, 
  schedules = [], 
  tasks = [],
  files,
  onUpdateClassSettings 
}) {
  const [activeSection, setActiveSection] = useState('library');
  const [selectedCourseFilter, setSelectedCourseFilter] = useState('all');
  const [showManageModal, setShowManageModal] = useState(false);
  const [manageInitialTab, setManageInitialTab] = useState('control');

  const uts = currentClass?.uts || {};
  const role = currentClass?.userRole || 'student';
  const isOwner = currentClass?.ownerId === currentUser?.uid;
  const isManager = isClassManager(role, isOwner);

  // Storage key prefix
  const storagePrefix = `classy_uts_${currentClass?.id}_${currentUser?.uid || 'guest'}${currentClass?.semester>1?'-s'+currentClass.semester:''}`;

  // Topic progress checklist
  const [checkedTopics, setCheckedTopics] = useState(() => {
    try {
      const saved = localStorage.getItem(`${storagePrefix}_checklist`);
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  const handleToggleTopic = (topicKey) => {
    setCheckedTopics(prev => {
      const next = { ...prev, [topicKey]: !prev[topicKey] };
      try {
        localStorage.setItem(`${storagePrefix}_checklist`, JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  const useLegacy=Boolean(uts.enabled && !(currentClass?.semester>1) &&
    !uts.customized && !uts.updatedAt && !uts.isCustomized);
  const materialsList=uts.materials ?? (useLegacy ? initialUtsMaterials : []);
  const flashcardsList=uts.flashcards ?? (useLegacy ? initialUtsFlashcards : []);
  const quizzesList=uts.quizzes ?? (useLegacy ? initialUtsQuizzes : []);
  const examScheduleList=uts.examSchedule ?? (useLegacy ? initialUtsExamSchedule : []);
  const resources=studyFiles(files);
  function open(section,course='all') {
    setSelectedCourseFilter(course);
    setActiveSection(section);
  }

  const availableCourses = Array.from(new Set([
    ...(schedules || []).map(s => s.subject || s.title || s.course),
    ...(tasks || []).map(t => t.course),
    ...materialsList.map(m => m.course),
    ...resources.map(f=>f.course), ...quizzesList.map(q=>q.course)
  ].filter(Boolean))).sort((a, b) => a.localeCompare(b, 'id'));

  // Progress summary
  const totalTopics = materialsList.reduce((acc, m) => acc + (m.topics?.length || 0), 0);
  const completedTopics = materialsList.reduce((total,material)=>total+
    (material.topics || []).filter((_,i)=>checkedTopics[material.id+'_'+i]).length,0);


  const handleOpenManage = (tab = 'quiz') => {
    setManageInitialTab(tab);
    setShowManageModal(true);
  };

  const handleSaveAllUtsData = async (updatedUts) => {
    if (!onUpdateClassSettings || !currentClass?.id) return;
    await onUpdateClassSettings(currentClass.id, {
      uts: updatedUts
    });
  };

  return (
    <div className="space-y-6 font-sans pb-12 animate-in fade-in duration-300">
      
      <header className="rounded-3xl bg-[#fffdf9] p-5 sm:p-6 flex flex-wrap gap-4 justify-between items-center">
        <div className="min-w-0 flex-1 basis-64">
          <p className="text-xs text-slate-600">Semester {currentClass?.semester || 1} · {currentClass?.name}</p>
          <h1 className="text-2xl font-bold tracking-tight mt-1 break-words">{uts.title || 'Persiapan UTS'}</h1>
          {uts.notes && <p className="text-sm mt-2 text-slate-600 break-words">{uts.notes}</p>}
        </div>
        {isManager && <div className="flex flex-wrap gap-2 text-sm font-semibold">
          <button onClick={()=>handleOpenManage('control')} className="rounded-full bg-[#eee9fa] px-4 py-3">Pengaturan ujian</button>
          <button onClick={()=>handleOpenManage('quiz')} className="rounded-full bg-[#292534] text-white px-4 py-3">Kelola soal dan materi</button>
        </div>}
      </header>

      {/* 2. Primary Feature Navigation Bar */}
      <div className="flex flex-wrap gap-1.5 p-1.5 bg-white rounded-2xl shadow-xs">
        {[
          { id: 'library', label: 'Bahan belajar', icon: Layers, badge: resources.length },
          { id: 'schedule', label: 'Jadwal ujian', icon: Calendar, badge: examScheduleList.length },
          { id: 'materials', label: 'Kisi-kisi', icon: BookOpen, badge: `${completedTopics}/${totalTopics}` },
          { id: 'flashcards', label: 'Flashcard', icon: Brain, badge: `${flashcardsList.length}` },
          { id: 'quiz', label: 'Latihan kuis', icon: HelpCircle, badge: quizzesList.length }
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeSection === tab.id;
          return (
            <button
              key={tab.id}
              aria-pressed={isActive} onClick={() => open(tab.id)}
              className={`flex-1 min-w-[130px] flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                isActive
                  ? 'bg-[#a9c8f4] text-[#1c263a]'
                  : 'text-slate-600 hover:text-red-600 hover:bg-rose-50/50'
              }`}
            >
              <Icon size={15} className={isActive ? 'text-[#1c263a]' : 'text-slate-400'} />
              <span>{tab.label}</span>
              {tab.badge && (
                <span className={`text-[10px] px-1.5 py-0.2 rounded-md font-mono ${
                  isActive ? 'bg-white/65 text-[#1c263a]' : 'bg-rose-100 text-rose-700'
                }`}>
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* 3. Section Content Rendering */}
      {activeSection==='library' && <ExamLibrary files={resources} loading={files===null}
        quizzes={quizzesList} materials={materialsList} storagePrefix={storagePrefix} open={open}/>}
      {activeSection === 'schedule' && (
        <UtsScheduleCountdown
          examList={examScheduleList}
          onSelectCourse={(courseName) => {
            setSelectedCourseFilter(courseName);
            setActiveSection('materials');
          }}
        />
      )}

      {activeSection === 'materials' && (
        <UtsMaterialsHub
          materials={materialsList}
          checkedTopics={checkedTopics}
          onToggleTopic={handleToggleTopic}
          selectedCourse={selectedCourseFilter === 'all' ? null : selectedCourseFilter}
          onSelectCourse={setSelectedCourseFilter}
          isManager={isManager}
          onOpenManage={handleOpenManage}
        />
      )}

      {activeSection === 'flashcards' && (
        <UtsFlashcardsPro
          flashcards={flashcardsList}
          selectedCourse={selectedCourseFilter === 'all' ? null : selectedCourseFilter}
          onSelectCourse={setSelectedCourseFilter}
          storagePrefix={storagePrefix}
          isManager={isManager}
          onOpenManage={handleOpenManage}
        />
      )}

      {activeSection === 'quiz' && (
        <UtsQuizEngine storagePrefix={storagePrefix}
          quizzes={quizzesList}
          selectedCourse={selectedCourseFilter === 'all' ? null : selectedCourseFilter}
          onSelectCourse={setSelectedCourseFilter}
          isManager={isManager}
          onOpenManage={handleOpenManage}
        />
      )}

      {/* 4. Full UTS Content & Quiz Manager Modal for Komti */}
      {showManageModal && isManager && <UtsManageModal
        isOpen={showManageModal && isManager}
        onClose={() => setShowManageModal(false)}
        initialTab={manageInitialTab}
        uts={uts}
        currentClass={currentClass}
        materials={materialsList}
        flashcards={flashcardsList}
        quizzes={quizzesList}
        examSchedule={examScheduleList}
        availableCourses={availableCourses}
        onSave={handleSaveAllUtsData}
      />}

    </div>
  );
}
