import test from 'node:test';
import assert from 'node:assert/strict';
import {profileFields,progressFor} from '../src/utils/profile.js';

test('only optional presentation fields can be shared',()=>{
  const fields=profileFields({email:'private',phoneNumber:'123',studentId:'42',tasks:[1],role:'komti',
    bio:' halo ',photo:'https://example.org/image',cover:'data:image/svg+xml,test'});
  assert.deepEqual(Object.keys(fields).sort(),['avatar','bio','cover','photo','program','sky','year']);
  assert.equal(fields.bio,'halo');
  assert.equal(fields.photo,'');
  assert.equal(fields.cover,'');
});

test('progress counts group work, excludes unknown times and future deadlines',()=>{
  const task={dueDate:'2020-01-01',dueTime:'08:00'};
  const tasks=[task,{dueDate:'2099-01-01'},...[{groupMembers:['a'],submittedAt:'2020-01-01T08:00:30'},
    {userId:'a',submittedAt:'2020-01-01T08:01:00'},{userId:'a'}].map(sub=>({...task,submissions:[sub]}))];
  assert.deepEqual(progressFor(tasks,{uid:'a'}),{submitted:3,timed:2,punctual:1,missed:1});
});
