// Distances are in map metres. Keep traffic lanes and bridge geometry untouched.
const length = s => Math.hypot(s.x2-s.x1,s.z2-s.z1);
const ground = s => s.cls<=2 && s.y1==null && !s.round && !s.circle && !s.plaza;
const key = (x,z) => Math.round(x*100)+','+Math.round(z*100);

export function clearApproaches(segments) {
  const graph=new Map(), ramps=[], high=new Set();
  function link(s,rev) {
    const [x,z,X,Z]=rev?[s.x2,s.z2,s.x1,s.z1]:[s.x1,s.z1,s.x2,s.z2];
    const d=length(s), id=key(x,z);
    if(!graph.has(id)) graph.set(id,[]);
    graph.get(id).push({s,rev,d,x:X,z:Z,dx:(X-x)/d,dz:(Z-z)/d});
  }
  for(const s of segments) {
    if(s.y1!=null && s.cls<=2) {
      // Short culverts never reach the flyover deck. Include joined spans.
      if(Math.max(s.y1,s.y2)>=5.79) high.add(s.way);
      if(s.y1<.001 || s.y2<.001) ramps.push(s);
    } else if(ground(s) && length(s)>.01) {
      link(s,false);
      link(s,true);
    }
  }
  const traces=[];
  for(const ramp of ramps) {
    if(!high.has(ramp.way)) continue;
    const rev=ramp.y1<.001;
    const x=rev?ramp.x1:ramp.x2,z=rev?ramp.z1:ramp.z2;
    const sign=(rev?-1:1)/length(ramp);
    const start={x,z,dx:sign*(ramp.x2-ramp.x1),dz:sign*(ramp.z2-ramp.z1),s:ramp};
    function next(prev) {
      return (graph.get(key(prev.x,prev.z))||[]).filter(e=>e.s!==prev.s)
        .map(e=>({...e,score:e.dx*prev.dx+e.dz*prev.dz}))
        .filter(e=>e.score>.45 && !!e.s.ring===!!ramp.ring)
        .sort((a,b)=>b.score-a.score);
    }
    let entries=next(start);
    // Merging two carriageways moves their shared endpoint sideways by up to 10 m.
    if(!entries.length) {
      let nearest=12;
      for(const group of graph.values()) {
        const {s,rev}=group[0];
        const X=rev?s.x2:s.x1,Z=rev?s.z2:s.z1;
        const gap=Math.hypot(X-x,Z-z);
        if(gap>=nearest)continue;
        const candidates=next({...start,x:X,z:Z});
        if(candidates.length){entries=candidates;nearest=gap;}
      }
    }
    // Where a surveyed approach ends early (roundabout, map edge or gap),
    // clip any remaining aligned ground divider in the forward strip only.
    function clearGap(prev,left,seen) {
      for(const s of segments) {
        if(!ground(s) || seen.has(s) || s.serviceSide || !!s.ring!==!!ramp.ring)continue;
        const x=s.x1-prev.x,z=s.z1-prev.z;
        if(Math.abs(x)>left+75 || Math.abs(z)>left+75)continue;
        const d=length(s),u=(s.x2-s.x1)/d,v=(s.z2-s.z1)/d;
        const dot=u*prev.dx+v*prev.dz;
        if(Math.abs(dot)<.9)continue;
        const t=x*prev.dx+z*prev.dz;
        const far=t+d*dot;
        if(Math.max(t,far)<=0 || Math.min(t,far)>=left)continue;
        const k=Math.max(0,Math.min(d,(left/2-t)/dot));
        if(Math.abs((x+k*u)*prev.dz-(z+k*v)*prev.dx)>12)continue;
        const cut=Math.max(0,Math.min(d,(left-t)/dot));
        if(dot>0)s.keepFrom=Math.max(s.keepFrom??0,cut);
        else s.keepTo=Math.min(s.keepTo??d,cut);
      }
    }
    if(!entries.length)clearGap(start,200,new Set());
    for(let edge of entries) {
      let left=200, last=start;
      const seen=new Set();
      while(edge && left>0 && !seen.has(edge.s)) {
        const {s,d,rev}=edge;
        seen.add(s);
        last=edge;
        const cut=Math.min(d,left);
        if(rev) s.keepTo=Math.min(s.keepTo??d,d-cut);
        else s.keepFrom=Math.max(s.keepFrom??0,cut);
        left-=cut;
        const options=next(edge);
        edge=options.find(e=>e.s.way===s.way) || options[0];
      }
      if(left>0) clearGap(last,left,seen);
      traces.push({way:ramp.way,x,z,cleared:200-left});
    }
  }
  return traces;
}

