import { classDatabase, membership, serverFirebaseApp } from '../server/classAccess.js';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { approved, mayReadReport, dailyUsage, summarize } from '../src/utils/analytics.js';

function analyticsServices() {
  const dedicated = process.env.CLASSY_ANALYTICS_CREDENTIALS;
  if (dedicated) {
    const app = serverFirebaseApp('analytics', dedicated);
    return {auth:getAuth(app), db:getFirestore(app), usageDb:getFirestore(app,'classy-analytics')};
  }
  const { auth, db } = classDatabase();
  return {auth, db, usageDb:db};
}

export default async function handler(req,res) {
  return handleAnalytics(req,res,analyticsServices);
}

export async function handleAnalytics(req,res,services) {
  res.setHeader('Cache-Control','private, no-store');
  const fail = status => res.status(status).json({error:status});
  if (req.method !== 'POST') return fail(405);
  const {classId,action,days,screen,seconds} = req.body || {};
  if (typeof classId !== 'string' || !/^[a-zA-Z0-9_-]{1,128}$/.test(classId)) return fail(400);
  const token = req.headers.authorization?.match(/^Bearer (\S+)$/)?.[1];
  if (!token) return fail(401);
  try {
    const {auth, db, usageDb}=services();
    const identity = await auth.verifyIdToken(token,true).catch(()=>null);
    if (!identity) return fail(401);
    const uid=identity.uid;
    const room=(await db.collection('workspaces').doc(classId).get()).data();
    if (!membership(room,identity)) return fail(403);
    const member=approved(room.members,uid);
    if (!member || (action==='report' && !mayReadReport(member,identity))) return fail(403);
    const now=Date.now();
    const report=action==='report' && [1,7,30].includes(days);
    const record=action==='record' && dailyUsage(null,screen,seconds,now);
    if (!report && !record) return fail(400);
    const day = n => new Date(now + 7*3600000 - n*86400000).toISOString().slice(0,10);
    // Keep existing dedicated reports at their original path. The default database
    // uses a separate server-only collection, outside every workspace document.
    const root=usageDb===db ? 'classAnalytics' : 'classes';
    const usage=usageDb.collection(root).doc(classId).collection('usage');
    if (report) {
      const result=await usage.where('day','>=',day(days-1)).get();
      return res.status(200).json(summarize(result.docs.map(d=>d.data()),room.members,days,now));
    }
    const ref=usage.doc(day(0)+'_'+uid);
    await usageDb.runTransaction(async tx=>{
      const data=dailyUsage((await tx.get(ref)).data(),screen,seconds,now);
      if (data) tx.set(ref,{...data,day:day(0),uid,expiresAt:new Date(now+30*86400000)});
    });
    return res.status(200).json({ok:true});
  } catch (error) {
    if (error.code===8) return fail(429);
    console.error('Analytics request failed', {action:action==='report'?'report':'record', code:error.code || 'configuration'});
    return fail(503);
  }
}
