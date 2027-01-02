// Deploy-time permission check. Never write a test document or publish credential details.
import {classDatabase} from '../server/classAccess.js';
import {randomUUID} from 'node:crypto';

async function verifyServerAccess() {
  const {db,auth}=classDatabase();
  const app=auth.app;
  const project=app.options.projectId;
  const token=await app.options.credential.getAccessToken();
  const required=['datastore.entities.get','datastore.entities.list','datastore.entities.create',
    'datastore.entities.update','datastore.databases.get','firebaseauth.users.get'];
  const response=await fetch('https://cloudresourcemanager.googleapis.com/v1/projects/'+project+':testIamPermissions',{
    method:'POST',headers:{Authorization:'Bearer '+token.access_token,'Content-Type':'application/json'},
    body:JSON.stringify({permissions:required}),signal:AbortSignal.timeout(12000)
  });
  if (response.ok) {
    const {permissions=[]}=await response.json();
    const missing=required.filter(p=>!permissions.includes(p));
    if (missing.length) throw Error('Izin Firebase kurang: '+missing.join(', '));
    console.log('Firebase server permissions verified.');
  } else {
    console.warn('IAM permission check unavailable. Checking the Firestore read path.');
  }
  const ref=db.collection('workspaces').doc('access_check_'+randomUUID());
  await db.runTransaction(async tx=>{await tx.get(ref);});
  console.log('Firestore transaction read passed.');
}

if (process.env.VERCEL_ENV==='production') {
  try {
    await verifyServerAccess();
  } catch (err) {
    console.error(err.message?.startsWith('Izin Firebase kurang:') ? err.message :
      'Firebase access check failed. Inspect server credentials and permissions.');
    process.exitCode=1;
  }
}
