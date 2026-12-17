// S11-A: Gpi's flagship frame 〈옴니 루나〉 and her eight 〈닷츠 판넬〉, one definition for chapter 11 and the arena (S-01).
// Gulf has no boss design for Gpi (its OMNI LUNA is a player frame), so the frame is composed from the existing Gulf
// ace kit: the humanoid campaign hull (duelist 'mirror' build: crescent crest, long right-hand weapon, left deflector)
// in the 원안 palette (오팔 화이트 · 플래티넘 · 달빛 시안, S11-POLISH: fixed hull tones retoned), dressed with her own silhouette pieces on the rig joints:
// the hexagonal panel frame behind the head with its eight orb docks, the spread blade skirt, the rounded pauldrons,
// the V crest, the beam saber hilt and the beam rifle's emitter (S11-BC three-view sheet). The pieces are the shared tinted batch (same semi-real S2 combat finish, rim and wear).
// BOSS-MECH-1: the frame and her panels now wear the dedicated GLB `assets/models/bosses/omni-luna.glb` (per-part TRELLIS.2
// shells on the sheet's skeleton, one 2K enamel atlas; art-source/bosses/PIPELINE.md). The kit composition below stays as
// the fallback when the GLB cannot load. No human figure is modelled anywhere (a machine frame only).
// Like llama-kit, a field that shows these frames awaits prepareLunaKit() in its prepareEquipment before templates.
import * as T from 'three';
import {hullDesigns} from '../content/campaign/hulls.mjs';

export const gpiModel='rival-gpi-luna',dotsModel='rival-gpi-dots',guardModel='rival-frontier-guard',droneModel='rival-omni-drone';
// sRGB. Opal white plating (kept above the finish's rubber threshold), platinum trim, moon-cyan lamps.
export const lunaPaint={paint:0xedf3f9,trim:0xb8c4d2,light:0x38bdf8,halo:0x8fd8ff,binder:0x5a6b80,blade:0x9be7ff};
export const lunaGlbUrl=new URL('../../assets/models/bosses/omni-luna.glb',import.meta.url).href;
let geometry=null,loading=null,lunaGlb=null;
export const lunaKitReady=()=>Boolean(geometry);
export const lunaGlbReady=()=>Boolean(lunaGlb);
export function prepareLunaKit(){
  loading??=Promise.all([
    import('../render/geometry.mjs').then(m=>{geometry=m;}),
    loadLunaGlb().then(g=>{lunaGlb=g;}).catch(error=>console.warn('Luna GLB unavailable, kit frame kept',error)),
  ]).catch(error=>{loading=null;console.warn('Luna kit unavailable',error);});
  return loading;
}
// --- dedicated GLB -------------------------------------------------------------------------------------------------
// Contract (PIPELINE.md 3): metres at hull scale 1, glTF +Y up, the frame faces +Z and her left is +X. The hull faces -Z,
// so every GLB point p maps to frame-local R_y(pi) p / scale. The runtime GLB is one skinned mesh (one atlas, rigid
// per-part weights); each part rides the nearest joint above its bone that the hull moves (the hull's own body, arms,
// hips and knees; a pelvis, the halo and its eight docking cups are added here).
const glbJoints=['luna-pelvis','luna-body','luna-halo','luna-arm-L','luna-arm-R','luna-hip-L','luna-hip-R','luna-knee-L','luna-knee-R',
  ...Array.from({length:8},(_,i)=>'luna-dock-'+(i+1))];
