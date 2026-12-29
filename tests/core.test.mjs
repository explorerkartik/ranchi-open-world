import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validModel } from '../models.cjs';
import { handling, integrate } from '../public/src/drive.mjs';
import { qualitySettings } from '../public/src/atmosphere.mjs';
import { connectPlayers } from '../public/src/multiplayer.mjs';
import { cameraFraction, placePickups, project, compass, nearestPickup } from '../public/src/navigation.mjs';

const html = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
const ids = [
  ...html
    .split('<select id="garage">')[1]
    .split('</select>')[0]
    .matchAll(/value="(\d+)"/g)
].map((m) => +m[1]);
test('Garage, server and handling all agree', () => {
  assert.equal(new Set(ids).size, 15);
  for (let id = -1; id < 18; id++) {
    assert.equal(validModel(id), ids.includes(id));
    assert.equal(Boolean(handling[id]), validModel(id));
  }
  for (const id of [NaN, 1.5, Infinity, '12', null]) assert.equal(validModel(id), false);
});
for (const model of ids)
  test('Throttle, brake, reverse and steering on vehicle ' + model, () => {
    const c = { mesh: { userData: { model, two: model >= 12 } }, v: 0, h: 0, steer: 0, level: 0 };
    function run(n, thr, turn, brake = false) {
      for (let i = 0; i < n; i++) integrate(c, 1 / 60, thr, turn, brake, true);
    }
    run(300, 1, 0);
    assert.ok(c.v > 4 && c.v <= handling[model][3] + 0.05);
    run(80, 1, 1);
    assert.ok(c.steer > 0 && Math.abs(c.h) <= Math.PI && Math.abs(c.lean) <= 0.55);
    run(1000, 1, 0, true);
    assert.equal(c.v, 0);
    run(120, -1, 0);
    assert.ok(c.v < 0);
    run(150, 0, 0, true);
    assert.equal(c.v, 0);
  });
test('A sharp turn cannot make the network yaw clip after many rotations', () => {
  const c = { mesh: { userData: { model: 1 } }, v: 24, h: 3.13, steer: 0 };
  for (let i = 0; i < 4000; i++) {
    integrate(c, 0.03, 1, -1, false, true);
    assert.ok(Math.abs(c.h) <= Math.PI);
  }
});
test('Wall retracts the camera and low roofs do not', () => {
  const box = { x0: -2, x1: 2, z0: 2, z1: 6, h: 4, pts: [-2, 2, 2, 2, 2, 6, -2, 6] };
  const ray = (y) => cameraFraction({ x: 0, z: 0, y }, { x: 0, z: 8, y }, [box]);
  assert.ok(ray(2) > 0 && ray(2) < 0.25);
  assert.equal(ray(7), 1);
});
test('Compass and points follow camera heading', () => {
  assert.equal(compass(...project(0, -1, 0)), '↑');
  assert.equal(compass(...project(1, 0, Math.PI)), '←');
  assert.equal(compass(...project(0, 1, Math.PI)), '↑');
  assert.equal(compass(...project(-1, 0, Math.PI / 2)), '↑');
});
test('Pickups are separated, update nearest and stop when collected', () => {
  const points = Array.from({ length: 120 }, (_, i) => ({ x: 25 + 5 * i, z: 0 }));
  const picked = placePickups(points, { x: 0, z: 0 }, 10, () => 0.25);
  assert.equal(picked.length, 10);
  assert.equal(picked[0].x, 25);
  assert.equal(new Set(picked.map((p) => p.x)).size, 10);
  picked[0].got = true;
  assert.ok(nearestPickup(picked, 0, 0).distance > 25);
  picked.forEach((p) => (p.got = true));
  assert.equal(nearestPickup(picked, 0, 0), null);
});
test('Lite disables the shadow pass and caps resolution', () => {
  const lite = qualitySettings('lite', true, 3),
    high = qualitySettings('high', false, 3);
  assert.equal(lite.shadow, 0);
  assert.ok(lite.ratio < high.ratio && lite.roads < high.roads);
});
test('Remote appearance updates, legacy model fallback and leaving', () => {
  let disposed = 0;
  const net = connectPlayers({
    profile: () => null,
    state: () => ({}),
    status: () => {},
    join: (p) => p,
    remove: () => disposed++
  });
  const p = { id: 3, name: 'Player', c: 2, x: 0, z: 0 };
  net.handle({ t: 'init', id: 4, players: [p] });
  assert.equal(net.others.get(3).model, 2);
  net.handle({ t: 'join', p: { ...p, model: 15 } });
  assert.equal(net.others.get(3).model, 15);
  assert.equal(disposed, 1);
  net.handle({ t: 'leave', id: 3 });
  assert.equal(net.others.size, 0);
  assert.equal(disposed, 2);
});

