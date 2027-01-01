import test from 'node:test';
import assert from 'node:assert/strict';
import {semesterState,changeSemester,inSemester,semesterUts} from '../src/utils/semesters.js';
const workspace={members:[{userId:'a',role:'komti'},{userId:'b',role:'vice_komti'}]};
const initial={count:1,active:1};
const user={uid:'a'};

test('legacy class and all untagged rows belong to semester one only',()=>{
  assert.deepEqual(semesterState(workspace),initial);
  const rows=[{id:'old'},{id:'first',semester:1},{id:'new',semester:2}];
  assert.deepEqual(rows.filter(r=>inSemester(r,1)).map(r=>r.id),['old','first']);
  assert.deepEqual(rows.filter(r=>inSemester(r,2)).map(r=>r.id),['new']);
});

test('Komti creates sequential semesters and can reactivate an earlier one without losing later terms',()=>{
  const second={...workspace,...changeSemester(workspace,user,initial,2)};
  assert.deepEqual(semesterState(second),{count:2,active:2});
  const third={...second,...changeSemester(second,user,semesterState(second),3)};
  assert.deepEqual(changeSemester(third,user,semesterState(third),1),{semesterCount:3,activeSemester:1});
  assert.throws(()=>changeSemester(second,user,initial,2));
  for (const n of [0,3,1.5,'2']) assert.throws(()=>changeSemester(workspace,user,initial,n));
});

test('rejects non-Komti and pending members',()=>{
  for (const uid of ['b','unknown']) assert.throws(()=>changeSemester(workspace,{uid},initial,2));
  assert.throws(()=>changeSemester({members:[{role:'komti',status:'pending',userId:'a'}]},user,initial,2));
});

test('owner, normalized Komti and verified platform admin can activate term two',async()=>{
  const {SUPERADMIN_EMAILS}=await import('../src/utils/adminEmails.js');
  const room={owner_id:'owner',members:[{userId:'owner',role:'lecturer'},{userId:'co',role:' Coordinator '}]};
  for(const actor of [{uid:'owner'},{uid:'co'},{uid:'admin',email:SUPERADMIN_EMAILS[0],emailVerified:true}]) {
    assert.deepEqual(changeSemester(room,actor,initial,2),{semesterCount:2,activeSemester:2});
  }
  assert.throws(()=>changeSemester(room,{uid:'fake',email:SUPERADMIN_EMAILS[0],emailVerified:false,userRole:'superadmin'},initial,2));
  assert.throws(()=>changeSemester(room,{},initial,2));
});

test('legacy numeric strings stay isolated in their own semester',()=>{
  assert.deepEqual(semesterState({semesterCount:'2',activeSemester:'2'}),{count:2,active:2});
  assert.equal(inSemester({semester:'2'},2),true);
  assert.equal(inSemester({semester:'2'},1),false);
  assert.throws(()=>semesterState({semesterCount:'2a'}));
});

test('UTS visibility follows the viewed semester and never inherits another semester’s settings',()=>{
  const room={uts:{enabled:true},semesterExams:{2:{enabled:false}}};
  assert.equal(semesterUts(room,1).enabled,true);
  assert.equal(semesterUts(room,2).enabled,false);
  assert.equal(semesterUts(room,3).enabled,false);
  assert.equal(semesterUts(room,undefined).enabled,false);
});
