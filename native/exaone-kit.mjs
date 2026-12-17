// S12-A: Exaone's frame 〈트라이-윙 엘리시온〉, one definition for chapter 12 and the arena (C-14).
// Gulf has no boss design for Exaone (its ELYSION is a player frame), so the frame is composed from the existing Gulf
// ace kit like chapter 11's Gpi: the humanoid campaign hull (duelist 'mirror' build: slim limbs, right-hand lance, left
// deflector) in the S12-BC sheet palette (white plating, plum trim, pink crystal), dressed on its rig joints with her
// own silhouette: the Tri-Wing (two wide crystal wings up and out, a tall crest wing in the middle, each with a lit
// core), the hex honeycomb shield on the left arm, spiked crest horns, plum skirt plates, twin back thrusters, the thin
// e-war halo the 20 s jamming ring flares from, and the long Elysion sniper rifle with its ice-blue energy cells. Pieces join the hull's tinted batch (same
// semi-real S2 finish, rim and wear). The research guards and recon drones of the neutral hub share the palette.
// BOSS-MECH-2: the frame now wears the dedicated GLB `assets/models/bosses/elysion.glb` (per-part TRELLIS.2 shells on the
// sheet's skeleton, one 2K atlas; art-source/bosses/PIPELINE.md, loader boss-glb.mjs). The kit composition below stays as the
// fallback when the GLB cannot load. No human figure is modelled anywhere (a machine frame only).
// A field that shows these frames awaits prepareExaoneKit() in its prepareEquipment before the traffic templates.
import {hullDesigns} from '../content/campaign/hulls.mjs';
import {dressBossGlb,keepGlbBase,loadBossGlb} from './boss-glb.mjs';

export const exaoneModel='rival-exaone-elysion',guardModel='rival-hub-guard',droneModel='rival-hub-drone';
// sRGB, from the S12-BC three-view sheet (stage12-elysion-sheet.png): warm white plating, plum trim, pink crystal
// wings and lamps, the rifle's ice-blue energy cells.
// S12-POLISH: deeper magenta crystal with a coral lower facet (sheet), so the wings read as cut crystal, not flat pink.
export const elysionPaint={paint:0xc9c1c8,trim:0x652a5f,light:0xff6cc6,frame:0x3d3046,core:0x6fd3ff,crystal:0xb4318f,crystalEdge:0x521a4c,coral:0xff8f7e};
export const elysionGlbUrl=new URL('../../assets/models/bosses/elysion.glb',import.meta.url).href;
// GLB joints the dressing needs (L is the frame's left, +X in the GLB).
const elysionGlbRequired=['ely-pelvis','ely-body','ely-head','ely-wings','ely-arm-L','ely-arm-R','ely-hip-L','ely-hip-R',
  'ely-knee-L','ely-knee-R','ely-hand-L','ely-hand-R','socket-hand-L','socket-hand-R','socket-jet-L','socket-jet-R'];
