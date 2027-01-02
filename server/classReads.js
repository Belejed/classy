import {FieldPath} from 'firebase-admin/firestore';

// Share only concurrent Firestore reads. Membership checks and response filtering
// run separately for every authenticated request, including after a failed read.
const pending = new Map();

export function shareRead(key, load) {
  if (!pending.has(key)) {
    const request=Promise.resolve().then(load).finally(()=>pending.delete(key));
    pending.set(key,request);
  }
  return pending.get(key);
}

export function listClassDocuments(db) {
  return shareRead('lobby',async()=>{
    const byId=db.collection('workspaces').orderBy(FieldPath.documentId());
    // All keys beginning with personal_ sort before the next ASCII prefix.
    const nextPrefix='personal\u0060'; // Backtick follows underscore.
    const [before,after]=await Promise.all([
      byId.endBefore('personal_').get(),
      byId.startAt(nextPrefix).get()
    ]);
    return [...before.docs,...after.docs];
  });
}

export function quotaExceeded(error) {
  return error?.code===8 || error?.code==='RESOURCE_EXHAUSTED' ||
    error?.code==='resource-exhausted' || error?.status===429;
}
