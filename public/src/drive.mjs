// Tuned game parameters: mass (kg), drive force (N), braking deceleration,
// speed limit (m/s), wheelbase (m), dry grip. No manufacturer specs implied.
export const handling = [
  [965, 3950, 8.8, 40, 2.45, 0.92],
  [1370, 5390, 8.6, 43, 2.61, 0.87],
  [2150, 7120, 7.8, 44, 2.75, 0.8],
  [1190, 5170, 9, 47, 2.6, 0.95],
  null,
  [1690, 6680, 8.4, 43, 2.73, 0.85],
  [1780, 6430, 7.6, 37, 2.46, 0.78],
  [1410, 6010, 8.7, 46, 2.61, 0.88],
  [1270, 6110, 9.1, 50, 2.65, 0.94],
  [970, 3810, 8.6, 40, 2.52, 0.89],
  [2320, 9750, 8.1, 50, 3.02, 0.83],
  [1540, 13200, 11.1, 69, 2.46, 1.14],
  [183, 595, 6.1, 22, 1.26, 0.7],
  [180, 810, 6.7, 25, 1.29, 0.77],
  [257, 1270, 7.6, 34, 1.37, 0.81],
  [224, 1260, 7.9, 38, 1.36, 0.83]
];
export function integrate(c, dt, thr, turn, brake, onRoad) {
  const { two, model } = c.mesh.userData;
  const [mass, force, stop, top, base, mu] = handling[model] || handling[1];
  const road = onRoad || c.level > 0.2,
    grip = mu * (road ? 1 : 0.56);
  // A short throttle ramp softens abrupt keyboard presses. Braking has priority.
  thr = clamp(thr, -1, 1);
  turn = clamp(turn, -1, 1);
  const speed = Math.abs(c.v),
    dir = Math.sign(c.v);
  const demand = brake || thr * dir < 0 ? 0 : thr;
  if (!demand || demand * (c.pedal || 0) < 0) c.pedal = 0;
  c.pedal = (c.pedal || 0) + (demand - (c.pedal || 0)) * (1 - Math.exp(-dt * (two ? 10 : 7)));

  const opposing = thr * dir < 0 && speed > 0.001;
  // Brake to rest before engaging the opposite gear.
  let braking = brake || opposing;
  let accel = braking
    ? 0
    : ((c.pedal * force) / mass) * clamp(1 - (speed / (thr < 0 ? (two ? 2.4 : 8) : top)) ** 2, 0, 1);
  let loss =
    (braking ? stop * (road ? 1 : 0.68) : Math.abs(thr) < 0.05 ? (two ? 1.5 : 1.02) : 0.14) +
    0.00045 * speed * speed +
    (road ? 0 : 0.78);
  const traction = grip * 9.81;
  c.v = dir * Math.max(0, speed - loss * dt) + clamp(accel, -traction, traction) * dt;
  if (Math.abs(c.v) < 0.03 && !demand) c.v = 0;
  let lock = (two ? 0.51 : 0.61) / (1 + 0.0029 * speed * speed);
  c.steer += (turn * lock - c.steer) * (1 - Math.exp(-dt * (two ? 11 : 7)));
  const yawLimit = (grip * 9.81) / Math.max(1, speed);
  const yawRate = clamp((c.v / base) * Math.tan(c.steer), -yawLimit, yawLimit);
  c.h -= yawRate * dt;
  c.h = Math.atan2(Math.sin(c.h), Math.cos(c.h));
  c.lean =
    (c.lean || 0) +
    (clamp(Math.atan((c.v * yawRate) / 9.81), -0.55, 0.55) - (c.lean || 0)) * (1 - Math.exp(-dt * 6));
}

const clamp = (n, lo, hi) => Math.max(lo, Math.min(n, hi));
