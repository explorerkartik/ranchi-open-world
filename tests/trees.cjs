// Start server.js and run with Playwright. Test real GLB parsing, old mesh
// restoration, streaming cleanup and the dense trail's two detail budgets.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
  const b=await chromium.launch({executablePath:process.env.CHROMIUM,
    args:['--disable-accelerated-2d-canvas','--disable-dev-shm-usage']});
  try {
    const p=await b.newPage();
    await p.route('**/test-trees',r=>r.fulfill({contentType:'text/html',
      body:'<script src="three.min.js"></script><script src="loader.js"></script>'}));
    await p.goto((process.env.GAME_URL||'http://127.0.0.1:3000')+'/test-trees');
    const result=await p.evaluate(async()=>{
      const {createTrees}=await import('/src/trees.mjs');
      const {growForest,trail}=await import('/src/forest.mjs');
      const scene=new THREE.Scene();
      const trees=createTrees(scene,async path=>(await fetch(path)).arrayBuffer());
      await trees.ready;
      const batches=scene.children.filter(o=>o.name.endsWith(' leaves'));
      const count=()=>batches.reduce((n,o)=>n+o.count,0);
      const g=new THREE.BufferGeometry();
      const data=new Float32Array([1,2,3,4,5,6]);
      g.setAttribute('position',new THREE.BufferAttribute(data,3));
      const owner=new THREE.Mesh(g);
      trees.spans(owner,[{x:0,y:0,z:0,h:6,w:5,start:0,end:3}]);
      trees.update(0,0,true);
      const near=[...data];
      trees.update(200,0,true);
      const far=[...data];
      trees.remove(owner);
      trees.update(0,0,true);
      const unloaded=count();
      growForest(scene,trees);
      trees.update(trail.x,trail.z-48,true);
      const lite=count();
      trees.update(trail.x,trail.z-48,false);
      const high=count();
      trees.update(0,0,false);
      return {variants:batches.length,near,far,unloaded,lite,high,returned:count()};
    });
    console.log(result);
    assert.deepEqual(result,{variants:3,near:[0,0,0,4,5,6],far:[1,2,3,4,5,6],unloaded:0,lite:6,high:24,returned:0});
  } finally {await b.close()}
})();
