import {cert, getApps, initializeApp} from 'firebase-admin/app';
import {getAuth} from 'firebase-admin/auth';
import {getFirestore} from 'firebase-admin/firestore';
import {normalizeRole} from '../src/utils/permissions.js';

export function serverFirebaseApp(name, raw) {
  const projectId = process.env.VITE_FIREBASE_PROJECT_ID || 'noted-7deda';
  let app = getApps().find(a => a.name === name);
  if (!app) {
    let credentials = JSON.parse(raw);
    if (typeof credentials === 'string') credentials = JSON.parse(credentials);
    if (credentials.project_id !== projectId) throw Error('Invalid project');
    credentials.private_key = credentials.private_key.replace(/\\n/g, '\n');
    app = initializeApp({projectId, credential:cert(credentials)}, name);
  }
  return app;
}

export function classDatabase() {
  const raw = process.env.CLASSY_LOGIN_CREDENTIALS || process.env.CLASSY_ANALYTICS_CREDENTIALS;
  const app = serverFirebaseApp('class-access', raw);
  return {auth:getAuth(app), db:getFirestore(app)};
}

export function membership(room, identity) {
  if (!room || !identity?.uid || room.isBlocked || ['blocked','pending_approval'].includes(room.status)) return null;
  let meta = {};
  if (typeof room.description==='string' && room.description.trim().startsWith('{')) {
    try { meta = JSON.parse(room.description); } catch { return null; }
  }
  if (!meta || typeof meta!=='object' || (room.members && !Array.isArray(room.members))) return null;
  if (meta.isBlocked || ['blocked','pending_approval'].includes(meta.status)) return null;
  const owner = room.owner_id === identity.uid;
  const member = room.members?.find(m => (m?.userId || m?.uid || m?.id) === identity.uid);
  if (!owner && (!member || (member.status && member.status !== 'approved'))) return null;
  const role = normalizeRole(member?.role);
  return {owner, role:role === 'superadmin' ? 'student' : role, room, uid:identity.uid};
}

export async function authorize(req, res, classId) {
  res.setHeader('Cache-Control', 'private, no-store');
  function fail(status,error) {
    res.status(status).json({error});
    return null;
  }
  const token = req.headers.authorization?.match(/^Bearer (\S+)$/)?.[1];
  if (!token) return fail(401,'Silakan masuk kembali.');
  if (typeof classId !== 'string' || !/^[a-zA-Z0-9_-]{1,128}$/.test(classId)) {
    return fail(400,'Kelas tidak valid.');
  }
  try {
    const {auth,db} = classDatabase();
    const identity = await auth.verifyIdToken(token,true).catch(()=>null);
    if (!identity) return fail(401,'Sesi tidak valid.');
    const room = (await db.collection('workspaces').doc(classId).get()).data();
    const access = membership(room,identity);
    if (!access) return fail(403,'Akses kelas ditolak.');
    return {...access,db};
  } catch {
    return fail(503,'Izin kelas belum bisa diverifikasi.');
  }
}
