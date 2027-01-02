import test from 'node:test';
import assert from 'node:assert/strict';
import {shareRead,listClassDocuments,quotaExceeded} from '../server/classReads.js';

test('concurrent read fan-out uses a single request and never reuses completed membership data',async()=>{
  let reads=0;
  function load() { return ++reads; }
  const values=await Promise.all([shareRead('room:a',load),shareRead('room:a',load),shareRead('room:b',load)]);
  assert.deepEqual(values,[1,1,2]);
  assert.equal(await shareRead('room:a',load),3);
});

test('quota exhaustion does not poison the next manual retry',async()=>{
  const fail=()=>{throw Object.assign(Error('quota'),{code:8});};
  const errors=await Promise.allSettled([shareRead('lobby',fail),shareRead('lobby',fail)]);
  assert.ok(errors.every(r=>r.status==='rejected' && quotaExceeded(r.reason)));
  assert.equal(quotaExceeded({code:7}),false);
  assert.equal(await shareRead('lobby',()=>42),42);
});

test('lobby queries skip private workspaces and preserve older class identifiers',async()=>{
  const ids=['class_1','legacy','personal','personal_','personal_x','personal_z','project','room_2'];
  const fetchRange=predicate=>({get:async()=>({docs:ids.filter(predicate).map(id=>({id}))})});
  const collection={
    orderBy:()=>({
      endBefore:prefix=>fetchRange(id=>id<prefix),
      startAt:prefix=>fetchRange(id=>id>=prefix)
    })
  };
  const result=await listClassDocuments({collection:()=>collection});
  assert.deepEqual(result.map(d=>d.id),ids.filter(id=>!id.startsWith('personal_')));
});
