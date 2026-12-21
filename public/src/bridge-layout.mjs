// Source IDs refer to the pinned Ranchi map-data snapshot. The split decks
// carry one carriageway each. Widths and clearance are gameplay dimensions.
const siram = new Set([
  19417, 19436, 19415, 19430, 19431, 19434, 19435, 19413, 19424, 19060, 19412, 19414, 19433, 19432, 19429,
  19428, 19416, 19437, 19440, 19439, 19438, 19418
]);
const divided = new Set([58, 2263, 19495, 19496, ...siram]);
export const splitDeck = (id) => divided.has(id);

// Both Siramtoli approaches cross the existing MG Road overbridge. Use a
// continuous profile across source way boundaries, with easing on each grade.
export function upperRise(id, z) {
  if (!siram.has(id)) return 0;
  const t = Math.max(0, Math.min(1, (-z - 75) / 145, (z + 575) / 145));
  return 6.4 * t * t * (3 - 2 * t);
}

// A branch can start at an interior point on a through span (Rajendra Chowk).
export function bridgeJoins(roads) {
  const joins = new Map();
  for (const [, , p, bridge] of roads)
    if (bridge) {
      for (let i = 0; i < p.length; i += 2) {
        const key = p[i] + ',' + p[i + 1];
        joins.set(key, (joins.get(key) || 0) + (i === 0 || i === p.length - 2 ? 1 : 2));
      }
    }
  return joins;
}

// Intersect the two offset edges at a bend. Never blend normals across
// stacked roads, opposite carriageways, or a three-way split.
export function joinDeckEdges(segments) {
  const ends = new Map();
  for (const s of segments) {
    const dx = s.x2 - s.x1,
      dz = s.z2 - s.z1,
      d = Math.hypot(dx, dz);
    if (!d) continue;
    const normal = [-dz / d, dx / d];
    s.normals = [normal, normal];
    for (const k of [0, 1]) {
      const key = (k ? [s.x2, s.z2, s.y2] : [s.x1, s.z1, s.y1]).map((x) => Math.round(x * 100)).join();
      if (!ends.has(key)) ends.set(key, []);
      ends.get(key).push({ s, k, normal });
    }
  }
  for (const group of ends.values()) {
    if (group.length !== 2) continue;
    const [a, b] = group;
    const sign = a.k === b.k ? -1 : 1;
    const [x, z] = a.normal,
      [u, v] = b.normal;
    const scale = 1 + sign * (x * u + z * v);
    if (scale < 1.4) continue;
    const X = (x + sign * u) / scale,
      Z = (z + sign * v) / scale;
    a.s.normals[a.k] = [X, Z];
    b.s.normals[b.k] = [sign * X, sign * Z];
  }
}