test('Engine responds to speed and throttle, with distinct two-wheeler sound and electric idle', async () => {
  const { engineSound } = await import('../public/src/vehicle-audio.mjs');
  const idle = engineSound({ model: 1 });
  const rev = engineSound({ model: 1, speed: 5, pedal: 1 });
  assert.ok(idle.volume > 0 && rev.volume > idle.volume && rev.frequency > idle.frequency);
  assert.notEqual(engineSound({ model: 14, speed: 5, pedal: 1 }).frequency, rev.frequency);
  assert.equal(engineSound({ model: 13 }).volume, 0);
  assert.ok(engineSound({ model: 13, speed: 5, pedal: 1 }).volume > 0);
  assert.equal(engineSound({ driving: false }).volume, 0);
  assert.equal(engineSound({ fuel: 0 }).volume, 0);
  assert.equal(engineSound({ speed: -5, pedal: -1 }).frequency, rev.frequency);
});

test('Vehicle audio unlocks once, reuses its engine graph and plays both horn notes', async () => {
  const { createVehicleAudio } = await import('../public/src/vehicle-audio.mjs');
  let instance, created = 0, resumed = 0, starts = 0;
  const param = () => ({ value: 0, setTargetAtTime(v) { this.value = v; }, setValueAtTime() {}, exponentialRampToValueAtTime() {} });
  const node = () => ({ connect() {}, disconnect() {} });
  class Context {
    constructor() { instance = this; created++; this.state = 'suspended'; this.currentTime = 1; this.destination = {}; this.gains = []; }
    resume() { resumed++; this.state = 'running'; return Promise.resolve(); }
    createOscillator() { return { ...node(), frequency: param(), start() { starts++; }, stop() {} }; }
    createGain() { const gain = { ...node(), gain: param() }; this.gains.push(gain); return gain; }
    createBiquadFilter() { return { ...node(), frequency: param(), Q: param() }; }
  }
  const audio = createVehicleAudio(() => Context);
  audio.update({ speed: 1 });
  assert.equal(created, 0);
  assert.equal(await audio.unlock(), true);
  audio.update({ speed: 1 });
  audio.update({ speed: 3, pedal: 1 });
  assert.equal(starts, 2);
  assert.ok(instance.gains[1].gain.value > 0);
  audio.silence();
  assert.equal(instance.gains[1].gain.value, 0);
  assert.equal(await audio.horn(1), true);
  assert.equal(starts, 4);
  assert.equal(created, 1);
  assert.equal(resumed, 1);
  assert.equal(await createVehicleAudio(() => undefined).horn(), false);
});

test('Horizontal three-light signal and hoarding share the same centerline on either curb', async () => {
  const { signalLayout, signalPositions } = await import('../public/src/roadside.mjs');
  for (const side of [-1, 1]) {
    const layout = signalPositions(side);
    assert.equal(new Set(layout.bulbs.map((b) => b.y)).size, 1);
    assert.equal(layout.bulbs[1].x, layout.center);
    assert.ok(layout.bulbs[0].x < layout.bulbs[1].x && layout.bulbs[1].x < layout.bulbs[2].x);
    assert.ok(layout.boardY - signalLayout.boardHeight / 2 > signalLayout.lightY + 0.41);
    assert.ok(Math.abs(layout.center) + signalLayout.boardWidth / 2 < signalLayout.reach);
  }
});

