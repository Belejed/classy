export function normalizeNim(value) {
  const nim=String(value ?? '').trim().toUpperCase();
  return /^[A-Z0-9][A-Z0-9._-]{2,39}$/.test(nim) ? nim : '';
}

// Only resolve a unique, approved member. Never use an editable class email
// as the target of a reset link or as proof of account ownership.
export function indexNims(rooms) {
  const index=new Map();
  for (const room of rooms) {
    if (!Array.isArray(room?.members)) continue;
    for (const member of room.members) {
      if (!member || (member.status && member.status!=='approved')) continue;
      const nim=normalizeNim(member.studentId || member.nim);
      const uid=member.userId || member.uid;
      if (!nim || typeof uid!=='string' || !uid) continue;
      index.set(nim,index.has(nim) && index.get(nim)!==uid ? null : uid);
    }
  }
  return index;
}
