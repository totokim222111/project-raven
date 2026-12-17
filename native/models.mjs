import {Box3,BoxGeometry,BufferAttribute,Color,CylinderGeometry,Group,InstancedMesh,Object3D,TorusGeometry,Vector3} from 'three';
import {mergeGeometries} from '../vendor/three-addons/utils/BufferGeometryUtils.js';
import {GLTFLoader} from '../vendor/three-addons/loaders/GLTFLoader.js';
import {prepareFieldFrame} from '../render/field-frame.mjs';
import './adversaries.mjs';
import {mountFieldCasing} from './field-casings.mjs';
import {flightEnamel} from './enamel.mjs';
import {parts,eighthShop,ninthShop,shopParts} from './parts.mjs';
const loader=new GLTFLoader(),templates=new Map(),pending=new Map();
// Shop bundles: one GLB per tier (stage08-shop, stage09-shop); each part names its root node.
const shopModels=[...eighthShop,...ninthShop].filter(p=>p.modelNode);
const bundles=[...new Set(shopModels.map(p=>p.model))];
// S9-D: nodes kept out of a fitted copy (the MSL-16 round template; the LG-06 pelvis cover is for the shop only).
const hideFitted=object=>object.traverse(node=>{if(node.userData.templateOnly||node.userData.previewOnly)node.visible=false;});
const paintedEnamel=flightEnamel({vertexColors:true});
const factoryPaint={armorColor:0x66866d,trim:0x3e514f,sensor:0xffad49};
const bitAxis=new Vector3(0,0,-1),jetAxis=new Vector3(0,0,1),jetDirection=new Vector3();
const bitPose=new Object3D(),launchPoint=new Vector3(),bitAim=new Vector3();

