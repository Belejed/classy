import test from 'node:test';
import assert from 'node:assert/strict';
import {contactPhone,changeContacts,mergeLecturers} from '../src/utils/lecturerContacts.js';
const row={id:'one',lecturer:'Dr. Fitri',course:'Analisis Data',phone:'0812 3456 7890'};
test('normalizes Indonesian WhatsApp numbers',()=>{
  assert.equal(contactPhone(row.phone),'6281234567890');
  assert.equal(contactPhone('+62 812-3456-7890'),'6281234567890');
  assert.equal(contactPhone('1234'),'');
});
test('standalone contacts can be updated without duplicates or stale writes',()=>{
  const first=changeContacts([],{...row,course:''});
  assert.equal(mergeLecturers([],first)[0].day,'');
  assert.throws(()=>changeContacts(first,{...row,course:'',id:'two'}));
  const next=changeContacts(first,{...first[0],course:'Aljabar'});
  assert.throws(()=>changeContacts(next,first[0],true));
  assert.equal(next[0].course,'Aljabar');
});
test('contact applies to all matching meetings and removal restores original phone',()=>{
  const meetings=['Senin','Rabu'].map(day=>({...row,day,phone:'original'}));
  const manual=changeContacts([],{...row,course:'analisis  data'});
  assert.deepEqual(mergeLecturers(meetings,manual).map(r=>r.phone),[row.phone,row.phone]);
  assert.deepEqual(mergeLecturers(meetings,changeContacts(manual,manual[0],true)),meetings);
  assert.equal(meetings[0].phone,'original');
});
