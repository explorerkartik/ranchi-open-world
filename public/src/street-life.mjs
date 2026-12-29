// Metres in the game's X/Z plane, +Z faces south. The left lane is (dz, -dx).
// Rebuild only the small road network around the player. The source map,
// junctions and signals are shared with the world renderer and never mutated.
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const key = (p) => Math.round(p.x * 10) + ',' + Math.round(p.z * 10);
const mix = (a, b, f) => ({
  x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f, y: a.y + (b.y - a.y) * f
});
const shifted = (p, lane, offset) => ({
  x: p.x + lane.dz * offset, z: p.z - lane.dx * offset, y: p.y
});

export function buildLanes(roads, squares) {
  const lanes = [], exits = new Map();
  function add(a, b, from, to, road) {
    const length = distance(a, b);
    if (length < 0.1) return;
    const lane = {
      a, b, from, to, length, road, dx: (b.x - a.x) / length, dz: (b.z - a.z) / length,
      offset: Math.min(2.65, road.width * 0.235)
    };
    lane.start = shifted(a, lane, lane.offset);
    lane.end = shifted(b, lane, lane.offset);
    lanes.push(lane);
    if (!exits.has(from)) exits.set(from, []);
    exits.get(from).push(lane);
  }
  function pair(a, b, from, to, road) {
    if (road.oneway !== -1) add(a, b, from, to, road);
    if (road.oneway !== 1) add(b, a, to, from, road);
  }
  for (const road of roads) {
    if (road.round || road.width < 5) continue;
    const a = { x: road.x1, z: road.z1, y: road.y1 || 0 };
    const b = { x: road.x2, z: road.z2, y: road.y2 || 0 };
    const length = distance(a, b);
    if (length < 0.1) continue;
    // Clip the original ways at each rendered roundabout. This also handles
    // long ways cutting right through the central monument without a vertex.
    let clipped = false;
    if (road.y1 == null) for (const q of squares) {
      const radius = q.radius + 5;
      if (distance(a, q) > length + radius) continue;
      const along = ((q.x - a.x) * (b.x - a.x) + (q.z - a.z) * (b.z - a.z)) / length;
      const across = ((q.x - a.x) * (b.z - a.z) - (q.z - a.z) * (b.x - a.x)) / length;
      if (Math.abs(across) >= radius) continue;
      const chord = Math.sqrt(radius ** 2 - across ** 2);
      const enter = (along - chord) / length, leave = (along + chord) / length;
      if (enter >= 1 || leave <= 0) continue;
      if (enter > 0) pair(a, mix(a, b, enter), key(a), q, road);
      if (leave < 1) pair(mix(a, b, leave), b, q, key(b), road);
      clipped = true;
      break;
    }
    if (!clipped) pair(a, b, key(a), key(b), road);
  }
  return { lanes, exits };
}

function curve(path, a, control, b, limit) {
  const n = Math.max(2, Math.ceil((distance(a, control) + distance(control, b)) / 1.5));
  for (let i = 1; i <= n; i++) {
    const t = i / n;
    path.push({ ...mix(mix(a, control, t), mix(control, b, t), t), limit });
  }
}

function roundabout(path, lane, next, q) {
  // Match the inbound direction to the same mast as the HUD. Its position
  // can be moved several metres by the game's building clearance rules.
  const arm = q.arms.reduce((best, a) => {
    const score = (lane.b.x - q.x) * a.dx + (lane.b.z - q.z) * a.dz;
    return score > best.score ? { a, score } : best;
  }, { score: -Infinity }).a;
  const p = lane.end;
  const setback = arm ? (p.x - arm.x) * lane.dx + (p.z - arm.z) * lane.dz : 0;
  path.push({ ...p, arm, setback: Math.max(2.8, setback + 3.2), limit: 6 });
  // Clockwise circulation in left-hand traffic. Curve both merges so the
  // driver never aims directly across the island to reach the exit.
  const radius = q.radius + 2.4;
  const onCircle = (t) => ({ x: q.x + radius * Math.cos(t), z: q.z + radius * Math.sin(t), y: 0 });
  const start = Math.atan2(p.z - q.z, p.x - q.x);
  let end = Math.atan2(next.start.z - q.z, next.start.x - q.x);
  if (end <= start + 0.13) end += 2 * Math.PI;
  const turn = Math.min(0.27, (end - start) * 0.45);
  curve(path, p, onCircle(start), onCircle(start + turn), 5.6);
  for (let t = start + turn + 0.11; t < end - turn; t += 0.11)
    path.push({ ...onCircle(t), limit: 6.2 });
  const exit = onCircle(end - turn);
  path.push({ ...exit, limit: 6 });
  curve(path, exit, onCircle(end), next.start, 5.6);
}

