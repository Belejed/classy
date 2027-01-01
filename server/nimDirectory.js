import {semesterState} from '../src/utils/semesters.js';
import {normalizeNim} from '../src/utils/nim.js';

const project='https://klnemjadmcuetdpulzkf.supabase.co';

// Keep service credentials on the server and pin the destination to Classy's project.
async function rpc(method,body,env,request) {
  const url=env.CLASSY_SUPABASE_URL || project;
  const key=env.CLASSY_SUPABASE_SECRET_KEY;
  if ((url!==project && url!==project+'/') || !key?.startsWith('sb_secret_'))
    throw Error('directory-missing');
  const response=await request(new URL('/rest/v1/rpc/'+method,project),{
    method:'POST',redirect:'error',signal:AbortSignal.timeout(8000),
    headers:{apikey:key,'Content-Type':'application/json'},
    body:JSON.stringify(body)
  });
  if (!response.ok) throw Error('directory-read');
  return response.json();
}

export function projectRooms(rooms) {
  if (!rooms.length) throw Error('directory-empty');
  return rooms.map(room=>{
    const {count,active}=semesterState(room);
    const members=[];
    const seen=new Set();
    for (const m of room.members) {
      if (!m || (m.status && m.status!=='approved')) continue;
      const uid=m.userId || m.uid;
      if (typeof uid!=='string' || !uid.trim()) continue;
      if (seen.has(uid)) throw Error('directory-duplicate');
      seen.add(uid);
      members.push({firebase_uid:uid,nim:normalizeNim(m.studentId || m.nim) || null,role:m.role || 'student'});
    }
    return {id:room.id,name:room.name || '',owner_uid:room.owner_id || '',
      semester_count:count,active_semester:active,members};
  });
}

export async function supabaseNimUid(nim,env=process.env,request=fetch) {
  const row=await rpc('classy_v2_find_nim',{p_nim:nim},env,request);
  if (row?.fresh===false) return undefined;
  if (row?.fresh!==true) throw Error('directory-read');
  if (row.uid===null) return null;
  if (typeof row.uid!=='string' || !row.uid.trim() || row.uid.length>128) throw Error('directory-read');
  return row.uid;
}

export function hybridDirectory(load,env=process.env,request=fetch) {
  let pending;
  return async (app,nim)=>{
    try {
      const uid=await supabaseNimUid(nim,env,request);
      if (uid!==undefined) return uid;
    } catch {
      // Unavailable replica: use the existing Firebase path and skip publication.
      return (await load(app)).get(nim);
    }
    if (!pending) {
      pending=(async()=>{
        const index=await load(app);
        const snapshot=index.snapshot;
        if (!snapshot) return index;
        try {
          const saved=await rpc('classy_v2_publish_directory',{
            p_snapshot:snapshot.at,p_rooms:projectRooms(snapshot.rooms)
          },env,request);
          if (saved===false) return null; // Another instance published a newer snapshot.
          if (saved!==true) throw Error('directory-read');
        } catch {
          console.warn('Classy directory sync unavailable. Using Firebase.');
        }
        return index;
      })().finally(()=>{pending=undefined;});
    }
    const index=await pending;
    if (index) return index.get(nim);
    const latest=await supabaseNimUid(nim,env,request);
    if (latest===undefined) throw Error('directory-read');
    return latest;
  };
}
