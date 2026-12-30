import { streetHeight } from './crew-traffic.mjs';
// Reuse the garage designs and articulated walkers. Bake each rigid group
// once, keeping wheel pivots, brake lamps and walking joints independent.
const paints = [2, 0, 7, 4, 1, 5];
const models = [1, 0, 8, 9, 7, 3];
const shirts = [0x147e84, 0xd76844, 0x544674, 0x4694c5, 0xe3b44b, 0xf5e7d6, 0x982f53];
const skins = [0xc28a60, 0x8c543b, 0xb77655, 0xdfa87d];

function bake(root, include) {
  const positions = [], normals = [], colors = [], indices = [];
  const vertex = new THREE.Vector3(), transform = new THREE.Matrix4(), normal = new THREE.Matrix3();
  root.updateWorldMatrix(true, true);
  const inverse = root.matrixWorld.clone().invert();
  root.traverse((part) => {
    if (!part.isMesh || !include(part)) return;
    const { position, normal: n } = part.geometry.attributes;
    const color = part.material.color;
    const base = positions.length / 3;
    transform.multiplyMatrices(inverse, part.matrixWorld);
    normal.getNormalMatrix(transform);
    for (let i = 0; i < position.count; i++) {
      vertex.fromBufferAttribute(position, i).applyMatrix4(transform);
      positions.push(vertex.x, vertex.y, vertex.z);
      vertex.fromBufferAttribute(n, i).applyNormalMatrix(normal);
      normals.push(vertex.x, vertex.y, vertex.z);
      colors.push(color.r, color.g, color.b);
    }
    const index = part.geometry.index;
    if (index) for (const i of index.array) indices.push(base + i);
    else for (let i = 0; i < position.count; i++) indices.push(base + i);
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  return geometry;
}

export function createStreetView({ scene, makeCar, releaseVehicle, makeHuman, swing, shadow, pack }) {
  const group = new THREE.Group();
  group.name = 'Street traffic';
  scene.add(group);
  const fleet = [], crowd = [], prototypes = [];
  const paint = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 78, specular: 0x626578 });
  const glass=new THREE.MeshPhongMaterial({color:0x334c5c,specular:0xbae1ff,shininess:110,transparent:true,opacity:.78,depthWrite:false});
  const beams=[0xaab3b7,0xffefd2].map(color=>new THREE.MeshBasicMaterial({color}));
  const cloth = new THREE.MeshLambertMaterial({ vertexColors: true });
  const lights = [0x980f1e, 0xff4139].map((color) => new THREE.MeshBasicMaterial({ color }));
  function shade(mesh, w, l, y) {
    const disk = new THREE.Mesh(shadow.geometry, shadow.material);
    disk.rotation.x = -Math.PI / 2;
    disk.scale.set(w, l, 1);
    disk.position.y = y;
    mesh.add(disk);
  }
  function buildVehicle(i) {
    const source = makeCar(paints[i], models[i]);
    const { chassis, wheels, tail, headlamp, L, W } = source.userData;
    const model = {
      body: bake(chassis,m=>m.material!==tail&&m.material!==headlamp&&!m.material.transparent),
      glass:bake(chassis,m=>m.material.transparent),
      beams:bake(chassis,m=>m.material===headlamp),
      lamps: bake(chassis, (m) => m.material === tail),
      wheel: bake(wheels[0].spin, () => true),
      positions: wheels.map((w) => w.pivot.position.clone()), r: wheels[0].r, L, W
    };
    releaseVehicle(source);
    return model;
  }
  function vehicle(i) {
    const k = i % models.length;
    const model = prototypes[k] ||= buildVehicle(k);
    const car = new THREE.Mesh(model.body, paint);
    const lamps = new THREE.Mesh(model.lamps, lights[0]);
    const front=new THREE.Mesh(model.beams,beams[0]);
    car.add(lamps,front,new THREE.Mesh(model.glass,glass));
    const wheels = model.positions.map((position) => {
      const wheel = new THREE.Mesh(model.wheel, paint);
      wheel.position.copy(position);
      car.add(wheel);
      return wheel;
    });

    const host=new THREE.Group();
    host.add(car);
    shade(host, model.W * 1.2, model.L * 1.1, 0.096);
    group.add(host);
    return { model: models[k], paintIndex: paints[k], mesh: host, original:car, W:model.W,L:model.L, wheels, lamps, front, r: model.r };
  }
  function person(i) {
    const mesh = makeHuman(shirts[i % shirts.length], skins[i % skins.length]);
    const { body, torso, legs, knees, arms, elbows } = mesh.userData;
    // Bake only rigid children; keep the skeleton used by swing().
    const joints = new Set([body, torso, ...legs, ...knees, ...arms, ...elbows]);
    for (const joint of joints) {
      const parts = joint.children.filter((node) => !joints.has(node));
      const geometry = bake(joint, (m) => {
        let child = m;
        while (child.parent !== joint) child = child.parent;
        return parts.includes(child);
      });
      joint.remove(...parts);
      joint.add(new THREE.Mesh(geometry, cloth));
    }
    mesh.userData.phase = i * 2.7;
    mesh.scale.setScalar(0.91 + (i % 5) * 0.026);
    shade(mesh, 0.43, 0.31, 0.09);
    group.add(mesh);
    const blood = new THREE.Mesh(new THREE.CircleGeometry(1,16),
      new THREE.MeshBasicMaterial({color:0x851722,transparent:true,depthWrite:false}));
    blood.rotation.x = -Math.PI/2;
    blood.position.set(0,0.012,1.15);
    blood.visible = false;
    mesh.add(blood);
    return { mesh, blood };
  }
  // Keep a bounded pool. A despawn must not change the model or colour
  // of any other driver that is still visible.
  function renderPool(pool, actors, create, pose) {
    const active = new Set(actors);
    for (const slot of pool) if (!active.has(slot.actor)) {
      slot.actor = null;
      slot.mesh.visible = false;
    }
    for (const actor of actors) {
      let slot = actor.remote ? pool[actor.slot] : pool.find((s) => s.actor === actor) || pool.find((s) => !s.actor);
      if (!slot) {
        const index=actor.remote?actor.slot:pool.length;
        while(pool.length<=index){
          const next=create(pool.length);
          next.mesh.visible=false;
          pool.push(next);
        }
        slot=pool[index];
      }
      slot.actor = actor;
      actor.slot=pool.indexOf(slot);
      const { mesh } = slot;
      mesh.visible = true;
      mesh.position.set(actor.x, actor.y, actor.z);
      mesh.rotation.y = actor.h;
      pose(slot, actor);
    }
  }
  return (life, dt, hidden, night=false, x=0,z=0,lite=false) => {
    group.visible = !hidden;
    if (hidden) return;
    renderPool(fleet, life.cars, vehicle, (slot, car) => {
      car.model = slot.model;
      car.paintIndex = slot.paintIndex;
      slot.lamps.material = lights[Number(car.brake)];
      slot.front.material=beams[Number(night)];
      const heading=car.h-(slot.lastHeading??car.h);
      const steer=car.steer??Math.atan2(Math.sin(heading),Math.cos(heading))*3;
      slot.lastHeading=car.h;
      const near=(car.x-x)**2+(car.z-z)**2 < (lite?32:75)**2;
      slot.original.visible=!pack?.update(slot.mesh,slot.model,slot.paintIndex,slot.L,slot.W,
        near,night,car.brake,car.travelled,Math.max(-.5,Math.min(.5,steer)));
      if(!slot.original.visible)return;
      for(const wheel of slot.wheels){
        wheel.rotation.set(car.travelled/slot.r,wheel.position.z>0?Math.max(-.5,Math.min(.5,steer)):0,0,'YXZ');
      }
    });
    renderPool(crowd, life.walkers, person, ({ mesh, blood }, p) => {
      mesh.position.y = streetHeight(p);
      const age = 4 - (p.down || 0);
      const tilt = Math.min(1,(age/.46)**2,(p.down || 0)/.85);
      mesh.rotation.set(0,p.h,0);
      const {body,arms,knees} = mesh.userData;
      body.rotation.x = tilt * Math.PI/2;
      blood.visible = age > .42 && p.down > 0;
      if (blood.visible) {
        const r = Math.min(.36,(age-.42)*.52);
        blood.scale.set(r,r*.69,1);
        blood.material.opacity = Math.min(.89,p.down);
      }
      swing(mesh, Math.min(1, p.v), dt, Math.min(14, p.v * 4.7));
      if(p.chat&&!tilt){
        arms[0].rotation.x=-.68+.23*Math.sin(6*p.chat);
        mesh.userData.elbows[0].rotation.x=-.76;
      }
      body.position.y += .165 * tilt;
      if (tilt) {
        arms[0].rotation.x = -1.12*tilt;
        arms[1].rotation.x = -.78*tilt;
        knees[0].rotation.x = .46*tilt;
      }
    });
  };
}

