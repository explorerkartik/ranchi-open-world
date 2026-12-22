// A sky dome centred on the current camera. It never enters the shadow pass.
export function atmosphere(scene, ground, canvasTex, rng) {
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(1100, 36, 18),
    new THREE.ShaderMaterial({
      uniforms:{brightness:{value:1}},
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      vertexShader:
        'varying vec3 ray; void main(){ray=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: [
        'uniform float brightness; varying vec3 ray;',
        'float rnd(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}',
        'float n(vec2 p){vec2 i=floor(p);vec2 f=fract(p);f=f*f*(3.-2.*f);',
        'return mix(mix(rnd(i),rnd(i+vec2(1,0)),f.x),mix(rnd(i+vec2(0,1)),rnd(i+vec2(1)),f.x),f.y);}',
        'void main(){',
        'vec3 d=normalize(ray);float h=max(.0,d.y);',
        'vec3 light=normalize(vec3(-25.,31.,18.));',
        'float sun=clamp(dot(light,d),0.,1.);',
        'vec3 sky=mix(vec3(.92,.871,.78),vec3(.30,.59,.825),1.-exp(-4.3*h));',
        'vec2 uv=d.xz*vec2(2.2,3.3)/(h+.085);',
        'float cloud=n(uv)*.52+n(uv*2.6)*.27+n(uv*5.7)*.14+n(uv*13.2)*.07;',
        'sky=mix(sky,vec3(1.,.97,.91),smoothstep(.51,.77,cloud)*smoothstep(.04,.23,h)*.72);',
        'sky+=vec3(.36,.226,.093)*pow(sun,9.)+vec3(.58,.53,.42)*pow(sun,300.);',
        'gl_FragColor=vec4(sky*brightness,1.);}'
      ].join('\n')
    })
  );
  sky.frustumCulled = false;
  sky.renderOrder = -100;
  scene.add(sky);
  scene.fog = new THREE.Fog(0xe7dcc8, 62, 560);
  const soil = canvasTex(256, 256, (ctx) => {
    ctx.fillStyle = '#716f50';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 18000; i++) {
      ctx.fillStyle = rng() < 0.45 ? '#38351a42' : '#c9bd8545';
      ctx.fillRect(rng() * 256, rng() * 256, 1 + rng() * 4, 1.6);
    }
  });
  soil.repeat.set(740, 740);
  ground.material.color.setRGB(0.69, 0.79, 0.67);
  ground.material.map = soil;
  return (camera, brightness=1) => {
    sky.material.uniforms.brightness.value=brightness;
    sky.scale.setScalar(Math.min(1,camera.far/1120));
    sky.position.copy(camera.position);
    // Offset the moving ground's UV origin to keep the texture in world space.
    soil.offset.set((ground.position.x * 740) / 6000, (-ground.position.z * 740) / 6000);
  };
}

export function qualitySettings(value, mobile, deviceRatio = 1) {
  const light = value === 'lite',
    high = value === 'high';
  return {
    ratio: Math.min(deviceRatio, light ? 0.82 : high ? 1.75 : mobile ? 1.15 : 1.4),
    shadow: light ? 0 : high ? 1536 : mobile ? 512 : 1024,
    roads: light ? 1 : mobile ? 2 : 3,
    buildings: light || mobile ? 1 : 2,
    far: light ? 255 : mobile ? 385 : 560
  };
}
