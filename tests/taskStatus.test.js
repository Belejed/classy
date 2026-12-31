import test from 'node:test';
import assert from 'node:assert/strict';
import { isTaskOverdue, isSubmissionLate, localDay, isUserMatchingSubmission } from '../src/utils/taskStatus.js';

const date = '2026-12-31';
test('deadlines include the full displayed minute', () => {
  for (const time of ['00:00', '08:00', '08:30', '23:59']) {
    const end = new Date(date + 'T' + time + ':59.999').getTime();
    assert.equal(isTaskOverdue(date, time, end), false);
    assert.equal(isTaskOverdue(date, time, end + 1), true);
    assert.equal(isSubmissionLate(date, time, new Date(end).toISOString()), false);
    assert.equal(isSubmissionLate(date, time, new Date(end + 1).toISOString()), true);
  }
});

test('missing time defaults to end of day, missing date stays open', () => {
  const midnight = new Date(2027, 0, 1).getTime();
  assert.equal(isTaskOverdue(date, '', midnight - 1), false);
  assert.equal(isTaskOverdue(date, '', midnight), true);
  assert.equal(isTaskOverdue(null, '', midnight), false);
});

test('today rolls over at local midnight', () => {
  const midnight = new Date(2027, 0, 1);
  assert.equal(localDay(new Date(midnight.getTime() - 1)), date);
  assert.equal(localDay(midnight), '2027-01-01');
});

test('group submissions count for members', () => {
  const submission = { groupMembers: [{ userId: 'a' }] };
  assert.equal(isUserMatchingSubmission(submission, { uid: 'a' }), true);
  assert.equal(isUserMatchingSubmission(submission, { uid: 'b' }), false);
});
