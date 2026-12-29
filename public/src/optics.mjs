// All puddles share one horizontal reflection plane and one mirrored camera.
export function trailWater(forest){
  const mirror=new THREE.PerspectiveCamera(),vp=new THREE.Matrix4(),dir=new THREE.Vector3();
  const uniforms={vp:{value:vp},reflection:{value:null},time:{value:0},wet:{value:0},live:{value:0},sky:{value:new THREE.Color()}};
  const mat=new THREE.ShaderMaterial({uniforms,side:THREE.DoubleSide,
    vertexShader:`uniform mat4 vp;
      varying vec4 proj; varying vec2 p;
      void main(){
        vec4 w=modelMatrix*vec4(position,1.);
        proj=vp*w; p=position.xz;
        gl_Position=projectionMatrix*viewMatrix*w;
      }`,
    fragmentShader:`varying vec4 proj; varying vec2 p;
      uniform sampler2D reflection;
      uniform float time,wet,live;
      uniform vec3 sky;
      void main(){
        vec2 cell=floor(p*2.);
        float phase=fract(time*1.7+fract(dot(cell,vec2(.373,.719))));
        vec2 d=fract(p*2.)-.5;
        float r=length(d)-phase*.46;
        float ripple=wet*sin(72.*r)*exp(-abs(r)*23.)*(1.-phase);
        vec2 uv=proj.xy/max(.001,proj.w)*.5+.5;
        uv+=.019*d*ripple+.002*sin(p.yx*44.+time);
        vec3 c=sky*.56;
        if(live>.5)c=texture2D(reflection,uv).rgb;
        gl_FragColor=vec4(c*.75+vec3(.082,.063,.042)+.18*ripple,1.);
      }`});
  const pos=[];
  forest.ponds.forEach(([x,z,w,l])=>{
    const edge=i=>{
      const a=i*Math.PI/24,k=1+.13*Math.sin(5*a+z)+.06*Math.sin(11*a);
      return [x+w*k*Math.cos(a),.014,z+l*k*Math.sin(a)];
    };
    for(let i=0;i<48;i++)pos.push(x,.014,z,...edge(i),...edge(i+1));
  });
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  forest.floor.add(new THREE.Mesh(geometry,mat));
  let rt;
  return (renderer,scene,camera,ground,lite,rain,now)=>{
    uniforms.sky.value.copy(scene.fog.color);
    uniforms.time.value=now*.001;
    uniforms.wet.value=Number(rain);
    uniforms.live.value=Number(!lite);
    if(lite){
      if(rt){rt.dispose();rt=null;uniforms.reflection.value=null}
      return;
    }
    if(!rt)rt=new THREE.WebGLRenderTarget(448,288);
    uniforms.reflection.value=rt.texture;
    mirror.copy(camera);
    mirror.position.y=.028-camera.position.y;
    camera.getWorldDirection(dir);dir.y*=-1;
    mirror.up.set(0,1,0).applyQuaternion(camera.quaternion);mirror.up.y*=-1;
    mirror.lookAt(dir.add(mirror.position));mirror.updateMatrixWorld();
    vp.multiplyMatrices(mirror.projectionMatrix,mirror.matrixWorldInverse);
    const shadows=renderer.shadowMap.autoUpdate,visible=ground.visible;
    try{
      forest.floor.visible=ground.visible=renderer.shadowMap.autoUpdate=false;
      renderer.setRenderTarget(rt);renderer.render(scene,mirror);
    }finally{
      renderer.setRenderTarget(null);ground.visible=visible;forest.floor.visible=true;
      renderer.shadowMap.autoUpdate=shadows;
    }
  };
}

