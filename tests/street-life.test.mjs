import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildLanes, createStreetLife, driveNPC, hitsTraffic, newDriver, newWalker, walkNPC }
  from '../public/src/street-life.mjs';

const road = (x1, z1, x2, z2, width = 10) => ({ x1, z1, x2, z2, width });
const fixed = () => 0.7;
const step = (n, f) => { for (let i = 0; i < n; i++) f(1 / 30); };

test('Opposing lanes stay on the left and meet at mapped nodes', () => {
  const { lanes, exits } = buildLanes([road(0, 40, 0, 0), road(0, 0, 40, 0)], []);
  assert.ok(lanes[0].start.x < 0 && lanes[1].start.x > 0);
  assert.ok(lanes[2].start.z < 0 && lanes[3].start.z > 0);
  assert.equal(exits.get(lanes[0].to).length, 2);
});

test('Approaching cars stop before a red mast, resume on green and stay off the island', () => {
  const arm = { x: -6, z: 30, dx: 0, dz: 1, state: 0 };
  const q = { x: 0, z: 0, radius: 15, arms: [arm, { x: 6, z: -27, dx: 0, dz: -1, state: 2 }] };
  const net = buildLanes([road(0, 65, 0, -65)], [q]);
  const c = newDriver(net.lanes[0], 0.1, net, fixed, 1);
  step(300, (dt) => driveNPC(c, dt, [], net, fixed));
  assert.equal(c.waiting, arm);
  assert.ok(c.brake && c.v === 0 && c.z >= 33 && c.z < 34);
  arm.state = 2;
  step(420, (dt) => {
    driveNPC(c, dt, [], net, fixed);
    assert.ok(Math.hypot(c.x, c.z) > 16);
    if (Math.abs(c.z) < 3) assert.ok(c.x < -16, 'clockwise flow');
  });
  assert.ok(c.z < -20);
});

test('A side street is reachable and a dead end returns the driver to the opposite lane', () => {
  const net = buildLanes([road(0, 35, 0, 0), road(0, 0, 18, 0)], []);
  const c = newDriver(net.lanes[0], 0.15, net, fixed, 1);
  assert.ok(c.path.some((p) => p.x > 16 && p.z < -1));
  assert.ok(c.path.some((p) => p.x > 16 && p.z > 1));
});

test('Traffic queues for vehicles or pedestrians on its level and moves again when clear', () => {
  for (const walking of [true, false]) {
    const net = buildLanes([road(0, 0, 0, 90)], []);
    const c = newDriver(net.lanes[0], 0.1, net, fixed, 1);
    const blocker = { walking, x: c.x, z: 31, h: 0, y: 0 };
    step(250, (dt) => driveNPC(c, dt, [blocker]));
    assert.equal(c.v, 0);
    assert.ok(c.z > 24 && c.z < 28);
    blocker.y = 5.8;
    step(90, (dt) => driveNPC(c, dt, [blocker]));
    assert.ok(c.z > 31);
  }
});

test('Walkers sidestep a vehicle on course for them and return to the curb', () => {
  const { lanes } = buildLanes([road(0, 0, 0, 60)], []);
  for (const sign of [-1, 1]) {
    const p = newWalker(lanes[0], 0.5, fixed, 1);
    const vehicle = { x: p.x, z: p.z - sign * 11, h: 0, v: sign * 10 };
    walkNPC(p, 1 / 30, [vehicle], () => true);
    step(18, (dt) => walkNPC(p, dt, [], () => true));
    assert.ok(p.side > p.home + 1.8 && p.v > 2);
    step(90, (dt) => walkNPC(p, dt, [], () => true));
    assert.equal(p.side, p.home);
  }
});

test('An evasive step cannot cross a wall or leave the footpath at the end of a segment', () => {
  const lane = buildLanes([road(0, 0, 0, 15)], []).lanes[0];
  const p = newWalker(lane, 0.5, fixed, 1);
  step(170, (dt) => {
    walkNPC(p, dt, [{ x: p.x, z: p.z - 3, h: 0, v: 5 }], (v) => v.x < 6);
    assert.ok(p.x < 6 && p.z > 0 && p.z < 15);
  });
});

