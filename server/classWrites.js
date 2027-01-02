import {changeContacts} from '../src/utils/lecturerContacts.js';
import {randomUUID} from 'node:crypto';
import {membership} from './classAccess.js';
import {canManageTasks,canManageFiles,canManageSchedule,canManageAnnouncements,
  canAccessSubmissionsManager,canDeleteAnything,canManageClassStructure,isClassManager} from '../src/utils/permissions.js';
import {changeSemester,inSemester,semesterState} from '../src/utils/semesters.js';
import {revisionHistory,submissionUrl} from '../src/utils/taskStatus.js';
import {reviseSubmissions} from '../src/utils/submissionReview.js';

function requireValue(ok, message='Data tidak valid.', status=400) {
  if (!ok) throw Object.assign(new Error(message), {status});
}
function permit(ok) {
  requireValue(ok,'Akses ditolak.',403);
}
function validId(value) {
  return typeof value==='string' && /^[a-zA-Z0-9_-]{1,128}$/.test(value);
}
function text(value,limit=300) {
  requireValue(typeof value==='string' && value.length<=limit);
  return value.trim();
}
function fields(input, names) {
  const out={};
  for (const name of names) {
    if (Object.hasOwn(input,name)) out[name]=input[name];
  }
  return out;
}
function metadata(raw) {
  if (!raw) return {};
  requireValue(typeof raw==='string','Format lama perlu diperiksa.',409);
  if (!raw.trim().startsWith('{')) return {text:raw};
  try {
    const value=JSON.parse(raw);
    requireValue(value && typeof value==='object' && !Array.isArray(value));
    return value;
  }
  catch { requireValue(false,'Data lama gagal dibaca. Perubahan dibatalkan.',409); }
}

const uidOf = member => typeof member === 'string' ? member : member?.userId || member?.uid || member?.id;
const idsOf = sub => new Set([sub.userId,...(sub.groupMembers || []).map(uidOf)]);

export function studentSubmission(meta, access, request, now) {
  const {uid,room}=access;
  const previous=meta.submissions ?? [];
  requireValue(Array.isArray(previous),'Format pengumpulan lama tidak dikenali.',409);
  const mine=previous.find(s=>idsOf(s).has(uid));
  requireValue((mine?.id ?? null) === (request.previousId ?? null) &&
    (mine?.submittedAt ?? null) === (request.previousTime ?? null),
    'Pengumpulan sudah berubah. Muat ulang sebelum mencoba lagi.',409);
  requireValue(!mine || mine.id || mine.submittedAt,'Pengumpulan lama perlu diperiksa pengurus.',409);
  if (request.action==='withdraw') {
    permit(mine && mine.userId===uid);
    return {rows:previous.filter(s=>s!==mine),result:true};
  }

  const item=request.item;
  requireValue(item && typeof item==='object');
  requireValue(!meta.submissionType || ['individual','group'].includes(meta.submissionType),
    'Periksa jenis tugas bersama pengurus.',409);
  const group=meta.submissionType==='group';
  const roster = new Map((room.members || []).filter(m=>m && (!m.status || m.status==='approved'))
    .map(m=>[uidOf(m),m]));
  requireValue(Array.isArray(item.groupMembers || []) && (item.groupMembers || []).length<=200);
  const ids = new Set([uid,...(item.groupMembers || []).map(uidOf)]);
  requireValue(group ? ids.size>=2 : ids.size===1,'Periksa anggota kelompok.');
  const people=[...ids].map(id=>{
    const member=roster.get(id);
    permit(typeof id==='string' && (member || id===room.owner_id));
    return {userId:id,userName:member?.name || member?.userName || 'Mahasiswa',};
  });
  for (const other of previous) {
    if (other===mine) continue;
    requireValue(![...idsOf(other)].some(id=>ids.has(id)), 'Ada anggota yang sudah mengumpulkan tugas.',409);
  }
  if (mine) {
    const oldIds=idsOf(mine);
    permit(mine.userId===uid && oldIds.size===ids.size && [...oldIds].every(id=>ids.has(id)));
  }

  const files=item.files || [];
  requireValue(Array.isArray(files) && files.length<=30 && Boolean(files.length)===(meta.submissionRequired!==false),
    'Periksa jenis pengumpulan tugas.');
  const safeFiles=files.map(f=>{
    requireValue(f && typeof f==='object');
    const url=submissionUrl(text(f.url,4096));
    requireValue(url && url.startsWith('https://'),'Gunakan tautan HTTPS yang valid.');
    return {url,name:text(f.name),size:text(f.size || '',100),isLink:Boolean(f.isLink),
      fileId:!f.isLink && validId(f.fileId) && url.includes('/d/'+f.fileId+'/') ? f.fileId : null};
  });
  const sub={
    id:'sub_'+randomUUID(),userId:uid,userName:people[0].userName,submittedAt:now,
    isGroup:group,groupMembers:group?people:[],groupName:group?text(item.groupName || '',120):null,
    fileName:text(item.fileName || safeFiles[0]?.name || 'Tugas fisik',8000),
    fileUrl:safeFiles[0]?.url || '',fileSize:text(item.fileSize || '',120),files:safeFiles,
    isLink:Boolean(safeFiles[0]?.isLink)
  };
  sub.revisions=revisionHistory(previous,sub);
  return {rows:[...previous.filter(s=>s!==mine),sub],result:sub};
}

