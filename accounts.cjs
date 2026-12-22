// Only enable cloud profiles when the operator supplies a dedicated database.
const crypto = require('node:crypto');
const derive = require('node:util').promisify(crypto.scrypt);
const token = () => crypto.randomBytes(32).toString('base64url');
const digest = s => crypto.createHash('sha256').update(s).digest('hex');
const {validModel} = require('./models.cjs');
const number = (n,min=0,max=1e9) => Number.isFinite(n) && n>=min && n<=max;
const index = (n,max) => Number.isInteger(n) && number(n,0,max);
const weather = ['Auto','Rain','Clear','Fog'];
function validSave(r) {
  const s=r?.state, c=r?.car, p=r?.player;
  const position = v => v && number(v.x,-60000,60000) && number(v.z,-60000,60000);
  return r?.version===1 && s && position(p) && position(c) &&
    Object.keys(p).every(k=>['x','z'].includes(k)) &&
    Object.keys(c).every(k=>['x','z','h','level','present','damage','fuel'].includes(k)) &&
    number(c.h,-1e8,1e8) && number(c.level??0,-10,200) && typeof c.present==='boolean' &&
    number(c.damage,0,100) && number(c.fuel,0,100) && ['foot','car'].includes(r.mode) &&
    number(r.elapsed) && number(r.yaw,-1e8,1e8) && validModel(r.model) &&
    index(r.paint,7) && index(r.actor,3) && index(r.outfit,3) &&
    index(s.stage,s.campaign==="zero"?11:8) && index(s.cash,1e9) && index(s.wanted,3) &&
    number(s.clock,0,24) && weather.includes(s.weather) && number(s.seconds) &&
    number(s.hold) && number(s.race) && number(s.search) && number(s.detained??0) &&
    typeof s.home==='boolean' && Array.isArray(s.owned) && s.owned.length<=16 && s.owned.every(validModel) &&
    (!s.homes || (Array.isArray(s.homes) && s.homes.every(n=>index(n,3))));
}

