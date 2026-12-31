import test from 'node:test';
import assert from 'node:assert/strict';
import {selectMaterials,countFolders} from '../src/utils/materialLibrary.js';

const files = Object.freeze([
  {name:'Bab 10.pdf',folder:'Teori',course:'Statistika',category:'Material',createdAt:'2026-05-02'},
  {name:'Bab 2.pdf',folder:'Teori',course:'Logika',category:'Assignments',createdAt:'2026-05-01'},
  {name:'Data.csv',course:'Statistika',uploadedBy:'Rani',category:'Material',createdAt:'2026-05-03'}
]);
const filter = opts=>selectMaterials(files,{category:'All',course:'all',...opts});
test('material search covers all folders and respects course and category filters',()=>{
  assert.deepEqual(filter({query:'  RANI  '}),[files[2]]);
  assert.deepEqual(countFolders(filter({course:'statistika'})),[['Materi Kuliah',1],['Teori',1]]);
  assert.deepEqual(filter({category:'Material',folder:'Teori'}),[files[0]]);
  assert.deepEqual(filter({query:'Teori',course:'Logika'}),[files[1]]);
});
test('sort by most recent or numeric chapter without changing inputs',()=>{
  assert.deepEqual(filter({}),[files[2],files[0],files[1]]);
  assert.deepEqual(filter({order:'name'}),[files[1],files[0],files[2]]);
});
