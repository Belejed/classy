function shuffled(items,random) {
  const result=[...items];
  for(let i=result.length-1;i>0;i--) {
    const j=Math.floor(random()*(i+1));
    [result[i],result[j]]=[result[j],result[i]];
  }
  return result;
}

export function groupSizes(total,mode,value) {
  if (!total) return [];
  const limit=Math.max(1,Math.min(total,Math.floor(value)));
  const count=mode==='by_member_count'?Math.ceil(total/limit):limit;
  const small=Math.floor(total/count);
  return Array.from({length:count},(_,i)=>small+Number(i<total%count));
}

export function describeSizes(sizes) {
  const counts=new Map();
  for(const size of sizes) counts.set(size,(counts.get(size)||0)+1);
  return Array.from(counts,([size,n])=>n+' kelompok × '+size+' orang').join(' · ');
}

export function participantId(m) {
  return String(m.userId || m.uid || m.id || m.email?.trim().toLowerCase() || m.studentId || m.nim || m.name || '');
}

export function readDrawHistory(key) {
  try {
    const data=JSON.parse(localStorage.getItem(key));
    if (Array.isArray(data.lastLeaders) && data.rounds.every(round=>round.every(group=>group.every(id=>typeof id==='string'))) &&
        data.leaders.every(row=>typeof row[0]==='string' && Number.isSafeInteger(row[1]) && row[1]>0)) return data;
  } catch { /* No usable history on this device. */ }
  return {rounds:[],leaders:[]};
}

// Keep only the last five team compositions. Leadership totals cover the semester.
export function drawGroups(pool,sizes,assignLeader,history,random=Math.random) {
  const ids=pool.map(participantId);
  const people=new Map(pool.map(m=>[participantId(m),m]));
  const turns=new Map(history.leaders);
  const rounds=history.rounds.slice(0,5).map(groups=>{
    const map=new Map();
    groups.forEach((group,i)=>group.forEach(id=>map.set(id,i)));
    return map;
  });
  // Evenly spreading each old group over k new ones gives a lower bound
  // on repeat pairs, even when the participant list has changed.
  const minimum=(history.rounds[0] || []).reduce((sum,group)=>{
    const n=group.filter(id=>people.has(id)).length;
    const k=sizes.length;
    const q=Math.floor(n/k);
    return sum+k*q*(q-1)/2+(n%k)*q;
  },0);
  const recent=new Set(history.lastLeaders || []);
  const capacities=shuffled(sizes,random);
  // One repeated pair from the last round costs more than all older repeats.
  const priority=1+5*ids.length*ids.length;
  let best;
  const trials=rounds.length ? Math.max(2,Math.min(32,Math.floor(60000/(ids.length**2)))) : 1;
  for(let trial=0;trial<trials;trial++) {
    const order=shuffled(ids,random);
    const groups=sizes.map(()=>[]);
    if(assignLeader) {
      order.sort((a,b)=>(turns.get(a)||0)-(turns.get(b)||0) || Number(recent.has(a))-Number(recent.has(b)));
      shuffled(order.splice(0,groups.length),random).forEach((id,i)=>groups[i].push(id));
    }
    let score=0;
    for(const id of shuffled(order,random)) {
      let choice,lowest=Infinity;
      for(const i of shuffled(groups.keys(),random)) {
        if(groups[i].length>=capacities[i]) continue;
        let cost=0;
        for(let r=0;r<rounds.length;r++) {
          const previous=rounds[r].get(id);
          if(previous===undefined) continue;
          for(const peer of groups[i]) {
            if(rounds[r].get(peer)===previous) cost+=r===0?priority:5-r;
          }
        }
        if(cost<lowest) {lowest=cost;choice=i;}
        if(!cost) break;
      }
      groups[choice].push(id);
      score+=lowest;
    }
    if(!best || score<best.score) best={groups,score};
    if(!score) break;
  }
  if(assignLeader) for(const [id] of best.groups) turns.set(id,(turns.get(id)||0)+1);
  return {
    teams:best.groups.map(group=>group.map(id=>people.get(id))),
    repeats:Math.floor(best.score/priority),minimum,
    history:{rounds:[best.groups,...history.rounds.slice(0,4)],leaders:[...turns],
      lastLeaders:assignLeader ? best.groups.map(g=>g[0]) : [...recent]}
  };
}
