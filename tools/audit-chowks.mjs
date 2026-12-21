// Run from the repository root. Count each source way once per neighbourhood.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { roadNames } from '../public/src/city-data.mjs';
import { addChowks, chowkSeeds, chowkRoads, touches } from '../public/src/chowks.mjs';
import { directions, edgeRoads } from '../public/src/chowk-directions.mjs';
const m=JSON.parse(fs.readFileSync('map-data/base.json'));
const roads=fs.readdirSync('map-data').sort().filter(f=>f.startsWith('roads-'))
  .flatMap(f=>JSON.parse(fs.readFileSync('map-data/'+f)));
addChowks(m);
const zones=chowkSeeds(m).map(({name,x,z})=>[name,x,z]);
assert.equal(zones.length,42);
if(process.argv.includes('--json')) {
  console.log(JSON.stringify(zones));
  process.exit(0);
}
const game=chowkRoads(roads,roadNames,zones);
const covered=new Set();
for(const [name,x,z] of zones) {
  assert(Math.hypot(x-1595.2,z+3846)<=10000,name);
  const counts=[0,0,0];
  let oneWay=0;
  roads.forEach(([cls,,p],i)=>{
    if(!touches(p,x,z)) return;
    assert.deepEqual(game[i][2],p,name+' way '+i);
    covered.add(i);
    counts[cls<=2?0:cls-2]++;
    if(directions[i]) oneWay++;
  });
  assert(counts.some(Boolean),name);
  console.log(name, 'classes 0–2 / 3 / 4',counts.join('/'),'one-way',oneWay);
}
assert.equal(edgeRoads.length,10);
for (const [,,p] of edgeRoads) assert(zones.some(([,x,z])=>touches(p,x,z)));
console.log(edgeRoads.length,'additional residential ways at the boundary');
for(const id of Object.keys(directions)) assert(covered.has(+id));
console.log(zones.length,'chowks,',covered.size,'distinct ways,',Object.keys(directions).length,'one-way');
// A new boundary lane can join another new lane before reaching the old map.
const keys=p=>Array.from({length:p.length/2},(_,i)=>p[2*i]+','+p[2*i+1]);
const connected=new Set(game.flatMap(r=>keys(r[2])));
const pending=new Set(edgeRoads.map(r=>keys(r[2])));
while(pending.size) {
  const before=pending.size;
  for (const lane of pending) if(lane.some(k=>connected.has(k))) {
    lane.forEach(k=>connected.add(k));
    pending.delete(lane);
  }
  assert(pending.size<before,'detached boundary lanes');
}
