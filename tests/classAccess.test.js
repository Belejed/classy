import test from 'node:test';
import assert from 'node:assert/strict';
import {membership} from '../server/classAccess.js';
import upload from '../api/upload-drive.js';
import check from '../api/check-drive-file.js';
import email from '../api/send-email.js';
import trash from '../api/trash-drive-file.js';
import tidy from '../api/tidy-drive.js';
import cron from '../api/cron-class-reminders.js';

test('class access requires approved membership or ownership, tied to a verified UID', () => {
  const room = {owner_id:'owner',members:[{userId:'student',role:'student'}, {userId:'pending',status:'pending'}]};
  assert.equal(membership(room,{uid:'student'}).role,'student');
  assert.equal(membership(room,{uid:'owner'}).owner,true);
  assert.equal(membership(room,{uid:'pending'}),null);
  assert.equal(membership(room,{uid:'stranger'}),null);
  assert.equal(membership({...room,description:'{"isBlocked":true}'},{uid:'owner'}),null);
});

test('unauthenticated requests stop before Drive and email operations', async () => {
  for (const handler of [upload,check,email,trash,tidy,cron]) {
    const res = {setHeader(){},status(code){this.code=code;return this;},json(){}};
    await handler({headers:{},method:'POST',body:{}}, res);
    assert.ok([401,403].includes(res.code));
  }
});
