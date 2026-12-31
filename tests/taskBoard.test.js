import test from 'node:test';
import assert from 'node:assert/strict';
import {boardRows,taskSections} from '../src/utils/taskBoard.js';
const sample=[
 {id:1,title:'SQL',course:'Database',dueDate:'2027-01-01',dueTime:'11:00'},
 {id:2,title:'Latihan',course:'Database',dueDate:'2027-01-01',dueTime:'10:00'},
 {id:3,title:'Quiz',course:'Algoritma',dueDate:'2026-12-31',submissions:[{groupMembers:['a'],submittedAt:'2027-01-01T08:00'}]},
 {id:4,title:'Paper',course:'Algoritma',submissions:[{userId:'a',lost:true}]}
];
const rows=boardRows(sample,{uid:'a'},s=>s.lost,new Date(2027,0,1,10,1));
function groups(status,opts={}){
  return taskSections(rows,{query:'',course:'',status,order:'due',...opts}).map(([name,items])=>[name,items.map(r=>r.task.id)]);
}
test('today includes open and overdue work due today',()=>{
  assert.deepEqual(groups('today'),[['Tenggat terdekat',[1]],['Terlewat',[2]]]);
  assert.deepEqual(groups('today',{query:' sql '}),[['Tenggat terdekat',[1]]]);
});
test('missing file stays open and group work is credited',()=>{
  assert.deepEqual(groups('lost'),[['Tanpa tenggat',[4]]]);
  assert.deepEqual(groups('done'),[['Sudah dikumpulkan',[3]]]);
  assert.equal(rows[2].late,true);
  assert.deepEqual(groups('all',{course:'Database',order:'course'}),[['Database',[1,2]]]);
});
