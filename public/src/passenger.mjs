// Comrade1280, Generic passenger car pack (CC BY 4.0). Node IDs refer to
// public/models/cars.glb. Keep gameplay IDs, network data and hitboxes unchanged.
const layout = [
  ['Hatchback',27,31,33,35,37], ['SUV',102,99,106,109,112],
  ['Pickup',65,63,69,71,73], ['Sedan',75,79,81,83,85], null,
  ['Minivan',41,39,45,47,49], ['Offroad',53,51,57,59,61],
  ['Wagon',115,119,121,123,125], ['Coupe',15,19,21,23,25],
  ['Compact',11,3,5,7,9], null, ['Sport',95,87,89,91,93]
];
export function passengerPack(palette, envMap) {
  const templates=new Map(), mounted=new WeakMap();
  let enabled=true;
  const glass=new THREE.MeshPhongMaterial({color:0x1b303e,envMap,reflectivity:.33,shininess:95});
  function surface(map,color=0xffffff,shine=.08) {
    return new THREE.MeshPhongMaterial({map,color,envMap,reflectivity:shine,shininess:65,specular:0x393939});
  }
  // Keep only small diffuse maps. Recover the detail in the baked paint
  // independently of its original hue so the existing paint buttons still work.
  function texture(source,size,paint=false) {
    if(!source)return null;
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=size;
    const ctx=canvas.getContext('2d');
    ctx.drawImage(source.image,0,0,size,size);
    if(paint){
      const pixels=ctx.getImageData(0,0,size,size),d=pixels.data;
      for(let i=0;i<d.length;i+=4){
        const value=Math.max(d[i],d[i+1],d[i+2]);
        d[i]=d[i+1]=d[i+2]=Math.min(255,Math.sqrt(value/255)*305);
      }
      ctx.putImageData(pixels,0,0);
    }
    const map=new THREE.CanvasTexture(canvas);
    map.flipY=false;
    map.wrapS=map.wrapT=THREE.RepeatWrapping;
    return map;
  }
  async function load(buffer,small){
    const gltf=await new Promise((resolve,reject)=>new THREE.GLTFLoader().parse(buffer,'',resolve,reject));
    gltf.scene.updateMatrixWorld(true);
    const nodes=[];
    gltf.scene.traverse(o=>{
      const ref=gltf.parser.associations.get(o);
      if(ref?.type==='nodes')nodes[ref.index]=o;
    });
    const result=new Map();
    for(const spec of layout){
      if(!spec)continue;
      const [name,id,...ids]=spec, body=nodes[id];
      // Cars are displayed in a circle. The coupe alone has a baked yaw.
      const dir=id===15?new THREE.Vector3(2.3,0,-.735):new THREE.Vector3(0,-1,0).transformDirection(body.matrixWorld);
      const rotation=new THREE.Matrix4().makeRotationY(-Math.atan2(dir.x,dir.z));
      const geometry=m=>m.geometry.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(rotation,m.matrixWorld));
      const shell=nodes[id+1], windows=nodes[id+2], optics=nodes[id+3];
      const hull=geometry(shell), glassGeo=geometry(windows), lamps=geometry(optics);
      hull.computeBoundingBox();
      const center=hull.boundingBox.getCenter(new THREE.Vector3());
      const size=hull.boundingBox.getSize(new THREE.Vector3());
      const wheels=ids.map(i=>{
        const root=nodes[i], parts=[];
        root.traverse(m=>{if(m.isMesh)parts.push({geo:geometry(m),mat:surface(texture(m.material.map,128),0xffffff,.015)})});
        const bounds=new THREE.Box3();
        for(const {geo} of parts){geo.computeBoundingBox();bounds.union(geo.boundingBox)}
        const pos=bounds.getCenter(new THREE.Vector3());
        for(const {geo} of parts)geo.translate(-pos.x,-pos.y,-pos.z);
        return {parts,pos,r:(bounds.max.y-bounds.min.y)/2};
      });
      const floor=Math.min(...wheels.map(w=>w.pos.y-w.r));
      for(const geo of [hull,glassGeo,lamps])geo.translate(-center.x,-floor,-center.z);
      for(const {pos} of wheels)pos.sub(new THREE.Vector3(center.x,floor,center.z));
      // Split the optics by axle so brakes and headlights operate independently.
      const idx=lamps.index.array,front=[],rear=[];
      for(let i=0;i<idx.length;i+=3){
        (lamps.attributes.position.getZ(idx[i])>0?front:rear).push(idx[i],idx[i+1],idx[i+2]);
      }
      lamps.setIndex(front.concat(rear));
      lamps.clearGroups();
      lamps.addGroup(0,front.length,0);
      lamps.addGroup(front.length,rear.length,1);
      const lens=texture(optics.material.map,256);
      const lights=[0,0xffedc8,0x610300,0xff1105].map(color=>{
        const m=surface(lens,0xffffff,.06);
        m.emissive.setHex(color);
        return m;
      });
      const paint=texture(shell.material.map,small?256:512,true);
      result.set(layout.indexOf(spec),{name,hull,glassGeo,lamps,lights,wheels,size,
        paints:palette.map(c=>surface(paint,c,.14))});
      await new Promise(resolve=>setTimeout(resolve,0));
    }
    gltf.scene.traverse(m=>{if(m.isMesh){
      m.geometry.dispose();
      for(const t of new Set(Object.values(m.material)))if(t?.isTexture)t.dispose();
      m.material.dispose();
    }});
    for(const [id,t] of result)templates.set(id,t);
  }
  function build(t,paint,L,W){
    const root=new THREE.Group(),body=new THREE.Group();
    root.name='Passenger · '+t.name;
    const scale=2*L/t.size.z;
    root.scale.set(2*W/t.size.x,scale,scale);
    const lamps=new THREE.Mesh(t.lamps,[t.lights[0],t.lights[2]]);
    const shell=new THREE.Mesh(t.hull,t.paints[paint]||t.paints[1]);
    shell.castShadow=shell.receiveShadow=true;
    body.add(shell,new THREE.Mesh(t.glassGeo,glass),lamps);
    root.add(body);
    const wheels=t.wheels.map(({parts,pos,r})=>{
      const pivot=new THREE.Group();
      pivot.position.copy(pos);
      for(const {geo,mat} of parts)pivot.add(new THREE.Mesh(geo,mat));
      root.add(pivot);
      return {pivot,r:r*scale,base:pos.y};
    });
    return {root,body,lamps,wheels,scale};
  }
  function update(host,type,paint,L,W,show,night,brake,travel,steer){
    const t=templates.get(type);
    let model=mounted.get(host);
    if(!enabled||!show||!t){
      if(model)model.root.visible=false;
      return false;
    }
    if(!model){
      model=build(t,paint,L,W);
      host.add(model.root);
      mounted.set(host,model);
    }
    const {root,body,lamps,wheels,scale}=model;
    root.visible=true;
    lamps.material[0]=t.lights[night?1:0];
    lamps.material[1]=t.lights[brake?3:night?2:0];
    const data=host.userData;
    if(data.chassis){
      body.rotation.copy(data.chassis.rotation);
      body.position.y=data.chassis.position.y/scale;
    }
    for(const {pivot,r,base} of wheels){
      const front=pivot.position.z>0;
      if(data.wheels){
        const w=data.wheels.find(w=>w.front===front&&w.pivot.position.x*pivot.position.x>0);
        pivot.position.y=base+(w.pivot.position.y-.402)/scale;
        pivot.rotation.set(w.spin.rotation.x*w.r/r,w.pivot.rotation.y,0,'YXZ');
      }else pivot.rotation.set(travel/r,front?steer:0,0,'YXZ');
    }
    return true;
  }
  function dress(host,show){
    const d=host.userData;
    if(!layout[d.model])return;
    const active=update(host,d.model,d.paintIndex,d.L,d.W,show,d.headlamp.color.r>.8,d.tail.color.g>.12);
    d.chassis.visible=!active;
    for(const w of d.wheels)w.pivot.visible=!active;
  }
  function detach(host){
    const model=mounted.get(host);
    if(model){host.remove(model.root);mounted.delete(host)}
  }
  return {load,update,dress,detach,setEnabled(value){enabled=value},
    label(id){return enabled&&templates.get(id)?.name}};
}
