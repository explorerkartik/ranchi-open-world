// Playwright scenario. Run against a local server. Seed positions in the
// test page only so the actual chapter, pursuit and save handlers run.
const { chromium }=require('playwright');
const assert=require('node:assert/strict');
const {game,tick,errors}=require('./browser.cjs');
const profile='R'+require('node:crypto').randomBytes(5).toString('hex');
const prepare=p=>p.route('**/game.mjs*',async route=>{
  const response=await route.fetch();
  const body=(await response.text()).replace('window.__rw = {',`window.__rw = {
    get story(){return career},get patrol(){return patrol},get block(){return barricade},
    get weather(){return conditions},reportCrime,checkpoints,hitsCheckpoint,venues,venueMeshes,
    arrive(driving){
      const spot=pickups[career.stage];
      mode=driving?'car':'foot';
      Object.assign(car,{x:spot.x,z:spot.z,v:0,present:driving,level:0});
      Object.assign(P,{x:spot.x,z:spot.z});
      life.reset();
    },`);
  await route.fulfill({response,body});
});
async function login(p,create){
  if(await p.locator("#profiles:not([open])").count())await p.click("#profiles > summary");
  await p.check('#useCloud');
  await p.fill('#account',profile);
  await p.fill('#secret','test-profile-only');
  await p.click(create?'#register':'#signin .actions button:first-child');
  await p.waitForSelector('#logout',{timeout:10000});
}
async function join(p){
  await p.click('#crewPanel summary');
  await p.fill('#crewCode',profile);
  await p.click('#crewJoin');
  await p.waitForFunction(()=>document.querySelector('#crewCode').disabled,null,{polling:50});
  await p.click('#backCity');
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-dev-shm-usage']});
  try{
    const a=await game(browser,true,false,prepare);
    const cloud=!!process.env.RCC_DATABASE_URL;
    if(cloud)await login(a,true);
    await a.click('#play');
    await tick(a,4);
    await a.selectOption('#climate','Rain');
    await a.waitForFunction(()=>__rw.net.on,null,{polling:100});
    await join(a);
    const b=await game(browser,false,true,prepare);
    await b.click('#play');
    await b.waitForFunction(()=>__rw.net.on,null,{polling:100});
    await join(b);
    await tick(a,12);
    await b.waitForTimeout(200);
    await tick(b,5);
    assert.equal(await b.evaluate(()=>__rw.weather),'Rain');
    const ids=p=>p.evaluate(()=>[__rw.life.cars,__rw.life.walkers].map(a=>a.map(t=>t.id)));
    assert.ok((await ids(a)).every(list=>list.length));
    assert.deepEqual(await ids(b),await ids(a));
    assert.ok(await b.evaluate(()=>__rw.life.cars[0].remote));
    console.log('Crew cars and walkers OK');
    await b.evaluate(()=>__rw.arrive(false));
    await tick(b,9);
    await a.waitForFunction(()=>[...__rw.others.values()].some(o=>Math.hypot(o.tx-__rw.pickups[0].x,o.tz-__rw.pickups[0].z)<8),null,{polling:80});
    await tick(a,4);
    await b.waitForFunction(()=>__rw.story.stage===1,null,{polling:100,timeout:5000});
    console.log('Crew weather and partner objective OK');
    await a.click('#backCity');
    await b.evaluate(()=>__rw.reportCrime(2));
    await a.waitForFunction(()=>__rw.story.wanted===2,null,{polling:100,timeout:4000});
    await tick(a,12);
    await b.waitForFunction(()=>__rw.story.wanted===2,null,{polling:100,timeout:4000});
    await tick(b,2);
    assert.ok(await b.evaluate(()=>__rw.patrol.visible));
    const peerId = await b.evaluate(() => __rw.net.id);
    await b.close();
    await a.waitForFunction(id => !__rw.others.has(id), peerId, { polling: 80 });
    console.log('Crew police sync OK');
    const blocked=await a.evaluate(()=>{
      for(const q of __rw.squares)for(const arm of q.arms){
        __rw.checkpoints(q.x,q.z,Math.atan2(arm.dx,arm.dz),14,0,2);
        const point=__rw.block?.position;
        if(point)return __rw.hitsCheckpoint(point.x,point.z,0,1)&&!__rw.hitsCheckpoint(point.x,point.z,6,1);
      }
      return false;
    });
    assert.ok(blocked,'Roadblock collision and deck clearance');
    for(let i=1;i<11;i++){
      if(i===9){
        await a.evaluate(()=>{__rw.car.x+=1000;__rw.car.z+=1000});
        await tick(a,750);
        assert.equal(await a.evaluate(()=>__rw.story.wanted),0);
      }
      await a.evaluate(driving=>__rw.arrive(driving),[1,3,5,8,9].includes(i));
      await tick(a,[4,7].includes(i)?170:4);
      const choose=label=>a.locator('#trial button').filter({hasText:label}).click();
      if(i===4){
        await choose('शुरू');
        await choose('लाल');
        assert.match(await a.innerText('#trial'),/10 सेकंड/);
        await choose('हरा');
      }
      if(i===6)for(const label of ['शुरू','दाएँ','बाएँ','सीधे'])await choose(label);
      if(i===10){
        await choose('सबूत');
        await tick(a,2);
        assert.equal(await a.evaluate(()=>__rw.story.ending),'expose');
      }
      const story=await a.evaluate(()=>__rw.story);
      console.log('Chapter',i+1,story.stage,story.cash);
      assert.equal(story.stage,i+1);
      if(i<10)await a.click('#backCity');
    }
    await a.click('#again');
    await a.click('#pauseCity');
    for(const id of ['0','2','3','1']){
      await a.selectOption('#property',id);
      if(id!=='0')await a.click('#home');
      await a.click('#home');
      await tick(a,4);
      const pos=()=>a.evaluate(()=>[__rw.P.x,__rw.P.z]);
      const door=await pos();
      await a.click('#visit');
      await tick(a,3,id==='1');
      assert.equal(await a.evaluate(()=>__rw.P.level),160);
      await a.keyboard.down('w');
      await tick(a,60);
      await a.keyboard.up('w');
      const room=await pos();
      assert.ok(room[1]-door[1]>3 && room[1]-door[1]<6);
      await a.keyboard.press('i');
      await tick(a,2);
      assert.deepEqual(await pos(),door);
      await a.click('#pauseCity');
    }
    console.log('Four homes, furniture and exit OK');
    await a.selectOption('#branch','5');
    assert.equal(await a.locator('#dealer option').count(),4);
    await a.click('#buy');
    await a.click('#visitDealer');
    await tick(a,95,true);
    assert.ok(await a.evaluate(()=>__rw.venueMeshes.get(__rw.venues[5])?.visible));
    if(process.env.SHOTS)await a.screenshot({path:process.env.SHOTS+'bikes.jpg'});
    await a.click('#pauseCity');
    await a.click('#saveCity');
    await a.waitForFunction(()=>document.querySelector('#receipt').textContent==='Game saved',null,{polling:100,timeout:5000});
    if(cloud){
      await a.click('#localCopy summary');
      await a.click('#copyGame');
      assert.equal(await a.evaluate(()=>JSON.parse(localStorage.getItem('rcc.backup')).state.stage),11);
      const c=await game(browser,false,true,prepare);
      await login(c,false);
      await c.click('#resumeCity');
      await tick(c,3);
      const s=await c.evaluate(()=>__rw.story);
      assert.equal(s.stage,11);assert.ok(s.homes.includes(1));assert.ok(s.owned.includes(12));
      console.log('Cross-browser Continue OK');
    }
    assert.deepEqual(errors,[]);
    console.log('11 chapters, property, showroom and save OK');
  }finally{await browser.close()}
})();
