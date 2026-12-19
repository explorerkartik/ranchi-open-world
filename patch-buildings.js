// Adds automatic buildings along roads where OpenStreetMap has none.
// Run from the ranchi-world folder:   node patch-buildings.js
const fs = require('fs');
const path = require('path');
const FILE = path.join(__dirname, 'public', 'index.html');
if (!fs.existsSync(FILE)) { console.log('public\\index.html nahi mila. Is file ko ranchi-world folder mein rakh ke chala.'); process.exit(1); }
let s = fs.readFileSync(FILE, 'utf8');
if (s.includes('function addFillBuildings')) { console.log('Ye patch pehle hi lag chuka hai.'); process.exit(0); }
fs.writeFileSync(FILE + '.bak2', s);

const FILL = `function addFillBuildings(m){
  if(m.demo)return;
  var LIM=3400,STEP=24,MAXB=60000,occ=new Set(),rg=mulberry(77),added=0;
  function cells(x0,x1,z0,z1,fn){
    var i0=Math.floor(x0/8),i1=Math.floor(x1/8),j0=Math.floor(z0/8),j1=Math.floor(z1/8);
    for(var i=i0;i<=i1;i++)for(var j=j0;j<=j1;j++)if(fn(i+','+j))return true;
    return false;
  }
  function mark(x0,x1,z0,z1){cells(x0,x1,z0,z1,function(k){occ.add(k);return false;});}
  function taken(x0,x1,z0,z1){return cells(x0,x1,z0,z1,function(k){return occ.has(k);});}
  bmap.forEach(function(l){l.forEach(function(b){mark(b.x0,b.x1,b.z0,b.z1);});});
  for(var ri=0;ri<m.roads.length&&added<MAXB;ri++){
    var r=m.roads[ri],cls=r[0],p=r[2];
    if(r[1]||cls<1)continue;
    var half=ROADW[cls]/2;
    for(var i=0;i+3<p.length&&added<MAXB;i+=2){
      var x1=p[i],z1=p[i+1],dx=p[i+2]-x1,dz=p[i+3]-z1,L=Math.sqrt(dx*dx+dz*dz);
      if(L<8)continue;
      var tx=dx/L,tz=dz/L,nx=-tz,nz=tx;
      for(var s=STEP/2;s<L&&added<MAXB;s+=STEP){
        var cx=x1+tx*s,cz=z1+tz*s;
        if(Math.abs(cx)>LIM||Math.abs(cz)>LIM)continue;
        for(var sd=-1;sd<=1;sd+=2){
          var w=9+rg()*8,d=8+rg()*8,t=Math.floor(rg()*5),h=cls<=2?10+rg()*22:6+rg()*9;
          var sb=half+3+rg()*4+d/2,bx=cx+nx*sd*sb,bz=cz+nz*sd*sb,hw=w/2,hd=d/2;
          var ax=bx+tx*hw+nx*hd,az=bz+tz*hw+nz*hd,bx2=bx-tx*hw+nx*hd,bz2=bz-tz*hw+nz*hd;
          var ccx=bx-tx*hw-nx*hd,ccz=bz-tz*hw-nz*hd,dx2=bx+tx*hw-nx*hd,dz2=bz+tz*hw-nz*hd;
          var x0=Math.min(ax,bx2,ccx,dx2),xe=Math.max(ax,bx2,ccx,dx2),z0=Math.min(az,bz2,ccz,dz2),ze=Math.max(az,bz2,ccz,dz2);
          if(taken(x0,xe,z0,ze))continue;
          if(inWater(bx,bz))continue;
          var nr=nearestRoad(bx,bz,sb+2);
          if(nr&&nr.d<sb-2.5)continue;
          var bad=false,cxs=[ax,bx2,ccx,dx2],czs=[az,bz2,ccz,dz2];
          for(var q=0;q<4&&!bad;q++){var nq=nearestRoad(cxs[q],czs[q],6);if(nq&&nq.d<4.5)bad=true;}
          if(bad)continue;
          var k=ck(Math.floor(bx/CH),Math.floor(bz/CH)),l=bmap.get(k);
          if(!l){l=[];bmap.set(k,l);}
          l.push({h:h,pts:[ax,az,bx2,bz2,ccx,ccz,dx2,dz2],t:t,x0:x0,x1:xe,z0:z0,z1:ze});
          mark(x0,xe,z0,ze);added++;
        }
      }
    }
  }
  console.log('fill buildings added: '+added);
}
`;

let n = 0;
const a = s.indexOf('function inPoly(');
if (a < 0) console.log('NAHI MILA: function inPoly');
else { s = s.slice(0, a) + FILL + s.slice(a); n++; console.log('OK: fill buildings function'); }
const call = 'prepare(m);setupPlaces();';
if (!s.includes(call)) console.log('NAHI MILA: ' + call);
else { s = s.replace(call, 'prepare(m);addFillBuildings(m);setupPlaces();'); n++; console.log('OK: boot call'); }
fs.writeFileSync(FILE, s);
console.log('\nHo gaya (' + n + ' badlav). Purani file public\\index.html.bak2 mein safe hai.');
