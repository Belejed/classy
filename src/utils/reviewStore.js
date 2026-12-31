import {doc,collection,runTransaction} from 'firebase/firestore';
import {db} from '../firebase';
import {reviseSubmissions} from './submissionReview';
import {inSemester} from './semesters';
import {canAccessSubmissionsManager,canDeleteAnything} from './permissions';

export async function saveReview(room,user,change) {
  const owner=Boolean(user.uid && room.ownerId===user.uid);
  if (!canAccessSubmissionsManager(room.userRole,owner) || (change.remove && !canDeleteAnything(room.userRole,owner))) {
    throw Error('Tidak memiliki izin.');
  }
  const {taskId,targetId,original,remove}=change;
  const moving=targetId && targetId!==taskId;
  const refs=[taskId,...(moving?[targetId]:[])].map(id=>doc(db,'tasks',id));
  const log=doc(collection(db,'notes'));
  const now=new Date().toISOString();
  return runTransaction(db,async tx=>{
    const docs=await Promise.all(refs.map(ref=>tx.get(ref)));
    const tasks=docs.map(snapshot=>{
      const task=snapshot.data();
      if (!task || task.workspace_id!==room.id || !inSemester(task,room.semester || 1)) throw Error('Tugas tidak tersedia di semester ini.');
      const raw=task.description || '';
      const meta=raw.trim().startsWith('{') ? JSON.parse(raw) : {text:raw};
      return {title:task.title,meta};
    });
    const result=reviseSubmissions(tasks[0].meta.submissions || [],moving?(tasks[1].meta.submissions || []):null,change,now);
    const rows=[result.source,result.destination];
    refs.forEach((ref,i)=>tx.update(ref,{description:JSON.stringify({...tasks[i].meta,submissions:rows[i]}),updated_at:now}));
    const [subject,title]=remove?['task_unsubmit','Catatan pengumpulan dihapus']:moving?['task_submit_move','Pengumpulan dipindahkan']:
      original?['task_submit_cleanup','Pengumpulan diperbarui']:['task_submit_manual','Pengumpulan manual dicatat'];
    const targetName=tasks.at(-1).title;
    const details=[moving?tasks[0].title+' → '+targetName:targetName,change.summary].join(' · ');
    tx.set(log,{id:log.id,workspace_id:room.id,semester:room.semester || 1,category:'activity_log',subject,title,updated_at:now,
      content:JSON.stringify({actorName:user.displayName || user.email,actorRole:room.userRole,targetName,details})});
    return refs.map((ref,i)=>({id:ref.id,submissions:rows[i]}));
  });
}
