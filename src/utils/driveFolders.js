function segment(value) {
  if (typeof value !== 'string') throw new Error('Nama folder tidak valid.');
  const name = value.trim().replace(/[\x00-\x1f/\\]/g, ' ').replace(/\s+/g, ' ');
  if (!name || name === '.' || name === '..' || name.length > 240) throw new Error('Nama folder tidak valid.');
  return name;
}

export function drivePath({classId, semester, course, task, folder, category, announcement}) {
  if (typeof classId !== 'string' || !/^[a-zA-Z0-9_-]{1,128}$/.test(classId) || !Number.isSafeInteger(semester) || semester < 1) {
    throw new Error('Kelas atau semester tidak valid.');
  }
  const path = classId === 'class_xwa91itgg' ? [] : ['Kelas ' + classId];
  path.push('Semester ' + semester);
  if (announcement) return [...path, 'Lampiran Pengumuman'];
  path.push(segment(course || 'Umum'));
  if (task) {
    if (typeof task.id !== 'string' || !/^[a-zA-Z0-9_-]{1,128}$/.test(task.id)) throw new Error('ID tugas tidak valid.');
    return [...path, 'Tugas', segment(task.title) + ' · ' + task.id];
  }
  path.push(category === 'Assignments' ? 'Tugas' : category === 'Other' ? 'Lainnya' : 'Materi');
  if (folder && folder !== 'Materi Kuliah') path.push(segment(folder));
  return path;
}

export function taskDestination(workspace, task) {
  const location = task.driveTask || task;
  return {
    classId: workspace.id, semester: workspace.semester,
    course: location.course, task: {id: location.id, title: location.title}
  };
}
