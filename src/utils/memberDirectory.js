import { normalizeRole } from './permissions.js';

export const roles = {
  komti: ['Komti','Mengelola kelas, anggota, dan kegiatan akademik.'],
  vice_komti: ['Wakil Komti','Membantu pengelolaan kelas tanpa izin menghapus.'],
  division_head: ['Kepala Divisi','Mengelola tugas dan materi kelas.'],
  lecturer: ['Dosen','Mengelola kegiatan akademik dan anggota kelas.'],
  student: ['Mahasiswa','Mengakses materi, jadwal, dan mengumpulkan tugas.']
};

const clean = value => String(value ?? '').trim().toLowerCase();
const joined = value => Number(value) || Date.parse(value) || 0;

export function directory(members, structure, uid, manager) {
  const assignments = structure?.pjs?.length ? structure.pjs : structure?.divisions;
  const names = new Map();
  for (const m of members) {
    const name = clean(m.name);
    names.set(name,(names.get(name) || 0)+1);
  }
  return members.filter(m => (m.status || 'approved') === 'approved' || (manager && m.status === 'pending')).map(m => {
    const visible = manager || (uid && uid === m.userId);
    const name = clean(m.name);
    const matches = (id,label) => id ? id === m.userId : name && names.get(name) === 1 && name === clean(label);
    const pj = Array.isArray(assignments) && assignments.some(d => d && (
      matches(d.memberId || d.userId,d.name || d.leaderName) ||
      matches(d.memberId2 || d.userId2,d.leaderName2)
    ));
    return {
      userId:m.userId, name:m.name, status:m.status, joinedAt:m.joinedAt,
      role:normalizeRole(m.role), pj:pj || m.role === 'pj' || (!assignments?.length && normalizeRole(m.role)==='division_head'),
      email:visible ? m.email : '', phoneNumber:visible ? m.phoneNumber : '',
      nim:visible ? String(m.nim || m.studentId || '') : ''
    };
  });
}

export function filterMembers(members, query, role, sort) {
  const term=clean(query);
  const order=Object.keys(roles);
  return members.filter(m=>{
    if ((role==='pending') !== (m.status==='pending')) return false;
    if (role==='pj' ? !m.pj : !['all','pending',m.role].includes(role)) return false;
    return [m.name,m.email,m.phoneNumber,m.nim].some(v=>clean(v).includes(term));
  }).sort((a,b)=>{
    const byName=(a.name || a.email || '').localeCompare(b.name || b.email || '','id');
    if (sort==='newest') return joined(b.joinedAt)-joined(a.joinedAt) || byName;
    if (sort==='role_hierarchy') return order.indexOf(a.role)-order.indexOf(b.role) || byName;
    return sort==='name_desc' ? -byName : byName;
  });
}
