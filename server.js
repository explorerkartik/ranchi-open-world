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
  '.js': 'text/javascript',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

/* ---------- static files (gzip cached) ---------- */
const gzCache = new Map();
function serve(req, res) {
  let p;
  try { p = decodeURIComponent(req.url.split('?')[0]); } catch (e) { res.writeHead(400).end(); return; }
  if (p === '/healthz') { res.writeHead(200).end('ok'); return; }
  if (p === '/') p = '/index.html';
  const file = path.normalize(path.join(PUB, p));
  if (!file.startsWith(PUB)) { res.writeHead(403).end(); return; }
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404).end('Not found'); return; }
    const ext = path.extname(file);
    const headers = {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Cache-Control': ext === '.json' ? 'public, max-age=3600' : 'no-cache',
    };
    const wantsGz = /\bgzip\b/.test(req.headers['accept-encoding'] || '') && (ext === '.json' || ext === '.html');
    const send = (buf) => { res.writeHead(200, headers); res.end(buf); };
    fs.readFile(file, (e2, raw) => {
      if (e2) { res.writeHead(500).end(); return; }
      // index.html is stored as a fragment so it can also be published as an artifact
      const body = ext === '.html' ? Buffer.from('<!doctype html><meta charset="utf-8">' + raw.toString()) : raw;
      if (!wantsGz) { send(body); return; }
      const key = file + ':' + st.mtimeMs;
      const hit = gzCache.get(key);
      headers['Content-Encoding'] = 'gzip';
      if (hit) { send(hit); return; }
      zlib.gzip(body, (e3, z) => { if (e3) { delete headers['Content-Encoding']; send(body); return; } gzCache.set(key, z); send(z); });
    });
  });
}

const server = http.createServer(serve);

/* ---------- multiplayer ---------- */
const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 1024 });
const players = new Map(); // id -> state
let nextId = 1;
const dirty = new Set();

const num = (v, lim) => (typeof v === 'number' && isFinite(v) ? Math.max(-lim, Math.min(lim, v)) : 0);
const cleanName = (s) => String(s || 'Player').replace(/[^\p{L}\p{N} _.-]/gu, '').trim().slice(0, 14) || 'Player';

wss.on('connection', (ws) => {
  if (players.size >= MAX_PLAYERS) { ws.close(1013, 'full'); return; }
  const id = nextId++;
  const me = { id, name: 'Player' + id, c: id % 8, x: 0, z: 0, h: 0, m: 0, v: 0 };
  players.set(id, me);
  ws.isAlive = true;
  ws.on('pong', () => { ws.isAlive = true; });

  ws.send(JSON.stringify({ t: 'init', id, players: [...players.values()] }));
  broadcast({ t: 'join', p: me }, ws);

  ws.on('message', (data) => {
    let m;
    try { m = JSON.parse(data); } catch (e) { return; }
    if (m.t === 'hello') {
      me.name = cleanName(m.name);
      me.c = Math.abs(parseInt(m.c, 10) || 0) % 8;
      broadcast({ t: 'join', p: me }, ws);
    } else if (m.t === 'st') {
      me.x = num(m.x, 60000); me.z = num(m.z, 60000); me.h = num(m.h, 7);
      me.m = m.m === 1 ? 1 : 0; me.v = num(m.v, 80);
      dirty.add(id);
    }
  });
  ws.on('close', () => {
    players.delete(id); dirty.delete(id);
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
    if (q) p.push([q.id, +q.x.toFixed(2), +q.z.toFixed(2), +q.h.toFixed(3), q.m, +q.v.toFixed(1)]);
  }
  dirty.clear();
  if (p.length) broadcast({ t: 'tick', p });
}, 100);

// drop dead connections
setInterval(() => {
  for (const c of wss.clients) {
    if (c.isAlive === false) { c.terminate(); continue; }
    c.isAlive = false; c.ping();
  }
}, 25000);

server.listen(PORT, () => console.log('Ranchi Open World on http://localhost:' + PORT));
