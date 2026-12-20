// Run from the project root. Counts OSM ways, not distinct physical streets.
import fs from 'node:fs';
import { roadNames } from '../public/src/city-data.mjs';
import { combineRoads } from '../public/src/corridors.mjs';
import { inKutcheryRadius, streetNames } from '../public/src/street-names.mjs';

const names = streetNames(roadNames);
const roads = fs.readdirSync('map-data').sort().filter(f=>f.startsWith('roads-'))
  .flatMap(f=>JSON.parse(fs.readFileSync('map-data/'+f)));
const found = new Set(), unknown = [];
let total = 0;
combineRoads(roads,roadNames).forEach(([,ring,p],id)=>{
  const labels = new Set();
  for(let i=2;i<p.length;i+=2){
    const s={x1:p[i-2],z1:p[i-1],x2:p[i],z2:p[i+1]};
    if(!inKutcheryRadius(s)) continue;
    labels.add(id===61 && (s.z1+s.z2)/2 < -2999.7 ? 'Plaza Chowk Road' : names[id] || (ring?'Ring Road':null));
  }
  if(!labels.size) return;
  total++;
  if(labels.has(null)) unknown.push(id);
  for(const name of labels) if(name) found.add(name);
});
console.log({total,named:total-unknown.length,unnamed:unknown.length,distinct:found.size});
if(process.argv.includes('--list')) console.log([...found].sort().join('\n'));
if(process.argv.includes('--unknown')) console.log(unknown.join(','));
