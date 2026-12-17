import * as T from 'three';
import {clone} from '../vendor/three-addons/utils/SkeletonUtils.js';
import {loadModel,flightArmorMaterial} from './model-library.mjs';
import {prepareFinishGeometry} from './semireal-finish.mjs';
import {deckReflectionLayer} from './deck-mirror.mjs';

const clamp = T.MathUtils.clamp;
const zero = new T.Quaternion();

export function armorLights(scene) {
  const sky = new T.HemisphereLight(0xe5f2f1, 0x807265, 1.65);
  sky.name = 'armor-skylight';
  scene.add(sky);
}

export function mountArmor(rig, model, compact,finish=null) {
  const kind = model === 'luna' ? 'player' : 'boss';
  const variant=kind+(compact?'-compact':'');
  if(rig.reviewArmor?.variant===variant){rig.pendingArmor=null;return;}
  if(rig.pendingArmor?.variant===variant)return rig.pendingArmor.ready;
  if(rig.retryArmorAt>performance.now())return;
  const review = {kind,variant,hidden:[],sockets:[],closed:false};
  rig.pendingArmor=review;
  review.ready = loadModel(variant).then(gltf => {
    if(rig.pendingArmor!==review)return;
    releaseArmor(rig);rig.reviewArmor=review;
    const asset=clone(gltf.scene),joints={},rimMaterials=new Map();
    asset.traverse(o => {
      joints[o.name] = o;
      if(o.isSkinnedMesh) {
        o.castShadow = o.receiveShadow = true;
        o.layers.enable(deckReflectionLayer);
        o.frustumCulled = false;
        if(kind==='boss'||finish){
          const source=o.material;
          if(!rimMaterials.has(source))rimMaterials.set(source,flightArmorMaterial(source,kind==='boss',finish));
          o.material=rimMaterials.get(source);
        }
        if(finish)prepareFinishGeometry(o.geometry);
      }
    });
    review.asset = asset;if(!finish)review.rimMaterials=rimMaterials;
    rig.root.traverse(o => {if(o.isMesh && o.visible){review.hidden.push(o);o.visible=false;}});
    rig.root.add(asset);
    review.joints = joints;
    const mixer = new T.AnimationMixer(asset);
    review.mixer = mixer;
    review.clips = Object.fromEntries(gltf.animations.map(clip => {
      const action=mixer.clipAction(clip);
      action.setLoop(T.LoopOnce,1);action.clampWhenFinished=true;
      return [clip.name,action];
    }));
    review.bindY = joints.torso.position.y;
    review.bones = Object.values(joints).filter(o=>o.isBone);
    review.last = review.bones.map(b=>b.quaternion.clone());
    review.targets=review.last.map(q=>q.clone());
    for(const [group, label] of [[rig.nozzles,'mainExhaust'],[rig.liftNozzles,'liftExhaust']]){
      for(const [i,old] of (group ?? []).entries()){
        const fresh=joints[label+(i?'R':'L')];if(!fresh)continue;
        fresh.quaternion.copy(old.quaternion);
        Object.assign(fresh.userData,old.userData);
        group[i]=fresh;
        const j=rig.exhaustPorts.indexOf(old);
        if(j>=0)rig.exhaustPorts[j]=fresh;
        review.sockets.push({group,i,j,old});
      }
    }
  }).catch(error=>{
    if(rig.pendingArmor===review){rig.pendingArmor=null;rig.retryArmorAt=performance.now()+8000;}
    console.warn('기체 외장 로딩',error);
  });
  return review.ready;
}

function disposeAsset(asset) {
  asset.traverse(o=>{
    if(!o.isSkinnedMesh)return;
    o.skeleton?.dispose();
  });
}

export function releaseArmor(rig) {
  if(rig)rig.pendingArmor=null;
  const r=rig?.reviewArmor;if(!r || r.closed)return;
  r.closed=true;
  for(const part of r.hidden)part.visible=true;
  for(const {group,i,j,old} of r.sockets){group[i]=old;if(j>=0)rig.exhaustPorts[j]=old;}
  if(r.asset){r.mixer?.stopAllAction();r.asset.removeFromParent();disposeAsset(r.asset);}
  for(const material of r.rimMaterials?.values()??[])material.dispose();
  rig.reviewArmor=null;
}

