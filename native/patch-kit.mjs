// S14: the chapter 14 frames, one definition for the chapter and the arena (B-07 MiniMax reuses it).
// 미니맥스 〈패치워크 퀸〉 reuses her Gulf campaign design, the 'seam' hull (Gulf rival-minimax), repainted to the
// S14 three-view sheet (art-source/stage14/keyart/stage14-minimax-sheet.png, after the original rival-minimax.webp):
// pearl plating with rose panels, gold bands, magenta lamps; the gold crown with its magenta gem on the brow, the
// magenta V visor, round speaker ear pods, the long segmented ponytail plume of pearl and rose cable strands, the
// heart chevron on the chest, the heavy ring-muzzled sonic cannon on the right arm, chunky layered leg rings.
// Her patchwork panels follow the adaptive armour (원안 '패치워크 장갑 색이 변하며'): gold = 실탄 내성, turquoise = 에너지
// 내성, coral = 폭발 내성 (원안 적색 -> the festival coral of 원안 2.2; red is danger only). With two adaptations the newest
// colours the upper panels and the older one the lower panels; none: the mixed festival patchwork.
// The pieces join the hull's tinted batch (the same semi-real S2 combat finish, rim and wear). The hull's fixed workshop
// tones are retoned (as mirror-kit does) so the joints and the cannon bore follow the sheet.
// BOSS-MECH-3: the queen now wears the dedicated GLB `assets/models/bosses/minimax.glb` (per-part TRELLIS.2 shells on the
// sheet's skeleton, one 2K atlas; art-source/bosses/PIPELINE.md, loader boss-glb.mjs): slim body, heavy layered legs and big
// boots, the cable-harness ponytail on its own swaying joint, the crown, the sonic cannon on the right hand socket (it dips
// and throbs as before). The adaptive patchwork stays readable on the GLB: glowing patch plates set on the GLB's own
// surface (chest, skirt, thighs, shins; found by ray at dress time) paint from flat atlas cells, one set per adaptation,
// shown by the same pose rule. The kit composition below stays as the fallback when the GLB cannot load.
// No human figure is modelled anywhere (a machine frame only).
// A field that shows these frames awaits preparePatchKit() in its prepareEquipment before the traffic templates.
import * as T from 'three';
import {hullDesigns} from '../content/campaign/hulls.mjs';
import {dressBossGlb,keepGlbBase,loadBossGlb} from './boss-glb.mjs';

export const minimaxModel='rival-minimax-queen',droneModel='rival-remix-drone',guardModel='rival-patch-guard';
export const minimaxGlbUrl=new URL('../../assets/models/bosses/minimax.glb',import.meta.url).href;
// GLB joints the dressing needs (L is the frame's left, +X in the GLB).
const minimaxGlbRequired=['mmx-pelvis','mmx-body','mmx-head','mmx-plume','mmx-arm-L','mmx-arm-R','mmx-hip-L','mmx-hip-R',
  'mmx-knee-L','mmx-knee-R','mmx-hand-L','mmx-hand-R','socket-hand-L','socket-hand-R','socket-jet-L','socket-jet-R'];
// sRGB, from the S14 sheet.
export const queenPaint={paint:0xede0e6,trim:0xe0588a,light:0xff5fd0,frame:0x3a3440,gold:0xe2b23c,turquoise:0x3cc9c0,coral:0xfb7185,
  sun:0xfacc15,pearl:0xf6eef2,cable:0xe86d9a};
