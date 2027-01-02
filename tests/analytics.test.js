import test from 'node:test';
import assert from 'node:assert/strict';
import {approved,mayReadReport,dailyUsage,summarize} from '../src/utils/analytics.js';
import handler, {handleAnalytics} from '../api/analytics.js';

test('only class leaders and deputies can read reports',()=>{
  const identity={uid:'a'};
  for(const role of ['komti','vice_komti','coordinator','wakil_komti'])
    assert.equal(mayReadReport({userId:'a',role,status:'approved'},identity),true);
  for(const role of ['superadmin','student','lecturer','division_head','owner',undefined])
    assert.equal(mayReadReport({userId:'a',role},identity),false);
  const members=[{userId:'a',role:'komti'}];
  assert.equal(mayReadReport(approved(members,'b'),identity),false);
  assert.equal(mayReadReport(members[0],{uid:'b'}),false);
  assert.equal(mayReadReport(members[0],{uid:'a',superadmin:true}),false);
  assert.equal(mayReadReport({...members[0],status:'pending'},identity),false);
});
test('API rejects unauthenticated requests before touching Firestore',async()=>{
  const res={setHeader(){},status(code){this.code=code;return this;},json(){}};
  await handler({method:'POST',body:{action:'report',classId:'a',role:'komti'},headers:{}},res);
  assert.equal(res.code,401);
});
test('daily activity limits overlaps and excludes removed members',()=>{
  const first=dailyUsage(null,'tasks',30,100000);
  const second=dailyUsage(first,'files',30,105000);
  assert.equal(second.seconds,35);
  assert.equal(second.visits,1);
  assert.equal(dailyUsage(second,'files',60,1905000).visits,2);
  assert.equal(dailyUsage(null,'invalid',20,100000),null);
  const entry={...second,day:'1970-01-01'};
  const report=summarize([{...entry,uid:'a'},{...entry,uid:'b'}],[{userId:'a',name:'Arya'}],1,entry.last);
  assert.deepEqual(report.features,{tasks:30,files:5});
  assert.equal(report.users.length,1);
});

test('WIB hourly buckets, empty dates and historic totals',()=>{
  const now=Date.parse('2026-12-31T17:01:00Z');
  const a=dailyUsage(null,'tasks',20,now);
  const b=dailyUsage(a,'files',15,now+20000);
  const result=summarize([{...b,uid:'a',day:'2027-01-01'},
    {...a,uid:'b',day:'2027-01-01'},{...a,uid:'c',day:'2027-01-01'},
    {...a,uid:'a',day:'2026-12-31',hours:undefined}],
    [{userId:'a'},{userId:'b'}],3,now);
  assert.deepEqual(result.daily.map(d=>d.seconds),[0,20,55]);
  assert.deepEqual(result.daily[1].hours,{});
  assert.deepEqual(result.daily[2].hours[0],{count:2,seconds:55,features:{tasks:40,files:15}});
  assert.equal(result.users[0].seconds,55);
});


function analyticsFixture(dedicated) {
  const records=new Map();
  const members=[
    {userId:'a',name:'Komti',role:'komti'},
    {uid:'b',name:'Wakil',role:'vice_komti',status:'approved'},
    {id:'c',userName:'Anggota',role:'student'},
    {userId:'d',role:'komti',status:'pending'}
  ];
  const room={members};
  const usage={
    doc:id=>id,
    where(field,operator,value) {
      assert.equal(field,'day');
      assert.equal(operator,'>=');
      return {get:async()=>({docs:[...records.values()].filter(row=>row.day>=value).map(row=>({data:()=>row}))})};
    }
  };
  const storage={
    collection(root) {
      assert.equal(root,dedicated?'classes':'classAnalytics');
      return {doc(id) {
        assert.equal(id,'room');
        return {collection(name){assert.equal(name,'usage');return usage;}};
      }};
    },
    runTransaction:fn=>fn({
      get:async key=>({data:()=>records.get(key)}),
      set:(key,value)=>records.set(key,value)
    })
  };
  const db={
    collection(name) {
      if (name!=='workspaces') return storage.collection(name);
      return {doc:id=>({get:async()=>({data:()=>id==='room'?room:undefined})})};
    },
    runTransaction:storage.runTransaction
  };
  const auth={verifyIdToken:async (uid,checkRevoked)=>{
    assert.equal(checkRevoked,true);
    return {uid};
  }};
  async function send(uid,payload) {
    const req={method:'POST',headers:{authorization:'Bearer '+uid},body:{classId:'room',...payload}};
    const res={setHeader(){},status(code){this.code=code;return this;},json(data){this.data=data;}};
    await handleAnalytics(req,res,()=>({auth,db,usageDb:dedicated?storage:db}));
    return res;
  }
  return {send,room,records};
}

test('disabled analytics and main database stop before membership reads or writes',async()=>{
  const {send,records}=analyticsFixture(false);
  for (const action of ['report','record']) {
    const res=await send('a',{action,screen:'tasks',seconds:10,days:7});
    assert.equal(res.code,503);
  }
  assert.equal(records.size,0);
  const res={setHeader(){},status(code){this.code=code;return this;},json(){}};
  const req={method:'POST',body:{action:'report',classId:'room',days:7},headers:{authorization:'Bearer session'}};
  await handleAnalytics(req,res,()=>null);
  assert.equal(res.code,503);
});

test('record and report using the dedicated database',async()=>{
    const {send,records}=analyticsFixture(true);
    const saved=await send('c',{action:'record',screen:'tasks',seconds:15,uid:'a'});
    assert.equal(saved.code,200);
    const [entry]=records.values();
    assert.equal(entry.uid,'c');
    assert.ok(entry.expiresAt instanceof Date);
    for (const uid of ['a','b']) {
      const report=await send(uid,{action:'report',days:7});
      assert.equal(report.code,200);
      assert.equal(report.data.users[0].name,'Anggota');
      assert.equal(report.data.users[0].seconds,15);
      assert.equal(report.data.daily.at(-1).seconds,15);
      assert.deepEqual(report.data.features,{tasks:15});
    }
  });


test('server checks membership, role and workspace before accessing class activity',async()=>{
  const {send,room,records}=analyticsFixture(true);
  const report={action:'report',role:'komti',days:7};
  for (const uid of ['c','d','stranger']) assert.equal((await send(uid,report)).code,403);
  assert.equal((await send('a',{...report,classId:'other'})).code,403);
  assert.equal((await send('a',{...report,days:90})).code,400);
  assert.equal((await send('c',{action:'record',screen:'tasks',seconds:61})).code,400);
  room.description=JSON.stringify({isBlocked:true});
  assert.equal((await send('a',report)).code,403);
  assert.equal((await send('c',{action:'record',screen:'tasks',seconds:5})).code,403);
  assert.equal(records.size,0);
});
