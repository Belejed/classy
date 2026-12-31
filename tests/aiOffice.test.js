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
