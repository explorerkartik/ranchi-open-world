// Two mapped carriageways can represent one street. Match opposite ways
// by their ends and sampled course, keeping crossings and flyovers separate.
function measure(p) {
  const lengths = [0];
  for (let i=2; i<p.length; i+=2)
    lengths.push(lengths.at(-1)+Math.hypot(p[i]-p[i-2],p[i+1]-p[i-1]));
  const length = lengths.at(-1);
  function at(f) {
    let lo=0, hi=lengths.length-1;
    while (hi-lo>1) {
      const mid=(lo+hi)>>1;
      if (lengths[mid]<f*length) lo=mid;
      else hi=mid;
    }
    const t=(f*length-lengths[lo])/(lengths[hi]-lengths[lo] || 1);
    return [0,1].map(k => p[2*lo+k]*(1-t)+p[2*hi+k]*t);
  }
  return {length,lengths,at};
}

export function combineRoads(roads,names,locked) {
  // Resolve main routes first so new local-street and bridge joins never
  // move an existing Ring Road vertex.
  return pairWays(pairWays(roads,names,false,locked),names,true,locked);
}

function pairWays(roads,names,localPass,locked) {
  const bins=new Map(), moved=new Map(), paired=new Set(), centers=new Map();
  const key=(x,z)=>Math.floor(x/20)+','+Math.floor(z/20);
  const protectedWays=new Set();
  if (locked) for (const road of roads) {
    const p=road[2];
    for(let i=0;i<p.length;i+=2) if(locked.has(p[i]+","+p[i+1])) {
      protectedWays.add(road);
      break;
    }
  }
  const eligible=r=>!protectedWays.has(r) && r[2].length>=4 && (localPass
    ? !r[1] && (r[0]===4 || r[3])
    : !r[3] && r[0]<=3);
  roads.forEach((r,i)=>{
    if (!eligible(r)) return;
    const p=r[2], id=key(p.at(-2),p.at(-1));
    if (!bins.has(id)) bins.set(id,[]);
    bins.get(id).push(i);
  });
  roads.forEach((r,i)=>{
    if (!eligible(r) || paired.has(i)) return;
    const p=r[2];
    if (Math.hypot(p[0]-p.at(-2),p[1]-p.at(-1))<28) return;
    let best, cost=Infinity;
    const a=measure(p);
    for (const x of [-20,0,20]) for (const z of [-20,0,20])
      for (const j of bins.get(key(p[0]+x,p[1]+z)) || []) {
        if (j<=i || paired.has(j) || roads[j][0]!==r[0] || roads[j][1]!==r[1]) continue;
        if (!!roads[j][3] !== !!r[3]) continue;
        if (names[i] && names[j] && names[i]!==names[j]) continue;
        const q=roads[j][2], limit=r[0]===4 ? 7 : (r[1] || names[i] && names[i]===names[j] ? 20 : 13);
        if (Math.hypot(p[0]-q.at(-2),p[1]-q.at(-1))>limit ||
            Math.hypot(p.at(-2)-q[0],p.at(-1)-q[1])>limit) continue;
        const b=measure(q);
        if (Math.abs(a.length-b.length)>a.length*0.12) continue;
        const n=Math.max(4,Math.ceil(a.length/25));
        let sum=0;
        for (let k=0;k<=n;k++) {
          const [ax,az]=a.at(k/n), [bx,bz]=b.at(1-k/n);
          const d=Math.hypot(ax-bx,az-bz);
          if (d>limit) { sum=Infinity; break; }
          sum+=d;
        }
        if (sum<cost) { best={j,b,q}; cost=sum; }
      }
    if (!best) return;
    const {j,b,q}=best;
    paired.add(i);
    paired.add(j);
    const center=[];
    // Keep the original along-road vertices from both sides so that
    // attached side streets still meet a vertex on the new centerline.
    const nodes=[];
    for (const [path,m,reverse] of [[p,a,false],[q,b,true]])
      m.lengths.forEach((d,k)=>nodes.push({f:reverse?1-d/m.length:d/m.length,id:path[2*k]+','+path[2*k+1]}));
    nodes.sort((u,v)=>u.f-v.f);
    let last;
    for (const {f,id} of nodes) {
      const [ax,az]=a.at(f), [bx,bz]=b.at(1-f);
      const pt=moved.get(id) || [(ax+bx)/2,(az+bz)/2];
      if (!last || Math.hypot(pt[0]-last[0],pt[1]-last[1])>0.8) {
        last=pt;
        center.push(...last);
      }
      moved.set(id,last);
    }
    centers.set(i,center);
  });
  // Retain source indices used by the street name table.
  return roads.map((r,i)=>{
    if (localPass && r[1]) return r;
    if (paired.has(i)) return [r[0],r[1],centers.get(i) || [],...(r[3] ? [r[3]] : [])];
    if (r[3]) return r;
    const p=r[2], out=[];
    for (let k=0;k<p.length;k+=2) {
      const pt=moved.get(p[k]+','+p[k+1]);
      out.push(pt?.[0] ?? p[k],pt?.[1] ?? p[k+1]);
    }
    return [r[0],r[1],out];
  });
}

// Metres across both travel lanes, including the central kerb.
export const streetWidths = Object.freeze([10, 10, 9, 8, 8]);

// Gameplay reconstruction along Old Hazaribagh Road. Sample the two source
// carriageways before averaging/merging. Keep the streets underneath connected.
export function kantatoliFlyover(roads) {
  const north=[19132,19387,19396,19395,19409,19134,19135,19450,19451,76,19463,17962,72,19403,19404,19391];
  const south=[19392,19402,19401,17963,19460,19462,19461,19133,19453,19452,19137,19136,19410,19393,19394,19384];
  function trace(ids) {
    const points=[];
    for (const id of ids) {
      const p=roads[id]?.[2];
      if (!p || (points.length && (points.at(-2)!==p[0] || points.at(-1)!==p[1]))) return null;
      points.push(...p.slice(points.length?2:0));
    }
    return measure(points);
  }
  const a=trace(north), b=trace(south);
  if (!a || !b) return null;
  const path=[], n=Math.ceil((a.length+b.length)/48);
  for (let i=0;i<=n;i++) {
    const [x,z]=a.at(i/n), [u,v]=b.at(1-i/n);
    path.push((x+u)/2,(z+v)/2);
  }
  return [2,0,path,1,'Kantatoli Flyover'];
}