test('Local population respects Lite limits, pauses and repopulates after travel', () => {
  const life = createStreetLife({
    squares: [], random: fixed, clear: () => true,
    getRoads: ({ x }) => Array.from({ length: 10 }, (_, i) => road(x + i * 14, -60, x + i * 14, 60))
  });
  const focus = { x: 0, z: 0 };
  life.update(0.03, focus, [], true);
  assert.equal(life.cars.length, 7);
  assert.equal(life.walkers.length, 12);
  const first = life.cars[0], z = first.z;
  life.update(0, focus, [], true);
  assert.equal(first.z, z);
  life.update(0.03, { x: 600, z: 0 }, [], false);
  assert.ok(life.cars.length === 12 && life.cars.every((c) => c.x > 550));
  assert.ok(life.walkers.length > 12 && life.walkers.every((p) => p.x > 550));
  life.reset();
  assert.equal(life.cars.length + life.walkers.length, 0);
});

test('Vehicle contact blocks forward motion and permits backing away or passing above', () => {
  const player = { x: 0, z: 0, h: 0, level: 0, mesh: { userData: { W: 0.9, L: 2.1 } } };
  const c = { x: 0, z: 4.4, h: 0, y: 0 };
  assert.equal(hitsTraffic(player, 0, 0.4, [c]), true);
  player.z = 0.4;
  assert.equal(hitsTraffic(player, 0, 0.3, [c]), false);
  player.level = 5;
  assert.equal(hitsTraffic(player, 0, 0.6, [c]), false);
});

test('One-way approaches respect both OSM directions, including clipped lanes', () => {
  for (const oneway of [-1,1]) {
    const s={...road(-60,0,60,0),oneway};
    const {lanes}=buildLanes([s],[{x:0,z:0,radius:15}]);
    assert.equal(lanes.length,2);
    assert.ok(lanes.every(lane=>lane.dx===oneway));
    assert.equal(buildLanes([s],[]).lanes.length,1);
  }
});

test('Crossing checks approaching vehicles, then completes onto the opposite pavement',()=>{
  const r={...road(0,0,0,40,8),cls:3};
  const p=newWalker(buildLanes([r],[]).lanes[0],.5,fixed,5);
  p.zebra=true;
  const start=p.home;
  step(24,dt=>walkNPC(p,dt,[{x:2,z:2,v:8,h:0}],()=>true));
  assert.equal(p.side,start);
  step(180,dt=>walkNPC(p,dt,[],()=>true));
  assert.equal(p.home,-start);
  assert.equal(p.side,-start);
  assert.equal(p.crossing,false);
});

test('Drivers yield at crossings and only honk after a sustained vehicle blockage',()=>{
  const net=buildLanes([road(0,0,0,100)],[]),lane=net.lanes[0];
  const c=newDriver(lane,.1,net,fixed,3);
  const obstacle={x:c.x,z:c.z+5.5,h:0,v:0,walking:true,crossing:true,home:6};
  let count=0;
  function check(dt){driveNPC(c,dt,[obstacle]);if(c.honk)count++}
  step(180,check);
  assert.equal(count,0);
  obstacle.walking=false;
  step(210,check);
  assert.equal(count,1);
});
test('Full roadside footprints reject intersecting lanes and chowk interiors',async()=>{
  const {clearSite}=await import('../public/src/streetscape.mjs');
  const roads=()=>[{width:8,axis:'x'},{width:12,axis:'z'}];
  const dist=(s,x,z)=>Math.abs(s.axis==='x'?x:z);
  assert.equal(clearSite(5,10,1.9,roads,dist,[]),false);
  assert.equal(clearSite(8,7,1.9,roads,dist,[]),false);
  assert.equal(clearSite(8,10,1.9,roads,dist,[]),true);
  assert.equal(clearSite(8,10,1.9,roads,dist,[{x:9,z:9,radius:8}]),false);
});
test('Audio gain rolls off with listener distance',async()=>{
  const {attenuation}=await import('../public/src/vehicle-audio.mjs');
  assert.equal(attenuation(0),1);
  assert.equal(attenuation(10),.5);
  assert.ok(attenuation(42)<.06);
});