const scheduleFields = ['subject','code','lecturer','day','start_time','end_time','room','notes',
  'sks','is_temporary','temporary_date','temporary_type','temporary_reason'];
const taskFields = ['title','subject','due_date','due_time','attachments'];
const metaFields = ['text','instructions','lecturer','submissionRequired','submissionType','attachments'];

function contentUpdate(table,item,old,access,action) {
  const {role,owner}=access;
  requireValue(item && typeof item==='object' && !Array.isArray(item));
  if (table==='schedules') {
    permit(canManageSchedule(role,owner));
    requireValue(text(item.subject) && item.start_time < item.end_time,'Periksa mata kuliah dan jam.');
    return fields(item,scheduleFields);
  }
  if (table==='tasks') {
    permit(canManageTasks(role,owner));
    const meta=metadata(old?.description);
    const patch=metadata(item.description);
    const next={...meta,...fields(patch,metaFields),submissions:meta.submissions ?? []};
    if (!meta.driveTask && patch.driveTask) next.driveTask=patch.driveTask;
    requireValue(text(item.title || old?.title) && Array.isArray(next.submissions));
    requireValue(['individual','group'].includes(next.submissionType || 'individual'));
    requireValue(!next.driveTask || validId(next.driveTask.id));
    if (next.submissions.length) {
      requireValue((meta.submissionType || 'individual')===(next.submissionType || 'individual') &&
        (meta.submissionRequired!==false)===(next.submissionRequired!==false),
        'Jenis pengumpulan sudah digunakan. Buat tugas baru untuk mengganti jenis.',409);
    }
    requireValue(!next.attachments || Array.isArray(next.attachments));
    for (const file of (next.attachments || [])) {
      const url=file.url || file.storageUrl;
      requireValue(!url || submissionUrl(url).startsWith('https://'),'Gunakan lampiran HTTPS.');
    }
    return {...fields(item,taskFields),description:JSON.stringify(next)};
  }
  if (action==='pin') {
    permit(canManageAnnouncements(role,owner) && old?.category==='announcement');
    requireValue(typeof item.pinned==='boolean');
    return {pinned:item.pinned};
  }
  requireValue(!old);
  if (item.category==='announcement') {
    permit(canManageAnnouncements(role,owner));
  } else {
    permit(item.category==='file' && canManageFiles(role,owner));
    const meta=JSON.parse(item.content);
    requireValue(['Material','Other','Assignment','Assignments'].includes(meta.category));
    requireValue(typeof meta.storageUrl==='string' && submissionUrl(meta.storageUrl).startsWith('https://'),'Periksa tautan materi.');
  }
  requireValue(text(item.title));
  return fields(item,['title','subject','category','content','color','pinned','favorite','attachments']);
}

