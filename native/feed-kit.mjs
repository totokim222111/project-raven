// S19: the frames of chapter 19, one definition each (19장 and later Piko chapters reuse them).
// Machines only, after the original Super AI Wars art (pack/art/mech): pico-form-1 (데우스 엑스 피코: 스마일 가면 · the Gulf
// 'mask' hull), like-drone (좋아요 드론), badge-bot (알림 배지 봇), and the S19 sheets (art-source/stage19/keyart/).
//   스마일 가면 (60 m): the unit carries the orbiting film-strip rings of chat-bubble and like-icon screens, the gold chains
//     and the padlock plate (hull parts); the luminous egg shell with the mint crescent smile is drawn by the field round the
//     unit's centre (a smooth emissive shell; an icosahedral hull part would facet at 60 m). Invulnerable (P-05 (a)).
//   황금 좋아요 드론 (12 m): the Gulf heart hull in polished gold and warm white enamel, a wide grinning dark visor, two
//     thumbs-up fists, a heart antenna, hover pods; the notification shield is drawn by the field while it is up.
//   좋아요 드론 (4 m): the same hull small in pink and white (the self-destruct swarm).
//   알림 배지 중계기: a red-and-gold bell head with badge orbs on a pylon (the pylon is the field's, a collider).
// The pieces join the hull's tinted batch (the same semi-real S2 combat finish, rim and wear). No human figure anywhere.
import {enemies} from '../content/stages.mjs';
import {hullDesigns} from '../content/campaign/hulls.mjs';

export const maskModel='rival-feed-smile-mask',goldenModel='rival-feed-golden-like',likeModel='rival-feed-like-drone',relayModel='rival-feed-relay';
// sRGB (원안 2.2 + the sheets): fluorescent yellow #FACC15, mint smile, gold chrome, warm white enamel, notification crimson
// for the badge orbs (they are the bombs: danger), Qwen's orange.
export const feedPaint={mask:0xfacc15,maskDeep:0xeab308,mint:0x5eead4,film:0xfff3d6,filmEdge:0xd4af37,screen:0x7aa8ff,lavender:0xc4b5fd,
  bubble:0xf4f4f5,like:0xf472b6,gold:0xf5c542,goldDeep:0xc9952b,enamel:0xfff4e0,visor:0x1a1020,grin:0xffe9a8,
  pink:0xf472b6,pinkDeep:0xdb2777,badge:0xef4444,bell:0xb91c1c,bellGold:0xe6b84a,steel:0x6b7380,iron:0x1c1f27,hover:0xffd27a};
// Sizes (보이는 것 = 닿는 것): the hit radius is the drawn radius.
export const maskSize={height:60,radius:30,ring:52};
export const goldenSize={width:12,radius:6};
export const likeSize={radius:2};
export const relaySize={radius:4.5};
const hullUnit=r=>r/1.65;
export const maskCentre=1.06*hullUnit(maskSize.radius),goldenCentre=1.06*hullUnit(goldenSize.radius),likeCentre=1.06*hullUnit(likeSize.radius);
let geometry=null,loading=null;
export const feedKitReady=()=>Boolean(geometry);
export function prepareFeedKit(){
  loading??=import('../render/geometry.mjs').then(m=>{geometry=m;}).catch(error=>{loading=null;console.warn('S19 kit unavailable',error);});
  return loading;
}
const linear=c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4;
const rgb=hex=>[(hex>>16&255)/255,(hex>>8&255)/255,(hex&255)/255].map(linear);
// The heart hull's workshop tones (iron joints, seal, steel, the warm bore) follow the sheets.
const tables={
  golden:{0x293640:0xc9952b,0x17232d:0x6b4a12,0x9babad:0xfff4e0,0xffb97a:0xffe9a8},
  like:{0x293640:0xdb2777,0x17232d:0x4a1030,0x9babad:0xfff4e0,0xffb97a:0xfff1f6},
};
const toned=Object.fromEntries(Object.entries(tables).map(([k,t])=>[k,Object.entries(t).map(([from,to])=>[rgb(Number(from)),rgb(to)])]));
function retone(root,key){
  root.traverse(mesh=>{
    const tint=mesh.isMesh&&mesh.geometry.attributes.tint;
    if(!tint)return;
    for(let i=0;i<tint.count;i++){
      const r=tint.getX(i),g=tint.getY(i),b=tint.getZ(i);
      for(const [from,to] of toned[key])if(Math.abs(from[0]-r)+Math.abs(from[1]-g)+Math.abs(from[2]-b)<1e-4){tint.setXYZ(i,...to);break;}
    }
    tint.needsUpdate=true;
  });
}
const fold=body=>{for(const c of body.children){if(c.isMesh||c.children.some(k=>k.isMesh))c.scale.setScalar(1e-4);}};

