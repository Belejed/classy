// The whole displayed minute is available for submission, in local time.
export function isTaskOverdue(dueDate, dueTime, now = Date.now()) {
  if (!dueDate) return false;
  const deadline = new Date(dueDate + 'T' + (dueTime || '23:59'));
  deadline.setSeconds(59, 999);
  return now > deadline.getTime();
}

export function isSubmissionLate(dueDate, dueTime, submittedAt) {
  return !!submittedAt && isTaskOverdue(dueDate, dueTime, new Date(submittedAt).getTime());
}

export function localDay(date = new Date()) {
  const pad = value => String(value).padStart(2, '0');
  return [date.getFullYear(), pad(date.getMonth() + 1), pad(date.getDate())].join('-');
}

// Helper to reliably check if a submission belongs to the current user (by UID or Email, individual or group)
export const isUserMatchingSubmission = (sub, currentUser) => {
  if (!sub || !currentUser) return false;
  const uid = currentUser.uid || currentUser.id;
  const email = (currentUser.email || '').toLowerCase().trim();
  const name = (currentUser.displayName || currentUser.name || '').toLowerCase().trim();

  if (uid && sub.userId === uid) return true;
  if (email && ((sub.userEmail && sub.userEmail.toLowerCase().trim() === email) || (sub.email && sub.email.toLowerCase().trim() === email))) return true;
  if (name && sub.userName && sub.userName.toLowerCase().trim() === name) return true;

  if (Array.isArray(sub.groupMembers)) {
    return sub.groupMembers.some(m => {
      if (!m) return false;
      const mId = typeof m === 'string' ? m : (m.userId || m.uid || m.id);
      const mEmail = typeof m === 'string' ? '' : (m.userEmail || m.email || '').toLowerCase().trim();
      const mName = typeof m === 'string' ? m.toLowerCase().trim() : (m.userName || m.name || '').toLowerCase().trim();
      if (uid && mId === uid) return true;
      if (email && mEmail === email) return true;
      if (name && mName === name) return true;
      return false;
    });
  }
  return false;
};

// Never expose a previous group's history to a new participant.
export function revisionHistory(submissions, next) {
  function participants(s) {
    return new Set([s.userId, ...(s.groupMembers || []).map(m => typeof m === 'string' ? m : m.userId)]);
  }
  const members = participants(next);
  if (!next.userId || members.has(undefined)) return [];
  const previous = submissions.find(sub => {
    const ids = participants(sub);
    return ids.size === members.size && [...ids].every(id => members.has(id));
  });
  if (!previous) return [];
  return [
    { submittedAt: previous.submittedAt, fileName: previous.fileName },
    ...(Array.isArray(previous.revisions) ? previous.revisions : [])
  ].slice(0, 20);
}

export function submissionUrl(value) {
  const text = value.trim();
  if (!text || /\s/.test(text)) return '';
  if (/^[a-z][a-z0-9+.-]*:/i.test(text) && !/^https?:\/\//i.test(text)) return '';
  try {
    const url = new URL(/^https?:\/\//i.test(text) ? text : 'https://' + text);
    if (!url.hostname.includes('.') || url.username || url.password) return '';
    return url.href;
  } catch {
    return '';
  }
}
