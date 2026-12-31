import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { createClient } from '@supabase/supabase-js';
import { allowedAdmin, validSettings } from '../src/utils/aiOffice.js';

export default async function handler(req,res) {
  res.setHeader('Cache-Control','private, no-store');
  const fail = status => res.status(status).json({error:status});
  if (!['GET','PUT'].includes(req.method)) return fail(405);
  const token = req.headers.authorization?.match(/^Bearer (\S+)$/)?.[1];
  if (!token) return fail(401);
  const { CLASSY_ANALYTICS_CREDENTIALS, SUPABASE_SERVICE_ROLE_KEY, SUPABASE_URL, VITE_SUPABASE_URL } = process.env;
  const url = SUPABASE_URL || VITE_SUPABASE_URL;
  if (!CLASSY_ANALYTICS_CREDENTIALS || !url || !SUPABASE_SERVICE_ROLE_KEY) return fail(503);
  try {
    const app = getApps().find(a => a.name === 'ai-office') ||
      initializeApp({credential:cert(JSON.parse(CLASSY_ANALYTICS_CREDENTIALS))},'ai-office');
    const user = await getAuth(app).verifyIdToken(token,true).catch(()=>null);
    if (!user) return fail(401);
    if (!allowedAdmin(user)) return fail(403);
    const db = createClient(url,SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
    const fields = 'enabled,provider,permissions,monthly_requests,monthly_idr,updated_at';
    const table = db.from('ai_office_settings');
    if (req.method === 'PUT') {
      const input = req.body;
      if (!validSettings(input) || typeof input.updated_at !== 'string' || !Number.isFinite(Date.parse(input.updated_at))) return fail(400);
      const {enabled,provider,permissions,monthly_requests,monthly_idr} = input;
      const result = await table.update({enabled,provider,permissions,monthly_requests,monthly_idr,
        updated_by:user.email,approval_required:true}).eq('id',true).eq('updated_at',input.updated_at)
        .select(fields).maybeSingle();
      if (result.error) return fail(503);
      if (!result.data) return fail(409);
      return res.status(200).json({settings:result.data});
    }
    const [settings,usage,events] = await Promise.all([
      table.select(fields).eq('id',true).single(),
      db.from('ai_office_month').select('requests,cost_idr').single(),
      db.from('ai_office_events').select('id,created_at,kind,actor,provider,feature,cost_idr')
        .order('created_at',{ascending:false}).limit(20)
    ]);
    if (settings.error || usage.error || events.error) return fail(503);
    return res.status(200).json({settings:settings.data,usage:usage.data,events:events.data});
  } catch { return fail(503); }
}