function shopModel(node,livery){
  const model=node.clone(true);
  model.traverse(mesh=>{
    if(!mesh.isMesh)return;
    const geometry=mesh.geometry=mesh.geometry.clone(),roles=geometry.getAttribute('color');
    const colors=new Float32Array(3*roles.count),glow=new Float32Array(roles.count);
    const primary=new Color(livery.armorColor),secondary=new Color(livery.trim),sensor=new Color(livery.sensor);
    const pigment=new Color();
    for(let i=0;i<roles.count;i++){
      pigment.setRGB(roles.getX(i),roles.getY(i),roles.getZ(i));
      const {r,g,b}=pigment;
      if(r>.99&&g<.01&&b>.99)pigment.copy(primary);
      else if(r<.01&&g>.99&&b<.01)pigment.copy(secondary);
      else if(r<.01&&g>.99&&b>.99){pigment.copy(sensor);glow[i]=.72;}
      pigment.toArray(colors,i*3);
    }
    geometry.setAttribute('tint',new BufferAttribute(colors,3));
    geometry.setAttribute('color',geometry.getAttribute('tint'));
    geometry.setAttribute('glow',new BufferAttribute(glow,1));
    mesh.material=paintedEnamel;
  });
  return model;
}
const shopPreviews=new Map();
export async function prepareWeapons(){
  const frame=prepareFieldFrame().catch(error=>console.warn('Raven shell unavailable, using reserve chassis',error));
  await Promise.all(Object.values(parts).filter(p=>p.model).map(p=>{
    if(!pending.has(p.id))pending.set(p.id,loader.loadAsync(new URL('../../assets/models/raven/'+p.id+'.glb',import.meta.url).href).then(g=>{
      const root=g.scene;
      root.traverse(o=>{if(o.userData.attachment)root.userData.attachment=o.userData.attachment;
        if(o.isMesh)o.material=flightEnamel(o.material);});
      templates.set(p.id,root);
    }).catch(e=>{pending.delete(p.id);throw e;}));
    return pending.get(p.id);
  }));
  await Promise.all(bundles.map(bundle=>{
    if(!pending.has(bundle))pending.set(bundle,loader.loadAsync(new URL('../../assets/models/raven/'+bundle+'.glb',import.meta.url).href).then(({scene})=>{
      for(const {id,modelNode} of shopModels.filter(p=>p.model===bundle)){
        const node=scene.getObjectByName(modelNode);
        templates.set(id,node);
        const preview=shopModel(node,id==='tk-07'?{...factoryPaint,armorColor:0xd3cbbc}:factoryPaint);
        preview.traverse(child=>{if(child.userData.templateOnly)child.visible=false;});
        shopPreviews.set(id,preview);
      }
      if(bundle!=='stage08-shop')return;
      const bit=scene.getObjectByName('FM02_Bit');
      templates.set('bao-bit',bit);
      const visitor=shopModel(bit,factoryPaint);
      visitor.position.set(.79,.24,-1.05);visitor.rotation.y=-.4;visitor.scale.setScalar(.42);
      shopPreviews.get('fm-02').add(visitor);
    }).catch(error=>{pending.delete(bundle);throw error;}));
    return pending.get(bundle);
  }));
  await frame;
  // S15-D: every tinted placeholder (tiers 7-15), not only tiers 7-8, so a fitted tier 10+ weapon shows its 임시 외형.
  for(const part of shopParts().filter(p=>p.modelTint&&templates.has(p.model))){
    if(templates.has(part.id))continue;
    const model=templates.get(part.model).clone(true);
    model.traverse(node=>{
      if(node.isMesh)node.material=flightEnamel(node.material,{armor:part.modelTint,trim:0x394750,light:0xffca82});
    });
    templates.set(part.id,model);
  }
}
export function attachWeapon(frame,socket,slot){
  const w=frame.weapons[slot],model=templates.get(w.part?.modelTint||w.part?.modelNode?w.id:w.part?.model);
  if(frame.ravenFlight&&frame.refit!==false&&mountFieldCasing(socket,w.part,slot))return;
  if(!model)return;
  if(w.id==='fm-02'){
    const pod=shopModel(model,frame);
    pod.name='installed-fm-02';
    pod.position.set(slot===2?.54:-.54,0,0);
    pod.scale.setScalar(.88);
    for(let cell=0;cell<6;cell++)pod.getObjectByName('FM02_Cell_'+cell).name='FM02_Launch_'+slot+'_'+cell;
    pod.traverse(mesh=>{
      if(mesh.isMesh)Object.assign(mesh.userData,{hardpoint:w.id,ravenSlot:slot});
    });
    socket.add(pod);
    return;
  }
  // S9-D: the ninth-tier nodes carry their own palette (no livery sentinels); they take the shared enamel.
  const object=w.part.model==='stage09-shop'?shopModel(model,frame):model.clone(true),scale=w.part.size*.55;
  if(w.part.model==='stage09-shop')hideFitted(object);
  object.name='installed-'+w.id;object.scale.setScalar(scale);
  if(model.userData.attachment)object.position.fromArray(model.userData.attachment).multiplyScalar(-scale);
  object.traverse(m=>{if(m.isMesh){m.userData.hardpoint=w.id;m.userData.ravenSlot=slot;m.geometry=m.geometry.clone();}});
  if(w.id==='jb-09'){
    // The imported chain assembly has its own scale, pivot and teeth.
    const p=new Vector3(),q=new Vector3();let z=Infinity;
    object.updateMatrixWorld(true);
    object.traverse(n=>{
      const attr=n.geometry?.getAttribute('position');if(!attr)return;
      for(let k=0;k<attr.count;k++){
        p.fromBufferAttribute(attr,k).applyMatrix4(n.matrixWorld);
        if(p.z<z){z=p.z;q.copy(p);}
      }
    });
    if(Number.isFinite(z))object.userData.emitters=[object.worldToLocal(q).toArray()];
  }
  socket.add(object);
}

