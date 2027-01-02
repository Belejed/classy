import test from 'node:test';
import assert from 'node:assert/strict';
import {writeClass,studentSubmission} from '../server/classWrites.js';
import read from '../api/class-data.js';

const room={owner_id:'o',members:[{userId:'u',name:'Satu'},{userId:'v',name:'Dua'},
  {userId:'w',status:'pending'},{userId:'k',role:'komti'}],activeSemester:2,semesterCount:2};
const now='2027-01-01T03:00:00.000Z';
const item={userId:'spoof',userName:'fake',files:[{url:'https://example.org/demo',name:'tugas.pdf',isLink:true}]};
const access={uid:'u',room};
const body={action:'submit',table:'tasks',classId:'class_a',semester:2,id:'t',item};
const task={workspace_id:'class_a',semester:2,title:'Analisis',description:JSON.stringify({
  text:'Panduan',custom:'keep',submissions:[{userId:'v',id:'old',fileUrl:'https://example.org/old'}]})};

function fixture() {
  const memory=new Map([['workspaces/class_a',structuredClone(room)],['tasks/t',structuredClone(task)]]);
  let version=0;
  function collection(path) {
    return {doc(id='ver'+ ++version) {
      const key=path+'/'+id;
      return {key,id,collection:name=>collection(key+'/'+name)};
    }};
  }
  // Simulate optimistic concurrency and transaction retry on conflicting snapshots.
  let commits=0;
  const db={collection,runTransaction:async fn=>{
    const initial=commits;
    const pending=new Map();
    const result=await fn({
      get:async ref=>({exists:memory.has(ref.key),data:()=>structuredClone(memory.get(ref.key))}),
      update:(ref,patch)=>pending.set(ref.key,{...memory.get(ref.key),...patch}),
      create:(ref,data)=>{assert.ok(!memory.has(ref.key));pending.set(ref.key,data);}
    });
    if (initial!==commits) return db.runTransaction(fn);
    commits++;
    for(const [key,row] of pending) memory.set(key,row);
    return result;
  }};
  return {memory,db};
}

test('submitting under verified UID preserves other files, revisions and complete snapshots',async()=>{
  const {db,memory}=fixture();
  const first=await writeClass({...access,db},body);
  assert.equal(first.userId,'u');
  assert.equal(first.userName,'Satu');
  assert.equal(first.fileUrl,item.files[0].url);
  await assert.rejects(writeClass({...access,db},body),{status:409});
  const version={previousId:first.id,previousTime:first.submittedAt};
  const second=await writeClass({...access,db},{...body,...version});
  assert.equal(second.revisions.length,1);
  const latest=()=>JSON.parse(memory.get('tasks/t').description);
  assert.equal(latest().custom,'keep');
  assert.deepEqual(latest().submissions[0],JSON.parse(task.description).submissions[0]);
  await writeClass({...access,db},{...body,action:'withdraw',previousId:second.id,previousTime:second.submittedAt});
  assert.equal(latest().submissions.length,1);
  const history=[...memory.entries()].filter(([key])=>key.includes('/history/'));
  const logs=[...memory.entries()].filter(([key])=>key.startsWith('notes/')).map(([,row])=>row);
  assert.deepEqual(logs.map(row=>row.subject),['task_submit','task_submit','task_unsubmit']);
  assert.ok(logs.every(row=>JSON.parse(row.content).actorId==='u'));
  assert.equal(history.length,3);
  assert.deepEqual(history[0][1],task);
  assert.equal(JSON.parse(history[2][1].description).submissions[1].fileUrl,first.fileUrl);
});

test('invalid role, stale semester, forged member and cross-class IDs stop before writing',async()=>{
  const {db,memory}=fixture();
  for (const req of [{...body,action:'archive'}, {...body,action:'edit',item:{title:'fake'}},
    {...body,semester:1},{...body,id:'missing'}, {...body,action:'withdraw'},
    {...body,action:'review'}, {...body,action:'settings'}, {...body,action:'activate',target:3},
    {...body,item:{files:[{url:'javascript:alert(0)',name:'file'}]}}]) {
    await assert.rejects(writeClass({...access,db},req));
  }
  assert.equal(memory.size,2);
  memory.get('tasks/t').workspace_id='elsewhere';
  await assert.rejects(writeClass({...access,db},body),{status:403});
  assert.equal(memory.size,2);
});

test('group membership and conflict checks use the current roster and all existing submissions',()=>{
  const submit=(id,submissions)=>studentSubmission({submissionType:'group',submissions},access,
    {...body,item:{...item,groupMembers:[{userId:id}] }},now);
  assert.throws(()=>submit('w',[]),{status:403});
  assert.throws(()=>submit('v',[{userId:'v'}]),{status:409});
  const group=submit('v',[]).result;
  assert.deepEqual(group.groupMembers.map(m=>m.userId),['u','v']);
  assert.throws(()=>studentSubmission({submissionType:'group',submissions:[group]},{uid:'v',room},
    {...body,action:'withdraw',previousId:group.id,previousTime:now},now),{status:403});
});

test('manager edits preserve submissions and archive rather than delete',async()=>{
  const {db,memory}=fixture();
  const manager={uid:'k',db};
  const updated=await writeClass(manager,{...body,action:'edit',item:{title:'Baru',
    description:JSON.stringify({submissions:[],text:'Baru'})}});
  assert.equal(JSON.parse(updated.description).submissions.length,1);
  assert.equal(JSON.parse(updated.description).custom,'keep');
  await writeClass(manager,{...body,action:'archive'});
  assert.ok(memory.get('tasks/t').archivedAt);
  assert.equal(memory.get('tasks/t').description,updated.description);
  await assert.rejects(writeClass(manager,body),{status:403});
});

test('class API denies unauthenticated write before opening a database', async()=>{
  const res={setHeader(){},status(status){this.code=status;return this;},json(){}};
  await read({method:'POST',headers:{},body},res);
  assert.equal(res.code,401);
});

test('different students sending together survive a retry, two stale revisions cannot overwrite each other',async()=>{
  const {db,memory}=fixture();
  const added={userId:'third',name:'Tiga'};
  memory.get('workspaces/class_a').members.push(added);
  const [first]=await Promise.all([writeClass({...access,db},body),writeClass({uid:'third',db},body)]);
  const attempt={...body,previousId:first.id,previousTime:first.submittedAt};
  const attempts=await Promise.allSettled([writeClass({...access,db},attempt),writeClass({...access,db},attempt)]);
  assert.equal(attempts.filter(r=>r.status==='fulfilled').length,1);
  assert.equal(attempts.find(r=>r.status==='rejected').reason.status,409);
  const saved=JSON.parse(memory.get('tasks/t').description).submissions;
  assert.deepEqual(saved.map(s=>s.userId).sort(),['third','u','v']);
  assert.equal(saved.find(s=>s.userId==='u').revisions.length,1);
});

test('new assignment accepts physical submissions and ignores data injected by a creator',async()=>{
  const {db,memory}=fixture();
  const create={...body,id:'new_task',action:'create',item:{title:'Kertas',
    description:JSON.stringify({submissionRequired:false,submissions:[{userId:'fake'}]})}};
  await assert.rejects(writeClass({uid:'u',db},create),{status:403});
  await writeClass({uid:'k',db},create);
  const sub=await writeClass({uid:'u',db},{...body,id:create.id,item:{fileName:'Kertas'}});
  assert.equal(sub.files.length,0);
  assert.equal(JSON.parse(memory.get('tasks/new_task').description).submissions.length,1);
});
