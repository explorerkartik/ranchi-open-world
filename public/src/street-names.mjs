// Game coordinates are metres east and south of the survey origin.
export function inKutcheryRadius({x1,z1,x2,z2}) {
  const x=x1-1595.2, z=z1+3846, dx=x2-x1, dz=z2-z1;
  const t=Math.max(0,Math.min(1,-(x*dx+z*dz)/(dx*dx+dz*dz||1)));
  return Math.hypot(x+t*dx,z+t*dz)<=10000;
}

// Keep original label indices for district details. Repeat long street names
// on the actual carriageway, without projecting them onto nearby alleys.
export function addStreetLabels(labels, bins) {
  const seen=new Map();
  function record(label) {
    const name=label[0].toLowerCase();
    if(!seen.has(name)) seen.set(name,[]);
    seen.get(name).push(label);
  }
  labels.forEach(record);
  for(const list of bins.values()) for(const s of list) {
    if(!s.streetName || !inKutcheryRadius(s)) continue;
    const x=(s.x1+s.x2)/2,z=(s.z1+s.z2)/2;
    if(Math.hypot(x-1595.2,z+3846)>10000) continue;
    if(seen.get(s.streetName.toLowerCase())?.some(p=>Math.hypot(x-p[1],z-p[2])<450)) continue;
    let angle=Math.atan2(s.z2-s.z1,s.x2-s.x1);
    if(Math.abs(angle)>Math.PI/2) angle-=Math.sign(angle)*Math.PI;
    const label=[s.streetName,x,z,angle];
    labels.push(label);
    record(label);
  }
}

export function streetNames(roadNames) {
  return { ...roadNames,
    63: 'Radium Road', 18111: 'Radium Road', 18112: 'Radium Road',
    78: 'Lalpur Road', 19326: 'Lalpur Road',
    2763: 'Kanke Road', 18988: 'Kanke Road', 284: 'Kanke Road', 23: 'Kanke Road', 17976: 'Kanke Road'
  };
}
