import {membership} from './classAccess.js';

function check(ok, message) {
  if (!ok) throw Object.assign(Error(message),{status:400});
}

export async function invitation(db,identity,body) {
  const {uid}=identity;
  const code=typeof body.code==='string' ? body.code.trim().toUpperCase() : '';
  const cancel=body.action==='cancelJoin';
  check(cancel ? /^[A-Za-z0-9_-]{1,128}$/.test(body.classId) : /^[A-Z0-9-]{5,32}$/.test(code),'Periksa kode kelas.');
  const rooms=db.collection('workspaces');
  return db.runTransaction(async tx=>{
    let ref;
    if (cancel) ref=rooms.doc(body.classId);
    else {
      const found=await tx.get(rooms.where('invite_code','==',code).limit(2));
      check(found.size===1,'Kode kelas tidak tersedia.');
      ref=found.docs[0].ref;
    }
    const room=(await tx.get(ref)).data();
    check(room && !ref.id.startsWith('personal_'),'Kelas tidak tersedia.');
    const members=[...room.members];
    const index=members.findIndex(m=>m?.userId===uid);
    if (cancel) {
      check(members[index]?.status==='pending','Permintaan sudah diproses.');
      members[index]={...members[index],status:'cancelled'};
    } else {
      const meta=room.description?.startsWith('{') ? JSON.parse(room.description) : {};
      check(!room.isBlocked && !meta.isBlocked && !['blocked','pending_approval'].includes(meta.status) &&
        !['blocked','pending_approval'].includes(room.status),'Kelas belum aktif.');
      const preview={id:ref.id,name:room.name,classIdentifier:meta.classIdentifier,academicPeriod:meta.academicPeriod};
      if (body.action==='preview') return preview;
      check(!membership(room,identity),'Kamu sudah menjadi anggota kelas ini.');
      if (members[index]?.status==='pending') return {...preview,membershipStatus:'pending'};
      const entry={userId:uid,name:identity.name || identity.email?.split('@')[0] || 'Mahasiswa',
        email:identity.email || '',role:'student',status:'pending',joinedAt:new Date().toISOString()};
      if (index>=0) members[index]={...members[index],...entry};
      else members.push(entry);
    }
    tx.create(ref.collection('memberHistory').doc(),{members:room.members,updatedBy:uid,updatedAt:new Date().toISOString()});
    tx.update(ref,{members});
    return {id:ref.id,name:room.name,membershipStatus:cancel?'cancelled':'pending'};
  });
}
