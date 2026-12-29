// Shared art, one instance batch per material in each streamed road cell.
let cube,solid,board,sign,wire,lens;
export function lampLevel(daylight){
  if(lens)lens.color.setScalar(.69+Math.max(0,.8-daylight)*2.8);
}
function assets(canvasTex){
  if(cube)return;
  cube=new THREE.BoxGeometry(1,1,1);
  solid=new THREE.MeshLambertMaterial();
  lens=new THREE.MeshBasicMaterial();
  board=new THREE.PlaneGeometry(1,1);
  sign=new THREE.MeshBasicMaterial({map:canvasTex(512,128,c=>{
    c.fillStyle='#84331e';c.fillRect(0,0,512,128);
    c.strokeStyle='#f8c375';c.lineWidth=6;c.strokeRect(6,6,500,116);
    c.textAlign='center';c.fillStyle='#fff4cf';
    c.font='bold 60px sans-serif';c.fillText('चाय  •  CHAI',256,82,465);
  })});
  wire=new THREE.LineBasicMaterial({color:0x242129});
}

// The radius encloses the roof and all projecting parts, not just the base.
export function clearSite(x,z,r,nearby,distanceTo,squares){
  return !nearby(x,z).some(s=>distanceTo(s,x,z)<=s.width/2+r+.28) &&
    !squares.some(q=>Math.hypot(x-q.x,z-q.z)<q.radius+r+7);
}
export function streetscape(canvasTex,lite,safe){
  assets(canvasTex);
  const blocks=[],signs=[],lamps=[],lines=[],occupied=[],o=new THREE.Object3D();
  function segment(s,len,dx,dz,seed){
    if(len<15||s.serviceSide||s.ring||s.circle||s.round||s.y1!=null||s.way===18704)return;
    const side=seed%2?1:-1,yaw=Math.atan2(-dz,dx);
    const pt=(t,w)=>[s.x1+t*dx-w*dz,s.z1+t*dz+w*dx];
    const spot=(t,offset,r)=>{
      const [x,z]=pt(t,offset);
      if(!safe(x,z,r)||occupied.some(p=>Math.hypot(p.x-x,p.z-z)<r+p.r+.38))return false;
      occupied.push({x,z,r});
      return true;
    };
    function box(t,y,w,a,b,c,color){
      const [x,z]=pt(t,w);
      blocks.push([x,y,z,a,b,c,yaw,color]);
    }
    const edge=s.width/2;
    const w=side*(edge+3.24);
    if(len>23&&(!lite||seed%3===0)){
      const start=4,end=len-4;
      // Reject the entire span at intersecting streets, even if both poles fit.
      let clear=true;
      for(let t=start;t<=end;t+=2){
        const [x,z]=pt(t,w);
        if(!safe(x,z,1.65)){clear=false;break}
      }
      if(clear&&spot(start,w,.86)&&spot(end,w,.86)){
        for(const t of [start,end]){
          box(t,3.75,w,.19,7.5,.19,0x787366);
          box(t,7.22,w,.13,.11,1.48,0x34393b);
          if(!lite)for(const k of [-.58,0,.58])box(t,7.36,w+k,.1,.23,.1,0xafbba8);
        }
        for(const k of lite?[0]:[-.58,0,.58]){
          for(let j=0;j<8;j++)for(const f of [j/8,(j+1)/8]){
            const [x,z]=pt(start+f*(end-start),w+k);
            lines.push(x,7.46-2.46*f*(1-f),z);
          }
        }
      }
    }
    const a=len*.42,b=-side*(edge+2.86);
    if((!lite||seed%2===0)&&spot(a,b,.47)){
      box(a,.46,b,.51,.9,.51,seed%3?0x237461:0x255b87);
      box(a,.94,b,.58,.12,.58,0x192f33);
      box(a,.69,b,.521,.083,.521,0xe9e8c9);
    }
    const t=len*.61,u=side*(edge+4.14);
    if(seed%(lite?7:3)||!spot(t,u,1.91))return;
    box(t,.48,u,2.64,.96,1.42,0x21564e);
    box(t,1,u,2.8,.11,1.58,0xe7bf85);
    for(const x of [-1.24,1.24])for(const v of [-.63,.63])box(t+x,1.68,u+v,.075,1.42,.075,0x382b21);
    box(t,2.48,u,3.06,.12,1.95,0xa34426);
    box(t,2.15,u-side*.89,2.84,.58,.075,0x84331e);
    const [x,z]=pt(t,u-side*.934);
    signs.push([x,2.15,z,2.82,.56,1,yaw+(side>0?Math.PI:0),0xffffff]);
    if(!lite)for(let j=0;j<6;j++){
      box(t-.92+j*.2,1.17,u-side*.33,.135,.23,.14,j%2?0xd6984d:0xf3ead4);
      box(t-.92+j*.2,1.3,u-side*.33,.14,.04,.15,0x883128);
    }
  }
  function lamp(x,z){
    lamps.push([x,7.139,z,.38,.054,.38,0,0xffe9ad]);
  }
  function attach(parent){
    for(const [items,geo,mat] of [[blocks,cube,solid],[signs,board,sign],[lamps,cube,lens]]){
      if(!items.length)continue;
      const m=new THREE.InstancedMesh(geo,mat,items.length);
      items.forEach(([x,y,z,w,h,d,a,c],i)=>{
        o.position.set(x,y,z);o.scale.set(w,h,d);o.rotation.y=a;o.updateMatrix();
        m.setMatrixAt(i,o.matrix);m.setColorAt(i,new THREE.Color(c));
      });
      m.name='Street furniture';m.frustumCulled=false;
      parent.add(m);
    }
    if(lines.length){
      const geo=new THREE.BufferGeometry();
      geo.setAttribute('position',new THREE.Float32BufferAttribute(lines,3));
      const cables=new THREE.LineSegments(geo,wire);
      cables.name='Utility wires';parent.add(cables);
    }
    parent.userData.furniture=occupied;
  }
  return {segment,lamp,attach};
}

