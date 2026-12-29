// Procedural audio: no downloads or recorded vehicle samples required.
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));

export function attenuation(distance=0){
  return 1/(1+(Math.max(0,distance)/10)**2);
}

export function engineSound({ speed = 0, pedal = 0, model = 1, fuel = 100, driving = true } = {}) {
  const v = Math.abs(speed), load = clamp(Math.abs(pedal), 0, 1);
  const electric = model === 13, bike = model >= 12, diesel = [2,5,6,10].includes(model);
  const enabled = driving && fuel > 0;
  if (electric) {
    const frequency = 74 + v * 8;
    return { electric, frequency, harmonic: frequency * 2, cutoff: 540, mix: .06,
      volume: enabled ? Math.min(1,v/9 + load*.15)*.018 : 0 };
  }
  // Approximate a locked transmission above launch speed. Keep the scooter on a CVT.
  const ratios = bike ? [510,350,253,200,163,140] : [370,234,165,124,97,80];
  const gear = (bike ? [8,13,19,25,31] : [10,17,25,34,44]).filter(t=>v>=t).length;
  const idle = bike ? 1350 : diesel ? 730 : 850;
  const rpm = model===12 ? idle + Math.min(4100,v*320) + load*1400 :
    Math.min(diesel ? 3950 : 6600, Math.max(idle, v*ratios[gear]*(diesel ? .8 : 1)) + load*(250+550*Math.exp(-v/4)));
  const frequency = rpm / (bike ? 60 : model===11 ? 20 : 30);
  return { frequency, harmonic: frequency * (bike ? .5 : 2), gear, diesel,
    mix: diesel ? .38 : bike ? .46 : .23,
    cutoff: 155 + rpm*.055 + load*(diesel ? 170 : 225),
    volume: enabled ? .033 + .046*load + Math.min(v/35,1)*.012 : 0 };
}

