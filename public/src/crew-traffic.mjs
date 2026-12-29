// The leader owns the simulation. Positions are centimetres, angles milliradians.
export function streetHeight(p){
  if(p.remote)return p.y;
  const r=p.lane.road;
  if(p.crossing&&Math.abs(p.side)<r.width/2)return .052;
  return Math.abs(p.side)-r.width/2 < (r.cls!==4||r.templeLane?2.58:.58) ? .16 : .02;
}
export function streetPacket(life,focus){
  const cm=n=>Math.round(n*100);
  const pack=(p,i)=>[p.id,cm(p.x),cm(p.z),cm(p.walking?streetHeight(p):p.y),
    Math.round((p.h%(2*Math.PI))*1000),cm(p.v),p.walking?cm(p.down||0):Number(!!p.brake),p.slot??i];
  return [cm(focus.x),cm(focus.z),life.cars.map(pack),life.walkers.map(pack)];
}
function follow(list,rows,dt,walking){
  const old=new Map(list.map(p=>[p.id,p]));
  list.length=0;
  const f=1-Math.exp(-18*dt);
  for(const [id,X,Z,Y,H,V,state,slot] of rows){
    const x=X/100,z=Z/100,h=H/1000;
    const p=old.get(id)||{id,x,z,h,walking,remote:true,travelled:0};
    const dx=(x-p.x)*f,dz=(z-p.z)*f;
    p.travelled+=Math.hypot(dx,dz);
    p.x+=dx;p.z+=dz;p.y=Y/100;p.v=V/100;p.slot=slot;
    p.h+=Math.atan2(Math.sin(h-p.h),Math.cos(h-p.h))*f;
    if(walking)p.down=state/100;
    else p.brake=!!state;
    list.push(p);
  }
}
export function crewTraffic(){
  let active=false;
  return (life,packet,dt,x,z)=>{
    const near=!!packet && Math.hypot(packet[0]/100-x,packet[1]/100-z)<(active?110:90);
    if(active!==near)life.reset();
    active=near;
    if(active){
      follow(life.cars,packet[2],dt,false);
      follow(life.walkers,packet[3],dt,true);
    }
    return active;
  };
}
