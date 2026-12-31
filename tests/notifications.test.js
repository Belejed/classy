import test from 'node:test';
import assert from 'node:assert/strict';
import {notifications,scheduleSnapshot} from '../src/utils/notifications.js';

const now=Date.parse('2026-08-01T23:50:00+07:00');
const lesson={id:'s',title:'Basis Data',startTime:'00:10',endTime:'01:00',temporaryDate:'2026-08-02',room:'A'};
const user={uid:'student'};
const task={id:'a',title:'Laporan',dueDate:'2026-08-02',dueTime:'12:00'};

test('individual and group submissions suppress task reminders',()=>{
  for(const sub of [{userId:'student'},{groupMembers:['student']},{groupMembers:[{userId:'student'}]}]){
    assert.equal(notifications({user,now,tasks:[{...task,submissions:[sub]}]}).length,0);
  }
});
test('deadline urgency has a distinct key and old overdue tasks disappear',()=>{
  const due=Date.parse('2026-08-02T12:00');
  const at=time=>notifications({user,now:time,tasks:[task]})[0];
  assert.notEqual(at(due-7200000).key,at(due-30000).key);
  assert.equal(at(due+59000).label,'Segera berakhir');
  assert.equal(at(due+60000).label,'Terlewat');
  assert.equal(at(due+90000000),undefined);
});
test('WIB reminders work across midnight without duplicate lessons',()=>{
  const schedules=[lesson];
  const snapshot=scheduleSnapshot(null,schedules,now);
  assert.equal(snapshot.s.changed,0);
  const rows=notifications({now,schedules,snapshot,minutes:30});
  assert.equal(rows.length,1);
  assert.equal(rows[0].label,'20 menit lagi');
  assert.match(rows[0].body,/Besok/);
});
test('room changes survive reload and expire after a week',()=>{
  const later={...lesson,temporaryDate:'2026-09-10'};
  const schedules=[{...later,room:'B'}];
  const previous=scheduleSnapshot(null,[later],now);
  const updated=scheduleSnapshot(previous,schedules,now+100);
  const snapshot=scheduleSnapshot(updated,schedules,now+200);
  assert.equal(snapshot.s.changed,now+100);
  assert.equal(notifications({schedules,snapshot,now:now+200})[0].label,'Jadwal berubah');
  assert.equal(notifications({schedules,snapshot,now:now+8*86400000}).length,0);
});
test('announcement read keys match the announcement list',()=>{
  const [item]=notifications({now,announcements:[{id:'abc',pinned:true}]});
  assert.equal(item.key,'abc');
  assert.equal(item.label,'Disematkan');
});
