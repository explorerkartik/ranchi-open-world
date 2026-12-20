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
