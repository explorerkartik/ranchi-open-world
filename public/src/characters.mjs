const PI = Math.PI,
  clamp = (n, a, b) => Math.max(a, Math.min(n, b));

// Object3D.clone shares bone pointers by default. Rebind each mesh to the
// corresponding bones in the clone so nearby players animate independently.
export function copyRig(source) {
  const copy = source.clone(true),
    pairs = new Map();
  function pair(a, b) {
    pairs.set(a, b);
    a.children.forEach((child, i) => pair(child, b.children[i]));
  }
  pair(source, copy);
  for (const [a, b] of pairs) {
    if (!a.isSkinnedMesh) continue;
    const skeleton = a.skeleton.clone();
    skeleton.bones = a.skeleton.bones.map((bone) => pairs.get(bone));
    b.bind(skeleton, a.bindMatrix);
  }
  return copy;
}
function cutHair(geo, index) {
  let p = geo.attributes.position;
  geo.computeBoundingBox();
  let top = geo.boundingBox.max.y;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i);
    const crown = clamp(1 - (top - y) / 0.083, 0, 1),
      wave = Math.sin(204 * x + 33 * z + Math.sin(z * 90));
    if (index === 0) {
      // tapered sides and swept quiff
      let fade = clamp((top - y - 0.03) * 20, 0, 1);
      x = x * (0.98 - 0.078 * fade) - 0.026 * crown * crown;
      y += crown * (0.013 + 0.005 * wave + 0.062 * z);
      z += 0.023 * crown;
    } else if (index === 1) {
      let tail = clamp((-z - 0.025) * 13, 0, 1);
      y += 0.025 * crown + 0.09 * tail;
      x += tail * 0.025 + 0.004 * wave * crown;
      z -= tail * 0.046;
    } else if (index === 2) {
      x = x * (0.919 + 0.081 * crown) + 0.019 * crown;
      y += crown * (0.032 + 0.012 * wave + 0.005 * Math.cos(z * 169));
      z += crown * 0.013;
    } else {
      let tip = clamp((top - y - 0.08) * 8, 0, 1);
      x -= 0.021 * crown - 0.008 * tip * Math.sin(y * 74);
      y += 0.021 * crown - tip * (0.033 + 0.35 * x);
      z += tip * 0.026;
    }
    p.setXYZ(i, x, y, z);
  }
  p.needsUpdate = true;
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
}
// Use bind-space facial landmarks so shading follows the skinned face and expressions.
function complexion(material, index) {
  material.customProgramCacheKey = () => 'complexion-' + index;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.eyeLine = { value: [1.587, 1.459, 1.595, 1.447][index] };
    shader.uniforms.stubble = { value: [0.52, 0, 0.26, 0][index] };
    shader.vertexShader =
      'varying vec3 bindPoint;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n bindPoint=position;');
    shader.fragmentShader =
      'varying vec3 bindPoint;uniform float eyeLine,stubble;\n' +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
    #include <map_fragment>
    vec3 p=vec3(abs(bindPoint.x),eyeLine-bindPoint.y,bindPoint.z)*1000.;
    if(p.z>55. && p.y>-80. && p.y<126.){
      float front=smoothstep(55.,115.,p.z);
      float pore=fract(sin(dot(floor(bindPoint.xy*1450.),vec2(12.9898,78.233)))*43758.5453);
      float fine=1.-smoothstep(1.,3.,length(vViewPosition));
      float cheek=exp(-dot((p.xy-vec2(40.,27.))/vec2(19.,14.),(p.xy-vec2(40.,27.))/vec2(19.,14.)));
      float underEye=exp(-pow(abs(p.x-30.)/20.,2.)-pow(abs(p.y-8.)/6.,2.));
      float lip=exp(-pow(p.x/22.,2.)-pow(abs(p.y-57.)/6.,2.));
      vec3 tone=vec3(1.)+cheek*vec3(.085,-.048,-.058)-underEye*vec3(.14,.19,.195)+lip*vec3(.07,-.17,-.13);
      float jaw=smoothstep(72.-.62*p.x,89.-.62*p.x,p.y)*(1.-smoothstep(95.,110.,p.y));
      float upper=(1.-smoothstep(20.,31.,p.x))*(1.-smoothstep(2.,6.,abs(p.y-46.-p.x*.22)));
      float hair=max(upper,jaw)*(1.-smoothstep(.05,.75,lip))*stubble;
      tone*=1.+(pore-.5)*fine*.045;
      tone*=1.-hair*(.81+(pore-.5)*fine*.32);
      diffuseColor.rgb*=mix(vec3(1.),tone,front);
    }
   `
        )
        .replace('#include <roughnessmap_fragment>', `
    #include <roughnessmap_fragment>
    // A slightly glossier nose and forehead, with softer highlights on the cheeks.
    vec3 faceMM = vec3(abs(bindPoint.x),eyeLine-bindPoint.y,bindPoint.z)*1000.;
    float nose = (1.-smoothstep(7.,19.,faceMM.x))*(1.-smoothstep(14.,32.,abs(faceMM.y-16.)));
    float brow = (1.-smoothstep(32.,62.,faceMM.x))*(1.-smoothstep(7.,28.,abs(faceMM.y+36.)));
    roughnessFactor -= smoothstep(70.,105.,faceMM.z)*(.14*nose+.08*brow);
        `)
        .replace(
          '#include <encodings_fragment>',
          `
    vec3 c=max(gl_FragColor.rgb,vec3(.0001));
    float rim=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
    c=c/(vec3(.89)+.5*c)+rim*vec3(.025,.015,.009);
    gl_FragColor.rgb=pow(c,vec3(.495));
   `
        );
  };
}

export function createRig(root, index, parent, cabinFloor, remote = false, lightMap = null) {
  const fabric = [];
  let facial = [],
    bones = {},
    rest = {};
  root.traverse((n) => {
    if (n.isMesh) {
      n.castShadow = true;
      n.receiveShadow = !n.name.startsWith('eyes');
      let m = (n.material = n.material.clone());
      if (n.name.startsWith('clothes-') && !n.name.includes('shoes')) fabric.push([m, m.color.clone()]);
      if (n.morphTargetInfluences?.length === 6) facial.push(n.morphTargetInfluences);
      let skin = n.name === 'body',
        eyes = n.name.startsWith('eyes'),
        hair = n.name.startsWith('hair');
      m.clippingPlanes = [cabinFloor];
      m.clipShadows = true;
      m.metalness = 0;
      m.roughness = eyes ? 0.19 : skin ? 0.58 : hair ? 0.54 : 0.82;
      if (lightMap) m.envMap = lightMap;
      m.envMapIntensity = skin ? 0.21 : hair ? 0.3 : 0.12;
      if (m.map) m.map.anisotropy = 4;
      if (m.normalMap) m.normalScale.set(0.98, 0.98);
      if (skin) {
        m.roughness = 0.51;
        if (!m.normalMap) {
          m.bumpMap = m.map;
          m.bumpScale = 0.0008;
        }
      }
      if (eyes) {
        m.roughness = 0.18;
        m.envMapIntensity = 0.65;
      }
      if (n.name.startsWith('eyebrows')) {
        m.color.setHex(0x372729);
        m.alphaTest = 0.17;
      }
      if (n.name.startsWith('clothes-') && !n.name.includes('shoes') && m.map) {
        m.bumpMap = m.map;
        m.bumpScale = 0.00042;
        m.roughness = 0.83;
      }
      m.onBeforeCompile = (shader) => {
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <encodings_fragment>',
          `
 float edge = pow(1.0-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
 gl_FragColor.rgb=pow(max(vec3(0.),gl_FragColor.rgb*1.03+edge*vec3(.017,.021,.026)),vec3(.48));
 `
        );
      };
      if (skin) {
        m.roughness = 0.54;
        complexion(m, index);
      }
      if (skin)
        m.color.setRGB(
          [0.62, 0.72, 0.47, 0.68][index],
          [0.435, 0.52, 0.325, 0.49][index],
          [0.34, 0.418, 0.238, 0.385][index]
        );
      if (hair) {
        if (!remote) cutHair(n.geometry, index);
        m.color.setHex([0x342729, 0x503028, 0x201d20, 0x804937][index]);
        m.roughness = 0.42;
        m.onBeforeCompile = (shader) => {
          shader.fragmentShader = shader.fragmentShader.replace(
            '#include <encodings_fragment>',
            'gl_FragColor.rgb=pow(max(gl_FragColor.rgb*.42,vec3(.0005)),vec3(.55));'
          );
        };
        m.alphaTest = 0.24;
        m.depthWrite = true;
      }
    }
    if (n.isBone) bones[n.name.replace('mixamorig', '')] = n;
  });
  root.updateMatrixWorld(true);
  for (let [name, b] of Object.entries(bones)) {
    rest[name] = {
      q: b.getWorldQuaternion(new THREE.Quaternion()),
      pos: b.getWorldPosition(new THREE.Vector3()),
      local: b.quaternion.clone()
    };
  }
  const align = {};
  for (let side of ['Left', 'Right'])
    for (let [k, end] of [
      ['Arm', 'ForeArm'],
      ['ForeArm', 'Hand'],
      ['UpLeg', 'Leg'],
      ['Leg', 'Foot']
    ]) {
      let name = side + k;
      align[name] = new THREE.Quaternion().setFromUnitVectors(
        rest[side + end].pos.clone().sub(rest[name].pos).normalize(),
        new THREE.Vector3(0, -1, 0)
      );
    }
  let hip = bones.Hips;
  let dir = rest.LeftToeBase.pos.z > rest.LeftFoot.pos.z ? 1 : -1;
  let wrap = new THREE.Group();
  wrap.add(root);
  wrap.rotation.y = dir < 0 ? Math.PI : 0;
  let scale = [1.57, 1.49, 1.625, 1.525][index] / (rest.Head.pos.y - rest.LeftToeBase.pos.y);
  // Mild proportional changes keep all garments fitted to the same skeleton.
  wrap.scale.set(scale * [1.015, 0.96, 1.079, 1.03][index], scale, scale * [0.988, 1, 1.045, 1.02][index]);
  let y0 = 0.098 - scale * rest.LeftToeBase.pos.y;
  let cycle = 0,
    move = 0,
    run = 0,
    seat = 0,
    impact = 0,
    wasAirborne = false;
  const worldQ = new THREE.Quaternion(),
    tmpQ = new THREE.Quaternion(),
    tmpE = new THREE.Euler(),
    tmpP = new THREE.Quaternion();
  function turn(name, x = 0, y = 0, z = 0) {
    let b = bones[name];
    if (!b) return;
    let p = b.parent.getWorldQuaternion(tmpP);
    b.quaternion
      .copy(p.invert())
      .multiply(parent.getWorldQuaternion(worldQ))
      .multiply(tmpQ.setFromEuler(tmpE.set(x * dir, y, z * dir, 'YXZ')))
      .multiply(align[name] || new THREE.Quaternion())
      .multiply(rest[name].q);
  }
  function animate(
    dt,
    t,
    speed,
    { car, ride = null, mode = 'foot', jumpY = 0, portrait = false, yaw = 0, level = 0 }
  ) {
    if (wasAirborne && jumpY <= 0) impact = 1;
    wasAirborne = jumpY > 0;
    impact *= Math.exp(-dt * 8);
    const handle = ride ? Math.sin(PI * ride.t) : 0;
    let time = (t + 0.47 * index) % 12.6;
    let blinkClock = Math.min(...[0.85, 4.7, 5.04, 10.2].map((at) => Math.abs(time - at))) + 0.16;
    let blink = Math.max(0, 1 - Math.abs(blinkClock - 0.16) / 0.115);
    let smile = (portrait ? 0.28 : 0.045) + 0.055 * Math.sin(t * 1.27);
    for (let f of facial) {
      f[0] = blink;
      f[1] = blink;
      f[2] = smile;
      f[3] = 0.04 + 0.035 * Math.sin(t * 1.62);
      f[4] = f[3] * 0.87;
      f[5] = 0.004 + run * 0.09;
    }
    let a = 1 - Math.exp(-dt * 14),
      target = ride ? (ride.enter ? ride.t : 1 - ride.t) : mode === 'car' ? 1 : 0;
    seat = target * target * (3 - 2 * target);
    move += (clamp(speed/1.36,0,1) - move) * a;
    run += (clamp((speed-2.6)/3.5,0,1) - run) * a;
    let jump = Math.min(1, jumpY * 2.25),
      w = move * (1 - seat) * (1 - jump);
    cycle += dt * (7.95 + run * 5.2) * Math.min(1, speed / (2.3 + run * 4.5));
    root.position.x = 0.023 * w * Math.cos(cycle - 0.29) + 0.005 * Math.sin(t * 1.3) * (1 - seat);
    let wave = Math.sin(cycle),
      lift = Math.cos(cycle),
      breath = Math.sin(t * 2.3) * (1 - w) * 0.02;
    // Anchor the hip using this rig's seated headroom and fold the knees above the sill.
    let bike = car.mesh.userData.two;
    let seatedHip = bike ? 0.911 : car.mesh.userData.belt - 0.445;
    let seatedY = (seatedHip + 0.29) / scale - rest.Hips.pos.y;
    const bounce=(.018+.019*run)*w*(Math.abs(lift)-.5)+.004*(1-w)*Math.sin(t*2.3);
    root.position.y=(y0/scale)*(1-seat)+seatedY*seat+bounce*(1-seat)/scale;
    const dip = impact * (1 - seat);
    const sway = seat * (bike ? 0.23 : 0.05) * (car.lean || 0);
    cabinFloor.constant =
      !bike && seat > 0.01 ? 5 * (1 - seat) - (0.39 + car.level + car.mesh.userData.chassis.position.y) * seat : 5;
    turn(
      'Hips',
      0.031 * run * w + 0.12 * dip,
      0.114 * wave * w - 0.22 * handle * (ride?.side || 0),
      0.048 * w * lift + sway
    );
    if (bones.Spine1) turn('Spine1', 0.026 + w * run * 0.16 + breath, -0.145 * w * wave, -0.033 * w * lift);
    if (bones.Neck) turn('Neck', -0.024 * run * w + 0.009 * Math.cos(t * 1.5), -0.05 * w * wave, 0);
    turn(
      'Spine',
      0.045 +
        w * run * 0.22 +
        breath +
        (bike ? 0.24 : -0.1) * seat +
        0.23 * handle +
        0.18 * dip +
        0.015 * w * Math.sin(cycle * 2),
      -0.105 * w * wave,
      -0.025 * lift * w
    );
    for (let side of ['Left', 'Right']) {
      let eye = bones[side + 'Eye'];
      if (!eye) continue;
      eye.quaternion.copy(rest[side + 'Eye'].local);
      eye.rotateY(0.044 * Math.sin(Math.floor(t * 1.4) * 7) * (1 - seat));
      eye.rotateX(0.021 * Math.cos(Math.floor(t * 0.8) * 3));
    }
    turn(
      'Head',
      0.018 + breath + 0.012 * Math.sin(t * 0.86),
      (portrait
        ? clamp(Math.sin(yaw - parent.rotation.y) * 0.7, -0.55, 0.55)
        : 0.06 * Math.sin(0.86 * t) * (1 - w)) +
        0.025 * Math.sin(t * 0.44) -
        seat * car.steer * 0.5,
      0.023 * Math.sin(t * 0.98)
    );
    for (let i = 0; i < 2; i++) {
      let k = i ? 'Left' : 'Right',
        side = i ? 1 : -1,
        f = wave * side,
        l = lift * side;
      let liftSeat = (car.mesh.userData.belt - 0.949) * 1.18;
      let thigh =
        -0.04 -
        0.32 * dip -
        w * ((0.44 + 0.27 * run) * f + 0.11 + run * 0.2) -
        jump * (i ? 0.57 : 1.03) -
        seat * (2.18 - liftSeat);
      let flex =
        0.085 + 0.56 * dip + w * (0.08 + (0.83 + 0.76 * run) * Math.max(0, l)) + jump * 0.94 + seat * 0.94;
      if (bike) {
        thigh += 0.48 * seat;
        flex += 0.47 * seat;
        if (handle && ride.side === side) {
          thigh -= 0.82 * handle;
          flex += 0.5 * handle;
        }
      } else if (handle) {
        thigh -= 0.23 * handle * (side === ride.side ? 1 : 0);
      }
      turn(k + 'UpLeg', thigh, 0, side * (0.045 + (bike ? 0.28 * seat : 0)));
      turn(k + 'Leg', thigh + flex, 0, side * 0.045);
      turn(k + 'Foot', 0.018 + w * (Math.max(0, l) * (0.42 + 0.15 * run) - 0.135 * Math.max(0, -f)) + 0.27 * seat);
      if (bones[k + 'ToeBase']) {
        let toe = bones[k + 'ToeBase'];
        toe.quaternion.copy(rest[k + 'ToeBase'].local);
        toe.rotateX(-0.18 * w * Math.max(0, -l));
      }
      let arm = 0.045 + f * w * (0.37 + 0.24 * run) - seat * (0.85 + side * car.steer * 0.42) - jump * 0.45;
      let bend = 0.22 + run * w * 0.85 + seat * 0.37 + jump * 0.45;
      if (handle && ride.side === side) {
        arm -= 0.78 * handle;
        bend += 0.26 * handle;
      }
      if (bike) {
        arm -= seat * 0.19;
        bend -= seat * 0.16;
      }
      turn(k + 'Arm', arm, 0, side * (0.205 + 0.2 * jump - 0.11 * seat));
      turn(k + 'ForeArm', arm - bend, 0, -side * (0.015 + 0.14 * seat));
    }
    if (!ride && mode === 'foot' && jumpY <= 0) {
      let low = Infinity;
      for (let k of ['Left', 'Right']) {
        let toe = bones[k + 'ToeBase'].getWorldPosition(new THREE.Vector3()).y;
        let heel = bones[k + 'Foot'].getWorldPosition(new THREE.Vector3()).y;
        low = Math.min(low, toe - 0.054, heel - 0.097);
      }
      root.position.y += clamp(0.055 + level - low, -0.12, 0.1) / scale;
    }
  }
  parent.add(wrap);
  function dress(palette) {
    const tone = [0xffffff, 0x859fff, 0x83ca96, 0xff965f][palette] || 0xffffff;
    for (const [material, base] of fabric) material.color.copy(base).multiply(new THREE.Color(tone));
  }
  return { wrap, animate, facial, dress };
}