// S9-D · LG-06: the thigh armour rides the existing hip joint and the shin (with its raised-heel foot) the
// shin joint, at 1.0 scale (the model's pivots are the Gulf hip/shin rest pivots).
export function attachLegs(livery,hip,shin,side){
  const legs=templates.get('lg-06');
  if(!legs)return false;
  const key=side<0?'L':'R',thigh=shopModel(legs.getObjectByName('LG06_Thigh_'+key),livery);
  const lower=thigh.getObjectByName('LG06_Shin_'+key);
  thigh.remove(lower);thigh.position.set(0,0,0);lower.position.set(0,0,0);
  thigh.name='installed-lg-06-thigh-'+key;lower.name='installed-lg-06-shin-'+key;
  for(const part of [thigh,lower])part.traverse(mesh=>{if(mesh.isMesh)mesh.userData.hardpoint='lg-06';});
  hip.add(thigh);shin.add(lower);
  return true;
}
export function attachTracks(root,livery){
  const model=templates.get('tk-07');
  if(!model)return;
  const chassis=shopModel(model,livery),wheels=[],drive=[],lift=[];
  chassis.traverse(node=>{
    if(node.name.startsWith('TK07_Wheel'))wheels.push(node);
    const {jet}=node.userData;
    if(!jet)return;
    node.quaternion.setFromUnitVectors(jetAxis,jetDirection.fromArray(jet).normalize());
    (node.userData.role==='lift'?lift:drive).push(node);
  });
  root.add(chassis);
  return {root:chassis,waist:chassis.getObjectByName('TK07_Pelvis'),wheels,drive,lift};
}

// S20-D · FM-03: Grok's chapter 20 Dodge mecha pod (worm-field 'worm-dodge-pods': a graphite disc on four thruster feet
// with an orange rim ring and orange jets) at the pod's contact radius: the disc's outer radius is `radius` (the chapter 20
// pod is 8 m across its disc), so what you see is what touches.
const podDisc=8;
export function dogePodGeometry(radius){
  const k=radius/podDisc,parts=[];
  const paint=(g,hex)=>{
    const c=new Color(hex),n=g.getAttribute('position').count,colors=new Float32Array(n*3);
    for(let i=0;i<n;i++)c.toArray(colors,i*3);
    g.setAttribute('color',new BufferAttribute(colors,3));
    if(g.index)g=g.toNonIndexed();
    for(const key of Object.keys(g.attributes))if(!['position','normal','color'].includes(key))g.deleteAttribute(key);
    return g;
  };
  parts.push(paint(new CylinderGeometry(podDisc,7,2.2,16,1).translate(0,-1.1,0),0x4a4f57));
  for(let i=0;i<4;i++){
    const a=i/4*Math.PI*2+.4,x=Math.sin(a)*6.2,z=Math.cos(a)*6.2;
    parts.push(paint(new BoxGeometry(2.4,1.2,2.4).rotateY(a).translate(x,-1.4-1.1,z),0x8b9098));
    parts.push(paint(new BoxGeometry(1.4,.3,1.4).rotateY(a).translate(x,-2.2-1.1,z),0xf97316));
  }
  parts.push(paint(new TorusGeometry(7.7,.25,6,32).rotateX(Math.PI/2).translate(0,.05-1.1,0),0xf97316));
  const geometry=mergeGeometries(parts);
  for(const g of parts)g.dispose();
  geometry.scale(k,k,k);geometry.computeBoundingSphere();
  return geometry;
}
const dogeMaterial=flightEnamel({vertexColors:true}),dogePose=new Object3D();
export function mountBaoBits(frame,rig,group){
  // S20-D · FM-03: six pods at most (two shoulders, three a rack), drawn when they fly.
  const ram=frame.weapons?.find(w=>w.part?.ram)?.part;
  if(ram){
    const pods=new InstancedMesh(dogePodGeometry(ram.ram.radius),dogeMaterial,2*ram.count);
    pods.name='fm-03-dodge-pods';pods.frustumCulled=false;pods.visible=false;pods.count=0;
    rig.dogeFlight={mesh:pods};group.add(pods);
  }
  if(!frame.weapons?.some(w=>w.id==='fm-02'))return;
  const bit=shopModel(templates.get('bao-bit'),frame);
  const mesh=new InstancedMesh(bit.geometry,bit.material,12);
  mesh.name='fm-02-deployed-bits';mesh.frustumCulled=false;mesh.visible=false;mesh.count=0;
  const ports=[2,3].map(slot=>Array.from({length:6},(_,cell)=>rig.root.getObjectByName('FM02_Launch_'+slot+'_'+cell)));
  rig.baoFlight={mesh,ports};
  group.add(mesh);
}