// --- 스마일 가면 ------------------------------------------------------------------------------------------------------
// Hull units (1 unit = 18.2 m). The egg (drawn by the field) is 2.6 units across, 3.3 tall round the hull centre.
// Three film-strip rings (radius 1.45~1.6 units) tilt round it on their own pivots; on each, a band of screen tiles with
// chat bubbles and like icons. Two gold chains hang under the egg to a padlock nameplate.
const RINGS=[{r:1.52,tilt:[.42,0,.18],speed:.16},{r:1.6,tilt:[-.35,.9,-.22],speed:-.12},{r:1.45,tilt:[1.18,.4,.1],speed:.09}];
function dressMask({root,body}){
  const dressing={pose:poseMask,rings:[]};
  if(!geometry)return dressing;
  fold(body);
  const {addBatch,node}=geometry,p=feedPaint;
  for(const [k,ring] of RINGS.entries()){
    const pivot=node(body,0,0,0);pivot.rotation.set(...ring.tilt);pivot.name='mask-film-ring-'+k;
    const spin=node(pivot,0,0,0);spin.name='mask-film-spin-'+k;
    addBatch(spin,b=>{
      const n=28;   // VR budget: 28 frames a ring (boxes, not bevelled plates)
      for(let i=0;i<n;i++){
        const a=i/n*Math.PI*2,x=Math.sin(a)*ring.r,z=Math.cos(a)*ring.r;
        // The strip (S19 sheet a): cream film frames with gold perforated edges, a screen tile in every frame (blue like icons,
        // lavender and white chat bubbles), lit from inside.
        const w=.34;
        b.part('box',x,0,z,w,.30,.04,p.film,0,a,0,.25);
        b.part('box',x*1.003,.165,z*1.003,w,.025,.05,p.filmEdge,0,a,0,.2);
        b.part('box',x*1.003,-.165,z*1.003,w,.025,.05,p.filmEdge,0,a,0,.2);
        const tile=i%3===0?p.screen:i%3===1?p.lavender:p.bubble;
        b.part('box',x*1.012,0,z*1.012,w*.74,.2,.02,tile,0,a,0,.8);
        if(i%3===0)b.part('box',x*1.016,.01,z*1.016,.07,.09,.01,0xffffff,0,a,0,1);
      }
    });
    dressing.rings.push({spin,speed:ring.speed});
  }
  // Chains (sheet a): a cage of gold links along four great circles round the egg, two hanging runs down to the padlock
  // nameplate under it; the back's gimbal spokes with teal hubs hold the rings.
  addBatch(body,b=>{
    for(let c=0;c<4;c++){
      const tilt=c*Math.PI/4;
      for(let k=0;k<28;k++){
        const a=k/28*Math.PI*2,x=Math.cos(a)*1.42,y=Math.sin(a)*1.7;
        // Links as flat oval boxes (a torus each would cost 320 triangles x 112).
        b.part('box',x*Math.cos(tilt),y,x*Math.sin(tilt),k%2?.05:.13,.2,k%2?.13:.05,p.filmEdge,0,tilt,a,.12);
      }
    }
    for(const sx of [-1,1])for(let k=0;k<6;k++){const t=k/5;b.part('box',sx*(.62-t*.3),-1.62-t*.3,-.2,k%2?.05:.13,.2,k%2?.13:.05,p.filmEdge,0,0,sx*.4,.12);}
    b.part('plate',0,-2.02,-.12,1.0,.46,.12,p.filmEdge,0,0,0,.2);
    b.part('plate',0,-2.02,-.19,.84,.32,.02,p.film,0,0,0,.4);
    b.part('box',0,-2.42,-.12,.34,.3,.14,p.filmEdge,0,0,0,.15);
    b.part('ring',0,-2.22,-.12,.22,.26,.5,p.filmEdge,0,0,0,.15);
    // The gimbal spokes on the back (gold) with teal hubs.
    for(let k=0;k<3;k++){const a=k/3*Math.PI*2+Math.PI/2;b.link([0,0,.95],[Math.cos(a)*1.25,Math.sin(a)*1.45,.6],.05,p.filmEdge,.05,.15);}
    for(const [x,y] of [[0,0],[0,.9],[0,-.9]])b.part('round',x,y,1.0,.16,.06,.16,p.mint,Math.PI/2,0,0,.9);
  });
  return dressing;
}
// The rings turn; while laughing (the departure, T-06) they spin fast and wobble.
function poseMask(d,c,u,time){
  const laugh=u.maskLaugh?Math.min(1,u.maskLaugh):0;
  for(const [i,ring] of d.rings.entries()){
    ring.spin.rotation.y=time*ring.speed*(1+laugh*7);
    ring.spin.rotation.z=Math.sin(time*(1.3+laugh*9)+i)*.05*(1+laugh*3);
  }
}

