// Optional integration check: start the game server, install Playwright + Chromium,
// then run node tests/roads-audio.cjs (or set CHROMIUM / GAME_URL).
// Analyse the actual Web Audio output instead of relying on physical speakers.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined, args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage','--no-sandbox'] });
  try {
    const p = await browser.newPage({viewport:{width:1100,height:680}});
    const errors=[];
    p.on('pageerror',e=>{errors.push(e.message);console.error('pageerror',e.message)});
    p.on('console',m=>{if(m.type()==='error'||m.type()==='warning') console.log(m.type(),m.text().slice(0,160))});
    await p.addInitScript(() => {
      const drawText=CanvasRenderingContext2D.prototype.fillText;
      window.mallSigns=[];
      CanvasRenderingContext2D.prototype.fillText=function(text,...args){
        if (this.canvas.width===1024 && this.canvas.height===128) window.mallSigns.push(text);
        return drawText.call(this,text,...args);
      };
      const connect=AudioNode.prototype.connect;
      let analyser;
      AudioNode.prototype.connect=function(dest,...args){
        if (dest===this.context.destination) {
          if(!analyser){analyser=this.context.createAnalyser(); analyser.fftSize=2048;connect.call(analyser,dest);}
          return connect.call(this,analyser,...args);
        } return connect.call(this,dest,...args);
      };
      window.rms=()=>{if(!analyser)return 0;let a=new Float32Array(analyser.fftSize);analyser.getFloatTimeDomainData(a);return Math.sqrt(a.reduce((s,x)=>s+x*x,0)/a.length)};
      const raf=requestAnimationFrame.bind(window);let frame,clock=0;
      window.requestAnimationFrame=fn=>{if(fn.name==='frame'){frame=fn;return 0;}return raf(fn)};
      window.stepGame=(n,draw=false)=>{clock=Math.max(clock,performance.now());for(let i=0;i<n;i++){clock+=1000/30;window.drawTestFrame=draw&&i===n-1;frame(clock)}};
      let three;
      Object.defineProperty(window,'THREE',{configurable:true,get(){return three},set(obj){three=obj;queueMicrotask(()=>{const Original=obj.WebGLRenderer;obj.WebGLRenderer=class extends Original{constructor(...args){super(...args);const render=this.render.bind(this);this.render=(s,c)=>{if(window.drawTestFrame)render(s,c)}}}})}});
    });
    const start=Date.now();
    await p.goto(process.env.GAME_URL || 'http://127.0.0.1:3000',{timeout:90000});
    await p.waitForFunction(()=>window.__rw,null,{timeout:180000,polling:250});
    console.log('Boot time ms',Date.now()-start);
    const matches=await p.evaluate(()=>{
      const lookup=document.getElementById('lookup');
      return ['Sangam Kothi Gali','Booty more','Gonda bazar road','MDR013',''].map(query=>{
        lookup.value=query;
        lookup.dispatchEvent(new Event('input'));
        return document.querySelector('#results button')?.textContent || '';
      });
    });
    assert.deepEqual(matches,['Road Number 1','बूटी मोड़','Gonda bazar road','MDR013','']);
    const summary=await p.evaluate(()=>({
      roads:__rw.map().roads.length, chowks:__rw.squares.length, empty:__rw.squares.filter(q=>!q.arms.length).map(q=>q.name),
      arms:__rw.squares.reduce((s,q)=>s+q.arms.length,0),
      boards:[...__rw.boardBins.values()].flat().length,
      geometry:__rw.squares.every(q=>q.arms.every(a=>a.g && a.board && a.board.parent===a.g && a.bulbs.every(b=>Math.abs(b.position.y-a.bulbs[0].position.y)<1e-8)&&Math.abs(a.board.position.x-a.bulbs[1].position.x)<1e-8&&a.board.position.y>a.bulbs[1].position.y))
    }));
    console.log(JSON.stringify(summary));assert.equal(summary.empty.length,0,'all named chowks have signals'); assert.equal(summary.geometry,true,'3D signals and hoarding share mast');assert.ok(summary.boards>0,'normal boards remain');
    const signs=await p.evaluate(()=>({
      featured:[...__rw.boardBins.values()].flat().filter(b=>b.featured).map(b=>[b.s.way,b.x,b.z,b.dx,b.dz,b.forward]),
      chowks:__rw.squares.map(q=>q.name),
      malls:__rw.sites.filter(s=>s.kind==='mall').map(s=>s.name),
      drawn:window.mallSigns
    }));
    const west = ['← Harmu Road','↑ Ratu Road','→ Kanke Road'];
    const expected = {
      19537: west, 71: [west[0]], 4261: [west[1]], 284: [west[2]],
      68: ['← Radium Road','↑ Lalpur','→ Shaheed Chowk'],
      63: ['↑ Radium Road · Morabadi'],
      78: ['↑ Jail More Chowk','↑ Nucleus Mall','↑ Lalpur Road'],
      61: ['← Lalpur','↑ Plaza Chowk','→ Albert Ekka Chowk']
    };
    for (const [way,labels] of Object.entries(expected)) {
      const board=signs.featured.find(b=>b[0]===Number(way));
      assert.ok(board,'missing approach on road '+way);
      assert.deepEqual(board[5].map(r=>r.arrow+' '+r.name),labels);
      assert.ok(board[5].every(r=>!r.air && Number.isFinite(r.d) && r.d>0));
    }
    assert.ok(signs.featured.find(b=>b[0]===19537)[3]<0,'westbound board');
    for (const name of ['Jail More Chowk','Plaza Chowk']) assert.ok(signs.chowks.includes(name));
    assert.ok(!signs.chowks.some(n=>/^Nirmal( Mahto)? Chowk$/i.test(n)));
    assert.ok(signs.malls.includes('Nucleus Mall'));
    for (const name of signs.malls) {
      assert.ok(signs.drawn.filter(t=>t===name.toUpperCase()).length>=4,'missing mall signs for '+name);
    }
    console.log('Checked approach boards and mall signs',signs.featured.length,signs.malls.length);
    await p.selectOption('#startChowk',{label:'Kutchery Chowk'});await p.locator('#play').click();await p.locator('#rideContinue').click();await p.evaluate(()=>stepGame(3));
    await p.keyboard.press('c');await p.evaluate(()=>stepGame(3));await p.keyboard.press('f');await p.evaluate(()=>stepGame(180));
    assert.equal(await p.evaluate(()=>__rw.mode),'car');
    await p.waitForTimeout(350);
    const idle=await p.evaluate(()=>rms());console.log('Idle RMS',idle);assert.ok(idle>0.006);
    await p.keyboard.down('w');await p.evaluate(()=>stepGame(40));await p.keyboard.up('w');await p.waitForTimeout(200);
    const rev=await p.evaluate(()=>rms());console.log('Driving RMS',rev);assert.ok(rev>0.006);
    await p.keyboard.press('h');await p.waitForTimeout(100);const horn=await p.evaluate(()=>rms());console.log('Keyboard horn RMS',horn);assert.ok(horn>idle*1.4);
    await p.waitForTimeout(500);await p.locator('#horn').click();await p.waitForTimeout(100);const button=await p.evaluate(()=>rms());console.log('Button horn RMS',button);assert.ok(button>idle*1.4);
    await p.waitForTimeout(480);await p.keyboard.press('m');await p.evaluate(()=>stepGame(5));await p.waitForTimeout(220);const quiet=await p.evaluate(()=>rms());console.log('Menu silence RMS',quiet);assert.ok(quiet<0.003);
    assert.deepEqual(errors,[]);console.log('3D layout and audio browser checks passed');
  } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
