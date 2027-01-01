import {authorize} from '../server/classAccess.js';
import {canManageAnnouncements, canManageFiles, canManageTasks} from '../src/utils/permissions.js';
import {drivePrivateKey} from '../src/utils/driveCredentials.js';
import {drivePath} from '../src/utils/driveFolders.js';
import { google } from 'googleapis';

const GOOGLE_SCRIPT_URL = process.env.GOOGLE_SCRIPT_URL || 'https://script.google.com/macros/s/AKfycbwi3vHYbWBRva2OhDZVefspXZsr_dOid3hdtQ7rwxWtCoiRsS-24gU4l4A167mNVHEeww/exec';

const CLIENT_EMAIL = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL || 'classy@total-chess-481123-k8.iam.gserviceaccount.com';


// Hardcoded valid Root Folder ID to prevent invalid env overrides
const ROOT_FOLDER_ID = (process.env.GOOGLE_DRIVE_FOLDER_ID && process.env.GOOGLE_DRIVE_FOLDER_ID !== '1ILurBWuTaUbPAMRZUGgJXu8nsZl8d0Lv')
  ? process.env.GOOGLE_DRIVE_FOLDER_ID
  : '1BK-P0mPQF9MSy0wsQ-tqNgVCXHXuCwmf';

const getDriveClient = () => {
  const privateKey = drivePrivateKey(process.env.GOOGLE_PRIVATE_KEY);
  const auth = new google.auth.GoogleAuth({
    credentials: {
      client_email: CLIENT_EMAIL,
      private_key: privateKey
    },
    scopes: ['https://www.googleapis.com/auth/drive']
  });
  return google.drive({ version: 'v3', auth });
};

const folderCache = new Map();

