const months='januari februari maret april mei juni juli agustus september oktober november desember'.split(' ');
const weekdays='minggu senin selasa rabu kamis jumat sabtu'.split(' ');

function single(values) {
  const unique=[...new Set(values)];
  return unique.length===1 ? unique[0] : '';
}

function deadline(message) {
  // A date mentioned in the reading material may not be the deadline.
  const lines=message.split(/[!;\n]|\.(?=\s|$)/).filter(line=>
    /\b(?:deadline|tenggat|terakhir|kumpul\w*|dikumpul\w*|batas|maksimal|paling lambat|sebelum|dl|submit)\b/i.test(line));
  const source=(lines.length?lines.join(' '):message).toLowerCase().replace(/jum[’']at/g,'jumat');
  if (!lines.length && !/\b(?:jam|pukul|pk|deadline|tenggat|dl)\b/.test(source)) return {};
  if (/\d+\s*(?:hari|minggu|pekan|bulan)\s+(?:lagi|ke depan)/.test(source)) return {};
  const dates=[];
  const times=[];
  for (const m of source.matchAll(/\b(?:(\d{4})-(\d\d)-(\d\d)|(\d{1,2})(?:[-/](\d{1,2})[-/]|\s+([a-z]+)\s+)(\d{4}))\b/g)) {
    const year=Number(m[1] || m[7]);
    const month=Number(m[2] || m[5] || (months.indexOf(m[6])+1));
    const day=Number(m[3] || m[4]);
    const d=new Date(Date.UTC(year,month-1,day));
    if (year<2000 || year>2100 || d.getUTCDate()!==day || d.getUTCMonth()!==month-1) return {};
    if (weekdays.some((name,i)=>i!==d.getUTCDay() && new RegExp('\\b'+name+'\\b').test(source))) return {};
    dates.push(d.toISOString().slice(0,10));
  }
  for (const m of source.matchAll(/(?:\b(?:pukul|jam|pk)\s*\.?\s*|\b)(\d{1,2})([:.])(\d{2})\b/g)) {
    if (m[2]==='.' && !/(?:jam|pukul|pk)\.?\s*$/i.test(source.slice(0,m.index+m[0].indexOf(m[1]))) &&
        !/^\s*w(?:ib|ita|it)\b/.test(source.slice(m.index+m[0].length))) continue;
    if (+m[1]>23 || +m[3]>59) return {};
    times.push(m[1].padStart(2,'0')+':'+m[3]);
  }
  const relative=/\b(besok|lusa|hari ini|pekan depan|minggu depan|depan|mendatang|nanti)\b/.test(source);
  const ambiguous=/\b(wita|wit|siang|malam|sore|am|pm|sebelum)\b/.test(source);
  return {dueDate:relative?'':single(dates),dueTime:ambiguous?'':single(times)};
}

export function taskDraft(raw,courses=[],suggestion={}) {
  const message=raw.trim().replace(/\r\n?/g,'\n');
  const lower=message.toLowerCase();
  const words=value=>value.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
  const haystack=' '+words(message)+' ';
  const course=single(courses.filter(c=>typeof c==='string' && words(c) && haystack.includes(' '+words(c)+' ')));
  const {dueDate='',dueTime=''}=deadline(message);
  const group=/\b(?:berkelompok|kelompok|tim|grup)\b/i.test(message);
  const solo=/\b(?:individu|individual|perorangan|mandiri|sendiri)\b/i.test(message);
  const paper=/\b(?:kertas|(?:di)?cetak|print|hard\s*copy|fisik)\b/i.test(message);
  const drive=/\b(?:google\s*drive|gdrive|drive)\b/i.test(message);
  const digital=drive || /\b(?:upload|unggah|online|soft\s*copy|pdf|docx|pptx|xlsx)\b/i.test(message);
  const negative=/\b(?:bukan|jangan|tidak|tanpa|ga|nggak)\b/i.test(message);
  const mode=group===solo || negative ? '' : group?'group':'individual';
  const method=paper===digital || negative ? null : digital;
  const sizes=[...lower.matchAll(/\b(\d{1,3})\s*(?:orang|mahasiswa|anggota)\b/g)].map(m=>m[1]);
  const size=mode==='group' && !/\d+\s*kelompok\s+(?:dari|untuk|dengan total)\b/i.test(message) && !/\d\s*(?:[-–]|sampai|hingga)\s*\d/.test(message)?single(sizes):'';
  const formats=[...new Set((lower.match(/\b(?:pdf|docx?|pptx?|xlsx?|zip|jpe?g|png)\b/g)||[]).map(x=>x.toUpperCase()))];
  const details=[size && Number(size)>1 && size+' orang per kelompok',!negative && formats.join(' / '),drive && method===true && 'Kumpulkan lewat Google Drive'];
  const titleFromText=message.match(/^(?:judul(?: tugas)?|tugas)\s*[:–-]\s*(.+)$/im)?.[1] ||
    message.match(/\b(?:analisis|laporan|rangkuman|makalah|presentasi|ringkasan|esai|review|resume|proposal|video|poster)\b[^\n.!?,;]*/i)?.[0] || '';
  const title=titleFromText.split(/\s+(?:dikumpulkan|kumpulkan|deadline|paling lambat|sebelum|maksimal|dalam format|format|lewat|melalui|pada hari)\b/i)[0].trim();
  const result={
    title:title?title[0].toUpperCase()+title.slice(1,100):'',
    course,dueDate,dueTime,submissionType:mode,submissionRequired:method,
    description:message,instructions:details.filter(Boolean).join(' · ')
  };
  // Free-form model output is restricted to editable prose. Keep the evidence
  // for course, deadline and submission rules in the original message.
  for (const [key,max] of [['title',100],['description',1500]]) {
    const value=suggestion?.[key];
    if (typeof value==='string' && value.trim() && value.length<=max && !/https?:|[<>]|\[[^\]]*\]\(/i.test(value))
      result[key]=value.trim();
  }
  return result;
}

export function missingDraftFields(draft) {
  return [['title','judul'],['course','mata kuliah'],['dueDate','tanggal'],['dueTime','jam'],
    ['submissionType','jenis tugas'],['submissionRequired','cara pengumpulan']]
    .filter(([key])=>draft[key]==null || draft[key]==='').map(([,label])=>label);
}
