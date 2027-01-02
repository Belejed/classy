import {listClassDocuments,shareRead,quotaExceeded} from '../server/classReads.js';
import {invitation} from '../server/invitation.js';
import {writeClass} from '../server/classWrites.js';
import {classDatabase, membership} from '../server/classAccess.js';
import {canManageTasks, canDeleteAnything, isClassManager} from '../src/utils/permissions.js';
import {semesterState, inSemester} from '../src/utils/semesters.js';

export function workspaceView(doc, access) {
  const room = doc.data();
  const meta = typeof room.description==='string' && room.description.trim().startsWith('{') ? JSON.parse(room.description) : {};
  const {uid,role,owner} = access;
  const manager = isClassManager(role,owner);
  const members = (room.members || []).filter(m => m && (!m.status || m.status === 'approved' || (manager && m.status==='pending')))
    .map(m => {
      const userId = m.userId || m.uid || m.id;
      const basic = {userId, name:m.name || m.userName, role:m.role, status:m.status || 'approved'};
      return manager || userId === uid ? {...basic,email:m.email,nim:m.nim,phoneNumber:m.phoneNumber} : basic;
    });
  const term = semesterState(room);
  const description = JSON.stringify({
    classIdentifier:meta.classIdentifier, lecturer:meta.lecturer, academicPeriod:meta.academicPeriod,
    waGroupLink:meta.waGroupLink, uts:meta.uts, semesterExams:meta.semesterExams,
    isBlocked:false, status:'active', ...(manager ? {komtiPin:meta.komtiPin} : {})
  });
  return {analyticsEnabled:Boolean(process.env.CLASSY_ANALYTICS_CREDENTIALS),id:doc.id, name:room.name, owner_id:room.owner_id, created_at:room.created_at,
    invite_code:manager ? room.invite_code : undefined, members, description, activeSemester:term.active, semesterCount:term.count};
}

export function taskView(row, access) {
  if (canManageTasks(access.role,access.owner)) return row;
  let meta;
  try { meta = JSON.parse(row.description); } catch { meta = {text:row.description}; }
  meta ||= {};
  const submissions = (Array.isArray(meta.submissions) ? meta.submissions : []).filter(sub => sub.userId === access.uid ||
    sub.groupMembers?.some(m => (typeof m === 'string' ? m : m?.userId) === access.uid));
  const {id,workspace_id,title,subject,due_date,due_time,created_at,attachments,semester} = row;
  return {id,workspace_id,title,subject,due_date,due_time,created_at,attachments,semester,description:JSON.stringify({
    text:meta.text, instructions:meta.instructions, lecturer:meta.lecturer,
    submissionRequired:meta.submissionRequired, submissionType:meta.submissionType,
    attachments:meta.attachments, driveTask:meta.driveTask, submissions
  })};
}

export default async function handler(req,res) {
  res.setHeader('Cache-Control','private, no-store');
  const fail = status => res.status(status).json({error:status});
  if (req.method !== 'POST') return fail(405);
  const token = req.headers.authorization?.match(/^Bearer (\S+)$/)?.[1];
  if (!token) return fail(401);
  const {table,classId,semester,category} = req.body || {};
  try {
    const {auth,db} = classDatabase();
    const identity = await auth.verifyIdToken(token,true).catch(()=>null);
    if (!identity) return fail(401);
    if (['preview','join','cancelJoin'].includes(req.body.action)) {
      const result=await invitation(db,identity,req.body);
      return res.status(200).json({result});
    }
    if (!req.body.action && table === 'workspaces' && classId === undefined) {
      const rooms = await listClassDocuments(db);
      const rows = [];
      for (const doc of rooms) {
        const access = membership(doc.data(),identity);
        if (access) rows.push(workspaceView(doc,access));
        else if (doc.data().members?.some(m=>m?.userId===identity.uid && m.status==='pending')) {
          rows.push({id:doc.id, name:doc.data().name, members:[{userId:identity.uid,status:'pending',role:'student'}],
            description:JSON.stringify({isBlocked:false})});
        }
      }
      return res.status(200).json({rows});
    }
    if (typeof classId !== 'string' || !/^[a-zA-Z0-9_-]{1,128}$/.test(classId)) return fail(400);
    const roomRef = db.collection('workspaces').doc(classId);
    const doc = await shareRead('room:'+classId,()=>roomRef.get());
    const access = membership(doc.data(),identity);
    if (!access) return fail(403);
    if (['lecturers','structure'].includes(table) && !req.body.action) {
      const info=(await doc.ref.collection('meta').doc(table).get()).data() || {};
      return res.status(200).json({result:table==='lecturers' ? info.contacts || [] : info});
    }
    if (req.body.action) {
      const result = await writeClass({...access,db},req.body);
      return res.status(200).json({result});
    }
    if (table === 'workspaces') return res.status(200).json({rows:[workspaceView(doc,access)]});
    if (!['tasks','schedules','notes'].includes(table)) return fail(403);
    if (table === 'notes' && !['file','announcement','activity_log'].includes(category)) return fail(403);
    if (category === 'activity_log' && !canDeleteAnything(access.role,access.owner)) return fail(403);
    if (table !== 'notes' && category !== undefined) return fail(400);
    if (category !== 'activity_log' && (!Number.isSafeInteger(semester) || semester < 1 ||
      semester > semesterState(doc.data()).count)) return fail(400);
    let query = db.collection(table).where('workspace_id','==',classId);
    if (table === 'notes') query = query.where('category','==',category);
    if (category === 'activity_log') query = query.orderBy('updated_at','desc').limit(150);
    if (semester > 1) query = query.where('semester','in',[semester,String(semester)]);
    // The query is the same for every member. Apply all per-user filters below.
    const key=JSON.stringify([classId,table,category,semester]);
    const snap = await shareRead(key,()=>query.get());
    const rows = snap.docs.map(d=>({...d.data(),id:d.id}))
      .filter(row=>{
        if (category !== 'file' || isClassManager(access.role,access.owner)) return true;
        try {
          const meta = JSON.parse(row.content);
          return meta.category === 'Material' || meta.category === 'Other';
        } catch { return false; }
      })
      .filter(row=>!row.archivedAt)
      .filter(row=>category === 'activity_log' || inSemester(row,semester))
      .map(row=>table === 'tasks' ? taskView(row,access) : row);
    return res.status(200).json({rows});
  } catch (error) {
    if ([400,403,409].includes(error.status)) return res.status(error.status).json({error:error.message});
    if (error.code===7) return res.status(503).json({error:'Izin server Firestore belum tersedia.'});
    if (quotaExceeded(error)) {
      res.setHeader('Retry-After','300');
      return res.status(503).json({code:'firestore-quota', error:'Kuota Firestore sedang penuh. Akses kelas tertunda. Coba lagi setelah kuota tersedia.'});
    }
    return fail(503);
  }
}