function extend(car, network, random) {
  const lane = car.lane, q = typeof lane.to === 'object' ? lane.to : null;
  const choices = network.exits.get(lane.to) || [];
  let candidates = choices.filter((n) => n.from !== n.to && n.to !== lane.from &&
    Math.abs(n.a.y - lane.b.y) < 0.6 && (q || n.dx * lane.dx + n.dz * lane.dz > -0.78));
  if (!candidates.length) candidates = choices.filter((n) => n.to === lane.from);
  if (!candidates.length) return false;
  // Usually follow the main road, but sometimes take a side street.
  const next = random() < 0.37 ? candidates[Math.floor(random() * candidates.length)] :
    candidates.reduce((a, b) => {
      const score = (n) => n.dx * lane.dx + n.dz * lane.dz + n.road.width * 0.045;
      return score(a) >= score(b) ? a : b;
    });
  const path = car.path;
  if (q) roundabout(path, lane, next, q);
  else {
    const dot = lane.dx * next.dx + lane.dz * next.dz;
    if (dot < -0.9) {
      // A cul-de-sac: turn within the paved end cap and take the other lane.
      path.push({ ...lane.end, limit: 3 });
      for (let i = 1; i <= 10; i++) {
        const angle = i * Math.PI / 10, ahead = Math.sin(angle) * lane.offset;
        const p = shifted(lane.b, lane, Math.cos(angle) * lane.offset);
        path.push({ ...p, x: p.x + lane.dx * ahead, z: p.z + lane.dz * ahead, limit: 2.7 });
      }
    } else {
      const trim = Math.min(3.5, lane.length * 0.36, next.length * 0.36);
      const a = mix(lane.end, lane.start, trim / lane.length);
      const b = mix(next.start, next.end, trim / next.length);
      const limit = dot < 0.75 ? 4.5 : dot < 0.95 ? 7 : 12;
      path.push({ ...a, limit });
      curve(path, a, mix(lane.end, next.start, 0.5), b, limit);
    }
  }
  car.lane = next;
  return true;
}

export function newDriver(lane, fraction, network, random, id) {
  const car = {
    ...mix(lane.start, lane.end, fraction), lane, h: Math.atan2(lane.dx, lane.dz),
    id, v: 0, path: [], cruise: 7.5 + random() * 3.4, brake: false, travelled: 0
  };
  plan(car, network, random);
  return car;
}

function plan(car, network, random) {
  let prev = car, total = 0;
  for (const p of car.path) {
    total += distance(prev, p);
    prev = p;
  }
  for (let n = 0; total < 52 && n < 40; n++) {
    const i = car.path.length;
    if (!extend(car, network, random)) break;
    for (let j = i; j < car.path.length; j++) {
      const p = car.path[j];
      total += distance(prev, p);
      prev = p;
    }
  }
  car.remaining = total;
}