test('Roadside board clearance detects walls at the pole and along the overhead span', async () => {
  const { clearCantilever, findRoadsidePosition, nearFootprint } = await import('../public/src/roadside.mjs');
  const rect = (x0, x1, z0, z1) => ({ x0, x1, z0, z1, pts: [x0, z0, x1, z0, x1, z1, x0, z1] });
  const wall = rect(-7, -5.4, -1, 1);
  assert.equal(nearFootprint(-5.2, 0, 0.65, wall), true);
  assert.equal(clearCantilever(-6.35, 0, 1, 0, 5.1, [wall]), false);
  assert.equal(clearCantilever(-6.35, 0, 1, 0, 5.1, [rect(-3, -2, -1, 1)]), false);
  assert.equal(clearCantilever(6.35, 0, -1, 0, 5.1, [wall]), true);
  const safe = ({ px, pz, side }) => Math.abs(px) > 5 && clearCantilever(px, pz, -side, 0, 5.1, [wall]);
  const p = findRoadsidePosition({ x: 0, z: 0, dx: 0, dz: 1, width: 10, sides: [-1, 1] }, safe);
  assert.ok(p && p.side === 1 && p.px > 5);
  assert.equal(findRoadsidePosition({ x: 0, z: 0, dx: 0, dz: 1, width: 10 }, () => false), null);
});

import { medianRuns, medianContact, medianAtLevel } from '../public/src/roadside.mjs';
test('raised medians share physical and visible gaps at crossings and chowks', () => {
  const s = {cls:2,x1:0,z1:0,x2:120,z2:0,width:8};
  const cross = {x1:30,z1:-20,x2:30,z2:20,width:10};
  const runs = medianRuns(s,[{x:90,z:0,radius:8}],()=>[s,cross],
    (r,x,z) => r===cross ? Math.abs(x-30) : Math.abs(z));
  assert.equal(runs.length,3);
  for (const x of [30,90]) assert.equal(medianContact(s,runs,x,0,1),undefined);
  assert.deepEqual(medianContact(s,runs,10,-0.6,1),[10,-1.37]);
  assert.equal(medianContact(s,runs,10,1.9,1),undefined);
});
test('no central barrier on circular junctions, Ring Road bridges or substandard paths', () => {
  for (const attrs of [{plaza:true},{round:true},{width:6},{ring:1,y1:2},{circle:[0,0,3]}])
    assert.deepEqual(medianRuns({cls:0,width:12,x1:0,z1:0,x2:60,z2:0,...attrs},[],()=>[],()=>0),[]);
});

import { combineRoads, streetWidths } from '../public/src/corridors.mjs';
import { roadNames } from '../public/src/city-data.mjs';
import { readdirSync } from 'node:fs';
import { buildLanes } from '../public/src/street-life.mjs';

test('opposing carriageways share one centerline and keep the side road connected', () => {
  const roads = [[2,0,[0,0,100,0]], [2,0,[100,8,40,8,0,8]], [4,0,[40,8,40,40]]];
  const result = combineRoads(roads, {});
  assert.deepEqual(result[0][2], [0,4,40,4,100,4]);
  assert.deepEqual(result[1][2], []);
  assert.deepEqual(result[2][2], [40,4,40,40]);
  assert.equal(roads[1][2].length,6);
});
test('keep separate streets, bridge decks and diverging routes', () => {
  const a = [2,0,[0,0,100,0]], b = [2,0,[100,8,0,8]];
  for (const [r,names] of [[b,['a','b']], [[...b,1],{}], [[2,0,[100,8,50,24,0,8]],{}]]) {
    assert.deepEqual(combineRoads([a,r], names),[a,r]);
  }
});
test('Bariatu map pair produces one divider with a traffic lane on either side', () => {
  const roads = readdirSync('map-data').filter(f=>f.startsWith('roads-')).sort()
    .flatMap(f=>JSON.parse(readFileSync('map-data/'+f,'utf8')));
  const ways = combineRoads(roads,roadNames).filter((r,i)=>roadNames[i]==='bariatumarg' && r[2].length);
  assert.equal(ways.length,1);
  const [x1,z1,x2,z2] = ways[0][2];
  const s = {cls:ways[0][0],x1,z1,x2,z2,width:9};
  assert.equal(medianRuns(s,[],()=>[],()=>0).length,1);
  const {lanes} = buildLanes([s],[]);
  assert.equal(lanes.length,2);
  assert.ok(Math.hypot(lanes[0].start.x-lanes[1].end.x,lanes[0].start.z-lanes[1].end.z)>4);
});

