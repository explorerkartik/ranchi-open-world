// Local profiles use browser storage. Online slots use the separate cloud API.
// No login credentials or wallet data go over the multiplayer socket.
export const chapters = [
  ['Dead Drop', 'Meet the informant on foot', 1620,-3800,'foot',1500,
    'A courier has vanished. An anonymous caller left a recording near Kutchery.'],
  ['False Plates', 'Stop a vehicle at Shaheed Chowk',1401,-2964,'stop',3000,
    'The recording identifies a cloned number plate. Collect the camera footage.'],
  ['The Witness', 'Reach Albert Ekka on foot',1576,-2870,'foot',2500,
    'The camera caught a witness. Leave your vehicle and make contact.'],
  ['Against Time', 'Drive to Plaza in 150 seconds',2227,-3000,'race',6000,
    'The courier is alive. Reach the relay before the signal goes silent. Get in a vehicle to start the clock.'],
  ['Radio Silence', 'Hold position for 5s on foot',2307,-3584,'hold',4000,
    'A second transmission points to East Jail Road. Stay near the marker to trace it.'],
  ['Extraction', 'Stop near Kantatoli to pick up the courier',3626,-2248,'stop',6000,
    'The courier has the original ledger. Stop at the rendezvous to get them out.'],
  ['Wrong Car', 'Lose the patrol and drive to Morabadi',1863,-5172,'escape',9000,
    'The cloned plate triggered an alert. Keep moving until the search ends.'],
  ['First Light', 'Deliver the ledger on foot at Kutchery',1595,-3861,'foot',12000,
    'The ledger clears the courier. Hand it to the reporter and expose the forgery.']
];
export const fresh = model => ({stage:0,cash:5000,owned:[model],home:false,seconds:0,
  wanted:0,search:0,race:0,weather:'Auto',clock:8,hold:0});
export function spend(s, price) {
  if (!Number.isSafeInteger(price) || price <= 0 || price > s.cash) return false;
  s.cash -= price;
  return true;
}
export function complete(s) {
  const chapter=chapters[s.stage];
  if (!chapter) return 0;
  s.stage++;
  s.hold=s.race=0;
  const payout=s.retry?0:chapter[5];
  s.retry=false;
  s.cash+=payout;
  if (chapters[s.stage]?.[4]==='escape') {s.wanted=2;s.search=22;}
  return payout;
}
export function objective(s,dt,distance,driving,speed) {
  const type=chapters[s.stage]?.[4];
  if (type==='race' && (driving || s.race)) {
    s.race+=dt;
    if (s.race>=150) {s.stage--;s.retry=true;s.race=0;return 'retry';}
  }
  const near=distance < (driving?13:8);
  if (type==='hold') s.hold=near&&!driving?s.hold+dt:0;
  return near && ({foot:!driving,hold:s.hold>=5,stop:driving&&Math.abs(speed)<1,
    race:driving,escape:driving&&!s.wanted})[type] ? 'next' : '';
}
export async function unlock(store,name,password,create) {
  const id=name.trim().toLowerCase();
  if (!id || password.length<8) throw Error('Enter a name and at least 8 password characters.');
  if (!globalThis.crypto?.subtle) throw Error('Login requires HTTPS or localhost.');
  const key='rcc.login.'+id;
  const old=JSON.parse(store.getItem(key));
  if (!!old===create) throw Error(create?'Profile exists. Log in instead.':'No local profile with this name.');
  const salt=old?.salt||Array.from(crypto.getRandomValues(new Uint8Array(16)));
  const base=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveBits']);
  const hash=Array.from(new Uint8Array(await crypto.subtle.deriveBits({
    name:'PBKDF2',hash:'SHA-256',iterations:600000,salt:new Uint8Array(salt)
  },base,256))).join('.');
  if (create) store.setItem(key,JSON.stringify({hash,salt}));
  else if (old.hash!==hash) throw Error('Incorrect password.');
  return 'rcc.player.'+id;
}

export function alertPolice(s,level=1){
  s.wanted=Math.min(3,s.wanted+level);
  s.search=12+5*s.wanted;
}
export function pursuit(s,dt,distance){
  if(!s.wanted)return '';
  s.detained=distance<6?(s.detained||0)+dt:0;
  if(distance>18)s.search-=dt;
  if(s.detained<3&&s.search>0)return '';
  const fee=s.detained>=3?Math.min(s.cash,s.wanted*500):0;
  s.cash-=fee;
  s.detained=s.wanted=s.search=0;
  return fee?'Fine · ₹'+fee:'Search ended';
}
export function forecast(s){
  const weather=s.weather==='Auto'?['Clear','Rain','Clear','Fog'][Math.floor(s.seconds/120)%4]:s.weather;
  const daylight=Math.min(1,Math.max(0,.5+2*Math.sin((s.clock-6)*Math.PI/12)));
  return {weather,daylight};
}
