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
async function run(nim,password,request,resolve=async()=>account,newPassword) {
  const response={setHeader(){},status(code){this.code=code;return this},json(body){return [this.code,body]}};
  return createHandler(resolve,request)({method:'POST',headers:{'content-type':'application/json'},body:{nim,password,newPassword}},response);
}

const temporary='CL-'+'a'.repeat(22);

test('public identifiers never sign in or send an automatic email',async()=>{
  const unexpected=async()=>assert.fail('Unexpected request');
  assert.deepEqual(await run('00123','00123',unexpected,unexpected),[400,{ok:false}]);
  assert.deepEqual(await run('00124','123456',unexpected,unexpected),[400,{ok:false}]);
});
test('activation verifies the temporary password again and changes only the same account',async()=>{
  const proof={localId:'a',idToken:'mock'};
  const calls=[];
  const request=async(action,body)=>{
    calls.push([action,body]);
    return action==='signInWithPassword'?proof:{localId:'a'};
  };
  assert.deepEqual(await run('00128',temporary,request),[200,{changeRequired:true}]);
  assert.deepEqual(await run('00128',temporary,request,undefined,'personal-test'),[200,{email:account.email}]);
  assert.deepEqual(calls.map(([name])=>name),['signInWithPassword','signInWithPassword','update']);
  assert.deepEqual(calls[2][1],{idToken:'mock',password:'personal-test',returnSecureToken:false});
  assert.deepEqual(await run('00129',temporary,async()=>null,undefined,'personal-test'),[401,{ok:false}]);
  assert.deepEqual(await run('00130',temporary,request,undefined,'short'),[400,{ok:false}]);
  assert.deepEqual(await run('00131','private',request,undefined,'personal-test'),[400,{ok:false}]);
});

test('only successful Firebase password verification for the same UID resolves login',async()=>{
  for (const result of [null,{localId:'a'},{localId:'b',idToken:'test'},{localId:'a',idToken:'test',mfaPendingCredential:'pending'}]) {
    assert.deepEqual(await run('00125','private',async()=>result),[401,{ok:false}]);
  }
  assert.deepEqual(await run('00125','private',async()=>({localId:'a',idToken:'test'})),[200,{email:account.email}]);
});
test('temporary password attempts are limited',async()=>{
  for(let i=0;i<8;i++) await run('00127',temporary,async()=>({}));
  assert.deepEqual(await run('00127',temporary,async()=>({})),[429,{ok:false}]);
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

test('directory reads only member fields and checks all pages for duplicate NIMs',async t=>{
  const {initializeApp,deleteApp}=await import('firebase-admin/app');
  const {default:handler}=await import('../api/nim-login.js');
  const app=initializeApp({projectId:'demo-classy',credential:{
    getAccessToken:async()=>({access_token:'mock',expires_in:3600})
  }},'login');
  t.after(()=>deleteApp(app));
  const pages=[];
  t.mock.method(globalThis,'fetch',async url=>{
    assert.equal(url.searchParams.get('mask.fieldPaths'),'members');
    const page=url.searchParams.get('pageToken');
    pages.push(page);
    const fields={studentId:{stringValue:'00098'},userId:{stringValue:page?'b':'a'}};
    const members={arrayValue:{values:[{mapValue:{fields}}]}};
    return Response.json({documents:[{fields:{members}}],nextPageToken:page?undefined:'page2'});
  });
  const res={setHeader(){},status(code){this.code=code;return this},json(){return this.code}};
  const status=await handler({method:'POST',headers:{'content-type':'application/json'},body:{nim:'00098',password:'dummy'}},res);
  assert.deepEqual(pages,[null,'page2']);
  assert.equal(status,401);
});

test('concurrent logins share one directory read and back off for a minute on quota errors',async()=>{
  const {directoryCache}=await import('../api/nim-login.js');
  let now=0, reads=0;
  const cached=directoryCache(async()=>{
    reads++;
    if (reads===2) throw Error('directory-quota');
    return new Map([['0012',String(reads)]]);
  },()=>now);
  await Promise.all(Array.from({length:30},()=>cached()));
  assert.equal(reads,1);
  now=60000;
  await assert.rejects(cached(),/directory-quota/);
  now+=59999;
  await assert.rejects(cached(),/directory-quota/);
  assert.equal(reads,2);
  now++;
  assert.equal((await cached()).get('0012'),'3');
});

test('local shortcuts are separate from class records and never handle activation',async()=>{
  const {rememberDeviceLogin,deviceLoginEmail}=await import('../src/utils/nim.js');
  const rows=new Map([['classy_user_nim_old@example.org','0098']]);
  const storage={get length(){return rows.size},key:i=>[...rows.keys()][i],
    getItem:key=>rows.get(key),setItem:(key,value)=>rows.set(key,value)};
  assert.equal(deviceLoginEmail('0098','personal',storage),'old@example.org');
  assert.equal(rememberDeviceLogin(' 007.a ','Demo@Example.org',storage),true);
  assert.equal(deviceLoginEmail('007.A','personal',storage),'demo@example.org');
  assert.equal(deviceLoginEmail('007.A','007.a',storage),'');
  assert.equal(deviceLoginEmail('007.A','123456',storage),'');
  assert.equal(rememberDeviceLogin('0099','demo@example.org',storage),true);
  assert.equal(deviceLoginEmail('007.A','personal',storage),'');
  assert.equal(deviceLoginEmail('0099','personal',storage),'demo@example.org');
  assert.equal(rows.size,2);
  assert.equal(rememberDeviceLogin('0099','demo@example.org',{getItem(){throw Error()}}),false);
});
