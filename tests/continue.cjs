// Two fresh mobile contexts. Uses one disposable profile in the configured database.
const {chromium}=require('playwright');
const {game,tick,errors}=require('./browser.cjs');
const {randomBytes}=require('node:crypto');
const assert=require('node:assert/strict');
const user='QA'+randomBytes(6).toString('hex'), password=randomBytes(24).toString('hex');
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM});
 try{
  async function mobile(create){
   const p=await game(b,true,true);
   if(await p.locator("#profiles:not([open])").count())await p.tap("#profiles > summary");
   await p.check('#useCloud');
   await p.fill('#account',user);
   await p.fill('#secret',password);
   await p.tap(create?'#register':'#signin .actions button:first-child');
   await p.waitForSelector('#logout',{timeout:22000}).catch(async()=>{throw Error(await p.innerText('#profileInfo'))});
   return p;
  }
  const position=p=>p.evaluate(()=>[__rw.P.x,__rw.P.z]);
  const first=await mobile(true);
  await first.tap('#play');await first.tap('#backCity');
  const start=await position(first);
  await first.keyboard.down('w');await tick(first,60);await first.keyboard.up('w');
  const saved=await position(first);
  assert.notDeepEqual(saved,start);
  await first.tap('#pauseCity');await first.tap('#saveCity');
  await first.waitForFunction(()=>document.querySelector('#receipt').textContent==='Game saved',null,{timeout:35000});
  const second=await mobile(false);
  await second.tap('#resumeCity');
  assert.deepEqual(await position(second),saved);
  assert.deepEqual(errors,[]);
  console.log('Two mobile contexts · saved position restored');
 }finally{await b.close()}
})();
