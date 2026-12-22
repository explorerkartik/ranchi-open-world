// World metres, north = -Z.
export function nearestPickup(items, x, z) {
  let goal = null,
    distance = Infinity;
  for (const item of items) {
    if (item.got) continue;
    const d = Math.hypot(item.x - x, item.z - z);
    if (d < distance) {
      distance = d;
      goal = item;
    }
  }
  return goal && { goal, distance };
}
export function project(dx, dz, yaw, scale = 1) {
  const c = Math.cos(yaw),
    s = Math.sin(yaw);
  return [(dx * c - dz * s) * scale, (dx * s + dz * c) * scale];
}
export function compass(x, y) {
  return ['↑', '↗', '→', '↘', '↓', '↙', '←', '↖'][(Math.round((Math.atan2(x, -y) * 4) / Math.PI) + 8) % 8];
}
// Keep a first pickup within sight and sample the other road segments without replacement.
export function placePickups(candidates, spawn, count, random = Math.random) {
  const pool = candidates
    .map((p) => ({ ...p, d: Math.hypot(p.x - spawn.x, p.z - spawn.z) }))
    .filter((p) => p.d >= 21 && p.d < 690)
    .sort((a, b) => a.d - b.d);
  const selected = [];
  if (!pool.length) return selected;
  selected.push(pool.splice(0, 1)[0]);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  for (const gap of [55, 26, 10, 3]) {
    for (const p of pool) {
      if (selected.length === count) return selected;
      if (selected.every((q) => Math.hypot(q.x - p.x, q.z - p.z) > gap)) selected.push(p);
    }
  }
  return selected;
}
// Route only over segments that the map renderer actually draws.
// A reverse search is reused as the player moves, including after missed turns.
const metres = (a,b) => Math.hypot(a.x-b.x,a.z-b.z);
function snap(segments,p,range,allowed) {
  let best, score=Infinity;
  for (const s of segments) {
    const {A:a,B:b}=s;
    if(!a || !b || a===b) continue;
    if(allowed && (!allowed.has(a)||!allowed.has(b))) continue;
    const dx=b.x-a.x, dz=b.z-a.z;
    const t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.z-a.z)*dz)/(dx*dx+dz*dz||1)));
    const x=a.x+t*dx,z=a.z+t*dz;
    const dy=(a.y||0)+t*((b.y||0)-(a.y||0))-(p.level||0);
    const d=Math.hypot(x-p.x,z-p.z);
    if(Math.abs(dy)>2 || d>(range??s.width/2+4) || d+3*Math.abs(dy)>=score) continue;
    score=d+3*Math.abs(dy);
    best={x,z,s,t};
  }
  return best;
}

export function roadRouter(groups,nearby) {
  const all=[];
  for(const group of groups) for(const s of group) {
    const {A:a,B:b}=s;
    if(!a || !b || a===b) continue;
    all.push(s);
    if(!(s.oneway<0)) (b.incoming??=[]).push(a);
    if(!(s.oneway>0)) (a.incoming??=[]).push(b);
  }
  // Restrict mission markers to the two-way reachable part of the city.
  const hub=snap(all,{x:1401,z:-2964},250)?.s.A;
  function flood(reverse) {
    const seen=new Set(hub?[hub]:[]);
    for(const n of seen) {
      if(reverse) {for(const a of n.incoming||[]) seen.add(a);}
      else for(const a of n.adj.keys()) if(a.incoming?.includes(n)) seen.add(a);
    }
    return seen;
  }
  const core=flood(true);
  const forward=flood(false);
  for(const n of core) if(!forward.has(n)) core.delete(n);
  const main=all.filter(s=>core.has(s.A)&&core.has(s.B)&&s.A.y<=.6&&s.B.y<=.6);
  function marker(x,z) {return snap(main,{x,z},250,core);}
  let goal, end, previous, cached;
  const cost=new Map(), next=new Map();
  function search(target) {
    goal={x:target.x,z:target.z};
    previous=null;
    cost.clear();
    next.clear();
    end=target.roadPoint || snap(nearby(goal.x,goal.z),goal);
    if(!end) return;
    heap.length=0;
    settled.clear();
    if(!(end.s.oneway<0)||end.t===0) relax(end.s.A,metres(end,end.s.A),end);
    if(!(end.s.oneway>0)||end.t===1) relax(end.s.B,metres(end,end.s.B),end);
  }
  // Resume Dijkstra only when a new starting street lies beyond the explored area.
  const heap=[], settled=new Set();
  function relax(n,d,to) {
    if(d>=(cost.get(n)??Infinity)) return;
    cost.set(n,d);
    next.set(n,to);
    let i=heap.length;
    while(i && heap[(i-1)>>1].d>d) {
      heap[i]=heap[(i-1)>>1];
      i=(i-1)>>1;
    }
    heap[i]={n,d};
  }
  function expand() {
    const {n,d}=heap[0], tail=heap.pop();
    if(heap.length) {
      let i=0;
      while(2*i+1<heap.length) {
        let j=2*i+1;
        if(j+1<heap.length && heap[j+1].d<heap[j].d) j++;
        if(heap[j].d>=tail.d) break;
        heap[i]=heap[j];
        i=j;
      }
      heap[i]=tail;
    }
    if(settled.has(n)) return;
    settled.add(n);
    for(const a of n.incoming||[]) relax(a,d+metres(n,a),n);
  }
  function route(player,target) {
    if(!goal || goal.x!==target.x || goal.z!==target.z) search(target);
    if(!end) return [];
    const local=nearby(player.x,player.z);
    const start=snap(local,player,undefined,core) || snap(local,player);
    if(!start) return [];
    if(previous && previous.s===start.s && metres(previous,start)<.75) return cached;
    previous=start;
    cached=[];
    const {A:a,B:b,oneway}=start.s;
    let best=Infinity,via;
    function offer(n) {
      while(n!==end && !settled.has(n) && heap.length && heap[0].d<best) expand();
      if(n!==end && !settled.has(n)) return;
      const d=metres(start,n)+(n===end?0:cost.get(n)??Infinity);
      if(d<best){best=d;via=n;}
    }
    if(start.s===end.s && !(oneway*(end.t-start.t)<0)) offer(end);
    if(!(oneway>0)||start.t===0) offer(a);
    if(!(oneway<0)||start.t===1) offer(b);
    if(!via) return cached;
    cached.push(start);
    for(let n=via;n;n=next.get(n)) if(metres(cached.at(-1),n)>.001) cached.push(n);
    return cached;
  }
  route.marker=marker;
  return route;
}

