const {chromium}=require('playwright');
const {game,tick,drive,errors}=require('./browser.cjs');
const assert=require('node:assert/strict');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM,
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
  try{
    const p=await game(browser,!!process.env.MOBILE,false,async p=>{
      p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,300))});
      if(process.env.MOBILE)await p.addInitScript(()=>Object.defineProperty(navigator,'deviceMemory',{value:2}));
      await p.route('**/game.mjs*',async route=>{
        const response=await route.fetch();
        await route.fulfill({response,body:(await response.text()).replace('window.__rw = {','window.__rw = {segs,distanceTo,scene,impact,')});
      });
    });
    await p.locator('#play').click();await p.locator('#rideContinue').click();
    await tick(p,5);await drive(p);
    await tick(p,8,true);
    if(process.env.SHOTS)await p.screenshot({path:process.env.SHOTS+'city.jpg',timeout:120000});
    const stats=await p.evaluate(()=>{
      const {chunks,segs,distanceTo}=__rw;
      let props=0,blocked=0,stalls=0,wire=0;
      const roads=[...segs.values()].flat();
      for(const {road} of chunks.values()){
        if(!road)continue;
        wire+=road.children.filter(o=>o.name==='Utility wires').length;
        for(const {x,z,r} of road.userData.furniture||[]){
          props++;if(r>1.8)stalls++;
          if(roads.some(s=>distanceTo(s,x,z)<s.width/2+r))blocked++;
        }
      }
      return {props,blocked,stalls,wire};
    });
    console.log(stats);
    assert.ok(stats.props>0);assert.equal(stats.blocked,0);
    await p.evaluate(()=>{__rw.impact(12);__rw.car.v=13;__rw.car.side=2;});
    await p.keyboard.down('Shift');await tick(p,5,true);await p.keyboard.up('Shift');
    const marks=await p.evaluate(()=>__rw.scene.getObjectByName('Skid marks')?.count);
    console.log({marks});
    assert.ok(marks>0);
    assert.deepEqual(errors,[]);
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