test('only yellow roads have a divider and all classes retain two opposite lanes', () => {
  assert.equal(streetWidths.length,5);
  for (const [cls,width] of streetWidths.entries()) {
    for (const elevation of [{},{y1:2,y2:5}]) {
      const s = {x1:0,z1:0,x2:60,z2:0,cls,width,ring:0,...elevation};
      const runs = medianRuns(s,[],()=>[],()=>0);
      assert.equal(runs.length,cls <= 2 ? 1 : 0);
      assert.equal(Boolean(medianContact(s,runs,30,0,1)),cls <= 2);
      const {lanes} = buildLanes([s],[]);
      assert.equal(lanes.length,2);
      assert.ok(lanes[0].start.z<0 && lanes[1].start.z>0);
      for (const lane of lanes) assert.equal(medianContact(s,runs,30,lane.start.z,1.02),undefined);
    }
  }
});
test('a flyover divider follows deck height without blocking the street below', () => {
  const s={cls:1,x1:0,z1:0,x2:50,z2:0,width:8,y1:0,y2:5};
  assert.equal(medianAtLevel(s,40,0,0),false);
  assert.equal(medianAtLevel(s,40,0,4),true);
  assert.equal(medianRuns(s,[],()=>[{width:8,x1:25,z1:-5,x2:25,z2:5}],()=>0)[0].b,50);
});
test('joining local ways and bridge pairs does not move a Ring Road endpoint', () => {
  const ring=[1,1,[0,0,0,100]];
  for (const bridge of [0,1]) {
    const result=combineRoads([ring,[4,0,[0,0,100,0],bridge],[4,0,[100,6,0,6],bridge]],{});
    assert.deepEqual(result[0],ring);
    assert.deepEqual(result[1][2],[0,3,100,3]);
    assert.deepEqual(result[2][2],[]);
    assert.equal(!!result[1][3],!!bridge);
  }
});

test('Kutchery survey includes crossing streets and excludes unknown or distant labels', async () => {
  const {addStreetLabels,inKutcheryRadius,streetNames}=await import('../public/src/street-names.mjs');
  const road=(x1,x2,streetName)=>({x1,x2,z1:-3846,z2:-3846,streetName});
  assert.ok(inKutcheryRadius(road(-9000,12000)));
  assert.ok(!inKutcheryRadius(road(11600,11601)));
  const labels=[['Radium Road',1500,-3846,0]];
  addStreetLabels(labels,[[road(1510,1520,'Radium Road'),road(1600,1610,'Dipti Para Road'),
    road(2200,2240,'Radium Road'),road(2400,2450),road(12000,12010,'Outside')]]);
  assert.deepEqual(labels.map(l=>l[0]),['Radium Road','Dipti Para Road','Radium Road']);
  const names=streetNames({62:'Dipti Para Road',78:'circular road'});
  assert.deepEqual([names[62],names[63],names[78]],['Dipti Para Road','Radium Road','Lalpur Road']);
});

import { ratuShops, deshpran, freshWay, deshpranWay, shaniWay } from '../public/src/ratu-shops.mjs';
test('DESHPRAN GALI faces Reliance Fresh Road across Ratu Road, separate from Shani Mandir Lane', () => {
  const roads = combineRoads(readdirSync('map-data').filter(f=>f.startsWith('roads-')).sort()
    .flatMap(f=>JSON.parse(readFileSync('map-data/'+f,'utf8'))),roadNames);
  assert.equal(deshpran,'DESHPRAN GALI');
  const [north,south] = ratuShops(roads);
  assert.equal(north.brand,'Reliance Fresh');
  assert.equal(south.brand,'Bihari Lal Collection');
  assert.ok(north.z1 < roads[freshWay][2][1]-7);
  assert.ok(south.z0 > roads[deshpranWay][2].at(-1)+4);
  assert.ok(Math.abs(roads[freshWay][2][0]-roads[deshpranWay][2].at(-2))<4);
  assert.notEqual(deshpranWay,shaniWay);
  assert.deepEqual(ratuShops([]),[]);
});

