import test from 'node:test';
import assert from 'node:assert/strict';
import {saveAgenda, readAgenda, clearAgenda, retainAgenda, canUseAgenda} from '../src/utils/agendaCache.js';

const room = {id:'a', name:'Kelas A', membershipStatus:'approved'};

function storage(t) {
  const entries = new Map();
  const original = Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    getItem:key=>entries.get(key) ?? null,
    setItem:(key,value)=>entries.set(key,value),
    removeItem:key=>entries.delete(key)
  }});
  t.after(()=>{
    if (original) Object.defineProperty(globalThis,'localStorage',original);
    else delete globalThis.localStorage;
  });
  return entries;
}

test('offline agenda contains only schedule and deadline fields for the signed-in account', t=>{
  const entries=storage(t);
  saveAgenda('u',room,2,[{title:'Statistika',lecturerPhone:'private',day:'Senin'}],
    [{title:'Makalah',dueDate:'2027-01-20',submissions:['private'],attachments:['private']}]);
  assert.equal([...entries.values()][0].includes('private'),false);
  const [saved]=readAgenda('u');
  assert.equal(saved.tasks[0].dueTime,'23:59');
  assert.equal(saved.schedules[0].title,'Statistika');
  assert.deepEqual(readAgenda('v'),[]);
  assert.deepEqual(readAgenda('u',saved.savedAt+86400000),[]);
  assert.equal(entries.size,0);
});

test('refresh replaces a semester, revocation removes a class and logout clears all copies',t=>{
  const entries=storage(t);
  saveAgenda('u',room,1,[],[]);
  saveAgenda('u',room,2,[],[]);
  saveAgenda('u',room,2,[],[{title:'Tugas',dueDate:'2027-01-20'}]);
  saveAgenda('u',{...room,id:'b'},1,[],[]);
  assert.equal(readAgenda('u').length,3);
  retainAgenda('u',[],'a');
  assert.deepEqual(readAgenda('u').map(item=>item.id),['b']);
  clearAgenda();
  assert.equal(entries.size,0);
});

test('only quota and network errors allow the read-only fallback',()=>{
  assert.equal(canUseAgenda({code:'firestore-quota'}),true);
  assert.equal(canUseAgenda({code:'class-network'}),true);
  for (const status of [401,403,503]) assert.equal(canUseAgenda({status}),false);
});
