import test from 'node:test';
import assert from 'node:assert/strict';
import {directory,filterMembers} from '../src/utils/memberDirectory.js';

const members=[
  {userId:'a',name:'Ayu',role:'coordinator',joinedAt:'2026-01-01'},
  {userId:'b',name:'Budi',role:'kadiv',studentId:'0091',email:'test@example.org',phoneNumber:'08123',joinedAt:'2026-02-01'},
  {userId:'c',name:'Cici',status:'pending'}
];
test('student directory excludes pending and does not search hidden fields',()=>{
  const list=directory(members,null,'a',false);
  assert.equal(list.length,2);
  for (const text of ['0091','example.org','08123']) assert.equal(filterMembers(list,text,'all','name_asc').length,0);
  assert.equal(members[1].email,'test@example.org');
});
test('manager can search student ID, role aliases, recent joins and requests',()=>{
  const list=directory(members,null,'a',true);
  assert.equal(filterMembers(list,'0091','division_head','name_asc')[0].userId,'b');
  assert.equal(filterMembers(list,'','all','newest')[0].userId,'b');
  assert.equal(filterMembers(list,'','pending','name_asc')[0].userId,'c');
});
test('PJ matching respects explicit IDs and avoids ambiguous names',()=>{
  const rows=[...members,{name:'Budi',userId:'d'}];
  for (const [entry,expected] of [[{name:'Budi'},[]],[{memberId:'a',name:'Budi'},['a']],[{leaderName2:'Ayu'},['a']]]) {
    const list=directory(rows,{divisions:[entry]},'a',true);
    assert.deepEqual(filterMembers(list,'','pj','name_asc').map(m=>m.userId),expected);
  }
});
