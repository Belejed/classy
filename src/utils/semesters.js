import {SUPERADMIN_EMAILS} from './adminEmails.js';

function semesterNumber(value) {
  return typeof value==='string' && /^[1-9][0-9]*$/.test(value) ? Number(value) : value;
}

export function semesterState(workspace) {
  const count=semesterNumber(workspace.semesterCount ?? 1);
  const active=semesterNumber(workspace.activeSemester ?? 1);
  if (!Number.isSafeInteger(count) || !Number.isSafeInteger(active) || active<1 || active>count) {
    throw Error('Pengaturan semester tidak valid.');
  }
  return {count,active};
}

export function canSetSemester(role) {
  return ['komti','coordinator'].includes(String(role || '').trim().toLowerCase());
}

export function semesterManager(workspace,user) {
  if (!workspace || !user?.uid) return false;
  if ((workspace.owner_id ?? workspace.ownerId)===user.uid) return true;
  const email=user.emailVerified && user.email?.trim().toLowerCase();
  if (email && SUPERADMIN_EMAILS.some(value=>value.toLowerCase()===email)) return true;
  const members=Array.isArray(workspace.members) ? workspace.members : [];
  const byUid=members.find(m=>m && (m.userId || m.uid || m.id)===user.uid);
  const member=byUid || (email && members.find(m=>m && !m.userId && !m.uid &&
    (m.email || m.userEmail)?.trim().toLowerCase()===email));
  return Boolean(member && (!member.status || member.status==='approved') && canSetSemester(member.role));
}

export function changeSemester(workspace, user, expected, target) {
  if (!semesterManager(workspace,user)) {
    throw Error('Hanya Komti, pemilik kelas, atau superadmin terverifikasi yang bisa mengatur semester.');
  }
  const {count,active}=semesterState(workspace);
  if (count!==expected.count || active!==expected.active) throw Error('Semester sudah berubah. Periksa kembali pilihanmu.');
  if (!Number.isSafeInteger(target) || target<1 || target>count+1) throw Error('Semester tidak tersedia.');
  return {semesterCount:Math.max(count,target),activeSemester:target};
}

export function inSemester(record,number) {
  return semesterNumber(record.semester ?? 1)===number;
}

export function semesterUts(workspace,number) {
  const settings = number===1 ? workspace?.uts : workspace?.semesterExams?.[number];
  return settings || {enabled:false};
}
