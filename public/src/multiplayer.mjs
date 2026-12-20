// 'hello' declares appearance. 'st' updates motion. Older peers may omit
// all appended fields, so keep the first six tick values in the original order.
export function connectPlayers({ profile, state, join, remove, status }) {
  const others = new Map();
  const net = { ws: null, id: 0, on: false, others, connect, hello, send, handle };
  function sendObject(obj) {
    if (net.on && net.ws.readyState === 1) net.ws.send(JSON.stringify(obj));
  }
  function send() {
    sendObject({ t: 'st', ...state() });
  }
  function hello() {
    const p = profile();
    if (p) {
      sendObject({ t: 'hello', ...p });
      send();
    }
  }
  function update() {
    status(net.on, others.size + 1);
  }
  function connect() {
    if (!/^https?:$/.test(location.protocol)) return;
    const ws = (net.ws = new WebSocket(
      (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws'
    ));
    ws.onopen = () => {
      net.on = true;
      update();
      hello();
    };
    ws.onmessage = (e) => {
      let m;
      try {
        m = JSON.parse(e.data);
      } catch {
        return;
      }
      handle(m);
    };
    ws.onclose = () => {
      net.on = false;
      others.forEach(remove);
      others.clear();
      update();
      setTimeout(connect, 3000);
    };
  }
  function upsert(p) {
    if (p.id === net.id) return;
    const old = others.get(p.id);
    const model = Number.isInteger(p.model) && p.model !== 4 && p.model >= 0 && p.model <= 15 ? p.model : p.c % 4;
    const signature = [p.name, p.c, model, p.actor, p.paint].join('|');
    if (old?.signature === signature) return;
    if (old) remove(old);
    const o = join({ ...p, model });
    Object.assign(o, {
      signature,
      tx: p.x,
      tz: p.z,
      th: p.h,
      ty: p.y || 0,
      m: p.m,
      v: p.v || 0,
      steer: p.steer || 0,
      lights: p.lights,
      brake: p.brake,
      seen: false
    });
    others.set(p.id, o);
  }
  function handle(m) {
    if (m.t === 'init') {
      net.id = m.id;
      m.players.forEach(upsert);
      update();
    } else if (m.t === 'join') {
      upsert(m.p);
      update();
    } else if (m.t === 'leave') {
      const old = others.get(m.id);
      if (old) remove(old);
      others.delete(m.id);
      update();
    } else if (m.t === 'tick') {
      for (const [id, x, z, h, mode, v, y = 0, steer = 0, lights = false, brake = false] of m.p) {
        const o = others.get(id);
        if (!o) continue;
        Object.assign(o, { tx: x, tz: z, th: h, ty: y, m: mode, v, steer, lights, brake });
        if (!o.seen || Math.hypot(x - o.group.position.x, z - o.group.position.z) > 45) {
          o.seen = true;
          o.group.position.set(x, y, z);
          o.group.rotation.y = h;
        }
      }
    }
  }
  return net;
}