// Resolve the opaque depth to a world ray. Integrate single scattering through
// bands of canopy light, with distance clamped to the nearest visible surface.
export function optics(){
  const size=new THREE.Vector2(),view=new THREE.OrthographicCamera(-1,1,1,-1,0,1);
  const base=new THREE.WebGLRenderTarget(1,1);
  base.depthTexture=new THREE.DepthTexture(1,1,THREE.UnsignedShortType);
  const h=new THREE.WebGLRenderTarget(1,1,{depthBuffer:false}),v=h.clone();
  const vertexShader='varying vec2 tex;void main(){tex=uv; gl_Position=vec4(position.xy,0.,1.);}';
  const blur=new THREE.ShaderMaterial({vertexShader,uniforms:{src:{value:null},axis:{value:new THREE.Vector2()},extract:{value:1}},
    fragmentShader:`varying vec2 tex;uniform sampler2D src; uniform vec2 axis;uniform float extract;
      void main(){
        vec3 sum=vec3(0.);
        for(int i=-5;i<=5;i++){
          float x=float(i);
          vec3 c=texture2D(src,tex+axis*x).rgb;
          if(extract>.5)c*=smoothstep(.78,.99,max(c.r,max(c.g,c.b)));
          sum+=c*exp(-x*x*.112);
        }
        gl_FragColor=vec4(sum*.193,1.);
      }`});
  const u={src:{value:base.texture},depthMap:{value:base.depthTexture},bloom:{value:v.texture},
    inv:{value:null},world:{value:null},lamp:{value:new THREE.Vector3()},beam:{value:new THREE.Vector2()},
    density:{value:0},sun:{value:1},time:{value:0}};
  const grade=new THREE.ShaderMaterial({vertexShader,uniforms:u,
    fragmentShader:`varying vec2 tex;
      uniform sampler2D src,depthMap,bloom;uniform mat4 inv,world;
      uniform vec3 lamp;uniform vec2 beam; uniform float density,sun,time;
      void main(){
        vec4 eye=inv*vec4(tex*2.-1.,texture2D(depthMap,tex).r*2.-1.,1.);
        vec3 ray=mat3(world)*(eye.xyz/eye.w);
        float ds=min(80.,length(ray))/12.;
        vec3 stepRay=normalize(ray)*ds;
        vec3 p=world[3].xyz+stepRay*(.45+.1*fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584)))));
        vec3 scatter=vec3(0.);
        float trans=1.;
        for(int i=0;i<12;i++){
          vec2 q=p.xz+vec2(.8,-.58)*p.y;
          float shaft=smoothstep(.24,.95,sin(q.x*1.52+sin(q.y*1.32))*cos(q.y*.76));
          float haze=density*ds*exp(-max(0.,p.y)*.17)*(.89+.17*sin(time*.45+p.x*.85+p.z*.51));
          vec3 d=p-lamp;
          float b=dot(d.xz,beam);
          float cone=smoothstep(.90,.99,b/max(.001,length(d)))*smoothstep(0.,2.,b)*exp(-.14*b);
          scatter+=trans*haze*(sun*(vec3(.63,.72,.71)+shaft*vec3(1.35,1.1,.57))+vec3(5.,4.,2.6)*cone);
          trans*=exp(-haze);
          p+=stepRay;
        }
        vec3 c=texture2D(src,tex).rgb*trans+scatter+texture2D(bloom,tex).rgb*.71;
        c=(c-.35)*1.11+.35+mix(vec3(-.012,.013,.018),vec3(.055,.019,-.043),smoothstep(.2,.85,c.g));
        c*=1.-.27*dot(tex-.5,tex-.5);
        gl_FragColor=vec4(c,1.);
      }`});
  const quad=new THREE.Mesh(new THREE.PlaneGeometry(2,2),blur);
  quad.frustumCulled=false;
  return {
    dispose(){for(const item of [h,v,base,blur,grade,quad.geometry])item.dispose()},
    draw(renderer,scene,camera,car,lit,weather,now,level){
      renderer.getDrawingBufferSize(size);
      const w=Math.ceil(size.x/4),height=Math.ceil(size.y/4);
      base.setSize(size.x,size.y);h.setSize(w,height);v.setSize(w,height);
      u.world.value=camera.matrixWorld;u.inv.value=camera.projectionMatrixInverse;
      u.lamp.value.set(car.x+2*Math.sin(car.h),.89,car.z+2*Math.cos(car.h));
      u.beam.value.set(Math.sin(car.h),Math.cos(car.h)).multiplyScalar(lit?1:0);
      u.time.value=now*.001;u.sun.value=level;
      u.density.value=weather==='Fog'?.072:weather==='Rain'?.034:.014;
      renderer.setRenderTarget(base);renderer.render(scene,camera);
      quad.material=blur;
      for(const horizontal of [true,false]){
        blur.uniforms.src.value=horizontal?base.texture:h.texture;
        blur.uniforms.axis.value.set(horizontal?1/w:0,horizontal?0:1/height);
        blur.uniforms.extract.value=Number(horizontal);
        renderer.setRenderTarget(horizontal?h:v);renderer.render(quad,view);
      }
      quad.material=grade;
      renderer.setRenderTarget(null);renderer.render(quad,view);
    }
  };
}
