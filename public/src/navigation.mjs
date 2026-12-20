// World metres, north = -Z. All distances below are straight-line, not routing.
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
export function drawGuidance(ctx, px, pz, yaw, scale, items, element) {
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
  const { goal, distance } = target;
  const [x, y] = project(goal.x - px, goal.z - pz, yaw, scale),
    angle = Math.atan2(y, x);
  const label = compass(x, y) + '  ' + Math.round(distance) + ' m';
  if (element.textContent !== label) element.textContent = label;
  ctx.rotate(angle);
  const d = Math.min(distance * scale, radius - 22);
  ctx.strokeStyle = '#ffb23c';
  ctx.lineWidth = 3;
  ctx.setLineDash([5, 7]);
  ctx.beginPath();
  ctx.moveTo(11, 0);
  ctx.lineTo(d, 0);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.translate(Math.max(18, d), 0);
  ctx.fillStyle = '#ffae29';
  ctx.strokeStyle = '#211606';
  ctx.lineWidth = 3;
  ctx.beginPath();
  if (distance * scale > radius - 16) {
    ctx.moveTo(12, 0);
    ctx.lineTo(-9, -11);
    ctx.lineTo(-5, 0);
    ctx.lineTo(-9, 11);
    ctx.closePath();
  } else {
    ctx.arc(0, 0, 9, 0, Math.PI * 2);
  }
  ctx.fill();
  ctx.stroke();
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
