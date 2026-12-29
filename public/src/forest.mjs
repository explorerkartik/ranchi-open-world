// Fictional excursion in a gap between surveyed roads. Units are metres.
export const trail={name:'Sal Forest Trail',kind:'road',trail:true,x:-6000,z:-4500,nx:0,nz:1};
export const bend=s=>6*Math.sin(s/32)-3*Math.sin(s/16);
export function nearTrail(x,z,pad=0){
  return Math.abs(x-trail.x)<45+pad && z<trail.z+22+pad && z>trail.z-418-pad;
}
const trunks=new Map();
export function treeContact(x,z,r){
  if(!nearTrail(x,z))return;
  const s=trail.z-z;
  for(let k=Math.floor(s)-2;k<=s+2;k++)for(const [a,b,w] of trunks.get(k)||[]){
    const d=Math.hypot(x-a,z-b);
    if(d<r+w)return [a+(d?(x-a)/d:1)*(r+w+.002),b+(d?(z-b)/d:0)*(r+w+.002)];
  }
}
function canvas(n,draw){
  const c=document.createElement('canvas');
  c.width=c.height=n;
  draw(c.getContext('2d'),n);
  return new THREE.CanvasTexture(c);
}
function soil(rand){
  const bump=canvas(512,(ctx,n)=>{
    for(let i=8;i<=n;i*=2){
      const t=document.createElement('canvas');
      t.width=t.height=i;
      const g=t.getContext('2d');
      for(let j=0;j<i*i;j++){
        const v=rand()*255;
        g.fillStyle='rgb('+v+','+v+','+v+')';
        g.fillRect(j%i,j/i|0,1,1);
      }
      ctx.globalAlpha=i===8?1:.37;
      ctx.drawImage(t,0,0,n,n);
    }
  });
  const map=canvas(512,(ctx,n)=>{
    ctx.drawImage(bump.image,0,0);
    const im=ctx.getImageData(0,0,n,n),p=im.data;
    for(let i=0;i<p.length;i+=4){
      const v=p[i]/255,d=Math.abs(i/4%n/n-.5)*12+.4*(v-.5);
      const moss=Math.min(1,Math.max(0,(d-1.32)*1.36,(.52-d)*1.15));
      const shade=(.35+1.26*v)*(1-.36*Math.exp(-22*(d-.86)**2));
      p[i]=(144-76*moss)*shade;p[i+1]=(105-21*moss)*shade;p[i+2]=(76-40*moss)*shade;
    }
    ctx.putImageData(im,0,0);
  });
  for(const m of [map,bump]){m.wrapT=THREE.RepeatWrapping;m.anisotropy=4}
  return new THREE.MeshStandardMaterial({map,bumpMap:bump,bumpScale:.018,roughnessMap:bump,roughness:.95});
}
function leaves(rand){
  return canvas(256,(c,n)=>{
    c.translate(128,254);
    for(let i=0;i<17;i++){
      c.save();c.rotate((rand()-.5)*1.8);
      const l=100+rand()*130;
      c.strokeStyle='#736636';c.lineWidth=2;c.beginPath();c.moveTo(0,0);c.lineTo(0,-l);c.stroke();
      for(let j=0;j<15;j++){
        c.save();c.translate(0,-l*(.14+j*.057));c.rotate((j%2?1:-1)*(.46+rand()));
        c.fillStyle='hsl('+(69+rand()*33)+',50%,'+(19+rand()*33)+ '%)';
        c.beginPath();c.ellipse(0,-14,5+rand()*5,13+rand()*10,0,0,7);c.fill();c.restore();
      }
      c.restore();
    }
  });
}
function strip(a,b,material){
  const pos=[],uv=[],idx=[];
  for(let s=-22;s<=418;s++){
    for(const x of [a,b]){
      pos.push(bend(s)+x,0,-s);uv.push(x===a?0:1,s/12);
    }
    const j=pos.length/3-2;
    if(j)idx.push(j-2,j-1,j,j,j-1,j+1);
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();
  const o=new THREE.Mesh(g,material);o.receiveShadow=true;
  return o;
}
export function growForest(scene){
  let seed=321;
  const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  const root=new THREE.Group(),floor=new THREE.Group(),dummy=new THREE.Object3D();
  root.position.set(trail.x,0,trail.z);scene.add(root);root.add(floor);
  const dirt=strip(-6,6,soil(rand));
  const moss=new THREE.MeshLambertMaterial({color:0x43552a});
  floor.add(dirt,strip(-36,-6,moss),strip(6,36,moss));
  const foliage=new THREE.MeshLambertMaterial({map:leaves(rand),alphaTest:.46,side:THREE.DoubleSide});
  const treeSeed=seed;
  const ridges=canvas(256,(c,n)=>{
    c.fillStyle='#897562';c.fillRect(0,0,n,n);
    for(let i=0;i<2500;i++){
      const x=rand()*n,y=rand()*n;
      c.strokeStyle=rand()<.56?'#2319116a':'#b8ac9245';
      c.lineWidth=rand()*4+.3;
      c.beginPath();c.moveTo(x,y);c.lineTo(x+rand()*6-3,y+rand()*39);c.stroke();
    }
  });
  seed=treeSeed;
  ridges.wrapT=THREE.RepeatWrapping;ridges.repeat.y=4;
  const bark=new THREE.MeshLambertMaterial({color:0xbdb3a6,map:ridges});
  const stone=new THREE.MeshLambertMaterial({color:0x666450});
  const wood=new THREE.CylinderGeometry(.65,1,1,9);
  const card=new THREE.PlaneGeometry(1,1).translate(0,.5,0);
  const rock=new THREE.DodecahedronGeometry(1,0),post=new THREE.BoxGeometry(1,1,1);
  const bulb=new THREE.BoxGeometry(.17,.26,.17);
  const light=new THREE.MeshBasicMaterial({color:new THREE.Color(3,1.85,.62)});
  const chunks=[],ponds=[];
  for(let start=-20;start<420;start+=40){
    const group=new THREE.Group(),batches=new Map();
    chunks.push({group,mid:start+20});root.add(group);
    function add(geo,mat,x,y,z,w,h,d,az=0,lean=0){
      dummy.position.set(x,y,z);dummy.scale.set(w,h,d);
      dummy.rotation.set(0,az,lean,'YXZ');dummy.updateMatrix();
      if(!batches.has(geo))batches.set(geo,{mat,items:[]});
      batches.get(geo).items.push([dummy.matrix.clone(),.63+rand()*.56]);
    }
    function solid(x,s,w){
      const k=Math.floor(s);
      if(!trunks.has(k))trunks.set(k,[]);
      trunks.get(k).push([trail.x+x,trail.z-s,w]);
    }
    for(const sign of [-1,1]){
      for(let i=0;i<46;i++){
        const s=start+rand()*40,x=bend(s)+sign*(3.4+rand()*27),r=.17+rand()*.42,h=7+rand()*10;
        solid(x,s,r);add(wood,bark,x,h/2,-s,r,h,r,rand()*6);
        add(wood,bark,x,.63,-s,r*1.5,1.3,r*1.5);
        for(let j=0;j<4;j++){
          const a=j*1.57+rand(),y=h*(.55+rand()*.37);
          add(wood,bark,x+Math.cos(a)*1.35,y,-s-Math.sin(a)*1.35,.13,3.9,.13,a,-.86);
          add(card,foliage,x+Math.cos(a)*2,y-.9,-s-Math.sin(a)*2,8,5.8,1,a,rand()*2-1);
        }
      }
      for(let i=0;i<220;i++){
        const s=start+rand()*40,dist=2+rand()**2*13,x=bend(s)+sign*dist;
        const h=(.25+rand())*Math.min(2.2,(dist-1.65)*.77);
        for(let j=0;j<2;j++)add(card,foliage,x,0,-s,h*1.4,h,1,j*1.57+rand(),rand()-.5);
        if(i<35)add(rock,stone,x,0,-s,h*.52,h*.34,h*.43,rand()*6);
      }
    }
    for(let i=0;i<52;i++){
      const s=start+rand()*40;
      add(card,foliage,bend(s)+rand()*.46-.23,0,-s,.36,.09+rand()*.13,1,rand()*3);
    }
    for(let i=0;i<3;i++){
      const s=start+9+i*13,sign=i===1?-1:1;
      ponds.push([bend(s)+sign*.8,-s,.48+rand()*.69,1.1+rand()*1.55]);
    }
    const s=start+32,x=bend(s)-2.85;
    solid(x,s,.09);
    add(post,bark,x,.86,-s,.1,1.72,.1);
    add(post,bark,x+.19,1.69,-s,.56,.075,.09);
    add(post,bark,x+.35,1.52,-s,.035,.36,.035);
    add(post,bark,x+.35,1.405,-s,.25,.06,.25);
    add(post,bark,x+.35,1.1,-s,.24,.06,.24);
    add(bulb,light,x+.35,1.25,-s,1,1,1);
    for(const [geo,{mat,items}] of batches){
      const m=new THREE.InstancedMesh(geo,mat,items.length);
      items.forEach(([matrix,v],i)=>{m.setMatrixAt(i,matrix);m.setColorAt(i,new THREE.Color(v,v,v))});
      m.castShadow=mat===bark||mat===foliage;
      group.add(m);
    }
  }
  return {root,floor,ponds,update(z,lite,rain){
    dirt.material.roughness=rain?.84:1;
    for(const {group,mid} of chunks)group.visible=Math.abs(trail.z-z-mid)<(lite?69:111);
  }};
}
