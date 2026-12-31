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
  ctx.fillStyle='rgba(107,140,67,.79)';
  ctx.fillRect(0,0,n,n);
  for(let i=0;i<58;i++){
    const x=rand()*n,y=rand()*n,r=9+rand()*44;
    for(const u of [x-n,x,x+n])for(const v of [y-n,y,y+n]){
      if(u+r<0||u-r>n||v+r<0||v-r>n)continue;
      const g=ctx.createRadialGradient(u,v,0,u,v,r);
      g.addColorStop(0,i%4?'#38542572':'#baa26188');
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
  for(let blade=0;blade<10;blade++){
    const a=blade*2.4+rand()*.45, x=Math.sin(a),z=Math.cos(a);
    const radius=.105*Math.sqrt(rand()),h=.15+.15*rand();
    const width=.009+.008*rand(),bend=.036+.074*rand();
    const tone=new THREE.Color([0x43772e,0x7aa738,0x569321,0x355f21][blade%4]);
    let prev;
    for(let k=0;k<=3;k++){
      const t=k/3, reach=radius+bend*t*t, base=position.length/3;
      for(const sign of k===3?[0]:[-1,1]){
        const w=sign*width*(1-t*.86);
        position.push(x*reach+z*w,h*t,z*reach-x*w);
        const light=.43+.65*t;
        colors.push(tone.r*light,tone.g*light,tone.b*light);
      }
      if(k)index.push(prev,prev+1,base);
      if(k&&k<3)index.push(base,prev+1,base+1);
      prev=base;
    }
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(position,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}

function breeze(uniforms){
  const mat=new THREE.MeshLambertMaterial({side:THREE.DoubleSide,vertexColors:true});
  mat.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,uniforms);
    shader.vertexShader=`
      uniform vec2 grassEye;
      uniform float grassTime;
      uniform float grassWind;
    `+shader.vertexShader.replace('#include <begin_vertex>',`
      vec2 root=(modelMatrix*instanceMatrix[3]).xz;
      float fade=1.-smoothstep(19.,30.,distance(root,grassEye));
      float wave=sin(dot(root,vec2(.54,.26))+grassTime*1.5)
                +.35*sin(dot(root,vec2(-1.1,.87))+grassTime*2.2);
      float tip=position.y/.30;
      vec3 transformed=position;
      transformed.xz+=vec2(.039,.016)*wave*tip*tip*grassWind;
      transformed*=fade;
    `);
  };
  return mat;
}

export function createGrass(scene,ground,maskForTile){
  colourGround(ground.material.map);
  const uniforms={grassEye:{value:new THREE.Vector2()},grassTime:{value:0},grassWind:{value:1}};
  const cells=new Map(),pool=[],queued=[],dummy=new THREE.Object3D(),tint=new THREE.Color();
  const group=new THREE.Group();
  group.name='Open ground grass';
  scene.add(group);
  let geometry,material,originX,originZ;

  function populate(i,j){
    const x0=i*SIDE,z0=j*SIDE,clear=maskForTile(x0,z0,SIDE,MARGIN);
    const rand=random(Math.imul(i,73856093)^Math.imul(j,19349663)^13679);
    let mesh=null;
    for(let row=0;row<GRID;row++)for(let col=0;col<GRID;col++){
      const x=(col+rand())*SIDE/GRID,z=(row+rand())*SIDE/GRID;
      const density=.76+.17*Math.sin((x+x0)*.77)*Math.cos((z+z0)*.91);
      const skip=rand()>density,angle=rand()*6.283,height=.56+.77*rand(),tone=rand();
      if(skip||!clear(x0+x,z0+z))continue;
      if(!mesh){
        geometry??=tuft();
        material??=breeze(uniforms);
        mesh=pool.pop()||new THREE.InstancedMesh(geometry,material,GRID*GRID);
        mesh.name='Grass clumps';
        mesh.position.set(x0,-.024,z0);
        mesh.count=0;
        // Three r128 culls instance batches using the base geometry bounds.
        mesh.frustumCulled=false;
        mesh.receiveShadow=true;
        group.add(mesh);
      }
      dummy.position.set(x,0,z);
      dummy.rotation.y=angle;
      dummy.scale.set(1.18,height,1.18);
      dummy.updateMatrix();
      mesh.setMatrixAt(mesh.count,dummy.matrix);
      if(tone<.055)tint.setRGB(2.35,1.05,.62);
      else tint.setScalar(.69+.62*tone);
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
