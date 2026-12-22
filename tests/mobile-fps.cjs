// Real-time software WebGL measurement. The memory hint selects the phone
// preset, it does not emulate the device GPU or impose a physical RAM limit.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-dev-shm-usage']});
 try{
  const p=await b.newPage({viewport:{width:844,height:390},deviceScaleFactor:2,isMobile:true,hasTouch:true});
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.setDefaultTimeout(120000);
  await p.addInitScript(()=>Object.defineProperty(navigator,'deviceMemory',{value:2}));
  const t=Date.now();
  await p.goto(process.env.GAME_URL||'http://127.0.0.1:3000');
  await p.waitForFunction(()=>window.__rw);
  assert.equal(await p.evaluate(()=>__rw.quality),'lite');
  console.log('Ready ms',Date.now()-t);
  await p.waitForFunction(()=>__rw.actors[0]);
  assert.equal(await p.evaluate(()=>__rw.actors.filter(Boolean).length),1);
  await p.selectOption('#startChowk',{label:'Kutchery Chowk'});
  await p.tap('#play');
  await p.tap('#backCity');
  await p.tap('#help');
  await p.tap('#benchmark');
  const cdp=await p.context().newCDPSession(p);
  const touch=(type,y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:y?[{x:240,y}]:[]});
  const start=await p.evaluate(()=>[__rw.P.x,__rw.P.z]);
  await touch('touchStart',245);
  await touch('touchMove',180);
  await p.waitForFunction(()=>document.querySelector('#fpsResult').value.includes('p95'));
  console.log(await p.inputValue('#quality'),await p.locator('#fpsResult').textContent());
  await touch('touchEnd');
  const distance=await p.evaluate(([x,z])=>Math.hypot(__rw.P.x-x,__rw.P.z-z),start);
  console.log('Touch movement metres',distance);
  assert.ok(distance>1);
  await p.tap('#switcher');
  await p.waitForFunction(()=>__rw.current===1 && __rw.actors[1]);
  assert.equal(await p.evaluate(()=>__rw.actors.filter(Boolean).length),2);
  console.log('On-demand character switch OK');
  assert.deepEqual(errors,[]);
 }finally{await b.close()}
})();
