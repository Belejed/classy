import { readSettings, saveSettings, featureKeys } from '../lib/ai-office-store.js';

export default async function handler(req,res) {
  res.setHeader('Cache-Control','no-store');
  if (!['GET','PUT'].includes(req.method)) return res.status(405).json({error:'method_not_allowed'});
  const key=process.env.AI_FIREBASE_WEB_API_KEY;
  const project=process.env.AI_FIREBASE_PROJECT_ID;
  const allowed=(process.env.AI_OFFICE_ADMIN_UIDS || '').split(',').map(x=>x.trim()).filter(Boolean);
  const token=String(req.headers.authorization || '').match(/^Bearer (\S+)$/)?.[1];
  if (!key || !project || !allowed.length || process.env.AI_OFFICE_FIRESTORE_RULES_VERIFIED !== 'true') return res.status(503).json({error:'admin_not_configured'});
  if (!token) return res.status(401).json({error:'unauthorized'});
  try {
    const response=await fetch('https://identitytoolkit.googleapis.com/v1/accounts:lookup?key='+encodeURIComponent(key),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({idToken:token})});
    if (!response.ok) return res.status(401).json({error:'unauthorized'});
    const user=(await response.json()).users?.[0];
    const claims=JSON.parse(Buffer.from(token.split('.')[1],'base64url').toString());
    if (!user || user.disabled || claims.aud!==project || claims.iss!=='https://securetoken.google.com/'+project || claims.sub!==user.localId || !allowed.includes(user.localId)) return res.status(403).json({error:'forbidden'});
    if (req.method==='GET') return res.status(200).json(await readSettings());
    const body=typeof req.body==='string'?JSON.parse(req.body):req.body;
    if (!body || typeof body.enabled!=='boolean' || !featureKeys.every(k=>typeof body.permissions?.[k]==='boolean')) return res.status(400).json({error:'invalid_settings'});
    return res.status(200).json(await saveSettings(body));
  } catch { return res.status(503).json({error:'settings_unavailable'}); }
}
