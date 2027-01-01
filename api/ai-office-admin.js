import { getAuth } from 'firebase-admin/auth';
import { dashboard, officeApp, officeDB, saveSettings } from '../server/aiOffice.js';
import { allowedAdmin, validSettings } from '../src/utils/aiOffice.js';

export default async function handler(req,res) {
  res.setHeader('Cache-Control','private, no-store');
  const fail = status => res.status(status).json({error:status});
  if (!['GET','PUT'].includes(req.method)) return fail(405);
  const token = req.headers.authorization?.match(/^Bearer (\S+)$/)?.[1];
  if (!token) return fail(401);
  if (!process.env.CLASSY_ANALYTICS_CREDENTIALS) return fail(503);
  try {
    const app = officeApp();
    const user = await getAuth(app).verifyIdToken(token,true).catch(()=>null);
    if (!user) return fail(401);
    if (!allowedAdmin(user)) return fail(403);
    const db = officeDB(app);
    if (req.method === 'PUT') {
      const input = req.body;
      if (!validSettings(input) || !Number.isSafeInteger(input.revision) || input.revision < 0) return fail(400);
      const settings = await saveSettings(db,input,user.email);
      if (!settings) return fail(409);
      return res.status(200).json({settings});
    }
    const reserve=Number(process.env.AI_TASK_RESERVE_IDR);
    const taskProviderReady=Boolean(process.env.OPENAI_API_KEY?.trim() && Number.isSafeInteger(reserve) && reserve>0);
    return res.status(200).json({...await dashboard(db),taskProviderReady});
  } catch { return fail(503); }
}