// Circular buffer of short rear tyre ribbons. No object allocation per mark.
export function skidPool(scene,capacity){
  const mesh=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),
    new THREE.MeshBasicMaterial({color:0x14151a,transparent:true,opacity:.58,depthWrite:false}),capacity);
  mesh.count=0;mesh.frustumCulled=false;mesh.name='Skid marks';scene.add(mesh);
  const o=new THREE.Object3D();
  let index=0,prev=null;
  return (c,active,height)=>{
    if(!active){prev=null;return}
    const {two,L,W}=c.mesh.userData;
    const s=Math.sin(c.h),k=Math.cos(c.h);
    const x=c.x-s*L*.65,z=c.z-k*L*.65;
    if(!prev){prev={x,z,s,k,height};return}
    const travel=Math.hypot(x-prev.x,z-prev.z);
    if(travel<.13)return;
    if(travel<4&&Math.abs(height-prev.height)<.65){
      const width=two?0:W-.08;
      for(let sign=two?0:-1;sign<=1;sign+=2){
        const a=prev.x+sign*prev.k*width,b=prev.z-sign*prev.s*width;
        const X=x+sign*k*width,Z=z-sign*s*width;
        const d=Math.hypot(X-a,Z-b);
        o.position.set((a+X)/2,(height+prev.height)/2+.009,(b+Z)/2);
        o.rotation.set(-Math.atan2(height-prev.height,d),Math.atan2(X-a,Z-b),0,'YXZ');
        o.scale.set(two ? .1 : .19,.004,Math.hypot(d,height-prev.height)+.024);
        o.updateMatrix();mesh.setMatrixAt(index,o.matrix);
        index=(index+1)%capacity;mesh.count=Math.min(capacity,mesh.count+1);
      }
      mesh.instanceMatrix.needsUpdate=true;
    }
    Object.assign(prev,{x,z,s,k,height});
  };
}
