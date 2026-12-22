// Start the local game server and run node tests/bridges.cjs with Playwright.
// Drive the player vehicle at 13 m/s with scripted steering and no NPC traffic.
// Only expose the existing physics step to the local Playwright test page.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { game, tick, drive, errors } = require('./browser.cjs');

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM || undefined,
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage']
  });
  try {
    const p = await game(browser, !!process.env.MOBILE, !!process.env.FLAT, async (page) => {
      await page.route('**/game.mjs*', async (route) => {
        const response = await route.fetch();
        const body = (await response.text()).replace('window.__rw = {', 'window.__rw = { updateCar,');
        await route.fulfill({ response, body });
      });
    });
    await p.locator('#play').click();
    await tick(p, 4);
    await drive(p);
    // A map pin below the deck must land on the street outside the island.
    const distance = await p.evaluate(() => {
      const { car, teleport, updateCar, squares } = __rw;
      const q = squares.find(s => /Rajendra Chowk/i.test(s.name));
      teleport(q.x, q.z);
      const { x, z } = car;
      for (let i = 0; i < 45; i++) updateCar(1/30, 1, 0, false);
      return Math.hypot(car.x - x, car.z - z);
    });
    assert.ok(distance > 3, 'Rajendra Chowk must have a clear ground departure');
    const results = await p.evaluate(() => {
      const { map, updateCar, car: c, life, teleport } = __rw,
        roads = map().roads;
      const k = roads.findIndex((r) => r[4] === 'Kantatoli Flyover');
      const pairs = [
        ['Ratu', [19495], [19496]],
        ['Kanta', [k], [-k]],
        [
          'Siram',
          [19417, 19436, 19415, 19430, 19431, 19434, 19435, 19413, 19424, 19060],
          [19412, 19414, 19433, 19432, 19429, 19428, 19416, 19437, 19440, 19439, 19438, 19418]
        ],
        ['Kadru', [194], [-194]],
        ['Dibdhi', [431, 19238], [-19238, -431]],
        ['East', [4332, 19082], [-19082, -4332]],
        ['MG', [58], [2263]],
        ['Namkum', [3158], [-3158]]
      ];
      function path(ids) {
        let a = [];
        for (const id of ids) {
          const p = roads[Math.abs(id)][2],
            b = Array.from({ length: p.length / 2 }, (_, i) => p.slice(2 * i, 2 * i + 2));
          if (id < 0) b.reverse();
          if (a.length && a.at(-1).join() != b[0].join()) throw Error('Gap before ' + id);
          a.push(...b.slice(a.length ? 1 : 0));
        }
        return a;
      }
      function run(pts, w, ground = false) {
        if (pts.length < 2) throw Error('No road points');
        const targets = [];
        let dist = 0;
        for (let i = 1; i < pts.length; i++) {
          const [x, z] = pts[i - 1],
            dx = pts[i][0] - x,
            dz = pts[i][1] - z,
            d = Math.hypot(dx, dz);
          if (!d) continue;
          for (let j = 0; j <= Math.ceil(d / 3); j++) {
            const t = j / Math.ceil(d / 3);
            targets.push([x + t * dx + (w * dz) / d, z + t * dz - (w * dx) / d, dist + t * d]);
          }
          dist += d;
        }
        const [x, z] = targets[0];
        teleport(x, z);
        life.cars.splice(0);
        Object.assign(c, { x, z, level: 0, v: 13, damage: 0, steer: 0, fuel: 100 });
        let peak = 0,
          min = Infinity,
          jump = 0;
        for (const [X, Z, along] of targets) {
          let count = 0;
          while (Math.hypot(X - c.x, Z - c.z) > 0.52) {
            c.h = Math.atan2(X - c.x, Z - c.z);
            c.v = 13;
            const y = c.level;
            updateCar(1 / 30, 0, 0, false);
            peak = Math.max(peak, c.level);
            jump = Math.max(jump, Math.abs(y - c.level));

            if (along > 130 && dist - along > 130) min = Math.min(min, c.level);
            if (++count > 40 || c.v < 5)
              return ['block', ...[along, c.x, c.z, c.level, c.v].map((v) => +v.toFixed(2))];
          }
        }
        return [
          (peak > 5 && min > 5 && c.level < 0.3 && jump < 0.2) || (ground && peak < 0.85) ? 'pass' : 'height',
          Math.round(dist),
          +peak.toFixed(2),
          ground ? null : +min.toFixed(2),
          +c.level.toFixed(2),
          +jump.toFixed(2)
        ];
      }
      const out = [];
      for (const [name, a, b] of pairs) {
        const w = name === 'Kanta' ? 3.4 : 2.2;
        // Confirm that an elevated mesh loads at the midpoint of every route.
        if (__rw.chunks.size) {
          const pts = path(a),
            [x, z] = pts[Math.floor(pts.length / 2)];
          teleport(x, z);
          let elevated = false;
          for (const { road } of __rw.chunks.values()) {
            if (!road) continue;
            const v = road.geometry.attributes.position.array;
            for (let j = 0; j < v.length; j += 3) {
              if (!Number.isFinite(v[j] + v[j + 1] + v[j + 2])) throw Error('Invalid vertex on ' + name);
              if (v[j + 1] > 4.5 && Math.hypot(x - v[j], z - v[j + 2]) < 60) elevated = true;
            }
          }
          if (!elevated) throw Error('Missing elevated road mesh on ' + name);
        }
        out.push([name, run(path(a), w), run(path(b), w)]);
        if (['Ratu', 'Siram'].includes(name))
          for (let off of [1.7, 2.7, 3.1]) out.push([name + off, run(path(a), off), run(path(b), off)]);
      }
      const spur = path([19412, 19414, 19433, 19432, 19429, 19428, 19416, 19437, 19440, 19439, 19438, 19418]);
      const fork = spur.findIndex(([x, z]) => x === 1705.3 && z === -46.8);
      out.push(['branch', run(spur.slice(0, fork).concat(path([19441])), 2.2)]);
      for (const [name, id, d] of [
        ['Ratu', 19534, 9],
        ['Siram', 15655, 15],
        ['Kadru', 19541, 12],
        ['Dibdhi', 17391, 25],
        ['East', 11621, 404],
        ['MG', 18592, 12],
        ['Namkum', 37, 130],
        ['Kanta', 17998, 0]
      ]) {
        let t = 0,
          pts = [];
        const orig = path([id]);
        for (let i = 1; i < orig.length; i++) {
          const [x, z] = orig[i - 1],
            [X, Z] = orig[i],
            len = Math.hypot(X - x, Z - z);
          for (let j = 0; j < len; j += 1)
            if (Math.abs(t + j - d) <= 20) pts.push([x + ((X - x) * j) / len, z + ((Z - z) * j) / len]);
          t += len;
        }
        if (name === 'Kanta')
          pts = [
            [3597, -2273],
            [3658, -2240]
          ];
        const offset = name === 'Kanta' ? 0 : 1.9;
        out.push([name + ' under', run(pts, offset, true), run(pts.slice().reverse(), offset, true)]);
      }
      return out;
    });
    await tick(p, 1, true);
    assert.equal(results.length, 23);
    for (const [name, ...runs] of results) {
      console.log(name, ...runs);
      for (const run of runs) assert.equal(run[0], 'pass', name + ' ' + JSON.stringify(run));
    }
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
})();