export function createVehicleAudio(getContext = () => globalThis.AudioContext || globalThis.webkitAudioContext) {
  let ctx, engine, pending;
  const ramp = (param, value, time = 0.055) => param.setTargetAtTime(value, ctx.currentTime, time);
  function init() {
    if (ctx) return ctx;
    const Audio = getContext();
    if (!Audio) return null;
    try {
      ctx = new Audio();
    } catch {
      return null;
    }
    return ctx;
  }
  // Web Audio must be created/resumed from a real user gesture on mobile, too.
  function unlock() {
    const a = init();
    if (!a || a.state === 'closed') return Promise.resolve(false);
    if (a.state === 'running') return Promise.resolve(true);
    if (!pending) {
      try {
        pending = Promise.resolve(a.resume()).then(() => a.state === 'running', () => false).finally(() => { pending = null; });
      } catch { return Promise.resolve(false); }
    }
    return pending;
  }
  function createEngine() {
    const low = ctx.createOscillator(), high = ctx.createOscillator();
    const mix = ctx.createGain(), filter = ctx.createBiquadFilter(), volume = ctx.createGain();
    low.type = high.type = 'sine';
    // A short pressure pulse with decaying harmonics, plus filtered intake noise.
    const waves = ctx.createPeriodicWave && [ [0,1,.49,.28,.13,.08,.04], [0,1,.68,.47,.35,.21,.11,.06] ]
      .map(a=>ctx.createPeriodicWave(new Float32Array(a.length), Float32Array.from(a)));
    let air;
    if (ctx.createBufferSource) {
      const noise = ctx.createBufferSource(), buffer = ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate);
      const samples = buffer.getChannelData(0);
      for (let i=0;i<samples.length;i++) samples[i]=Math.random()*2-1;
      air = ctx.createGain();
      air.gain.value=0;
      noise.buffer=buffer;
      noise.loop=true;
      noise.connect(air);
      air.connect(filter);
      noise.start();
    }
    low.frequency.value = 30;
    high.frequency.value = 90;
    mix.gain.value = 0.32;
    filter.type = 'lowpass';
    filter.frequency.value = 220;
    filter.Q.value = 0.8;
    volume.gain.value = 0;
    low.connect(filter);
    high.connect(mix);
    mix.connect(filter);
    filter.connect(volume);
    volume.connect(ctx.destination);
    low.start();
    high.start();
    return { low, high, filter, volume, mix, waves, air, shiftUntil: 0 };
  }
  function update(state) {
    if (!ctx || ctx.state !== 'running') return;
    const sound = engineSound(state);
    if (!engine && !sound.volume) return;
    if (!engine) engine = createEngine();
    const profile = sound.electric ? 'ev' : sound.diesel ? 'diesel' : 'petrol';
    if (engine.profile !== profile) {
      if (sound.electric || !engine.waves) engine.low.type='sine';
      else engine.low.setPeriodicWave(engine.waves[Number(sound.diesel)]);
      engine.profile=profile;
    }
    if (sound.gear > engine.gear) engine.shiftUntil=ctx.currentTime+.115;
    engine.gear=sound.gear;
    const flutter = sound.electric ? 1 : 1 + .005*Math.sin(ctx.currentTime*31)+.003*Math.sin(ctx.currentTime*47);
    if(engine.air) ramp(engine.air.gain, sound.electric ? .42 : .55 + .85*Math.abs(state.pedal||0));
    ramp(engine.mix.gain,sound.mix);
    ramp(engine.low.frequency, sound.frequency*flutter,.095);
    ramp(engine.high.frequency, sound.harmonic*flutter,.095);
    ramp(engine.filter.frequency, sound.cutoff);
    ramp(engine.volume.gain, sound.volume*attenuation(state.distance)*(ctx.currentTime<engine.shiftUntil ? .55 : 1), 0.065);
  }
  // Reuse one generated noise buffer. Continuous voices are mixed at 20 Hz.
  let noise, beds, bus, nextMix=0, nextHorn=0, stride=0;
  function environment(){
    if(bus)return;
    bus=ctx.createGain();bus.connect(ctx.destination);
    noise=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate);
    const data=noise.getChannelData(0);
    for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1;
    function loop(hz,q){
      const source=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),volume=ctx.createGain();
      source.buffer=noise;source.loop=true;
      filter.type='bandpass';filter.frequency.value=hz;filter.Q.value=q;
      volume.gain.value=0;
      source.connect(filter);filter.connect(volume);volume.connect(bus);source.start(0,Math.random());
      return {filter,volume};
    }
    beds=[loop(3200,.52),loop(510,2.8),loop(1040,13),loop(2900,4),loop(135,1.5)];
  }
  function burst(hz,level,duration){
    if(!bus||level<.0001)return;
    const t=ctx.currentTime,src=ctx.createBufferSource(),f=ctx.createBiquadFilter(),v=ctx.createGain();
    src.buffer=noise;f.type='lowpass';f.frequency.value=hz;
    v.gain.setValueAtTime(level,t);v.gain.exponentialRampToValueAtTime(.00005,t+duration);
    src.connect(f);f.connect(v);v.connect(bus);
    src.onended=()=>{src.disconnect();f.disconnect();v.disconnect()};
    src.start(t,Math.random());src.stop(t+duration+.01);
  }
  function crash(speed,distance){
    if(ctx?.state!=='running'||!ctx.createBufferSource)return;
    environment();
    const hit=attenuation(distance)*Math.min(1,speed/18);
    burst(460,1.2*hit,.38);burst(5200,.41*hit,.14);
    tone(79,.19,.14*hit,'triangle',370);
  }
  function street(dt,listener,life,c,pace,raining,indoors){
    if(ctx?.state!=='running'||!ctx.createBufferSource)return;
    environment();
    const t=ctx.currentTime;
    const gain=p=>attenuation(Math.hypot(listener.x-p.x,listener.z-p.z,listener.y-(p.y??p.level??0)));
    if(pace>.35){
      stride+=dt*pace/(pace>4?1.56:.84);
      if(stride>=1){stride%=1;burst(650+Math.random()*320,.47*attenuation(indoors?listener.y-160:listener.y),.12)}
    }else stride=0;
    if(!indoors&&t>nextHorn)for(const a of life.cars){
      if(!a.honk)continue;
      const g=gain(a);
      if(g>.02){
        nextHorn=t+1.5;
        tone(365,.23,.125*g,'sawtooth',1400);tone(462,.21,.1*g,'triangle');
        break;
      }
    }
    if(t<nextMix)return;
    nextMix=t+.05;
    ramp(bus.gain,1,.04);
    let crowd=0,motors=0,brakes=0;
    if(!indoors){
      for(const w of life.walkers)if(!w.down)crowd+=gain(w)*(w.chat?1:.28);
      for(const a of life.cars){
        const g=gain(a);
        motors+=g*Math.min(1,.16+a.v/13);
        if(a.brake)brakes+=g*Math.min(1,a.v/8);

      }
    }
    const slip=c?Math.min(1,Math.abs(c.side||0)/5):0;
    const local=c?gain(c):0;
    if(c?.braking)brakes+=local*Math.min(1,Math.abs(c.v)/8);
    ramp(beds[0].volume.gain,raining?(indoors ? .008 : .057):0,.25);
    ramp(beds[1].volume.gain,.15*Math.min(1,crowd));
    ramp(beds[1].filter.frequency,420+95*Math.sin(t*8)+74*Math.sin(t*17));
    ramp(beds[2].volume.gain,.72*slip*local);
    ramp(beds[2].filter.frequency,810+465*slip+55*Math.sin(42*t));
    ramp(beds[3].volume.gain,.12*Math.min(1,brakes));
    ramp(beds[4].volume.gain,.23*Math.min(1,motors));
  }
  function silence(engineOnly=false) {
    if(!engineOnly&&bus&&ctx.state!=='closed'){ramp(bus.gain,0,.018);nextMix=0}
    if (engine && ctx.state !== 'closed') ramp(engine.volume.gain, 0, 0.025);
  }
  function tone(hz, duration, gain, type = 'sine', cutoff = 2200) {
    if (!ctx || ctx.state !== 'running') return;
    const osc = ctx.createOscillator(), amp = ctx.createGain(), filter = ctx.createBiquadFilter();
    const t = ctx.currentTime;
    osc.type = type;
    osc.frequency.value = hz;
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;
    amp.gain.setValueAtTime(0.0001, t);
    amp.gain.exponentialRampToValueAtTime(gain, t + Math.min(0.025, duration / 3));
    amp.gain.setValueAtTime(gain, t + duration * 0.68);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(filter);
    filter.connect(amp);
    amp.connect(ctx.destination);
    osc.onended = () => { osc.disconnect(); filter.disconnect(); amp.disconnect(); };
    osc.start(t);
    osc.stop(t + duration + 0.015);
  }
  async function horn(model = 1) {
    if (!(await unlock())) return false;
    const bike = model >= 12;
    tone(bike ? 480 : 392, 0.42, 0.20, 'sawtooth', 1850);
    tone(bike ? 570 : 494, 0.42, 0.15, 'triangle', 1850);
    return true;
  }
  return { unlock, update, silence, horn, tone, street, crash };
}
