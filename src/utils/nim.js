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

// The existing profile cache is only an email hint. Firebase still validates
// the password. Never guess if two locally remembered accounts share a NIM.
export function rememberedEmail(nim,storage) {
  const prefix='classy_user_nim_';
  const id=normalizeNim(nim);
  if (!id) return '';
  let email='';
  try {
    storage ??= window.localStorage;
    for(let i=0;i<storage.length;i++) {
      const key=storage.key(i);
      if (!key?.startsWith(prefix)) continue;
      const candidate=key.slice(prefix.length).trim().toLowerCase();
      if (!/^[^@\s]+@[^@\s]+$/.test(candidate) || normalizeNim(storage.getItem(key))!==id) continue;
      if (email && email!==candidate) return '';
      email=candidate;
    }
  } catch {return '';}
  return email;
}