const glbRequired=[...glbJoints,'luna-head','luna-hand-L','luna-hand-R','socket-hand-L','socket-hand-R','socket-jet-L','socket-jet-R'];
async function loadLunaGlb(){
  const {GLTFLoader}=await import('../vendor/three-addons/loaders/GLTFLoader.js');
  const doc=await new GLTFLoader().loadAsync(lunaGlbUrl);
  const scene=doc.scene;scene.updateMatrixWorld(true);
  const nodes=new Map();scene.traverse(o=>{if(o.name&&!nodes.has(o.name))nodes.set(o.name,o);});
  const missing=glbRequired.filter(name=>!nodes.has(name));
  if(missing.length)throw new Error('Luna GLB nodes missing: '+missing.join(', '));
  const meshes=[];scene.traverse(o=>{if(o.isMesh)meshes.push(o);});
  const atlas=meshes[0]?.material?.map;
  if(!atlas||meshes.some(m=>m.material.map!==atlas))throw new Error('Luna GLB must paint every part from one atlas');
  atlas.anisotropy=4;
  return {nodes,parts:meshes.flatMap(splitByJoint),atlas};
}
// A rigidly skinned mesh splits back into one geometry per bone (the bone with the largest weight on each triangle).
function splitByJoint(mesh){
  const g=mesh.geometry,index=g.index;
  if(!mesh.isSkinnedMesh||!g.attributes.skinIndex)return [{joint:mesh.parent?.name,geometry:g,matrix:mesh.matrixWorld}];
  const bones=mesh.skeleton.bones,si=g.attributes.skinIndex,sw=g.attributes.skinWeight,groups=new Map();
  for(let t=0;t<index.count;t+=3){
    const a=index.getX(t);let best=0;
    for(let k=1;k<4;k++)if(sw.getComponent(a,k)>sw.getComponent(a,best))best=k;
    const name=bones[si.getComponent(a,best)].name;
    if(!groups.has(name))groups.set(name,[]);
    groups.get(name).push(a,index.getX(t+1),index.getX(t+2));
  }
  return [...groups].map(([joint,corners])=>{
    const remap=new Map(),order=[];
    for(const v of corners)if(!remap.has(v)){remap.set(v,order.length);order.push(v);}
    const part=new T.BufferGeometry();
    for(const name of ['position','normal','uv','color']){
      const src=g.attributes[name];if(!src)continue;
      const data=new Float32Array(order.length*src.itemSize);
      order.forEach((v,i)=>{for(let k=0;k<src.itemSize;k++)data[i*src.itemSize+k]=src.getComponent(v,k);});
      part.setAttribute(name,new T.BufferAttribute(data,src.itemSize));
    }
    part.setIndex(corners.map(v=>remap.get(v)));
    return {joint,geometry:part,matrix:mesh.matrixWorld};
  });
}
// The hull finish reads tint (linear rgb) and glow; the GLB carries both in COLOR_0 (alpha = lamp), the atlas the rest.
function hullAttributes(source,matrix){
  const g=new T.BufferGeometry(),pos=source.attributes.position,n=pos.count,color=source.attributes.color;
  g.setAttribute('position',pos.clone());g.setAttribute('normal',source.attributes.normal.clone());
  g.setAttribute('uv',source.attributes.uv.clone());
  const tint=new Float32Array(n*3),glow=new Float32Array(n);
  for(let i=0;i<n;i++){
    tint[i*3]=color?color.getX(i):1;tint[i*3+1]=color?color.getY(i):1;tint[i*3+2]=color?color.getZ(i):1;
    glow[i]=color?.itemSize===4?color.getW(i):0;
  }
  g.setAttribute('tint',new T.BufferAttribute(tint,3));g.setAttribute('glow',new T.BufferAttribute(glow,1));
  g.setAttribute('edgeDistance',new T.Uint8BufferAttribute(new Uint8Array(n*3).fill(1),3));
  g.setIndex(source.index.clone());
  g.applyMatrix4(matrix);
  return g;
}
function mergeParts(parts){
  if(parts.length===1)return parts[0];
  const out=new T.BufferGeometry(),total=parts.reduce((s,g)=>s+g.attributes.position.count,0);
  for(const name of Object.keys(parts[0].attributes)){
    const first=parts[0].attributes[name],data=new first.array.constructor(total*first.itemSize);
    let at=0;for(const g of parts){data.set(g.attributes[name].array,at);at+=g.attributes[name].array.length;}
    out.setAttribute(name,new T.BufferAttribute(data,first.itemSize,first.normalized));
  }
  const index=new (total>65535?Uint32Array:Uint16Array)(parts.reduce((s,g)=>s+g.index.count,0));
  let at=0,base=0;
  for(const g of parts){for(let i=0;i<g.index.count;i++)index[at++]=g.index.getX(i)+base;base+=g.attributes.position.count;g.dispose();}
  out.setIndex(new T.BufferAttribute(index,1));
  return out;
}
function dressLunaGlb({root,body,frame,joints,limbs,scale}){
  const glb=lunaGlb,toFrame=new T.Matrix4().makeScale(1/scale,1/scale,1/scale).multiply(new T.Matrix4().makeRotationY(Math.PI));
  const at=name=>new T.Vector3().setFromMatrixPosition(glb.nodes.get(name).matrixWorld).applyMatrix4(toFrame);
  // The hull's procedural plates leave; its moving nodes stay (the pose code drives them) and take the GLB pivots.
  const hullMaterial=body.children.find(o=>o.isMesh)?.material;
  const plates=[];root.traverse(o=>{if(o.isMesh)plates.push(o);});
  for(const mesh of plates){mesh.removeFromParent();mesh.geometry.dispose();}
  const base=at('luna-body').y;body.position.y=base;
  const pelvis=new T.Group();pelvis.name='luna-pelvis';pelvis.position.copy(at('luna-pelvis'));frame.add(pelvis);
  const halo=new T.Group();halo.name='luna-halo';halo.position.copy(at('luna-halo')).sub(at('luna-body'));body.add(halo);
  const targets=new Map([['luna-pelvis',pelvis],['luna-body',body],['luna-halo',halo]]);
  const rest=new Map([['luna-pelvis',at('luna-pelvis')],['luna-body',new T.Vector3(0,base,0)],['luna-halo',at('luna-halo')]]);
  // Hull arm-left / arm-right ride the frame's -X / +X: the GLB's L (+X) maps to the hull's left after the turn.
  for(const [i,side] of [[0,'L'],[1,'R']]){
    const arm=joints[i];if(arm){arm.position.copy(at('luna-arm-'+side)).sub(at('luna-body'));targets.set('luna-arm-'+side,arm);rest.set('luna-arm-'+side,at('luna-arm-'+side));}
    const limb=limbs?.[i];
    if(limb){
      limb.hip.scale.set(1,1,1);limb.hip.position.copy(at('luna-hip-'+side));limb.ankle.position.copy(at('luna-knee-'+side)).sub(at('luna-hip-'+side));
      targets.set('luna-hip-'+side,limb.hip);targets.set('luna-knee-'+side,limb.ankle);
      rest.set('luna-hip-'+side,at('luna-hip-'+side));rest.set('luna-knee-'+side,at('luna-knee-'+side));
    }
  }
  const panels=[];
  for(let i=1;i<=8;i++){
    const dock=new T.Group();dock.name='luna-docked-panel';dock.position.copy(at('luna-dock-'+i)).sub(at('luna-halo'));halo.add(dock);
    targets.set('luna-dock-'+i,dock);rest.set('luna-dock-'+i,at('luna-dock-'+i));panels.push(dock);
  }
  const owner=part=>{for(let o=glb.nodes.get(part.joint);o;o=o.parent)if(targets.has(o.name))return o.name;return 'luna-body';};
  // Every part merges into its moving joint (one draw per joint off the XR formation batch). The eight docked cups carry
  // the same orb at the same local offset, so they share one geometry.
  const groups=new Map();let orb=null;
  for(const part of glb.parts){
    const key=owner(part),dock=key.startsWith('luna-dock-');
    if(dock&&orb){groups.set(key,orb);continue;}
    const local=new T.Matrix4().makeTranslation(rest.get(key).clone().negate()).multiply(toFrame).multiply(part.matrix);
    const g=hullAttributes(part.geometry,local);
    if(dock){orb=[g];groups.set(key,orb);continue;}
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key).push(g);
  }
  const merged=new Map();
  for(const [key,parts] of groups){
    if(!merged.has(parts)){const g=mergeParts(parts);g.computeBoundingSphere();merged.set(parts,g);}
    const mesh=new T.Mesh(merged.get(parts),hullMaterial);mesh.name=key+'-armor';mesh.castShadow=mesh.receiveShadow=true;
    targets.get(key).add(mesh);
  }
  // Exhaust ports to the back thrusters; weapon sockets on both hands (the rifle rides the right hand in the GLB).
  const jets=body.children.filter(o=>o.userData.role==='main').sort((a,b)=>a.position.x-b.position.x);
  for(const [jet,side] of [[jets[0],'L'],[jets[1],'R']])if(jet)jet.position.copy(at('socket-jet-'+side)).sub(at('luna-body'));
  const sockets={};
  for(const [i,side] of [[0,'L'],[1,'R']]){
    const arm=joints[i];if(!arm)continue;
    const socket=new T.Group();socket.name='luna-socket-hand-'+side;socket.position.copy(at('socket-hand-'+side)).sub(at('luna-arm-'+side));
    arm.add(socket);sockets['hand'+side]=socket;
  }
  return {frame:halo,panels,sockets,body,base,atlas:glb.atlas,pose:poseLunaGlb,glb:true};
}
// Docked cups show only while that many panels are home (u.apexDocked, 0~8). A cup is collapsed rather than hidden so the
// XR formation batch (which poses every part matrix) hides it too. The halo breathes a little.
function poseLunaGlb(d,c,u,time){
  if(c.base!==d.base){d.body.position.y+=d.base-c.base;c.base=d.base;}
  d.frame.rotation.z=Math.sin(time*.6)*.03;
  const docked=u.apexDocked??8;
  d.panels.forEach((p,i)=>p.scale.setScalar(i<docked?1:1e-4));
}
// A deployed dots panel: the same orb, sized as the kit's panel ball, eye forward (-Z after the turn).
function dressDotsGlb({root,body}){
  const glb=lunaGlb,hullMaterial=body.children.find(o=>o.isMesh)?.material;
  const plates=[];root.traverse(o=>{if(o.isMesh)plates.push(o);});
  for(const mesh of plates){mesh.removeFromParent();mesh.geometry.dispose();}
  const source=glb.parts.find(p=>p.joint==='luna-dock-1');
  const g=hullAttributes(source.geometry,new T.Matrix4().makeRotationY(Math.PI).multiply(source.matrix));
  g.computeBoundingBox();const size=g.boundingBox.getSize(new T.Vector3()),centre=g.boundingBox.getCenter(new T.Vector3());
  g.translate(-centre.x,-centre.y,-centre.z);g.scale(1.5/size.y,1.5/size.y,1.5/size.y);g.translate(0,.03,.04);
  g.computeBoundingSphere();
  const mesh=new T.Mesh(g,hullMaterial);mesh.name='luna-dots-armor';mesh.castShadow=mesh.receiveShadow=true;body.add(mesh);
  return {body,atlas:glb.atlas,pose:poseDotsGlb,glb:true};
}
// Docked panel units sit inside the owner's binders (dots-panels dockPose); the halo's cups already show them.
function poseDotsGlb(d,c,u){d.body.scale.setScalar(u.panelOf&&u.untargetable?1e-4:1);}
const glowing=1;
// S11-POLISH: the hull's fixed workshop tones (dark navy core, steel joints, gold and teal accents, the warm bore glow)
// are retoned in place to the sheet's palette, so the frame reads opal white with gunmetal joints instead of a dark
// grey mass (the same per-vertex tint remap as llama-kit; the finish, rim and batch are unchanged).
const lunaTones={0x293640:0x5a6676,0x17232d:0x2c3846,0x9babad:0xc9d3de,0x172534:0x46536a,0x435365:0x8c99aa,
  0xb9cdd1:0xeef4f9,0xddab59:0x7fd6ff,0x419daa:0x38bdf8,0xffb97a:0xbfeeff};
