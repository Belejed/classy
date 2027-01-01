import {hybridDirectory} from '../server/nimDirectory.js';
import {cert, getApps, initializeApp} from 'firebase-admin/app';
import {getAuth} from 'firebase-admin/auth';
import {indexNims, normalizeNim, temporaryPassword} from '../src/utils/nim.js';
import {defaultApiKey} from '../src/utils/firebasePublic.js';

// Each warm instance shares a single directory read across concurrent logins.
// Never reuse expired NIM mappings for password resets.
export function directoryCache(load,now=Date.now) {
  let directory, pending, expires=0, retryAt=0;
  return async app=>{
    if (directory && now()<expires) return directory;
    if (now()<retryAt) throw Error('directory-quota');
    if (!pending) {
      pending=load(app).then(next=>{
        directory=next;
        expires=now()+60000;
        return next;
      }).catch(error=>{
        if (error.message==='directory-quota') retryAt=now()+60000;
        throw error;
      }).finally(()=>{pending=undefined;});
    }
    return pending;
  };
}
const cachedDirectory=directoryCache(loadDirectory);
const lookupHybrid=hybridDirectory(cachedDirectory);

function loginApp() {
  const existing=getApps().find(app=>app.name==='login');
  if (existing) return existing;
  const raw=process.env.CLASSY_LOGIN_CREDENTIALS || process.env.CLASSY_ANALYTICS_CREDENTIALS;
  if (!raw?.trim()) throw Error('directory-missing');
  let credentials;
  try {
    credentials=JSON.parse(raw.trim());
    if (typeof credentials==='string') credentials=JSON.parse(credentials);
  } catch {
    throw Error('directory-json');
  }
  if (!credentials?.project_id || !credentials.client_email || typeof credentials.private_key!=='string')
    throw Error('directory-fields');
  const projectId=process.env.VITE_FIREBASE_PROJECT_ID || 'noted-7deda';
  if (credentials.project_id!==projectId) throw Error('directory-project');
  try {
    const privateKey=credentials.private_key.replace(/\\n/g,'\n');
    const credential=cert({...credentials,private_key:privateKey});
    return initializeApp({credential,projectId},'login');
  } catch {
    throw Error('directory-key');
  }
}

// Read the same projection through Firestore REST to avoid loading the
// native gRPC client in the serverless runtime.
async function loadDirectory(app) {
  const token=await app.options.credential.getAccessToken().catch(()=>{
    throw Error('directory-credential');
  });
  const base='https://firestore.googleapis.com/v1/projects/'+app.options.projectId;
  const sync=process.env.CLASSY_NIM_SOURCE==='hybrid';
  const started=new Date().toISOString();
  const rooms=[];
  let pageToken;
  do {
    const url=new URL(base+'/databases/(default)/documents/workspaces');
    url.searchParams.set('mask.fieldPaths','members');
    if (sync) {
      for (const field of ['name','owner_id','activeSemester','semesterCount'])
        url.searchParams.append('mask.fieldPaths',field);
    }
    url.searchParams.set('pageSize','100');
    if (pageToken) url.searchParams.set('pageToken',pageToken);
    const response=await fetch(url,{
      headers:{Authorization:'Bearer '+token.access_token},
      signal:AbortSignal.timeout(10000)
    });
    if (!response.ok) {
      const reason={401:'auth',403:'permission',404:'database',429:'quota',503:'unavailable'};
      throw Error('directory-'+(reason[response.status] || 'read'));
    }
    const page=await response.json();
    for (const doc of page.documents || []) {
      const members=[];
      for (const item of doc.fields?.members?.arrayValue?.values || []) {
        const fields=item.mapValue?.fields;
        if (!fields) continue;
        const member={};
        for (const key of ['studentId','nim','userId','uid','status']) {
          member[key]=fields[key]?.stringValue ?? fields[key]?.integerValue;
        }
        if (sync) member.role=fields.role?.stringValue;
        members.push(member);
      }
      const room={members};
      if (sync) {
        room.id=doc.name.split('/').at(-1);
        room.name=doc.fields?.name?.stringValue;
        room.owner_id=doc.fields?.owner_id?.stringValue;
        for (const field of ['semesterCount','activeSemester']) {
          const value=doc.fields?.[field];
          if (value) room[field]=Number(value.integerValue ?? value.stringValue ?? value.doubleValue);
        }
      }
      rooms.push(room);
    }
    pageToken=page.nextPageToken;
  } while (pageToken);
  const index=indexNims(rooms);
  if (sync) index.snapshot={at:started,rooms};
  return index;
}

