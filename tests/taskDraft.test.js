import test from 'node:test';
import assert from 'node:assert/strict';
import {taskDraft} from '../src/utils/taskDraft.js';

const courses=['Basis Data','Logika Informatika','Statistika'];
const examples=[
  ['Teman-teman, buat kelompok isi 4 orang. Analisis jurnal tentang sistem informasi, kumpulkan PDF Jumat depan lewat Drive.',
    {submissionType:'group',submissionRequired:true,course:'',dueDate:'',instructions:'4 orang per kelompok · PDF · Kumpulkan lewat Google Drive'}],
  ['Tugas: Analisis indeks\nBasis Data, individu. Kumpulkan 15 Januari 2027 pukul 09.30 WIB dalam bentuk PDF.',
    {title:'Analisis indeks',course:'Basis Data',submissionType:'individual',dueDate:'2027-01-15',dueTime:'09:30'}],
  ['Buat laporan kelompok di kertas. Deadline 03/02/2027 jam 8:00.',{submissionRequired:false,dueDate:'2027-02-03',dueTime:'08:00'}],
  ['Kumpulkan besok pukul 10.00',{dueDate:'',dueTime:'10:00'}],
  ['Tugas: Aljabar\nTenggat 31 Februari 2027',{dueDate:''}],
  ['Deadline Jumat 1 Februari 2027',{dueDate:''}],
  ['Deadline 2027-12-29 pukul 26.50',{dueTime:''}],
  ['Statistika dan Basis Data. Individu atau kelompok, bebas.',{course:'',submissionType:''}],
  ['Kerjakan mandiri, boleh dicetak atau upload PDF di Drive.',{submissionType:'individual',submissionRequired:null}],
  ['Buat tim 3–5 orang. Presentasi pekan depan.',{submissionType:'group',instructions:'',dueDate:''}],
  ['Tolong jangan upload PDF, kumpulkan kertas saja.',{submissionRequired:null}],
  ['Deadline 12/01/2027 atau 13/01/2027 pukul 09:00 atau 10:00',{dueDate:'',dueTime:''}],
  ['Buat rangkuman. Deadline 2027-02-28 jam 8 malam.',{dueDate:'2027-02-28',dueTime:''}],
  ['Baca artikel 10 April 2026. Kumpulkan minggu depan.',{dueDate:''}],
  ['Kelompok 3 orang, unggah PPTX dan PDF.',{instructions:'3 orang per kelompok · PPTX / PDF'}],
  ['Kumpulkan 1 Mei 2028 00:00',{dueDate:'2028-05-01',dueTime:'00:00'}],
];
for (const [i,[input,expected]] of examples.entries()) test('pesan dosen '+(i+1),()=>{
  const result=taskDraft(input,courses);
  for (const [key,value] of Object.entries(expected)) assert.equal(result[key],value,key);
});