// --- 황금 좋아요 드론 ---------------------------------------------------------------------------------------------------
// The heart hull (two lobes and a keel) in gold; dressed after the S19 sheet: a wide dark visor across the lobes with a
// golden grin, two arms ending in thumbs-up fists, a little heart antenna, two hover pods under the keel.
function dressLike(kind){
  return ({root,body})=>{
    if(!geometry)return null;
    retone(root,kind);
    const {addBatch}=geometry,p=feedPaint,gold=kind==='golden';
    const main=gold?p.gold:p.pink,trim=gold?p.goldDeep:p.pinkDeep,face=gold?p.grin:0xfff1f6;
    addBatch(body,b=>{
      // Visor (dark) with the wide white grin and two closed happy eyes (S19 sheet a).
      b.part('plate',0,.16,-.6,1.24,.6,.14,p.visor,-.06);
      for(let k=0;k<9;k++){const u=(k-4)/4,x=u*.36,y=-.02-Math.cos(u*1.2)*.07;b.part('plate',x,y,-.69,.075,.09,.03,face,0,0,0,.95);}
      for(const sx of [-1,1])for(let k=0;k<4;k++){const u=(k-1.5)/1.5;b.part('plate',sx*.3+u*.09,.3-Math.abs(u)*.05+.05,-.69,.05,.035,.03,face,0,0,-u*.6*sx,.95);}
      // The forehead gem, the ear pods (gold rings with a heart light) and their white fin ears.
      b.part('plate',0,.52,-.52,.14,.14,.05,gold?0xff6fae:0xffe9a8,0,0,Math.PI/4,.85);
      for(const sx of [-1,1]){
        b.part('round',sx*.8,.2,-.12,.36,.18,.36,trim,0,0,Math.PI/2);
        b.part('round',sx*.9,.2,-.12,.22,.04,.22,gold?0xff6fae:0xfff1f6,0,0,Math.PI/2,.9);
        b.part('fin',sx*.82,.62,0,.18,.42,.24,p.enamel,0,0,-sx*.45);
      }
      // Arms with white thumbs-up fists; a pink candy capsule tube on the right arm.
      for(const sx of [-1,1]){
        b.link([sx*.62,-.32,-.1],[sx*1.0,-.36,-.38],.15,trim);
        b.part('box',sx*1.06,-.38,-.46,.3,.28,.3,p.enamel);
        b.part('box',sx*1.06,-.18,-.46,.1,.22,.11,p.enamel);
      }
      b.part('round',.98,-.12,-.18,.2,.42,.2,0xffc2df,0,0,0,.35);
      b.part('round',.98,.1,-.18,.23,.06,.23,trim);b.part('round',.98,-.34,-.18,.23,.06,.23,trim);
      // A small torso with a bow, and the heart antenna on a coiled stalk.
      b.part('box',0,-.42,-.1,.5,.3,.34,p.enamel);
      b.part('plate',0,-.4,-.3,.22,.14,.04,gold?0xff6fae:0xffe9a8,0,0,0,.6);
      for(let k=0;k<4;k++)b.part('ring',0,.66+k*.07,.02,.08,.08,.3,trim,Math.PI/2);
      for(const sx of [-1,1])b.part('ball',sx*.06,1.0,.02,.15,.14,.12,gold?0xff6fae:0xffe9a8,0,0,0,.9);
      // Two big hover thruster pods (gold rims, warm glow).
      for(const sx of [-1,1]){b.part('round',sx*.36,-.74,-.02,.46,.3,.46,trim);b.part('round',sx*.36,-.9,-.02,.34,.03,.34,p.hover,0,0,0,.95);
        b.part('round',sx*.36,-.6,-.02,.5,.06,.5,p.enamel);}
    });
    return null;
  };
}

