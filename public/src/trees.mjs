// Three EZ-Tree crowns, shared across the whole map. The existing trunk
// locations and collision data remain authoritative at both detail levels.
export function createTrees(scene, read){
  const sites=new Map(),models=[], active=new Set();
  const dummy=new THREE.Object3D(),hidden=new THREE.Matrix4().makeTranslation(0,-4000,0);
  let dirty=true,lastX=Infinity,lastZ=Infinity,lastLite;
  const ready=Promise.all([1,2,3].map(async id=>{
    const bytes=await read('models/tree'+id+'.glb');
    const gltf=await new Promise((ok,fail)=>new THREE.GLTFLoader().parse(bytes,'',ok,fail));
    const bounds=new THREE.Box3().setFromObject(gltf.scene);
    const height=bounds.max.y-bounds.min.y, parts=[];
    gltf.scene.traverse(m=>{
      if(!m.isMesh)return;
      const leaf=m.material.name==='leaves';
      const mat=new THREE.MeshLambertMaterial({
        map:m.material.map,side:leaf?THREE.DoubleSide:THREE.FrontSide,
        color:leaf?[0xc5eb9e,0xe1f7ae,0xb1dc97][id-1]:0xb59b7f,
        alphaTest:leaf?.42:0
      });
      const geo=m.geometry.applyMatrix4(m.matrixWorld);
      geo.translate(0,-bounds.min.y,0).scale(1/height,1/height,1/height);
      const batch=new THREE.InstancedMesh(geo,mat,24);
      batch.frustumCulled=false;
      batch.name='Tree '+id+(leaf?' leaves':' bark');
      batch.count=0;
      batch.receiveShadow=true;
      batch.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      parts.push(batch);
      m.material.dispose();
    });
    if(parts.length!==2||!(height>0))throw Error('Invalid tree '+id);
    scene.add(...parts);
    models[id-1]=parts;
    dirty=true;
  }).map(p=>p.catch(e=>console.warn('Simple tree fallback',e))));

  function register(owner,list){
    if(!list.length)return;
    for(const t of list){
      const hash=Math.abs(Math.imul(Math.round(t.x*10),73856093)^Math.imul(Math.round(t.z*10),19349663));
      t.id=hash%3;
      dummy.position.set(t.x,t.y-.04,t.z);
      dummy.rotation.y=(hash%628)*.01;
      dummy.scale.set(t.w,t.h,t.w);
      dummy.updateMatrix();
      t.matrix=dummy.matrix.clone();
    }
    sites.set(owner,list);
    dirty=true;
  }
  function remove(owner){
    const list=sites.get(owner);
    if(!list)return;
    for(const t of list)active.delete(t);
    sites.delete(owner);
    dirty=true;
  }
  // Road and building meshes also contain the old low-detail trees.
  // Only touch their vertex spans when changing detail, never the whole road.
  function spans(owner,list){
    for(const t of list){
      const pos=owner.geometry.attributes.position;
      const original=pos.array.slice(t.start,t.end);
      t.switchDetail=on=>{
        if(on)pos.array.fill(0,t.start,t.end);
        else pos.array.set(original,t.start);
        pos.needsUpdate=true;
      };
    }
    register(owner,list);
  }
  function instances(owner,list){
    for(const t of list){
      for(const ref of t.refs){
        ref.original=new THREE.Matrix4();
        ref.mesh.getMatrixAt(ref.index,ref.original);
      }
      t.switchDetail=on=>{
        for(const r of t.refs){
          r.mesh.setMatrixAt(r.index,on?hidden:r.original);
          r.mesh.instanceMatrix.needsUpdate=true;
        }
      };
    }
    register(owner,list);
  }
  function update(x,z,lite){
    if(!dirty&&lastLite===lite&&(x-lastX)**2+(z-lastZ)**2<1)return;
    dirty=false;lastLite=lite;lastX=x;lastZ=z;
    const candidates=[],radius=lite?27:55;
    for(const list of sites.values())for(const t of list){
      if(!models[t.id])continue;
      const d=(t.x-x)**2+(t.z-z)**2;
      if(d>(radius+(active.has(t)?4:0))**2)continue;
      t.score=d*(active.has(t)?.84:1);
      candidates.push(t);
    }
    candidates.sort((a,b)=>a.score-b.score);
    const next=new Set(candidates.slice(0,lite?6:24));
    for(const t of active)if(!next.has(t))t.switchDetail(false);
    for(const parts of models)if(parts)for(const m of parts){
      m.count=0;m.castShadow=!lite;
    }
    for(const t of next){
      if(!active.has(t))t.switchDetail(true);
      for(const m of models[t.id])m.setMatrixAt(m.count++,t.matrix);
    }
    for(const parts of models)if(parts)for(const m of parts){
      m.visible=m.count>0;
      if(m.visible)m.instanceMatrix.needsUpdate=true;
    }
    active.clear();
    for(const t of next)active.add(t);
  }
  return {ready,spans,instances,remove,update};
}
