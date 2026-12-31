export const logCategories = {
  all:'Semua',submission:'Pengumpulan',task:'Tugas',member:'Anggota',
  schedule:'Jadwal',announcement:'Pengumuman',file:'Materi',class:'Kelas',other:'Lainnya'
};

export function logCategory(type='') {
  if (/^task_(un)?submit/.test(type)) return 'submission';
  const first=type.split('_')[0];
  return Object.hasOwn(logCategories,first) ? first : 'other';
}

export function logDay(timestamp) {
  const date=new Date(timestamp);
  if (!Number.isFinite(date.valueOf())) return '';
  return [date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-');
}

export function filterActivity(logs,category,day,search) {
  const term=search.trim().toLowerCase();
  return logs.filter(row=>(category==='all' || category===logCategory(row.actionType)) &&
    (!day || day===logDay(row.timestamp)) &&
    [row.actorName,row.targetName,row.title,row.details,row.actorRole].join(' ').toLowerCase().includes(term));
}
