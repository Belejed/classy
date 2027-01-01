import { taskDestination } from './driveFolders.js';

/**
 * Helper to upload files to Google Drive via /api/upload-drive or directly to Google Apps Script
 */
const DIRECT_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbwi3vHYbWBRva2OhDZVefspXZsr_dOid3hdtQ7rwxWtCoiRsS-24gU4l4A167mNVHEeww/exec';

// Existing Semester 1 links only. New uploads use the semester destination.
const KNOWN_SUBFOLDER_IDS = {
  // M.Log B Tasks (Prefixed)
  'M.Log B:Tugas: Bussiness Value Mapping': '1onArmPNPMErsISDvv9RiQ43T35ahF7p5',
  'M.Log B:Tugas: Analisis Benchmarking Perusahaan': '16nT7DjMqLeJm9JYexVj5SncZbjWwNFxb',
  'M.Log B:Tugas: Penyusunan Paper': '1RLsG1Lr3mwDyD8Tpp-8czlsuHNVCToEo',
  'M.Log B:Tugas: Tugas Individu': '1vNmsOTYef1vEYCUmpQwwj_gqeKDwkKIn',
  'M.Log B:Tugas: PPT Permasalahan Transportasi': '1m-EgXYUjhaLdlJDKG4s2d_u2kt4YGoro',
  'M.Log B:Tugas: Makalah Riset 2 Halaman': '1goE6yRZfOW0adgVsG9VKQSYKLrfBNlwb',
  'M.Log B:Tugas: Pancasila sebagai dasar hukum': '1LiUlXCfnM4_gRp076FDs_JNceFoDL0-v',
  'M.Log B:Tugas: Laporan tertulis  Innovation Case Analysis': '1_Wm0wbOoqh_rOdozETjfRBMwlw5lfNOr',
  'M.Log B:Tugas: Laporan tertulis Innovation Case Analysis': '1_Wm0wbOoqh_rOdozETjfRBMwlw5lfNOr',
  'M.Log B:Tugas: quiz individu': '13dKKw8ZCcXy-B3NjDgCQevqWmjgi9rP9',
  'M.Log B:Tugas: Tugas Individu Transportasi': '1IjCeuJ1ViiLyJ0e_CheYcIp66_-z4J4V',
  'M.Log B:Tugas: Buat PPT pilih judul dan 3 bab buku andrew mathews': '1COob9TDwFDOPKUGYPEhAPc71mHaN4ak3',
  'M.Log B:Tugas: tugas kelompok paper makalah ppt soal pancasila': '1mrRPYRoJFbAFx9DHdeC_qu6_TROrLCz_',
  'M.Log B:Tugas: bikin ringkasan dipresentasiin materi etika pancasila': '1RBl3dCXOl0tuveD47NjMoQiW3IudKOUb',
  'M.Log B:Tugas: Hafalan Butir Butir Pancasila': '1gYlqJxGGESg8DjHRCx8EPhX9lI5ffMLM',
  'M.Log B:Tugas: Tugas Kelompok Video Pancasila': '1QtQTf0jgT4-n9H_b2lTKc6Vb8w73dhuZ',
  'M.Log B:Tugas: Tugas 2 Soal MTK': '1lzSdxx0ujSG8uvMQoUN-Q4X4ldQpD75A',
  'M.Log B:Tugas: Tugas Individu Bisnis Inovasi': '1OdJzQUJqgWX_0FmXqUUHfMVbVs_xv7_C',
  'M.Log B:Tugas: Tugas Pancasila Offline': '19Y7mkiWKxJCesZwxYNczutf942K93-1v',
  'M.Log B:Tugas: Quiz Pengantar Akuntansi': '1akUVDOYrbxNX0CCfQfrvrY6GoHeO33Sf',

};

async function resolveDriveFolderId(destination) {
  const response = await fetch('/api/upload-drive', {
    method: 'POST', headers: {'Content-Type':'application/json'},
    body: JSON.stringify({destination, resolveOnly:true})
  });
  const data = await response.json();
  if (!response.ok || !data.folderId) throw new Error('Folder semester di Google Drive belum tersedia.');
  return data.folderId;
}

export function ensureDriveTaskFolder(workspace, task) {
  return resolveDriveFolderId(taskDestination(workspace, task));
}

export function legacyTaskFolder(workspace, task) {
  if (workspace.id !== 'class_xwa91itgg' || workspace.semester !== 1 || (task.driveTask && task.driveTask.id !== task.id)) return null;
  return KNOWN_SUBFOLDER_IDS['M.Log B:Tugas: ' + (task.driveTask?.title || task.title)] || null;
}

