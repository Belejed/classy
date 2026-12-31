import {cert, getApps, initializeApp} from 'firebase-admin/app';
import {getAuth} from 'firebase-admin/auth';
import {getFirestore} from 'firebase-admin/firestore';
import {indexNims, normalizeNim} from '../src/utils/nim.js';
import {defaultApiKey} from '../src/utils/firebasePublic.js';

let directory, expires=0;
async function lookup(nim) {
  const credentials=process.env.CLASSY_LOGIN_CREDENTIALS || process.env.CLASSY_ANALYTICS_CREDENTIALS;
  if (!credentials) throw Error('Login directory unavailable');
  const app=getApps().find(a=>a.name==='login') ||
    initializeApp({credential:cert(JSON.parse(credentials))},'login');
  if (!directory || Date.now()>=expires) {
    const rows=await getFirestore(app).collection('workspaces').select('members').get();
    directory=indexNims(rows.docs.map(d=>d.data()));
    expires=Date.now()+60000;
  }
  const uid=directory.get(nim);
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
  if (response.status>=500 || response.status===403 ||
      (!response.ok && action==='sendOobCode' && result.error?.message!=='EMAIL_NOT_FOUND'))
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
    const activate=password.toUpperCase()===nim || password==='123456';
    if (limited('ip:'+ip,40) || limited((activate?'reset:':'login:')+nim,activate?2:8)) return fail(429);
    try {
      const account=await resolve(nim);
      if (activate) {
        if (account) await request('sendOobCode',{requestType:'PASSWORD_RESET',email:account.email});
        return res.status(200).json({activation:true});
      }
      if (!account) return fail(401);
      const proof=await request('signInWithPassword',{email:account.email,password,returnSecureToken:true});
      if (!proof?.idToken || proof.localId!==account.uid || proof.mfaPendingCredential) return fail(401);
      // The client completes normal Firebase sign-in, retaining existing UID and provider.
      return res.status(200).json({email:account.email});
    } catch {
      return fail(503);
    }
  };
}
export default createHandler(lookup,firebase);