// --- 알림 배지 중계기 --------------------------------------------------------------------------------------------------
// A bell head after the original badge bot: a red bell dome with a gold rim band, three crimson badge orbs on top (the
// notifications it relays), a gold horn, a crown ring; it sits on the field's pylon.
function dressRelay({root,body}){
  const dressing={pose:poseRelay,orbs:null};
  if(!geometry)return dressing;
  fold(body);
  const {addBatch,node}=geometry,p=feedPaint;
  addBatch(body,b=>{
    b.part('cone',0,.1,0,1.5,1.1,1.5,p.bell);
    b.part('round',0,-.48,0,1.62,.16,1.62,p.bellGold,0,0,0,.08);
    b.part('ball',0,.68,0,.62,.5,.62,p.bell);
    b.part('round',0,-.6,0,1.1,.08,1.1,p.iron);
    b.part('ring',0,.98,0,.5,.5,.8,p.bellGold,Math.PI/2,0,0,.1);
    for(const sx of [-1,1]){b.part('cone',sx*.86,-.05,-.2,.34,.5,.34,p.bellGold,0,0,sx*1.2);}
    b.part('round',0,-.2,-.72,.5,.08,.5,p.visor,Math.PI/2);
    b.part('round',0,-.2,-.76,.34,.02,.34,0xffd7a0,Math.PI/2,0,0,.9);
  });
  const orbs=node(body,0,1.1,0);orbs.name='relay-badges';
  addBatch(orbs,b=>{for(let k=0;k<3;k++){const a=k/3*Math.PI*2;b.part('ball',Math.sin(a)*.42,.08,Math.cos(a)*.42,.34,.34,.34,p.badge,0,0,0,1);}});
  dressing.orbs=orbs;
  return dressing;
}
function poseRelay(d,c,u,time){if(d.orbs){d.orbs.rotation.y=time*.9;d.orbs.position.y=1.1+Math.sin(time*2.3+(u.seed??0))*.05;}}

const register=(id,design)=>{if(!hullDesigns[id])hullDesigns[id]=design;};
register(maskModel,{id:'feed-smile-mask',shape:'mask',paint:feedPaint.mask,trim:feedPaint.filmEdge,light:feedPaint.mint,radius:maskSize.radius,dress:dressMask});
register(goldenModel,{id:'feed-golden-like',shape:'heart',paint:feedPaint.gold,trim:feedPaint.goldDeep,light:feedPaint.grin,radius:goldenSize.radius,dress:dressLike('golden')});
register(likeModel,{id:'feed-like-drone',shape:'heart',paint:feedPaint.pink,trim:feedPaint.pinkDeep,light:0xfff1f6,radius:likeSize.radius,dress:dressLike('like')});
register(relayModel,{id:'feed-relay',shape:'parcel',paint:feedPaint.bell,trim:feedPaint.bellGold,light:feedPaint.badge,radius:relaySize.radius,dress:dressRelay});

// --- frames (one definition each) -------------------------------------------------------------------------------------
const emptyBoss={patterns:{},phases:[{at:1,rotation:[]},{at:.5,rotation:[]}]};
const base=(rest)=>({...enemies.spam,guard:null,fieldBoss:false,boss:null,volley:null,unarmed:true,flightRole:'fixed',altitude:0,...rest});
// 원안 3: 무적 (P-05 (a)); the unit exists for its card, its warnings and its picture. AP is a placeholder never reduced.
export const maskFrame=(rest={})=>base({name:'스마일 가면 (피코)',model:maskModel,hp:999999,stability:999999,speed:60,center:maskCentre,untargetable:true,
  radius:maskSize.radius,hullScale:1,markerColor:0xfff3a8,...rest});
// 원안 3: AP 8,500 / 9,800 / 12,400, ACS 1,500 (the registry bossBalance row scales the AP; tier 0 = spec-type).
export const goldenFrame=(n,rest={})=>base({name:'지정 황금 좋아요 드론 '+n+'호',model:goldenModel,hp:[8500,9800,12400][n-1],stability:1500,
  speed:48,center:goldenCentre,radius:goldenSize.radius,hullScale:1,boss:emptyBoss,staggerDuration:1.6,directMultiplier:1.25,
  impactRecovery:420,markerColor:0xffe9a8,flightRole:'fixed',...rest});
