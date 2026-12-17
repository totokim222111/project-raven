// Shared cam profile. Angles use +Z as the bow and +Y as the spindle.
export const magnification=1.22;
export const spindle={x:0,y:39,z:-16,r:21.3};
export const pitch=Math.PI/16;
const clamp=t=>Math.max(0,Math.min(t,1));
const ease=t=>(t=clamp(t),t*t*(3-2*t));
export function indexCam(u,t){
  const a=u.duelCombat?.attack;
  if(a?.key==='barrage')return ease((t-a.at+.95)/.68);
  return 1-ease((t-(u.volleyTime??-99)-.23)/.78);
}
export const latitude=i=>(i-3)*.31;
export function racePose(i,t,lock){
  const theta=t*(i%2?-1:1)*(.105+.032*i)+i*.79;
  const nearest=Math.round(theta/pitch)*pitch;
  return {spin:theta+(nearest-theta)*lock,slide:(i<3?-1:i>3?1:0)*lock*1.7};
}
export function nozzle(side,rank){
  const angle=side*(rank+1)*pitch;
  const r=spindle.r+.43;
  return {x:r*Math.sin(angle),y:spindle.y,z:spindle.z+r*Math.cos(angle),angle};
}
export function foreTilt(broken){
  return broken?.has('c01-leg-fl')||broken?.has('c01-leg-fr')?.08:0;
}
export const outlet=(u,broken,side,rank)=>worldLink(u,broken,nozzle(side,rank));
export function worldLink(u,broken,v){
  const a=Math.PI-u.yaw,b=foreTilt(broken);
  const z=v.y*Math.sin(b)+v.z*Math.cos(b),y=v.y*Math.cos(b)-v.z*Math.sin(b);
  return {x:u.x+magnification*(v.x*Math.cos(a)+z*Math.sin(a)),y:u.y-(u.crouch??0)+magnification*y,
    z:u.z+magnification*(z*Math.cos(a)-v.x*Math.sin(a))};
}

