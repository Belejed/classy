import test from 'node:test';
import assert from 'node:assert/strict';
import { CHANGELOG, CURRENT_CHANGELOG, shouldShowChangelogAuto, markChangelogSeen } from '../src/utils/changelogHelper.js';

test('release history starts with the current release and uses distinct versions', () => {
  assert.equal(CURRENT_CHANGELOG, CHANGELOG[0]);
  assert.equal(new Set(CHANGELOG.map(entry => entry.version)).size, CHANGELOG.length);
  for (const [index, release] of CHANGELOG.entries()) {
    assert.ok(release.changes.length);
    assert.equal(new Date(release.releaseDate).toISOString().slice(0,10), release.releaseDate);
    if (index) assert.ok(release.releaseDate <= CHANGELOG[index - 1].releaseDate);
  }
});

function mockStorage(t, storage) {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'window');
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'window', original);
    else delete globalThis.window;
  });
  globalThis.window = storage;
}

test('dismissal is scoped to the account and version, including two releases on one day', t => {
  const values = new Map();
  const localStorage = {
    getItem: key => values.get(key),
    setItem: (key, value) => values.set(key, value)
  };
  mockStorage(t, { localStorage });
  assert.equal(shouldShowChangelogAuto(null), false);
  assert.equal(shouldShowChangelogAuto('a'), true);
  markChangelogSeen('a');
  assert.equal(shouldShowChangelogAuto('a'), false);
  assert.equal(shouldShowChangelogAuto('b'), true);
  values.set('classy_changelog_seen_version_a', CHANGELOG[1].version);
  assert.equal(shouldShowChangelogAuto('a'), true);
});

test('storage restrictions leave the manual changelog available', t => {
  mockStorage(t, {
    get localStorage() { throw Error('Storage blocked'); }
  });
  assert.equal(shouldShowChangelogAuto('a'), false);
  assert.doesNotThrow(() => markChangelogSeen('a'));
});
