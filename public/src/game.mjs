import { createGrass } from './grass.mjs';
import { createTrees } from './trees.mjs';
import { streetscape, clearSite, skidPool, lampLevel } from './streetscape.mjs';
import { trail as salTrail, bend, nearTrail, treeContact, growForest } from './forest.mjs';
import { trailWater, optics } from './optics.mjs';
import { crewTraffic, streetPacket } from './crew-traffic.mjs';
import { furnishHome } from './home.mjs';
import { venues, buildVenue, venueContact } from './venues.mjs';
import { signIn } from './cloud.mjs';
import { trials, showTrial, endings } from './shunya.mjs';
import { migrateStory, chapters, fresh as freshCareer, objective, complete, spend, unlock, forecast, alertPolice, pursuit } from './career.mjs';
import { bridgeJoins, splitDeck, upperRise, joinDeckEdges } from './bridge-layout.mjs';
import { clearApproaches, alignMedians } from './median-layout.mjs';
import { ratuShops, deshpran, freshWay, deshpranWay, shaniWay } from './ratu-shops.mjs';
import { addStreetLabels, streetNames, applySurveyLabels, searchAlias, mapFeatures, extraRoads } from './street-names.mjs';
import { chowkRoads, chowkSeeds, addChowks } from './chowks.mjs';
import { directions, edgeRoads } from './chowk-directions.mjs';
import { kantatoliFlyover, streetWidths } from './corridors.mjs';
import { contourFixes, businessIDs, fuelStops, roadNames, buildingUses, buildingContours } from './city-data.mjs';
import { integrate, rebound, resetMotion, handling } from './drive.mjs';
import { CARCOL, createGarage } from './vehicles.mjs';
import { atmosphere, qualitySettings } from './atmosphere.mjs';
import { project, placePickups, roadRouter, traceRoute, drawGuidance, cameraFraction } from './navigation.mjs';
import { setupGarage, setupControls } from './interface.mjs';
import { createRig, copyRig } from './characters.mjs';
import { connectPlayers } from './multiplayer.mjs';
import { createVehicleAudio } from './vehicle-audio.mjs';
import { createStreetLife, trafficContact } from './street-life.mjs';
import { createStreetView, drawStreetLife } from './street-view.mjs';
import { isMajorRoad, medianAtLevel, medianRuns, medianContact, nearFootprint, clearCantilever, findRoadsidePosition, signalLayout, signalPositions } from './roadside.mjs';

const vehicleAudio = createVehicleAudio();
// A pointer-up/click or keyboard event unlocks audio on touch and desktop browsers.
for (const event of ['pointerup', 'click', 'keydown'])
  window.addEventListener(event, () => { void vehicleAudio.unlock(); }, { capture: true, passive: true });
document.addEventListener('visibilitychange', () => { if (document.hidden) vehicleAudio.silence(); });

var $ = function (id) {
  return document.getElementById(id);
};
var PI = Math.PI;
function clamp(v, a, b) {
  return v < a ? a : v > b ? b : v;
}
function mulberry(a) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    var t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function lerpAngle(a, b, t) {
  return a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;
}
function fmt(s) {
  s = Math.floor(s);
  return Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2);
}

/* ================= renderer ================= */
const lowMemory=navigator.deviceMemory<=4;
var cv = $('c');
var renderer = null,
  flat = null;
try {
  renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: !lowMemory, stencil: true });
  renderer.setPixelRatio(
    Math.min(window.devicePixelRatio || 1, lowMemory ? .82 : matchMedia('(pointer:coarse)').matches ? 1.25 : 1.65)
  );
} catch (err) {
  renderer = null;
  // A partially initialized WebGL canvas cannot switch context types.
  var fresh = cv.cloneNode(false);
  cv.replaceWith(fresh);
  cv = fresh;
  flat = cv.getContext('2d');
  var notice = document.createElement('p');
  notice.textContent = '2D mode · Orange = objective, yellow = vehicle';
  document.body.classList.add('flat');
  $('styleRow').hidden = $('qualityField').hidden = $('paints').hidden = true;
  $('play').before(notice);
}
var scene = new THREE.Scene();
async function readModel(path){
  if(window.ranchiAssets)return embeddedFile(path).buffer;
  const response=await fetch(path);
  if(!response.ok)throw Error(path+' '+response.status);
  return response.arrayBuffer();
}
const trees=renderer?createTrees(scene,readModel):null;
scene.background = new THREE.Color(0xb7d1dc);
scene.fog = new THREE.Fog(0xb7d1dc, 90, 820);
var camera = new THREE.PerspectiveCamera(62, 1, 0.085, 2200);
function resize() {
  if (flat) {
    cv.width = innerWidth;
    cv.height = innerHeight;
    return;
  }
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();
scene.add(new THREE.HemisphereLight(0xe1edff, 0xa18b75, 0.82));
var shadow = new THREE.Mesh(
  new THREE.CircleGeometry(1, 32),
  new THREE.MeshBasicMaterial({ color: 0x15101a, transparent: true, opacity: 0.38, depthWrite: false })
);
shadow.rotation.x = -PI / 2;
scene.add(shadow);
var moon = new THREE.DirectionalLight(0xffdfb6, 0.77);
moon.position.set(-80, 120, 60);
scene.add(moon);

function canvasTex(w, h, draw) {
  var c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'));
  var t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}
var trng = mulberry(3),
  lit = [];
for (var li = 0; li < 16; li++) lit.push(trng() < 0.5);
// One atlas for apartment, brick, plaster and curtain-wall facades.
const wallMat = new THREE.MeshLambertMaterial({
  side: THREE.DoubleSide,
  vertexColors: true,
  map: canvasTex(1024, 1024, (g) => {
    for (let i = 0; i < 8; i++) {
      g.save();
      g.translate((i % 4) * 256, Math.floor(i / 4) * 512);
      g.fillStyle = ['#eddfca', '#bc7354', '#60889e', '#bab8aa', '#f3cb94', '#e6e5db', '#84a4a6', '#9e887b'][i];
      g.fillRect(0, 0, 256, 512);
      for (let y = 0; y < 512; y += 128) {
        if (i === 1 || i === 7) {
          g.fillStyle = '#ffffff35';
          for (let k = 0; k < 128; k += 9) {
            g.fillRect(0, y + k, 256, 1);
            for (let x = (k % 2) * 10; x < 256; x += 21) g.fillRect(x, y + k, 1, 9);
          }
        }
        let n = (i % 3) + 2,
          w = 256 / n,
          gap = i === 2 ? 2 : i === 4 ? 24 : 13;
        for (let j = 0; j < n; j++) {
          let x = j * w + gap,
            W = w - 2 * gap,
            Y = y + (i === 2 ? 2 : 21),
            H = i === 2 ? 124 : i % 2 ? 68 : 88;
          g.fillStyle = '#273338';
          g.fillRect(x - 3, Y - 3, W + 6, H + 6);
          let gradient = g.createLinearGradient(x, Y, x + W, Y + H);
          gradient.addColorStop(0, '#aac7d5');
          gradient.addColorStop(0.41, '#547688');
          gradient.addColorStop(1, '#192d3a');
          g.fillStyle = trng() < 0.12 ? '#ffd598' : gradient;
          g.fillRect(x, Y, W, H);
          g.fillStyle = '#273338';
          g.fillRect(x + W * 0.5, Y, 2, H);
          g.fillRect(x, Y + H * 0.27, W, 2);
          if (i !== 2) {
            g.fillStyle = '#fff5df';
            g.fillRect(x - 6, Y + H + 3, W + 12, 5);
            g.fillStyle = '#0003';
            g.fillRect(x - 6, Y + H + 8, W + 12, 5);
          }
        }
        if (i === 0 || i === 5) {
          g.fillStyle = '#39454c';
          g.fillRect(0, y + 85, 256, 5);
          for (let x = 0; x < 256; x += 10) g.fillRect(x, y + 87, 2, 37);
        }
        g.fillStyle = '#25293866';
        g.fillRect(0, y + 122, 256, 5);
      }
      g.restore();
    }
  })
});
const shops = ['किराना · GENERAL STORE','दवाइयाँ · PHARMACY','मिठाई · SWEETS','चाय · TEA',
  'फल · FRUIT','किताबें · BOOKS','मोबाइल · MOBILE','कपड़े · TEXTILES',
  'दर्जी · TAILOR','फूल · FLOWERS','बेकरी · BAKERY','नाश्ता · SNACKS',
  'चश्मे · OPTICS','दूध · DAIRY','जूते · SHOES',''];
const shopMat = new THREE.MeshBasicMaterial({
  map: canvasTex(2048, 2048, (g) => {
    shops.forEach((name, i) => {
      g.save();
      g.translate((i % 4) * 512, (i >> 2) * 512);
      g.fillStyle = '#20282c';
      g.fillRect(0, 0, 512, 512);
      g.fillStyle = ['#9d3824', '#173a45', '#185347', '#343039', '#684429'][i % 5];
      g.fillRect(0, 0, 512, 126);
      g.fillStyle = '#fff3cf';
      g.textAlign = 'center';
      g.font = 'bold 51px sans-serif';
      g.fillText(name,256,83,484);
      for (let j = 0; j < 6; j++) {
        let x = 6 + 84 * j;
        g.fillStyle = j === 2 || j === 3 ? '#294153' : '#446073';
        g.fillRect(x, 142, 79, 343);
        for (let y = 235; y < 480 && j !== 2 && j !== 3; y += 76) {
          for (let k = 0; k < 6; k++) {
            g.fillStyle = ['#b88755', '#73988a', '#ccbdaa'][Math.floor(trng() * 3)];
            g.fillRect(x + 13 * k, y - 25, 10, 25);
          }
          g.fillStyle = '#19252d';
          g.fillRect(x, y, 78, 10);
        }
        g.fillStyle = '#cbefff25';
        g.fillRect(x, 146, 22, 332);
      }
      g.fillStyle = '#ffe1a2';
      g.fillRect(0, 130, 512, 6);
      g.fillRect(244, 298, 4, 63);
      g.fillRect(264, 298, 4, 63);
      g.restore();
    });
  })
});
var roofMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
var roadMat = new THREE.MeshBasicMaterial({
  vertexColors: true,
  side: THREE.DoubleSide,
  polygonOffset: true,
  polygonOffsetFactor: -2,
  polygonOffsetUnits: -2
});
// City lakes share a wave field and one planar reflection, separate from trail puddles.
const lakeGroup = new THREE.Group(), lakeSurfaces = [];
const lakeY = -.16, bankY = -.02;
const lakeU = {
  seconds:{value:0}, rainfall:{value:0}, daylight:{value:1}, level:{value:1},
  haze:{value:scene.fog.color}, rangeFog:{value:new THREE.Vector2()},
  normalField:{value:null}, reflected:{value:null}, mirrorVP:{value:new THREE.Matrix4()}
};
const lakeMirror = new THREE.PerspectiveCamera(), lakeDir = new THREE.Vector3();
const lakeView = new THREE.Frustum(), lakePV = new THREE.Matrix4();
let lakeTarget;
function waveField(){
  // Periodic value noise. Store the two derivatives in RG, height in B.
  const n=128, h=new Float32Array(n*n), bytes=new Uint8Array(n*n*4);
  const random=mulberry(2149), smooth=x=>x*x*(3-2*x);
  for(const k of [4,8,16,32]){
    const grid=Float32Array.from({length:k*k},()=>random()-.5);
    const at=(x,y)=>grid[(x%k)+k*(y%k)];
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){
      const u=x*k/n,v=y*k/n,i=Math.floor(u),j=Math.floor(v);
      const a=smooth(u-i),b=smooth(v-j);
      h[x+n*y]+=4/k*((1-b)*((1-a)*at(i,j)+a*at(i+1,j))+b*((1-a)*at(i,j+1)+a*at(i+1,j+1)));
    }
  }
  const height=(x,y)=>h[(x&127)+n*(y&127)];
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const i=(x+n*y)*4;
    bytes[i]=clamp(128+620*(height(x-1,y)-height(x+1,y)),0,255);
    bytes[i+1]=clamp(128+620*(height(x,y-1)-height(x,y+1)),0,255);
    bytes[i+2]=128+124*height(x,y);
    bytes[i+3]=255;
  }
  const t=new THREE.DataTexture(bytes,n,n,THREE.RGBAFormat);
  t.wrapS=t.wrapT=THREE.RepeatWrapping;
  t.magFilter=THREE.LinearFilter;
  t.minFilter=THREE.LinearMipmapLinearFilter;
  t.generateMipmaps=t.needsUpdate=true;
  return t;
}
function shoreField(p,geo){
  // Nested strokes measure distance to the actual outline, including concave bays.
  geo.computeBoundingBox();
  const {min,max}=geo.boundingBox,w=max.x-min.x,h=max.y-min.y;
  const scale=Math.min(6,508/Math.max(w,h));
  const offset=new THREE.Vector2(min.x-2/scale,-max.y-2/scale);
  const size=Math.max(1,Math.min(20,.23*Math.min(w,h)));
  const canvas=document.createElement('canvas');
  canvas.width=Math.ceil(w*scale)+4;
  canvas.height=Math.ceil(h*scale)+4;
  const c=canvas.getContext('2d',{willReadFrequently:true});
  c.fillStyle='white';
  c.fillRect(0,0,canvas.width,canvas.height);
  c.lineJoin='round';
  c.beginPath();
  for(let i=0;i<p.length;i+=2)c.lineTo((p[i]-offset.x)*scale,(p[i+1]-offset.y)*scale);
  c.closePath();
  for(let i=32;i>0;i--){
    const v=Math.round(255*(i-1)/32);
    c.strokeStyle='rgb('+v+','+v+','+v+')';
    c.lineWidth=2*i/32*size*scale;
    c.stroke();
  }
  const t=new THREE.CanvasTexture(canvas);
  t.flipY=t.generateMipmaps=false;
  t.minFilter=THREE.LinearFilter;
  return {shore:{value:t},shoreSize:{value:size},originXZ:{value:offset},
    uvScale:{value:new THREE.Vector2(scale/canvas.width,scale/canvas.height)}};
}
function lakeMaterial(fields,full){
  return new THREE.ShaderMaterial({
    uniforms:{...lakeU,...fields},defines:full?{PLANAR:1}:{},
    transparent:true,depthWrite:false,side:THREE.DoubleSide,
    vertexShader:`
      varying vec3 world;
      void main(){
        vec4 w=modelMatrix*vec4(position,1.);
        world=w.xyz;
        gl_Position=projectionMatrix*viewMatrix*w;
      }`,
    fragmentShader:`
      varying vec3 world;
      uniform sampler2D normalField,shore;
      uniform vec2 originXZ,uvScale,rangeFog;
      uniform float shoreSize,seconds,rainfall,daylight,level;
      uniform vec3 haze;
      #ifdef PLANAR
        uniform sampler2D reflected;
        uniform mat4 mirrorVP;
      #endif
      vec2 drops(vec2 p,float t){
        vec2 id=floor(p),d=fract(p)-.5;
        vec3 seed=fract(id.xyx*vec3(.1031,.11369,.13787));
        seed+=dot(seed,seed.yzx+19.19);
        seed=fract((seed.xxy+seed.yzz)*seed.zyx);
        d+=(seed.xy-.5)*.32;
        float age=fract(t*1.51+seed.z),r=length(d),x=r-age*.32;
        return d/max(.01,r)*sin(x*115.)*exp(-abs(x)*43.)*(1.-age);
      }
      void main(){
        vec2 p=world.xz;
        float t=seconds,dist=distance(cameraPosition,world);
        vec3 V=normalize(cameraPosition-world);
        vec3 a=texture2D(normalField,p/12.+vec2(.018,-.013)*t).rgb;
        vec2 slope=(a.rg-.5)*.21;
        slope+=(texture2D(normalField,p.yx/5.+vec2(-.024,.019)*t).gr-.5)*.12;
        #ifdef PLANAR
          slope+=(texture2D(normalField,p/1.9+vec2(.035,.027)*t).rg-.5)*.065;
        #endif
        float rim=0.;
        if(rainfall>.0 && dist<45.){
          vec2 ring=drops(p*1.6,t);
          #ifdef PLANAR
            ring+=drops(p.yx*2.1+.37,t*.89);
          #endif
          ring*=1.-smoothstep(14.,45.,dist);
          rim=.21*length(ring);
          slope+=.29*ring;
        }
        vec3 N=normalize(vec3(slope.x,1.,slope.y));
        vec3 R=reflect(-V,N);
        float F=.035+.94*pow(1.-clamp(dot(N,V),0.,1.),5.);
        float depth=texture2D(shore,(p-originXZ)*uvScale).r;
        float edge=depth*shoreSize;
        vec3 base=mix(vec3(.32,.34,.176),vec3(.018,.143,.158),smoothstep(.0,.96,depth));
        base*=level*(.86+.27*a.b);
        vec3 sky=mix(haze,vec3(.29,.58,.81)*level,smoothstep(.0,.65,R.y));
        #ifdef PLANAR
          vec4 clip=mirrorVP*vec4(world,1.);
          vec2 uv=.5+.5*clip.xy/max(.001,clip.w)+slope*vec2(.103,.17);
          vec2 border=min(uv,1.-uv);
          vec3 image=texture2D(reflected,clamp(uv,0.,1.)).rgb;
          float weight=smoothstep(.0,.012,min(border.x,border.y));
          sky=mix(sky,image,weight);
          // Keep warm lamp streaks visible against the dark night sky.
          sky+=weight*(1.-daylight)*max(image-vec3(.42,.37,.31),vec3(0.))*vec3(1.4,1.,.58);
        #endif
        vec3 col=mix(base,sky,F)+vec3(rim*level);
        float glint=clamp(dot(R,normalize(vec3(-25.,31.,18.))),0.,1.);
        vec3 disk=mix(vec3(.62,.78,1.),vec3(1.,.88,.62),daylight);
        col+=disk*(.12*pow(glint,55.)+1.18*pow(glint,950.))*(1.-.85*rainfall);
        float wash=.5+.5*cos(edge*6.-t*1.45+5.*a.b);
        col+=vec3(.43,.49,.45)*level*(1.-smoothstep(.0,1.7,edge))*wash*wash;
        float fog=smoothstep(rangeFog.x,rangeFog.y,dist);
        float alpha=mix(.55,.94,smoothstep(.0,.9,depth));
        gl_FragColor=vec4(mix(col,haze,fog),mix(alpha,1.,max(F,fog)));
      }`
  });
}
const lakeMask = new THREE.MeshBasicMaterial({
  side:THREE.DoubleSide,colorWrite:false,depthWrite:false,depthTest:false,
  stencilWrite:true,stencilRef:1,stencilFunc:THREE.AlwaysStencilFunc,stencilZPass:THREE.ReplaceStencilOp
});
const lakeSoil = new THREE.MeshLambertMaterial({color:0x625c40,side:THREE.DoubleSide});
function addLake(p){
  const shape=new THREE.Shape(), walls=[];
  for(let i=0;i<p.length;i+=2){
    const j=(i+2)%p.length,x=p[i],z=p[i+1],u=p[j],v=p[j+1];
    shape[i?'lineTo':'moveTo'](x,-z);
    walls.push(x,bankY,z,u,bankY,v,x,-.8,z, x,-.8,z,u,bankY,v,u,-.8,v);
  }
  const geo=new THREE.ShapeGeometry(shape);
  if(!geo.index.count)return;
  const bank=new THREE.BufferGeometry();
  bank.setAttribute('position',new THREE.Float32BufferAttribute(walls,3));
  bank.computeVertexNormals();
  const basin=new THREE.Object3D();
  lakeGroup.add(basin);
  basin.add(new THREE.Mesh(bank,lakeSoil));
  function sheet(mat,y,order){
    const mesh=new THREE.Mesh(geo,mat);
    mesh.rotation.x=-PI/2;
    mesh.position.y=y;
    mesh.renderOrder=order;
    basin.add(mesh);
    return mesh;
  }
  sheet(lakeMask,bankY,-10);
  sheet(lakeSoil,-.8,0);
  const surface=sheet(lakeSoil,lakeY,-1);
  surface.updateMatrixWorld();
  const bounds=new THREE.Box3().setFromObject(basin);
  lakeSurfaces.push({basin,bounds,surface,p});
}
function drawLakes(now){
  if(!lakeSurfaces.length)return;
  camera.updateMatrixWorld();
  lakePV.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
  lakeView.setFromProjectionMatrix(lakePV);
  const high=quality==='high';
  let visible=false;
  for(const lake of lakeSurfaces){
    const {basin,bounds,surface,p}=lake;
    basin.visible=lakeView.intersectsBox(bounds);
    if(!basin.visible)continue;
    if(!lake.simple){
      const fields=shoreField(p,surface.geometry);
      lake.simple=lakeMaterial(fields,false);
      lake.full=lakeMaterial(fields,true);
    }
    surface.material=high?lake.full:lake.simple;
    if(bounds.distanceToPoint(camera.position)<scene.fog.far)visible=true;
  }
  if(!high&&lakeTarget){
    lakeTarget.dispose();
    lakeTarget=lakeU.reflected.value=null;
  }
  lakeU.haze.value=scene.fog.color;
  lakeU.seconds.value=now*.001;
  lakeU.rainfall.value=Number(conditions==='Rain');
  lakeU.level.value=started?moon.intensity/.77:1;
  lakeU.rangeFog.value.set(scene.fog.near,scene.fog.far);
  if(!high||!visible)return;
  if(!lakeTarget)lakeTarget=new THREE.WebGLRenderTarget(512,320,{minFilter:THREE.LinearFilter});
  lakeU.reflected.value=lakeTarget.texture;
  lakeMirror.copy(camera);
  lakeMirror.position.y=2*lakeY-camera.position.y;
  camera.getWorldDirection(lakeDir);
  lakeDir.y*=-1;
  lakeMirror.up.set(0,1,0).applyQuaternion(camera.quaternion);
  lakeMirror.up.y*=-1;
  lakeMirror.lookAt(lakeDir.add(lakeMirror.position));
  lakeMirror.updateMatrixWorld();
  lakeU.mirrorVP.value.multiplyMatrices(lakeMirror.projectionMatrix,lakeMirror.matrixWorldInverse);
  const target=renderer.getRenderTarget(),shadows=renderer.shadowMap.autoUpdate,shown=ground.visible;
  try{
    lakeGroup.visible=ground.visible=renderer.shadowMap.autoUpdate=false;
    renderer.setRenderTarget(lakeTarget);
    renderer.render(scene,lakeMirror);
  }finally{
    renderer.setRenderTarget(target);
    renderer.shadowMap.autoUpdate=shadows;
    ground.visible=shown;
    lakeGroup.visible=true;
  }
}
var ground = new THREE.Mesh(
  new THREE.PlaneGeometry(6000, 6000, 96, 96),
  new THREE.MeshLambertMaterial({ color: 0x2a3a2d })
);
ground.rotation.x = -PI / 2;
const matchReducedMotion=matchMedia('(prefers-reduced-motion: reduce)').matches;
const compact = matchMedia('(pointer:coarse)').matches;
if (renderer) {
  renderer.localClippingEnabled = true;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  moon.castShadow = true;
  moon.shadow.mapSize.setScalar(compact ? 512 : 1024);
  Object.assign(moon.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 1, far: 110 });
  moon.shadow.camera.updateProjectionMatrix();
  moon.shadow.normalBias = 0.017;
  moon.shadow.bias = -0.00025;
  scene.add(moon.target);
  ground.receiveShadow = true;
  shadow.material.opacity = 0.14;
  const noise = mulberry(232);
  const asphalt = canvasTex(512, 512, (c) => {
    c.fillStyle = '#ededec';
    c.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 1000; i++) {
      c.fillStyle = noise() < 0.5 ? '#49381e07' : '#ffffff0c';
      c.beginPath();
      c.ellipse(noise() * 512, noise() * 512, noise() * 45, noise() * 23, noise() * 3, 0, PI * 2);
      c.fill();
    }
    for (let i = 0; i < 102000; i++) {
      c.fillStyle = noise() < 0.5 ? '#ffffff55' : '#141b242e';
      c.fillRect(noise() * 512, noise() * 512, 1.1, 1.1);
    }
  });
  asphalt.anisotropy = 4;
  const grain=asphalt.image.getContext('2d');
  for(let n=0;n<16;n++){
    grain.strokeStyle='#30291e36';grain.lineWidth=1.2;
    let x=noise()*512,y=noise()*512;
    grain.beginPath();grain.moveTo(x,y);
    for(let j=0;j<7;j++)grain.lineTo(x+=noise()*9-3,y+=noise()*6);
    grain.stroke();
  }
  roadMat = new THREE.MeshLambertMaterial({
    vertexColors: true,
    map: asphalt,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2
  });
}
scene.add(ground);
const skyUpdate = renderer ? atmosphere(scene, ground, canvasTex, mulberry(184)) : null;

/* ================= map data ================= */
/* format: {roads:[[cls,ring,[x,z,x,z..]]], water:[[x,z,..]], buildings:[[h,[x,z,..]]], places:[{name,x,z,kind}]}
   cls 0 trunk/motorway, 1 primary, 2 secondary, 3 tertiary, 4 minor. x east, z south, meters. */
function demoMap() {
  var r = mulberry(5),
    roads = [],
    buildings = [],
    water = [],
    places = [];
  var RL = [-180, -120, -60, 0, 60, 120, 180],
    BC = [-150, -90, -30, 30, 90, 150];
  RL.forEach(function (c) {
    var e = c === 0 ? 300 : 190,
      cls = c === 0 ? 1 : 2;
    roads.push([cls, 0, [c, -e, c, e]]);
    roads.push([cls, 0, [-e, c, e, c]]);
  });
  var ring = [];
  for (var i = 0; i <= 72; i++) {
    var a = (i / 72) * PI * 2;
    ring.push(Math.cos(a) * 300, Math.sin(a) * 300);
  }
  roads.push([0, 1, ring]);
  var skip = { '-90,90': 1, '90,-90': 1, '150,90': 1, '-150,-90': 1 };
  BC.forEach(function (cx) {
    BC.forEach(function (cz) {
      if (skip[cx + ',' + cz]) return;
      for (var a = 0; a < 2; a++)
        for (var b = 0; b < 2; b++) {
          if (r() < 0.14) continue;
          var w = 13 + r() * 6,
            d = 13 + r() * 6,
            h = 8 + r() * 26,
            x = cx + (a ? 10.5 : -10.5) + (r() - 0.5) * 3,
            z = cz + (b ? 10.5 : -10.5) + (r() - 0.5) * 3;
          buildings.push([
            h,
            [x - w / 2, z - d / 2, x + w / 2, z - d / 2, x + w / 2, z + d / 2, x - w / 2, z + d / 2]
          ]);
        }
    });
  });
  var lake = [];
  for (var k = 0; k < 32; k++) {
    var an = (k / 32) * PI * 2;
    lake.push(-90 + Math.cos(an) * 21, 90 + Math.sin(an) * 21);
  }
  water.push(lake);
  places = [
    { name: 'Albert Ekka Chowk', x: 0, z: 0, kind: 'chowk' },
    { name: 'Firayalal Chowk', x: -60, z: 0, kind: 'chowk' },
    { name: 'Ranchi Lake', x: -90, z: 90, kind: 'lake' },
    { name: 'Pahari Mandir', x: 90, z: -90, kind: 'temple' },
    { name: 'Jagannath Mandir', x: 150, z: 90, kind: 'temple' },
    { name: 'Morabadi Maidan', x: -150, z: -90, kind: 'park' }
  ];
  return { demo: true, roads: roads, water: water, buildings: buildings, places: places };
}
// Microsoft Global ML Building Footprints. See blocks/license.txt.
// Quarter-metre delta coordinates, grouped in 250 m cells. Only decode nearby cells.

const blocks = new Map(),
  decoded = new Map(),
  bizCells = new Map();
function embeddedFile(name) {
  const b64 = window.ranchiAssets[name];
  if (!b64) throw Error('Missing embedded asset ' + name);
  const data = atob(b64),
    buf = new Uint8Array(data.length);
  for (let i = 0; i < data.length; i++) buf[i] = data.charCodeAt(i);
  delete window.ranchiAssets[name];
  return buf;
}
async function blockAsset(name, size) {
  const file = 'blocks/' + name + '.bin';
  const bytes = window.ranchiAssets ? embeddedFile(file) : new Uint8Array(await (await fetch(file)).arrayBuffer());
  if (bytes.length !== size) throw Error('Unexpected asset size: ' + name);
  return bytes;
}
// v15 cell offsets (uint32 LE) followed by half-metre samples, zero for unknown.
let heights;
const cellCount = 4459, footprintCount = 179987, osmCount = 2940;
async function loadHeights() {
  const bytes = await blockAsset('heights', cellCount * 4 + footprintCount + osmCount);
  heights = bytes.subarray(cellCount * 4);
  return new DataView(bytes.buffer, 0, cellCount * 4);
}
function applyHeights(m) {
  if (!heights || m.buildings.length !== osmCount) return;
  const byOutline = new Map();
  for (const site of m.sites || []) if (site[5]) byOutline.set(site[5].join(','), site);
  m.buildings.forEach((b, i) => {
    const h = heights[footprintCount + i] / 2;
    if (!h) return;
    const site = byOutline.get(b[1].join(','));
    if (site && (site[6] || site[3] === 'mall')) return;
    b[0] = h;
    if (site) site[6] = h;
  });
}
async function loadBlocks() {
  const offsets = loadHeights().catch(console.warn);
  const parts = await Promise.all(
    Array.from({ length: 17 }, async (_, i) => {
      const file = 'blocks/v15-' + String(i).padStart(2, '0');
      if (window.ranchiAssets) return embeddedFile(file);
      let r = await fetch(file, {cache: 'force-cache'});
      if (!r.ok) throw Error('Missing footprint file ' + i);
      return new Uint8Array(await r.arrayBuffer());
    })
  );
  let bytes = new Uint8Array(2469973),
    p = 0;
  for (let b of parts) {
    bytes.set(b, p);
    p += b.length;
  }
  if (p !== bytes.length) throw Error('Incomplete footprints');
  let v = new DataView(bytes.buffer), index = await offsets;
  for (p = 0; p < v.byteLength; ) {
    let x = v.getInt8(p),
      z = v.getInt8(p + 1),
      n = v.getUint32(p + 2, true);
    p += 6;
    const cell = new DataView(bytes.buffer, p, n);
    cell.first = index?.getUint32(blocks.size * 4, true);
    blocks.set(ck(x, z), cell);
    p += n;
  }
}
// Clip only the street-facing part of a footprint. The same vertices drive collisions.
let facingShops = [];
function roadSetback(points) {
  for (const shop of facingShops) {
    if (inPoly(points,shop.x,shop.z)) return [];
    for (let i=0;i<points.length;i+=2)
      if (nearFootprint(points[i],points[i+1],.45,shop)) return [];
  }
  let p=points;
  const roads=new Set();
  // Keep the shop row and the temple approach free of duplicate footprints.
  // Reserve the Indian Oil forecourt and rear service block.
  if(inPoly(p,-460,-3989))return [];
  for(let i=0;i<p.length;i+=2){
    const x=p[i]+459.14,z=p[i+1]+3992.33;
    const along=.982*x+.189*z,back=-.189*x+.982*z;
    if(Math.abs(along)<10.8 && back>-7.3 && back<13.4)return [];
  }
  const row={x1:-365,z1:-4023.5,x2:-393,z2:-4029.7};
  const steps={x1:201.7,z1:-3605.5,x2:112.3,z2:-3459.7};
  for(let k=0;k<p.length;k+=2) {
    if(distanceTo(row,p[k],p[k+1])<4 || distanceTo(steps,p[k],p[k+1])<3.1)return [];
  }
  if(inPoly(p,-380,-4026.8))return [];
  for(let i=0;i<p.length;i+=2) {
    const j=(i+2)%p.length, count=Math.max(1,Math.ceil(Math.hypot(p[i]-p[j],p[i+1]-p[j+1])/8));
    for(let k=0;k<count;k++){
      const x=p[i]+(p[j]-p[i])*k/count,z=p[i+1]+(p[j+1]-p[i+1])*k/count;
      for(const r of nearby(x,z))if(r.y1==null && distanceTo(r,x,z)<r.width/2+3.3)roads.add(r);
    }
  }
  for(const r of roads) {
    const L=Math.hypot(r.x2-r.x1,r.z2-r.z1);
    if(L<.01)continue;
    const dx=(r.x2-r.x1)/L,dz=(r.z2-r.z1)/L;
    let cx=0,cz=0;
    for(let i=0;i<p.length;i+=2){cx+=p[i];cz+=p[i+1];}
    cx*=2/p.length;cz*=2/p.length;
    const t=clamp((cx-r.x1)*dx+(cz-r.z1)*dz,0,L);
    const X=r.x1+dx*t,Z=r.z1+dz*t,d=Math.hypot(cx-X,cz-Z);
    if(d<.001)return [];
    const clearance=r.width/2+(r.serviceSide?1:2.95);
    const f=i=>((p[i]-X)*(cx-X)+(p[i+1]-Z)*(cz-Z))/d-clearance;
    const out=[];
    for(let i=0;i<p.length;i+=2){
      const j=(i+2)%p.length,a=f(i),b=f(j);
      if(a>=0)out.push(p[i],p[i+1]);
      if((a>=0)!==(b>=0))out.push(p[i]+(p[j]-p[i])*a/(a-b),p[i+1]+(p[j+1]-p[i+1])*a/(a-b));
    }
    if(out.length<6)return [];
    p=out;
  }
  return p;
}
function markFlyoverSides(){
  for(const group of segs.values())for(const s of group){
    if(s.y1!=null || s.ring)continue;
    const x=(s.x1+s.x2)/2,z=(s.z1+s.z2)/2;
    const dx=s.x2-s.x1,dz=s.z2-s.z1,L=Math.hypot(dx,dz);
    for(const r of nearby(x,z)){
      if(r.y1==null || r.ring || Math.min(r.y1,r.y2)<1.5)continue;
      const X=r.x2-r.x1,Z=r.z2-r.z1;
      if(Math.abs(dx*X+dz*Z)<.93*L*Math.hypot(X,Z) || distanceTo(r,x,z)>17)continue;
      s.serviceSide=Math.sign((r.x1-x)*(-dz)+(r.z1-z)*dx)||1;
      r.pillarStrip=true;
      break;
    }
  }
}
function buildingsAt(i, j) {
  const k = ck(i, j),
    v = blocks.get(k),
    base = bmap.get(k) || [];
  if (!v) return base;
  if (decoded.has(k)) return decoded.get(k);
  const list = base.slice();
  let sample = v.first;
  let p = 0;
  function delta() {
    let n = v.getInt8(p++);
    if (n !== -128) return n;
    p += 2;
    return v.getInt16(p - 2, true);
  }
  while (p < v.byteLength) {
    let start = p,
      n = v.getUint8(p++),
      x = v.getInt16(p, true) / 4 + i * CH,
      z = v.getInt16(p + 2, true) / 4 + j * CH;
    p += 4;
    let pts = [x, z],
      x0 = x,
      x1 = x,
      z0 = z,
      z1 = z;
    for (let t = 1; t < n; t++) {
      x += delta() / 4;
      z += delta() / 4;
      pts.push(x, z);
      x0 = Math.min(x, x0);
      x1 = Math.max(x, x1);
      z0 = Math.min(z, z0);
      z1 = Math.max(z, z1);
    }
    const height = heights?.[sample++] / 2;
    pts = roadSetback(contourFixes[k + ',' + start] || pts);
    if (!pts.length) continue;
    const xs=pts.filter((_,i)=>!(i%2)), zs=pts.filter((_,i)=>i%2);
    x0=Math.min(...xs); x1=Math.max(...xs); z0=Math.min(...zs); z1=Math.max(...zs);
    if (squares.some((q) => Math.hypot(q.x - clamp(q.x, x0, x1), q.z - clamp(q.z, z0, z1)) < q.radius + 6))
      continue;
    let seed = Math.abs(Math.floor(x0 * 337 + z0 * 159)),
      area = (x1 - x0) * (z1 - z0);
    let levels = 1 + (seed % (area < 75 ? 2 : area < 240 ? 3 : 5));
    let b = { pts, x0, x1, z0, z1, t: seed % 5, h: height || levels * 3.23 + 0.85, estimated: true };
    for (let a of bizCells.get(k) || []) {
      if (a.x < x0 || a.x > x1 || a.z < z0 || a.z > z1 || !inPoly(pts, a.x, a.z)) continue;
      b.brand = a.name;
      a.signed = true;
      break;
    }
    list.push(b);
  }
  if (decoded.size >= 180) decoded.delete(decoded.keys().next().value);
  decoded.set(k, list);
  return list;
}

function loadMap() {
  if (window.ranchiAssets)
    return Promise.resolve(JSON.parse(new TextDecoder().decode(embeddedFile('ranchi_map.json'))));
  return fetch('ranchi_map.json?survey=261218')
    .then(function (r) {
      if (!r.ok) throw new Error('no map');
      return r.json();
    })
    .then(function (j) {
      j.demo = false;
      return j;
    })
    .catch(function () {
      return demoMap();
    });
}

/* ================= world index ================= */
var CH = 250,
  MAP = null,
  segs = new Map(),
  bmap = new Map(),
  waterPolys = [],
  bounds = { x0: 1e9, x1: -1e9, z0: 1e9, z1: -1e9 };
var ROADW = streetWidths.map((w,i)=>i<=2 ? Math.max(15.5,w) : w),
  ROADY = [0.05, 0.045, 0.04, 0.035, 0.03];
var ROADC = [
  [0.272, 0.272, 0.275],
  [0.239, 0.24, 0.247],
  [0.237, 0.237, 0.243],
  [0.221, 0.225, 0.229],
  [0.209, 0.207, 0.201]
];
function ck(i, j) {
  return i + ',' + j;
}
const streets = new Map();
function nearby(x, z) {
  return streets.get(ck(Math.floor(x / 32), Math.floor(z / 32))) || [];
}
function distanceTo(s, x, z) {
  let dx = s.x2 - s.x1,
    dz = s.z2 - s.z1,
    t = clamp(((x - s.x1) * dx + (z - s.z1) * dz) / (dx * dx + dz * dz || 1), 0, 1);
  return Math.hypot(x - s.x1 - t * dx, z - s.z1 - t * dz);
}
function paved(x, z) {
  return nearby(x, z).some((s) => distanceTo(s, x, z) <= s.width / 2);
}
// UDHD Jharkhand, Ranchi Master Plan 2037, sheet 2, rotated clockwise.
// Approximate digitisation at 100 dpi, 1:36000, tied to Albert Ekka.
function survey(p) {
  return p.map((v, i) => Math.round((v - (i % 2 ? 1489 : 1834)) * 9.144 + (i % 2 ? -2864 : 1578)));
}
const shores = [
  survey([1734, 1482, 1770, 1491, 1772, 1505, 1785, 1518, 1771, 1528, 1764, 1541, 1740, 1535, 1729, 1512]),
  survey([
    1514, 1175, 1571, 1122, 1648, 1079, 1688, 1092, 1716, 1127, 1706, 1149, 1686, 1143, 1664, 1198, 1672, 1225,
    1657, 1261, 1647, 1221, 1610, 1237, 1616, 1197, 1595, 1176, 1535, 1187, 1512, 1200
  ]),
  survey([
    893, 2323, 924, 2301, 956, 2328, 933, 2260, 1006, 2360, 1024, 2359, 1041, 2310, 1014, 2273, 1100, 2280, 1114,
    2221, 1080, 2205, 1088, 2161, 1055, 2140, 1097, 2077, 1127, 2175, 1161, 2170, 1132, 2226, 1117, 2506, 1155,
    2525, 1146, 2557, 1016, 2596, 1038, 2527, 986, 2549, 935, 2523, 970, 2508, 968, 2464, 942, 2453, 903, 2388,
    940, 2390, 944, 2337
  ])
];
// Reference only. These lines never enter the driving or collision graph.
const corridors = [
  [
    992, 1056, 1098, 1036, 1220, 917, 1265, 643, 1324, 540, 1373, 520, 1558, 497, 1840, 528, 2016, 564, 2104, 510,
    2187, 506, 2391, 603, 2576, 649, 2855, 631, 2946, 606, 3045, 675, 3082, 781, 3154, 846, 3295, 914, 3322, 1030,
    3418, 1152, 3366, 1245, 3314, 1410, 3225, 1564, 3102, 1615, 2985, 1619, 2850, 1738, 2723, 1797, 2630, 1875,
    2590, 1991, 2651, 2124, 2765, 2288, 2790, 2508, 2763, 2681, 2714, 2713, 2560, 2684, 2220, 2696, 1994, 2729,
    1802, 2700, 1584, 2783, 1410, 2676, 1124, 2666, 940, 2604, 875, 2508, 873, 2355, 986, 2053, 1010, 1992, 913,
    1894, 873, 1771, 807, 1604, 870, 1301, 852, 1167, 992, 1056
  ],
  [1064, 1915, 1130, 2015, 1265, 2097, 1362, 2085, 1402, 2090, 1464, 2068, 1544, 2113, 1571, 2076, 1640, 2024],
  [
    1460, 2224, 1660, 2224, 1727, 2252, 1824, 2234, 1884, 2244, 1960, 2297, 1993, 2306, 2040, 2279, 2075, 2249,
    2100, 2160, 2149, 1950, 2196, 1853, 2252, 1777, 2238, 1710
  ],
  [1460, 2224, 1458, 2376, 1594, 2376, 1672, 2419, 1658, 2475]
].map(survey);
const airportArea = survey([
  1645, 2024, 1717, 1976, 1780, 2061, 1823, 2020, 1896, 1982, 1945, 1889, 2140, 2020, 2090, 2210, 1990, 2290, 1870,
  2228, 1760, 2160
]);
function applyPlan(m) {
  if (!m.demo) m.water = m.water.filter((p) => p.length >= 6);
  if (flat || !m.water.length) return;
  scene.add(lakeGroup);
  lakeU.normalField.value = waveField();
  Object.assign(ground.material, {
    stencilWrite:true, stencilRef:1, stencilFunc:THREE.NotEqualStencilFunc
  });
  ground.renderOrder = -5;
  for (const p of m.water) addLake(p);
}

function prepare(m) {
  streets.clear();
  MAP = m;
  segs.clear();
  bmap.clear();
  // Use the source loops (including Albert Ekka) exactly once.
  const surveyed = [...(m.junctions || []), ['Shaheed Chowk',1401,-2964],
    ...(m.places || []).filter(p=>p.kind==='chowk').map(p=>[p.name,p.x,p.z]),
    ...(m.labels || []).filter(p=>/^(piska more|booty more|firayalal chowk junction)$/i.test(p[0]))];
  const nearChowk = (x,z,range) => !m.demo && surveyed.some(([,a,b]) =>
    Math.abs(x-a)<=range && (x-a)**2+(z-b)**2<=range*range);
  if (!m.demo) {
    const sourceRoads=m.roads;
    m.roads=chowkRoads(m.roads,roadNames,surveyed);
    m.roads.push(...extraRoads, ...edgeRoads);
    facingShops=ratuShops(m.roads);
    const flyover=kantatoliFlyover(sourceRoads);
    if (flyover) {
      m.roads.push(flyover);
      const p=flyover[2];
      for (const [end,label] of [[0,'South'],[p.length-2,'North']]) {
        const i=end ? end-2 : 2;
        const x=p[end], z=p[end+1], heading=Math.atan2(p[i]-x,p[i+1]-z);
        m.places.push({name:flyover[4]+' · '+label+' Ramp',kind:'road',x,z,heading});
      }
    }
  } else facingShops=[];
  // Continuous slopes on consecutive mapped bridge spans.
  const ends = bridgeJoins(m.roads);
  const spans=[];
  const wayNames = m.demo ? {} : streetNames(roadNames, facingShops.length > 0);
  m.roads.forEach(function (r, ri) {
    var cls = r[0],
      ring = r[1],
      p = r[2];
    let total = 0,
      along = 0;
    if (r[3]) for (let k = 2; k < p.length; k += 2) total += Math.hypot(p[k] - p[k - 2], p[k + 1] - p[k - 1]);
    const flyover = r[4]==='Kantatoli Flyover';
    const rise = (d) => flyover ? Math.max(0,Math.min(6.4,d*.055,(total-d)*.055)) :
      Math.min(
        5.8,
        ends.get(p.slice(0, 2).join()) > 1 ? 5.8 : d * 0.085,
        ends.get(p.slice(-2).join()) > 1 ? 5.8 : (total - d) * 0.085
      );
    // Infer compact circular junctions from closed road geometry.
    let circle = null;
    if (p.length >= 14 && Math.hypot(p[0] - p.at(-2), p[1] - p.at(-1)) < 2) {
      let xs = p.filter((_, i) => !(i % 2)),
        zs = p.filter((_, i) => i % 2);
      let x = (Math.min(...xs) + Math.max(...xs)) / 2,
        z = (Math.min(...zs) + Math.max(...zs)) / 2;
      let r = xs.map((v, i) => Math.hypot(v - x, zs[i] - z)),
        lo = Math.min(...r);
      if (lo > ROADW[cls] / 2 + 2 && lo < 40 && Math.max(...r) < lo * 1.25) circle = [x, z, lo - ROADW[cls] / 2];
    }
    for (var i = 0; i + 3 < p.length; i += 2) {
      var x1 = p[i],
        z1 = p[i + 1],
        x2 = p[i + 2],
        z2 = p[i + 3];
      if (x1 < bounds.x0) bounds.x0 = x1;
      if (x1 > bounds.x1) bounds.x1 = x1;
      if (z1 < bounds.z0) bounds.z0 = z1;
      if (z1 > bounds.z1) bounds.z1 = z1;
      var dx = x2 - x1,
        dz = z2 - z1,
        len = Math.sqrt(dx * dx + dz * dz),
        n = Math.max(1, Math.ceil(len / 60));
      for (var k = 0; k < n; k++) {
        var a = k / n,
          b = (k + 1) / n,
          sx = x1 + dx * a,
          sz = z1 + dz * a,
          ex = x1 + dx * b,
          ez = z1 + dz * b;
        var key = ck(Math.floor((sx + ex) / 2 / CH), Math.floor((sz + ez) / 2 / CH)),
          l = segs.get(key);
        if (!l) {
          l = [];
          segs.set(key, l);
        }
        if (len < 0.01) continue;
        let segment = {
          oneway: m.demo ? 0 : directions[ri] || 0,
          templeLane: !m.demo && ri===991, way: ri, streetName: flyover ? r[4] : wayNames[ri],
          x1: sx,
          z1: sz,
          x2: ex,
          z2: ez,
          cls,
          ring,
          width: !m.demo && ri===18704 ? 10 : ring ? 10 : ROADW[cls]
        };
        if (!m.demo && ri === 61 && (sz + ez)/2 < -2999.7) {
          segment.plaza = true;
          segment.width = 14;
          segment.streetName = 'Plaza Chowk Road';
        }
        if (flyover) {
          segment.flyover=true;
          segment.width=15;
        }
        if (r[3]) {
          if (splitDeck(ri)) segment.width=8.4;
          segment.y1 = rise(along)+upperRise(ri,sz);
          along += len / n;
          segment.y2 = rise(along)+upperRise(ri,ez);
          spans.push(segment);
        }
        if (circle) {
          segment.circle = circle;
          circle = null;
        }
        l.push(segment);
        for (let u = Math.floor((Math.min(sx, ex) - 12) / 32); u <= Math.floor((Math.max(sx, ex) + 12) / 32); u++)
          for (
            let v = Math.floor((Math.min(sz, ez) - 12) / 32);
            v <= Math.floor((Math.max(sz, ez) + 12) / 32);
            v++
          ) {
            let id = ck(u, v);
            if (!streets.has(id)) streets.set(id, []);
            streets.get(id).push(segment);
          }
      }
    }
  });
  joinDeckEdges(spans);
  // Compact loops assembled from separate ways in the Ranchi map.
  if (!m.demo)
    for (let [x, z, limit] of [
      [9128.4, -5344.3, 10.6],
      [10832, 7111.4, 22.5],
      [-1674.1, 64.6, 23.5]
    ]) {
      let nearest = nearestRoad(x, z, limit + 3);
      if (!nearest) continue;
      let radius = Math.min(limit, nearest.d) - nearest.width / 2 - 1;
      if (radius < 2) continue;
      let part = nearby(nearest.x, nearest.z).find((r) => distanceTo(r, nearest.x, nearest.z) < 0.1);
      if (part) part.circle = [x, z, radius];
    }
  // Bridge short, aligned breaks only, avoiding unrelated parallel roads.
  for (let [cls, ring, p, ,name] of m.roads) {
    if (name==='Kantatoli Flyover') continue;
    if (p.length < 4) continue;
    for (let i of [0, p.length - 2]) {
      let j = i === 0 ? 2 : i - 2,
        x = p[i],
        z = p[i + 1],
        dx = x - p[j],
        dz = z - p[j + 1],
        len = Math.hypot(dx, dz);
      if (!len) continue;
      // Do not invent through roads across mapped dead ends at junctions.
      if (nearChowk(x,z,250)) continue;
      let reach = cls <= 2 ? 27 : 15,
        end = null,
        joined = false;
      let candidates = new Set(nearby(x, z));
      for (let v of nearby(x + (dx / len) * reach * 0.72, z + (dz / len) * reach * 0.72)) candidates.add(v);
      for (let r of candidates) {
        let vx = r.x2 - r.x1,
          vz = r.z2 - r.z1,
          t = clamp(((x - r.x1) * vx + (z - r.z1) * vz) / (vx * vx + vz * vz || 1), 0, 1);
        let X = r.x1 + vx * t,
          Z = r.z1 + vz * t,
          d = Math.hypot(X - x, Z - z);
        if (d < 0.1 && ((r.x1 - x) * dx + (r.z1 - z) * dz > 0.01 || (r.x2 - x) * dx + (r.z2 - z) * dz > 0.01)) {
          joined = true;
          break;
        }
        if (
          d > ROADW[cls] / 2 &&
          d < reach &&
          (X - x) * dx + (Z - z) * dz > (d > 12 ? 0.986 : 0.94) * d * len &&
          (d <= 12 ||
            Math.abs(vx * dz - vz * dx) > 0.36 * len * Math.hypot(vx, vz) ||
            ((t === 0 || t === 1) && cls === r.cls))
        ) {
          reach = d;
          end = [X, Z];
        }
      }
      if (!joined && end) {
        if (
          reach > 11 &&
          ((m.water || []).some((poly) => inPoly(poly, (x + end[0]) / 2, (z + end[1]) / 2)) ||
            m.buildings.some((b) => inPoly(b[1], (x + end[0]) / 2, (z + end[1]) / 2)))
        )
          continue;
        let [X, Z] = end,
          link = { x1: x, z1: z, x2: X, z2: Z, cls, ring, width: ROADW[cls] };
        let key = ck(Math.floor(x / CH), Math.floor(z / CH));
        if (!segs.has(key)) segs.set(key, []);
        segs.get(key).push(link);
        for (let u = Math.floor((x - 36) / 32); u <= Math.floor((x + 36) / 32); u++)
          for (let v = Math.floor((z - 36) / 32); v <= Math.floor((z + 36) / 32); v++) {
            let id = ck(u, v);
            if (!streets.has(id)) streets.set(id, []);
            streets.get(id).push(link);
          }
      }
    }
  }
  if (bounds.x0 > bounds.x1) {
    bounds.x0 = -300;
    bounds.x1 = 300;
    bounds.z0 = -300;
    bounds.z1 = 300;
  }
  markFlyoverSides();
  if (!m.demo) {
    const major=[];
    for(const list of segs.values()) for(const s of list) if(isMajorRoad(s.cls)) major.push(s);
    clearApproaches(major);
    alignMedians(major, nearby);
  }
  var br = mulberry(9);
  m.buildings.forEach(function (b) {
    const adjusted = roadSetback(b[1]);
    if (!adjusted.length) return;
    var p = adjusted,
      cx = 0,
      cz = 0,
      n = p.length / 2,
      x0 = 1e9,
      x1 = -1e9,
      z0 = 1e9,
      z1 = -1e9;
    for (var i = 0; i < p.length; i += 2) {
      cx += p[i];
      cz += p[i + 1];
      if (p[i] < x0) x0 = p[i];
      if (p[i] > x1) x1 = p[i];
      if (p[i + 1] < z0) z0 = p[i + 1];
      if (p[i + 1] > z1) z1 = p[i + 1];
    }
    cx /= n;
    cz /= n;
    var key = ck(Math.floor(cx / CH), Math.floor(cz / CH)),
      l = bmap.get(key);
    if (!l) {
      l = [];
      bmap.set(key, l);
    }
    l.push({ use: b.use, h: b[0], pts: p, t: Math.floor(br() * 5), x0: x0, x1: x1, z0: z0, z1: z1 });
  });
  waterPolys = (m.water || []).map(function (p) {
    var x0 = 1e9,
      x1 = -1e9,
      z0 = 1e9,
      z1 = -1e9;
    for (var i = 0; i < p.length; i += 2) {
      if (p[i] < x0) x0 = p[i];
      if (p[i] > x1) x1 = p[i];
      if (p[i + 1] < z0) z0 = p[i + 1];
      if (p[i + 1] > z1) z1 = p[i + 1];
    }
    return { p: p, x0: x0, x1: x1, z0: z0, z1: z1 };
  });
}
function addFillBuildings(m) {
  if (m.demo) return;
  const reserves = (m.green || []).concat(m.water).map((p) => {
    let xs = p.filter((_, k) => k % 2 === 0),
      zs = p.filter((_, k) => k % 2);
    return { p, x: Math.min(...xs), X: Math.max(...xs), z: Math.min(...zs), Z: Math.max(...zs) };
  });
  function protectedLot(x, z) {
    return reserves.some((a) => x >= a.x && x <= a.X && z >= a.z && z <= a.Z && inPoly(a.p, x, z));
  }
  var LIM = 10000,
    STEP = 22,
    MAXB = 65000,
    occ = new Set(),
    rg = mulberry(77),
    added = 0;
  function cells(x0, x1, z0, z1, fn) {
    var i0 = Math.floor(x0 / 8),
      i1 = Math.floor(x1 / 8),
      j0 = Math.floor(z0 / 8),
      j1 = Math.floor(z1 / 8);
    for (var i = i0; i <= i1; i++) for (var j = j0; j <= j1; j++) if (fn(i + ',' + j)) return true;
    return false;
  }
  function mark(x0, x1, z0, z1) {
    cells(x0, x1, z0, z1, function (k) {
      occ.add(k);
      return false;
    });
  }
  function taken(x0, x1, z0, z1) {
    if(x0<-446 && x1>-474 && z0<-3977 && z1>-4002)return true;
    return cells(x0, x1, z0, z1, function (k) {
      return occ.has(k);
    });
  }
  bmap.forEach(function (l) {
    l.forEach(function (b) {
      mark(b.x0, b.x1, b.z0, b.z1);
    });
  });
  for (var ri = 0; ri < m.roads.length && added < MAXB; ri++) {
    var r = m.roads[ri],
      cls = r[0],
      p = r[2];
    if (r[1] || cls < 1) continue;
    var half = ROADW[cls] / 2;
    for (var i = 0; i + 3 < p.length && added < MAXB; i += 2) {
      var x1 = p[i],
        z1 = p[i + 1],
        dx = p[i + 2] - x1,
        dz = p[i + 3] - z1,
        L = Math.sqrt(dx * dx + dz * dz);
      if (L < 8) continue;
      var tx = dx / L,
        tz = dz / L,
        nx = -tz,
        nz = tx;
      for (var s = STEP / 2; s < L && added < MAXB; s += STEP) {
        var cx = x1 + tx * s,
          cz = z1 + tz * s;
        if (Math.hypot(cx - 1592, cz + 3878) > LIM) continue;
        for (var sd = -1; sd <= 1; sd += 2) {
          var w = 9 + rg() * 8,
            d = 8 + rg() * 8,
            t = Math.floor(rg() * 5),
            h = cls <= 2 ? 10 + rg() * 22 : 6 + rg() * 9;
          var sb = half + 3 + rg() * 4 + d / 2,
            bx = cx + nx * sd * sb,
            bz = cz + nz * sd * sb,
            hw = w / 2,
            hd = d / 2;
          var ax = bx + tx * hw + nx * hd,
            az = bz + tz * hw + nz * hd,
            bx2 = bx - tx * hw + nx * hd,
            bz2 = bz - tz * hw + nz * hd;
          var ccx = bx - tx * hw - nx * hd,
            ccz = bz - tz * hw - nz * hd,
            dx2 = bx + tx * hw - nx * hd,
            dz2 = bz + tz * hw - nz * hd;
          var x0 = Math.min(ax, bx2, ccx, dx2),
            xe = Math.max(ax, bx2, ccx, dx2),
            z0 = Math.min(az, bz2, ccz, dz2),
            ze = Math.max(az, bz2, ccz, dz2);
          if (taken(x0, xe, z0, ze)) continue;
          if (
            inWater(bx, bz) ||
            nearby(bx, bz).some((r) => distanceTo(r, bx, bz) < Math.hypot(hw, hd) + r.width * 0.5 + 2.8)
          )
            continue;
          var nr = nearestRoad(bx, bz, sb + 2);
          if (nr && nr.d < sb - 2.5) continue;
          var bad = false,
            cxs = [ax, bx2, ccx, dx2],
            czs = [az, bz2, ccz, dz2];
          for (var q = 0; q < 4 && !bad; q++) {
            var nq = nearestRoad(cxs[q], czs[q], 6);
            if (nq && nq.d < 4.5) bad = true;
          }
          if (
            bad ||
            protectedLot(bx, bz) ||
            cxs.some((x, k) => protectedLot(x, czs[k])) ||
            cxs.some((x, k) => inWater(x, czs[k]))
          )
            continue;
          var k = ck(Math.floor(bx / CH), Math.floor(bz / CH)),
            l = bmap.get(k);
          if (!l) {
            l = [];
            bmap.set(k, l);
          }
          let kind = rg(),
            pts = [ax, az, bx2, bz2, ccx, ccz, dx2, dz2];
          function edge(x, z, X, Z) {
            let n = Math.hypot(X - x, Z - z),
              u = (0.23 * (Z - z)) / n,
              v = (0.23 * (x - X)) / n;
            l.push({
              h: 1.55,
              t: 2,
              pts: [x, z, X, Z, X + u, Z + v, x + u, z + v],
              x0: Math.min(x, X) - 0.25,
              x1: Math.max(x, X) + 0.25,
              z0: Math.min(z, Z) - 0.25,
              z1: Math.max(z, Z) + 0.25,
              fill: true
            });
          }
          if (kind < 0.18) {
            edge(ax, az, bx2, bz2);
            edge(bx2, bz2, ccx, ccz);
            edge(dx2, dz2, ax, az);
          }
          if (kind < 0.36) {
            for (let offset of [-0.48, 0.48]) {
              let x = bx + offset * tx * hw,
                z = bz + offset * tz * hw;
              l.push({
                tree: true,
                fill: true,
                h: 4 + rg() * 3,
                t: 1,
                pts: [x - 0.28, z - 0.28, x + 0.28, z - 0.28, x + 0.28, z + 0.28, x - 0.28, z + 0.28],
                x0: x - 0.28,
                x1: x + 0.28,
                z0: z - 0.28,
                z1: z + 0.28
              });
            }
          } else l.push({ h, pts, t, x0, x1: xe, z0, z1: ze, fill: true });
          mark(x0, xe, z0, ze);
          added++;
        }
      }
    }
  }
  console.log('fill buildings added: ' + added);
}
function inPoly(p, x, z) {
  var c = false,
    n = p.length / 2;
  for (var i = 0, j = n - 1; i < n; j = i++) {
    var xi = p[i * 2],
      zi = p[i * 2 + 1],
      xj = p[j * 2],
      zj = p[j * 2 + 1];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
}
function inWater(x, z) {
  if (paved(x, z)) return false;
  for (var i = 0; i < waterPolys.length; i++) {
    var w = waterPolys[i];
    if (x > w.x0 && x < w.x1 && z > w.z0 && z < w.z1 && inPoly(w.p, x, z)) return true;
  }
  return false;
}
function nearestRoad(x, z, range, groundOnly=false) {
  var ci = Math.floor(x / CH),
    cj = Math.floor(z / CH),
    rc = Math.ceil(range / CH),
    best = null,
    bd = range * range;
  for (var i = ci - rc; i <= ci + rc; i++)
    for (var j = cj - rc; j <= cj + rc; j++) {
      var l = segs.get(ck(i, j));
      if (!l) continue;
      for (var k = 0; k < l.length; k++) {
        var s = l[k];
        if (groundOnly && s.y1 != null && Math.max(s.y1,s.y2) > 0.6) continue;
        var dx = s.x2 - s.x1,
          dz = s.z2 - s.z1,
          L = dx * dx + dz * dz || 1,
          t = clamp(((x - s.x1) * dx + (z - s.z1) * dz) / L, 0, 1),
          px = s.x1 + dx * t,
          pz = s.z1 + dz * t,
          d = (px - x) * (px - x) + (pz - z) * (pz - z);
        if (d < bd) {
          bd = d;
          var l2 = Math.sqrt(L);
          best = {
            cls: s.cls,
            streetName: s.streetName,
            width: s.width,
            x: px,
            z: pz,
            hx: dx / l2,
            hz: dz / l2,
            d: Math.sqrt(d)
          };
        }
      }
    }
  return best;
}

/* ================= chunk meshes ================= */
function pushTri(a, i, j, k) {
  a.push(i[0], i[1], i[2], j[0], j[1], j[2], k[0], k[1], k[2]);
}
function quadStrip(pos, col, nor, x1, z1, x2, z2, w, y, c) {
  var dx = x2 - x1,
    dz = z2 - z1,
    l = Math.sqrt(dx * dx + dz * dz) || 1,
    nx = ((-dz / l) * w) / 2,
    nz = ((dx / l) * w) / 2,
    ex = (dx / l) * 0.8,
    ez = (dz / l) * 0.8;
  var A = [x1 - ex + nx, y, z1 - ez + nz],
    B = [x1 - ex - nx, y, z1 - ez - nz],
    C = [x2 + ex - nx, y, z2 + ez - nz],
    D = [x2 + ex + nx, y, z2 + ez + nz];
  pushTri(pos, A, B, C);
  pushTri(pos, A, C, D);
  for (var i = 0; i < 6; i++) {
    col.push(c[0], c[1], c[2]);
    nor.push(0, 1, 0);
  }
}
const medianCache = new WeakMap();
function pillarRuns(s) {
  if(!s.groundRuns) {
    const road={...s,cls:1,width:10,y1:null,y2:null,ring:0};
    s.groundRuns=medianRuns(road,squares,nearby,distanceTo);
  }
  return s.groundRuns;
}
function roadRuns(s) {
  // Bundled map way 247 links the Shaheed approach to Ratu Road by SBI.
  if (s.y1!=null && splitDeck(s.way)) return [];
  if ((s.oneway && !s.median) || s.way === 247 || s.serviceSide || s.noMedian) return [];
  s=s.median || s;
  if (!medianCache.has(s)) medianCache.set(s, medianRuns(s, squares, nearby, distanceTo));
  return medianCache.get(s);
}

// One shared turned steel profile, instanced once per rod and post.
let ironProfile, ironMaterial;
function ironPanels(rods) {
  if (!ironProfile) {
    const outline = [
      [.023,0],[.023,.81],[.036,.81],[.036,.86],[.029,.86],
      [.029,.93],[.061,.93],[.061,.967],[.055,.967],
      [.055,.982],[.051,1.003],[.039,1.024],[.021,1.038],[0,1.043]
    ];
    // Thousands of identical bars share this mesh. Keep the cap and shaft
    // silhouette on small devices without modelling each decorative collar.
    const profile = lowMemory ? [outline[0],outline[5],outline[6],outline[9],outline[13]] : outline;
    ironProfile = new THREE.LatheGeometry(profile.map(([x,y])=>new THREE.Vector2(x,y)),lowMemory ? 5 : 8);
    ironMaterial = new THREE.MeshPhongMaterial({color:0x596775,specular:0xbac6cd,shininess:32});
  }
  const mesh = new THREE.InstancedMesh(ironProfile,ironMaterial,rods.length);
  const matrix = new THREE.Matrix4();
  rods.forEach(([x,y,z,scale],i)=>{
    matrix.makeScale(scale,scale > 1 ? 1.09 : 1,scale);
    matrix.setPosition(x,y,z);
    mesh.setMatrixAt(i,matrix);
  });
  mesh.name = 'Bariatu ironwork';
  return mesh;
}

function vergeFree(x,z,r){
  if(!clearSite(x,z,r,nearby,distanceTo,squares)||!walkClear({x,z}))return false;
  if(r>.38){
    for(let k=0;k<8;k++){
      const a=k*PI/4;
      if(!walkClear({x:x+r*Math.cos(a),z:z+r*Math.sin(a)}))return false;
    }
  }
  return true;
}
function crossingSite(s){
  if(s.cls<3||s.circle||s.round||s.ring||s.oneway||s.serviceSide||s.y1!=null||s.way===18704)return false;
  const len=Math.hypot(s.x2-s.x1,s.z2-s.z1);
  if(len<24)return false;
  const x=(s.x1+s.x2)/2,z=(s.z1+s.z2)/2;
  if(squares.some(q=>Math.hypot(x-q.x,z-q.z)<q.radius+14))return false;
  if(nearby(x,z).some(r=>r!==s&&distanceTo(r,x,z)<r.width/2+s.width/2+2))return false;
  const off=(s.width/2+(s.cls===4&&!s.templeLane ? .52 : 1.39))/len;
  return [-1,1].every(k=>walkClear({x:x+k*(s.z2-s.z1)*off,z:z-k*(s.x2-s.x1)*off}));
}
function buildRoads(i, j, details = true) {
  var l = segs.get(ck(i, j));
  if (!l) return null;
  const rods = [],roadTrees=[];
  const props=details?streetscape(canvasTex,quality==='lite',vergeFree):null;
  var pos = [],
    col = [],
    nor = [];
  function face(a, b, c, color) {
    pushTri(pos, a, b, c);
    for (let k = 0; k < 3; k++) {
      col.push(...color);
      nor.push(0, 1, 0);
    }
  }
  function disk(x, z, r, y, c, n = 12) {
    for (let k = 0; k < n; k++) {
      let a = (k * 2 * PI) / n,
        b = ((k + 1) * 2 * PI) / n;
      face(
        [x, y, z],
        [x + r * Math.cos(b), y, z + r * Math.sin(b)],
        [x + r * Math.cos(a), y, z + r * Math.sin(a)],
        c
      );
    }
  }
  const white = [0.93, 0.91, 0.81],
    black = [0.09, 0.1, 0.12],
    gold = [1, 0.68, 0.14];
  function divider(s,h,point,strip,runs=roadRuns(s)) {
    const width = s.width;
    for (const {a,b} of runs) {
      function block(start,end,half,low,high,color,top=color) {
        for (const k of [-half,half]) strip(start,end,k,k,h+low,h+high,color);
        for (const t of [start,end]) strip(t,t,-half,half,h+low,h+high,color);
        strip(start,end,-half,half,h+high,h+high,top);
      }
      for (const side of [-1,1]) {
        const edge = side*(width/2-0.26);
        if (s.y1 == null) strip(a,b,edge,edge+side*0.15,h+0.012,h+0.012,white);
        strip(a,b,side*0.48,side*0.64,h+0.013,h+0.013,white);
      }
      const pieces = Math.max(1,Math.round((b-a)/1.1));
      for (let k=0; k<pieces; k++) {
        const u = a+k*(b-a)/pieces, v = a+(k+1)*(b-a)/pieces;
        const dark = k%2===0;
        for (const w of [-0.37,0.37]) strip(u,v,w,w,h,h+0.29,dark?black:white);
        strip(u,v,-0.37,0.37,h+0.29,h+0.29,dark?[0.14,0.15,0.16]:white);
      }
      for (const t of [a,b]) strip(t,t,-0.37,0.37,h,h+0.29,white);
      if (!details) continue;
      const steel = [0.065,0.074,0.085], cap = [0.23,0.25,0.27];
      const panels = Math.ceil((b-a)/3.2);
      for (let k=0; k<=panels; k++) {
        const t = a+0.08+(b-a-0.16)*k/panels;
        block(t-0.065,t+0.065,0.065,0.29,1.37,steel,cap);
        rods.push([...point(t,0,h+0.43),1.85]);
        block(t-0.08,t+0.08,0.08,0.29,0.4,cap);
        block(t-0.09,t+0.09,0.09,1.32,1.38,cap);
      }
      for (const y of [0.39,1.24]) block(a,b,0.046,y,y+0.075,steel,cap);
      const span = (b-a-0.16)/panels;
      const spaces = Math.max(1,Math.round(span/0.23));
      for (let k=0;k<panels;k++) {
        for (let j=1;j<spaces;j++) {
          rods.push([...point(a+0.08+span*(k+j/spaces),0,h+0.43),1]);
        }
      }
    }
  }
  for (let s of l) {
    let { x1, z1, x2, z2, width } = s,
      h = ROADY[s.cls],
      c = ROADC[s.cls];
    if (s.y1 != null) {
      let y = s.y1 + 0.06,
        Y = s.y2 + 0.06,
        w = width / 2,
        L = Math.hypot(x2 - x1, z2 - z1),
        u = (z1 - z2) / L,
        v = (x2 - x1) / L;
      function edge(t, b, H) {
        const n=s.normals;
        const U=n ? n[0][0]*(1-t)+n[1][0]*t : u;
        const V=n ? n[0][1]*(1-t)+n[1][1]*t : v;
        return [x1 + (x2 - x1) * t + U * b, y + (Y - y) * t + H, z1 + (z2 - z1) * t + V * b];
      }
      function band(a, b, h, H, color) {
        let A = edge(0, a, h),
          B = edge(1, a, h),
          C = edge(1, b, H),
          D = edge(0, b, H);
        face(A, B, C, color);
        face(A, C, D, color);
      }
      band(-w, w, 0, 0, c);
      band(w,-w,-.55,-.55,[.32,.33,.34]);
      if (s.flyover) {
        for (const k of [-1,1]) for (let t=0;t<L;t+=8) {
          const a=t/L,b=Math.min(1,(t+3.6)/L),offset=k*w/2;
          const A=edge(a,offset-.08,.018),B=edge(b,offset-.08,.018);
          const C=edge(b,offset+.08,.018),D=edge(a,offset+.08,.018);
          face(A,B,C,white); face(A,C,D,white);
        }
      }
      if (s.ring) band(-0.09, 0.09, 0.018, 0.018, white);
      else {
        const onDeck = (t,w,height) => edge(t/L,w,height);
        divider(s,0,onDeck,(a,b,w,v,low,high,color) => {
          const A=onDeck(a,w,low), B=onDeck(b,w,low);
          const C=onDeck(b,v,high), D=onDeck(a,v,high);
          face(A,B,C,color);
          face(A,C,D,color);
        });
      }
      for (let k of [-1, 1]) {
        band(k * (w - 0.55), k * (w - 0.4), 0.02, 0.02, white);
        // Leave the Rajendra Chowk branch open on the through deck.
        if ((s.way===19418 && k<0 && z1>=-62 && z1<-33) ||
            (s.way===19441 && k>0 && z1<-28)) continue;
        band(k * w, k * w, -0.55, 0.77, [0.48, 0.48, 0.46]);
        band(k * w, k * (w - 0.25), 0.77, 0.77, gold);
      }
      if (s.pillarStrip && Math.min(y,Y)>3) {
        const ground=(t,w,H)=>edge(t/L,w,H-y-(Y-y)*t/L);
        const surface=(a,b,w,v,lo,hi,color)=>{
          const A=ground(a,w,lo),B=ground(b,w,lo),C=ground(b,v,hi),D=ground(a,v,hi);
          face(A,B,C,color);face(A,C,D,color);
        };
        for(const sign of [-1,1])surface(0,L,sign*1.6,sign*9,.024,.024,c);
        for(const {a,b} of pillarRuns(s)){
          surface(a,b,-1.57,1.57,.072,.072,[.13,.34,.09]);
          for(const side of [-1,1]){
            const k=side*1.55;
            divider({width:0,y1:0},.04,(t,w,H)=>ground(t,w+k,H),
              (a,b,w,v,lo,hi,col)=>surface(a,b,w+k,v+k,lo,hi,col),[{a,b}]);
          }
        }
      }
      if (L > 14 && Math.min(y, Y) > 3) {
        let a = edge(0.5, 0, -0.12);
        // Support protected median strips even where the surface road runs
        // under the deck. Leave gaps at turns and over lower bridge decks.
        const protectedStrip=s.pillarStrip && pillarRuns(s).some(r=>r.a+1.1<L/2 && r.b-1.1>L/2);
        const around=nearby(a[0],a[2]);
        const clear=protectedStrip || (!s.pillarStrip && !around.some(t=>
          t.y1==null && distanceTo(t,a[0],a[2]) < t.width/2+1.3));
        const lowerDeck=around.some(t=>t.y1!=null && Math.max(t.y1,t.y2)<a[1]-1 &&
          distanceTo(t,a[0],a[2])<t.width/2+2.5);
        if (clear && !lowerDeck) {
          // Flared concrete cap meets the underside of the slab.
          const top=a[1]-.43, concrete=[.43,.44,.42];
          const pt=(i,H,r)=>[a[0]+r*Math.cos(i*PI/6),H,a[2]+r*Math.sin(i*PI/6)];
          for (let k=0;k<12;k++) {
            for(const [h,H,r,R] of [[0,top-.85,.92,.92],[top-.85,top,.92,2.25]]) {
              face(pt(k,h,r),pt(k+1,h,r),pt(k,H,R),concrete);
              face(pt(k,H,R),pt(k+1,h,r),pt(k+1,H,R),concrete);
            }
          }
        }
      }
      continue;
    }
    if (s.round) {
      if (s.island) {
        let { x, z, radius: r } = s.island;
        disk(x, z, r + 6, 0.068, ROADC[2], 80);
        disk(x, z, r - 6, 0.18, [0.19, 0.31, 0.13], 64);
        for (let i = 0; i < 64; i++) {
          function pt(j, R, Y) {
            return [x + R * Math.cos((j * PI) / 32), Y, z + R * Math.sin((j * PI) / 32)];
          }
          function band(R, Y, T, H, color) {
            let a = pt(i, R, Y),
              b = pt(i + 1, R, Y),
              c = pt(i + 1, T, H),
              d = pt(i, T, H);
            face(a, b, c, color);
            face(a, c, d, color);
          }
          band(r - 6, 0.06, r - 6, 0.34, i % 2 ? black : gold);
          band(r - 6, 0.34, r - 6.48, 0.34, i % 2 ? black : gold);
          if (i % 2) band(r, 0.08, r + 0.17, 0.08, white);
        }
      }
      continue;
    }
    quadStrip(pos, col, nor, x1, z1, x2, z2, width, h, c);
    disk(x1, z1, width / 2, h, c);
    disk(x2, z2, width / 2, h, c);
    let d = Math.hypot(x2 - x1, z2 - z1),
      dx = (x2 - x1) / d,
      dz = (z2 - z1) / d;
    function point(t, w, y) {
      return [x1 + t * dx - w * dz, y, z1 + t * dz + w * dx];
    }
    function strip(a, b, w, v, y, Y, c) {
      let A = point(a, w, y),
        B = point(b, w, y),
        C = point(b, v, Y),
        D = point(a, v, Y);
      face(A, B, C, c);
      face(A, C, D, c);
    }
    let junction = squares.find((q) => distanceTo(s, q.x, q.z) < q.radius + 16);
    const seed=Math.abs(Math.floor(x1*317+z1*47));
    // Paint in the open strip before the divider begins. Use the half-open
    // segment interval so consecutive pieces cannot paint the same approach.
    if(junction&&!s.circle&&!s.serviceSide&&!s.ring&&s.way!==18704){
      const X=junction.x-x1,Z=junction.z-z1,r=junction.radius+5.8;
      const foot=X*dx+Z*dz,offset=X*dz-Z*dx;
      if(Math.abs(offset)<r*.65){
        const reach=Math.sqrt(r*r-offset*offset);
        for(const dir of [-1,1]){
          const t=foot+dir*reach;
          if(t<0||t>=d)continue;
          const y=Math.max(h+.014,.076);
          const half=width/2-.54;
          for(let w=-half;w+.46<half;w+=.93){
            strip(t-1.41,t+1.41,w,w+.46,y,y,white);
          }
          const line=t+dir*2.38;
          strip(line-.14,line+.14,dir>0 ? .18 : -half,dir>0?half:-.18,y,y,white);
        }
      }
    }
    const crossing=crossingSite(s);
    if(crossing){
      for(let w=-width/2+.4;w<width/2-.4;w+=.88)
        strip(d/2-1.48,d/2+1.48,w,w+.43,h+.014,h+.014,white);
      for(const x of [d/2-3,d/2+3])
        strip(x,x+.22,x<d/2?-width/2+.2:.1,x<d/2?-.1:width/2-.2,h+.012,h+.012,white);
    }
    if(!junction&&!s.oneway&&!s.circle&&!s.plaza&&s.cls>=3&&s.way!==18704){
      for(let a=1;a+2.4<d;a+=6)if(!crossing||Math.abs(a+1.2-d/2)>4.5)
        strip(a,a+2.4,-.069,.069,h+.011,h+.011,white);
    }
    if(details&&!junction&&d>17&&!s.circle&&s.way!==18704){
      props.segment(s,d,dx,dz,seed);
      if(seed%3===1){
        const a=d*.21,w=(seed%2?1:-1)*width*.23;
        strip(a,a+2.36,w-.67,w+.58,h+.004,h+.004,[.176,.181,.19]);
        strip(a+.09,a+2.25,w-.62,w+.52,h+.006,h+.006,[.20,.208,.214]);
      }
    }
    if (details && !junction && s.way!==18704 && s.cls !== 4 && d > 16) {
      // Tapered street lamps and roadside planting, batched with the road.
      for (let side of [-1, 1]) {
        let t = d * (side === 1 ? 0.29 : 0.75),
          e = side * (width / 2 + 2.46),
          [X, _, Z] = point(t, e, 0);
        if (side===s.serviceSide || !clearSite(X,Z,side===1||s.plaza ? .36 : 1.62,nearby,distanceTo,squares) || inWater(X,Z)) continue;
        function band(y, Y, r, R, color, shift = 0, top = shift) {
          for (let k = 0; k < 7; k++) {
            function v(n, H, r, S) {
              let a = (n * PI * 2) / 7;
              return point(t + r * Math.sin(a), e + r * Math.cos(a) + S, H);
            }
            let a = v(k, y, r, shift),
              b = v(k + 1, y, r, shift),
              c = v(k + 1, Y, R, top),
              f = v(k, Y, R, top);
            face(a, b, c, color);
            face(c, f, a, color);
          }
        }
        if (side === 1 || s.plaza) {
          let gray = [0.29, 0.31, 0.32];
          band(0, 0.68, 0.21, 0.15, gray);
          band(0.68, 6.65, 0.109, 0.062, gray);
          band(6.65, 7.17, 0.072, 0.052, gray, 0, -2*side);
          band(7.17, 7.3, 0.21, 0.35, gray, -2*side);
          props.lamp(X+2*side*dz,Z-2*side*dx);
          disk(X + 2 * side * dz, Z - 2 * side * dx, 0.21, 7.16, [0.99, 0.93, 0.78], 8);
        } else {
          const start=pos.length;
          band(0.02, 3, 0.16, 0.085, [0.23, 0.14, 0.085]);
          let h = 4.2 + Math.abs(x1 % 1);
          band(2.3, h, 0, 1.6, [0.036, 0.18, 0.046]);
          band(h, h + 0.8, 1.6, 1.13, [0.09, 0.28, 0.055]);
          band(h + 0.8, h + 1.3, 1.13, 0, [0.17, 0.38, 0.08]);
          roadTrees.push({x:X,y:0,z:Z,h:h+2.1,w:4.4,start,end:pos.length});
        }
      }
    }
    // Match offsets at shared bends, even when a chunk is in low detail.
    const fresh=!MAP.demo && [freshWay,deshpranWay,shaniWay].includes(s.way);
    if(fresh){
      const joint=(x,z,first)=>{
        const r=nearby(x,z).find(t=>t!==s && t.way===s.way &&
          (first?t.x2===x && t.z2===z:t.x1===x && t.z1===z));
        if(!r)return 0;
        const X=r.x2-r.x1,Z=r.z2-r.z1;
        return clamp((dz*X-dx*Z)/Math.max(.001,Math.hypot(X,Z)+dx*X+dz*Z),-1,1);
      };
      const start=joint(x1,z1,true),end=joint(x2,z2,false);
      function ribbon(a,b,w,v,H,color){
        const at=(t,u)=>point(t+u*(start+(end-start)*t/d),u,H);
        const A=at(a,w),B=at(b,w),C=at(b,v),D=at(a,v);
        face(A,B,C,color);face(A,C,D,color);
      }
      const count=Math.max(1,Math.ceil(d/1.5));
      for(const side of [-1,1]){
        const edge=side*width/2;
        for(let i=0;i<count;i++){
          const a=d*i/count,b=d*(i+1)/count;
          const [X,,Z]=point((a+b)/2,edge+.32*side,h);
          if(nearby(X,Z).some(t=>t.way!==s.way && t.y1==null && distanceTo(t,X,Z)<t.width/2+.12))continue;
          ribbon(a,b,edge-.34*side,edge-.12*side,h+.017,white);
          ribbon(a,b,edge,edge+.65*side,h+.055,[.18,.2,.22]);
          ribbon(a,b-.025,edge,edge+.65*side,h+.115,[.62,.61,.56]);
          for(let k=1;k<=3;k++){
            const t=a+k*(b-a)/5;
            ribbon(t,t+.045,edge+.12*side,edge+.53*side,h+.122,black);
          }
        }
      }
    }
    // The Sukhdev Nagar cross-link is a flush paved opening below the flyover.
    if (!fresh && s.way!==18704 && (details || s.templeLane))
      for (let a = 0; a < d; a += 2) {
        let b = Math.min(a + 2, d);
        if (b - a < 0.07) continue;
        for (let side of [-1, 1]) {
          if(side===s.serviceSide) continue;
          let e = side * (width / 2 + 0.02),
            f = e + side * 0.55,
            [x, _, z] = point((a + b) / 2, e, h);
          if (junction && Math.hypot(x - junction.x, z - junction.z) < junction.radius + 8) continue;
          // Bound the whole slab against other road capsules at a bend.
          const extent=(s.cls!==4||s.templeLane)?2.55:.55;
          const [cx,,cz]=point((a+b)/2,e+side*extent/2,h);
          const reach=Math.hypot((b-a)/2,extent/2);
          if(nearby(cx,cz).some(r=>r!==s&&distanceTo(r,cx,cz)<=r.width/2+reach))continue;
          strip(a, b, e, f, h + 0.055, h + 0.055, [0.13, 0.145, 0.16]);
          strip(a, b, e, e, h, h + 0.119, [0.44, 0.45, 0.42]);
          strip(a, b - 0.04, e, f, h + 0.119, h + 0.119, a % 4 ? [0.51, 0.53, 0.49] : [0.58, 0.57, 0.54]);
          if(s.cls!==4 || s.templeLane){
            const back=f+side*2;
            strip(a,b,f,back,h+.12,h+.12,[.35,.31,.28]);
            for(let j=0;j<2;j++){
              const t=f+j*side;
              strip(a,b-.025,t,t+.98*side,h+.125,h+.125,(a/2+j)%2?[.65,.56,.44]:[.59,.5,.39]);
            }
            strip(a,b,back,back,h,h+.125,[.4,.39,.36]);
          }
          if (a % 6 === 0)
            for (let k = 0; k < 4; k++)
              strip(
                a + 0.09 * k,
                Math.min(b, a + 0.09 * k + 0.05),
                e + 0.12 * side,
                f - 0.12 * side,
                h + 0.128,
                h + 0.128,
                black
              );
        }
      }
    if (!fresh && s.way!==18704 && (!isMajorRoad(s.cls) || s.serviceSide || s.way===247) && !junction && !s.circle) {
      for (const side of [-1,1]) {
        const edge = side*(width/2-0.26);
        strip(0,d,edge,edge+side*0.15,h+0.012,h+0.012,white);
      }
    }
    if (s.way===18704) {
      strip(0,d,-5,5,.061,.061,c);
      for(let a=.4;a<d-.5;a+=1) strip(a,a+.46,1.6,4.55,.068,.068,white);
    }
    if (s.plaza && !junction) {
      for (let w of [-3.5,3.5]) for (let a=0;a<d;a+=8)
        strip(a,Math.min(d,a+3),w-.065,w+.065,h+.009,h+.009,white);
    }
    if (s.median) {
      const m=s.median, L=Math.hypot(m.x2-m.x1,m.z2-m.z1);
      x1=m.x1; z1=m.z1; dx=(m.x2-x1)/L; dz=(m.z2-z1)/L;
      divider(s,h,point,strip);
      x1=s.x1; z1=s.z1; dx=(x2-x1)/d; dz=(z2-z1)/d;
    } else divider(s,h,point,strip);
    if (s.circle && !junction?.syntheticRing) {
      let [x, z, r] = s.circle;
      disk(x, z, r, 0.09, white, 40);
      disk(x, z, r - 0.32, 0.11, [0.12, 0.34, 0.13], 40);
      for (let k = 0; k < 32; k++) {
        let a = (k * PI) / 16,
          b = ((k + 1) * PI) / 16;
        let pt = (theta, y) => [x + r * Math.cos(theta), y, z + r * Math.sin(theta)];
        let A = pt(a, 0),
          B = pt(b, 0),
          C = pt(b, 0.36),
          D = pt(a, 0.36);
        face(A, B, C, k % 2 ? gold : black);
        face(A, C, D, k % 2 ? gold : black);
      }
    }
  }
  var g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(col), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nor), 3));
  let uv = [];
  for (let k = 0; k < pos.length; k += 3) uv.push(pos[k] / 4.7, pos[k + 2] / 4.7);
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  let road = new THREE.Mesh(g, roadMat);
  if (rods.length) road.add(ironPanels(rods));
  props?.attach(road);
  trees?.spans(road,roadTrees);
  road.receiveShadow = true;
  return road;
}
var TINTS = [
  [1, 1, 1],
  [0.94, 0.85, 0.77],
  [0.79, 0.84, 0.91],
  [0.91, 0.79, 0.79],
  [0.84, 0.91, 0.79], [1,.82,.62], [.75,.89,.87], [.88,.81,.93], [.95,.78,.69]
];
function buildBuildings(i, j) {
  var l = buildingsAt(i, j);
  if (!l.length) return null;
  let signs = [],yardTrees=[];
  var front = [],
    fu = [],
    wp = [],
    wu = [],
    wc = [],
    rp = [],
    rc = [],
    boxes = [];
  l.forEach(function (b) {
    var p = b.pts,
      n = p.length / 2,
      h = b.h,
      t = TINTS[b.t],
      acc = 0;
    if (Math.abs(p[0] - p[p.length - 2]) < 0.01 && Math.abs(p[1] - p[p.length - 1]) < 0.01) n--;
    if (n < 3) return;
    if (b.tree) {
      let x = b.x0 + 0.28,
        z = b.z0 + 0.28;
      function tier(y, Y, r, R, c) {
        for (let k = 0; k < 8; k++) {
          let pt = (i, H, D) => [x + Math.cos((i * PI) / 4) * D, H, z + Math.sin((i * PI) / 4) * D];
          let a = pt(k, y, r),
            b = pt(k + 1, y, r),
            d = pt(k, Y, R),
            e = pt(k + 1, Y, R);
          rp.push(...a, ...d, ...e, ...a, ...e, ...b);
          for (let j = 0; j < 6; j++) rc.push(...c);
        }
      }
      const start=rp.length;
      tier(0, h * 0.68, 0.29, 0.17, [0.24, 0.13, 0.06]);
      tier(h * 0.36, h * 0.64, 0.6, 2, [0.06, 0.19, 0.07]);
      tier(h * 0.64, h, 2, 0, [0.14, 0.36, 0.11]);
      yardTrees.push({x,z,y:0,h,w:4.5,start,end:rp.length});
      boxes.push(b);
      return;
    }
    const seed = Math.abs(Math.floor(b.x0 * 83 + b.z0 * 147)),
      style = b.use === 1 ? [0, 1, 5, 7][seed % 4] : b.use === 2 ? 3 : b.use === 3 ? 2 : seed % 8;
    if(!b.brand&&!b.metro)t=TINTS[(seed+(b.t||0))%TINTS.length];
    const storefront = b.brand || b.use === 3 || (!b.use && seed % 5 === 1);
    let area = 0,
      best = b.brand ? Infinity : 32,
      shop = -1;
    for (let k = 0; k < n; k++) {
      let a = k * 2,
        c = ((k + 1) % n) * 2;
      area += p[a] * p[c + 1] - p[c] * p[a + 1];
      if (h < 4 || Math.hypot(p[a] - p[c], p[a + 1] - p[c + 1]) < 4) continue;
      let mx = (p[a] + p[c]) / 2,
        mz = (p[a + 1] + p[c + 1]) / 2;
      if (shop < 0 && b.brand) shop = k;
      for (let r of nearby(mx, mz)) {
        let d = distanceTo(r, mx, mz);
        if (d < best) {
          best = d;
          shop = k;
        }
      }
    }
    if(b.metro) shop=0;
    for (var a = 0; a < n; a++) {
      var c = (a + 1) % n,
        x1 = p[a * 2],
        z1 = p[a * 2 + 1],
        x2 = p[c * 2],
        z2 = p[c * 2 + 1],
        len = Math.sqrt((x2 - x1) * (x2 - x1) + (z2 - z1) * (z2 - z1)),
        u0 = acc / 6,
        u1 = (acc + len) / 6,
        v = h / 6;
      acc += len;
      if (len < 0.01) continue;
      let dx = (x2 - x1) / len,
        dz = (z2 - z1) / len,
        sign = area > 0 ? 1 : -1;
      function point(u, y, r = 0) {
        return [x1 + dx * u + sign * dz * r, y, z1 + dz * u - sign * dx * r];
      }
      function panel(dst, uv, A, B, C, D, u, v, U, V) {
        pushTri(dst, A, B, C);
        pushTri(dst, A, C, D);
        uv.push(u, v, U, v, U, V, u, v, U, V, u, V);
      }
      function ledge(y, r, depth, color) {
        let A = point(0, y),
          B = point(len, y),
          C = point(len, y, r),
          D = point(0, y, r);
        pushTri(rp, A, B, C);
        pushTri(rp, A, C, D);
        pushTri(rp, D, C, point(len, y - depth, r));
        pushTri(rp, D, point(len, y - depth, r), point(0, y - depth, r));
        for (let k = 0; k < 12; k++) rc.push(...color);
      }
      let cols = Math.min(14, Math.max(1, Math.round(len / 7))),
        rows = Math.min(10, Math.ceil(h / 13));
      for (let j = 0; j < cols; j++)
        for (let k = 0; k < rows; k++) {
          let u = (j * len) / cols,
            U = ((j + 1) * len) / cols,
            y = (k * h) / rows,
            Y = ((k + 1) * h) / rows;
          let tx = (style % 4) * 0.25,
            ty = style < 4 ? 0.5 : 0;
          panel(
            wp,
            wu,
            point(u, y),
            point(U, y),
            point(U, Y),
            point(u, Y),
            tx + 0.002,
            ty + 0.002,
            tx + 0.248,
            ty + 0.125 * clamp(Math.round(h / rows / 3.3), 1, 4) - 0.002
          );
          for (let q = 0; q < 6; q++) wc.push(...t);
        }
      if (a === shop && len > 5 && h > 6 && style !== 2 && (quality!=='lite'||seed%2)) {
        // Projecting balconies with individual masonry cheeks and steel rails.
        function beam(u, U, y, Y, r, tint) {
          let A = point(u, y, r),
            B = point(U, y, r),
            C = point(U, Y, r),
            D = point(u, Y, r);
          pushTri(rp, A, B, C);
          pushTri(rp, A, C, D);
          for (let v = 0; v < 6; v++) rc.push(...tint);
        }
        const steel = [0.11, 0.15, 0.16];
        for (let y = 4.1; y < h - 2; y += quality==='lite'?6.68:3.34) {
          let u = Math.max(0.2, (len - 7) / 2),
            U = len - u;
          ledge(y, 0.78, 0.18, [0.64, 0.59, 0.51]);
          beam(u, U, y + 0.9, y + 0.98, 0.76, steel);
          beam(u, U, y + 0.08, y + 0.21, 0.76, steel);
          for (let k = u; k < U; k += compact ? 0.65 : 0.37) beam(k, k + 0.047, y + 0.1, y + 0.95, 0.76, steel);
        }
      }
      if (style !== 2) ledge(h + 0.09, 0.25, 0.28, [0.54, 0.51, 0.48]);
      if (a === shop && storefront) {
        let w = Math.min(9, len - 0.24),
          u = (len + sign * w) / 2,
          U = len - u,
          id = b.brand ? 15 : (seed >> 3) % 15,
          tx = (id % 4) * 0.25,
          ty = 0.75 - (id >> 2) * 0.25;
        if (b.brand) {
          let o = raisedLetters(b.brand, w, .88);
          o.position.set(...point(len / 2, 3.36, 0.12));
          o.rotation.y = Math.atan2(sign * dz, -sign * dx);
          signs.push(o);
        }
        panel(
          front,
          fu,
          point(u, 0.04, 0.06),
          point(U, 0.04, 0.06),
          point(U, 3.8, 0.06),
          point(u, 3.8, 0.06),
          tx + 0.001,
          ty + 0.001,
          tx + 0.249,
          ty + 0.249
        );
        ledge(2.84, 0.84, 0.14, seed % 2 ? [0.56, 0.13, 0.06] : [0.055, 0.21, 0.22]);
      } else if (a === shop && len > 4) {
        // Recessed timber entrance, slim transom and concrete lintel.
        let u = len * 0.5;
        for (let [r, w, y, Y, color] of [
          [0.04, 0.92, 0.02, 2.62, [0.27, 0.24, 0.19]],
          [0.08, 0.74, 0.04, 2.31, [0.112, 0.058, 0.028]],
          [0.1, 0.69, 2.34, 2.53, [0.12, 0.26, 0.3]],
          [0.12, 0.025, 0.03, 2.31, [0.39, 0.26, 0.14]],
          [0.13, 0.18, 1.08, 1.14, [0.68, 0.54, 0.32]]
        ]) {
          let A = point(u - w, y, r),
            B = point(u + w, y, r),
            C = point(u + w, Y, r),
            D = point(u - w, Y, r);
          pushTri(rp, A, B, C);
          pushTri(rp, A, C, D);
          for (let j = 0; j < 6; j++) rc.push(...color);
        }
        ledge(2.85, 0.56, 0.12, [0.48, 0.45, 0.41]);
      } else if (style === 5 || style === 0)
        for (let y = 3.3; y < h; y += 3.3) ledge(y, 0.61, 0.19, [0.67, 0.65, 0.61]);
    }
    var contour = [];
    for (var a2 = 0; a2 < n; a2++) contour.push(new THREE.Vector2(p[a2 * 2], p[a2 * 2 + 1]));
    var tris = THREE.ShapeUtils.triangulateShape(contour, []);
    tris.forEach(function (f) {
      for (var q = 0; q < 3; q++) {
        var pt = contour[f[q]];
        rp.push(pt.x, h, pt.y);
        rc.push(0.2, 0.21, 0.27);
      }
    });
    // Rooftop water tanks are illustrative. Only place them on a broad, closed roof.
    if (quality!=='lite' && seed % (compact?7:4) === 1 && h >= 6 && b.x1 - b.x0 > 6 && b.z1 - b.z0 > 6) {
      let x = (b.x1 + b.x0) / 2,
        z = (b.z1 + b.z0) / 2;
      if (inPoly(p, x, z))
        for (let j = 0; j < 10; j++) {
          let pt = (k, r, y) => [x + r * Math.cos((k * PI) / 5), h + y, z + r * Math.sin((k * PI) / 5)];
          for (let [r, R, y, Y, c] of [
            [0.74, 0.74, 0, 1.32, 0.074],
            [0.76, 0.76, 0.33, 0.41, 0.17],
            [0.76, 0.76, 0.94, 1.02, 0.17],
            [0.74, 0.001, 1.32, 1.52, 0.09]
          ]) {
            let A = pt(j, r, y),
              B = pt(j + 1, r, y),
              C = pt(j + 1, R, Y),
              D = pt(j, R, Y);
            pushTri(rp, A, B, C);
            pushTri(rp, A, C, D);
            for (let k = 0; k < 6; k++) rc.push(c, c * 1.08, c * 1.21);
          }
        }
    }
    boxes.push(b);
  });
  var out = { meshes: signs, boxes: boxes };
  if (front.length) {
    let geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(front, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(fu, 2));
    out.meshes.push(new THREE.Mesh(geo, shopMat));
  }
  if (wp.length) {
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(wp), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(wu), 2));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(wc), 3));
    g.computeVertexNormals();
    out.meshes.push(new THREE.Mesh(g, wallMat));
  }
  if (rp.length) {
    var g2 = new THREE.BufferGeometry(),
      rn = [];
    for (var q2 = 0; q2 < rp.length / 3; q2++) rn.push(0, 1, 0);
    g2.setAttribute('position', new THREE.BufferAttribute(new Float32Array(rp), 3));
    g2.setAttribute('color', new THREE.BufferAttribute(new Float32Array(rc), 3));
    g2.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(rn), 3));
    const roof=new THREE.Mesh(g2,roofMat);
    trees?.spans(roof,yardTrees);
    out.meshes.push(roof);
  }
  out.meshes.forEach((m) => {
    m.castShadow = true;
    m.receiveShadow = true;
  });
  return out;
}
var chunks = new Map(),
  RR = compact ? 2 : 3,
  BR = compact ? 1 : 2,
  focusKey = '',
  lastScan = 0;
function disposeMesh(m) {
  trees?.remove(m);
  if (m.userData.garden) m.dispose();
  if (m.userData.sign) {
    if(m.isInstancedMesh)m.dispose();
    m.material.map.dispose();
    m.material.dispose();
  }
  scene.remove(m);
  for(const child of m.children){
    if(child.isInstancedMesh)child.dispose();
    if(child.name==='Utility wires')child.geometry.dispose();
  }
  m.geometry.dispose();
}
function updateChunks(px, pz, budget) {
  if (flat) return;
  for (let g of landmarks)
    g.visible = !insideMall && Math.hypot(g.position.x - px, g.position.z - pz) < (g.userData.summit ? 850 : compact ? 420 : 750);
  var ci = Math.floor(px / CH),
    cj = Math.floor(pz / CH),
    todo = [];
  for (var i = ci - RR; i <= ci + RR; i++)
    for (var j = cj - RR; j <= cj + RR; j++) {
      var d = Math.max(Math.abs(i - ci), Math.abs(j - cj)),
        k = ck(i, j),
        c = chunks.get(k);
      if (!c) {
        c = { i: i, j: j, road: undefined, bld: undefined };
        chunks.set(k, c);
      }
      const lite=quality==='lite';
      const detailed=d<=(lite?0:1);
      if (c.road === undefined || c.detail!==detailed || (detailed&&c.lite!==lite)) todo.push([d, c, 0]);
      if ((d > BR || c.buildLite!==lite) && c.bld) {
        c.bld.meshes.forEach(disposeMesh);
        c.bld = undefined;
      }
      if (d <= BR && c.bld === undefined) todo.push([d - 0.5, c, 1]);
    }
  todo.sort(function (a, b) {
    return a[0] - b[0];
  });
  for (var t = 0; t < todo.length && t < budget; t++) {
    var c2 = todo[t][1];
    if (todo[t][2] === 0) {
      if (c2.road) disposeMesh(c2.road);
      c2.detail = todo[t][0] <= (quality === 'lite' ? 0 : 1);
      c2.lite=quality==='lite';
      c2.road = buildRoads(c2.i, c2.j, c2.detail);
      if (c2.road) scene.add(c2.road);
      else c2.road = null;
    } else {
      c2.buildLite=quality==='lite';
      c2.bld = buildGarden(c2.i, c2.j, buildBuildings(c2.i, c2.j));
      if (c2.bld)
        c2.bld.meshes.forEach(function (m) {
          scene.add(m);
        });
      else c2.bld = null;
    }
  }
  chunks.forEach(function (c, k) {
    if (Math.max(Math.abs(c.i - ci), Math.abs(c.j - cj)) > RR + 1) {
      if (c.road) disposeMesh(c.road);
      if (c.bld) c.bld.meshes.forEach(disposeMesh);
      chunks.delete(k);
    }
  });
}
function collideBoxes(x, z, rad, out, level = 0) {
  var ci = Math.floor(x / CH),
    cj = Math.floor(z / CH),
    hit = false;
  for (var i = ci - 1; i <= ci + 1; i++)
    for (var j = cj - 1; j <= cj + 1; j++) {
      var c = chunks.get(ck(i, j));
      if (!c || !c.bld) continue;
      var bx = c.bld.boxes;
      for (var k = 0; k < bx.length; k++) {
        var b = bx[k];
        if (x > b.x0 - rad && x < b.x1 + rad && z > b.z0 - rad && z < b.z1 + rad) {
          let best = Infinity,
            px,
            pz,
            p = b.pts;
          for (let u = 0, v = p.length - 2; u < p.length; v = u, u += 2) {
            let dx = p[u] - p[v],
              dz = p[u + 1] - p[v + 1],
              t = clamp(((x - p[v]) * dx + (z - p[v + 1]) * dz) / (dx * dx + dz * dz || 1), 0, 1);
            let ex = p[v] + dx * t,
              ez = p[v + 1] + dz * t,
              d = Math.hypot(x - ex, z - ez);
            if (d < best) {
              best = d;
              px = ex;
              pz = ez;
            }
          }
          let inside = inPoly(p, x, z);
          if ((!inside && best >= rad) || paved(x, z)) continue;
          let scale = ((inside ? -1 : 1) * (rad + 0.002)) / (best || 1);
          x = px + (x - px) * scale;
          z = pz + (z - pz) * scale;
          hit = true;
        }
      }
    }
  const contact=level<.85&&!MAP?.demo&&venueContact(x,z,rad);
  if(contact){[x,z]=contact;hit=true}
  const trunk=renderer && treeContact(x,z,rad);
  if(trunk){[x,z]=trunk;hit=true}
  out.hit = hit;
  return collideMedian(x,z,rad,out,level);
}
function collideMedian(x,z,rad,out,level) {
  for (const road of nearby(x,z)) {
    if(road.pillarStrip && level<=.85 && Math.min(road.y1,road.y2)>3){
      const hit=medianContact(road,pillarRuns(road),x,z,rad+1.55);
      if(hit){[x,z]=hit;out.hit=true;}
    }
    const median=road.median || road;
    if (distanceTo(median,x,z) > rad+0.38 || !medianAtLevel(road,x,z,level)) continue;
    const pushed = medianContact(median,roadRuns(road),x,z,rad);
    if (pushed) {
      [x,z] = pushed;
      out.hit = true;
    }
  }
  if (level > 1) {
    out.x=x;
    out.z=z;
    return out;
  }
  return siteCollision(x, z, rad, out);
}

/* ================= models ================= */
const sharedMaterials = new Set();
var MATC = {},
  HG = null;
function lam(c) {
  if (!MATC[c]) {
    MATC[c] = new THREE.MeshLambertMaterial({ color: c });
    sharedMaterials.add(MATC[c]);
  }
  return MATC[c];
}
function profile(rows) {
  let v = [],
    idx = [],
    n = 24;
  rows.forEach(([y, x, z, d = 0], j) => {
    for (let i = 0; i < n; i++) {
      let a = (i * 2 * PI) / n;
      v.push(x * Math.sin(a), y, d + z * Math.cos(a));
      if (j) {
        let k = (j - 1) * n + i,
          l = (j - 1) * n + ((i + 1) % n);
        idx.push(k, l, k + n, l, l + n, k + n);
      }
    }
  });
  let g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
function humanGeo() {
  if (HG) return HG;
  HG = {
    chest: new THREE.CylinderGeometry(0.2, 0.165, 0.56, 14),
    pelvis: new THREE.CylinderGeometry(0.165, 0.18, 0.2, 14),
    neck: new THREE.CylinderGeometry(0.052, 0.058, 0.12, 10),
    head: new THREE.SphereGeometry(0.11, 16, 12),
    hair: new THREE.SphereGeometry(0.118, 16, 10, 0, PI * 2, 0, PI * 0.62),
    eye: new THREE.SphereGeometry(0.008, 8, 6),
    shoulder: new THREE.SphereGeometry(0.058, 10, 8),
    uarm: new THREE.CylinderGeometry(0.061, 0.047, 0.29, 9),
    farm: new THREE.CylinderGeometry(0.047, 0.031, 0.27, 9),
    hand: new THREE.SphereGeometry(0.04, 8, 6),
    thigh: new THREE.CylinderGeometry(0.078, 0.062, 0.44, 10),
    shin: new THREE.CylinderGeometry(0.058, 0.044, 0.42, 10),
    knee: new THREE.SphereGeometry(0.06, 8, 6),
    shoe: new THREE.BoxGeometry(0.1, 0.07, 0.26)
  };
  HG.chest = profile([
    [-0.28, 0.16, 0.102],
    [-0.21, 0.176, 0.121],
    [-0.18, 0.165, 0.117],
    [-0.15, 0.174, 0.12],
    [-0.09, 0.16, 0.112],
    [0.07, 0.189, 0.126],
    [0.14, 0.205, 0.139],
    [0.2, 0.217, 0.125],
    [0.232, 0.2, 0.115],
    [0.26, 0.147, 0.091],
    [0.286, 0.075, 0.072],
    [0.29, 0.01, 0.01]
  ]);
  HG.head = profile([
    [-0.107, 0.023, 0.04, 0.04],
    [-0.095, 0.065, 0.067, 0.029],
    [-0.058, 0.092, 0.09, 0.01],
    [-0.012, 0.104, 0.107],
    [0.032, 0.105, 0.109],
    [0.078, 0.099, 0.1],
    [0.105, 0.06, 0.065],
    [0.116, 0.001, 0.001]
  ]);
  HG.thigh = profile([
    [-0.45, 0.063, 0.066],
    [-0.37, 0.07, 0.073],
    [-0.24, 0.078, 0.084],
    [-0.13, 0.087, 0.098],
    [-0.05, 0.094, 0.104],
    [0.01, 0.09, 0.094]
  ]);
  HG.shin = profile([
    [-0.44, 0.056, 0.058],
    [-0.385, 0.063, 0.061],
    [-0.36, 0.058, 0.061],
    [-0.27, 0.059, 0.066],
    [-0.159, 0.067, 0.077, -0.008],
    [-0.07, 0.068, 0.072],
    [0, 0.065, 0.067]
  ]);
  HG.shoe = profile([
    [-0.04, 0.001, 0.001],
    [-0.039, 0.064, 0.137],
    [-0.012, 0.066, 0.138],
    [0.014, 0.061, 0.125],
    [0.042, 0.054, 0.077, -0.039],
    [0.069, 0.053, 0.062, -0.043],
    [0.07, 0.001, 0.001, -0.04]
  ]);
  return HG;
}
function hm(geo, c, x, y, z, parent) {
  var m = new THREE.Mesh(geo, lam(c));
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}
function makeHuman(shirt, skin, pants) {
  var G = humanGeo(),
    g = new THREE.Group(),
    body = new THREE.Group();
  g.add(body);
  pants = pants || [0x27304a, 0x2d2d33, 0x4a3b2a, 0x35404f][shirt % 4];
  var hairC = [0x15110e, 0x2a1b12, 0x1a1a1a][shirt % 3],
    shoeC = 0x1b1b1f;
  hm(G.pelvis, pants, 0, 0.93, 0, body).scale.z = 0.72;
  var torso = new THREE.Group();
  torso.position.set(0, 0.92, 0);
  body.add(torso);
  hm(G.chest, shirt, 0, 0.28, 0, torso).scale.z = 1;
  hm(G.neck, skin, 0, 0.62, 0, torso);
  var head = new THREE.Group();
  head.position.set(0, 0.72, 0);
  torso.add(head);
  hm(G.head, skin, 0, 0, 0, head).scale.y = 1.15;
  var hair = hm(G.hair, hairC, 0, 0.005, -0.012, head);
  hair.scale.y = 1.15;
  hair.scale.y = 1.32;
  hair.position.y = 0.012;
  hair.rotation.x = -0.8;
  hair.scale.z = 1.09;
  hm(G.eye, 0x14110f, -0.04, 0.02, 0.104, head);
  hm(G.eye, 0x14110f, 0.04, 0.02, 0.104, head);
  head.scale.set(0.87, 1, 1);
  for (let side of [-1, 1]) {
    hm(G.eye, skin, side * 0.108, -0.003, 0, head).scale.set(1.55, 3.2, 1.6);
    hm(G.eye, hairC, side * 0.042, 0.04, 0.105, head).scale.set(2.8, 0.54, 0.6);
  }
  hm(G.eye, skin, 0, -0.004, 0.106, head).scale.set(1.55, 2.6, 1.8);
  hm(G.eye, 0x723f34, 0, -0.048, 0.102, head).scale.set(3, 0.53, 0.5);
  hm(G.pelvis, 0x242127, 0, 0.98, 0, body).scale.set(1.03, 0.22, 0.74);
  hm(G.neck, 0x272329, 0, 0.565, 0, torso).scale.set(1.48, 0.23, 1.48);
  for (let sd of [-1, 1]) {
    hm(new THREE.BoxGeometry(0.016, 0.016, 0.12), 0x171517, sd * 0.069, 0.53, 0.045, torso).rotation.z = sd * 0.34;
    hm(new THREE.BoxGeometry(0.063, 0.078, 0.013), shirt, sd * 0.1, 0.385, 0.112, torso);
  }
  hm(new THREE.BoxGeometry(0.008, 0.46, 0.009), 0x383331, 0, 0.295, 0.123, torso);
  var legs = [],
    knees = [],
    arms = [],
    elbows = [];
  [-1, 1].forEach(function (sd) {
    var sh = new THREE.Group();
    sh.position.set(sd * 0.207, 0.52, 0);
    torso.add(sh);
    hm(G.shoulder, shirt, 0, -0.028, 0, sh).scale.set(1.13, 1.31, 1.32);
    hm(G.uarm, shirt, 0, -0.12, 0, sh).scale.set(1.13, 0.72, 1.28);
    hm(G.uarm, skin, 0, -0.245, 0, sh).scale.set(0.91, 0.45, 1.05);
    sh.rotation.z = sd * 0.064;
    var el = new THREE.Group();
    el.position.set(0, -0.29, 0);
    sh.add(el);
    hm(G.farm, skin, 0, -0.135, 0, el);
    hm(G.hand, skin, 0, -0.29, 0, el).scale.set(0.75, 1.65, 1.14);
    arms.push(sh);
    elbows.push(el);
    var hip = new THREE.Group();
    hip.position.set(sd * 0.1, 0.92, 0);
    body.add(hip);
    hm(G.thigh, pants, 0, 0, 0, hip);
    var kn = new THREE.Group();
    kn.position.set(0, -0.44, 0);
    hip.add(kn);
    hm(G.knee, pants, 0, 0, 0, kn);
    hm(G.shin, pants, 0, 0, 0, kn);
    hm(G.shoe, shoeC, 0, -0.45, 0.05, kn);
    legs.push(hip);
    knees.push(kn);
  });
  g.userData = { legs: legs, knees: knees, arms: arms, elbows: elbows, torso: torso, body: body, phase: 0 };
  return g;
}
function swing(g, amt, dt, sp) {
  var u = g.userData,
    run = sp > 12 ? 1.3 : 1,
    ph;
  u.walkBlend=(u.walkBlend||0)+(amt-(u.walkBlend||0))*-Math.expm1(-dt*12);
  amt=u.walkBlend;
  u.breath=(u.breath||0)+dt;
  u.phase += dt * sp;
  ph = u.phase;
  for (var i = 0; i < 2; i++) {
    var p = ph + i * PI,
      s = Math.sin(p);
    u.legs[i].rotation.x = (s * 0.47 - 0.12) * amt * run;
    u.knees[i].rotation.x = (Math.max(0, Math.cos(p)) * 0.99 * run + 0.05) * amt;
    u.arms[i].rotation.x = -s * 0.55 * amt * run;
    u.elbows[i].rotation.x = -(0.1 + 0.45 * amt * run * (0.5 + 0.5 * s));
  }
  u.torso.rotation.y = -Math.sin(ph) * 0.145 * amt;
  u.torso.rotation.z = Math.cos(ph) * 0.034 * amt;
  u.torso.rotation.x = amt * (run > 1 ? 0.16 : 0.04);
  u.body.position.y = 0.063 + .006*Math.sin(u.breath*2.1)*(1-amt) + 0.034 * amt * (Math.abs(Math.cos(ph)) - 1);
}
const { makeCar, roll, suspension, releaseVehicle, pack } = createGarage({ hm, lam, canvasTex, sharedMaterials });
function makeLabel(text, color) {
  var c = document.createElement('canvas');
  c.width = 512;
  c.height = 96;
  var g = c.getContext('2d');
  g.font = '700 44px Inter,Arial,sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  var w = Math.min(500, g.measureText(text).width + 36);
  g.fillStyle = 'rgba(10,12,28,.78)';
  g.fillRect(256 - w / 2, 10, w, 76);
  g.fillStyle = color || '#fff';
  g.fillText(text, 256, 50, 480);
  var s = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthTest: false, fog: false })
  );
  s.scale.set(26, 4.9, 1);
  s.renderOrder = 10;
  return s;
}

/* ================= state ================= */
var jumpY = 0,
  jumpV = 0,
  ride = null,
  skinIndex = 0,
  braking = false;
function jump() {
  if (mode === 'foot' && !ride && jumpY === 0) jumpV = 5.4;
}
var portrait = false;
const fillLight = new THREE.DirectionalLight(0xfff3de, 0.25);
scene.add(fillLight);
scene.add(fillLight.target);
const edgeLight = new THREE.DirectionalLight(0xdceaff, 0.24);
scene.add(edgeLight);
scene.add(edgeLight.target);

let cockpit = false,
  priorView = null;
function focusFace() {
  if (flat) return;
  if (mode === 'car' && !ride) {
    cockpit = !cockpit;
    lookIdle = 0;
    yaw = car.h + PI;
    pitch = 0.18;
    return;
  }
  if (ride) return;
  if (!actors[current]) return toast('Loading character…');
  if (portrait && priorView) {
    [yaw, pitch] = priorView;
    priorView = null;
  } else priorView = [yaw, pitch];
  if (mode !== 'foot' || ride) return;
  portrait = !portrait;
  if (portrait) {
    yaw = P.mesh.rotation.y + 0.18;
    pitch = 0.02;
  }
}
$('portrait').onclick = focusFace;
var actors = [],
  current = 0;
const cabinFloor = new THREE.Plane(new THREE.Vector3(0, 1, 0), 5);
const templates = [];
function poseRig(g, index) {
  templates[index] = copyRig(g.scene);
  const actor = (actors[index] = createRig(g.scene, index, P.mesh, cabinFloor, false, portraitLight));
  actor.dress(outfit);
  actor.wrap.visible = index === current;
  if (actors[current]) P.mesh.userData.body.visible = false;
}
function loadActor(index) {
  return new Promise((resolve) => {
    const loader = new THREE.GLTFLoader(),
      path = 'characters/hd' + index + '.glb';
    const fail = (err) => {
      console.warn('Character unavailable', index, err);
      resolve();
    };
    const ready = (g) => {
      try {
        poseRig(g, index);
        resolve();
      } catch (e) {
        fail(e);
      }
    };
    try {
      if (window.ranchiAssets) loader.parse(embeddedFile(path).buffer, '', ready, fail);
      else loader.load(path, ready, undefined, fail);
    } catch (e) {
      fail(e);
    }
  });
}
const pendingActors=new Map();
async function ensureActor(index){
  if(flat||actors[index])return;
  if(!pendingActors.has(index)){
    pendingActors.set(index,loadActor(index).finally(()=>pendingActors.delete(index)));
  }
  await pendingActors.get(index);
}
function changePerson() {
  if (flat || ride || mode !== 'foot') return;
  if(lowMemory){
    const next=(current+1)%4;
    selectActor(next);
    net.hello();
    return toast($('actor').selectedOptions[0].text+' · '+(next+1)+' / 4');
  }
  let next = [1, 2, 3, 4]
    .map((n) => (current + n) % 4)
    .find((n) => actors[n] && (!actors[current] || n !== current));
  if (next === undefined) return toast('Loading character…');
  selectActor(next);
  net.hello();
  toast($('actor').selectedOptions[0].text + ' · ' + (1 + current) + ' / 4');
}
function rideStep(dt) {
  if (!ride) return;
  ride.t = Math.min(1, ride.t + dt * 1.06);
  let k = ride.enter ? ride.t : 1 - ride.t,
    a = k * k * (3 - 2 * k);
  if (ride.enter && ride.distance > 0) {
    const step = Math.min(ride.distance, dt * 2.6);
    P.x += ((ride.doorX - P.x) * step) / ride.distance;
    P.z += ((ride.doorZ - P.z) * step) / ride.distance;
    P.mesh.rotation.y = lerpAngle(
      P.mesh.rotation.y,
      Math.atan2(ride.doorX - P.x, ride.doorZ - P.z),
      Math.min(1, dt * 10)
    );
    P.mesh.position.set(P.x, 0, P.z);
    ride.distance -= step;
    ride.t = 0;
    return;
  }
  const swingOpen = Math.min(1, k / 0.26, (1 - k) / 0.27);
  car.mesh.userData.door.rotation.y = -ride.side * Math.sin((swingOpen * PI) / 2) * 1.12;
  a = clamp((k - 0.15) / 0.7, 0, 1);
  a = a * a * (3 - 2 * a);
  P.x = ride.x + (car.x + Math.cos(car.h) * (car.mesh.userData.two ? 0 : 0.42) - ride.x) * a;
  P.z = ride.z + (car.z - Math.sin(car.h) * (car.mesh.userData.two ? 0 : 0.42) - ride.z) * a;
  P.mesh.rotation.y = lerpAngle(P.mesh.rotation.y, car.h - (ride.side * (1 - a) * PI) / 2, Math.min(1, dt * 12));
  P.mesh.userData.torso.rotation.y = 0.35 * Math.sin(PI * a);
  let u = P.mesh.userData;
  u.legs.forEach((l, i) => {
    l.rotation.x = -a * 1.45;
    u.knees[i].rotation.x = a * 1.3;
    u.arms[i].rotation.x = -a * 0.85;
  });
  P.mesh.position.set(
    P.x,
    (car.level - 0.29) * a + Math.sin(a * PI) * (car.mesh.userData.two ? 0.145 : 0.045),
    P.z
  );
  if (ride.t >= 1) {
    car.mesh.userData.door.rotation.y = 0;
    if (ride.enter) {
      yaw = car.h + PI;
      pitch = nearTrail(car.x,car.z) ? .36 : .24;
      lookIdle = 0;
      toast(compact ? 'Left / right to steer · Hold Gas to drive' : 'WASD · Space brake · Shift drift · F exit');
    }
    mode = ride.enter ? 'car' : 'foot';
    camDist = ride.enter ? 7.8 : 3.7;
    ride = null;
  }
}
var P = { x: 0, z: 0, ry: 0, mesh: makeHuman(0x36566e, 0xb17a55) };
scene.add(P.mesh);
var glow = new THREE.PointLight(0xffd9a0, 0.14, 10);
glow.position.set(0, 3.5, 0);
P.mesh.add(glow);
if (flat) {
  $('switcher').hidden = true;
  $('portrait').hidden = true;
}
// Keep character changes available while decoding additional rigs sequentially on phones.
let portraitLight;
async function lightActors() {
  // Prefilter once for the four local rigs and nearby multiplayer characters.
  const data = await blockAsset('lighting', 256 * 128 * 4);
  const tex = new THREE.DataTexture(data, 256, 128);
  tex.encoding = THREE.RGBEEncoding;
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.flipY = tex.needsUpdate = true;
  const generator = new THREE.PMREMGenerator(renderer);
  try { portraitLight = generator.fromEquirectangular(tex).texture; }
  finally { generator.dispose(); tex.dispose(); }
}
const firstActor = flat ? Promise.resolve() : lightActors().catch(console.warn).then(() => ensureActor(lowMemory?current:0));
// Let the selected default model and city data use the connection first.
let releaseExtraActors;
const cityReady = new Promise(resolve => { releaseExtraActors = resolve; });
const allActors = Promise.all([firstActor, cityReady]).then(async () => {
  if (flat) return;
  if(lowMemory)return;
  if (!compact) return Promise.all([1, 2, 3].map(loadActor));
  for (let i = 1; i < 4; i++) {
    await new Promise((r) => setTimeout(r, 350));
    await loadActor(i);
  }
});
allActors.then(() => {
  if (!flat && !lowMemory && !actors[current] && actors.some(Boolean)) {
    selectActor(actors.findIndex(Boolean));
    if (started) net.hello();
  }
});
var myColor = 1,
  outfit = 0;
var car = { mesh: makeCar(myColor, 1), x: 0, z: 0, h: 0, v: 0, steer: 0, present: false };
var mode = 'foot',
  yaw = 0.35,
  pitch = 0.045,
  lookIdle = 9,
  started = false,
  finished = false,
  elapsed = 0,
  spawn = { x: 0, z: 0 },
  places = [];
var keys = {},
  joy = null,
  look = null,
  runBtn = false,
  tmp = { x: 0, z: 0, hit: false };

/* ================= places and beacons ================= */
var BEACON = {
  lake: 0x46a8ff,
  temple: 0xffa23a,
  chowk: 0xffe066,
  park: 0x66e08a,
  ring: 0x4fd8ff,
  other: 0xffffff
};
// Survey points identify businesses. Sign a building only when its polygon contains the point.
// Index into the bundled 2026-12-18 label snapshot.

// Board normals point towards traffic coming from Hanuman Mandir.
// Index by edge location, so a long park remains visible near either end.
const gardenCells = new Map();
function gardenEdges(m) {
  gardenCells.clear();
  for (const poly of m.green || []) {
    if (poly.length < 6) continue;
    let area = 0;
    for (let i = 0, j = poly.length - 2; i < poly.length; j = i, i += 2)
      area += poly[j] * poly[i+1] - poly[i] * poly[j+1];
    const side = Math.sign(area);
    for (let i = 0; i < poly.length; i += 2) {
      const a = poly[i], b = poly[i+1];
      const dx = poly[(i+2)%poly.length]-a, dz = poly[(i+3)%poly.length]-b;
      const length = Math.hypot(dx,dz);
      if (length < .1) continue;
      const n = Math.ceil(length/3);
      for (let k = 0; k < n; k++) {
        const x = a+dx*(k+.5)/n, z = b+dz*(k+.5)/n;
        const key = ck(Math.floor(x/CH),Math.floor(z/CH));
        if (!gardenCells.has(key)) gardenCells.set(key,[]);
        gardenCells.get(key).push({poly,x,z,dx:dx/n,dz:dz/n,side,k});
      }
    }
  }
}
function buildGarden(i,j,buildings) {
  if (MAP.demo) return buildings;
  const edges = gardenCells.get(ck(i,j)) || [];
  const roads = segs.get(ck(i,j)) || [];
  if (!edges.length && !roads.length) return buildings;
  const footprintBins = new Map();
  for (let a=i-1;a<=i+1;a++) for (let b=j-1;b<=j+1;b++)
    for (const f of buildingsAt(a,b))
      if (f.pts && f.x1>=i*CH-60 && f.x0<=(i+1)*CH+60 &&
          f.z1>=j*CH-60 && f.z0<=(j+1)*CH+60) {
        for (let u=Math.floor((f.x0-4)/16);u<=Math.floor((f.x1+4)/16);u++)
          for (let v=Math.floor((f.z0-4)/16);v<=Math.floor((f.z1+4)/16);v++) {
            const key = ck(u,v);
            if (!footprintBins.has(key)) footprintBins.set(key,[]);
            footprintBins.get(key).push(f);
          }
      }
  const localSites = sites.filter(s => Math.abs(s.x-(i+.5)*CH)<CH*1.5 && Math.abs(s.z-(j+.5)*CH)<CH*1.5);
  const junctions = squares.filter(q => Math.abs(q.x-(i+.5)*CH)<CH && Math.abs(q.z-(j+.5)*CH)<CH);
  const occupied = (x,z,r) => footprintBins.get(ck(Math.floor(x/16),Math.floor(z/16)))
    ?.some(f => nearFootprint(x,z,r,f));

  const out = buildings || {meshes:[],boxes:[]};
  const grove=[], gardenParts=[];
  const batch = [[],[],[],[],[]], transform = new THREE.Object3D();
  function add(id,x,y,z,w=1,h=1,d=1,angle=0) {
    transform.position.set(x,y,z);
    transform.rotation.y = angle;
    transform.scale.set(w,h,d);
    transform.updateMatrix();
    batch[id].push(transform.matrix.clone());
  }
  const storefronts=venues.filter(v=>Math.abs(v.cx-(i+.5)*CH)<CH+15 && Math.abs(v.cz-(j+.5)*CH)<CH+15);
  const free = (x,z) => !storefronts.some(v=>(x-v.cx)**2+(z-v.cz)**2<100) && !nearby(x,z).some(s =>
    (s.y1 == null || Math.min(s.y1,s.y2 ?? 0)<2) && distanceTo(s,x,z)<s.width/2+3
  ) && !inWater(x,z) && !occupied(x,z,1.3) &&
    !localSites.some(s => Math.hypot(x-s.x,z-s.z)<Math.max(16,(s.front||0)/2+5) ||
      (s.outline && inPoly(s.outline,x,z))) &&
    !junctions.some(q => Math.hypot(x-q.x,z-q.z)<q.radius+6);
  for (const {poly,x,z,dx,dz,side,k} of edges) {
    const len = Math.hypot(dx,dz), angle = Math.atan2(-dz,dx);
    const nx = -side*dz/len, nz = side*dx/len;
    // Keep crossings open. Only move an obstructed edge into its own plot.
    for (const offset of [0,1,2,3,4,5,6]) {
      const u = x+nx*offset, v = z+nz*offset;
      if (![0,-.5,.5].every(t => free(u+t*dx,v+t*dz) &&
          (!offset || inPoly(poly,u+t*dx,v+t*dz)))) continue;
      add(0,u,1,v,len,2,.26,angle);
      add(1,u,2.065,v,len,.13,.34,angle);
      add(1,u-dx/2,1.12,v-dz/2,.4,2.24,.4,angle);
      if (k%4 === 0) {
        const a = u+nx*2.2, b = v+nz*2.2;
        if (inPoly(poly,a,b) && free(a,b)) {
          const id=3+(k/4)%2;
          grove.push({x:a,z:b,y:0,h:5.7,w:5,refs:[{id:2,index:batch[2].length},{id,index:batch[id].length}]});
          add(2,a,1.5,b);
          add(3+(k/4)%2,a,3.4,b);
        }
      }
      break;
    }
  }
  // Unlabelled green ground has no parcel outlines. Follow the open frontage
  // on both sides of streets, leaving setbacks for buildings and junctions.
  const protectedEdges = new Set();
  for (let a=i-1;a<=i+1;a++) for (let b=j-1;b<=j+1;b++)
    for (const e of gardenCells.get(ck(a,b)) || [])
      protectedEdges.add(ck(Math.floor(e.x/10),Math.floor(e.z/10)));
  function open(x,z) {
    if (protectedEdges.size) {
      const a = Math.floor(x/10), b = Math.floor(z/10);
      for (let u=a-1;u<=a+1;u++) for (let v=b-1;v<=b+1;v++)
        if (protectedEdges.has(ck(u,v))) return false;
    }
    return free(x,z) && !occupied(x,z,4);
  }
  for (const s of roads) {
    if (s.y1 != null || s.round || s.ring || s.serviceSide || s.circle) continue;
    const dx=s.x2-s.x1, dz=s.z2-s.z1, L=Math.hypot(dx,dz);
    if (L < 2) continue;
    const n=Math.ceil(L/4), angle=Math.atan2(-dz,dx);
    for (const side of [-1,1]) {
      const nx=-side*dz/L, nz=side*dx/L;
      const x=s.x1+nx*(s.width/2+4.6), z=s.z1+nz*(s.width/2+4.6);
      let start=-1;
      for (let t=0;t<=n;t++) {
        const u=x+dx*(t+.5)/n, v=z+dz*(t+.5)/n;
        if (t<n && open(u,v) && open(u+nx*5,v+nz*5) &&
            free(u-dx/(2*n),v-dz/(2*n)) && free(u+dx/(2*n),v+dz/(2*n))) {
          if (start<0) start=t;
          continue;
        }
        if (start<0) continue;
        const mid=(start+t)/(2*n), width=L*(t-start)/n;
        add(0,x+dx*mid,1,z+dz*mid,width,2,.26,angle);
        add(1,x+dx*mid,2.065,z+dz*mid,width,.13,.34,angle);
        for (let p=start;p<t;p+=2)
          add(1,x+dx*p/n,1.12,z+dz*p/n,.4,2.24,.4,angle);
        start=-1;
      }
    }
  }
  const colors = [0xb09976,0x685645,0x664321,0x46733a,0x305c32];
  batch.forEach((items,id) => {
    if (!items.length) return;
    const geometry = id < 2 ? new THREE.BoxGeometry(1,1,1) :
      id === 2 ? new THREE.CylinderGeometry(.1,.21,3,6) : new THREE.IcosahedronGeometry(1.65,0);
    const mesh = new THREE.InstancedMesh(geometry,lam(colors[id]),items.length);
    // This Three.js version tests geometry bounds, not individual instances.
    // Each batch owns its geometry, so include every transformed tree or fence.
    geometry.computeBoundingBox();
    const bounds = new THREE.Box3(), part = new THREE.Box3();
    items.forEach((matrix,index) => {
      mesh.setMatrixAt(index,matrix);
      bounds.union(part.copy(geometry.boundingBox).applyMatrix4(matrix));
    });
    geometry.boundingSphere = bounds.getBoundingSphere(new THREE.Sphere());
    mesh.frustumCulled = true;
    mesh.userData.garden = true;
    gardenParts[id]=mesh;
    out.meshes.push(mesh);
  });
  if(grove.length){
    for(const t of grove)for(const ref of t.refs)ref.mesh=gardenParts[ref.id];
    trees?.instances(gardenParts[2],grove);
  }
  return out;
}
function ratuWayfinding(m) {
  if (m.demo) return;
  const grave=m.labels.find(p=>/^Qabristan$/i.test(p[0]));
  for(const p of m.labels) if(p[0]==='Mount Motor Gali') p[0]='Mount Motor Road';
  if(facingShops.length){
    m.labels.push([deshpran,-503,-3976,1.80]);
    for(const {brand,x,z} of facingShops) m.labels.push([brand,x,z,null]);
    m.places.unshift({name:deshpran,x:-488,z:-4003,kind:'road'},
      {name:'Bihari Lal Collection',x:-501,z:-4016,kind:'shop'});
  }
  if(grave) grave[0]='क़ब्रिस्तान';
  if(flat)return;
  function board(name,x,z,angle,y=2.95,w=4.4) {
    const g=new THREE.Group();
    g.position.set(x,0,z);
    g.rotation.y=angle;
    g.name=name;
    for(const side of [-1,1]) hm(new THREE.BoxGeometry(.09,y,.09),0x606971,side*w*.36,y/2,0,g);
    const face=plaque(name,w,1.02,'#075940');
    face.position.set(0,y,.07);
    face.material.side=THREE.FrontSide;
    g.add(face);
    scene.add(g);
    landmarks.push(g);
  }
  if(grave) board('क़ब्रिस्तान',grave[1],-3932,2.35);
  // Right verge just before way 3459. Keep both supports off the carriageway.
  board('Mount Motor Road →',-297,-4009,1.14,3.15);
  board('← शिव मंदिर दुर्गा लेन',-380,-3979,1.98,3.12,5.15);
  board('← शनि मंदिर लेन',-427,-3990,1.98,3.15,4.7);
  if(facingShops.length) board('← '+deshpran,-474,-4002,1.98,3.2,5.3);
  board('Reliance Fresh Road →',-471,-4040,1.12,3.2,5.3);
  board('Metro Gali →',-394,-4024,1.08,3.15);
  m.labels.push(['Metro Stationery',-369.5,-4021,null]);
  // In the central strip, between consecutive flyover supports.
  let best, score=Infinity;
  for(const group of segs.values())for(const s of group){
    if(s.y1==null || Math.min(s.y1,s.y2)<3.8)continue;
    const d=Math.hypot(s.x1+182,s.z1+3965);
    if(d<score){score=d;best=s;}
  }
  if(best && score<50) board('← सुखदेव नगर',best.x1,best.z1,1.97,3.2,3.3);
  else board('← सुखदेव नगर',-187,-3946,1.97);
}
function pumps(m) {
  if (m.demo) return;
  for (let [name, x, z] of fuelStops) {
    let r = nearestRoad(x, z, 85);
    if (!r) continue;
    let stop = { name: name || 'Petrol pump', x, z, kind: 'fuel', road: r };
    m.places.push(stop);
    if (flat) continue;
    let g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = Math.atan2(r.x - x, r.z - z);
    scene.add(g);
    landmarks.push(g);
    function box(w, h, d, c, x, y, z) {
      hm(new THREE.BoxGeometry(w, h, d), c, x, y, z, g);
    }
    const blue=0x153961, orange=0xf16a23, cream=0xf4f0e2, rubber=0x202733;
    function label(text,w,X,Y,Z){
      const board=plaque(text,w,.84,'#12365c');
      board.position.set(X,Y,Z);
      g.add(board);
    }
    const depth=Math.max(0,7.6+(r.width||10)/2-r.d);
    g.translateZ(-depth);
    stop.forecourt={x:g.position.x,z:g.position.z};
    box(21,.1,20,0x979996,0,.035,-3);
    box(20,.34,13,cream,0,5.1,0);
    box(20.1,.32,13.1,blue,0,5.42,0);
    box(20.2,.46,13.2,orange,0,5.81,0);
    label(stop.name,8,0,5.53,6.64);
    if(Math.hypot(x+458.7,z+3994.6)<1){
      g.name='Indian Oil · Ratu Road';
      box(19,.06,3,0x979996,0,.045,8);
      box(.32,8,.32,blue,-8.6,4,6.7);
      box(.32,2.55,4.6,orange,-8.6,7.56,6.7);
      for(const side of [-1,1]){
        const sign=plaque('Indian Oil',4.42,1.65,'#12365c');
        sign.position.set(-8.6+side*.18,7.52,6.7);
        sign.rotation.y=side*Math.PI/2;
        g.add(sign);
      }
    }
    for (const X of [-6,0,6]) {
      box(.5,5,.5,blue,X,2.5,0);
      box(1.38,.2,8,cream,X,.15,0);
      for(const Z of [-2.7,2.7]){
        box(1,1.85,.75,cream,X,1.17,Z);
        box(1.02,.74,.77,orange,X,.65,Z);
        box(1.04,.19,.8,blue,X,2.06,Z);
        for(const side of [-1,1]){
          box(.77,.52,.05,rubber,X,1.57,Z+side*.39);
          box(.58,.11,.06,0x8edec9,X,1.6,Z+side*.41);
          box(.065,1.05,.08,rubber,X+side*.59,1.21,Z);
          box(.19,.34,.12,side>0?0x219752:blue,X+side*.56,1.5,Z+.12);
        }
      }
    }
    // Street view: glass rest lounge and office on left, separate WC on right.
    const glass = new THREE.MeshPhongMaterial({color:0x9bd4ea,transparent:true,opacity:.26,
      shininess:92,depthWrite:false,side:THREE.DoubleSide});
    function pane(w,h,d,X,Y,Z){
      const windowPane=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),glass);
      windowPane.position.set(X,Y,Z);
      g.add(windowPane);
    }
    const wood=0xad7043;
    box(7,7.4,.18,cream,-6,3.75,-12.7);
    for(const y of [3.8,7.45]) box(7.4,.24,5.6,blue,-6,y,-10.2);
    for(const X of [-9.45,-2.55]){
      pane(.05,7.2,5,X,3.75,-10.2);
      for(const Z of [-12.65,-7.72]) box(.14,7.5,.14,blue,X,3.8,Z);
    }
    for(const y of [1.92,5.62]){
      pane(6.85,3.45,.055,-6,y,-7.74);
      for(const X of [-7.8,-6,-4.2]) box(.074,3.55,.09,blue,X,y,-7.7);
    }
    label('REST ROOM',5,-6,3.37,-7.58);
    label('OFFICE',3.2,-6,7.24,-7.56);
    box(.14,3.55,4.9,cream,-6,1.92,-10.2);
    for(const X of [-7.72,-4.28]){
      for(const side of [-1,1])box(.06,2.48,.09,wood,X+side*.61,1.31,-7.63);
      box(1.28,.08,.09,wood,X,2.54,-7.63);
      box(.045,.58,.08,cream,X+.47,1.25,-7.54);
      box(2.55,.56,1.05,blue,X,.4,-11);
      box(2.55,.85,.26,blue,X,.95,-11.4);
      box(1.5,.14,.8,wood,X,.65,-9.2);
      for(const side of [-1,1])box(.1,.6,.65,wood,X+side*.57,.36,-9.2);
    }
    // Repeated three-sided frames start at the roof slab, with 10 cm clear gaps.
    const roofWidth=7.4, slat=.15, gap=.10, baseY=7.57;
    const frames=Math.floor((roofWidth+gap)/(slat+gap));
    for(let i=0;i<frames;i++){
      const X=-6+(i-(frames-1)/2)*(slat+gap);
      const timber=i%3===0?0xa36231:0xb87840;
      for(const Z of [-12.86,-7.54]) box(slat,.72,.14,timber,X,baseY+.36,Z);
      box(slat,.14,5.46,timber,X,baseY+.79,-10.2);
    }
    box(2.55,.13,1.05,wood,-7.35,4.77,-9.3);
    for(const X of [-8.45,-6.25])box(.1,.85,.9,blue,X,4.33,-9.3);
    box(.85,.52,.12,rubber,-7.5,5.14,-9.38);
    for(const X of [-8,-6.55]){
      box(.6,.12,.62,blue,X,4.43,-10.45);
      box(.6,.72,.12,blue,X,4.8,-10.74);
      box(.15,.5,.15,rubber,X,4.17,-10.45);
    }
    box(1.75,.37,2.65,wood,-4,4.1,-10.65);
    box(1.7,.24,2.6,cream,-4,4.4,-10.65);
    box(1.28,.17,.55,0xffffff,-4,4.6,-11.5);
    box(1.73,.08,1.5,0x408bae,-4,4.55,-10.14);
    // Workshop and detached opaque toilet block.
    box(6,3.9,.2,cream,1.1,2,-12.7);
    box(6.25,.25,5.4,blue,1.1,4,-10.2);
    for(const X of [-1.8,4])box(.2,4,5,cream,X,2,-10.2);
    label('MECHANIC',5,1.1,3.53,-7.53);
    for(const X of [-.3,2.5]){
      box(.28,2.95,.4,orange,X,1.54,-10);
      box(.58,.24,3.9,blue,X,.4,-10);
    }
    box(4.1,3.4,4.2,cream,7.55,1.76,-10.5);
    box(4.5,.2,4.65,blue,7.55,3.52,-10.5);
    for(const X of [6.65,8.45]){
      box(1.25,2.4,.1,blue,X,1.28,-8.35);
      box(.12,.12,.1,cream,X+.4,1.28,-8.26);
    }
    label('TOILETS  /  WC',3.95,7.55,2.99,-8.25);
  }
}
function toastOnceEmpty(c) {
  if (c.empty) return;
  c.empty = true;
  toast('P · Select a fuel stop, then G');
}
function refuel() {
  if (mode !== 'car' || Math.hypot(car.v,car.side||0) > 0.5 || !car.stop) return;
  car.empty = false;
  resetEngine();
  car.fuel = 100;
  toast(car.mesh.userData.ev ? 'Battery charged' : 'Tank full');
}
$('pump').onclick = refuel;
function tank(c, dt) {
  c.fuel = Math.max(0, c.fuel - (Math.abs(c.v) * dt) / 750);
  c.stop = places.find((p) => p.road && p.kind === 'fuel' && (Math.hypot(c.x - p.road.x, c.z - p.road.z) < 18 || (p.forecourt && Math.hypot(c.x-p.forecourt.x,c.z-p.forecourt.z)<12)));
  $('pump').hidden = !c.stop || Math.abs(c.v) > 0.5;
  $('pump').textContent = c.mesh.userData.ev ? 'Charge · G' : 'Refuel · G';
  $('tank').textContent = (c.mesh.userData.ev ? 'EV ' : 'Fuel ') + Math.ceil(c.fuel) + '%' + (c.damage ? ' · Engine '+(100-c.damage)+'%' : '');
}

const entrances = [];
let summit = null,
  insideMall = null,
  lobby = null;
function slope(x, z) {
  return summit ? clamp((110 - Math.hypot(x - summit.x, z - summit.z)) * 0.36, 0, 32.4) : 0;
}
function districtDetails(m) {
  if (!m.sites) return;
  summit = sites.find((s) => s.osm === 287004247);
  if (summit) {
    summit.hill = true;
    const dx = 201.7-summit.x, dz = -3605.5-summit.z;
    summit.run = Math.hypot(dx,dz);
    summit.nx = dx/summit.run;
    summit.nz = dz/summit.run;
    summit.name = 'Pahari Mandir';
  }
  for (let [k, list] of bmap)
    bmap.set(
      k,
      list.filter((b) => !slope((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2))
    );
  let all = [...bmap.values()].flat().filter((b) => !b.fill);
  for (let i of businessIDs) {
    let a = m.labels[i];
    if (!a) continue;
    let [name, x, z] = a;
    let b = all.find((b) => x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1 && inPoly(b.pts, x, z));
    if (fuelStops.some(([n, X, Z]) => n === name && Math.hypot(x - X, z - Z) < 2)) continue;
    if (
      b &&
      !b.brand &&
      b.h >= 4 &&
      b.pts.some(
        (v, j, p) => j % 2 === 0 && Math.hypot(v - p[(j + 2) % p.length], p[j + 1] - p[(j + 3) % p.length]) >= 4
      )
    )
      b.brand = name;
    else {
      let item = { name, x, z };

      for (let u = -1; u <= 1; u++)
        for (let v = -1; v <= 1; v++) {
          let key = ck(Math.floor(x / CH) + u, Math.floor(z / CH) + v);
          if (!bizCells.has(key)) bizCells.set(key, []);
          bizCells.get(key).push(item);
        }
    }
  }
  for (let s of sites)
    if (s.kind === 'mall') {
      // Use the closest public road for access even for point-only survey entries.
      s.tenants = Array.from(
        new Set(
          m.labels
            .filter(([n, x, z, r]) => r == null && n !== s.name && s.outline.length && inPoly(s.outline, x, z))
            .map((a) => a[0])
        )
      );
      s.gate = { x: s.x + s.run * s.nx, z: s.z + s.run * s.nz, s };
      entrances.push(s.gate);
    }
}
// The six shop fronts follow the north curb between Mount Motor and Metro Gali.
function metroShops() {
  const list=bmap.get(ck(Math.floor(-382/CH),Math.floor(-4028/CH)));
  const shops=list||[];
  if(!list)bmap.set(ck(Math.floor(-382/CH),Math.floor(-4028/CH)),shops);
  for(let i=0;i<6;i++){
    const pts=[];
    for(const [u,v] of [[0,0],[4.95,0],[4.95,7],[0,7]]){
      const t=i*5+u;
      pts.push(-365-.976*t+.216*v,-4020-.216*t-.976*v);
    }
    const xs=pts.filter((_,k)=>k%2===0),zs=pts.filter((_,k)=>k%2);
    shops.push({pts,metro:true,brand:i===0?'Metro Stationery':null,h:4.7+.22*(i%3),
      use:3,t:i%5,x0:Math.min(...xs),x1:Math.max(...xs),z0:Math.min(...zs),z1:Math.max(...zs)});
  }
}
function raisedLetters(name,w,h){
  const tex=canvasTex(512,96,c=>{
    c.font='900 66px Arial, sans-serif';
    c.fillStyle='#fff4cf';c.strokeStyle='#fff4cf';c.lineWidth=1.8;
    c.textAlign='center';c.textBaseline='middle';
    const title=name.toUpperCase();
    c.strokeText(title,256,49,496);c.fillText(title,256,49,496);
  });
  const mat=new THREE.MeshBasicMaterial({map:tex,alphaTest:.38});
  const mesh=new THREE.InstancedMesh(new THREE.PlaneGeometry(w,h),mat,9);
  for(let i=0;i<9;i++){
    mesh.setMatrixAt(i,new THREE.Matrix4().makeTranslation(0,0,i*.012));
    mesh.setColorAt(i,new THREE.Color(i===8?0xffffff:i===7?0xe5b760:0x382718));
  }
  mesh.userData.sign=true;
  mesh.name=name;
  return mesh;
}
function plaque(text, w, h, color) {
  let tex = canvasTex(512, 96, (c) => {
    c.fillStyle = color;
    c.fillRect(0, 0, 512, 96);
    c.strokeStyle = '#e7b767';
    c.lineWidth = 4;
    c.strokeRect(4, 4, 504, 88);
    c.textAlign = 'center';
    c.fillStyle = '#fffbe9';
    c.font = 'bold 47px sans-serif';
    c.fillText(text, 256, 65, 481);
  });
  let o = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide })
  );
  o.userData.sign = true;
  return o;
}
function closestMall() {
  if(!flat && mode==='foot' && !ride && P.level<1){
    for(const v of venues){
      if(!v.cost || !owns(v))continue;
      const nx=Math.sin(v.h),nz=Math.cos(v.h);
      if(Math.hypot(P.x-v.cx-8*nx,P.z-v.cz-8*nz)<9)
        return {home:v,x:P.x,z:P.z,s:{id:'home'+v.id,name:v.name,nx,nz}};
    }
  }
  if (flat || mode !== 'foot' || ride) return null;
  let best = null,
    d = 14;
  for (let a of entrances) {
    let t = Math.hypot(P.x - a.x, P.z - a.z);
    if (t < d) {
      best = a;
      d = t;
    }
  }
  return best;
}
function leaveMall() {
  if (!insideMall) return;
  lobby.visible = false;
  insideMall = null;
  document.body.classList.remove('indoor');
  P.level = 0;
  jumpY = jumpV = 0;
  arrival = null;
}
function visit() {
  if(career.wanted&&!insideMall)return toast("Lose police before entering");
  if (insideMall) {
    let a = insideMall;
    leaveMall();
    if(a.home){
      P.x=a.x;P.z=a.z;yaw=a.home.h;life.reset();updateLoc(P.x,P.z);
    }else teleport(a.x, a.z, a.s);
    return;
  }
  let a = closestMall();
  if (!a) return;
  if (lobby && lobby.mall !== a.s.id) {
    scene.remove(lobby);
    lobby.traverse((o) => {
      if (o.isMesh) {
        o.geometry.dispose();
        if (o.material.map) {
          o.material.map.dispose();
          o.material.dispose();
        }
      }
    });
    lobby = null;
  }
  if (!lobby) {
    lobby = new THREE.Group();
    lobby.mall = a.s.id;
    scene.add(lobby);
    let id = a.s.id,
      accent = [0xb77b56, 0x254955, 0x704354, 0x825333, 0x4b665b][id % 5];
    let wood = [0xb58554, 0x8d7158, 0x674936, 0xb99b72][id % 4];
    const box = (w, h, d, c, x, y, z) => hm(new THREE.BoxGeometry(w, h, d), c, x, y, z, lobby);
    if(a.home) lobby.blocked=furnishHome(a.home.id,box);
    else {
    for (let i = -4; i <= 4; i++)
      for (let j = -5; j <= 5; j++) box(1.99, 0.12, 1.99, (i + j) % 2 ? 0x928e87 : 0x738285, 2 * i, -0.06, 2 * j);
    box(18, 0.2, 22, 0xe2ddcd, 0, 7, 0);
    for (let k of [-1, 1]) {
      box(18, 7, 0.3, 0x344452, 0, 3.5, k * 11);
      box(0.2, 7, 22, 0x142334, k * 9, 3.5, 0);
      box(0.25, 0.12, 21, 0xffeab1, k * 3, 6.8, 0).material = new THREE.MeshBasicMaterial({ color: 0xffedcf });
      for (let j = -2; j <= 2; j++) {
        let z = j * 4;
        box(0.25, 6.8, 0.29, 0xcfa773, k * 7.25, 3.4, z - 1.93);
        box(0.18, 1.2, 3.74, accent, k * 7.25, 3.9, z);
        for (let h = 0; h < 3; h++) {
          box(1, 0.1, 3.8, wood, k * 8.3, 0.6 + h * 0.86, z);
          for (let v = -3; v <= 3; v++)
            box(
              0.5,
              0.47,
              0.37,
              [0xb94629, 0xe4b44b, 0x527994][(v + j + 6 + h) % 3],
              k * 8.26,
              0.88 + h * 0.86,
              z + v * 0.46
            );
        }
        let label = plaque(
          a.s.tenants[(k === 1 ? 5 : 0) + j + 2] ||
            ['Fashion', 'Books', 'Sports', 'Lifestyle', 'Café', 'Electronics', 'Footwear', 'Food Court'][
              (10 + j * k + id) % 8
            ],
          3.4,
          0.68,
          '#163c48'
        );
        label.rotation.y = (-k * PI) / 2;
        label.position.set(k * 7.13, 3.9, z);
        lobby.add(label);
      }
    }
    for (let x of [-1, 1]) {
      for (let j = 0; j < 3; j++) {
        let z = (j - 1) * (4.5 + (id % 3) * 0.72);
        box(0.48, 6.7, 0.48, wood, x * 5.22, 3.34, z);
        box(0.62, 0.21, 0.62, accent, x * 5.22, 1.14, z);
        box(0.76, 0.28, 0.76, accent, x * 5.22, 6.46, z);
        if (id % 2) box(10.7, 0.31, 0.43, wood, 0, 6.49, z);
      }
      for (let j = 0; j < 4; j++) box(0.11, 0.09, 18, wood, x * (1.08 + j * 0.35), 6.83, 0);
    }
    if (id % 3 !== 1)
      for (let j = 0; j < 3; j++) {
        let ring = hm(
          new THREE.TorusGeometry(1.14 + 0.42 * j, 0.076, 8, 44),
          0xffdb86,
          0,
          5.05 + j * 0.45,
          -2,
          lobby
        );
        ring.rotation.x = PI / 2;
      }
    if (a.s.tenants.length) {
      let panel = plaque(a.s.tenants.join('   •   '), 12, 0.92, '#234947');
      panel.position.set(0, 2.25, -10.55);
      lobby.add(panel);
    }
    let exit = plaque('EXIT   /   I', 4, 0.8, '#105f45');
    exit.rotation.y = PI;
    exit.position.set(0, 3, 10.8);
    lobby.add(exit);
    }
  }
  if (lobby.banner) {
    let o = lobby.banner;
    lobby.remove(o);
    o.material.map.dispose();
    o.material.dispose();
    o.geometry.dispose();
  }
  let title = (lobby.banner = plaque(a.s.name, 11, 1.7, '#142f45'));
  title.position.set(0, 3.8, -10.5);
  lobby.add(title);
  lobby.position.set(a.x, 160, a.z);
  lobby.visible = true;
  insideMall = a;
  document.body.classList.add('indoor');
  $('visit').textContent = 'Exit · I';
  P.mesh.rotation.y = PI;
  P.x = a.x;
  P.z = a.z + 6;
  P.level = 160;
  updateLoc(P.x, P.z);
  yaw = 0;
  pitch = 0.08;
  arrival = null;
  portrait = false;
  jumpV = jumpY = 0;
}
$('visit').onclick = visit;

const sites = [];
function loadSurvey(m) {
  if (!m.sites) return;
  localNames.splice(0, localNames.length, ...m.labels);
  m.places = m.places.filter((p) => !['temple', 'mall', 'chowk'].includes(p.kind));
  for (let [name, x, z, kind, osm, outline, h] of m.sites) {
    let near = nearestRoad(x, z, 300);
    if (osm === 287433533) {
      // Pick the Kutchery–Shaheed carriageway, excluding service lanes.
      let best = Infinity;
      for (let list of segs.values())
        for (let r of list) {
          if (r.cls > 2 || r.x1 >= x) continue;
          let dx = r.x2 - r.x1,
            dz = r.z2 - r.z1,
            t = clamp(((x - r.x1) * dx + (z - r.z1) * dz) / (dx * dx + dz * dz || 1), 0, 1);
          let X = r.x1 + t * dx,
            Z = r.z1 + t * dz,
            d = Math.hypot(x - X, z - Z);
          if (d < best) {
            best = d;
            near = { x: X, z: Z, d };
          }
        }
    }
    let run = near?.d || 8,
      nx = near ? (near.x - x) / run : 0,
      nz = near ? (near.z - z) / run : 1;
    let front = 0;
    for (let i = 0; i < outline.length; i += 2)
      front = Math.max(front, (outline[i] - x) * nx + (outline[i + 1] - z) * nz);
    sites.push({ id: sites.length, osm, name, x, z, nx, nz, run, kind, h, outline, front, width: 3, depth: 3 });
  }
}
const districts = [
  ['Lalpur', 3060, -3520],
  ['Main Road', 1810, -1850],
  ['Hinoo', 1080, 1450],
  ['Doranda', 2030, 560],
  ['Ratu Road', -710, -4150],
  ['Upper Bazar', 960, -3050],
  ['Kutchery', 1560, -4060],
  ['Morabadi', 1900, -5300],
  ['Kanke Road', 300, -5620],
  ['Bariatu', 4400, -5480],
  ['Kokar', 5050, -3300],
  ['Harmu', -1330, -1470],
  ['Pundag', -3720, 560],
  ['Dhurwa', -3030, 3150],
  ['Hatia', 270, 4680],
  ['Chutia', 3770, -1220],
  ['Kantatoli', 4210, -2280],
  ['Argora', -1600, 20],
  ['Ashok Nagar', -800, -180],
  ['Namkum', 6740, 450]
];
function localSite(s, x, z) {
  return [(x - s.x) * s.nz - (z - s.z) * s.nx, (x - s.x) * s.nx + (z - s.z) * s.nz];
}
function deck(x, z, last = 0) {
  let best = Infinity,
    h = 0;
  for (let s of nearby(x, z)) {
    if (s.y1 == null) continue;
    let dx = s.x2 - s.x1,
      dz = s.z2 - s.z1,
      t = clamp(((x - s.x1) * dx + (z - s.z1) * dz) / (dx * dx + dz * dz), 0, 1);
    let d = distanceTo(s, x, z),
      y = s.y1 + t * (s.y2 - s.y1);
    // Prefer continuity over lateral proximity where ramps overlap.
    const delta=Math.abs(y-last), score=d+Math.max(0,delta-.22)*2;
    if (d < s.width / 2 + 0.25 && score < best && delta < 0.85) {
      best = score;
      h = y;
    }
  }
  return h;
}
function hillLevel(x, z) {
  return insideMall ? 160 : (!flat && slope(x, z)) || deck(x, z, P.level || 0);
}
function reserveSites(m) {
  if (m.demo) return;
  m.places = m.places.filter((p) => !sites.some((s) => s.name === p.name));
  m.places.unshift(...sites);
  for (let [key, items] of bmap)
    bmap.set(
      key,
      items.filter(
        (b) =>
          !b.fill || !sites.some((s) => Math.hypot(s.x - clamp(s.x, b.x0, b.x1), s.z - clamp(s.z, b.z0, b.z1)) < 5)
      )
    );
}
function siteCollision(x, z, rad, out) {
  for (let q of squares) {
    if (!q.statue) continue;
    let monument = q.statue;
    let dx = x - monument.x,
      dz = z - monument.z,
      d = Math.hypot(dx, dz);
    let min = rad + 4.85;
    if (d < min) {
      x = monument.x + (d ? dx / d : 1) * min;
      z = monument.z + (d ? dz / d : 0) * min;
      out.hit = true;
    }
  }
  out.x = x;
  out.z = z;
  return out;
}
const landmarks = [];
function buildSite(s, memorial = false) {
  let g = new THREE.Group();
  scene.add(g);
  g.userData.summit = !!s.hill;
  g.position.set(s.x, 0, s.z);
  g.rotation.y = Math.atan2(s.nx, s.nz);
  landmarks.push(g);
  function mesh(geo, col, x, y, z) {
    let o = hm(geo, col, x, y, z, g);
    o.receiveShadow = o.castShadow = true;
    return o;
  }
  function box(w, h, d, c, x, y, z) {
    return mesh(new THREE.BoxGeometry(w, h, d), c, x, y, z);
  }
  function drum(r, R, h, c, x, y, z, n = 24) {
    return mesh(new THREE.CylinderGeometry(r, R, h, n), c, x, y, z);
  }
  function sphere(w, h, d, c, x, y, z) {
    let o = mesh(new THREE.SphereGeometry(1, 12, 9), c, x, y, z);
    o.scale.set(w, h, d);
    return o;
  }
  function sign(text, w, h, x, y, z, bg, fg = '#fff4d6') {
    let tex = canvasTex(1024, 128, (c) => {
      c.fillStyle = bg;
      c.fillRect(0, 0, 1024, 128);
      c.strokeStyle = fg;
      c.lineWidth = 3;
      c.strokeRect(6, 6, 1012, 116);
      c.font = 'bold 78px sans-serif';
      c.textAlign = 'center';
      c.fillStyle = fg;
      c.fillText(text, 512, 91, 965);
    });
    let o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex }));
    o.position.set(x, y, z);
    g.add(o);
  }
  const ivory = 0xeee1c9,
    stone = 0xb28c68,
    ink = 0x263440,
    brass = 0xda9f44;
  if (memorial && s.index) {
    const palette = [0x80552e, 0x49756a, 0x875c30, 0x736457, 0x704537, 0x46746d];
    const metal = palette[s.index % 6],
      style = /Birsa/i.test(s.name)
        ? 1
        : /Bharat Mata/i.test(s.name)
          ? 3
          : /Vivekanand|Patel|Azad/i.test(s.name)
            ? 4
            : s.index % 5;
    drum(4.6, 4.8, 0.23, 0x57814e, 0, 0.09, 0, 40);
    for (let k = 0; k < 3; k++)
      drum(2.16 - k * 0.28, 2.28 - k * 0.28, 0.24, k % 2 ? brass : stone, 0, 0.33 + k * 0.24, 0, 16);
    box(2.68, 1.95, 2.58, 0x493533, 0, 1.9, 0);
    box(2.96, 0.17, 2.82, ivory, 0, 2.96, 0);
    sign(s.name.toUpperCase(), 2.58, 0.62, 0, 1.95, 1.302, '#2a2720', '#ffdc8c');
    function rod(a, b, r, c = metal) {
      let u = new THREE.Vector3(...a),
        v = new THREE.Vector3(...b),
        mid = u.clone().lerp(v, 0.5);
      let o = drum(0.87 * r, r, u.distanceTo(v), c, mid.x, mid.y, mid.z, 12);
      o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.sub(u).normalize());
    }
    if (style === 0) {
      // Elephant with tusks, flared ears and a lifted trunk.
      for (let a of [-1, 1]) for (let b of [-1, 1]) drum(0.26, 0.31, 1.4, metal, a * 0.73, 3.74, b * 0.75);
      sphere(1.21, 1.25, 1.56, metal, 0, 4.85, 0);
      sphere(0.83, 0.87, 0.8, metal, 0, 5.27, 1.12);
      for (let a of [-1, 1]) {
        sphere(0.74, 0.87, 0.21, metal, a * 0.92, 5.18, 1.2);
        sphere(0.084, 0.08, 0.09, ink, a * 0.38, 5.44, 1.81);
        rod([a * 0.42, 5.04, 1.74], [a * 0.55, 4.72, 2.58], 0.097, ivory);
      }
      rod([0, 5.31, 1.8], [0, 4.66, 2.29], 0.29);
      rod([0, 4.66, 2.29], [0, 4.75, 2.86], 0.21);
      rod([0, 4.75, 2.86], [0, 5.48, 3.1], 0.17);
    } else {
      for (let a of [-1, 1]) {
        box(0.4, 0.22, 0.62, metal, a * 0.37, 3.16, 0.14);
        rod([a * 0.37, 3.2, 0], [a * 0.26, 4.78, 0], 0.22);
      }
      drum(0.58, 0.43, 1.36, metal, 0, 5.31, 0, 16);
      sphere(0.41, 0.49, 0.41, metal, 0, 6.43, 0);
      sphere(0.43, 0.24, 0.45, metal, 0, 6.75, -0.04);
      sphere(0.076, 0.14, 0.09, metal, 0, 6.39, 0.387);
      drum(0.45, 0.52, 0.12, brass, 0, 4.92, 0);
      let hands = [
        null,
        [
          [1.63, 5.85, 0.25],
          [-0.36, 5.81, 0.71]
        ],
        [
          [0.68, 5.28, 1.06],
          [-0.71, 5.16, 1.06]
        ],
        [
          [1.14, 6.97, 0],
          [-1.14, 6.97, 0]
        ],
        [
          [1.03, 5.35, 0.15],
          [-0.68, 4.86, 0]
        ]
      ][style];
      for (let i = 0; i < 2; i++) {
        let a = i ? -1 : 1,
          elbow = [a * 0.85, (hands[i][1] + 5.73) / 2 - 0.18, 0.21];
        rod([a * 0.45, 5.81, 0], elbow, 0.18);
        rod(elbow, hands[i], 0.148);
        sphere(0.15, 0.17, 0.14, metal, ...hands[i]);
      }
      if (/Birsa/i.test(s.name)) {
        for (let j = 0; j < 4; j++)
          drum(0.44 - j * 0.022, 0.46 - j * 0.022, 0.103, 0xe3c893, 0, 6.68 + j * 0.088, 0);
        box(0.22, 0.74, 0.12, 0xe3c893, -0.39, 6.49, -0.14);
      }
      if (style === 1) {
        rod([-0.37, 5.85, 0.69], [1.86, 5.85, 0.27], 0.045, brass);
        let arc = mesh(new THREE.TorusGeometry(1.18, 0.064, 7, 32, PI), brass, 0.48, 5.85, 0.25);
        arc.rotation.z = -PI / 2;
      } else if (style === 2) {
        let drumBody = drum(0.64, 0.64, 1.71, 0x99522b, 0, 4.97, 0.94);
        drumBody.rotation.z = PI / 2;
        for (let a of [-1, 1]) drum(0.67, 0.67, 0.09, brass, a * 0.86, 4.97, 0.94).rotation.z = PI / 2;
      } else if (style === 3) {
        drum(0.5, 0.92, 1.41, metal, 0, 4.38, 0);
        mesh(new THREE.TorusGeometry(1.4, 0.085, 8, 44), brass, 0, 6.52, -0.15);
        for (let i = -2; i <= 2; i++)
          sphere(0.13, 0.49, 0.12, metal, i * 0.18, 7.13 - 0.06 * i * i, 0).rotation.z = -i * 0.28;
      } else {
        rod([1.03, 3.1, 0.15], [1.03, 7.61, 0.15], 0.063, brass);
        box(1.5, 0.78, 0.08, metal, 1.78, 7.14, 0.15);
        drum(0.46, 0.5, 0.19, brass, 0, 6.7, 0);
      }
    }
    for (let k = 0; k < 26; k++) {
      let a = (k * PI) / 13,
        x = 3.6 * Math.sin(a),
        z = 3.6 * Math.cos(a);
      sphere(0.49, 0.36, 0.49, 0x235737, x, 0.42, z);
      sphere(0.19, 0.15, 0.19, k % 2 ? 0xffac25 : 0xe45429, x, 0.72, z);
    }
  } else if (memorial) {
    for (let k = 0; k < 4; k++)
      drum(2.3 - k * 0.35, 2.35 - k * 0.35, 0.21, k % 2 ? stone : ivory, 0, 0.2 + k * 0.21, 0);
    box(2.1, 2.3, 2.1, 0x583d34, 0, 2, 0);
    box(2.42, 0.19, 2.42, brass, 0, 3.22, 0);
    sign('ALBERT EKKA', 2, 0.42, 0, 2.22, 1.061, '#2c2422', '#ffda89');
    const bronze = 0x80552e;
    for (let k of [-1, 1]) {
      box(0.32, 0.27, 0.174, 0x533d22, k * 0.23, 5.58, 0.366);
      box(0.34, 0.045, 0.18, brass, k * 0.23, 5.68, 0.38);
      sphere(0.062, 0.052, 0.047, 0x3e2c18, k * 0.128, 6.26, 0.286);
      sphere(0.08, 0.108, 0.061, bronze, k * 0.295, 6.23, 0);
    }
    sphere(0.054, 0.082, 0.08, bronze, 0, 6.19, 0.299);
    for (let j = 0; j < 4; j++) sphere(0.033, 0.033, 0.028, brass, 0, 5.27 + j * 0.157, 0.47);
    function limb(a, b, r) {
      let v = new THREE.Vector3(...a),
        w = new THREE.Vector3(...b),
        mid = v.clone().lerp(w, 0.5);
      let o = drum(r * 0.86, r, v.distanceTo(w), bronze, mid.x, mid.y, mid.z, 12);
      o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), w.sub(v).normalize());
    }
    for (let a of [-1, 1]) {
      box(0.35, 0.21, 0.62, bronze, a * 0.32, 3.4, 0.12 + a * 0.19);
      limb([a * 0.32, 3.46, a * 0.19], [a * 0.28, 4.23, 0.12 + a * 0.18], 0.177);
      limb([a * 0.28, 4.23, 0.12 + a * 0.18], [a * 0.2, 5, 0], 0.224);
    }
    drum(0.52, 0.38, 1.1, bronze, 0, 5.39, 0);
    drum(0.436, 0.44, 0.13, 0x432c20, 0, 5.04, 0);
    sphere(0.31, 0.39, 0.31, bronze, 0, 6.23, 0);
    sphere(0.37, 0.23, 0.37, bronze, 0, 6.46, 0);
    drum(0.41, 0.42, 0.058, bronze, 0, 6.41, 0.04);
    limb([0.43, 5.8, 0], [0.94, 5.77, 0.18], 0.152);
    limb([0.94, 5.77, 0.18], [0.27, 6.34, 0.25], 0.116);
    limb([-0.44, 5.8, 0], [-0.57, 5.27, 0.04], 0.15);
    limb([-0.57, 5.27, 0.04], [-0.51, 4.78, 0.13], 0.117);
    for (let j = 0; j < 44; j++) {
      let x = 4 * Math.sin((j * PI) / 22),
        z = 4 * Math.cos((j * PI) / 22);
      sphere(0.44, 0.33, 0.44, 0x30734a, x, 0.3, z);
      sphere(0.16, 0.15, 0.16, j % 2 ? 0xff7530 : 0xffca31, x, 0.59, z);
    }
  } else {
    // Preserve the surveyed footprint. Roof details are illustrative.
    let H = s.outline.length ? s.h : 0;
    if (s.kind === 'temple') {
      let red = [0xc54f27, 0xbb4425, 0xc77923, 0x9c2528, 0xd65b28][s.osm % 5];
      if (s.hill) {
        // End of way 991 to the first stair.
        const gap = s.run-110;
        box(5,.12,gap+.3,stone,0,.06,110+gap/2);
        for(const side of [-1,1]) {
          box(.22,.25,gap,ivory,side*2.55,.125,110+gap/2);
          for(let d=115;d<s.run;d+=10) {
            drum(.07,.09,2.4,brass,side*2.55,1.2,d,8);
            sphere(.2,.23,.2,ivory,side*2.55,2.5,d);
          }
        }
        // A stylised hill within the road-free area around the mapped shrine.
        drum(20, 110, 32.4, 0x435e38, 0, 16.2, 0, 96);
        drum(20, 20, 0.16, stone, 0, 32.32, 0, 96);
        for (let j = 0; j < 180; j++) {
          let z = 109.75 - j * 0.5,
            y = (j + 1) * 0.18;
          box(5, 0.38, 0.51, j % 2 ? ivory : stone, 0, y - 0.19, z);
          if (j % 6 === 0) for (let side of [-1, 1]) drum(0.06, 0.07, 1.18, brass, side * 2.4, y + 0.47, z, 8);
          if (j % 5 === 0 && Math.abs(Math.sin((j + 3) * 1.13)) > 0.28)
            for (let side of [-1, 1]) {
              let a = (j + 3) * 1.13;
              drum(0.31, 0.4, 3.3, 0x70432d, side * z * Math.sin(a), y + 1, z * Math.cos(a), 7);
              sphere(2.4, 3, 2.3, 0x305e36, side * z * Math.sin(a), y + 3.4, z * Math.cos(a));
            }
        }
        for (let k of [-1, 1]) box(0.13, 0.14, 95.7, brass, k * 2.4, 17.19, 65).rotation.x = 0.3456;
        sign('PAHARI MANDIR   /   STEPS', 6.6, 1, 0, 4, 110, '#8e2714');
        for (let k of [-1, 1]) box(0.3, 4, 0.3, stone, k * 3.1, 2, 110);
        box(11, 5, 10, ivory, 0, 34.9, 0);
        box(12, 0.44, 11, red, 0, 37.4, 0);
        box(2.6, 3.6, 0.1, ink, 0, 34.2, 5.06);
        for (let k of [-1, 1]) for (let x of [2.1, 5]) drum(0.26, 0.32, 5, red, k * x, 34.9, 6);
        box(12, 0.45, 3, stone, 0, 37.4, 6);
        H = 37.6;
      }

      if (!H) {
        box(4, 3.5, 4, ivory, 0, 1.75, 0);
        H = 3.5;
        box(1.4, 2.5, 0.2, ink, 0, 1.25, 2);
      }
      if (/Jagannath/i.test(s.name) || s.hill || s.osm % 4 === 1) {
        for (let side of [-1, 1]) {
          let x = side * (s.hill ? 4 : 2.15);
          for (let n = 0; n < 6; n++)
            drum(1.05 - 0.16 * n, 1.22 - 0.16 * n, 0.47, n % 2 ? red : ivory, x, H + 0.235 + n * 0.47, 0, 12);
          sphere(0.22, 0.36, 0.22, brass, x, H + 3, 0);
        }
      }
      if (/Jagannath/i.test(s.name)) {
        // Tapered ribbed shikhara with a ringed crown.
        for (let k = 0; k < 21; k++) {
          let r = 4.6 * Math.sqrt(1 - Math.pow(k / 22, 2)) + 0.3;
          drum(r - 0.12, r, 0.72, k % 3 ? ivory : stone, 0, H + 0.36 + k * 0.69, 0, 28);
          for (let j = 0; j < 12; j++) {
            let a = (j * PI) / 6;
            drum(0.22, 0.27, 0.72, ivory, r * Math.cos(a), H + 0.36 + k * 0.69, r * Math.sin(a), 6);
          }
        }
        H += 14.48;
        for (let j = 0; j < 3; j++) drum(2.4, 2.5, 0.19, red, 0, H + j * 0.31, 0);
      }
      if (s.hill) {
        for (let k = 0; k < 16; k++) {
          let t = (k * PI) / 8,
            x = 16 * Math.sin(t),
            z = 16 * Math.cos(t);
          if (z > 12 && Math.abs(x) < 4) continue;
          drum(0.095, 0.12, 2.5, brass, x, 33.65, z, 8);
          sphere(0.19, 0.24, 0.19, ivory, x, 34.96, z);
        }
      }
      for (let i = 0; i < 9; i++)
        drum(2.4 - 0.25 * (i + 1), 2.55 - 0.25 * i, 0.66, i % 2 ? ivory : red, 0, H + 0.3 + i * 0.66, 0, 12);
      sphere(0.45, 0.64, 0.45, brass, 0, H + 6.2, 0);
      drum(0.045, 0.045, 3.2, brass, 0, H + 7.6, 0);
      box(1.9, 0.87, 0.065, 0xff6212, 0.95, H + 8.7, 0);
      sign(s.name.toUpperCase(), 5.8, 0.84, 0, H + 0.49, 2.65, '#8e2714');
    } else {
      let depth = Math.min(Math.max(s.front, 3), Math.max(2, s.run - 2));
      if (!H) {
        H = 10 + 2 * (s.id % 4);
        let D = Math.max(1, Math.min(6, s.run - 2));
        depth = D;
        box(12, H, D * 2, ink, 0, H / 2, 0);
        for (let y = 4; y < H; y += 3) box(12.2, 0.34, D * 2 + 0.2, ivory, 0, y, 0);
      }
      let tint = [0x245268, 0x664235, 0x2b4955, 0x263f60, 0x874634][s.id % 5];
      let facade = Math.max(8, Math.min(24, s.front * 1.28));
      if (/Nucleus|Mall of Ranchi|JD Hi/i.test(s.name)) {
        let curved = /Nucleus/i.test(s.name),
          w = facade * 0.48;
        for (let j = -7; j <= 7; j++) {
          let u = j / 7,
            x = u * w,
            d = depth + 0.19 - (curved ? u * u * 2.2 : Math.abs(u) * 0.4);
          let pane = box(w / 7, H - 4, 0.13, j % 2 ? 0x25495e : 0x386079, x, H * 0.5 + 2, d);
          pane.rotation.y = curved ? Math.atan((4.4 * u) / w) : 0;
          box(0.092, H - 4, 0.23, brass, x, H * 0.5 + 2, d + 0.15);
          for (let y = 6.9; y < H; y += 3.45)
            box(w / 7, 0.17, 0.46, ivory, x, y, d + 0.17).rotation.y = pane.rotation.y;
        }
        for (let side of [-1, 1]) box(1.16, H + 1, 0.94, 0x885133, side * (w + 0.6), H * 0.5, depth - 1.54);
        if (s.tenants.length) sign(s.tenants[0], 6, 0.83, 0, Math.max(5.5, H - 1.65), depth + 0.57, '#682736');
      }
      for (let j = 0; j < 4 + (s.id % 6); j++) {
        let x = (j / (3 + (s.id % 6)) - 0.5) * facade;
        box(0.23, H, 0.55, s.id % 2 ? ivory : brass, x, H / 2, depth - 0.44);
      }
      for (let y = 6; y < H; y += 3.3) box(facade, 0.3, 0.86, tint, 0, y, depth - 0.28);
      for (let j = -4; j <= 4; j++) {
        box(1.18, Math.min(H, 7), 0.16, tint, j * 1.22, Math.min(H, 7) / 2, depth);
        box(0.055, Math.min(H, 7), 0.22, brass, j * 1.22 - 0.58, Math.min(H, 7) / 2, depth + 0.08);
      }
      box(10, 0.28, 2.4, ivory, 0, 3.42, depth + 0.9);
      for (let k of [-1, 1]) {
        box(0.24, 3.4, 0.24, brass, k * 4.7, 1.7, depth + 1.84);
        box(1.58, 3.22, 0.18, 0x122634, k * 0.85, 1.61, depth + 0.18);
        box(0.05, 1, 0.12, brass, k * 0.16, 1.6, depth + 0.32);
      }
      const title=s.name.toUpperCase(), span=Math.max(10,Math.min(17,facade));
      box(span+0.2,1.88,0.38,ink,0,4.81,depth+1.24);
      sign(title, span, 1.78, 0, 4.81, depth+1.45, '#06394c');
      box(span,0.09,0.12,brass,0,3.88,depth+1.46);
      for(const side of [-1,1]){
        sign(title,7,1.38,side*(span/2),6.6,depth-2.2,'#06394c');
        g.children[g.children.length-1].rotation.y=side*Math.PI/2;
      }
      // Anchor the street-facing fascia outside the surveyed building shell.
      let bestWall=null;
      const outline=s.outline || [];
      for(let j=0;j<outline.length;j+=2){
        const k=(j+2)%outline.length,dx=outline[k]-outline[j],dz=outline[k+1]-outline[j+1],len=Math.hypot(dx,dz);
        if(len<6)continue;
        const x=outline[j]+dx/2,z=outline[j+1]+dz/2;
        let nx=-dz/len,nz=dx/len;
        if(nx*(x-s.x)+nz*(z-s.z)<0){nx=-nx;nz=-nz}
        const facing=s.osm===297198863?nz-0.4*nx:s.osm===1370049529?-nz:nx*s.nx+nz*s.nz;
        if(!bestWall||facing>bestWall.facing)bestWall={x,z,nx,nz,len,facing};
      }
      if(bestWall){
        const {x,z,nx,nz,len}=bestWall;
        const w=Math.min(22,len*.84),h=Math.min(3.3,w/5.2);
        const fascia=plaque(title,w,h,'#073747');
        fascia.position.set(x+nx*1.1,Math.max(4.7,Math.min(9,H-1.9)),z+nz*1.1);
        fascia.rotation.y=Math.atan2(nx,nz);
        fascia.material.side=THREE.FrontSide;
        scene.add(fascia);landmarks.push(fascia);
      }
      let w = Math.min(16, Math.max(6, s.name.length * 0.85));
      for (let side of [-1, 1]) box(0.15, 2.2, 0.17, ink, side * w * 0.39, H + 1, 0);
      box(w + 0.16, 1.98, 0.26, ink, 0, H + 1.5, 0);
      sign(s.name.toUpperCase(), w, 1.83, 0, H + 1.5, 0.15, '#183548');
    }
  }
  // Batch static detail into one mesh per site. Text retains its own texture.
  let pos = [],
    colors = [];
  for (let o of [...g.children]) {
    if (o.material.map) continue;
    o.updateMatrix();
    let geo = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry;
    geo.applyMatrix4(o.matrix);
    let arr = geo.attributes.position.array;
    for (let j = 0; j < arr.length; j += 3) {
      pos.push(arr[j], arr[j + 1], arr[j + 2]);
      colors.push(...o.material.color.toArray());
    }
    g.remove(o);
    geo.dispose();
    o.geometry.dispose();
  }
  let b = new THREE.BufferGeometry();
  b.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  b.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  b.computeVertexNormals();
  let batch = new THREE.Mesh(b, new THREE.MeshLambertMaterial({ vertexColors: true }));
  batch.castShadow = batch.receiveShadow = true;
  g.add(batch);
}

// Game junction anchors are approximate. Snap them to mapped road junctions.

const squares = [],
  boardBins = new Map(),
  boardPool = [];
// Check the actual mapped and streamed building outlines, not only the road.
// The overhead board extends toward the carriageway; its base must stay on the curb.
function roadsideClear({ px, pz, side, dx, dz }, reach = 5.1, margin = 0.65) {
  if (nearby(px, pz).some((s) => distanceTo(s, px, pz) <= s.width / 2 + 0.3) || inWater(px, pz)) return false;
  if (squares.some((q) => Math.hypot(q.x - px, q.z - pz) < 6)) return false;
  const directionX = -side * dz, directionZ = side * dx;
  // Keep the entire overhead sign outside the elevated carriageway.
  const tipX=px+directionX*reach, tipZ=pz+directionZ*reach;
  if (nearby(tipX,tipZ).some(s=>s.flyover && distanceTo(s,tipX,tipZ)<s.width/2+margin)) return false;
  let footprints = [];
  const ci = Math.floor(px / CH), cj = Math.floor(pz / CH);
  // Include neighbouring cells: a facade can cross a streaming boundary.
  for (let i = ci - 1; i <= ci + 1; i++)
    for (let j = cj - 1; j <= cj + 1; j++)
      footprints.push(...buildingsAt(i, j));
  for (const site of sites) {
    if (Math.hypot(site.x - px, site.z - pz) > Math.max(60, site.front + 20)) continue;
    if (site.outline?.length >= 6) {
      const xs = site.outline.filter((_, i) => i % 2 === 0), zs = site.outline.filter((_, i) => i % 2 === 1);
      footprints.push({ pts: site.outline, x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) });
    }
  }
  return clearCantilever(px, pz, directionX, directionZ, reach, footprints, margin);
}

let streamBoards = () => {};
function roadGuides(m) {
  if (m.demo) return;
  const points = new Map(),
    edges = [];
  function node(x, z, y=0) {
    let key = Math.round(x * 10) + ',' + Math.round(z * 10) + ',' + Math.round(y * 10);
    if (!points.has(key)) points.set(key, { x, z, y, adj: new Map(), routes: [], width: 0 });
    return points.get(key);
  }
  function link(a, b, direction=0) {
    if (a === b) return;
    let d = Math.hypot(a.x - b.x, a.z - b.z);
    a.adj.set(b, d);
    b.adj.set(a, d);
    // Destination searches traverse incoming edges, exit labels traverse outgoing ones.
    if (direction) {
      const [from,to]=direction>0 ? [a,b] : [b,a];
      (from.noEntry ??= new Set()).add(to);
      (to.noExit ??= new Set()).add(from);
    }
  }
  for (let list of segs.values())
    for (let s of list) {
      let a = node(s.x1, s.z1, s.y1),
        b = node(s.x2, s.z2, s.y2);
      if (a === b) continue;
      link(a, b, s.oneway);
      a.width = Math.max(a.width, s.width);
      b.width = Math.max(b.width, s.width);
      s.A = a;
      s.B = b;
      if (s.streetName) {
        a.street ||= s.streetName;
        b.street ||= s.streetName;
      }
      edges.push(s);
    }
  const seeds=chowkSeeds(m);
  // Join detached ends to the centre line of the adjoining paved section.
  for (let a of points.values()) {
    if (a.adj.size > 1 || a.y>0.1 ||
        seeds.some(p=>Math.hypot(a.x-p.x,a.z-p.z)<=250)) continue;
    let best = null,
      bd = Infinity;
    for (let s of nearby(a.x, a.z)) {
      if (s.y1!=null || !s.A || s.A === a || s.B === a || a.adj.has(s.A) || a.adj.has(s.B)) continue;
      let d = distanceTo(s, a.x, a.z);
      if (d < bd && d <= (s.width + a.width) / 2 + 0.35) {
        best = s;
        bd = d;
      }
    }
    if (best) {
      link(a, best.A);
      link(a, best.B);
    }
  }
  // Index endpoints once instead of scanning every city road for each square.
  const cells = new Map();
  for (let n of points.values()) {
    let key = ck(Math.floor(n.x / 64), Math.floor(n.z / 64));
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key).push(n);
  }
  for (let [id, p] of seeds.entries()) {
    let nodes = [];
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++)
        nodes.push(...(cells.get(ck(Math.floor(p.x / 64) + i, Math.floor(p.z / 64) + j)) || []));
    let anchor;
    if (!m.places.includes(p)) m.places.push(p);
    p.index = id;
    squares.push(p);
    // A shared road graph drives the junction mesh, collision and directions.
    let spot = { x: p.x, z: p.z, nx: Math.sin(0.38), nz: Math.cos(0.38), kind: 'chowk' };
    p.radius = /Kutchery|Albert Ekka/.test(p.name) ? 15 : 13;
    // A junction label is not proof of a roundabout. Route along the
    // existing graph and only place a monument inside a surveyed island.
    if (!m.demo && !/Kutchery Chowk/i.test(p.name)) {
      let best=Infinity;
      for (const n of nodes) {
        if (n.y>0.1) continue;
        const d=Math.hypot(p.x-n.x,p.z-n.z);
        const score=d+(n.adj.size<3?12:0)+(n.width<9?4:0);
        if (score<best) { best=score; anchor=n; }
      }
      if (!anchor) {
        // An isolated label must not prevent the rest of the city loading.
        squares.pop();
        continue;
      }
      p.anchor=anchor;
      const island=nearby(p.x,p.z).find(s=>s.circle &&
        Math.hypot(s.circle[0]-p.x,s.circle[1]-p.z)<s.circle[2]+10);
      if (island && island.circle[2]>=5) {
        const [x,z,r]=island.circle;
        p.statue={...spot,x,z,name:p.name,index:id};
        p.radius=r+island.width/2;
      }
      continue;
    }
    p.syntheticRing=true;
    let ring = [],
      N = 40;
    function register(a, b, width, loop) {
      if (a === b) return;
      let s = { x1: a.x, z1: a.z, x2: b.x, z2: b.z, width, cls: 2, ring: 0, A: a, B: b, round: loop };
      link(a, b);
      edges.push(s);
      let key = ck(Math.floor((a.x + b.x) / 2 / CH), Math.floor((a.z + b.z) / 2 / CH));
      if (!segs.has(key)) segs.set(key, []);
      segs.get(key).push(s);
      for (
        let u = Math.floor((Math.min(a.x, b.x) - 12) / 32);
        u <= Math.floor((Math.max(a.x, b.x) + 12) / 32);
        u++
      )
        for (
          let v = Math.floor((Math.min(a.z, b.z) - 12) / 32);
          v <= Math.floor((Math.max(a.z, b.z) + 12) / 32);
          v++
        ) {
          let k = ck(u, v);
          if (!streets.has(k)) streets.set(k, []);
          streets.get(k).push(s);
        }
      return s;
    }
    for (let k = 0; k < N; k++)
      ring.push(node(p.x + p.radius * Math.cos((k * 2 * PI) / N), p.z + p.radius * Math.sin((k * 2 * PI) / N)));
    for (let k = 0; k < N; k++) {
      let lane = register(ring[k], ring[(k + 1) % N], 12, true);
      if (!k) lane.island = p;
    }
    for (let n of nodes) {
      let dx = n.x - p.x,
        dz = n.z - p.z,
        d = Math.hypot(dx, dz);
      if (n.y>0.1 || d > 42) continue;
      let dest = ring[(N + Math.round((Math.atan2(dz, dx) * N) / (2 * PI))) % N];
      if (d <= p.radius + 6 + n.width / 2) {
        link(n, dest);
        continue;
      }
      if (n.adj.size !== 1) continue;
      let prev = n.adj.keys().next().value;
      if (dx * (prev.x - n.x) + dz * (prev.z - n.z) < 0.72 * d * Math.hypot(prev.x - n.x, prev.z - n.z)) continue;
      let clear = true;
      for (let t = 0.1; t < 1; t += 0.1) {
        let x = n.x + (dest.x - n.x) * t,
          z = n.z + (dest.z - n.z) * t;
        if (
          inWater(x, z) ||
          sites.some((o) => Math.hypot(o.x - x, o.z - z) < o.width + 4) ||
          m.buildings.some((b) => inPoly(b[1], x, z))
        ) {
          clear = false;
          break;
        }
      }
      if (clear) register(n, dest, n.width, false);
    }
    anchor = ring[0];
    p.statue = spot;
    spot.name = p.name;
    spot.index = id;
    for (let [key, items] of bmap) {
      if (!items.length) continue;
      let keep = items.filter(
        (b) =>
          !b.fill ||
          Math.hypot(spot.x - clamp(spot.x, b.x0, b.x1), spot.z - clamp(spot.z, b.z0, b.z1)) > p.radius + 8
      );
      if (keep.length !== items.length) bmap.set(key, keep);
    }
    p.anchor = anchor;
  }
  // Multi-source shortest paths. Keep alternatives to skip a recently passed square.
  let heap = [];
  function put(v) {
    let i = heap.length;
    while (i) {
      let parent = (i - 1) >> 1;
      if (heap[parent].d <= v.d) break;
      heap[i] = heap[parent];
      i = parent;
    }
    heap[i] = v;
  }
  function pop() {
    let top = heap[0],
      last = heap.pop();
    if (heap.length) {
      let i = 0;
      while (i * 2 + 1 < heap.length) {
        let k = i * 2 + 1;
        if (k + 1 < heap.length && heap[k + 1].d < heap[k].d) k++;
        if (heap[k].d >= last.d) break;
        heap[i] = heap[k];
        i = k;
      }
      heap[i] = last;
    }
    return top;
  }
  for (let p of squares) {
    let n = p.anchor;
    delete p.anchor;
    put({ n, p, d: Math.hypot(n.x - p.x, n.z - p.z), via: null });
  }
  while (heap.length) {
    let { n, p, d, via } = pop();
    if (n.routes.length >= 5 || n.routes.some((r) => r.p === p)) continue;
    n.routes.push({ p, d, via });
    for (let [b, len] of n.adj) if (!n.noEntry?.has(b) && b !== via && b.routes.length < 5) put({ n: b, p, d: d + len, via: n });
  }
  // Distances to district markers use the same connected streets as the HUD.
  const markers = {T:['Pahari Mandir',201.7,-3605.5],D:['Radium Road',1560,-3885],H:['Harmu Road',-675,-1562],R:['Ratu Road',-710,-4150],
    K:['Kanke Road',300,-5620],M:['Morabadi',1863,-5172],L:['Lalpur Road',2933,-3102],
    S:['Shaheed Chowk',1401,-2964],J:['Jail More Chowk',1923,-3753],P:['Plaza Chowk',2227,-3000],
    A:['Albert Ekka Chowk',1576,-2870],C:['Kutchery Chowk',1595,-3846],N:['Nucleus Mall',2232,-3610]};
  for(const [id,[,x,z]] of Object.entries(markers)){
    let start, best=Infinity;
    for(const n of points.values()){
      const d=(n.x-x)**2+(n.z-z)**2;
      if(n.y<.1 && n.width>=8 && d<best){best=d;start=n}
    }
    if(!start)continue;
    put({n:start,d:0});
    while(heap.length){
      const {n,d}=pop();
      if(d>3850||n.guide?.[id]!=null) continue;
      (n.guide??={})[id]=d;
      for(const [b,l] of n.adj) if(!n.noEntry?.has(b) && b.guide?.[id]==null)put({n:b,d:d+l});
    }
  }
  function rows(b,spec){
    return spec.map(([id,arrow,label])=>{
      const [name,x,z]=markers[id];
      let d=Math.min(...[b.s.A,b.s.B].map(n=>(n.guide?.[id]??Infinity)+Math.hypot(b.x-n.x,b.z-n.z)));
      return {x,z,name:label||name,arrow,d:isFinite(d)?d:Math.hypot(x-b.x,z-b.z),air:!isFinite(d)};
    }).filter(r=>r.d>18);
  }
  const west=[['H','←'],['R','↑'],['K','→']];
  const katch=[['D','←'],['L','↑','Lalpur'],['S','→']];
  function storeBoard(b){
    const k=ck(Math.floor(b.x/100),Math.floor(b.z/100));
    if(!boardBins.has(k))boardBins.set(k,[]);
    boardBins.get(k).push(b);
  }
  // Each approach has its own forward face. The opposite face serves returning traffic.
  function fixedBoard(id,x,z,dir,spec){
    let options=edges.filter(s=>s.way===id).sort((a,b)=>distanceTo(a,x,z)-distanceTo(b,x,z));
    for(const s of options){
      const len=Math.hypot(s.x2-s.x1,s.z2-s.z1),dx=dir*(s.x2-s.x1)/len,dz=dir*(s.z2-s.z1)/len;
      if(len<2)continue;
      let p=findRoadsidePosition({x:(s.x1+s.x2)/2,z:(s.z1+s.z2)/2,dx,dz,width:s.width,
        shifts:[0,0.35*len,-0.35*len]},q=>roadsideClear(q,spec.length>1?7:5.1));
      if(!p)continue;
      const b={...p,s,len,featured:true,single:spec.length===1};
      b.forward=rows(b,spec);
      b.reverse=(corridor(b,-1)||[]).slice(0,b.single?1:3);
      storeBoard(b);return;
    }
  }
  // Westbound Ratu Road before Hanuman Mandir.
  const approach = edges.filter(s => s.y1 == null && s.cls <= 2 &&
    Math.abs(s.x2-s.x1) > Math.abs(s.z2-s.z1) && distanceTo(s,340,-3895)<38)
    .sort((a,b)=>distanceTo(a,340,-3895)-distanceTo(b,340,-3895))[0];
  if (approach) fixedBoard(approach.way,340,-3895,Math.sign(approach.x1-approach.x2),[['T','←','पहाड़ी मंदिर / Pahari Mandir']]);
  fixedBoard(19537,944,-3802,1,west);
  fixedBoard(71,620,-3780,-1,[west[0]]);
  fixedBoard(4261,610,-3858,-1,[west[1]]);
  fixedBoard(284,787,-3850,1,[west[2]]);
  fixedBoard(68,1510,-3850,1,katch);
  fixedBoard(62,1660,-3900,-1,[['C','↑']]);
  fixedBoard(63,1533,-3990,1,[['M','↑','Radium Road · Morabadi']]);
  fixedBoard(78,1700,-3830,1,[['J','↑'],['N','↑'],['L','↑']]);
  fixedBoard(61,2210,-3140,1,[['L','←','Lalpur'],['P','↑'],['A','→']]);
  function corridor(b,t){
    const w=b.s.way;
    const dir=t*b.dx;
    if([71,18025].includes(w)&&b.z< -2000)return rows(b,t*b.dz<0?[["R","←"],["K","↑"],["C","→"]]:[["H","↑"]]);
    if([4261,4257].includes(w)&&b.x> -710)return rows(b,dir>0?[["K","←"],["C","↑"],["H","→"]]:[["R","↑"]]);
    if([284,17976,23].includes(w)&&b.z> -5500)return rows(b,t*b.dz<0?[["K","↑"]]:[["C","←"],["H","↑"],["R","→"]]);
    if([68,19490,19491,19492,19536,19537,19538].includes(w))return rows(b,dir<0?west:katch);
    if([78,19326].includes(w))return rows(b,dir>0?
      [...(b.x<1923?[['J','↑']]:[]),...(b.x<2232?[['N','↑'],['P','→']]:[]),['L','↑']]:
      [...(b.x>2232?[['N','↑'],['P','←']]:[]),...(b.x>1923?[['J','↑']]:[]),['C','↑']]);
    if(w===63&&t*b.dz<0)return rows(b,[['M','↑','Radium Road · Morabadi']]);
    if(w===79)return rows(b,dir>0?[...(b.x<2227?[['P','↑'],['N','←']]:[]),['L','↑','Lalpur']]:
      [...(b.x>2227?[['P','↑'],['N','→']]:[]),['A','↑']]);
    if(w===61&&b.z<-3000)return rows(b,t*b.dz>0?[['L','←','Lalpur'],['P','↑'],['A','→']]:[['N','↑'],['C','←'],['L','→']]);
    return null;
  }
  // Fixed route boards stay global. Populate ordinary signs once per nearby cell.
  const ready = new Set();
  streamBoards = (x,z) => {
    const i=Math.floor(x/CH), j=Math.floor(z/CH);
    const local=[];
    for (let r=0;r<=1;r++) for(let u=i-r;u<=i+r;u++) for(let v=j-r;v<=j+r;v++) {
      const key=ck(u,v);
      if (ready.has(key)) continue;
      ready.add(key);
      for (const s of segs.get(key)||[]) if(s.A && s.B) local.push(s);
    }
    if (!local.length) return;
    walkTiles.clear();
    // Limit sign density independently of the number of vertices along a road.
    local.sort((s, t) => t.width - s.width);
    for (let s of local) {
      let x = (s.x1 + s.x2) / 2,
        z = (s.z1 + s.z2) / 2,
        len = Math.hypot(s.x2 - s.x1, s.z2 - s.z1);
      if (len < 6) continue;
      let i = Math.floor(x / 100),
        j = Math.floor(z / 100),
        busy = false;
      for (let u = i - 1; u <= i + 1; u++)
        for (let v = j - 1; v <= j + 1; v++)
          if ((boardBins.get(ck(u, v)) || []).some((b) => Math.hypot(x - b.x, z - b.z) < (s.width >= 10 ? 78 : 100)))
            busy = true;
      if (busy) continue;
      let dx = (s.x2 - s.x1) / len,
        dz = (s.z2 - s.z1) / len;
      if (s.round || s.y1 != null) continue;
      // Preserve freestanding route boards. Move only candidates that touch a wall.
      const step = Math.min(7, Math.max(0, len / 2 - 1));
      const placement = findRoadsidePosition({ x, z, dx, dz, width: s.width, shifts: [0, step, -step] },
        (p) => roadsideClear(p));
      if (!placement) continue; // crowded stretches are served by the next safe roadside board
      const board = { ...placement, s, len };
      board.forward = corridor(board, 1);
      board.reverse = corridor(board, -1);
      storeBoard(board);
    }
    // Keep route signs. Add separate, outward-facing advertising frames in
    // open verges only, checking both ends and the full span against facades.
    for (const s of local) {
      if (s.round || s.y1 != null || s.cls === 4) continue;
      const len = Math.hypot(s.x2-s.x1,s.z2-s.z1);
      if (len < 12) continue;
      const x = (s.x1+s.x2)/2, z = (s.z1+s.z2)/2;
      const i = Math.floor(x/100), j = Math.floor(z/100);
      let busy = false;
      for (let u=i-1; u<=i+1; u++) for (let v=j-1; v<=j+1; v++)
        if (boardBins.get(ck(u,v))?.some(b => Math.hypot(x-b.x,z-b.z) < (b.ad ? 54 : 24))) busy = true;
      if (busy || squares.some(q => Math.hypot(x-q.x,z-q.z) < q.radius+20)) continue;
      const dx = (s.x2-s.x1)/len, dz = (s.z2-s.z1)/len;
      const p = findRoadsidePosition({x,z,dx,dz,width:s.width,offsets:[2.4,1.7],shifts:[0,0.28*len,-0.28*len]}, candidate => {
        for (let k=0; k<=8; k++) {
          const X = candidate.px+candidate.side*dz*k, Z = candidate.pz-candidate.side*dx*k;
          if (paved(X,Z) || inWater(X,Z)) return false;
        }
        return roadsideClear({...candidate,side:-candidate.side},7.6,1.1);
      });
      if (!p) continue;
      const key = ck(i,j);
      if (!boardBins.has(key)) boardBins.set(key,[]);
      boardBins.get(key).push({...p,side:-p.side,s,len,ad:true});
    }
  };
  if (!flat) streamBoards(1595.2,-3861);

}
function inFront(p, x, z, fx, fz, threshold = 0.12) {
  const dx = p.x - x, dz = p.z - z;
  return dx * fx + dz * fz > threshold * Math.hypot(dx, dz);
}
function nextSquare(x, z, fx, fz, segment) {
  if (!squares.length) return null;
  let best = null,
    cost = Infinity;
  for (let s of segment ? [segment] : nearby(x, z)) {
    if (!s.A || (!segment && s.flyover)) continue;
    let u = s.x2 - s.x1,
      v = s.z2 - s.z1,
      l = Math.hypot(u, v),
      dot = (fx * u + fz * v) / l;
    if (s.oneway * dot < 0) continue;
    let score = distanceTo(s, x, z) + 3 * (1 - Math.abs(dot));
    if (score >= cost || score > 16) continue;
    cost = score;
    best = { a: dot >= 0 ? s.A : s.B, b: dot >= 0 ? s.B : s.A };
  }
  if (best) {
    let { a, b } = best;
    for (let r of b.routes) {
      let dist = r.d + Math.hypot(b.x - x, b.z - z);
      if (!inFront(r.p,x,z,fx,fz) || r.via === a || dist < 35 || Math.hypot(r.p.x - x, r.p.z - z) < 35) continue;
      return { name: r.p.name, d: dist, air: false, p: r.p };
    }
  }
  // No connected forward destination. Never recommend turning back or
  // invent a connection across a block using straight-line distance.
  return null;
}
// Follow the same connected carriageway through short, unnamed intersection links.
// Stop at sharp turns and disconnected points.
function exitStreet(x, z, dx, dz) {
  let node, first;
  const origin = {x,z,dx,dz};
  for (let step = 0; step < 14; step++) {
    let best, score = -Infinity;
    for (const s of nearby(x,z)) {
      if (!s.A || s.flyover || s.round || (node && s.A !== node && s.B !== node)) continue;
      const gap = distanceTo(s,x,z);
      if (gap > 6) continue;
      const u = s.x2-s.x1, v = s.z2-s.z1, len = Math.hypot(u,v);
      if (!len) continue;
      const dot = (dx*u + dz*v)/len, end = dot > 0 ? s.B : s.A;
      if (s.oneway * dot < 0 || end === node || Math.abs(dot) < .82 || (end.x-x)*dx+(end.z-z)*dz <= 0) continue;
      const rank = Math.abs(dot) - .08 * gap;
      if (rank > score) {
        score = rank;
        best = { end, name:s.streetName, dx:Math.sign(dot)*u/len, dz:Math.sign(dot)*v/len };
      }
    }
    if (!best) break;
    if (best.name) return best.name;
    node = best.end;
    first ||= node;
    x = node.x; z = node.z; dx = best.dx; dz = best.dz;
  }
  if (!first) return;
  // For unnamed links, look for a reachable named road in the same direction.
  const queue = [{n:first, d:0}], visited = new Set([first]);
  let nearest = 700, name;
  for (let i=0; i<queue.length && i<300; i++) {
    const {n,d} = queue[i];
    if (d >= nearest) continue;
    if (n.street && inFront(n,origin.x,origin.z,origin.dx,origin.dz,.7)) {
      nearest = d;
      name = n.street;
      continue;
    }
    for (const [b,len] of n.adj) {
      if (n.noExit?.has(b) || visited.has(b) || !inFront(b,origin.x,origin.z,origin.dx,origin.dz,.45)) continue;
      visited.add(b);
      queue.push({n:b,d:d+len});
    }
  }
  if (name) return 'To ' + name;
}
function junctionExits(q, fx, fz) {
  const exits = new Map();
  for (const a of q.exits) {
    const forward = a.dx * fx + a.dz * fz;
    if (forward < -0.55 || !a.destination) continue;
    const left = a.dx * fz - a.dz * fx;
    const turn = Math.atan2(-left,forward);
    const slot = clamp(Math.round(turn/(PI/4)),-2,2);
    const score = -Math.abs(turn-slot*PI/4);
    if (!exits.has(slot) || score > exits.get(slot).score)
      exits.set(slot, { score, name: a.destination });
  }
  return [-2,-1,0,1,2].filter(i => exits.has(i)).map(i => ['←','↖','↑','↗','→'][i+2] + ' ' + exits.get(i).name);
}
function km(r) {
  return (r.d / 1000).toFixed(r.d < 1000 ? 2 : 1) + ' km';
}
function roadBoard() {
  let g = new THREE.Group();
  scene.add(g);
  function bar(w, h, d, x, y, z, c) {
    hm(new THREE.BoxGeometry(w, h, d), c, x, y, z, g);
  }
  bar(0.16, 6.3, 0.16, 0, 3.15, 0, 0x627079);
  bar(0.44, 0.75, 0.44, 0, 0.375, 0, 0x77766c);
  bar(5, 0.16, 0.16, 2.4, 6.25, 0, 0x788692);
  bar(4.85, 1.52, 0.14, 2.45, 5.47, 0, 0x182b37);
  let faces = [1, -1].map((side) => {
    let tex = canvasTex(768, 288, () => {}),
      plane = new THREE.Mesh(new THREE.PlaneGeometry(4.81, 1.49), new THREE.MeshBasicMaterial({ map: tex }));
    plane.position.set(2.45, 5.47, side * 0.079);
    plane.rotation.y = side > 0 ? 0 : PI;
    g.add(plane);
    return tex;
  });
  return { g, faces };
}
// Game rules only. The cameras do not record images or send any data.
const LIMIT = 40,
  signalColors = ['#ff4048', '#ffc134', '#18ed91'];
function phase(q, axis, seconds) {
  let t = (seconds + q.index * 7 + axis * 16) % 32;
  return t < 12 ? 2 : t < 15 ? 1 : 0;
}
const gantries = new Map();
function installSignals(q) {
  let arms = [];
  // Project each approach onto a circle around the junction. Collapse parallel lanes.
  for (let i = 0; i < 72; i++) {
    let a = (i * PI) / 36,
      r = nearestRoad(q.x + Math.sin(a) * 27, q.z + Math.cos(a) * 27, 2, true);
    if (!r) continue;
    let dx = r.x - q.x,
      dz = r.z - q.z,
      d = Math.hypot(dx, dz);
    dx /= d;
    dz /= d;
    if (Math.abs(dx * r.hx + dz * r.hz) < 0.65 || arms.some((b) => b.dx * dx + b.dz * dz > 0.84)) continue;
    let k = Math.sign(dx * r.hx + dz * r.hz),
      hx = k * r.hx,
      hz = k * r.hz;
    const placement = findRoadsidePosition({ x: r.x, z: r.z, dx: hx, dz: hz, width: r.width,
      shifts: [0, 4, -4, 8, -8, 12, -12, 16], offsets: [1.25, 0.85, 2, 2.8, 3.6] },
      (p) => roadsideClear(p, signalLayout.reach) &&
        !arms.some((arm) => Math.hypot(arm.x - p.px, arm.z - p.pz) < 7));
    if (placement) arms.push({ x: placement.px, z: placement.pz, dx, dz, hx, hz, side: placement.side });
  }
  if (!arms.length) {
    // A small/irregular chowk may have no mapped approach at the sample circle.
    // Search farther along the local road, still using the same clearance rules.
    let r = nearestRoad(q.x, q.z, 90, true);
    if (r) for (let k of [-1, 1]) {
      let dx = k * r.hx, dz = k * r.hz;
      const placement = findRoadsidePosition({ x: r.x, z: r.z, dx, dz, width: r.width,
        shifts: [23, 27, 19, 31, 15, 35, 39, 43, 11], offsets: [1.25, 0.85, 2, 2.8, 3.6] },
        (p) => roadsideClear(p, signalLayout.reach));
      if (placement) arms.push({ x: placement.px, z: placement.pz, dx, dz, hx: dx, hz: dz, side: placement.side });
    }
  }
  q.arms = arms;
  for (const a of arms) {
    const x = q.x + 27*a.dx, z = q.z + 27*a.dz;
    const street = exitStreet(x,z,a.hx,a.hz) || nearestRoad(x,z,5)?.streetName;
    const next = nextSquare(x,z,a.hx,a.hz);
    const bearing = Math.atan2(a.dx,-a.dz)*180/PI;
    const compass = ['North','North-east','East','South-east','South','South-west','West','North-west'];
    const sector = (Math.round(bearing/45)+8)%8;
    const target = next && next.p !== q && inFront(next.p,q.x,q.z,a.dx,a.dz,0.8) ? next.name : null;
    a.destination = target || street || compass[sector];
    if (q.name === 'Karamtoli Chowk') {
      if (sector === 2) a.destination = 'Bariatu Road';
      if (sector === 5) a.destination = 'Karamtoli';
    }
    if (q.name === 'Lalpur Chowk' && sector === 2) a.destination = 'Kokar';
  }
  // A clear signal mast site is not available on every exit.
  q.exits = arms.slice();
  if (q.name === 'Kutchery Chowk') {
    q.exits.push({dx:-1,dz:0,destination:'Ratu Road'});
    const east = arms.find(a => a.dx > .9);
    if (east) east.destination = 'Jail More · Lalpur';
  }
  // All approaches retain independent signal phases. The named chowk board is
  // now mounted directly above each horizontal signal, on the same mast.
  const boardTexture = (label) => canvasTex(512, 160, (c) => {
    c.fillStyle = '#075644';
    c.fillRect(0, 0, 512, 160);
    c.strokeStyle = '#f3ffed';
    c.lineWidth = 4;
    c.strokeRect(6, 6, 500, 148);
    c.textAlign = 'center';
    c.fillStyle = '#ffe498';
    c.font = 'bold 25px sans-serif';
    c.fillText(label || 'RANCHI  /  JUNCTION', 256, 46, 470);
    c.fillStyle = '#fff';
    c.font = 'bold 54px sans-serif';
    c.fillText(q.name, 256, 111, 470);
  });
  function attachChowkBoard(a, g) {
    a.board = new THREE.Group();
    a.board.position.set(signalPositions(a.side).center, signalLayout.boardY, 0);
    a.board.userData.labels = [a.destination, junctionExits(q,-a.dx,-a.dz).join('   ')];
    for (let side of [-1, 1]) {
      let face = new THREE.Mesh(new THREE.PlaneGeometry(signalLayout.boardWidth - 0.06, signalLayout.boardHeight - 0.06),
        new THREE.MeshBasicMaterial());
      face.position.z = side * 0.105;
      face.rotation.y = side < 0 ? PI : 0;
      a.board.add(face);
    }
    // Keep canvases only for visible junctions on memory-constrained phones.
    a.board.showLabels = (visible) => {
      a.board.children.forEach((face, i) => {
        const m = face.material;
        if (visible === !!m.map) return;
        m.map?.dispose();
        m.map = visible ? boardTexture(a.board.userData.labels[i]) : null;
        m.needsUpdate = true;
      });
    };
    g.add(a.board);
  }
  for (let a of arms) {
    a.axis = Math.abs(a.dx * arms[0].dx + a.dz * arms[0].dz) > 0.7 ? 0 : 1;
    if (flat) continue;
    let g = (a.g = new THREE.Group());
    scene.add(g);
    g.visible = false;
    g.position.set(a.x, 0, a.z);
    g.rotation.y = Math.atan2(a.hx, a.hz);
    if (gantries.has(a.side)) {
      let template = gantries.get(a.side);
      a.staticMesh = template.staticMesh.clone();
      g.add(a.staticMesh);
      a.bulbs = template.bulbs.map((b) => {
        let o = b.clone();
        o.material = b.material.clone();
        g.add(o);
        return o;
      });
      a.flash = template.flash.clone();
      g.add(a.flash);
      attachChowkBoard(a, g);
      continue;
    }
    const layout = signalPositions(a.side), u = layout.center;
    function block(w, h, d, c, x, y, z) {
      return hm(new THREE.BoxGeometry(w, h, d), c, x, y, z, g);
    }
    function lens(x, y, z, r, c) {
      let o = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 10), new THREE.MeshBasicMaterial({ color: c }));
      o.scale.z = 0.48;
      o.position.set(x, y, z);
      g.add(o);
      return o;
    }
    function housing(x, y, size) {
      block(size, size, 0.54, 0x090d13, x, y, 0);
      block(size - 0.06, size - 0.06, 0.05, 0x424951, x, y, 0.27);
      block(size - 0.12, size - 0.12, 0.06, 0x11151a, x, y, 0.31);
      block(size, 0.07, 0.64, 0x090d13, x, y + size / 2, 0.29);
      for (let k of [-1, 1]) block(0.055, size * 0.76, 0.31, 0x101318, x + k * (size / 2 - 0.04), y + 0.09, 0.42);
    }
    hm(new THREE.CylinderGeometry(0.1, 0.15, 8.75, 10), 0x384251, 0, 4.375, 0, g);
    for (let i = 0; i < 3; i++) block(0.3, 0.21, 0.3, 0xffb329, 0, 0.4 + i * 0.48, 0);
    block(5.13, 0.16, 0.2, 0x475466, -a.side * 2.5, 6.60, 0);
    // The upper arm and backing are bolted to the same pole as the traffic light.
    block(5.08, 0.16, 0.2, 0x475466, -a.side * 2.48, 8.60, 0);
    block(signalLayout.boardWidth, signalLayout.boardHeight, 0.2, 0x182b37, u, signalLayout.boardY, 0);
    block(2.53, 0.87, 0.54, 0x090d13, u, signalLayout.lightY, 0);
    for (let k of [-1, 1]) block(0.14, 0.38, 0.20, 0x475466, u + k * 0.9, 6.57, 0);
    a.bulbs = signalColors.map((c, i) => {
      let { x, y } = layout.bulbs[i];
      housing(x, y, 0.81);
      hm(new THREE.TorusGeometry(0.334, 0.042, 6, 20), 0x05090c, x, y, 0.37, g).rotation.z = 0;
      return lens(x, y, 0.39, 0.302, c);
    });
    const cameraX = -a.side * 4.60;
    block(0.15, 0.48, 0.17, 0x343b42, cameraX, 6.3, 0);
    housing(cameraX, 5.95, 0.83);
    lens(cameraX, 5.95, 0.37, 0.276, 0xf5f5ef);
    lens(cameraX, 5.95, 0.48, 0.211, 0x080c15);
    lens(cameraX, 5.95, 0.56, 0.113, 0x33516a);
    lens(cameraX - 0.04, 6.01, 0.62, 0.035, 0xc6f4ff);
    lens(cameraX + 0.28, 6.22, 0.39, 0.047, 0xff3825);
    a.flash = lens(cameraX, 5.95, 0.65, 0.31, 0xffffff);
    a.flash.visible = false;
    const cctvX = -a.side * 0.48;
    block(0.14, 0.49, 0.18, 0x28313a, cctvX, 6.3, 0);
    block(0.57, 0.51, 1.02, 0x090c10, cctvX, 5.94, 0.17).rotation.x = 0.18;
    block(0.64, 0.074, 1.17, 0x0e1216, cctvX, 6.21, 0.2).rotation.x = 0.18;
    block(0.53, 0.47, 0.1, 0xf3f4ec, cctvX, 5.84, 0.69).rotation.x = 0.18;
    lens(cctvX, 5.84, 0.76, 0.196, 0x0b1020);
    lens(cctvX, 5.84, 0.84, 0.108, 0x457793);
    lens(cctvX + 0.19, 6, 0.79, 0.042, 0xff2818);
    // Two shared mast geometries. Keep the animated lenses independent.
    const positions = [],
      colors = [];
    for (let o of [...g.children]) {
      if (o === a.flash || a.bulbs.includes(o)) continue;
      o.updateMatrix();
      const geo = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry;
      geo.applyMatrix4(o.matrix);
      const v = geo.attributes.position.array,
        color = o.material.color.toArray();
      for (let k = 0; k < v.length; k += 3) {
        positions.push(v[k], v[k + 1], v[k + 2]);
        colors.push(...color);
      }
      g.remove(o);
      geo.dispose();
      o.geometry.dispose();
    }
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geom.computeVertexNormals();
    a.staticMesh = new THREE.Mesh(geom, new THREE.MeshLambertMaterial({ vertexColors: true }));
    g.add(a.staticMesh);
    gantries.set(a.side, a);
    attachChowkBoard(a, g);
  }
}
let lastApproach=null;
function traffic(x, z, now) {
  let focus = null,
    dist = Infinity;
  for (let q of squares) {
    let d = Math.hypot(x - q.x, z - q.z);
    for (let a of q.arms) {
      if (a.g && a.g.visible !== (d < 200)) {
        a.g.visible = d < 200;
        a.board.showLabels(a.g.visible);
      }
      if (d >= 200) continue;
      let state = phase(q, a.axis, now / 1000);
      if (a.state !== state && a.g)
        a.bulbs.forEach((b, i) => b.material.color.set(i === state ? signalColors[i] : '#292e31'));
      a.state = state;
      if (a.flash) a.flash.visible = now < q.flashUntil;
    }
    if (d > 90) {
      q.caught = false;
      q.notice = 0;
      q.flashUntil = 0;
    }
    if (d < dist && d < 85 && q.arms.length) {
      focus = q;
      dist = d;
    }
  }
  let hud = $('signalHud');
  hud.hidden = mode !== 'car' || !focus || !!insideMall || car.level>2;
  if (hud.hidden) {lastApproach=null;return;}
  let q = focus,
    dx = x - q.x,
    dz = z - q.z;
  let arm = q.arms.reduce((a, b) => (dx * b.dx + dz * b.dz > dx * a.dx + dz * a.dz ? b : a));
  let speed = mode === 'car' ? Math.round(Math.hypot(car.v,car.side||0) * 3.6) : 0;
  if (dist <= 35 && speed > LIMIT && !q.caught) {
    reportCrime();
    toast('Speed camera · Police alerted');
    q.caught = true;
    q.flashUntil = now + 260;
    q.notice = now + 2400;
    q.speed = speed;
  }
  // Count a continuous inbound crossing, never a spawn, U-turn or map jump.
  const line=(x-arm.x)*arm.hx+(z-arm.z)*arm.hz;
  if(lastApproach?.arm===arm && lastApproach.line>0 && line<=0 &&
     lastApproach.line-line<4 && speed>1 && arm.state===0 && !q.caught){
    q.caught=true;
    q.flashUntil=now+260;
    reportCrime();
    toast('Red light · Police alerted');
  }
  lastApproach={arm,line};
  let i = arm.state;
  const signalText = i + '-' + (now < q.notice ? q.speed : '');
  if (hud.dataset.signal === signalText) return;
  hud.dataset.signal = signalText;
  hud.style.borderColor = signalColors[i];
  hud.innerHTML =
    '<svg width="25" height="18" viewBox="0 0 25 18" style="vertical-align:middle"><rect x="1" y="3" width="22" height="14" rx="3" fill="white"/><circle cx="12" cy="10" r="5" fill="#101823"/><circle cx="12" cy="10" r="2" fill="#90cbef"/><circle cx="20" cy="6" r="1.4" fill="red"/></svg> ' +
    ['🔴 STOP', '🟡 SLOW', '🟢 GO'][i] +
    '  ·  ' +
    (now < q.notice ? 'CAMERA ⚡ ' + q.speed + ' / ' + LIMIT + ' km/h' : 'CAM ' + LIMIT + ' km/h');
}

function showBoards(x, z) {
  if (flat || !squares.length) return;
  streamBoards(x,z);
  let all = [],
    i = Math.floor(x / 100),
    j = Math.floor(z / 100);
  for (let u = i - 2; u <= i + 2; u++)
    for (let v = j - 2; v <= j + 2; v++)
      for (let b of boardBins.get(ck(u, v)) || []) {
        let d = Math.hypot(x - b.x, z - b.z);
        if (d < 185) all.push({ d, b });
      }
  all.sort((a, b) => a.d - b.d);
  let count = Math.min(22, all.length);
  for (let k = 0; k < count; k++) {
    let { b } = all[k],
      item = boardPool[k] || (boardPool[k] = roadBoard()),
      { g, faces } = item;
    g.visible = true;
    if (item.b === b) continue;
    item.b = b;
    let { dx, dz, side, s } = b;
    g.scale.set(b.ad?1.5:b.single?0.87:b.featured?1.39:1.03,1,1);
    for(const child of g.children.slice(3)){
      child.scale.y=b.ad?1.55:b.single?0.82:b.featured?1.62:1.35;
      child.position.y=6.23-0.75*child.scale.y;
    }
    g.position.set(b.px, 0, b.pz);
    g.rotation.y = Math.atan2(-side * dx, -side * dz);
    faces.forEach((tex, index) => {
      if (b.ad) {
        const c = tex.image.getContext('2d');
        const campaigns = [
          ['#103c53','#ffbc59','RANCHI','CITY RUN','5 KM   /   10 KM'],
          ['#502047','#ffc583','BARIATU','BAZAAR','LOCAL FOOD   +   CRAFTS'],
          ['#134d42','#daf198','HILL CITY','CYCLES','RIDE RANCHI']
        ];
        const [bg,accent,first,last,tag] = campaigns[Math.abs(Math.round(b.x+b.z))%3];
        c.save();
        c.scale(768/512,288/160);
        c.fillStyle = bg;
        c.fillRect(0,0,512,160);
        c.strokeStyle = accent;
        c.lineWidth = 9;
        for (let n=0;n<6;n++) {
          c.beginPath();
          c.arc(455,118,24+n*18,0,2*PI);
          c.stroke();
        }
        c.fillStyle = accent;
        c.font = 'bold 32px sans-serif';
        c.fillText(first,20,40);
        c.fillStyle = '#fff';
        c.font = '900 66px sans-serif';
        c.fillText(last,16,105,310);
        c.font = 'bold 19px sans-serif';
        c.fillText(tag,21,140);
        c.restore();
        tex.needsUpdate = true;
        return;
      }
      let t = index ? -side : side,
        r = nextSquare(b.x, b.z, t * dx, t * dz, s.A ? s : null);
      const items=[...(t>0?b.forward||[]:b.reverse||[])].filter(p => inFront(p,b.x,b.z,t*dx,t*dz,p.arrow==='↑'?0:-0.65)).slice(0,3);
      if(!items.length){
        const along = t * (dx*(s.x2-s.x1)+dz*(s.z2-s.z1)) > 0;
        const ahead=along?s.B:s.A,behind=along?s.A:s.B;
        for(const q of ahead.routes){
          if(!inFront(q.p,b.x,b.z,t*dx,t*dz)||q.via===behind||Math.hypot(q.p.x-b.x,q.p.z-b.z)<35)continue;
          items.push({name:q.p.name,d:q.d+Math.hypot(ahead.x-b.x,ahead.z-b.z),arrow:'↑'});
          if(items.length===(b.single?1:3))break;
        }
        if(!items.length && r)items.push({...r,arrow:'↑'});
      }
      const c=tex.image.getContext('2d'),header=items.length && s.streetName?52:0,h=(260-header)/Math.max(1,items.length);
      c.save();
      c.fillStyle='#075342';c.fillRect(0,0,768,288);
      c.strokeStyle='#fff';c.lineWidth=5;c.strokeRect(8,8,752,272);
      if(header){
        c.fillStyle='#123653';
        c.fillRect(12,12,744,header);
        c.textAlign='center';
        c.textBaseline='middle';
        c.font='bold 39px sans-serif';
        c.fillStyle='#fff';
        c.fillText(s.streetName,384,38,716);
      }
      if (!items.length) {
        c.textAlign='center'; c.fillStyle='#fff'; c.font='bold 64px sans-serif';
        c.fillText(s.streetName || 'Ranchi',384,162,700);
      }
      items.forEach((q,i)=>{
        const y=14+header+i*h;
        if(i){c.fillStyle='#8fcec1';c.fillRect(23,y,722,2)}
        c.textBaseline='middle';c.textAlign='center';c.fillStyle='#ffdf77';
        c.font='bold '+Math.min(100,h*.87)+'px sans-serif';
        c.fillText(q.arrow,55,y+h/2,68);
        c.textAlign='left';c.fillStyle='#fff';c.font='bold '+Math.min(92,h*.59)+'px sans-serif';
        c.fillText(q.name,103,y+h/2,456);
        c.textAlign='right';c.font='bold '+Math.min(68,h*.49)+'px sans-serif';
        c.fillText((q.air?'~':'')+km(q),739,y+h/2,163);
      });
      c.restore();
      tex.needsUpdate = true;
    });
  }
  for (let k = count; k < boardPool.length; k++) boardPool[k].g.visible = false;
}

function setupPlaces() {
  places = MAP.places.slice().sort((a,b) => Number(['shop','road'].includes(b.kind))-Number(['shop','road'].includes(a.kind)));
  if(!MAP.demo)places.unshift(...venues);
  if(renderer)places.unshift(salTrail);
  // Ring Road quick-travel points from the data itself
  var ext = { N: null, S: null, E: null, W: null };
  MAP.roads.forEach(function (r) {
    if (!r[1]) return;
    var p = r[2];
    for (var i = 0; i < p.length; i += 2) {
      var x = p[i],
        z = p[i + 1];
      if (!ext.N || z < ext.N.z) ext.N = { x: x, z: z };
      if (!ext.S || z > ext.S.z) ext.S = { x: x, z: z };
      if (!ext.E || x > ext.E.x) ext.E = { x: x, z: z };
      if (!ext.W || x < ext.W.x) ext.W = { x: x, z: z };
    }
  });
  ['N', 'S', 'E', 'W'].forEach(function (k) {
    if (ext[k])
      places.push({
        name: 'Ring Road ' + { N: 'North', S: 'South', E: 'East', W: 'West' }[k],
        x: ext[k].x,
        z: ext[k].z,
        kind: 'ring'
      });
  });
  places.forEach(function (pl) {
    if (pl.kind === 'shop' || pl.kind === 'road' || pl.kind === 'ring' || pl.kind === 'fuel' || pl.run || pl.kind === 'chowk') return;
    var col = BEACON[pl.kind] || BEACON.other;
    var beam = new THREE.Mesh(
      new THREE.CylinderGeometry(1.6, 1.6, 140, 10, 1, true),
      new THREE.MeshBasicMaterial({
        color: col,
        transparent: true,
        opacity: 0.28,
        depthWrite: false,
        side: THREE.DoubleSide,
        fog: false
      })
    );
    beam.position.set(pl.x, 70, pl.z);
    if (pl.kind !== 'chowk') scene.add(beam);
    var lab = makeLabel(pl.name, '#ffffff');
    lab.position.set(pl.x, 48, pl.z);
    scene.add(lab);
    if (!flat) {
      let road = nearestRoad(pl.x, pl.z, 120);
      if (!road) return;
      let sign = makeLabel(pl.name, '#f4ffe9');
      sign.scale.set(5.6, 1.05, 1);
      sign.material.depthTest = true;
      sign.material.fog = true;
      let offset = road.width * 0.5 + 2;
      let found = false;
      for (let gap = offset; gap <= offset + 14 && !found; gap += 1) {
        for (let side of [1, -1]) {
          let x = road.x + side * road.hz * gap,
            z = road.z - side * road.hx * gap;
          if (nearby(x, z).some((r) => distanceTo(r, x, z) < r.width / 2 + 1.2) || inWater(x, z)) continue;
          sign.position.set(x, 3.3, z);
          found = true;
          break;
        }
      }
      if (!found) {
        sign.material.map.dispose();
        sign.material.dispose();
        return;
      }
      scene.add(sign);
      hm(
        new THREE.CylinderGeometry(0.047, 0.067, 3.1, 8),
        0x525e61,
        sign.position.x,
        1.55,
        sign.position.z,
        scene
      );
    }
  });
  var list = $('plist');
  list.innerHTML = '';
  places.forEach(function (pl) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'b';
    b.textContent = pl.name;
    b.innerHTML =
      b.innerHTML +
      '<small>' +
      (pl.trail ? 'Off-road · Monsoon drive' : pl.venue ? (pl.models?'Showroom':'Safe house') : pl.kind === 'fuel'
        ? 'Fuel stop'
        : pl.kind === 'ring'
          ? 'Ring Road'
          : pl.kind === 'lake'
            ? 'Lake'
            : pl.kind === 'mall'
              ? 'Shopping · Road access'
              : pl.kind === 'temple'
                ? 'Mandir'
                : pl.kind === 'chowk'
                  ? 'Chowk'
                  : 'Jagah') +
      '</small>';
    b.addEventListener('click', function () {
      $('places').hidden = true;
      if(pl.trail)return teleport(pl.x,pl.z,pl);
      if(pl.venue)return visitVenue(pl);
      if (pl.heading!=null) {
        teleport(pl.x,pl.z);
        const actor=mode==='car'?car:P;
        actor.x=pl.x+Math.cos(pl.heading)*3.3;
        actor.z=pl.z-Math.sin(pl.heading)*3.3;
        if(mode==='car') car.h=pl.heading;
        yaw=pl.heading+PI;
        return;
      }
      if (pl.kind === 'fuel') {
        teleport(pl.road.x, pl.road.z);
        return;
      }
      if (pl.run) {
        let away = pl.hill && mode === 'foot' && !flat ? 114 : mode === 'car' ? pl.run : pl.run - 1;
        teleport(pl.x + pl.nx * away, pl.z + pl.nz * away, pl);
      } else if (pl.statue && mode === 'foot') {
        let site = pl.statue;
        teleport(site.x + site.nx * 14, site.z + site.nz * 14, site);
      } else if (pl.statue) teleport(pl.x + pl.radius, pl.z);
      else teleport(pl.x, pl.z);
    });
    list.appendChild(b);
  });
}
let arrival = null;
function teleport(x, z, site) {
  if (!insideMall && (chapters[career.stage]?.[4]==='race' || career.wanted)) return toast('Fast travel locked during a race or pursuit');
  leaveMall();
  if (ride) return;
  life.reset();
  resetMotion(car);
  shock=lookAhead=0;
  tracks?.(car,false,0);
  var wet = inWater(x, z);
  // Fast travel resets height to zero. A deck crossing a traffic island
  // (Rajendra Chowk) is not a usable street at that height.
  const range = wet ? 2400 : 80;
  var r = nearestRoad(x, z, range, true) || nearestRoad(x, z, range);
  if (wet && !r) return toast('Water · choose a road');
  if (r && !site) {
    const shift = r.width >= 8 ? Math.min(2.35,r.width/4) : 0;
    x = r.x + r.hz*shift;
    z = r.z - r.hx*shift;
  }
  car.stop = null;
  car.level = P.level = 0;
  if (mode === 'car') {
    car.x = x;
    car.z = z;
    car.v = 0;
    if (r) {
      car.h = Math.atan2(r.hx, r.hz);
      yaw = car.h + PI;
      lookIdle = 0;
    }
  } else {
    P.x = site || r?.width >= 8 || inWater(x + 3, z) ? x : x + 3;
    P.z = z;
    jumpV = jumpY = 0;
  }
  arrival = site && !site.trail && mode === 'foot' ? site : null;
  if (site) {
    yaw = Math.atan2(site.nx, site.nz);
    pitch = site.trail ? .36 : site.hill ? -0.19 : -0.09;
    lookIdle = 1;
    P.mesh.rotation.y = yaw + PI;
    if (mode === 'car') {
      car.h = yaw + PI;
      cockpit = false;
    }
  }
  if(site?.trail){
    if(mode==='foot')callCar();
    if(!lightsOn)lights();
  }
  updateLoc(x, z);
  updateChunks(x, z, 200);
  if (!site) toast('Pahunch gaya');
}

/* ================= pickups ================= */
const TOTAL=chapters.length, pickups=[];
const pickGeo=new THREE.OctahedronGeometry(.62),pickMat=new THREE.MeshBasicMaterial({color:0xffc75e});
const beamGeo = new THREE.CylinderGeometry(0.09, 0.56, 11, 12, 1, true);
const beamMat = new THREE.MeshBasicMaterial({
  color: 0xffac25,
  transparent: true,
  opacity: 0.18,
  depthWrite: false,
  side: THREE.DoubleSide
});
const ringGeo = new THREE.TorusGeometry(0.72, 0.035, 6, 32),
  ringMat = new THREE.MeshBasicMaterial({ color: 0xffae23 });
for (var pi = 0; pi < TOTAL; pi++) {
  var pg = new THREE.Group(),
    ps = new THREE.Mesh(pickGeo, pickMat);
  ps.position.y = 1.8;
  pg.add(ps);
  var pb = new THREE.Mesh(beamGeo, beamMat);
  pb.position.y = 5.55;
  pg.add(pb);
  const band = new THREE.Mesh(ringGeo, ringMat);
  band.rotation.x = PI / 2;
  band.position.y = 0.15;
  pg.add(band);
  pg.visible = false;
  ps.scale.y = 0.83;
  scene.add(pg);
  pickups.push({ g: pg, s: ps, got: false, x: 0, z: 0 });
}
let missionRouter;
function missionPath(x,z) {
  const goal=pickups[career.stage];
  if(!goal || !missionRouter) return [];
  return missionRouter({x,z,level:mode==='car'?car.level:0},goal);
}
function scatterPickups() {

  const candidates = [];
  const ci = Math.floor(spawn.x / CH),
    cj = Math.floor(spawn.z / CH);
  for (let i = ci - 3; i <= ci + 3; i++)
    for (let j = cj - 3; j <= cj + 3; j++) {
      for (const s of segs.get(ck(i, j)) || []) {
        if (s.y1 != null) continue;
        const dx = s.x2 - s.x1,
          dz = s.z2 - s.z1,
          length = Math.hypot(dx, dz);
        if (length < 0.05) continue;
        const shift = s.width >= 8 ? Math.min(2.25, s.width / 4) : 0;
        const x = (s.x1 + s.x2) * 0.5 + (dz * shift) / length,
          z = (s.z1 + s.z2) * 0.5 - (dx * shift) / length;
        if (!inWater(x, z) && !squares.some((q) => Math.hypot(q.x - x, q.z - z) < 7)) candidates.push({ x, z });
      }
    }
  const fallback = placePickups(candidates,spawn,TOTAL,mulberry(407));
  pickups.forEach((p,i)=>{
    const c=chapters[i];
    p.roadPoint=missionRouter?.marker(c[2],c[3]);
    const r=p.roadPoint || (!MAP.demo && nearestRoad(c[2],c[3],250,true));
    const spot=r||fallback[i]||spawn;
    p.x=spot.x;p.z=spot.z;
    p.g.position.set(p.x,0,p.z);
  });
  markStage();
}

/* ================= input ================= */
window.addEventListener('keydown', function (e) {
  if (e.target && ['INPUT', 'SELECT'].includes(e.target.tagName)) return;
  if (picker.open || $('controls').open || panel.open) return;
  if (e.key === '?' || e.code === 'F1') {
    e.preventDefault();
    showControls();
    return;
  }
  if (!started || !$('win').hidden) return;
  if (!$('places').hidden || !$('bigmap').hidden) {
    if (['Escape', 'KeyP', 'KeyM'].includes(e.code)) $('places').hidden = $('bigmap').hidden = true;
    return;
  }
  if(e.code==='Escape')return openCity();
  keys[e.code] = true;
  if (e.code.indexOf('Arrow') === 0 || e.code === 'Space') e.preventDefault();
  if (e.repeat) return;
  if (e.code === 'KeyI') visit();
  if (e.code === 'KeyG') refuel();
  if (e.code === 'Space') jump();
  if (e.code === 'KeyV') changePerson();
  if (e.code === 'KeyB') focusFace();
  if (e.code === 'KeyF') actEnterExit();
  if (mode === 'car' && !ride) {
    if (e.code === 'KeyL') lights();
    if (e.code === 'KeyR') radio();
    if (e.code === 'KeyH') playHorn();
  }
  if (e.code === 'KeyC') callCar();
  if (e.code === 'KeyM') toggleMap();
  if (e.code === 'KeyP') $('places').hidden = !$('places').hidden;
  if (e.code === 'Escape') {
    $('places').hidden = true;
    $('bigmap').hidden = true;
  }
});
window.addEventListener('keyup', function (e) {
  keys[e.code] = false;
});
var stick = $('stick'),
  knob = $('knob');
let pinch = null,
  brakePointer = null;
function playHorn() {
  if (mode === 'car' && !ride) void vehicleAudio.horn(car.mesh.userData.model);
}
const heldDrive = new Map();
function releaseDrive() {
  for (const button of heldDrive.values()) button.classList.remove('held');
  heldDrive.clear();
}
for (const button of document.querySelectorAll('[data-drive]')) {
  button.onpointerdown = e => {
    if (mode !== 'car' || ride || heldDrive.has(button.dataset.drive)) return;
    e.preventDefault();
    heldDrive.set(button.dataset.drive, button);
    button.dataset.pointer = String(e.pointerId);
    button.classList.add('held');
    try { button.setPointerCapture(e.pointerId); } catch {}
  };
  for (const event of ['lostpointercapture','pointerup','pointercancel']) {
    button.addEventListener(event, e => {
      if (String(e.pointerId) !== button.dataset.pointer) return;
      heldDrive.delete(button.dataset.drive);
      button.classList.remove('held');
    });
  }
}
if (compact) {
  $('lights').textContent = 'Lights';
  $('radio').textContent = 'Music';
  $('horn').textContent = 'Horn';
}
function clearInputs() {
  releaseDrive();
  keys = {};
  vehicleAudio.silence();
  joy = look = pinch = null;
  runBtn = braking = false;
  brakePointer = null;
  $('run').classList.remove('on');
  stick.style.display = knob.style.display = 'none';
}
const showControls = setupControls({ reset: clearInputs, playHorn, openMap: toggleMap });
cv.addEventListener('pointerdown', function (e) {
  if (!started) return;
  try {
    cv.setPointerCapture(e.pointerId);
  } catch (_) {}
  if (e.pointerType === 'mouse' && started && !document.pointerLockElement) {
    try {
      cv.requestPointerLock()?.catch(() => {});
    } catch (_) {}
  }
  if (e.pointerType === 'touch' && e.clientX < window.innerWidth * 0.45 && !joy) {
    joy = { id: e.pointerId, x0: e.clientX, y0: e.clientY, dx: 0, dy: 0 };
    stick.style.display = knob.style.display = 'block';
    stick.style.left = knob.style.left = e.clientX + 'px';
    stick.style.top = knob.style.top = e.clientY + 'px';
  } else if (!look) {
    look = { id: e.pointerId, x: e.clientX, y: e.clientY };
  } else if (e.pointerType === 'touch' && !pinch) {
    pinch = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      d: Math.hypot(look.x - e.clientX, look.y - e.clientY),
      start: camDist
    };
  }
});
cv.addEventListener('pointermove', function (e) {
  if (document.pointerLockElement === cv) return;
  if (pinch && look && (pinch.id === e.pointerId || look.id === e.pointerId)) {
    const p = pinch.id === e.pointerId ? pinch : look;
    p.x = e.clientX;
    p.y = e.clientY;
    camDist = clamp(
      (pinch.start * pinch.d) / Math.max(15, Math.hypot(look.x - pinch.x, look.y - pinch.y)),
      2.5,
      18
    );
    return;
  }
  if (joy && e.pointerId === joy.id) {
    var dx = clamp((e.clientX - joy.x0) / 50, -1, 1),
      dy = clamp((e.clientY - joy.y0) / 50, -1, 1);
    joy.dx = dx;
    joy.dy = dy;
    knob.style.left = joy.x0 + dx * 40 + 'px';
    knob.style.top = joy.y0 + dy * 40 + 'px';
  } else if (look && e.pointerId === look.id) {
    arrival = null;
    yaw -= (e.clientX - look.x) * 0.006;
    pitch = clamp(pitch + (e.clientY - look.y) * 0.004, -0.35, 1.45);
    look.x = e.clientX;
    look.y = e.clientY;
    lookIdle = 0;
  }
});
function endPtr(e) {
  if (pinch?.id === e.pointerId || look?.id === e.pointerId) pinch = null;
  if (joy && e.pointerId === joy.id) {
    joy = null;
    stick.style.display = knob.style.display = 'none';
  }
  if (look && e.pointerId === look.id) look = null;
}
cv.addEventListener('pointerup', endPtr);
cv.addEventListener('pointercancel', endPtr);
cv.addEventListener('lostpointercapture', endPtr);
document.addEventListener('mousemove', function (e) {
  if (document.pointerLockElement === cv) {
    arrival = null;
    yaw -= e.movementX * 0.0025;
    pitch = clamp(pitch + e.movementY * 0.002, -0.35, 1.45);
    lookIdle = 0;
  }
});
cv.addEventListener(
  'wheel',
  function (e) {
    arrival = null;
    camDist = clamp(camDist + e.deltaY * 0.01, 2.5, 24);
  },
  { passive: true }
);
var camDist = 3.1;
$('switcher').onclick = changePerson;
$('jump').onpointerdown = (e) => {
  if (brakePointer !== null) return;
  brakePointer = e.pointerId;
  braking = true;
  jump();
  try {
    e.currentTarget.setPointerCapture(e.pointerId);
  } catch {}
};
function releaseBrake(e) {
  if (e.pointerId === brakePointer) {
    braking = false;
    brakePointer = null;
  }
}
for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'])
  $('jump').addEventListener(name, releaseBrake);
$('run').addEventListener('click', function () {
  runBtn = !runBtn;
  $('run').classList.toggle('on', runBtn);
});
$('act').addEventListener('click', function () {
  actEnterExit();
});
$('bPlaces').addEventListener('click', function () {
  $('places').hidden = false;
});
$('pClose').addEventListener('click', function () {
  $('places').hidden = true;
});
$('bMap').addEventListener('click', toggleMap);
$('mClose').addEventListener('click', function () {
  $('bigmap').hidden = true;
});

/* ================= UI ================= */
var toastEl = $('toast'),
  toastT = 0;
function toast(t) {
  toastEl.textContent = t;
  toastEl.classList.add('on');
  clearTimeout(toastT);
  toastT = setTimeout(function () {
    toastEl.classList.remove('on');
  }, 1800);
}
var nameEl = $('name');
try {
  nameEl.value = localStorage.getItem('rw_name') || '';
} catch (_) {}
let career=freshCareer(1), slot='rcc.guest', saved=null, lastSave=0, storageError=false;
const panel=$('cityPanel'), rupees=n=>'₹'+n.toLocaleString('en-IN');
let cloudAccount=null;
if(!window.ranchiAssets && window.isSecureContext && /^https?:$/.test(location.protocol)){
  fetch('/api/cloud').then(r=>r.json()).then(info=>{
    $('cloudChoice').hidden=!info.enabled;
    if(info.enabled&&info.expires){
      $('expiry').textContent='Temporary cloud storage until '+info.expires+'. Keep an offline backup from Game.';
      $('expiry').hidden=false;
    }
  }).catch(()=>{});
}
$('useCloud').onchange=()=>{
  $('recover').hidden=!$('useCloud').checked;
  $('profileType').textContent=$('useCloud').checked?'Online profile':'Local profile';
  $('secret').value=$('code').value='';
};
function updateStartAction() {
  $('play').textContent = slot === 'rcc.guest' && !saved ? 'Play as Guest  →' : 'New Story  →';
}
function loadSlot() {
  saved=null;
  try {
    saved=cloudAccount ? cloudAccount.snapshot : JSON.parse(localStorage.getItem(slot));
    if(saved?.state && Number.isInteger(saved.state.stage))migrateStory(saved.state);
    if(saved && (saved.version!==1 || !Array.isArray(saved.state?.owned) || !saved.car ||
      !Number.isInteger(saved.state.stage) || saved.state.stage<0 || saved.state.stage>TOTAL ||
      !Number.isFinite(saved.state.cash) || !Number.isFinite(saved.player?.x) ||
      !Number.isFinite(saved.player?.z) || ![...$('garage').options].some(o=>+o.value===saved.model))) throw Error();
    storageError=false;
  } catch {saved=null;storageError=true;}
  $('profileInfo').textContent=storageError?'Save unavailable · Check browser storage':
    (slot==='rcc.guest'?'Guest':nameEl.value)+(cloudAccount?' · Online':' · This browser only')+(saved?' · '+new Date(saved.date).toLocaleString():'');
  $('resumeCity').hidden=!saved;
  $('resumeCity').textContent=saved?'Continue · '+saved.state.stage+'/'+TOTAL+' · '+rupees(saved.state.cash):'Continue';
  $('signin').hidden=slot!=='rcc.guest';
  $('profiles').hidden = $('signin').hidden;
  if ($('profiles').hidden) $('profiles').open = false;
  if (cityLoaded) updateStartAction();
  $('localCopy').hidden=!cloudAccount;
  $('resumeBackup').hidden=true;
  if(slot==='rcc.guest')try{
    const copy=JSON.parse(localStorage.getItem('rcc.backup'));
    if(copy?.state){
      $('resumeBackup').hidden=false;
      $('resumeBackup').textContent='Open offline copy · '+migrateStory(copy.state).stage+'/'+TOTAL+' · '+new Date(copy.date).toLocaleDateString();
    }
  }catch{}
  $('logout').hidden=!$('signin').hidden;
}
$('signin').onsubmit=async e=>{
  e.preventDefault();
  const name=$('account').value.trim();
  if ($('signin').inert) return;
  $('signin').inert=true;
  $('play').disabled=$('resumeCity').disabled=true;
  try {
    const create=e.submitter===$('register');
    if($('useCloud').checked){
      const action=e.submitter===$('resetPassword')?'reset':create?'register':'login';
      cloudAccount=await signIn(action,{name,password:$('secret').value,code:$('code').value.trim()},
        msg=>{$('syncStatus').textContent=msg;});
      slot='online';
      $('code').value='';
      $('syncStatus').textContent='Online';
      $('recoveryKey').hidden=!cloudAccount.recovery;
      $('recoveryText').textContent=cloudAccount.recovery||'';
    }else slot=await unlock(localStorage,name,$('secret').value,create);
    nameEl.value=name;
    $('secret').value='';
    loadSlot();
  } catch(err){$('profileInfo').textContent=err.message;}
  finally {
    $('signin').inert=false;
    $('play').disabled=$('resumeCity').disabled=!cityLoaded;
  }
};
let cityLoaded=false;
$('logout').onclick=()=>{
  cloudAccount?.logout();
  cloudAccount=null;
  $('syncStatus').textContent='Local save';
  $('recoveryKey').hidden=true;
  $('recoveryText').textContent='';
  slot='rcc.guest';nameEl.value='';loadSlot();
};
$('resumeBackup').onclick=()=>{
  if(!cityLoaded||cloudAccount||$('signin').inert)return;
  slot='rcc.backup';loadSlot();
  if(saved)continueGame();
};
$('copyGame').onclick=()=>{
  if(!cloudAccount)return;
  try{
    if(localStorage.getItem('rcc.backup')&&!confirm('Replace your existing offline copy?'))return;
    localStorage.setItem('rcc.backup',JSON.stringify(snapshotGame()));
    receipt('Offline copy saved · Open it from the title screen');
  }catch{receipt('Backup failed · Check browser storage')}
};
function snapshotGame(){
  const {x,z,h,level,present,damage,fuel}=car;
  return {version:1,date:Date.now(),state:career,elapsed,yaw,mode,
    actor:current,outfit,paint:myColor,model:car.mesh.userData.model,
    player:{x:insideMall?.x??P.x,z:insideMall?.z??P.z},car:{x,z,h,level,present,damage,fuel}};
}
function storeGame(){
  if (!started || storageError) return false;
  const record=snapshotGame();
  try {
    if(cloudAccount) cloudAccount.save(record);
    else localStorage.setItem(slot,JSON.stringify(record));
    lastSave=career.seconds;
    return true;
  } catch {toast('Save failed · Check browser storage');return false;}
}
window.addEventListener('pagehide',storeGame);
document.addEventListener('visibilitychange',()=>{if(document.hidden)storeGame();});
function continueGame(){
  if (!saved) return;
  const s=saved;
  selectVehicle(s.model,s.paint);
  $('garage').value=String(s.model);
  outfit=s.outfit;
  $('outfit').value=String(outfit);
  selectActor(s.actor);
  begin(s);
}
function restore(s){
  Object.assign(P,s.player);
  Object.assign(car,s.car);
  car.empty=car.fuel<=0;
  elapsed=s.elapsed;
  yaw=s.yaw;
  if(car.present){
    scene.add(car.mesh);
    car.mesh.position.set(car.x,car.level,car.z);
    car.mesh.rotation.y=car.h;
    car.mesh.visible=true;
  }
  if(s.mode==='car'&&car.present){mode='car';camDist=7.8;}
  P.mesh.position.set(P.x,0,P.z);
}
function endingText(){
  return endings[career.ending] || 'Free roam · Explore Ranchi';
}
const convoy=new THREE.Group();
scene.add(convoy);
function markStage(){
  convoy.visible=career.stage===5;
  if(convoy.visible){
    const spot=pickups[5],road=nearestRoad(spot.x,spot.z,30,true);
    if(!convoy.children.length){
      for(let i=0;i<3;i++){
        const van=makeCar(2,5);
        van.position.set(3,0,6*i);
        convoy.add(van);
      }
    }
    convoy.position.set(spot.x,0,spot.z);
    convoy.rotation.y=road?Math.atan2(road.hx,road.hz):0;
  }
  pickups.forEach((p,i)=>{
    p.got=i!==career.stage;
    p.g.visible=!p.got;
  });
  const c=chapters[career.stage];
  $('chapter').textContent=c?c[0]:'शून्य शहर';
  $('cnt').textContent=career.stage+'/'+TOTAL;
  $('task').textContent=c?c[1]:'Free roam';
}
const mirrorTraffic=crewTraffic();
let lastWorld=0;
let crewIds=[], leader=0, shared=null, suspect=0;
const following=()=>leader && leader!==net.id;
$('crewPanel').hidden=!!window.ranchiAssets;
$('crewJoin').onclick=()=>{
  if(!net.on){$('crewStatus').textContent='Join the online game first';return}
  net.sendObject(leader?{t:'leaveCrew'}:{t:'crew',code:$('crewCode').value.trim().toUpperCase(),stage:career.stage});
};
function reportCrime(level=1){
  if(following())net.sendObject({t:'heat',level});
  else {suspect=0;alertPolice(career,level)}
}
function crewMessage(m){
  if(m.t==='crewError'){$('crewStatus').textContent=m.notice;return}
  if(m.t==='crew'){
    leader=m.host||0;
    crewIds=m.ids;
    if(suspect&&!crewIds.includes(suspect)){
      suspect=0;
      trail.length=0;
      if(patrol)patrol.visible=false;
    }
    if(!leader){shared=null;suspect=0;trail.length=0}
    $('crewCode').disabled=!!leader;
    $('crewJoin').textContent=leader?'Leave crew':'Start / join';
    $('crewStatus').textContent=leader?(following()?'Member':'Leader')+' · '+crewIds.length+'/6 · '+(following()?'Leader controls time and weather':'Share your code with friends'):m.notice||'Solo story';
    $('climate').disabled=$('timeSkip').disabled=!!following();
    if(leader===net.id)publishWorld();
    return;
  }
  if(m.t==='heat'&&leader===net.id){
    suspect=m.id;
    alertPolice(career,m.level);
    if(patrol)patrol.visible=false;
    setCheckpoint(null);
    checkpointDelay=0;
    trail.length=0;
    return;
  }
  if(!following()||m.t!=='world')return;
  shared=m;lastWorld=performance.now();
  const changed=m.stage!==career.stage;
  if(m.stage===career.stage+1){
    if(m.stage===TOTAL)career.ending=m.ending;
    complete(career);
  }
  else if(m.stage===2 && career.stage===3){career.stage=2;career.retry=true}
  Object.assign(career,{clock:m.clock,wanted:m.wanted,search:m.search,hold:m.hold,race:m.race});
  if(changed){markStage();storeGame();refreshPanel();toast('Crew · '+(chapters[career.stage]?.[0]||'शून्य शहर'))}
}
function pose(mesh){
  return mesh?.visible?[mesh.position.x,mesh.position.y,mesh.position.z,mesh.rotation.y]:null;
}
function publishWorld(){
  if(!leader||following())return;
  const {stage,clock,seconds,wanted,search,race,hold}=career;
  net.sendObject({t:'world',stage,clock,seconds,ending:career.ending,weather:conditions,wanted,search,race,hold,
    traffic:crewIds.length>1&&!insideMall?streetPacket(life,mode==='car'?car:P):null,
    car:pose(patrol),block:pose(barricade)});
}
function teamObjective(dt,p,x,z){
  // Evaluate once per frame, even when multiple players are in the target.
  const speed=Math.hypot(car.v,car.side||0);
  if(crewIds.length<2)return objective(career,dt,Math.hypot(x-p.x,z-p.z),mode==='car',speed);
  const type=chapters[career.stage][4];
  const candidates=[{tx:x,tz:z,m:mode==='car',v:speed}];
  for(const id of crewIds){
    const o=others.get(id);
    if(o)candidates.push(o);
  }
  const driving=type!=='foot'&&type!=='hold';
  const eligible=candidates.filter(o=>!!o.m===driving && (type!=='stop'||Math.abs(o.v)<1));
  const distance=Math.min(...eligible.map(o=>Math.hypot(o.tx-p.x,o.tz-p.z)));
  return objective(career,dt,distance,driving&&!!eligible.length,0);
}
let barricade=null,patrol=null,trail=[],precipitation=null,conditions='Clear';
const ambientCity=scene.children.find(o=>o.isHemisphereLight);
$('climate').onchange=()=>purchase(0,()=>career.weather=$('climate').value);
$('timeSkip').onclick=()=>purchase(0,()=>career.clock=(career.clock+6)%24);
function cityWeather(dt){
  career.clock=(career.clock+dt/60)%24;
  const actor=mode==='car'?car:P;
  const monsoon=renderer&&!shared&&career.weather==='Auto'&&nearTrail(actor.x,actor.z);
  const {weather,daylight}=forecast(shared||monsoon?{...career,weather:shared?shared.weather:'Rain'}:career);
  conditions=weather;
  const rain=weather==='Rain', fog=weather==='Fog';
  const level=(.23+.77*daylight)*(rain?.68:fog?.83:1);
  moon.intensity=.77*level;
  lampLevel(level);
  lakeU.daylight.value = daylight;
  ambientCity.intensity=.82*level;
  roadMat.color.setScalar(.22+.78*level);
  scene.fog.color.setHex(fog?0xb4bdc8:rain?0x9baec2:0xe7dcc8).multiplyScalar(level);
  if(qualityConfig)scene.fog.far=fog?Math.min(135,qualityConfig.far):rain?qualityConfig.far*.72:qualityConfig.far;
  if(renderer){
    const mist=quality==='lite'&&nearTrail(actor.x,actor.z);
    scene.fog.near=mist?10:62;
    if(mist)scene.fog.far=fog?47:rain?76:105;
  }
  if(rain&&!precipitation&&renderer){
    const vertices=[];
    for(let i=0;i<750;i++){
      const x=Math.random()*32-16,y=Math.random()*19,z=Math.random()*32-16;
      vertices.push(x,y,z,x+.06,y-.55,z);
    }
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
    precipitation=new THREE.LineSegments(geometry,new THREE.LineBasicMaterial({color:0xc9e3ff,transparent:true,opacity:.49,depthWrite:false}));
    scene.add(precipitation);
  }
  if(precipitation){
    precipitation.visible=rain&&!insideMall;
    precipitation.position.copy(camera.position);
    precipitation.position.y-=9;
    if(precipitation.visible){
      const v=precipitation.geometry.attributes.position;
      for(let i=1;i<v.array.length;i+=6){
        v.array[i]=(v.array[i]+19-dt*15)%19;
        v.array[i+3]=v.array[i]-.55;
      }
      v.needsUpdate=true;
    }
  }
}
let checkpointDelay=0;
function setCheckpoint(point){
  if(!point){if(barricade)barricade.visible=false;return}
  if(!barricade){
    barricade=new THREE.Group();
    scene.add(barricade);
    for(const side of [-1,1]){
      const post=new THREE.Mesh(new THREE.BoxGeometry(.13,1.1,.45),new THREE.MeshLambertMaterial({color:0x1c2936}));
      post.position.set(side*1.42,.55,0);
      barricade.add(post);
    }
    for(let i=-4;i<=4;i++){
      const stripe=new THREE.Mesh(new THREE.BoxGeometry(.38,.42,.18),new THREE.MeshBasicMaterial({color:i%2?0xff4729:0xfff4dd}));
      stripe.position.set(.38*i,.72,0);
      barricade.add(stripe);
    }
    const sign=plaque('POLICE  •  STOP',2.9,.59,'#142f5c');
    sign.position.y=1.27;
    barricade.add(sign);
  }
  barricade.visible=true;
  barricade.position.set(point[0],point[1],point[2]);
  barricade.rotation.y=point[3];
}
function checkpoints(x,z,h,speed,y,dt){
  checkpointDelay=Math.max(0,checkpointDelay-dt);
  if(career.wanted<2||y>.8){setCheckpoint(null);return}
  if(barricade?.visible){
    const p=barricade.position;
    if(checkpointDelay===0||Math.hypot(x-p.x,z-p.z)>130)setCheckpoint(null);
    return;
  }
  if(checkpointDelay||speed<5)return;
  checkpointDelay=1;
  const d=45+speed*1.6, a=x+Math.sin(h)*d,b=z+Math.cos(h)*d;
  const r=nearestRoad(a,b,10,true);
  if(!r||r.width<9||squares.some(q=>Math.hypot(q.x-r.x,q.z-r.z)<q.radius+7))return;
  const k=r.hx*Math.sin(h)+r.hz*Math.cos(h);
  if(Math.abs(k)<.75)return;
  const offset=clamp((a-r.x)*r.hz-(b-r.z)*r.hx,-r.width/2+2,r.width/2-2);
  const side=Math.sign(offset||1)*Math.max(2.25,Math.abs(offset));
  const bx=r.x+side*r.hz,bz=r.z-side*r.hx;
  const out={};
  collideBoxes(bx,bz,1.1,out);
  if(out.hit||inWater(bx,bz))return;
  setCheckpoint([bx,0,bz,Math.atan2(r.hx,r.hz)+(k>0?PI:0)]);
  checkpointDelay=career.wanted===3?10:15;
  toast('Roadblock ahead · steer around');
}
function hitsCheckpoint(x,z,level,radius){
  if(!barricade?.visible||level>.8)return false;
  const dx=x-barricade.position.x,dz=z-barricade.position.z,h=barricade.rotation.y;
  return Math.abs(dx*Math.cos(h)-dz*Math.sin(h))<1.71+radius &&
    Math.abs(dx*Math.sin(h)+dz*Math.cos(h))<.25+radius;
}
function policeStep(x,z,dt){
  if(!career.wanted||insideMall){
    if(patrol)patrol.visible=false;
    setCheckpoint(null);
    suspect=checkpointDelay=0;
    trail.length=0;
    return;
  }
  if(!patrol){
    patrol=makeCar(2,1);
    patrol.visible=false;
    scene.add(patrol);
    for(const sign of [-1,1]){
      const lamp=new THREE.Mesh(new THREE.BoxGeometry(.52,.17,.27),new THREE.MeshBasicMaterial({color:sign<0?0xff103f:0x308aff}));
      lamp.position.set(sign*.28,1.85,0);
      lamp.name=sign<0?'redBar':'blueBar';
      patrol.add(lamp);
    }
    const badge=makeLabel('POLICE','#c8e9ff');
    badge.position.y=2.6;badge.scale.set(3,.65,1);patrol.add(badge);
  }
  if(suspect&&!others.has(suspect)){
    suspect=0;
    trail.length=0;
    patrol.visible=false;
  }
  const target=others.get(suspect);
  if(target){x=target.tx;z=target.tz}
  const pos=patrol.position, y=target?target.ty:mode==='car'?car.level:P.level;
  const h=target?target.th:mode==='car'?car.h:yaw+PI;
  const speed=target?target.v:mode==='car'?car.v:0;
  patrol.getObjectByName('redBar').visible=career.seconds% .4<.2;
  patrol.getObjectByName('blueBar').visible=!patrol.getObjectByName('redBar').visible;
  if(shared){
    patrol.visible=!!shared.car;
    if(shared.car){pos.set(...shared.car.slice(0,3));patrol.rotation.y=shared.car[3]}
    setCheckpoint(shared.block);
    return;
  }
  checkpoints(x,z,h,speed,y,dt);
  if(!patrol.visible){
    const r=nearestRoad(x-35*Math.sin(h),z-35*Math.cos(h),30,true);
    pos.set(r?.x??x-35*Math.sin(h),0,r?.z??z-35*Math.cos(h));
    patrol.visible=true;
  }
  const last=trail.at(-1);
  if(!last||Math.hypot(x-last.x,z-last.z)>2)trail.push({x,z,y});
  // Cut down the trail on open stretches, never across a median or wall.
  if(trail.length>100)trail.shift();
  if(career.wanted>1 && trail.length>2 && y<.8 && pos.y<.8){
    const n=Math.min(trail.length-1,career.wanted*2);
    const aim=trail[n],out={};
    let clear=true;
    for(let i=1;i<=8;i++){
      const X=pos.x+(aim.x-pos.x)*i/8,Z=pos.z+(aim.z-pos.z)*i/8;
      collideBoxes(X,Z,1,out);
      if(out.hit||!paved(X,Z)){clear=false;break}
    }
    if(clear)trail.splice(0,n);
  }
  const aim=trail[0],dx=aim.x-pos.x,dz=aim.z-pos.z,d=Math.hypot(dx,dz);
  const step=Math.min(d,(7+career.wanted*2)*dt);
  if(d>.01){
    patrol.rotation.y=Math.atan2(dx,dz);
    pos.x+=dx*step/d;pos.z+=dz*step/d;pos.y+=(aim.y-pos.y)*step/d;
  }
  if(d<=step+.1)trail.shift();
  const message=pursuit(career,dt,Math.hypot(pos.x-x,pos.z-z,pos.y-y));
  if(message){patrol.visible=false;setCheckpoint(null);toast(message);storeGame();}
}
function statusCity(){
  const t=Math.floor(career.clock*60);
  const time=[Math.floor(t/60),t%60].map(n=>String(n).padStart(2,'0')).join(':');
  const wanted=career.wanted?' · '+'★'.repeat(career.wanted)+' '+Math.ceil(career.search)+'s':'';
  const line=(leader?'Crew '+crewIds.length+' · ':'')+rupees(career.cash)+' · '+time+' · '+conditions+wanted;
  if($('balance').textContent!==line)$('balance').textContent=line;
}
function finishChapter(ending){
  const c=chapters[career.stage];
  if(ending)career.ending=ending;
  const reward=complete(career);
  markStage();storeGame();publishWorld();
  toast(c[0]+' · +'+rupees(reward));
  if(career.stage<TOTAL)openCity('story');
}
panel.oncancel=e=>{
  if(!$('trial').hidden) e.preventDefault();
  else if(panel.dataset.view==='shop') {e.preventDefault();cityView('pause');shopButton.focus();}
};
function playTrial(){
  clearInputs();
  if(document.pointerLockElement)document.exitPointerLock();
  delete panel.dataset.view;
  storyView.hidden=shopView.hidden=true;
  $('cityMenu').hidden=true;
  $('trial').hidden=false;
  showTrial($('trial'),career.stage,ending=>{
    panel.close();
    $('trial').hidden=true;
    $('cityMenu').hidden=false;
    finishChapter(ending);
  });
  panel.showModal();
  panel.scrollTop=0;
}
function advanceStory(dt,x,z){
  cityWeather(dt);
  policeStep(x,z,dt);
  career.seconds+=dt;
  if(career.seconds-lastSave>=10)storeGame();
  const p=pickups[career.stage],c=chapters[career.stage];
  if(!p||insideMall||ride||following())return;
  const result=teamObjective(dt,p,x,z);
  if(result==='retry'){
    toast('Time up · Return to Mira');
    markStage();storeGame();publishWorld();
  } else if(result==='next'){
    if(trials[career.stage])playTrial();
    else finishChapter();
  } else if(career.race || c[4]==='hold'){
    $('task').textContent=c[1]+' · '+Math.ceil(career.race?150-career.race:5-career.hold)+'s';
  }
}
function refreshPanel(){
  const c=chapters[career.stage];
  $('brief').textContent=c?c[0]:'शून्य शहर';
  $('plot').textContent=c?c[6]+' '+c[1]+'. Reward '+rupees(c[5]):endingText();
  $('wallet').textContent=rupees(career.cash)+'  ·  '+career.owned.length+' rides · '+venues.filter(v=>v.cost&&owns(v)).length+' homes';
  $('buy').textContent='Equip';
  const home=venues[+$('property').value];
  $('home').textContent=owns(home)?'Return · repair & fuel':'Buy · '+rupees(home.cost);
  $('visitDealer').disabled=!$('branch').value;
  $('climate').value=career.weather;
}
// Keep a single modal so gameplay stays paused while switching views.
const pauseMenu=$('cityMenu');
const storyView=document.createElement('section');
storyView.innerHTML='<div class="eyebrow">JH 01 / STORY</div><h2 id="storyTitle"></h2><p id="storyBrief"></p><button id="continueStory">Continue</button>';
const shopView=document.createElement('section');
shopView.id='shopView';
shopView.innerHTML='<button id="shopBack">← Back</button><h2>Shop &amp; Garage</h2>';
const shopControls=$('repair').closest('details');
shopView.append(...shopControls.querySelectorAll('.actions'));
shopControls.remove();
const shopButton=document.createElement('button');
shopButton.id='openShop';
shopButton.textContent='Shop & Garage';
const pauseActions=$('backCity').parentElement;
pauseActions.classList.add('pauseActions');
pauseActions.append(shopButton);
panel.append(storyView,shopView);
storyView.hidden=shopView.hidden=true;

function cityView(view) {
  panel.dataset.view=view;
  storyView.hidden=view!=='story';
  pauseMenu.hidden=view!=='pause';
  shopView.hidden=view!=='shop';
  $('receipt').textContent='';
  if(view==='shop') shopView.querySelector('h2').after($('wallet'),$('receipt'));
  else pauseActions.before($('wallet'),$('receipt'));
  refreshPanel();
  if(view==='story') {
    $('storyTitle').textContent=$('brief').textContent;
    $('storyBrief').textContent=$('plot').textContent;
  }
  if(!panel.open) panel.showModal();
  $(view==='story'?'continueStory':view==='shop'?'shopBack':'backCity').focus();
  panel.scrollTop=0;
}
shopButton.onclick=()=>cityView('shop');
$('shopBack').onclick=()=>{cityView('pause');shopButton.focus()};
$('continueStory').onclick=()=>panel.close();
function openCity(view='pause'){
  if(!started||panel.open)return;
  clearInputs();
  if(document.pointerLockElement)document.exitPointerLock();
  cityView(view);
}
const owns=v=>career.homes?.includes(v.id)||(v.id===0&&career.home);
for(const v of venues)$(v.models?'branch':'property').add(new Option(v.name,v.id));
function inventory(){
  const models=venues[$('branch').value]?.models;
  $('dealer').replaceChildren();
  for(const o of $('garage').options)if(!models||models.includes(+o.value))
    $('dealer').add(new Option(o.text.split(' · ')[0],o.value));
}
inventory();
$('property').onchange=refreshPanel;
$('branch').onchange=()=>{inventory();refreshPanel()};
const venueMeshes=new Map();
function visitVenue(v){
  if(!v)return;
  if(ride||career.wanted||chapters[career.stage]?.[4]==='race'){
    const msg='Finish the ride, chase or race first';
    return panel.open?receipt(msg):toast(msg);
  }
  if(panel.open)panel.close();
  if(v.models){$('branch').value=v.id;inventory()}
  else $('property').value=v.id;
  teleport(v.x,v.z);
  if(mode==='foot'){
    P.x=v.cx+Math.sin(v.h)*12;P.z=v.cz+Math.cos(v.h)*12;
    yaw=v.h;pitch=.08;lookIdle=2;
  }
  toast(v.name+' · Game → Shop & garage');
}
$('visitDealer').onclick=()=>visitVenue(venues[$('branch').value]);
$('dealer').onchange=refreshPanel;
function receipt(msg){$('receipt').textContent=msg;}
function purchase(cost,apply){
  if(cost&&!spend(career,cost))return receipt('Insufficient funds');
  apply();
  refreshPanel();
  receipt(storeGame()?(cloudAccount?'Balance · ':'Saved · ')+rupees(career.cash):'Save unavailable');
}
$('buy').onclick=()=>{
  if(mode==='car'||ride||insideMall)return receipt('Stand outside on foot to equip a ride.');
  const id=+$('dealer').value,owned=career.owned.includes(id);
  purchase(0,()=>{
    if(!owned)career.owned.push(id);
    scene.remove(car.mesh);car.present=false;
    selectVehicle(id,myColor);
    $('garage').value=String(id);
    if(!owned){resetEngine();car.fuel=100;car.empty=false;}
    callCar();net.hello();
  });
};
$('home').onclick=()=>{
  const home=venues[+$('property').value];
  if(!owns(home))return purchase(home.cost,()=>{
    (career.homes??=[]).push(home.id);
    if(home.id===0)career.home=true;
  });
  if(ride||career.wanted||chapters[career.stage]?.[4]==='race')return receipt('Finish the chase or race first.');
  purchase(0,()=>{visitVenue(home);resetEngine();car.fuel=100;car.empty=false;});
};
$('repair').onclick=()=>car.damage?purchase(500,resetEngine):receipt('Engine healthy');
$('fuelUp').onclick=()=>car.fuel<100?purchase(250,()=>{car.fuel=100;car.empty=false;}):receipt('Tank full');
$('pauseCity').onclick=()=>openCity();
$('backCity').onclick=()=>panel.close();
panel.onclose=clearInputs;
$('saveCity').onclick=async()=>{
  const ok=storeGame() && (!cloudAccount || await cloudAccount.flush());
  receipt(ok?'Game saved':'Save failed · Check sync status');
};
$('exitCity').onclick=async()=>{
  const ok=storeGame() && (!cloudAccount || await cloudAccount.flush());
  if(!ok&&!confirm('Unable to save. Exit without saving?'))return;
  if(cloudAccount) await cloudAccount.logout();
  location.reload();
};
$('resumeCity').onclick=continueGame;
loadSlot();

const startChowks = new Map();
let previousStart;
function setupStartChowks(m) {
  const location = $('start').querySelector('.location');
  if (m.demo) {
    location.textContent = 'Demo streets';
    return;
  }
  location.remove();
  const label = document.createElement('label');
  label.textContent = 'New story · Starting location';
  label.style.cssText = 'display:grid;gap:5px;margin-top:12px;text-align:left';
  const select = document.createElement('select');
  select.id = 'startChowk';
  select.style.cssText = 'width:100%;min-width:0;font-size:16px;padding:9px';
  const pins = chowkSeeds(m).filter(q=>!/^Plaza Chowk Road$/i.test(q.name));
  for (const [name,x,z] of m.labels)
    if (/^(piska|booty) more$/i.test(name) || name === 'बूटी मोड़')
      pins.push({name: name === 'बूटी मोड़' ? 'Booty More' : name,x,z});
  for (const pin of pins.sort((a,b)=>a.name.localeCompare(b.name))) {
    const key = pin.x+','+pin.z;
    const q = squares.find(s=>s.x===pin.x && s.z===pin.z) || {...pin,arms:[],radius:13};
    startChowks.set(key,q);
  }
  select.add(new Option('Random · '+startChowks.size+' locations','random'));
  for (const [key,q] of startChowks) {
    let name = q.name.toLowerCase().replace(/chock/g,'chowk').replace(/\b[a-z]/g,c=>c.toUpperCase());
    if (/^(Harmu|Chandni) Chowk$/.test(name)) name += q.z < -3000 ? ' · North' : ' · South';
    select.add(new Option(name,key));
  }
  label.append(select);
  $('play').before(label);
}

function newStoryStart() {
  if (!startChowks.size) return {...spawn,yaw:PI};
  let key = $('startChowk').value;
  if (!startChowks.has(key)) {
    try { previousStart = localStorage.getItem('rw_last_chowk') || previousStart; } catch {}
    const pool = [...startChowks.keys()].filter(k=>startChowks.size===1 || k!==previousStart);
    key = pool[Math.floor(Math.random()*pool.length)];
  }
  previousStart = key;
  try { localStorage.setItem('rw_last_chowk',key); } catch {}
  const q = startChowks.get(key);
  if (/^Kutchery Chowk$/i.test(q.name)) return {...spawn,yaw:PI+1.12};
  // Prefer a walkable shoulder on an approach, facing the junction.
  const facing = (x,z)=>({x,z,yaw:Math.atan2(x-q.x,z-q.z)});
  let fallback;
  for (const arm of [...q.arms, q.anchor || q]) {
    const r = nearestRoad(arm.x,arm.z,90,true);
    if (!r) continue;
    for (const step of [0,6,-6,16,-16,24,-24]) {
      const road = nearestRoad(r.x+step*r.hx,r.z+step*r.hz,4,true);
      if (!road || Math.hypot(road.x-q.x,road.z-q.z)<q.radius+3) continue;
      for (const side of [1,-1]) {
        const offset = side*(road.width/2+1);
        const x = road.x+road.hz*offset, z = road.z-road.hx*offset;
        if (walkClear({x,z}) && !collideMedian(x,z,.4,{},0).hit) return facing(x,z);
        const lane = side*Math.min(2,road.width/4);
        const a = road.x+road.hz*lane, b = road.z-road.hx*lane;
        if (!fallback && !inWater(a,b) && !collideMedian(a,b,.4,{},0).hit) fallback=facing(a,b);
      }
    }
  }
  const point = q.anchor || q;
  return fallback || facing(point.x,point.z);
}

function begin(snapshot=null) {
  career=snapshot?.state||freshCareer(car.mesh.userData.model);
  lastSave=career.seconds;
  leaveMall();
  life.reset();
  resetEngine();
  car.fuel = 100;
  car.empty = false;
  car.lastDial = null;
  clearInputs();
  document.body.classList.remove('garage-open');
  previousDriving = null;
  resetMotion(car); car.v=0;
  P.mesh.rotation.z = 0;
  P.mesh.rotation.y = 0;
  car.braking = false;
  car.stop = null;
  camera.clearViewOffset();
  camera.fov = 60;
  camera.updateProjectionMatrix();
  cameraDistance = 4.65;

  if (lightsOn) lights();
  if (radioTimer !== null) radio();
  for (const other of others.values()) other.group.visible = true;
  cockpit = portrait = false;
  jumpY = jumpV = 0;
  ride = null;
  car.mesh.userData.door.rotation.y = 0;
  started = true;
  finished = career.stage===TOTAL;
  elapsed = 0;
  try {
    localStorage.setItem('rw_name', nameEl.value);
  } catch (_) {}
  $('garage').blur();
  const start = snapshot ? {...spawn, yaw: PI} : newStoryStart();
  P.x = start.x;
  P.z = start.z;
  P.level = car.level = 0;
  yaw = start.yaw;
  pitch = 0.035;
  camDist = 4.65;
  P.mesh.rotation.y = yaw - PI;
  arrival = null;
  mode = 'foot';
  car.present = false;
  scene.remove(car.mesh);
  P.mesh.visible = true;
  if(snapshot)restore(snapshot);
  else {
    P.mesh.position.set(P.x,0,P.z);
    updateChunks(P.x,P.z,18);
  }
  scatterPickups();
  $('start').hidden = true;
  $('win').hidden = true;
  if(!window.ranchiAssets && !net.ws) net.connect();
  net.hello();
  storeGame();
  if(snapshot) toast('Progress restored');
}
// Choose a starter before creating the career or overwriting a previous save.
const picker=document.createElement('dialog');
picker.id='ridePicker';
picker.setAttribute('aria-label','Choose your ride');
picker.innerHTML=`
  <header><button id="rideBack">← Back</button><span>JH 01 / NEW STORY</span></header>
  <div class="rideTitle"><h2 id="rideTitle"></h2><p id="ridePlot"></p></div>
  <footer>
    <button id="rideContinue">Continue →</button>
    <label>Select Car<select id="rideModel"></select></label>
  </footer>`;
document.body.append(picker);
const rideModel=$('rideModel');
for(const o of $('garage').options) rideModel.add(new Option(o.text,o.value));
rideModel.onchange=()=>{
  $('garage').value=rideModel.value;
  $('garage').dispatchEvent(new Event('change'));
  mapBackdropSize='';
};
function leavePicker() {
  picker.close();
  mapBackdropSize='';
  $('start').hidden=false;
  $('play').focus();
}
$('rideBack').onclick=leavePicker;
picker.oncancel=e=>{e.preventDefault();leavePicker()};
$('play').addEventListener('click',()=>{
  rideModel.value=$('garage').value;
  $('rideTitle').textContent=chapters[0][0];
  $('ridePlot').textContent=chapters[0][6];
  $('start').hidden=true;
  mapBackdropSize='';
  picker.showModal();
});
$('rideContinue').onclick=()=>{
  if(saved && !confirm('Replace this profile’s current save with a new story?'))return;
  picker.close();
  begin();
};
$('again').addEventListener('click', ()=>$('win').hidden=true);

/* ================= car ================= */
function nearCar() {
  return car.present && mode === 'foot' && Math.hypot(P.x - car.x, P.z - car.z) < 8;
}
function callCar() {
  if (insideMall) return toast('Exit the building first');
  if (ride || mode === 'car') return;
  if (hillLevel(P.x, P.z) > 0.1) return toast('Gaadi ke liye neeche road par aao');
  if (ride) return;
  if (mode === 'car') {
    toast('Tu pehle se gaadi mein hai');
    return;
  }
  var fx = -Math.sin(yaw),
    fz = -Math.cos(yaw),
    tx = P.x + fx * 5,
    tz = P.z + fz * 5,
    r = nearestRoad(tx, tz, 30);
  // Pick a nearby paved berth even when the camera points into a traffic island.
  let score = Infinity,
    berth = null;
  for (let seg of nearby(P.x, P.z)) {
    let dx = seg.x2 - seg.x1,
      dz = seg.z2 - seg.z1,
      len = Math.hypot(dx, dz);
    if (!len) continue;
    let hx = dx / len,
      hz = dz / len;
    for (let offset of [0, -4, 4]) {
      let along = clamp((tx - seg.x1) * hx + (tz - seg.z1) * hz + offset, 0, len);
      let x = seg.x1 + along * hx,
        z = seg.z1 + along * hz,
        lane = seg.width >= 8 ? Math.min(2.35, seg.width / 4) : 0;
      let d = Math.hypot(x + hz * lane - P.x, z - hx * lane - P.z);
      if (d < 2.5 || d > 7.65) continue;
      if (life.cars.some((c) => Math.hypot(c.x - x - hz * lane, c.z - z + hx * lane) < 5.4)) continue;
      if (MAP.hasJunction) {
        let center = places.find((p) => /Albert Ekka/i.test(p.name));
        if (center && Math.hypot(x - center.x, z - center.z) < 13) continue;
      }
      let cost = Math.hypot(x - tx, z - tz) + Math.abs(d - 5) * 0.75;
      if (cost < score) {
        score = cost;
        berth = { x, z, hx, hz, width: seg.width };
      }
    }
  }
  r = berth || r;
  if (berth || (r && Math.hypot(r.x - P.x, r.z - P.z) < 6)) {
    let lane = r.width >= 8 ? Math.min(2.35, r.width / 4) : 0;
    car.x = r.x + r.hz * lane;
    car.z = r.z - r.hx * lane;
    car.h = Math.atan2(r.hx, r.hz);
  } else {
    car.x = tx;
    car.z = tz;
    car.h = Math.atan2(fx, fz);
  }
  if (car.damage>=100) resetEngine();
  car.level = 0;
  car.v = 0;
  resetMotion(car);
  if (!car.present) {
    scene.add(car.mesh);
    car.present = true;
  }
  car.mesh.position.set(car.x, 0, car.z);
  car.mesh.rotation.y = car.h;
  if (portrait) focusFace();
  arrival = null;
  yaw = Math.atan2(P.x - car.x, P.z - car.z);
  pitch = 0.16;
  lookIdle = 0;
  toast($('garage').selectedOptions[0].text.split(' · ')[0] + (compact ? ' · Tap Baith' : ' · F to enter'));
}
function blockVehicle(x, z, X, Z, h, mesh) {
  const c = Math.cos(h),
    s = Math.sin(h),
    W = (mesh.userData.W || 0.4) + 0.46,
    L = (mesh.userData.L || 0.9) + 0.46;
  let u = (x - X) * c - (z - Z) * s,
    v = (x - X) * s + (z - Z) * c;
  if (Math.abs(u) >= W || Math.abs(v) >= L) return [x, z];
  if (W - Math.abs(u) < L - Math.abs(v)) u = u < 0 ? -W : W;
  else v = v < 0 ? -L : L;
  return [X + c * u + s * v, Z - s * u + c * v];
}
let shock=0,tracks;
function impact(speed) {
  // Closing speed along the impact normal, in metres per second.
  if (!(speed > 15/3.6) || car.cooldown > 0 || car.damage >= 100) return;
  shock=Math.min(.155,.011*(speed-15/3.6));
  vehicleAudio.crash(speed,camera.position.distanceTo(car.mesh.position));
  const excess=Math.round(speed*3600)/1000-40;
  car.cooldown=excess>0?1.6:.25;
  if(excess<=0)return;
  const loss=Math.min(5,Math.ceil(excess/20));
  car.damage=Math.min(100,(car.damage||0)+loss);
  toast(car.damage >= 100 ? 'Engine failed · Exit and switch cars' : 'Engine health '+(100-car.damage)+'%');
}
function clearPush(t,x,z) {
  const out = {};
  for (const a of [-1.32,0,1.32]) {
    const X=x+a*Math.sin(t.h), Z=z+a*Math.cos(t.h);
    if (t.y > .85) {
      if (!deck(X,Z,t.y)) return false;
      collideMedian(X,Z,.93,out,t.y);
    } else {
      if (inWater(X,Z)) return false;
      collideBoxes(X,Z,.93,out,t.y);
    }
    if(out.hit) return false;
    for(const o of life.cars) {
      if(o===t || Math.abs(t.y-o.y)>1.8) continue;
      const dx=Math.sin(o.h), dz=Math.cos(o.h);
      const k=clamp((X-o.x)*dx+(Z-o.z)*dz,-1.32,1.32);
      if(Math.hypot(X-o.x-k*dx,Z-o.z-k*dz)<1.84) return false;
    }
    if(life.walkers.some(o=>Math.hypot(X-o.x,Z-o.z)<1.34)) return false;
  }
  return true;
}
function shoveTraffic(t,dt,speed) {
  const length=Math.hypot(t.x-car.x,t.z-car.z)||1;
  const dx=(t.x-car.x)/length,dz=(t.z-car.z)/length;
  const lateral=(t.x-car.x)*Math.cos(car.h)-(t.z-car.z)*Math.sin(car.h);
  const side=t.slideSide || (lateral<0?-1:1);
  if(t.remote)return;
  t.pushTime=.85;
  t.v=0;
  const own=handling[car.mesh.userData.model][0],other=(handling[t.model]||handling[1])[0];
  t.pushSpeed=Math.min(9,1.15+speed*1.16*own/(own+other));
  t.pushX=dx; t.pushZ=dz; t.slideSide=side;
  movePushed(t,dt);
}
function movePushed(t,dt) {
  const step=Math.min(.32,t.pushSpeed*dt);
  const dx=t.pushX,dz=t.pushZ;
  for(const angle of [0,.72*t.slideSide,-.72*t.slideSide,1.45*t.slideSide,-1.45*t.slideSide]) {
    const x=t.x+step*(dx*Math.cos(angle)+dz*Math.sin(angle));
    const z=t.z+step*(dz*Math.cos(angle)-dx*Math.sin(angle));
    if(!clearPush(t,x,z)) continue;
    t.x=x; t.z=z;
    if(angle) t.slideSide=Math.sign(angle);
    break;
  }
  t.pushSpeed*=Math.exp(-3.5*dt);
}
function nearbyTraffic() {
  if(mode!=='foot'||ride||insideMall) return null;
  let best=null, d=nearCar()?Math.min(4.6,Math.hypot(P.x-car.x,P.z-car.z)):4.6;
  for(const t of life.cars) {
    if(t.remote)continue; // Only the leader can take a shared car.
    const r=Math.hypot(t.x-P.x,t.z-P.z);
    if(r<d && t.y<.85 && Math.abs(t.y-P.level)<1.2 && Math.abs(t.v)<3) {best=t;d=r;}
  }
  return best;
}
function resetEngine(){
  car.damage=car.cooldown=0;
  if(engineFx) engineFx.visible=false;
}
let engineFx;
function showDamage() {
  if(!car.present || !(car.damage>=55)) { if(engineFx)engineFx.visible=false;return; }
  if(!engineFx) {
    engineFx=new THREE.Group();
    const geo=new THREE.IcosahedronGeometry(1,0);
    for(let i=0;i<14;i++) {
      const puff=new THREE.Mesh(geo,new THREE.MeshBasicMaterial({transparent:true,depthWrite:false}));
      engineFx.add(puff);
    }
    scene.add(engineFx);
  }
  engineFx.visible=true;
  const l=car.mesh.userData.L*.72;
  engineFx.position.set(car.x+l*Math.sin(car.h),car.level+.86,car.z+l*Math.cos(car.h));
  const time=performance.now()/1000;
  engineFx.children.forEach((p,i)=>{
    const fire=i<7, u=(time*(fire?2.5:.72)+i*.37)%1;
    p.visible=!fire || car.damage>=100;
    p.position.set(.24*Math.sin(i*5+time),u*(fire?1.1:2.4),.21*Math.cos(i+time));
    p.material.color.setHex(fire?(i%2?0xff5214:0xffc332):0x44484b);
    p.material.opacity=(1-u)*(fire ? .98 : .61);
    const r=fire ? .23*(1-u):.12+.42*u;
    p.scale.set(r,fire?r*2.6:r,r);
  });
}
function actEnterExit() {
  if (insideMall) return;
  if (ride || jumpY > 0) return;
  if (portrait) focusFace();
  cockpit = false;
  const target=nearbyTraffic();
  if (!target && mode === 'foot' && !nearCar()) return callCar();
  let enter = mode === 'foot';
  if (!enter && Math.hypot(car.v,car.side||0) > 1.6) return toast('Brake to stop before getting out');
  resetMotion(car); car.v=0;
  P.mesh.rotation.z = 0;
  jumpV = 0;
  if (!enter && car.level > 0.85) return toast('Exit at the end of the bridge');
  if (!enter) P.mesh.userData.body.position.y = 0.053;
  if (target) {
    const free=[1,-1].some(side=>{
      const x=target.x+side*Math.cos(target.h)*1.64,z=target.z-side*Math.sin(target.h)*1.64;
      collideBoxes(x,z,.4,tmp);
      return !tmp.hit && !inWater(x,z);
    });
    if(!free) return toast('Door blocked');
    reportCrime();
    selectVehicle(target.model ?? [1,0,8,9,7,3][target.id%6],target.paintIndex ?? [2,0,7,4,1,5][target.id%6]);
    life.cars.splice(life.cars.indexOf(target),1);
    Object.assign(car,{x:target.x,z:target.z,h:target.h,level:target.y,present:true,fuel:100,empty:false,stop:null});
    resetEngine();
    scene.add(car.mesh);
    car.mesh.position.set(car.x,car.level,car.z);
    car.mesh.rotation.y=car.h;
    car.mesh.visible=true;
  }
  let side = enter && (P.x - car.x) * Math.cos(car.h) - (P.z - car.z) * Math.sin(car.h) < 0 ? -1 : 1;
  let x = car.x + side * Math.cos(car.h) * 1.64,
    z = car.z - side * Math.sin(car.h) * 1.64;
  collideBoxes(x, z, 0.4, tmp);
  if (tmp.hit || inWater(x, z)) {
    side = -side;
    x = car.x + side * Math.cos(car.h) * 1.64;
    z = car.z - side * Math.sin(car.h) * 1.64;
    collideBoxes(x, z, 0.4, tmp);
  }
  if (tmp.hit || inWater(x, z)) return toast('Door blocked · C to call again');
  if (car.mesh.userData.doors) car.mesh.userData.door = car.mesh.userData.doors[side];
  ride = { enter, side, t: 0, x, z, doorX: x, doorZ: z, distance: enter ? Math.hypot(P.x - x, P.z - z) : 0 };
  P.mesh.visible = true;
}
const beams = new THREE.SpotLight(0xfff4d9, 0, 44, 0.44, 0.53, 1);
beams.position.set(0, 0.79, car.mesh.userData.L + 0.16);
beams.target.position.set(0, -0.44, 16);
car.mesh.add(beams, beams.target);
let lightsOn = false,
  radioTimer = null;
function lights() {
  lightsOn = !lightsOn;
  beams.intensity = lightsOn ? 4 : 0;
  car.mesh.userData.headlamp.color.setHex(lightsOn ? 0xfffffc : 0x83949c);
  $('lights').setAttribute('aria-pressed', String(lightsOn));
}
const tone = vehicleAudio.tone;
function radio() {
  if (radioTimer !== null) {
    clearInterval(radioTimer);
    radioTimer = null;
  } else {
    void vehicleAudio.unlock();
    let beat = 0;
    function groove() {
      let i = beat++ % 32,
        bass = [110, 87.31, 130.81, 98][i >> 3];
      if (i % 4 === 0) {
        tone(58, 0.22, 0.135);
        tone(bass, 0.65, 0.09, 'triangle');
      }
      if (i % 4 === 2) tone(820, 0.052, 0.024, 'triangle');
      let note = [12, 0, 19, 24, 0, 16, 19, 0, 12, 19, 0, 16, 24, 0, 19, 16][i % 16];
      if (note) tone(bass * 2 ** (note / 12), 0.46, 0.051);
    }
    groove();
    radioTimer = setInterval(groove, 165);
  }
  $('radio').setAttribute('aria-pressed', String(radioTimer !== null));
}
$('radio').onclick = radio;
$('lights').onclick = lights;
// Sample long frames along the path to keep narrow medians solid at speed.
function moveVehicle(c,dt){
  const radius=c.mesh.userData.two ? .42 : 1.02;
  const steps=Math.max(1,Math.ceil(Math.hypot(c.v,c.side)*dt/(radius*.9)));
  const t=dt/steps,s=Math.sin(c.h),k=Math.cos(c.h);
  for(let i=0;i<steps;i++){
    let nx=c.x+(s*c.v+k*c.side)*t,nz=c.z+(k*c.v-s*c.side)*t;
    if((!flat&&slope(nx,nz)>.08&&!paved(nx,nz)) ||
        (c.level>.85&&deck(nx,nz,c.level)===0)){
      c.v=c.side=0;
      break;
    }
    if(c.level>1){
      tmp.hit=false;
      collideMedian(nx,nz,radius,tmp,c.level);
    }else collideBoxes(nx,nz,radius,tmp,c.level);
    if(tmp.hit){
      impact(rebound(c,tmp.x-nx,tmp.z-nz));
      nx=tmp.x;nz=tmp.z;
    }
    const water=inWater(nx,nz);
    if(water||hitsCheckpoint(nx,nz,c.level,radius)){
      const hit=rebound(c,c.x-nx,c.z-nz);
      if(!water)impact(hit);
      break;
    }
    const struck=trafficContact(c,nx,nz,life.cars);
    if(struck){
      const closing=rebound(c,c.x-struck.x,c.z-struck.z,struck);
      impact(closing);
      shoveTraffic(struck,dt,closing);
      break;
    }
    c.x=nx;c.z=nz;
    c.level=deck(nx,nz,c.level||0);
  }
}
function updateCar(dt, thr, st, brake) {
  const handbrake=!!(keys.ShiftLeft||keys.ShiftRight||heldDrive.has('drift'));
  car.mesh.userData.tail.color.setHex(brake || handbrake || thr * car.v < 0 ? 0xff5143 : lightsOn ? 0xda1622 : 0x951018);
  car.mesh.userData.reverse.color.setHex(car.v < -0.1 ? 0xffffff : 0x604e4b);
  var c = car,
    prev = car.v;
  c.cooldown=Math.max(0,(c.cooldown||0)-dt);
  tank(c, dt);
  if(c.damage>=100) {thr=0;brake=true;}
  else if(c.damage>40) thr*=1-(c.damage-40)*.009;
  if (!c.fuel) {
    thr = 0;
    if (Math.abs(c.v) < 0.2) toastOnceEmpty(c);
  }
  integrate(c,dt,thr,st,brake,paved(c.x,c.z),handbrake,conditions==='Rain');
  moveVehicle(c,dt);
  if(renderer){
    const sliding=Math.abs(c.side)>1.15 || (handbrake&&Math.abs(c.v)>5);
    if(sliding&&!tracks)tracks=skidPool(scene,quality==='lite'||compact?96:320);
    if(tracks){
      let pavement=0;
      if(sliding){
        const back=c.mesh.userData.L*.65;
        const x=c.x-Math.sin(c.h)*back,z=c.z-Math.cos(c.h)*back;
        if(c.level>.1)pavement=deck(x,z,c.level)+.06;
        else for(const road of nearby(x,z))if(road.y1==null&&distanceTo(road,x,z)<road.width/2)
          pavement=Math.max(pavement,ROADY[road.cls]);
      }
      tracks(c,pavement>0,pavement);
    }
  }
  c.braking=!!brake||handbrake||thr*prev<0;
  c.mesh.position.set(c.x, c.level, c.z);
  c.mesh.rotation.y = c.h;
  roll(c.mesh, c.v * dt, c.steer);
  suspension(c, dt, (c.v - prev) / Math.max(dt, 0.001), lightsOn);

  $('gear').textContent = c.v < -0.1 ? 'R' : c.v > 0.1 ? 'D' : 'P';
  let offset = c.mesh.userData.two ? 0 : 0.37;
  P.mesh.position.set(c.x + offset * Math.cos(c.h), c.level - 0.29, c.z - offset * Math.sin(c.h));
  P.mesh.rotation.y = c.h;
  P.mesh.position.y += c.mesh.userData.chassis.position.y;
  P.mesh.rotation.order = 'YXZ';
  P.mesh.rotation.z = c.mesh.userData.two ? c.lean : 0;
  if (c.mesh.userData.two) {
    let sway = -Math.sin(c.lean) * 0.93;
    P.mesh.position.x += Math.cos(c.h) * sway;
    P.mesh.position.z -= Math.sin(c.h) * sway;
  }
}

/* ================= multiplayer ================= */
const net = connectPlayers({
  crew:crewMessage,
  profile: () =>
    started
      ? {
          name: nameEl.value || 'Player',
          c: myColor,
          model: car.mesh.userData.model,
          actor: current,
          paint: outfit
        }
      : null,
  state: () =>
    mode === 'car'
      ? {
          x: car.x,
          z: car.z,
          h: car.h,
          m: 1,
          v: car.v,
          y: car.level,
          steer: car.steer,
          lights: lightsOn,
          brake: car.braking
        }
      : { x: P.x, z: P.z, h: P.mesh.rotation.y, m: 0, v: 0, y: P.mesh.position.y },
  status: (online, count) => {
    $('net').className = 'pill' + (online ? ' on' : '');
    $('net').textContent = online ? 'Online · ' + count : 'Solo · Offline';
  },
  join(p) {
    const group = new THREE.Group(),
      human = makeHuman(CARCOL[p.c % 8], 0xa6744d),
      cm = makeCar(p.c, p.model);
    const lab = makeLabel(p.name, '#91ffce');
    lab.position.set(0, 2.54, 0);
    lab.scale.set(4.2, 0.79, 1);
    group.add(human, cm, lab);
    cm.visible = false;
    group.position.set(p.x, p.y || 0, p.z);
    scene.add(group);
    return { group, human, car: cm, lab, actor: p.actor || 0, outfit: p.paint || 0 };
  },
  remove(o) {
    scene.remove(o.group);
    releaseVehicle(o.car);
    o.lab.material.map.dispose();
    o.lab.material.dispose();
    o.rig?.wrap.traverse((n) => {
      if (n.isMesh) {
        n.material.dispose();
        n.skeleton?.dispose?.();
      }
    });
  }
});
const others = net.others;
function updateOthers(dt) {
  const k = 1 - Math.exp(-dt * 11);
  const viewer = mode === 'car' ? car : P;
  others.forEach((o) => {
    const g = o.group,
      pos = g.position,
      distance = Math.hypot(viewer.x - o.tx, viewer.z - o.tz);
    const remaining = Math.hypot(pos.x - o.tx, pos.z - o.tz);
    pos.x += (o.tx - pos.x) * k;
    pos.z += (o.tz - pos.z) * k;
    pos.y += (o.ty - pos.y) * k;
    g.rotation.y = lerpAngle(g.rotation.y, o.th, k);
    g.visible = distance < 280 && started && Math.abs(pos.y - (viewer.level || 0)) < 90;
    if (!g.visible || flat) return;
    const data = o.car.userData;
    // On foot use the full skeleton nearby and the light mesh in the distance.
    if(lowMemory && distance<25 && !templates[o.actor] && !o.requestedRig){
      o.requestedRig=true;
      firstActor.then(()=>ensureActor(o.actor));
    }
    const full = distance < (compact ? 25 : 52) && templates[o.actor] && (o.m === 0 || data.two);
    if (full && !o.rig) {
      const host = (o.host = new THREE.Group());
      g.add(host);
      o.rig = createRig(
        copyRig(templates[o.actor]),
        o.actor,
        host,
        new THREE.Plane(new THREE.Vector3(0, 1, 0), 5),
        true, portraitLight
      );
      o.rig.dress(o.outfit);
    }
    if (o.host) o.host.visible = !!full;
    o.human.visible = !full && (o.m === 0 || !!data.two);
    o.car.visible = o.m === 1;
    if (full) {
      o.host.position.y = o.m ? -0.29 : 0;
      o.rig.animate(dt, performance.now() / 1000, o.m ? 0 : Math.min(6.8, remaining * 9), {
        car: { mesh: o.car, level: pos.y, steer: o.steer, lean: 0 },
        mode: o.m ? 'car' : 'foot',
        level: pos.y
      });
    } else if (o.m === 0) swing(o.human, remaining > 0.1 ? 1 : 0, dt, 10);
    if (o.m === 1) {
      roll(o.car, o.v * dt, o.steer);
      data.tail.color.setHex(o.brake ? 0xff5143 : o.lights ? 0xda1622 : 0x951018);
      data.headlamp.color.setHex(o.lights ? 0xfffffc : 0x83949c);
      pack.dress(o.car,distance<65);
    }
  });
}

/* ================= local street simulation ================= */
const trafficBody = { userData: { W: 0.92, L: 2.18 } };
// Collect the nearby exclusion shapes once per tile, including neighbouring
// map cells. The margin covers the diagonal of the padded tile border.
function grassMask(x,z,size,margin,ctx){
  const cx=x+size/2,cz=z+size/2,r=size*.71+margin;
  const overlaps=b=>b.x0<=cx+r&&b.x1>=cx-r&&b.z0<=cz+r&&b.z1>=cz-r;
  const obstacles=[],roads=new Set(),furniture=[];
  const i=Math.floor(cx/CH),j=Math.floor(cz/CH);
  for(let u=i-1;u<=i+1;u++)for(let v=j-1;v<=j+1;v++){
    for(const b of buildingsAt(u,v))if(overlaps(b))obstacles.push(b);
    for(const s of segs.get(ck(u,v))||[]){
      if(distanceTo(s,cx,cz)<=s.width/2+3+r||s.circle||s.island)roads.add(s);
    }
    for(const f of chunks.get(ck(u,v))?.road?.userData.furniture||[])
      if(Math.hypot(f.x-cx,f.z-cz)<r+f.r)furniture.push(f);
  }
  for(const lake of waterPolys)if(overlaps(lake))obstacles.push({...lake,pts:lake.p});
  const exclusion=squares.map(q=>[q.x,q.z,q.radius+6]);
  for(const site of sites){
    if(site.outline?.length>=6){
      const xs=site.outline.filter((_,k)=>k%2===0),zs=site.outline.filter((_,k)=>k%2);
      const b={pts:site.outline,x0:Math.min(...xs),x1:Math.max(...xs),z0:Math.min(...zs),z1:Math.max(...zs)};
      if(overlaps(b))obstacles.push(b);
    }else exclusion.push([site.x,site.z,Math.max(6,(site.front||0)*.55)]);
  }
  // Rasterize in world metres. Adjacent tiles include identical borders so
  // wind-blown tips get clipped even when they cross a tile boundary.
  ctx.lineCap='round';
  for(const s of roads){
    if(s.circle)exclusion.push(s.circle);
    if(s.island)exclusion.push([s.island.x,s.island.z,s.island.radius+6]);
    const fresh=!MAP.demo && [freshWay,deshpranWay,shaniWay].includes(s.way);
    const verge=s.way===18704?0:fresh?.65:s.cls===4&&!s.templeLane?.57:2.57;
    ctx.lineWidth=s.width+2*verge;
    ctx.beginPath();
    ctx.moveTo(s.x1,s.z1);
    ctx.lineTo(s.x2,s.z2);
    ctx.stroke();
  }
  for(const o of obstacles){
    const p=o.pts;
    ctx.beginPath();
    ctx.moveTo(p[0],p[1]);
    for(let k=2;k<p.length;k+=2)ctx.lineTo(p[k],p[k+1]);
    ctx.closePath();
    ctx.fill('evenodd');
  }
  for(const f of furniture)exclusion.push([f.x,f.z,f.r]);
  if(summit)exclusion.push([summit.x,summit.z,110]);
  for(const [a,b,d] of exclusion)if(Math.hypot(cx-a,cz-b)<=r+d){
    ctx.beginPath();
    ctx.arc(a,b,d,0,Math.PI*2);
    ctx.fill();
  }
  ctx.fillRect(salTrail.x-45,salTrail.z-418,90,440);
  for(const v of venues)if(Math.hypot(cx-v.cx,cz-v.cz)<r+7){
    ctx.save();
    ctx.translate(v.cx,v.cz);
    ctx.rotate(-v.h);
    ctx.fillRect(-5.6,-3.9,11.2,7.8);
    ctx.restore();
  }
}
const grass=renderer?createGrass(scene,ground,grassMask,readModel):null;

const walkTiles = new Map();
function walkClear({ x, z }) {
  if(venueContact(x,z,.38))return false;
  if (paved(x, z) || inWater(x, z) || slope(x, z) > 0.1) return false;
  const u = Math.floor(x / 16), v = Math.floor(z / 16), id = ck(u, v);
  let tile = walkTiles.get(id);
  if (!tile) {
    const footprints = [], poles = [];
    const cx = 16 * u + 8, cz = 16 * v + 8;
    const i = Math.floor(cx / CH), j = Math.floor(cz / CH);
    for (let a = i - 1; a <= i + 1; a++)
      for (let b = j - 1; b <= j + 1; b++)
        for (const box of buildingsAt(a, b))
          if (box.x0 < cx + 9 && box.x1 > cx - 9 && box.z0 < cz + 9 && box.z1 > cz - 9)
            footprints.push(box);
    for (const q of squares)
      for (const arm of q.arms)
        if (Math.hypot(arm.x - cx, arm.z - cz) < 13) poles.push(arm);
    for (let a = Math.floor((cx - 13) / 100); a <= Math.floor((cx + 13) / 100); a++)
      for (let b = Math.floor((cz - 13) / 100); b <= Math.floor((cz + 13) / 100); b++)
        for (const board of boardBins.get(ck(a, b)) || []) poles.push({ x: board.px, z: board.pz });
    tile = { footprints, poles };
    if (walkTiles.size >= 256) walkTiles.delete(walkTiles.keys().next().value);
    walkTiles.set(id, tile);
  }
  if (tile.footprints.some((b) => nearFootprint(x, z, 0.38, b)) ||
      tile.poles.some((p) => Math.hypot(x - p.x, z - p.z) < 0.55)) return false;
  for (const s of nearby(x, z)) {
    if (s.cls === 4 || s.round || s.y1 != null) continue;
    const dx = s.x2 - s.x1, dz = s.z2 - s.z1, length = Math.hypot(dx, dz);
    if (length <= 16) continue;
    for (const sign of [-1, 1]) {
      const t = sign === 1 ? 0.29 : 0.75, offset = sign * (s.width / 2 + 2.46) / length;
      if (Math.hypot(x - s.x1 - t * dx + dz * offset, z - s.z1 - t * dz - dx * offset) < 0.55) return false;
    }
  }
  return !sites.some((site) => site.outline && inPoly(site.outline, x, z));
}
function localRoads({ x, z }) {
  const roads = [];
  for (let i = Math.floor((x - 340) / CH); i <= Math.floor((x + 340) / CH); i++)
    for (let j = Math.floor((z - 340) / CH); j <= Math.floor((z + 340) / CH); j++)
      for (const s of segs.get(ck(i, j)) || [])
        if (distanceTo(s, x, z) <= 310) roads.push(s);
  return roads;
}
const trafficRings = [];
function freePavement(p){
  if(!walkClear(p))return false;
  const i=Math.floor(p.x/CH),j=Math.floor(p.z/CH);
  for(let a=i-1;a<=i+1;a++)for(let b=j-1;b<=j+1;b++){
    const objects=chunks.get(ck(a,b))?.road?.userData.furniture;
    if(objects?.some(o=>Math.hypot(p.x-o.x,p.z-o.z)<o.r+.2))return false;
  }
  return true;
}
const life = createStreetLife({ crossingSite, getRoads: localRoads, squares: trafficRings, clear: freePavement, random: mulberry(27) });
const renderLife = flat ? null : createStreetView({ scene, makeCar, releaseVehicle, makeHuman, swing, shadow, pack });
function updateLife(dt, x, z) {
  if(career.stage>=4 && career.stage<TOTAL){
    if(life.cars.length||life.walkers.length)life.reset();
    renderLife?.(life,dt,true);
    return;
  }
  const traffic=following() && performance.now()-lastWorld<1500 && shared?.traffic;
  if (!insideMall && !mirrorTraffic(life,traffic,dt,x,z)) {
    const visitors = [];
    if (mode === 'foot') visitors.push({ x: P.x, z: P.z, y: P.level, walking: true });
    if (car.present) visitors.push({ x: car.x, z: car.z, y: car.level, h: car.h, v: car.v, halfWidth:car.mesh.userData.W, halfLength:car.mesh.userData.L, player:true });
    for (const o of others.values()) if (o.group.visible) {
      const p = o.group.position;
      visitors.push({ x: p.x, z: p.z, y: p.y, h: o.group.rotation.y, v: o.v, walking: !o.m });
    }
    for(const t of life.cars) if(t.pushTime>0 && t.pushSpeed>.1) movePushed(t,dt);
    life.update(dt, { x, z }, visitors, compact || quality === 'lite', conditions==='Clear'?1:conditions==='Rain'?.78:.62);
    if(mode==='car' && life.walkers.some(p=>p.down===4 && p.playerHit)){
      resetMotion(car); car.v=0;
      playHorn();
      reportCrime(2);
      toast('Pedestrian hit · Police alerted');
    }
  }
  renderLife?.(life,dt,!!insideMall,conditions!=='Clear'||moon.intensity<.42,x,z,quality==='lite');
}

/* ================= maps ================= */
var mapC = $('map'),
  mg = mapC.getContext('2d'),
  MR = 230;
function toMap(dx, dz, s) {
  return project(dx, dz, cockpit ? car.h + PI : yaw, s);
}
function drawStreet(px, pz) {
  var g = flat,
    w = cv.width,
    h = cv.height,
    scale = Math.max(w, h) / (mode === 'car' ? 240 : 130);
  g.fillStyle = '#172d30';
  g.fillRect(0, 0, w, h);
  g.save();
  g.translate(w / 2, h / 2);
  g.save();
  g.scale(scale, scale);
  g.rotate(yaw);
  g.translate(-px, -pz);
  function polygon(p) {
    g.beginPath();
    g.moveTo(p[0], p[1]);
    for (var i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]);
    g.closePath();
    g.fill();
  }
  g.fillStyle = '#235789';
  waterPolys.forEach(function (a) {
    if (a.x1 >= px - 180 && a.x0 <= px + 180 && a.z1 >= pz - 180 && a.z0 <= pz + 180) polygon(a.p);
  });
  var ci = Math.floor(px / CH),
    cj = Math.floor(pz / CH);
  g.lineCap = 'round';
  for (var i = ci - 1; i <= ci + 1; i++)
    for (var j = cj - 1; j <= cj + 1; j++) {
      var key = ck(i, j);
      g.fillStyle = '#384255';
      buildingsAt(i, j).forEach(function (b) {
        polygon(b.pts);
      });
      (segs.get(key) || []).forEach(function (r) {
        g.strokeStyle = r.ring ? '#398aa5' : '#626a7d';
        g.lineWidth = r.width;
        g.beginPath();
        g.moveTo(r.x1, r.z1);
        g.lineTo(r.x2, r.z2);
        g.stroke();
      });
    }
  // Draw the same physical median in the low-end canvas fallback.
  g.lineCap = 'butt';
  g.lineWidth = 0.76;
  g.strokeStyle = '#eee8d6';
  g.beginPath();
  for (let i=ci-1;i<=ci+1;i++) for (let j=cj-1;j<=cj+1;j++)
    for (const s of segs.get(ck(i,j)) || []) {
      if (s.width < 8 || distanceTo(s,px,pz)>180) continue;
      for (const {a,b,dx,dz} of roadRuns(s)) {
        const m=s.median || s;
        g.moveTo(m.x1+a*dx,m.z1+a*dz);
        g.lineTo(m.x1+b*dx,m.z1+b*dz);
      }
    }
  g.stroke();
  if (!insideMall) drawStreetLife(g, life);
  g.restore();
  for (let pl of places) {
    if (!pl.run && pl.kind !== 'chowk' && pl.kind!=='fuel') continue;
    let q = toMap((pl.statue || pl).x - px, (pl.statue || pl).z - pz, scale);
    if (Math.hypot(...q) > Math.max(w, h)) continue;
    g.save();
    g.translate(...q);
    g.rotate(yaw + Math.atan2(pl.nx || 0, pl.nz || 1));
    g.fillStyle = pl.kind === 'fuel' ? '#f26b21' : pl.kind === 'mall' ? '#408987' : '#ab6337';
    let a = (pl.width || 3) * scale,
      b = (pl.depth || 3) * scale;
    g.fillRect(-a, -b, 2 * a, 2 * b);
    g.fillStyle = '#ffe2a6';
    g.fillRect(-a * 0.3, b - 2, a * 0.6, 4);
    g.restore();
    g.fillStyle = 'white';
    g.textAlign = 'center';
    g.font = 'bold 13px sans-serif';
    g.fillText(pl.name, q[0], q[1] - 6);
  }
  function dot(x, z, color, r) {
    var q = toMap(x - px, z - pz, scale);
    g.fillStyle = color;
    g.beginPath();
    g.arc(q[0], q[1], r, 0, Math.PI * 2);
    g.fill();
  }
  for (let q of squares)
    for (let a of q.arms) {
      if (Math.hypot(px - a.x, pz - a.z) > 180) continue;
      dot(a.x, a.z, '#151b25', 9);
      dot(a.x, a.z, signalColors[a.state ?? 0], 6);
      let pos = toMap(a.x - px, a.z - pz, scale);
      g.fillStyle = 'white';
      g.fillText('CAM', pos[0], pos[1] - 12);
    }
  others.forEach(function (o) {
    dot(o.group.position.x, o.group.position.z, '#7dffc2', 6);
  });
  pickups.forEach(function (k) {
    if (!k.got) {
      dot(k.x, k.z, '#ff881f', 10);
      dot(k.x, k.z, '#ffedab', 5);
    }
  });
  if (car.present) {
    var q = toMap(car.x - px, car.z - pz, scale);
    g.save();
    g.translate(q[0], q[1]);
    g.rotate(yaw - car.h);
    g.fillStyle = '#ffbc33';
    g.fillRect(-7, -14, 14, 28);
    g.fillStyle = '#162238';
    g.fillRect(-6, 2, 12, 6);
    g.fillStyle = 'white';
    g.fillRect(-6, 11, 12, 3);
    g.restore();
  }
  if (mode === 'foot') {
    g.fillStyle = 'white';
    g.beginPath();
    g.moveTo(0, -12);
    g.lineTo(8, 9);
    g.lineTo(0, 6);
    g.lineTo(-8, 9);
    g.fill();
  }
  g.restore();
}
function drawMini(px, pz) {
  if (flat) drawStreet(px, pz);
  MR = mode === 'car' ? Math.round(160 + Math.abs(car.v) * 4) : 123;
  var W = mapC.width,
    s = W / 2 / MR;
  mg.clearRect(0, 0, W, W);
  mg.save();
  mg.beginPath();
  mg.arc(W / 2, W / 2, W / 2, 0, 7);
  mg.clip();
  mg.fillStyle = '#13292d';
  mg.fillRect(0, 0, W, W);
  mg.translate(W / 2, W / 2);
  if(renderer&&nearTrail(px,pz,MR)){
    mg.beginPath();
    for(let i=-22;i<=418;i+=4)mg.lineTo(...toMap(salTrail.x+bend(i)-px,salTrail.z-i-pz,s));
    mg.strokeStyle='#d09d62';mg.lineWidth=4;mg.stroke();
  }
  waterPolys.forEach(function (w) {
    if (w.x1 < px - MR || w.x0 > px + MR || w.z1 < pz - MR || w.z0 > pz + MR) return;
    mg.fillStyle = '#2d78b8';
    mg.beginPath();
    for (var i = 0; i < w.p.length; i += 2) {
      var q = toMap(w.p[i] - px, w.p[i + 1] - pz, s);
      if (i === 0) mg.moveTo(q[0], q[1]);
      else mg.lineTo(q[0], q[1]);
    }
    mg.fill();
  });
  var ci = Math.floor(px / CH),
    cj = Math.floor(pz / CH);
  for (var pass = 0; pass < 2; pass++) {
    mg.lineCap = 'round';
    for (var i2 = ci - 1; i2 <= ci + 1; i2++)
      for (var j2 = cj - 1; j2 <= cj + 1; j2++) {
        var l = segs.get(ck(i2, j2));
        if (!l) continue;
        l.forEach(function (sg) {
          if ((pass === 1) !== !!sg.ring) return;
          var a = toMap(sg.x1 - px, sg.z1 - pz, s),
            b = toMap(sg.x2 - px, sg.z2 - pz, s);
          mg.strokeStyle = sg.ring ? '#47d7d2' : '#73878a';
          mg.lineWidth = sg.ring ? 5 : sg.cls <= 2 ? 6 : 3;
          mg.beginPath();
          mg.moveTo(a[0], a[1]);
          mg.lineTo(b[0], b[1]);
          mg.stroke();
        });
      }
  }
  for (let pl of places) {
    if (!pl.run && pl.kind !== 'chowk') continue;
    let q = toMap((pl.statue || pl).x - px, (pl.statue || pl).z - pz, s);
    if (Math.hypot(...q) > W / 2 - 8) continue;
    mg.fillStyle = pl.kind === 'mall' ? '#6efbe0' : '#ffd177';
    mg.fillRect(q[0] - 8, q[1] - 8, 16, 16);
    mg.fillStyle = '#102338';
    mg.font = 'bold 13px sans-serif';
    mg.fillText(pl.kind === 'chowk' ? 'C' : pl.kind === 'mall' ? 'M' : 'T', q[0] - 5, q[1] + 5);
  }
  pickups.forEach(function (k) {
    if (k.got) return;
    var q = toMap(k.x - px, k.z - pz, s);
    if (Math.hypot(q[0], q[1]) > W / 2 - 6) return;
    mg.fillStyle = '#ff8a1f';
    mg.beginPath();
    mg.arc(q[0], q[1], 5, 0, 7);
    mg.fill();
  });
  others.forEach(function (o) {
    var q = toMap(o.group.position.x - px, o.group.position.z - pz, s);
    if (Math.hypot(q[0], q[1]) > W / 2 - 6) return;
    mg.fillStyle = '#7dffc2';
    mg.beginPath();
    mg.arc(q[0], q[1], 5, 0, 7);
    mg.fill();
  });
  if (car.present && mode === 'foot') {
    let p = toMap(car.x - px, car.z - pz, s);
    mg.fillStyle = '#f7bc41';
    mg.fillRect(p[0] - 4, p[1] - 4, 8, 8);
  }
  if(barricade?.visible){
    const q=toMap(barricade.position.x-px,barricade.position.z-pz,s);
    mg.fillStyle='#ff8939';mg.fillRect(q[0]-6,q[1]-3,12,6);
  }
  if(patrol?.visible){
    const q=toMap(patrol.position.x-px,patrol.position.z-pz,s);
    const scale=Math.max(1,Math.hypot(...q)/(W/2-9));
    mg.fillStyle=career.seconds%.4<.2?'#ff334d':'#55adff';
    mg.beginPath();
    mg.arc(q[0]/scale,q[1]/scale,6,0,2*PI);
    mg.fill();
  }
  drawGuidance(mg, px, pz, cockpit ? car.h + PI : yaw, s, pickups, $('target'), missionPath(px,pz), mode==='car'?car.h+PI:yaw);
  if (mode === 'car') mg.rotate((cockpit ? car.h + PI : yaw) - car.h - PI);
  mg.fillStyle = '#fff';
  mg.strokeStyle = '#07141a';
  mg.lineWidth = 5;
  mg.beginPath();
  mg.moveTo(0, -13);
  mg.lineTo(8, 9);
  mg.lineTo(-8, 9);
  mg.closePath();
  mg.stroke();
  mg.fill();
  mg.restore();
}
var bm = $('bm'),
  bg = bm.getContext('2d'),
  bmScale = 1,
  bmOx = 0,
  bmOz = 0;
let regional = false,
  planning = false,
  street = true;
$('streetView').onclick = () => {
  street = true;
  regional = planning = false;
  drawBig();
};
$('cityView').onclick = () => {
  street = false;
  regional = false;
  drawBig();
};
$('regionView').onclick = () => {
  street = false;
  regional = true;
  drawBig();
};
$('planView').onclick = () => {
  street = false;
  planning = !planning;
  if (planning) regional = true;
  drawBig();
};
function traceMap(p) {
  bg.beginPath();
  for (let i = 0; i < p.length; i += 2)
    bg[i ? 'lineTo' : 'moveTo']((p[i] - bmOx) * bmScale, (p[i + 1] - bmOz) * bmScale);
}
// Named OSM features around the supplied viewport. Way labels use approximate centres.
const localNames = [];
let chosen = null;
const lookup = $('lookup'),
  results = $('results');
function resetSearch() {
  chosen = null;
  lookup.value = '';
  results.replaceChildren();
}
for (let id of ['streetView', 'cityView', 'regionView', 'planView'])
  $(id).addEventListener('click', resetSearch, true);
lookup.oninput = () => {
  let query = lookup.value.trim().toLowerCase();
  results.replaceChildren();
  chosen = null;
  if (!query) {
    drawBig();
    return;
  }
  let normalize = (q) =>
    q
      .toLowerCase()
      .replace(/[.\s-]+/g, '')
      .replace(/panch[vw]ati/g, 'panchwati')
      .replace(/kach[h]?ari|kachahari|kachahri|kutcher[iy]/g, 'kutchery');
  let matches = places
    .map((p) => [p.name, p.x, p.z])
    .concat(localNames, districts)
    .filter((a) => normalize(a[0]).includes(normalize(query)) || normalize(searchAlias(a[0])).includes(normalize(query)));
  matches = Array.from(new Map(matches.reverse().map((a) => [a[3]!=null ? a[0] : a.slice(0, 3).join('|'), a])).values());
  matches.sort((a, b) => a[0].length - b[0].length);
  for (let item of matches) {
    let b = document.createElement('button');
    b.type = 'button';
    b.className = 'b';
    b.style.cssText = 'display:block;width:100%;text-align:left;padding:10px;touch-action:pan-y';
    b.textContent = item[0];
    b.onclick = () => {
      chosen = item;
      lookup.value = item[0];
      results.replaceChildren();
      lookup.blur();
      planning = regional = false;
      street = true;
      drawBig();
    };
    results.appendChild(b);
  }
  if (!matches.length) results.textContent = 'No local match';
};
lookup.onkeydown = (e) => {
  if (e.key === 'Enter') results.firstElementChild?.click();
  if (e.key === 'Escape') {
    resetSearch();
    lookup.blur();
    drawBig();
    e.preventDefault();
  }
};
function drawBigBase() {
  var pad = 40,
    w = bounds.x1 - bounds.x0 || 1,
    h = bounds.z1 - bounds.z0 || 1,
    W = bm.width;
  bmScale = (W - pad * 2) / Math.max(w, h);
  bmOx = bounds.x0 - pad / bmScale;
  bmOz = bounds.z0 - pad / bmScale;
  if (!regional) {
    let span = chosen ? 650 : street ? (bm.clientWidth < 480 ? 1350 : 2200) : 12500;
    bmScale = W / span;
    bmOx = (chosen ? chosen[1] : mode === 'car' ? car.x : P.x) - span / 2;
    bmOz = (chosen ? chosen[2] : mode === 'car' ? car.z : P.z) - span / 2;
  } else {
    bmOx = (bounds.x0 + bounds.x1 - W / bmScale) / 2;
    bmOz = (bounds.z0 + bounds.z1 - W / bmScale) / 2;
  }
  $('streetView').classList.toggle('on', street);
  $('cityView').classList.toggle('on', !regional && !street);
  $('regionView').classList.toggle('on', regional);
  $('planView').classList.toggle('on', planning);
  $('planView').setAttribute('aria-pressed', planning);
  $('bmnote').textContent = planning
    ? 'UDHD Ranchi 2037 · Orange dashes = selected proposed corridors (approx.) · Travel off'
    : 'Ranchi · North ↑ · Tap to travel · 2037 = proposed routes';
  bg.fillStyle = street ? '#ebe9df' : '#0c0f20';
  bg.fillRect(0, 0, W, W);
  if (street) {
    bg.fillStyle = '#cfc7bc';
    for (let i = Math.floor(bmOx / CH) - 1; i <= Math.ceil((bmOx + 2200) / CH); i++)
      for (let j = Math.floor(bmOz / CH) - 1; j <= Math.ceil((bmOz + 2200) / CH); j++)
        for (let b of buildingsAt(i, j)) {
          traceMap(b.pts);
          bg.fill();
        }
  }
  if (!MAP.demo) {
    traceMap(airportArea);
    bg.fillStyle = '#434463';
    bg.fill();
  }
  waterPolys.forEach(function (wp) {
    bg.fillStyle = '#2d78b8';
    bg.beginPath();
    for (var i = 0; i < wp.p.length; i += 2) {
      var x = (wp.p[i] - bmOx) * bmScale,
        y = (wp.p[i + 1] - bmOz) * bmScale;
      if (i === 0) bg.moveTo(x, y);
      else bg.lineTo(x, y);
    }
    bg.fill();
  });
  bg.lineCap = 'round';
  bg.lineJoin = 'round';
  if (street) {
    // Show the same connected road segments as the driving simulation.
    let roads = new Set();
    for (let i = Math.floor(bmOx / CH) - 1; i <= Math.ceil((bmOx + 2200) / CH); i++)
      for (let j = Math.floor(bmOz / CH) - 1; j <= Math.ceil((bmOz + 2200) / CH); j++)
        for (let r of segs.get(ck(i, j)) || []) roads.add(r);
    for (let edge of [true, false])
      for (let cls = 4; cls >= 0; cls--) {
        bg.strokeStyle = edge ? '#a79f91' : !isMajorRoad(cls) ? '#fff' : cls === 2 ? '#ffda85' : '#ffb649';
        bg.lineWidth = Math.max(3, ROADW[cls] * bmScale * 1.6) + (edge ? 2 : 0);
        bg.beginPath();
        for (let r of roads)
          if (r.cls === cls) {
            bg.moveTo((r.x1 - bmOx) * bmScale, (r.z1 - bmOz) * bmScale);
            bg.lineTo((r.x2 - bmOx) * bmScale, (r.z2 - bmOz) * bmScale);
          }
        bg.stroke();
      }
    bg.strokeStyle='#126880';
    bg.lineWidth=Math.max(3,12*bmScale);
    bg.beginPath();
    for(const r of roads) if(r.flyover) {
      bg.moveTo((r.x1-bmOx)*bmScale,(r.z1-bmOz)*bmScale);
      bg.lineTo((r.x2-bmOx)*bmScale,(r.z2-bmOz)*bmScale);
    }
    bg.stroke();
    if (!MAP.demo) {
      bg.save();
      bg.setLineDash([5,5]);
      bg.lineWidth=3;
      for (const [,kind,p] of mapFeatures) {
        bg.strokeStyle=kind==='busway' ? '#28668a' : '#81695a';
        bg.beginPath();
        for (let i=0;i<p.length;i+=2) bg.lineTo((p[i]-bmOx)*bmScale,(p[i+1]-bmOz)*bmScale);
        bg.stroke();
      }
      bg.restore();
    }
    return;
  }
  for (var pass = 0; pass < 4; pass++) {
    MAP.roads.forEach(function (r) {
      var cls = r[0],
        ring = r[1];
      var want = ring ? 3 : cls >= 3 ? 0 : cls === 2 ? 1 : 2;
      if (want !== pass) return;
      bg.strokeStyle = ring ? '#4fd8ff' : cls <= 1 ? '#c9ccdc' : cls === 2 ? '#8b8fa6' : '#4a4e63';
      bg.lineWidth = ring ? 4 : cls <= 1 ? 2.6 : cls === 2 ? 1.8 : 1;
      var p = r[2];
      bg.beginPath();
      for (var i = 0; i < p.length; i += 2) {
        var x = (p[i] - bmOx) * bmScale,
          y = (p[i + 1] - bmOz) * bmScale;
        if (i === 0) bg.moveTo(x, y);
        else bg.lineTo(x, y);
      }
      bg.stroke();
    });
  }
}
function drawBig() {
  drawBigBase();
  var W = bm.width;
  if (planning && !MAP.demo) {
    bg.setLineDash([12, 8]);
    bg.lineWidth = 5;
    bg.strokeStyle = '#ff9145';
    for (let line of corridors) {
      traceMap(line);
      bg.stroke();
    }
    bg.setLineDash([]);
  }
  let occupied = [
    [0, 935, 295, 1000],
    [488, 488, 512, 512]
  ];
  bg.font = 'bold 27px Arial';
  bg.fillStyle = '#fff';
  let km = chosen ? 0.1 : street ? (bm.clientWidth < 480 ? 0.25 : 0.5) : regional ? 5 : 2;
  if (street) {
    bg.fillStyle = '#172f42';
    bg.font = bm.clientWidth < 480 ? 'bold 36px Arial' : 'bold 32px Arial';
  }
  bg.fillRect(24, 971, km * 1000 * bmScale, 4);
  bg.fillText(street ? km * 1000 + ' m' : km + ' km', 24, 961);
  if (street && !MAP.demo) {
    if (chosen) {
      bg.fillStyle = '#ce303e';
      bg.beginPath();
      bg.arc(500, 500, 15, 0, 7);
      bg.fill();
      bg.fillStyle = '#14233c';
      bg.fillRect(120, 419, 760, 50);
      bg.fillStyle = 'white';
      bg.save();
      bg.textAlign = 'center';
      bg.fillText(chosen[0], 500, 455, 735);
      bg.restore();
      occupied.push([120, 418, 880, 471]);
    }
  }
  function priority(p) {
    return /Albert Ekka|Airport|Dam|Ranchi Lake|Junction/.test(p.name) ? 0 : p.kind === 'chowk' ? 1 : 2;
  }
  for (let p of places.slice().sort((a, b) => priority(a) - priority(b))) {
    if (p.kind === 'ring') continue;
    let x = (p.x - bmOx) * bmScale,
      y = (p.z - bmOz) * bmScale;
    if (x < 0 || x > W || y < 0 || y > W) continue;
    bg.fillStyle = p.kind === 'lake' ? '#70deff' : '#ffbc50';
    bg.beginPath();
    bg.arc(x, y, 5, 0, 7);
    bg.fill();
    let name = p.name.replace(/ Chowk$/, '').replace(' (Hatia)', ''),
      w = bg.measureText(name).width + 14;
    for (let [l, t] of [
      [x + 17, y - 16],
      [x - w - 17, y - 16],
      [x - w / 2, y + 13],
      [x - w / 2, y - 45]
    ]) {
      if (
        l < 3 ||
        l + w > 997 ||
        t < 3 ||
        t > 965 ||
        occupied.some(([a, b, c, d]) => l < c && l + w > a && t < d && t + 32 > b)
      )
        continue;
      occupied.push([l - 3, t - 3, l + w + 3, t + 35]);
      bg.fillStyle = '#081325e8';
      bg.fillRect(l, t, w, 32);
      bg.fillStyle = '#fff';
      bg.fillText(name, l + 7, t + 24);
      break;
    }
  }
  if (street && !MAP.demo) {
    bg.save();
    bg.textAlign = 'center';
    bg.textBaseline = 'middle';
    bg.lineWidth = 5;
    let rank = (a) =>
      /talab|park|university|mahatma gandhi|kutcheri|hazaribagh|purulia|morahabadi|ratan takies|upper bazar|circular road/i.test(
        a[0]
      )
        ? 0
        : a[3] != null
          ? 1
          : 2;
    for (let item of localNames.slice().sort((a, b) => rank(a) - rank(b))) {
      let [name, X, Z, angle] = item,
        x = (X - bmOx) * bmScale,
        y = (Z - bmOz) * bmScale;
      if (
        x < 0 ||
        x > W ||
        y < 0 ||
        y > W ||
        chosen?.[0] === name ||
        places.some((p) => p.name === name && Math.hypot(X - p.x, Z - p.z) < 120)
      )
        continue;
      let road = angle != null;
      bg.font = bm.clientWidth < 480 ? 'bold 31px Arial' : road ? 'bold 23px Arial' : 'bold 21px Arial';
      let half = bg.measureText(name).width / 2;
      let dx = Math.abs(Math.cos(angle)) * half + 14,
        dy = Math.abs(Math.sin(angle)) * half + 14;
      if (
        x < dx ||
        y < dy ||
        x > W - dx ||
        y > W - dy ||
        occupied.some(([a, b, c, d]) => x - dx < c && x + dx > a && y - dy < d && y + dy > b)
      )
        continue;
      occupied.push([x - dx, y - dy, x + dx, y + dy]);
      bg.save();
      bg.translate(x, y);
      bg.rotate(angle || 0);
      bg.strokeStyle = '#fffcf2';
      bg.strokeText(name, 0, 0);
      bg.fillStyle = road ? '#4c361f' : '#14516a';
      bg.fillText(name, 0, 0);
      bg.restore();
    }
    bg.restore();
  }
  if (!planning) {
    const pos=mode==='car'?car:P;
    traceRoute(bg,missionPath(pos.x,pos.z),bmOx,bmOz,0,bmScale);
  }
  if (!planning)
    for (const k of pickups) {
      if (k.got) continue;
      bg.beginPath();
      bg.arc((k.x - bmOx) * bmScale, (k.z - bmOz) * bmScale, street ? 8 : 5, 0, PI * 2);
      bg.fillStyle = '#ff9416';
      bg.fill();
      bg.strokeStyle = '#693400';
      bg.lineWidth = 2;
      bg.stroke();
    }
  others.forEach(function (o) {
    bg.fillStyle = '#7dffc2';
    bg.beginPath();
    bg.arc((o.group.position.x - bmOx) * bmScale, (o.group.position.z - bmOz) * bmScale, 5, 0, 7);
    bg.fill();
  });
  var ex = mode === 'car' ? car.x : P.x,
    ez = mode === 'car' ? car.z : P.z;
  bg.fillStyle = street ? '#006aff' : '#fff';
  bg.strokeStyle = street ? '#fff' : '#000';
  bg.lineWidth = 3;
  bg.beginPath();
  bg.arc((ex - bmOx) * bmScale, (ez - bmOz) * bmScale, 8, 0, 7);
  bg.fill();
  bg.stroke();
}
function toggleMap() {
  resetSearch();
  var b = $('bigmap');
  b.hidden = !b.hidden;
  if (!b.hidden) drawBig();
}
bm.addEventListener('click', function (e) {
  if (planning) return;
  var r = bm.getBoundingClientRect(),
    x = (((e.clientX - r.left) / r.width) * bm.width) / bmScale + bmOx,
    z = (((e.clientY - r.top) / r.height) * bm.height) / bmScale + bmOz;
  $('bigmap').hidden = true;
  teleport(x, z);
});

/* ================= main loop ================= */
var locEl = $('locName'),
  lastLoc = '',
  last = performance.now(),
  orbit = 0,
  netT = 0,
  hitCool = 0,
  sendT = 0;
function updateLoc(x, z) {
  if(!flat&&!MAP.demo)for(const v of venues){
    const near=Math.hypot(x-v.cx,z-v.cz)<165;
    if(near&&!venueMeshes.has(v))venueMeshes.set(v,buildVenue(v,scene,plaque,makeCar));
    if(venueMeshes.has(v))venueMeshes.get(v).visible=near;
  }

  let gate = insideMall || closestMall();
  $('visit').hidden = !gate;
  if (gate) $('visit').textContent = insideMall ? 'Exit · I' : 'Enter ' + gate.s.name + ' · I';
  if (insideMall) {
    $('loc').classList.remove('junction');
    $('zone').textContent = gate.home?'Ranchi · Safe house':'Ranchi · Mall';
    locEl.textContent = gate.s.name;
    $('nearbyPlace').textContent = gate.home?'Home · Exit with I':'Shopping arcade';
    return;
  }
  showBoards(x, z);
  if(renderer&&nearTrail(x,z)){
    $('loc').classList.remove('junction');
    $('zone').textContent='Off-road · Ranchi';
    $('sideLeft').textContent=$('sideRight').textContent='';
    locEl.textContent=salTrail.name;
    $('nextChowk').textContent='';
    $('nearbyPlace').textContent='Places · Return to city';
    return;
  }
  let h = mode === 'car' ? car.h : yaw + PI;
  const fx = Math.sin(h), fz = Math.cos(h);
  const height=mode==='car' ? car.level : P.level;
  const upper=height>1 && nearby(x,z).find(s=>s.flyover && distanceTo(s,x,z)<8);
  const here = !upper && squares.find(q => Math.hypot(q.x-x,q.z-z) <= 35);
  $('loc').classList.toggle('junction', !!here);
  let next = nextSquare(x, z, fx, fz, upper || undefined);
  $('nextChowk').textContent = next
    ? 'Next' + ' · ' + next.name + ' · ' + km(next)
    : '';

  // Only mapped names, independently selected for each side of travel.
  let sides = [null, null],
    scores = [Infinity, Infinity];
  if (!MAP.demo)
    for (let [name, X, Z] of localNames) {
      let dx = X - x,
        dz = Z - z,
        d = Math.hypot(dx, dz);
      if (d < 3 || d > 100 || dx*fx + dz*fz < -3) continue;
      let lateral = -dx * Math.cos(h) + dz * Math.sin(h);
      if (Math.abs(lateral) < 3) continue;
      let k = lateral < 0 ? 0 : 1;
      if (d < scores[k]) {
        scores[k] = d;
        sides[k] = name + ' · ' + Math.round(d) + ' m';
      }
    }
  $('sideLeft').textContent = 'Left: ' + (sides[0] || '—');
  $('sideRight').textContent = 'Right: ' + (sides[1] || '—');
  let best = null,
    bd = Infinity,
    zone = 'Ranchi',
    limit = 1700;
  for (let [name, X, Z] of districts) {
    let d = Math.hypot(x - X, z - Z);
    if (d < limit) {
      limit = d;
      zone = name;
    }
  }
  for (let p of places) {
    if (p.kind === 'ring' || (p.kind === 'chowk' && !inFront(p,x,z,fx,fz))) continue;
    let d = Math.hypot(p.x - x, p.z - z);
    if (d < bd) {
      bd = d;
      best = p;
    }
  }
  let road = nearestRoad(x, z, 12, !upper && !(height>1));
  if (!MAP.demo && bd >= 35) {
    let nearest = 65;
    for (let [n, X, Z, angle] of localNames) {
      if (angle != null) continue;
      let d = Math.hypot(X - x, Z - z);
      if (d < nearest) {
        zone = n;
        nearest = d;
      }
    }
  }
  if (nearby(x, z).some((r) => r.ring && distanceTo(r, x, z) < 10)) zone = 'Ring Road';
  if (road?.streetName && road.d < road.width / 2 + 3) zone = road.streetName;
  $('zone').textContent = zone === 'Ranchi' ? 'Ranchi · Jharkhand' : zone + ' · Ranchi';
  if (upper) {
    $('zone').textContent='Kantatoli · Ranchi';
    locEl.textContent=upper.streetName;
    $('nearbyPlace').textContent='';
    return;
  }
  if (here) {
    locEl.textContent = here.name;
    $('nearbyPlace').textContent = '';
    const exits = junctionExits(here,fx,fz);
    if (exits.length) $('nextChowk').textContent = exits.join('\n');
    return;
  }
  locEl.textContent =
    bd < 110
      ? best.name
      : road
        ? road.width >= 9
          ? 'Main road'
          : road.width >= 8 && road.cls !== 4
            ? 'City road'
            : 'Local street'
        : 'Off road';
  if (!best) return;
  let bearing = Math.atan2(best.x - x, best.z - z) - (cockpit ? car.h : yaw + PI);
  let arrow = ['↑', '↖', '←', '↙', '↓', '↘', '→', '↗'][((Math.round((bearing * 4) / PI) % 8) + 8) % 8];
  let dist = bd < 1000 ? Math.round(bd) + ' m' : (bd / 1000).toFixed(1) + ' km';
  let desc = bd < 110 ? 'Centre' : best.name;
  if (best.run) {
    let [u, v] = localSite(best, x, z);
    if (best.kind === 'mall' && Math.abs(u) < 6 && v >= 10 && v < 40) {
      desc = 'Road access';
      dist = Math.max(0, Math.round(v - 10.6)) + ' m';
    }
    if (best.hill && bd < 45) desc = bd < 9 ? 'Summit' : 'Temple steps';
  }
  $('nearbyPlace').textContent = arrow + ' ' + desc + ' · ' + dist;
}
let quality = 'auto',
  qualityConfig,
  frameAverage = 22,
  qualityAt = 0;
let lookAhead=0, cameraDistance = 4.65,
  previousDriving = null;
const viewAnchor = new THREE.Vector3(),
  nextCamera = new THREE.Vector3();
function applyQuality(value) {
  if (flat) return;
  if(value==='auto' && lowMemory)value='lite';
  quality = value;
  qualityConfig = qualitySettings(value, compact, devicePixelRatio || 1);
  RR = qualityConfig.roads;
  BR = qualityConfig.buildings;
  renderer.setPixelRatio(qualityConfig.ratio);
  renderer.shadowMap.enabled = !!qualityConfig.shadow;
  moon.castShadow = !!qualityConfig.shadow;
  shadow.material.opacity = qualityConfig.shadow ? 0.15 : 0.36;
  if (qualityConfig.shadow && moon.shadow.mapSize.x !== qualityConfig.shadow) {
    moon.shadow.mapSize.setScalar(qualityConfig.shadow);
    if (moon.shadow.map) {
      moon.shadow.map.dispose();
      moon.shadow.map = null;
    }
  }
  scene.fog.far = qualityConfig.far;
  camera.far = lowMemory && quality==='lite' ? scene.fog.far+20 : 1400;
  camera.updateProjectionMatrix();
  if (started || MAP)
    scene.traverse((n) => {
      if (n.material) n.material.needsUpdate = true;
    });
}
function tuneResolution(now) {
  const adaptiveLite=lowMemory && $('quality').value==='auto';
  if (!renderer || (quality !== 'auto' && !adaptiveLite) || !started || document.hidden || !$('bigmap').hidden) return;
  const sample = now - last;
  if (sample <= 0) return;
  frameAverage += 0.07 * (Math.min(160, sample) - frameAverage);
  if (now - qualityAt < 2700) return;
  qualityAt = now;
  let r = renderer.getPixelRatio(),
    target = clamp(r + (frameAverage > 36 ? -0.14 : frameAverage < 19 ? 0.08 : 0), adaptiveLite ? .6 : .72, qualityConfig.ratio);
  if (Math.abs(target - r) > 0.04) renderer.setPixelRatio(target);
}
function selectActor(index) {
  current = index;
  if(lowMemory&&!flat)firstActor.then(()=>ensureActor(index));
  $('actor').value = String(index);
  actors.forEach((a, i) => {
    a.wrap.visible = i === index;
    a.dress(outfit);
  });
  P.mesh.userData.body.visible = !actors[current];
}
function selectVehicle(type, colour) {
  if (type === car.mesh.userData.model && colour === myColor) return;
  resetMotion(car);
  const old = car.mesh;
  scene.remove(old);
  car.mesh = makeCar(colour, type);
  car.mesh.userData.headlamp.color.setHex(lightsOn?0xfffffc:0x83949c);
  myColor = colour;
  beams.position.z = car.mesh.userData.L + 0.16;
  car.mesh.add(beams, beams.target);
  releaseVehicle(old);
  car.lastDial = null;
}
setupGarage({
  colours: CARCOL,
  style: (i, palette) => {
    outfit = palette;
    selectActor(i);
  },
  preview: selectVehicle,
  quality: applyQuality
});
// Stream after garage initialization. An unavailable pack never blocks play.
if(renderer){
  const toggle=$('carPack'), garage=$('garage');
  const originals=Array.from(garage.options,o=>o.text);
  function refreshModels(){
    pack.setEnabled(toggle.checked);
    for(const [i,o] of Array.from(garage.options).entries()){
      const name=pack.label(+o.value);
      rideModel.options[i].text=o.text=name?'3D · '+name+' · '+originals[i].split(' · ')[0]:originals[i];
    }
  }
  toggle.onchange=refreshModels;
  (async()=>{
    const path='models/cars.glb';
    let bytes;
    if(window.ranchiAssets)bytes=embeddedFile(path).buffer;
    else {
      const response=await fetch(path);
      if(!response.ok)throw Error('Car models '+response.status);
      bytes=await response.arrayBuffer();
    }
    await pack.load(bytes,compact||lowMemory);
    refreshModels();
    $('packState').textContent='3D car pack · 10 models';
    toggle.disabled=false;
  })().catch(error=>{
    console.warn('Using original vehicles',error);
    $('packState').textContent='Original cars · 3D pack unavailable';
    toggle.checked=false;
    pack.setEnabled(false);
  });
}else $('packLabel').hidden=true;
let mapBackdropSize = '';
// Draw the selected mesh once per change on devices without WebGL.
function drawRideProfile(g,w,h,mesh) {
  const root=new THREE.Group();
  root.position.set(0,0,0);
  root.rotation.set(.18,-2.08,0);
  for(const child of mesh.children) if(!child.isLight && child!==beams.target) root.add(child.clone());
  root.updateMatrixWorld(true);
  const faces=[], v=new THREE.Vector3();
  root.traverseVisible(o=>{
    if(!o.isMesh || !o.material.color) return;
    const {index,attributes:{position}}=o.geometry;
    const count=index?index.count:position.count;
    for(let i=0;i+2<count;i+=3) {
      const pts=[];
      for(let j=i;j<i+3;j++){
        v.fromBufferAttribute(position,index?index.getX(j):j).applyMatrix4(o.matrixWorld);
        pts.push(v.clone());
      }
      const [a,b,c]=pts;
      const normal=new THREE.Vector3().subVectors(b,a).cross(new THREE.Vector3().subVectors(c,a)).normalize();
      if(normal.z<=0)continue;
      faces.push({pts,z:a.z+b.z+c.z,color:o.material.color.clone().multiplyScalar(.78+.28*normal.y+.13*normal.x).getStyle()});
    }
  });
  g.save();
  g.translate(w/2,h*.52);
  const scale=Math.min(w*.8/(mesh.userData.two?2.6:5.6),h*.37/2.5);
  g.scale(scale,-scale);
  for(const {pts,color} of faces.sort((a,b)=>a.z-b.z)) {
    g.fillStyle=g.strokeStyle=color;
    g.lineWidth=.4/scale;
    g.beginPath();
    for(const p of pts)g.lineTo(p.x,p.y-.76);
    g.closePath();g.fill();g.stroke();
  }
  g.restore();
}
function showPreview(t, dt) {
  const ox = spawn.x,
    oz = spawn.z;
  if (flat) {
    const g = flat,
      w = cv.width,
      h = cv.height;
    if (mapBackdropSize === w + 'x' + h) return;
    mapBackdropSize = w + 'x' + h;
    g.fillStyle = '#101f28';
    g.fillRect(0, 0, w, h);
    g.save();
    g.translate(w * 0.71, h * 0.46);
    g.rotate(-0.25);
    const scale = Math.max(w, h) / 1400;
    g.scale(scale, scale);
    g.translate(-ox, -oz);
    for (const list of segs.values()) {
      for (const r of list) {
        if (Math.hypot(r.x1 - ox, r.z1 - oz) > 1450) continue;
        g.lineWidth = r.width * 0.65;
        g.lineCap = 'round';
        g.strokeStyle = r.cls < 2 ? '#67878c' : r.cls < 4 ? '#344f5a' : '#233b43';
        g.beginPath();
        g.moveTo(r.x1, r.z1);
        g.lineTo(r.x2, r.z2);
        g.stroke();
      }
    }
    for (const radius of [125, 245, 365]) {
      g.lineWidth = 1.6 / scale;
      g.strokeStyle = '#efb16b60';
      g.beginPath();
      g.arc(ox, oz, radius, 0, PI * 2);
      g.stroke();
    }
    g.restore();
    if(picker.open) drawRideProfile(g,w,h,car.mesh);
    return;
  }
  const portraitScreen = innerWidth < 710 && innerHeight > 550;
  const aspect = camera.aspect;
  if (!car.mesh.parent) scene.add(car.mesh);
  car.mesh.position.set(ox + 0.52, 0.037, oz);
  car.mesh.rotation.y = -2.44;
  const two = car.mesh.userData.two;
  P.mesh.position.set(ox + (two ? 0.99 : 1.87), 0, oz - 1.03);
  P.mesh.rotation.y = -2.86;
  if (actors[current]) actors[current].animate(dt, t, 0, { car, yaw: PI, level: 0 });
  shadow.position.set(ox + 0.52, 0.087, oz);
  shadow.rotation.z = car.mesh.rotation.y;
  shadow.scale.set(two ? 0.45 : 1.3, two ? 1.12 : 2.48, 1);
  const d = portraitScreen
    ? Math.max(6.5, (two ? 3.95 : 5.2) / aspect)
    : Math.max(5.35, (two ? 7.4 : 9.1) / aspect);
  const a = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 0.055 * Math.sin(t * 0.24);
  camera.position.set(ox + 0.18 + Math.sin(a) * d, 1.37, oz - Math.cos(a) * d);
  camera.lookAt(ox + 0.18, 1.01, oz);
  // Shift the projection, not the driver. Leave room for controls on small screens.
  camera.setViewOffset(
    innerWidth,
    innerHeight,
    portraitScreen ? 0 : -innerWidth * 0.193,
    portraitScreen ? innerHeight * 0.325 : -innerHeight * 0.06,
    innerWidth,
    innerHeight
  );
  if(picker.open) {
    camera.clearViewOffset();
    const distance=Math.max(two?3.7:5.6,(two?2.8:5.3)/aspect);
    camera.position.set(ox+.52,1.1+distance*.19,oz-distance);
    camera.lookAt(ox+.52,.72,oz);
  }
  updateSun(ox, oz, 0, PI);
  updateChunks(ox, oz, 2);
}
function updateSun(tx, tz, baseY, direction) {
  moon.position.set(tx - 25, 31 + baseY, tz + 18);
  moon.target.position.set(tx, baseY, tz);
  fillLight.position.set(tx + Math.sin(direction - 0.8) * 3, baseY + 3, tz + Math.cos(direction - 0.8) * 3);
  fillLight.target.position.set(tx, baseY + 1, tz);
  edgeLight.position.set(tx - Math.sin(direction - 0.55) * 3, baseY + 3, tz - Math.cos(direction - 0.55) * 3);
  edgeLight.target.position.set(tx, baseY + 1, tz);
  ground.position.set(tx, -0.02, tz);
}
function followCamera(tx, tz, baseY, dt) {
  const onFoot = mode === 'foot',
    cp = Math.cos(pitch);
  viewAnchor.set(tx, baseY + (onFoot ? 1.16 + jumpY * 0.28 : 1.29), tz);
  const onTrail=!onFoot&&nearTrail(tx,tz);
  if(onTrail)viewAnchor.y+=camera.aspect<1?.12:.89;
  const speed = onFoot ? 0 : Math.hypot(car.v,car.side||0);
  const lead=onFoot||lookIdle<.65||cockpit?0:clamp(car.v*.092,-.6,2.55);
  lookAhead+=(lead-lookAhead)*-Math.expm1(-dt*4);
  if(onFoot)lookAhead=0;
  const goal = camDist + Math.min(speed / 28, 1) * 0.65 + (onTrail&&camera.aspect<1?.95:0);
  nextCamera.set(
    tx + Math.sin(yaw) * cp * goal,
    baseY + Math.max(0.81, 1.8 + Math.sin(pitch) * goal) + jumpY * 0.18,
    tz + Math.cos(yaw) * cp * goal
  );
  let fraction = 1;
  if (!insideMall && !portrait && !cockpit && !flat) {
    const ci = Math.floor(tx / CH),
      cj = Math.floor(tz / CH);
    for (let i = ci - 1; i <= ci + 1; i++)
      for (let j = cj - 1; j <= cj + 1; j++) {
        const boxes = chunks.get(ck(i, j))?.bld?.boxes;
        if (boxes?.length) fraction = Math.min(fraction, cameraFraction(viewAnchor, nextCamera, boxes));
      }
  }
  const limit = fraction * goal;
  cameraDistance = Math.min(limit, cameraDistance + (limit - cameraDistance) * (1 - Math.exp(-dt * 7)));
  camera.position.copy(viewAnchor).lerp(nextCamera, cameraDistance / goal);
  if (onFoot && !insideMall && baseY > 0)
    camera.position.y = Math.max(camera.position.y, hillLevel(camera.position.x, camera.position.z) + 1.35);
  if (!onFoot && cameraDistance < 3.9) camera.position.y = Math.max(camera.position.y, baseY + 2.5);
  viewAnchor.x+=Math.sin(car.h)*lookAhead;
  viewAnchor.z+=Math.cos(car.h)*lookAhead;
  camera.lookAt(viewAnchor);
  const fov = cockpit ? 68 : portrait ? 52 : 59 + Math.min(matchReducedMotion?0:7, speed * 0.26);
  if (Math.abs(camera.fov - fov) > 0.01) {
    camera.fov += (fov - camera.fov) * (1 - Math.exp(-dt * 9));
    camera.updateProjectionMatrix();
  }
}
let previewAt = -Infinity, miniAt = -Infinity;
let benchmarkRun;
$('benchmark').onclick = () => {
  if (!started) { $('fpsResult').value = 'Start the game first.'; return; }
  benchmarkRun = { frames: [], ms: 0, last: null };
  $('controls').close();
  $('fpsResult').value = 'Testing during active play…';
  toast('FPS test · Play for 20 seconds');
};
document.addEventListener('visibilitychange', () => {
  if (benchmarkRun) benchmarkRun.last = null;
});
function measureFrames(now) {
  const run = benchmarkRun;
  if (!run) return;
  if (document.hidden || panel.open || $('controls').open || !$('bigmap').hidden || !$('places').hidden || !$('win').hidden) {
    run.last = null;
    return;
  }
  if (run.last !== null && now > run.last) {
    run.frames.push(now - run.last);
    run.ms += now - run.last;
  }
  run.last = now;
  if (run.ms < 20000) return;
  const frames = run.frames.sort((a,b) => a-b);
  const result = Math.round(1000 * frames.length / run.ms) + ' FPS · p95 ' +
    Math.round(frames[Math.ceil(frames.length * .95) - 1]) + ' ms · ' + (flat ? '2D' : quality);
  $('fpsResult').value = result;
  toast(result);
  benchmarkRun = null;
}
let forest,waterPass,film;
function renderWorld(now,x,z){
  const nearby=started&&!insideMall&&nearTrail(x,z,95);
  const active=nearby&&nearTrail(x,z);
  const lite=quality==='lite';
  if(nearby&&!forest){
    forest=growForest(scene,trees);
    waterPass=trailWater(forest);
  }
  if(forest)forest.root.visible=nearby;
  trees.update(x??camera.position.x,z??camera.position.z,lite);
  grass.update(now,x??camera.position.x,z??camera.position.z,
    !lite&&!insideMall&&!active,matchReducedMotion);
  drawLakes(now);
  if(nearby){
    forest.update(z,lite,conditions==='Rain');
    waterPass(renderer,scene,camera,ground,lite||!active,conditions==='Rain',now);
  }
  if(active&&!lite&&(renderer.capabilities.isWebGL2||renderer.extensions.has('WEBGL_depth_texture'))){
    if(!film)film=optics();
    film.draw(renderer,scene,camera,car,lightsOn&&car.present,conditions,now,moon.intensity/.77);
  }else{
    if(film){film.dispose();film=null}
    renderer.render(scene,camera);
  }
}
function frame(now) {
  measureFrames(now);
  tuneResolution(now);
  var dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  var t = now / 1000;
  pickups.forEach(function (k) {
    if (k.got) return;
    k.s.position.y = 1.34 + Math.sin(t * 2.4 + k.x) * 0.14;
    k.s.rotation.y = t * 1.3;
  });
  updateOthers(dt);
  if (!MAP) {
    vehicleAudio.silence();
    requestAnimationFrame(frame);
    return;
  }
  if (started && (!$('bigmap').hidden || !$('places').hidden || panel.open || $('controls').open || !$('win').hidden)) {
    vehicleAudio.silence();
    requestAnimationFrame(frame);
    return;
  }
  var fx, fz;
  if (!started) {
    if (now - previewAt < 50) {
      requestAnimationFrame(frame);
      return;
    }
    previewAt = now;
    showPreview(t, dt);
  } else {
    if (!finished) elapsed += dt;
    lookIdle += dt;
    var ix = 0,
      iy = 0;
    if (keys.KeyA || keys.ArrowLeft) ix -= 1;
    if (keys.KeyD || keys.ArrowRight) ix += 1;
    if (keys.KeyW || keys.ArrowUp) iy += 1;
    if (keys.KeyS || keys.ArrowDown) iy -= 1;
    if (joy) {
      ix += joy.dx;
      iy -= joy.dy;
    }
    if (keys.KeyQ) {
      yaw += 1.9 * dt;
      lookIdle = 0;
    }
    if (keys.KeyE) {
      yaw -= 1.9 * dt;
      lookIdle = 0;
    }
    var len = Math.sqrt(ix * ix + iy * iy);
    if (len > 1) {
      ix /= len;
      iy /= len;
      len = 1;
    }
    var tx,
      tz,
      walkSpeed = 0;
    let driving = mode === 'car' && !ride;
    $('lights').hidden = $('radio').hidden = $('horn').hidden = !driving;
    $('run').hidden = driving;
    document.body.classList.toggle('driving', driving);
    if (driving !== previousDriving) {
      $('hint').textContent = driving
        ? 'WASD   Drive   ·   Space   Brake   ·   Shift   Drift   ·   H   Horn   ·   B   Cockpit   ·   F   Exit'
        : 'WASD   Move   ·   Shift   Run   ·   C   Call ride   ·   ?   Controls';
      if (!driving) releaseDrive();
      previousDriving = driving;
    }
    if (!driving) $('pump').hidden = true;
    if (!driving || document.hidden) vehicleAudio.silence(!document.hidden);
    if (!driving && radioTimer !== null) radio();
    if (!driving) car.mesh.userData.tail.color.setHex(lightsOn ? 0xda1622 : 0x951018);
    $('jump').textContent = mode === 'car' ? 'Brake' : 'Jump';
    $('switcher').style.display = mode === 'foot' ? 'block' : 'none';
    if (ride) {
      rideStep(dt);
      tx = P.x;
      tz = P.z;
    } else if (mode === 'foot') {
      const startX = P.x,
        startZ = P.z;
      var sp = keys.ShiftLeft || keys.ShiftRight || runBtn ? 6.8 : 2.3;
      var cx = -Math.sin(yaw),
        cz = -Math.cos(yaw),
        rx = Math.cos(yaw),
        rz = -Math.sin(yaw);
      var vx = cx * iy + rx * ix,
        vz = cz * iy + rz * ix;
      if (len > 0.05) {
        var nx = P.x + vx * sp * dt,
          nz = P.z + vz * sp * dt;
        if (insideMall) {
          nx = clamp(nx, insideMall.x - 6.6, insideMall.x + 6.6);
          nz = clamp(nz, insideMall.z - 10, insideMall.z + 10);
          if(lobby.blocked?.(nx-insideMall.x,P.z-insideMall.z))nx=P.x;
          if(lobby.blocked?.(nx-insideMall.x,nz-insideMall.z))nz=P.z;
        } else if (!flat && summit && Math.hypot(nx - summit.x, nz - summit.z) < 8) {
          nx = P.x;
          nz = P.z;
        } else {
          collideBoxes(nx, nz, 0.6, tmp, P.level);
          nx = tmp.x;
          nz = tmp.z;
          if (car.present) [nx, nz] = blockVehicle(nx, nz, car.x, car.z, car.h, car.mesh);
          for (const c of life.cars)
            if (Math.abs(c.y - P.level) < 1.8) [nx, nz] = blockVehicle(nx, nz, c.x, c.z, c.h, trafficBody);
          for (let o of others.values())
            if (o.m === 1)
              [nx, nz] = blockVehicle(nx, nz, o.group.position.x, o.group.position.z, o.group.rotation.y, o.car);
        }
        if (insideMall || ((!P.level || P.level < 0.85 || hillLevel(nx, nz) > 0) && !inWater(nx, nz))) {
          P.x = nx;
          P.z = nz;
        }
        P.mesh.rotation.y = lerpAngle(P.mesh.rotation.y, Math.atan2(vx, vz), Math.min(1, dt * 12));
        swing(P.mesh, Math.min(1, len), dt, sp > 5 ? 13 : 6);
      } else swing(P.mesh, 0, dt, 1);
      walkSpeed = Math.min(sp, Math.hypot(P.x - startX, P.z - startZ) / Math.max(0.001, dt));
      jumpV -= 14 * dt;
      jumpY = Math.max(0, jumpY + jumpV * dt);
      if (!jumpY) jumpV = 0;
      if (jumpY) {
        P.mesh.userData.knees[0].rotation.x = 0.82;
        P.mesh.userData.legs[0].rotation.x = -0.8;
      }
      P.level = hillLevel(P.x, P.z);
      P.mesh.position.set(P.x, jumpY + hillLevel(P.x, P.z), P.z);
      tx = P.x;
      tz = P.z;

    } else {
      if (heldDrive.has('left') || heldDrive.has('right'))
        ix = Number(heldDrive.has('right')) - Number(heldDrive.has('left'));
      if (heldDrive.has('gas') || heldDrive.has('reverse'))
        iy = Number(heldDrive.has('gas')) - Number(heldDrive.has('reverse'));
      updateCar(dt, iy, ix, keys.Space || braking);
      if (!document.hidden) vehicleAudio.update({
        distance: camera.position.distanceTo(car.mesh.position), speed: car.v, pedal: car.pedal, fuel: car.damage>=100?0:car.fuel, model: car.mesh.userData.model
      });
      tx = car.x;
      tz = car.z;

      if (lookIdle > 1.3 && Math.abs(car.v) > 3) yaw = lerpAngle(yaw, car.h + PI, -Math.expm1(-dt*(2.8+Math.min(1,Math.abs(car.v)/25))));
      $('spd').textContent = Math.round(Math.hypot(car.v,car.side||0) * 3.6);
    }
    advanceStory(dt,tx,tz);
    if (!finished && career.stage >= TOTAL) {
      finished = true;
      $('winTxt').textContent = endingText()+' · '+fmt(elapsed)+' · '+rupees(career.cash);
      setTimeout(function () {
        $('win').hidden = false;
        try {
          document.exitPointerLock();
        } catch (_) {}
      }, 900);
    }
    if (actors[current])
      actors[current].animate(dt, t, ride && ride.distance > 0 ? 2.6 : mode === 'foot' && !ride ? walkSpeed : 0, {
        car,
        ride,
        mode,
        jumpY,
        portrait,
        yaw,
        level: P.level
      });
    if (portrait && (len > 0.05 || mode === 'car' || ride || jumpY)) focusFace();
    $('portrait').textContent = mode === 'car' ? (cockpit ? 'Chase' : 'Cockpit') : portrait ? 'Back' : 'Face';
    const cp = Math.cos(pitch);
    const baseY = mode === 'foot' ? hillLevel(tx, tz) : car.level || 0;
    followCamera(tx, tz, baseY, dt);
    if (arrival) {
      let site = arrival;
      if (
        len > 0.05 ||
        ride ||
        portrait ||
        jumpY ||
        mode === 'car' ||
        lookIdle < 0.015 ||
        Math.abs(lerpAngle(yaw, Math.atan2(site.nx, site.nz), 1) - yaw) > 0.01
      )
        arrival = null;
      else {
        let distance = camera.aspect < 0.85 && site.kind === 'mall' ? 13 : 6.6;
        camera.position.set(tx + site.nx * distance, 2.3, tz + site.nz * distance);
        camera.lookAt(
          site.x,
          site.hill ? 42 : site.kind === 'mall' ? 10 : site.kind === 'chowk' ? 3.8 : 7,
          site.z
        );
      }
    }
    if (portrait) {
      let h = baseY + [1.67, 1.59, 1.725, 1.625][current],
        d = innerWidth < 600 ? 1.08 : 0.86;
      camera.position.set(tx + Math.sin(yaw) * cp * d, h + Math.sin(pitch) * d, tz + Math.cos(yaw) * cp * d);
      camera.lookAt(tx, h - 0.055, tz);
    }
    if (insideMall) {
      let a = insideMall;
      camera.position.x = clamp(camera.position.x, a.x - 7, a.x + 7);
      camera.position.z = clamp(camera.position.z, a.z - 10.6, a.z + 10.6);
      camera.position.y = Math.min(camera.position.y, 166.5);
      camera.lookAt(tx, baseY + 1.29, tz);
    }

    if (mode !== 'car' || ride) cockpit = false;
    P.mesh.visible = !cockpit && (mode !== 'car' || !!actors[current]);
    car.mesh.userData.roof.visible = !cockpit;
    car.mesh.userData.display.scale.setScalar(cockpit ? Math.min(1, (innerWidth / innerHeight) * 0.98) : 1);
    car.mesh.userData.chassis.children.forEach((o) => {
      if (o.userData.pillar) o.visible = !cockpit;
    });
    document.body.classList.toggle('cockpit', cockpit);
    if (cockpit) $('toast').classList.remove('on');
    if (cockpit) {
      // Keep both instruments and horizon stable. Suspension still runs for chase view.
      const { chassis, belt } = car.mesh.userData;
      if (!car.mesh.userData.two) {
        chassis.position.y = 0.017;
        chassis.rotation.set(0, 0, 0);
      }
      camera.position
        .set(car.mesh.userData.two ? 0 : 0.37, belt + (car.mesh.userData.two ? 0.34 : 0.405), -0.25)
        .applyQuaternion(car.mesh.quaternion)
        .add(car.mesh.position);
      camera.rotation.set(
        car.mesh.userData.two ? -0.32 : -0.143,
        car.h + PI,
        car.mesh.userData.two ? -car.lean * 0.18 : 0,
        'YXZ'
      );
    }
    if(shock>.001&&mode==='car'&&!ride&&!cockpit&&!portrait){
      const amplitude=shock*(matchReducedMotion?0:1);
      camera.translateX(amplitude*Math.sin(t*79));
      camera.translateY(amplitude*.61*Math.sin(t*104));
    }
    shock*=Math.exp(-dt*10);
    updateSun(tx, tz, baseY, yaw);
    document.body.classList.toggle('portrait', portrait);
    updateChunks(tx, tz, 2);
    const twoWheels = car.mesh.userData.two;
    shadow.position.set(tx, baseY + 0.097, tz);
    shadow.scale.set(
      mode === 'foot' ? 0.43 : twoWheels ? 0.37 : 1.15,
      mode === 'foot' ? 0.29 : twoWheels ? 1.1 : 2.25,
      1
    );
    shadow.rotation.z = car.h;

    traffic(tx, tz, now);
    updateLife(dt, tx, tz);
    if(!document.hidden)vehicleAudio.street(dt,camera.position,life,driving?car:null,
      jumpY||ride?0:walkSpeed,conditions==='Rain',!!insideMall);
    showDamage();
    var lt = now - lastScan;
    if (lt > 180) {
      lastScan = now;
      updateLoc(tx, tz);
    }
    $('speed').style.display =
      mode === 'car' && (!cockpit || car.mesh.userData.two || innerWidth < 730) ? 'flex' : 'none';
    var a = $('act');
    const action = mode === 'car' ? 'Utar' : nearbyTraffic() ? 'Switch · F' : nearCar() ? 'Baith' : 'Car bulao';
    if (a.textContent !== action) a.textContent = action;
    const timer = $('timer'), timeText = fmt(elapsed);
    if (timer.textContent !== timeText) timer.textContent = timeText;
    sendT += dt;
    if (sendT > 0.1) {
      sendT = 0;
      net.send();
      publishWorld();
    }
    statusCity();
    // Limit canvas redraws only. Flat mode uses this call for the whole street.
    if (flat || !lowMemory || quality !== 'lite' || now - miniAt >= 80) {
      miniAt = now;
      drawMini(tx, tz);
    }
  }
  if (renderer) {
    pack.dress(car.mesh,!cockpit && !ride);
    skyUpdate(camera,started?moon.intensity/.77:1);
    renderWorld(now,tx,tz);
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

/* ================= boot ================= */
Promise.all([
  loadMap(),
  loadBlocks().catch((e) => {
    blocks.clear();
    console.warn(e);
  })
])
  .then(function ([m]) {
    if (m.demo) blocks.clear();
    if (!m.demo) {
      applyHeights(m);
      for (const p of [...m.labels, ...m.junctions]) {
        if (/^east jail road chowk$/i.test(p[0])) p[0] = 'East Jail Road Chowk';
        if (/^karmtoli chock$/i.test(p[0])) p[0] = 'Karamtoli Chowk';
        if (/^milan chowk$/i.test(p[0]) && Math.hypot(p[1]-2232,p[2]+3610)<20) p[0]='Plaza Chowk Road';
        if (/^Nirmal( Mahto)? Chowk$/i.test(p[0])) p[0] = 'Jail More Chowk';
        if (/^radium road$/i.test(p[0])) {
          p[0] = 'Radium Road';
          if (Math.hypot(p[1]-1659.9,p[2]+3900)<2) {
            p[1]=1538.2;
            p[2]=-3932.7;
            p[3]=-1.57;
          }
        }
        if (/^kanke road$/i.test(p[0])) p[0]='Kanke Road';
        if (/^circular road$/i.test(p[0]) && p[1] < 2500) p[0] = 'Lalpur Road';
      }
      const plaza = ['Plaza Chowk', 2226.9, -2999.7];
      addChowks(m);
      m.labels.push([...plaza, null], ['Plaza Chowk Road',2202,-3297,1.26], ['Radium Road',1534,-4050,-1.5],
        ['Lalpur Road',2570,-3440,0.6], ['Harmu Road',543,-3683,-1],
        ['Ratu Road',475,-3886,0.18], ['Kanke Road',638,-4300,-1.4]);
      for (let [i, use] of Object.entries(buildingUses)) if (m.buildings[i]) m.buildings[i].use = use;
      if (m.buildings[1407] && contourFixes[1407]) m.buildings[1407][1] = contourFixes[1407];
      // The OSM snapshot includes mapped service lanes passing through 23 footprints.
      for (let [i, p] of Object.entries(buildingContours)) if (m.buildings[i]) m.buildings[i][1] = p;
      m.buildings = m.buildings.filter((b) => b[1].length >= 6);
    }
    applyPlan(m);
    prepare(m);
    ratuWayfinding(m);
    loadSurvey(m);
    if (!m.demo) {
      applySurveyLabels(localNames);
      addStreetLabels(localNames, segs);
    }
    if (!blocks.size) addFillBuildings(m);
    reserveSites(m);
    districtDetails(m);
    if(!m.demo){
      metroShops();
      for (const shop of facingShops) {
        const key=ck(Math.floor((shop.x0+shop.x1)/(2*CH)),Math.floor((shop.z0+shop.z1)/(2*CH)));
        if(!bmap.has(key)) bmap.set(key,[]);
        bmap.get(key).push(shop);
        decoded.delete(key);
      }
      if(!flat) gardenEdges(m);
    }
    pumps(m);
    roadGuides(m);
    if(!m.demo) missionRouter=roadRouter(segs.values(),nearby);
    trafficRings.push(...squares.filter(q=>q.syntheticRing));
    squares.forEach(installSignals);
    setupPlaces();
    if (!m.demo && !flat) {
      sites.forEach((s) => buildSite(s));
      for (let q of squares) if (q.statue) buildSite(q.statue, true);
    }
    var start = m.demo ? places[0] || { x: 0, z: 0 } : { x: 1595.2, z: -3861 }; // Kutchery Chowk, same anchor as localNames
    var r = nearestRoad(start.x, start.z, 200);
    spawn = { x: r ? r.x : start.x, z: r ? r.z : start.z };
    P.x = spawn.x;
    P.z = spawn.z;
    P.mesh.position.set(P.x, 0, P.z);
    // Build the nearest 3x3 cells first, then stream remaining rings per frame.
    updateChunks(spawn.x, spawn.z, 18);
    if (m.demo) $('demo').hidden = false;
    else if (!blocks.size) {
      $('demo').hidden = false;
      $('demo').textContent = 'Building download unavailable · simplified neighbourhoods';
    }
    releaseExtraActors();
    setupStartChowks(m);
    cityLoaded=true;
    $('play').disabled=$('resumeCity').disabled=$('signin').inert;
    updateStartAction();
    $('loader').textContent = m.demo
      ? 'Demo streets loaded'
      : flat
        ? 'WebGL unavailable · 2D mode'
        : 'Traffic and pedestrians ready';
    // Join only after choosing a profile and entering the city.
    window.__rw = {
      get camera() {
        return camera;
      },
      get current() {
        return current;
      },
      get ride() {
        return ride;
      },
      get cockpit() {
        return cockpit;
      },
      get jump() {
        return jumpY;
      },
      get yaw() {
        return yaw;
      },
      get quality() {
        return quality;
      },
      pickups,
      life,
      squares, nextSquare, junctionExits,
      boardBins,
      sites,
      deck,
      blockVehicle,
      actors: actors,
      P: P,
      car: car,
      others: others,
      net: net,
      teleport: teleport,
      begin: begin,
      get mode() {
        return mode;
      },
      map: function () {
        return MAP;
      },
      chunks: chunks
    };
  })
  .catch((error) => {
    console.error('City startup failed', error);
    $('loader').textContent = 'City data unavailable. Reload to try again.';
    releaseExtraActors();
    $('play').disabled = false;
    $('play').textContent = 'Reload game';
    $('play').removeEventListener('click', begin);
    $('play').onclick = () => location.reload();
  });
