export function semesterState(workspace) {
  const count=workspace.semesterCount ?? 1;
  const active=workspace.activeSemester ?? 1;
  if (!Number.isSafeInteger(count) || !Number.isSafeInteger(active) || active<1 || active>count) {
    throw Error('Pengaturan semester tidak valid.');
  }
  return {count,active};
}

export function canSetSemester(role) {
  return ['komti','coordinator'].includes(role);
}

export function changeSemester(workspace, user, expected, target) {
  const member=workspace.members?.find(m=>m && ((m.userId || m.uid || m.id)===user?.uid ||
    (user?.emailVerified && user.email && !m.userId && !m.uid && (m.email || m.userEmail)?.toLowerCase()===user.email.toLowerCase())));
  if (!user?.uid || (member?.status && member.status!=='approved') ||
      !canSetSemester(member?.role || (workspace.owner_id===user.uid?'komti':''))) {
    throw Error('Hanya Komti yang bisa mengatur semester.');
  }
  const {count,active}=semesterState(workspace);
  if (count!==expected.count || active!==expected.active) throw Error('Semester sudah berubah. Periksa kembali pilihanmu.');
  if (!Number.isSafeInteger(target) || target<1 || target>count+1) throw Error('Semester tidak tersedia.');
  return {semesterCount:Math.max(count,target),activeSemester:target};
}

export function inSemester(record,number) {
  return (record.semester ?? 1)===number;
}
