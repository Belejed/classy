import { isUserMatchingSubmission, isSubmissionLate, isTaskOverdue } from './taskStatus.js';

export const skies = ['#a7cafa','#cbb4f4','#abdcca','#f7bfb1'];
export const avatars = ['','🌱','🐱','🌻','🪐','🐧'];

// Only these optional fields may leave the profile editor.
export function profileFields(input = {}) {
  const field = (name, max) => typeof input[name] === 'string' ? input[name].trim().slice(0,max) : '';
  const jpeg = key => {
    const value = field(key, 220000);
    return /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(value) ? value : '';
  };
  return {
    bio: field('bio',160), program: field('program',60), year: field('year',4),
    sky: skies.includes(input.sky) ? input.sky : skies[0],
    avatar: avatars.includes(input.avatar) ? input.avatar : '',
    photo: jpeg('photo'), cover: jpeg('cover')
  };
}

export function progressFor(tasks, user) {
  let submitted = 0, timed = 0, punctual = 0, missed = 0;
  for (const task of tasks) {
    const sub = task.submissions?.find(item => isUserMatchingSubmission(item,user));
    if (!sub) {
      if (isTaskOverdue(task.dueDate,task.dueTime)) missed++;
      continue;
    }
    submitted++;
    if (task.dueDate && Number.isFinite(Date.parse(sub.submittedAt))) {
      timed++;
      if (!isSubmissionLate(task.dueDate,task.dueTime,sub.submittedAt)) punctual++;
    }
  }
  return { submitted, timed, punctual, missed };
}
