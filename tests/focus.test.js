import test from 'node:test';
import assert from 'node:assert/strict';
import {newPlan,settle,toggleTimer,clockText,remaining} from '../src/utils/focus.js';

const min=60000;
test('pause preserves exact remaining time through reload and resume',()=>{
  const active=toggleTimer(newPlan(),0);
  const paused=toggleTimer(active,10*min);
  assert.equal(clockText(remaining(paused.timer,20*min)),'15:00');
  const resumed=toggleTimer(JSON.parse(JSON.stringify(paused)),20*min);
  assert.equal(resumed.timer.end,35*min);
  assert.equal(clockText(remaining(resumed.timer,35*min-1)),'00:01');
});
test('end date receives credit once even when app reopens later',()=>{
  const start=+new Date('2026-12-31T23:50');
  const active=toggleTimer(newPlan(),start);
  const result=settle(active,start+2*86400000);
  assert.deepEqual(result.minutes,{'2027-01-01':25});
  assert.equal(result.timer.mode,'rest');
  assert.equal(settle(result,start+3*86400000),result);
});
test('four completed focus sessions offer a long break, rest earns no minutes',()=>{
  let plan=newPlan();
  for(let i=0;i<4;i++){
    plan=settle(toggleTimer(plan,0),25*min);
    assert.equal(plan.timer.mode,i===3?'long':'rest');
    plan=settle(toggleTimer(plan,0),15*min);
    assert.equal(plan.timer.mode,'focus');
  }
  assert.deepEqual(Object.values(plan.minutes),[100]);
});
