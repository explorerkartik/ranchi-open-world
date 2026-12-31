// Local +Y is up. Each instance is one tuft, sharing the same bent blade mesh.
// Keep procedural variation independent of the game's simulation RNG.
const SIDE=10, GRID=15, RANGE=30, MARGIN=.46;
function random(seed){
  return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
}

function colourGround(map){
  // Reuse the atmosphere's moving, world-aligned soil UVs and tile size.
  const canvas=map.image, ctx=canvas.getContext('2d'), n=canvas.width;
  const rand=random(51431);
  ctx.save();
  ctx.fillStyle='rgba(104,123,68,.70)';
  ctx.fillRect(0,0,n,n);
  for(let i=0;i<58;i++){
    const x=rand()*n,y=rand()*n,r=9+rand()*44;
    for(const u of [x-n,x,x+n])for(const v of [y-n,y,y+n]){
      if(u+r<0||u-r>n||v+r<0||v-r>n)continue;
      const g=ctx.createRadialGradient(u,v,0,u,v,r);
      g.addColorStop(0,i%4?'#334d2882':'#af905e93');
      g.addColorStop(1,'#66763a00');
      ctx.fillStyle=g;
      ctx.fillRect(u-r,v-r,2*r,2*r);
    }
  }
  const tones=['#33532177','#8baa4c85','#adbd6077','#47702f88','#c3ac5844'];
  for(let i=0;i<12800;i++){
    const x=rand()*n,y=rand()*n,a=rand()*6.283,h=1.2+rand()*4;
    ctx.strokeStyle=tones[i%tones.length];
    ctx.beginPath();
    ctx.moveTo(x,y);
    ctx.lineTo(x+Math.sin(a)*h,y+Math.cos(a)*h);
    ctx.stroke();
  }
  ctx.restore();
  map.needsUpdate=true;
}

function tuft(){
  const position=[],colors=[],index=[],rand=random(4015);
  for(let blade=0;blade<18;blade++){
    const a=blade*2.4+rand()*.45, x=Math.sin(a),z=Math.cos(a);
    const radius=.216*Math.sqrt(rand()),h=(.18+.13*rand())*(1-.95*radius);
    const width=.008+.007*rand(),bend=.044+.080*rand();
    const tone=new THREE.Color([0x567533,0x82964a,0x657e36,0x49652d][blade%4]);
    let prev;
    for(let k=0;k<=2;k++){
      const t=k/2, reach=radius+bend*t*t, base=position.length/3;
      for(const sign of k===2?[0]:[-1,1]){
        const w=sign*width*(1-t*.86);
        position.push(x*reach+z*w,h*t,z*reach-x*w);
        const light=.38+.78*t;
        colors.push(tone.r*light,tone.g*light,tone.b*light);
      }
      if(k)index.push(prev,prev+1,base);
      if(k&&k<2)index.push(base,prev+1,base+1);
      prev=base;
    }
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(position,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geo.setIndex(index);
  // Thin leaves transmit light. Soften the normals toward the sky to
  // keep near-vertical blades from becoming black when backlit.
  geo.computeVertexNormals();
  const n=geo.attributes.normal;
  for(let i=0;i<n.count;i++)n.setXYZ(i,n.getX(i)*.4,1,n.getZ(i)*.4);
  return geo;
}

function breeze(uniforms){
  const mat=new THREE.MeshLambertMaterial({side:THREE.DoubleSide,vertexColors:true});
  mat.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,uniforms);
    shader.vertexShader=shader.vertexShader.replace('#include <lights_lambert_vertex>',`
      #include <lights_lambert_vertex>
      #ifdef DOUBLE_SIDED
        vLightBack=vLightFront;
        vIndirectBack=vIndirectFront;
      #endif
    `);
    shader.vertexShader=`
      uniform vec2 grassEye;
      uniform float grassTime;
      uniform float grassWind;
    `+shader.vertexShader.replace('#include <begin_vertex>',`
      vec2 root=(modelMatrix*instanceMatrix[3]).xz;
      float fade=1.-smoothstep(19.,30.,distance(root,grassEye));
      float wave=sin(dot(root,vec2(.54,.26))+grassTime*1.5)
                +.35*sin(dot(root,vec2(-1.1,.87))+grassTime*2.2);
      float tip=min(1.,position.y/.30);
      vec3 transformed=position;
      transformed.xz+=vec2(.039,.016)*wave*tip*tip*grassWind;
      transformed*=fade;
    `);
  };
  return mat;
}

