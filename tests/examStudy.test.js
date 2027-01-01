import test from 'node:test';
import assert from 'node:assert/strict';
import {studyFiles,materialUrl,retryQuestions,quizProgress,saveQuizProgress} from '../src/utils/examStudy.js';

test('quiz progress stays within the course and semester and expires when questions change', t=>{
  const data = new Map();
  const previous = globalThis.localStorage;
  globalThis.localStorage = {getItem: key=>data.get(key), setItem: (key,value)=>data.set(key,value)};
  t.after(()=>{globalThis.localStorage = previous;});
  const questions = [{id:'a',answer:0}];
  saveQuizProgress('s1','Basis Data',questions,{score:60,best:80});
  saveQuizProgress('s1','Basis Data',questions,{session:{answers:{a:0}}});
  const saved = quizProgress('s1','Basis Data',questions);
  assert.equal(saved.best,80);
  assert.equal(saved.session.answers.a,0);
  assert.deepEqual(quizProgress('s2','Basis Data',questions),{});
  assert.deepEqual(quizProgress('s1','Algoritma',questions),{});
  assert.deepEqual(quizProgress('s1','Basis Data',[{id:'a',answer:1}]),{});
});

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
