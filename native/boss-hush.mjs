// A headline boss enters on silence. Score and deck drop out first and the hull reads as a
// silhouette. Light, name and theme then land on one beat, and the first line waits for it.
// The clock runs with the sortie step, so a pause or a film cannot split the parts.
import {missionScore} from '../engine/mission-score.mjs';
import {center,clamp,wallEntry} from '../engine/space.mjs';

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
// Two framings, cut on the beat. In the dark: a long lens close under the head, so only the lamps read against
// the sky. With the light: the whole machine from below, weapons in, standing off to one side of its own name.
// sun: where the chapter's light comes from. The camera takes the flank it rakes across.
export function entranceCamera(r,f,sun){
  const u=f.unit,o=center(u),tall=u.spec.giant?Math.max(u.radius*2.2,u.center*1.7):2*u.center;
  const face=Math.atan2(r.actor.x-u.x,-(r.actor.z-u.z)),age=r.route.hush.age;
  const glare=sun?Math.atan2(sun.x,-sun.z)-face:-.9,offset=a=>Math.abs(Math.abs(Math.atan2(Math.sin(glare-a),Math.cos(glare-a)))-.95);
  const place=(turn,distance,drop,shift,rise,fov)=>{
    const a=face+turn,sx=Math.sin(a),sz=-Math.cos(a);
    // shift moves the aim to the viewer's left, so the machine stands on the right.
    // The key comes over the shoulder on the name's side, high, and swells with the beat.
    const kx=sx*.62-sz*.70,kz=sz*.62+sx*.70,since=age-hushSeconds,w=since<0?0:1.15+.9*Math.exp(-since*5.2);
    return {x:o.x+sx*distance,y:Math.max(2,o.y-drop),z:o.z+sz*distance,aim:{x:o.x-sz*shift,y:o.y+rise,z:o.z+sx*shift},fov,
      key:{x:kx*.80,y:.60,z:kz*.80,w}};
  };
  // The flank is settled once a scene: the one the light favours, unless a building stands in the way.
  const h=r.route.hush,settled=h.flank?.id===u.id?h.flank:h.flank={id:u.id,...pickFlank(r.stage,o,tall,face,offset(-.55)<offset(.55)?-1:1)};
  const {side,wide,high}=settled;
  if(age<hushSeconds){
    const p=age/hushSeconds;
    return place(side*(.34-.05*p),tall*(1.62-.10*p),tall*.52,tall*.05,tall*.25,24);
  }
  const p=clamp((age-hushSeconds)/2.3,0,1),q=1-(1-p)**2.6;
  return place(side*(wide+.10-.20*q),tall*(2.34+.20*q),tall*(high-.05*q),tall*.27,tall*.05,31);
}
function pickFlank(stage,o,tall,face,favoured){
  let best=null;
  for(const high of [.54,.1,-.5])for(const wide of [.64,.36,1.0,1.4])for(const side of [favoured,-favoured]){
    let blind=0;
    for(const [turn,reach] of [[wide+.10,2.34],[wide-.10,2.54]]){
      const a=face+side*turn,eye={x:o.x+Math.sin(a)*tall*reach,y:Math.max(2,o.y-tall*(high-.03)),z:o.z-Math.cos(a)*tall*reach};
      for(const [x,y] of [[0,0],[0,.36],[0,-.3],[-.3,.1],[.3,.1]])
        if(wallEntry(eye,{x:o.x+Math.cos(a)*x*tall,y:Math.max(.5,o.y+y*tall),z:o.z+Math.sin(a)*x*tall},stage)<1)blind++;
    }
    if(!blind)return {side,wide,high};
    if(!best||blind<best.blind)best={side,wide,high,blind};
  }
  return best;
}
// Seconds since the beat, for the name card. Null outside a hushed entrance.
export const sinceBeat=r=>filmed(r)?r.route.hush.age-hushSeconds:null;
