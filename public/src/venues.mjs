// Fictional storefronts in clear roadside lots. Last pair is the street entrance.
export const venues=[
  ['Kutchery House',12000,1644.919,-3873.198,.016,1645.175,-3857.45],
  ['Lalpur Loft',8500,3088.702,-3549.319,1.425,3100.575,-3547.575],
  ['Morabadi Villa',14500,1930.64,-5271.342,-.397,1926,-5260.275],
  ['Harmu House',6000,-1349.96,-1423.718,1.521,-1337.975,-1423.125],
  ['Ratu Road Motors',0,-711.279,-4216.43,-.222,-713.925,-4204.725,[0,1,2,3,5,6,7,8,9]],
  ['Bariatu Bikes',0,4395.087,-5433.961,1.526,4407.075,-5433.425,[12,13,14,15]],
  ['Doranda Sport',0,2095.376,506.328,1.26,2106.8,510,[10,11]]
].map(([name,cost,cx,cz,h,x,z,models],id)=>({name,cost,cx,cz,h,x,z,models,id,kind:'shop',venue:true}));

export function venueContact(x,z,radius){
  for(const v of venues){
    const X=x-v.cx,Z=z-v.cz;
    if(Math.abs(X)>9||Math.abs(Z)>9)continue;
    const c=Math.cos(v.h),s=Math.sin(v.h);
    let u=X*c-Z*s,w=X*s+Z*c;
    const a=5.6+radius,b=3.9+radius;
    if(Math.abs(u)>=a||Math.abs(w)>=b)continue;
    if(a-Math.abs(u)<b-Math.abs(w))u=u<0?-a:a;
    else w=w<0?-b:b;
    return [v.cx+c*u+s*w,v.cz-s*u+c*w];
  }
}
export function buildVenue(v,scene,plaque,makeCar){
  const g=new THREE.Group(),shop=!!v.models;
  g.position.set(v.cx,0,v.cz);
  g.rotation.y=v.h;
  const accent=[0x176864,0xb35936,0x884839,0x244668,0x148678,0xed7627,0x9b254c][v.id];
  function box(w,h,d,color,x,y,z){
    const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),new THREE.MeshLambertMaterial({color}));
    mesh.position.set(x,y,z);g.add(mesh);
  }
  box(11.2,.24,7.8,0x82776e,0,.12,0);
  box(11,4,shop?1:7.5,0xf2e4cc,0,2,shop?-3.3:0);
  box(11.6,.27,8,accent,0,4.06,0);
  for(const k of [-1,1]){
    box(.36,4,7.8,accent,k*5.35,2,0);
    if(!shop){
      box(2.8,1.55,.12,0x223947,k*3,1.95,3.8);
      box(.1,1.55,.16,0xf3c685,k*3,1.95,3.8);
    }
  }
  if(shop){
    const bikes=v.id===5;
    box(10.7,3.7,.15,0x203543,0,1.95,-2.68);
    box(10.7,.14,.18,accent,0,1.87,-2.57);
    box(11.2,.15,1.65,0xb9b2a2,0,.085,4.7);
    for(const k of [-1,1]){
      box(.22,3.4,.22,0x162f3a,k*4.94,1.9,3.71);
      box(.12,2.85,.08,0xffddae,k*4.94,1.83,3.84);
    }
    for(const i of (bikes?[-1,0,1]:[-1,1])){
      const display=makeCar([1,0,2][i+1],v.models[i===1?v.models.length-1:i+1]);
      display.rotation.y=bikes ? .87:-i*.4;
      display.position.set(i*2.88,.24,bikes?1.9:.68);
      g.add(display);
    }
    for(const i of [-3,0,3])box(2.6,.07,.4,0xffeeac,i,3.86,0);
  }else{
    box(1.45,2.4,.14,0x623f2e,0,1.44,3.8);
    box(8,1.3,6,accent,.6,4.8,-.5);
  }
  const sign=plaque(v.name.toUpperCase(),8.8,1.04,shop?'#142634':'#16443e');
  sign.position.set(0,3.59,4.05);g.add(sign);
  scene.add(g);
  return g;
}
