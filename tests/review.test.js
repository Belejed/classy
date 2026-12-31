import test from 'node:test';
import assert from 'node:assert/strict';
import {participants,samePerson,submissionQueue,reviseSubmissions} from '../src/utils/submissionReview.js';
import {filterActivity,logCategory,logDay} from '../src/utils/activityFilters.js';

const a={userId:'a',userName:'Arya'};
const b={userId:'b',userName:'Dina'};
const original={...a,id:'one',files:[{url:'https://example.org',name:'old'}],groupMembers:[a]};
const task={submissionType:'group',submissions:[original]};

test('queue counts distinct people, handles older group records and catches incomplete teams',()=>{
  assert.equal(participants(original).length,1);
  assert.ok(submissionQueue([task])[0].reason);
  assert.equal(submissionQueue([{...task,submissions:[{...original,groupMembers:[b]}]}])[0].reason,'');
  assert.equal(samePerson(a,{...a,userId:'other'}),false);
  assert.ok(samePerson(a,'a'));
});

test('moving and updating keeps files, history and unrelated submissions intact',()=>{
  const source=[original,b];
  const result=reviseSubmissions(source,[],{original,entries:[{fileName:'new',groupMembers:[a,b]}]},'now');
  assert.deepEqual(result.source,[b]);
  assert.deepEqual(result.destination[0].files,[{name:'new',url:'https://example.org'}]);
  assert.equal(source[0].files[0].name,'old');
  assert.deepEqual(reviseSubmissions(source,null,{original,remove:true}).source,[b]);
});

test('conflicting edits and manual entries cannot overwrite other submissions',()=>{
  assert.throws(()=>reviseSubmissions([original],[b],{original,entries:[{groupMembers:[a,b]}]}));
  assert.throws(()=>reviseSubmissions([{...original,fileName:'new'}],null,{original,remove:true}));
  assert.throws(()=>reviseSubmissions([original],null,{entries:[b,a]}));
  assert.equal(reviseSubmissions([],null,{entries:[a,b]}).source.length,2);
});

test('log search combines local dates, actor and category, including all organizer events',()=>{
  for(const action of ['task_submit','task_submit_move','task_submit_manual','task_submit_cleanup','task_unsubmit']) {
    assert.equal(logCategory(action),'submission');
  }
  const date=new Date(2026,10,2,0,15).toISOString();
  const row={actorName:'Dina',timestamp:date,actionType:'schedule_create'};
  assert.equal(logDay(date),'2026-11-02');
  assert.deepEqual(filterActivity([row],'schedule','2026-11-02','dINa'),[row]);
  assert.deepEqual(filterActivity([row],'schedule','2026-11-03',''),[]);
});
