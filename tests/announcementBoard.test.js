import test from 'node:test';
import assert from 'node:assert/strict';
import { announcementRows } from '../src/utils/announcementBoard.js';

const items = [
  {id:1,title:'Kelas',type:'schedule',message:'Lab 1',author:'Nadia',createdAt:'2026-01-01'},
  {id:2,title:'Ujian',type:'important',pinned:true,createdAt:'2025-12-15'},
  {id:3,title:'Libur',type:'general',createdAt:'2026-01-05'}
];
test('pins come first, remaining items newest first, without changing the source',()=>{
  assert.deepEqual(announcementRows(items,new Set(),'','',false).map(a=>a.id),[2,3,1]);
  assert.equal(items[0].id,1);
});
test('filters combine with case insensitive author and message search',()=>{
  const filter=(term,category)=>announcementRows(items,new Set([2]),term,category,true).map(a=>a.id);
  assert.deepEqual(filter('  LAB ','schedule'),[1]);
  assert.deepEqual(filter('NADIA',''),[1]);
  assert.deepEqual(filter('ujian',''),[]);
  assert.deepEqual(filter('kelas','general'),[]);
});