test('Kutchery survey keeps local corrections, anonymous lanes and the road extension', async () => {
  const {surveyNames,routeRefs,extraRoads,mapFeatures}=await import('../public/src/street-survey.mjs');
  const {streetNames,applySurveyLabels,searchAlias}=await import('../public/src/street-names.mjs');
  const names=streetNames(roadNames);
  assert.equal(Object.keys(surveyNames).length,521);
  assert.equal(Object.keys(routeRefs).length,159);
  assert.equal(names[63],'Radium Road');
  assert.equal(names[284],'Kanke Road');
  assert.equal(names[78],'Lalpur Road');
  assert.equal(names[3459],'Mount Motor Road');
  assert.equal(names[3457],'DESHPRAN GALI');
  assert.equal(names[2],'MDR013');
  assert.equal(names[68],undefined);
  const labels=[['Sangam Kothi Gali'],['Booty more']];
  applySurveyLabels(labels);
  assert.equal(labels[0][0],'Road Number 1');
  assert.equal(labels[1][0],'बूटी मोड़');
  assert.equal(searchAlias(labels[1][0]),'Booty more');
  assert.equal(labels.length,2+mapFeatures.length);
  assert.equal(extraRoads.length,1);
  const roads=readdirSync('map-data').filter(f=>f.startsWith('roads-')).sort()
    .flatMap(f=>JSON.parse(readFileSync('map-data/'+f,'utf8')));
  const p=extraRoads[0][2], parent=roads[18994][2];
  assert.ok(parent.some((x,i)=>i%2===0 && x===p.at(-2) && parent[i+1]===p.at(-1)));
});

test('flyover approaches follow bends and clip both directions at exactly 200 m', async () => {
  const {clearApproaches}=await import('../public/src/median-layout.mjs');
  const road=(x1,z1,x2,z2,way)=>({x1,z1,x2,z2,way,width:10,cls:1});
  const deck={...road(0,0,100,0,1),y1:0,y2:5.8};
  const a=road(0,0,-120,0,2),b=road(-200,-60,-120,0,3);
  const side=road(0,0,0,55,4),service={...road(0,8,100,8,5),serviceSide:1};
  const traces=clearApproaches([deck,a,b,side,service]);
  assert.equal(traces[0].cleared,200);
  const runs=s=>medianRuns(s,[],()=>[],()=>0);
  assert.equal(runs(a).length,0);
  assert.equal(runs(b)[0].b,20);
  assert.equal(runs(side)[0].b,55);
  assert.equal(service.keepFrom,undefined);
  assert.equal(runs(deck)[0].b,100);
  assert.equal(medianContact(b,runs(b),-160,-30,1),undefined);
});

test('named street and numbered opposite carriageway share a single physical median',async()=>{
  const {alignMedians}=await import('../public/src/median-layout.mjs');
  const a={x1:0,z1:0,x2:60,z2:0,cls:2,width:9,way:73,streetName:'Kutcheri Road'};
  const b={...a,x1:60,x2:0,z1:9,z2:9,way:17986,streetName:'MDR011'};
  const roads=[a,b];
  alignMedians(roads,()=>roads);
  assert.equal(b.noMedian,true);
  assert.equal(a.median.z1,4.5);
  const runs=medianRuns(a.median,[],()=>[],()=>0);
  assert.ok(medianContact(a.median,runs,30,4.5,1));
  for(const z of [0,9])assert.equal(medianContact(a.median,runs,30,z,1),undefined);
});

