import {useEffect} from 'react';
import {auth} from '../firebase';

export async function requestAnalytics(payload, uid) {
  const user=auth.currentUser;
  if (!user || user.uid!==uid) throw Error('Silakan masuk kembali.');
  const token=await user.getIdToken();
  const res=await fetch('/api/analytics',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify(payload),keepalive:true});
  if (res.status===401) throw Error('Sesi berakhir. Silakan masuk kembali.');
  if (res.status===403) throw Error('Laporan hanya tersedia untuk Komti dan Wakomti yang aktif di kelas ini.');
  if (res.status===429) throw Error('Kuota analitik sedang penuh. Coba lagi nanti.');
  if (!res.ok) throw Error('Layanan analitik belum bisa memuat data kelas. Coba lagi nanti.');
  return res.json();
}

export function useUsage(uid,classId,screen) {
  useEffect(()=>{
    if (!uid || !classId) return;
    let lastInput=Date.now(), previous=lastInput, elapsed=0;
    let firstSample=true;
    function flush() {
      const seconds=Math.min(60,Math.floor(elapsed/1000));
      if (!seconds) return;
      elapsed=0;
      const notify=firstSample && screen==='analytics';
      firstSample=false;
      function notifyReport(error) {
        if (notify) window.dispatchEvent(new CustomEvent('classy:usage-result',{detail:{classId,uid,error}}));
      }
      requestAnalytics({action:'record',classId,screen,seconds},uid)
        .then(()=>notifyReport(null),()=>notifyReport('Aktivitas belum berhasil disimpan. Periksa koneksi dan izin pencatatan kelas.'));
    }
    function sample() {
      const now=Date.now();
      if (!document.hidden && document.hasFocus() && now-previous<=10000)
        elapsed+=Math.max(0, Math.min(now,lastInput+60000)-previous);
      previous=now;
      if (document.hidden || elapsed>=55000 || (firstSample && screen==='analytics' && elapsed>=5000)) flush();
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
