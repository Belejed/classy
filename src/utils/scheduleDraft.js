import { validTime } from './scheduleTools.js';

export const weekdays=['Senin','Selasa','Rabu','Kamis','Jumat','Sabtu','Minggu'];
export const dayName=date=>weekdays[(new Date(date+'T12:00:00').getDay()+6)%7];
export const categories={class:'Kuliah',assignment:'Tugas / Praktikum',deadline:'Ujian / Kuis',other:'Kegiatan'};
export const frequencies={regular:'Setiap minggu',once:'Sekali',weekly:'Sementara mingguan'};

export function createDraft({event, date, kind, hour, lecturer}) {
  const type=event?.type || ({exam:'deadline',activity:'other'}[kind] || 'class');
  const frequency=event ? (event.temporaryDate?'once':event.isTemporary?'weekly':'regular')
    : kind==='regular'?'regular':'once';
  const time=h=>String(h).padStart(2,'0')+':00';
  return {
    title:event?.title || event?.course || '',type,frequency,
    date:event?.temporaryDate || date,day:event?.day || dayName(date),
    startTime:event?.startTime || (hour==null?'08:00':time(hour)),
    endTime:event?.endTime || (hour==null?'09:40':hour>=22?'23:59':time(hour+2)),
    temporaryType:event?.temporaryType || (type==='deadline'?'Jadwal Ujian / Kuis':type==='other'?'Lainnya':'Kuliah Pengganti'),
    temporaryReason:event?.temporaryReason || '',room:event?.room || '',
    lecturer:event ? event.lecturer || '' : (type==='class' && lecturer) || '',
    lecturerPhone:event?.lecturerPhone || '',description:event?.description || ''
  };
}

export function schedulePayload(draft) {
  const once=draft.frequency==='once';
  const temporary=draft.frequency!=='regular';
  const title=draft.title.trim();
  return {
    title,course:title,type:draft.type,day:once?dayName(draft.date):draft.day,
    startTime:draft.startTime,endTime:draft.endTime,
    isTemporary:temporary,temporaryDate:once?draft.date:null,
    temporaryType:temporary?draft.temporaryType:null,
    temporaryReason:temporary?draft.temporaryReason.trim():null,
    room:draft.room.trim(),lecturer:draft.lecturer.trim(),
    lecturerPhone:draft.lecturerPhone.trim(),description:draft.description.trim()
  };
}

export function scheduleError(draft, step) {
  if (!draft.title.trim()) return 'Isi judul agenda terlebih dahulu.';
  if (step<1) return '';
  if (draft.frequency==='once' && !dayName(draft.date)) return 'Pilih tanggal pelaksanaan.';
  if (!validTime(draft)) return 'Isi kedua jam dan pastikan jam selesai setelah jam mulai.';
  return '';
}
