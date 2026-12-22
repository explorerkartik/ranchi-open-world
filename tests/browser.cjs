// Optional extended check. Run the server separately, then use Node with
// Playwright and Chromium installed. Set CHROMIUM for a custom executable.
// In this test only, step the game clock by hand for deterministic physics.
// Draw only the frames we inspect. All simulation, state and WS code runs.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const url = process.env.GAME_URL || 'http://127.0.0.1:3000';
const offline = url.startsWith('file:');
const errors = [];
const tick = (p, n = 1, draw = false) => p.evaluate(([n, draw]) => window.stepGame(n, draw), [n, draw]);
async function game(browser, mobile = false, flat = false, preparePage) {
  const p = await browser.newPage({
    viewport: mobile
      ? process.env.LANDSCAPE
        ? { width: 844, height: 390 }
        : { width: 390, height: 844 }
      : { width: 1100, height: 680 },
    hasTouch: mobile,
    isMobile: mobile
  });
  p.on('pageerror', (e) => {
    console.error(e.message.slice(0, 200));
    errors.push(e.message.slice(0, 200));
  });
  p.on('console', (m) => {
    if (m.type() === 'warning' || m.type() === 'error') console.log(m.text().slice(0, 155));
  });
  if (offline) await p.context().setOffline(true);
  await p.addInitScript((flat) => {
    const raf = window.requestAnimationFrame.bind(window);
    let frame,
      clock = 0;
    window.requestAnimationFrame = (fn) => {
      if (fn.name === 'frame') {
        frame = fn;
        return 0;
      }
      return raf(fn);
    };
    window.stepGame = (n, draw) => {
      clock = Math.max(clock, performance.now());
      for (let i = 0; i < n; i++) {
        clock += 1000 / 30;
        window.drawTestFrame = draw && i >= n - 2;
        frame(clock);
      }
    };
    if (flat) {
      const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, ...args) {
        return type.includes('webgl') ? null : get.call(this, type, ...args);
      };
    } else {
      // The single-file game embeds Three inline, so a script load event is
      // not guaranteed. Wrap the renderer once its UMD factory has returned.
      let lib;
      Object.defineProperty(window, 'THREE', {
        configurable: true,
        get() {
          return lib;
        },
        set(obj) {
          lib = obj;
          queueMicrotask(() => {
            const Original = obj.WebGLRenderer;
            obj.WebGLRenderer = class extends Original {
              constructor(...args) {
                super(...args);
                const render = this.render.bind(this);
                this.render = (s, c) => {
                  if (window.drawTestFrame) render(s, c);
                };
                window.testWrapped = true;
              }
            };
          });
        }
      });
    }
  }, flat);
  if (preparePage) await preparePage(p);
  await p.goto(url, { timeout: 70000 });
  if (await p.locator("#config:not([open])").count()) await p.locator("#config > summary").click();
  await p.waitForFunction(() => window.__rw, null, { timeout: 60000, polling: 100 });
  // Multiplayer fixtures must start within the shared traffic radius.
  if(await p.locator('#startChowk').count())await p.selectOption('#startChowk',{label:'Kutchery Chowk'});
  if (!flat) {
    assert.equal(await p.evaluate(() => !!window.testWrapped), true);
    await p.waitForFunction(() => navigator.deviceMemory<=4 ? !!__rw.actors[__rw.current] : __rw.actors.filter(Boolean).length === 4, null, {
      timeout: 60000,
      polling: 100
    });
    await p.selectOption('#quality', process.env.QUALITY || 'lite');
  }
  return p;
}
async function shot(p, name) {
  if (!process.env.SHOTS) return;
  await tick(p, 3, true);
  await p.screenshot({ path: process.env.SHOTS + name + '.jpg', quality: 90, timeout: 120000 });
}
async function drive(p) {
  if (await p.locator('#cityPanel[open]').count()) await p.locator('#backCity').click();
  await p.keyboard.press('c');
  await tick(p, 3);
  await p.keyboard.press('f');
  await tick(p, 180);
  assert.equal(await p.evaluate(() => __rw.mode), 'car');
}
module.exports = { game, tick, drive, errors };
if (require.main === module) (async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM || undefined,
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage']
  });
  try {
    const a = await game(browser, !!process.env.MOBILE, !!process.env.FLAT);
    console.log(
      'City ready',
      await a.evaluate(() => [__rw.actors.length, __rw.map().roads.length, __rw.map().buildings.length])
    );
    if (!process.env.FLAT) {
      for (const id of await a.locator('#garage option').evaluateAll((els) => els.map((e) => e.value))) {
        await a.selectOption('#garage', id);
        await tick(a, 3);
        assert.equal(await a.evaluate(() => __rw.car.mesh.userData.model), +id);
        const facing = await a.evaluate(() => {
          const { belt, two, display } = __rw.car.mesh.userData;
          const eye = new THREE.Vector3(two ? 0 : 0.37, belt + (two ? 0.34 : 0.405), -0.25);
          const normal = new THREE.Vector3(0, 0, 1).applyQuaternion(display.quaternion);
          return normal.dot(eye.sub(display.position).normalize());
        });
        assert.ok(facing > 0.85, 'Instrument panel faces the driver on model ' + id);
      }
      await a.selectOption('#actor', '2');
      await a.selectOption('#outfit', '1');
      assert.equal(await a.evaluate(() => __rw.current), 2);
    }
    await a.selectOption('#garage', process.env.CAR || '14');
    await shot(a, 'garage');
    await a.locator('#play').click();
    await a.locator('#backCity').click();
    await tick(a, 4);
    assert.equal(await a.evaluate(() => new Set(__rw.pickups.map((k) => [k.x, k.z].join())).size), 8);
    await a.evaluate(() => {
      const {deck,map}=__rw;
      const path=map().roads.find(r=>r[4]==='Kantatoli Flyover')[2];
      const points=Array.from({length:path.length/2},(_,i)=>path.slice(2*i,2*i+2));
      for(const route of [points,points.slice().reverse()]) {
        let y=0;
        for(let i=1;i<route.length;i++) {
          const [x,z]=route[i-1], dx=route[i][0]-x, dz=route[i][1]-z;
          const d=Math.hypot(dx,dz);
          for(let t=0;t<d;t+=1) {
            const X=x+(dx*t+dz*3.4)/d, Z=z+(dz*t-dx*3.4)/d;
            const h=deck(X,Z,y);
            if(Math.abs(h-y)>.3 || (i>7 && i<route.length-7 && h<6))
              throw Error('Broken Kantatoli deck at '+i);
            y=h;
          }
        }
        if(y>.3) throw Error('Ramp did not return to ground');
      }
      if(deck(3626,-2248,0)>1) throw Error('Ground traffic jumped onto flyover');
    });
    const nav = await a.evaluate(() => {
      const { squares, nextSquare, junctionExits } = __rw;
      let approaches = 0, forward = 0, compass = 0;
      for (const q of squares) for (const arm of q.arms) {
        const { dx, dz } = arm, x = q.x+55*dx, z = q.z+55*dz;
        const r = nextSquare(x,z,dx,dz);
        approaches++;
        if (r) {
          if (r.p === q || (r.p.x-x)*dx+(r.p.z-z)*dz <= 0) throw Error('Reverse route at '+q.name);
          forward++;
        }
        if (!arm.destination) throw Error('Blank exit at '+q.name);
        if (/^(North|South|East|West)(-east|-west)?$/.test(arm.destination)) compass++;
      }
      if (squares.length !== 43 || !squares.some(q => q.name === 'Kantatoli Chowk' && q.arms.length) || !squares.some(q => q.name === 'Plaza Chowk Road')) throw Error('Missing junction');
      const lalpur = squares.find(q => q.name === 'Lalpur Chowk');
      return [approaches,forward,compass,junctionExits(lalpur,1,0),junctionExits(lalpur,-1,0)];
    });
    assert.ok(nav[0] >= 150 && nav[1] > 0);
    assert.ok(nav[3].includes('← East Jail Road Chowk'));
    assert.ok(nav[3].includes('↑ Kokar') && !nav[4].includes('↑ Kokar'));
    console.log('Approaches, forward routes, compass labels and Lalpur exits', nav);
    const street = await a.evaluate(() => {
      const { cars, walkers } = __rw.life;
      const before = [...cars, ...walkers].map(({ x, z }) => ({ x, z }));
      stepGame(24, false);
      const moved = (p, i) => Math.hypot(p.x - before[i].x, p.z - before[i].z) > 0.2;
      return [cars.length, walkers.length, cars.some(moved), walkers.some((p, i) => moved(p, i + cars.length))];
    });
    assert.ok(street[0] > 0 && street[1] > 0 && street[2] && street[3], 'Drivers and walkers move after spawn');
    console.log('Kutchery traffic and pedestrians moving');
    if (!process.env.FLAT) {
      await a.keyboard.press('v');
      await tick(a, 3);
      assert.equal(await a.evaluate(() => __rw.current), 3);
      await a.keyboard.press('b');
      await tick(a, 6);
      await shot(a, 'face');
      await a.keyboard.press('b');
      await tick(a, 3);
    }
    if (process.env.MOBILE) {
      const move = await a.evaluate(() => {
        const el = document.getElementById('c'),
          g = window.__rw;
        function touch(t, i, x, y) {
          el.dispatchEvent(
            new PointerEvent(t, { pointerType: 'touch', pointerId: i, clientX: x, clientY: y, bubbles: true })
          );
        }
        const left = innerWidth * 0.25,
          right = innerWidth * 0.7,
          y = innerHeight * 0.71;
        const px = g.P.x,
          pz = g.P.z,
          oldYaw = g.yaw;
        touch('pointerdown', 10, left, y);
        touch('pointermove', 10, left, y - 43);
        touch('pointerdown', 11, right, y);
        touch('pointermove', 11, right + 40, y - 8);
        window.stepGame(24, false);
        const moved = Math.hypot(g.P.x - px, g.P.z - pz);
        const look = Math.abs(oldYaw - g.yaw);
        touch('pointercancel', 10, left, y);
        touch('pointerup', 11, right + 40, y - 8);
        const x = g.P.x,
          z = g.P.z;
        window.stepGame(12, false);
        return { moved, look, drift: Math.hypot(x - g.P.x, z - g.P.z) };
      });
      assert.ok(move.moved > 0.5 && move.look > 0.1 && move.drift < 0.001);
      console.log('Touch joystick, simultaneous look and cancel OK');
    }
    await a.keyboard.press('Space');
    await tick(a, 10);
    assert.ok(await a.evaluate(() => __rw.jump > 0.5));
    await tick(a, 28);
    const h = await a.evaluate(() => __rw.yaw);
    await a.keyboard.down('q');
    await tick(a, 12);
    await a.keyboard.up('q');
    assert.notEqual(await a.evaluate(() => __rw.yaw), h);
    await a.keyboard.down('e');
    await tick(a, 12);
    await a.keyboard.up('e');
    await a.keyboard.press('m');
    assert.ok(await a.locator('#bigmap').isVisible());
    await a.keyboard.press('m');
    assert.ok(!(await a.locator('#bigmap').isVisible()));
    await a.locator('#help').click();
    assert.ok(await a.locator('#controls').isVisible());
    await a.keyboard.press('Escape');
    await a.locator('#controls').waitFor({ state: 'hidden' });
    console.log('Garage, jump, camera, map, controls OK');
    let b;
    if (!offline) {
      b = await game(browser, true, true);
      await b.selectOption('#garage', '11');
      await b.locator('#play').click();
      await b.locator('#backCity').click();
      await tick(b, 4);
      await a.waitForFunction(() => [...__rw.others.values()].some((o) => o.car.userData.model === 11), null, {
        polling: 80
      });
      await b.waitForFunction(
        (id) => [...__rw.others.values()].some((o) => o.car.userData.model === id),
        Number(process.env.CAR || 14),
        { polling: 80 }
      );
      await tick(a, 4);
      await tick(b, 4);
      const old = await a.evaluate(() => [...__rw.others.values()][0].tx);
      await b.keyboard.down('d');
      await tick(b, 32);
      await b.keyboard.up('d');
      await a.waitForFunction((x) => Math.abs([...__rw.others.values()][0].tx - x) > 0.3, old, { polling: 80 });
      console.log('Two clients exchanged model IDs and movement');
    }
    await drive(a);
    console.log('Entered vehicle');
    if (process.env.MOBILE) {
      for (const button of ['left','right','gas','reverse']) {
        const box = await a.locator('[data-drive="'+button+'"]').boundingBox();
        assert.ok(box && box.width>=44 && box.height>=44,button+' must have a touch target');
      }
      const press = (key,id,type) => a.locator('[data-drive="'+key+'"]').dispatchEvent(type,{pointerType:'touch',pointerId:id});
      await press('gas',72,'pointerdown');
      await press('left',73,'pointerdown');
      await tick(a,8);
      assert.ok(await a.evaluate(()=>__rw.car.v>0 && __rw.car.steer<0));
      await press('left',73,'pointercancel');
      await press('gas',72,'pointerup');
      await a.locator('#jump').dispatchEvent('pointerdown',{pointerType:'touch',pointerId:74});
      await tick(a,24);
      await a.locator('#jump').dispatchEvent('pointerup',{pointerType:'touch',pointerId:74});
      await press('reverse',75,'pointerdown');
      await tick(a,8);
      assert.ok(await a.evaluate(()=>__rw.car.v<0));
      await press('reverse',75,'pointerup');
      await tick(a,40);
      assert.equal(await a.locator('[data-drive].held').count(),0);
      console.log('Touch steering, accelerator, cancellation and reverse OK');
    }
    await shot(a, 'chase');
    await a.keyboard.press('l');
    await tick(a, 6);
    if (b)
      await b.waitForFunction(() => [...__rw.others.values()].some((o) => o.m === 1 && o.lights), null, {
        polling: 80
      });
    if (!process.env.FLAT) {
      await a.keyboard.press('b');
      await tick(a, 6);
      assert.ok(await a.evaluate(() => __rw.cockpit));
      await shot(a, 'cockpit');
    }
    await a.keyboard.down('w');
    await tick(a, 23);
    await a.keyboard.up('w');
    assert.ok(await a.evaluate(() => __rw.car.v > 0));
    if (process.env.MOBILE) {
      await a.locator('#jump').dispatchEvent('pointerdown', { pointerId: 71, pointerType: 'touch' });
      await a.locator('#c').dispatchEvent('pointerup', { pointerId: 42, pointerType: 'touch' });
      await tick(a, 35);
      await a.locator('#jump').dispatchEvent('pointercancel', { pointerId: 71, pointerType: 'touch' });
      console.log('Multi-touch brake sequence complete');
    } else {
      await a.keyboard.down('Space');
      await tick(a, 35);
      await a.keyboard.up('Space');
    }
    assert.equal(await a.evaluate(() => __rw.car.v), 0);
    await a.keyboard.press('f');
    await tick(a, 48);
    assert.equal(await a.evaluate(() => __rw.mode), 'foot');
    if (b) {
      const peerId = await b.evaluate(() => __rw.net.id);
      await b.close();
      await a.waitForFunction(id => !__rw.others.has(id), peerId, { polling: 80 });
    }
    await a.evaluate(() => {
      const k = __rw.pickups[0];
      __rw.P.x = k.x;
      __rw.P.z = k.z;
      window.stepGame(3, false);
    });
    assert.equal(await a.locator('#cnt').innerText(), '1/11');
    await a.locator('#exitCity').click();
    await a.locator('#resumeCity').click();
    await tick(a, 4);
    assert.equal(await a.locator('#cnt').innerText(), '1/11');
    console.log('Drive, lights, brake, exit, first chapter and resume OK');
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(String(e).slice(0, 600), e.stack?.slice(-480));
  process.exitCode = 1;
});
