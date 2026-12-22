// Opt-in co-op only. Public movement packets never contain codes or save data.
const groups=new Map();
const send=(socket,data)=>{if(socket.readyState===1&&socket.bufferedAmount<32768)socket.send(JSON.stringify(data))};
function describe(group){
  const ids=[...group.members.keys()];
  for(const member of group.members.values())send(member,{t:'crew',ids,host:group.host});
}
function leave(ws){
  const group=ws.crew;
  if(!group)return;
  ws.crew=null;
  group.members.delete(ws.playerId);
  send(ws,{t:'crew',ids:[]});
  if(ws.playerId===group.host){
    groups.delete(group.code);
    for(const member of group.members.values()){
      member.crew=null;
      send(member,{t:'crew',ids:[],notice:'Leader left · back to solo'});
    }
  }else describe(group);
}
const validStage=n=>Number.isInteger(n)&&n>=0&&n<=8;
function receive(ws,m){
  const id=ws.playerId;
  const error=notice=>send(ws,{t:'crewError',notice});
  if(m.t==='leaveCrew')return leave(ws);
  if(m.t==='crew'){
    if(ws.crew||typeof m.code!=='string'||!/^[A-Z0-9]{6,12}$/.test(m.code)||!validStage(m.stage))return error('Use 6–12 letters or digits');
    let group=groups.get(m.code);
    if(!group){
      group={code:m.code,host:id,stage:m.stage,members:new Map()};
      groups.set(m.code,group);
    }
    if(group.stage!==m.stage)return error('Join at the same chapter as your leader');
    if(group.members.size>=6)return error('Crew full');
    group.members.set(id,ws);
    ws.crew=group;
    describe(group);
    if(group.world)send(ws,group.world);
    return;
  }
  const group=ws.crew;
  if(!group)return;
  const now=Date.now();
  if(m.t==='heat'&&group.host!==id&&now-(ws.lastHeat||0)>600){
    ws.lastHeat=now;
    send(group.members.get(group.host),{t:'heat',level:m.level===2?2:1,id});
  }
  if(m.t!=='world'||group.host!==id||!validStage(m.stage)||Math.abs(m.stage-group.stage)>1)return;
  if(m.stage===group.stage&&now-(group.sent||0)<60)return;
  const n=(v,max)=>Number.isFinite(v)?Math.min(max,Math.max(0,v)):0;
  const pose=p=>Array.isArray(p)&&p.length===4&&p.every(v=>Number.isFinite(v)&&Math.abs(v)<60000)?p:null;
  group.sent=now;
  group.stage=m.stage;
  group.world={t:'world',stage:m.stage,clock:n(m.clock,24),seconds:n(m.seconds,1e9),
    weather:['Clear','Rain','Fog'].includes(m.weather)?m.weather:'Clear',
    wanted:Math.floor(n(m.wanted,3)),search:n(m.search,30),race:n(m.race,150),
    hold:n(m.hold,6),car:pose(m.car),block:pose(m.block)};
  for(const peer of group.members.values())if(peer!==ws)send(peer,group.world);
}
module.exports={receive,leave};