export function createGrass(scene,ground,maskForTile,readModel){
  colourGround(ground.material.map);
  const uniforms={grassEye:{value:new THREE.Vector2()},grassTime:{value:0},grassWind:{value:1}};
  const cells=new Map(),pool=[],queued=[],dummy=new THREE.Object3D(),tint=new THREE.Color();
  const group=new THREE.Group();
  group.name='Open ground grass';
  scene.add(group);
  let geometry,material,originX,originZ,loading;

  async function loadModel(){
    const bytes=await readModel('models/grass.glb');
    const gltf=await new Promise((ok,fail)=>new THREE.GLTFLoader().parse(bytes,'',ok,fail));
    const source=gltf.scene.getObjectByName('Grass');
    if(!source?.isMesh||!source.material.map)throw Error('Missing grass mesh or texture');
    const geo=source.geometry, map=source.material.map;
    // Three crossed cards. Keep the full wind envelope within MARGIN.
    geo.scale(.34,.205,.34);
    const pos=geo.attributes.position, normal=geo.attributes.normal, colors=[];
    for(let i=0;i<pos.count;i++){
      normal.setXYZ(i,0,1,0);
      if(pos.getY(i)>0)colors.push(.72,.91,.38);
      else colors.push(.24,.39,.13);
    }
    geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    // Use the grayscale WebP as a mask for the gradient and instance tint.
    map.encoding=THREE.LinearEncoding;
    map.needsUpdate=true;
    source.material.dispose();
    const next=breeze(uniforms);
    next.map=map;
    next.alphaTest=.38;
    // Swap all active and pooled tiles together without touching placements.
    for(const mesh of [...group.children,...pool]){
      mesh.geometry=geo;
      mesh.material=next;
    }
    geometry?.dispose();
    material?.dispose();
    geometry=geo;
    material=next;
  }

  function populate(i,j){
    const x0=i*SIDE,z0=j*SIDE,clear=maskForTile(x0,z0,SIDE,MARGIN);
    const rand=random(Math.imul(i,73856093)^Math.imul(j,19349663)^13679);
    let mesh=null;
    for(let row=0;row<GRID;row++)for(let col=0;col<GRID;col++){
      const x=(col+rand())*SIDE/GRID,z=(row+rand())*SIDE/GRID;
      const u=x+x0,v=z+z0;
      // World-aligned broad patches, broken up by smaller tufts at the edges.
      const patch=.5+.21*Math.sin(.73*u+.29*v)+.18*Math.sin(.48*v-.35*u)
                     +.11*Math.sin(2.14*u-1.54*v);
      const density=Math.min(.99,.43+.85*patch);
      const skip=rand()>density,angle=rand()*6.283,height=(.44+.78*patch)*(.7+.6*rand()),tone=rand();
      if(skip||!clear(x0+x,z0+z))continue;
      if(!mesh){
        geometry??=tuft();
        material??=breeze(uniforms);
        mesh=pool.pop()||new THREE.InstancedMesh(geometry,material,GRID*GRID);
        mesh.name='Grass clumps';
        mesh.position.set(x0,-.024,z0);
        // r128 allocates instanceColor using count on the first setColorAt.
        // Allocate for the entire pool slot before reducing the draw count.
        mesh.instanceColor??=new THREE.InstancedBufferAttribute(new Float32Array(GRID*GRID*3),3);
        mesh.count=0;
        // Three r128 culls instance batches using the base geometry bounds.
        mesh.frustumCulled=false;
        mesh.receiveShadow=true;
        group.add(mesh);
      }
      dummy.position.set(x,0,z);
      dummy.rotation.y=angle;
      const spread=.84+.19*patch;
      dummy.scale.set(spread,height,spread);
      dummy.updateMatrix();
      mesh.setMatrixAt(mesh.count,dummy.matrix);
      if(tone<.075-.063*patch)tint.setRGB(1.77,1.14,.88);
      else tint.setRGB(1.14-.37*patch,.92+.08*patch,.86+.16*patch).multiplyScalar(.82+.33*tone);
      mesh.setColorAt(mesh.count++,tint);
    }
    if(mesh)mesh.instanceMatrix.needsUpdate=mesh.instanceColor.needsUpdate=true;
    // Cache rejected tiles too, especially at wide intersections.
    cells.set(i+','+j,{i,j,mesh});
  }
  function recycle(key,cell){
    if(cell.mesh){
      group.remove(cell.mesh);
      if(pool.length<60)pool.push(cell.mesh);
      else cell.mesh.dispose();
    }
    cells.delete(key);
  }
  function update(now,x,z,enabled,reducedMotion=false){
    group.visible=enabled;
    if(!enabled){
      if(cells.size){
        for(const [key,cell] of cells)recycle(key,cell);
        queued.length=0;
        originX=originZ=undefined;
      }
      return;
    }
    // Lite never initiates a model fetch. Procedural blades cover slow
    // connections and browsers unable to decode the embedded WebP.
    if(readModel)loading??=loadModel().catch(err=>console.warn('Grass fallback',err));
    uniforms.grassEye.value.set(x,z);
    uniforms.grassTime.value=now*.001;
    uniforms.grassWind.value=reducedMotion?0:1;
    const a=Math.floor(x/SIDE),b=Math.floor(z/SIDE),range=Math.ceil(RANGE/SIDE);
    if(a!==originX||b!==originZ){
      originX=a;originZ=b;
      for(const [key,cell] of cells)
        if(Math.max(Math.abs(cell.i-a),Math.abs(cell.j-b))>range)recycle(key,cell);
      queued.length=0;
      for(let i=a-range;i<=a+range;i++)for(let j=b-range;j<=b+range;j++){
        if(!cells.has(i+','+j))queued.push({i,j,d:((i+.5)*SIDE-x)**2+((j+.5)*SIDE-z)**2});
      }
      queued.sort((l,r)=>r.d-l.d);
    }
    const start=performance.now();
    for(let budget=3;queued.length&&budget>0;budget--){
      const {i,j}=queued.pop();
      populate(i,j);
      if(performance.now()-start>1.8)break;
    }
    for(const {i,j,mesh} of cells.values())if(mesh){
      const dx=Math.max(0,Math.abs(x-(i+.5)*SIDE)-SIDE/2);
      const dz=Math.max(0,Math.abs(z-(j+.5)*SIDE)-SIDE/2);
      mesh.visible=dx*dx+dz*dz<RANGE*RANGE;
    }
  }
  return {update};
}
