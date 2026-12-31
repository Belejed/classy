import test from 'node:test';
import assert from 'node:assert/strict';
import { allowedAdmin, features, validSettings } from '../src/utils/aiOffice.js';
import { SUPERADMIN_EMAILS } from '../src/utils/adminEmails.js';
import handler from '../api/ai-office-admin.js';

test('only verified server-listed admins can manage AI',()=>{
  const email = SUPERADMIN_EMAILS[0];
  assert.ok(allowedAdmin({email,email_verified:true}));
  assert.equal(allowedAdmin({email,email_verified:false}),false);
  assert.equal(allowedAdmin({email:'unlisted@example.org',role:'superadmin',email_verified:true}),false);
});

test('AI requires explicit permissions and positive integer budgets',()=>{
  const base = {provider:'dots',enabled:false,monthly_requests:0,monthly_idr:0,
    permissions:Object.fromEntries(Object.keys(features).map(k=>[k,false]))};
  assert.ok(validSettings(base));
  const active = {...base,enabled:true,monthly_requests:100,monthly_idr:50000,permissions:{...base.permissions,tasks:true}};
  assert.ok(validSettings(active));
  for (const change of [{provider:'other'},{monthly_idr:0},{monthly_requests:-1},{monthly_requests:1.5},
    {permissions:base.permissions},{permissions:{...active.permissions,admin:true}}]) {
    assert.equal(validSettings({...active,...change}),false);
  }
});

test('admin API rejects anonymous requests before database access',async()=>{
  for (const method of ['GET','PUT','DELETE']) {
    const res = {setHeader(){},status(code){this.code=code;return this;},json(){}};
    await handler({method,headers:{}},res);
    assert.equal(res.code,method==='DELETE'?405:401);
  }
});

import { monthStart, readSettings, saveSettings, dashboard } from '../server/aiOffice.js';
import statusHandler from '../api/ai-office-status.js';

test('missing settings disable every capability and invalid documents fail closed',()=>{
  const defaults = readSettings({exists:false});
  assert.equal(defaults.enabled,false);
  assert.equal(Object.values(defaults.permissions).some(Boolean),false);
  assert.throws(()=>readSettings({exists:true,data:()=>({...defaults,revision:1,approval_required:false})}));
});

test('settings and audit use one transaction and stale updates cannot overwrite it',async()=>{
  let saved;
  const events=[];
  const db={
    collection:name=>({doc:id=>[name,id]}),
    runTransaction:fn=>fn({
      get:async()=>({exists:!!saved,data:()=>saved}),
      set:(ref,value)=>{assert.deepEqual(ref,['ai_office_settings','global']); saved=value;},
      create:([name],value)=>{assert.equal(name,'ai_office_logs'); events.push(value);}
    })
  };
  const input={...readSettings({exists:false}),monthly_requests:50,approval_required:false};
  const first=await saveSettings(db,input,'admin');
  assert.equal(first.revision,1);
  assert.equal(saved.approval_required,true);
  assert.equal(await saveSettings(db,input,'admin'),null);
  assert.equal(events.length,1);
  assert.equal(events[0].before.monthly_requests,0);
  assert.equal(events[0].after.monthly_requests,50);
});

test('usage month switches at midnight WIB',()=>{
  assert.equal(monthStart(Date.parse('2026-12-31T17:00:00Z')).toISOString(),'2026-12-31T17:00:00.000Z');
  assert.equal(monthStart(Date.parse('2026-12-31T16:59:59Z')).toISOString(),'2026-11-30T17:00:00.000Z');
});

test('usage excludes settings edits and history never exposes snapshots',async()=>{
  const logs={
    where(field,op){ assert.equal(field,'request_at'); assert.equal(op,'>='); return this; },
    aggregate(){return {get:async()=>({data:()=>({requests:1,cost_idr:12})})};},
    orderBy(){return this;},limit(n){assert.equal(n,20);return this;},
    get:async()=>({docs:[{id:'evt',data:()=>({kind:'settings',before:{},created_at:{toDate:()=>new Date(0)}})}]})
  };
  const result=await dashboard({collection:name=>name==='ai_office_logs'?logs:{doc:()=>({get:async()=>({exists:false})})}});
  assert.equal(result.usage.requests,1);
  assert.equal(result.events[0].created_at,new Date(0).toISOString());
  assert.equal('before' in result.events[0],false);
});

test('gateway rejects writes without accessing Firestore',async()=>{
  const res={setHeader(){},status(code){this.code=code;return this;},json(){}};
  await statusHandler({method:'PUT',headers:{}},res);
  assert.equal(res.code,405);
});
