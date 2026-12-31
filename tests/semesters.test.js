import test from 'node:test';
import assert from 'node:assert/strict';
import {semesterState,changeSemester,inSemester} from '../src/utils/semesters.js';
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
