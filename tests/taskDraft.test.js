import test from 'node:test';
import assert from 'node:assert/strict';
import {taskDraft,missingDraftFields} from '../src/utils/taskDraft.js';
import {composeDraft,draftBudget,mayDraftTask} from '../server/taskDraft.js';
import handler,{reserve} from '../api/ai-task-draft.js';

const courses=['Basis Data','Logika Informatika','Statistika'];
const examples=[
  ['Teman-teman, buat kelompok isi 4 orang. Analisis jurnal tentang sistem informasi, kumpulkan PDF Jumat depan lewat Drive.',
    {submissionType:'group',submissionRequired:true,course:'',dueDate:'',instructions:'4 orang per kelompok · PDF · Kumpulkan lewat Google Drive'}],
  ['Tugas: Analisis indeks\nBasis Data, individu. Kumpulkan 15 Januari 2027 pukul 09.30 WIB dalam bentuk PDF.',
    {title:'Analisis indeks',course:'Basis Data',submissionType:'individual',dueDate:'2027-01-15',dueTime:'09:30'}],
  ['Buat laporan kelompok di kertas. Deadline 03/02/2027 jam 8:00.',{submissionRequired:false,dueDate:'2027-02-03',dueTime:'08:00'}],
  ['Kumpulkan besok pukul 10.00',{dueDate:'',dueTime:'10:00'}],
  ['Tugas: Aljabar\nTenggat 31 Februari 2027',{dueDate:''}],
  ['Deadline Jumat 1 Februari 2027',{dueDate:''}],
  ['Deadline 2027-12-29 pukul 26.50',{dueTime:''}],
  ['Statistika dan Basis Data. Individu atau kelompok, bebas.',{course:'',submissionType:''}],
  ['Kerjakan mandiri, boleh dicetak atau upload PDF di Drive.',{submissionType:'individual',submissionRequired:null}],
  ['Buat tim 3–5 orang. Presentasi pekan depan.',{submissionType:'group',instructions:'',dueDate:''}],
  ['Tolong jangan upload PDF, kumpulkan kertas saja.',{submissionRequired:null}],
  ['Deadline 12/01/2027 atau 13/01/2027 pukul 09:00 atau 10:00',{dueDate:'',dueTime:''}],
  ['Buat rangkuman. Deadline 2027-02-28 jam 8 malam.',{dueDate:'2027-02-28',dueTime:''}],
  ['Baca artikel 10 April 2026. Kumpulkan minggu depan.',{dueDate:''}],
  ['Kelompok 3 orang, unggah PPTX dan PDF.',{instructions:'3 orang per kelompok · PPTX / PDF'}],
  ['Kumpulkan 1 Mei 2028 00:00',{dueDate:'2028-05-01',dueTime:'00:00'}],
];
for (const [i,[input,expected]] of examples.entries()) test('pesan dosen '+(i+1),()=>{
  const result=taskDraft(input,courses);
  for (const [key,value] of Object.entries(expected)) assert.equal(result[key],value,key);
});

test('only editable prose is taken from the model, with no links or notification fields',()=>{
  const draft=taskDraft('Tugas individu',courses,{title:'Judul rapi',course:'Statistika',dueDate:'2030-01-01',
    description:'https://example.org',sendEmailNotification:true,submissionType:'group'});
  assert.equal(draft.title,'Judul rapi');
  assert.equal(draft.description,'Tugas individu');
  assert.equal(draft.submissionType,'individual');
  assert.equal(draft.sendEmailNotification,undefined);
  assert.deepEqual(missingDraftFields(draft),['mata kuliah','tanggal','jam','cara pengumpulan']);
  assert.deepEqual(missingDraftFields({...draft,submissionRequired:false}),['mata kuliah','tanggal','jam']);
});

test('provider requires consent, verified staff identity and both monthly limits',async()=>{
  const user={uid:'demo'};
  const room={members:[{userId:'demo',role:'komti',status:'approved'}]};
  assert.ok(mayDraftTask(room,user));
  assert.ok(!mayDraftTask({...room,isBlocked:true},user));
  assert.ok(!mayDraftTask({...room,members:[{userId:'demo',role:'komti',status:'pending'}]},user));
  assert.ok(!mayDraftTask(room,{uid:'other',role:'komti'}));
  const settings={enabled:true,provider:'openai',permissions:{tasks:true},monthly_requests:2,monthly_idr:200};
  const usage={requests:1,cost_idr:100};
  assert.equal(draftBudget(settings,usage,100),200);
  assert.equal(draftBudget(settings,usage,101),429);
  assert.equal(draftBudget(settings,{...usage,requests:2},1),429);
  assert.equal(draftBudget({...settings,permissions:{}},usage,1),403);
  assert.equal(draftBudget({...settings,enabled:false},usage,1),403);
  assert.equal(draftBudget(settings,usage,0),503);
  const res={setHeader(){},status(code){this.code=code;return this},json(){}};
  await handler({method:'POST',headers:{}},res);
  assert.equal(res.code,401);
  await handler({method:'POST',headers:{authorization:'Bearer demo','content-type':'application/json'},body:{approved:false}},res);
  assert.equal(res.code,400);
});

test('model receives only the message, returns only editable fields and fails closed',async()=>{
  const output={title:'Analisis',description:'Analisis satu jurnal.'};
  const draft=await composeDraft('pesan','mock',async(url,options)=>{
    assert.equal(new URL(url).hostname,'api.openai.com');
    const payload=JSON.parse(options.body);
    assert.equal(payload.store,false);
    assert.equal(payload.messages[1].content,'pesan');
    return Response.json({choices:[{finish_reason:'stop',message:{content:JSON.stringify({...output,action:'publish'})}}]});
  });
  assert.deepEqual(draft,output);
  await assert.rejects(composeDraft('pesan','mock',async()=>new Response('',{status:503})));
});

test('server reserves one request and one audit event, including historical spend',async()=>{
  const {features}=await import('../src/utils/aiOffice.js');
  const settings={enabled:true,provider:'openai',permissions:Object.fromEntries(Object.keys(features).map(k=>[k,k==='tasks'])),
    monthly_requests:2,monthly_idr:200,approval_required:true,revision:1};
  const logs=[];
  let counter;
  const tx={
    get:async ref=>{
      if(ref==='settings') return {exists:true,data:()=>settings};
      if(ref==='counter') return {exists:Boolean(counter),data:()=>counter};
      if(ref==='history') return {size:1,docs:[{data:()=>({cost_idr:120})}]};
      assert.fail('unexpected read');
    },
    set:(key,data)=>{assert.equal(key,'counter');counter=data},
    create:(key,data)=>{assert.equal(key,'event');logs.push(data)}
  };
  const db={doc:()=>'settings',runTransaction:fn=>fn(tx),collection:name=>({
    doc:()=>name.endsWith('usage')?'counter':'event',where:()=>({select:()=>'history'})
  })};
  assert.equal(await reserve(db,'member',81),429);
  assert.equal(logs.length,0);
  assert.equal(await reserve(db,'member',80),200);
  assert.equal(await reserve(db,'member',80),429);
  assert.equal(logs.length,1);
  assert.equal(logs[0].feature,'tasks');
  assert.equal(logs[0].cost_idr,80);
  assert.deepEqual(counter,{requests:2,cost_idr:200});
});
