import test from 'node:test';
import assert from 'node:assert/strict';
import {createDraft,scheduleError,schedulePayload} from '../src/utils/scheduleDraft.js';

const date='2027-01-01';
test('calendar actions use the selected date and keep one-off categories',()=>{
  for(const [kind,type] of [['exam','deadline'],['activity','other'],['temporary','class']]){
    const draft=createDraft({kind,date});
    const data=schedulePayload({...draft,date:'2027-01-02',title:'  Agenda '});
    assert.equal(data.title,'Agenda');
    assert.equal(data.day,'Sabtu');
    assert.equal(data.temporaryDate,'2027-01-02');
    assert.equal(data.type,type);
  }
});
test('timetable slot keeps weekday and caps the last hour',()=>{
  const slot=createDraft({kind:'regular',date,hour:23});
  assert.equal(slot.day,'Jumat');
  assert.equal(slot.startTime,'23:00');
  assert.equal(slot.endTime,'23:59');
  assert.equal(schedulePayload(slot).temporaryDate,null);
});
test('weekly temporary schedule preserves details on edit, regular clears temporary values',()=>{
  const event={title:'SQL',day:'Selasa',type:'class',startTime:'07:30',endTime:'08:30',room:'Lab',lecturer:'Nadia',lecturerPhone:'08123',description:'Laptop',isTemporary:true,temporaryType:'Kelas Tambahan',temporaryReason:'Praktikum',temporaryDate:null};
  const draft=createDraft({event,date});
  assert.equal(draft.frequency,'weekly');
  assert.deepEqual(schedulePayload(draft),{...event,course:'SQL'});
  const regular=schedulePayload({...draft,frequency:'regular'});
  assert.equal(regular.temporaryReason,null);
  assert.equal(regular.temporaryType,null);
});
test('invalid title, date or range must not reach review',()=>{
  const draft=createDraft({kind:'temporary',date});
  assert.ok(scheduleError(draft,0));
  draft.title='Rapat';
  assert.ok(scheduleError({...draft,date:''},1));
  assert.ok(scheduleError({...draft,startTime:'10:00'},1));
  assert.equal(scheduleError(draft,3),'');
});
