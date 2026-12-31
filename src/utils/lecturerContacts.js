const clean = text => String(text || '').trim().replace(/\s+/g,' ');
const key = row => JSON.stringify([row.lecturer,row.course].map(v=>clean(v).toLowerCase()));

export function contactPhone(value) {
  if (!/^[+]?[-\d\s()]+$/.test(value.trim())) return '';
  const digits = value.replace(/\D/g,'').replace(/^0/,'62').replace(/^8/,'628');
  return /^628\d{8,11}$/.test(digits) ? digits : '';
}

export function changeContacts(rows, input, remove=false) {
  const existing = rows.find(row=>row.id===input.id);
  if ((existing?.revision || 0)!==(input.revision || 0)) throw Error('Kontak berubah. Buka kembali kontak untuk melanjutkan.');
  if (remove) return rows.filter(row=>row.id!==input.id);
  const lecturer=clean(input.lecturer), course=clean(input.course), phone=clean(input.phone);
  if (!lecturer || !contactPhone(phone)) throw Error('Periksa nama dan nomor WhatsApp.');
  if (rows.some(row=>row.id!==input.id && key(row)===key(input))) {
    throw Error('Kontak sudah ada. Edit kontak yang tersedia.');
  }
  return [{id:input.id,lecturer,course,phone,revision:(existing?.revision || 0)+1},...rows.filter(row=>row.id!==input.id)];
}

export function mergeLecturers(schedule,manual) {
  const contacts = new Map(manual.map(row=>[key(row),row]));
  const matched = new Set();
  const meetings = schedule.map(row=>{
    const entry = contacts.get(key(row));
    if (!entry) return row;
    matched.add(entry.id);
    return {...row,manual:entry,phone:entry.phone,cleanPhone:contactPhone(entry.phone)};
  });
  return [...manual.filter(row=>!matched.has(row.id)).map(row=>({
    ...row,manual:row,role:'Kontak kelas',cleanPhone:contactPhone(row.phone),day:''
  })),...meetings];
}
