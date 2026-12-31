import {useEffect} from 'react';
import toast from 'react-hot-toast';
import {reminderKey,upcoming} from '../utils/scheduleTools';

export default function ClassReminder({uid,classId,schedules}) {
  useEffect(()=>{
    if(!uid || !classId || !schedules) return;
    const key=reminderKey(uid,classId);
    function check(){
      const minutes=Number(localStorage.getItem(key));
      if(![5,10,15,30,60].includes(minutes)) return;
      const shown=JSON.parse(localStorage.getItem(key+':sent') || '[]');
      for(const {item,date,left} of upcoming(schedules,Date.now(),minutes)){
        const id=JSON.stringify([date,item.id,item.startTime]);
        if(shown.includes(id)) continue;
        shown.push(id);
        localStorage.setItem(key+':sent',JSON.stringify(shown.slice(-100)));
        const message=(item.title||item.course)+' · '+left+' menit lagi'+(item.room?' · '+item.room:'');
        toast(message,{icon:'🔔',duration:12000});
        if(window.Notification?.permission==='granted'){
          try { new Notification('Classy · Pengingat kuliah',{body:message,tag:id}); } catch { /* In-app toast remains available. */ }
        }
      }
    }
    check();
    const timer=setInterval(check,30000);
    document.addEventListener('visibilitychange',check);
    window.addEventListener('classy-reminder',check);
    return ()=>{
      clearInterval(timer);
      document.removeEventListener('visibilitychange',check);
      window.removeEventListener('classy-reminder',check);
    };
  },[uid,classId,schedules]);
  return null;
}
