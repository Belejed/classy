import test from 'node:test';
import assert from 'node:assert/strict';
import { classResource } from '../src/utils/classResource.js';
import { classFiles } from '../src/utils/classFiles.js';

test('only request materials and logs on the pages that display them', () => {
  for (const path of ['/lobby','/class/a/dashboard','/class/a/member-tasks','/class/a/forum']) {
    assert.equal(classResource(path), null);
  }
  assert.equal(classResource('/class/a/files'), 'files');
  assert.equal(classResource('/class/a/uts'), null);
  assert.equal(classResource('/class/a/uts',true), 'files');
  assert.equal(classResource('/class/a/submissions/'), null);
  assert.equal(classResource('/class/a/logs'), 'logs');
});

test('reuse task attachments and submissions without duplicating material or mutating inputs', () => {
  const materials = Object.freeze([{id:'m', name:'a.pdf', uploadedBy:'Ana', createdAt:'2026-01-01'}]);
  const tasks = [{id:'t', createdAt:'2026-01-02', attachments:[{name:'guide.pdf', url:'/guide'}],
    submissions:[{id:'s', userName:'Ana', submittedAt:'2026-01-03',
      files:[{name:'b.pdf', url:'/b'}, {name:'c.pdf', url:'/c'}, {name:'a.pdf', url:'/a'}]},
      {id:'paper', fileUrl:''}]}];
  assert.deepEqual(classFiles(materials, tasks).map(f=>f.id), ['sub_s','sub_s_1','task_att_t_0','m']);
});
