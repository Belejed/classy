import test from 'node:test';
import assert from 'node:assert/strict';
import { submissionUrl } from '../src/utils/taskStatus.js';

test('review and submission use the same normalized link', () => {
  assert.equal(submissionUrl(' example.org/tugas?a=1#bab '), 'https://example.org/tugas?a=1#bab');
  assert.equal(submissionUrl('HTTP://EXAMPLE.ORG'), 'http://example.org/');
});

test('invalid or non-web links do not pass the review step', () => {
  for (const url of ['', 'salah', 'https://', 'https://a b.org', 'ftp://example.org', 'javascript:alert(1)', 'https://user:secret@example.org']) {
    assert.equal(submissionUrl(url), '');
  }
});
