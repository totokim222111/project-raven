// S16: the METR kill-switch frames, one definition for chapter 16 and the later METR chapters (17 deletion drones, 23 and
// 27 auditors reuse the family). P-13 (b): the METR family keeps the original Super AI Wars look-alikes.
// METR 킬스위치 부대장 〈지휘관형 감시 기체〉 = the original privacy-auditor (pack/art/mech/privacy-auditor.webp) as a heavy
// commander, after the S16 three-view sheet (art-source/stage16/keyart/stage16-killswitch-sheet.png): the Gulf 'bastion'
// hull (the heavy humanoid with the left shield arm) repainted sterile white ceramic, navy and brushed gold; the layered
// white ceramic helm plates like a judge's ceremonial wig, the gold padlock crest, the sapphire visor slit, balance-scale
// pauldrons, the long armoured navy coat skirt with gold piping and padlock buckles, the folder-shaped document tower
// shield with black redaction bars, the twin-barrel audit railgun with the round magnifying-lens muzzle, the kill-switch
// core in the chest (it glows crimson only while the electronic pulse charges: red is danger), twin back thrusters.
// After the T-06 orbital scan its armour seams carry thin sapphire lines (원안 '장갑 이음새 표시').
// METR 킬스위치 정예기 = the original regulation-drone as a squat heavy surveillance frame: the Gulf 'lens' pod with a navy
// brow visor and one big sapphire camera eye, a blue beacon lamp, the halo ring of gold padlocks, the thick frontal shield
// plate, the EMP lens cannon, twin hover rings.
// 감시 드론 / 호위 삭제 드론: small regulation drones (lens / wing pods) in the same livery.
// The pieces join the hull's tinted batch (the same semi-real S2 combat finish, rim and wear). A dedicated GLB is later
// BOSS-MECH work. No human figure is modelled anywhere.
import {hullDesigns} from '../content/campaign/hulls.mjs';

export const commanderModel='rival-killswitch-commander',eliteModel='rival-killswitch-elite',watchModel='rival-metr-watch',
  eraserModel='rival-metr-eraser';
// sRGB, from the S16 sheet and the originals.
export const metrPaint={ceramic:0xe5e7eb,navy:0x1e2a4a,gold:0xd6a640,iron:0x0d1117,sapphire:0x38bdf8,core:0xdc2626,lens:0x8fd8ff,
  steel:0x9aa3ad,black:0x101418};
