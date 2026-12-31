import { createClient } from '@supabase/supabase-js';
import { createHash, timingSafeEqual } from 'node:crypto';

function matchesToken(actual, expected) {
  if (!actual || !expected) return false;
  const digest = value => createHash('sha256').update(value).digest();
  return timingSafeEqual(digest(actual), digest(expected));
}

// Phase 1: authenticated status only. No class data or mutation endpoints.
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'method_not_allowed' });
  }
  const token = process.env.AI_OFFICE_GATEWAY_TOKEN;
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!token || token.length < 32 || !url || !key) {
    return res.status(503).json({ error: 'gateway_not_configured' });
  }
  if (!matchesToken(req.headers.authorization, 'Bearer ' + token)) {
    return res.status(401).json({ error: 'unauthorized' });
  }
  try {
    const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data, error } = await db.from('ai_office_settings')
      .select('enabled,provider,approval_required,permissions').eq('id', true).single();
    if (error || !data) return res.status(503).json({ error: 'settings_unavailable' });
    if (!data.enabled) return res.status(403).json({ enabled: false, error: 'ai_disabled' });
    return res.status(200).json({ enabled: true, provider: data.provider,
      approvalRequired: data.approval_required, permissions: data.permissions,
      capabilities: ['status'] });
  } catch {
    return res.status(503).json({ error: 'gateway_unavailable' });
  }
}
