// Ranchi game patch: realistic human character + fixes car left/right steering.
// Run from the ranchi-world folder:   node patch-game.js
const fs = require('fs');
const path = require('path');
const FILE = path.join(__dirname, 'public', 'index.html');
if (!fs.existsSync(FILE)) { console.log('public\\index.html nahi mila. Is file ko ranchi-world folder mein rakh ke chala.'); process.exit(1); }
let s = fs.readFileSync(FILE, 'utf8');
if (s.includes('function humanGeo')) { console.log('Ye patch pehle hi lag chuka hai.'); process.exit(0); }
fs.writeFileSync(FILE + '.bak', s);

const HUMAN = `var MATC={},HG=null;
function lam(c){return MATC[c]||(MATC[c]=new THREE.MeshLambertMaterial({color:c}));}
function humanGeo(){
  if(HG)return HG;
  HG={
    chest:new THREE.CylinderGeometry(0.2,0.165,0.56,14),pelvis:new THREE.CylinderGeometry(0.165,0.18,0.2,14),
    neck:new THREE.CylinderGeometry(0.052,0.058,0.12,10),head:new THREE.SphereGeometry(0.11,16,12),
    hair:new THREE.SphereGeometry(0.118,16,10,0,PI*2,0,PI*0.62),eye:new THREE.SphereGeometry(0.014,6,5),
    shoulder:new THREE.SphereGeometry(0.058,10,8),uarm:new THREE.CylinderGeometry(0.046,0.04,0.29,9),
    farm:new THREE.CylinderGeometry(0.038,0.032,0.27,9),hand:new THREE.SphereGeometry(0.04,8,6),
    thigh:new THREE.CylinderGeometry(0.078,0.062,0.44,10),shin:new THREE.CylinderGeometry(0.058,0.044,0.42,10),
    knee:new THREE.SphereGeometry(0.06,8,6),shoe:new THREE.BoxGeometry(0.1,0.07,0.26)
  };
  return HG;
}
function hm(geo,c,x,y,z,parent){var m=new THREE.Mesh(geo,lam(c));m.position.set(x,y,z);parent.add(m);return m;}
function makeHuman(shirt,skin,pants){
  var G=humanGeo(),g=new THREE.Group(),body=new THREE.Group();g.add(body);
  pants=pants||[0x27304a,0x2d2d33,0x4a3b2a,0x35404f][shirt%4];
  var hairC=[0x15110e,0x2a1b12,0x1a1a1a][shirt%3],shoeC=0x1b1b1f;
  hm(G.pelvis,pants,0,0.93,0,body).scale.z=0.72;
  var torso=new THREE.Group();torso.position.set(0,0.92,0);body.add(torso);
  hm(G.chest,shirt,0,0.28,0,torso).scale.z=0.62;
  hm(G.neck,skin,0,0.62,0,torso);
  var head=new THREE.Group();head.position.set(0,0.7,0);torso.add(head);
  hm(G.head,skin,0,0,0,head).scale.y=1.15;
  var hair=hm(G.hair,hairC,0,0.005,-0.012,head);hair.scale.y=1.15;hair.rotation.x=-0.4;
  hm(G.eye,0x14110f,-0.04,0.02,0.098,head);hm(G.eye,0x14110f,0.04,0.02,0.098,head);
  var legs=[],knees=[],arms=[],elbows=[];
  [-1,1].forEach(function(sd){
    var sh=new THREE.Group();sh.position.set(sd*0.26,0.52,0);torso.add(sh);
    hm(G.shoulder,shirt,0,0,0,sh);hm(G.uarm,shirt,0,-0.145,0,sh);
    var el=new THREE.Group();el.position.set(0,-0.29,0);sh.add(el);
    hm(G.farm,skin,0,-0.135,0,el);hm(G.hand,skin,0,-0.29,0,el);
    arms.push(sh);elbows.push(el);
    var hip=new THREE.Group();hip.position.set(sd*0.1,0.92,0);body.add(hip);
    hm(G.thigh,pants,0,-0.22,0,hip);
    var kn=new THREE.Group();kn.position.set(0,-0.44,0);hip.add(kn);
    hm(G.knee,pants,0,0,0,kn);hm(G.shin,pants,0,-0.21,0,kn);hm(G.shoe,shoeC,0,-0.45,0.05,kn);
    legs.push(hip);knees.push(kn);
  });
  g.userData={legs:legs,knees:knees,arms:arms,elbows:elbows,torso:torso,body:body,phase:0};
  return g;
}
function swing(g,amt,dt,sp){
  var u=g.userData,run=sp>12?1.3:1,ph;u.phase+=dt*sp;ph=u.phase;
  for(var i=0;i<2;i++){
    var p=ph+i*PI,s=Math.sin(p);
    u.legs[i].rotation.x=s*0.62*amt*run;
    u.knees[i].rotation.x=(Math.max(0,-Math.cos(p))*0.95*run+0.05)*amt;
    u.arms[i].rotation.x=-s*0.55*amt*run;
    u.elbows[i].rotation.x=-(0.1+0.45*amt*run*(0.5+0.5*s));
  }
  u.torso.rotation.y=-Math.sin(ph)*0.14*amt;
  u.torso.rotation.x=amt*(run>1?0.16:0.04);
  u.body.position.y=0.03*amt*(Math.abs(Math.cos(ph))-1);
}
`;

let n = 0;
function rep(find, to, all) {
  if (!s.includes(find)) { console.log('NAHI MILA: ' + find.slice(0, 60)); return; }
  s = all ? s.split(find).join(to) : s.replace(find, () => to); n++; console.log('OK: ' + find.slice(0, 60));
}
const a = s.indexOf('function makeHuman('), b = s.indexOf('var CARCOL=');
if (a < 0 || b < a) console.log('NAHI MILA: makeHuman block');
else { s = s.slice(0, a) + HUMAN + s.slice(b); n++; console.log('OK: new human character'); }
rep('c.h+=(c.v/2.8)*Math.tan(c.steer)*dt;', 'c.h-=(c.v/2.8)*Math.tan(c.steer)*dt;');   // car steering fix
rep('camera.lookAt(tx,1.8,tz);', "camera.lookAt(tx,mode==='foot'?1.35:1.8,tz);");
rep('glow.position.set(0,5,0)', 'glow.position.set(0,3.5,0)');
rep('position.set(0,6,0)', 'position.set(0,4.2,0)', true);
fs.writeFileSync(FILE, s);
console.log('\nHo gaya (' + n + ' badlav). Purani file public\\index.html.bak mein safe hai.');
