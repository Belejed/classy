import test from 'node:test';
import assert from 'node:assert/strict';
import { dashboardFor } from '../src/utils/dashboard.js';

const schedules = [
  {day:'Senin', startTime:'08:00', endTime:'09:00'},
  {temporaryDate:'2026-09-14', startTime:'10:00', endTime:'11:00'},
  {temporaryDate:'2026-09-21', startTime:'09:00', endTime:'10:00'}
];
function at(time, tasks=[]) {
  return dashboardFor(new Date('2026-09-14T'+time), schedules, tasks, {uid:'me'});
}
test('local day, temporary classes, live countdown and end of day', () => {
  assert.equal(at('00:01').classes.length,2);
  assert.equal(at('07:40').minutes,20);
  assert.equal(at('08:30').featured,schedules[1]);
  assert.deepEqual(at('08:30').remaining,[schedules[0]]);
  assert.equal(at('10:01').minutes,0);
  assert.equal(at('11:00').featured,undefined);
});
test('Monday to Sunday progress and separate overdue tasks', () => {
  const result=at('09:00',[
    {dueDate:'2026-09-13'}, {dueDate:'2026-09-14',dueTime:'08:00'},
    {dueDate:'2026-09-20',submissions:[{groupMembers:['me']}]},
    {dueDate:'2026-09-21'}, {dueDate:'2026-09-14',dueTime:'09:00'}
  ]);
  assert.equal(result.total,3);
  assert.equal(result.done,1);
  assert.equal(result.today.length,1);
  assert.equal(result.late.length,2);
  assert.equal(result.pending[0].dueTime,'09:00');
});

test('next class looks ahead across weeks and skips expired temporary dates', () => {
  const result = at('11:00');
  assert.equal(result.upcoming.day, '2026-09-21');
  assert.equal(result.upcoming.item, schedules[0]);
  const next = dashboardFor(new Date('2026-09-14T11:00'), [
    ...schedules, {temporaryDate:'2026-09-15', startTime:'12:00', endTime:'13:00'}
  ], [], {});
  assert.equal(next.upcoming.day, '2026-09-15');
  assert.equal(at('08:30').upcoming, null);
});
