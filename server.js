// Ranchi Open World: static file server + WebSocket multiplayer relay.
const http = require('http');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { WebSocketServer } = require('ws');

const PORT = process.env.PORT || 3000;
const PUB = path.join(__dirname, 'public');
const MAX_PLAYERS = 60;
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.json': 'application/json',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.glb': 'model/gltf-binary',
  '.js': 'text/javascript',
  '.png': 'image/png',
  '.ico': 'image/x-icon'
};

/* ---------- static files (gzip cached) ---------- */
const gzCache = new Map();
// OSM extracts around Kutchery Chowk. Keep the public map URL stable.
const dataDir = path.join(__dirname, 'map-data');
const files = fs.readdirSync(dataDir).sort();
const readPart = (name) => JSON.parse(fs.readFileSync(path.join(dataDir, name), 'utf8'));
const city = readPart('base.json');
for (const key of ['roads', 'buildings']) {
  city[key] = files.filter((name) => name.startsWith(key + '-') && name.endsWith('.json')).flatMap(readPart);
}
if (!city.roads.length || !city.buildings.length) throw Error('Missing Ranchi map data');
const mapBody = Buffer.from(JSON.stringify(city));
const compressedMap = zlib.gzipSync(mapBody);
const cloud = require('./accounts.cjs').accounts(process.env.RCC_DATABASE_URL);
function serve(req, res) {
  let p;
  try {
    p = decodeURIComponent(req.url.split('?')[0]);
  } catch (e) {
    res.writeHead(400).end();
    return;
  }
  if (p.startsWith('/api/')) return cloud(req,res,p);
  if (p === '/healthz') {
    res.writeHead(200).end('ok');
    return;
  }
  if (p === '/ranchi_map.json') {
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Vary', 'Accept-Encoding');
    if (/\bgzip\b/.test(req.headers['accept-encoding'] || '')) {
      res.setHeader('Content-Encoding', 'gzip');
      return res.end(compressedMap);
    }
    return res.end(mapBody);
  }
  if (p === '/') p = '/index.html';
  const file = path.normalize(path.join(PUB, p));
  if (!file.startsWith(PUB)) {
    res.writeHead(403).end();
    return;
  }
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) {
      res.writeHead(404).end('Not found');
      return;
    }
    const ext = path.extname(file);
    const headers = {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Cache-Control': ext === '.json' ? 'public, max-age=3600' : 'no-cache'
    };
    const wantsGz =
      /\bgzip\b/.test(req.headers['accept-encoding'] || '') &&
      ['.json', '.html', '.css', '.mjs', '.js'].includes(ext);
    const send = (buf) => {
      res.writeHead(200, headers);
      res.end(buf);
    };
    fs.readFile(file, (e2, raw) => {
      if (e2) {
        res.writeHead(500).end();
        return;
      }
      const body = raw;
      if (!wantsGz) {
        send(body);
        return;
      }
      const key = file + ':' + st.mtimeMs;
      const hit = gzCache.get(key);
      headers['Content-Encoding'] = 'gzip';
      if (hit) {
        send(hit);
        return;
      }
      zlib.gzip(body, (e3, z) => {
        if (e3) {
          delete headers['Content-Encoding'];
          send(body);
          return;
        }
        gzCache.set(key, z);
        send(z);
      });
    });
  });
}

const server = http.createServer(serve);

/* ---------- multiplayer ---------- */
const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 4096 });
const crews=require('./crews.cjs');
const players = new Map(); // id -> state
let nextId = 1;
const dirty = new Set();
const { validModel } = require('./models.cjs');

const num = (v, lim) => (typeof v === 'number' && isFinite(v) ? Math.max(-lim, Math.min(lim, v)) : 0);
const cleanName = (s) =>
  String(s || 'Player')
    .replace(/[^\p{L}\p{N} _.-]/gu, '')
    .trim()
    .slice(0, 14) || 'Player';

wss.on('connection', (ws) => {
  if (wss.clients.size > MAX_PLAYERS) {
    ws.close(1013, 'full');
    return;
  }
  const id = nextId++;
  ws.playerId=id;
  const me = {
    id,
    name: 'Player' + id,
    c: id % 8,
    model: id % 4,
    actor: 0,
    paint: 0,
    y: 0,
    steer: 0,
    lights: false,
    brake: false,
    x: 0,
    z: 0,
    h: 0,
    m: 0,
    v: 0
  };

  ws.isAlive = true;
  ws.on('pong', () => {
    ws.isAlive = true;
  });

  ws.send(JSON.stringify({ t: 'init', id, players: [...players.values()] }));
  ws.on('message', (data) => {
    let m;
    try {
      m = JSON.parse(data);
    } catch (e) {
      return;
    }
    if (!m || typeof m !== 'object') return;
    if (m.t === 'hello') {
      players.set(id, me);
      me.name = cleanName(m.name);
      me.c = Math.abs(parseInt(m.c, 10) || 0) % 8;
      me.model = validModel(m.model) ? m.model : me.c % 4;
      me.actor = Number.isInteger(m.actor) && m.actor >= 0 && m.actor < 4 ? m.actor : 0;
      me.paint = Number.isInteger(m.paint) && m.paint >= 0 && m.paint < 4 ? m.paint : 0;
      broadcast({ t: 'join', p: me }, ws);
    } else if (m.t === 'st' && players.has(id)) {
      me.x = num(m.x, 60000);
      me.z = num(m.z, 60000);
      me.h = num(m.h, 7);
      me.m = m.m === 1 ? 1 : 0;
      me.v = num(m.v, 80);
      me.y = num(m.y, 190);
      me.steer = num(m.steer, 0.7);
      me.lights = m.lights === true;
      me.brake = m.brake === true;
      dirty.add(id);
    } else if(players.has(id)) crews.receive(ws,m);
  });
  ws.on('close', () => {
    if (!players.delete(id)) return;
    crews.leave(ws);
    dirty.delete(id);
    broadcast({ t: 'leave', id });
  });
  ws.on('error', () => {});
});

function broadcast(obj, except) {
  const s = JSON.stringify(obj);
  for (const c of wss.clients) if (c !== except && c.readyState === 1) c.send(s);
}

// batch movement updates 10 times a second
setInterval(() => {
  if (!dirty.size) return;
  const p = [];
  for (const id of dirty) {
    const q = players.get(id);
    if (q)
      p.push([
        q.id,
        +q.x.toFixed(2),
        +q.z.toFixed(2),
        +q.h.toFixed(3),
        q.m,
        +q.v.toFixed(1),
        +q.y.toFixed(2),
        +q.steer.toFixed(2),
        q.lights,
        q.brake
      ]);
  }
  dirty.clear();
  if (p.length) broadcast({ t: 'tick', p });
}, 100);

// drop dead connections
setInterval(() => {
  for (const c of wss.clients) {
    if (c.isAlive === false) {
      c.terminate();
      continue;
    }
    c.isAlive = false;
    c.ping();
  }
}, 25000);

server.listen(PORT, () => console.log('Ranchi Open World on http://localhost:' + PORT));
