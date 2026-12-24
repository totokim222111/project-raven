import * as T from 'three';
import {fieldJoints,makeFieldRig,frameReady,frameLevelReady,prepareOpposition} from './field-frame.mjs';
import {Batch} from './geometry.mjs';
import {fitJetPorts} from './jet-ports.mjs';
import {installActuators} from './rival-mounts.mjs';
import {hullDesigns} from '../content/campaign/hulls.mjs';
import {armorBevels} from './semireal-finish.mjs';
import {hullCatalog,hullOf,lineHull} from './rival-catalog.mjs';
import {prepareHulls,hullReady,hullHead,hullStance,wearHull,setHullPlace} from './rival-hull.mjs';
import {bossSockets,poseHull} from './rival-sockets.mjs';

let pilots=new Map();
export function registerPilots(items){pilots=items;}
export const isPilot=model=>pilots.has(model);
export const canFitPilot=model=>isPilot(model)&&(hullReady(model)||frameReady(pilots.get(model).family));
// What a machine is drawn as. Until its own hull is here a line machine keeps the common walker.
export function frameOf(type,spec){
  const own=lineHull(type,spec);
  return own&&hullReady(own)?own:spec.model;
}
// Line hulls of the machines this chapter really sends. Every enemy table lists them, few chapters use them all.
export function lineHulls(stage){
  const sent=new Set();
  for(const wave of [...stage.waves??[],...stage.patrols??[],...stage.renderReserves??[]])for(const u of wave.allUnits??wave.units){
    const own=lineHull(u.type,stage.enemies?.[u.type]);if(own)sent.add(own);
  }
  return [...sent];
}
export async function preparePilots(stage,hi,field){
  if(!pilots.size)return;
  const line=lineHulls(stage);
  let roster=Object.values(stage.enemies??{}).filter(e=>isPilot(e.model));
  if(!roster.length&&!line.length)return;
  setHullPlace(field);
  try{await prepareHulls([...roster.map(e=>e.model),...line],hi);}
  catch(error){console.warn('보스 전용 외장 대신 기본 외장 사용',error);}
  roster=roster.filter(e=>!hullReady(e.model));
  if(roster.length)await prepareOpposition(hi,roster.some(e=>e.model==='rival-muse'));
}

