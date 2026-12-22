const {chromium}=require('playwright');
const {game,tick,errors}=require('./browser.cjs');
const assert=require('node:assert/strict');
const code=require('crypto').randomBytes(5).toString('hex').toUpperCase();
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--disable-dev-shm-usage']});
 try{
  const pages=await Promise.all(Array.from({length:6},async(_,i)=>{
    const p=await game(b,true,true);
    await p.tap('#play');
    await p.waitForFunction(()=>__rw.net.id>0,null,{polling:100,timeout:60000});
    await p.tap('#crewPanel summary');
    await p.fill('#crewCode',code);
    console.log('Connected',i);
    return p;
  }));
  const join=async p=>{
    await p.tap('#crewJoin');
    await p.waitForFunction(()=>document.querySelector('#crewCode').disabled,null,{polling:100});
    await p.tap('#backCity');
  };
  await pages[0].selectOption('#climate','Rain');
  await join(pages[0]);
  await Promise.all(pages.slice(1).map(join));
  await pages[0].waitForFunction(()=>document.getElementById('crewStatus').textContent.includes('6/6'),null,{polling:100});
  await tick(pages[0],10);
  await pages[0].waitForTimeout(1100);
  const read=p=>p.evaluate(()=>[__rw.life.cars,__rw.life.walkers].map(a=>a.map(t=>t.id)));
  const expected=await read(pages[0]);
  assert.ok(expected.every(list=>list.length));
  console.log('Host',expected);
  await Promise.all(pages.slice(1).map(async(p,i)=>{
    await tick(p,4);
    assert.deepEqual(await read(p),expected);
    assert.ok(await p.evaluate(()=>__rw.life.cars[0].remote));
    console.log('Member traffic verified',i+1);
  }));
  assert.deepEqual(errors,[]);
 }finally{await b.close();}
})();
