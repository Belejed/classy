import {onDate, validTime} from './scheduleTools.js';
import { localDay, isTaskOverdue, isUserMatchingSubmission } from './taskStatus.js';

function nextClassDay(now, schedules) {
  const date = new Date(now);
  for (let offset = 1; offset <= 7; offset++) {
    date.setDate(date.getDate() + 1);
    const day = localDay(date);
    const item = schedules.filter(s => onDate(s, day) && validTime(s))
      .sort((a,b) => a.startTime.localeCompare(b.startTime))[0];
    if (item) return {item, day};
  }
  return null;
}

export function dashboardFor(now, schedules, tasks, user) {
  const day = localDay(now);
  const weekday = now.toLocaleDateString('id-ID', { weekday: 'long' });
  const monday = new Date(now);
  monday.setDate(now.getDate() - (now.getDay() + 6) % 7);
  const start = localDay(monday);
  monday.setDate(monday.getDate() + 7);
  const end = localDay(monday);
  const clock = now.toTimeString().slice(0, 5);
  const classes = schedules.filter(s => s.temporaryDate
    ? s.temporaryDate === day : s.day === weekday)
    .sort((a,b) => (a.startTime || '').localeCompare(b.startTime || ''));
  const next = classes.find(s => s.startTime > clock);
  const running = classes.filter(s => s.startTime <= clock && clock < s.endTime);
  const featured = next || running[0];
  const minutes = next ? Math.ceil((new Date(day + 'T' + next.startTime) - now) / 60000) : 0;

  let total = 0, done = 0;
  const pending = [], late = [];
  for (const task of tasks) {
    const submitted = task.submissions?.some(s => isUserMatchingSubmission(s, user));
    if (task.dueDate >= start && task.dueDate < end) {
      total++;
      if (submitted) done++;
    }
    if (!submitted) {
      const list = isTaskOverdue(task.dueDate, task.dueTime, now.getTime()) ? late : pending;
      list.push(task);
    }
  }
  const deadline = t => (t.dueDate || '9999-12-31') + (t.dueTime || '23:59');
  pending.sort((a,b) => deadline(a).localeCompare(deadline(b)));
  late.sort((a,b) => deadline(b).localeCompare(deadline(a)));
  return { day, classes, featured, upcoming: featured ? null : nextClassDay(now, schedules), minutes, pending, late, total, done,
    today: pending.filter(t => t.dueDate === day),
    remaining: classes.filter(s => s !== featured && (s.startTime > clock || running.includes(s))) };
}