const V=()=>new T.Vector3(),M=()=>new T.Matrix4();
const bodyMounts=[21,22,23,24,25,26];
const {lerp,clamp,smoothstep}=T.MathUtils;
const meshCache=new Map();
function casingRows(rig,extra){
  const tagged=[];
  // Collect flexible accessories once in bind coordinates. Preserve the hand,
  // shoulder and radiator axes instead of baking them into the chest.
  const index=new Map(extra.map((n,i)=>[n,bodyMounts[i]]));
  rig.root.traverse(m=>{
    if(!m.isMesh||m.userData.flightPlate)return;
    let n=m;
    while(n&&!index.has(n))n=n.parent;
    const name=m.userData.fittingJoint;
    tagged.push({m,i:name?fieldJoints.indexOf(name):index.get(n)??1,bind:m.matrixWorld.clone()});
    m.visible=false;m.userData.batchedEquipment=true;
  });
  return tagged;
}
function combine(rig,extra,tier,key){
  const hash=key+'/'+tier;
  if(meshCache.has(hash))return meshCache.get(hash);
  let n=0,count=0;
  const modules=[...rig.airframe.members.values()].map(m=>m.geometry);
  for(const g of modules){n+=g.attributes.position.count;count+=g.index.count;}
  const partStart=n,tools=[];
  for(const {m,i,bind} of extra){
    let g=m.geometry;
    if(tier!=='hangar'&&m.rebuildDetail){
      const b=new Batch('armor',tier);
      m.rebuildDetail(b);g=b.geometry();
      if(!g)continue;
    }
    tools.push({g,i,bind,temporary:g!==m.geometry});
    n+=g.attributes.position.count;count+=g.attributes.position.count;
  }
  const position=new Float32Array(n*3),normal=new Float32Array(n*3),tint=new Float32Array(n*3),uv=new Float32Array(n*2);
  const glow=new Float32Array(n),pin=new Uint8Array(n),indices=n>65535?new Uint32Array(count):new Uint16Array(count);
  const edge=tier==='hangar'?new Uint16Array(n*4).fill(65535):null;
  let start=0,k=0;
  for(const g of modules){
    const a=g.attributes;
    position.set(a.position.array,start*3);normal.set(a.normal.array,start*3);tint.set(a.tint.array,start*3);
    uv.set(a.uv.array,start*2);glow.set(a.glow.array,start);pin.set(a.hinge.array,start);
    if(edge&&a.edgeGauge)edge.set(a.edgeGauge.array,start*4);
    for(const id of g.index.array)indices[k++]=id+start;
    start+=a.position.count;
  }
  const dir=V(),nm=new T.Matrix3();
  for(const {g,i,bind,temporary} of tools){
    const a=g.attributes;
    nm.getNormalMatrix(bind);
    for(let j=0;j<a.position.count;j++){
      dir.fromBufferAttribute(a.position,j).applyMatrix4(bind).toArray(position,start*3);
      dir.fromBufferAttribute(a.normal,j).applyNormalMatrix(nm).toArray(normal,start*3);
      if(a.tint)dir.fromBufferAttribute(a.tint,j).toArray(tint,start*3);
      glow[start]=a.glow?.getX(j)??0;pin[start]=i;uv[start*2]=-2;indices[k++]=start++;
    }
    if(temporary)g.dispose();
  }
  const g=new T.BufferGeometry();
  for(const [name,array,size] of [['position',position,3],['normal',normal,3],['tint',tint,3],['uv',uv,2],['glow',glow,1],['hinge',pin,1]])
    g.setAttribute(name,new T.BufferAttribute(array,size));
  if(edge){
    // The shell's bevel distances are already available. Evaluate the field
    // tools on the small auxiliary set only, behind the transition.
    const p=new T.BufferAttribute(position.subarray(3*partStart),3);
    edge.set(armorBevels(p,null,null,.79).array,4*partStart);
    g.setAttribute('edgeGauge',new T.BufferAttribute(edge,4,true));
  }
  g.setIndex(new T.BufferAttribute(indices,1));g.computeBoundingBox();g.computeBoundingSphere();
  g.name=hash;g.userData.partStart=partStart;meshCache.set(hash,g);
  return g;
}
export function dropPilotCache(){
  for(const geometry of meshCache.values())geometry.dispose();
  meshCache.clear();
}
function bindTools(rig,fit,color){
  const {airframe:air,root,grips,fins}=rig;
  for(const [i,n] of grips.entries()){
    const hand=i<2,side=i%2?-1:1,prism=fit.family==='spark';
    n.scale.setScalar(hand?(prism?.715:.854):(prism?.623:.728));
    if(hand){
      n.position.y+=.061;
      n.position.z+=.043;
    }else{
      n.position.x=side*(prism?.825:.933);
      n.position.y=prism?1.018:1.545;
      n.position.z=prism?.524:.425;
      n.userData.seatZ=n.position.z;
      n.userData.stow=['laser','needle','linear','plasma','rail','pulseLaser'].includes(fit.weapons[i]?.part.kind)?.774:.137;
    }
  }
  root.updateMatrixWorld(true);
  const extra=[...grips,...fins],bind=extra.map(n=>n.matrixWorld.clone().invert()),world=M();
  const links=casingRows(rig,extra),tint=new T.Color(color);
  const joints=air.members.get('core').material.uniforms.joints.value;
  for(let i=0;i<6;i++)joints.push(M());
  const oldBind=air.bindUpdate,oldSwitch=air.setLevel,dispose=air.dispose;
  const styles=new Map(),planes=air.panels;
  for(const obj of air.members.values())obj.removeFromParent();
  const active=new T.Mesh();
  active.name='pilot-'+fit.model;
  active.geometry.dispose();active.material.dispose();
  active.frustumCulled=false;active.castShadow=active.receiveShadow=true;
  active.userData.flightPlate='pilot';planes.add(active);
  const key=fit.model+'/'+fit.armorColor+'-'+fit.trim+'-'+fit.sensor;
  function level(tier){
    if(!frameLevelReady(rig.family,tier))tier='flight';
    if(air.level!==tier)oldSwitch(tier);
    if(!styles.has(tier)){
      const material=air.members.get('core').material;
      material.defines={...material.defines,OPPOSITION:1};
      if(fit.model.startsWith('rival-gpt-astra'))material.defines.ASTRA=1;
      material.uniforms.trimLight={value:tint};
      material.uniforms.telegraph={value:0};
      material.uniforms.rangeLight={value:0};
      material.name='sortie-pilot-'+fit.model+'-'+tier;
      styles.set(tier,{geometry:combine(rig,links,tier,key),material});
    }
    return styles.get(tier);
  }
  air.setLevel=tier=>{
    if(air.level===tier&&active.geometry?.userData?.partStart)return;
    const style=level(tier);
    active.material=style.material;active.geometry=style.geometry;
  };
  air.setLevel(fit.frameLevel);
  air.bindUpdate=()=>{
    oldBind();
    world.copy(root.matrixWorld).invert();
    for(let j=0;j<6;j++)
      joints[bodyMounts[j]].multiplyMatrices(world,extra[j].matrixWorld).multiply(bind[j]);
    active.material.uniforms.telegraph.value=rig.signal?.lamp??0;
    active.material.uniforms.rangeLight.value=rig.rangeLight??0;
  };
  air.dispose=()=>{dispose();styles.clear();};
  air.combined=active;air.attachments=extra;air.fitting=fit.build.assembly;
  air.levels=styles;
}