async function lookup(nim) {
  const app=loginApp();
  let uid;
  if (process.env.CLASSY_NIM_SOURCE==='hybrid') {
    uid=await lookupHybrid(app,nim);
  } else {
    uid=(await cachedDirectory(app)).get(nim);
  }
  if (!uid) return null;
  const user=await getAuth(app).getUser(uid).catch(err=>{
    if (err.code==='auth/user-not-found') return null;
    throw err;
  });
  return user?.email && !user.disabled ? user : null;
}

async function firebase(action,body) {
  const key=process.env.VITE_FIREBASE_API_KEY || defaultApiKey;
  const response=await fetch('https://identitytoolkit.googleapis.com/v1/accounts:'+action+'?key='+encodeURIComponent(key),{
    method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(body),
    signal:AbortSignal.timeout(10000)
  });
  const result=await response.json();
  if (response.status>=500 || response.status===403)
    throw Error('Firebase unavailable');
  return response.ok ? result : null;
}

// Per-instance throttling supplements Firebase Auth quotas.
const attempts=new Map();
function limited(key,max) {
  const now=Date.now();
  if (attempts.size>4096) {
    for (const [id,row] of attempts) if (row.until<=now) attempts.delete(id);
    if (attempts.size>4096) return true;
  }
  let row=attempts.get(key);
  if (!row || row.until<=now) {
    row={count:0,until:now+60000};
    attempts.set(key,row);
  }
  return ++row.count>max;
}

export function createHandler(resolve,request) {
  return async (req,res)=>{
    res.setHeader('Cache-Control','private, no-store');
    const fail=status=>res.status(status).json({ok:false});
    if (req.method!=='POST') return fail(405);
    if (!req.headers?.['content-type']?.startsWith('application/json')) return fail(415);
    const nim=normalizeNim(req.body?.nim);
    const password=req.body?.password;
    if (!nim || typeof password!=='string' || !password || password.length>4096) return fail(400);
    const ip=req.headers['x-vercel-forwarded-for'] || req.socket?.remoteAddress;
    if (limited('ip:'+ip,40) || limited('login:'+nim,8)) return fail(429);
    if (password.toUpperCase()===nim || password==='123456') return fail(400);
    try {
      const account=await resolve(nim);
      if (!account) return fail(401);
      const proof=await request('signInWithPassword',{email:account.email,password,returnSecureToken:true});
      if (!proof?.idToken || proof.localId!==account.uid || proof.mfaPendingCredential) return fail(401);
      if (temporaryPassword(password)) {
        const next=req.body.newPassword;
        if (next===undefined) return res.status(200).json({changeRequired:true});
        if (typeof next!=='string' || next.length<8 || next.length>4096 ||
            next.trim()!==next || next.toUpperCase()===nim || next.startsWith('CL-')) return fail(400);
        const updated=await request('update',{idToken:proof.idToken,password:next,returnSecureToken:false});
        if (updated?.localId!==account.uid) return fail(400);
      } else if (req.body.newPassword!==undefined) {
        return fail(400);
      }
      // The client completes normal Firebase sign-in, retaining existing UID and provider.
      return res.status(200).json({email:account.email});
    } catch (error) {
      // Only release fixed, account-independent directory setup diagnostics.
      if (/^directory-(missing|json|fields|project|key|database|permission|auth|unavailable|quota|credential|read)$/.test(error?.message))
        res.setHeader('X-Classy-Diagnostic',error.message);
      return fail(503);
    }
  };
}
export default createHandler(lookup,firebase);
