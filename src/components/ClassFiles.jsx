import ClassySelect from './ClassySelect';
import React, { useState, useRef, useMemo, useEffect } from 'react';
import { 
  Folder, 
  Upload, 
  Download, 
  ExternalLink, 
  X, 
  FileText, 
  Image as ImageIcon, 
  Archive, 
  Code, 
  Trash2, 
  File, 
  ChevronRight, 
  ArrowLeft, 
  Check, 
  Layers,
  FolderOpen,
  RefreshCw,
  UploadCloud,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { uploadToGoogleDrive, checkDriveFiles, extractDriveFileId } from '../utils/driveUpload';
import { dbService } from '../utils/db';
import { canManageFiles, canDeleteAnything, isClassManager } from '../utils/permissions';
import ModalPortal from './ModalPortal';
import ConfirmModal from './ConfirmModal';
import {DirectorySearch} from './ClassDirectory';
import {categories,folderOf,selectMaterials,countFolders} from '../utils/materialLibrary';
import './materials.css';

const FOLDER_PRESETS = [
  { label: 'Materi Kuliah', category: 'Material', icon: '📚' },
  { label: 'Pedoman & Silabus', category: 'Material', icon: '📋' },
  { label: 'Tugas Perkuliahan', category: 'Assignments', icon: '📝' },
  { label: 'Umum', category: 'Other', icon: '📁' }
];

export default function ClassFiles({
  currentClass,
  semester=1,
  currentUser,
  files = [],
  schedules = [],
  tasks = [],
  onUploadFile,
  onDeleteFile,
  onRefreshFiles
}) {
  const [viewMode, setViewMode] = useState('folders'); // 'folders' | 'all'
  const [activeFolder, setActiveFolder] = useState(null); // null = root, string = folder name
  const [isSyncing, setIsSyncing] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [selectedCourse, setSelectedCourse] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  
  // Preview Modal
  const [selectedId, setSelectedId] = useState(null);
  
  // In-app Delete Confirmation Modal
  const [fileToDelete, setFileToDelete] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);
  
  // Upload Modal
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [uploadName, setUploadName] = useState('');
  const [uploadCategory, setUploadCategory] = useState('Material');
  const [uploadFolder, setUploadFolder] = useState('Materi Kuliah');
  const [uploadCourse, setUploadCourse] = useState('');
  const [isCustomCourse, setIsCustomCourse] = useState(false);
  const [isCustomFolder, setIsCustomFolder] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [step,setStep] = useState(0);
  const [recentlyUploadedId, setRecentlyUploadedId] = useState(null);
  const [backgroundUploads, setBackgroundUploads] = useState([]);
  const [isWidgetExpanded, setIsWidgetExpanded] = useState(true);
  const fileInputRef = useRef(null);
  const [selectedFiles, setSelectedFiles] = useState([]);


  // Prevent accidental page refresh while files are actively uploading in background
  useEffect(() => {
    const hasUploading = backgroundUploads.some(u => u.status === 'uploading');
    if (!hasUploading) return;

    const handleBeforeUnload = (e) => {
      e.preventDefault();
      e.returnValue = 'Proses pengunggahan berkas sedang berlangsung di latar belakang. Jika halaman dimuat ulang, pengunggahan akan terputus.';
      return e.returnValue;
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [backgroundUploads]);

  const role = currentClass?.userRole;
  const isOwner = currentClass?.ownerId === currentUser?.uid;
  const isManager = isClassManager(role, isOwner);
  const canUpload = canManageFiles(role, isOwner);
  const canDeleteFile = canDeleteAnything(role, isOwner);

  // Filter files so regular students cannot see other students' submissions in the Files tab
  const visibleFiles = useMemo(() => {
    const safeFiles = Array.isArray(files) ? files : [];
    if (isManager) return safeFiles;
    return safeFiles.filter(f => {
      const isSubmission = f.isSubmission || f.category === 'Submission' || (f.folder && f.folder.startsWith('Tugas:'));
      // Non-submission files (materials, guides, announcements, questions) are public to everyone
      if (!isSubmission) return true;

      // Submission files: only visible if currentUser is the author or in the groupMembers
      const currentUid = currentUser?.uid;
      const currentEmail = (currentUser?.email || '').toLowerCase().trim();
      const currentName = (currentUser?.displayName || '').toLowerCase().trim();

      const isOwner = (currentUid && f.userId === currentUid) || 
                      (currentEmail && ((f.userEmail && f.userEmail.toLowerCase().trim() === currentEmail) || (f.email && f.email.toLowerCase().trim() === currentEmail))) ||
                      (currentName && f.uploadedBy && f.uploadedBy.toLowerCase() === currentName);

      const isGroupMember = Array.isArray(f.groupMembers) && f.groupMembers.some(m => {
        const mUid = m.userId || m.uid || m.id;
        const mEmail = (m.userEmail || m.email || '').toLowerCase().trim();
        return (currentUid && mUid === currentUid) || (currentEmail && mEmail === currentEmail);
      });
      return isOwner || isGroupMember;
    });
  }, [files, isManager, currentUser?.uid, currentUser?.email, currentUser?.displayName]);

  // Available courses dynamically gathered from schedules, tasks, files, and class defaults
  const availableCourses = useMemo(() => {
    const courseMap = new Map();
    const addCourse = (raw) => {
      if (!raw) return;
      const clean = raw.trim().replace(/\s+/g, ' ');
      if (!clean) return;
      if (clean.toLowerCase() === 'umum' || clean.toLowerCase() === (currentClass?.name || '').toLowerCase()) return;
      const key = clean.toLowerCase();
      if (!courseMap.has(key)) {
        courseMap.set(key, clean);
      }
    };

    (schedules || []).forEach(s => addCourse(s.subject || s.title || s.course));
    (tasks || []).forEach(t => addCourse(t.course));
    visibleFiles.forEach(f => addCourse(f.course));

    return ['Umum',...Array.from(courseMap.values()).sort((a,b)=>a.localeCompare(b,'id'))];
  },[schedules,tasks,visibleFiles,currentClass?.name]);

  const [expanded,setExpanded] = useState(false);
  const [order,setOrder] = useState('date');
  const filteredFiles = useMemo(()=>selectMaterials(visibleFiles,{
    folder:activeFolder, course:selectedCourse, category:selectedCategory, query:searchQuery, order
  }),[visibleFiles,activeFolder,selectedCourse,selectedCategory,searchQuery,order]);
  const folders = useMemo(()=>countFolders(filteredFiles),[filteredFiles]);
  const folderOptions = useMemo(()=>[...new Set([...FOLDER_PRESETS.map(p=>p.label),...visibleFiles.map(folderOf)])],[visibleFiles]);
  const root = viewMode==='folders' && !activeFolder && !searchQuery.trim();
  const hasFilters = searchQuery || selectedCategory!=='All' || selectedCourse!=='all';
  const selectedFile = selectedId == null ? null : filteredFiles.find(file=>file.id===selectedId);
  const index = selectedFile ? filteredFiles.indexOf(selectedFile) : -1;
  const ready = selectedFiles.length>0 && (selectedFiles.length>1 || uploadName.trim()) && uploadCourse.trim() && uploadFolder.trim();
  const reset = ()=>{
    setSelectedCourse('all');
    setSelectedCategory('All');
    setSearchQuery('');
  };

  const getFileExtension = (name = '', type = '') => {
    return ((name.includes('.') && name.split('.').pop()) || type || '').toLowerCase();
  };

  const getFileIcon = (type = '', name = '') => {
    const ext = getFileExtension(name, type);
    if (ext === 'pdf') return <FileText className="text-rose-500" size={22} />;
    if (['jpg', 'jpeg', 'png', 'webp', 'gif', 'svg'].includes(ext)) return <ImageIcon className="text-blue-500" size={22} />;
    if (['zip', 'rar', '7z', 'tar'].includes(ext)) return <Archive className="text-amber-500" size={22} />;
    if (['js', 'jsx', 'ts', 'tsx', 'html', 'css', 'py', 'sql', 'java', 'c', 'cpp'].includes(ext)) return <Code className="text-emerald-500" size={22} />;
    return <File className="text-slate-500" size={22} />;
  };

  const handleOpenUpload = (folderOverride) => {
    const targetFolder = folderOverride || activeFolder || 'Materi Kuliah';
    setUploadFolder(targetFolder);
    setUploadCategory(FOLDER_PRESETS.find(p=>p.label===targetFolder)?.category || (targetFolder.startsWith('Tugas:')?'Assignments':'Material'));
    setUploadCourse(selectedCourse==='all'?'Umum':selectedCourse);
    setStep(0);
    setShowUploadModal(true);
  };

  const handleCloseUploadModal = () => {

    setShowUploadModal(false);
    setSelectedFiles([]);
    setUploadName('');
    setIsCustomCourse(false);
    setIsCustomFolder(false);
    setIsDragging(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleFilesAdded = (incomingFiles) => {
    const filesArray = Array.from(incomingFiles || []);
    if (filesArray.length === 0) return;

    const maxBytes = 35 * 1024 * 1024;
    const valid = [];
    let oversizedCount = 0;

    filesArray.forEach(file => {
      if (file.size > maxBytes) {
        oversizedCount++;
      } else {
        valid.push(file);
      }
    });

    if (oversizedCount > 0) {
      toast.error(`${oversizedCount} berkas melebihi batas maksimal 35 MB dan dilewati.`);
    }

    if (valid.length > 0) {
      setSelectedFiles(prev => {
        const existingKeys = new Set(prev.map(f => `${f.name}_${f.size}`));
        const newUnique = valid.filter(f => {
          const key = f.name+'_'+f.size;
          if (existingKeys.has(key)) return false;
          existingKeys.add(key);
          return true;
        });
        if (newUnique.length < valid.length) {
          toast('Beberapa berkas duplikat dilewati.', { icon: 'ℹ️' });
        }
        const updated = [...prev, ...newUnique];
        if (updated.length === 1 && (!uploadName || uploadName === prev[0]?.name)) {
          setUploadName(updated[0].name);
        }
        return updated;
      });

      // Auto-detect course from first valid file if not custom
      const first = valid[0];
      if (first && !selectedFiles.length && !isCustomCourse && uploadCourse==='Umum') {
        const lowerName = first.name.toLowerCase();
        for (const c of availableCourses) {
          const lowerC = c.toLowerCase();
          if (
            lowerName.includes(lowerC) ||
            (lowerC.includes('mikro') && lowerName.includes('mikro')) ||
            (lowerC.includes('matematika') && (lowerName.includes('matematika') || lowerName.includes('matek') || lowerName.includes('mte'))) ||
            (lowerC.includes('akuntansi') && (lowerName.includes('akuntansi') || lowerName.includes('akunt') || lowerName.includes('pak'))) ||
            (lowerC.includes('logistik') && (lowerName.includes('logistik') || lowerName.includes('plo'))) ||
            (lowerC.includes('transportasi') && (lowerName.includes('transportasi') || lowerName.includes('ptr'))) ||
            (lowerC.includes('pancasila') && (lowerName.includes('pancasila') || lowerName.includes('ppa'))) ||
            (lowerC.includes('bisnis') && (lowerName.includes('bisnis') || lowerName.includes('pbi'))) ||
            (lowerC.includes('manajemen') && (lowerName.includes('manajemen') || lowerName.includes('pra')))
          ) {
            setUploadCourse(c);
            setIsCustomCourse(false);
            break;
          }
        }
      }
    }

    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleRemoveSelectedFile = (indexToRemove) => {
    setSelectedFiles(prev => {
      const next = prev.filter((_, idx) => idx !== indexToRemove);
      if (next.length === 1) {
        setUploadName(next[0].name);
      } else if (next.length === 0) {
        setUploadName('');
      }
      return next;
    });
  };

  const handleFilePicked = (e) => {
    if (e.target.files && e.target.files.length > 0) {
      handleFilesAdded(e.target.files);
    }
  };

  const executeBackgroundUpload = async (job, fileObj) => {
    const { id, fileName, targetFolder, finalCourse, category } = job;

    const progressTimer = setInterval(() => {
      setBackgroundUploads(prev => prev.map(u => {
        if (u.id !== id || u.status !== 'uploading') return u;
        const next = Math.min(u.progress + 2, 92);
        return { ...u, progress: Math.max(u.progress, next) };
      }));
    }, 1200);

    try {
      setBackgroundUploads(prev => prev.map(u => 
        u.id === id ? { ...u, progress: 15, statusMessage: 'Mengunggah ke Google Drive...' } : u
      ));

      let fileUrl = '';
      let fileSize = `${(fileObj.size / (1024 * 1024)).toFixed(2)} MB`;
      let driveFileId = null;

      try {
        const driveRes = await uploadToGoogleDrive({
          file: fileObj,
          name: fileName,
          destination: {classId:currentClass.id, semester, course:finalCourse, folder:targetFolder, category}
        });
        fileUrl = driveRes.webViewLink || driveRes.previewUrl;
        driveFileId = driveRes.fileId || null;
        fileSize = driveRes.fileSize || fileSize;
      } catch (driveErr) {
        toast.error('Drive tidak tersedia. Berkas hanya akan disimpan di Classy.');
        const reader = new FileReader();
        fileUrl = await new Promise((resolve,reject) => {
          reader.onerror = ()=>reject(new Error("Berkas tidak dapat dibaca."));
          reader.onload = () => resolve(reader.result);
          reader.readAsDataURL(fileObj);
        });
      }

      clearInterval(progressTimer);

      setBackgroundUploads(prev => prev.map(u => 
        u.id === id ? { ...u, progress: 95, statusMessage: 'Menyimpan berkas ke kelas...' } : u
      ));

      const result = await onUploadFile({
        name: fileName,
        category,
        folder: targetFolder,
        course: finalCourse,
        uploadedBy: currentUser?.displayName || 'Member',
        fileSize,
        fileType: fileObj.name.split('.').pop()?.toLowerCase() || 'pdf',
        storageUrl: fileUrl,
        driveFileId
      });

      const uploadedIdentifier = result?.id || fileName;
      setRecentlyUploadedId(uploadedIdentifier);
      setTimeout(() => setRecentlyUploadedId(null), 15000);

      setBackgroundUploads(prev => prev.map(u => 
        u.id === id ? { ...u, progress: 100, status: 'completed', statusMessage: 'Tersimpan di kelas' } : u
      ));

      toast.success(`🎉 Berkas "${fileName}" tersimpan di kelas!`, { id: `file-done-${id}`, duration: 5000 });

      // Automatically clean up finished job after 8 seconds
      setTimeout(() => {
        setBackgroundUploads(prev => prev.filter(u => u.id !== id));
      }, 8000);
    } catch (err) {
      clearInterval(progressTimer);
      console.error('Background upload error:', err);
      setBackgroundUploads(prev => prev.map(u => 
        u.id === id ? { ...u, status: 'error', error: err.message || 'Gagal mengunggah ke Google Drive' } : u
      ));
      toast.error(`Gagal mengunggah "${fileName}": ${err.message || 'Terjadi kesalahan'}`);
    }
  };

  const handleRetryJob = (job) => {
    if (!job.fileObj) {
      toast.error('Berkas asli tidak ditemukan. Silakan buka modal upload kembali.');
      return;
    }
    setBackgroundUploads(prev => prev.map(u => 
      u.id === job.id ? { ...u, status: 'uploading', progress: 15, error: null, statusMessage: 'Mencoba mengunggah ulang...' } : u
    ));
    executeBackgroundUpload(job, job.fileObj);
  };

  const handleUploadSubmit = (e) => {
    e.preventDefault();
    if (selectedFiles.length === 0) {
      toast.error('Silakan pilih minimal 1 berkas yang akan diunggah');
      return;
    }

    if (selectedFiles.length === 1 && !uploadName.trim()) {
      toast.error('Nama berkas wajib diisi');
      return;
    }

    const finalCourse = (uploadCourse || availableCourses[0] || 'Umum').trim();
    const targetFolder = uploadFolder.trim() || 'Materi Kuliah';
    const category = uploadCategory;

    const jobsToStart = selectedFiles.map((fileObj, idx) => {
      const fileName = selectedFiles.length === 1 && uploadName.trim()
        ? uploadName.trim()
        : fileObj.name;
      const jobId = `fupload_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 7)}`;
      const sizeMb = (fileObj.size / (1024 * 1024)).toFixed(2);

      return {
        job: {
          id: jobId,
          fileName,
          rawFileName: fileObj.name,
          fileSize: `${sizeMb} MB`,
          progress: 10,
          status: 'uploading',
          statusMessage: fileObj.size > 8 * 1024 * 1024 
            ? 'Mengunggah berkas besar ke Drive di latar belakang...' 
            : 'Menyiapkan pengunggahan ke Google Drive...',
          targetFolder,
          finalCourse,
          category,
          fileObj,
          startedAt: Date.now()
        },
        fileObj
      };
    });

    setBackgroundUploads(prev => [...jobsToStart.map(j => j.job), ...prev]);
    const totalCount = selectedFiles.length;
    handleCloseUploadModal();

    if (totalCount === 1) {
      toast.success(`🚀 Berkas "${jobsToStart[0].job.fileName}" sedang diunggah di latar belakang!`, { duration: 4000 });
    } else {
      toast.success(`🚀 ${totalCount} berkas sedang diunggah ke Drive di latar belakang!`, { duration: 4500 });
    }

    jobsToStart.forEach(({ job, fileObj }) => {
      executeBackgroundUpload(job, fileObj);
    });
  };

  // Convert data URL to Blob for secure new tab opening & downloading
  const dataUrlToBlob = (dataUrl) => {
    try {
      const parts = dataUrl.split(',');
      const mimeMatch = parts[0].match(/:(.*?);/);
      const mime = mimeMatch ? mimeMatch[1] : 'application/octet-stream';
      const byteString = atob(parts[1]);
      const ab = new ArrayBuffer(byteString.length);
      const ia = new Uint8Array(ab);
      for (let i = 0; i < byteString.length; i++) {
        ia[i] = byteString.charCodeAt(i);
      }
      return new Blob([ab], { type: mime });
    } catch (err) {
      console.error('Failed to convert dataUrl to blob', err);
      return null;
    }
  };

  const handleOpenNewTab = (file) => {
    if (!file?.storageUrl) {
      toast.error('Tautan berkas tidak tersedia.');
      return;
    }

    try {
      let targetUrl = file.storageUrl;

      // Chrome blocks direct navigation to top-level data: URIs.
      // Convert to a blob: URL which Chrome and all browsers allow opening in a new tab!
      if (file.storageUrl.startsWith('data:')) {
        const blob = dataUrlToBlob(file.storageUrl);
        if (blob) {
          targetUrl = URL.createObjectURL(blob);
        }
      }

      window.open(targetUrl, '_blank', 'noopener,noreferrer');
      if (targetUrl.startsWith('blob:')) setTimeout(()=>URL.revokeObjectURL(targetUrl),60000);
    } catch (err) {
      console.error('Error opening file in new tab:', err);
      toast.error('Gagal membuka berkas di tab baru.');
    }
  };

  // Synchronize file names with Google Drive
  const handleSyncDriveFiles = async (silent = false, folder = activeFolder) => {
    if (!currentClass?.id || isSyncing) return;

    const targetFiles = folder ? visibleFiles.filter(file=>folderOf(file)===folder) : visibleFiles;

    const fileMap = {};
    targetFiles.forEach(f => {
      const driveId = f.driveFileId || extractDriveFileId(f.storageUrl);
      if (driveId) {
        fileMap[driveId] = f;
      }
    });

    const fileIds = Object.keys(fileMap);
    if (fileIds.length === 0) {
      if (!silent) toast('Tidak ada berkas Google Drive untuk disinkronkan.', { icon: 'ℹ️' });
      return;
    }

    if (!silent) setIsSyncing(true);

    try {
      const driveResults = await checkDriveFiles(fileIds, currentClass.id);
      const updates = {};
      let changedCount = 0;

      fileIds.forEach(id => {
        const info = driveResults[id];
        const localFile = fileMap[id];
        if (info && info.name && localFile && info.name.trim() !== (localFile.name || '').trim()) {
          updates[id] = info.name.trim();
          changedCount++;
        }
      });

      if (changedCount > 0) {
        await dbService.files.syncDriveFileNames(currentClass.id, updates,semester);
        if (onRefreshFiles) {
          await onRefreshFiles();
        }
        toast.success(`${changedCount} nama berkas berhasil disinkronkan dari Google Drive!`);
      } else {
        if (!silent) {
          toast.success('Semua nama berkas sudah sinkron dengan Google Drive.');
        }
      }
    } catch (err) {
      console.error('Gagal sinkronisasi nama berkas Drive:', err);
      if (!silent) {
        toast.error('Gagal menyinkronkan nama berkas dengan Google Drive.');
      }
    } finally {
      if (!silent) setIsSyncing(false);
    }
  };

  const handleDownload = (file) => {
    if (!file?.storageUrl) {
      toast.error('Link berkas tidak tersedia');
      return;
    }

    try {
      let targetUrl = file.storageUrl;
      let isBlob = false;

      // Google drive download link helper
      const driveMatch = file.storageUrl.match(/\/d\/([a-zA-Z0-9_-]+)/);
      if (driveMatch) {
        window.open(`https://drive.google.com/uc?export=download&id=${driveMatch[1]}`, '_blank');
        toast.success(`Mengunduh ${file.name} dari Google Drive`);
        return;
      }

      if (file.storageUrl.startsWith('data:')) {
        const blob = dataUrlToBlob(file.storageUrl);
        if (blob) {
          targetUrl = URL.createObjectURL(blob);
          isBlob = true;
        }
      }

      const a = document.createElement('a');
      a.href = targetUrl;
      a.download = file.name;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);

      if (isBlob) {
        setTimeout(() => URL.revokeObjectURL(targetUrl), 5000);
      }
      toast.success(`Mengunduh ${file.name}`);
    } catch (err) {
      console.error('Download error:', err);
      toast.error('Gagal mengunduh berkas');
    }
  };

  const handleConfirmDelete = async () => {
    if (!fileToDelete) return;
    if (!canDeleteFile) {
      toast.error('Hanya Komti atau Dosen yang dapat menghapus berkas.');
      setFileToDelete(null);
      return;
    }
    setIsDeleting(true);
    toast.loading('Menghapus berkas...', { id: 'delete-file' });
    try {
      await onDeleteFile(fileToDelete.id, fileToDelete);
      setSelectedId(null);
      setFileToDelete(null);
      toast.success('Berkas berhasil dihapus', { id: 'delete-file' });
    } catch {
      toast.error('Gagal menghapus berkas', { id: 'delete-file' });
    } finally {
      setIsDeleting(false);
    }
  };

  // Render Preview Canvas according to format
  const pdfData = selectedFile?.storageUrl?.startsWith('data:application/pdf') ? selectedFile.storageUrl : null;
  const [pdfUrl,setPdfUrl] = useState(null);
  useEffect(()=>{
    if (!pdfData) { setPdfUrl(null); return; }
    const blob = dataUrlToBlob(pdfData);
    if (!blob) { setPdfUrl({source:pdfData,url:null}); return; }
    const url = URL.createObjectURL(blob);
    setPdfUrl({source:pdfData,url});
    return ()=>URL.revokeObjectURL(url);
  },[pdfData]);

  const renderFilePreview = (file) => {
    if (!file.storageUrl) return <p className="cd-empty">Tautan berkas belum tersedia.</p>;
    const driveId = file.driveFileId || (/^https?:\/\/(drive|docs)\.google\.com\//i.test(file.storageUrl) && extractDriveFileId(file.storageUrl));
    if (driveId) return <iframe title={file.name} src={`https://drive.google.com/file/d/${driveId}/preview`}/>;
    const ext = getFileExtension(file.name,file.fileType);
    if (pdfData || (ext==='pdf' && /^https?:/.test(file.storageUrl))) {
      if (pdfData && pdfUrl?.source===pdfData && !pdfUrl.url) return <p className="cd-empty">PDF tidak dapat dibaca. Coba unduh berkas.</p>;
      const url = pdfData ? (pdfUrl?.source===pdfData && pdfUrl.url) : file.storageUrl;
      return url ? <iframe title={file.name} src={url}/> : <p>Menyiapkan PDF…</p>;
    }

    // 2. Image Preview
    if (['jpg', 'jpeg', 'png', 'webp', 'gif', 'svg'].includes(ext) || file.storageUrl.startsWith('data:image/')) {
      return (
        <div className="w-full max-h-[520px] bg-slate-900/5 rounded-2xl border border-[#E2E8F0] flex items-center justify-center p-3 overflow-auto">
          <img
            src={file.storageUrl}
            alt={file.name}
            className="max-h-[480px] w-auto max-w-full rounded-xl object-contain shadow-md"
          />
        </div>
      );
    }

    // 3. Text / Code Preview
    if (['txt', 'sql', 'js', 'jsx', 'ts', 'tsx', 'html', 'css', 'json', 'py', 'java', 'md'].includes(ext)) {
      if (file.storageUrl.startsWith('data:')) {
        try {
          const base64Content = file.storageUrl.split(',')[1];
          const decodedText = new TextDecoder().decode(Uint8Array.from(atob(base64Content),c=>c.charCodeAt(0)));
          return (
            <div className="w-full max-h-[480px] overflow-auto p-4 rounded-2xl bg-[#0F172A] text-slate-100 font-mono text-sm leading-relaxed shadow-inner">
              <pre className="whitespace-pre-wrap">{decodedText}</pre>
            </div>
          );
        } catch {
          // fallback
        }
      }
    }

    // 4. Fallback for Word / PPT / Excel / ZIP
    return (
      <div className="py-14 px-6 text-center space-y-3 bg-[#F8FAFC] rounded-2xl border border-[#E2E8F0]">
        <div className="w-16 h-16 rounded-2xl bg-white border border-[#CBD5E1] mx-auto flex items-center justify-center shadow-xs">
          {getFileIcon(file.fileType, file.name)}
        </div>
        <div className="space-y-1">
          <h4 className="font-bold text-sm text-[#0F172A]">{file.name}</h4>
          <p className="text-xs text-[#64748B]">{file.fileSize} · Format {ext.toUpperCase()}</p>
        </div>
        <p className="text-[11px] text-[#94A3B8] max-w-md mx-auto">
          Format dokumen ini dapat diunduh langsung atau dibuka menggunakan aplikasi pembaca berkas default di perangkat Anda.
        </p>
      </div>
    );
  };

  return (
    <div className="cd-page mat-library">
      <header className="cd-heading">
        <div><h1>Materi kuliah</h1><p>{currentClass?.name} · {visibleFiles.length} berkas</p></div>
        <div className="mat-actions">
          <button className="cd-link" onClick={()=>handleSyncDriveFiles(false)} disabled={isSyncing} title="Sinkronkan nama berkas dengan Google Drive">
            <RefreshCw size={15} className={isSyncing?'animate-spin':''}/>Sinkronkan
          </button>
          {canUpload && <button className="cd-primary" onClick={()=>handleOpenUpload()}><Upload size={16}/>Unggah</button>}
        </div>
      </header>
      <section className="mat-filters">
        <DirectorySearch label={activeFolder?'Cari dalam folder':'Cari berkas, folder, atau dosen'} value={searchQuery} onChange={setSearchQuery}/>
        <ClassySelect aria-label="Mata kuliah" value={selectedCourse} onChange={e=>setSelectedCourse(e.target.value)}>
          <option value="all">Semua mata kuliah</option>
          {availableCourses.map(c=><option key={c}>{c}</option>)}
        </ClassySelect>
        <ClassySelect aria-label="Urutkan" value={order} onChange={e=>setOrder(e.target.value)}>
          <option value="date">Terbaru</option><option value="name">Nama A–Z</option>
        </ClassySelect>
        <div className="cd-pills">{Object.entries(categories).map(([key,label])=>
          <button key={key} aria-pressed={key===selectedCategory} onClick={()=>setSelectedCategory(key)}>{label}</button>)}
          {hasFilters && <button className="mat-reset" onClick={reset}>Reset filter</button>}
        </div>
      </section>
      {activeFolder ? <div className="mat-line">
        <button className="cd-link" onClick={()=>{setActiveFolder(null);setSearchQuery('');}}><ArrowLeft size={16}/>Semua folder</button>
        <h2>{activeFolder}</h2>
      </div> : !searchQuery.trim() && <div className="mat-line">
        <div className="cd-pills">
          <button aria-pressed={root} onClick={()=>setViewMode('folders')}><FolderOpen size={16}/>Folder</button>
          <button aria-pressed={!root} onClick={()=>setViewMode('all')}><Layers size={16}/>Semua berkas</button>
        </div>
      </div>}
      {root && folders.length>0 && <div className="mat-folders">
        {(expanded?folders:folders.slice(0,4)).map(([name,count])=><button key={name} onClick={()=>{setActiveFolder(name);handleSyncDriveFiles(true,name);}}>
          <Folder size={24} fill="currentColor"/><span>{name}<small>{count} berkas</small></span><ChevronRight size={16}/>
        </button>)}
      </div>}
      {root && folders.length>4 && <button className="cd-link mx-auto" aria-expanded={expanded} onClick={()=>setExpanded(!expanded)}>
        {expanded?'Ringkas folder':'Lihat semua folder ('+folders.length+')'}
        {expanded?<ChevronUp size={16}/>:<ChevronDown size={16}/>}
      </button>}
      <section className="mat-list">
        <div className="mat-line">
          <h2 aria-live="polite">{root ? (order==='date'?'Berkas terbaru':'Berkas A–Z') : searchQuery.trim()?'Hasil pencarian':'Berkas'} · {filteredFiles.length}</h2>
          {root && filteredFiles.length>5 && <button className="cd-link" onClick={()=>setViewMode('all')}>Lihat semua <ChevronRight size={15}/></button>}
        </div>
        {(root?filteredFiles.slice(0,5):filteredFiles).map(file=>{
          const date = new Date(file.createdAt);
          const mine = (currentUser?.uid && file.userId===currentUser.uid) || (file.uploadedBy && [currentUser?.displayName,currentUser?.email].includes(file.uploadedBy));
          return <article key={file.id} className="mat-row">
            <button className="mat-open" onClick={()=>setSelectedId(file.id)} aria-label={'Pratinjau '+file.name}>
              <span className="mat-icon">{getFileIcon(file.fileType,file.name)}</span>
              <span><strong>{file.name}</strong>
                <small>{[file.course,!activeFolder && folderOf(file),mine?'Saya':file.uploadedBy].filter(Boolean).join(' · ')}</small>
                {recentlyUploadedId && [file.id,file.name].includes(recentlyUploadedId) && <em>Baru diunggah</em>}
              </span>
              <span className="mat-meta">
                <span data-kind={file.category}>{categories[file.category] || 'Lainnya'}</span>
                <small>{[file.fileSize,Number.isFinite(date.valueOf()) && date.toLocaleDateString('id-ID',{day:'numeric',month:'short',year:'numeric'})].filter(Boolean).join(' · ')}</small>
              </span>
            </button>
            <button className="mat-download" disabled={!file.storageUrl} title="Unduh" aria-label={'Unduh '+file.name} onClick={()=>handleDownload(file)}><Download size={18}/></button>
          </article>;
        })}
        {!filteredFiles.length && <div className="cd-empty"><FolderOpen size={32}/>
          {hasFilters?'Tidak ada berkas yang cocok.':'Belum ada berkas di sini.'}
          {hasFilters && <button className="cd-link" onClick={reset}>Hapus filter</button>}
        </div>}
      </section>

      {selectedFile && !fileToDelete && <ModalPortal onClose={()=>setSelectedId(null)} maxWidth="max-w-5xl">
        <div className="mat-dialog mat-reader">
          <header><div><small>{selectedFile.course || folderOf(selectedFile)}</small><h2>{selectedFile.name}</h2>
            <small>{[selectedFile.uploadedBy,selectedFile.fileSize,folderOf(selectedFile)].filter(Boolean).join(' · ')}</small>
          </div><button aria-label="Tutup" onClick={()=>setSelectedId(null)}><X size={19}/></button></header>
          <div className="mat-canvas" key={selectedFile.id}>{renderFilePreview(selectedFile)}</div>
          <footer>
            <div className="mat-actions">
              <button aria-label="Berkas sebelumnya" disabled={index<=0} onClick={()=>setSelectedId(filteredFiles[index-1].id)}><ArrowLeft size={17}/></button>
              <span>{index+1} / {filteredFiles.length}</span>
              <button aria-label="Berkas berikutnya" disabled={index>=filteredFiles.length-1} onClick={()=>setSelectedId(filteredFiles[index+1].id)}><ChevronRight size={19}/></button>
            </div>
            <div className="mat-actions">
              {canDeleteFile && <button className="mat-delete" aria-label="Hapus berkas" title="Hapus berkas" onClick={()=>setFileToDelete(selectedFile)}><Trash2 size={17}/></button>}
              {selectedFile.storageUrl && <>
                <button onClick={()=>handleOpenNewTab(selectedFile)}><ExternalLink size={16}/>Tab baru</button>
                <button className="cd-primary" onClick={()=>handleDownload(selectedFile)}><Download size={16}/>Unduh</button>
              </>}
            </div>
          </footer>
        </div>
      </ModalPortal>}
      {showUploadModal && canUpload && <ModalPortal onClose={handleCloseUploadModal} maxWidth="max-w-xl">
        <form className="mat-dialog" onSubmit={e=>{
          e.preventDefault();
          if(step<2) { if(selectedFiles.length && (!step || ready)) setStep(step+1); }
          else if(ready) handleUploadSubmit(e);
        }}>
          <header><div><small>Unggah materi · Langkah {step+1} dari 3</small>
            <h2>{['Pilih berkas','Atur tujuan','Periksa unggahan'][step]}</h2></div>
            <button type="button" aria-label="Tutup" onClick={handleCloseUploadModal}><X size={18}/></button>
          </header>
          <div className="mat-progress">{[0,1,2].map(n=><span key={n} data-done={n<=step}/>)}</div>
          <div className="mat-body" key={step}>
            {step===0 && <>
              <input hidden ref={fileInputRef} type="file" multiple onChange={handleFilePicked}/>
              <button type="button" className="mat-drop" data-drag={isDragging}
                onClick={()=>fileInputRef.current?.click()}
                onDragOver={e=>{e.preventDefault();setIsDragging(true);}}
                onDragLeave={()=>setIsDragging(false)}
                onDrop={e=>{e.preventDefault();setIsDragging(false);handleFilesAdded(e.dataTransfer.files);}}>
                <UploadCloud size={32}/><strong>{selectedFiles.length?'Tambah berkas':'Pilih atau seret berkas ke sini'}</strong>
                <small>Bisa lebih dari satu · Maksimal 35 MB per berkas</small>
              </button>
              {selectedFiles.length>0 && <div className="mat-line">
                <strong>{selectedFiles.length} berkas · {(selectedFiles.reduce((sum,f)=>sum+f.size,0)/1048576).toFixed(2)} MB</strong>
                <button type="button" className="mat-delete" onClick={()=>{setSelectedFiles([]);setUploadName('');}}>Hapus semua</button>
              </div>}
            </>}
            {step===1 && <>
              {selectedFiles.length===1 && <label>Nama berkas<input value={uploadName} onChange={e=>setUploadName(e.target.value)}/></label>}
              <label>Mata kuliah
                <ClassySelect value={isCustomCourse?'':uploadCourse} onChange={e=>{setIsCustomCourse(!e.target.value);setUploadCourse(e.target.value);}}>
                  {availableCourses.map(c=><option key={c}>{c}</option>)}<option value="">+ Mata kuliah lain</option>
                </ClassySelect>
              </label>
              {isCustomCourse && <input aria-label="Nama mata kuliah" placeholder="Nama mata kuliah" value={uploadCourse} onChange={e=>setUploadCourse(e.target.value)}/>}
              <label>Folder tujuan
                <ClassySelect value={isCustomFolder?'':uploadFolder} onChange={e=>{
                  const name=e.target.value;
                  setIsCustomFolder(!name);
                  setUploadFolder(name);
                  const preset=FOLDER_PRESETS.find(p=>p.label===name);
                  if(preset) setUploadCategory(preset.category);
                }}>
                  {folderOptions.map(folder=><option key={folder}>{folder}</option>)}<option value="">+ Buat folder baru</option>
                </ClassySelect>
              </label>
              {isCustomFolder && <input aria-label="Nama folder" placeholder="Nama folder baru" value={uploadFolder} onChange={e=>setUploadFolder(e.target.value)}/>}
              <label>Kategori<ClassySelect value={uploadCategory} onChange={e=>setUploadCategory(e.target.value)}>
                {Object.entries(categories).filter(([key])=>key!=='All').map(([key,title])=><option value={key} key={key}>{title}</option>)}
              </ClassySelect></label>
              {!ready && <small>Lengkapi nama berkas, mata kuliah, dan folder tujuan.</small>}
            </>}
            {step===2 && <section className="mat-summary">
              <small>{categories[uploadCategory]} · {selectedFiles.length} berkas</small>
              <strong>{uploadCourse.trim()}</strong><p>Folder · {uploadFolder.trim()}</p>
            </section>}
            {step!==1 && selectedFiles.map((file,i)=><div className="mat-staged" key={i}>
              {getFileIcon(file.type,file.name)}
              <span>{step===2 && selectedFiles.length===1?uploadName.trim():file.name}<small>{(file.size/1048576).toFixed(2)} MB</small></span>
              {!step && <button type="button" aria-label={'Keluarkan '+file.name} onClick={()=>handleRemoveSelectedFile(i)}><X size={16}/></button>}
            </div>)}
            {step===2 && <small>Unggahan berjalan di latar belakang. Biarkan tab ini terbuka sampai selesai.</small>}
          </div>
          <footer>
            <button type="button" onClick={()=>step?setStep(step-1):handleCloseUploadModal()}>{step?'Kembali':'Batal'}</button>
            <button className="cd-primary" type="submit" disabled={!selectedFiles.length || (step>0 && !ready)}>
              {step===2?'Unggah '+selectedFiles.length+' berkas':'Lanjut'}<ChevronRight size={16}/>
            </button>
          </footer>
        </form>
      </ModalPortal>}

      {/* CONFIRM DELETE MODAL (In-App, Non-native) */}
      <ConfirmModal
        isOpen={Boolean(fileToDelete)}
        onClose={() => !isDeleting && setFileToDelete(null)}
        onConfirm={handleConfirmDelete}
        title="Hapus berkas kelas?"
        message={`“${fileToDelete?.name || ''}” akan dihapus dari kelas.`}
        confirmText="Hapus berkas"
        cancelText="Batal"
        type="danger"
        isLoading={isDeleting}
      />

      {/* FLOATING BACKGROUND UPLOADS WIDGET */}
      {backgroundUploads.length > 0 && (
        <div className="fixed bottom-20 right-[4vw] md:bottom-5 md:right-5 z-50 flex flex-col items-end max-w-sm w-[92vw] sm:w-[380px] select-none pointer-events-auto transition-all duration-300">
          <div className="w-full bg-white/95 backdrop-blur-md text-[#0F172A] border border-[#CBD5E1] shadow-2xl rounded-2xl overflow-hidden">
            {/* Widget Header */}
            <div 
              onClick={() => setIsWidgetExpanded(prev => !prev)}
              className="flex items-center justify-between px-4 py-3 bg-[#F8FAFC] cursor-pointer hover:bg-slate-100/80 transition-colors border-b border-[#E2E8F0]"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                {backgroundUploads.some(u => u.status === 'uploading') ? (
                  <RefreshCw size={15} className="animate-spin text-indigo-600 shrink-0" />
                ) : backgroundUploads.some(u => u.status === 'error') ? (
                  <AlertCircle size={15} className="text-rose-600 shrink-0" />
                ) : (
                  <CheckCircle2 size={15} className="text-emerald-600 shrink-0" />
                )}
                <span className="text-xs font-bold text-[#0F172A] truncate">
                  {backgroundUploads.some(u => u.status === 'uploading')
                    ? `Mengunggah (${backgroundUploads.filter(u => u.status === 'uploading').length} berkas)`
                    : 'Pengunggahan Berkas Selesai'}
                </span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                  {backgroundUploads.length}
                </span>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setIsWidgetExpanded(prev => !prev);
                  }}
                  className="p-1 text-[#64748B] hover:text-[#0F172A] rounded-lg hover:bg-slate-200/60 transition-colors cursor-pointer"
                  title={isWidgetExpanded ? 'Ciutkan' : 'Perluas'}
                >
                  {isWidgetExpanded ? <ChevronDown size={15} /> : <ChevronUp size={15} />}
                </button>
                {backgroundUploads.every(u => u.status !== 'uploading') && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setBackgroundUploads([]);
                    }}
                    className="p-1 text-[#64748B] hover:text-rose-600 rounded-lg hover:bg-rose-50 transition-colors ml-1 cursor-pointer"
                    title="Tutup & Bersihkan"
                  >
                    <X size={15} />
                  </button>
                )}
              </div>
            </div>

            {/* Widget Body */}
            {isWidgetExpanded && (
              <div className="p-3.5 space-y-3 max-h-72 overflow-y-auto divide-y divide-slate-100 bg-white custom-scrollbar">
                {backgroundUploads.map(job => (
                  <div key={job.id} className="pt-2.5 first:pt-0 space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-[#0F172A] truncate" title={job.fileName}>
                          {job.fileName}
                        </p>
                        <p className="text-[10px] text-[#64748B] truncate font-mono">
                          📁 {job.targetFolder} · {job.finalCourse}
                        </p>
                      </div>
                      <span className="text-[10px] font-mono text-slate-600 shrink-0 bg-slate-100 px-1.5 py-0.5 rounded border border-slate-200">
                        {job.fileSize}
                      </span>
                    </div>

                    {/* Progress Bar */}
                    <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden border border-slate-200/60">
                      <div
                        className={`h-full transition-all duration-300 rounded-full ${
                          job.status === 'completed'
                            ? 'bg-emerald-500'
                            : job.status === 'error'
                            ? 'bg-rose-500'
                            : 'bg-gradient-to-r from-indigo-600 to-sky-500'
                        }`}
                        style={{ width: `${job.progress}%` }}
                      />
                    </div>

                    {/* Status Text & Actions */}
                    <div className="flex items-center justify-between text-[11px]">
                      <span className={`truncate font-medium flex items-center gap-1 ${
                        job.status === 'completed'
                          ? 'text-emerald-700 font-bold'
                          : job.status === 'error'
                          ? 'text-rose-600'
                          : 'text-indigo-600'
                      }`}>
                        {job.status === 'completed' && <Check size={12} strokeWidth={3} className="text-emerald-600" />}
                        {job.status === 'error' && <AlertCircle size={12} className="text-rose-600" />}
                        <span className="truncate">{job.statusMessage || (job.status === 'completed' ? 'Tersimpan di Drive!' : job.error)}</span>
                      </span>

                      <div className="flex items-center gap-1.5 shrink-0 ml-2">
                        {job.status === 'error' && (
                          <button
                            type="button"
                            onClick={() => handleRetryJob(job)}
                            className="text-[10px] font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 px-2 py-0.5 rounded-md border border-rose-200 transition-colors cursor-pointer"
                          >
                            Coba Lagi
                          </button>
                        )}
                        {job.status !== 'uploading' && (
                          <button
                            type="button"
                            onClick={() => setBackgroundUploads(prev => prev.filter(u => u.id !== job.id))}
                            className="text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer"
                            title="Hapus"
                          >
                            <X size={12} />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

    </div>
  );
}
