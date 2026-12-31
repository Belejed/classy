import test from 'node:test';
import assert from 'node:assert/strict';
import {conflicts,validTime,upcoming,timetableWeek} from '../src/utils/scheduleTools.js';
import {weekEvents,ics,syncWeek} from '../src/utils/weekCalendar.js';

const lesson={id:'a',title:'Basis Data',room:'A, 1',day:'Senin',startTime:'08:00',endTime:'09:00'};
const week=[{id:'2026-09-14',lessons:[lesson]}];
test('touching intervals and self edits do not conflict',()=>{
  assert.equal(conflicts([lesson],lesson,'a').length,0);
  assert.equal(conflicts([lesson],{...lesson,startTime:'09:00',endTime:'10:00'}).length,0);
  assert.equal(validTime({...lesson,endTime:'07:00'}),false);
});
test('one-time classes only collide on their actual date',()=>{
  const temp={...lesson,id:'b',day:'Selasa',temporaryDate:'2026-09-14'};
  assert.deepEqual(conflicts([lesson],temp),[lesson]);
  assert.deepEqual(conflicts([temp],lesson),[temp]);
  assert.deepEqual(conflicts([temp],{...temp,temporaryDate:'2026-09-21'}),[]);
});
test('local reminder window crosses midnight in WIB',()=>{
  const night={...lesson,startTime:'00:05',endTime:'01:00'};
  const now=Date.parse('2026-09-13T23:55:00+07:00');
  assert.equal(upcoming([night],now,10)[0].left,10);
  assert.deepEqual(upcoming([night],now,5),[]);
  assert.deepEqual(upcoming([night],now+600000,10),[]);
});
test('ICS uses UTC instants, escaped location and reminder without contact data',()=>{
  const file=ics(weekEvents(week,'demo',15));
  assert.match(file,/DTSTART:20260914T010000Z/);
  assert.ok(file.includes('LOCATION:A\\, 1'));
  assert.ok(file.includes('TRIGGER:-PT15M'));
  assert.ok(!ics(weekEvents(week,'demo',0)).includes('VALARM'));
});
test('calendar resync updates the matching class without changing unrelated events',async()=>{
  let saved;
  const send=async(url,opts)=>{
    if(opts.method==='GET')return Response.json({items:[{id:'personal'},...(saved?[saved]:[])]});
    if(opts.method==='PATCH')assert.ok(url.endsWith('/demo-event'));
    saved={id:'demo-event',...JSON.parse(opts.body)};
    return Response.json(saved);
  };
  const events=weekEvents(week,'demo',10);
  assert.equal((await syncWeek(events,'sample',send)).created,1);
  events[0].location='Lab 3';
  assert.equal((await syncWeek(events,'sample',send)).updated,1);
  assert.equal(saved.location,'Lab 3');
});

test('weekly table uses actual dates across year boundaries',()=>{
  const dates=timetableWeek('2027-01-01',[lesson,{...lesson,id:'tmp',isTemporary:true,temporaryDate:'2027-01-01'}],
    [{dueDate:'2027-01-01'},{dueDate:'2027-01-08'}]);
  assert.equal(dates[0].id,'2026-12-28');
  assert.equal(dates[6].id,'2027-01-03');
  assert.deepEqual(dates[0].lessons,[lesson]);
  assert.equal(dates[4].lessons[0].id,'tmp');
  assert.equal(dates[4].due.length,1);
});
test('filtered week retains hidden lessons for conflict checking',()=>{
  const extra={...lesson,id:'extra',isTemporary:true};
  const day=timetableWeek('2026-09-14',[lesson,extra],[],'Sementara')[0];
  assert.deepEqual(day.lessons,[extra]);
  assert.deepEqual(conflicts(day.all,extra,extra.id),[lesson]);
});
