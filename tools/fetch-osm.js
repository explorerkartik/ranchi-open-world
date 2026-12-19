#!/usr/bin/env node
// Downloads real Ranchi map data from OpenStreetMap (Overpass API) and writes public/ranchi_map.json
//
//   node tools/fetch-osm.js
//   node tools/fetch-osm.js --radius 22 --core 3.5
//   node tools/fetch-osm.js --fresh        (ignore tools/cache and download everything again)
//
// --radius  km around the centre for the big roads and water (must cover the whole Ring Road). Default 22.
// --core    km around the centre for buildings and small streets. Default 3.5.
// Env OVERPASS=https://your-endpoint/api/interpreter to force a mirror.
// Needs Node 18+ (built-in fetch).
//
// v0.4: buildings in 16 small tiles, partial answers rejected.
// v0.3: every step is cached in tools/cache, flaky steps are retried, water/landmarks/buildings are optional.

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const FRESH = process.argv.includes('--fresh');
const LAT0 = parseFloat(arg('lat', '23.3441'));   // Ranchi centre
const LON0 = parseFloat(arg('lon', '85.3096'));
const RADIUS = parseFloat(arg('radius', '22'));
const CORE = parseFloat(arg('core', '3.5'));
const OUT = arg('out', path.join(__dirname, '..', 'public', 'ranchi_map.json'));
const CACHE = path.join(__dirname, 'cache');

const ENDPOINTS = [
  process.env.OVERPASS,
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
].filter(Boolean);

const M_LAT = 110574, M_LON = 111320 * Math.cos(LAT0 * Math.PI / 180);
const toX = (lon) => (lon - LON0) * M_LON;
const toZ = (lat) => -(lat - LAT0) * M_LAT; // north is -z
const bbox = (km) => {
  const dlat = km * 1000 / M_LAT, dlon = km * 1000 / M_LON;
  return [LAT0 - dlat, LON0 - dlon, LAT0 + dlat, LON0 + dlon].map((v) => v.toFixed(5)).join(',');
};

/* ---------- network with cache, retry, dead-host skipping ---------- */
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const dead = new Set();               // hosts that could not even connect
const RETRY_CODES = [429, 500, 502, 503, 504];
const MAIN_TRIES = 5;                 // tries on the first (working) server
const WAITS = [8000, 20000, 40000, 60000]; // pause between tries

function errText(e) { return e.message + (e.cause ? ' / ' + (e.cause.code || e.cause.message) : ''); }

async function tryOnce(ep, query) {
  const res = await fetch(ep, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'Accept': 'application/json', 'User-Agent': 'ranchi-open-world/0.3 (personal game project)' },
    body: 'data=' + encodeURIComponent(query),
    signal: AbortSignal.timeout(400000),
  });
  if (!res.ok) { const e = new Error('HTTP ' + res.status); e.status = res.status; throw e; }
  const text = await res.text();
  let j;
  try { j = JSON.parse(text); } catch (_) { throw new Error('bad JSON (server sent an error page)'); }
  // Overpass sometimes answers 200 with a "remark" when it ran out of time/memory
  if (j.remark && /(runtime error|out of memory|timed out)/i.test(j.remark)) {   // partial answer, do not trust it
    throw new Error('server remark: ' + j.remark.slice(0, 80));
  }
  return j.elements || [];
}