export function driveNPC(car, dt, obstacles, network, random = Math.random) {
  if (!(dt > 0)) return;
  car.honk=false;
  if (car.pushTime > 0) {
    car.pushTime -= dt;
    car.brake = true;
    car.v = 0;
    return;
  }
  if (network && car.remaining < 35) plan(car, network, random);
  if (!car.path.length) {
    car.v = 0;
    car.brake = true;
    return;
  }
  let target = car.cruise * (car.visibilityFactor ?? 1), gap = Infinity, length = 0, prev = car;
  car.waiting = null;
  car.hornDelay=Math.max(0,(car.hornDelay||0)-dt);
  let blocked=false;
  const heading=car.h;
  for (const p of car.path) {
    length += distance(prev, p);
    if (length > 48) break;
    target = Math.min(target, Math.sqrt(p.limit ** 2 + 6 * length));
    if (p.arm) {
      const left = length - p.setback;
      // Once past the stop line, clear the crossing even if the light changes.
      if (left < -0.05 || (p.arm.state === 1 && left < car.v ** 2 / 9)) p.passed = true;
      if (!p.passed && p.arm.state !== 2 && left < gap) {
        gap = Math.max(0, left);
        car.waiting = p.arm;
      }
    }
    prev = p;
  }
  const dx = Math.sin(car.h), dz = Math.cos(car.h);
  for (const o of obstacles) {
    if (o === car || Math.abs((o.y || 0) - car.y) > 1.8) continue;
    const x = o.x - car.x, z = o.z - car.z;
    const along = x * dx + z * dz, side = Math.abs(x * dz - z * dx);
    if (along <= 0 || along > 32 || side > (o.crossing ? Math.max(1.5,Math.abs(o.home)+.2) : o.walking ? 1.45 : 2.06)) continue;
    const parallel = Math.cos((o.h || 0) - car.h);
    const clearance = o.walking ? 3.4 : 5.45;
    // On intersecting paths give priority to the nearer driver, using id
    // for ties. A stopped queue on our lane always takes precedence.
    if (o.path && parallel < 0.55 && along > 4.5) {
      const other = -x * Math.sin(o.h) - z * Math.cos(o.h);
      if (other > 0 && (along < other || (along === other && car.id < o.id))) continue;
    }
    const room=Math.max(0,along-clearance);
    if(room<gap){
      const ahead=Math.max(0,(o.v||0)*parallel);
      target=Math.min(target,Math.sqrt(ahead*ahead+7*room),room/(car.visibilityFactor<1?1.55:1.1));
      blocked=!o.walking&&!o.waiting&&room<5&&ahead<.8;
      gap=room;
    }
  }
  target = Math.min(target, Math.sqrt(8 * gap), gap * 1.6);
  if (gap < 0.06) target = 0;
  car.brake = target < car.v - 0.1 || target === 0;
  car.v = Math.max(0, Math.min(gap / dt, car.v + clamp(target - car.v, -6 * dt, 2.8 * dt)));
  car.blocked=blocked&&!car.waiting&&car.v<1?(car.blocked||0)+dt:0;
  if(car.blocked>2.35+(car.id%4)*.51&&!car.hornDelay){
    car.honk=true;car.hornDelay=9+car.id%6;car.blocked=0;
  }
  let step = car.v * dt;
  while (step > 0 && car.path.length) {
    const p = car.path[0], d = distance(p, car);
    const advance = Math.min(step, d);
    if (d > 0.0001) {
      const h = Math.atan2(p.x - car.x, p.z - car.z);
      car.h += Math.atan2(Math.sin(h - car.h), Math.cos(h - car.h)) * Math.min(1, dt * 12);
      Object.assign(car, mix(car, p, advance / d));
    }
    if (advance >= d) car.path.shift();
    step -= advance;
    car.travelled += advance;
    car.remaining -= advance;
  }
  const steering=Math.atan((car.h-heading)*2.6/(dt*Math.max(2,car.v)));
  car.steer=(car.steer||0)+(clamp(steering,-.51,.51)-(car.steer||0))*(1-Math.exp(-dt*9));
}

function curb(lane, along, side) {
  return {
    x: lane.a.x + along * lane.dx + side * lane.dz,
    z: lane.a.z + along * lane.dz - side * lane.dx, y: 0
  };
}

