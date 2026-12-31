// Local +Y is up. Each instance is one tuft, sharing the same bent blade mesh.
// Keep procedural variation independent of the game's simulation RNG.
const SIDE=10, GRID=32, RANGE=30, PAD=.5, PPM=32, N=(SIDE+2*PAD)*PPM;
function random(seed){
  return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
}

function colourGround(map){
  // Reuse the atmosphere's moving, world-aligned soil UVs and tile size.
  const canvas=map.image, ctx=canvas.getContext('2d'), n=canvas.width;
  const rand=random(51431);
  ctx.save();
  ctx.fillStyle='#587534';
  ctx.fillRect(0,0,n,n);
  const tones=['#41652b88','#77924588','#63873988','#4d722d88'];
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

// A single-channel mask per tile. Keep any tuft that can reach green
// ground, even if its centre lies under pavement or inside a building.
function tileMask(ctx,x,z,draw){
  ctx.setTransform(1,0,0,1,0,0);
  ctx.clearRect(0,0,N,N);
  ctx.setTransform(PPM,0,0,PPM,(PAD-x)*PPM,(PAD-z)*PPM);
  draw(x,z,SIDE,PAD*Math.SQRT2,ctx);
  const rgba=ctx.getImageData(0,0,N,N).data;
  const data=new Uint8Array(N*N);
  for(let k=0;k<data.length;k++)data[k]=255-rgba[k*4+3];
  return data;
}
function reachesGrass(data,x,z){
  const u=Math.floor((x+PAD)*PPM),v=Math.floor((z+PAD)*PPM);
  if(data[v*N+u]>=128)return true;
  const radius=Math.ceil(.46*PPM);
  for(let j=v-radius;j<=v+radius;j++)
    for(let k=j*N+u-radius,end=k+2*radius;k<=end;k++)
      if(data[k]>=128)return true;
  return false;
}

function breeze(uniforms,mask){
  const mat=new THREE.MeshLambertMaterial({side:THREE.DoubleSide,vertexColors:true});
  mat.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,uniforms,{grassMask:{value:mask}});
    shader.fragmentShader=`
      uniform sampler2D grassMask;
      varying vec2 grassUV;
    `+shader.fragmentShader.replace('#include <alphatest_fragment>',`
      #include <alphatest_fragment>
      if(texture2D(grassMask,grassUV).a<.5)discard;
    `);
    shader.vertexShader=shader.vertexShader.replace('#include <lights_lambert_vertex>',`
      #include <lights_lambert_vertex>
      #ifdef DOUBLE_SIDED
        vLightBack=vLightFront;
        vIndirectBack=vIndirectFront;
      #endif
    `);
    shader.vertexShader=`
      varying vec2 grassUV;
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
      transformed.y*=fade;
      grassUV=((instanceMatrix*vec4(transformed,1.)).xz+${PAD})/${(SIDE+2*PAD).toFixed(1)};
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
  const canvas=document.createElement("canvas");
  canvas.width=canvas.height=N;
  const ctx=canvas.getContext("2d",{willReadFrequently:true});
  let geometry,grassMap,originX,originZ,loading;

  async function loadModel(){
    const bytes=await readModel('models/grass.glb');
    const gltf=await new Promise((ok,fail)=>new THREE.GLTFLoader().parse(bytes,'',ok,fail));
    const source=gltf.scene.getObjectByName('Grass');
    if(!source?.isMesh||!source.material.map)throw Error('Missing grass mesh or texture');
    const geo=source.geometry, map=source.material.map;
    // Three crossed cards. Keep the full wind envelope within the padded border.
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
    grassMap=map;
    for(const mesh of [...group.children,...pool]){
      mesh.geometry=geo;
      mesh.material.map=map;
      mesh.material.alphaTest=.29;
      mesh.material.needsUpdate=true;
    }
    geometry?.dispose();
    geometry=geo;
  }

  function populate(i,j){
    const x0=i*SIDE,z0=j*SIDE,data=tileMask(ctx,x0,z0,maskForTile);
    const rand=random(Math.imul(i,73856093)^Math.imul(j,19349663)^13679);
    let mesh=null;
    for(let row=0;row<GRID;row++)for(let col=0;col<GRID;col++){
      // One root per cell. Limit jitter so adjacent rows and tiles stay joined.
      const x=(col+.5+(rand()-.5)*.16)*SIDE/GRID;
      const z=(row+.5+(rand()-.5)*.16)*SIDE/GRID;
      const angle=rand()*6.283,height=.96+.08*rand(),tone=rand();
      if(!reachesGrass(data,x,z))continue;
      if(!mesh){
        geometry??=tuft();
        mesh=pool.pop();
        if(!mesh){
          const mask=new THREE.DataTexture(data,N,N,THREE.AlphaFormat);
          mask.minFilter=mask.magFilter=THREE.LinearFilter;
          const material=breeze(uniforms,mask);
          if(grassMap){material.map=grassMap;material.alphaTest=.29;}
          mesh=new THREE.InstancedMesh(geometry,material,GRID*GRID);
          mesh.userData.mask=mask;
        }
        mesh.userData.mask.image.data=data;
        mesh.userData.mask.needsUpdate=true;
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
      const spread=1;
      dummy.scale.set(spread,height,spread);
      dummy.updateMatrix();
      mesh.setMatrixAt(mesh.count,dummy.matrix);
      tint.setRGB(.95,1,.94).multiplyScalar(.97+.06*tone);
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
      else {
        cell.mesh.userData.mask.dispose();
        cell.mesh.material.dispose();
        cell.mesh.dispose();
      }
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
