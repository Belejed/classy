export const agendaKey = 'classy_saved_agenda';
const lifetime = 24 * 60 * 60 * 1000;

export function clearAgenda() {
  try { localStorage.removeItem(agendaKey); } catch {}
}

export function readAgenda(uid, now = Date.now()) {
  if (!uid) return [];
  try {
    const saved = JSON.parse(localStorage.getItem(agendaKey));
    if (saved?.uid !== uid || !Array.isArray(saved.classes)) return [];
    const valid = saved.classes.filter(item => Number.isFinite(item?.savedAt) &&
      item.savedAt <= now && now - item.savedAt < lifetime &&
      Array.isArray(item.schedules) && Array.isArray(item.tasks));
    if (valid.length !== saved.classes.length) store(uid,valid);
    return valid;
  } catch {
    return [];
  }
}

function store(uid, classes) {
  if (!classes.length) return clearAgenda();
  try {
    localStorage.setItem(agendaKey, JSON.stringify({ uid, classes }));
  } catch {
    // Storage may be disabled or full. The online view is still usable.
  }
}

export function retainAgenda(uid, rooms, target) {
  const allowed = new Set(rooms.filter(room => room.membershipStatus === 'approved' && !room.isBlocked)
    .map(room => room.id));
  const current = readAgenda(uid);
  const kept = current.filter(item => allowed.has(item.id) || (target && item.id !== target));
  if (kept.length !== current.length) store(uid, kept);
}

export function saveAgenda(uid, room, semester, schedules, tasks) {
  if (!uid || !room?.id || room.isBlocked || room.membershipStatus !== 'approved' ||
      !Number.isSafeInteger(semester) || !Array.isArray(schedules) || !Array.isArray(tasks)) return;
  const entry = {
    id: room.id, name: room.name, semester, savedAt: Date.now(),
    schedules: schedules.map(({ title, day, startTime, endTime, room, temporaryDate, temporaryType }) =>
      ({ title, day, startTime, endTime, room, temporaryDate, temporaryType })),
    tasks: tasks.filter(task => task.dueDate).map(({ title, course, dueDate, dueTime }) =>
      ({ title, course, dueDate, dueTime: dueTime || '23:59' }))
  };
  store(uid, [entry, ...readAgenda(uid).filter(item => item.id !== room.id || item.semester !== semester)]);
}

export function canUseAgenda(error) {
  return error?.code === 'firestore-quota' || error?.code === 'class-network';
}