async function getOrCreateDriveFolder(drive, name, parentId) {
  const cacheKey = JSON.stringify([parentId, name]);
  if (folderCache.has(cacheKey)) {
    return folderCache.get(cacheKey);
  }

  const safeName = name.replaceAll('\\', '\\\\').replace(/'/g, "\\'");
  const q = `mimeType = 'application/vnd.google-apps.folder' and name = '${safeName}' and '${parentId}' in parents and trashed = false`;
  const res = await drive.files.list({
    q,
    fields: 'files(id, name)',
    supportsAllDrives: true,
    includeItemsFromAllDrives: true
  });

  if (res.data.files && res.data.files.length > 0) {
    const id = res.data.files[0].id;
    folderCache.set(cacheKey, id);
    return id;
  }

  const created = await drive.files.create({
    requestBody: {
      name,
      mimeType: 'application/vnd.google-apps.folder',
      parents: [parentId]
    },
    fields: 'id, name',
    supportsAllDrives: true
  });

  const id = created.data.id;
  folderCache.set(cacheKey, id);
  return id;
}

const pendingFolders = new Map();

async function resolveFolder(drive, path) {
  let parent = ROOT_FOLDER_ID;
  for (const name of path) {
    const key = JSON.stringify([parent, name]);
    if (!pendingFolders.has(key)) {
      pendingFolders.set(key, getOrCreateDriveFolder(drive, name, parent)
        .finally(() => pendingFolders.delete(key)));
    }
    parent = await pendingFolders.get(key);
  }
  return parent;
}

async function placeFile(drive, fileId, folderId) {
  const {data} = await drive.files.get({fileId, fields:'id, parents', supportsAllDrives:true});
  if (data.parents?.includes(folderId)) return;
  await drive.files.update({
    fileId, addParents:folderId, removeParents:data.parents?.join(',') || undefined,
    fields:'id, parents', supportsAllDrives:true
  });
}

export default async function handler(req, res) {
  // Enable CORS
  const origin = req.headers.origin;
  const allowedOrigins = [
    'https://classy.exars.my.id',
    'https://noted-by-blazed.vercel.app'
  ];
  const isAllowed = !origin || allowedOrigins.includes(origin) || origin.endsWith('.vercel.app') || origin.startsWith('http://localhost:');

  if (origin && !isAllowed) {
    return res.status(403).json({ error: 'Origin not allowed' });
  }

  if (isAllowed && origin) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
  } else if (!origin) {
    res.setHeader('Access-Control-Allow-Origin', '*');
  }

  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS,PATCH,DELETE,POST,PUT');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version'
  );

  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const {fileName, mimeType, fileData, destination, resolveOnly, moveOnly, fileId, createShortcut, targetUrl} = req.body || {};
    const access = await authorize(req,res,destination?.classId);
    if (!access) return;
    const {role,owner,room} = access;
    if (moveOnly || (destination.task && destination.announcement) || destination.semester !== Number(room.activeSemester ?? 1)) {
      return res.status(403).json({error:'Tujuan unggahan tidak diizinkan.'});
    }
    const allowed = destination.announcement ? canManageAnnouncements(role,owner)
      : destination.task ? canManageTasks(role,owner) : canManageFiles(role,owner);
    if (!allowed) {
      const task = destination.task;
      if (destination.announcement || !task || resolveOnly || !task.id || !/^[a-zA-Z0-9_-]{1,128}$/.test(task.id)) {
        return res.status(403).json({error:'Akses unggahan ditolak.'});
      }
      const records = await access.db.collection('tasks').where('workspace_id','==',destination.classId).get();
      const valid = records.docs.some(doc => {
        const row = doc.data();
        if (Number(row.semester ?? 1) !== destination.semester) return false;
        let meta;
        try { meta = JSON.parse(row.description || '{}'); } catch { return false; }
        const location = meta.driveTask || {id:doc.id,title:row.title,course:row.subject};
        return location.id === task.id && location.title === task.title &&
          (location.course || '') === (destination.course || '') && meta.submissionRequired !== false;
      });
      if (!valid) return res.status(403).json({error:'Tugas tidak tersedia.'});
    }
    if (!resolveOnly && !createShortcut && (!fileName || !fileData)) {
      return res.status(400).json({error:'Nama dan isi berkas wajib diisi.'});
    }
    if (fileName && (typeof fileName !== 'string' || fileName.length > 250 || /[\x00-\x1f]/.test(fileName))) {
      return res.status(400).json({error:'Nama berkas tidak valid.'});
    }
    let path;
    try {
      path = drivePath(destination);
    } catch {
      return res.status(400).json({error:'Tujuan Drive tidak valid.'});
    }
    if (!resolveOnly && !createShortcut && (typeof fileData !== 'string' || fileData.length > 4200000)) {
      return res.status(413).json({error:'Ukuran berkas melebihi batas.'});
    }
    const drive = getDriveClient();
    const resolvedFolderId = await resolveFolder(drive, path);
    if (resolveOnly) return res.status(200).json({success:true, folderId:resolvedFolderId});

    // Create a Google Drive Shortcut inside folder for external Docs / Drive links
    if (createShortcut && (!destination.task || !/^[a-zA-Z0-9_-]{1,128}$/.test(fileId || ''))) {
      return res.status(400).json({error:'Tautan tidak valid.'});
    }
    if (createShortcut && (targetUrl || fileId)) {
      try {
        const matchD = (targetUrl || '').match(/\/d\/([a-zA-Z0-9_-]+)/);
        const matchId = (targetUrl || '').match(/[?&]id=([a-zA-Z0-9_-]+)/);
        const targetFileId = fileId || (matchD ? matchD[1] : (matchId ? matchId[1] : null));

        if (targetFileId && resolvedFolderId) {
          const shortcutName = fileName || 'Tautan Berkas Tugas (Shortcut)';
          const safeShortcutName = shortcutName.replaceAll('\\','\\\\').replace(/'/g, "\\'");

          // Deduplicate if shortcut with same name already exists in this folder
          const checkRes = await drive.files.list({
            q: `'${resolvedFolderId}' in parents and name = '${safeShortcutName}' and trashed = false`,
            fields: 'files(id, name, shortcutDetails(targetId))',
            supportsAllDrives: true,
            includeItemsFromAllDrives: true
          });

          const existing = checkRes.data.files?.find(file => file.shortcutDetails?.targetId === targetFileId);
          if (existing) {
            return res.status(200).json({
              success: true,
              fileId: existing.id,
              folderId: resolvedFolderId,
              alreadyExists: true
            });
          }

          const createdShortcut = await drive.files.create({
            requestBody: {
              name: shortcutName,
              mimeType: 'application/vnd.google-apps.shortcut',
              shortcutDetails: { targetId: targetFileId },
              parents: [resolvedFolderId]
            },
            fields: 'id, name, mimeType',
            supportsAllDrives: true
          });

          return res.status(200).json({
            success: true,
            fileId: createdShortcut.data.id,
            folderId: resolvedFolderId,
            isShortcut: true
          });
        }
      } catch (shortcutErr) {
        console.warn('createShortcut warning:', shortcutErr.message);
        return res.status(200).json({ success: false, error: shortcutErr.message });
      }
    }

    // Forward to Google Apps Script Web App
    const scriptBody = {
      fileName,
      mimeType: mimeType || 'application/octet-stream',
      fileData
    };

    scriptBody.folderId = resolvedFolderId;

    const scriptResponse = await fetch(GOOGLE_SCRIPT_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8'
      },
      body: JSON.stringify(scriptBody)
    });

    const scriptData = await scriptResponse.json();

    if (!scriptData.success) {
      throw new Error(scriptData.error || 'Google Apps Script returned an error');
    }

    if (!scriptData.fileId) throw new Error('Drive belum mengembalikan ID berkas.');
    await placeFile(drive, scriptData.fileId, resolvedFolderId);

    return res.status(200).json({
      success: true,
      fileId: scriptData.fileId,
      name: scriptData.fileName || fileName,
      fileSize: scriptData.fileSize || '1.0 MB',
      fileType: fileName.split('.').pop()?.toLowerCase() || 'pdf',
      mimeType: mimeType,
      storageUrl: scriptData.webViewLink,
      webViewLink: scriptData.webViewLink,
      webContentLink: scriptData.webContentLink,
      previewUrl: `https://drive.google.com/file/d/${scriptData.fileId}/preview`
    });

  } catch (error) {
    console.error('Google Drive Upload Error:', error.code);
    return res.status(500).json({ 
      error: 'Unggahan Drive gagal.'
    });
  }
}
