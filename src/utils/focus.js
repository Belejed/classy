import {localDay} from './taskStatus.js';

export const durations={focus:25,rest:5,long:15};
export const newTimer=mode=>({mode,remaining:durations[mode]*60000,end:null});
export const newPlan=()=>({todos:[],goal:50,minutes:{},timer:newTimer('focus')});

export function remaining(timer,now) {
  return timer.end===null ? timer.remaining : Math.max(0,timer.end-now);
}

export function settle(plan,now) {
  const {timer}=plan;
  if (timer.end===null || timer.end>now) return plan;
  if (timer.mode!=='focus') return {...plan,timer:newTimer('focus')};
  // Credit once, on the date the timer ended, even after reopening the app.
  const day=localDay(new Date(timer.end));
  const total=(plan.minutes[day] || 0)+durations.focus;
  const minutes={...plan.minutes,[day]:total};
  return {...plan,minutes,timer:newTimer(total%100===0?'long':'rest')};
}

export function toggleTimer(plan,now) {
  const settled=settle(plan,now);
  if (settled!==plan) return settled;
  const timer=plan.timer;
  return {...plan,timer:{...timer,remaining:remaining(timer,now),
    end:timer.end===null ? now+timer.remaining : null}};
}

export function clockText(ms) {
  const seconds=Math.ceil(ms/1000);
  return [Math.floor(seconds/60),seconds%60].map(n=>String(n).padStart(2,'0')).join(':');
}
