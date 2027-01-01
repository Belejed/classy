import test from 'node:test';
import assert from 'node:assert/strict';
import {drivePath, taskDestination} from '../src/utils/driveFolders.js';

const workspace = {id:'class_xwa91itgg', semester:2};
const task = {id:'task_a', title:'Laporan', course:'Basis Data'};

test('Drive separates semester, class and tasks with equal titles', () => {
  const path = (ws, item) => drivePath(taskDestination(ws,item));
  const first = path(workspace,task);
  assert.deepEqual(first,['Semester 2','Basis Data','Tugas','Laporan · task_a']);
  assert.notDeepEqual(first,path({...workspace,semester:1},task));
  assert.notDeepEqual(first,path({...workspace,id:'class_other'},task));
  assert.notDeepEqual(first,path(workspace,{...task,id:'task_b'}));
  assert.deepEqual(first,path(workspace,{...task,title:'Judul baru',course:'Lainnya',driveTask:task}));
});

test('materials and announcements have independent destinations', () => {
  const scope = {classId:workspace.id,semester:2};
  assert.deepEqual(drivePath({...scope,course:'Basis Data',folder:'Pertemuan 1'}),
    ['Semester 2','Basis Data','Materi','Pertemuan 1']);
  assert.deepEqual(drivePath({...scope,announcement:true}),['Semester 2','Lampiran Pengumuman']);
  assert.throws(()=>drivePath({...scope,semester:0}));
  assert.throws(()=>drivePath({...scope,course:'..'}));
  assert.throws(()=>drivePath({semester:2}));
});
