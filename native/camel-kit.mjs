// S18-A · C-02 다큰낙타-Ω kit composite (P-19 (b): the dedicated GLB is BOSS-MECH-4's; this kit fixes the part node names
// and sockets that GLB keeps). After the S18-BC 3-view sheet (art-source/stage18/keyart/stage18-camel-sheet.png): ivory
// ceramic armour over navy steel with gold trim, rounded pauldrons over thick legs with round cyan knee joints and navy
// hooves, two frustum cryo domes (glass band, crown windows, snowflake crest, ice spikes) with the core hatch between,
// a horse-like head (ears, visor, muzzle cannon) on a segmented neck with the snowflake chest shield, a segmented tail
// with an ice crystal tip, three icicle flak clusters per deck edge, icicles under the deck and pauldron edges.
// The Gulf 'camel' hull (box body, two cones, four legs, radius 5.1) was checked: scaled to 180 m it has no joints, no part
// nodes and no surface detail, so only its silhouette and palette carry over (paint 0x94c4d2 -> the sheet's ivory and navy).
// One skinned mesh, rigid binding (one bone per node): the whole fortress is one draw call (Quest 2 budget); the core glow
// is one more. Pattern coordinates come from the bind pose, so seams and panels never swim on the moving nodes.
// Model frame: x = across (right +), y = up (standing pose), z = -along (forward is -z). Root yaw = -fortress yaw.
// BOSS-MECH-4: buildCamel() swaps this composite for the dedicated GLB (assets/models/bosses/camel.glb, the same nodes and
// pose code; see the GLB section below) once kit.ready resolves; the composite stays when the GLB cannot load.
import * as T from 'three';
import {mergeGeometries} from '../vendor/three-addons/utils/BufferGeometryUtils.js';
import {fortress,legIds} from './camel-layout.mjs';

const F=fortress;
// BOSS-MECH-4 contract: node (bone) names and sockets. A dedicated GLB keeps these names; the game reads only these.
export const camelNodes=['C02_Body','C02_Neck','C02_Head','C02_Tail','C02_Hump_F','C02_Hump_R','C02_Shutter_F','C02_Shutter_R',
  'C02_Hatch_L','C02_Hatch_R','C02_Core',...F.guns.map((_,i)=>'C02_AA_'+(i+1)),
  ...legIds.flatMap(id=>['Thigh','Shin','Foot'].map(seg=>'C02_Leg_'+id.toUpperCase()+'_'+seg))];
export const camelSockets={
  'S_Knee_FL':'knee-fl','S_Knee_FR':'knee-fr','S_Knee_RL':'knee-rl','S_Knee_RR':'knee-rr',
  'S_Hump_F':'hump-f','S_Hump_R':'hump-r','S_Core':'core','S_Mortar':'mortar',
  ...Object.fromEntries(F.guns.map((g,i)=>['S_AA_'+(i+1),g.id])),
};
const nodeIndex=Object.fromEntries(camelNodes.map((n,i)=>[n,i]));
const hash=n=>{const x=Math.sin(n*127.1+311.7)*43758.5453;return x-Math.floor(x);};
// Surface kinds: 0 ivory ceramic armour, 1 navy steel, 2 gold trim, 3 gunmetal joints, 4 cryo glass, 5 ice crystal, 6 emissive cyan.
const K={ivory:0,navy:1,gold:2,metal:3,glass:4,ice:5,glow:6};

