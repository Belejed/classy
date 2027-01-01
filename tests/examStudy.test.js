import test from 'node:test';
import assert from 'node:assert/strict';
import {studyFiles,materialUrl,retryQuestions} from '../src/utils/examStudy.js';

test('exam library only includes study materials and rejects unsafe links',()=>{
  const rows=studyFiles([{category:'Material',course:' Basis Data '},{category:'Submission'},{category:'Assignments'}]);
  assert.equal(rows.length,1);
  assert.equal(rows[0].course,'Basis Data');
  assert.equal(materialUrl({storageUrl:'javascript:alert(1)'}),'');
  assert.equal(materialUrl({driveFileId:'demo'}),'https://drive.google.com/file/d/demo/view');
});

test('retry only includes questions answered incorrectly, including option zero',()=>{
  const rows=[{id:'a',answer:1},{id:'b',answer:0},{id:'c',answer:1}];
  assert.deepEqual(retryQuestions(rows,{a:0,b:0}),[rows[0]]);
});