async function overpass(query, label) {
  fs.mkdirSync(CACHE, { recursive: true });
  const key = path.join(CACHE, crypto.createHash('sha1').update(query).digest('hex').slice(0, 16) + '.json');
  if (!FRESH && fs.existsSync(key)) {
    try {
      const els = JSON.parse(fs.readFileSync(key, 'utf8'));
      console.log(`  ${label} ... cached (${els.length} elements)`);
      return els;
    } catch (_) { /* broken cache file, download again */ }
  }

  let lastErr;
  for (const ep of ENDPOINTS) {
    const host = new URL(ep).host;
    if (dead.has(host)) continue;
    // first usable server gets many tries, backups only one
    const tries = ep === ENDPOINTS[0] || host === 'overpass-api.de' ? MAIN_TRIES : 1;
    for (let k = 1; k <= tries; k++) {
      try {
        process.stdout.write(`  ${label} via ${host}${k > 1 ? ' (try ' + k + ')' : ''} ... `);
        const els = await tryOnce(ep, query);
        console.log(els.length + ' elements');
        fs.writeFileSync(key, JSON.stringify(els));
        return els;
      } catch (e) {
        lastErr = e;
        console.log('failed (' + errText(e) + ')');
        const code = e.cause && e.cause.code;
        const retryable = RETRY_CODES.includes(e.status) || /timeout|ETIMEDOUT|ECONNRESET|SOCKET|bad JSON|server remark/i.test(errText(e));
        if (code === 'UND_ERR_CONNECT_TIMEOUT' && host !== 'overpass-api.de') { dead.add(host); break; }
        if (!retryable) break;
        if (k < tries) {
          const w = WAITS[Math.min(k - 1, WAITS.length - 1)];
          console.log(`    waiting ${w / 1000}s then retrying ...`);
          await sleep(w);
        }
      }
    }
  }
  throw new Error('All Overpass endpoints failed for ' + label + ': ' + (lastErr ? errText(lastErr) : 'no endpoint reachable'));
}

// optional step: a failure prints a warning and returns [] instead of stopping the script
const skipped = [];
async function optional(query, label) {
  try { return await overpass(query, label); }
  catch (e) { console.log(`  WARNING: ${label} skipped (${e.message})`); skipped.push(label); return []; }
}

/* ---------- geometry helpers ---------- */
function rdp(p, tol) { // p = [[x,z],...]
  if (p.length < 3) return p;
  const keep = new Uint8Array(p.length); keep[0] = keep[p.length - 1] = 1;
  const st = [[0, p.length - 1]];
  while (st.length) {
    const [a, b] = st.pop(); let md = 0, mi = -1;
    const [x1, z1] = p[a], [x2, z2] = p[b], dx = x2 - x1, dz = z2 - z1, L = Math.hypot(dx, dz) || 1;
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs((p[i][0] - x1) * dz - (p[i][1] - z1) * dx) / L;
      if (d > md) { md = d; mi = i; }
    }
    if (md > tol && mi > 0) { keep[mi] = 1; st.push([a, mi], [mi, b]); }
  }
  return p.filter((_, i) => keep[i]);
}
const flat = (p) => { const o = []; for (const [x, z] of p) o.push(+x.toFixed(1), +z.toFixed(1)); return o; };
const area = (p) => { let a = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) a += p[j][0] * p[i][1] - p[i][0] * p[j][1]; return Math.abs(a / 2); };
const lenOf = (p) => { let l = 0; for (let i = 1; i < p.length; i++) l += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); return l; };
const proj = (geom) => geom.map((g) => [toX(g.lon), toZ(g.lat)]);
function hash(id) { let h = id | 0; h = Math.imul(h ^ (h >>> 16), 0x45d9f3b); h = Math.imul(h ^ (h >>> 16), 0x45d9f3b); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }

const CLS = { motorway: 0, motorway_link: 0, trunk: 0, trunk_link: 0, primary: 1, primary_link: 1, secondary: 2, secondary_link: 2, tertiary: 3, tertiary_link: 3 };

