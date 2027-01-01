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