export function traceRoute(ctx,path,x,z,yaw,scale) {
  if(path.length<2) return;
  ctx.save();
  ctx.lineJoin='round';
  ctx.lineCap='round';
  ctx.beginPath();
  for(const [i,p] of path.entries()) {
    const q=project(p.x-x,p.z-z,yaw,scale);
    if(i===0) ctx.moveTo(...q);
    else ctx.lineTo(...q);
  }
  ctx.strokeStyle='#241b13';
  ctx.lineWidth=6;
  ctx.stroke();
  ctx.strokeStyle='#ffb23c';
  ctx.lineWidth=3.5;
  ctx.stroke();
  ctx.restore();
}

export function guidance(path,heading) {
  if(!path.length) return 'No road route';
  if(path.length===1) return 'Arrive · 0 m';
  const bearing=(a,b)=>Math.atan2(b.x-a.x,a.z-b.z);
  const angle=v=>Math.atan2(Math.sin(v),Math.cos(v));
  const turn=v=>Math.abs(v)>2.55?'↶ U-turn':v>0?'→ Right':'← Left';
  const label=(word,d)=>word+' · '+Math.round(d)+' m';
  // Project against the vehicle axis even while the player pans the camera.
  const initial=angle(bearing(path[0],path[1])+heading);
  if(Math.abs(initial)>.95) return label(turn(initial),0);
  let d=0;
  for(let i=1;i<path.length;i++) {
    const a=path[i-1], b=path[i], c=path[i+1];
    d+=metres(a,b);
    if(!c) return label(d<8?'Arrive':'↑ Straight',d);
    const delta=angle(bearing(b,c)-bearing(a,b));
    if(Math.abs(delta)>.58) return label(turn(delta),d);
  }
}

function routeArrow(ctx,path,x,z,yaw,scale) {
  let remaining=32/scale;
  for(let i=1;i<path.length;i++) {
    const a=path[i-1], b=path[i], length=metres(a,b);
    if(remaining>length) {remaining-=length;continue;}
    const t=remaining/length;
    const [dx,dz]=project(b.x-a.x,b.z-a.z,yaw,scale);
    ctx.save();
    ctx.translate(...project(a.x-x+t*(b.x-a.x),a.z-z+t*(b.z-a.z),yaw,scale));
    ctx.rotate(Math.atan2(dz,dx));
    ctx.beginPath();
    ctx.moveTo(9,0);ctx.lineTo(-7,-8);ctx.lineTo(-4,0);ctx.lineTo(-7,8);ctx.closePath();
    ctx.fillStyle='#ffbf5c';
    ctx.strokeStyle='#211606';
    ctx.lineWidth=2;
    ctx.fill();ctx.stroke();
    ctx.restore();
    break;
  }
}

export function drawGuidance(ctx, px, pz, yaw, scale, items, element, path=[], heading=yaw) {
  const target = nearestPickup(items, px, pz),
    radius = ctx.canvas.width / 2;
  const north = project(0, -1, yaw, radius - 17);
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#0b1a20';
  ctx.beginPath();
  ctx.arc(...north, 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.font = 'bold 19px sans-serif';
  ctx.fillStyle = '#faf5e4';
  ctx.fillText('N', ...north);
  if (!target) {
    element.textContent = 'Complete';
    ctx.restore();
    return;
  }
  traceRoute(ctx,path,px,pz,yaw,scale);
  routeArrow(ctx,path,px,pz,yaw,scale);
  const label=guidance(path,heading);
  if(element.textContent!==label) element.textContent=label;
  ctx.restore();
}
// Segment intersection in plan view. Ignore roofs below the camera ray.
export function cameraFraction(from, to, boxes) {
  const dx = to.x - from.x,
    dz = to.z - from.z,
    len = Math.hypot(dx, dz);
  if (len < 0.1) return 1;
  let fraction = 1;
  for (const b of boxes) {
    if (
      b.tree ||
      b.x0 > Math.max(from.x, to.x) ||
      b.x1 < Math.min(from.x, to.x) ||
      b.z0 > Math.max(from.z, to.z) ||
      b.z1 < Math.min(from.z, to.z)
    )
      continue;
    const p = b.pts;
    for (let j = 0, i = p.length - 2; j < p.length; i = j, j += 2) {
      const vx = p[j] - p[i],
        vz = p[j + 1] - p[i + 1],
        den = dx * vz - dz * vx;
      if (Math.abs(den) < 1e-7) continue;
      const ax = p[i] - from.x,
        az = p[i + 1] - from.z;
      const t = (ax * vz - az * vx) / den,
        u = (ax * dz - az * dx) / den;
      if (t > 0.01 && t < fraction && u >= 0 && u <= 1 && from.y + t * (to.y - from.y) < b.h + 0.25)
        fraction = Math.max(0.035, t - 0.34 / len);
    }
  }
  return fraction;
}
