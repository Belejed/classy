import test from 'node:test';
import assert from 'node:assert/strict';
import {inspectDirectory} from '../scripts/check_classy_directory.mjs';

test('preflight counts conflicts across classes, preserving leading zeroes and pending status',()=>{
  const a={userId:'a',studentId:'0012'};
  const data=[{id:'1',members:[a,{uid:'b',nim:'012',status:'pending'}]},
    {id:'2',semesterCount:2,activeSemester:2,members:[a,{uid:'c',nim:'0012'},{uid:'d',nim:'012'}]}];
  assert.deepEqual(inspectDirectory(data),{classes:2,semesters:3,memberships:5,missingUid:0,
    missingNim:0,duplicateMemberships:0,conflictingNims:1,uniqueNims:1});
  assert.throws(()=>inspectDirectory([]));
  assert.throws(()=>inspectDirectory([data[0],data[0]]));
  assert.throws(()=>inspectDirectory([{...data[0],activeSemester:2}]));
});

test('server sends only normalized NIM to the configured Supabase service',async()=>{
  const {supabaseNimUid}=await import('../server/nimDirectory.js');
  const env={CLASSY_SUPABASE_URL:'https://klnemjadmcuetdpulzkf.supabase.co',CLASSY_SUPABASE_SECRET_KEY:'sb_secret_test'};
  const mock=async(url,opts)=>{
    assert.equal(url.href,'https://klnemjadmcuetdpulzkf.supabase.co/rest/v1/rpc/classy_v2_find_nim');
    assert.deepEqual(JSON.parse(opts.body),{p_nim:'0012'});
    assert.equal(opts.redirect,'error');
    return Response.json({fresh:true,uid:'firebase-uid'});
  };
  assert.equal(await supabaseNimUid('0012',env,mock),'firebase-uid');
  assert.equal(await supabaseNimUid('0012',env,async()=>Response.json({fresh:true,uid:null})),null);
  await assert.rejects(supabaseNimUid('0012',{...env,CLASSY_SUPABASE_URL:'https://other.supabase.co'},mock),/directory-missing/);
  await assert.rejects(supabaseNimUid('0012',{},mock),/directory-missing/);
  await assert.rejects(supabaseNimUid('0012',env,async()=>new Response('',{status:403})),/directory-read/);
  await assert.rejects(supabaseNimUid('0012',env,async()=>Response.json({})),/directory-read/);
});

test('hybrid uses the shared directory, refreshes expired snapshots and falls back on outage',async()=>{
  const {hybridDirectory,projectRooms}=await import('../server/nimDirectory.js');
  const rooms=[{id:'class1',name:'Demo',owner_id:'a',members:[
    {userId:'a',nim:'0012',email:'private@example.org',phone:'private'},
    {userId:'p',nim:'9910',status:'pending'}]}];
  const snapshot=projectRooms(rooms);
  assert.equal(snapshot[0].active_semester,1);
  assert.deepEqual(Object.keys(snapshot[0].members[0]).sort(),['firebase_uid','nim','role']);
  assert.equal(snapshot[0].members.length,1);
  assert.throws(()=>projectRooms([]));
  const env={CLASSY_SUPABASE_SECRET_KEY:'sb_secret_test'};
  let loads=0,writes=0;
  const load=async()=>{
    loads++;
    const index=new Map([['0012','a']]);
    index.snapshot={rooms,at:new Date().toISOString()};
    return index;
  };
  const lookup=hybridDirectory(load,env,async(url,options)=>{
    if (url.pathname.endsWith('publish_directory')) {
      writes++;
      assert.deepEqual(JSON.parse(options.body).p_rooms,snapshot);
      return Response.json(true);
    }
    if (JSON.parse(options.body).p_nim==='9912') return Response.json({fresh:true,uid:null});
    if (JSON.parse(options.body).p_nim==='0013') return Response.json({fresh:true,uid:'other'});
    return Response.json({fresh:false,uid:null});
  });
  assert.equal(await lookup({},'9912'),null);
  assert.equal(await lookup({},'0013'),'other');
  assert.equal(loads,0);
  assert.deepEqual(await Promise.all([lookup({},'0012'),lookup({},'0012')]),['a','a']);
  assert.equal(writes,1);
  const offline=hybridDirectory(load,env,async()=>new Response('',{status:503}));
  assert.equal(await offline({},'0012'),'a');
  assert.equal(loads,2);
});