function evaluateClip(r, name, phase) {
  if(r.clip !== name) {
    r.mixer.stopAllAction();
    for(const j of r.bones)j.quaternion.copy(zero);
    r.clip=name;
    if(name)r.clips[name].reset().play();
  }
  if(name){
    const action=r.clips[name];action.enabled=true;action.paused=false;
    action.time=clamp(phase,0,action.getClip().duration-.00001);
    r.mixer.update(0);
  }
}

export function poseArmor(rig, body, time, dt) {
  const r=rig.reviewArmor;
  if(!r?.joints || r.closed)return;
  const b=r.joints;
  const boss=r.kind==='boss';
  const swing=body.swings?.find(Boolean);
  const boost=body.ab || body.flight?.dash>0 || body.qb>0;
  const pivot=rig.waistDrive;
  let name=null, phase=0;
  const hand=rig.arms?.[1]?.userData;
  if(swing){
    name='MeleeSweep';
    phase=swing.phase==='windup'?swing.phaseT*.62 : swing.phase==='drive'?.62 : swing.phase==='active'? .62+swing.phaseT*.28 : .90+swing.phaseT*.62;
  }else if(boss && (body.bossMotion || body.pattern?.kind==='charge')){
    name='MeleeSweep';phase=body.bossMotion ? .63+clamp(body.bossMotion.elapsed/body.bossMotion.duration,0,1)*.31 : clamp(body.phase/body.pattern.windup,0,1)*.62;
  }else if(!boss && (hand?.kick>0 || body.braces?.some(Boolean))){
    name='RangedFire';phase=.62+(1-(hand?.kick??0))*.18;
  }else if(boss && (body.aim || body.pattern || rig.aimPulse>0)){
    name='RangedFire';phase=rig.aimPulse>0?.60+(1-rig.aimPulse/.28)*.20:.48;
  }else if(boost || body.abPhase==='charge'){
    name='AssaultBoost';phase=body.abPhase==='charge'?clamp(body.abCharge,0,1)*.68 : 1.12;
  }
  for(const [i,j] of r.bones.entries())j.quaternion.copy(r.targets[i]);
  evaluateClip(r,name,phase);
  b.torso.rotation.order='YXZ';
  b.torso.rotation.y=rig.body.rotation.y;
  if(!name || name==='RangedFire'){
    b.torso.rotation.x=rig.body.rotation.x;
    b.torso.rotation.z=rig.body.rotation.z;
  }
  b.torso.position.y=r.bindY+rig.body.position.y-(boss?(rig.waistHeight??0):1.86);
  b.torso.position.x=rig.body.position.x;b.torso.position.z=rig.body.position.z;
  if(name!=='AssaultBoost' && name!=='MeleeSweep'){
    if(boss){
      const speed=Math.min(1,Math.hypot(body.vx,body.vz)/12);
      for(const [i,side] of ['L','R'].entries())for(const [j,bank] of ['Front','Rear'].entries()){
        const stride=Math.sin((pivot?.stride??0)+(i+j)*Math.PI)*speed+(pivot?.turnStep??0)*(i?-1:1)*.32;
        b['thigh'+bank+side].rotation.x=stride*.27;b['foot'+bank+side].rotation.x=-Math.max(0,stride)*.32;
      }
    }else{
      for(const [i,leg] of rig.legs.entries()){
        const side=i?'R':'L';b['thigh'+side].rotation.copy(leg.hip.rotation);b['shin'+side].rotation.copy(leg.shin.rotation);
      }
    }
  }
  // Capture the authored pose before smoothing. A held pose and a repeated shot use the same frame-independent response.
  const gain=1-Math.exp(-(name==='RangedFire'?43:swing?.phase==='active'?37:19)*dt);
  for(const [i,j] of r.bones.entries()){
    r.targets[i].copy(j.quaternion);
    j.quaternion.copy(r.last[i]).slerp(r.targets[i],gain);
    r.last[i].copy(j.quaternion);
  }
  r.pose=name??'Locomotion';
}


const flashPoint=new T.Vector3();
export function weaponFlash(rig,event){
  const bone=rig?.reviewArmor?.joints?.[['handMuzzleR','handMuzzleL','shoulderMuzzleR','shoulderMuzzleL'][event.slot]];
  if(!bone)return event;
  bone.getWorldPosition(flashPoint);
  return {...event,pos:{x:flashPoint.x,y:flashPoint.y,z:flashPoint.z}};
}
