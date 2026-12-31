// Tasks are already normalized by tasks.list. Only materialize file rows on file-related tabs.
export function classFiles(filesData, tasks) {
  const submissionFiles = [];
  tasks.forEach(t => {
    const subs = t.submissions || [];
    subs.forEach(s => {
      const groupNames = Array.isArray(s.groupMembers) && s.groupMembers.length > 0
        ? s.groupMembers.map(m => m.userName || m.name).filter(Boolean).join(', ')
        : '';

      const subFilesList = Array.isArray(s.files) && s.files.length > 0
        ? s.files
        : (s.fileUrl ? [{ name: s.fileName, url: s.fileUrl, size: s.fileSize }] : []);

      subFilesList.forEach((fileItem, fileIdx) => {
        if (!fileItem.url) return; // ignore paper/empty fileUrl
        submissionFiles.push({
          id: 'sub_' + (s.id || `${s.userId}_${t.id}`) + (fileIdx > 0 ? `_${fileIdx}` : ''),
          classId: t.classId,
          name: fileItem.name || s.fileName || `${s.userName} - Submission`,
          category: 'Submission',
          folder: `Tugas: ${t.title}`,
          course: t.course || '',
          groupName: groupNames ? `Kelompok: ${groupNames}` : t.title,
          uploadedBy: s.userName || 'Mahasiswa',
          fileSize: fileItem.size || s.fileSize || '1.2 MB',
          fileType: (fileItem.name || s.fileName || '').split('.').pop()?.toLowerCase() || 'pdf',
          storageUrl: fileItem.url || s.fileUrl || '',
          createdAt: s.submittedAt || t.createdAt,
          isSubmission: true,
          isGroup: Boolean(s.isGroup),
          groupMembers: s.groupMembers || [],
          taskId: t.id,
          userId: s.userId,
          userEmail: s.userEmail || s.email || ''
        });
      });
    });

    // Also extract task instructor attachments (soal/materi panduan)
    const taskAttachments = Array.isArray(t.attachments) ? t.attachments : [];

    taskAttachments.forEach((att, attIdx) => {
      if (att?.url || att?.storageUrl) {
        submissionFiles.push({
          id: `task_att_${t.id}_${attIdx}`,
          classId: t.classId,
          name: att.name || `Lampiran Soal: ${t.title}`,
          category: 'Assignments',
          folder: `Tugas: ${t.title}`,
          course: t.course || '',
          groupName: t.title,
          uploadedBy: t.lecturer || 'Dosen/Komti',
          fileSize: att.size || '1.0 MB',
          fileType: (att.name || '').split('.').pop()?.toLowerCase() || 'pdf',
          storageUrl: att.url || att.storageUrl || '',
          driveFileId: att.fileId || att.driveFileId || '',
          createdAt: t.createdAt,
          isTaskAttachment: true,
          taskId: t.id
        });
      }
    });
  });


  const allFiles = [...filesData];
  const key = f => JSON.stringify([f.name, f.uploadedBy]);
  const seen = new Set(filesData.map(key));
  for (const file of submissionFiles) {
    const id = key(file);
    if (!seen.has(id)) {
      seen.add(id);
      allFiles.push(file);
    }
  }
  return allFiles.sort((a,b) => new Date(b.createdAt) - new Date(a.createdAt));
}
