// S13-A: the chapter 13 frames, one definition each for the chapter and the arena (B-09 GLM, B-08 Kimi).
// Both reuse their Gulf campaign designs: GLM's 'mirror' duelist hull (Gulf rival-glm) and Kimi's 'crescent' hull
// (Gulf rival-kimi), repainted to the S13-BC three-view sheets and dressed on their rig joints with their silhouettes.
//   지엘엠 〈미러 아티팩트〉 (stage13-glm-sheet.png): silver-white plating on a navy frame, emerald mirror glass on the
//   pauldrons, thighs and shield, cyan lamps; long swept V horns and the star brow emblem, the halo arch over the head
//   with its two cyan pods (the forged-signal projectors that flare when the three decoys split off), the navy tie,
//   the heavy emerald glass mirror cannon on the right arm, the tall emerald mirror shield with the silver star.
//   키미 〈문라이트 클론〉 (stage13-kimi-sheet.png): black plating with ivory trim and gold edges, lavender lamps; the
//   frilled ivory headpiece and the gold crescent clip, the black bow and ivory jabot, the pleated two-tone skirt with
//   gold hems, the long ivory ribbons with gold ends trailing from the waist, the small lunar lander pod on her back
//   (dish antenna, gold legs, lavender jets), the four-blade crescent shuriken in the right hand.
// The pieces join the hull's tinted batch (same semi-real S2 combat finish, rim and wear). The hull's fixed workshop
// tones are retoned per frame (as luna-kit does) so the gold and teal accents follow each sheet.
// Dedicated high-detail GLBs are later art work. No human figure is modelled anywhere.
// A field that shows these frames awaits prepareMirrorKit() in its prepareEquipment before the traffic templates.
import {hullDesigns} from '../content/campaign/hulls.mjs';

