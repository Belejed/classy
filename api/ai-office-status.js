import { getSettings, officeApp, officeDB } from '../server/aiOffice.js';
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
  if (!token || token.length < 32 || !process.env.CLASSY_ANALYTICS_CREDENTIALS) {
    return res.status(503).json({ error: 'gateway_not_configured' });
  }
  if (!matchesToken(req.headers.authorization, 'Bearer ' + token)) {
    return res.status(401).json({ error: 'unauthorized' });
  }
  try {
    const data = await getSettings(officeDB(officeApp()));
    if (!data.enabled) return res.status(403).json({ enabled: false, error: 'ai_disabled' });
    return res.status(200).json({ enabled: true, provider: data.provider,
      approvalRequired: true, permissions: data.permissions,
      capabilities: ['status'] });
  } catch {
    return res.status(503).json({ error: 'gateway_unavailable' });
  }
}