class KitBuilder{
  constructor(){this.parts=[];}
  put(geometry,node,kind,tone=.5,matrix=null){
    let g=geometry.index?geometry.toNonIndexed():geometry;if(g!==geometry)geometry.dispose();
    if(matrix)g.applyMatrix4(matrix);
    const n=g.attributes.position.count,bone=nodeIndex[node];
    if(bone==null)throw new Error('unknown node '+node);
    const c=new Float32Array(n*3).fill(0),k=new Float32Array(n).fill(kind),si=new Uint16Array(n*4),sw=new Float32Array(n*4);
    for(let i=0;i<n;i++){c[i*3]=tone;c[i*3+1]=bone/64;si[i*4]=bone;sw[i*4]=1;}
    g.setAttribute('color',new T.BufferAttribute(c,3));g.setAttribute('aKind',new T.BufferAttribute(k,1));
    g.setAttribute('skinIndex',new T.Uint16BufferAttribute(si,4));g.setAttribute('skinWeight',new T.BufferAttribute(sw,4));
    if(!g.attributes.uv)g.setAttribute('uv',new T.BufferAttribute(new Float32Array(n*2),2));
    this.parts.push(g);
  }
  box(node,kind,x,y,z,w,h,d,tone=.5,rx=0,ry=0,rz=0){this.put(new T.BoxGeometry(w,h,d),node,kind,tone,mat(x,y,z,rx,ry,rz));}
  // A box between two heights at an along range: x0..x1, y0..y1, along a0..a1 (z = -along).
  span(node,kind,x0,x1,y0,y1,a0,a1,tone=.5){this.box(node,kind,(x0+x1)/2,(y0+y1)/2,-(a0+a1)/2,x1-x0,y1-y0,a1-a0,tone);}
  cyl(node,kind,x,y,z,rt,rb,h,seg=16,tone=.5,rx=0,ry=0,rz=0,open=false){this.put(new T.CylinderGeometry(rt,rb,h,seg,1,open),node,kind,tone,mat(x,y,z,rx,ry,rz));}
  geo(node,kind,g,x,y,z,tone=.5,rx=0,ry=0,rz=0,s=1){this.put(g,node,kind,tone,mat(x,y,z,rx,ry,rz,s));}
}
const tmp=new T.Object3D();
function mat(x,y,z,rx=0,ry=0,rz=0,s=1){tmp.position.set(x,y,z);tmp.rotation.set(rx,ry,rz);tmp.scale.setScalar(s);tmp.updateMatrix();return tmp.matrix.clone();}
// Ice spike: a tapered 4-sided crystal pointing +y from its base.
const spike=(r,h)=>new T.ConeGeometry(r,h,5,1).translate(0,h/2,0);
function snowflake(b,node,x,y,z,size,flat=true){
  for(let k=0;k<3;k++){const a=k*Math.PI/3;
    if(flat)b.box(node,K.glow,x,y,z,size,.25,.42,.9,0,a,0);else b.box(node,K.glow,x,y,z,size,.42,.25,.9,0,0,a);
    for(const s of [-1,1]){const ox=Math.cos(a)*size*.32*s,oz=-Math.sin(a)*size*.32*s;
      if(flat){b.box(node,K.glow,x+ox,y,z+oz,size*.22,.22,.3,.9,0,a+.8,0);b.box(node,K.glow,x+ox,y,z+oz,size*.22,.22,.3,.9,0,a-.8,0);}
      else{b.box(node,K.glow,x+ox,y-oz,z,size*.22,.3,.22,.9,0,0,a+.8);b.box(node,K.glow,x+ox,y-oz,z,size*.22,.3,.22,.9,0,0,a-.8);}}}
}
// --- the body ---------------------------------------------------------------------------------------------------------------
function body(b){
  const N='C02_Body',D=F.deck,B=F.bottom,H=F.hull.half,a0=F.hull.rear,a1=F.hull.front;
  // Navy core, the ivory upper armour band in three runs, the deck plate, the belly.
  b.span(N,K.navy,-H+1.4,H-1.4,B,D-12,a0+2,a1-2,.45);
  for(const [s0,s1] of [[a0,-34],[-31,26],[29,a1]])for(const side of [-1,1]){
    const x0=side<0?-H:H-6.5,x1=side<0?-H+6.5:H;b.span(N,K.ivory,x0,x1,D-15,D-1.2,s0,s1,.42+hash(s0+side)*.16);
    // Gold edge trim and the navy inset groove under the armour.
    b.span(N,K.gold,side<0?-H-.25:H-.6,side<0?-H+.6:H+.25,D-15.6,D-14.6,s0,s1,.5);
  }
  b.span(N,K.ivory,-H+.5,H-.5,D-1.6,D,a0,a1,.5);
  b.span(N,K.metal,-H+3,H-3,B-1.4,B,a0+6,a1-6,.4);
  // Deck: navy grid inlays between the domes, raised plate runs, gold rails along both edges.
  for(let a=a0+4;a<a1-2;a+=9)b.span(N,K.navy,-H+7,H-7,D-.05,D+.15,a,a+.6,.4);
  for(const side of [-1,1]){b.span(N,K.gold,side*(H-1.6)-.3,side*(H-1.6)+.3,D,D+1.2,a0+1,a1-1,.55);
    for(let a=a0+3;a<a1;a+=7.5)b.span(N,K.gold,side*(H-1.6)-.25,side*(H-1.6)+.25,D,D+1.4,a,a+.5,.55);}
  // Pauldrons over the hips (the sheet's rounded shoulder armour), each with a top cap, a gold rim and a cyan slit.
  for(const [along,front] of [[F.hips.front,1],[F.hips.rear,0]])for(const side of [-1,1]){
    const x=side*(H+4),z=-along;
    b.box(N,K.ivory,x,B+9,z,12,24,32,.55);
    b.box(N,K.ivory,x-side*1.5,B+22.6,z,10.5,4,30,.6,0,0,side*.18);
    b.box(N,K.ivory,x+side*4.4,B-.5,z,5,7,27,.5,0,0,-side*.25);
    b.box(N,K.gold,x+side*6.1,B+9,z,.6,22,30.5,.55);
    b.box(N,K.navy,x+side*6.3,B+9,z,.5,9,22,.4);
    b.box(N,K.glow,x+side*6.6,B+12,z,.3,1,18,.85);
    for(const dz of [-11,11])b.box(N,K.navy,x+side*6.3,B+2,z+dz,.7,8,5,.4);
    void front;
  }
  // The side round hatch (porthole) and the side pipes, cyan slits along the navy band.
  for(const side of [-1,1]){
    b.cyl(N,K.gold,side*(H+.1),B+10,20,6.2,6.2,1.2,20,.55,0,0,Math.PI/2);
    b.cyl(N,K.navy,side*(H+.45),B+10,20,4.6,4.6,1,20,.4,0,0,Math.PI/2);
    for(const dy of [-1.4,0,1.4])b.box(N,K.glow,side*(H+1),B+10+dy,20,.3,.55,5,.85);
    b.cyl(N,K.metal,side*(H-.2),B+3.5,-4,1.1,1.1,100,8,.45,Math.PI/2,0,0);
    b.cyl(N,K.metal,side*(H-.6),B+6,-8,.8,.8,70,8,.45,Math.PI/2,0,0);
    for(let a=a0+10;a<a1-8;a+=13)b.span(N,K.glow,side*(H-1.2)-.2,side*(H-1.2)+.2,B+7,B+9.5,a,a+3.5,.8);
  }
  // Chest: ivory plate stack under the neck with the navy kite shield, gold rim and the snowflake.
  b.span(N,K.ivory,-15,15,B+3,D-3,a1-2,a1+7,.52);
  b.box(N,K.navy,0,B+15,-(a1+7.6),18,22,1.2,.4);
  b.box(N,K.gold,0,B+26.2,-(a1+7.9),19,1,1.6,.55);b.box(N,K.gold,0,B+4,-(a1+7.9),12,1,1.6,.55);
  for(const side of [-1,1])b.box(N,K.gold,side*9.4,B+15,-(a1+7.9),1,22,1.6,.55);
  snowflake(b,N,0,B+16,-(a1+8.4),11,false);
  // Icicles under the armour edges and the pauldrons (ice).
  let k=0;
  for(const side of [-1,1])for(let a=a0+1;a<a1;a+=2.7+hash(k)*2.4){
    const len=2+hash(k*3.1)*5.5;b.geo(N,K.ice,spike(.45+hash(k)*.35,len),side*(H-.4),D-15.6,-a,.6,Math.PI,0,0);k++;}
  for(const [along] of [[F.hips.front],[F.hips.rear]])for(const side of [-1,1])for(let i=0;i<6;i++){
    const len=2+hash(k*5.7)*4;b.geo(N,K.ice,spike(.5,len),side*(H+2.5+3*hash(k)),F.bottom-1,-along+(i-2.5)*4,.6,Math.PI,0,0);k++;}
  // Core hatch rim (the hatch doors and the core are their own nodes).
  b.cyl(N,K.gold,0,D+.25,-F.core.along,F.core.r+2.2,F.core.r+2.6,.6,28,.55);
  b.cyl(N,K.navy,0,D+.3,-F.core.along,F.core.r+1.2,F.core.r+1.2,.62,28,.35);
}
function neckHead(b){
  const D=F.deck,a1=F.hull.front;
  // Neck: four rising segments (ivory over navy, a cyan seam down the front).
  for(let i=0;i<4;i++){
    const t=i/3,along=a1+3+i*4.6,y=D-3+i*4.4,w=8-i*.5;
    b.box('C02_Neck',K.navy,0,y,-along,w*1.8,9,6.2,.42,-.55,0,0);
    b.box('C02_Neck',K.ivory,0,y+1.6,-along+.4,w*1.95,6,5,.5+t*.1,-.55,0,0);
    b.box('C02_Neck',K.glow,0,y-1.2,-along-3.2,1,6,.4,.85,-.55,0,0);
    b.box('C02_Neck',K.gold,0,y+4.4,-along+1.4,w*1.95+.3,.5,1,.55,-.55,0,0);
  }
  // Head: skull, muzzle, the muzzle cannon (cyan ring), visor, ears, cheek discs, a crest gem.
  const H='C02_Head',hy=D+10,ha=a1+22;
  b.box(H,K.ivory,0,hy+1,-ha,13,11,14,.55);
  b.box(H,K.navy,0,hy-1.6,-(ha+6),10,7,10,.42);
  b.box(H,K.ivory,0,hy+1.8,-(ha+7),10.6,3.6,10,.6,.12,0,0);
  b.cyl(H,K.metal,0,hy-1.4,-(ha+12.5),2.8,3.3,5,16,.45,Math.PI/2,0,0);
  b.cyl(H,K.glow,0,hy-1.4,-(ha+15.1),2.2,2.2,.4,16,.9,Math.PI/2,0,0);
  b.cyl(H,K.gold,0,hy-1.4,-(ha+10.2),3.6,3.6,.8,16,.55,Math.PI/2,0,0);
  for(const side of [-1,1]){
    b.box(H,K.glow,side*4.2,hy+3.2,-(ha+4.5),3.8,1.1,2.2,.95,0,side*.25,0);
    b.geo(H,K.ivory,new T.ConeGeometry(2.2,8,4,1).translate(0,4,0),side*3.6,hy+6.5,-(ha-3),.55,-.15,0,-side*.12);
    b.geo(H,K.glow,new T.ConeGeometry(1,5.5,4,1).translate(0,2.75,0),side*3.6,hy+7,-(ha-3.4),.8,-.15,0,-side*.12);
    b.cyl(H,K.gold,side*6.6,hy+1,-(ha-1),2.6,2.6,.8,14,.55,0,0,Math.PI/2);
    b.cyl(H,K.glow,side*7.05,hy+1,-(ha-1),1.4,1.4,.3,14,.85,0,0,Math.PI/2);
  }
  b.geo(H,K.ice,new T.OctahedronGeometry(1.6,0),0,hy+7.4,-(ha+2),.7,0,.3,0);
}
function tail(b){
  const N='C02_Tail',D=F.deck,a0=F.hull.rear;
  let y=D-8,along=a0-1;
  for(let i=0;i<5;i++){
    const r=3.6-i*.35,dy=-2.6-i*.4,da=-5.6;
    b.cyl(N,i%2?K.navy:K.ivory,0,y,-along,r,r*.92,5.2,10,.5,Math.PI/2-.35-i*.12,0,0);
    b.cyl(N,K.gold,0,y-.4,-along+2.4,r+.2,r+.2,.7,10,.55,Math.PI/2-.35-i*.12,0,0);
    y+=dy;along+=da;
  }
  for(let i=0;i<6;i++){const a=i/6*Math.PI*2;
    b.geo(N,K.ice,spike(.9,7+hash(i)*3),Math.cos(a)*1.2,y+1,-along+Math.sin(a)*1.2,.65,2.4+Math.cos(a)*.5,0,Math.sin(a)*.5);}
}
function domes(b){
  const D=F.deck;
  for(const h of F.humps){
    const N='C02_Hump_'+h.id.toUpperCase(),S='C02_Shutter_'+h.id.toUpperCase(),z=-h.along;
    b.cyl(N,K.ivory,0,D+1.5,z,16,16.5,3,28,.5);
    b.cyl(N,K.ivory,0,D+8.5,z,11.4,15.8,11,28,.55);
    b.cyl(N,K.glass,0,D+8,z,13.1,14.8,5.2,28,h.id==='f'?.25:.75,0,0,0,true);
    b.cyl(N,K.navy,0,D+16,z,10,10.6,4.6,24,.4);
    b.cyl(N,K.gold,0,D+18.4,z,10.4,10.4,.6,24,.55);
    b.cyl(N,K.gold,0,D+13.6,z,11.8,11.8,.6,24,.55);
    for(let i=0;i<12;i++){const a=i/12*Math.PI*2;b.box(N,K.glow,Math.sin(a)*10.3,D+16,z+Math.cos(a)*10.3,1.6,2.2,.4,.9,0,a,0);}
    // The cryo circuit line across the frustum (cyan dots), the crest snowflake, ice spikes on the crown.
    for(let i=0;i<9;i++){const a=-.9+i*.22,r=13.6-i*.12;b.box(N,K.glow,Math.sin(a)*r,D+6.5+i*.55,z+Math.cos(a)*r,.9,.9,.9,.9,0,a,0);}
    snowflake(b,N,0,D+19.2,z,6,true);
    for(let i=0;i<3;i++){const a=i/3*Math.PI*2+.4;b.geo(N,K.ice,spike(.7,6+hash(i+h.along)*2),Math.sin(a)*7,D+18.5,z+Math.cos(a)*7,.7,Math.cos(a)*.4,0,-Math.sin(a)*.4);}
    // Shutters over the glass band (closed until phase 2; they lift and the band glows).
    for(let i=0;i<8;i++){const a=i/8*Math.PI*2;b.box(S,K.ivory,Math.sin(a)*14.3,D+8,z+Math.cos(a)*14.3,10.5,5.6,1,.45,0,a,-.0);}
  }
}
function hatchCore(b){
  const D=F.deck,z=-F.core.along,r=F.core.r;
  for(const side of [-1,1]){const N=side<0?'C02_Hatch_L':'C02_Hatch_R';
    b.box(N,K.ivory,side*r*.5,D+.9,z,r,1.2,r*2,.55);b.box(N,K.gold,side*.15,D+1.6,z,.4,.4,r*2,.55);
    for(const dz of [-r*.6,0,r*.6])b.box(N,K.navy,side*r*.5,D+1.55,z+dz,r*.7,.12,.5,.4);}
  // The core itself (built at its node origin): a glowing ice-blue reactor sphere in a navy cage.
  b.geo('C02_Core',K.glow,new T.IcosahedronGeometry(F.core.r*.62,2),0,0,0,1);
  for(let i=0;i<3;i++)b.geo('C02_Core',K.gold,new T.TorusGeometry(F.core.r*.8,.22,6,32),0,0,0,.55,Math.PI/2,i*Math.PI/3,0);
}
function flak(b){
  const D=F.deck;
  F.guns.forEach((g,i)=>{const N='C02_AA_'+(i+1),x=g.across,z=-g.along,out=Math.sign(g.across);
    b.cyl(N,K.gold,x,D+.6,z,2.8,3.2,1.2,12,.55);
    for(let k=0;k<4;k++)b.geo(N,K.ice,spike(.75,7.5),x+out*(k-1.5)*.4,D+1,z+(k-1.5)*1.5,.7,(k-1.5)*.15,0,-out*.55);});
}
// --- legs (built at their node origin, hanging along -y; the foot with its sole at y 0) -----------------------------------------
function legs(b){
  for(const id of legIds){
    const L=id.toUpperCase(),th='C02_Leg_'+L+'_Thigh',sh='C02_Leg_'+L+'_Shin',ft='C02_Leg_'+L+'_Foot';
    b.box(th,K.metal,0,-F.thigh/2,0,10,F.thigh,11,.45);
    b.box(th,K.ivory,0,-F.thigh*.42,0,17,F.thigh*.74,18,.55);
    b.box(th,K.ivory,0,-F.thigh*.4,-9.4,13,F.thigh*.6,2,.62,.08,0,0);
    for(const side of [-1,1])b.box(th,K.navy,side*8.7,-F.thigh*.45,0,.8,F.thigh*.5,12,.4);
    b.box(th,K.gold,0,-F.thigh*.8,0,17.6,.8,18.6,.55);
    b.box(th,K.glow,0,-F.thigh*.45,-10.5,1.2,F.thigh*.4,.3,.8);
    // Knee: the round joint with its cyan ring (the part's lock point).
    b.cyl(sh,K.metal,0,0,0,8,8,18,24,.45,0,0,Math.PI/2);
    for(const side of [-1,1]){b.cyl(sh,K.gold,side*9.2,0,0,7.8,7.8,1,24,.55,0,0,Math.PI/2);b.cyl(sh,K.navy,side*9.8,0,0,6,6,.6,24,.4,0,0,Math.PI/2);
      b.cyl(sh,K.glow,side*10.2,0,0,4.2,4.2,.4,24,.95,0,0,Math.PI/2);}
    b.geo(sh,K.ivory,new T.CylinderGeometry(9,11.6,F.shin*.8,4,1).rotateY(Math.PI/4).translate(0,-F.shin*.52,0),0,0,0,.55);
    b.box(sh,K.navy,0,-F.shin*.62,-7.6,11,5.5,1.2,.4);
    b.box(sh,K.glow,0,-F.shin*.62,-8.3,7.4,1,.3,.85);
    b.box(sh,K.gold,0,-F.shin*.22,-7.9,13,.8,1.2,.55);
    for(const side of [-1,1])b.box(sh,K.navy,side*7.4,-F.shin*.55,0,1,F.shin*.5,9,.4,0,0,side*.12);
    // Hoof: navy sole block, ivory toe plates, a gold band.
    b.span(ft,K.navy,-F.foot.across/2,F.foot.across/2,0,F.foot.h*.62,-F.foot.along/2+2,F.foot.along/2+2,.4);
    for(let t=0;t<3;t++)b.box(ft,K.ivory,(t-1)*3.9,F.foot.h*.7,-(F.foot.along/2+1-t%2*.6),3.6,F.foot.h*.75,5,.55,-.25,0,0);
    b.box(ft,K.ivory,0,F.foot.h*.8,1.5,F.foot.across*.8,F.foot.h*.6,F.foot.along*.55,.5);
    b.box(ft,K.gold,0,F.foot.h*.62,-2,F.foot.across+.3,.6,F.foot.along*.7,.55);
  }
}
// --- the S2 surface --------------------------------------------------------------------------------------------------------------
const glsl=`
float cHash(vec2 p){p=mod(p,289.);vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float cNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(cHash(i),cHash(i+vec2(1,0)),f.x),mix(cHash(i+vec2(0,1)),cHash(i+vec2(1,1)),f.x),f.y);}
float cEdge(float u,float span){float f=fract(u/span);return min(f,1.-f)*span;}
`;
export function camelMaterial(state){
  const m=new T.MeshStandardMaterial({vertexColors:true,roughness:.7,metalness:.1});
  m.onBeforeCompile=shader=>{
    shader.uniforms.cNodeGlow={value:state.nodeGlow};shader.uniforms.cClock=state.clock;shader.uniforms.cFrost=state.frost;
    shader.vertexShader='attribute float aKind;varying float cKind,cNode;varying vec3 cLocal,cLN,cWN;varying vec2 cUv;\n'+
      shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ncKind=aKind;cNode=color.g*64.;cLocal=position;cLN=normal;cUv=uv;')
      .replace('#include <defaultnormal_vertex>','#include <defaultnormal_vertex>\ncWN=normalize(mat3(modelMatrix)*objectNormal);');
    shader.fragmentShader='uniform float cNodeGlow[32];uniform float cClock,cFrost;varying float cKind,cNode;varying vec3 cLocal,cLN,cWN;varying vec2 cUv;\nvec3 cGlow;float cRough,cMetal;\n'+glsl+
      shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      vec3 n=normalize(cWN),an=abs(cLN);float kind=floor(cKind+.5),tone=diffuseColor.r;int node=int(cNode+.5);
      float glow=cNodeGlow[node];
      vec2 side=an.x>an.z&&an.x>an.y?cLocal.zy:an.y>an.z?cLocal.xz:cLocal.xy;
      vec2 q=min(cUv,1.-cUv);float bevel=1.-smoothstep(.006,.035,min(q.x,q.y));
      float up=smoothstep(.55,.82,n.y),under=smoothstep(.2,.7,-n.y);
      vec3 snow=vec3(.88,.92,.96)*(.93+.07*cNoise(cLocal.xz*.4));
      vec3 c=diffuseColor.rgb;cGlow=vec3(0.);cRough=.7;cMetal=.1;
      if(kind<.5){
        // Ivory ceramic armour: panels of uneven size, recessed seams with grime, fake bevels, chipped edges showing the navy
        // undercoat, frost creeping down from the top, icy drip streaks, snow on every up face.
        float sx=4.+3.*cHash(floor(side/vec2(9.,7.))+tone*7.),sy=3.+2.5*cHash(floor(side/vec2(7.,9.))+tone*3.);
        float seam=1.-smoothstep(.0,.09,min(cEdge(side.x,sx),cEdge(side.y,sy)));
        c=mix(vec3(.80,.78,.72),vec3(.93,.91,.86),cNoise(side*.11+tone*13.))*(1.-.5*seam);
        c=mix(c,c*.86,step(.72,cHash(floor(side/vec2(sx,sy))+tone*5.))*.6);
        c+=bevel*vec3(.12,.12,.1);
        float chip=smoothstep(.78,.86,cNoise(side*.9+tone*4.))*max(bevel,seam*.6);
        c=mix(c,vec3(.15,.19,.27),chip*.8);
        float streak=smoothstep(.62,.9,cNoise(vec2(side.x*.7,cLocal.y*.04)))*(1.-up)*(1.-under);
        c=mix(c,vec3(.80,.88,.94),streak*.35);
        c=mix(c,c*.7,under*.5);
        cRough=mix(.55,.85,seam);cMetal=.05;
      }else if(kind<1.5){
        float rib=1.-smoothstep(.0,.06,cEdge(side.y,2.4));float riv=step(.82,cHash(floor(side*1.6)))*step(cEdge(side.x,3.),.35);
        c=vec3(.13,.17,.25)*(.85+.3*cNoise(side*.3+tone*9.))*(1.-.35*rib)+riv*vec3(.12);
        c+=bevel*vec3(.08,.1,.14);cRough=.42;cMetal=.62;
      }else if(kind<2.5){
        c=vec3(.66,.52,.28)*(.8+.35*cNoise(vec2(side.x*3.,side.y*.2)))+bevel*vec3(.25,.2,.1);cRough=.32;cMetal=.88;
      }else if(kind<3.5){
        c=vec3(.21,.23,.27)*(.8+.4*cNoise(side*1.4))+bevel*vec3(.1);cRough=.4;cMetal=.75;
      }else if(kind<4.5){
        // Cryo glass band: deep ice blue, a slow inner swirl; it brightens when the shutters open, dies when broken.
        float sw=cNoise(vec2(atan(cLocal.x,cLocal.z+${(F.humps[0].along).toFixed(1)}*0.)*4.+cClock*.4,cLocal.y*.6));
        c=mix(vec3(.05,.22,.34),vec3(.25,.62,.78),sw*.6);
        cGlow=vec3(.12,.75,.95)*(.25+.75*sw)*max(glow,0.)*1.4+vec3(.03,.1,.14)*(1.-max(glow,0.));
        if(glow<0.){c=vec3(.06,.08,.1)+vec3(.1)*step(.8,cNoise(side*2.));cGlow=vec3(0.);}
        cRough=.12;cMetal=.2;
      }else if(kind<5.5){
        c=vec3(.62,.85,.96);cGlow=vec3(.10,.42,.62)*(.6+.4*cNoise(cLocal.xy*.8+cClock*.3));cRough=.1;cMetal=.0;
      }else{
        c=vec3(.2,.8,1.);cGlow=vec3(.25,.9,1.)*(1.3+.25*sin(cClock*3.+cLocal.y*.2))*max(glow,.08);
      }
      // Snow caps on every face that looks up (ice and glow stay clear), frost whitening in the storm.
      if(kind<3.5){c=mix(c,snow,up*.92);c=mix(c,vec3(.9,.94,.98),cFrost*.25);cRough=mix(cRough,.9,up);cMetal=mix(cMetal,0.,up);}
      diffuseColor.rgb=c;`)
      .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance+=cGlow;')
      .replace('#include <roughnessmap_fragment>','float roughnessFactor=clamp(cRough,.05,1.);')
      .replace('#include <metalnessmap_fragment>','float metalnessFactor=clamp(cMetal,0.,1.);');
  };
  m.customProgramCacheKey=()=>'camel-kit-s2';
  return m;
}

// --- BOSS-MECH-4: the dedicated GLB (art-source/bosses/camel, PIPELINE.md 11) ------------------------------------------------
// assets/models/bosses/camel.glb: one skinned mesh, rigid per-part weights on the contract's nodes, one RGBA atlas (alpha =
// 1 - lamp glow). GLB metres = kit metres; +Y up, the fortress faces +Z, its left is +X, so a GLB point p is R_y(pi) p in this
// kit's frame. The legs stand in camel-layout's rest stance (walking false, gait 0, crouch 0); each segment is brought into
// its bone frame the way poseCamel turns it (thigh: down -> hip-knee, shin: down -> knee-ankle, foot and core: their
// points), every other node keeps its kit-frame position (the pose translates it). The kit composite stays the fallback.
export const camelGlbUrl=new URL('../../assets/models/bosses/camel.glb',import.meta.url).href;
let camelGlb=null,camelLoading=null;
export const camelGlbReady=()=>Boolean(camelGlb);
export function prepareCamelGlb(){
  camelLoading??=loadCamelGlb(camelGlbUrl).then(g=>{camelGlb=g;}).catch(error=>console.warn('C-02 GLB unavailable, kit composite kept',error));
  return camelLoading;
}
const turnY=new T.Matrix4().makeRotationY(Math.PI);
async function loadCamelGlb(url){
  const {GLTFLoader}=await import('../vendor/three-addons/loaders/GLTFLoader.js');
  const doc=await new GLTFLoader().loadAsync(url);
  const scene=doc.scene;scene.updateMatrixWorld(true);
  const nodes=new Map();let skinned=null;
  scene.traverse(o=>{if(o.name&&!nodes.has(o.name))nodes.set(o.name,o);if(o.isSkinnedMesh&&!skinned)skinned=o;});
  const missing=[...camelNodes,...Object.keys(camelSockets)].filter(name=>!nodes.has(name));
  if(missing.length)throw new Error('C-02 GLB nodes missing: '+missing.join(', '));
  if(!skinned?.geometry.attributes.skinIndex)throw new Error('C-02 GLB needs one skinned mesh');
  const atlas=skinned.material?.map;
  if(!atlas)throw new Error('C-02 GLB must paint from one atlas');
  atlas.anisotropy=4;
  return {...camelBindGeometry(skinned,name=>nodes.get(name).matrixWorld),atlas};
}
// The GLB skin in the kit's bone frames (also used by the hull check without a renderer): `skinned` is a skinned mesh
// (geometry, skeleton.bones names, matrixWorld), `restWorld(name)` a node's rest world matrix in GLB space.
export function camelBindGeometry(skinned,restWorld){
  // Rest pivots in the kit frame and each node's rest-world -> bone-local matrix.
  const at=name=>new T.Vector3().setFromMatrixPosition(restWorld(name)).applyMatrix4(turnY);
  const local=new Map();
  for(const name of camelNodes){
    const m=name.match(/^C02_Leg_(\w\w)_(Thigh|Shin|Foot)$/);
    if(m){
      const pivot=at(name);
      if(m[2]==='Foot'){local.set(name,new T.Matrix4().makeTranslation(-pivot.x,-pivot.y,-pivot.z));continue;}
      const end=m[2]==='Thigh'?at(`C02_Leg_${m[1]}_Shin`):at(`C02_Leg_${m[1]}_Foot`).add(new T.Vector3(0,F.foot.h,0));
      const q=new T.Quaternion().setFromUnitVectors(down,end.sub(pivot).normalize());
      local.set(name,new T.Matrix4().compose(pivot,q,new T.Vector3(1,1,1)).invert());
    }else if(name==='C02_Core'){const p=at(name);local.set(name,new T.Matrix4().makeTranslation(-p.x,-p.y,-p.z));}
    else local.set(name,new T.Matrix4());
  }
  // Split the rigid skin back per vertex (largest weight), carry every vertex into its bone frame.
  const g=skinned.geometry,pos=g.attributes.position,nrm=g.attributes.normal,uv=g.attributes.uv,si=g.attributes.skinIndex,sw=g.attributes.skinWeight;
  const bones=skinned.skeleton.bones,n=pos.count,world=new T.Matrix4().multiplyMatrices(turnY,skinned.matrixWorld);
  const P=new Float32Array(n*3),N=new Float32Array(n*3),U=new Float32Array(n*2),J=new Uint16Array(n*4),W=new Float32Array(n*4),K=new Float32Array(n);
  const v=new T.Vector3(),w=new T.Vector3(),m3=new T.Matrix3(),full=new T.Matrix4();
  const unknown=new Set();
  for(let i=0;i<n;i++){
    let best=0;for(let k=1;k<4;k++)if(sw.getComponent(i,k)>sw.getComponent(i,best))best=k;
    const name=bones[si.getComponent(i,best)].name,bone=nodeIndex[name];
    if(bone==null){unknown.add(name);continue;}
    full.multiplyMatrices(local.get(name),world);m3.getNormalMatrix(full);
    v.fromBufferAttribute(pos,i).applyMatrix4(full);w.fromBufferAttribute(nrm,i).applyMatrix3(m3).normalize();
    P.set([v.x,v.y,v.z],i*3);N.set([w.x,w.y,w.z],i*3);U[i*2]=uv.getX(i);U[i*2+1]=uv.getY(i);
    J[i*4]=bone;W[i*4]=1;K[i]=bone;
  }
  if(unknown.size)throw new Error('C-02 GLB weights on bones outside the contract: '+[...unknown].join(', '));
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.BufferAttribute(P,3));geometry.setAttribute('normal',new T.BufferAttribute(N,3));
  geometry.setAttribute('uv',new T.BufferAttribute(U,2));geometry.setAttribute('skinIndex',new T.Uint16BufferAttribute(J,4));
  geometry.setAttribute('skinWeight',new T.BufferAttribute(W,4));geometry.setAttribute('aNode',new T.BufferAttribute(K,1));
  geometry.setIndex(g.index.clone());geometry.computeBoundingSphere();
  return {geometry,triangles:g.index.count/3};
}
// The GLB surface: the atlas paints the colour, its alpha the lamps (cyan lamps, the cryo glass and the ice glow per node
// like the kit's: dim before phase 2, dark when a dome breaks, dim on a broken leg); the kit's S2 rules stay on top
// (material-specific gloss read from the paint, snow caps on every up face, frost in the storm, darker undersides).
export function camelGlbMaterial(state,atlas){
  const m=new T.MeshStandardMaterial({map:atlas,roughness:.62,metalness:.08});
  m.onBeforeCompile=shader=>{
    shader.uniforms.cNodeGlow={value:state.nodeGlow};shader.uniforms.cClock=state.clock;shader.uniforms.cFrost=state.frost;
    shader.vertexShader='attribute float aNode;varying float cNode;varying vec3 cLocal,cWN;\n'+
      shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ncNode=aNode;cLocal=position;')
      .replace('#include <defaultnormal_vertex>','#include <defaultnormal_vertex>\ncWN=normalize(mat3(modelMatrix)*objectNormal);');
    shader.fragmentShader='uniform float cNodeGlow[32];uniform float cClock,cFrost;varying float cNode;varying vec3 cLocal,cWN;\nvec3 cGlow;float cRough,cMetal;\n'+glsl+
      shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
      float atlasGlow=1.-diffuseColor.a;diffuseColor.a=1.;
      vec3 n=normalize(cWN),c=diffuseColor.rgb;int node=int(cNode+.5);float glow=cNodeGlow[node];
      float lum=dot(c,vec3(.2126,.7152,.0722)),lamp=smoothstep(.04,.45,atlasGlow);
      float up=smoothstep(.55,.82,n.y),under=smoothstep(.2,.7,-n.y);
      cRough=.62;cMetal=.06;
      if(c.r-c.b>.45*c.r&&lum>.08){cRough=.32;cMetal=.85;}
      else if(c.b>c.r*1.25&&lum<.14){cRough=.42;cMetal=.55;}
      else if(lum<.04){cRough=.45;cMetal=.7;}
      else{float b=cNoise(cLocal.xz*.09+cLocal.y*.05);c*=.94+.1*b;}
      // Lamps, glass and ice: lit per node (the kit's nodeGlow), dark and cracked when the node breaks (glow < 0).
      cGlow=c*(1.1+.7*atlasGlow)*lamp*max(glow,.08)*1.35;
      if(glow<0.){cGlow=vec3(0.);c=mix(c,vec3(.06,.08,.1)+vec3(.1)*step(.8,cNoise(cLocal.xy*2.)),lamp);}
      // A broken node (a leg at glow .08, a dome at -1, the fallen hull) reads as damaged: blotchy soot over the paint.
      float wreck=glow<0.?1.:smoothstep(.2,.08,glow);
      c=mix(c,c*vec3(.42,.4,.38),wreck*(.3+.45*cNoise(cLocal.xz*.21+cLocal.y*.17)));
      vec3 snow=vec3(.88,.92,.96)*(.93+.07*cNoise(cLocal.xz*.4));
      // Wind-swept snow on the up faces: drifts on the light armour, thinner on the navy deck plates (the sheet's top view
      // keeps the navy deck and its rings readable; a fully white deck melted into the snowfield seen from above).
      float drift=smoothstep(.3,.75,cNoise(cLocal.xz*.07+3.1)*.7+cNoise(cLocal.xz*.31)*.3);
      c=mix(c,snow,up*mix(.3,.88,drift)*mix(.35,1.,smoothstep(.08,.35,lum))*(1.-lamp));c=mix(c,vec3(.9,.94,.98),cFrost*.25*(1.-lamp));
      c=mix(c,c*.7,under*.5);
      cRough=mix(cRough,.9,up*(1.-lamp));cMetal=mix(cMetal,0.,up);
      diffuseColor.rgb=c;`)
      .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance+=cGlow;')
      .replace('#include <roughnessmap_fragment>','float roughnessFactor=clamp(cRough,.05,1.);')
      .replace('#include <metalnessmap_fragment>','float metalnessFactor=clamp(cMetal,0.,1.);');
  };
  m.customProgramCacheKey=()=>'camel-glb-s2';
  return m;
}
// Swap a built kit onto the GLB (same bones, same state, same pose code): the kit mesh leaves, the GLB mesh takes its bones.
export function dressCamelGlb(kit,glb){
  const old=kit.mesh,rootBone=old.children.find(o=>o.isBone);
  const mesh=new T.SkinnedMesh(glb.geometry,camelGlbMaterial(kit.state,glb.atlas));mesh.name='camel-fortress-glb';mesh.frustumCulled=false;
  mesh.add(rootBone);
  // The bones are posed already; bind against identity inverses (the geometry is in each bone's own frame).
  const bones=camelNodes.map(name=>kit.bones[name]);
  mesh.bind(new T.Skeleton(bones,bones.map(()=>new T.Matrix4())),new T.Matrix4());
  old.removeFromParent();old.geometry.dispose();old.material.dispose();old.skeleton.dispose();
  kit.root.add(mesh);kit.mesh=mesh;kit.triangles=glb.triangles;kit.glb=true;
  return kit;
}