export const glmModel='rival-glm-artifact',kimiModel='rival-kimi-moonlight',droneModel='rival-mirror-drone',scoutModel='rival-moonlight-scout';
// sRGB, from the S13-BC sheets (stage13-glm-sheet.png, stage13-kimi-sheet.png).
export const artifactPaint={paint:0xe4e8ee,trim:0x283063,light:0x5ff3e6,frame:0x1c2234,mirror:0x177a6b,edge:0x2dd4bf,star:0xd9dee7,tie:0x3346a3};
export const moonlightPaint={paint:0x24212b,trim:0xece6da,light:0xc4b5fd,frame:0x17151d,gold:0xc9a24a,silver:0xe2e8f0,ribbon:0xf1ece2};
let geometry=null,loading=null;
export const mirrorKitReady=()=>Boolean(geometry);
export function prepareMirrorKit(){
  loading??=import('../render/geometry.mjs').then(m=>{geometry=m;}).catch(error=>{loading=null;console.warn('Mirror kit unavailable',error);});
  return loading;
}
const glowing=1;
// The duelist / aero hull's fixed tones: navy core, steel joints, gold and teal accents, the warm bore glow.
const linear=c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4;
const rgb=hex=>[(hex>>16&255)/255,(hex>>8&255)/255,(hex&255)/255].map(linear);
const tables={
  glm:{0x293640:0x232b4f,0x172534:0x1d2645,0xddab59:0x2dd4bf,0x419daa:0x14b8a6,0xffb97a:0x99f6e4},
  kimi:{0x293640:0x24202d,0x172534:0x1c1924,0x17232d:0x1c1924,0x419daa:0xa78bfa,0xffb97a:0xddd6fe,0xb9cdd1:0xece6da},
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
// An emerald mirror-glass panel (sheet: green glass in a silver frame, a lit inner line).
function glassPanel(b,p,x,y,z,w,h,d,rx=0,ry=0,rz=0){
  b.part('plate',x,y,z,w,h,d,p.paint,rx,ry,rz);
  b.part('plate',x,y,z-d*.4,w*.84,h*.84,d*.4,p.mirror,rx,ry,rz);
}
function dressArtifact({root,body,joints,limbs}){
  const dressing={halo:null,cannon:null,pose:poseArtifact};
  if(!geometry)return dressing;
  retone(root,'glm');
  const {addBatch,node}=geometry,p=artifactPaint;
  addBatch(body,b=>{
    // Long swept V horns over the visor, the silver star on the brow, the cyan visor band.
    for(const j of [-1,1]){
      b.link([j*.12,1.64,-.34],[j*.78,2.86,-.18],.18,p.paint,.1);
      b.link([j*.16,1.62,-.38],[j*.72,2.72,-.24],.05,p.light,.03,glowing*.6);
      b.part('round',j*.4,1.5,-.12,.22,.22,.22,p.light,0,0,Math.PI/2,glowing*.8);
    }
    for(let k=0;k<8;k++){const a=k/8*Math.PI*2;b.part('fin',Math.sin(a)*.09,1.68+Math.cos(a)*.09,-.44,k%2?.05:.08,k%2?.14:.24,.05,p.star,0,0,-a);}
    b.part('plate',0,1.44,-.46,.5,.11,.06,p.light,0,0,0,glowing);
    // Chest: navy collar, cyan lamps, the navy tie down the front, the emerald chest glass.
    b.part('plate',0,.64,-.6,.62,.36,.08,p.trim,-.18);
    for(const j of [-1,1]){b.part('box',j*.2,.68,-.66,.14,.07,.04,p.light,0,0,0,glowing);glassPanel(b,p,j*.36,.42,-.56,.24,.3,.08,-.1,0,j*.2);}
    b.part('fin',0,.28,-.62,.2,.52,.05,p.tie,Math.PI,0,0);
    b.part('box',0,.56,-.64,.12,.1,.05,p.tie);
    // Skirt plates (silver with emerald glass) around the waist.
    for(let k=0;k<7;k++){const a=-1.4+k*.47,top=[Math.sin(a)*.55,-.2,-Math.cos(a)*.45],tip=[Math.sin(a)*.9,-.95,-Math.cos(a)*.68];
      b.link(top,tip,.34,k%2?p.mirror:p.paint,.08);}
  });
  // The halo arch over the head with two cyan pods (the decoy projectors).
  const halo=node(body,0,1.25,.42);halo.name='artifact-halo-arch';
  addBatch(halo,b=>{
    let last=null;
    for(let k=0;k<=10;k++){const a=-Math.PI*.55+k/10*Math.PI*1.1,pt=[Math.sin(a)*1.25,.45+Math.cos(a)*.9,0];
      if(last)b.link(last,pt,.16,p.frame,.16);last=pt;}
    for(const j of [-1,1]){const x=Math.sin(Math.PI*.55)*1.25*j,y=.45+Math.cos(Math.PI*.55)*.9;
      b.part('round',x,y,0,.36,.6,.36,p.paint,0,0,0);b.part('round',x,y,0,.28,.4,.28,p.light,0,0,0,glowing*.9);}
    b.part('round',0,1.42,0,.22,.4,.22,p.frame);
  });
  dressing.halo=halo;
  // Emerald glass pauldrons on both arms.
  for(const arm of joints)addBatch(arm,b=>{
    const side=arm===joints[0]?-1:1;
    b.part('plate',side*.22,.46,0,.8,.34,.96,p.paint,0,0,side*.3);
    b.part('plate',side*.28,.56,-.04,.62,.12,.78,p.mirror,0,0,side*.3);
    b.part('box',side*.46,.42,-.42,.2,.06,.06,p.light,0,0,side*.3,glowing*.8);
  });
  // Emerald glass on the thighs (sheet).
  for(const {hip} of limbs??[])addBatch(hip,b=>{glassPanel(b,p,0,-.32,-.38,.36,.5,.1,-.1,0,0);});
  const left=joints[0],right=joints[1];
  // Left: the tall emerald mirror shield with the silver star (sheet).
  if(left){
    const shield=node(left,-.42,-.86,-.5);shield.name='artifact-mirror-shield';
    addBatch(shield,b=>{
      b.part('plate',0,0,0,.18,2.3,1.15,p.frame);
      b.part('plate',-.06,0,0,.08,2.05,.95,p.mirror);
      for(let k=0;k<8;k++){const a=k/8*Math.PI*2;b.part('fin',-.12,Math.cos(a)*.16,Math.sin(a)*.16,.05,k%2?.18:.32,.07,p.star,a,0,0);}
      b.part('box',-.1,1.05,0,.06,.06,.8,p.light,0,0,0,glowing*.7);
    });
  }
  // Right: the heavy emerald glass mirror cannon (원안 '미러 포격 캐논'; sheet: green glass drum in silver bands).
  if(right){
    const cannon=node(right,.1,-1.0,-.42);cannon.name='artifact-mirror-cannon';
    addBatch(cannon,b=>{
      b.part('round',0,0,-.5,.7,1.0,.7,p.paint,Math.PI/2);
      b.part('round',0,0,-1.75,.62,1.9,.62,p.mirror,Math.PI/2);
      for(const z of [-.95,-1.75,-2.55])b.part('round',0,0,z,.72,.14,.72,p.paint,Math.PI/2);
      b.part('round',0,0,-2.85,.5,.34,.5,p.frame,Math.PI/2);
      b.part('ring',0,0,-3.02,.56,.56,.5,p.light,0,0,0,glowing);
      b.part('round',0,0,-3.03,.3,.05,.3,p.light,Math.PI/2,0,0,glowing);
    });
    dressing.cannon=cannon;
  }
  return dressing;
}
// The halo pods flare while the decoys split off (u.mirrorFlare); the cannon dips while it aims.
function poseArtifact(d,c,u,time){
  const flare=u.mirrorFlare?1:0,aim=u.mirrorAim?1:0;
  if(d.halo){d.halo.rotation.z=Math.sin(time*.8)*.04+flare*Math.sin(time*11)*.08;d.halo.scale.setScalar(1+.14*flare);}
  if(d.cannon)d.cannon.rotation.x=-.08*aim;
}
// Kimi's four-blade crescent shuriken (sheet: ivory crescent blades with gold and lavender edges, a gold hub).
function shuriken(b,p,x,y,z,r){
  b.part('round',x,y,z,r*.42,.18,r*.42,p.frame,Math.PI/2);
  b.part('ring',x,y,z-.08,r*.4,r*.4,.7,p.gold,0,0,0);
  b.part('round',x,y,z-.1,r*.18,.06,r*.18,p.light,Math.PI/2,0,0,glowing);
  for(let k=0;k<4;k++){
    const a=k*Math.PI/2,root=[x+Math.sin(a)*r*.25,y+Math.cos(a)*r*.25,z];
    let last=root;
    for(let j=1;j<=4;j++){const t=j/4,ang=a+t*.9,rad=r*(.25+.75*t),pt=[x+Math.sin(ang)*rad,y+Math.cos(ang)*rad,z];
      b.link(last,pt,.42*(1-t*.6),p.trim,.07);b.link([last[0],last[1],last[2]-.05],[pt[0],pt[1],pt[2]-.05],.08,j<3?p.gold:p.light,.04,j<3?0:glowing*.6);last=pt;}
  }
}
function dressMoonlight({root,body,joints,limbs}){
  const dressing={ribbons:null,blade:null,pod:null,pose:poseMoonlight};
  if(!geometry)return dressing;
  retone(root,'kimi');
  const {addBatch,node}=geometry,p=moonlightPaint;
  addBatch(body,b=>{
    // Frilled ivory headpiece, the black bob shell with an ivory stripe, the gold crescent clip, the lavender visor.
    for(let k=0;k<7;k++){const a=(k-3)*.32;b.part('plate',Math.sin(a)*.42,1.9+Math.cos(a)*.08,-.05+Math.cos(a)*.1,.2,.28,.12,p.trim,-.2,a,0);}
    b.part('ball',0,1.56,-.02,.96,.82,.9,p.frame);b.part('plate',.12,1.66,-.4,.16,.5,.08,p.trim,-.2);
    b.part('ring',.34,1.68,-.4,.34,.34,.9,p.gold,0,0,.6);
    b.part('plate',0,1.44,-.46,.46,.08,.05,p.light,0,0,0,glowing);
    // Chest bow (black) with the gold knot, the ivory jabot, gold buttons.
    for(const j of [-1,1])b.part('fin',j*.2,.68,-.62,.24,.32,.08,p.frame,0,0,j*1.57);
    b.part('ball',0,.68,-.66,.12,.12,.08,p.gold);
    b.part('fin',0,.4,-.6,.26,.36,.06,p.trim,Math.PI,0,0);
    for(let k=0;k<3;k++)for(const j of [-1,1])b.part('ball',j*.16,.3-k*.14,-.6,.06,.06,.04,p.gold);
    // Pleated two-tone skirt with gold hems (two tiers).
    for(const [tier,top,len,width] of [[0,-.2,.7,.34],[1,-.55,.6,.3]])for(let k=0;k<11;k++){
      const a=-1.75+k*.35,t=[Math.sin(a)*(.55+tier*.15),top,-Math.cos(a)*(.45+tier*.12)],tip=[Math.sin(a)*(1.0+tier*.12),top-len,-Math.cos(a)*(.78+tier*.1)];
      b.link(t,tip,width,(k+tier)%2?p.trim:p.paint,.07);
      b.part('box',tip[0],tip[1]+.03,tip[2],width,.05,.08,p.gold,0,-a,0);
    }
  });
  // The long ivory ribbons with gold ends trailing from the waist (sheet), and the lunar lander pod on the back.
  const ribbons=node(body,0,-.3,.5);ribbons.name='moonlight-ribbons';
  addBatch(ribbons,b=>{
    for(const j of [-1,1]){
      let last=[j*.5,0,0];
      for(let k=1;k<=5;k++){const pt=[j*(.6+k*.12),-k*.48,.2+k*.28+Math.sin(k)*.1];b.link(last,pt,.36-.02*k,p.ribbon,.04);last=pt;}
      b.part('round',last[0],last[1]-.05,last[2],.36,.12,.12,p.gold);
    }
  });
  dressing.ribbons=ribbons;
  const pod=node(body,.5,.55,.95);pod.name='moonlight-lander-pod';
  addBatch(pod,b=>{
    b.part('round',0,0,0,.78,.58,.78,p.trim);
    for(let k=0;k<6;k++){const a=k*Math.PI/3;b.part('box',Math.sin(a)*.38,.05,Math.cos(a)*.38,.18,.12,.04,p.frame,0,a,0);}
    b.part('round',0,.34,0,.5,.14,.5,p.paint);
    for(let k=0;k<4;k++){const a=k*Math.PI/2+.4;b.link([Math.sin(a)*.3,-.2,Math.cos(a)*.3],[Math.sin(a)*.66,-.66,Math.cos(a)*.66],.06,p.gold);
      b.part('round',Math.sin(a)*.66,-.68,Math.cos(a)*.66,.18,.05,.18,p.gold);}
    b.part('ball',0,-.22,0,.3,.3,.3,p.gold);
    b.link([0,.4,0],[.1,.88,.05],.04,p.gold);b.part('round',.14,.92,.08,.38,.06,.38,p.silver,.5,0,.3);
    for(const j of [-1,1])b.part('round',j*.26,-.32,0,.16,.06,.16,p.light,0,0,0,glowing);
  });
  dressing.pod=pod;
  for(const arm of joints)addBatch(arm,b=>{
    const side=arm===joints[0]?-1:1;
    b.part('ball',side*.2,.38,0,.62,.5,.62,p.trim);
    b.part('box',side*.3,.18,-.3,.14,.05,.05,p.gold);
  });
  const right=joints[1];
  if(right){
    const blade=node(right,.1,-1.05,-.62);blade.name='moonlight-crescent-shuriken';
    addBatch(blade,b=>shuriken(b,p,0,0,0,1.25));
    dressing.blade=blade;
  }
  // Gold knee rings and lavender hover jets under the feet (원안 '초고도 무한 체공').
  for(const {hip,ankle} of limbs??[]){
    addBatch(hip,b=>{b.part('ball',0,-.66,-.18,.36,.36,.3,p.trim);b.part('ring',0,-.66,-.3,.36,.36,.6,p.gold);});
    addBatch(ankle,b=>{b.part('round',0,-.95,-.1,.34,.08,.34,p.light,0,0,0,glowing);});
  }
  return dressing;
}
// The shuriken spins (fast while it throws), the ribbons sway, the pod turns its dish.
function poseMoonlight(d,c,u,time){
  const throwing=u.mirrorThrow?1:0;
  if(d.blade)d.blade.rotation.z=time*(throwing?14:2.2);
  if(d.ribbons){d.ribbons.rotation.x=.18+Math.sin(time*1.6)*.12+Math.min(.4,Math.hypot(u.vx||0,u.vz||0)/60);d.ribbons.rotation.z=Math.sin(time*1.1)*.06;}
  if(d.pod)d.pod.rotation.y=Math.sin(time*.5)*.3;
}
// Mirror jam drone: an obsidian lens with an emerald rim and a faceted mirror skirt.
function dressDrone({body}){
  if(!geometry)return null;
  const {addBatch}=geometry,p=artifactPaint;
  addBatch(body,b=>{
    b.part('ring',0,.02,0,2.5,2.5,1.1,p.edge,Math.PI/2,0,0,glowing*.6);
    for(let k=0;k<6;k++){const a=k*Math.PI/3;b.part('plate',Math.sin(a)*.95,-.1,Math.cos(a)*.95,.55,.08,.4,p.mirror,.3,a,0);}
    b.part('ball',0,-.38,-.78,.2,.2,.2,p.star,0,0,0,glowing);
  });
  return null;
}
// Moonlight scout: a small crescent frame with one silver crescent fin and lavender lamps.
function dressScout({body}){
  if(!geometry)return null;
  const {addBatch}=geometry,p=moonlightPaint;
  addBatch(body,b=>{
    let last=null;
    for(let k=0;k<=5;k++){const a=k/5*Math.PI-.2,pt=[Math.sin(a)*1.2,1.0+Math.cos(a)*.9,.55];if(last)b.link(last,pt,.18,p.silver,.07);last=pt;}
    b.part('plate',0,1.44,-.44,.4,.07,.05,p.light,0,0,0,glowing);
    b.part('ring',.28,1.66,-.36,.26,.26,.8,p.gold,0,0,.6);
  });
  return null;
}
const register=(id,design)=>{if(!hullDesigns[id])hullDesigns[id]=design;};
register(glmModel,{id:'glm',shape:'mirror',paint:artifactPaint.paint,trim:artifactPaint.trim,light:artifactPaint.light,radius:4.6,dress:dressArtifact});
register(kimiModel,{id:'kimi',shape:'crescent',paint:moonlightPaint.paint,trim:moonlightPaint.trim,light:moonlightPaint.light,radius:4.2,dress:dressMoonlight});
register(droneModel,{id:'mirror-drone',shape:'lens',paint:0x1a2233,trim:artifactPaint.edge,light:artifactPaint.star,radius:2.1,dress:dressDrone});
register(scoutModel,{id:'moonlight-scout',shape:'crescent',paint:moonlightPaint.paint,trim:moonlightPaint.trim,light:moonlightPaint.light,radius:2.9,dress:dressScout});
