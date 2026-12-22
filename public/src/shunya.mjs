export const endings = {
  rule:'नया मालिक • तुम्हारी गाड़ी पर अब नंबर शून्य है। शहर लौट आया। सुबह पहली डिलीवरी में तुम्हें अगले ड्राइवर का नाम मिलता है। मीरा ने तुम्हें ब्लॉक कर दिया।',
  expose:'सीधा प्रसारण • मीरा ने भर्ती की पूरी सूची चला दी। गिरोह पकड़ा गया। नील ने गवाही दी और आशा को अपनी भूमिका के लिए वर्दी छोड़नी पड़ी।',
  free:'आखिरी दरवाज़ा • तुम स्विच दबाए रहे जब तक सब निकल नहीं गए। सुबह कबीर को कचहरी में तुम्हारी खाली गाड़ी मिली। रेडियो पर तुम्हारी आवाज़ आई, “एक चक्कर और?”'
};
export const trials = {
  4:{
    title:'कचहरी • चार सिग्नल',seconds:60,
    story:'चारों सिग्नल अलग हैं। एक ही रास्ता खुला है।\nमीरा • लाल और नीला बंद हैं।\nआशा • कैमरे पर पीला बंद दिख रहा है।\nकबीर • चौथा सिग्नल हरा है।\nनील • लाल दबाओ, अकेले निकल जाओगे।',
    options:['लाल','हरा','नीला','पीला'],answer:[1]
  },
  6:{
    title:'पहाड़ी मंदिर • तीन मोड़',seconds:45,
    story:'आशा • एक घंटी पर बाएँ, दो पर दाएँ, तीन पर सीधे।\nकबीर • दूसरे मोड़ पर दिशा उलट देना। वहाँ कैमरा शीशे में देख रहा है।',
    bells:[2,2,3],options:['←  बाएँ','↑  सीधे','→  दाएँ'],answer:[2,0,1]
  },
  10:{
    title:'शून्य • एक आखिरी आदेश',story:'इस फैसले के बाद खेल सेव हो जाएगा। पूरी टीम का अंजाम तुम्हारे हाथ में है।',
    options:['कुर्सी ले लो • शहर लौटेगा, खेल चलता रहेगा','सबूत लाइव करो • साथियों के नाम भी खुलेंगे','कोर बंद करो • सबको निकालने के लिए अंदर रुको'],
    keys:['rule','expose','free']
  }
};
let audio;
function ring(count){
  try{
    audio??=new AudioContext();
    void audio.resume();
    for(let i=0;i<count;i++){
      const tone=audio.createOscillator(),gain=audio.createGain(),t=audio.currentTime+i*.5;
      tone.frequency.value=740;
      gain.gain.setValueAtTime(.14,t);
      gain.gain.exponentialRampToValueAtTime(.001,t+.48);
      tone.connect(gain).connect(audio.destination);
      tone.start(t);tone.stop(t+.5);
    }
  }catch{/* Visual bell counts remain available. */}
}
export function showTrial(root,stage,finish){
  const game=trials[stage];
  let step=0,deadline=0,timer,done=false;
  root.innerHTML='<output></output><div class="eyebrow">JH 01 / ZERO</div><h2></h2><p></p><strong></strong><span role="status"></span><div></div>';
  const [clock,,title,story,hint,status,buttons]=root.children;
  title.textContent=game.title;
  story.textContent=game.story;
  function option(label,handler){
    const b=document.createElement('button');
    b.textContent=label;
    b.onclick=handler;
    buttons.append(b);
  }
  function tick(){
    const remaining=Math.max(0,Math.ceil((deadline-performance.now())/1000));
    clock.textContent=remaining+'s';
    if(remaining)return true;
    clearInterval(timer);
    buttons.replaceChildren();
    status.textContent='समय खत्म। इसी चुनौती से फिर शुरू करो।';
    option('फिर कोशिश करो',start);
    return false;
  }
  function choose(i){
    if(done||game.seconds&&!tick())return;
    if(game.answer){
      if(game.answer[step]!==i){
        deadline-=10000;
        status.textContent='गलत रास्ता • टीम के 10 सेकंड कटे';
        tick();
        return;
      }
      if(++step<game.answer.length){render();return}
    }
    done=true;
    clearInterval(timer);
    root.replaceChildren();
    finish(game.keys?.[i]);
  }
  function render(){
    status.textContent='';
    buttons.replaceChildren();
    if(game.bells){
      const count=game.bells[step];
      hint.textContent='मोड़ '+(step+1)+'/3  •  🔔 × '+count;
      ring(count);
      option('घंटी फिर सुनो',()=>ring(count));
    }
    game.options.forEach((label,i)=>option(label,()=>choose(i)));
  }
  function start(){
    step=0;
    deadline=performance.now()+game.seconds*1000;
    timer=setInterval(tick,200);
    tick();render();
  }
  if(game.seconds)option('शुरू करो • '+game.seconds+' सेकंड',start);
  else render();
}