export async function uploadToGoogleDrive({ file, name, destination }) {
  if (!file) throw new Error('File tidak ditemukan');

  const reader = new FileReader();
  const fileData = await new Promise((resolve, reject) => {
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });

  const fileName = name || file.name;
  const mimeType = file.type || 'application/octet-stream';
  if (file.size <= 3 * 1024 * 1024) {
    const res = await fetch('/api/upload-drive', {
      method: 'POST', headers: {'Content-Type':'application/json'},
      body: JSON.stringify({fileName, mimeType, fileData, destination})
    });
    const data = await res.json();
    if (res.ok && data.success) return data;
    if (res.status !== 413) throw new Error('Google Drive belum bisa menyimpan berkas.');
  }

  const resolvedFolderId = await resolveDriveFolderId(destination);
  // 2. Direct upload to Google Apps Script Web App (handles any file size up to 50MB)
  const scriptPayload = {
    fileName,
    mimeType,
    fileData,
    folderId: resolvedFolderId
  };

  const directRes = await fetch(DIRECT_SCRIPT_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8'
    },
    body: JSON.stringify(scriptPayload),
    signal: AbortSignal.timeout(180000)
  });

  const directData = await directRes.json();
  if (!directData.success || !directData.fileId) {
    throw new Error(directData.error || 'Gagal mengunggah ke Google Drive');
  }

  const placement = await fetch('/api/upload-drive', {
    method: 'POST', headers: {'Content-Type':'application/json'},
    body: JSON.stringify({moveOnly:true, fileId:directData.fileId, destination})
  });
  if (!placement.ok) throw new Error('Drive belum mengonfirmasi lokasi berkas.');

  return {
    success: true,
    fileId: directData.fileId,
    name: directData.fileName || fileName,
    fileSize: directData.fileSize || `${(file.size / (1024 * 1024)).toFixed(2)} MB`,
    fileType: fileName.split('.').pop()?.toLowerCase() || 'pdf',
    mimeType: mimeType,
    storageUrl: directData.webViewLink,
    webViewLink: directData.webViewLink,
    webContentLink: directData.webContentLink,
    previewUrl: `https://drive.google.com/file/d/${directData.fileId}/preview`
  };
}

/**
 * Extract Google Drive file ID from various URL formats
 */
export function extractDriveFileId(url) {
  if (!url) return null;
  if (typeof url !== 'string') return null;
  const trimmed = url.trim();
  const matchD = trimmed.match(/\/d\/([a-zA-Z0-9_-]+)/);
  if (matchD) return matchD[1];
  const matchId = trimmed.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (matchId) return matchId[1];
  // If it's already a raw Google Drive File ID (alphanumeric 20-60 chars)
  if (/^[a-zA-Z0-9_-]{20,60}$/.test(trimmed)) {
    return trimmed;
  }
  return null;
}

/**
 * Crosscheck Google Drive file statuses in batch
 */
export async function checkDriveFiles(fileIds = []) {
  const validIds = Array.from(new Set(fileIds.filter(Boolean)));
  if (!validIds.length) return {};

  const allResults = {};
  const chunkSize = 30;

  for (let i = 0; i < validIds.length; i += chunkSize) {
    const chunk = validIds.slice(i, i + chunkSize);
    try {
      const res = await fetch('/api/check-drive-file', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ fileIds: chunk })
      });

      if (res.ok) {
        const data = await res.json();
        Object.assign(allResults, data.results || {});
      }
    } catch (err) {
      console.warn('Google Drive file check failed for chunk:', err);
    }
  }

  return allResults;
}

/**
 * Move a file in Google Drive to the 'Trash' folder instead of permanently deleting it
 */
export async function moveFileToDriveTrash(fileUrlOrId) {
  if (!fileUrlOrId) return null;

  let fileId = null;
  if (typeof fileUrlOrId === 'object' && fileUrlOrId !== null) {
    fileId = fileUrlOrId.driveFileId || fileUrlOrId.fileId || fileUrlOrId.id || extractDriveFileId(fileUrlOrId.storageUrl || fileUrlOrId.fileUrl);
  } else if (typeof fileUrlOrId === 'string') {
    fileId = extractDriveFileId(fileUrlOrId) || fileUrlOrId.trim();
  }

  if (!fileId) {
    console.warn('Tidak dapat menemukan Google Drive File ID dari:', fileUrlOrId);
    return null;
  }

  try {
    const res = await fetch('/api/trash-drive-file', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ fileId })
    });

    const data = await res.json();
    if (!res.ok || !data.success) {
      const errMsg = data.error || data.message || 'Gagal memindahkan ke Trash';
      console.warn('Drive trash API returned non-success:', errMsg);
      throw new Error(errMsg);
    }
    return data;
  } catch (err) {
    console.warn('Gagal memindahkan berkas ke folder Trash di Google Drive:', err);
    throw err;
  }
}

/**
 * Move multiple files in Google Drive to the 'Trash' folder in batch
 */
export async function moveFilesToDriveTrash(fileUrlsOrIds = []) {
  const validIds = fileUrlsOrIds.map(f => {
    if (!f) return null;
    return (f.includes('/') || f.includes('?')) ? extractDriveFileId(f) : f;
  }).filter(Boolean);

  if (!validIds.length) return null;

  try {
    const res = await fetch('/api/trash-drive-file', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ fileIds: validIds })
    });

    if (res.ok) {
      return await res.json();
    }
  } catch (err) {
    console.warn('Gagal memindahkan daftar berkas ke folder Trash di Google Drive:', err);
  }
  return null;
}

