import * as T from 'three';
import {WatchFleet} from './watch.mjs';
import {pace} from './frame-budget.mjs';
import {squadronType} from '../engine/enemy-flight.mjs';
import {makeRig} from './rigs.mjs';
import {canFitPilot,dropPilotCache,frameOf,lineHulls,makePilot,preparePilots,warmPilot} from './rival-rig.mjs';
import {lineHull} from './rival-catalog.mjs';
import {castUnit,hullDesigns} from '../content/campaign/hulls.mjs';
import {packField,quayMaterial} from './field-batches.mjs';
import {uploadActive} from './instances.mjs';
import {bossRimColor} from './boss-markers.mjs';
import {frames} from '../content/frames.mjs';
import {combatMaterial,prepareFinishGeometry} from './semireal-finish.mjs';
import {turretLook} from './turret-models.mjs';

const groundHull=model=>['crawler','runner'].includes(hullDesigns[model]?.shape);
const solidHull=(model,elite)=>frames[model]||model.startsWith('rival-')||
  model==='shrimp'||model==='bulwark'||model==='spam'||model==='drone'||elite&&model.startsWith('field-')||groundHull(model);
const finishAttributes={finishAO:1,finishEdge:4};

// Copy only the joints and their sockets. The neutral rig owns the common meshes, even after a wreck detaches a limb.
function copyRig(source){
  const root=source.root.clone(true),lookup=new Map(),original=[],copy=[];
  source.root.traverse(o=>original.push(o));root.traverse(o=>copy.push(o));
  original.forEach((o,i)=>lookup.set(o,copy[i]));
  function references(value){
    if(value?.isObject3D)return lookup.get(value);
    if(Array.isArray(value))return value.map(references);
    if(value&&Object.getPrototypeOf(value)===Object.prototype)return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,references(v)]));
    return value;
  }
  return {...references(source),sharedGeometry:true};
}

function reserveInstances(mesh,capacity){
  const old=mesh.instanceMatrix;
  const data=new Float32Array(capacity*16);data.set(old.array.subarray(0,mesh.count*16));
  mesh.instanceMatrix=new T.InstancedBufferAttribute(data,16).setUsage(old.usage);old.dispose();
}

function growPoses(group){
  const {batch,transforms}=group,{width,height,data}=transforms.image,capacity=Math.max(8,height*2);
  const values=new Float32Array(width*capacity*4);values.set(data.subarray(0,width*batch.count*4));
  const next=new T.DataTexture(values,width,capacity,T.RGBAFormat,T.FloatType);next.needsUpdate=true;
  group.transforms=next;batch.material.uniforms.poses.value=next;
  reserveInstances(batch,capacity);transforms.dispose();
}