function accounts(connectionString) {
  const pool = connectionString && new (require('pg').Pool)({connectionString,max:5,
    connectionTimeoutMillis:5000,statement_timeout:6000});
  pool?.on('error',()=>console.warn('Cloud database connection interrupted'));
  let schema;
  function ready(){
    return schema ||= pool.query(`
      CREATE TABLE IF NOT EXISTS rcc_accounts (
        username text PRIMARY KEY, salt text NOT NULL, verifier bytea NOT NULL,
        recovery text NOT NULL, revision integer NOT NULL DEFAULT 0, snapshot jsonb);
      CREATE TABLE IF NOT EXISTS rcc_sessions (
        id text PRIMARY KEY, username text REFERENCES rcc_accounts ON DELETE CASCADE,
        expires timestamptz NOT NULL DEFAULT now()+interval '24 hours');`)
      .catch(e=>{schema=null;throw e});
  }
  const rates=new Map();
  let active=0;
  function limit(key,count){
    const now=Date.now();
    if(rates.size>5000) for(const [k,v] of rates) if(v.until<=now)rates.delete(k);
    if(rates.size>10000)return true;
    const entry=rates.get(key);
    if(!entry || now>=entry.until) {rates.set(key,{until:now+60000,count:1});return false}
    return ++entry.count>count;
  }
  const api=async(req,res,path)=>{
    const send=(status,body)=>res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'}).end(JSON.stringify(body));
    const fail=(status,error)=>send(status,{error});
    try{
      if(path==='/api/cloud'){
        if(pool)await ready();
        return send(200,{enabled:!!pool,expires:process.env.RCC_DATABASE_EXPIRY||null});
      }
      if(!pool)return fail(503,'Cloud storage is offline');
      if(req.method!=='POST'||req.headers['content-type']!=='application/json'||
        req.headers['sec-fetch-site']==='cross-site')return fail(403,'Use the game website');
      let size=0, chunks=[];
      for await(const part of req){
        if((size+=part.length)>16384)return fail(413,'Save too large');
        chunks.push(part);
      }
      let data;
      try{data=JSON.parse(Buffer.concat(chunks).toString())}catch{}
      if(!data || typeof data!=='object')return fail(400,'Invalid data');
      await ready();
      if(path==='/api/save'||path==='/api/logout'){
        const session=digest((req.headers.authorization||'').replace(/^Bearer /,''));
        if(path==='/api/logout'){
          await pool.query('DELETE FROM rcc_sessions WHERE id=$1',[session]);
          return send(200,{ok:true});
        }
        if(!validSave(data.record)||!index(data.revision,2147483646))return fail(400,'Invalid save');
        const result=await pool.query(`UPDATE rcc_accounts a SET snapshot=$2,revision=revision+1
          FROM rcc_sessions s WHERE s.id=$1 AND s.expires>now() AND s.username=a.username
          AND a.revision=$3 RETURNING revision`,[session,data.record,data.revision]);
        return result.rowCount?send(200,result.rows[0]):fail(409,'Save changed or session expired. Log in again.');
      }
      if(!['/api/register','/api/login','/api/reset'].includes(path))return fail(404,'Unknown request');
      const name=typeof data.name==='string'?data.name.trim().toLowerCase():'';
      if(!/^[\p{L}\p{M}\p{N}_. -]{2,14}$/u.test(name)||typeof data.password!=='string'||
        data.password.length<8||data.password.length>128)return fail(400,'Use a 2–14 character name and 8–128 character password');
      const ip=process.env.RENDER?req.headers['x-forwarded-for']?.split(',').at(-1).trim():req.socket.remoteAddress;
      if(active>=4||limit('ip:'+ip,30)||limit('account:'+name,10))return fail(429,'Try again in a minute');
      active++;
      try{
        const login=path==='/api/login', create=path==='/api/register';
        const {rows:[old]}=await pool.query('SELECT salt,verifier FROM rcc_accounts WHERE username=$1',[name]);
        const salt=(login&&old?.salt)||token();
        const verifier=await derive(data.password,salt,64,{N:32768,r:8,p:3,maxmem:64*1024*1024});
        const denied=()=>fail(401,'Check your name and password or recovery code');
        if(login&&(!old||!crypto.timingSafeEqual(old.verifier,verifier)))return denied();
        const recovery=login?undefined:token(), session=token();
        const db=await pool.connect();
        try{
          await db.query('BEGIN');
          if(create)await db.query('INSERT INTO rcc_accounts(username,salt,verifier,recovery) VALUES($1,$2,$3,$4)',
            [name,salt,verifier,digest(recovery)]);
          if(!login&&!create){
            const change=await db.query('UPDATE rcc_accounts SET salt=$2,verifier=$3,recovery=$4 WHERE username=$1 AND recovery=$5',
              [name,salt,verifier,digest(recovery),digest(String(data.code||''))]);
            if(!change.rowCount){await db.query('ROLLBACK');return denied()}
            await db.query('DELETE FROM rcc_sessions WHERE username=$1',[name]);
          }
          const {rows:[account]}=await db.query('SELECT snapshot,revision FROM rcc_accounts WHERE username=$1 AND salt=$2 FOR UPDATE',[name,salt]);
          if(!account){await db.query('ROLLBACK');return denied()}
          await db.query('DELETE FROM rcc_sessions WHERE expires<=now()');
          await db.query('INSERT INTO rcc_sessions(id,username) VALUES($1,$2)',[digest(session),name]);
          await db.query('COMMIT');
          return send(200,{...account,session,recovery});
        }catch(e){await db.query('ROLLBACK');throw e}finally{db.release()}
      }finally{active--}
    }catch(e){return e.code==='23505'?fail(409,'Choose another profile name'):fail(503,'Cloud storage unavailable')}
  };
  return api;
}
module.exports={accounts,validSave};