// The three adaptation colours, in damage attribute order (parts.mjs damageAttributes: 실탄, 폭발, 에너지).
export const adaptInk=[0xfacc15,0xfb7185,0x2dd4bf];
let geometry=null,loading=null,minimaxGlb=null;
export const patchKitReady=()=>Boolean(geometry);
export const minimaxGlbReady=()=>Boolean(minimaxGlb);
export function preparePatchKit(){
  loading??=Promise.all([
    import('../render/geometry.mjs').then(m=>{geometry=m;}),
    loadBossGlb(minimaxGlbUrl,minimaxGlbRequired).then(g=>{minimaxGlb=g;}).catch(error=>console.warn('MiniMax GLB unavailable, kit frame kept',error)),
  ]).catch(error=>{loading=null;console.warn('Patch kit unavailable',error);});
  return loading;
}
const glowing=1;
const linear=c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4;
const rgb=hex=>[(hex>>16&255)/255,(hex>>8&255)/255,(hex&255)/255].map(linear);
// The seam hull's fixed tones: iron joints, seal, steel, the warm bore, the slate patch plates.
const tables={
  queen:{0x293640:0x3a3440,0x17232d:0x241f2a,0x9babad:0xd8ccd3,0xffb97a:0xff8fe0,0x778da6:0x3cc9c0,0x607e9b:0xe0588a},
  guard:{0x293640:0x2d2a35,0x17232d:0x1d1a24,0xffb97a:0xffd36b},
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
// The patchwork panel sets: [neutral, kinetic, explosive, energy] x [upper, lower]. Neutral is the sheet's mix.
const mixInk=[queenPaint.trim,queenPaint.sun,queenPaint.turquoise,queenPaint.coral];
function panelSet(addBatch,node,body,limbs,joints,colorAt,glow){
  const upper=node(body,0,0,0),lower=node(body,0,0,0);
  addBatch(upper,b=>{
    // Chest and collar patches, shoulder patches.
    const chest=[[-.3,.56,-.6,.2,.16],[.3,.5,-.6,.18,.2],[-.16,.28,-.62,.16,.14],[.2,.22,-.61,.14,.16],[0,.06,-.6,.2,.12]];
    chest.forEach(([x,y,z,w,h],k)=>b.part('plate',x,y,z,w,h,.05,colorAt(k),0,0,(k%2?.12:-.1),glow));
    for(const j of [-1,1])for(let k=0;k<3;k++)b.part('plate',j*(.92+k*.05),.62-k*.2,-.18+k*.12,.08,.16,.22,colorAt(k+j+2),0,0,j*.3,glow);
  });
  addBatch(lower,b=>{
    // Hip skirt patches and the thigh fronts (the leg rings carry their own below).
    for(let k=0;k<6;k++){const a=-1.2+k*.48;b.part('plate',Math.sin(a)*.86,-.52,-Math.cos(a)*.64-.02,.2,.18,.05,colorAt(k+1),0,-a,0,glow);}
  });
  const legs=(limbs??[]).map(({hip,ankle},i)=>{
    const n=node(hip,0,0,0);
    addBatch(n,b=>{b.part('plate',0,-.36,-.42,.24,.2,.05,colorAt(i+3),0,0,0,glow);b.part('plate',.06,-.72,-.4,.18,.16,.05,colorAt(i+5),0,0,.1,glow);});
    const m=node(ankle,0,0,0);
    addBatch(m,b=>{b.part('plate',0,-.42,-.46,.26,.14,.05,colorAt(i+2),0,0,0,glow);});
    return [n,m];
  }).flat();
  return {upper,lower:[lower,...legs]};
}
function dressQueen(args){
  return minimaxGlb&&geometry?dressQueenGlb(args):dressQueenKit(args);
}
// GLB patch plates: [GLB joint, x, y (GLB metres, the ray runs in from the front along -Z), width, height]. The upper set
// sits on the chest, the lower set on the skirt, thighs and shins (newest adaptation up, the older one down, as in the kit).
const glbPatches={
  upper:[['mmx-body',-.2,4.82,.2,.16],['mmx-body',.22,4.78,.18,.2],['mmx-body',0,4.56,.22,.12]],
  lower:[['mmx-pelvis',-.28,3.98,.22,.2],['mmx-pelvis',.32,3.95,.2,.22],['mmx-hip-L',.46,3.15,.24,.18],['mmx-hip-R',-.46,3.15,.24,.18],
    ['mmx-knee-L',.56,1.9,.26,.2],['mmx-knee-R',-.56,1.9,.26,.2]],
};
// Flat atlas cells the plates sample (boss_mech_specs.py MINIMAX swatches, a 4 x 4 grid of 64 px in the atlas's bottom-right
// 256 px block): 0-3 the neutral festival mix (trim, sun, turquoise, coral) at low glow, 4-6 the lit adaptation inks.
const patchSwatch=k=>[(2048-256+64*(k%4)+32)/2048,(2048-256+64*Math.floor(k/4)+32)/2048];
function glbSurface(glb){
  // Ray hits on the rest-pose GLB, found once per load (plates follow the GLB if it is rebuilt).
  if(glb.patchHits)return glb.patchHits;
  // Each plate looks only at the armour of its own joint (a skirt plate never lands on the cannon in front of it).
  const side=new T.MeshBasicMaterial({side:T.DoubleSide});
  const meshes=glb.parts.map(part=>{const m=new T.Mesh(part.geometry,side);m.matrixAutoUpdate=false;m.matrixWorld.copy(part.matrix);m.userData.joint=part.joint;return m;});
  const ray=new T.Raycaster(),hit=(x,y,joint)=>{
    ray.set(new T.Vector3(x,y,20),new T.Vector3(0,0,-1));
    const first=ray.intersectObjects(meshes.filter(m=>m.userData.joint===joint),false)[0];
    if(!first)return null;
    const normal=first.face.normal.clone().transformDirection(first.object.matrixWorld);
    if(normal.z<0)normal.negate();
    return {point:first.point.clone(),normal};
  };
  glb.patchHits=Object.fromEntries(Object.entries(glbPatches).map(([k,list])=>[k,list.map(([joint,x,y,w,h])=>({joint,w,h,hit:hit(x,y,joint)}))]));
  return glb.patchHits;
}
function glbPanels(d,{root,limbs,scale}){
  const {addBatch,node}=geometry,hits=glbSurface(minimaxGlb);
  // Hull nodes the GLB joints ride (the pelvis group is the parent of its armour mesh).
  const ride={'mmx-body':d.body,'mmx-pelvis':d.meshes['mmx-pelvis']?.parent,'mmx-hip-L':limbs?.[0]?.hip,'mmx-hip-R':limbs?.[1]?.hip,
    'mmx-knee-L':limbs?.[0]?.ankle,'mmx-knee-R':limbs?.[1]?.ankle};
  root.updateMatrixWorld(true);
  const q=new T.Quaternion(),z=new T.Vector3(0,0,1),euler=new T.Euler();
  // GLB metres -> root space is R_y(pi) (the frame scale cancels); then into the riding node.
  const placed=list=>list.filter(p=>p.hit&&ride[p.joint]).map(p=>{
    const target=ride[p.joint];
    const at=target.worldToLocal(new T.Vector3(-p.hit.point.x,p.hit.point.y,-p.hit.point.z).applyMatrix4(root.matrixWorld));
    const n=new T.Vector3(-p.hit.normal.x,p.hit.normal.y,-p.hit.normal.z).applyQuaternion(target.getWorldQuaternion(q).invert()).normalize();
    euler.setFromQuaternion(new T.Quaternion().setFromUnitVectors(z,n));
    return {target,at:at.addScaledVector(n,.012/scale),rot:[euler.x,euler.y,euler.z],w:p.w/scale,h:p.h/scale};
  });
  const plates={upper:placed(hits.upper),lower:placed(hits.lower)};
  // Four sets (neutral + the three adaptations) x (upper, lower); each riding node gets its own plate node per set.
  return [0,1,2,3].map(i=>{
    const out={upper:null,lower:[]};
    for(const half of ['upper','lower']){
      const byNode=new Map();plates[half].forEach((p,k)=>{if(!byNode.has(p.target))byNode.set(p.target,[]);byNode.get(p.target).push([p,k+(half==='lower'?1:0)]);});
      for(const [target,list] of byNode){
        const n=node(target,0,0,0),ranges=[];
        const mesh=addBatch(n,b=>{for(const [p,k] of list){
          const cell=i?3+i:k%4,first=b.pos.length/3;
          b.part('box',p.at.x,p.at.y,p.at.z,p.w,p.h,.05/scale,i?adaptInk[i-1]:mixInk[k%4],...p.rot,i?glowing*.75:glowing*.25);
          ranges.push([first,b.pos.length/3,cell]);
        }});
        // The boss atlas material paints from uv: every plate corner samples its flat cell.
        const uv=mesh?.geometry.attributes.uv;
        if(uv){for(const [a,b,cell] of ranges){const [u,v]=patchSwatch(cell);for(let j=a;j<b;j++)uv.setXY(j,u,v);}uv.needsUpdate=true;}
        if(half==='upper')out.upper=n;else out.lower.push(n);
      }
    }
    out.upper??=node(d.body,0,0,0);
    return out;
  });
}
// GLB frame: the cable plume sways on its own joint on the body, the sonic cannon rides the right arm on the hand socket.
function dressQueenGlb(args){
  const d=dressBossGlb(minimaxGlb,args,{prefix:'mmx',extra:[{name:'mmx-plume',parent:'body'},{name:'socket-hand-R',parent:'arm-R'}]});
  return {...d,plume:d.groups['mmx-plume']??null,cannon:d.groups['socket-hand-R']??null,sets:glbPanels(d,args),pose:poseQueenGlb};
}
function dressQueenKit({root,body,joints,limbs}){
  const dressing={plume:null,cannon:null,sets:null,pose:poseQueen};
  if(!geometry)return dressing;
  retone(root,'queen');
  const {addBatch,node}=geometry,p=queenPaint;
  addBatch(body,b=>{
    // The gold crown and its magenta gem on the brow, the magenta V visor, the round speaker ear pods.
    // S14-POLISH: a larger crown so it reads at duel range (sheet: the gold crown is the brow's landmark).
    b.part('plate',0,1.8,-.34,.66,.13,.14,p.gold,-.2);
    for(const x of [-.26,0,.26])b.part('fin',x,1.96-Math.abs(x)*.4,-.36,.13,x?.26:.38,.07,p.gold,-.15,0,-x*.8);
    b.part('ball',0,1.82,-.43,.16,.16,.07,p.light,0,0,0,glowing);
    for(const j of [-1,1]){
      b.link([j*.04,1.52,-.47],[j*.3,1.6,-.42],.11,p.light,.04,glowing);
      b.part('round',j*.5,1.56,-.12,.38,.18,.38,p.pearl,0,0,Math.PI/2);
      b.part('round',j*.59,1.56,-.12,.24,.06,.24,p.light,0,0,Math.PI/2,glowing*.8);
      b.part('ring',j*.6,1.56,-.12,.3,.3,.4,p.gold,0,Math.PI/2,0);
    }
    b.part('plate',0,1.42,-.44,.36,.12,.05,p.trim,-.1);
    // Gold collar, the magenta heart chevron, the turquoise core lamp.
    b.part('plate',0,.74,-.58,.7,.12,.12,p.gold,-.2);
    for(const j of [-1,1])b.link([0,.3,-.66],[j*.24,.56,-.64],.12,p.light,.04,glowing*.85);
    b.part('ball',0,.62,-.66,.1,.1,.05,p.turquoise,0,0,0,glowing);
    // Layered skirt plates (pearl and rose).
    for(let k=0;k<8;k++){const a=-1.55+k*.44,top=[Math.sin(a)*.56,-.22,-Math.cos(a)*.46],tip=[Math.sin(a)*.95,-.86,-Math.cos(a)*.7];
      b.link(top,tip,.36,k%2?p.trim:p.paint,.08);}
  });
  // The ponytail plume: segmented pearl and rose cable strands from the back of the helmet (sheet), swaying.
  const plume=node(body,0,1.76,.38);plume.name='queen-ponytail-plume';
  // S14-POLISH: the sheet's ponytail is the silhouette: a big gold-ringed tie high on the back of the helmet and a mass of
  // pearl and rose strands as long as the torso and thighs, with magenta-lit strands inside (was four thin cables).
  addBatch(plume,b=>{
    b.part('ring',0,0,0,.5,.5,.62,p.gold,Math.PI/2.4,0,0);
    b.part('round',0,.02,.06,.36,.3,.36,p.pearl,Math.PI/2.4);
    for(const [ox,col,w,glow] of [[-.34,p.trim,.4,0],[-.22,p.paint,.48,0],[-.08,p.cable,.56,0],[.08,p.trim,.52,0],[.22,p.pearl,.46,0],[.34,p.cable,.38,0],[-.15,p.light,.16,glowing*.9],[.15,p.light,.14,glowing*.9]]){
      let last=[ox*.5,.12,.04];
      for(let k=1;k<=9;k++){const pt=[ox*(1+k*.3)+Math.sin(k*.8+ox*9)*.12,.36-k*.5+(k<3?.34:0),.3+k*.36-Math.max(0,k-5)*.16];
        b.link(last,pt,w*(1-k*.065),col,.12,glow);last=pt;}
      if(!glow)b.part('plate',last[0],last[1]-.06,last[2],w*.45,.2,.14,p.light,0,0,0,glowing*.55);
    }
  });
  dressing.plume=plume;
  // Gold shoulder bands, round pearl pauldrons.
  for(const arm of joints)addBatch(arm,b=>{
    const side=arm===joints[0]?-1:1;
    // S14-POLISH: gold-rimmed shoulder caps (sheet), larger.
    b.part('ball',side*.24,.42,0,.9,.64,.94,p.paint);
    b.part('ring',side*.22,.18,0,.68,.68,.56,p.gold,0,0,Math.PI/2);
    b.part('plate',side*.26,.74,0,.6,.1,.66,p.gold);
    b.part('ball',side*.5,.44,-.36,.12,.12,.06,p.light,0,0,0,glowing);
    b.part('plate',side*.36,.58,-.32,.22,.1,.1,p.light,0,0,side*.3,glowing*.8);
  });
  // Chunky layered leg rings (sheet).
  for(const {hip,ankle} of limbs??[]){
    // S14-POLISH: heavier layered leg rings and chunky boots (the sheet's legs are its mass; the hull's leg length stays).
    addBatch(hip,b=>{for(let k=0;k<4;k++)b.part('round',0,-.22-k*.2,-.04,.92-k*.03,.17,.86,k%2?p.trim:p.paint);
      b.part('plate',0,-.56,-.46,.34,.3,.06,p.trim,-.15);});
    addBatch(ankle,b=>{b.part('round',0,-.24,-.06,.94,.22,.96,p.paint);b.part('round',0,-.46,-.1,1.0,.2,1.04,p.trim);b.part('round',0,-.66,-.12,1.04,.18,1.1,p.paint);
      b.part('plate',0,-.89,-.2,1.02,.26,1.36,p.frame);b.part('plate',0,-.84,-.86,.6,.1,.08,p.gold);b.part('plate',0,-.76,-.62,.36,.08,.06,p.sun,0,0,0,glowing*.6);
      // S14-POLISH: the magenta shin strips of the sheet (they carry her outline on the bright LED floor).
      b.part('plate',0,-.4,-.47,.16,.32,.05,p.light,0,0,0,glowing*.85);for(const s of [-1,1])b.part('plate',s*.4,-.4,-.1,.05,.3,.14,p.light,0,0,0,glowing*.7);});
  }
  // Right: the heavy ring-muzzled sonic cannon (원안 '멀티모달 음향 충격파'): pearl drum, rose plates, gold rings, magenta bore.
  const right=joints[1];
  if(right){
    const cannon=node(right,.12,-1.0,-.44);cannon.name='queen-sonic-cannon';
    // S14-POLISH: the sheet's cannon is torso-thick with a big lit magenta muzzle: about a third larger, a brighter bore,
    // rose side plates with lit slots.
    addBatch(cannon,b=>{
      b.part('round',0,0,-.5,1.02,1.2,1.02,p.paint,Math.PI/2);
      b.part('round',0,0,-1.85,.94,1.8,.94,p.trim,Math.PI/2);
      for(const z of [-1.1,-1.9,-2.6])b.part('round',0,0,z,1.08,.18,1.08,p.gold,Math.PI/2);
      for(const s of [-1,1])b.part('plate',s*.56,0,-1.5,.1,.42,1.1,p.paint,0,0,0);
      for(let k=0;k<3;k++)b.part('plate',.62,.14-k*.26,-1.2-k*.5,.08,.18,.34,[p.sun,p.turquoise,p.coral][k],0,0,0,glowing*.6);
      for(const s of [-1,1])for(let k=0;k<3;k++)b.part('plate',s*.62,0,-1.2-k*.36,.06,.1,.22,p.light,0,0,0,glowing*.9);
      b.part('ring',0,0,-2.95,1.16,1.16,.7,p.gold,0,0,0);
      b.part('round',0,0,-2.98,.86,.06,.86,p.light,Math.PI/2,0,0,glowing);
      b.part('ring',0,0,-3.02,.66,.66,.44,p.light,0,0,0,glowing);
    });
    dressing.cannon=cannon;
  }
  // The adaptive patchwork: four panel sets; pose shows the one(s) the armour has learned.
  const neutral=k=>mixInk[k%4];
  dressing.sets=[neutral,...adaptInk.map(c=>()=>c)].map((colorAt,i)=>panelSet(addBatch,node,body,limbs,joints,colorAt,i?glowing*.75:glowing*.25));
  return dressing;
}
// The plume sways, the cannon dips while it aims and throbs before the shockwave; the panels follow the adaptation.
function poseQueen(d,c,u,time){
  const speed=Math.hypot(u.vx||0,u.vz||0);
  if(d.plume){d.plume.rotation.x=.2+Math.sin(time*2.1)*.1+Math.min(.5,speed/50);d.plume.rotation.z=Math.sin(time*1.4)*.12;}
  poseGear(d,u,time);
}
// GLB: the harness hangs as modelled at rest and lifts back with speed (the hull faces -Z: a negative pitch swings it back).
function poseQueenGlb(d,c,u,time){
  keepGlbBase(d,c);
  const speed=Math.hypot(u.vx||0,u.vz||0);
  if(d.plume){d.plume.rotation.x=Math.sin(time*2.1)*.05-Math.min(.42,speed/60);d.plume.rotation.z=Math.sin(time*1.4)*.07;}
  poseGear(d,u,time);
}
function poseGear(d,u,time){
  if(d.cannon){const charge=u.patchCharge?1:0;d.cannon.rotation.x=-.1*(u.patchAim?1:0);d.cannon.scale.setScalar(1+.08*charge*Math.abs(Math.sin(time*9)));}
  if(d.sets){
    const learned=u.patchLearned??[];
    const top=learned.length?learned.at(-1)+1:0,bottom=learned.length>1?learned[0]+1:top;
    // (Scale, not visibility: the traffic batch reads node transforms.)
    d.sets.forEach((set,i)=>{set.upper.scale.setScalar(i===top?1:1e-4);for(const n of set.lower)n.scale.setScalar(i===bottom?1:1e-4);});
  }
}
// Audio remix drone: a speaker disc with a coloured cone, patchwork fins.
function dressDrone({body}){
  if(!geometry)return null;
  const {addBatch}=geometry,p=queenPaint;
  addBatch(body,b=>{
    b.part('ring',0,.02,0,2.4,2.4,1.0,p.gold,Math.PI/2,0,0);
    b.part('round',0,-.05,-.7,1.2,.2,1.2,p.trim,Math.PI/2);
    b.part('round',0,-.05,-.82,.6,.12,.6,p.light,Math.PI/2,0,0,glowing*.8);
    for(let k=0;k<4;k++){const a=k*Math.PI/2+.4;b.part('plate',Math.sin(a)*1.05,0,Math.cos(a)*1.05,.5,.06,.36,[p.sun,p.turquoise,p.coral,p.trim][k],0,a,0,glowing*.4);}
  });
  return null;
}
// Patchwork guard bot: the crawler frame in carbon with patchwork plates and a gold lamp bar.
function dressGuard({root,body}){
  if(!geometry)return null;
  retone(root,'guard');
  const {addBatch}=geometry,p=queenPaint;
  addBatch(body,b=>{
    for(let k=0;k<5;k++)b.part('plate',-.5+k*.25,.62+(k%2)*.08,-.7,.22,.2,.06,[p.sun,p.turquoise,p.coral,p.trim,p.sun][k],0,0,0,glowing*.5);
    b.part('plate',0,.92,-.58,.8,.08,.06,p.gold,0,0,0,glowing*.7);
  });
  return null;
}
const register=(id,design)=>{if(!hullDesigns[id])hullDesigns[id]=design;};
register(minimaxModel,{id:'minimax',shape:'seam',paint:queenPaint.paint,trim:queenPaint.trim,light:queenPaint.light,radius:4.4,dress:dressQueen});
register(droneModel,{id:'remix-drone',shape:'lens',paint:0x2a2433,trim:queenPaint.trim,light:queenPaint.light,radius:2.2,dress:dressDrone});
register(guardModel,{id:'patch-guard',shape:'crawler',paint:0x3a3440,trim:queenPaint.trim,light:queenPaint.sun,radius:2.6,dress:dressGuard});