// A boss with its own hull keeps the common hinges, but every joint, bell and muzzle sits where its drawing has it.
function wearOwnHull(model,row,quality,rim){
  const stance=hullStance(model),head=hullHead(model);
  const rig=makeFieldRig({...row,family:'legacy',frameLevel:quality,stance,attachWeapon:null},null);
  rig.pilot=model;rig.flag=row.motif;rig.hull=hullOf(model);rig.span=head.tall;rig.stature=hullCatalog[model].stature;
  rig.root.name='unit-'+model;
  rig.waistClass='frame';rig.waistDrive={};rig.body.rotation.order='YXZ';
  bossSockets(rig,{...head,stance});
  rig.finPlay=head.finPlay??1;rig.rackPlay=head.rackPlay??1;
  const {bones,grips,fins}=rig,limb=(prefix,names)=>['.R','.L'].flatMap(end=>names.map(k=>bones[prefix+k+end]));
  rig.hullBones=[rig.head,bones.core,bones.pelvis,...limb('',['upper','lower','hand']),...limb('',['thigh','shin','foot']),
    ...limb('rear.',['thigh','shin','foot']),grips[0],grips[1],grips[2],grips[3],fins[1],fins[0]];
  wearHull(rig,model,rim??0xee6448);
  rig.airframe.setLevel(quality);
  rig.unitScale=(hullDesigns[model]?.radius??2.42)/2.42;
  rig.root.scale.setScalar(rig.unitScale);
  rig.airframe.bindUpdate();
  return rig;
}
export function makePilot(model,quality='flight',paint,rim){
  if(!canFitPilot(model))return null;
  const row=pilots.get(model);
  if(hullReady(model))return wearOwnHull(model,row,quality,rim);
  const frameLevel=frameLevelReady(row.family,quality)?quality:'flight';
  const fit={...row,frameLevel,armorColor:paint??row.armorColor};
  const rig=makeFieldRig(fit,null);
  rig.pilot=model;rig.flag=fit.motif;
  rig.root.name='unit-'+model;
  rig.waistClass='frame';rig.waistDrive={};rig.body.rotation.order='YXZ';
  fitJetPorts(rig,'frame');
  installActuators(rig,fit);
  bindTools(rig,fit,rim??0xee6448);
  rig.unitScale=(hullDesigns[model]?.radius??2.42)/2.42;
  rig.root.scale.setScalar(rig.unitScale);
  rig.airframe.bindUpdate();
  return rig;
}
export function warmPilot(rig,renderer){
  const air=rig.airframe,level=air.level;
  const roots=[];
  for(const target of ['patrol','flight','hangar']){
    if(!(rig.hull?hullReady(rig.pilot,target):frameLevelReady(rig.family,target))||target==='hangar'&&level!=='hangar')continue;
    air.setLevel(target);
    const mesh=air.combined;
    const sample=new T.Mesh(mesh.geometry,mesh.material);
    sample.frustumCulled=false;roots.push(sample);
  }
  air.setLevel(level);
  return roots;
}
export function notePilotEvent(rig,event){
  if(rig?.patrol&&event.type!=='enemyBoost')rig.patrolKick=1;
  if(!rig?.pilot)return;
  const m=rig.signal??={};
  if(event.type==='enemyFire'||event.type==='bossFire'){
    const j=m.index??0;
    m.index=1-j;
    rig.arms[j].userData.kick=1;
    m.recoil=.215;
  }else if(event.type==='enemyBoost'){
    m.burst=.222;
    m.dx=event.dx??0;m.dz=event.dz??0;
  }
}

