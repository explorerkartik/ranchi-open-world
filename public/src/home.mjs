// Built in the indoor scene, using the same material cache as the mall.
export function furnishHome(id, box) {
  const wall=[0x24675e,0x9b4935,0x485971,0x70445c][id];
  const oak=0x87583b, linen=0xfaf1de, dark=0x252f38;
  const solids=[];
  function furniture(w,h,d,c,x,z) {
    box(w,h,d,c,x,h/2,z);
    solids.push([x,z,w/2+.34,d/2+.34]);
  }
  for(let i=0;i<22;i++) box(16,.12,.997,i%2?0xbe9068:0xc69a74,0,-.06,i-10.5);
  for(const s of [-1,1]){
    box(.2,7,22,linen,8*s,3.5,0);
    box(16,7,.2,s<0?wall:linen,0,3.5,11*s);
    box(.08,2.6,5,dark,7.86*s,2.7,0);
    for(const z of [-1.2,1.2]) box(.09,2.36,2.24,0xa4cadd,7.8*s,2.7,z);
  }
  box(2.3,3.4,.12,oak,0,1.7,10.83);
  box(.15,.15,.2,0xe0aa53,.84,1.62,10.7);
  // Enclose the room above the indoor camera and keep the doorway clear.
  box(16,.16,22,linen,0,7.08,0);
  for(const z of [-6,5])box(1.8,.08,.62,0xffe4af,0,6.94,z);
  // Dining nook beside the kitchen, outside the main walking path.
  furniture(2.2,1.04,1.4,oak,-4,7);
  for(const s of [-1,1]){
    furniture(.86,.58,.84,wall,-4,7+s*1.3);
    box(.86,.72,.14,wall,-4,.92,7+s*1.64);
    box(.52,.04,.52,linen,-4+s*.55,1.06,7);
  }
  // Sleeping area, wardrobe, two reading lamps
  const x=id%2?4:-4;
  furniture(4.2,.66,4.7,oak,x,-8);
  box(4.14,.32,4.6,linen,x,.82,-8);
  box(4.18,.12,2.9,wall,x,1,-7.1);
  for(const s of [-1,1]){
    box(1.7,.24,.94,linen,x+s,1.1,-9.48);
    box(.56,.5,.42,0xffdc91,x+s*2.62,2,-10.6);
  }
  furniture(4,3.5,1.4,oak,-x,-10);
  for(const s of [-1,1]) box(.07,.6,.12,linen,-x+s*.15,1.7,-9.25);
  // Lounge and media console
  box(8,.03,6,0xd5b796,0,.02,0);
  furniture(5,.64,1.65,wall,0,2);
  box(5,.98,.3,wall,0,1,2.7);
  for(const s of [-1,1])box(2.25,.25,1.24,linen,s*1.16,.69,1.87);
  furniture(2.8,.55,1.15,oak,0,-.25);
  furniture(4,.7,.75,oak,0,-3.6);
  box(3.4,1.95,.14,dark,0,1.69,-3.6);
  box(3.2,1.75,.03,0x486c83,0,1.69,-3.51);
  furniture(1.5,1,5,oak,6.6,7.6);
  box(1.6,.1,5.1,linen,6.6,1.05,7.6);
  for(const z of [6,7])box(.8,.05,.8,dark,6.6,1.12,z);
  return (u,v)=>solids.some(([a,b,w,d])=>Math.abs(u-a)<w&&Math.abs(v-b)<d);
}
