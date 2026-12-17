import * as T from 'three';
import {makeRig} from './rigs.mjs';
import {castUnit} from '../content/campaign/hulls.mjs';
import {packField,quayMaterial} from './field-batches.mjs';
import {uploadActive} from './instances.mjs';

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
  template(model,elite=false){
    const key=model+(elite?'-captain':'');
    if(!this.templates.has(key))this.templates.set(key,makeRig(model,elite));
    return this.templates.get(key);
  }
  rig(model,elite){return copyRig(this.template(model,elite));}
  prepareStage(stage,frame){
    if(!stage.enemies){
      for(const model of ['spam','drone'])this.prepare(model,false,48,true);
      // Reserve the full six-hull escort before launch, with room for its field commander and a wreck.
      for(const captain of [false,true])this.prepare('bulwark',captain,8,false);
      return;
    }
    // A stage can cast the same cameo as a piloted frame or a remote observation pod.
    const roster=new Map();
    for(const wave of [...stage.waves,...stage.patrols]){
      for(const unit of wave.allUnits??wave.units){
        const spec=castUnit(stage.enemies,unit,stage.episode,frame);
        if(!spec||spec.model==='shrimp')continue;
        const captain=!!spec.fieldBoss,key=spec.model+(captain?'-captain':'');
        if(!roster.has(key))roster.set(key,{model:spec.model,captain,ids:new Set()});
        roster.get(key).ids.add(unit.id);
      }
    }
    for(const {model,captain,ids} of roster.values()){
      const patrol=model.startsWith('field-');
      this.prepare(model,captain,patrol?Math.min(48,Math.max(16,ids.size)):Math.max(1,ids.size),patrol);
    }
  }
  prepare(model,captain,capacity,distant){
    const key=model+(captain?'-captain':'');
    if(this.near.has(key))return;
    const {root}=this.template(model,captain);root.updateWorldMatrix(true,true);
    const rows=[];root.traverse(mesh=>{if(mesh.isMesh)rows.push({mesh});});
    // Captains keep their articulated armor at every range. A captain and a regular can share
    // a model id, so only the regular owns the model's distant batch.
    if(distant&&!captain){
      const geometry=packField(rows,{position:3,normal:3,tint:3,glow:1,uv:2},.15);
      const material=quayMaterial(rows[0].mesh.material.uniforms.paint.value);
      const mesh=new T.InstancedMesh(geometry,material,96);
      mesh.name='distant-'+model;mesh.count=0;mesh.visible=false;mesh.frustumCulled=false;
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);this.scene.add(mesh);this.pools.set(model,mesh);
    }
    const full=packField(rows,{position:3,normal:3,tint:3,glow:1,uv:2,edgeDistance:3});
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
    for(const mesh of this.pools.values()){mesh.removeFromParent();mesh.dispose();mesh.geometry.dispose();mesh.material.dispose();}
    for(const {batch,transforms} of this.near.values()){
      batch.removeFromParent();batch.dispose();batch.geometry.dispose();batch.material.dispose();transforms.dispose();
    }
    const geometry=new Set();
    for(const rig of this.templates.values())rig.root.traverse(part=>{if(part.geometry)geometry.add(part.geometry);});
    for(const part of geometry)part.dispose();
    this.pools.clear();this.near.clear();this.templates.clear();
  }
  begin(){for(const m of this.pools.values())m.count=0;for(const {batch} of this.near.values())batch.count=0;}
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
