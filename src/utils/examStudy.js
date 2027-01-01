export function studyFiles(files) {
  return (files || []).filter(file=>file.category==='Material')
    .map(file=>({...file,course:file.course?.trim() || 'Tanpa mata kuliah'}));
}

export function materialUrl(file) {
  if (/^https?:\/\//i.test(file.storageUrl || '')) return file.storageUrl;
  if (/^[\w-]+$/.test(file.driveFileId || '')) return 'https://drive.google.com/file/d/'+file.driveFileId+'/view';
  return '';
}

export function retryQuestions(questions,answers) {
  return questions.filter(q=>answers[q.id]!==undefined && answers[q.id]!==q.answer);
}

export function quizKey(prefix,course) {
  return prefix+'_quiz_'+encodeURIComponent(course);
}

export function quizVersion(questions) {
  return JSON.stringify(questions.map(q=>[q.id,q.question,q.options,q.answer]));
}

export function quizProgress(prefix,course,questions) {
  try {
    const saved=JSON.parse(localStorage.getItem(quizKey(prefix,course)));
    if (saved?.version!==quizVersion(questions)) return {};
    return saved;
  } catch { return {}; }
}

export function saveQuizProgress(prefix,course,questions,changes) {
  const previous=quizProgress(prefix,course,questions);
  const next={...previous,...changes,version:quizVersion(questions)};
  try { localStorage.setItem(quizKey(prefix,course),JSON.stringify(next)); }
  catch { return false; }
  return true;
}
