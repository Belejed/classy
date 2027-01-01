import {getAuth} from 'firebase-admin/auth';
import {getFirestore,FieldValue} from 'firebase-admin/firestore';
import {officeApp,officeDB,readSettings,monthStart} from '../server/aiOffice.js';
import {composeDraft,draftBudget,mayDraftTask} from '../server/taskDraft.js';

// Reserve one fixed budget unit before calling the model. Concurrent requests
// contend on the same monthly counter. A timeout may still incur provider costs.
export async function reserve(db,uid,amount) {
  const start=monthStart();
  const counter=db.collection('ai_office_usage').doc(String(start.getTime()));
  const logs=db.collection('ai_office_logs');
  const event=logs.doc();
  return db.runTransaction(async tx=>{
    const settings=readSettings(await tx.get(db.doc('ai_office_settings/global')));
    if (!settings.enabled || settings.provider!=='openai' || !settings.permissions?.tasks) return 403;
    const previous=await tx.get(counter);
    let usage=previous.data();
    if (!previous.exists) {
      const history=await tx.get(logs.where('request_at','>=',start).select('cost_idr'));
      usage={requests:history.size,cost_idr:history.docs.reduce((sum,row)=>sum+row.data().cost_idr,0)};
    }
    const status=draftBudget(settings,usage,amount);
    if (status!==200) return status;
    const timestamp=FieldValue.serverTimestamp();
    tx.set(counter,{requests:usage.requests+1,cost_idr:usage.cost_idr+amount});
    tx.create(event,{kind:'request',actor:uid,provider:'openai',feature:'tasks',
      cost_idr:amount,request_at:timestamp,created_at:timestamp});
    return 200;
  });
}

export default async function handler(req,res) {
  res.setHeader('Cache-Control','private, no-store');
  const fail=code=>res.status(code).json({ok:false});
  if (req.method!=='POST') return fail(405);
  const token=req.headers.authorization?.match(/^Bearer (\S+)$/)?.[1];
  if (!token) return fail(401);
  const {classId,message,approved,provider}=req.body || {};
  if (!req.headers['content-type']?.startsWith('application/json') || approved!==true || provider!=='openai' ||
      typeof classId!=='string' || !/^[a-zA-Z0-9_-]{1,128}$/.test(classId) ||
      typeof message!=='string' || !message.trim() || message.length>3000) return fail(400);
  const key=process.env.OPENAI_API_KEY?.trim();
  const amount=Number(process.env.AI_TASK_RESERVE_IDR);
  if (!key || !process.env.CLASSY_ANALYTICS_CREDENTIALS || !Number.isSafeInteger(amount) || amount<1) return fail(503);
  try {
    const app=officeApp();
    const user=await getAuth(app).verifyIdToken(token,true).catch(()=>null);
    if (!user) return fail(401);
    const room=(await getFirestore(app).collection('workspaces').doc(classId).get()).data();
    if (!mayDraftTask(room,user)) return fail(403);
    const status=await reserve(officeDB(app),user.uid,amount);
    if (status!==200) return fail(status);
    const draft=await composeDraft(message.trim(),key);
    return res.status(200).json(draft);
  } catch {return fail(503);}
}
