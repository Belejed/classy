// Offline preflight for Classy's Firestore export. Only report counts.
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {normalizeNim,indexNims} from '../src/utils/nim.js';
import {semesterState} from '../src/utils/semesters.js';

export function inspectDirectory(rooms) {
  if (!Array.isArray(rooms) || !rooms.length) throw Error('Daftar kelas kosong atau tidak valid.');
  const classes=new Set();
  const report={classes:rooms.length,semesters:0,memberships:0,missingUid:0,missingNim:0,
    duplicateMemberships:0,conflictingNims:0,uniqueNims:0};
  for (const room of rooms) {
    if (!room?.id || classes.has(room.id) || !Array.isArray(room.members))
      throw Error('Periksa ID kelas dan daftar anggota.');
    classes.add(room.id);
    report.semesters+=semesterState(room).count;
    const users=new Set();
    for (const member of room.members) {
      report.memberships++;
      const uid=member?.userId || member?.uid;
      if (typeof uid!=='string' || !uid.trim()) report.missingUid++;
      else if (users.has(uid)) report.duplicateMemberships++;
      else users.add(uid);
      if ((!member?.status || member.status==='approved') && !normalizeNim(member?.studentId || member?.nim))
        report.missingNim++;
    }
  }
  for (const uid of indexNims(rooms).values()) {
    if (uid===null) report.conflictingNims++;
    else report.uniqueNims++;
  }
  return report;
}

if (process.argv[1] && import.meta.url===pathToFileURL(resolve(process.argv[1])).href) {
  try {
    if (!process.argv[2]) throw Error('Pilih file ekspor JSON Classy.');
    const data=JSON.parse(await readFile(process.argv[2],'utf8'));
    const report=inspectDirectory(data.workspaces);
    console.table(report);
    if (report.missingUid || report.duplicateMemberships || report.conflictingNims) process.exitCode=1;
  } catch {
    console.error('Periksa file JSON, ID kelas, daftar anggota dan semester.');
    process.exitCode=1;
  }
}