export function newWalker(lane, fraction, random, id) {
  const side = lane.road.width / 2 + (lane.road.cls!==undefined && (lane.road.cls!==4 || lane.road.templeLane) ? 1.39 : .52), along = lane.length * fraction;
  const dir = random() < 0.5 ? 1 : -1;
  return {
    ...curb(lane, along, side), lane, along, side, home: side, dir, id,
    v: 0, h: Math.atan2(dir * lane.dx, dir * lane.dz), pace: 1.05 + 0.62 * random(),
    walking: true, escape: 0, rest: 0
  };
}

// Walk only on a marked, undivided crossing. Project approaching vehicles
// onto the crossing line, including vehicles reversing toward it.
export function canCross(p,vehicles){
  const l=p.lane;
  const x=l.a.x+l.dx*p.along,z=l.a.z+l.dz*p.along;
  const duration=2*Math.abs(p.home)/1.95;
  for(const c of vehicles){
    if(Math.abs(c.y||0)>1.5)continue;
    const gap=(c.x-x)*l.dx+(c.z-z)*l.dz;
    const across=(c.x-x)*l.dz-(c.z-z)*l.dx;
    if(Math.abs(across)>Math.abs(p.home)+2)continue;
    const v=c.v*(Math.sin(c.h)*l.dx+Math.cos(c.h)*l.dz);
    if(Math.abs(gap)<3.7||(gap*v<0&&Math.abs(gap)<4+Math.abs(v)*(duration+.65)))return false;
  }
  return true;
}
function talk(walkers){
  for(let i=0;i<walkers.length;i++){
    const a=walkers[i];
    if(a.down||a.escape||a.chatDelay||a.crossing||a.rest)continue;
    for(let j=i+1;j<walkers.length;j++){
      const b=walkers[j];
      if(b.down||b.escape||b.chatDelay||b.crossing||b.rest||a.lane.road!==b.lane.road)continue;
      const d=distance(a,b);
      if(d<.83||d>2.6)continue;
      const angle=Math.atan2(b.x-a.x,b.z-a.z);
      a.chatHeading=angle;b.chatHeading=angle+Math.PI;
      a.chat=b.chat=2+(a.id%4)*.55;
      a.chatDelay=b.chatDelay=19;
      break;
    }
  }
}