test('Bridge branch connects at an interior vertex and the upper road clears MG Road', async () => {
  const { bridgeJoins, upperRise } = await import('../public/src/bridge-layout.mjs');
  const joins = bridgeJoins([[2,0,[0,0,5,0,10,0],1],[2,0,[5,0,5,10],1]]);
  assert.equal(joins.get('5,0'),3);
  assert.equal(joins.get('0,0'),1);
  assert.equal(upperRise(19417,-315),6.4);
  assert.equal(upperRise(58,-315),0);
  assert.equal(upperRise(19418,-46.8),upperRise(19441,-46.8));
  assert.equal(upperRise(19417,-433.5),upperRise(19436,-433.5));
});

test('Offset deck edges share the same point at bends and ignore stacked ways', async () => {
  const { joinDeckEdges } = await import('../public/src/bridge-layout.mjs');
  const a={x1:0,z1:0,x2:10,z2:0,y1:0,y2:5.8};
  const b={x1:10,z1:0,x2:20,z2:5,y1:5.8,y2:5.8};
  joinDeckEdges([a,b,{...b,y1:12.2,y2:12.2}]);
  assert.deepEqual(a.normals[1],b.normals[0]);
  assert.ok(a.normals[1][0]<0);
});

test('Parallel ramp exit cuts through the shifted ground median only near its foot', () => {
  const line={cls:1,width:15,x1:0,z1:0,x2:90,z2:0};
  const ramp={width:8.4,x1:20,z1:3,x2:50,z2:3,y1:0,y2:2.55};
  const distance=(_,x,z)=>Math.hypot(x-Math.max(20,Math.min(50,x)),z-3);
  const runs=medianRuns(line,[],()=>[ramp],distance);
  assert.equal(medianContact(line,runs,22,0,1),undefined);
  assert.ok(medianContact(line,runs,78,0,1));
});

import { chapters, fresh, objective, complete, spend, unlock, alertPolice, pursuit, forecast } from '../public/src/career.mjs';
import { webcrypto } from 'node:crypto';
test('Local profiles reject a wrong password, isolate saves and keep credentials out of plaintext',async()=>{
  if(!globalThis.crypto)globalThis.crypto=webcrypto;
  const db=new Map(),store={getItem:k=>db.get(k)??null,setItem:(k,v)=>db.set(k,v)};
  const first=await unlock(store,'Aman','test-only-phrase',true);
  assert.equal(first,await unlock(store,'aman','test-only-phrase',false));
  assert.ok(![...db.values()].join('').includes('test-only-phrase'));
  await assert.rejects(unlock(store,'Aman','incorrect',false));
  assert.notEqual(first,await unlock(store,'Meera','test-only-phrase',true));
});
test('Crime City route requires the correct actions, gives one payout and ends in free roam',()=>{
  const s=fresh(1);
  for(const c of chapters){
    const driving=['stop','race','escape'].includes(c[4]);
    assert.equal(objective(s,.1,80,driving,0),'');
    if(c[4]==='stop')assert.equal(objective(s,.1,2,true,12),'');
    if(c[4]==='escape'){
      assert.equal(objective(s,.1,2,true,12),'');
      pursuit(s,24,80);
    }
    assert.equal(objective(s,5,1,driving,0),'next');
    assert.equal(complete(s),c[5]);
  }
  assert.equal(complete(s),0);
  assert.equal(s.stage,11);
  assert.ok(spend(s,12000));
  assert.equal(spend(s,s.cash+1),false);
  assert.equal(spend(s,-1),false);
});
test('Race timeout returns to Mira without a second payment',()=>{
  const s=fresh(1);s.stage=3;
  assert.equal(objective(s,151,30,true,15),'retry');
  assert.equal(s.stage,2);assert.equal(complete(s),0);
});
test('Patrol pursuit caps stars, charges only once and preserves a nonnegative balance',()=>{
  const s=fresh(1);s.cash=80;
  alertPolice(s,2);alertPolice(s,2);assert.equal(s.wanted,3);
  assert.equal(pursuit(s,2,3),'');assert.match(pursuit(s,1,3),/80/);
  assert.equal(s.cash,0);assert.equal(s.wanted,0);
});
test('Auto weather and daylight follow independent clocks',()=>{
  const s=fresh(1);s.clock=0;s.seconds=121;
  assert.deepEqual(forecast(s),{daylight:0,weather:'Rain'});
  s.clock=12;s.weather='Fog';
  assert.deepEqual(forecast(s),{daylight:1,weather:'Fog'});
});

