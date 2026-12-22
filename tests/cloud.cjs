// Run on a local test database with RCC_DATABASE_URL set on the game server.
const assert=require('node:assert/strict');
const url=process.env.GAME_URL||'http://127.0.0.1:3000';
const name='Demo'+require('node:crypto').randomBytes(5).toString('hex');
const password='test-only-secret';
async function request(path,body={},session='',status=200){
  const r=await fetch(url+'/api/'+path,{method:'POST',headers:{'Content-Type':'application/json',
    Authorization:'Bearer '+session},body:JSON.stringify(body)});
  const data=await r.json();
  assert.equal(r.status,status,path+' '+(data.error||''));
  return data;
}
(async()=>{
  const {fresh}=await import('../public/src/career.mjs');
  const first=await request('register',{name,password});
  await request('login',{name,password:'bad-password'},'',401);
  const second=await request('login',{name,password});
  const record={version:1,state:fresh(1),elapsed:10,yaw:0,mode:'foot',player:{x:12,z:1},
    car:{x:0,z:0,h:0,damage:0,fuel:100,present:false},model:1,actor:0,paint:0,outfit:0};
  const data={revision:0,record};
  await request('save',{...data,record:{...record,player:{x:0,z:0,mesh:null}}},first.session,400);
  await request('save',data,first.session);
  await request('save',data,second.session,409);
  const change={name,password:'another-password',code:first.recovery};
  const reset=await request('reset',change);
  assert.deepEqual(reset.snapshot,record);
  assert.notEqual(reset.recovery,first.recovery);
  await request('reset',change,'',401);
  await request('login',{name,password},'',401);
  await request('save',{revision:1,record},first.session,409);
  await request('save',{revision:1,record},reset.session);
  await request('logout',{},reset.session);
  await request('save',{revision:2,record},reset.session,409);
  console.log('Postgres · auth, recovery, validation, conflicts and logout OK');
})();
