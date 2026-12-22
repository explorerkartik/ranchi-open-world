// Local profiles use browser storage. Online slots use the separate cloud API.
// No login credentials or wallet data go over the multiplayer socket.
export const chapters = [
  ['Last delivery','Kutchery · Deliver on foot',1620,-3800,'foot',1500,
    'राँची • शाम की आखिरी डिलीवरी। तुम्हारे दोस्त और मैकेनिक कबीर ने एक बंद लिफाफा भेजा है। लेने वाले ने तुम्हारी गाड़ी का नंबर नाम की जगह लिखा है।'],
  ['Night shift','Shaheed Chowk · Stop your car',1401,-2964,'stop',3000,
    'अंदर आज रात की रेस का पास है। पीछे तुम्हारी जीत का समय पहले से छपा है। कबीर को उसकी गैराज के बाहर गाड़ी दिखाओ। C से गाड़ी बुलाओ और F से बैठो।'],
  ['Starting grid','Ratu Road · Meet Mira on foot',-710,-4150,'foot',2500,
    'कबीर को गाड़ी के नीचे एक ट्रांसमीटर मिला। स्ट्रीमर मीरा ने ऐसे ही तीन ड्राइवरों की आखिरी रेस रिकॉर्ड की थी। आज वो तुम्हें लाइव ट्रैक करेगी।'],
  ['Midnight run','Drive to Kutchery in 150s',1595,-3861,'race',6000,
    'इंजन चालू होते ही घड़ी चलेगी। मीरा की आवाज़ आती है, “तुम्हारे आगे जो गाड़ी है, उसमें ड्राइवर कहाँ है?” कचहरी की फिनिश लाइन पार करो।'],
  ['Zero signal','Kutchery · Hold on foot for 5s',1620,-3800,'hold',4000,
    'शहर खाली है। हर स्क्रीन पर एक ही बात है। “घर जाना है तो खेल जीतो।” ट्रैफिक अफसर आशा, मीरा और कबीर अलग सिग्नल पर फँसे हैं। चौथा खिलाड़ी नील तुम्हें अकेले निकलने को कहता है। रेडियो जोड़ो।'],
  ['Ghost convoy','Radium Road · Stop beside convoy',1560,-4200,'stop',4500,
    'चारों बच गए। आशा ने कचहरी हाउस की चाबी दी है। खाली सड़कों पर एक काफिला रुका है। उसकी पिछली गाड़ी से घंटियों का रिसीवर उठाओ।'],
  ['Echo path','Pahari Mandir · Reach on foot',201.7,-3605.5,'foot',5500,
    'रिसीवर में कैमरों की फीड है। पहाड़ी मंदिर की चढ़ाई पर अँधेरा है। हर मोड़ पर घंटी सुनकर रास्ता चुनो। गलत रास्ते का समय पूरी टीम चुकाएगी।'],
  ['Blind spot','East Jail Road · Copy on foot, 5s',2307,-3584,'hold',6000,
    'घंटी थमी तो कबीर गायब था। मीरा की रिकॉर्डिंग में नील उसे एक वैन में बिठा रहा है। कैमरा रूम के बाहर खड़े रहकर वैन की फाइल कॉपी करो।'],
  ['Passenger zero','Kantatoli · Stop for Kabir',3626,-2248,'stop',6000,
    'फाइल में तुम्हारा नाम है और कीमत भी। नील पिछले साल जीता था। उसकी रिहाई की शर्त है कि वो अपनी जगह किसी नए ड्राइवर को लाए। वैन से कबीर को निकालो।'],
  ['Hot plates','Lose patrol · Drive to Morabadi',1863,-5172,'escape',9000,
    'कबीर ने ट्रांसमीटर खोल दिया। रेस चलाने वाला गिरोह ही सिग्नल और CCTV से खेल चला रहा है। डर, लालच और वफादारी के स्कोर पर भर्ती होती है। गश्ती गाड़ी से दूरी बनाओ।'],
  ['The offer','Kutchery · Enter core on foot',1595,-3861,'foot',12000,
    'नील ने अपना पास भेजा है। “मैंने भी सोचा था कि अंदर जाकर खेल रोक दूँगा।” मीरा लाइव है। कबीर ने बाहर का दरवाजा खोल दिया है। कंट्रोल रूम में एक ही आदेश भेज सकते हो।']
];
export function migrateStory(s){
  if(s.campaign==='zero')return s;
  // Preserve prior completion, inventory and pursuit progress.
  s.stage=[0,1,2,3,4,8,9,10,11][s.stage];
  s.campaign='zero';
  return s;
}
export const fresh = model => ({campaign:'zero',stage:0,cash:5000,owned:[model],home:false,seconds:0,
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
  if(s.stage===3)s.clock=23;
  if(s.stage===4)s.clock=0;
  if(s.stage===5)s.home=true;
  if(s.stage===chapters.length)s.clock=6;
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
