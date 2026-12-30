// Start the game server, then run with Playwright and CHROMIUM set.
const {chromium}=require('playwright');
const {game,tick,drive,errors}=require('./browser.cjs');
const assert=require('node:assert/strict');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM,
    args:['--disable-accelerated-2d-canvas','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
  try {
    const p=await game(browser,true,false,async p=>{
      p.setDefaultTimeout(160000);
      await p.addInitScript(()=>Object.defineProperty(navigator,'deviceMemory',{value:2}));
      p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
      await p.route('**/game.mjs*',async route=>{
        const response=await route.fetch();
        await route.fulfill({response,body:(await response.text()).replace('window.__rw = {','window.__rw = {scene,')});
      });
    });
    await p.waitForFunction(()=>!document.getElementById('carPack').disabled,null,{polling:100});
    for(const id of [0,2,3,5,6,7,8,9,11,10,14,1]){
      await p.selectOption('#garage',String(id));
      await tick(p,3);
      const state=await p.evaluate(()=>{
        const car=__rw.car.mesh, skin=car.children.find(o=>o.name.startsWith('Passenger'));
        if(!skin)return null;
        const [body,...wheels]=skin.children;
        const box=new THREE.Box3().setFromObject(body.children[0]);
        return {name:skin.name,active:skin.visible&&!car.userData.chassis.visible,
          hasPaint:!!body.children[0].material.map,valid:!box.isEmpty()&&wheels.length===4&&
          wheels.every(w=>Math.abs(w.position.x)>.4&&Math.abs(w.position.z)> .7&&
            Math.abs(w.position.x*skin.scale.x)<car.userData.W&&Math.abs(w.position.z*skin.scale.z)<car.userData.L)};
      });
      console.log(id,state);
      if(id===10||id===14)assert.equal(state,null);
      else assert.ok(state?.active&&state.valid&&state.hasPaint);
    }
    await p.uncheck('#carPack');await tick(p,3);
    assert.ok(await p.evaluate(()=>__rw.car.mesh.userData.chassis.visible));
    await p.check('#carPack');
    await p.locator('#play').click();await tick(p,3,true);
    if(process.env.SHOTS)await p.screenshot({path:process.env.SHOTS+'picker.jpg'});
    await p.locator('#rideContinue').click();await tick(p,8);
    await drive(p);await tick(p,10,true);
    const result=await p.evaluate(()=>{
      const dressed=o=>o.visible&&o.children.some(c=>c.visible&&c.name.startsWith('Passenger'));
      return {player:dressed(__rw.car.mesh),traffic:__rw.scene.getObjectByName('Street traffic').children.filter(dressed).length};
    });
    console.log(result);
    assert.ok(result.player);
    if(process.env.SHOTS)await p.screenshot({path:process.env.SHOTS+'drive.jpg'});
    assert.deepEqual(errors,[]);
  } finally {await browser.close()}
})();
