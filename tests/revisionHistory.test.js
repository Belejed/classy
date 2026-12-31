import test from 'node:test';
import assert from 'node:assert/strict';
import { revisionHistory } from '../src/utils/taskStatus.js';

const old = {userId:'a', groupMembers:[{userId:'b'}], fileName:'A.pdf', submittedAt:'2026-01-01',fileUrl:'private'};
test('same members can change submitter, retaining metadata only', () => {
  assert.deepEqual(revisionHistory([old],{userId:'b',groupMembers:['a']}), [{fileName:'A.pdf',submittedAt:'2026-01-01'}]);
});
test('changed groups and first submissions have no revision history', () => {
  assert.deepEqual(revisionHistory([old],{userId:'a',groupMembers:['c']}), []);
  assert.deepEqual(revisionHistory([old],{userId:'a'}), []);
  assert.deepEqual(revisionHistory([],old), []);
});
test('retain the most recent 20 revisions', () => {
  const prior = {userId:'a',fileName:'latest.pdf',revisions:Array.from({length:20},(_,i)=>({fileName:String(i)}))};
  const history = revisionHistory([prior],prior);
  assert.equal(history.length,20);
  assert.equal(history[0].fileName,'latest.pdf');
  assert.equal(history.at(-1).fileName,'18');
});
