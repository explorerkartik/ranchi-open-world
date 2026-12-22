// Use a fresh private crew. Defaults to the local server.
const WebSocket=require('ws');
const assert=require('node:assert/strict');
const url=process.env.GAME_URL||'http://127.0.0.1:3000';
const code=require('crypto').randomBytes(5).toString('hex').toUpperCase();
const peers=[];
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function until(check){
  for(let n=0;n<150;n++){
    if(check())return;
    await sleep(100);
  }
  throw Error('Crew sync timeout');
}
(async()=>{
  try{
    for(let i=0;i<6;i++){
      const ws=new WebSocket(url.replace(/^http/,'ws')+'/ws',{handshakeTimeout:12000});
      peers.push(ws);
      ws.on('message',raw=>{
        const m=JSON.parse(raw);
        if(m.t==='init')ws.pid=m.id;
        if(m.t==='crew')ws.ids=m.ids;
        if(m.t==='world')ws.world=m;
        if(m.t==='tick'){
          ws.positions??=new Map();
          for(const [id,x,z] of m.p)ws.positions.set(id,[x,z]);
        }
      });
      await new Promise((resolve,reject)=>{ws.once('open',resolve);ws.on('error',reject)});
      ws.post=m=>ws.send(JSON.stringify(m));
      ws.post({t:'hello',name:'CrewTest'+i});
      ws.post({t:'crew',code,stage:0});
      await until(()=>ws.ids?.length===i+1);
    }
    await until(()=>peers.every(ws=>ws.ids?.length===6));
    for(const ws of peers)assert.deepEqual(ws.ids,peers.map(p=>p.pid));
    console.log('Six concurrent clients joined');
    const traffic=[162000,-380000,[[1,162002,-380000,0,300,500,1,0]],[[2,162100,-380020,16,1200,110,0,0]]];
    for(let i=0;i<6;i++)peers[i].post({t:'st',x:1620+i,z:-3800});
    const received=(offset)=>peers.every(ws=>peers.every((peer,i)=>
      ws.positions?.get(peer.pid)?.[0]===1620+i+offset && ws.positions.get(peer.pid)[1]===-3800));
    await until(()=>received(0));
    peers.forEach((ws,i)=>ws.post({t:"st",x:1630+i,z:-3800}));
    await until(()=>received(10));
    console.log("Six clients received all six positions and movement updates");
    peers[0].post({t:'world',stage:1,wanted:2,weather:'Rain',clock:10,traffic,car:[1622,0,-3800,0],block:[1621,0,-3830,0]});
    await until(()=>peers.slice(1).every(p=>p.world?.stage===1));
    for(const {world} of peers.slice(1)){
      assert.equal(world.weather,'Rain');assert.equal(world.wanted,2);
      assert.equal(world.block[2],-3830);assert.equal(world.car[0],1622);
      assert.deepEqual(world.traffic,traffic);
    }
    peers[0].close();
    await until(()=>peers.slice(1).every(ws=>ws.ids?.length===0));
    console.log('Shared chapter, patrol, roadblock, weather, traffic and leader departure OK');
  }finally{for(const ws of peers)ws.terminate()}
})();
