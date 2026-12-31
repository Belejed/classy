const norm = value => String(value || '').trim().toLowerCase();

export function person(row) {
  const data = typeof row==='string' ? {userId:row,name:row} : row;
  return {userId:data.userId || data.uid || data.id || '',userName:data.userName || data.name || data.displayName || '',
    userEmail:data.userEmail || data.email || '',studentId:String(data.studentId || data.nim || '')};
}

export function samePerson(a,b) {
  const x=person(a), y=person(b);
  if (x.userId && y.userId && ![x,y].some(p=>/^(manual_|email_)/.test(p.userId))) return x.userId===y.userId;
  if (x.userEmail && y.userEmail) return norm(x.userEmail)===norm(y.userEmail);
  if (x.studentId && y.studentId) return x.studentId===y.studentId;
  return Boolean(norm(x.userName) && norm(x.userName)===norm(y.userName));
}

export function participants(sub) {
  const people=[];
  for (const row of [sub,...(sub.groupMembers || [])]) {
    if (!row) continue;
    const member=person(row===sub ? {...sub,id:undefined} : row);
    if (!(member.userId || member.userName || member.userEmail)) continue;
    const known=people.find(other=>samePerson(other,member));
    if (!known) people.push(member);
    else for(const key of Object.keys(member)) known[key] ||= member[key];
  }
  return people;
}

export const groupTask = task => task?.submissionType==='group' || task?.isGroup===true;

export function submissionQueue(tasks) {
  return tasks.flatMap(task=>(task.submissions || []).filter(Boolean).map(sub=>{
    const members=participants(sub);
    const group=sub.isGroup ?? groupTask(task);
    const reason=(group || groupTask(task)) && members.length<2 ? 'Cek anggota kelompok'
      : groupTask(task) && !group ? 'Cek jenis pengumpulan' : '';
    return {task,sub,members,group,reason};
  })).sort((a,b)=>Number(Boolean(b.reason))-Number(Boolean(a.reason)) ||
    Date.parse(b.sub.submittedAt)-Date.parse(a.sub.submittedAt));
}

// Preserve other submissions added since the dialog opened. A changed source must be reviewed again.
export function reviseSubmissions(source, destination, change, now) {
  const {original,entries,remove}=change;
  const from=[...source];
  let previous;
  if (original) {
    const index=from.findIndex(s=>original.id ? s.id===original.id : s.userId===original.userId && s.submittedAt===original.submittedAt);
    if (index<0 || JSON.stringify(from[index])!==JSON.stringify(original)) throw Error('Pengumpulan berubah. Muat ulang dan periksa lagi.');
    [previous]=from.splice(index,1);
  }
  if(remove && previous) return {source:from};
  const target=destination ? [...destination] : from;
  if (!entries.length || (previous && entries.length!==1)) throw Error('Pilih pengumpulan.');
  for (const entry of entries) {
    const row={...previous,...entry,updatedAt:now};
    if (previous && entry.fileName && previous.files?.length===1) {
      row.files=[{...previous.files[0],name:entry.fileName}];
    }
    const people=participants(row);
    if (!people.length) throw Error('Pilih mahasiswa.');
    for (const existing of target) {
      if ((row.id && row.id===existing.id) || participants(existing).some(p=>people.some(m=>samePerson(p,m)))) {
        throw Error('Mahasiswa sudah tercatat di pengumpulan lain untuk tugas ini.');
      }
    }
    target.push(row);
  }
  return destination ? {source:from,destination:target} : {source:target};
}