test('Crew traffic keeps actor identity and falls back to local simulation outside range or on timeout',async()=>{
  const {crewTraffic,streetPacket}=await import('../public/src/crew-traffic.mjs');
  const source={cars:[{id:8,x:1,y:0,z:0,h:3.14,v:3,brake:true,slot:2}],
    walkers:[{id:9,x:2,z:1,v:1,h:0,walking:true,side:5,lane:{road:{cls:1,width:8}}}]};
  const life={cars:[],walkers:[],reset(){this.cars.length=this.walkers.length=0}};
  const mirror=crewTraffic();
  const update=(x=0)=>mirror(life,streetPacket(source,{x:0,z:0}),.05,x,0);
  assert.equal(update(),true);
  const car=life.cars[0];
  assert.equal(car.slot,2);
  assert.equal(car.brake,true);
  assert.equal(life.walkers[0].y,.16);
  Object.assign(source.cars[0],{x:2,h:-3.14});
  update(100);
  assert.equal(life.cars[0],car);
  assert.ok(car.x>1&&car.x<2&&car.h>3);
  source.walkers.length=0;
  update();
  assert.equal(life.walkers.length,0);
  assert.equal(update(120),false);
  assert.equal(life.cars.length,0);
  assert.equal(update(),true);
  assert.equal(mirror(life,null,.05,0,0),false);
  assert.equal(life.cars.length,0);
});

test('Only the leader publishes nearby traffic, malformed slot numbers are dropped',async()=>{
  const {default:crews}=await import('../crews.cjs');
  const socket=playerId=>({playerId,readyState:1,bufferedAmount:0,send(raw){this.last=JSON.parse(raw)}});
  const host=socket(100),member=socket(101);
  for(const ws of [host,member])crews.receive(ws,{t:'crew',code:'UNIT01',stage:0});
  const packet={t:'world',stage:1,traffic:[0,0,[[2,0,0,0,0,0,0,100000]],[]]};
  crews.receive(member,packet);
  assert.equal(host.last.t,'crew');
  crews.receive(host,packet);
  assert.equal(member.last.traffic,null);
  packet.stage=2;
  packet.traffic[2][0][7]=0;
  crews.receive(host,packet);
  assert.deepEqual(member.last.traffic,packet.traffic);
  crews.leave(host);
  assert.equal(member.crew,null);
});

import { migrateStory } from '../public/src/career.mjs';
import { trials, endings } from '../public/src/shunya.mjs';
test('Shunya saves preserve legacy progress and never migrate twice',()=>{
  for(const [stage,expected] of [0,1,2,3,4,8,9,10,11].entries()){
    const s={stage,cash:2700,owned:[1,6]};
    migrateStory(s);migrateStory(s);
    assert.equal(s.stage,expected);
    assert.equal(s.cash,2700);
    assert.deepEqual(s.owned,[1,6]);
  }
});
test('Midnight, safe house and dawn line up with the trials',()=>{
  const s=fresh(1);
  for(let stage=0;stage<11;stage++){
    complete(s);
    if(s.stage===4)assert.equal(s.clock,0);
    if(s.stage===5)assert.equal(s.home,true);
  }
  assert.equal(s.clock,6);
  assert.deepEqual(trials[10].keys,Object.keys(endings));
  assert.equal(new Set(Object.values(endings)).size,3);
});

