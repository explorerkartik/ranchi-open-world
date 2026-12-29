// Run against a local server with Playwright. Set MOBILE=1 for touch controls.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {game,tick,drive,errors}=require('./browser.cjs');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM,
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
  const mobile=!!process.env.MOBILE;
  try{
    const p=await game(browser,mobile,false,async page=>{
      if(mobile)await page.addInitScript(()=>Object.defineProperty(navigator,'deviceMemory',{value:2}));
      page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,300))});
    });
    await p.selectOption('#garage','0');
    await p.locator('#play').click();
    await p.locator('#rideContinue').click();
    await tick(p,4);
    await drive(p);
    await p.keyboard.press('p');
    await p.locator('#plist button',{hasText:'Sal Forest Trail'}).click();
    await tick(p,3);
    if(mobile){
      for(const [width,height] of [[844,390],[320,640],[390,844]]){
        await p.setViewportSize({width,height});
        await tick(p,2);
        assert.equal(await p.evaluate(()=>['[data-drive=drift]','[data-drive=right]','[data-drive=gas]','#jump'].every(id=>{
          const b=document.querySelector(id),r=b.getBoundingClientRect();
          return r.width>=44&&r.height>=44&&document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===b;
        })),true,'Controls at '+width);
      }
    }
    // Use a known rolling speed so the test stays on the first straight.
    await p.evaluate(()=>{__rw.car.v=14});
    const hold=(name,id,key)=>mobile
      ? p.dispatchEvent('[data-drive='+name+']','pointerdown',{pointerId:id,pointerType:'touch'})
      : p.keyboard.down(key);
    await hold('right',1,'d');
    // Measure load transfer while tyres grip. During a slide the suspension
    // is unloaded and a bump on the dirt track can reverse the roll angle.
    await tick(p,10);
    const turn=await p.evaluate(()=>[__rw.car.lateralG,__rw.car.mesh.userData.chassis.rotation.z]);
    console.log('Loaded turn',turn);
    assert.ok(turn[0]>.2&&turn[1]<0);
    await hold('drift',2,'Shift');
    await tick(p,14,true);
    const state=await p.evaluate(()=>{
      const c=__rw.car;
      return {slide:c.slide,side:c.side,roll:c.mesh.userData.chassis.rotation.z};
    });
    console.log(state);
    assert.ok(state.slide>.85&&state.side>.5&&Number.isFinite(state.roll));
    if(mobile){
      for(const [name,id] of [['right',1],['drift',2]])
        await p.dispatchEvent('[data-drive='+name+']','pointercancel',{pointerId:id,pointerType:'touch'});
    }else{
      await p.keyboard.up('d');
      await p.keyboard.up('Shift');
    }
    await p.keyboard.down('Space');
    await tick(p,100);
    assert.ok(await p.evaluate(()=>Math.hypot(__rw.car.v,__rw.car.side)<.05&&__rw.car.slide<.01));
    assert.deepEqual(errors,[]);
    console.log('Drive, slide, release and stop passed');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
