// Tuned game parameters: mass (kg), drive force (N), braking deceleration,
// speed limit (m/s), wheelbase (m), dry grip. No manufacturer specs implied.
export const handling = [
  [965, 3950, 8.8, 40, 2.45, 0.92],
  [1370, 5390, 8.6, 43, 2.61, 0.87],
  [2150, 7120, 7.8, 44, 2.75, 0.8],
  [1190, 5170, 9, 47, 2.6, 0.95],
  null,
  [1690, 6680, 8.4, 43, 2.73, 0.85],
  [1780, 6430, 7.6, 37, 2.46, 0.78],
  [1410, 6010, 8.7, 46, 2.61, 0.88],
  [1270, 6110, 9.1, 50, 2.65, 0.94],
  [970, 3810, 8.6, 40, 2.52, 0.89],
  [2320, 9750, 8.1, 50, 3.02, 0.83],
  [1540, 13200, 11.1, 69, 2.46, 1.14],
  [183, 595, 6.1, 22, 1.26, 0.7],
  [180, 810, 6.7, 25, 1.29, 0.77],
  [257, 1270, 7.6, 34, 1.37, 0.81],
  [224, 1260, 7.9, 38, 1.36, 0.83]
];

// Local +z is forward and +x points left. Keep sideways velocity independent
// of the visual heading so a slide can persist while the driver countersteers.
const clamp = (n, lo, hi) => Math.max(lo, Math.min(n, hi));
const follow = (x, target, rate, dt) => x + (target-x) * -Math.expm1(-rate*dt);

const hatch = {kind:'hatchback', response:8, lock:.62, roll:.068, spring:166, slide:1.55};
const suv = {kind:'SUV', response:6, lock:.58, roll:.105, spring:122, slide:1.37};
const sedan = {kind:'sedan', response:7, lock:.58, roll:.058, spring:179, slide:1.54};
const sport = {kind:'sports', response:10, lock:.54, roll:.037, spring:245, slide:1.78};
const bike = {kind:'bike', response:12, lock:.50, roll:0, spring:190, slide:1.12};
const types=[hatch,suv,suv,sedan,null,suv,suv,suv,sedan,hatch,suv,sport,bike,bike,bike,bike];
export const profile = model => types[model] || suv;

export function resetMotion(c){
  c.side=c.yawRate=c.brakePressure=c.slide=c.lateralG=c.lean=c.pedal=c.steer=0;
}
export function integrate(c,dt,thr,turn,brake,onRoad,handbrake=false,wet=false){
  const model=c.mesh.userData.model;
  const tune=profile(model),two=tune===bike;
  const [mass,force,stop,top,base,mu]=handling[model]||handling[1];
  const road=onRoad||c.level>.2;
  const grip=mu*(road?1:.62)*(wet?(road ? .82 : .76):1);
  const traction=9.81*grip;
  c.offRoad=!road;
  thr=clamp(thr,-1,1);
  turn=clamp(turn,-1,1);
  // Bound each tyre step at 1/90 s even when a mobile frame takes 50 ms.
  const steps=Math.max(1,Math.ceil(dt*90)),t=dt/steps;
  for(let i=0;i<steps;i++){
    const speed=Math.abs(c.v),dir=Math.sign(c.v);
    const braking=brake||thr*dir<0;
    const demand=braking || (handbrake && speed<.5) ? 0 : thr;
    if(!demand||demand*c.pedal<0)c.pedal=0;
    c.pedal=follow(c.pedal||0,demand,two?11:8,t);
    c.brakePressure=braking?follow(c.brakePressure||0,1,15,t):0;
    c.slide=follow(c.slide||0,handbrake?1:0,handbrake?12:5,t);
    const slip=c.slide*clamp((speed-2)/6,0,1);
    const limit=demand<0?(two?2.4:8):top;
    const drive=force*c.pedal/mass*clamp(1-(speed/limit)**2,0,1);
    // Brake force and tyre adhesion both limit deceleration.
    const brakeForce=stop*mass*Math.pow((two?225:1350)/mass,.15);
    const stopping=Math.min(traction*1.04,c.brakePressure*brakeForce/mass);
    const drag=(road?0:.78)+.00045*speed*speed+(!demand&&!braking?(two?1.5:1.02):.14);
    const loss=drag+Math.max(stopping,c.slide*traction*.44);
    const thrust=clamp(drive,-traction,traction)*(1-.68*c.slide);
    c.v=dir*Math.max(0,speed-loss*t)+thrust*t;
    if(Math.abs(c.v)<.03&&!demand)c.v=0;

    const lock=tune.lock/(1+.0031*speed*speed);
    c.steer=follow(c.steer||0,turn*lock,tune.response,t);
    const yawCap=traction/Math.max(1,speed)*(1+slip*(tune.slide-1));
    const desired=c.v/base*Math.tan(c.steer)*(1+slip*.58);
    c.yawRate=follow(c.yawRate||0,clamp(desired,-yawCap,yawCap),tune.response*1.6,t);
    if(!c.v)c.yawRate=0;
    const angle=c.yawRate*t,cos=Math.cos(angle),sin=Math.sin(angle);
    c.h-=angle;
    const side=c.side||0;
    const lateral=side*cos+c.v*sin;
    c.v=c.v*cos-side*sin;
    // Friction circle leaves less cornering capacity under heavy braking.
    const reserve=Math.sqrt(Math.max(.16,1-(stopping/traction)**2));
    const bite=traction*reserve*(1-slip*(two ? .43 : .84));
    const scrub=Math.min(Math.abs(lateral),bite*t);
    c.side=lateral-Math.sign(lateral)*scrub;
    c.lateralG=follow(c.lateralG||0,Math.sign(lateral)*scrub/(9.81*t||1),10,t);
    c.lean=follow(c.lean||0,clamp(Math.atan(c.lateralG),-.55,.55),8,t);
  }
  c.h=Math.atan2(Math.sin(c.h),Math.cos(c.h));
}

// Resolve only incoming normal velocity. Tangential momentum survives a scrape.
// The caller supplies a separating vector and optionally a moving traffic body.
export function rebound(c,dx,dz,other){
  const length=Math.hypot(dx,dz);
  if(length<1e-7)return 0;
  const x=dx/length,z=dz/length,s=Math.sin(c.h),k=Math.cos(c.h);
  const f=x*s+z*k,l=x*k-z*s;
  const side=c.side||0;
  const incoming=c.v*f+side*l;
  const target=other?(other.v||0)*(x*Math.sin(other.h)+z*Math.cos(other.h)):0;
  const closing=Math.max(0,target-incoming);
  if(!closing)return 0;
  const mass=(handling[c.mesh.userData.model]||handling[1])[0];
  const fraction=other?(handling[other.model]||handling[1])[0]/mass:0;
  const bounce=closing<1.3?0:other ? .28 : .21;
  const impulse=closing*(1+bounce)*(other?fraction/(1+fraction):1);
  const friction=Math.min(.23,.016*closing);
  const normal=incoming+impulse;
  c.v=(c.v-incoming*f)*(1-friction)+normal*f;
  c.side=(side-incoming*l)*(1-friction)+normal*l;
  c.yawRate=(c.yawRate||0)*.45;
  return closing;
}
