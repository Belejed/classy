import {useEffect} from 'react';
import {auth} from '../firebase';

export async function requestAnalytics(payload, uid) {
  const user=auth.currentUser;
  if (!user || user.uid!==uid) throw Error('Silakan masuk kembali.');
  const token=await user.getIdToken();
  const res=await fetch('/api/analytics',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify(payload),keepalive:true});
  if (!res.ok) throw Error(res.status===403?'Akses analitik ditolak.':'Layanan analitik belum tersedia.');
  return res.json();
}

export function useUsage(uid,classId,screen) {
  useEffect(()=>{
    if (!uid || !classId) return;
    let lastInput=Date.now(), previous=lastInput, elapsed=0;
    function flush() {
      const seconds=Math.min(60,Math.floor(elapsed/1000));
      if (!seconds) return;
      elapsed=0;
      requestAnalytics({action:'record',classId,screen,seconds},uid).catch(()=>{});
    }
    function sample() {
      const now=Date.now();
      if (!document.hidden && document.hasFocus() && now-previous<=10000)
        elapsed+=Math.max(0, Math.min(now,lastInput+60000)-previous);
      previous=now;
      if (document.hidden || elapsed>=55000) flush();
    }
    function touch(){ lastInput=Date.now(); }
    const inputs=['pointerdown','keydown','scroll','touchstart','focus'];
    inputs.forEach(event=>window.addEventListener(event,touch,{capture:true,passive:true}));
    document.addEventListener('visibilitychange',sample);
    const timer=setInterval(sample,5000);
    return ()=>{
      sample();
      flush();
      clearInterval(timer);
      inputs.forEach(event=>window.removeEventListener(event,touch,true));
      document.removeEventListener('visibilitychange',sample);
    };
  },[uid,classId,screen]);
}
