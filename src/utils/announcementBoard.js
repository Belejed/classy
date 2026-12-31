export const categories = {
  general: 'Umum', important: 'Penting', schedule: 'Jadwal', assignment: 'Tugas'
};

export function announcementRows(items, read, query, category, unreadOnly) {
  const term = query.trim().toLowerCase();
  return items.filter(a =>
    (!unreadOnly || !read.has(a.id)) &&
    (!category || a.type === category) &&
    [a.title, a.author, a.message].some(value => (value || '').toLowerCase().includes(term))
  ).sort((a,b) => Number(!!b.pinned) - Number(!!a.pinned) ||
    Date.parse(b.createdAt) - Date.parse(a.createdAt));
}