const linear=c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4;
const rgb=hex=>[(hex>>16&255)/255,(hex>>8&255)/255,(hex&255)/255].map(linear);
const toneTable=Object.entries(lunaTones).map(([from,to])=>[rgb(Number(from)),rgb(to)]);
function retone(root){
  root.traverse(mesh=>{
    const tint=mesh.isMesh&&mesh.geometry.attributes.tint;
    if(!tint)return;
    for(let i=0;i<tint.count;i++){
      const r=tint.getX(i),g=tint.getY(i),b=tint.getZ(i);
      for(const [from,to] of toneTable)if(Math.abs(from[0]-r)+Math.abs(from[1]-g)+Math.abs(from[2]-b)<1e-4){tint.setXYZ(i,...to);break;}
    }
    tint.needsUpdate=true;
  });
}
// S11-BC 3면 시트(stage11-omni-luna-sheet.png) 기준(S11-POLISH에서 비율을 시트에 맞춤): 머리를 감싸는 팔각 판넬 걸이
// (윗변 막대·비스듬한 어깨선·세로 옆변·허리 쪽 아랫변, 꼭짓점 바깥에 구형 판넬 8기), 날개처럼 펼친 칼날형 허리 장갑 12장
// (옆이 길고 안쪽 면이 시안), 둥글게 솟은 대형 어깨, V자 머리 장식과 시안 눈·귀 렌즈, 시안 가슴판과 코르셋 선,
// 무릎판·정강이 시안 선·뾰족한 시안 발끝. 배색 오팔 화이트·건메탈 관절·달빛 시안. 시트 픽셀 → 몸 좌표 0.00317.
// A shape from a to c whose face looks along `out` (skirt blades face outward instead of edge-on).
function blade(b,shape,a,c,width,depth,out,color,em=0){
  const y=new T.Vector3(c[0]-a[0],c[1]-a[1],c[2]-a[2]),len=y.length();y.normalize();
  const z=new T.Vector3(...out);z.addScaledVector(y,-z.dot(y)).normalize();
  const x=new T.Vector3().crossVectors(y,z),e=new T.Euler().setFromRotationMatrix(new T.Matrix4().makeBasis(x,y,z));
  b.part(shape,(a[0]+c[0])/2,(a[1]+c[1])/2,(a[2]+c[2])/2,width,len,depth,color,e.x,e.y,e.z,em);
}
// The duelist hull's left deflector is not on the sheet: its plates (arm-local box) leave the arm batch, the forearm
// and the hand stay (non-indexed batch; every attribute keeps the surviving corners).
function cutDeflector(mesh){
  const g=mesh?.geometry,pos=g?.attributes.position;if(!pos)return;
  const keep=[];
  for(let i=0;i<pos.count;i+=3){
    const x=(pos.getX(i)+pos.getX(i+1)+pos.getX(i+2))/3,y=(pos.getY(i)+pos.getY(i+1)+pos.getY(i+2))/3,z=(pos.getZ(i)+pos.getZ(i+1)+pos.getZ(i+2))/3;
    const shield=z<-.40&&y>-1.62&&y<.32&&x>-.8&&x<.46&&!(y<-.85&&z>-.66);
    if(!shield)keep.push(i);
  }
  if(keep.length*3===pos.count)return;
  const next=new T.BufferGeometry();
  for(const [name,attr] of Object.entries(g.attributes)){
    const size=attr.itemSize,data=new attr.array.constructor(keep.length*3*size);
    keep.forEach((first,k)=>data.set(attr.array.subarray(first*size,(first+3)*size),k*3*size));
    next.setAttribute(name,new T.BufferAttribute(data,size,attr.normalized));
  }
  next.computeBoundingSphere();mesh.geometry=next;g.dispose();
}
// The duelist hull is about 1.6x the sheet's shoulder width, so the frame keeps the sheet's shape relative to the hull
// (side bars just outside the pauldrons, the bottom bar at the waist, the top orb well above the crest).
const fs=1.5;
const frameAt=[[.38,.78],[.88,.18],[.88,-.28],[.36,-.76]].map(([x,y])=>[x*fs,y*fs]);
const ring=[...frameAt.map(([x,y])=>[x,y]),...frameAt.slice().reverse().map(([x,y])=>[-x,y])];
// Dock order: top centre, the two upper corners, the two sides, the two lower corners, the bottom (behind the body).
const docks=[[0,1.05],[-.76,.64],[.76,.64],[-1.04,-.05],[1.04,-.05],[-.82,-.72],[.82,-.72],[0,-.84]].map(([x,y])=>[x*fs,y*fs]);
function dressLuna(args){
  return lunaGlb?dressLunaGlb(args):dressLunaKit(args);
}
function dressLunaKit({root,body,joints,limbs}){
  const dressing={frame:null,panels:[],saber:null,pose:poseLuna};
  retone(root);
  if(!geometry)return dressing;
  const {addBatch,node}=geometry,p=lunaPaint;
  const frame=node(body,0,1.02,.9);frame.name='luna-panel-frame';
  addBatch(frame,b=>{
    for(let k=0;k<ring.length;k++){
      const v=ring[k],w=ring[(k+1)%ring.length],m=[(v[0]+w[0])/2,(v[1]+w[1])/2],n=Math.hypot(m[0],m[1])||1;
      b.link([v[0],v[1],0],[w[0],w[1],0],.26,p.paint,.16);
      // The cyan light inset on each bar's face and a gunmetal joint block at each corner.
      const len=Math.hypot(w[0]-v[0],w[1]-v[1]),inset=.26/Math.max(len,.26);
      const a=[v[0]+(w[0]-v[0])*inset,v[1]+(w[1]-v[1])*inset],c=[w[0]-(w[0]-v[0])*inset,w[1]-(w[1]-v[1])*inset];
      b.link([a[0]-m[0]/n*.02,a[1]-m[1]/n*.02,-.12],[c[0]-m[0]/n*.02,c[1]-m[1]/n*.02,-.12],.09,p.light,.03,glowing);
      b.link([a[0],a[1],.12],[c[0],c[1],.12],.09,p.light,.03,glowing);
      b.part('box',v[0],v[1],0,.3,.3,.26,p.binder);
    }
    // Struts from the side bars to the back plate.
    for(const j of [-1,1])b.link([j*frameAt[1][0],-.05,0],[j*.38,-.3,-.66],.11,p.binder,.11);
  });
  dressing.frame=frame;
  for(const [x,y] of docks){
    const dock=node(frame,x,y,.02);dock.name='luna-docked-panel';
    addBatch(dock,b=>{
      b.part('ball',0,0,0,.5,.48,.48,p.paint);
      b.part('round',0,0,-.22,.31,.06,.31,p.binder,Math.PI/2);
      b.part('round',0,0,-.26,.2,.05,.2,p.light,Math.PI/2,0,0,glowing);
      b.link([-.25,0,0],[.25,0,0],.06,p.trim,.06);
    });
    dressing.panels.push(dock);
  }
  // Waist armour spread like wings: twelve blade plates round the hips, short at the front, long and flared at the sides,
  // the inner face of each blade a moon-cyan plate (the sheet's undersides).
  // Sheet proportions on the duelist hull: a slimmer torso, the arms drawn in, long slender legs, no left deflector.
  const torso=body.children.find(o=>o.isMesh);if(torso)torso.scale.set(.84,1,.9);
  for(const arm of joints)arm.position.x*=.86;
  cutDeflector(joints[0]?.children.find(o=>o.isMesh));
  for(const {hip} of limbs??[])hip.scale.set(.8,1.3,.82);
  addBatch(body,b=>{
    for(let k=0;k<12;k++){
      const a=((k+.5)/12)*Math.PI*2,side=Math.abs(Math.sin(a)),front=Math.max(0,-Math.cos(a));
      const len=.8+.6*side-.2*front,flare=.36+.78*side;
      const out=[Math.sin(a),-.2,-Math.cos(a)];
      const top=[Math.sin(a)*.62,-.36,-Math.cos(a)*.52];
      const tip=[Math.sin(a)*(.62+flare),-.36-len,-Math.cos(a)*(.52+flare*.6)];
      blade(b,'fin',top,tip,.95+.25*side,.16,out,k%2?p.trim:p.paint);
      const inA=[top[0]*.95,top[1]-.1,top[2]*.95],inC=[tip[0]*.97,tip[1]+.25,tip[2]*.97];
      blade(b,'fin',inA,inC,.6,.06,out,p.light,glowing*.7);
    }
    // Corset: gunmetal waist with blue-cyan lines, the cyan heart plate on the chest.
    b.part('round',0,-.06,0,.78,.3,.64,p.binder);
    for(const j of [-1,0,1])b.link([j*.16,-.2,-.36],[j*.12,.24,-.5],.04,p.light,.03,glowing*.8);
    b.part('plate',0,.5,-.64,.5,.42,.08,p.light,-.2,0,0,glowing*.75);
    // V crest above the head, cyan eyes and the round ear lenses.
    for(const j of [-1,1])b.part('fin',j*.17,1.66,-.04,.11,.86,.16,p.paint,.22,0,-j*.36);
    for(const j of [-1,1])b.part('round',j*.5,.86,-.06,.26,.1,.26,p.light,0,0,Math.PI/2,glowing);
    b.part('plate',0,.78,-.6,.46,.09,.06,p.light,0,0,0,glowing);
  });
  // Rounded pauldrons swept up and out on both arms with a cyan line; the beam saber hilt; the rifle emitter.
  for(const arm of joints)addBatch(arm,b=>{
    const side=arm===joints[0]?-1:1;
    b.part('ball',side*.2,.3,0,1.0,.62,1.08,p.paint,0,0,side*-.28);
    b.part('ball',side*.22,.1,0,.82,.34,.9,p.trim,0,0,side*-.2);
    b.link([side*.62,.4,-.44],[side*.62,.4,.44],.05,p.light,.04,glowing);
  });
  // Slim legs: white knee plates with a cyan lens, a cyan shin line and the pointed cyan toe.
  for(const {ankle,side} of limbs??[])addBatch(ankle,b=>{
    b.part('plate',0,.02,-.34,.42,.46,.14,p.paint,-.12);
    b.part('round',0,.02,-.42,.12,.04,.12,p.light,Math.PI/2,0,0,glowing);
    b.link([side*.02,-.18,-.36],[side*.02,-.58,-.36],.05,p.light,.04,glowing*.8);
    b.link([0,-.8,-.7],[0,-.86,-1.08],.12,p.light,.02,glowing*.6);
  });
  const left=joints[0],right=joints[1];
  if(left){
    const hilt=node(left,-.22,-.98,-.42);hilt.name='luna-saber-hilt';
    addBatch(hilt,b=>{b.part('round',0,0,0,.16,.62,.16,p.binder,Math.PI/2);b.part('round',0,0,-.34,.2,.08,.2,p.light,Math.PI/2,0,0,glowing);});
    dressing.saber=hilt;
  }
  if(right)addBatch(right,b=>{
    b.part('plate',.12,-1.0,-1.9,.22,.26,1.3,p.trim);
    b.part('box',.12,-.98,-2.7,.09,.09,.26,p.light,0,0,0,glowing);
  });
  return dressing;
}
// Docked panels show only while that many panels are home (u.apexDocked, 0~8); the frame breathes a little.
function poseLuna(d,c,u,time){
  if(d.frame)d.frame.rotation.z=Math.sin(time*.6)*.03;
  const docked=u.apexDocked??8;
  d.panels.forEach((p,i)=>{p.visible=i<docked;});
}
// A dots panel (the sheet's orb bit): the round hull with its cyan eye, a darker rim ring.
// S11-POLISH: the same retone as the mother frame (opal shell, gunmetal rim, cyan eye) and a cyan seam band.
function dressDots(args){
  return lunaGlb?dressDotsGlb(args):dressDotsKit(args);
}
function dressDotsKit({root,body}){
  retone(root);
  if(!geometry)return null;
  const {addBatch}=geometry,p=lunaPaint;
  addBatch(body,b=>{
    b.part('ring',0,0,0,2.9,2.9,1.6,p.binder,Math.PI/2);
    b.part('round',0,0,-.72,.5,.08,.5,p.light,Math.PI/2,0,0,glowing);
    b.part('ring',0,.02,0,2.7,2.7,.9,p.light,Math.PI/2,0,0,glowing*.6);
  });
  return null;
}
// Frontier guard: a platinum duelist with a long precision beam rifle and a pulse-shield emitter on the left arm.
function dressGuard({joints}){
  if(!geometry||!joints[0])return null;
  const {addBatch}=geometry;
  addBatch(joints[0],b=>{b.part('round',-.18,-.7,-.45,.62,.16,.62,0x8796a8,Math.PI/2);b.part('round',-.18,-.7,-.55,.4,.06,.4,0xbfe9ff,Math.PI/2,0,0,glowing);});
  return null;
}
// Omni guard drone: a fast disc bit with a three-emitter beam ring.
function dressDrone({body}){
  if(!geometry)return null;
  const {addBatch}=geometry;
  addBatch(body,b=>{
    b.part('ring',0,.02,0,2.5,2.5,1.4,0x94a3b8,Math.PI/2);
    for(let k=0;k<3;k++){const a=k*Math.PI*2/3;b.part('ball',Math.sin(a)*.98,.02,-Math.cos(a)*.98,.22,.16,.22,0x7dd3fc,0,0,0,glowing);}
  });
  return null;
}
const register=(id,design)=>{if(!hullDesigns[id])hullDesigns[id]=design;};
register(gpiModel,{id:'gpi',shape:'mirror',paint:lunaPaint.paint,trim:lunaPaint.trim,light:lunaPaint.light,radius:4.4,dress:dressLuna});
register(dotsModel,{id:'gpi-dots',shape:'orb',paint:lunaPaint.paint,trim:lunaPaint.trim,light:lunaPaint.light,radius:1.25,dress:dressDots});
register(guardModel,{id:'frontier-guard',shape:'rapier',paint:0xd4dbe3,trim:0x8a97a8,light:0xbfe9ff,radius:3.1,dress:dressGuard});
register(droneModel,{id:'omni-drone',shape:'lens',paint:0xe8edf3,trim:0xa7b3c2,light:0x7dd3fc,radius:2.0,dress:dressDrone});