async function main() {
  console.log(`Centre ${LAT0}, ${LON0}  radius ${RADIUS} km  core ${CORE} km${FRESH ? '  (--fresh, cache ignored)' : ''}`);
  const big = bbox(RADIUS), core = bbox(CORE);
  const roads = [], water = [], buildings = [], placeMap = new Map();
  let ringKm = 0, ringWays = 0;

  // 1. major roads and any road named like a ring road (REQUIRED)
  const rq = `[out:json][timeout:300];(way["highway"~"^(motorway|trunk|primary|secondary|tertiary)(_link)?$"](${big});way["highway"]["name"~"ring ?road",i](${big}););out geom tags;`;
  for (const w of await overpass(rq, 'major roads and Ring Road')) {
    if (w.type !== 'way' || !w.geometry) continue;
    const hw = w.tags && w.tags.highway; if (!hw) continue;
    const name = (w.tags.name || '') + ' ' + (w.tags['name:en'] || '') + ' ' + (w.tags.ref || '');
    const ring = /ring ?road/i.test(name) ? 1 : 0;
    const cls = ring ? 0 : (hw in CLS ? CLS[hw] : 3);
    const pts = rdp(proj(w.geometry), 1.2);
    if (pts.length < 2) continue;
    if (ring) { ringKm += lenOf(pts) / 1000; ringWays++; }
    roads.push([cls, ring, flat(pts)]);
  }

  // 2. small streets, city core only (REQUIRED)
  const mq = `[out:json][timeout:300];way["highway"~"^(residential|unclassified|living_street)$"](${core});out geom tags;`;
  for (const w of await overpass(mq, 'city streets')) {
    if (w.type !== 'way' || !w.geometry) continue;
    const pts = rdp(proj(w.geometry), 1.2);
    if (pts.length >= 2) roads.push([4, 0, flat(pts)]);
  }

  // 3. water: lighter than before. Only named water, ways and relations in two separate small queries (OPTIONAL)
  const addWater = (geom) => { const p = proj(geom); if (p.length >= 4 && area(p) > 1500) water.push(flat(rdp(p, 2))); };
  const wq1 = `[out:json][timeout:120];way["natural"="water"]["name"](${big});out geom tags;`;
  const wq2 = `[out:json][timeout:120];relation["natural"="water"]["name"](${big});out geom tags;`;
  const wq3 = `[out:json][timeout:120];way["natural"="water"]["water"~"^(lake|reservoir|pond)$"](${big});out geom tags;`;
  const seen = new Set();
  for (const [q, lab] of [[wq1, 'lakes and dams (named ways)'], [wq3, 'lakes and dams (lake/reservoir ways)'], [wq2, 'lakes and dams (named relations)']]) {
    for (const e of await optional(q, lab)) {
      const id = e.type + e.id; if (seen.has(id)) continue; seen.add(id);
      if (e.type === 'way' && e.geometry) addWater(e.geometry);
      if (e.type === 'relation' && e.members) for (const m of e.members) if (m.role === 'outer' && m.geometry) {
        const g = m.geometry; if (g.length > 3 && g[0].lat === g[g.length - 1].lat && g[0].lon === g[g.length - 1].lon) addWater(g);
      }
    }
  }

  // 4. buildings, in 2x2 tiles so Overpass does not time out (OPTIONAL per tile)
  const [s, w, n, e] = core.split(',').map(parseFloat);
  const GRID = 4, tiles = [];   // 4x4 = 16 small tiles, each query is light so the server does not give 502/504
  for (let r = 0; r < GRID; r++) for (let c = 0; c < GRID; c++) {
    tiles.push([s + (n - s) * r / GRID, w + (e - w) * c / GRID, s + (n - s) * (r + 1) / GRID, w + (e - w) * (c + 1) / GRID]);
  }
  let ti = 0;
  for (const t of tiles) {
    ti++;
    const bq = `[out:json][timeout:120][maxsize:536870912];way["building"](${t.map((v) => v.toFixed(5)).join(',')});out geom tags;`;
    for (const b of await optional(bq, `buildings tile ${ti}/${tiles.length}`)) {
      if (b.type !== 'way' || !b.geometry || b.geometry.length < 4) continue;
      const p = proj(b.geometry); if (area(p) < 14) continue;
      const tg = b.tags || {}; let h = parseFloat(tg.height);
      if (!(h > 0)) { const lv = parseFloat(tg['building:levels']); h = lv > 0 ? lv * 3.2 : 0; }
      if (!(h > 0)) {
        const r = hash(b.id), isBig = /commercial|apartments|retail|office|hotel|hospital|school|university/.test(tg.building || '');
        h = isBig ? 12 + r * 18 : 6 + r * 7;
      }
      buildings.push([+Math.min(h, 90).toFixed(1), flat(rdp(p, 0.8))]);
    }
  }

  // 5. places, found by name so no coordinates are guessed (OPTIONAL)
  const names = [
    ['Ranchi Lake', 'lake', /Ranchi Lake|Bada Talab|Bara Talab|Ranchi Jheel/i],
    ['Pahari Mandir', 'temple', /(Pahari|Pahadi) (Mandir|Temple)|Ranchi Hill/i],
    ['Albert Ekka Chowk', 'chowk', /Albert Ekka|Jaipal Singh/i],
    ['Firayalal Chowk', 'chowk', /Firayalal|Firayalal/i],
    ['Jagannath Mandir', 'temple', /Jagannath (Temple|Mandir)/i],
    ['Morabadi Maidan', 'park', /Morabadi/i],
    ['Birsa Munda Airport', 'other', /Birsa Munda (Airport|International)/i],
    ['Ranchi Junction', 'other', /Ranchi (Junction|Railway)/i],
    ['Kanke Dam', 'lake', /Kanke Dam|Gonda Dam/i],
    ['Hatia Dam', 'lake', /Hatia Dam/i],
    ['Tagore Hill', 'park', /Tagore Hill|Morabadi Hill/i],
    ['Rock Garden', 'park', /Rock Garden/i],
    ['RIMS', 'other', /^(RIMS|Rajendra Institute)/i],
    ['Ranchi University', 'other', /Ranchi University/i],
  ];
  const pq = `[out:json][timeout:200];nwr["name"~"Ranchi Lake|Pahari Mandir|Ranchi Hill|Albert Ekka|Jaipal Singh|Firayalal|Jagannath|Morabadi|Birsa Munda|Ranchi Junction|Ranchi Railway|Kanke Dam|Gonda Dam|Hatia Dam|Tagore Hill|Rock Garden|RIMS|Rajendra Institute|Ranchi University|Pahadi|Pahari|Bada Talab|Bara Talab|Ranchi Jheel|Ranchi Hill",i](${big});out center tags;`;
  for (const el of await optional(pq, 'landmarks')) {
    const nm = (el.tags && (el.tags.name || el.tags['name:en'])) || '';
    const lat = el.lat || (el.center && el.center.lat), lon = el.lon || (el.center && el.center.lon);
    if (!nm || !lat) continue;
    for (const [label, kind, re] of names) {
      if (re.test(nm) && !placeMap.has(label)) placeMap.set(label, { name: label, kind, x: +toX(lon).toFixed(1), z: +toZ(lat).toFixed(1) });
    }
  }
  const places = [...placeMap.values()];

  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify({ origin: { lat: LAT0, lon: LON0 }, roads, water, buildings, places }));
  const mb = (fs.statSync(OUT).size / 1048576).toFixed(1);
  console.log(`\nWrote ${OUT} (${mb} MB)`);
  console.log(`roads ${roads.length}, water ${water.length}, buildings ${buildings.length}, places ${places.length}: ${places.map((p) => p.name).join(', ')}`);
  console.log(`Ring Road: ${ringWays} ways, ${ringKm.toFixed(1)} km found` + (ringKm < 60 ? '  <-- Wikipedia says about 86 km, so try a bigger --radius or check OSM names.' : ''));
  if (skipped.length) console.log(`\nSkipped (run "npm run map" again later, finished steps come from cache):\n  - ${skipped.join('\n  - ')}`);
}
main().catch((e) => { console.error('\n' + e.message + '\n(Finished steps are saved in tools/cache, just run "npm run map" again.)'); process.exit(1); });
