// Footprint clearance in world metres, independent of the Three renderer.
export function nearFootprint(x, z, margin, b) {
  if (x < b.x0 - margin || x > b.x1 + margin || z < b.z0 - margin || z > b.z1 + margin) return false;
  const p = b.pts;
  let inside = false;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
    const dx = p[i] - p[j], dz = p[i + 1] - p[j + 1];
    const t = Math.max(0, Math.min(1, ((x - p[j]) * dx + (z - p[j + 1]) * dz) / (dx * dx + dz * dz || 1)));
    if (Math.hypot(x - p[j] - t * dx, z - p[j + 1] - t * dz) <= margin) return true;
    if ((p[i + 1] > z) !== (p[j + 1] > z) && x < p[j] + ((z - p[j + 1]) * dx) / dz) inside = !inside;
  }
  return inside;
}

export function clearCantilever(x, z, dx, dz, length, footprints, margin = 0.65) {
  const endX = x + length * dx, endZ = z + length * dz;
  const minX = Math.min(x, endX) - margin, maxX = Math.max(x, endX) + margin;
  const minZ = Math.min(z, endZ) - margin, maxZ = Math.max(z, endZ) + margin;
  const nearby = footprints.filter((b) => b.x1 >= minX && b.x0 <= maxX && b.z1 >= minZ && b.z0 <= maxZ);
  const count = Math.max(1, Math.ceil(length / 0.4));
  for (let i = 0; i <= count; i++) {
    const t = length * i / count;
    if (nearby.some((b) => nearFootprint(x + t * dx, z + t * dz, margin, b))) return false;
  }
  return true;
}

// Try the preferred curb first, then relocate to the opposite curb or a nearby
// section of the same road. Never put a pole in a travel lane to save a sign.
export function findRoadsidePosition({ x, z, dx, dz, width, sides = [1, -1], shifts = [0], offsets = [1.35, 0.85, 2, 2.8] }, safe) {
  for (const shift of shifts) {
    for (const side of sides) {
      for (const offset of offsets) {
        const X = x + dx * shift, Z = z + dz * shift;
        const px = X + side * dz * (width / 2 + offset), pz = Z - side * dx * (width / 2 + offset);
        const candidate = { x: X, z: Z, px, pz, side, dx, dz };
        if (safe(candidate)) return candidate;
      }
    }
  }
  return null;
}

export const signalLayout = Object.freeze({ center: 2.65, spacing: 0.84, lightY: 6.03, boardY: 7.85, boardWidth: 4.65, boardHeight: 1.45, reach: 5.25 });
export function signalPositions(side) {
  const center = -side * signalLayout.center;
  return {
    center,
    bulbs: [0, 1, 2].map((i) => ({ x: center + (i - 1) * signalLayout.spacing, y: signalLayout.lightY })),
    boardY: signalLayout.boardY
  };
}

// The street map uses yellow for major roads and white for local streets.
export function isMajorRoad(cls) {
  return cls === 0 || cls === 1 || cls === 2;
}

// The same intervals drive both the visible barrier and physical clearance.
export function medianRuns(s, squares, nearby, distanceTo) {
  if (!isMajorRoad(s.cls) || s.plaza || s.width < 8 || s.round || s.circle || (s.ring && s.y1 != null)) return [];
  const length = Math.hypot(s.x2-s.x1, s.z2-s.z1);
  if (length < 0.2) return [];
  const dx = (s.x2-s.x1)/length, dz = (s.z2-s.z1)/length;
  const bridge = s.y1 != null;
  const junctions = bridge ? [] : squares.filter(q => distanceTo(s,q.x,q.z) < q.radius+13);
  const runs = [], n = Math.ceil(length/3);
  for (let i=0; i<n; i++) {
    const a=Math.max(length*i/n,s.keepFrom??0), b=Math.min(length*(i+1)/n,s.keepTo??length);
    if(b<=a) continue;
    const t=(a+b)/2;
    const x = s.x1+t*dx, z = s.z1+t*dz;
    if (junctions.some(q => Math.hypot(x-q.x,z-q.z) < q.radius+10)) continue;
    // A shifted ground divider can overlap the foot of a parallel ramp.
    // Use the same opening for the rendered rail and its collision shape.
    if (!bridge && nearby(x,z).some(r=>r.y1!=null && Math.min(r.y1,r.y2)<1.2 &&
        Math.max(r.y1,r.y2)>1.2 && distanceTo(r,x,z)<r.width/2+1.55)) continue;
    if (nearby(x,z).some(r => r !== s && (r.y1 != null) === bridge &&
      Math.abs((r.x2-r.x1)*dz-(r.z2-r.z1)*dx) > 0.23*Math.hypot(r.x2-r.x1,r.z2-r.z1) &&
      distanceTo(r,x,z) < r.width/2+3)) continue;
    const last = runs.at(-1);
    if (last && last.b === a) last.b = b;
    else runs.push({a,b,dx,dz});
  }
  return runs.filter(r=>r.b-r.a>=.2);
}

export function medianContact(s, runs, x, z, radius) {
  for (const {a,b,dx,dz} of runs) {
    const t = Math.max(a,Math.min(b,(x-s.x1)*dx+(z-s.z1)*dz));
    const u = x-s.x1-t*dx, v = z-s.z1-t*dz, d = Math.hypot(u,v);
    const gap = radius+0.37;
    if (d < gap) return [s.x1+t*dx+gap*(d>1e-6 ? u/d : dz), s.z1+t*dz+gap*(d>1e-6 ? v/d : -dx)];
  }
}

// A street below a flyover must not collide with the raised divider.
export function medianAtLevel(s,x,z,level) {
  if (s.y1 == null) return level <= 0.85;
  const dx=s.x2-s.x1, dz=s.z2-s.z1;
  const t=Math.max(0,Math.min(1,((x-s.x1)*dx+(z-s.z1)*dz)/(dx*dx+dz*dz || 1)));
  return Math.abs(s.y1+(s.y2-s.y1)*t-level) <= 0.85;
}
