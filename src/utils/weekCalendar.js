import {validTime} from './scheduleTools.js';

export function weekEvents(week,classId,minutes) {
  const key=classId+'_'+week[0].id;
  return week.flatMap(({id,lessons})=>lessons.filter(validTime).map(s=>{
    const time=value=>({dateTime:id+'T'+value+':00+07:00',timeZone:'Asia/Jakarta'});
    return {
      summary:s.title || s.course || 'Kuliah',location:s.room || '',
      start:time(s.startTime),end:time(s.endTime),
      reminders:{useDefault:false,overrides:minutes?[{method:'popup',minutes}]:[]},
      extendedProperties:{private:{classyWeek:key,classySchedule:String(s.id)}}
    };
  }));
}

const stamp=iso=>new Date(iso).toISOString().replace(/[-:]|\.\d+/g,'');
const escapeText=value=>String(value).replaceAll('\\','\\\\').replace(/\r\n?|\n/g,'\\n').replace(/[,;]/g,'\\$&');
const identity=e=>JSON.stringify([e.extendedProperties.private.classyWeek,e.extendedProperties.private.classySchedule]);
export function ics(events) {
  const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Classy//Agenda//ID'];
  for(const e of events){
    lines.push('BEGIN:VEVENT','UID:'+encodeURIComponent(identity(e))+'@classy.exars.my.id',
      'DTSTAMP:'+stamp(Date.now()),'DTSTART:'+stamp(e.start.dateTime),'DTEND:'+stamp(e.end.dateTime),
      'SUMMARY:'+escapeText(e.summary),'LOCATION:'+escapeText(e.location));
    const minutes=e.reminders.overrides[0]?.minutes;
    if(minutes) lines.push('BEGIN:VALARM','TRIGGER:-PT'+minutes+'M','ACTION:DISPLAY','DESCRIPTION:Kuliah segera dimulai','END:VALARM');
    lines.push('END:VEVENT');
  }
  return [...lines,'END:VCALENDAR',''].join('\r\n');
}

export async function syncWeek(events,token,send=fetch) {
  const base='https://www.googleapis.com/calendar/v3/calendars/primary/events';
  const key=events[0].extendedProperties.private.classyWeek;
  const call=async(path,method='GET',body,etag)=>{
    const res=await send(base+path,{method,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json',
      ...(etag?{'If-Match':etag}:{})},body:body?JSON.stringify(body):undefined});
    if(!res.ok) throw Error('Sinkronisasi terhenti ('+res.status+'). Periksa izin Google lalu coba lagi.');
    return res.json();
  };
  const existing=new Map();
  const query=new URLSearchParams({privateExtendedProperty:'classyWeek='+key});
  let page;
  do {
    page=await call('?'+query);
    for(const item of page.items || []) {
      if(item.extendedProperties?.private?.classyWeek===key) existing.set(identity(item),item);
    }
    if(page.nextPageToken) query.set('pageToken',page.nextPageToken);
  } while(page.nextPageToken);
  let created=0,updated=0;
  for(const event of events){
    const old=existing.get(identity(event));
    if(old){
      await call('/'+encodeURIComponent(old.id),'PATCH',event,old.etag);
      updated++;
    } else {
      await call('','POST',event);
      created++;
    }
  }
  return {created,updated};
}