test('Sal trail stays clear of surveyed roads, water and buildings', async () => {
  const {nearTrail,trail,bend}=await import('../public/src/forest.mjs');
  for(let s=0;s<=400;s++){
    assert.ok(nearTrail(trail.x+bend(s),trail.z-s));
    assert.ok(Math.abs(bend(s)-bend(s+1))<.4);
  }
  const clear=p=>{
    let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
    for(let i=0;i<p.length;i+=2){
      left=Math.min(left,p[i]);right=Math.max(right,p[i]);
      top=Math.min(top,p[i+1]);bottom=Math.max(bottom,p[i+1]);
    }
    return right<trail.x-45||left>trail.x+45||bottom<trail.z-418||top>trail.z+22;
  };
  assert.ok(JSON.parse(readFileSync('map-data/base.json')).water.every(clear));
  for(const file of readdirSync('map-data').filter(f=>/^(roads|buildings)-/.test(f))){
    const rows=JSON.parse(readFileSync('map-data/'+file));
    const index=file.startsWith('roads')?2:1;
    assert.ok(rows.every(r=>clear(r[index])),file);
  }
});

import {profile,rebound,resetMotion} from '../public/src/drive.mjs';
function testRide(model=0,v=0){
  return {v,h:0,level:0,mesh:{userData:{model,two:model>=12}}};
}
function corner(hz,handbrake,wet=false,model=0){
  const c=testRide(model,19);
  for(let i=0;i<hz;i++)integrate(c,1/hz,0,1,false,true,handbrake,wet);
  return c;
}
test('Power, brake buildup, steering lock and weight transfer vary by class',()=>{
  const models=[0,2,11,14];
  assert.equal(new Set(models.map(id=>profile(id).kind)).size,4);
  const speeds=models.map(id=>{
    const c=testRide(id);
    integrate(c,1/60,1,0,false,true);
    const first=c.v;
    for(let n=0;n<120;n++)integrate(c,1/60,1,0,false,true);
    assert.ok(first>0&&c.v/121>first);
    return c.v;
  });
  assert.ok(speeds[2]>speeds[3]&&speeds[3]>speeds[0]&&speeds[0]>speeds[1]);
  assert.ok(profile(2).roll>profile(0).roll&&profile(0).roll>profile(11).roll);
  const low=testRide(0,6),fast=testRide(0,29);
  for(const c of [low,fast])for(let n=0;n<24;n++)integrate(c,1/60,0,1,false,true);
  assert.ok(low.steer>2*fast.steer);
  const stopping=models.map(id=>{
    const c=testRide(id,20);
    integrate(c,.01,0,0,true,true);
    assert.ok(c.brakePressure>0&&c.brakePressure<.25);
    for(let i=0;i<60;i++)integrate(c,1/60,0,0,true,true);
    return c.v;
  });
  assert.ok(stopping[1]>stopping[0]&&stopping[0]>stopping[2]);
});
test('Handbrake creates a recoverable slide and rain lowers cornering grip',()=>{
  const c=corner(60,true),dry=corner(60,false),wet=corner(60,false,true);
  assert.ok(c.side>4&&Math.abs(dry.side)<.1);
  assert.ok(Math.abs(wet.h)<Math.abs(dry.h));
  assert.ok(corner(60,true,false,14).side<c.side);
  for(let i=0;i<150;i++)integrate(c,1/60,0,0,false,true);
  assert.ok(Math.abs(c.side)<.01&&c.slide<.001);
  resetMotion(c);
  assert.equal(c.yawRate,0);
  assert.equal(c.lateralG,0);
});
test('Drifts stay consistent across 20 to 120 Hz',()=>{
  const baseline=corner(60,true);
  for(const hz of [20,30,90,120]){
    const c=corner(hz,true);
    assert.ok(Math.abs(c.v-baseline.v)<.1&&Math.abs(c.side-baseline.side)<.1);
    assert.ok(Math.abs(c.h-baseline.h)<.01);
  }
});
test('Wall response preserves glancing momentum and ignores separating contact',()=>{
  const c=testRide(0,20);
  assert.equal(rebound(c,0,-1),20);
  assert.ok(c.v<0&&Math.abs(c.v)<5);
  assert.equal(rebound(c,0,-1),0);
  c.v=20;c.side=-3;
  rebound(c,1,0);
  assert.ok(c.side>0&&c.v>16&&c.v<20);
  const light=testRide(0,12),heavy=testRide(2,12);
  for(const car of [light,heavy])rebound(car,0,-1,{v:0,h:0,model:2});
  assert.ok(light.v<heavy.v&&heavy.v<12);
});
