// Run manually for a single, verified, never-used student account.
import {randomBytes} from 'node:crypto';
import {cert,initializeApp} from 'firebase-admin/app';
import {getAuth} from 'firebase-admin/auth';
import {createInterface} from 'node:readline/promises';
import {indexNims} from '../src/utils/nim.js';

async function issue() {
  const uid=process.argv[2];
  if (!uid || !process.stdin.isTTY || !process.stdout.isTTY) throw Error('Gunakan terminal privat dan satu UID Firebase.');
  const credentials=JSON.parse(process.env.CLASSY_LOGIN_CREDENTIALS || '{}');
  const projectId=process.env.VITE_FIREBASE_PROJECT_ID || 'noted-7deda';
  if (credentials.project_id!==projectId) throw Error('Periksa proyek Firebase.');
  const app=initializeApp({credential:cert(credentials),projectId});
  const auth=getAuth(app);
  const {getFirestore}=await import('firebase-admin/firestore');
  const rows=await getFirestore(app).collection('workspaces').select('members').get();
  const rooms=rows.docs.map(doc=>doc.data());
  const nims=[...indexNims(rooms)].filter(([,id])=>id===uid);
  if (nims.length!==1) throw Error('Akun harus memiliki satu NIM aktif dan unik.');
  const [nim]=nims[0];
  const terminal=createInterface({input:process.stdin,output:process.stdout});
  try {
    const answer=await terminal.question('Ketik NIM yang sudah diverifikasi untuk mengganti password awal akun ini: ');
    if (answer.trim().toUpperCase()!==nim) throw Error('NIM tidak cocok.');
    const user=await auth.getUser(uid);
    if (user.disabled || !user.email || user.emailVerified || user.metadata.lastSignInTime ||
        user.providerData.some(p=>p.providerId!=='password') || Object.keys(user.customClaims || {}).length)
      throw Error('Akun sudah aktif atau memerlukan pemeriksaan admin.');
    const temporary='CL-'+randomBytes(16).toString('base64url');
    await auth.updateUser(uid,{password:temporary});
    console.log('Password sementara untuk disampaikan secara pribadi:',temporary);
  } finally {terminal.close();}
}

issue().catch(error=>{
  console.error(error.code || 'Periksa akun dan konfigurasi Firebase Admin.');
  process.exitCode=1;
});