export function walkNPC(p, dt, vehicles, clear) {
  if (!(dt > 0)) return;
  if (p.down > 0) {
    p.down = Math.max(0, p.down - dt);
    if (!p.down) p.escape = 1.25;
    return;
  }
  const lane = p.lane;
  p.escape = Math.max(0, p.escape - dt);
  p.rest = Math.max(0, p.rest - dt);
  for (const c of vehicles) {
    if (Math.abs(c.y || 0) > 1.5) continue;
    const x = p.x - c.x, z = p.z - c.z;
    if (Math.abs(x) > 32 || Math.abs(z) > 32) continue;
    const speed = Math.abs(c.v), dir = Math.sign(c.v);
    const ahead = (x * Math.sin(c.h) + z * Math.cos(c.h)) * dir;
    const lateral = Math.abs(x * Math.cos(c.h) - z * Math.sin(c.h));
    if (speed > 0.6 && ahead >= -speed * dt && ahead <= (c.halfLength || 2.16) + 0.22 &&
        lateral <= (c.halfWidth || 0.9) + 0.2) {
      p.chat=0;
      p.down = 4;
      p.playerHit = !!c.player;
      p.v = 0;
      p.h = c.h + (dir < 0 ? Math.PI : 0);
      return;
    }
    if (Math.hypot(x, z) < 2.85 ||
        (speed > 0.7 && ahead > -1 && ahead < 3 + speed * 1.35 && lateral < 2.1)) {
      p.escape = 1.25;
      if (p.side < p.home + 0.2) p.dir = x * lane.dx + z * lane.dz > 0 ? 1 : -1;
      break;
    }
  }
  p.chatDelay=Math.max(0,(p.chatDelay||0)-dt);
  p.chat=p.escape?0:Math.max(0,(p.chat||0)-dt);
  p.crossDelay=Math.max(0,(p.crossDelay||0)-dt);
  if(p.chat){
    const a=p.chatHeading-p.h;
    p.h+=Math.atan2(Math.sin(a),Math.cos(a))*Math.min(1,dt*6);
    p.v=0;return;
  }
  if(p.zebra&&!p.crossing&&!p.escape&&!p.crossDelay&&Math.abs(p.along-lane.length/2)<.22){
    const landing=curb(lane,p.along,-p.home);
    if(clear(landing)&&canCross(p,vehicles)){
      p.crossing=true;p.rest=0;
    }else{
      p.wait=(p.wait||0)+dt;
      if(p.wait<3){p.v=0;return}
      p.wait=0;p.crossDelay=10;
    }
  }
  if(p.crossing){
    const speed=p.escape?3.95:1.95;
    const goal=-p.home;
    const offset=p.side+clamp(goal-p.side,-speed*dt,speed*dt);
    const next=curb(lane,p.along,offset);
    const a=Math.atan2(next.x-p.x,next.z-p.z)-p.h;
    p.h+=Math.atan2(Math.sin(a),Math.cos(a))*Math.min(1,dt*12);
    Object.assign(p,next,{side:offset,v:speed});
    if(Math.abs(offset-goal)<.001){
      p.crossing=false;p.crossDelay=18;p.home=goal;p.wait=0;
    }
    return;
  }
  const side=p.escape?p.home+Math.sign(p.home)*2.15:p.home;

  const move = (p.escape ? 3.7 : p.rest ? 0 : p.pace) * dt;
  let along = p.along + move * p.dir;
  let offset = p.side + clamp(side - p.side, -1.65 * dt, 3.5 * dt);
  const safe = (a, b) => a >= 0.45 && a <= lane.length - 0.45 && clear(curb(lane, a, b));
  if (!safe(along, offset)) {
    if (safe(along, p.side)) offset = p.side;
    else {
      along = p.along;
      if (!safe(along, offset)) offset = p.side;
      if (!p.rest) {
        p.dir *= -1;
        p.rest = 0.75;
      }
    }
  }
  const next = curb(lane, along, offset);
  p.v = distance(p, next) / dt;
  if (p.v > 0.01) {
    const angle = Math.atan2(next.x - p.x, next.z - p.z) - p.h;
    p.h += Math.atan2(Math.sin(angle), Math.cos(angle)) * Math.min(1, dt * 10);
  }
  Object.assign(p, next, { along, side: offset });
}

