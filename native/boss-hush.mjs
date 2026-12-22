// A headline boss enters on silence. Score and deck drop out first and the hull reads as a
// silhouette. Light, name and theme then land on one beat, and the first line waits for it.
// The clock runs with the sortie step, so a pause or a film cannot split the parts.
import {missionScore} from '../engine/mission-score.mjs';
import {center,clamp} from '../engine/space.mjs';

export const hushSeconds=.72,lineSeconds=1.66;
// Named pilots with a hot temper take theme B, the composed ones A, the giants their own.
const fiery=new Set(['muse','midjourney','sd','grok','llama','koala','koala2','vicuna','minimax']);
const present=u=>u.hp>0&&!u.departed&&!u.departing&&u.faction==='enemy';
const lead=(spec,radius)=>!!spec?.boss&&(!!spec.ace||!!spec.giant||radius>3.4);
// Line units in boss armour (3.4 m hulls) come in several times a chapter. They keep the plain
// arrival, otherwise the pause stops meaning anything.
export const headline=u=>!!u&&present(u)&&lead(u.spec,u.radius);
const theme=(type,spec)=>spec.giant?'boss-giant':fiery.has(type)?'boss-ace-b':'boss-ace-a';

export function bossTrack(r){
  const u=r.route?.hush?.cast.find(headline)??r.units.find(headline);
  return u?theme(u.type,u.spec):null;
}
// Loaded with the chapter: a theme that is still downloading would miss its own entrance.
export function bossTracks(r){
  const found=new Set();
  for(const wave of r.stage.waves??[])for(const u of wave.units){
    const spec=r.stage.enemies[u.type];
    if((u.faction??spec?.faction??'enemy')==='enemy'&&lead(spec,u.radius??spec?.radius??0))found.add(theme(u.type,spec));
  }
  return found;
}
export function beginHush(r,units){
  const s=r.route,d=s?.director;
  // A retry has already met this boss.
  if(!d||d.fast)return;
  const heard=d.heard??=new Set(),cast=units.filter(u=>headline(u)&&!heard.has(u.id));
  if(!cast.length)return;
  for(const u of cast)heard.add(u.id);
  s.hush={cast,step:s.step,age:0,hit:false,handed:false};
}
export function tickHush(r,dt){
  const h=r.route?.hush;
  if(!h||h.age>lineSeconds)return;
  h.age+=dt;
  if(h.hit||h.age<hushSeconds)return;
  h.hit=true;
  const u=h.cast.find(headline);
  if(u)r.emit('bossIntro',{id:u.id,pos:center(u),kind:u.spec.giant?'B3':'B2',music:'boss'});
}
export function skipHush(r){
  const h=r.route?.hush;
  if(h&&!h.hit)h.age=hushSeconds;
}
export function scoreCue(r){
  const h=r.route?.hush;
  if(!h||h.handed||r.combatComplete)return null;
  if(!h.hit)return 'silent';
  // Hold the theme until the pilots actually engage, then leave the fight to the field score.
  if(missionScore(r)==='boss'||h.step!==r.route.step||!h.cast.some(headline)){h.handed=true;return null;}
  return 'boss';
}
export const holdsRadio=r=>!!r.route?.hush&&r.route.hush.age<lineSeconds&&r.status==='active'&&!r.combatComplete;
const filmed=r=>{
  const f=r.route?.director?.film;
  return f?.kind==='arrival'&&r.route.hush?.cast.includes(f.unit);
};
// Nothing can hit the pilot inside a film. In live play the warnings still have to carry.
export const deckLevel=r=>!r.route?.hush||r.route.hush.hit||r.combatComplete?1:filmed(r)?.12:.5;
// Everything out to the hull goes dark, the sky behind it does not. {amount, range from the hull}
export function entranceShade(r){
  if(!filmed(r))return null;
  const {film}=r.route.director,amount=1-clamp((r.route.hush.age-hushSeconds)/.11,0,1);
  return amount>0?{amount,at:center(film.unit),depth:film.unit.radius*2.1}:null;
}
// Seconds since the beat, for the name card. Null outside a hushed entrance.
export const sinceBeat=r=>filmed(r)?r.route.hush.age-hushSeconds:null;