// Build the kit: one skinned mesh, one bone per node (flat under the root), plus the core glow card. `kit.ready` resolves
// once the GLB has replaced the composite (or failed to load, keeping it); a field awaits it in its prepare().
export function buildCamel(){
  const kit=buildCamelKit();
  kit.glb=false;
  kit.ready=prepareCamelGlb().then(()=>{if(camelGlb&&!kit.glb)dressCamelGlb(kit,camelGlb);return kit;});
  return kit;
}
export function buildCamelKit(){
  const b=new KitBuilder();
  body(b);neckHead(b);tail(b);domes(b);hatchCore(b);flak(b);legs(b);
  const geometry=mergeGeometries(b.parts);for(const g of b.parts)g.dispose();
  geometry.computeBoundingSphere();
  const state={clock:{value:0},frost:{value:0},nodeGlow:new Array(32).fill(1)};
  const material=camelMaterial(state);
  const root=new T.Group();root.name='camel-fortress';
  const bones=camelNodes.map(name=>{const bone=new T.Bone();bone.name=name;return bone;});
  const rootBone=new T.Bone();rootBone.name='C02_Root';for(const bone of bones)rootBone.add(bone);
  const mesh=new T.SkinnedMesh(geometry,material);mesh.name='camel-fortress-kit';mesh.frustumCulled=false;
  mesh.add(rootBone);mesh.bind(new T.Skeleton(bones));
  root.add(mesh);
  const byName=Object.fromEntries(bones.map(b=>[b.name,b]));
  // The core glow: an additive card that faces the eye (phase 3).
  // A soft round falloff (a sprite without a map draws a solid square): generated in memory, no file.
  const size=64,px=new Uint8Array(size*size*4);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){const r=Math.hypot(x-size/2+.5,y-size/2+.5)/(size/2),a=Math.max(0,1-r)**2.2,i=(y*size+x)*4;
    px[i]=px[i+1]=px[i+2]=255;px[i+3]=Math.round(a*255);}
  const glowMap=new T.DataTexture(px,size,size,T.RGBAFormat);glowMap.needsUpdate=true;
  const glowMat=new T.SpriteMaterial({map:glowMap,color:0x8ff3ff,transparent:true,opacity:0,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false});
  const coreGlow=new T.Sprite(glowMat);coreGlow.name='camel-fx-core-glow';coreGlow.scale.setScalar(11);root.add(coreGlow);
  return {root,mesh,bones:byName,state,coreGlow,triangles:geometry.attributes.position.count/3};
}
const down=new T.Vector3(0,-1,0),dirV=new T.Vector3();
// Pose the kit from the fortress pose and the leg solver (camel-layout legsOf): positions in the root frame.
export function poseCamel(kit,f,legs,{shutter=0,hatch=0,coreRise=0,guns=[],collapse=0}={}){
  const {bones}=kit,lift=(f.heave??0)-(f.crouch??0);
  for(const name of ['C02_Body','C02_Neck','C02_Head','C02_Tail','C02_Hump_F','C02_Hump_R'])bones[name].position.set(0,lift,0);
  // The head bobs with the gait and drops in the fall (bones are rigid about the root: a translation, no turn).
  bones.C02_Head.position.y=lift+Math.sin((f.gait??0)*Math.PI*4)*.45-collapse*6;
  bones.C02_Neck.position.y=lift+Math.sin((f.gait??0)*Math.PI*4)*.2-collapse*3;
  for(const id of ['F','R']){const s=bones['C02_Shutter_'+id];s.position.set(0,lift+shutter*7,0);s.scale.setScalar(shutter>.98?0:1);}
  bones.C02_Hatch_L.position.set(-hatch*(F.core.r+1.4),lift,0);bones.C02_Hatch_R.position.set(hatch*(F.core.r+1.4),lift,0);
  bones.C02_Core.position.set(0,F.deck+lift+coreRise-1,F.core.along*-1);bones.C02_Core.rotation.y=(f.gait??0)*.6;
  bones.C02_Core.scale.setScalar(coreRise>.05?1:0);
  F.guns.forEach((g,i)=>{const bone=bones['C02_AA_'+(i+1)];bone.position.set(0,lift,0);bone.scale.setScalar(guns[i]===false?0:1);});
  for(const leg of legs){
    const L=leg.id.toUpperCase(),th=bones['C02_Leg_'+L+'_Thigh'],sh=bones['C02_Leg_'+L+'_Shin'],ft=bones['C02_Leg_'+L+'_Foot'];
    th.position.set(leg.hip.across,leg.hip.up,-leg.hip.along);
    dirV.set(leg.knee.across-leg.hip.across,leg.knee.up-leg.hip.up,-(leg.knee.along-leg.hip.along)).normalize();th.quaternion.setFromUnitVectors(down,dirV);
    sh.position.set(leg.knee.across,leg.knee.up,-leg.knee.along);
    dirV.set(leg.ankle.across-leg.knee.across,leg.ankle.up-leg.knee.up,-(leg.ankle.along-leg.knee.along)).normalize();sh.quaternion.setFromUnitVectors(down,dirV);
    ft.position.set(leg.foot.across,leg.foot.up,-leg.foot.along);
  }
  kit.root.position.set(f.x,0,f.z);kit.root.rotation.y=-f.yaw;
}