let geometry=null,loading=null,elysionGlb=null;
export const exaoneKitReady=()=>Boolean(geometry);
export const elysionGlbReady=()=>Boolean(elysionGlb);
export function prepareExaoneKit(){
  loading??=Promise.all([
    import('../render/geometry.mjs').then(m=>{geometry=m;}),
    loadBossGlb(elysionGlbUrl,elysionGlbRequired).then(g=>{elysionGlb=g;}).catch(error=>console.warn('Elysion GLB unavailable, kit frame kept',error)),
  ]).catch(error=>{loading=null;console.warn('Elysion kit unavailable',error);});
  return loading;
}
const glowing=1;
// Euler (XYZ) turning +Y onto the segment a->b, its length and midpoint (the batch parts are unit shapes along Y).
function aim(a,b){
  const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2],len=Math.hypot(dx,dy,dz)||1,ux=dx/len,uy=dy/len,uz=dz/len;
  let qx=uz,qy=0,qz=-ux,qw=uy+1;
  if(qw<1e-6){qx=1;qz=0;qw=0;}else{const n=Math.hypot(qx,qz,qw);qx/=n;qz/=n;qw/=n;}
  const m11=1-2*(qy*qy+qz*qz),m12=2*(qx*qy-qw*qz),m13=2*(qx*qz+qw*qy),m22=1-2*(qx*qx+qz*qz),m23=2*(qy*qz-qw*qx),m32=2*(qy*qz+qw*qx),m33=1-2*(qx*qx+qy*qy);
  const ey=Math.asin(Math.max(-1,Math.min(1,m13)));
  const [ex,ez]=Math.abs(m13)<.9999999?[Math.atan2(-m23,m33),Math.atan2(-m12,m11)]:[Math.atan2(m32,m22),0];
  return {len,mid:[(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2],rot:[ex,ey,ez]};
}
// A cut crystal between two points: a stretched faceted gem (pointed at both ends).
function gem(b,a,c,width,depth,color,em=0){const {len,mid,rot}=aim(a,c);b.part('ball',...mid,width,len,depth,color,...rot,em);}
const lerp=(a,c,t,dz=0)=>[a[0]+(c[0]-a[0])*t,a[1]+(c[1]-a[1])*t,a[2]+(c[2]-a[2])*t+dz];
// One crystal wing (sheet: long faceted magenta blades, a coral inner facet, a glowing pink core line and a dark plum
// rim along the outer edge): a plum hinge, the gem, the facet, the core, the rim.
function wing(b,p,root,tip,width){
  const [x0,y0,z0]=root,[x1,y1,z1]=tip;
  b.part('box',x0,y0,z0,.46,.46,.5,p.frame);
  const dx=x1-x0,dy=y1-y0,len=Math.hypot(dx,dy)||1,s=dx<-1e-6?-1:1,ox=s*dy/len,oy=-s*dx/len;
  const off=(pt,k)=>[pt[0]+ox*width*k,pt[1]+oy*width*k,pt[2]];
  gem(b,lerp(root,tip,-.04),lerp(tip,root,-.06),width,.34,p.crystal,.14);
  gem(b,off(lerp(root,tip,.1,-.07),-.16),off(lerp(root,tip,.78,-.07),-.12),width*.5,.3,p.coral,.18);
  b.link(lerp(root,tip,.06,-.12),lerp(root,tip,.9,-.12),width*.09,p.light,.06,glowing*.95);
  b.link(lerp(root,tip,.1,.13),lerp(root,tip,.82,.13),width*.07,p.light,.05,glowing*.8);
  b.link(off(lerp(root,tip,.12,.06),.36),off(lerp(root,tip,.86,.06),.2),width*.14,p.crystalEdge,.3);
}
function dressElysion(args){
  return elysionGlb?dressElysionGlb(args):dressElysionKit(args);
}
// GLB frame: the Tri-Wing (two crystal wings and the crest wing) rides its own group on the body so it breathes, spreads
// with speed and folds while the rail sniper aims, as the kit's wings do; the shield rides the left arm, the rifle the right.
function dressElysionGlb(args){
  const d=dressBossGlb(elysionGlb,args,{prefix:'ely',extra:[{name:'ely-wings',parent:'body'}]});
  return {...d,wings:d.groups['ely-wings'],halo:null,rail:null,pose:poseElysionGlb};
}
function poseElysionGlb(d,c,u,time){
  keepGlbBase(d,c);
  poseElysion(d,c,u,time);
}
function dressElysionKit({body,joints,limbs}){
  const dressing={wings:null,halo:null,rail:null,pose:poseElysion};
  if(!geometry)return dressing;
  const {addBatch,node}=geometry,p=elysionPaint;
  // The Tri-Wing (sheet): two wide crystal wings up and out from the shoulder blades, one tall crest wing in the
  // middle; they spread while boosting and fold a little while the rifle aims.
  const back=node(body,0,.7,.74);back.name='elysion-tri-wing';
  addBatch(back,b=>{
    b.part('box',0,0,0,.95,.8,.55,p.frame);
    for(const side of [-1,1]){
      wing(b,p,[side*.45,.15,.12],[side*2.7,2.35,.7],.95);
      wing(b,p,[side*.5,-.05,.16],[side*2.15,1.25,.85],.55);
    }
    wing(b,p,[0,.45,.15],[0,3.3,.45],.62);
    // Twin ice-blue thrusters on the back (sheet back view).
    for(const side of [-1,1]){b.part('round',side*.32,-.32,.36,.3,.2,.3,p.frame,Math.PI/2);b.part('round',side*.32,-.32,.47,.18,.05,.18,p.core,Math.PI/2,0,0,glowing);}
  });
  dressing.wings=back;
  // E-war halo behind the shoulders (the jamming ring flares from here).
  const halo=node(body,0,.95,1.0);halo.name='elysion-ewar-halo';
  addBatch(halo,b=>{
    b.part('ring',0,0,0,3.2,3.2,.7,p.frame,Math.PI/2);
    b.part('ring',0,0,-.02,2.95,2.95,.4,p.light,Math.PI/2,0,0,glowing*.35);
  });
  dressing.halo=halo;
  // Spiked crest horns, the crystal brow, the V chest lamp and the plum skirt plates.
  addBatch(body,b=>{
    for(const j of [-1,1]){b.part('fin',j*.22,1.75,-.08,.12,.95,.2,p.paint,.25,0,-j*.5);b.part('fin',j*.34,1.6,.02,.1,.6,.16,p.paint,.4,0,-j*.95);}
    b.part('fin',0,1.85,-.2,.18,.7,.22,p.crystal,.15,0,0,.6);
    b.part('plate',0,.55,-.62,.42,.16,.06,p.light,-.2,0,0,glowing*.9);
    for(const [a,len] of [[-1.05,1.0],[-.55,.85],[0,.8],[.55,.85],[1.05,1.0]]){
      const top=[Math.sin(a)*.55,-.2,-Math.cos(a)*.45],tip=[Math.sin(a)*.95,-.2-len,-Math.cos(a)*.62];
      b.link(top,tip,.36,p.trim,.08);
    }
  });
  // S12-POLISH: the sheet's plum armour on the white frame (chest panel under the V lamp, thigh plates, plum feet with
  // magenta shin lights) — it also sets her outline off the white dome.
  addBatch(body,b=>{b.part('plate',0,.36,-.58,.66,.5,.08,p.trim,-.2);b.part('plate',0,.05,-.6,.4,.28,.07,p.crystalEdge,-.1);});
  for(const {hip,ankle} of limbs??[]){
    addBatch(hip,b=>{b.part('plate',0,-.32,-.27,.3,.42,.08,p.trim,.05);b.part('plate',0,-.3,-.32,.08,.3,.03,p.light,.05,0,0,glowing*.7);});
    addBatch(ankle,b=>{b.part('plate',0,-.72,-.27,.74,.44,1.22,p.trim);b.part('plate',0,-.3,-.4,.12,.42,.05,p.light,0,0,0,glowing*.8);});
  }
  // Shoulder blades on both arms; the hex shield (pink honeycomb) on the left; the long sniper rifle on the right.
  for(const arm of joints)addBatch(arm,b=>{
    const side=arm===joints[0]?-1:1;
    b.part('fin',side*.42,.38,0,.24,.9,1.1,p.trim,0,0,side*.5);
    b.part('plate',side*.2,.42,-.3,.5,.2,.36,p.light,0,0,0,glowing*.5);
  });
  const left=joints[0],right=joints[1];
  if(left){
    const shield=node(left,-.36,-.78,-.62);shield.name='elysion-hex-shield';
    addBatch(shield,b=>{
      b.part('round',0,0,0,1.35,.2,1.6,p.trim,Math.PI/2,0,Math.PI/6);
      b.part('round',0,0,-.08,1.12,.08,1.36,p.crystal,Math.PI/2,0,Math.PI/6,.55);
      for(let k=0;k<6;k++){const a=k*Math.PI/3;b.part('box',Math.sin(a)*.5,Math.cos(a)*.62,-.14,.34,.04,.3,p.light,Math.PI/2,0,a,glowing*.8);}
    });
  }
  if(right){
    const rail=node(right,.1,-1.0,-.4);rail.name='elysion-rail-sniper';
    addBatch(rail,b=>{
      b.part('plate',0,0,-.4,.36,.46,1.5,p.frame);
      b.part('plate',0,0,-3.1,.16,.2,5.2,p.paint);
      for(let k=0;k<3;k++)b.part('box',0,.02,-1.4-k*.5,.22,.24,.36,p.core,0,0,0,glowing);
      b.part('round',0,.36,-1.2,.13,.7,.13,p.frame,Math.PI/2);
      b.part('round',0,0,-5.75,.2,.3,.2,p.frame,Math.PI/2);
      b.part('round',0,0,-5.93,.11,.05,.11,p.light,Math.PI/2,0,0,glowing);
    });
    dressing.rail=rail;
  }
  return dressing;
}
// The wings breathe, spread while the frame moves fast, fold in while the rail sniper aims (u.hubAim).
function poseElysion(d,c,u,time){
  const speed=Math.min(1,Math.hypot(u.vx||0,u.vz||0)/30),aim=u.hubAim?1:0;
  if(d.wings){d.wings.scale.set(1+.16*speed-.18*aim,1,1);d.wings.rotation.x=-.12*speed+.16*aim+Math.sin(time*1.3)*.02;}
  if(d.halo)d.halo.rotation.z=time*(u.hubRing?3.5:.35);
}
// Research guard: a white duelist biped with a long e-war pulse gun and a deflector on the left arm.
function dressGuard({joints,body}){
  if(!geometry||!joints[0])return null;
  const {addBatch}=geometry,p=elysionPaint;
  addBatch(joints[0],b=>{b.part('round',-.18,-.7,-.45,.66,.16,.66,p.frame,Math.PI/2);b.part('round',-.18,-.7,-.56,.42,.06,.42,p.light,Math.PI/2,0,0,glowing);});
  addBatch(body,b=>{b.part('fin',0,1.6,.1,.12,.7,.5,p.trim,.1);b.part('plate',0,.42,-.6,.5,.1,.06,p.light,-.2,0,0,glowing*.7);});
  return null;
}
// Recon drone: a white lens hull with a rose rim and the marker laser emitter under its nose.
function dressDrone({body}){
  if(!geometry)return null;
  const {addBatch}=geometry,p=elysionPaint;
  addBatch(body,b=>{
    b.part('ring',0,.02,0,2.4,2.4,1.2,p.trim,Math.PI/2);
    b.part('round',0,-.42,-.7,.26,.3,.26,p.frame,Math.PI/2);
    b.part('ball',0,-.42,-.86,.16,.16,.16,0xff6b6b,0,0,0,glowing);
  });
  return null;
}
const register=(id,design)=>{if(!hullDesigns[id])hullDesigns[id]=design;};
register(exaoneModel,{id:'exaone',shape:'mirror',paint:elysionPaint.paint,trim:elysionPaint.trim,light:elysionPaint.light,radius:4.5,dress:dressElysion});
register(guardModel,{id:'hub-guard',shape:'mirror',paint:0xdfe5ec,trim:0x7a8aa0,light:0x7dd3fc,radius:3.2,dress:dressGuard});
register(droneModel,{id:'hub-drone',shape:'lens',paint:0xeef1f5,trim:0xc2417f,light:0x7dd3fc,radius:2.1,dress:dressDrone});
