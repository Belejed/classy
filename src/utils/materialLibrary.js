export const categories = {
  All: 'Semua', Material: 'Materi', Assignments: 'Tugas',
  Submission: 'Pengumpulan', Groups: 'Kelompok', Other: 'Lainnya'
};

export const folderOf = file => file.folder || file.groupName ||
  (file.category === 'Submission' ? 'Tugas Perkuliahan' : 'Materi Kuliah');

const normalize = value => String(value || '').trim().replace(/\s+/g,' ').toLowerCase();
const time = file => Date.parse(file.createdAt) || 0;

export function selectMaterials(files,{folder,course,category,query,order}) {
  const term = normalize(query);
  const result = files.filter(file =>
    (!folder || folderOf(file) === folder) &&
    (course === 'all' || normalize(file.course) === normalize(course)) &&
    (category === 'All' || normalize(file.category || 'Other') === normalize(category)) &&
    (!term || [file.name,file.course,file.uploadedBy,folderOf(file)].some(text=>normalize(text).includes(term)))
  );
  return result.sort(order === 'name'
    ? (a,b)=>String(a.name).localeCompare(b.name,'id',{numeric:true})
    : (a,b)=>time(b)-time(a));
}

export function countFolders(files) {
  const folders = new Map();
  for (const file of files) {
    const name = folderOf(file);
    folders.set(name,(folders.get(name) || 0)+1);
  }
  return Array.from(folders);
}