export class FlightTraffic {
  constructor(scene){this.scene=scene;this.templates=new Map();this.pools=new Map();this.near=new Map();this.toWorld=new T.Matrix4();this.bounds=new T.Sphere();}
  setStageLook(stage){
    this.flightPilots=new Map();
    this.heroPilots=[];this.heroScore=[];this.pilotCount=0;
    this.pilotWarmups=[];
    this.pilotTier='flight';
    this.hostileRim=stage.ravenLook||stage.setting?.nightFog!=null?new Map():null;
    this.ravenRim=!!stage.ravenLook;
    // S10-A: a chapter may recolour a frame's rim (allied wingmen must not wear the hostile crimson).
    this.rimOverride=stage.rimColors??null;
    this.paintByModel=new Map(Object.values(stage.enemies??{}).filter(spec=>spec.manualPaint!=null).map(spec=>[spec.model,spec.manualPaint]));
  }
  template(model,elite=false){
    const key=model+(elite?'-captain':'');
    if(!this.templates.has(key)){
      const rig=makeRig(model,elite,null,this.paintByModel?.get(model));
      if(this.finish&&solidHull(model,elite)){
        // BOSS-MECH-1: a design dressed from a dedicated GLB names its atlas on the dressing.
        const material=combatMaterial(this.finish,{bossColor:this.rimOverride?.[model]??bossRimColor(model),low:!elite&&groundHull(model),atlas:rig.dressing?.atlas});
        this.hostileRim.set(key,material);
        rig.root.traverse(part=>{
          if(!part.isMesh||!part.geometry.hasAttribute('tint'))return;
          prepareFinishGeometry(part.geometry);part.material=material;
        });
      }else if(this.hostileRim)rig.root.traverse(part=>{
        if(!part.isMesh||!part.material.isShaderMaterial)return;
        const source=part.material;
        const color=this.ravenRim?this.rimOverride?.[model]??bossRimColor(model):undefined;
        const key=color===undefined?source:source.uuid+':'+color;
        if(!this.hostileRim.has(key)){
          const edge=source.clone();
          edge.uniforms=source.uniforms;edge.defines={...source.defines,HOSTILE_RIM:1};
          if(color!==undefined){
            edge.uniforms={...source.uniforms,bossRim:{value:new T.Color(color)}};
            edge.defines.RAVEN_BOSS_RIM=1;
          }
          this.hostileRim.set(key,edge);
        }
        part.material=this.hostileRim.get(key);
      });
      this.templates.set(key,rig);
    }
    return this.templates.get(key);
  }
  // Selection is per stereo frame, independent of spawn order. Favour a
  // locked target and keep a little hysteresis when two pilots cross.
  rankPilots(run,actors,frusta,eyeCount,compact){
    const ids=this.heroPilots,score=this.heroScore;
    ids.length=score.length=0;this.pilotCount=0;
    if(!this.flightPilots?.size)return;
    const limit=compact?1:3,a=run.actor;
    for(const body of run.units){
      if(body.hp<=0||body.departed||!body.spec||!this.flightPilots.has(frameOf(body.type,body.spec)))continue;
      const dx=body.x-a.x,dz=body.z-a.z,dy=body.y-a.y;
      const d=dx*dx+dy*dy+dz*dz;
      this.bounds.center.set(body.x,body.y+body.center,body.z);
      this.bounds.radius=body.radius*2.5+3;
      if(!frusta[0].intersectsSphere(this.bounds)&&!(eyeCount===2&&frusta[1].intersectsSphere(this.bounds)))continue;
      this.pilotCount++;
      const active=actors.get(body.id)?.closePilot,focus=body.id===run.targetId;
      if(d>(focus?(compact?154:225):active?106:85)**2)continue;
      const weight=focus?-1:d*(active?.81:1)/Math.max(1,body.radius*body.radius);
      let i=0;while(i<ids.length&&score[i]<=weight)i++;
      if(i===limit)continue;
      for(let j=Math.min(ids.length,limit-1);j>i;j--){ids[j]=ids[j-1];score[j]=score[j-1];}
      score[i]=weight;ids[i]=body.id;
    }
  }
  pilot(model,livery){
    return makePilot(model,this.pilotTier,livery?.paint??this.paintByModel?.get(model),livery?.rim??this.rimOverride?.[model]??bossRimColor(model));
  }
  rig(model,elite,livery){
    if(this.flightPilots?.has(model)){
      const key=livery?model+'/'+livery.id:model;
      const free=this.flightPilots.get(key);
      if(free){this.flightPilots.set(key,null);return free;}
      return this.pilot(model,livery);
    }
    return copyRig(this.template(model,elite));
  }
  async preparePilots(stage,renderer,hi,field){
    if(!stage.ravenLook)return;
    if(stage.sounding||stage.trainingId){
      const current=this.flightPilots;
      // Roles decide which hulls exist. Giant parts carry their own field models and need none.
      const own=lineHulls(stage);
      const types=Object.entries(stage.enemies??{}).filter(([type,spec])=>['spam','drone','bulwark'].includes(spec.model)&&!spec.fieldModel&&!own.includes(lineHull(type,spec))).map(([type,spec])=>({type,spec}));
      const key=hi+'|'+types.map(o=>o.type+':'+o.spec.name).sort().join(',');
      if(!this.watch||this.watchKey!==key){
        try{
          const fleet=await WatchFleet.prepare(this.scene,types,hi,field);
          if(this.flightPilots!==current){fleet.dispose();return;}
          if(this.watch){
            const oldWarm=new Set(this.watch.warm);
            this.pilotWarmups=this.pilotWarmups.filter(m=>!oldWarm.has(m));
            this.watch.dispose();
          }
          this.watch=fleet;this.watchKey=key;
          this.pilotWarmups.push(...fleet.warm);
        }catch(error){console.warn('경비 기체 대체 외장 사용',error);}
      }else{
        this.watch.begin();this.watch.end();
      }
    }
    this.pilotTier=hi?'hangar':'flight';
    try{await preparePilots(stage,hi,field);}
    catch(error){console.warn('전용 기체 로드 실패',error);return;}
    for(const [type,spec] of Object.entries(stage.enemies??{})){
      const model=frameOf(type,spec);
      if(!canFitPilot(model)||this.flightPilots.has(model))continue;
      // Prepare both colours before the opening. Keep the model entry for
      // visibility / LOD checks, then pool painted copies independently.
      this.flightPilots.set(model,null);
      for(const paint of spec.liveries??[null]){
        const rig=this.pilot(model,paint);
        this.flightPilots.set(paint?model+'/'+paint.id:model,rig);
        this.pilotWarmups.push(...warmPilot(rig,renderer));
        await pace();
      }
    }
  }
  // XR-TRANSITION: one step per model, run whole (prepareStage) or paced behind the shutter.
  prepareStage(stage,frame,formations=true){for(const _ of this.prepareSteps(stage,frame,formations));}
  async prepareStageAsync(stage,frame,formations=true){for(const _ of this.prepareSteps(stage,frame,formations))await pace();}
  *prepareSteps(stage,frame,formations=true){
    if(!stage.enemies){
      for(const model of ['spam','drone']){this.prepare(model,false,48,true);yield model;}
      // Reserve the full six-hull escort before launch, with room for its field commander and a wreck.
      for(const captain of [false,true]){this.prepare('bulwark',captain,8,false);yield 'bulwark';}
      return;
    }
    // A stage can cast the same cameo as a piloted frame or a remote observation pod.
    const roster=new Map();
    for(const wave of [...stage.waves,...stage.patrols,...(stage.renderReserves??[])]){
      for(const unit of wave.allUnits??wave.units){
        const spec=castUnit(stage.enemies,unit,stage.episode,frame);
        // TURRET-VISUAL: turret part rigs (atlas GLBs) draw as their own meshes, not in a formation batch.
        if(!spec||spec.model==='shrimp'||spec.fieldModel||turretLook(spec,unit.type))continue;
        const model=frameOf(unit.type,spec),captain=!!spec.fieldBoss,key=model+(captain?'-captain':'');
        if(!roster.has(key))roster.set(key,{model,captain,ids:new Set()});
        roster.get(key).ids.add(unit.id);
      }
    }
    const squadron=stage.squadrons&&stage.enemies[squadronType];
    if(squadron&&!stage.arenaRank){
      if(!roster.has(squadron.model))roster.set(squadron.model,{model:squadron.model,captain:false,ids:new Set()});
      const {ids}=roster.get(squadron.model);
      for(let i=0;i<16;i++)ids.add('squadron-reserve-'+i);
    }
    for(const {model,captain,ids} of roster.values()){
      if(this.flightPilots?.has(model)||this.watch?.supports(model))continue;
      if(!formations&&model!==squadron?.model){
        if(this.finish&&solidHull(model,captain)){this.template(model,captain);yield model;}
        continue;
      }
      const patrol=model.startsWith('field-')||stage.sceneryHullLOD===true||model===squadron?.model;
      const grid=model===squadron?.model?stage.squadronDistantGrid:undefined;
      this.prepare(model,captain,patrol?Math.min(48,Math.max(16,ids.size)):Math.max(1,ids.size),patrol,grid);
      yield model;
    }
  }
  prepare(model,captain,capacity,distant,grid=.15){
    const key=model+(captain?'-captain':'');
    if(this.near.has(key))return;
    const {root}=this.template(model,captain);root.updateWorldMatrix(true,true);
    const rows=[];root.traverse(mesh=>{if(mesh.isMesh)rows.push({mesh});});
    const semireal=rows[0].mesh.material.name==='sortie-armor-finish';
    const surface=semireal?finishAttributes:{};
    // Captains keep their articulated armor at every range. A captain and a regular can share
    // a model id, so only the regular owns the model's distant batch.
    if(distant&&!captain){
      const geometry=packField(rows,{position:3,normal:3,tint:3,glow:1,uv:2,...surface},grid);
      const material=semireal?combatMaterial(this.finish,{low:true,distant:true}):
        quayMaterial(rows[0].mesh.material.uniforms.paint.value,false,!!this.hostileRim);
      const mesh=new T.InstancedMesh(geometry,material,96);
      mesh.name='distant-'+model;mesh.count=0;mesh.visible=false;mesh.frustumCulled=false;
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);this.scene.add(mesh);this.pools.set(model,mesh);
    }
    const full=packField(rows,{position:3,normal:3,tint:3,glow:1,uv:2,edgeDistance:3,...surface});
    const joints=new Uint8Array(full.attributes.position.count),inverse=[];
    let offset=0;
    for(const [i,{mesh:part}] of rows.entries()){
      const size=part.geometry.attributes.position.count;joints.fill(i,offset,offset+size);offset+=size;
      inverse.push(part.matrixWorld.clone().invert());
    }
    full.setAttribute('joint',new T.BufferAttribute(joints,1));
    const transforms=new T.DataTexture(new Float32Array(16*rows.length*capacity),4*rows.length,capacity,T.RGBAFormat,T.FloatType);
    transforms.needsUpdate=true;
    const finish=rows[0].mesh.material.clone();
    finish.uniforms={...rows[0].mesh.material.uniforms,poses:{value:transforms}};finish.defines={...finish.defines,FLEET_POSE:1};
    const batch=new T.InstancedMesh(full,finish,capacity);batch.name='formation-'+key;
    batch.visible=false;batch.count=0;batch.frustumCulled=false;this.scene.add(batch);
    this.near.set(key,{batch,transforms,inverse});
  }
  releaseStage(){
    for(const pilot of this.flightPilots?.values()??[]){
      if(!pilot)continue;
      pilot.airframe.dispose();
      pilot.root.traverse(m=>{if(!m.userData.flightPlate)m.geometry?.dispose();});
    }
    this.watch?.dispose();this.watch=null;this.watchKey=null;
    this.flightPilots?.clear();this.pilotWarmups=[];dropPilotCache();
    for(const material of this.hostileRim?.values()??[])material.dispose();
    this.hostileRim=null;
    for(const mesh of this.pools.values()){mesh.removeFromParent();mesh.dispose();mesh.geometry.dispose();mesh.material.dispose();}
    for(const {batch,transforms} of this.near.values()){
      batch.removeFromParent();batch.dispose();batch.geometry.dispose();batch.material.dispose();transforms.dispose();
    }
    const geometry=new Set();
    for(const rig of this.templates.values())rig.root.traverse(part=>{if(part.geometry)geometry.add(part.geometry);});
    for(const part of geometry)part.dispose();
    this.pools.clear();this.near.clear();this.templates.clear();
    this.finish=null;
  }
  begin(){this.watch?.begin();for(const m of this.pools.values())m.count=0;for(const {batch} of this.near.values())batch.count=0;}
  inView(mesh,matrix,frusta,count){
    this.bounds.copy(mesh.geometry.boundingSphere).applyMatrix4(matrix);
    return frusta[0].intersectsSphere(this.bounds)||(count>1&&frusta[1].intersectsSphere(this.bounds));
  }
  addPosed(model,rig,captain,frusta,count){
    const group=this.near.get(captain?model+'-captain':model);
    if(!group)return false;
    if(!rig.formationParts){rig.formationParts=[];rig.root.traverse(o=>{if(o.isMesh)rig.formationParts.push(o);});}
    if(rig.formationParts.length!==group.inverse.length)return false;
    rig.root.updateWorldMatrix(true,true);
    // The simulation's broad hull includes nearby exhaust. Only submit armor when a posed part enters either eye.
    if(!rig.formationParts.some(part=>this.inView(part,part.matrixWorld,frusta,count)))return true;
    // Reinforcements can share an existing model and exceed the stage's authored reservation.
    // Keep drawing one formation rather than falling back to a separate draw for every limb.
    if(group.batch.count===group.transforms.image.height)growPoses(group);
    const {batch,inverse,transforms}=group,row=batch.count++*inverse.length;
    for(let i=0;i<inverse.length;i++){
      this.toWorld.multiplyMatrices(rig.formationParts[i].matrixWorld,inverse[i]);
      this.toWorld.toArray(transforms.image.data,(row+i)*16);
    }
    return true;
  }
  add(model,root,frusta,count){
    const m=this.pools.get(model);if(!m)return false;
    root.updateMatrix();
    if(this.inView(m,root.matrix,frusta,count)){
      if(m.count===m.instanceMatrix.count)reserveInstances(m,m.count*2);
      m.setMatrixAt(m.count++,root.matrix);
    }
    return true;
  }
  end(){
    this.watch?.end();
    for(const m of this.pools.values()){m.visible=m.count>0;uploadActive(m.instanceMatrix,m.count);}
    for(const {batch,transforms} of this.near.values()){
      batch.visible=batch.count>0;
      if(!batch.visible)continue;
      transforms.clearUpdateRanges();
      // R187 uploads one horizontal row per update range. Sparse formations usually contain one or two
      // visible hulls; one full transfer is cheaper when a large portion of the reserved roster is present.
      if(batch.count<=4&&batch.count*2<=transforms.image.height){
        const width=transforms.image.width*4;
        for(let i=0;i<batch.count;i++)transforms.addUpdateRange(i*width,width);
      }
      transforms.needsUpdate=true;
    }
  }
}
