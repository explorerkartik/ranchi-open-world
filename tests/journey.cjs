// Scripted no-fast-travel run. Streamed 3D map with rendering and ambient spawns
// skipped after each story step. Steer by heading and set cruise speed as in bridges.cjs.
const {chromium}=require('playwright');
const {game,errors}=require('./browser.cjs');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:["--enable-unsafe-swiftshader","--use-angle=swiftshader","--disable-dev-shm-usage"]});
 try{
  const p=await game(browser,false,!!process.env.FLAT,page=>page.route('**/game.mjs*',async route=>{
    const response=await route.fetch();
    const body=(await response.text()).replace('window.__rw = {',`window.__rw = {
      get keys(){return keys},aim(a){yaw=a},callCar,actEnterExit,blockVehicle,collideBoxes,paved,inWater,hitsCheckpoint,
      get story(){return career},get cop(){return patrol},get block(){return barricade},`)
      .replace('advanceStory(dt,tx,tz);','advanceStory(dt,tx,tz);if(!flat && !(window.roadTick++%20))updateChunks(tx,tz,4);return;')
      .replace('function teleport(x, z, site) {',"function teleport(x, z, site) {throw Error('Fast travel');");
    await route.fulfill({response,body});
  }));
  p.on('console',m=>{if(m.type()==='log')console.log(m.text())});
  await p.click('#play');
  const result=await p.evaluate(()=>{
    window.roadTick=0;
    const w=__rw,{car,P,story}=w;
    let patrol=false,barrier=false,pathLength=0;
    function step(n=1){
      window.stepGame(n);
      if(w.cop?.visible)patrol=true;
      if(w.block?.visible)barrier=true;
    }
    function plan(start,goal,driving){
      const nodes=new Set(),queue=[],tmp={};
      const unit=2;
      function push(node){
        let i=queue.length;
        while(i>0&&queue[(i-1)>>1].f>node.f){
          queue[i]=queue[(i-1)>>1];i=(i-1)>>1;
        }
        queue[i]=node;
      }
      function pop(){
        const first=queue[0],last=queue.pop();
        if(queue.length){
          let i=0;
          while(2*i+1<queue.length){
            let j=2*i+1;
            if(queue[j+1]?.f<queue[j].f)j++;
            if(queue[j].f>=last.f)break;
            queue[i]=queue[j];i=j;
          }
          queue[i]=last;
        }
        return first;
      }
      push({x:start.x,z:start.z,i:0,j:0,g:0,f:0});
      while(queue.length&&nodes.size<180000){
        const a=pop();
        if(Math.hypot(a.x-goal.x,a.z-goal.z)<(driving?9:5)){
          const path=[];
          for(let n=a;n.prev;n=n.prev)path.push(n);
          return path.reverse();
        }
        for(let u=-1;u<=1;u++)for(let v=-1;v<=1;v++){
          const i=a.i+u,j=a.j+v,k=i*100000+j;
          if(nodes.has(k))continue;
          const x=a.x+unit*u,z=a.z+unit*v;
          if(!w.paved(x,z)||w.inWater(x,z)||w.hitsCheckpoint(x,z,0,1.3))continue;
          const blocked=(x,z)=>w.collideBoxes(x,z,driving?1.14:.7,tmp,0).hit;
          if(blocked(x,z)||blocked(x-u,z-v))continue;
          if(!driving && car.present && [.25,.5,.75,1].some(t=>{
            const X=a.x+unit*u*t,Z=a.z+unit*v*t;
            const [px,pz]=w.blockVehicle(X,Z,car.x,car.z,car.h,car.mesh);
            return Math.hypot(px-X,pz-Z)>.001;
          }))continue;
          nodes.add(k);
          const g=a.g+Math.hypot(u,v)*unit;
          push({x,z,i,j,g,prev:a,f:g+2.4*Math.hypot(goal.x-x,goal.z-z)});
        }
      }
      throw Error('No route '+[start.x,start.z,goal.x,goal.z]);
    }
    for(let stage=0;stage<11;stage++){
      document.querySelector('#backCity').click();
      const goal=w.pickups[stage], driving=[1,3,5,8,9].includes(stage);
      const a=driving?car:P;
      if(driving!==(w.mode==='car')){
        car.v=0;
        if(driving){w.aim(Math.atan2(P.x-goal.x,P.z-goal.z));w.callCar()}
        w.actEnterExit();
        for(let i=0;i<240&&w.ride;i++)step();
        if(driving!==(w.mode==='car'))throw Error('Door at '+stage+' '+[P.x,P.z,car.x,car.z]);
      }
      console.log('Journey',stage+1,a.x,a.z,goal.x,goal.z);
      let path=[],stuck=0,replans=0;
      for(let n=0;n<24000&&story.stage===stage;n++){
        const near=Math.hypot(a.x-goal.x,a.z-goal.z)<(driving?13:8);
        if(near||!document.querySelector("#trial").hidden){
          w.keys.KeyW=false;car.v=0;step();
          if(!document.querySelector('#trial').hidden){
            const choices={4:['शुरू','हरा'],6:['शुरू','दाएँ','बाएँ','सीधे'],10:['सबूत']};
            for(const word of choices[stage]){
              const button=[...document.querySelectorAll('#trial button')].find(b=>b.textContent.includes(word));
              if(!button)throw Error('Missing trial option '+word);
              button.click();
            }
          }
          continue;
        }
        if(!path.length||stuck>24){
          if(stuck>24&&++replans>6)throw Error('Stuck');
          if(stuck>24)console.log('Replan',n,a.x,a.z);
          path=plan(a,goal,driving);stuck=0;
        }
        const b=path[0],h=Math.atan2(b.x-a.x,b.z-a.z);
        const x=a.x,z=a.z;
        if(driving){car.h=h;car.v=stage===3?22:16}
        else {w.keys.KeyW=w.keys.ShiftLeft=true;w.aim(h+Math.PI)}
        step();
        const d=Math.hypot(a.x-x,a.z-z);
        if(d>1.2)throw Error('Position jump '+d);
        pathLength+=d;
        if(Math.hypot(b.x-a.x,b.z-a.z)<.46){path.shift();stuck=0}
        else if(++stuck>24&&n>0&&d<.01&&car.level>1)throw Error('Deck');

      }
      w.keys.KeyW=w.keys.ShiftLeft=false;
      if(story.stage!==stage+1)throw Error('Chapter '+stage+' stopped '+[a.x,a.z]);
      console.log('Complete',story.stage,story.cash,patrol,barrier);
    }
    return {patrol,barrier,pathLength,ending:story.ending};
  });
  console.log(result);
  assert.equal(result.ending,'expose');
  assert.ok(result.patrol&&result.barrier);
  assert.deepEqual(errors,[]);
 }finally{await browser.close()}
})();
