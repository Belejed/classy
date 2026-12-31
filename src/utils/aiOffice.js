import { SUPERADMIN_EMAILS } from './adminEmails.js';

export const features = {
  tasks: 'Kelola tugas', schedule: 'Atur jadwal', drive: 'Kelola Google Drive',
  summaries: 'Ringkas materi', exam_prep: 'Latihan ujian', reports: 'Laporan kelas'
};
export const providers = { dots: 'Dots', openai: 'OpenAI', gemini: 'Gemini' };

export function allowedAdmin(identity) {
  return identity?.email_verified === true &&
    SUPERADMIN_EMAILS.includes(identity.email?.trim().toLowerCase());
}

export function validSettings(value) {
  const integer = (n,max) => Number.isSafeInteger(n) && n >= 0 && n <= max;
  const p = value?.permissions;
  return typeof value?.enabled === 'boolean' && typeof value.provider === 'string' &&
    Object.hasOwn(providers, value.provider) && integer(value.monthly_requests,1000000) &&
    integer(value.monthly_idr,1000000000) && typeof p === 'object' && p !== null &&
    Object.keys(p).length === Object.keys(features).length &&
    Object.keys(features).every(key => typeof p[key] === 'boolean') &&
    (!value.enabled || (value.monthly_requests > 0 && value.monthly_idr > 0 && Object.values(p).some(Boolean)));
}
