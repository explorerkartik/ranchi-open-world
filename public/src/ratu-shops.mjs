// Way numbers refer to the bundled survey. Storefront offsets are approximate.
export const deshpran = 'DESHPRAN GALI';
export const freshWay = 4262, deshpranWay = 3457, shaniWay = 14249;
export function ratuShops(roads) {
  const north = roads[freshWay]?.[2], south = roads[deshpranWay]?.[2];
  if (!north || !south || Math.hypot(north[0]+487.2,north[1]+4031.2)>5 ||
      Math.hypot(south.at(-2)+485.3,south.at(-1)+4013)>5) return [];
  function shop(brand, x, z, side) {
    const pts = [];
    for (const [u,v] of [[-5,0],[5,0],[5,7],[-5,7]]) {
      pts.push(x+.976*u-.216*side*v,z+.216*u+.976*side*v);
    }
    const xs=pts.filter((_,i)=>i%2===0), zs=pts.filter((_,i)=>i%2);
    return {brand,pts,metro:true,h:5.8,t:2,use:3,x0:Math.min(...xs),x1:Math.max(...xs),
      z0:Math.min(...zs),z1:Math.max(...zs),x,z};
  }
  return [shop('Reliance Fresh',north[0]-13,north[1]-12,-1),
          shop('Bihari Lal Collection',south.at(-2)-17,south.at(-1)+6,1)];
}
