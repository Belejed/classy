import test from 'node:test';
import assert from 'node:assert/strict';
import {groupSizes,describeSizes,drawGroups} from '../src/utils/groupDraw.js';

test('group count and maximum group size respect the selection and leave no remainder',()=>{
  for(let n=1;n<=120;n++) for(let k=1;k<=20;k++) {
    for(const mode of ['by_member_count','by_group_count']) {
      const sizes=groupSizes(n,mode,k);
      assert.equal(sizes.reduce((a,b)=>a+b,0),n);
      assert.ok(Math.min(...sizes)>=1 && Math.max(...sizes)-Math.min(...sizes)<=1);
      if(mode==='by_member_count') assert.ok(Math.max(...sizes)<=k);
      else assert.equal(sizes.length,Math.min(n,k));
    }
  }
  assert.equal(describeSizes(groupSizes(36,'by_group_count',5)),'1 kelompok × 8 orang · 4 kelompok × 7 orang');
  assert.deepEqual(groupSizes(0,'by_group_count',0),[]);
});

function seededRandom(seed) {
  return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
}

for(const [n,k] of [[12,4],[36,5],[13,4]]) {
  test(n+' students rotate leaders and minimize teammates from the previous draw',()=>{
    const random=seededRandom(n);
    const pool=Array.from({length:n},(_,i)=>({userId:'p'+i}));
    const sizes=groupSizes(n,'by_group_count',k);
    let history={rounds:[],leaders:[]};
    for(let i=0;i<15;i++){
      const draw=drawGroups(pool,sizes,true,history,random);
      assert.deepEqual(new Set(draw.teams.flat()),new Set(pool));
      assert.deepEqual(draw.teams.map(t=>t.length).sort(),[...sizes].sort());
      const counts=new Map(draw.history.leaders);
      const turns=pool.map(m=>counts.get(m.userId)||0);
      assert.ok(Math.max(...turns)-Math.min(...turns)<=1);
      assert.ok(draw.history.lastLeaders.every(id=>!history.lastLeaders?.includes(id)));
      assert.equal(draw.history.lastLeaders.length,k);
      if(i>0) {
        const repeated=draw.history.rounds[0].reduce((sum,group)=>sum+history.rounds[0].reduce((s,old)=>{
          const same=group.filter(id=>old.includes(id)).length;
          return s+same*(same-1)/2;
        },0),0);
        assert.equal(draw.repeats,repeated);
        assert.equal(repeated,Math.max(0,n-k*k));
        assert.equal(draw.minimum,repeated);
      }
      history=draw.history;
      assert.ok(history.rounds.length<=5);
    }
    const next=drawGroups(pool.slice(1),groupSizes(n-1,'by_member_count',3),false,history,random);
    assert.deepEqual(next.history.leaders,history.leaders);
    assert.ok(!next.teams.flat().includes(pool[0]));
  });
}