export async function writeClass(access, body) {
  const {classId,semester,action,table,id,item={}}=body;
  const {db,uid}=access;
  const roomRef=db.collection('workspaces').doc(classId);
  const now=new Date().toISOString();
  requireValue(['members','structure','contacts','activate','settings','create','edit','pin','submit','withdraw','review','archive'].includes(action));
  const workspaceAction=['members','structure','contacts','activate','settings'].includes(action);
  if (!workspaceAction) {
    requireValue(['tasks','schedules','notes'].includes(table) && validId(id));
    if (['submit','withdraw','review'].includes(action)) requireValue(table==='tasks');
    if (action==='pin') requireValue(table==='notes');
  }
  return db.runTransaction(async tx=>{
    const room=(await tx.get(roomRef)).data();
    const actor=membership(room,{uid});
    permit(actor);
    const {role,owner}=actor;
    const manager=isClassManager(role,owner);
    if (action==='members') {
      permit(owner || ['komti','vice_komti'].includes(role));
      const members=[...room.members];
      const index=members.findIndex(m=>uidOf(m)===body.memberId);
      requireValue(index>=0,'Anggota tidak ditemukan.',409);
      const member=members[index];
      permit(body.memberId!==uid && body.memberId!==room.owner_id && member.role!=='superadmin');
      if (['approve','deny'].includes(body.decision)) {
        requireValue(member.status==='pending','Permintaan sudah berubah.',409);
        members[index]={...member,status:body.decision==='approve'?'approved':'rejected',role:'student'};
      } else {
        permit(owner || (role==='komti' && member.role!=='komti'));
        if (body.decision==='remove') {
          requireValue(canDeleteAnything(role,owner));
          members[index]={...member,status:'removed'};
        } else {
          requireValue(body.decision==='role' && ['student','division_head','vice_komti','lecturer'].includes(body.newRole));
          requireValue(!member.status || member.status==='approved');
          members[index]={...member,role:body.newRole};
        }
      }
      tx.create(roomRef.collection('memberHistory').doc(),{members:room.members,updatedBy:uid,updatedAt:now});
      tx.update(roomRef,{members});
      return members.filter(m=>!['removed','rejected'].includes(m.status));
    }
    if (action==='contacts' || action==='structure') {
      permit(action==='structure' ? canManageClassStructure(role,owner) : manager);
      const ref=roomRef.collection('meta').doc(action==='contacts' ? 'lecturers' : 'structure');
      const snap=await tx.get(ref);
      const previous=snap.data() || {};
      if (snap.exists) tx.create(ref.collection('history').doc(),previous);
      if (action==='contacts') {
        const contacts=changeContacts(previous.contacts || [],item,Boolean(body.remove));
        tx.set(ref,{contacts},{merge:true});
        return contacts;
      }
      requireValue(typeof item==='object' && !Array.isArray(item));
      const structure={...item,updatedAt:now,updatedBy:{uid,role}};
      tx.set(ref,structure,{merge:true});
      return structure;
    }
    if (action==='activate') {
      permit(owner || role==='komti');
      requireValue(body.expected && body.expected.active===semesterState(room).active,'Muat ulang semester.',409);
      const update=changeSemester(room,{uid},body.expected,body.target);
      tx.create(roomRef.collection('settingsHistory').doc(),{
        description:room.description || '',name:room.name || '',...semesterState(room),uid,now
      });
      tx.update(roomRef,update);
      return update;
    }
    requireValue(semester===semesterState(room).active,'Semester aktif sudah berubah. Muat ulang kelas.',409);
    if (action==='settings') {
      permit(manager);
      const meta=metadata(room.description);
      const changes=fields(item,['classIdentifier','lecturer','academicPeriod','waGroupLink']);
      for (const key of Object.keys(changes)) meta[key]=text(changes[key],1000);
      if (item.komtiPin !== undefined) {
        permit(owner || ['komti','vice_komti'].includes(role));
        meta.komtiPin=text(item.komtiPin,30);
        requireValue(meta.komtiPin.length >= 4);
        changes.komtiPin=meta.komtiPin;
      }
      if (item.uts !== undefined) {
        requireValue(item.uts && typeof item.uts==='object' && !Array.isArray(item.uts));
        if (semester===1) meta.uts=item.uts;
        else meta.semesterExams={...meta.semesterExams,[semester]:item.uts};
      }
      const update={description:JSON.stringify(meta)};
      if (item.name!==undefined) {
        update.name=text(item.name);
        requireValue(update.name);
      }
      tx.create(roomRef.collection('settingsHistory').doc(),{
        description:room.description || '',name:room.name || '',...semesterState(room),uid,now
      });
      tx.update(roomRef,update);
      return {...changes,...(update.name ? {name:update.name} : {}),
        ...(item.uts ? {uts:item.uts,semesterExams:meta.semesterExams || {}} : {})};
    }

    const ref=db.collection(table).doc(id);
    const snap=await tx.get(ref);
    const old=snap.data();
    if (action!=='create' && !snap.exists) permit(false);
    function checkRow(row) {
      permit(row && row.workspace_id===classId && inSemester(row,semester) && !row.archivedAt);
      if (table==='notes') permit(['file','announcement'].includes(row.category));
    }
    function save(target,before,patch) {
      // Firestore retries this entire transaction on conflicting edits.
      const version=target.collection('history').doc();
      tx.create(version,before);
      tx.update(target,{...patch,updated_at:now});
    }
    if (action==='create') {
      requireValue(!snap.exists,'Dokumen sudah ada.',409);
      const row=contentUpdate(table,item,null,actor,action);
      if (table==='tasks') {
        const meta=metadata(row.description);
        if (!meta.driveTask) meta.driveTask={id,title:row.title,course:row.subject || ''};
        row.description=JSON.stringify(meta);
      }
      if (table==='tasks') Object.assign(row,{status:'pending',priority:'medium',completed:false});
      tx.create(ref,{...row,id,workspace_id:classId,semester,created_at:now,updated_at:now});
      return {id};
    }
    checkRow(old);
    if (action==='archive') {
      permit(canDeleteAnything(role,owner));
      save(ref,old,{archivedAt:now,archivedBy:uid});
      return {id};
    }
    if (action==='edit' || action==='pin') {
      const patch=contentUpdate(table,item,old,actor,action);
      if (table==='tasks' && !metadata(old.description).driveTask) {
        patch.description=JSON.stringify({...metadata(patch.description),driveTask:{
          id,title:old.title,course:old.subject || ''
        }});
      }
      save(ref,old,patch);
      return table==='tasks' ? {...old,...patch,id} : {id};
    }
    const meta=metadata(old.description);
    requireValue(Array.isArray(meta.submissions ?? []),'Riwayat tugas perlu diperiksa.',409);
    function logSubmission(subject,title,details) {
      const member=room.members?.find(m=>uidOf(m)===uid);
      const log=db.collection('notes').doc();
      tx.create(log,{workspace_id:classId,semester,category:'activity_log',subject,
        title,updated_at:now,content:JSON.stringify({
          actorName:member?.name || member?.userName || 'Anggota kelas',
          actorRole:role,actorId:uid,targetName:old.title,details
        })});
    }
    if (action==='review') {
      permit(canAccessSubmissionsManager(role,owner));
      const change=body.change;
      requireValue(change && Array.isArray(change.entries) && change.entries.length<=200);
      requireValue(change.entries.every(entry=>entry && typeof entry.fileName==='string' &&
        !entry.fileUrl && !entry.files?.length && !entry.revisions && !entry.attachments));
      const reviewFields = ['fileName','isGroup','groupName','groupMembers'];
      const manualFields = [...reviewFields,'id','userId','userName','studentId','userEmail','submittedAt',
        'files','fileUrl','fileSize','isManualKomti'];
      const allowed = change.original ? reviewFields : manualFields;
      requireValue(change.entries.every(e=>Object.keys(e).every(key=>allowed.includes(key))));
      if (!change.original) {
        requireValue(change.entries.every(e=>validId(e.id) && e.isManualKomti===true && e.files?.length===0));
      }
      if (change.remove) permit(canDeleteAnything(role,owner) && change.original);
      const moving=change.targetId && change.targetId!==id;
      const targets=[{ref,old,meta}];
      if (moving) {
        requireValue(validId(change.targetId));
        const target=db.collection('tasks').doc(change.targetId);
        const row=(await tx.get(target)).data();
        checkRow(row);
        const destinationMeta=metadata(row.description);
        requireValue(Array.isArray(destinationMeta.submissions ?? []),'Format tugas tujuan tidak dikenal.',409);
        targets.push({ref:target,old:row,meta:destinationMeta});
      }
      if (change.original && !change.remove) {
        const details=change.entries[0];
        requireValue(details && !details.userId && !details.id && !details.submittedAt);
      }
      const revised=reviseSubmissions(meta.submissions || [],moving ? targets[1].meta.submissions || [] : null,change,now);
      logSubmission('task_review','Pengumpulan diperbarui',text(change.summary || '',5000));
      return targets.map((t,i)=>{
        const submissions=i===0 ? revised.source : revised.destination;
        save(t.ref,t.old,{description:JSON.stringify({...t.meta,submissions})});
        return {id:t.ref.id,submissions};
      });
    }
    permit(action==='submit' || action==='withdraw');
    const {rows,result}=studentSubmission(meta,actor,body,now);
    save(ref,old,{description:JSON.stringify({...meta,submissions:rows})});
    if (action==='withdraw') {
      logSubmission('task_unsubmit','Pengumpulan dibatalkan',old.title);
    } else {
      const title=result.isGroup ? 'Tugas kelompok dikumpulkan' : 'Tugas dikumpulkan';
      logSubmission('task_submit',title,[old.title,result.groupName,result.fileName].filter(Boolean).join(' · '));
    }
    return result;
  });
}
