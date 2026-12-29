const { chromium }=require('playwright');
const assert=require('node:assert/strict');
const {game,tick,drive,errors}=require('./browser.cjs');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
  try{
    const p=await game(browser,!!process.env.MOBILE,false,async page=>{
      page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,1300))});
      if(process.env.MOBILE)await page.addInitScript(()=>Object.defineProperty(navigator,'deviceMemory',{value:2}));
      page.setDefaultTimeout(30000);
    });
    console.log('ready');
    await p.selectOption('#garage','6');
    await p.locator('#paints [aria-label=Copper]').click();
    await p.locator('#play').click();
    await p.locator('#rideContinue').click();
    if(await p.locator('#cityPanel[open]').count())await p.locator('#backCity').click();
    await tick(p,4);
    await drive(p);
    await p.keyboard.press('p');
    await p.locator('#plist button',{hasText:'Sal Forest Trail'}).click();
    await tick(p,9,true);
    assert.match(await p.locator('#balance').textContent(),/Rain/);
    assert.equal(await p.locator('#locName').textContent(),'Sal Forest Trail');
    if(process.env.SHOTS)await p.screenshot({path:process.env.SHOTS+'trail.jpg',timeout:90000});
    assert.deepEqual(errors,[]);
    await p.keyboard.down('w');
    await tick(p,32);
    await p.keyboard.up('w');
    assert.ok(await p.evaluate(()=>__rw.car.z < -4501));
    console.log('Trail drive passed');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