// Resolve shared ground dividers before drawing or computing collisions.
// Way labels, survey direction and yellow-road class can change along a street.
export function alignMedians(segments, nearby) {
  const eligible=s=>ground(s) && !s.serviceSide && s.way!==247 && s.width>=8 && length(s)>.2;
  const roads=segments.filter(eligible);
  const rank=new Map(roads.map((s,i)=>[s,i]));
  for(const s of roads) {
    const d=length(s), dx=(s.x2-s.x1)/d,dz=(s.z2-s.z1)/d;
    const x=(s.x1+s.x2)/2,z=(s.z1+s.z2)/2;
    let best;
    for(const side of [-1,1]) for(const r of nearby(x-side*dz*10,z+side*dx*10)) {
      if(r===s || !rank.has(r) || !!s.ring!==!!r.ring) continue;
      const u=r.x2-r.x1,v=r.z2-r.z1,dot=u*dx+v*dz;
      if(Math.abs(dot)<.94*length(r)) continue;
      const t=((x-r.x1)*dx+(z-r.z1)*dz)/dot;
      if(t<-.001 || t>1.001) continue;
      const gap=(r.z1+t*v-z)*dx-(r.x1+t*u-x)*dz;
      if(Math.abs(gap)>21 || (best && Math.abs(gap)>=Math.abs(best.gap))) continue;
      best={gap,slope:(v*dx-u*dz)/dot};
    }
    if(!best) continue;
    const a=best.gap/2-d*best.slope/4,b=best.gap/2+d*best.slope/4;
    s.median={...s,x1:s.x1-a*dz,z1:s.z1+a*dx,x2:s.x2-b*dz,z2:s.z2+b*dx};
    const ratio=length(s.median)/d;
    if(s.keepFrom!=null)s.median.keepFrom=s.keepFrom*ratio;
    if(s.keepTo!=null)s.median.keepTo=s.keepTo*ratio;
  }

  // Process longer spans first so split ways cannot erase a longer continuation.
  // Index accepted spans globally, including those across rendering tile edges.
  const cells=new Map();
  roads.sort((a,b)=>length(b)-length(a) || (a.way??Infinity)-(b.way??Infinity) || rank.get(a)-rank.get(b));
  for(const s of roads) {
    const m=s.median||s,d=length(m),dx=(m.x2-m.x1)/d,dz=(m.z2-m.z1)/d;
    let lo=m.keepFrom??0,hi=m.keepTo??d;
    const keys=[];
    for(let i=Math.floor((Math.min(m.x1,m.x2)-7)/32);i<=Math.floor((Math.max(m.x1,m.x2)+7)/32);i++)
      for(let j=Math.floor((Math.min(m.z1,m.z2)-7)/32);j<=Math.floor((Math.max(m.z1,m.z2)+7)/32);j++)
        keys.push(i+','+j);
    for(const q of new Set(keys.flatMap(k=>cells.get(k)||[]))) {
      if(!!s.ring!==!!q.ring || Math.abs(dx*q.dx+dz*q.dz)<.94) continue;
      const x=q.x-m.x1,z=q.z-m.z1;
      const start=x*dx+z*dz,end=start+q.len*(dx*q.dx+dz*q.dz);
      const a=Math.max(lo,Math.min(start,end)),b=Math.min(hi,Math.max(start,end));
      if(b-a<.01) continue;
      const t=((a+b)/2-start)/(dx*q.dx+dz*q.dz);
      if(Math.abs((z+t*q.dz)*dx-(x+t*q.dx)*dz)>12) continue;
      if(a-lo<.2) lo=b;
      else if(hi-b<.2) hi=a;
    }
    if(hi-lo<.2){s.noMedian=true;continue;}
    if(lo>0)m.keepFrom=lo;
    if(hi<d)m.keepTo=hi;
    const span={x:m.x1+lo*dx,z:m.z1+lo*dz,dx,dz,len:hi-lo,ring:s.ring};
    for(const k of keys) {
      if(!cells.has(k))cells.set(k,[]);
      cells.get(k).push(span);
    }
  }
}