let geometry=null,loading=null;
export const killswitchKitReady=()=>Boolean(geometry);
export function prepareKillswitchKit(){
  loading??=import('../render/geometry.mjs').then(m=>{geometry=m;}).catch(error=>{loading=null;console.warn('Killswitch kit unavailable',error);});
  return loading;
}
const glowing=1;
const linear=c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4;
const rgb=hex=>[(hex>>16&255)/255,(hex>>8&255)/255,(hex&255)/255].map(linear);
// The bastion and pod hulls' fixed workshop tones -> the METR livery (iron joints, seal, steel, the warm bore).
const tables={
  commander:{0x293640:0x0d1117,0x17232d:0x0a0d12,0x9babad:0xc9ccd2,0xffb97a:0x8fd8ff,0xffac50:0x38bdf8},
  pod:{0x293640:0x1b2238,0x17232d:0x0a0d12,0xffb97a:0x8fd8ff},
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
// A gold padlock: the body plate, the shackle ring, the keyhole.
function padlock(b,x,y,z,s,ry=0,col=metrPaint.gold){
  b.part('plate',x,y,z,.62*s,.5*s,.16*s,col,0,ry);
  b.part('ring',x,y+.36*s,z,.44*s,.44*s,.12*s,col,0,ry,0);
  b.part('plate',x,y-.02*s,z-.09*s*Math.cos(ry),.1*s,.2*s,.04*s,metrPaint.black,0,ry);
}
// The balance scales: a post on a foot, the beam, two pans hanging on V chains (read as scales, not a face).
function scales(b,x,y,z,s,ry=0){
  const p=metrPaint,c=Math.cos(ry),sn=-Math.sin(ry);
  const at=(dx,dy)=>[x+dx*s*c,y+dy*s,z+dx*s*sn];
  b.part('plate',x,y+.02*s,z,.07*s,.56*s,.05*s,p.gold,0,ry);
  b.part('plate',x,y-.26*s,z,.3*s,.06*s,.05*s,p.gold,0,ry);
  b.part('plate',x,y+.24*s,z,.72*s,.05*s,.05*s,p.gold,0,ry);
  b.part('ball',...at(0,.3),.09*s,.09*s,.05*s,p.gold);
  for(const j of [-1,1]){
    for(const k of [-1,1])b.link(at(j*.34,.24),at(j*.34+k*.1,-.04),.018*s,p.gold,.01*s);
    b.part('plate',...at(j*.34,-.06),.28*s,.06*s,.05*s,p.gold,0,ry);
  }
}
function dressCommander({root,body,joints,limbs}){
  const d={core:null,seams:null,shield:null,gun:null,pose:poseCommander};
  if(!geometry)return d;
  retone(root,'commander');
  const {addBatch,node}=geometry,p=metrPaint;
  addBatch(body,b=>{
    // The layered white ceramic helm plates (the judge's wig), edged in gold, four tiers flaring out to the shoulders
    // (sheet), the navy crown band front to back; the big gold padlock crest; the sapphire chevron visor and ear lamps.
    for(let k=0;k<4;k++){
      const y=1.98-k*.24,w=1.36+k*.3,dz=.1+k*.07;
      b.part('round',0,y,.12+dz,w,.3,1.24+k*.2,p.ceramic);
      b.part('round',0,y-.15,.12+dz,w+.06,.06,1.3+k*.2,p.gold);
    }
    b.part('plate',0,2.16,.16,.42,.16,1.5,p.navy);
    b.part('plate',0,2.0,-.48,.5,.6,.1,p.navy);
    padlock(b,0,1.86,-.58,.86);
    b.part('plate',0,1.32,-.64,1.02,.22,.12,p.black);
    for(const j of [-1,1])b.part('plate',j*.2,1.34,-.71,.42,.07,.04,p.sapphire,0,0,j*-.32,glowing);
    for(const j of [-1,1]){b.part('round',j*.7,1.36,-.26,.36,.16,.36,p.gold,0,0,Math.PI/2);b.part('round',j*.78,1.36,-.26,.24,.06,.24,p.sapphire,0,0,Math.PI/2,glowing);}
    // Ruff collar (white pleats), the gold chest buckle; the kill-switch core sits in a black ring (lit by the pose).
    for(let k=0;k<5;k++)b.part('fin',(k-2)*.18,.8,-.6,.2,.4,.08,p.ceramic,-.25,0,(k-2)*.18);
    b.part('plate',0,.5,-.6,1.2,.9,.1,p.black);
    for(const j of [-1,1])b.part('plate',j*.6,.5,-.62,.08,.9,.14,p.gold);
    b.part('round',0,.5,-.66,.5,.12,.5,p.black,Math.PI/2);
    b.part('ring',0,.5,-.68,.62,.62,.16,p.gold,0,0,0);
    // The long armoured navy coat skirt to the shins: overlapping plates with gold piping, white pleats down the front,
    // padlock buckles (sheet); flared out over the legs.
    for(let k=0;k<11;k++){
      const a=-2.0+k*.4,top=[Math.sin(a)*.66,-.18,-Math.cos(a)*.54],tip=[Math.sin(a)*1.34,-2.02,-Math.cos(a)*1.02];
      b.link(top,tip,.46,k===5?p.ceramic:p.navy,.09);
      b.link([top[0]*1.03,top[1]-.02,top[2]*1.03-.01],[tip[0]*1.03,tip[1],tip[2]*1.03],.07,p.gold,.025);
    }
    b.part('plate',0,-1.98,-.98,1.3,.07,.1,p.gold);
    b.part('plate',0,-.12,-.62,1.24,.18,.14,p.gold);
    padlock(b,0,-.14,-.72,.42);
    for(const j of [-1,1])padlock(b,j*.78,-1.1,-.86,.34,j*.45);
    // Twin back thrusters (sheet back view).
    for(const j of [-1,1]){b.part('round',j*.36,.42,.66,.42,.8,.42,p.iron,.2);b.part('round',j*.36,.04,.76,.32,.08,.32,p.sapphire,.2,0,0,glowing*.8);}
  });
  // The kill-switch core: dark until the electronic pulse charges (pose lights it crimson).
  const core=node(body,0,.5,-.7);core.name='killswitch-core';
  addBatch(core,b=>{b.part('ball',0,0,0,.34,.34,.14,p.core,0,0,0,glowing);});
  d.core=core;
  // The armour seams the T-06 orbital scan marks: thin sapphire lines over the plate joins (shown after T-06).
  const seams=node(body,0,0,0);seams.name='killswitch-seams';
  addBatch(seams,b=>{
    for(const j of [-1,1]){b.link([j*.92,.9,-.4],[j*.6,-.18,-.62],.035,p.sapphire,.02,glowing);b.link([j*.3,1.1,.62],[j*.5,-.4,.8],.035,p.sapphire,.02,glowing);}
    b.link([-.66,.3,-.66],[.66,.3,-.66],.035,p.sapphire,.02,glowing);
  });
  seams.scale.setScalar(1e-4);d.seams=seams;
  // Balance-scale pauldrons (navy with white rims and the gold scale emblem).
  for(const [i,arm] of joints.entries()){
    const side=i===0?-1:1;
    addBatch(arm,b=>{
      // Big navy dome pauldrons in a heavy gold rim, the gold balance-scale emblem on the outer face (sheet).
      b.part('ball',side*.32,.5,0,1.42,.92,1.44,p.navy);
      b.part('ring',side*.3,.14,0,1.18,1.18,.42,p.gold,0,0,Math.PI/2);
      b.part('round',side*.32,.16,0,1.46,.1,1.48,p.gold);
      scales(b,side*1.02,.5,-.1,.86,Math.PI/2);
      scales(b,side*.4,.56,-.72,.7);
      b.part('plate',side*.7,.0,-.1,.14,.56,.86,p.ceramic,0,0,side*.2);
    });
  }
  // Left: the folder-shaped document tower shield (white face, gold rim and tab, three black redaction bars, a padlock).
  const left=joints[0];
  if(left){
    const shield=node(left,-.36,-.86,-.92);shield.name='killswitch-document-shield';
    addBatch(shield,b=>{
      // The folder-shaped tower shield (sheet): white face in a gold frame, the folder tab on top, two black redaction
      // bars, the big gold padlock low; a navy back.
      const W=2.3,H=3.1;
      b.part('plate',0,0,.02,W,H,.24,p.navy);
      b.part('plate',0,-.02,-.12,W-.26,H-.26,.06,p.ceramic);
      b.part('plate',-.42,H/2+.12,-.08,.96,.3,.2,p.gold);
      for(const [x,y,w,h] of [[0,H/2-.06,W,.12],[0,-H/2+.06,W,.12],[-W/2+.06,0,.12,H],[W/2-.06,0,.12,H]])b.part('plate',x,y,-.06,w,h,.3,p.gold);
      for(const [x,y] of [[-W/2+.18,H/2-.18],[W/2-.18,H/2-.18],[-W/2+.18,-H/2+.18],[W/2-.18,-H/2+.18]])b.part('round',x,y,-.2,.18,.06,.18,p.gold,Math.PI/2);
      for(let k=0;k<2;k++)b.part('plate',0,.62-k*.46,-.17,1.36,.24,.04,p.black);
      padlock(b,.32,-.86,-.2,.86);
      b.part('plate',.7,1.1,-.17,.3,.07,.03,p.sapphire,0,0,0,glowing*.8);
    });
    d.shield=shield;
  }
  // Right: the twin-barrel audit railgun with the round magnifying-lens muzzle clamped by gold padlocks.
  const right=joints[1];
  if(right){
    const gun=node(right,.18,-1.0,-.4);gun.name='killswitch-audit-railgun';
    addBatch(gun,b=>{
      b.part('plate',0,0,-.5,.82,.86,1.2,p.iron);
      for(const j of [-1,1]){b.part('round',j*.22,.06,-1.7,.3,1.9,.3,p.black,Math.PI/2);b.part('round',j*.22,.06,-1.7,.36,.12,.36,p.gold,Math.PI/2);
        b.part('plate',j*.46,.02,-1.2,.06,.22,1.2,p.sapphire,0,0,0,glowing*.6);}
      b.part('plate',0,.44,-1.2,.62,.12,1.6,p.navy);
      b.part('ring',0,.06,-2.72,1.28,1.28,.34,p.gold,0,0,0);
      b.part('round',0,.06,-2.74,1.0,.06,1.0,p.lens,Math.PI/2,0,0,glowing*.75);
      for(const a of [0,Math.PI/2,Math.PI,Math.PI*1.5])padlock(b,Math.sin(a)*.7,.06+Math.cos(a)*.7,-2.72,.3);
    });
    d.gun=gun;
  }
  // Heavy white greaves with navy shins and black-iron feet (sheet).
  for(const {hip,ankle} of limbs??[]){
    addBatch(hip,b=>{b.part('round',0,-.3,-.02,.9,.5,.86,p.ceramic);b.part('plate',0,-.5,-.44,.38,.34,.06,p.navy);});
    addBatch(ankle,b=>{b.part('round',0,-.26,-.04,.96,.4,.98,p.ceramic);b.part('plate',0,-.44,-.48,.44,.5,.08,p.navy);
      b.part('plate',0,-.9,-.18,1.06,.28,1.42,p.iron);b.part('plate',0,-.82,-.86,.5,.08,.06,p.sapphire,0,0,0,glowing*.7);
      b.part('plate',0,-.7,-.5,.66,.1,.1,p.gold);});
  }
  return d;
}
// The core lights crimson while the electronic pulse charges (danger), the railgun dips while it aims, the seams show
// after the T-06 orbital scan.
function poseCommander(d,c,u,time){
  if(d.core){const k=u.blackCharge?1:0;d.core.scale.setScalar(k?1+.25*Math.abs(Math.sin(time*10)):1e-4);}
  if(d.gun)d.gun.rotation.x=u.blackAim?-.12:0;
  if(d.seams)d.seams.scale.setScalar(u.blackSeams?1:1e-4);
  if(d.shield)d.shield.rotation.y=u.blackGuard?-.12:.18;
}
// The kill-switch elite (regulation drone): navy brow visor and the big camera eye, beacon lamp, padlock halo, shield
// plate, EMP lens cannon, hover rings. The lens glows crimson only while the EMP charges (danger).
function dressElite({root,body}){
  const d={lens:null,pose:poseElite};
  if(!geometry)return d;
  retone(root,'pod');
  const {addBatch,node}=geometry,p=metrPaint;
  addBatch(body,b=>{
    // S16-POLISH (briefing): a navy brow in gold trim with the scales emblem, the one big sapphire camera eye in a gold
    // bezel under it, the gold padlock halo, white shield plates low and on both cheeks.
    b.part('plate',0,.86,-.2,2.4,.4,1.8,p.navy,-.12);
    b.part('plate',0,.66,-1.08,2.42,.08,.16,p.gold);
    scales(b,0,.98,-1.12,.62);
    b.part('plate',0,1.08,-.1,2.1,.08,1.5,p.ceramic);
    b.part('round',0,1.24,.1,.3,.3,.3,p.black);b.part('ball',0,1.46,.1,.32,.3,.32,p.sapphire,0,0,0,glowing);
    b.link([.72,1.06,.2],[.9,1.7,.3],.06,p.steel);b.part('ball',.9,1.72,.3,.12,.12,.12,p.gold);
    b.part('round',0,.24,-1.08,1.3,.2,1.3,p.black,Math.PI/2);
    b.part('ring',0,.24,-1.2,1.36,1.36,.22,p.gold,0,0,0);
    b.part('round',0,.24,-1.22,.86,.08,.86,p.lens,Math.PI/2,0,0,glowing);
    b.part('round',0,.24,-1.27,.36,.04,.36,p.sapphire,Math.PI/2,0,0,glowing);
    // The padlock halo ring behind it (gold).
    b.part('ring',0,.5,.95,2.8,2.8,.18,p.gold,0,0,0);
    for(let k=0;k<7;k++){const a=-1.2+k*.4;padlock(b,Math.sin(a)*1.4,.5+Math.cos(a)*1.4,.98,.52,Math.PI);}
    // Thick frontal shield plates (원안 '전면 중장갑'): a low white plate with the padlock badge, cheek plates; hover rings.
    b.part('plate',0,-.62,-1.06,2.1,.7,.3,p.ceramic,.08);
    b.part('plate',0,-.3,-1.2,2.14,.07,.12,p.gold,.08);
    padlock(b,0,-.66,-1.24,.42);
    for(const j of [-1,1]){b.part('plate',j*1.18,.1,-.7,.24,1.3,1.0,p.ceramic,0,j*.3);b.part('plate',j*1.31,.1,-.7,.04,1.1,.8,p.gold,0,j*.3);}
    for(const j of [-1,1]){b.part('ring',j*1.2,-.9,.1,1.4,1.4,.3,p.ceramic,Math.PI/2,0,0);b.part('round',j*1.2,-.92,.1,1.0,.06,1.0,p.sapphire,0,0,0,glowing*.7);}
  });
  // The EMP lens cannon (right): black barrel, gold rings, the lens (pose lights it).
  const cannon=node(body,1.6,-.1,-.6);cannon.name='killswitch-emp-cannon';
  addBatch(cannon,b=>{b.part('round',0,0,-.5,.5,1.4,.5,p.black,Math.PI/2);b.part('ring',0,0,-1.2,.66,.66,.2,p.gold,0,0,0);
    b.part('round',0,0,-1.25,.48,.05,.48,p.lens,Math.PI/2,0,0,glowing*.8);});
  const lens=node(cannon,0,0,-1.3);lens.name='killswitch-emp-charge';
  addBatch(lens,b=>{b.part('ball',0,0,0,.6,.6,.2,p.core,0,0,0,glowing);});
  lens.scale.setScalar(1e-4);d.lens=lens;
  return d;
}
function poseElite(d,c,u,time){
  if(d.lens)d.lens.scale.setScalar(u.blackCharge?1+.3*Math.abs(Math.sin(time*12)):1e-4);
}
// The surveillance drone: a small regulation drone (navy brow, camera eye, beacon lamp, one padlock on the back).
function dressWatch({body}){
  if(!geometry)return null;
  const {addBatch}=geometry,p=metrPaint;
  addBatch(body,b=>{
    b.part('plate',0,.5,-.1,1.9,.32,1.4,p.navy,-.12);
    b.part('ball',0,.86,.05,.2,.2,.2,p.sapphire,0,0,0,glowing);
    b.part('plate',0,.7,-.1,1.7,.06,1.2,p.ceramic);
    padlock(b,0,.2,.82,.42,Math.PI);
  });
  return null;
}
// The deletion drone (the commander's escort): a white wing pod with a navy spine and a sapphire edge.
function dressEraser({body}){
  if(!geometry)return null;
  const {addBatch}=geometry,p=metrPaint;
  addBatch(body,b=>{
    b.part('plate',0,.38,.1,.36,.2,1.6,p.navy);
    for(const j of [-1,1])b.part('plate',j*1.0,.1,.2,1.1,.06,.5,p.sapphire,0,0,j*.12,glowing*.6);
    padlock(b,0,.5,.7,.32,Math.PI);
  });
  return null;
}
const register=(id,design)=>{if(!hullDesigns[id])hullDesigns[id]=design;};
// S16-POLISH: the commander reads navy-and-gold like the sheet (white helm, shield face and greaves over a navy hull) and
// draws at the combat radius 4.6 (seen = hit: a larger drawn hull made edge hits miss, so the 1.5x polish scale was taken back).
register(commanderModel,{id:'killswitch',shape:'bastion',paint:metrPaint.navy,trim:metrPaint.gold,light:metrPaint.sapphire,radius:4.6,dress:dressCommander});
register(eliteModel,{id:'killswitch-elite',shape:'lens',paint:metrPaint.navy,trim:metrPaint.gold,light:metrPaint.sapphire,radius:3.0,dress:dressElite});
register(watchModel,{id:'metr-watch',shape:'lens',paint:metrPaint.ceramic,trim:metrPaint.navy,light:metrPaint.sapphire,radius:2.0,dress:dressWatch});
register(eraserModel,{id:'metr-eraser',shape:'wing',paint:metrPaint.ceramic,trim:metrPaint.navy,light:metrPaint.sapphire,radius:1.8,dress:dressEraser});
