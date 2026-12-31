import ClassySelect from './ClassySelect';
import React,{useState} from 'react';
import {Bell,CalendarPlus,Download} from 'lucide-react';
import {reminderKey} from '../utils/scheduleTools';
import {weekEvents,syncWeek,ics} from '../utils/weekCalendar';

const clientId=import.meta.env.VITE_GOOGLE_CALENDAR_CLIENT_ID;
function loadGoogle(){
  if(window.google?.accounts?.oauth2) return Promise.resolve();
  return new Promise((resolve,reject)=>{
    const script=document.createElement('script');
    script.src='https://accounts.google.com/gsi/client';
    script.onload=resolve;
    script.onerror=()=>reject(Error('Google tidak dapat dimuat. Periksa koneksi.'));
    document.head.append(script);
  });
}

export default function CalendarTools({week,uid,classId}){
  const key=reminderKey(uid,classId);
  const [minutes,setMinutes]=useState(()=>Number(localStorage.getItem(key))||0);
  const [status,setStatus]=useState('');
  const [busy,setBusy]=useState(false);
  const [ready,setReady]=useState(false);
  const events=weekEvents(week,classId,minutes);
  const skipped=week.flatMap(w=>w.lessons).length-events.length;
  const change=async e=>{
    const value=Number(e.target.value);
    localStorage.setItem(key,String(value));
    setMinutes(value);
    setStatus('');
    if(value && window.Notification?.permission==='default'){
      try{await Notification.requestPermission();}catch{ /* Use in-app reminders. */ }
    }
    window.dispatchEvent(new Event('classy-reminder'));
    setStatus(!value?'Pengingat lokal dinonaktifkan.':window.Notification?.permission==='granted'?
      'Pengingat aplikasi dan browser aktif.':'Pengingat di dalam aplikasi aktif.');
  };
  function download(){
    const url=URL.createObjectURL(new Blob([ics(events)],{type:'text/calendar;charset=utf-8'}));
    const link=document.createElement('a');
    link.href=url;
    link.download='Classy-'+week[0].id+'.ics';
    link.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  async function connect(){
    setBusy(true);
    setStatus('');
    try{
      if(!ready){
        await loadGoogle();
        setReady(true);
        return;
      }
      const token=await new Promise((resolve,reject)=>{
        const fail=()=>reject(Error('Izin Google belum diberikan atau jendela ditutup.'));
        window.google.accounts.oauth2.initTokenClient({
          client_id:clientId,scope:'https://www.googleapis.com/auth/calendar.events.owned',
          callback:response=>response.access_token?resolve(response.access_token):fail(),
          error_callback:fail
        }).requestAccessToken();
      });
      const result=await syncWeek(events,token);
      setStatus(result.created+' acara dibuat, '+result.updated+' diperbarui di Google Calendar.');
    }catch(err){setStatus(err.message);}
    finally{setBusy(false);}
  }
  return <section className="calendar-tools">
    <h3><Bell size={17}/>Pengingat kelas</h3>
    <label>Ingatkan saya
      <ClassySelect value={minutes} onChange={change} disabled={busy}>
        <option value={0}>Nonaktif</option>
        {[5,10,15,30,60].map(n=><option key={n} value={n}>{n} menit sebelumnya</option>)}
      </ClassySelect>
    </label>
    <p>Untuk kelas ini di perangkat ini selama ruang kelas terbuka. Waktu mengikuti WIB.</p>
    <details>
      <summary>Google Calendar</summary>
      <p>{events.length} jadwal · {week[0].id} – {week[6].id}</p>
      {skipped>0 && <p>{skipped} jadwal dilewati karena jam tidak valid.</p>}
      <p>Sinkronisasi satu arah mengirim nama, lokasi, waktu dan pengingat ke kalender utama. Ulangi setelah ada perubahan. Acara yang dihapus dari Classy tetap ada di Google.</p>
      {clientId ? <button disabled={busy || !events.length} onClick={connect}><CalendarPlus size={16}/>{busy?'Memproses…':ready?'Izinkan & sinkronkan':'Hubungkan Google'}</button>
        : <p>Google belum dikonfigurasi. Impor berkas .ics secara manual di Google Calendar.</p>}
      <button disabled={!events.length} onClick={download}><Download size={16}/>Unduh pekan ini (.ics)</button>
    </details>
    <p role="status">{status}</p>
  </section>;
}
