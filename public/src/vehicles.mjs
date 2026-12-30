import { passengerPack } from './passenger.mjs';
import { handling, profile } from './drive.mjs';
export const CARCOL = [0x952b22, 0x244257, 0xe0dbce, 0x632127, 0x135246, 0xbc8448, 0x24272c, 0x858e98];
export function createGarage({ hm, lam, canvasTex, sharedMaterials }) {
  const PI = Math.PI,
    clamp = (v, a, b) => Math.max(a, Math.min(v, b));
  function wheel(g, x, y, z, r, w) {
    let pivot = new THREE.Group(),
      spin = new THREE.Group();
    g.add(pivot);
    pivot.position.set(x, y, z);
    pivot.add(spin);
    for (let [a, d, c] of [
      [r, w, 0x191a1c],
      [r * 0.65, w + 0.012, 0xadb4bb],
      [r * 0.48, w + 0.02, 0x30343b]
    ]) {
      let m = hm(new THREE.CylinderGeometry(a, a, d, 24), c, 0, 0, 0, spin);
      m.rotation.z = PI / 2;
    }
    for (let i = 0; i < 5; i++)
      hm(new THREE.BoxGeometry(w + 0.032, r * 0.095, r * 1.1), 0xc5c9cd, 0, 0, 0, spin).rotation.x = (i * PI) / 5;
    (g.userData.wheels || (g.userData.wheels = [])).push({ pivot, spin, r, front: z > 0 });
  }
  function roll(g, d, s) {
    g.userData.wheels.forEach((w) => {
      w.spin.rotation.x += d / w.r;
      if(w.front){
        const base=handling[g.userData.model][4];
        const tangent=Math.tan(s);
        w.pivot.rotation.y=-Math.atan2(base*tangent,base+w.pivot.position.x*tangent);
      }
    });
  }
  // Six procedurally shaded sky/streetscape faces, shared across paint materials.
  const skyReflections = new THREE.CubeTexture(
    Array.from({ length: 6 }, (_, i) => {
      let c = document.createElement('canvas');
      c.width = c.height = 128;
      let ctx = c.getContext('2d'),
        grad = ctx.createLinearGradient(0, 0, 0, 128);
      for (let [v, color] of [
        [0, '#75a9d0'],
        [0.46, '#e3f1f6'],
        [0.51, '#f8ede0'],
        [0.55, '#445459'],
        [1, '#303439']
      ])
        grad.addColorStop(v, color);
      ctx.fillStyle = i === 2 ? '#75a9d0' : i === 3 ? '#303439' : grad;
      ctx.fillRect(0, 0, 128, 128);
      if (i !== 2 && i !== 3)
        for (let j = 0; j < 8; j++) {
          let h = 8 + ((i * 13 + j * 19) % 29);
          ctx.fillStyle = j % 2 ? '#65747d' : '#938d82';
          ctx.fillRect(16 * j, 72 - h, 16, h);
          ctx.fillStyle = '#d3d7cc';
          for (let y = 74 - h; y < 66; y += 6) ctx.fillRect(16 * j + 2, y, 11, 2);
        }
      return c;
    })
  );
  skyReflections.needsUpdate = true;
  const pack=passengerPack(CARCOL,skyReflections);
  const halo=canvasTex(96,96,c=>{
    const g=c.createRadialGradient(48,48,0,48,48,47);
    g.addColorStop(0,'#ffffffff');g.addColorStop(.21,'#ffffff75');
    g.addColorStop(.55,'#ffffff22');g.addColorStop(1,'#ffffff00');
    c.fillStyle=g;c.fillRect(0,0,96,96);
  });
  const glowMaterial=new THREE.SpriteMaterial({map:halo,color:0xff2613,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending});
  function makeCar(ci, type) {
    let g = new THREE.Group(),
      col = (type===6 || type===10) && ci===5 ? 0xd96529 : CARCOL[ci % 8],
      dark = 0x1b2026;
    g.userData.model = type;
    g.userData.paintIndex=ci%8;
    function box(w, h, d, c, x, y, z) {
      return hm(new THREE.BoxGeometry(w, h, d), c, x, y, z, g);
    }
    if (type >= 12) {
      const moto = type >= 14,
        ev = type === 13,
        r = moto ? 0.308 : 0.235,
        d = moto ? 0.7 : 0.615;
      const chassis = new THREE.Group(),
        headlamp = new THREE.MeshBasicMaterial({ color: 0xfcf8ca }),
        tail = new THREE.MeshBasicMaterial({ color: 0xc62731 });
      for (let k of [-1, 1]) {
        wheel(g, 0, r + 0.04, k * d, r, 0.127);
        box(0.07, 0.62, 0.075, 0x889299, k * 0.088, 0.572, d - 0.06).rotation.x = -0.2;
        box(0.065, 0.116, 0.28, dark, k * 0.14, 0.34, -0.49);
        box(0.09, 0.04, 0.21, dark, k * 0.236, 0.342, 0.12);
        box(0.023, 0.253, 0.021, dark, k * 0.32, 1.256, 0.39).rotation.z = -k * 0.31;
        box(0.15, 0.09, 0.041, 0x84949b, k * 0.356, 1.4, 0.39);
        box(0.077, 0.057, 0.09, 0xf59331, k * 0.177, 0.984, 0.552);
        box(0.073, 0.064, 0.059, 0xffb226, k * 0.123, 0.726, -0.81);
      }
      box(0.43, 0.11, 1.04, dark, 0, 0.325, 0);
      box(0.33, 0.126, 0.766, 0x201e23, 0, 0.792, -0.347);
      box(0.36, 0.245, 0.61, col, 0, 0.623, -0.393);
      box(0.67, 0.049, 0.06, dark, 0, 1.12, 0.39);
      for (const side of [-1, 1]) {
        const grip = hm(
          new THREE.CylinderGeometry(0.021, 0.021, 0.145, 14),
          0x242529,
          side * 0.302,
          1.122,
          0.37,
          g
        );
        grip.rotation.z = PI / 2;
        box(0.149, 0.012, 0.009, 0xb8bcba, side * 0.302, 1.143, 0.426);
        box(0.054, 0.06, 0.08, dark, side * 0.208, 1.126, 0.383);
        box(0.031, 0.012, 0.015, side === 1 ? 0xd14935 : 0x7f9092, side * 0.21, 1.148, 0.345);
        box(0.083, 0.04, 0.01, 0xabc4c9, side * 0.356, 1.4, 0.335);
      }
      if (moto) {
        hm(new THREE.SphereGeometry(1, 20, 14), col, 0, 0.835, 0.223, g).scale.set(0.206, 0.196, 0.293);
        for (let i = 0; i < 7; i++) box(0.346, 0.027, 0.288, 0x6b747e, 0, 0.4 + i * 0.04, 0.141);
        box(0.115, 0.124, 0.65, 0x8e989f, 0.204, 0.39, -0.5).rotation.x = 0.19;
        let lamp = hm(new THREE.CylinderGeometry(0.13, 0.138, 0.17, 24), dark, 0, 1, 0.58, g);
        lamp.rotation.x = PI / 2;
        lamp.material = headlamp;
        if (type === 15) box(0.35, 0.16, 0.14, dark, 0, 1.162, 0.546).rotation.x = -0.4;
      } else {
        box(0.43, 0.68, 0.143, col, 0, 0.68, 0.404).rotation.x = -0.201;
        box(0.45, 0.17, 0.195, col, 0, 1.089, 0.424);
        box(ev ? 0.35 : 0.236, ev ? 0.034 : 0.125, 0.064, dark, 0, 1.088, 0.538).material = headlamp;
      }
      box(0.21, 0.069, 0.055, dark, 0, 0.734, -0.82).material = tail;
      for (let o of [...g.children]) if (!g.userData.wheels.some((w) => w.pivot === o)) chassis.add(o);
      g.add(chassis);
      Object.assign(g.userData, {
        two: true,
        ev,
        moto,
        chassis,
        headlamp,
        tail,
        reverse: lam(dark).clone(),
        door: new THREE.Group(),
        roof: new THREE.Group(),
        display: new THREE.Group(),
        belt: 1.255,
        L: d + r,
        W: 0.36
      });
      // Two-wheelers have a live instrument panel, including battery on the Ather.
      const cluster = canvasTex(512, 128, () => {});
      const display = new THREE.Mesh(
        new THREE.PlaneGeometry(0.252, 0.063),
        new THREE.MeshBasicMaterial({ map: cluster })
      );
      display.rotation.order = 'YXZ';
      display.rotation.y = PI;
      // After the yaw flip, negative local pitch faces the elevated rider.
      display.rotation.x = -0.81;
      display.position.set(0, 1.177, 0.3);
      chassis.add(display);
      hm(new THREE.BoxGeometry(0.275, 0.081, 0.043), dark, 0, 1.15, 0.326, chassis).rotation.x = 0.81;
      Object.assign(g.userData, { cluster, display });
      g.traverse((o) => {
        if (o.isMesh) {
          o.castShadow = true;
          o.receiveShadow = true;
        }
      });
      return g;
    }
    let [L, W, H, R, F] = [
        [1.93, 0.865, 1.51, -1.39, 0.32],
        [2.165, 0.9, 1.65, -1.51, 0.41],
        [2.395, 0.935, 1.83, -1.84, 0.54],
        [2.29, 0.875, 1.46, -0.91, 0.42],
        null,
        [2.17, 0.92, 1.73, -1.65, 0.46],
        [1.99, 0.92, 1.86, -1.51, 0.4],
        [2.18, 0.9, 1.62, -1.59, 0.42],
        [2.27, 0.88, 1.49, -0.94, 0.44],
        [1.99, 0.87, 1.5, -1.41, 0.34],
        [2.46, 0.98, 1.93, -2.01, 0.46],
        [2.23, 0.93, 1.34, -1.08, 0.33]
      ][type],
      belt = H * 0.65;
    const suv = [1, 2, 5, 6, 7, 10].includes(type),
      sedan = [3, 8, 11].includes(type);
    // Loft transverse sections, keeping the belt line and wheel track independent.
    function shell(rows, material, glass = false) {
      let v = [],
        idx = [],
        N = 16;
      rows.forEach(([z, w, b, t], i) => {
        let depth = t - b;
        let side = [
          [0, 0],
          [0.83, 0],
          [0.95, 0.06],
          [0.985, 0.19],
          [1, 0.64],
          [0.99, 0.83],
          [0.95, 0.94],
          [0.84, 0.992],
          [0, 1]
        ];
        if (glass)
          side = [
            [0, 0],
            [0.88, 0],
            [0.98, 0.035],
            [1, 0.11],
            [0.965, 0.48],
            [0.91, 0.84],
            [0.87, 0.94],
            [0.79, 0.985],
            [0, 1]
          ];
        for (let [x, y] of side.concat(
          side
            .slice(1, -1)
            .reverse()
            .map(([x, y]) => [-x, y])
        ))
          v.push(x * w, b + y * depth, z);
        if (i)
          for (let j = 0; j < N; j++) {
            let a = (i - 1) * N + j,
              d = (i - 1) * N + ((j + 1) % N);
            idx.push(a, d, d + N, a, d + N, a + N);
          }
      });
      let k = (rows.length - 1) * N;
      for (let j = 1; j < N - 1; j++) idx.push(0, j + 1, j, k, k + j, k + j + 1);
      let geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      let part = new THREE.Mesh(geo, material);
      g.add(part);
      return part;
    }
    const expedition=type===6||type===10;
    const paint = expedition ? new THREE.MeshStandardMaterial({
      color:col,roughness:.36,metalness:.26,envMap:skyReflections,envMapIntensity:.53
    }) : new THREE.MeshPhongMaterial({
      color: col,
      shininess: type===11?145:116,
      specular: 0xa5b6c5,
      envMap: skyReflections,
      reflectivity: type===11 ? .32 : .25,
      combine: THREE.MixOperation
    });
    shell(
      [
        [-L, W * 0.845, 0.4, belt - 0.11],
        [-L + 0.09, W * 0.94, 0.35, belt - 0.045],
        [-L + 0.31, W, 0.32, belt],
        [-L * 0.64, W * 1.014, 0.31, belt + 0.026],
        [-0.42, W * 0.995, 0.31, belt],
        [0.61, W, 0.31, belt + 0.012],
        [L * 0.64, W * 1.012, 0.32, belt - 0.017],
        [L - 0.34, W, 0.32, belt - 0.061],
        [L - 0.13, W * 0.965, 0.34, belt - 0.106],
        [L, W * 0.864, 0.38, belt - 0.184]
      ],
      paint
    );
    const back = sedan ? R - 0.89 : R - 0.4;
    let glass = shell(
      [
        [back, W * 0.925, belt - 0.034, belt + 0.066],
        [R - 0.13, W * 0.91, belt - 0.035, H - 0.122],
        [R + 0.13, W * 0.9, belt - 0.035, H - 0.039],
        [F - 0.16, W * 0.896, belt - 0.035, H - 0.035],
        [F, W * 0.9, belt - 0.035, H - 0.064],
        [F + 0.68, W * 0.925, belt - 0.035, belt + 0.074]
      ],
      new THREE.MeshPhongMaterial({
        color: 0x294656,
        envMap: skyReflections,
        reflectivity: 0.36,
        combine: THREE.MixOperation,
        shininess: 110,
        transparent: true,
        opacity: 0.67,
        depthWrite: false
      }),
      true
    );
    glass.userData.pillar = true;
    let roof = shell(
      [
        [R - 0.145, W * 0.75, H - 0.122, H - 0.084],
        [R + 0.07, W * 0.8, H - 0.098, H - 0.012],
        [(R + F) / 2, W * 0.81, H - 0.078, H + 0.016],
        [F - 0.09, W * 0.78, H - 0.082, H - 0.008],
        [F + 0.05, W * 0.74, H - 0.114, H - 0.063]
      ],
      suv ? new THREE.MeshPhongMaterial({ color: 0x1d252e, shininess: 88 }) : paint
    );
    function rib(points, r, material) {
      let line = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
      let item = new THREE.Mesh(new THREE.TubeGeometry(line, 16, r, 6, false), material);
      g.add(item);
      return item;
    }
    const chrome = new THREE.MeshPhongMaterial({ color: 0xa3adb3, specular: 0xffffff, shininess: 85 });
    for (let side of [-1, 1]) {
      rib(
        [
          [side * 0.49, belt - 0.139, L - 0.08],
          [side * 0.55, belt - 0.055, L - 0.39],
          [side * 0.535, belt + 0.008, F + 0.66]
        ],
        0.013,
        paint
      );
      rib(
        [
          [side * W * 0.89, belt - 0.025, back],
          [side * W * 0.942, belt + 0.006, -0.45],
          [side * W * 0.93, belt + 0.009, F + 0.61]
        ],
        0.014,
        chrome
      );
      rib(
        [
          [side * W * 0.89, belt + 0.035, back],
          [side * W * 0.787, H - 0.075, R],
          [side * W * 0.753, H - 0.047, F - 0.04],
          [side * W * 0.888, belt + 0.038, F + 0.66]
        ],
        0.026,
        lam(dark)
      ).userData.pillar = true;
    }
    if (!sedan) box(W * 1.58, 0.046, 0.19, dark, 0, H - 0.055, R - 0.143);
    else box(W * 1.65, 0.044, 0.12, col, 0, belt - 0.025, -L + 0.066);
    // Original plates are decorative and do not identify a registered vehicle.
    const plate = canvasTex(512, 128, (c) => {
      c.fillStyle = '#eeeede';
      c.fillRect(0, 0, 512, 128);
      c.fillStyle = '#284780';
      c.fillRect(0, 0, 44, 128);
      c.fillStyle = '#16202c';
      c.font = 'bold 76px sans-serif';
      c.fillText('JH 01  RW  0' + (type + 1), 53, 92, 449);
    });
    for (let side of [-1, 1]) {
      let tag = new THREE.Mesh(new THREE.PlaneGeometry(0.496, 0.124), new THREE.MeshBasicMaterial({ map: plate }));
      tag.position.set(0, side === 1 ? 0.48 : 0.56, side * (L + 0.063));
      tag.rotation.y = side === 1 ? 0 : PI;
      g.add(tag);
    }
    for (let s of [-1, 1]) {
      for (let t of [-1, 1]) wheel(g, s * (W - 0.056), 0.385, t * L * 0.65, 0.355, 0.22);
      box(0.07, H - belt, 0.092, dark, s * W * 0.81, (H + belt) / 2, -0.31);
      box(0.21, 0.11, 0.19, col, s * (W + 0.055), belt + 0.08, F + 0.4);
      box(0.43, 0.118, 0.08, 0xfff4cd, s * 0.59, belt - 0.29, L - 0.012);
      box(0.41, 0.14, 0.08, 0xbd1518, s * 0.57, belt - 0.21, -L);
      for (let z of [-0.82]) box(0.035, 0.045, 0.18, 0xb9bcbf, s * W, belt - 0.14, z);
    }
    for (let side of [-1, 1]) {
      box(0.5, 0.36, 0.16, 0x333238, side * 0.37, belt + 0.1, -0.24);
      box(0.28, 0.18, 0.14, 0x242328, side * 0.37, belt + 0.36, -0.24);
    }
    box(1.42, 0.14, 0.3, dark, 0, belt + 0.05, F + 0.19);
    let steering = hm(new THREE.TorusGeometry(0.154, 0.019, 8, 24), dark, 0.38, belt + 0.18, F - 0.02, g);
    steering.rotation.x = -0.38;
    const doors = {};
    for (const side of [-1, 1]) {
      const door = (doors[side] = new THREE.Group());
      door.position.set(side * (W + 0.009), belt - 0.28, 0.58);
      g.add(door);
      hm(new THREE.BoxGeometry(0.039, 0.49, 1.02), col, 0, 0, -0.51, door).material = paint;
      hm(new THREE.BoxGeometry(0.026, 0.285, 0.86), 0x262930, -side * 0.03, 0.03, -0.51, door);
      hm(new THREE.BoxGeometry(0.05, 0.047, 0.18), 0xa5aab4, side * 0.028, 0.14, -0.85, door);
      hm(new THREE.BoxGeometry(0.039, 0.029, 0.985), dark, 0, 0.26, -0.51, door);
    }
    Object.assign(g.userData, { doors, door: doors[1] });
    box(0.84, 0.22, 0.055, dark, 0, belt - 0.33, L);
    box(0.43, 0.11, 0.05, 0xe3e2d8, 0, 0.56, -L);
    // Dashboard, seats, trim and live instrument cluster
    const trim = [0x202832, 0x1b242c, 0x362921, 0x26252a][type % 4];
    for (let side of [-1, 1]) {
      for (let j = 0; j < 3; j++)
        box(0.006, 0.009, 1.12, 0xad9675, side * (W - 0.098), belt + 0.046 + j * 0.013, 0);
      box(0.105, 0.085, 0.31, 0x26323b, side * (W - 0.13), belt - 0.045, -0.1);
      for (let j = 0; j < 4; j++) box(0.11, 0.035, 0.008, dark, side * (0.16 + j * 0.106), 0.446, L + 0.081);
    }
    if (suv) for (let z of [R + 0.32, F - 0.25]) box(1.31, 0.033, 0.056, 0x303339, 0, H + 0.069, z);

    // Padded lower dash, instrument hood and steering column.
    box(W * 1.84, 0.29, 0.18, trim, 0, belt - 0.28, 0.242);
    box(W * 1.76, 0.22, 0.27, trim, 0, belt - 0.063, 0.475);
    box(W * 1.67, 0.009, 0.016, 0x8795a2, 0, belt + 0.035, 0.333);
    box(0.58, 0.166, 0.045, 0x171e24, 0.36, belt + 0.226, F + 0.111);
    box(0.59, 0.021, 0.115, trim, 0.36, belt + 0.307, F + 0.071);
    hm(new THREE.CylinderGeometry(0.041, 0.045, 0.148, 24), dark, 0.38, belt + 0.107, 0.368, g).rotation.x = 1.8;
    box(W * 1.86, 0.39, 0.38, trim, 0, belt - 0.03, F + 0.245);
    box(W * 1.83, 0.009, 0.012, 0xaf9670, 0, belt + 0.067, F + 0.048);
    for (let s of [-1, 1]) {
      box(0.09, 0.28, 1.26, trim, s * (W - 0.06), belt - 0.07, 0);
      for (let k = 0; k < 4; k++)
        box(0.215, 0.005, 0.008, 0x727882, s * 0.57, belt + 0.066 + k * 0.012, F + 0.017);
    }
    box(0.24, 0.14, 0.04, 0x101419, 0, belt + 0.035, F + 0.016);
    for (let k = 0; k < 3; k++)
      box(0.018, 0.018, 0.012, [0xc9af73, 0xef8463, 0x73cab6][k], -0.07 + k * 0.07, belt + 0.04, F - 0.006);
    for (let side of [-1, 1]) {
      box(0.54, 0.12, 0.47, trim, side * 0.37, belt - 0.08, 0);
      box(0.54, 0.39, 0.16, trim, side * 0.37, belt + 0.08, R + 0.22);
      for (let j of [-1, 1]) box(0.018, 0.35, 0.018, 0xb49a72, side * 0.37 + j * 0.2, belt + 0.1, -0.147);
      box(0.24, 0.065, 0.035, 0x121619, side * 0.57, belt + 0.085, F + 0.04);
    }
    // Stitched leather seat bolsters, dash stitching and centre stack.
    for (let side of [-1, 1]) {
      for (const edge of [-1, 1]) {
        const x = 0.37 * side + 0.213 * edge;
        const bolster = hm(new THREE.SphereGeometry(1, 10, 8), trim, x, belt + 0.094, -0.16, g);
        bolster.scale.set(0.054, 0.197, 0.072);
        rib(
          [
            [x, belt - 0.052, -0.076],
            [x, belt + 0.133, -0.089],
            [x, belt + 0.252, -0.113]
          ],
          0.0035,
          chrome
        );
      }
    }
    box(1.47, 0.003, 0.005, 0xbe9c72, 0, belt + 0.025, 0.321);
    box(0.18, 0.15, 0.6, trim, 0, belt, 0);
    box(0.04, 0.14, 0.04, 0x888888, 0, belt + 0.13, 0.15);
    box(0.07, 0.05, 0.085, dark, 0, belt + 0.22, 0.15);
    let cluster = canvasTex(512, 128, () => {});
    let display = new THREE.Mesh(
      new THREE.PlaneGeometry(0.54, 0.135),
      new THREE.MeshBasicMaterial({ map: cluster })
    );
    display.rotation.y = PI;
    display.position.set(0.36, belt + 0.239, F + 0.08);
    g.add(display);
    steering.position.z = 0.269;
    steering.position.y = belt + 0.115;
    steering.scale.setScalar(0.69);
    for (let a of [0, PI, PI * 1.5]) {
      let spoke = hm(
        new THREE.BoxGeometry(0.14, 0.027, 0.025),
        0x84898c,
        0.07 * Math.cos(a),
        0.07 * Math.sin(a),
        0,
        steering
      );
      spoke.rotation.z = a;
    }
    hm(new THREE.CylinderGeometry(0.061, 0.061, 0.04, 24), dark, 0, 0, 0, steering).rotation.x = PI / 2;
    for (let side of [-1, 1]) {
      let grip = hm(new THREE.TorusGeometry(0.151, 0.023, 8, 14, 0.84), 0x16191e, 0, 0, 0, steering);
      grip.rotation.z = side === 1 ? -0.42 : PI - 0.42;
      hm(new THREE.BoxGeometry(0.063, 0.054, 0.038), 0x272e37, 0.097 * side, 0, -0.009, steering);
      for (let y of [-0.013, 0.013])
        hm(new THREE.BoxGeometry(0.028, 0.004, 0.007), 0xb4c8d1, 0.096 * side, y, -0.03, steering);
    }
    hm(new THREE.TorusGeometry(0.047, 0.003, 6, 24), 0x9fadb9, 0, 0, -0.022, steering);
    // Sculpted fender trim, grille, lamps and lower aero kit
    const tail = new THREE.MeshBasicMaterial({ color: 0xb51622 }),
      headlamp = new THREE.MeshBasicMaterial({ color: 0xcbdbe2 }),
      reverse = new THREE.MeshBasicMaterial({ color: 0x604e4b });
    function lamp(w, h, d, x, y, z, m) {
      let part = box(w, h, d, dark, x, y, z);
      part.material = m;
      return part;
    }
    for (let side of [-1, 1]) {
      for (let end of [-1, 1]) {
        let arch = hm(
          new THREE.TorusGeometry(0.406, 0.036, 6, 28, PI),
          type === 2 ? dark : col,
          side * W,
          0.386,
          end * 0.65 * L,
          g
        );
        arch.rotation.y = (side * PI) / 2;
        arch.material = type === 2 ? lam(dark) : paint;
      }
      box(0.079, 0.087, L * 0.81, dark, side * W, 0.36, 0);
      box(0.035, 0.016, L * 0.82, 0xa6b3b9, side * (W + 0.043), 0.388, 0);
      box(0.016, 0.018, L * 1.55, 0x343b42, side * W, belt - 0.085, 0);
      box(0.023, belt - 0.48, 0.014, dark, side * W, (belt + 0.3) / 2, -0.37);
      let pillar = box(
        0.057,
        Math.hypot(0.69, H - belt - 0.15),
        0.075,
        col,
        side * W * 0.813,
        (belt + H) / 2,
        F + 0.34
      );
      pillar.userData.pillar = true;
      pillar.rotation.x = -Math.atan2(0.69, H - belt - 0.15);
      let rear = box(
        0.095,
        Math.hypot(R - back, H - belt - 0.13),
        0.098,
        col,
        side * W * 0.824,
        (belt + H) / 2,
        (R + back) / 2
      );
      rear.rotation.x = Math.atan2(R - back, H - belt - 0.13);
      if (suv) box(0.052, 0.05, F - R, 0x424950, side * W * 0.64, H + 0.031, (R + F) / 2);
      lamp(0.42, 0.047, 0.03, side * 0.59, belt - 0.26, L + 0.036, headlamp);
      for (let j = 0; j < 3; j++)
        lamp(0.069, 0.071, 0.03, side * (0.54 + j * 0.092), belt - 0.31, L + 0.038, headlamp);
      lamp(0.45, 0.049, 0.044, side * 0.56, belt - 0.17, -L - 0.05, tail);
      lamp(0.048, 0.125, 0.044, side * 0.76, belt - 0.21, -L - 0.05, tail);
      lamp(0.11, 0.04, 0.044, side * 0.43, belt - 0.25, -L - 0.05, reverse);
      hm(new THREE.TorusGeometry(0.05, 0.012, 8, 20), 0xabb4bf, side * 0.56, 0.38, -L - 0.041, g);
      box(0.18, 0.034, 0.037, 0xda3226, side * 0.61, 0.48, -L - 0.04);
    }
    box(W * 1.86, 0.095, 0.093, dark, 0, 0.397, -L);
    box(W * 1.82, 0.064, 0.13, dark, 0, 0.39, L);
    for (let k = -5; k <= 5; k++) box(0.019, 0.18, 0.028, 0x77848c, k * 0.069, belt - 0.33, L + 0.038);
    if ([1, 5, 7, 11].includes(type)) lamp(1.12, 0.033, 0.02, 0, belt - 0.17, -L - 0.044, tail);
    else box(1.05, 0.023, 0.026, 0xadb6bc, 0, belt - 0.183, -L - 0.044).material = chrome;
    if (suv) for (let side of [-1, 1]) lamp(0.052, 0.18, 0.041, side * 0.72, belt - 0.268, -L - 0.055, tail);
    for (let side of [-1, 1]) {
      let z = -L + 0.085;
      rib(
        [
          [side * 0.74, belt - 0.16, -L - 0.055],
          [side * W * 0.943, belt - 0.164, z],
          [side * W * 0.993, belt - 0.116, z + 0.21]
        ],
        0.023,
        tail
      );
      if (type === 1) lamp(0.07, 0.149, 0.023, side * 0.735, belt - 0.405, L + 0.051, headlamp);
    }
    if (!sedan) {
      let z = back - 0.016;
      rib(
        [
          [-0.44, belt + 0.105, z],
          [0.02, belt + 0.127, z],
          [0.21, belt + 0.147, z + 0.034]
        ],
        0.012,
        lam(dark)
      ).userData.pillar = true;
      for (let j = 0; j < 4; j++)
        rib(
          [
            [-0.59, belt + 0.15 + j * 0.056, z + 0.036 + j * 0.043],
            [0, belt + 0.15 + j * 0.056, z + 0.036 + j * 0.043],
            [0.59, belt + 0.15 + j * 0.056, z + 0.036 + j * 0.043]
          ],
          0.0023,
          lam(0x5e4741)
        ).userData.pillar = true;
    }
    for (let side of [-1, 1]) {
      let dz = -L - 0.053;
      box(0.23, 0.055, 0.037, 0x20252b, side * 0.56, 0.433, dz);
      lamp(0.155, 0.022, 0.04, side * 0.56, 0.436, dz - 0.01, tail);
      for (let j = 0; j < 5; j++) box(0.012, 0.062, 0.028, dark, side * (0.16 + 0.06 * j), 0.38, dz);
    }
    if (expedition) {
      const rubber=new THREE.MeshStandardMaterial({color:0x242125,roughness:.88});
      const alloy=new THREE.MeshStandardMaterial({color:0x899197,metalness:.72,roughness:.37,
        envMap:skyReflections,envMapIntensity:.85});
      // One instanced draw per repeating detail, including the staggered tread.
      function wheelDetail(count,material,dimensions,position){
        const parts=new THREE.InstancedMesh(new THREE.BoxGeometry(...dimensions),material,count);
        const part=new THREE.Object3D();
        for(let i=0;i<count;i++){
          const [angle,r,depth,tilt]=position(i);
          part.position.set(r*Math.cos(angle),belt-.015+r*Math.sin(angle),-L-depth);
          part.rotation.set(0,tilt,angle,'ZXY');
          part.updateMatrix();parts.setMatrixAt(i,part.matrix);
        }
        g.add(parts);
      }
      wheelDetail(72,rubber,[.041,.06,.124],i=>[i*PI/36,.361,i%2?.217:.095,i%2?.11:-.11]);
      wheelDetail(6,alloy,[.141,.061,.028],i=>[i*PI/3,.141,.326,0]);
      wheelDetail(6,rubber,[.025,.025,.014],i=>[i*PI/3,.064,.34,0]);
      const canvas=canvasTex(128,128,c=>{
        c.fillStyle='#aaaaaa';c.fillRect(0,0,128,128);
        c.fillStyle='#eeeeee';
        for(let i=0;i<128;i+=4){
          c.fillRect(i,0,1,128);c.fillRect(0,i,128,1);
        }
      });
      canvas.repeat.set(4,3);
      const fabric=new THREE.MeshStandardMaterial({color:0x997956,map:canvas,bumpMap:canvas,bumpScale:.001,roughness:.93});
      // Roof basket, expedition cases, rear access ladder and tow eyes.
      const mid=(R+F)/2, span=F-R;
      for(const side of [-1,1]){
        const x=side*W*.71;
        box(.046,.17,span,dark,x,H+.066,mid);
        box(1.35,.05,.06,dark,0,H+.125,mid+side*span*.48);
        box(.035,.89,.04,dark,-.59+side*.125,H-.42,-L-.105);
        lamp(.156,.078,.062,x,H+.163,R,headlamp);
        lamp(.105,.25,.045,side*.78,belt-.21,-L-.069,tail);
        const glow=new THREE.Sprite(glowMaterial);
        glow.position.set(side*.78,belt-.21,-L-.124);
        glow.scale.setScalar(.82);
        g.add(glow);
        (g.userData.halos??=[]).push(glow);
        const hook=hm(new THREE.TorusGeometry(.068,.019,7,14),0xcb3220,x,.27,-L-.13,g);
        hook.rotation.y=.12;
      }
      for(let j=0;j<5;j++){
        box(.28,.026,.035,dark,-.59,H-.78+j*.18,-L-.11);
        box(1.34,.044,.052,dark,0,H+.05,R+span*j/5);
      }
      box(.48,.32,.79,0x515b36,.32,H+.23,mid);
      const roll=hm(new THREE.CylinderGeometry(.16,.16,.66,16),0x977953,-.27,H+.23,mid-.22,g);
      roll.rotation.z=PI/2;
      roll.material=fabric;
      for(const x of [-.47,-.09]){
        const strap=hm(new THREE.TorusGeometry(.162,.014,6,24),dark,x,H+.23,mid-.22,g);
        strap.rotation.y=PI/2;
      }
      for(const x of [.19,.45]){
        box(.022,.063,.148,dark,x,H+.403,mid);
        box(.104,.027,.148,dark,x,H+.433,mid);
      }
      box(.043,.336,.81,dark,.32,H+.23,mid);
      for (let [r, z, c] of [
        [0.36, 0.156, dark],
        [0.23, 0.291, 0x81909c],
        [0.17, 0.303, dark],
        [0.087, 0.318, 0x90949a]
      ]) {
        let tire = hm(
          new THREE.CylinderGeometry(r, r, r > 0.3 ? 0.254 : 0.025, 32),
          c,
          0,
          belt - 0.015,
          -L - z,
          g
        );
        tire.material=c===dark?rubber:alloy;
        tire.rotation.x = PI / 2;
      }
      for (let s of [-1, 1]) box(0.2, 0.083, L * 0.82, 0x323640, s * W, 0.31, 0);
    } else if (type === 11) {
      box(1.62, 0.045, 0.25, dark, 0, belt + 0.13, -L + 0.12);
      for (let s of [-1, 1]) {
        box(0.06, 0.28, 0.12, dark, s * 0.49, belt + 0.015, -L + 0.15);
        let light = hm(new THREE.SphereGeometry(0.143, 20, 12), dark, s * 0.58, belt - 0.134, L - 0.047, g);
        light.material = headlamp;
        light.scale.z = 0.69;
      }
    } else if (type === 5 || type === 7) {
      lamp(1.52, 0.027, 0.043, 0, belt - 0.203, L + 0.034, headlamp);
      for (let s of [-1, 1]) box(0.072, 0.14, 0.12, dark, s * 0.69, H - 0.07, R + 0.06);
    }
    lamp(0.37, 0.038, 0.05, 0, H - 0.092, R - 0.045, tail);
    Object.assign(g.userData, { tail, headlamp, reverse, L, W });
    const chassis = new THREE.Group();
    for (let child of [...g.children]) if (!g.userData.wheels.some((w) => w.pivot === child)) chassis.add(child);
    g.add(chassis);
    g.traverse((m) => {
      if (m.isMesh && !m.material.transparent) {
        m.castShadow = true;
        m.receiveShadow = true;
      }
    });
    Object.assign(g.userData, { chassis, belt, cluster, steering, roof, display });
    for (let w of g.userData.wheels) Object.assign(w, { height: 0, velocity: 0 });
    return g;
  }
  function suspension(c, dt, acceleration, lightsOn) {
    const { wheels, chassis, cluster, steering, two } = c.mesh.userData;
    for(const glow of c.mesh.userData.halos||[])glow.visible=lightsOn||c.braking;
    const tune=profile(c.mesh.userData.model);
    const bump=c.offRoad?2.15:1;
    if (two) {
      const travel=.009*bump*Math.sin(1.7*c.x+1.9*c.z);
      chassis.position.y+=(travel-chassis.position.y)*-Math.expm1(-dt*16);
      chassis.rotation.z = c.lean || 0;
      chassis.rotation.x = -Math.max(-0.065, Math.min(0.04, acceleration * 0.005));
    } else {
      let y = 0,
        pitch = 0,
        roll = 0;
      for (let w of wheels) {
        let { x, z } = w.pivot.position;
        let X = c.x + x * Math.cos(c.h) + z * Math.sin(c.h),
          Z = c.z - x * Math.sin(c.h) + z * Math.cos(c.h);
        let road = bump*(0.007*Math.sin(2*X+.4*Z)+.005*Math.cos(1.8*Z-X));
        // +z is the nose. Raise it under power and load the outside springs.
        const target=road+clamp(acceleration,-14,10)*z*tune.roll*.057
          -clamp(c.lateralG||0,-1.2,1.2)*x*tune.roll;
        const damping=1.48*Math.sqrt(tune.spring);
        for (let i = 0; i < 4; i++) {
          w.velocity += ((tune.spring * (target - w.height) - damping * w.velocity) * dt) / 4;
          w.height += (w.velocity * dt) / 4;
        }
        w.pivot.position.y = 0.402 + road;
        y += w.height / 4;
        pitch -= w.height / (4 * z);
        roll += w.height / (4 * x);
      }
      chassis.position.y = 0.017 + y;
      chassis.rotation.set(pitch, 0, roll);
      steering.rotation.z = c.steer * 2.6;
    }
    let speed = Math.round(Math.hypot(c.v,c.side||0) * 3.6),
      gear = c.v < -0.1 ? 'R' : speed ? 'D' : 'P';
    let gauge = gear + speed + '-' + Math.ceil(c.fuel) + '-' + Number(lightsOn);
    if (c.lastDial === gauge) return;
    c.lastDial = gauge;
    let ctx = cluster.image.getContext('2d');
    let grad = ctx.createLinearGradient(0, 0, 0, 128);
    grad.addColorStop(0, '#223b50');
    grad.addColorStop(1, '#050d18');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 128);
    let fraction = speed / (handling[c.mesh.userData.model][3] * 3.6);
    ctx.fillStyle = '#87ebdd';
    ctx.font = 'bold 52px sans-serif';
    ctx.fillText(gear, 32, 84);
    ctx.textAlign = 'center';
    ctx.fillStyle = 'white';
    ctx.font = 'bold 70px sans-serif';
    ctx.fillText(speed, 231, 78);
    ctx.font = 'bold 21px sans-serif';
    ctx.fillStyle = '#bccee0';
    ctx.fillText('km/h', 231, 106);
    ctx.font = 'bold 25px sans-serif';
    ctx.fillStyle = c.fuel < 15 ? '#ffac55' : '#a5f2dc';
    ctx.fillText(Math.ceil(c.fuel) + '%', 426, 84);
    ctx.fillStyle = '#a6bfd0';
    ctx.font = 'bold 17px sans-serif';
    ctx.fillText(c.mesh.userData.ev ? 'BATTERY' : 'FUEL', 426, 51);
    if (lightsOn) {
      ctx.fillStyle = '#84dfff';
      ctx.fillText('BEAM', 117, 68);
    }
    ctx.textAlign = 'left';
    for (let j = 0; j < 36; j++) {
      ctx.fillStyle = j < 36 * fraction ? (j > 28 ? '#fc954b' : '#4ee1d5') : '#354e68';
      ctx.fillRect(20 + j * 13, 113, 10, 6);
    }
    cluster.needsUpdate = true;
  }

  // Vehicle geometry and canvas textures belong to one car. Plain Lambert paints
  // and the reflection cube are shared by the entire garage.
  function releaseVehicle(group) {
    pack.detach(group);
    const materials = new Set(),
      geometries = new Set(),
      maps = new Set();
    group.traverse((node) => {
      if (!node.isMesh) return;
      geometries.add(node.geometry);
      const m = node.material;
      if (sharedMaterials.has(m)) return;
      materials.add(m);
      if (m.map) maps.add(m.map);
    });
    for (const resource of [...maps, ...materials, ...geometries]) resource.dispose();
    group.removeFromParent?.();
  }
  return { makeCar, roll, suspension, releaseVehicle, pack };
}
