import test from 'node:test';
import assert from 'node:assert/strict';
import {academicMonth,examSlots} from '../src/utils/academicCalendar.js';
import {conflicts} from '../src/utils/scheduleTools.js';

const user={uid:'demo'};
const monday={id:'class',day:'Senin',title:'SQL',startTime:'10:00',endTime:'11:00'};
const exams=examSlots([{course:'UTS',date:'2026-08-03',time:'8.30 - 10.30 WIB'}]);
test('calendar starts Monday, supports six weeks, leap years and year rollover',()=>{
  const month=day=>academicMonth(day,[],[],[],user);
  assert.equal(month('2026-08').length,42);
  assert.equal(month('2026-08')[0].id,'2026-07-27');
  assert.equal(month('2026-12').at(-1).id,'2027-01-03');
  assert.equal(month('2028-02').filter(c=>c.inMonth).length,29);
});
test('only recurring lessons repeat, group tasks and UTS sort by time',()=>{
  const other={...monday,id:'a',temporaryDate:'2026-08-03',type:'other',startTime:'07:00'};
  const tasks=[{id:'t',dueDate:'2026-08-03',submissions:[{groupMembers:['demo']}]}];
  const cells=academicMonth('2026-08',[monday,other],tasks,exams,user);
  const entries=day=>cells.find(c=>c.id===day).entries;
  assert.deepEqual(entries('2026-08-03').map(e=>e.kind),['activity','exam','class','task']);
  assert.equal(entries('2026-08-03').at(-1).done,true);
  assert.equal(entries('2026-08-10').length,1);
  assert.equal(conflicts(exams,monday).length,1);
});
test('same exam in schedule and UTS appears once and keeps original schedule',()=>{
  const slot={...monday,title:'UTS',type:'deadline',temporaryDate:'2026-08-03',startTime:'08:30'};
  const entries=academicMonth('2026-08',[slot],[],exams,user).find(c=>c.id===slot.temporaryDate).entries;
  assert.equal(entries.length,1);
  assert.equal(entries[0].data,slot);
  assert.equal(entries[0].exam.course,'UTS');
});
