import { useNotificationTarget } from './useNotificationTarget';
import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { 
  X, 
  Paperclip, 
  Trash2,
  Share2,
  Mail,
  Image as ImageIcon,
  Maximize2,
  ZoomIn,
  ZoomOut,
  Download,
  ExternalLink
} from 'lucide-react';
import toast from 'react-hot-toast';
import ModalPortal from './ModalPortal';
import ConfirmModal from './ConfirmModal';
import AnnouncementBoard from './AnnouncementBoard';
import AnnouncementWizard from './AnnouncementWizard';
import { categories } from '../utils/announcementBoard';
import { useConfirmation } from './useConfirmation';
import { isClassBlocked } from '../utils/db';
import { canManageAnnouncements, canDeleteAnything } from '../utils/permissions';

export default function ClassAnnouncements({
  startCreate,
  notificationTarget,
  currentClass,
  currentUser,
  announcements = [],
  onCreateAnnouncement,
  onPinAnnouncement,
  onDeleteAnnouncement
}) {
  const [showCreateModal, setShowCreateModal] = useState(Boolean(startCreate));
  const [selectedAnnouncement, setSelectedAnnouncement] = useState(null);
  useNotificationTarget(notificationTarget, announcements, setSelectedAnnouncement);
  const [fullscreenPhoto, setFullscreenPhoto] = useState(null);
  const [photoZoom, setPhotoZoom] = useState(1);

  // In-app Delete Confirmation Modal
  const [announcementToDelete, setAnnouncementToDelete] = useState(null);
  const [isDeletingAnnouncement, setIsDeletingAnnouncement] = useState(false);

  const [pinning,setPinning] = useState(false);
  const [ask,confirmation] = useConfirmation();
  const [isSendingEmail, setIsSendingEmail] = useState(false);

  // Escape listener for fullscreen photo lightbox
  useEffect(() => {
    if (!fullscreenPhoto) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setFullscreenPhoto(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [fullscreenPhoto]);

  const role = currentClass?.userRole;
  const isOwner = !!currentUser?.uid && currentClass?.ownerId === currentUser.uid;
  const isManager = canManageAnnouncements(role, isOwner);
  const canDeleteAnnouncement = canDeleteAnything(role, isOwner);


  const handleOpenPhotoInNewTab = (photoUrl) => {
    if (!photoUrl) return;
    if (/^https?:/i.test(photoUrl)) return window.open(photoUrl, '_blank', 'noopener,noreferrer');
    if (!photoUrl.startsWith('data:image/')) return;
    const win = window.open('', '_blank');
    if (!win) return;
    win.opener = null;
    const image = win.document.createElement('img');
    image.src = photoUrl;
    image.style.maxWidth = '100%';
    win.document.body.append(image);
  };

  const handleSendEmailBroadcast = async (announcement) => {
    if (!announcement || !isManager) return;
    if (isClassBlocked(currentClass)) {
      toast.error('Pengiriman email notifikasi di-pause karena kelas ini sedang terblokir.', { duration: 4000 });
      return;
    }
    setIsSendingEmail(true);
    const toastId = toast.loading('Mengirim email notifikasi via Resend...');
    try {
      const recipients = (currentClass?.members || [])
        .filter(m => (m.status || 'approved') === 'approved' && m.email)
        .map(m => m.email);

      const res = await fetch('/api/send-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          classId: currentClass?.id,
          recipients,
          sendIndividual: true,
          subject: `[${(categories[announcement.type] || 'Umum').toUpperCase()}] ${announcement.title} - ${currentClass?.name || 'Classy'}`,
          type: announcement.type === 'important' ? 'important' : 'announcement',
          title: announcement.title,
          subtitle: `Pengumuman Kelas ${currentClass?.name || 'Classy'}`,
          message: announcement.message,
          photoUrl: announcement.attachment?.url || announcement.attachment?.previewUrl || null,
          attachmentName: announcement.attachment?.name || 'lampiran_pengumuman.jpg',
          metaRows: [
            ['Kategori', (categories[announcement.type] || 'Umum').toUpperCase()],
            ['Pengirim', announcement.author || 'Koordinator Kelas'],
            ['Ruang Kelas', currentClass?.name || 'Classy'],
            ['Waktu', new Date(announcement.createdAt).toLocaleString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) + ' WIB']
          ]
        })
      });

      const data = await res.json();
      if (data.paused) {
        toast(data.message || 'Pengiriman email di-pause karena kelas terblokir.', { id: toastId, duration: 4000 });
        return;
      }

      if (!res.ok || data.success === false) {
        throw new Error(data.error || 'Gagal mengirim email');
      }

      if (data.mode === 'resend_sandbox_delivered_to_owner') {
        toast.success(
          'Mode uji coba hanya mengirim ke pemilik akun email.',
          { id: toastId, duration: 6000 }
        );
      } else {
        toast.success('Layanan email menerima permintaan pengiriman.', { id: toastId });
      }
    } catch (err) {
      toast.error(err.message || 'Gagal mengirim email notifikasi', { id: toastId });
    } finally {
      setIsSendingEmail(false);
    }
  };

  const storageKey = 'classy:read:' + currentUser?.uid + ':' + currentClass?.id;
  async function togglePin() {
    if (!isManager || pinning) return;
    const { id, pinned } = selectedAnnouncement;
    setPinning(true);
    try {
      await onPinAnnouncement(id, !pinned);
      setSelectedAnnouncement(prev => prev?.id === id ? {...prev,pinned:!pinned} : prev);
    } catch (err) {
      toast.error(err.message || 'Gagal mengubah sematan');
    } finally {
      setPinning(false);
    }
  }

  async function publish(item) {
    if (!isManager) return;
    const attachment = item.attachment && { ...item.attachment };
    if (attachment && !attachment.driveFileId) {
      try {
        const response = await fetch('/api/upload-drive', {
          method: 'POST', headers: {'Content-Type':'application/json'},
          body: JSON.stringify({
            fileName: attachment.name, mimeType: attachment.type, fileData: attachment.url,
            destination: {classId:currentClass.id, semester:currentClass.semester, announcement:true}
          })
        });
        if (!response.ok) throw new Error();
        const data = await response.json();
        attachment.driveUrl = data.storageUrl || data.webViewLink;
        attachment.driveFileId = data.fileId;
      } catch { toast.error('Lampiran hanya tersimpan di Classy. Google Drive belum tersedia.'); }
    }
    const created = await onCreateAnnouncement({ ...item, attachment });
    setShowCreateModal(false);
    toast.success('Pengumuman dipublikasikan');
    if (item.sendEmail) handleSendEmailBroadcast(created);
  }


  const handleConfirmDeleteAnnouncement = async () => {
    if (!announcementToDelete) return;
    if (!canDeleteAnnouncement) {
      toast.error('Hanya Komti atau Dosen yang dapat menghapus pengumuman.');
      setAnnouncementToDelete(null);
      return;
    }
    setIsDeletingAnnouncement(true);
    try {
      await onDeleteAnnouncement(announcementToDelete.id);
      setSelectedAnnouncement(null);
      setAnnouncementToDelete(null);
      toast.success('Pengumuman berhasil dihapus');
    } catch {
      toast.error('Gagal menghapus pengumuman');
    } finally {
      setIsDeletingAnnouncement(false);
    }
  };

  return (
    <div className="space-y-6 font-sans">
      
      <AnnouncementBoard key={storageKey} storageKey={storageKey} items={announcements || []}
        create={isManager ? () => setShowCreateModal(true) : null} open={setSelectedAnnouncement}/>
      {/* MODAL 1: ANNOUNCEMENT DETAIL MODAL */}
      {selectedAnnouncement && (
        <ModalPortal 
          onClose={fullscreenPhoto ? undefined : () => setSelectedAnnouncement(null)}
          maxWidth="max-w-xl"
        >
          <div className="bg-white border border-[#E2E8F0] rounded-3xl w-full shadow-2xl max-h-[85vh] overflow-y-auto flex flex-col">
            {/* Sticky Modal Header */}
            <div className="sticky top-0 bg-white/95 backdrop-blur-md px-6 py-4 border-b border-slate-100 flex items-center justify-between z-20 rounded-t-3xl">
              <div className="flex items-center gap-2">
                <span className={`text-[10px] font-extrabold uppercase px-2.5 py-1 rounded-full tracking-wider ${
                  selectedAnnouncement.type === 'important'
                    ? 'bg-rose-50 text-rose-700 border border-rose-200'
                    : selectedAnnouncement.type === 'schedule'
                    ? 'bg-blue-50 text-blue-700 border border-blue-200'
                    : selectedAnnouncement.type === 'assignment'
                    ? 'bg-amber-50 text-amber-700 border border-amber-200'
                    : 'bg-slate-100 text-slate-700 border border-slate-200'
                }`}>
                  {categories[selectedAnnouncement.type] || 'Umum'}
                </span>
                <span className="text-[11px] text-slate-400">
                  {new Date(selectedAnnouncement.createdAt).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })}
                </span>
              </div>
              <button 
                onClick={() => setSelectedAnnouncement(null)} 
                className="p-1.5 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer transition-colors"
                title="Tutup (Esc)"
              >
                <X size={18} />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-4 sm:p-6 space-y-4 [overflow-wrap:anywhere]">
              {isManager && <button disabled={pinning} onClick={togglePin}
                className="text-xs font-semibold bg-orange-100 text-orange-950 rounded-xl px-3 py-2">
                {pinning ? 'Menyimpan…' : selectedAnnouncement.pinned ? 'Lepas sematan' : 'Sematkan pengumuman'}
              </button>}
              {/* Title & Author Meta */}
              <div className="space-y-1">
                <h3 className="font-extrabold text-xl text-slate-900 leading-snug tracking-tight">
                  {selectedAnnouncement.title}
                </h3>
                <p className="text-xs text-slate-500 font-medium flex items-center flex-wrap gap-1.5">
                  <span>Dipublikasikan oleh</span>
                  <span className="font-semibold text-slate-700">{selectedAnnouncement.author}</span>
                  <span>·</span>
                  <span>{new Date(selectedAnnouncement.createdAt).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} WIB</span>
                </p>
              </div>

              {/* Announcement Message */}
              {selectedAnnouncement.message && (
                <div className="text-sm text-slate-700 whitespace-pre-wrap leading-relaxed py-1">
                  {selectedAnnouncement.message}
                </div>
              )}

              {/* Clean Document / Photo Attachment Card */}
              {(selectedAnnouncement.attachment?.url || selectedAnnouncement.attachment?.previewUrl) && (() => {
                const photoSrc = selectedAnnouncement.attachment.url || selectedAnnouncement.attachment.previewUrl;
                const photoName = selectedAnnouncement.attachment.name || 'Foto Lampiran';
                return (
                  <div className="mt-4 pt-3 border-t border-slate-100 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                        <Paperclip size={12} className="text-slate-400" />
                        Lampiran Dokumen / Foto
                      </span>
                      
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setFullscreenPhoto(photoSrc);
                            setPhotoZoom(1);
                          }}
                          className="text-[11px] font-bold text-indigo-600 hover:text-indigo-800 bg-indigo-50 hover:bg-indigo-100 px-2.5 py-1 rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <Maximize2 size={12} />
                          Layar Penuh
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenPhotoInNewTab(photoSrc)}
                          className="text-[11px] font-medium text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 px-2.5 py-1 rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer"
                          title="Buka di tab baru"
                        >
                          <ExternalLink size={12} />
                          Tab Baru
                        </button>
                      </div>
                    </div>

                    {/* Media Card Preview */}
                    <div 
                      onClick={() => {
                        setFullscreenPhoto(photoSrc);
                        setPhotoZoom(1);
                      }}
                      className="group relative rounded-2xl overflow-hidden border border-slate-200 bg-slate-50/70 hover:border-indigo-300 transition-all cursor-zoom-in shadow-2xs hover:shadow-sm"
                    >
                      {/* Document Canvas Preview with soft depth */}
                      <div className="p-4 sm:p-5 flex items-center justify-center bg-gradient-to-b from-slate-100/70 to-slate-200/40 min-h-[220px] max-h-[380px]">
                        <img
                          src={photoSrc}
                          alt={selectedAnnouncement.title}
                          className="max-h-[340px] w-auto max-w-full object-contain rounded-xl shadow-md border border-slate-200/80 transition-transform duration-200 group-hover:scale-[1.015]"
                        />
                        {/* Hover Overlay Badge */}
                        <div className="absolute inset-0 bg-slate-950/20 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center pointer-events-none">
                          <span className="bg-slate-900/90 text-white text-xs font-semibold px-4 py-2 rounded-full flex items-center gap-2 shadow-xl backdrop-blur-md">
                            <Maximize2 size={13} />
                            Klik untuk Buka Layar Penuh
                          </span>
                        </div>
                      </div>

                      {/* File Info Footer */}
                      <div className="px-4 py-2.5 bg-white border-t border-slate-200/80 flex items-center justify-between text-xs">
                        <div className="flex items-center gap-2 min-w-0">
                          <ImageIcon size={14} className="text-indigo-500 shrink-0" />
                          <span className="truncate font-medium text-slate-800 text-[11px]">{photoName}</span>
                        </div>
                        <span className="text-[10px] text-slate-400 font-mono shrink-0 pl-2">
                          {selectedAnnouncement.attachment?.size || 'Klik untuk perbesar'}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })()}
            </div>

            {/* Harmonized Modal Footer */}
            <div className="p-4 px-6 border-t border-slate-100 bg-slate-50/50 rounded-b-3xl flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center flex-wrap gap-2">
                {/* Share to WhatsApp Button */}
                <a
                  href={`https://api.whatsapp.com/send?text=${encodeURIComponent(
                    `📢 *[PENGUMUMAN KELAS: ${currentClass?.name || 'Classy'}]*\n` +
                    `*${selectedAnnouncement.title}*\n\n` +
                    `${selectedAnnouncement.message}\n\n` +
                    `Dipublikasikan oleh: ${selectedAnnouncement.author}\n` +
                    `🔗 Akses web kelas: https://classy.exars.my.id`
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer"
                  title="Bagikan pengumuman ini langsung ke WhatsApp / Grup Kelas"
                >
                  <Share2 size={13} />
                  <span>Kirim ke WA</span>
                </a>

                {/* Direct Server Email Broadcast Button */}
                {isManager && <button
                  type="button"
                  onClick={async () => {
                    if (await ask('Email akan dikirim ke anggota kelas yang disetujui.', {
                      title:'Kirim ulang pengumuman?', confirmText:'Kirim email'
                    })) handleSendEmailBroadcast(selectedAnnouncement);
                  }}
                  disabled={isSendingEmail}
                  className="px-3.5 py-2 rounded-xl border border-indigo-200 bg-indigo-50/80 hover:bg-indigo-100 text-indigo-900 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer shadow-2xs disabled:opacity-50"
                  title="Kirim ulang email ke kelas"
                >
                  <Mail size={13} className="text-indigo-600" />
                  <span>{isSendingEmail ? 'Mengirim...' : 'Kirim email'}</span>
                </button>}

                {canDeleteAnnouncement && (
                  <button
                    type="button"
                    onClick={() => setAnnouncementToDelete(selectedAnnouncement)}
                    className="text-xs font-semibold text-rose-600 hover:bg-rose-50 px-3 py-2 rounded-xl flex items-center gap-1 cursor-pointer transition-colors"
                  >
                    <Trash2 size={13} />
                    <span>Hapus</span>
                  </button>
                )}
              </div>

              <button
                onClick={() => setSelectedAnnouncement(null)}
                className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer transition-colors shadow-2xs"
              >
                Tutup
              </button>
            </div>
          </div>
        </ModalPortal>
      )}

      {showCreateModal && isManager && <AnnouncementWizard
        author={currentUser?.displayName || 'Koordinator Kelas'} className={currentClass.name}
        close={() => setShowCreateModal(false)} blocked={isClassBlocked(currentClass)} publish={publish}
      />}
      {confirmation}
      {/* CONFIRM DELETE MODAL (In-App, Non-native) */}
      <ConfirmModal
        isOpen={Boolean(announcementToDelete)}
        onClose={() => !isDeletingAnnouncement && setAnnouncementToDelete(null)}
        onConfirm={handleConfirmDeleteAnnouncement}
        title="Hapus Pengumuman?"
        message={`Pengumuman "${announcementToDelete?.title || ''}" akan dihapus permanen.`}
        confirmText="Ya, Hapus"
        cancelText="Batal"
        type="danger"
        isLoading={isDeletingAnnouncement}
      />

      {/* FULLSCREEN PHOTO LIGHTBOX VIEWER (Portaled to document.body over all modals) */}
      {fullscreenPhoto && createPortal(
        <div 
          className="fixed inset-0 z-[99999] bg-black/95 backdrop-blur-md flex flex-col select-none animate-in fade-in duration-200"
          onClick={() => setFullscreenPhoto(null)}
        >
          {/* Top Floating Control Bar */}
          <div 
            className="flex items-center justify-between px-4 py-3 bg-black/60 backdrop-blur-md border-b border-white/10 shrink-0 z-30"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2 text-white/90 text-xs font-medium min-w-0 pr-2">
              <ImageIcon size={16} className="text-indigo-400 shrink-0" />
              <span className="truncate max-w-[200px] sm:max-w-md">
                {selectedAnnouncement?.attachment?.name || 'Tinjauan Gambar Penuh'}
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {/* Zoom In / Out Controls */}
              <div className="flex items-center bg-white/10 rounded-xl p-0.5 border border-white/10 text-white">
                <button
                  type="button"
                  onClick={() => setPhotoZoom(prev => Math.max(0.5, +(prev - 0.25).toFixed(2)))}
                  className="p-1.5 hover:bg-white/15 rounded-lg transition-colors cursor-pointer"
                  title="Perkecil (-)"
                >
                  <ZoomOut size={16} />
                </button>
                <span className="text-[11px] font-mono px-2 select-none min-w-[42px] text-center">
                  {Math.round(photoZoom * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => setPhotoZoom(prev => Math.min(3, +(prev + 0.25).toFixed(2)))}
                  className="p-1.5 hover:bg-white/15 rounded-lg transition-colors cursor-pointer"
                  title="Perbesar (+)"
                >
                  <ZoomIn size={16} />
                </button>
                {photoZoom !== 1 && (
                  <button
                    type="button"
                    onClick={() => setPhotoZoom(1)}
                    className="text-[10px] font-semibold px-2 py-1 hover:bg-white/15 rounded-md transition-colors cursor-pointer text-indigo-300"
                  >
                    Reset
                  </button>
                )}
              </div>

              {/* Open in new tab helper */}
              <button
                type="button"
                onClick={() => handleOpenPhotoInNewTab(fullscreenPhoto)}
                className="p-2 bg-white/10 hover:bg-white/20 text-white rounded-xl border border-white/10 transition-colors cursor-pointer"
                title="Buka di Tab Baru"
              >
                <ExternalLink size={16} />
              </button>

              {/* Download Button */}
              <a
                href={fullscreenPhoto}
                download={selectedAnnouncement?.attachment?.name || 'foto_pengumuman.jpg'}
                className="p-2 bg-white/10 hover:bg-white/20 text-white rounded-xl border border-white/10 transition-colors cursor-pointer"
                title="Unduh Gambar"
              >
                <Download size={16} />
              </a>

              {/* Close Button */}
              <button
                type="button"
                onClick={() => setFullscreenPhoto(null)}
                className="p-2 bg-rose-500/80 hover:bg-rose-500 text-white rounded-xl transition-colors cursor-pointer shadow-sm"
                title="Tutup (Esc)"
              >
                <X size={16} />
              </button>
            </div>
          </div>

          {/* Center Scrollable / Zoomable Image Stage */}
          <div 
            className="flex-1 overflow-auto p-4 sm:p-8 flex items-center justify-center cursor-zoom-out"
            onClick={() => setFullscreenPhoto(null)}
          >
            <div 
              className="transition-transform duration-150 ease-out origin-center cursor-default max-w-full"
              style={{ transform: `scale(${photoZoom})` }}
              onClick={(e) => e.stopPropagation()}
            >
              <img
                src={fullscreenPhoto}
                alt="Ukuran Penuh"
                className="max-h-[88vh] max-w-[94vw] w-auto h-auto object-contain rounded-xl shadow-2xl select-none"
              />
            </div>
          </div>
        </div>,
        document.body
      )}

    </div>
  );
}
