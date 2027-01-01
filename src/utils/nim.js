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

// A device-only sign-in shortcut never becomes a class membership or a reset target.
const shortcutKey='classy_nim_shortcuts_v1';
function shortcuts(storage) {
  const rows=JSON.parse(storage.getItem(shortcutKey) || '[]');
  return Array.isArray(rows) ? rows.filter(row=>Array.isArray(row) && row.length===2 &&
    normalizeNim(row[0]) && typeof row[1]==='string' && /^[^@\s]+@[^@\s]+$/.test(row[1])) : [];
}

export function deviceLoginEmail(nim,password,storage) {
  const id=normalizeNim(nim);
  if (!id || password.toUpperCase()===id || password==='123456') return '';
  try {
    storage ??=window.localStorage;
    const saved=shortcuts(storage).find(([key])=>key===id);
    return saved?.[1] || rememberedEmail(id,storage);
  } catch {return '';}
}

export function rememberDeviceLogin(nim,email,storage) {
  const id=normalizeNim(nim);
  const address=String(email || '').trim().toLowerCase();
  if (!id || !/^[^@\s]+@[^@\s]+$/.test(address)) return false;
  try {
    storage ??=window.localStorage;
    const rows=shortcuts(storage).filter(([key,value])=>key!==id && value!==address);
    storage.setItem(shortcutKey,JSON.stringify([[id,address],...rows.slice(0,9)]));
    return true;
  } catch {return false;}
}

// The prefix only identifies the onboarding flow. Firebase verifies the full
// random password against the account before allowing any change.
export function temporaryPassword(value) {
  return /^CL-[A-Za-z0-9_-]{22}$/.test(value);
}