// The same animation cues drive the forearms, shoulder sleds and radiator
// hinges. Only observe the simulation. Nothing here modifies collision timing.
export function readPilot(rig,u,time,dt){
  const s=rig.signal??={};
  s.recoil=Math.max(0,(s.recoil??0)-dt);s.burst=Math.max(0,(s.burst??0)-dt);
  const fast=u.flight?.dash>0||u.archiveQB?.until>time||u.qb>0||s.burst>0;
  const cast=u.duelCombat??u.archiveAttack??u.pattern??u.aim;
  const side=u.archiveQB?.until>time?u.archiveQB.yaw:null;
  s.quick=fast;
  s.quickX=Number.isFinite(side)?Math.sin(side):u.flight?.dash>0?u.flight.dashX:s.burst>0?s.dx:u.vx;
  s.quickZ=Number.isFinite(side)?-Math.cos(side):u.flight?.dash>0?u.flight.dashZ:s.burst>0?s.dz:u.vz;
  const stalled=u.id==='lost-62'&&!u.departing;
  s.slump=lerp(s.slump??(stalled?1:0),stalled?1:0,1-Math.exp(-5*dt));
  const entry=u.inbound;
  const turnIn=entry?clamp(entry.age/entry.span,0,1):1;
  s.approach=lerp(s.approach??0,entry?1-smoothstep(turnIn,.56,.95):0,1-Math.exp(-17*dt));
  s.flare=lerp(s.flare??0,entry?smoothstep(turnIn,.5,.84)*(1-smoothstep(turnIn,.89,1)):0,1-Math.exp(-11*dt));
  const warning=u.attackWarningUntil>time||cast?.left>0||cast?.at>time||Boolean(u.pattern);
  const shield=u.shieldUntil>time||u.guardUntil>time||cast?.kind==='refusal'||u.guardActive;
  const shutter=rig.flag==='prism'&&u.flashUsed;
  if(shutter&&!s.flashed){s.flashed=true;s.flashStart=time;}
  const flash=shutter?Math.exp(-2.75*Math.max(0,time-s.flashStart)):0;
  const ready=warning&&!u.stagger&&!u.recoil&&u.defeatAt==null;
  s.brace=lerp(s.brace||0,ready?1:0,1-Math.exp(-dt*(ready?12:7)));
  s.cover=lerp(s.cover||0,shield?1:0,1-Math.exp(-dt*15));
  s.fracture=lerp(s.fracture||0,u.stagger>0?1:0,1-Math.exp(-dt*10));
  s.lamp=clamp(s.brace*.83+s.recoil*4+flash,0,1);
  // A hull chars and its seams open as it is worn down. Kit frames show this through their own surface.
  if(rig.hull){
    const left=Number.isFinite(u.hp)&&(u.maxHp??u.spec?.hp)>0?u.hp/(u.maxHp??u.spec.hp):1;
    s.damage=lerp(s.damage??0,clamp((.62-left)*1.75,0,1),1-Math.exp(-3*dt));
  }
  const target=u.aim?.point??cast?.point;
  const burden=['breaker','bastion','ledger'].includes(rig.flag)?1:rig.flag==='racer'?.39:.67;
  s.load=burden;
  const y=(u.vy??0)/Math.max(.1,rig.unitScale),fall=clamp(-y/28,0,1);
  s.sink=lerp(s.sink??0,fall,1-Math.exp(-7*dt));
  s.bank=lerp(s.bank??0,clamp(((u.vx||0)*Math.cos(u.yaw)+(u.vz||0)*Math.sin(u.yaw))/32,-1,1),1-Math.exp(-5*dt));
  s.swing=lerp(s.swing??0,s.bank,1-Math.exp(-3.75*dt));
  let pitch=0;
  if(target&&Number.isFinite(target.y)){
    const distance=Math.hypot(target.x-u.x,target.z-u.z);
    pitch=Math.atan2(target.y-u.y-(u.center??2),Math.max(1,distance));
  }
  s.pitch=lerp(s.pitch??0,clamp(pitch,-.7,.64),1-Math.exp(-11*dt));
}
export function posePilot(rig,u,time){
  if(rig.hull){poseHull(rig,u,time);return;}
  const s=rig.signal,m=rig.motor;
  const fold=clamp(m.dash*.737+m.rush*.752+m.glide*.246+m.brake*.156,0,1);
  const cast=s.brace,rebound=s.recoil*4.65,cover=s.cover;
  const drop=(u.defeatKneel??0)*.97+s.fracture*.499+s.slump*.57;
  const age=m.age+(u.seed??0);
  const footed=1-m.flying;
  rig.body.rotation.x+=-.125*cast*footed+.107*rebound+.221*drop;
  rig.body.rotation.z+=.109*s.slump+.11*(s.swing-s.bank)*m.flying;
  rig.head.rotation.x+=s.pitch*.73+.187*drop;
  for(let i=0;i<2;i++){
    const side=i?1:-1,arm=rig.arms[i],elbow=rig.forearms[i];
    const gate=i===0?cover:cast*.2,brake=(m.quickX||0)*m.dash*side;
    const sag=s.slump*(i===0?1:.35);
    arm.rotation.x+=gate*.49+s.pitch*.42-.53*drop-.24*s.approach+.154*s.flare;
    arm.rotation.z+=side*(.17*s.flare+.09*s.approach+.057*s.load-.081*sag);
    elbow.rotation.z+=side*(.118*s.approach-.095*sag);
    rig.hands[i].rotation.x-=.27*sag+.093*s.sink;
    arm.rotation.y+=side*(.208*gate+.053*cast);
    elbow.rotation.x+=.241*gate+s.pitch*.37-.144*rebound;
    const fin=rig.fins[i],collar=rig.grips[i===0?3:2],profile=rig.flag;
    const orbit=profile==='prism'||profile==='crown';
    const drift=Math.sin(age*1.83+side*.38)*.032;
    const spread=cast*.405+gate*.418+fold*(orbit?-.48:.17)+m.brake*.23;
    fin.rotation.set(-.119-.569*fold+.19*rebound-.33*drop+.17*brake,
      side*(.057-.149*cast-.79*fold-.214*gate+.18*drop),
      side*((orbit?.056:.117)+spread+drift-.37*drop),'YXZ');
    // Heavier hinges lag the turn. The disabled lead craft locks one
    // radiator shut until its extraction, then both planes align in flight.
    const sweep=(s.swing-s.bank)*.51*side;
    fin.rotation.y+=side*(.45*s.approach-.27*s.flare+.14*s.load*s.sink)+sweep;
    fin.rotation.z+=side*(.18*s.flare-.29*s.approach-.12*m.landing-.26*s.load*m.pace-sag*.36);
    fin.rotation.x+=sag*.79-.145*m.landing+.156*m.flying;
    collar.rotation.x=collar.userData.stow*(1-cast)+s.pitch*.76+.064*cast+.252*rebound+.147*fold;
    collar.rotation.y=-side*.08*cast;
    collar.rotation.z=side*(.077*gate+.057*brake);
    collar.position.z=collar.userData.seatZ-.208*cast+.243*rebound;
  }
}
