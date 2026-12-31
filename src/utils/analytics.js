import { SUPERADMIN_EMAILS } from './adminEmails.js';
import { normalizeRole } from './permissions.js';

export const canViewAnalytics = role => ['komti','vice_komti'].includes(normalizeRole(role));
export const screens = {
  dashboard:'Beranda',schedule:'Jadwal',tasks:'Tugas',files:'Materi',announcements:'Pengumuman',
  forum:'Tools Kelas',members:'Anggota',contacts:'Kontak',structure:'Struktur',uts:'UTS',
  submissions:'Rapikan Tugas','member-tasks':'Progres Anggota',logs:'Aktivitas',analytics:'Analitik'
};

export function approved(members, uid) {
  return members.find(m => m?.userId === uid && (m.status === 'approved' || !m.status));
}

export function mayReadReport(member,identity) {
  return Boolean(member && identity?.uid && member.userId===identity.uid &&
    (!member.status || member.status==='approved') && canViewAnalytics(member.role) &&
    !identity.superadmin && identity.role!=='superadmin' &&
    !SUPERADMIN_EMAILS.includes(identity.email?.trim().toLowerCase()));
}

export function dailyUsage(previous, screen, seconds, now) {
  const gap = now - (previous?.last || 0);
  if (!Object.hasOwn(screens,screen) || !Number.isInteger(seconds) || seconds < 1 || seconds > 60) return null;
  const duration = Math.min(seconds, Math.floor(gap/1000));
  if (duration <= 0) return null;
  return {
    seconds:(previous?.seconds || 0) + duration,
    visits:(previous?.visits || 0) + Number(!previous || gap >= 1800000),
    last:now,
    features:{...previous?.features,[screen]:(previous?.features?.[screen] || 0)+duration}
  };
}

export function summarize(entries, members) {
  const users = new Map(), features = {};
  for (const entry of entries) {
    const member = approved(members,entry.uid);
    if (!member) continue;
    const row = users.get(entry.uid) || {name:member.name || 'Anggota',seconds:0,visits:0,last:0};
    row.seconds += entry.seconds;
    row.visits += entry.visits;
    row.last = Math.max(row.last,entry.last);
    users.set(entry.uid,row);
    for (const [key,value] of Object.entries(entry.features)) features[key]=(features[key]||0)+value;
  }
  return { users:[...users.values()].sort((a,b)=>b.seconds-a.seconds),features };
}
