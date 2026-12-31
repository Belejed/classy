import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { approved, mayReadReport, dailyUsage, summarize } from '../src/utils/analytics.js';

export default async function handler(req,res) {
  res.setHeader('Cache-Control','private, no-store');
  const fail = status => res.status(status).json({error:status});
  if (req.method !== 'POST') return fail(405);
  const {classId,action,days,screen,seconds} = req.body || {};
  if (typeof classId !== 'string' || !/^[a-zA-Z0-9_-]{1,128}$/.test(classId)) return fail(400);
  const token = req.headers.authorization?.match(/^Bearer (\S+)$/)?.[1];
  if (!token) return fail(401);
  if (!process.env.CLASSY_ANALYTICS_CREDENTIALS) return fail(503);
  try {
    const app = getApps().find(a=>a.name==='analytics') ||
      initializeApp({credential:cert(JSON.parse(process.env.CLASSY_ANALYTICS_CREDENTIALS))},'analytics');
    const identity = await getAuth(app).verifyIdToken(token,true).catch(()=>null);
    if (!identity) return fail(401);
    const uid=identity.uid;
    const room=(await getFirestore(app).collection('workspaces').doc(classId).get()).data();
    const member=approved(room?.members || [],uid);
    if (!member || room.isBlocked || room.status==='blocked') return fail(403);
    let meta;
    try { meta=JSON.parse(room.description || '{}'); } catch { meta={}; }
    if (meta?.isBlocked || meta?.status==='blocked') return fail(403);
    const now=Date.now();
    const day = n => new Date(now + 7*3600000 - n*86400000).toISOString().slice(0,10);
    if (action==='report' && !mayReadReport(member,identity)) return fail(403);
    // Only the Admin SDK accesses the separate, client-denied database.
    const db=getFirestore(app,'classy-analytics');
    const usage=db.collection('classes').doc(classId).collection('usage');
    if (action==='report' && [1,7,30].includes(days)) {
      const result=await usage.where('day','>=',day(days-1)).get();
      return res.status(200).json(summarize(result.docs.map(d=>d.data()),room.members,days,now));
    }
    if (action!=='record' || !dailyUsage(null,screen,seconds,now)) return fail(400);
    const ref=usage.doc(day(0)+'_'+uid);
    await db.runTransaction(async tx=>{
      const data=dailyUsage((await tx.get(ref)).data(),screen,seconds,now);
      if (data) tx.set(ref,{...data,day:day(0),uid,expiresAt:new Date(now+30*86400000)});
    });
    return res.status(200).json({ok:true});
  } catch { return fail(503); }
}