// Medium ambient traffic, independent of pedestrians and online players.
const trafficLimit = lite => lite ? 7 : 12;
export function createStreetLife({ crossingSite=()=>false, getRoads, squares, clear, random = Math.random }) {
  let network, center, nextId = 0, refill = 0;
  const cars = [], walkers = [];
  function reset() {
    cars.length = walkers.length = 0;
    center = network = null;
    refill = 0;
  }
  function populate(focus, visitors, lite, fresh) {
    const candidates = network.lanes.filter((l) => l.length > 5 && distance(l.a, focus) < 164);
    const maxCars = trafficLimit(lite), maxPeople = lite ? 12 : 22;
    // Sample by road length, then bias the initial view towards the player.
    const options = [];
    for (const lane of candidates) {
      const n = Math.ceil(lane.length / 16);
      for (let j = 0; j < n; j++) {
        const f = (j + 0.18 + random() * 0.44) / n;
        const pos = mix(lane.start, lane.end, f);
        const d = distance(pos, focus);
        if (d > 148 || d < (fresh ? 10 : 63)) continue;
        options.push({ lane, f, pos, d, rank: d * (0.5 + random()) + 14 / lane.road.width });
      }
    }
    options.sort((a, b) => a.rank - b.rank);
    for (const { lane, f, pos, d } of options) {
      if (cars.length < maxCars && cars.every((c) => distance(c, pos) > 12) &&
          visitors.every((o) => distance(o, pos) > 7)) {
        const c = newDriver(lane, Math.min(f, 0.61), network, random, ++nextId);
        if (c.path.length && distance(c, focus) > (fresh ? 9 : 51) &&
            cars.every((o) => distance(o, c) > 10) && visitors.every((o) => distance(o, c) > 7)) {
          c.v = 3 + random() * 3;
          cars.push(c);
        }
      }
      if (walkers.length < maxPeople && d < 109 && lane.road.y1 == null && lane.length > 7) {
        const p = newWalker(lane, f, random, ++nextId);
        p.zebra=lane.length>23&&crossingSite(lane.road)&&Math.abs(Math.hypot(lane.road.x2-lane.road.x1,lane.road.z2-lane.road.z1)-lane.length)<.01;
        if(p.zebra&&p.id%3)p.dir=f<.5?1:-1;
        if (walkers.every((o) => distance(o, p) > 5) && visitors.every((o) => distance(o, p) > 4) &&
            clear(p) && [1, -1].some((sign) =>
              [1, 2, 3].every((s) => {
                const t = p.along + sign * s;
                return t > 0.45 && t < lane.length - 0.45 && clear(curb(lane, t, p.home));
              }))){
          walkers.push(p);
          // Seed one conversation in a free stretch, within the existing cap.
          if(fresh&&walkers.length===1&&!p.zebra&&p.along+2<lane.length){
            const friend=newWalker(lane,(p.along+1.53)/lane.length,random,++nextId);
            if(clear(friend)&&visitors.every(o=>distance(o,friend)>4))walkers.push(friend);
          }
        }
      }
      if (cars.length >= maxCars && walkers.length >= maxPeople) break;
    }
  }
  function update(dt, focus, visitors, lite, visibilityFactor=1) {
    if (!(dt > 0)) return;
    const fresh = !center || distance(center, focus) > 145;
    if (fresh) reset();
    if (!center || distance(center, focus) > 52) {
      center = { x: focus.x, z: focus.z };
      network = buildLanes(getRoads(center), squares.filter((q) => distance(q, center) < 370));
      refill = 0;
    }
    refill -= dt;
    if (refill <= 0) {
      for (const list of [cars, walkers]) {
        for (let i = list.length - 1; i >= 0; i--)
          if (distance(list[i], focus) > (list === cars ? 175 : 125)) list.splice(i, 1);
      }
      if (cars.length < (trafficLimit(lite)) || walkers.length < (lite ? 12 : 22))
        populate(focus, visitors, lite, fresh);
      talk(walkers);
      refill = 0.7;
    }
    const vehicles = cars.concat(visitors.filter((o) => !o.walking));
    for (const p of walkers) walkNPC(p, dt, vehicles, clear);
    const obstacles = [...visitors, ...cars, ...walkers];
    for (const c of cars) {
      c.visibilityFactor=visibilityFactor;
      driveNPC(c, dt, obstacles, network, random);
    }
  }
  return { cars, walkers, update, reset };
}

// Test both ends of the player's chassis against each traffic car in local
// coordinates. Let a player already in contact reverse away from the obstacle.
export function hitsTraffic(player,x,z,cars){
  return !!trafficContact(player,x,z,cars);
}
export function trafficContact(player, x, z, cars) {
  const { W, L } = player.mesh.userData;
  const reach = (L || 1) - (W || 0.4), width = W || 0.4;
  const fx = Math.sin(player.h), fz = Math.cos(player.h);
  for (const c of cars) {
    if (Math.abs((player.level || 0) - c.y) > 1.8 || Math.hypot(x - c.x, z - c.z) > 6) continue;
    const dx = Math.sin(c.h), dz = Math.cos(c.h);
    function separation(px, pz) {
      const u = (px - c.x) * dz - (pz - c.z) * dx;
      const v = (px - c.x) * dx + (pz - c.z) * dz;
      return Math.hypot(Math.max(0, Math.abs(u) - 0.9), Math.max(0, Math.abs(v) - 2.16));
    }
    for (const k of [-reach, 0, reach]) {
      const d = separation(x + fx * k, z + fz * k);
      if (d < width && d < separation(player.x + fx * k, player.z + fz * k)) return c;
    }
  }
  return null;
}