function drawDogePods(view,run){
  const flight=view.actors.get('player')?.dogeFlight;
  if(!flight)return;
  const pods=run.dogePods??[];
  let count=0;
  for(const pod of pods){
    if(count>=flight.mesh.instanceMatrix.count)break;
    dogePose.position.set(pod.x,pod.y,pod.z);
    // Level disc, banked a little into the turn and pitched along the climb (the chapter 20 pods fly flat).
    const speed=Math.hypot(pod.vx,pod.vz)||1;
    dogePose.rotation.set(Math.max(-.5,Math.min(.5,-pod.vy/speed*.6)),-(pod.yaw??0),0,'YXZ');
    const grow=Math.min(1,(run.time-pod.born)/.25);
    dogePose.scale.setScalar(.35+.65*grow);
    dogePose.updateMatrix();
    flight.mesh.setMatrixAt(count++,dogePose.matrix);
  }
  flight.mesh.count=count;flight.mesh.visible=count>0;flight.mesh.instanceMatrix.needsUpdate=true;
}
export function drawBaoBits(view,run){
  drawDogePods(view,run);
  const poses=run.playerFamiliars,flight=view.actors.get('player')?.baoFlight;
  if(!poses?.some(p=>p.baoSlot!=null)||!flight)return;
  const target=run.target?.hp>0?run.target:null;
  let count=0;
  for(const p of poses){
    if(p.baoSlot==null)continue;
    bitPose.position.set(p.x,p.y,p.z);
    const mount=run.mounts[p.baoSlot],weapon=run.frame.weapons[p.baoSlot];
    const age=run.time-(mount.familiarUntil-weapon.part.duration);
    const t=Math.max(0,Math.min(1,(age-p.cell*.022)/.36));
    const port=flight.ports[p.baoSlot-2][p.cell];
    if(t<1&&port)bitPose.position.lerpVectors(port.getWorldPosition(launchPoint),bitPose.position,t*t*(3-2*t));
    if(target)bitAim.set(target.x,target.y+target.center,target.z).sub(bitPose.position);
    else bitAim.set(p.x-run.actor.x,0,p.z-run.actor.z);
    bitPose.quaternion.setFromUnitVectors(bitAxis,bitAim.normalize());
    bitPose.scale.setScalar(.18+.82*t);
    bitPose.updateMatrix();
    flight.mesh.setMatrixAt(count++,bitPose.matrix);
  }
  flight.mesh.count=count;flight.mesh.visible=true;flight.mesh.instanceMatrix.needsUpdate=true;
}

export function weaponPreviews(){
  return new Map([...templates].filter(([id])=>id!=='bao-bit').map(([id,template])=>{
    template=shopPreviews.get(id)??template;
    const pivot=new Group(),model=template.clone(true);
    const bounds=new Box3().setFromObject(model),center=bounds.getCenter(new Vector3());
    const naturalSize=bounds.getSize(new Vector3()).length(),size=shopPreviews.has(id)?1.24:naturalSize;
    const scale=size/naturalSize;
    model.scale.multiplyScalar(scale);model.position.sub(center).multiplyScalar(scale);
    pivot.add(model);pivot.name='preview-'+id;
    return [id,{pivot,size}];
  }));
}
