import test from 'node:test';
import assert from 'node:assert/strict';
import {approved,mayReadReport,dailyUsage,summarize} from '../src/utils/analytics.js';
import handler from '../api/analytics.js';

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
  const report=summarize([{...second,uid:'a'},{...second,uid:'b'}],[{userId:'a',name:'Arya'}]);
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
