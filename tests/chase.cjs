// Start at the normal spawn and invoke only the crime trigger. Traffic, game
// clock, roadblock placement, driving and pursuit run through the normal frame.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {game,drive,tick,errors}=require('./browser.cjs');
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-dev-shm-usage']});
 try{
  const p=await game(b,true,false,page=>page.route('**/game.mjs*',async route=>{
    const response=await route.fetch();
    const body=(await response.text()).replace('window.__rw = {',`window.__rw = {
      reportCrime,hitsCheckpoint,get police(){return patrol},get block(){return barricade},get state(){return career},`);
    await route.fulfill({response,body});
  }));
  await p.tap('#play');
  await drive(p);
  await p.keyboard.down('w');
  await tick(p,55);
  await p.evaluate(()=>__rw.reportCrime(2));
  await tick(p,1);
  const initial=await p.evaluate(()=>__rw.police.position.toArray());
  for(let i=0;i<18;i++){
    await tick(p,15);
    const result=await p.evaluate(()=>{
      const {police,car,state,block,hitsCheckpoint}=__rw;
      const r=block?.visible?block.position:null;
      return {speed:car.v,wanted:state.wanted,patrol:police.position.toArray(),
        block:r&&[r.x,r.z],collision:r&&hitsCheckpoint(r.x,r.z,0,1)&&!hitsCheckpoint(r.x,r.z,6,1)};
    });
    console.log(result);
    if(result.collision){
      assert.notDeepEqual(result.patrol,initial);
      assert.equal(result.wanted,2);
      assert.ok(await p.evaluate(()=>__rw.police.visible));
      assert.ok(await p.evaluate(()=>!__rw.hitsCheckpoint(__rw.block.position.x+100,__rw.block.position.z,0,1)));
      await tick(p,2,true);
      assert.deepEqual(errors,[]);
      console.log('Pursuit with street traffic and roadblock OK');
      return;
    }
  }
  throw Error('No active roadblock');
 }finally{await b.close()}
})();
