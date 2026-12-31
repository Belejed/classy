import test from 'node:test';
import assert from 'node:assert/strict';
import {createHandler} from '../api/nim-login.js';
import {indexNims,normalizeNim} from '../src/utils/nim.js';

test('NIM preserves leading zeros, ignores pending members and rejects conflicting accounts',()=>{
  assert.equal(normalizeNim(' 0012.a '),'0012.A');
  assert.equal(normalizeNim('a@example.org'),'');
  const members=[{userId:'a',studentId:'0012'},{uid:'a',nim:'0012'},
    {userId:'b',nim:'0012',status:'pending'},{uid:'c',nim:'0034'},{uid:'d',nim:'0034'}];
  const index=indexNims([{members},{members:[members[3]]}]);
  assert.equal(index.get('0012'),'a');
  assert.equal(index.get('0034'),null);
});

const account={uid:'a',email:'demo@example.org'};
async function run(nim,password,request,resolve=async()=>account) {
  const response={setHeader(){},status(code){this.code=code;return this},json(body){return [this.code,body]}};
  return createHandler(resolve,request)({method:'POST',headers:{'content-type':'application/json'},body:{nim,password}},response);
}

test('activation only requests a reset and never discloses account details',async()=>{
  const calls=[];
  const send=async (...args)=>calls.push(args);
  const expected=[200,{activation:true}];
  assert.deepEqual(await run('00123','00123',send),expected);
  assert.deepEqual(await run('00124','00124',send,async()=>null),expected);
  assert.deepEqual(calls,[['sendOobCode',{requestType:'PASSWORD_RESET',email:account.email}]]);
});
test('only successful Firebase password verification for the same UID resolves login',async()=>{
  for (const result of [null,{localId:'a'},{localId:'b',idToken:'test'},{localId:'a',idToken:'test',mfaPendingCredential:'pending'}]) {
    assert.deepEqual(await run('00125','private',async()=>result),[401,{ok:false}]);
  }
  assert.deepEqual(await run('00125','private',async()=>({localId:'a',idToken:'test'})),[200,{email:account.email}]);
});
test('activation retries are limited',async()=>{
  for(let i=0;i<2;i++) await run('00127','00127',async()=>({}));
  assert.deepEqual(await run('00127','00127',async()=>({})),[429,{ok:false}]);
});

test('device fallback uses only unique matching email hints, ignoring UID entries',async()=>{
  const {rememberedEmail}=await import('../src/utils/nim.js');
  const keys=['classy_user_nim_UID','classy_user_nim_demo@example.org','other_user@example.org'];
  const storage={get length(){return keys.length},key:i=>keys[i],getItem:()=> '0012.b'};
  assert.equal(rememberedEmail('0012.B',storage),'demo@example.org');
  assert.equal(rememberedEmail('12.B',storage),'');
  keys.push('classy_user_nim_duplicate@example.org');
  assert.equal(rememberedEmail('0012.B',storage),'');
  assert.equal(rememberedEmail('0012.B',{get length(){throw Error()}}),'');
});

test('Vercel cold start works without synchronous require of ES modules',async()=>{
  const {execFileSync}=await import('node:child_process');
  execFileSync(process.execPath,['--no-experimental-require-module','--input-type=module','-e',
    "await Promise.all(['nim-login','analytics','ai-office-admin'].map(name=>import('./api/'+name+'.js')))"]);
});