export function drawStreetLife(g, life) {
  for (const c of life.cars) {
    g.save();
    g.translate(c.x, c.z);
    g.rotate(-c.h);
    g.fillStyle = '#152433';
    g.fillRect(-1.04, -2.2, 2.08, 4.4);
    g.fillStyle = ['#ece8dd', '#df6158', '#8ca6b7', '#379886', '#5186ad', '#c39769'][c.id % 6];
    g.fillRect(-0.92, -2.05, 1.84, 4.1);
    g.fillStyle = '#273c52';
    g.fillRect(-0.78, 0.55, 1.56, 0.62);
    g.fillRect(-0.78, -1.34, 1.56, 0.43);
    g.fillStyle = c.brake ? '#ff3328' : '#852833';
    for (const x of [-0.91, 0.43]) g.fillRect(x, -2.1, 0.48, 0.3);
    g.restore();
  }
  for (const p of life.walkers) {
    g.save();
    g.translate(p.x, p.z);
    g.rotate(-p.h);
    if (p.down > 0 && p.down < 3.58) {
      g.fillStyle = '#851722';
      g.beginPath();
      g.ellipse(0,1.15,.36,.26,0,0,2*Math.PI);
      g.fill();
      g.scale(.8,2.2);
    }
    g.fillStyle = '#101e29';
    g.fillRect(-0.53, -0.35, 1.06, 0.7);
    g.fillStyle = '#' + shirts[p.id % shirts.length].toString(16).padStart(6, '0');
    g.fillRect(-0.47, -0.29, 0.94, 0.58);
    g.fillStyle = '#ffdbb1';
    g.beginPath();
    g.arc(0, 0.09, 0.26, 0, 2 * Math.PI);
    g.fill();
    g.restore();
  }
}
