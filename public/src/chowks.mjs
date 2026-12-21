import { combineRoads } from './corridors.mjs';

export function addChowks(m) {
  m.junctions.push(['Plaza Chowk', 2226.9, -2999.7]);
  m.junctions.push(['Kantatoli Chowk',3626,-2248]);
  for (const [name,x,z,angle] of m.labels)
    if (angle != null && /^(Birsa|Vivekanand|Sujata|Anandpuri|Ganesh Narayan Sabu|Baghan|Jagarnath Pur) Chowk$/i.test(name))
      m.junctions.push([name,x,z]);
}

export function chowkSeeds(m) {
  const seeds=[];
  for (const [name,x,z] of [...m.junctions, ['Shaheed Chowk',1401,-2964]].sort(
    (a,b) => Number(/Albert Ekka/.test(b[0]))-Number(/Albert Ekka/.test(a[0])))) {
    // Only collapse duplicate pins for the same place. East Jail Road and
    // the Nucleus Mall junction are distinct turns less than 80 m apart.
    if (!seeds.some(p=>p.name.toLowerCase()===name.toLowerCase() && Math.hypot(p.x-x,p.z-z)<80))
      seeds.push({name,x,z,kind:'chowk'});
  }
  return seeds;
}

export function touches(path,x,z,radius=250) {
  for (let i=2;i<path.length;i+=2) {
    const a=path[i-2]-x, b=path[i-1]-z, u=path[i]-x, v=path[i+1]-z;
    if (Math.min(a,u)>radius || Math.max(a,u)<-radius ||
        Math.min(b,v)>radius || Math.max(b,v)<-radius) continue;
    const dx=u-a, dz=v-b;
    const t=Math.max(0,Math.min(1,-(a*dx+b*dz)/(dx*dx+dz*dz||1)));
    if ((a+dx*t)**2+(b+dz*t)**2<=radius**2) return true;
  }
  return false;
}

export function chowkRoads(roads,names,surveyed) {
  // Preserve both sides of divided roads, ramps and side-street mouths.
  // Lock shared vertices too so averaging outside the zone cannot detach them.
  const locked=new Set();
  for (const [,,p] of roads) {
    if (!surveyed.some(([,x,z])=>touches(p,x,z))) continue;
    for (let i=0;i<p.length;i+=2) locked.add(p[i]+','+p[i+1]);
  }
  return combineRoads(roads,names,locked);
}
