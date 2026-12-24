import {serviceFrame} from './dockyard.mjs';
import {dressHeadset} from './hall-headset.mjs';
import {bayLight,dropBayLight} from './bay-light.mjs';
import {xrSpecPages} from './parts-bench.mjs';
import * as T from 'three';
import {Batch} from '../render/geometry.mjs';
import {packField} from '../render/field-batches.mjs';
import {FleetHangar} from '../render/fleet-hangar.mjs';
import {levelFor} from '../render/field-frame.mjs';
import {makeRig,pose} from '../render/rigs.mjs';
import {isPilot,canFitPilot,preparePilots,makePilot} from '../render/rival-rig.mjs';
import {moduleShape} from '../render/raven-workshop.mjs';
import {ravenStations} from '../engine/hangar-floor.mjs';
import {hullDesigns} from '../content/campaign/hulls.mjs';
import {RavenHangarFinish} from '../render/raven-hangar-finish.mjs';
import {renderStereoScene,warmStereoScene} from '../render/xr-resources.mjs';
import {drawPlain,hallAir} from '../render/plain-tone.mjs';
import {cannonStance} from '../engine/firing-stance.mjs';
import {Sound} from '../engine/audio.mjs';
import {playPatch} from '../engine/sound-bank.mjs';
import {installHangarBoards} from './hangar-boards.mjs';
import {launchClearance} from './hangar-launch.mjs';
import {catalog} from './parts.mjs';
import {buildRunway,disposeLaunchCockpit,makeLaunchCockpit,paintLaunchCockpit,paintRunway} from './hangar-runway.mjs';
import {hideWorkshop,installWorkshop,paintConsoleBoards,paintFlatWorkshop,partOutline,partOutlineMaterial,prepareDeckFloor,prepareFlatWorkshop,stationLightboxPose} from './hangar-spatial.mjs';
export {loadRavenHangarFinish} from '../render/raven-hangar-finish.mjs';

const amber=0xffb36b, steel=0x576673, grey=0x303a44, dark=0x182129;
const shots={
  dock:[[.85,2.98,1.65],[0,2.24,-6.55],49],
  assembly:[[-2.46,2.52,.22],[0,2.9,-6.55],49],
  arena:[[0,2.55,6.25],[0,1.95,-6.55],50],
  operations:[[0,2.89,2.04],[0,1.45,-4.45],42],
  paint:[[0,2.73,.45],[0,2.7,-6.55],49],
  upgrade:[[.24,1.3,-.55],[0,2.14,-6.55],52],
  management:[[2.35,3.20,2.13],[0,2.35,-6.55],55]
};
const slotShots={
  ra:[-30,1.8,36],la:[30,1.8,36],rs:[-30,11,39],ls:[30,11,39],
  head:[0,-4.4,40],core:[0,0,44],arms:[-40,0,44],legs:[0,-8,48],
  booster:[0,3.6,46],generator:[0,3,42],fcs:[0,3,42],os:[0,3,42]
};
const spin=new T.Quaternion(),axis=new T.Vector3(1,0,0),tmp=new T.Vector3();
const live=new WeakMap();
const deckCues=new Set(['open','move','step','hangarBack','hangarDenied','radio','hangarChime','confirm','upgrade','actuator','tabSwitch','shopBuy','equip','unequip','overload']);
const stencilDigits=['abcdef','bc','abdeg','abcdg','bcfg','acdfg','acdefg','abc'];
const stencilStrokes={a:[0,.092,.072,.017],b:[.046,.046,.017,.072],c:[.046,-.046,.017,.072],
  d:[0,-.092,.072,.017],e:[-.046,-.046,.017,.072],f:[-.046,.046,.017,.072],g:[0,0,.072,.017]};
let activeHangar,sound,flat,deckBay,deckRenderer,finishAsset,installed=false,deckAudio;
const box=(b,x,y,z,w,h,d,tint=steel,em=0)=>b.part('box',x,y,z,w,h,d,tint,0,0,0,em);
function batch(scene,material,name,build){
  const b=new Batch('interior');build(b);
  const mesh=b.mesh(scene);mesh.material=material;mesh.name=name;mesh.castShadow=mesh.receiveShadow=false;
  return mesh;
}
function paper(width,height){
  const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
  const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;
  return {texture,ctx:canvas.getContext('2d')};
}
function imagePlane(group,w,h,x,y,z){
  const material=new T.MeshBasicMaterial({color:0xffffff,toneMapped:false});
  const mesh=new T.Mesh(new T.PlaneGeometry(w,h),material);
  mesh.position.set(x,y,z);group.add(mesh);
  return mesh;
}
function lightMaterial(frag,uniforms={}){
  return new T.ShaderMaterial({
    transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,toneMapped:false,
    blending:T.AdditiveBlending,uniforms,
    vertexShader:'varying vec2 v; void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:'varying vec2 v;'+frag
  });
}

function shade(bay){
  bay.scene.background.setHex(0x101921);
  bay.scene.traverse(o=>{
    if(o.isHemisphereLight)o.intensity=.78;
    if(o.isDirectionalLight){o.intensity=2.60;o.position.set(-4,7,1.5);}
    if(o.material?.isMeshBasicMaterial&&o.material.map&&o.geometry.parameters?.width>55)o.material.color.setHex(0x45525b);
  });
  const assign=(m,key,src)=>{m[key]=src;m.needsUpdate=true;};
  bay.room.uniforms.deckClock={value:0};
  bay.room.uniforms.berthLit={value:0};
  bay.room.uniforms.contactAlpha={value:1};
  bay.room.uniforms.cradlePose={value:new T.Vector4(-1,0,0,-6.55)};
  bay.room.uniforms.frontPad={value:new T.Vector4(.65,-.16,.29,.46)};
  bay.room.uniforms.rearPad={value:new T.Vector4(0,0,-1,0)};
  dressHeadset(bay.room);
  const armor=bay.armor;
  armor.uniforms.neck={value:new T.Vector3()};
  armor.uniforms.yaw={value:0};
  armor.uniforms.swapPoint={value:new T.Vector3()};
  armor.uniforms.swapPulse={value:0};
  armor.defaultAttributeValues.headJoint=[0];
  assign(armor,'vertexShader','attribute float headJoint; uniform vec3 neck; uniform float yaw;\n'+armor.vertexShader
    .replace('vec4 world=modelMatrix*vec4(position,1.);',
      `float a=yaw*headJoint,cs=cos(a),sn=sin(a);
       mat3 swivel=mat3(cs,0.,-sn,0.,1.,0.,sn,0.,cs);
       vec3 limb=neck+swivel*(position-neck);
       vec4 world=modelMatrix*vec4(limb,1.);`)
    .replace('mat3(modelMatrix)*normal','mat3(modelMatrix)*swivel*normal')
    .replace('modelViewMatrix*vec4(position,1.)','modelViewMatrix*vec4(limb,1.)'));
  assign(armor,'fragmentShader','uniform vec3 swapPoint; uniform float swapPulse;\n'+armor.fragmentShader.replace(
    'gl_FragColor=vec4(c,1.);',
    `float face=max(0.,dot(n,normalize(vec3(-.38,.54,.74))));
     float rimKey=max(0.,dot(n,normalize(vec3(.82,.35,-.46))));
     c=c*.59+C*face*vec3(.59,.48,.34)+vec3(.24,.38,.48)*rimKey*(.16+.84*rim);
     c+=vec3(.105,.18,.24)*rim*max(.3,n.y);
     c+=vec3(.62,.25,.053)*swapPulse*exp(-14.*pow(length(Q-swapPoint),2.));
     gl_FragColor=vec4(c,1.);`));
}

function compactInspection(inspection,hasArmor=false){
  const {group,shapes,outline}=inspection;
  group.updateWorldMatrix(true,true);
  const inverse=group.matrixWorld.clone().invert(),local=new T.Matrix4(),point=new T.Vector3();
  for(const [slot,edges] of shapes){
    if(edges.length<2)continue;
    const positions=[];
    for(const edge of edges){
      const attr=edge.geometry.attributes.position;
      local.multiplyMatrices(inverse,edge.matrixWorld);
      for(let i=0;i<attr.count;i++){
        point.fromBufferAttribute(attr,i).applyMatrix4(local);
        positions.push(point.x,point.y,point.z);
      }
      edge.removeFromParent();edge.geometry.dispose();
    }
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    const edge=new T.LineSegments(geometry,outline);
    edge.renderOrder=3;group.add(edge);shapes.set(slot,[edge]);
  }
  const modules=new Map();
  group.traverse(mesh=>{
    if(!mesh.isMesh)return;
    const emissive=mesh.material.isMeshBasicMaterial;
    if(!modules.has(emissive))modules.set(emissive,[]);
    modules.get(emissive).push(mesh);
  });
  const materials=new Set();
  for(const [emissive,meshes] of modules){
    // The modular rig supplies the actual armor. Keep targeting surfaces and
    // selected outlines, discard the old solid inspection boxes over the chest.
    if(hasArmor){
      for(const mesh of meshes){
        materials.add(mesh.material);
        mesh.removeFromParent();mesh.geometry.dispose();
      }
      continue;
    }
    const rows=meshes.map(mesh=>{
      const {geometry,material}=mesh,color=new Float32Array(geometry.attributes.position.count*3);
      for(let j=0;j<color.length;j+=3)material.color.toArray(color,j);
      geometry.setAttribute('color',new T.BufferAttribute(color,3));
      return {mesh:{geometry,matrixWorld:new T.Matrix4().multiplyMatrices(inverse,mesh.matrixWorld)}};
    });
    const material=emissive?new T.MeshBasicMaterial({vertexColors:true,toneMapped:false}):
      new T.MeshStandardMaterial({vertexColors:true,metalness:.36,roughness:.54});
    group.add(new T.Mesh(packField(rows,{position:3,normal:3,color:3}),material));
    for(const mesh of meshes){
      materials.add(mesh.material);
      mesh.removeFromParent();mesh.geometry.dispose();
    }
  }
  for(const material of materials)material.dispose();
}

const hardpoints=['ra','la','rs','ls'];
const internalSlots=new Set(['booster','generator','fcs','os']);
const rearSlots=new Set(['booster','generator']);
const arenaScale=.62;
const corners=box=>Array.from({length:8},(_,i)=>new T.Vector3(i&1?box.max.x:box.min.x,i&2?box.max.y:box.min.y,i&4?box.max.z:box.min.z));
function meshBounds(root){
  const bounds=new T.Box3();
  root.updateWorldMatrix(true,true);
  const fromWorld=root.matrixWorld.clone().invert();
  root.traverse(mesh=>{
    if(!mesh.isMesh||mesh.name==='raven-selected-outline')return;
    const {geometry}=mesh;
    if(!geometry.boundingBox)geometry.computeBoundingBox();
    bounds.union(geometry.boundingBox.clone().applyMatrix4(fromWorld.clone().multiply(mesh.matrixWorld)));
  });
  return bounds;
}
function outlineMeshes(root,material){
  root.updateWorldMatrix(true,true);
  const edges=[],fromWorld=root.matrixWorld.clone().invert();
  root.traverse(mesh=>{
    if(!mesh.isMesh)return;
    const edge=new T.LineSegments(new T.EdgesGeometry(mesh.geometry,35),material);
    edge.applyMatrix4(fromWorld.clone().multiply(mesh.matrixWorld));edges.push(edge);
  });
  const outline=partOutline(edges,material);
  for(const edge of edges)edge.geometry.dispose();
  return outline;
}
const poseKey=outfit=>[Boolean(outfit.treads),...outfit.weapons.slice(2).map(weapon=>Boolean(cannonStance(weapon)))].map(Number).join('/')+(outfit.legModel?'/'+outfit.legModel:'');
function prepareFittings(bay,state,mount,renderer,vr){
  if(state.fittings)return;
  const p=activeHangar.profile(),fit=activeHangar.fittedOutfit;
  const bodies=new Map(),weapons=new Map(),group=new T.Group();
  const outfit=fit(p);
  const old=bay.hulls[0];
  if(old){
    old.root.removeFromParent();
    old.airframe?.dispose();
    old.root.traverse(o=>{if(!o.userData.flightPlate)o.geometry?.dispose();});
  }
  for(const legs of [null,'tk-07','lg-06'])for(const rs of [null,'lr-01'])for(const ls of [null,'lr-01']){
    const sockets=[];
    const fitted=fit({...p,assembly:{...p.assembly,legs,rs,ls}});
    const shape={...fitted,frameLevel:vr?'flight':levelFor(renderer),attachWeapon(socket,index){sockets[index]=socket;}};
    bay.hulls[0]=null;bay.outfit=null;
    mount.call(bay,shape);
    const hull=bay.hulls[0];
    mountJoints(bay,state);
    const transforms=sockets.map(socket=>socket.matrixWorld.clone());
    const inspection=hull.inspection;
    if(inspection){
      const material=state.hoverMaterial??=partOutlineMaterial([.10,.58,.46],[.35,1,.84]);
      if(!state.moduleOutlineMaterial){
        state.moduleOutlineMaterial=material.clone();
        state.moduleOutlineMaterial.depthTest=false;
        state.moduleOutlineMaterial.uniforms.pulse=material.uniforms.pulse;
      }
      hull.previewOutlines=new Map();
      for(const [slot,edges] of inspection.shapes){
        if(!edges.length||hull.airframe?.members.has(slot))continue;
        const outline=partOutline(edges,internalSlots.has(slot)?state.moduleOutlineMaterial:material);outline.visible=false;
        hull.root.add(outline);hull.previewOutlines.set(slot,outline);
      }
    }
    hull.sockets=transforms;
    bodies.set(poseKey(fitted),hull);
    group.add(hull.root);
  }
  for(const part of Object.values(catalog)){
    if(part.pending)continue;
    for(const slot of part.allowed){
      const index=hardpoints.indexOf(slot);
      if(index<0)continue;
      const fitted=fit({...p,assembly:{...p.assembly,[slot]:part.id}}),socket=new T.Group(),meshes=[];
      const attachment=new T.Group();attachment.name='installed-'+part.id;
      fitted.attachWeapon(socket,index);socket.updateMatrixWorld(true);
      socket.traverse(mesh=>{if(mesh.isMesh)meshes.push({mesh,local:mesh.matrixWorld.clone()});});
      if(!meshes.length)continue;
      for(const item of meshes){
        attachment.add(item.mesh);
        item.local.decompose(item.mesh.position,item.mesh.quaternion,item.mesh.scale);
        bay.ravenFinish.mountWeapon(item.mesh,fitted.weapons[index]);
      }
      attachment.userData.bounds=meshBounds(attachment);
      const outline=outlineMeshes(attachment,state.hoverMaterial);
      outline.visible=false;attachment.add(outline);
      weapons.set(slot+'/'+part.id,attachment);
      group.add(attachment);
    }
  }
  state.fittings={bodies,weapons,parts:[],body:null};
  state.displayKit=bodies.get('0/0/0')?.airframe;
  bay.hulls[0]=null;bay.outfit=null;
  bay.mountPlayer(outfit);
  // The cases use the same shaders and vertex layouts as the live fitting.
  // Upload the cached attributes during loading so hovering never builds a mesh.
  const indices=new Set(),attributes=new Set(),textures=new Set();
  for(const root of [...bodies.values()].map(hull=>hull.root).concat([...weapons.values()]))root.traverse(mesh=>{
    if(!mesh.geometry)return;
    if(mesh.geometry.index)indices.add(mesh.geometry.index);
    for(const attr of Object.values(mesh.geometry.attributes))attributes.add(attr);
    if(mesh.material?.uniforms?.factory)textures.add(mesh.material.uniforms.factory.value);
  });
  for(const texture of textures)renderer.initTexture(texture);
  renderer.prepareXRBuffers?.(indices,attributes);
  return renderer.compileAsync(group,vr?renderer.xr.getCamera():bay.camera,bay.scene);
}
function panelBounds(hull){
  const {members}=hull.airframe;
  hull.slotBounds??=new Map();
  const armor=hull.armorBounds=[];
  for(const [slot,piece] of members){
    const bounds=piece.geometry.boundingBox.clone();
    hull.slotBounds.set(slot,bounds);armor.push(bounds);
    const target=hull.inspection?.targets.find(t=>t.id===slot);
    if(target){target.bounds.copy(bounds);bounds.getCenter(target.center);}
  }
  hull.mesh.geometry.computeBoundingBox();
  armor.push(hull.mesh.geometry.boundingBox.clone());
  if(!members.has('legs')){
    const legs=new T.Box3();
    for(const item of hull.root.children){
      if(!['tk-07','lg-06'].includes(item.userData.hardpoint))continue;
      item.updateMatrix();
      if(!item.geometry.boundingBox)item.geometry.computeBoundingBox();
      legs.union(item.geometry.boundingBox.clone().applyMatrix4(item.matrix));
    }
    if(!legs.isEmpty()){armor.push(legs);hull.slotBounds.set('legs',legs);}
  }
}
function fittingTier(state,renderer){
  const level=levelFor(renderer);
  if(state.frameLevel===level)return;
  state.frameLevel=level;
  const hull=state.hull;
  if(hull?.airframe){hull.airframe.setLevel(level);panelBounds(hull);}
}
function mountFitting(bay,state,outfit){
  if(!outfit||bay.outfit===outfit)return;
  const deck=state.fittings,hull=deck.bodies.get(poseKey(outfit));
  if(!hull)return;
  for(const item of deck.parts)item?.removeFromParent();
  if(deck.body!==hull){
    const old=deck.body?.root;
    if(old){hull.root.position.copy(old.position);hull.root.rotation.copy(old.rotation);old.removeFromParent();}
    bay.scene.add(hull.root);
    deck.body=hull;
  }
  bay.ravenFinish.palette(outfit);
  if(hull.airframe){hull.airframe.swap(outfit,state.frameLevel);panelBounds(hull);}
  deck.parts=hardpoints.map((slot,i)=>{
    const part=deck.weapons.get(slot+'/'+outfit.build.assembly[slot]);
    if(part){
      hull.sockets[i].decompose(part.position,part.quaternion,part.scale);
      hull.root.add(part);
    }
    return part;
  });
  state.shoulders=deck.parts.slice(2).flatMap((object,i)=>object?[{object,base:object.quaternion.clone(),at:object.position.clone(),slot:i+2}]:[]);
  bay.hulls[0]=hull;bay.outfit=outfit;
  state.hull=hull;
}
function showOutline(state,slot){
  if(!state.fittings)return;
  state.hull?.airframe?.focus(slot);
  const index=hardpoints.indexOf(slot),weapon=state.fittings.parts[index];
  for(const [id,outline] of state.hull.previewOutlines??[])outline.visible=id===slot&&!weapon;
  for(const [i,part] of state.fittings.parts.entries()){
    const outline=part?.getObjectByName('raven-selected-outline');
    if(outline)outline.visible=index===i;
  }
}
function mountJoints(bay,state,previewSlot){
  const hull=bay.hulls[0];
  if(!hull||state.fittings){showOutline(state,previewSlot);return;}
  const changed=state.hull!==hull;
  if(changed)state.hoverOutline=null;
  if(!changed&&(!previewSlot||state.hoverOutline?.userData.slot===previewSlot))return;
  if(hull.airframe){
    if(changed){
      if(hull.inspection)compactInspection(hull.inspection,true);
      panelBounds(hull);
      state.hull=hull;
      state.shoulders=hull.root.children.filter(o=>o.userData.ravenSlot>=2).map(o=>({
        object:o,base:o.quaternion.clone(),at:o.position.clone(),slot:o.userData.ravenSlot
      }));
    }
    hull.airframe.focus(previewSlot);
    return;
  }
  const rig=makeRig('commander',false,{...bay.outfit,attachWeapon(){}});
  rig.body.rotation.y=-.065;rig.head.rotation.y=.10;
  for(const [i,arm] of rig.arms.entries()){arm.rotation.x=.09;arm.rotation.z=i?.055:-.055;}
  rig.root.updateMatrixWorld(true);
  if(previewSlot)mountHoverOutline(hull,rig,state,previewSlot);
  if(changed&&hull.inspection){
    const inspection=hull.inspection;
    const edge=(slot,mesh)=>{
      const lines=new T.LineSegments(new T.EdgesGeometry(mesh.geometry,35),inspection.outline);
      lines.applyMatrix4(mesh.matrixWorld);lines.renderOrder=3;inspection.group.add(lines);
      inspection.shapes.get(slot).push(lines);
    };
    rig.arms[0].traverse(mesh=>{if(mesh.isMesh&&mesh.userData.ravenSlot==null)edge('arms',mesh);});
    for(const mesh of rig.body.children)if(mesh.isMesh)edge('core',mesh);
    compactInspection(inspection);
    hull.slotBounds=new Map();
    for(const [slot,edges] of inspection.shapes){
      const bounds=new T.Box3();
      for(const piece of edges){
        piece.geometry.computeBoundingBox();
        piece.updateMatrix();bounds.union(piece.geometry.boundingBox.clone().applyMatrix4(piece.matrix));
      }
      if(!bounds.isEmpty())hull.slotBounds.set(slot,bounds);
    }
    hull.armorBounds=[];
    rig.root.traverse(mesh=>{
      if(!mesh.isMesh||mesh.userData.ravenSlot!=null)return;
      mesh.geometry.computeBoundingBox();
      hull.armorBounds.push(mesh.geometry.boundingBox.clone().applyMatrix4(mesh.matrixWorld));
    });
  }
  const flags=new Float32Array(hull.mesh.geometry.attributes.position.count);
  const headMeshes=new Set();
  rig.head.traverse(o=>{if(o.isMesh)headMeshes.add(o);});
  let offset=0;
  rig.root.traverse(o=>{
    if(!o.isMesh)return;
    const count=o.geometry.attributes.position.count;
    if(headMeshes.has(o))flags.fill(1,offset,offset+count);
    offset+=count;o.geometry.dispose();
  });
  if(!changed)return;
  if(offset===flags.length){
    hull.mesh.geometry.setAttribute('headJoint',new T.BufferAttribute(flags,1));
    bay.armor.uniforms.neck.value.setFromMatrixPosition(rig.head.matrixWorld);
  }
  state.hull=hull;
  state.shoulders=hull.root.children.filter(o=>o.userData.ravenSlot>=2).map(o=>({
    object:o,base:o.quaternion.clone(),at:o.position.clone(),slot:o.userData.ravenSlot
  }));
}

function mountHoverOutline(hull,rig,state,slot){
  const previous=state.hoverOutline;
  if(previous){previous.removeFromParent();previous.geometry.dispose();}
  const weapon=['ra','la','rs','ls'].indexOf(slot);
  const mounted=hull.root.children.find(mesh=>mesh.userData.ravenSlot===weapon);
  state.hoverMaterial??=partOutlineMaterial([.10,.58,.46],[.35,1,.84]);
  const edges=[];
  const collect=(mesh,transform)=>{
    const edge=new T.LineSegments(new T.EdgesGeometry(mesh.geometry,35),state.hoverMaterial);
    if(transform)edge.applyMatrix4(transform);
    edges.push(edge);
  };
  if(mounted)collect(mounted);
  else{
    const collectMesh=mesh=>{if(mesh.isMesh)collect(mesh,mesh.matrixWorld);};
    if(slot==='head')rig.head.traverse(collectMesh);
    else if(slot==='legs'){
      if(rig.tracks)rig.tracks.root.traverse(collectMesh);
      else rig.legs.forEach(leg=>leg.hip.traverse(collectMesh));
    }
    else if(slot==='arms')rig.arms.forEach(arm=>arm.traverse(collectMesh));
    else if(weapon===0||weapon===1)rig.arms[weapon===1?0:1].traverse(collectMesh);
    else rig.body.children.filter(mesh=>mesh.isMesh).forEach(collectMesh);
  }
  const outline=state.hoverOutline=partOutline(edges,state.hoverMaterial);
  outline.name='raven-hover-outline';outline.userData.slot=slot;
  (mounted??hull.root).add(outline);
  for(const edge of edges)edge.geometry.dispose();
}

function points(scene,name,count,vertex,steam=false,skipUnlit=false){
  const seeds=Float32Array.from({length:count},(_,i)=>i/count);
  const g=new T.BufferGeometry();
  g.setAttribute('seed',new T.BufferAttribute(seeds,1));
  g.setAttribute('position',new T.BufferAttribute(new Float32Array(count*3),3));
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,toneMapped:false,uniforms:{clock:{value:0},pulse:{value:1},damage:{value:0}},
    blending:steam?T.NormalBlending:T.AdditiveBlending,
    vertexShader:'attribute float seed; uniform float clock,pulse,damage; varying float alpha;'+vertex,
    fragmentShader:`varying float alpha; void main(){
      float d=1.-smoothstep(.12,.5,length(gl_PointCoord-.5));
      if(d<.01${skipUnlit?'||alpha<=.001':''}) discard;
      gl_FragColor=vec4(${steam?'.51,.57,.62':'1.,.61,.23'},alpha*d);
    }`
  });
  const mesh=new T.Points(g,material);mesh.frustumCulled=false;mesh.name=name;scene.add(mesh);
  return material.uniforms;
}

function buildStage(bay){
  shade(bay);
  if(finishAsset)bay.ravenFinish=new RavenHangarFinish(finishAsset,bay.armor);
  // The paper must cover effects composed after opaque geometry in the stereo pass.
  bay.board.material.transparent=true;
  const stage=new T.Group();stage.name='raven-hangar-life';bay.scene.add(stage);
  const materials=new Set(),textures=new Set(),room=bay.room;
  const own=m=>(materials.add(m),m);
  const z=-6.55;
  const cradle=batch(stage,room,'service-cradle',b=>box(b,0,.10,z,3.12,.20,2.0,dark));
  const serviceGantry=batch(stage,room,'service-gantry-and-floor',b=>{
    serviceFrame(b,z);
    for(const side of [-1,1]){
      const x=side*2.47;
      box(b,x,.14,z-.62,.60,.28,1.0,grey);
      box(b,x,2.00,z-.62,.38,3.64,.47,grey);
      box(b,x,3.83,z-.62,.82,.32,.62,steel);
      b.link([x,2.76,z-.62],[side*1.42,3.89,z-.62],.22,steel,.24);
      box(b,side*1.43,3.86,z-.62,.47,.25,.41,grey);
      for(let i=0;i<4;i++)box(b,x+side*.29,.03,z-.08+i*.47,.14,.03,.30,amber,.86);
      for(let i=0;i<6;i++)box(b,x+side*.52,.022,z+.24+i*.09,.39,.024,.033,steel);
    }
    box(b,0,5.26,z-.75,6.5,.21,.48,grey);
    for(let i=0;i<13;i++)b.part('box',-2.9+i*.47,5.25,z-.49,.21,.13,.025,amber,0,0,-.43,.42);
  });
  const signMounts=batch(stage,room,'raven-station-sign-mounts',b=>{
    for(const [index,station] of ravenStations.entries()){
      const [px,y,pz]=stationLightboxPose(station);
      const yaw=station.yaw,sin=Math.sin(yaw),cos=Math.cos(yaw);
      b.part('box',px-.035*sin,y,pz-.035*cos,1.12,.293,.063,grey,0,yaw);
      if(px!==station.x)box(b,px,y*.46,pz,.10,y*.92,.10,dark);
      for(const [i,digit] of [0,index+1].entries())for(const stroke of stencilDigits[digit]){
        const [x,dy,w,h]=stencilStrokes[stroke],offset=-.456+i*.119+x;
        b.part('box',px+offset*cos,y+dy,pz-offset*sin,w,h,.005,0xa8afa4,0,yaw,0,.26);
      }
    }
  });
  const lamps=batch(stage,room,'gantry-lamps',b=>{
    for(const side of [-1,1])box(b,side*1.43,3.71,z-.60,.35,.034,.30,0xc6e3fa,1);
  });
  const crane=batch(stage,room,'tracked-crane-hook',b=>{
    box(b,0,5.1,z-.75,.74,.25,.49,steel);
    box(b,0,4.6,z-.75,.036,.88,.036,grey);
    b.part('ring',0,4.12,z-.75,.21,.32,.12,amber,0,0,.3,.40);
    box(b,.23,4.99,z-.49,.19,.06,.027,amber,.95);
  });
  const delivered=new T.Group();delivered.name='raven-crane-payload';delivered.visible=false;stage.add(delivered);
  const cableGeometry=new T.BufferGeometry();
  const positions=[];
  for(const side of [-1,1])for(let i=0;i<12;i++)positions.push(side,i/12,0,side,(i+1)/12,0);
  const cableData=new T.Float32BufferAttribute(positions,3);
  cableGeometry.setAttribute('position',cableData);
  const cables=new T.LineSegments(cableGeometry,own(new T.ShaderMaterial({
    uniforms:{clock:room.uniforms.deckClock},
    vertexShader:`uniform float clock;void main(){
      float side=position.x,f=position.y,drop=sin(f*3.1415926);
      vec3 p=vec3(side*(2.42-f*.8),4.85-.84*f-.32*drop,-7.15+drop*(.24+.16*sin(clock*1.38+side)));
      gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
    }`,
    fragmentShader:'void main(){gl_FragColor=vec4(.31,.32,.34,1.);}'
  })));
  cables.frustumCulled=false;stage.add(cables);
  const droneStage=new T.Group();stage.add(droneStage);
  const drones=Array.from({length:2},(_,i)=>{
    const mesh=batch(droneStage,room,'inspection-drone-'+i,b=>{
      b.part('plate',0,0,0,.49,.16,.32,steel);
      for(const side of [-1,1]){
        box(b,side*.29,0,0,.23,.072,.18,grey);
        box(b,side*.35,-.03,.064,.074,.04,.07,amber,1);
      }
      box(b,0,-.083,.11,.11,.042,.10,amber,1);
    });
    const cone=new T.Mesh(new T.PlaneGeometry(.37,.80),own(lightMaterial(
      'void main(){float edge=abs(v.x-.5)/(.50-.34*v.y);float a=(1.-smoothstep(.52,1.,edge))*v.y*.16;gl_FragColor=vec4(1.,.63,.31,a);}')));
    cone.position.set(0,-.47,.10);mesh.add(cone);return mesh;
  });
  const crewMaterial=own(new T.ShaderMaterial({
    uniforms:{clock:room.uniforms.deckClock},
    vertexShader:`uniform float clock;varying vec3 colorOut;attribute vec3 tint;void main(){
      vec3 p=position;float s=sin(clock*1.46+floor((p.x+12.)*.67));
      p.z+=s*smoothstep(.71,1.7,p.y)*.045;
      p.y+=s*smoothstep(.42,1.7,p.y)*.025;
      p.x+=sin(clock*1.62+p.x)*smoothstep(.65,1.65,p.y)*.051;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      vec3 n=normalize(normal);
      float top=max(dot(n,normalize(vec3(-.35,.82,.42))),0.);
      float rim=max(dot(n,normalize(vec3(.75,.3,-.58))),0.);
      colorOut=tint*(vec3(.41,.49,.56)+top*.87)+vec3(.19,.28,.36)*rim;
    }`,
    fragmentShader:`varying vec3 colorOut;void main(){
      gl_FragColor=vec4(colorOut,1.);
      #include <colorspace_fragment>
    }`,
  }));
  const crew=batch(stage,crewMaterial,'raven-maintenance-crew',b=>{
    for(const [i,x,z] of [[0,-3.12,-7.78],[1,-3.93,-7.23],[2,4.92,-9.08]]){
      const suit=i===1?0x43535d:0x354754;
      b.part('plate',x,1.12,z,.35,.57,.26,suit);
      box(b,x,1.19,z,.36,.052,.27,0xe39242);
      box(b,x,.94,z,.365,.08,.265,0x202a33);
      b.part('plate',x,1.55,z,.23,.25,.22,0x202831,0,.16);
      b.part('plate',x,1.64,z,.257,.135,.26,i===1?0xc69653:0x9aa6ac,0,.16);
      box(b,x,1.59,z+.108,.25,.025,.104,0xc3b8a2);
      box(b,x,1.53,z+.108,.156,.054,.022,0x43616d);
      for(const side of [-1,1]){
        const leg=x+side*.10,offset=i===1?side*.066:0;
        b.link([leg,.87,z],[leg,.45,z+offset*.5],.088,suit);
        b.link([leg,.48,z+offset*.5],[leg+side*.025,.10,z+offset],.072,0x273848);
        box(b,leg+side*.025,.068,z+offset+.028,.154,.116,.244,dark);
        const elbow=[x+side*.246,1.07,z+.034];
        b.link([x+side*.175,1.31,z],elbow,.085,suit);
        b.link(elbow,[x+side*.205,i===2?.89:1.13,z+(i===2?.08:.28)],.066,suit);
        box(b,x+side*.204,1.235,z+.01,.13,.041,.152,0xd79752);
      }
      box(b,x-.17,i===2?.86:1.08,z+.31,.23,.037,.16);
    }
  });
  const cargo=batch(stage,room,'raven-cargo-robot',b=>{
    box(b,0,.19,0,1.12,.25,.72,grey);
    box(b,0,.48,-.06,.84,.38,.56,steel);
    for(const x of [-.45,.45])for(const z of [-.24,.24])box(b,x,.15,z,.13,.24,.20,dark);
    for(const x of [-.39,.39])box(b,x,.34,.35,.13,.046,.021,amber,.92);
  });
  const beam=new T.Mesh(new T.PlaneGeometry(4.5,6.9),own(lightMaterial(
    'void main(){float stripe=pow(.5+.5*cos(v.x*30.+v.y*2.),8.);float a=sin(v.x*3.14159)*sin(v.y*3.14159)*(.055+stripe*.09);gl_FragColor=vec4(.82,.87,1.,a);}')));
  beam.position.set(-4.3,3.45,-9.3);beam.rotation.set(.22,-.70,-.49);stage.add(beam);
  beam.name='gantry-light-shaft';
  const ring=imagePlane(stage,4.6,4.6,0,.215,z);
  ring.name='cradle-floor-marking';
  ring.rotation.x=-Math.PI/2;
  ring.material.alphaTest=.30;
  ring.material.color.setHex(0xd8ac88);
  own(ring.material);
  const {texture,ctx}=paper(512,512);textures.add(texture);ring.material.map=texture;
  // Static paint on the loading sill instead of a rotating overlay.
  ctx.fillStyle='rgba(175,153,105,.72)';
  for(const sign of [-1,1]){
    ctx.save();ctx.translate(256,256);if(sign===1)ctx.rotate(Math.PI);
    ctx.fillRect(-165,-146,330,2);
    for(let i=-4;i<=4;i++){
      ctx.save();ctx.translate(i*28,-142);ctx.transform(1,0,-.52,1,0,0);
      ctx.fillRect(-5,0,10,6);ctx.restore();
    }
    ctx.restore();
  }
  texture.needsUpdate=true;
  const s2=bay.ravenFinish?.asset.look==='s2';
  const sparks=points(stage,'gantry-welding-points',s2?51:78,`void main(){
    float site=floor(seed*3.), repair=step(.24,damage),burst=fract(clock*(1.8+site*.23)+site*.32);
    float t=fract(clock*(.84+damage*.75)+seed*19.), shot=max(step(.60-.28*pulse,fract(clock*(.15+.28*pulse))),repair);
    float s=sin(seed*873.),j=sin(seed*557.),side=mix(step(.5,fract(clock*.081))*2.-1.,sign(site-.5),repair);
    vec3 origin=vec3(side*1.25,3.28,-6.22);
    if(repair>0.)origin=site<1.?vec3(-1.27,3.43,-5.83):site<2.?vec3(1.31,3.38,-5.88):vec3(.81,2.28,-5.65);
    vec3 p=origin+vec3(t*s*(.86+damage*.85),t*1.25-t*t*2.55,t*j*.78+repair*t*.37);
    float flash=1.-smoothstep(.05,.46,burst);
    alpha=(1.-t)*shot*pulse*(.58+damage*(.7+flash*.8));
    gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
    gl_PointSize=clamp((23.+40.*damage+9.*s)/gl_Position.w,1.,10.);
  }`,false,s2);
  // Two separated wisps per vent keep small, local peaks under the XR budget.
  const steam=points(stage,'floor-vent-steam',s2?10:30,`void main(){
    float t=fract(clock*.22+seed*2.47),s=sin(seed*357.),side=step(.5,seed)*2.-1.;
    vec3 p=vec3(side*(2.91+t*.47)+s*.16, .09+t*1.24,-6.75+s*t*.58);
    p=mix(p,vec3(-1.17+s*.32-t*.62,3.25+t*1.50,-6.25+s*t*.47),smoothstep(.18,.50,damage));
    alpha=sin(t*3.14159)*pulse*(${s2?'.17':'.12'}+damage*.32);
    gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
    gl_PointSize=clamp((55.+160.*t)/gl_Position.w,2.,35.);
  }`,true,s2);
  for(const fx of stage.children.filter(o=>o.isPoints))own(fx.material);

  batch(stage,room,'shop-shelves',b=>{
    box(b,-9.25,1.64,-5.21,3.0,2.96,.17,grey);
    for(const y of [.82,1.61])box(b,-9.25,y,-4.86,2.94,.065,.62,steel,.20);
  });
  const commandTable=batch(stage,room,'command-station',b=>{
    box(b,3.65,.68,-1.62,1.07,.19,.95,steel);
    box(b,3.65,.27,-1.62,.76,.50,.56,grey);
    box(b,3.65,.79,-1.26,1.0,.029,.054,amber,.94);
  });
  const arena=new T.Group();stage.add(arena);
  batch(arena,room,'arena-display-frame',b=>{
    box(b,8.62,1.56,-5.29,2.72,2.21,.18,grey);
    box(b,8.62,2.70,-5.17,2.74,.04,.09,amber,.9);
  });
  const arenaFace=imagePlane(arena,2.57,1.48,8.62,1.93,-5.17);
  const map=imagePlane(stage,1.85,1.03,3.65,1.00,-1.96);
  map.name='operations-map';
  map.material.side=T.DoubleSide;map.material.forceSinglePass=true;
  map.material.transparent=true;map.material.depthWrite=false;map.material.blending=T.AdditiveBlending;
  map.material.userData.glass=true;
  own(arenaFace.material);own(map.material);
  const markers=new T.Mesh(new T.PlaneGeometry(1.85,1.03),own(lightMaterial(
    `uniform float clock,aim;uniform vec2 target;void main(){
      vec2 p=v-target;float sq=max(abs(p.x)*1.9,abs(p.y));
      float brackets=(1.-smoothstep(.003,.009,abs(sq-.087)))*step(.065,min(abs(p.x)*1.9,abs(p.y)));
      float guide=step(.993,cos(v.x*87.))*step(.994,cos(v.y*56.));
      float pulse=.36+.64*pow(abs(sin(clock*3.3)),3.);
      vec2 edge=min(v,1.-v);
      float rim=1.-smoothstep(.002,.012,min(edge.x,edge.y));
      float scan=.06*pow(.5+.5*cos(v.y*292.+clock*7.),9.);
      gl_FragColor=vec4(.37,1.,.84,max(rim*.59,max(brackets*pulse,guide*.52))+scan);
    }`,{clock:room.uniforms.deckClock,aim:{value:0},target:{value:new T.Vector2(.59,.58)}})));
  markers.name='raven-operations-target';stage.add(markers);
  const beacon=new T.Mesh(new T.PlaneGeometry(.28,.64),own(lightMaterial(
    'uniform float clock;void main(){float core=exp(-abs(v.x-.5)*38.);float glow=exp(-abs(v.x-.5)*11.);gl_FragColor=vec4(.52,1.,.86,(core*.85+glow*.25)*pow(1.-v.y,.66)*(.74+.26*sin(clock*3.)));}',
    {clock:room.uniforms.deckClock})));
  beacon.name='raven-operations-beacon';stage.add(beacon);
  const displays=[paper(640,368),paper(512,294)];
  [arenaFace,map].forEach((plane,i)=>{plane.material.map=displays[i].texture;textures.add(displays[i].texture);});
  const rack=new T.Group();rack.name='raven-stock-display';stage.add(rack);
  const tags=imagePlane(stage,1.20,.12,-8.49,1.55,-4.64);
  const tagPaper=paper(480,48);tags.material.map=tagPaper.texture;textures.add(tagPaper.texture);own(tags.material);
  tags.name='raven-stock-new-tags';
  const featured=new T.Group();featured.name='raven-shop-candidate';stage.add(featured);
  const pedestal=batch(stage,room,'raven-selected-part-pedestal',b=>{
    box(b,0,.12,0,.94,.24,.84,dark);
    box(b,0,.47,0,.46,.64,.44,grey);
    box(b,0,.83,0,1.12,.13,.91,steel);
    box(b,0,.894,.458,.82,.019,.018,amber,.90);
  });
  pedestal.position.set(2.25,0,-5.95);pedestal.visible=false;
  const duel=new T.Group();duel.name='raven-arena-plinths';duel.visible=false;stage.add(duel);
  batch(duel,room,'raven-arena-twin-plinths',b=>{
    for(const x of [-2.46,2.46]){
      box(b,x,.105,0,3.25,.21,2.58,dark);
      box(b,x,.22,0,3.06,.045,2.39,steel);
      box(b,x,.229,1.21,2.96,.018,.048,amber,.88);
    }
  });
  const duelSupports=batch(duel,room,'raven-arena-station-stands',b=>{
    for(const x of [-2.46,2.46]){
      box(b,x,-1.72,0,1.22,3.44,1.34,grey);
      box(b,x,-3.36,0,2.4,.25,2.13,dark);
    }
  });
  const vs=new T.Mesh(new T.PlaneGeometry(.8,3.45),own(lightMaterial(
    'void main(){float x=abs(v.x-.5);float a=(exp(-x*42.)*.95+exp(-x*9.)*.25)*sin(v.y*3.14159);gl_FragColor=vec4(1.,.79,.56,a*2.);}')));
  vs.name='raven-arena-vs';vs.position.set(0,1.86,.84);duel.add(vs);
  const test=new T.Mesh(new T.BoxGeometry(.072,.072,.53),new T.MeshBasicMaterial({color:0x8df8dc,toneMapped:false}));
  test.name='raven-internal-preview';test.visible=false;stage.add(test);own(test.material);
  const swap=new T.Box3Helper(new T.Box3(),amber);
  swap.material.transparent=true;swap.material.depthWrite=false;swap.visible=false;stage.add(swap);own(swap.material);
  // SORTIE-SKY-SHOP: the hall's painted backdrop is hidden while the pilot sits in the launch cockpit, so the door
  // opens onto the 3D sky, not onto a picture.
  const backdrop=bay.scene.children.find(o=>o.material?.map&&o.geometry.parameters?.width>55);
  const runway=buildRunway(stage,room,batch,box,backdrop?.material);
  runway.serviceGantry=serviceGantry;
  // The base fleet bay extends 40 m past our own shutter. Its second runway
  // and flat seascapes must not sit between the launch rail and the ocean.
  runway.farHall=bay.scene.children.filter(o=>/^gallery-span-[2-5]$|^gallery-terminals$|^launch-shutter$/.test(o.name)||
    (backdrop&&o.material===backdrop.material));
  runway.backdrop=backdrop??null;
  for(const object of [runway.spill,runway.rotor,runway.fade,runway.beams,runway.wash])own(object.material);
  stage.userData.launchSky=runway.sky;
  const danger=batch(stage,room,'raven-launch-warning',b=>{
    for(const side of [-1,1]){
      box(b,side*1.48,.26,z+1.22,.42,.17,.28,0xff5549,1);
      box(b,side*1.79,1.74,z+.88,.18,.32,.22,0xff5549,1);
    }
  });
  const damagedPlate=batch(stage,room,'raven-open-armor-plate',b=>{
    box(b,0,.04,.10,.68,.14,.59,steel);
    box(b,0,.117,.19,.53,.029,.29,0x9c8a6a);
    for(const side of [-1,1])box(b,side*.26,.01,.38,.055,.06,.06,amber,.83);
  });
  return {stage,materials,textures,lamps,crane,delivered,drones,crew,cargo,signMounts,beam,ring,sparks,steam,displays,map,markers,beacon,commandTable,rack,tags,tagPaper,featured,pedestal,cradle,duel,duelSupports,swap,test,runway,arena,arenaFace,danger,damagedPlate,
    view:new T.Vector2(),viewFrom:new T.Vector2(),
    workPoint:new T.Vector3(),current:new T.Vector3(...shots.dock[0]),look:new T.Vector3(...shots.dock[1]),from:new T.Vector3(),lookFrom:new T.Vector3()};
}

function display(state,index,preview){
  const d=state.displays[index],path=preview?.image??preview?.portraits?.[0];
  const key=[preview?.title,path,preview?.kicker,preview?.reward,preview?.locked].join('/');
  if(d.key!==key){d.key=key;d.dirty=true;}
  if(path!==d.path){
    d.path=path;d.img=null;
    if(path){
      const image=d.img=new Image();
      image.onload=()=>{if(d.img===image&&d.paintedImage!==image)d.dirty=true;};
      image.src=path;
    }
  }
  if(!d.dirty)return;
  d.dirty=false;
  const c=d.ctx,{width:w,height:h}=c.canvas;
  d.paintedImage=d.img?.naturalWidth?d.img:null;
  const locked=index===1&&preview?.locked;
  c.fillStyle=index?'#05171a':'#141d23';c.fillRect(0,0,w,h);
  if(d.paintedImage){
    const image=d.paintedImage,scale=Math.max(w/image.naturalWidth,h/image.naturalHeight);
    const iw=image.naturalWidth*scale,ih=image.naturalHeight*scale;
    c.globalAlpha=index?(locked?.35:.64):1;
    c.drawImage(image,(w-iw)*.5,(h-ih)*.35,iw,ih);c.globalAlpha=1;
    c.fillStyle='#11181cc7';c.fillRect(0,h-86,w,86);
  }
  if(index===0){
    c.fillStyle='#1b2b32';c.fillRect(0,0,w,42);
    c.font='700 24px Consolas';c.textAlign='center';
    for(const [i,band] of ['D','C','B','A','S','EX'].entries()){
      c.fillStyle=preview?.kicker?.startsWith(band)?'#ffbe81':'#97b3b6';
      c.fillText(band,w*(i+.5)/6,29);
    }
    c.textAlign='left';
  }else if(preview?.kicker){
    const mission=activeHangar.missionData?.(Number(preview.kicker.slice(-2))),limit=mission?.limits;
    if(limit?.x&&limit?.z&&!locked){
      const tx=x=>w*(.12+.76*(x+limit.x)/(2*limit.x)),tz=z=>h*(.10+.59*(z+limit.z)/(2*limit.z));
      c.strokeStyle='#a3e4ccba';c.lineWidth=2;
      c.strokeRect(tx(-limit.x),tz(-limit.z),w*.76,h*.59);
      for(const block of mission.blocks??[]){
        if(![block.x,block.z,block.w,block.d].every(Number.isFinite))continue;
        c.strokeRect(tx(block.x-block.w/2),tz(block.z-block.d/2),Math.max(2,w*.76*block.w/(2*limit.x)),Math.max(2,h*.59*block.d/(2*limit.z)));
      }
      const next=mission.waves?.find(wave=>wave.site)?.site??mission.start;
      const {target}=state.markers.material.uniforms;
      if(next)target.value.set(T.MathUtils.clamp(tx(next.x)/w,.12,.86),T.MathUtils.clamp(1-tz(next.z)/h,.27,.89));
    }
    if(locked){
      c.strokeStyle='#61918c';c.lineWidth=2;
      for(let i=0;i<4;i++){
        c.beginPath();c.ellipse(w*.51,h*.39,72+i*29,24+i*19,-.22,0,2*Math.PI);c.stroke();
      }
      c.fillStyle='#476862';c.fillRect(w*.5-23,h*.39-19,46,42);
      c.strokeStyle='#a1ccc3';c.lineWidth=5;c.strokeRect(w*.5-23,h*.39-19,46,42);
      c.beginPath();c.arc(w*.5,h*.39-19,13,Math.PI,0);c.stroke();
      c.fillStyle='#c6e4d6';c.fillRect(w*.5-3,h*.39-4,6,13);
    }
  }
  c.fillStyle=index?'#75dccc':'#f5a35b';c.fillRect(0,h-5,w,5);c.fillRect(0,0,6,h);
  c.font='bold 25px "Malgun Gothic"';
  const reward=preview?.reward??'',rewardWidth=Math.min(w*.48,c.measureText(reward).width);
  c.fillText(preview?.kicker??(index?'작전 테이블':'ALL-BENCH'),18,h-52,w-49-rewardWidth);
  c.fillStyle='#fff4e8';c.fillText(preview?.title??(index?'의뢰 선택 대기':'다음 상대 대기'),18,h-18,w-36);
  if(reward){c.textAlign='right';c.fillText(reward,w-18,h-52,rewardWidth);c.textAlign='left';}
  d.texture.needsUpdate=true;
}

async function prepareWalkDisplays(state){
  const previews=[activeHangar.nextOpponent(),activeHangar.walkMission()];
  previews.forEach((preview,index)=>display(state,index,preview));
  await Promise.all(state.displays.map(async (paper,index)=>{
    const image=paper.img;
    if(!image)return;
    await image.decode().catch(()=>{});
    if(paper.img===image&&image.naturalWidth&&paper.paintedImage!==image){
      paper.dirty=true;
      display(state,index,previews[index]);
    }
  }));
}

const slotPoint={ra:[1.16,1.67,-.44],la:[-1.16,1.67,-.44],rs:[.88,3.52,-.10],ls:[-.88,3.52,-.10],
  head:[0,3.65,0],core:[0,2.69,-.52],legs:[0,1,-.08],booster:[0,2.58,.99],generator:[0,2.06,.74],
  fcs:[0,3.04,-.64],arms:[1.15,2.61,-.08],os:[-.45,2.51,-.56]};
function flatStageRect(canvas,aspect){
  const stage=canvas.closest('#home')?.querySelector('.h1-console .h3-center');
  const rect=stage?.getBoundingClientRect(),view=canvas.getBoundingClientRect();
  if(!rect?.width||!view.width||!view.height)return {x:.5,y:.5,width:aspect*.38,height:1};
  const bottom=stage.querySelector('.h1-totals')?.getBoundingClientRect().top??rect.bottom;
  return {x:(rect.x-view.x+rect.width/2)/view.width,y:((rect.y+bottom)/2-view.y)/view.height,
    width:rect.width/view.width*aspect,height:(bottom-rect.y)/view.height};
}

function fitSlot(hull,parts,slot,orbit,stage,near,elevation){
  const outfitPart=parts?.[hardpoints.indexOf(slot)];
  let subject=outfitPart?.userData.bounds??hull.slotBounds?.get(slot);
  if(!subject)subject=new T.Box3().setFromCenterAndSize(new T.Vector3(...slotPoint[slot]),new T.Vector3(.65,.65,.5));
  // Keep the armor around recessed modules in frame with the outlined block.
  if(internalSlots.has(slot))subject=subject.clone().expandByVector(new T.Vector3(.55,.48,.10));
  const root=hull.root;
  root.updateWorldMatrix(true,true);
  const object=outfitPart??root;
  const center=subject.getCenter(new T.Vector3()).applyMatrix4(object.matrixWorld);
  const [azimuth,pitch,fov]=slotShots[slot],yaw=T.MathUtils.degToRad(azimuth)+(orbit?.yaw??0);
  const tilt=elevation??T.MathUtils.degToRad(pitch);
  const back=new T.Vector3(Math.sin(yaw)*Math.cos(tilt),Math.sin(tilt),Math.cos(yaw)*Math.cos(tilt));
  const right=new T.Vector3(Math.cos(yaw),0,-Math.sin(yaw)),up=new T.Vector3().crossVectors(back,right);
  const tangent=2*Math.tan(T.MathUtils.degToRad(fov/2));
  const coordinates=(box,matrix)=>corners(box).map(point=>{
    point.applyMatrix4(matrix).sub(center);
    return [point.dot(right)/(tangent*stage.width),point.dot(up)/(tangent*stage.height),point.dot(back)];
  });
  const focus=coordinates(subject,object.matrixWorld);
  const pieces=(hull.armorBounds??[]).map(box=>coordinates(box,root.matrixWorld));
  for(const part of parts??[])if(part)pieces.push(coordinates(part.userData.bounds,part.matrixWorld));
  const rectangle=(points,distance)=>{
    let left=Infinity,right=-Infinity,bottom=Infinity,top=-Infinity;
    for(const [x,y,z] of points){
      const scale=1/(distance-z);
      left=Math.min(left,x*scale);right=Math.max(right,x*scale);
      bottom=Math.min(bottom,y*scale);top=Math.max(top,y*scale);
    }
    return {width:right-left,height:top-bottom,extent:Math.max(Math.abs(left),Math.abs(right),Math.abs(bottom),Math.abs(top)),
      area:Math.max(0,Math.min(.5,right)-Math.max(-.5,left))*Math.max(0,Math.min(.5,top)-Math.max(-.5,bottom))};
  };
  let low=Math.max(...[focus,...pieces].map(points=>Math.max(...points.map(p=>p[2]))))+near+.15;
  // Full frame until the pilot zooms in. Find a frustum that contains every mounted
  // part, including asymmetrical fittings. Work in camera axes so turning stays stable.
  if(!orbit?.zoom&&pieces.length){
    const extent=(index,radius)=>{
      let min=Infinity,max=-Infinity;
      for(const part of pieces)for(const point of part){
        min=Math.min(min,point[index]-radius*point[2]);
        max=Math.max(max,point[index]+radius*point[2]);
      }
      return {center:(min+max)*.5,distance:(max-min)/(2*radius)};
    };
    const x=extent(0,.452),y=extent(1,.454);
    const distance=Math.max(low,x.distance,y.distance);
    center.addScaledVector(right,x.center*tangent*stage.width).addScaledVector(up,y.center*tangent*stage.height);
    const eye=center.clone().addScaledVector(back,distance);
    return [eye.toArray(),center.toArray(),fov];
  }
  let high=low+28;
  for(let i=0;i<18;i++){
    const distance=(low+high)/2,r=rectangle(focus,distance);
    if(r.width>(orbit?.zoom?.50:.44)||r.height>.69||r.extent>.46||pieces.some(points=>rectangle(points,distance).area>.57))low=distance;
    else high=distance;
  }
  const position=center.clone().addScaledVector(back,high);
  if(position.y<.62&&elevation===undefined){
    const floorAngle=Math.asin(T.MathUtils.clamp((.76-center.y)/(high*1.1),-.3,.3));
    return fitSlot(hull,parts,slot,orbit,stage,near,floorAngle);
  }
  position.y=Math.max(.62,position.y);
  return [position.toArray(),center.toArray(),fov];
}

function fitOS(hull,orbit,stage){
  const root=hull.root,bounds=new T.Box3(),point=new T.Vector3(),meshes=[];
  root.updateWorldMatrix(true,true);
  root.traverseVisible(mesh=>{
    if(!mesh.isMesh||mesh.name.includes('outline'))return;
    const positions=mesh.geometry.attributes.position;
    if(!positions)return;
    meshes.push(mesh);
    for(let i=0;i<positions.count;i++)bounds.expandByPoint(point.fromBufferAttribute(positions,i).applyMatrix4(mesh.matrixWorld));
  });
  if(bounds.isEmpty())return shots.management;
  const center=bounds.getCenter(new T.Vector3()),yaw=orbit?.yaw??0;
  const back=new T.Vector3(Math.sin(yaw),.06,Math.cos(yaw)).normalize();
  const right=new T.Vector3(Math.cos(yaw),0,-Math.sin(yaw)),up=new T.Vector3().crossVectors(back,right);
  const distance=4.2;
  let tangent=0;
  for(const mesh of meshes){
    const positions=mesh.geometry.attributes.position;
    for(let i=0;i<positions.count;i++){
      point.fromBufferAttribute(positions,i).applyMatrix4(mesh.matrixWorld).sub(center);
      const span=Math.max(Math.abs(point.dot(right))/(stage.width*.78),Math.abs(point.dot(up))/(stage.height*.90));
      tangent=Math.max(tangent,span/Math.max(.25,distance-point.dot(back)));
    }
  }
  return [center.clone().addScaledVector(back,distance).toArray(),center.toArray(),T.MathUtils.radToDeg(2*Math.atan(tangent))];
}

function shopProduct(state,slot,id){
  const part=catalog[id],fitting=state.fittings?.weapons.get(slot+'/'+id);
  const model=state.previews.get(id)??state.previews.get(part?.model);
  const useShell=state.displayKit&&['head','core','legs','arms','booster'].includes(slot)&&!['tk-07','lg-06'].includes(id);
  const key=useShell?['plate',state.frameLevel,slot,id].join('/'):fitting?slot+'/'+id:model?model:slot+'/'+(!part?'base':Array.from(id).reduce((sum,c)=>sum+c.charCodeAt(0),0)%3);
  if(state.products.has(key))return state.products.get(key);
  let content;
  if(useShell){
    content=state.displayKit.sample(slot,id,state.frameLevel);
  }else if(fitting||model){
    content=(fitting??model.pivot).clone();
    content.position.set(0,0,0);content.rotation.set(0,0,0);content.scale.setScalar(1);
  }else{
    content=new T.Group();
    const source=moduleShape(slot,part?.id),pieces=[];
    source.updateMatrixWorld(true);
    source.traverse(mesh=>{
      if(!mesh.isMesh)return;
      const color=new Float32Array(mesh.geometry.attributes.position.count*3);
      for(let i=0;i<color.length;i+=3)mesh.material.color.toArray(color,i);
      mesh.geometry.setAttribute('color',new T.BufferAttribute(color,3));pieces.push({mesh});
    });
    const geometry=packField(pieces,{position:3,normal:3,color:3});
    state.productGeometries.add(geometry);
    content.add(new T.Mesh(geometry,state.productMaterial));
    for(const {mesh} of pieces){mesh.geometry.dispose();mesh.material.dispose();}
  }
  const bounds=meshBounds(content);
  if(!fitting&&!useShell){
    const outline=outlineMeshes(content,state.hoverMaterial);
    outline.visible=false;content.add(outline);
    state.productGeometries.add(outline.geometry);
  }
  const pivot=new T.Group(),size=bounds.getSize(new T.Vector3()),radius=size.length()/2||1;
  content.position.copy(bounds.getCenter(new T.Vector3())).negate();
  pivot.add(content);
  const product={pivot,radius,halfHeight:size.y/2};state.products.set(key,product);return product;
}

function paintShop(state,card,stamp,reduced,anchor){
  const active=card.console?.station==='shop'&&card.screen==='shop'&&anchor&&!activeHangar.launch.active;
  const equipped=card.equipment,slot=active?equipped.slot:'ra',profile=activeHangar.profile();
  const current=equipped?.showCurrent;
  const id=current?profile.assembly[slot]:equipped?.detail?.id;
  const show=!!(active&&state.products&&equipped.detail);
  state.featured.visible=state.pedestal.visible=show;
  if(!state.products)return;
  const news=activeHangar.stationGoods??[],key=news.join('/');
  if(state.stockKey!==key){
    state.stockKey=key;
    state.rack.clear();
    for(const [i,id] of news.entries()){
      const slot=catalog[id].allowed[0];
      const {pivot,radius,halfHeight}=shopProduct(state,slot,id),prop=pivot.clone();
      const shelf=1.61;
      prop.position.set(-8.84+i*.37,shelf+.0325+halfHeight*.15/radius,-4.84);
      prop.rotation.y=-.42-i*.44;prop.scale.setScalar(.15/radius);state.rack.add(prop);
    }
    const {ctx,texture}=state.tagPaper;
    ctx.fillStyle='#15252b';ctx.fillRect(0,0,480,48);ctx.font='700 29px Consolas';
    for(const [i] of news.entries()){
      ctx.fillStyle='#b47f4f';ctx.fillRect(18+i*149,4,113,39);
      ctx.fillStyle='#141e25';ctx.fillText('NEW',46+i*149,34);
    }
    texture.needsUpdate=true;
    state.tags.visible=news.length>0;
  }
  const aimed=state.focusStation==='shop';
  for(const [i,prop] of state.rack.children.entries())prop.rotation.y=aimed?.03:reduced?-.42:stamp*.00043+i*1.1;
  if(!show)return;
  if(state.featureSlot!==slot||state.featureId!==id){
    state.featureSlot=slot;state.featureId=id;
    const {pivot,radius,halfHeight}=shopProduct(state,slot,id),prop=pivot.clone();
    prop.scale.setScalar(.39/radius);state.featured.clear();state.featured.add(prop);
    state.featureHeight=halfHeight*.39/radius;
    state.featureAt=stamp;
  }
  const outline=state.featured.getObjectByName('raven-selected-outline');
  if(outline)outline.visible=!current;
  const {x,z,heading,y}=anchor,reach=1.80;
  state.pedestal.position.set(x+reach*Math.sin(heading),y-1.55,z-reach*Math.cos(heading));
  state.pedestal.rotation.y=-heading;state.pedestal.scale.set(.64,1.16,.64);
  state.featured.position.copy(state.pedestal.position);state.featured.position.y+=.90*1.16+state.featureHeight;
  state.featured.rotation.y=-heading+.75+(reduced?0:(stamp-state.featureAt)*.00023);
}

function showPlaceholderChip(state,card,anchor){
  const show=anchor&&card.equipment?.detail?.placeholder&&!card.equipment.detail.fieldCasing&&!card.equipment.showCurrent;
  if(!show){
    if(state.placeholderChip)state.placeholderChip.visible=false;
    return;
  }
  if(!state.placeholderChip){
    const {ctx,texture}=paper(256,64);
    ctx.fillStyle='#101d25';ctx.fillRect(0,0,256,64);
    ctx.strokeStyle='#637a81';ctx.strokeRect(1,1,254,62);
    ctx.font='700 40px "Malgun Gothic",sans-serif';
    ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.fillStyle='#d1dcdf';ctx.fillText('임시 외형',128,31);
    state.placeholderChip=imagePlane(state.stage,.26,.065,0,0,0);
    state.placeholderChip.name='raven-placeholder-exterior';
    state.placeholderChip.material.map=texture;
    state.textures.add(texture);state.materials.add(state.placeholderChip.material);
  }
  const {x,y,z,heading}=anchor,distance=1.62,lateral=-.31;
  const mesh=state.placeholderChip;
  mesh.position.set(x+distance*Math.sin(heading)+lateral*Math.cos(heading),y-.52,
    z-distance*Math.cos(heading)+lateral*Math.sin(heading));
  mesh.lookAt(x,y,z);
  mesh.visible=true;
}

function arenaThumbnail(root){
  const {ctx:c}=paper(256,192);
  const bounds=meshBounds(root),scale=Math.min(216/(bounds.max.x-bounds.min.x),173/(bounds.max.y-bounds.min.y));
  const middle=bounds.getCenter(new T.Vector3()),v=new T.Vector3();
  root.updateWorldMatrix(true,true);
  const worldToRig=root.matrixWorld.clone().invert(),matrix=new T.Matrix4();
  root.traverse(o=>{
    if(!o.isMesh||o.userData.batchedEquipment)return;
    const {position}=o.geometry.attributes,index=o.geometry.index;
    matrix.multiplyMatrices(worldToRig,o.matrixWorld);
    c.beginPath();
    const count=index?.count??position.count;
    const step=o.userData.flightPlate?3*Math.max(1,Math.ceil(count/8400)):3;
    for(let i=0;i<count;i+=step){
      for(let k=0;k<3;k++){
        v.fromBufferAttribute(position,index?index.getX(i+k):i+k).applyMatrix4(matrix);
        const x=128-(v.x-middle.x)*scale,y=96-(v.y-middle.y)*scale;
        if(k)c.lineTo(x,y);else c.moveTo(x,y);
      }
      c.closePath();
    }
    c.fillStyle='#3b7075';c.fill();
    c.strokeStyle='#82b6b755';c.lineWidth=.65;c.stroke();
  });
  c.globalCompositeOperation='source-atop';c.fillStyle='#122b3588';
  for(let y=0;y<192;y+=6)c.fillRect(0,y,256,1);
  return c.canvas;
}

function paintArena(bay,state,card,anchor){
  const hull=bay.hulls[0].root,opponent=state.opponent,duel=state.duel;
  const active=!!opponent&&card.console?.area==='arena'&&!activeHangar.launch.active;
  duel.visible=active;state.cradle.visible=state.ring.visible&&!active;
  const serviceCradle=bay.scene.getObjectByName('raven-service-cradle');
  if(serviceCradle)serviceCradle.visible=!active;
  hull.scale.setScalar(1);
  if(opponent)opponent.visible=active;
  if(!active)return;
  const canvas=anchor?null:document.querySelector('[data-rival-thumbnail]');
  if(canvas&&canvas.thumbnail!==state.rivalThumbnail){
    const c=canvas.getContext('2d');c.clearRect(0,0,canvas.width,canvas.height);
    if(state.rivalThumbnail)c.drawImage(state.rivalThumbnail,0,0);
    canvas.thumbnail=state.rivalThumbnail;
  }
  state.ring.visible=false;
  const near=card.console.station==='arena',heading=anchor?.heading??(near?-ravenStations.find(s=>s.id==='arena').yaw:0);
  const scale=anchor?(state.frame ? .34 : .30):arenaScale;
  const offset=anchor?2.18:2.46;
  state.duelSupports.visible=near&&!!anchor;
  duel.rotation.y=-heading;duel.scale.setScalar(scale);
  if(anchor)duel.position.set(anchor.x+5.70*Math.sin(heading),near?.67:.27,anchor.z-5.70*Math.cos(heading));
  else duel.position.set(0,0,-6.55);
  duel.updateMatrixWorld(true);
  hull.position.copy(duel.localToWorld(tmp.set(offset,.25,0)));hull.scale.setScalar(scale);
  hull.rotation.y=Math.PI-.13-heading;
  opponent.position.copy(duel.localToWorld(tmp.set(-offset,.25,0)));
  opponent.rotation.y=Math.PI+.24-heading+(state.frame?.reduced?0:((state.t??0)-(state.opponentAt??0))*.10472);
  opponent.scale.setScalar(scale*state.opponentScale*(state.frame?1.08:1));
}

function arenaShot(state,hull,outfit,frame){
  if(!state.opponent?.visible)return shots.arena;
  const key=state.opponentModel+'/'+frame.width+'/'+frame.height;
  if(state.arenaFit?.key===key&&state.arenaFit.outfit===outfit)return state.arenaFit.shot;
  const target=new T.Vector3(0,1.91*arenaScale,-6.55),fov=50;
  const bounds=new T.Box3().setFromObject(hull.root).expandByObject(state.opponent).expandByObject(state.duel.children[0]);
  const tangent=Math.tan(T.MathUtils.degToRad(fov/2));
  const distance=Math.max(...corners(bounds).map(p=>{
    p.sub(target);
    const lateral=Math.abs(p.x)/(tangent*frame.width*.93);
    const vertical=Math.abs(p.y)/(tangent*frame.height*.87);
    return p.z+Math.max(lateral,vertical);
  }));
  const shot=[[target.x,target.y+.02,target.z+distance],target.toArray(),fov];
  state.arenaFit={key,outfit,shot};return shot;
}

function placePads(bay,hull){
  if(!hull?.root)return;
  const {rotation,scale,position}=hull.root,u=bay.room.uniforms;
  const s=1/Math.max(.01,scale.x);
  u.cradlePose.value.set(Math.cos(rotation.y)*s,Math.sin(rotation.y)*s,position.x,position.z);
  const pads=hull.airframe?.members.get('legs')?.geometry.userData.pads;
  if(pads?.[0])u.frontPad.value.copy(pads[0]);
  else if(hull.airframe?.legKind==='tracks')u.frontPad.value.set(.832,0,.35,1.22);
  else u.frontPad.value.set(.627,-.11,.26,.42);
  if(pads?.[1])u.rearPad.value.copy(pads[1]);
  else u.rearPad.value.set(0,0,-1,0);
}
function advanceStage(bay,state,stamp,reduced,card){
  const t=reduced?3:stamp/1000;
  const launch=activeHangar.launch.active;
  bay.room.uniforms.contactAlpha.value=launch?1-launch.pose.release:1;
  placePads(bay,bay.hulls[0]);
  const spatial=card.workshop&&!card.workshop.overlay;
  state.beam.visible=!card.workshop&&!launch;
  const roaming=spatial||activeHangar.mode==='roam';
  state.signMounts.visible=roaming&&!launch&&card.screen==='dock';
  const aimed=bay.workshop?.focusStation??activeHangar.roam?.aimedStation;
  state.focusStation=aimed;
  const preview=card.console?.area==='operations'?card.console.preview:activeHangar.walkMission();
  const mission=card.console?.area==='operations';
  state.arena.visible=roaming&&!launch&&card.workshop?.station!=='arena'&&activeHangar.station!=='arena';
  if(state.arena.visible)display(state,0,card.console?.area==='arena'?card.console.preview:activeHangar.nextOpponent());
  if(state.arena.visible)state.arenaFace.rotation.y=T.MathUtils.lerp(state.arenaFace.rotation.y,
    aimed==='arena'?Math.atan2(bay.floor.x-8.62,bay.floor.z+5.17):0,.10);
  state.ring.visible=!card.direct&&!launch?.pose.release;
  bay.room.uniforms.deckClock.value=t;
  bay.armor.uniforms.yaw.value=reduced?0:.19*Math.sin(t*.46)+.04*Math.sin(t*.83);
  state.lamps.visible=reduced||Math.sin(t*8.8)+Math.cos(t*1.73)>-1.3;
  const swap=activeHangar.swap;
  const damage=roaming&&!launch?Math.max(0,(activeHangar.life.last?.damage??0)*(1-(stamp-(activeHangar.life.returnedAt??stamp))/90000)):0;
  const servicing=swap&&stamp<swap.holdUntil&&state.hull&&!reduced;
  const work=servicing?Math.sin(Math.PI*Math.min(1,Math.max(0,(stamp-swap.holdUntil+700)/700))):0;
  const target=servicing?state.hull.root.localToWorld(state.workPoint.fromArray(slotPoint[swap.slot])):state.workPoint;
  state.crane.position.set(T.MathUtils.lerp(1.72*Math.sin(t*.25),target.x,work),swap?.purchase?-.68*work:0,0);
  state.delivered.visible=!!(work&&swap.purchase&&state.products&&catalog[swap.id]);
  if(state.delivered.visible){
    if(state.delivered.userData.id!==swap.id){
      const {pivot,radius}=shopProduct(state,swap.slot,swap.id),part=pivot.clone();
      part.scale.setScalar(.34/radius);
      state.delivered.clear();state.delivered.add(part);state.delivered.userData.id=swap.id;
    }
    state.delivered.position.set(state.crane.position.x,T.MathUtils.lerp(3.98,target.y,work),T.MathUtils.lerp(-7.3,target.z,work));
    state.delivered.rotation.y=t*.7;
  }
  state.crew.visible=state.cargo.visible=roaming&&!launch;
  const cargoPhase=t%22/22;
  state.cargo.position.set(T.MathUtils.lerp(-7.6,7.6,1-Math.abs(2*cargoPhase-1)),0,-11.05);
  state.cargo.rotation.y=cargoPhase<.5?Math.PI/2:-Math.PI/2;
  state.danger.visible=!launch&&!!activeHangar.stationSignals?.boarding&&(reduced||Math.sin(t*8)>-.70);
  state.damagedPlate.visible=damage>.24;
  if(state.damagedPlate.visible){
    state.damagedPlate.position.set(-1.08,3.11,-6.19);
    state.damagedPlate.rotation.set(T.MathUtils.degToRad(-35),.18,T.MathUtils.degToRad(17));
  }
  state.ring.rotation.z=0;
  state.t=t;
  for(const [i,drone] of state.drones.entries()){
    const orbit=t*.57+i*Math.PI;
    if(roaming)drone.position.set(Math.cos(orbit)*(1.86+i*.24),2.66+i*.43+.23*Math.sin(orbit*1.6),-6.55+Math.sin(orbit)*1.39);
    else drone.position.set((i?1:-1)*(2.02+.145*Math.cos(orbit)),1.78+.54*Math.sin(orbit*1.6),-6.74+.31*Math.sin(orbit));
    if(work)drone.position.lerp(tmp.copy(target).addScalar(i?.50:-.50),work);
    else if(damage>.24){
      const age=(stamp-(activeHangar.life.returnedAt??stamp))/1000;
      const arrive=reduced?1:T.MathUtils.smoothstep(age,.14+i*.28,1.2+i*.38),side=i?1:-1;
      drone.position.lerp(tmp.set(side*(1.46+.08*Math.sin(t*1.4)),3.68+.07*Math.sin(t*1.9+i),-5.61+.08*Math.cos(t+i)),arrive);
    }
    drone.rotation.y=-orbit+.4;
    drone.visible=!launch;
    drone.children[0].visible=!spatial;
    if(damage>.24){
      drone.rotation.y=.35*(i?1:-1);
      drone.children[0].visible=!spatial&&(reduced||Math.sin(t*12+i)>.05);
    }
  }
  state.sparks.clock.value=state.steam.clock.value=t;
  state.sparks.damage.value=state.steam.damage.value=damage;
  state.sparks.pulse.value=launch?0:reduced&&damage<.24?0:.37+damage*.91;
  state.steam.pulse.value=.57+damage;
  for(const [i,s] of (state.shoulders??[]).entries()){
    const a=(damage>.24?T.MathUtils.degToRad(-35):0)+(reduced?0:.045*Math.sin(t*.76+i*2)*Math.pow(Math.max(0,Math.sin(t*.41+i)),4));
    spin.setFromAxisAngle(axis,a);
    const pivot=tmp.set(s.slot===2?.82:-.82,3.55,0);
    s.object.position.copy(s.at).sub(pivot).applyQuaternion(spin).add(pivot);
    s.object.quaternion.copy(s.base).premultiply(spin);
  }
  const glow=swap&&stamp<swap.until?Math.min(1,(swap.until-stamp)/280):0;
  bay.armor.uniforms.swapPulse.value=glow;
  state.swap.visible=!!glow&&!bay.workshop;
  if(glow&&state.hull){
    const pivot=bay.armor.uniforms.swapPoint.value.fromArray(slotPoint[swap.slot]);
    state.hull.root.updateMatrixWorld(true);
    state.hull.root.localToWorld(tmp.copy(pivot));
    state.swap.box.min.copy(tmp).addScalar(-.32);
    state.swap.box.max.copy(tmp).addScalar(.32);
    state.swap.material.opacity=glow*.72;
  }
  const device=card.equipment?.slot,showDevice=!launch&&state.hull&&['booster','fcs','generator'].includes(device);
  state.test.visible=!!showDevice;
  if(showDevice){
    const root=state.hull.root,point=device==='fcs'?slotPoint.head:slotPoint[device];
    state.test.position.copy(root.localToWorld(tmp.fromArray(point)));
    if(device==='fcs')state.test.position.z+=.47;
    state.test.rotation.set(device==='generator'?Math.PI/2:0,root.rotation.y,0);
    const pulse=reduced?1:.65+.35*Math.sin(t*7);
    state.test.scale.set(device==='generator'?2*pulse:1,device==='generator'?2*pulse:1,device==='fcs'?1.6:device==='booster'?1.1+1.8*pulse:pulse);
    if(device==='booster'){state.test.translateZ(-.43);state.test.rotation.x=-.19;}
    state.test.material.color.setHex(device==='booster'?0xffbc6c:device==='generator'?0xa3cbff:0x8df8dc);
  }
  const deskShot=mission&&!state.frame;
  state.commandTable.position.set(deskShot?-3.65:0,mission?-.35:0,deskShot?-0.44:0);
  state.map.visible=!launch&&(mission||roaming);
  state.markers.visible=state.map.visible;
  state.beacon.visible=state.map.visible&&!preview?.locked;
  if(state.map.visible){
    state.map.position.set(deskShot?0:3.65,deskShot?.73:1.04,deskShot?-2.32:-1.96);
    state.map.rotation.set(T.MathUtils.degToRad(-65),deskShot?0:-.46,0,'YXZ');
    state.map.scale.setScalar(deskShot?.95:1);
    state.map.material.opacity=aimed==='operations'?.92:.80;
    state.map.material.color.setHex(deskShot?0x8daacb:0x89f5d6);
    state.markers.position.copy(state.map.position);state.markers.position.y+=.010;
    state.markers.rotation.copy(state.map.rotation);
    state.markers.scale.copy(state.map.scale);
    state.markers.material.uniforms.aim.value=aimed==='operations'?1:0;
    display(state,1,preview);
    const uv=state.markers.material.uniforms.target.value;
    state.map.updateWorldMatrix(true,false);
    state.beacon.position.copy(state.map.localToWorld(tmp.set((uv.x-.5)*1.85,(uv.y-.5)*1.03,0)));
    state.beacon.position.y+=.32;
    state.beacon.rotation.y=state.map.rotation.y;
  }
  {
    const visual=!launch&&card.console?.area==='arena'&&card.console.preview;
    const opponent=visual?.model;
    const model=visual?.locked?'silhouette':opponent&&(({'observatory-duo':'rival-midjourney','highway-squad':'rival-grok',sonnet:'vivace'})[opponent]??'rival-'+opponent);
    if(model!==state.opponentModel||state.rivalRig&&state.rivalQuality!==state.frameLevel){
      state.rivalRig?.airframe?.dispose();state.rivalRig=null;
      state.opponent?.traverse(o=>{if(!o.userData.flightPlate)o.geometry?.dispose();});state.opponent?.removeFromParent();
      state.opponent=null;state.opponentModel=model;state.opponentAt=t;
      if(model==='silhouette'){
        const root=state.opponent=batch(state.stage,bay.room,'raven-arena-opponent',b=>{
          const teal=0x1c5356;
          box(b,0,2.40,0,1.5,.74,.73,teal);
          box(b,0,3.02,-.08,.62,.43,.58,teal);
          box(b,0,3.04,.23,.40,.065,.026,0x569992);
          for(const side of [-1,1]){
            box(b,side*.92,2.61,-.08,.74,.67,.75,teal);
            box(b,side*1.05,1.86,.07,.42,.79,.48,teal);
            box(b,side*.48,.96,0,.46,1.30,.54,teal);
            box(b,side*.53,.25,.18,.56,.30,.83,teal);
          }
        });
        state.opponentScale=1;root.visible=false;
      }else if(model==='vivace'||hullDesigns[model]){
        if(isPilot(model)&&!canFitPilot(model)&&state.waitingModel!==model){
          state.waitingModel=model;
          preparePilots({enemies:[{model}]},state.frameLevel==='hangar').then(()=>{
            if(state.opponentModel===model)state.opponentModel=null;
            if(state.waitingModel===model)state.waitingModel=null;
          }).catch(()=>{if(state.waitingModel===model)state.waitingModel=null;});
        }
        const rig=makePilot(model,state.frameLevel)??makeRig(model),root=state.opponent=rig.root;
        if(rig.pilot){
          state.rivalRig=rig;state.rivalQuality=state.frameLevel;
          rig.unitScale=1;
          pose(rig,{x:0,y:0,z:0,yaw:0,spec:{model},vx:0,vy:0,vz:0,grounded:true},0,1/60);
        }
        root.name='raven-arena-opponent';
        const height=new T.Box3().setFromObject(root).getSize(tmp).y;
        state.opponentScale=3.45/height;state.stage.add(root);
      }
      state.rivalThumbnail=state.opponent?arenaThumbnail(state.opponent):null;
    }
    if(visual)visual.thumbnail=state.rivalThumbnail;
  }
}

function stageFor(bay){
  if(!live.has(bay))live.set(bay,buildStage(bay));
  return live.get(bay);
}
// Keep the transmission below the machine. One atlas update per caption or load step.
function paintOrbitSlate(state,launch,camera,xr){
  let slate=state.orbitSlate;
  if(!slate){
    const canvas=document.createElement('canvas');canvas.width=1536;canvas.height=288;
    const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.generateMipmaps=false;map.minFilter=T.LinearFilter;
    slate=state.orbitSlate=new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({
      map,transparent:true,toneMapped:false,depthTest:false,depthWrite:false}));
    slate.frustumCulled=false;slate.renderOrder=923;slate.name='launch-transmission';
    state.stage.add(slate);
  }
  slate.visible=true;
  if(xr){
    slate.position.set(0,1.05,-4.65);slate.quaternion.identity();slate.scale.set(5.82,1.091,1);
  }else{
    const width=Math.min(3.32,1.98*camera.aspect);
    slate.scale.set(width,width*.1875,1);slate.quaternion.copy(camera.quaternion);
    slate.position.set(0,-.825,-2.08).applyQuaternion(camera.quaternion).add(camera.position);
  }
  const b=launch.briefing,f=launch.preparation,progress=f?.percent??0;
  if(slate.userData.for===launch&&slate.userData.percent===progress)return;
  slate.userData.for=launch;slate.userData.percent=progress;
  const map=slate.material.map,c=map.image.getContext('2d');
  c.clearRect(0,0,1536,288);
  const shade=c.createLinearGradient(0,0,1536,0);
  shade.addColorStop(0,'#06111c00');shade.addColorStop(.085,'#07131de8');
  shade.addColorStop(.84,'#08141ddd');shade.addColorStop(1,'#06111c00');c.fillStyle=shade;
  c.fillRect(0,30,1536,223);c.textAlign='left';c.textBaseline='middle';
  const text=(s,x,y,sz,col,width)=>{c.font='650 '+sz+'px "Malgun Gothic",sans-serif';c.fillStyle=col;c.fillText(s,x,y,width);};
  text(b.caption.speaker,136,75,39,'#ffbd72',200);
  text(b.title,368,75,38,'#d0eeed',805);
  text('준비 '+progress+' %',1190,75,34,'#aee5ed',208);
  c.fillStyle='#7c97a052';c.fillRect(136,106,1260,3);c.fillStyle='#b2f1e8';c.fillRect(136,106,12.6*progress,3);
  text(b.caption.text,136,154,48,'#fffaf1',1260);
  text(b.objective,136,218,33,'#bed2de',1260);
  map.needsUpdate=true;
}
function launchCamera(bay,state,launch,outfit,xr){
  if(state.orbitSlate)state.orbitSlate.visible=false;
  if(!launch?.pose.seated){
    if(state.seat)paintLaunchCockpit(state.seat,null);
    return;
  }
  if(launch.pose.orbit!=null){
    if(state.seat)paintLaunchCockpit(state.seat,null);
    const root=bay.hulls[0].root,angle=launch.pose.turn*2*Math.PI;
    root.visible=true;root.scale.setScalar(1);root.position.set(0,.24,-6.55);
    // Camera and table move in opposition. Keep the lens inside the open
    // maintenance aisle for the full revolution around the assembled hull.
    const sweep=xr?0:Math.sin(angle)*.36;
    root.rotation.y=Math.PI-angle+sweep;
    const cam=bay.camera;
    if(xr){
      if(state.launch!==launch){state.launch=launch;state.seatOrigin=bay.physical.clone();}
      // The platform rotates under a fixed headset origin. Leave tracked yaw, roll and translation alone.
      bay.tracking.rotation.set(0,0,0);
      bay.tracking.position.set(0,2.76,.10).sub(state.seatOrigin);
      bay.tracking.updateMatrixWorld(true);
    }else{
      cam.clearViewOffset();cam.fov=58;cam.updateProjectionMatrix();
      cam.position.set(6.4*Math.sin(sweep),2.27+1.35*Math.sin(.5*angle)**2,-6.55+6.4*Math.cos(sweep));
      cam.lookAt(0,1.77,-6.55);cam.updateWorldMatrix(true,false);
    }
    paintOrbitSlate(state,launch,cam,xr);
    return;
  }
  state.seat??=makeLaunchCockpit(state.stage,outfit);
  paintLaunchCockpit(state.seat,launch,activeHangar.launch.elapsed());
  const anchor=state.seat.cabin.position;
  if(xr){
    if(state.launch!==launch){state.launch=launch;state.seatOrigin=bay.physical.clone();}
    bay.tracking.rotation.set(0,0,0);
    bay.tracking.position.copy(anchor).sub(state.seatOrigin);
    bay.tracking.updateMatrixWorld(true);
  }else{
    bay.camera.position.copy(anchor);bay.camera.rotation.set(launch.briefing?.orbit?-.202:-.105,0,0);
    bay.camera.fov=launch.briefing?.orbit?70:65;bay.camera.updateProjectionMatrix();bay.camera.updateWorldMatrix(true,false);
  }
}
function drawFlat(bay,renderer,outfit,aspect,reduced,stamp,card){
  deckBay=bay;deckRenderer=renderer;
  const hangar=activeHangar,roam=hangar.roam,launch=hangar.launch.active;
  const walking=roam&&hangar.mode==='roam'&&card.screen!=='act1';
  const area=walking&&!hangar.station?'roam':card.direct?'part':hangar.area;
  const state=stageFor(bay),slotId=!launch&&card.equipment?.slot;
  const osFocus=!launch&&card.screen==='os',focusSlot=slotId||(osFocus?'head':null);
  const build=outfit?.build;
  const previewSlot=slotId&&card.equipment?.detail&&!card.equipment.showCurrent&&!card.equipment.selling?slotId:null;
  fittingTier(state,renderer);
  if(walking)prepareFlatWorkshop(bay);
  bay.mountPlayer(outfit);mountJoints(bay,state,previewSlot);advanceStage(bay,state,stamp,reduced,card);
  const hoverKey=previewSlot+'/'+(build?.assembly[slotId]??'');
  if(state.hover!==hoverKey){state.hover=hoverKey;state.hoverUntil=stamp+300;}
  if(state.hoverOutline)state.hoverOutline.visible=!!previewSlot;
  if(state.hoverMaterial){
    state.hoverMaterial.uniforms.pulse.value=.54+.46*T.MathUtils.clamp((state.hoverUntil-stamp)/300,0,1);
  }
  const elapsed=state.lastDraw==null?0:Math.max(0,(stamp-state.lastDraw)/1000);
  state.lastDraw=stamp;
  if(area==='roam')roam.advance(elapsed);
  const hull=bay.hulls[0],arena=area==='arena',direct=area==='part';
  hull.root.visible=true;
  hull.root.position.set(arena&&!state.opponent?1.45:0,.24,-6.55);
  const turns=area==='management'&&card.screen==='paint'&&!reduced?stamp*Math.PI/30000:0;
  hull.root.rotation.y=Math.PI-.13+(rearSlots.has(slotId)?T.MathUtils.degToRad(150):0)+turns;
  paintArena(bay,state,card);
  if(area==='operations'&&!launch){
    hull.root.position.x=0;hull.root.rotation.y-=.31;hull.root.scale.setScalar(.86);
  }
  paintRunway(state.runway,hull,launch,stamp);
  const eye=roam?.p,orbit=hangar.orbit?.until>stamp?hangar.orbit:null;
  const stationAnchor=walking&&hangar.station?{x:eye.x,y:1.70,z:eye.z,heading:eye.yaw}:null;
  const frame=flatStageRect(renderer.domElement,aspect);
  let shot=area==='roam'?[[eye.x,1.70,eye.z],
    [eye.x+Math.sin(eye.yaw)*Math.cos(eye.pitch),1.70+Math.sin(eye.pitch),eye.z-Math.cos(eye.yaw)*Math.cos(eye.pitch)],62]:
    shots[card.screen]??shots[area]??shots.dock;
  paintShop(state,card,stamp,reduced,stationAnchor);
  if(state.featured.visible){
    const target=state.featured.position,{heading}=stationAnchor;
    shot=[[target.x-2.45*Math.sin(heading),target.y+.23,target.z+2.45*Math.cos(heading)],target.toArray(),48];
  }else if(arena&&stationAnchor){
    paintArena(bay,state,card,stationAnchor);
    const {x,y,z,heading}=stationAnchor;
    shot=[[x,y,z],[x+Math.sin(heading)*5,y-.20,z-Math.cos(heading)*5],45];
  }else if(arena){
    shot=arenaShot(state,hull,outfit,frame);
  }else if(focusSlot){
    const fitKey=[osFocus,focusSlot,orbit?.yaw,orbit?.zoom,frame.width,frame.height].join('/');
    if(state.fitOutfit!==outfit||state.fitKey!==fitKey){
      state.fitOutfit=outfit;state.fitKey=fitKey;
      state.fitShot=osFocus?fitOS(hull,orbit,frame):
        fitSlot(hull,state.fittings?.parts,focusSlot,orbit,frame,bay.camera.near);
    }
    shot=state.fitShot;
  }
  const stationCut=hangar.deckTransition,cutAge=stationCut?stamp-stationCut.at:Infinity;
  const shotKey=area+'/'+card.screen+'/'+(slotId??'')+'/'+(hangar.station??'');
  if(state.area!==shotKey){
    state.duration=cutAge<550?(stationCut.kind==='open'?300:450):state.tab===area?420:560;
    state.area=shotKey;state.tab=area;state.start=stamp;
    state.from.copy(state.current);state.lookFrom.copy(state.look);state.viewFrom.copy(state.view);state.fovFrom=bay.camera.fov;
    state.stage.userData.cameraStarted=stamp;
    state.stage.userData.cameraSettledMs=null;
  }
  const t=Math.min(1,(stamp-state.start+16.7)/state.duration);
  const blend=reduced||area==='roam'&&!(stationCut?.kind==='close'&&cutAge<450)?1:1-(1-t)**3;
  state.stage.userData.cameraSettled=blend===1;
  if(blend===1){
    state.stage.userData.cameraDuration=state.duration;
    state.stage.userData.cameraSettledMs??=stamp-state.start;
  }
  state.stage.userData.launchPhase=launch?.phase??'';
  state.current.copy(state.from).lerp(tmp.fromArray(shot[0]),blend);
  state.look.copy(state.lookFrom).lerp(tmp.fromArray(shot[1]),blend);
  bay.stand.visible=false;
  bay.camera.clearViewOffset();bay.camera.aspect=aspect;bay.camera.fov=T.MathUtils.lerp(state.fovFrom,shot[2],blend);
  {
    const framed=focusSlot||arena||area==='operations';
    const shiftX=T.MathUtils.lerp(state.viewFrom.x,framed?.5-frame.x:0,blend);
    const shiftY=T.MathUtils.lerp(state.viewFrom.y,framed?.5-frame.y:0,blend);
    state.view.set(shiftX,shiftY);
    if(shiftX||shiftY)bay.camera.setViewOffset(1000*aspect,1000,1000*aspect*shiftX,1000*shiftY,1000*aspect,1000);
  }
  bay.camera.updateProjectionMatrix();
  bay.camera.position.copy(state.current);
  if(!focusSlot&&!arena&&area!=='operations'&&!reduced&&!walking&&!launch)bay.camera.position.x+=.22*Math.sin(stamp*.00033);
  bay.camera.lookAt(state.look);
  if(osFocus)state.stage.userData.osDistance=bay.camera.position.distanceTo(state.look);
  bay.camera.updateWorldMatrix(true,false);
  launchCamera(bay,state,launch,outfit,false);
  if(area==='roam'&&(!launch||launch.phase==='fold'))paintFlatWorkshop(bay,hangar,card,stamp,reduced);
  else hideWorkshop(bay);
  placePads(bay,hull);
  const lens=launch||walking?0:focusSlot?4.4:arena?1.7:card.screen==='operations'?-2.5:2.5;
  if(!bayLight(bay).draw(renderer,{stamp,hull,reduced,seated:!!launch&&launch.pose.orbit==null,screen:launch?(launch.pose.orbit!=null?'turn':'launch'):area==='roam'?'roam':arena?'arena':card.screen,
    sortie:launch?.pose.seated&&launch.pose.orbit==null?{door:launch.pose.door??0,sky:state.runway.sky.palette}:null,
    aperture:lens,focus:lens?bay.camera.position.distanceTo(focusSlot?state.look:tmp.copy(hull.root.position).setY(2.3)):0}))
    drawPlain(renderer,hallAir,()=>renderer.render(bay.scene,bay.camera));
}

export function advanceFlatHangar(stamp){
  if(!flat||flat.bay.closed||flat.renderer.xr.isPresenting||flat.renderer.domElement.parentElement?.id!=='raven-preview')return;
  const {bay,renderer,outfit,aspect}=flat;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  if(reduced&&activeHangar.mode!=='roam'&&!activeHangar.launch.active&&!live.get(bay)?.hoverOutline?.visible)return;
  if(!activeHangar.launch.active&&stamp-(flat.stamp??0)<(activeHangar.mode==='roam'?12:32))return;
  flat.stamp=stamp;
  drawFlat(bay,renderer,outfit,aspect,reduced,stamp,activeHangar.flatCard??activeHangar.card());
}

export function mixHangarAmbience(active,open,stamp){
  const audio=deckAudio,ctx=audio?.ctx;
  if(!ctx||ctx.state!=='running')return;
  // MUSIC-2: the hangar and dock play the ACID-309 hangar track (the title screen keeps its own track).
  const screen=globalThis.document?.body?.dataset.screen,home=active&&(screen==='hangar'||screen==='dock');
  if(home&&!audio.muted&&!audio.hangarMusic){audio.hangarMusic=true;audio.music?.('hangar');}
  else if(!home)audio.hangarMusic=false;
  if(!audio.hangarBed&&active&&!audio.muted){
    const bed=ctx.createGain(),motors=ctx.createGain();
    bed.gain.value=0;bed.connect(audio.bus);motors.gain.value=.045;
    const local=ctx.createPanner();local.panningModel='HRTF';local.refDistance=4;local.rolloffFactor=.45;
    motors.connect(local);local.connect(bed);
    const loopHandle=audio.playMachinery?.('mHangarHum',bed,ctx.currentTime,{loop:true,gain:.38})??null;
    audio.hangarBed={bed,motors,local,loopHandle,playing:Boolean(loopHandle)};
    if(!loopHandle)audio.loadMachinery?.();
  }
  const track=audio.hangarBed;
  if(!track)return;
  if(!track.loopHandle&&active&&!audio.muted&&audio.machineryBank){
    track.loopHandle=audio.playMachinery?.('mHangarHum',track.bed,ctx.currentTime,{loop:true,gain:.38})??null;
    track.playing=Boolean(track.loopHandle);
  }
  const value=active&&!audio.muted?(open?.501187:1):0;
  if(track.level!==value){track.bed.gain.setTargetAtTime(value,ctx.currentTime,.10);track.level=value;}
  if(!value||stamp-(track.last??0)<120)return;
  track.last=stamp;
  const stage=deckBay&&live.get(deckBay),camera=deckRenderer?.xr.isPresenting?deckRenderer.xr.getCamera().cameras[0]:deckBay?.camera;
  if(!stage||!camera)return;
  const at=ctx.currentTime,p=stage.crane.position;
  const point=tmp.set(p.x,4.6+p.y,-7.3).applyMatrix4(camera.matrixWorldInverse);
  track.local.positionX.setTargetAtTime(point.x,at,.04);
  track.local.positionY.setTargetAtTime(point.y,at,.04);
  track.local.positionZ.setTargetAtTime(point.z,at,.04);
  track.motors.gain.setTargetAtTime(.022+Math.abs(Math.cos(stamp*.00025))*.022,at,.2);
  if(stamp>(track.toolAt??0)){
    // SFX-H3-2: H3 clip from the ui atlas when it is decoded (Sound.patch), otherwise the synthetic patch.
    if(audio.patch)audio.patch(track.local,'hangarTool',at);else playPatch(ctx,track.local,audio.noise,'hangarTool',at);
    track.toolAt=stamp+5200;
  }
}

export function installHangarScene(hangar,play,finish){
  finishAsset=finish;
  activeHangar=hangar;sound=play;
  hangar.launchView=()=>deckRenderer?.xr;
  hangar.launchAreaClear=()=>!deckBay||launchClearance(deckBay.floor.x,deckBay.floor.z)>=3;
  const visiblePoint=new T.Vector3();
  hangar.xrRowVisible=action=>{
    const board=deckBay?.workshop?.list;
    const region=board?.mesh.visible&&board.regions.find(row=>row.action===action);
    const eyes=deckRenderer?.xr.getCamera().cameras;
    if(!region||!eyes?.length)return false;
    const {width,height}=board.mesh.geometry.parameters;
    const x=((region.x+region.w/2)/board.canvas.width-.5)*width;
    const y=(.5-(region.y+region.h/2)/board.canvas.height)*height;
    return eyes.every(eye=>{
      board.mesh.localToWorld(visiblePoint.set(x,y,0));visiblePoint.project(eye);
      return Math.abs(visiblePoint.x)<1&&Math.abs(visiblePoint.y)<1&&Math.abs(visiblePoint.z)<1;
    });
  };
  if(installed)return;
  installed=true;installHangarBoards(hangar,sound);installWorkshop();
  Sound.prepareLaunch();
  const cue=Sound.prototype.cue;
  Sound.prototype.cue=function(name,direction){
    const screen=document.body.dataset.screen;
    if(screen==='hangar'||screen==='dock')deckAudio=this;
    if(!this.ctx&&!this.muted&&deckCues.has(name)&&screen==='hangar'&&navigator.userActivation?.isActive)
      this.unlock();
    const swap=activeHangar.swap;
    const hull=deckBay?.hulls[0];
    if(['actuator','equip','unequip'].includes(name)&&(screen==='hangar'||screen==='dock')&&swap?.until>performance.now()&&hull&&!this.muted&&this.ctx?.state==='running'){
      const xr=deckRenderer.xr,camera=xr.isPresenting?xr.getCamera().cameras[0]:deckBay.camera;
      if(camera){
        if(!this.hangarClank){
          this.hangarClank=this.ctx.createPanner();
          this.hangarClank.panningModel='HRTF';this.hangarClank.rolloffFactor=0;
          this.hangarClank.connect(this.combat);
        }
        const {x,y,z}=hull.root.localToWorld(tmp.fromArray(slotPoint[swap.slot])).applyMatrix4(camera.matrixWorldInverse);
        const at=this.ctx.currentTime,pan=this.hangarClank;
        pan.positionX.setValueAtTime(x,at);pan.positionY.setValueAtTime(y,at);pan.positionZ.setValueAtTime(z,at);
        this.patch(pan,name,at);
        return;
      }
    }
    return cue.call(this,name,direction);
  };
  const p=FleetHangar.prototype,{drawPreview,drawPlayerHangar,mountPlayer,prepareParts,dispose}=p;
  p.drawPreview=function(renderer,outfit,aspect,...rest){
    if(!this.single)return drawPreview.call(this,renderer,outfit,aspect,...rest);
    const stamp=performance.now();
    flat={bay:this,renderer,outfit,aspect,stamp};
    return drawFlat(this,renderer,outfit,aspect,matchMedia('(prefers-reduced-motion: reduce)').matches,stamp,activeHangar.flatCard??activeHangar.card());
  };
  p.drawPlayerHangar=function(renderer,card,dt,reduced,input,prepareOnly=false){
    deckBay=this;deckRenderer=renderer;
    if(card.workshop?.cue)activeHangar.soundCue??=card.workshop.cue;
    if(input&&Math.max(Math.abs(input.x),Math.abs(input.forward),Math.abs(input.turn),Math.abs(input.tilt))>.15)activeHangar.life.activity();
    if(card.workshop){prepareDeckFloor(this);Object.assign(card.workshop,{summaries:activeHangar.stationSummaries,
      signals:activeHangar.stationSignals,socketStatus:id=>activeHangar.socketStatus(id)});}
    const state=stageFor(this);
    fittingTier(state,renderer);
    state.frame={card,stamp:performance.now(),reduced};
    try{
      const launch=activeHangar.launch.active;
      if(!launch){
        state.launchHullX=null;
        launchCamera(this,state,null,card.outfit,true);
        if(card.console&&card.screen!=='dock'&&card.workshop&&!card.workshop.travel){
          prepareFlatWorkshop(this);
          const w=this.workshop,config={...card.workshop,card,overlay:true};
          if(!prepareOnly)this.pose(renderer,null,dt,false,config);
          const xr=renderer.xr;
          const grip=Array.from(xr.getSession()?.inputSources??[]).some(source=>source.gamepad?.buttons[1]?.pressed);
          if(!prepareOnly&&card.equipment&&grip!==!!activeHangar.showCurrent){
            activeHangar.showCurrent=grip;
            card.refreshConsole?.();
          }
          this.mountPlayer(card.outfit);
          this.stand.visible=false;this.showPart(null,state.frame.stamp/1000,reduced);
          const hull=this.hulls[0];
          hull.root.visible=true;
          hull.root.position.set(0,.24,-6.55);
          w.update(this,config,null,state.frame.stamp/1000,reduced,xr);
          // SORTIE-SKY-SHOP: the left stick scrolls the part list continuously (more tilt is faster, holding it
          // speeds up, the list stops at its ends). The choice follows so it stays on the board.
          if(!prepareOnly&&card.equipment&&card.equipment.column!==0&&['assembly','shop'].includes(card.screen)){
            const f=input?.forward??0,tilt=Math.abs(f);
            if(tilt>.2){
              state.listHold=(state.listHold??0)+dt;
              const k=(tilt-.2)/.8,rate=(1.6+4.4*k*k)*(1+Math.min(1.5,state.listHold*.9));
              if(activeHangar.scrollParts(-Math.sign(f)*rate*Math.min(dt,.05)))card.refreshConsole?.();
            }else state.listHold=0;
          }else if(!prepareOnly&&!card.equipment&&activeHangar.scrollList){
            // DISPLAY-SCALE: the mission, arena and mail lists scroll the same way (board units, 81 per row).
            const f=input?.forward??0,tilt=Math.abs(f);
            if(tilt>.2){
              state.listHold=(state.listHold??0)+dt;
              const k=(tilt-.2)/.8,rate=(1.6+4.4*k*k)*(1+Math.min(1.5,state.listHold*.9))*82;
              if(activeHangar.scrollList(-Math.sign(f)*rate*Math.min(dt,.05)))card.refreshConsole?.();
            }else state.listHold=0;
          }
          if(!prepareOnly&&card.equipment){
            const horizontal=input?.turn??0,vertical=input?.tilt??0;
            if(Math.max(Math.abs(horizontal),Math.abs(vertical))<.28)state.specAxisReady=true;
            if(state.specAxisReady&&Math.abs(horizontal)>.65&&Math.abs(horizontal)>Math.abs(vertical)){
              state.specAxisReady=false;
              const current=xrSpecPages.indexOf(card.equipment.xrSpecView);
              const next=xrSpecPages[(current+Math.sign(horizontal)+xrSpecPages.length)%xrSpecPages.length];
              if(activeHangar.setXrSpecView(next)){
                card.refreshConsole?.();
                sound('move');
              }
            }
          }
          const previewSlot=()=>card.equipment?.detail&&!card.equipment.selling&&!card.equipment.showCurrent?card.equipment.slot:null;
          showOutline(state,previewSlot());
          const surfaces=paintConsoleBoards(this,card,reduced);
          paintArena(this,state,card,w.consoleAnchor);
          if(card.workshop.station==='mail'||card.workshop.station==='operations'){
            const a=w.consoleAnchor;
            const mail=card.workshop.station==='mail',distance=mail?2.06:3.85;
            hull.root.position.set(a.x+distance*Math.sin(a.heading),a.y-(mail?.43:.60),a.z-distance*Math.cos(a.heading));
            hull.root.scale.setScalar(mail?.19:.30);hull.root.rotation.y=Math.PI-a.heading;
          }
          paintShop(state,card,state.frame.stamp,reduced,w.consoleAnchor);
          showPlaceholderChip(state,card,w.consoleAnchor);
          if(prepareOnly)return;
          this.pointers.update(xr,this.tracking.matrixWorld,surfaces,'h1/'+card.screen,true);
          const hands=[this.pointers.hands.right,this.pointers.hands.left];
          const focus=hands.find(hand=>hand.hover&&hand.source===this.pointers.actionSource)??
            hands.find(hand=>hand.hover&&hand.direct)??hands.find(hand=>hand.hover);
          const hover=/^(part|swatch)\//.test(focus?.hover??'')?focus.hover:'';
          if(card.peekPart?.(hover)){
            this.mountPlayer(card.outfit);
            showOutline(state,previewSlot());
            paintConsoleBoards(this,card,reduced);
            paintShop(state,card,state.frame.stamp,reduced,w.consoleAnchor);
            showPlaceholderChip(state,card,w.consoleAnchor);
          }
          w.highlight(this.pointers,state.frame.stamp/1000);
          placePads(this,hull);
          return drawPlain(renderer,hallAir,()=>renderStereoScene(renderer,this.scene,this.camera,null,true));
        }
        state.specAxisReady=false;
        showPlaceholderChip(state,card,null);
        if(this.workshop)this.workshop.consoleAnchor=null;
        this.hulls[0]&&(this.hulls[0].root.visible=true);
        return drawPlayerHangar.call(this,renderer,card,dt,reduced,input,prepareOnly);
      }
      const {stamp}=state.frame;
      showPlaceholderChip(state,card,null);
      this.mountPlayer(card.outfit);
      const hull=this.hulls[0];
      state.launchHullX??=hull.root.position.x;
      hull.root.position.x=state.launchHullX*launch.pose.fold;
      this.pose(renderer,null,dt,false,{...card.workshop,overlay:true});
      this.pointers.reset();
      if(this.workshop)this.workshop.vignette.visible=false;
      const folding=launch.phase==='fold',station=card.workshop?.station;
      if(folding&&card.console&&this.workshop){
        paintConsoleBoards(this,card,reduced);
        for(const board of [...this.workshop.floating,this.workshop.wrist])board.mesh.scale.y*=Math.max(.01,launch.pose.fold);
      }else if(folding){
        const mesh=station==='socket'?this.workshop?.list.mesh:this.workshop?.stations.find(s=>s.id===station)?.board.mesh;
        const fold=Math.max(.01,launch.pose.fold);
        if(mesh)mesh.scale.y=fold;
        else this.stand.scale.y*=fold;
      }else{this.stand.visible=false;hideWorkshop(this);}
      this.launchSeat&&(this.launchSeat.visible=false);
      this.hulls[0].root.visible=true;
      paintRunway(state.runway,this.hulls[0],launch,stamp);
      launchCamera(this,state,launch,card.outfit,true);
      state.stage.userData.launchPhase=launch.phase;
      return drawPlain(renderer,hallAir,()=>renderStereoScene(renderer,this.scene,this.camera,null,true));
    }
    finally{state.frame=null;}
  };
  p.mountPlayer=function(outfit){
    const state=live.get(this);
    if(state?.fittings)mountFitting(this,state,outfit);else mountPlayer.call(this,outfit);
    if(state?.frame){
      const {stamp,reduced,card}=state.frame;
      mountJoints(this,state);
      advanceStage(this,state,stamp,reduced,card);
      if(!card.console||activeHangar.launch.active){
        paintShop(state,card,stamp,reduced,null);
        if(this.hulls[0]){
          this.hulls[0].root.scale.setScalar(1);
          state.duel.visible=false;state.cradle.visible=state.ring.visible;
          const cradle=this.scene.getObjectByName('raven-service-cradle');
          if(cradle)cradle.visible=true;
        }
      }
      if(!activeHangar.launch.active)paintRunway(state.runway,this.hulls[0],null,stamp);
    }
  };
  p.prepareParts=async function(renderer,previews,vr,outfit,loading=false){
    let warm,fittings;
    if(this.single){
      const state=stageFor(this);
      state.frameLevel=vr?'flight':levelFor(renderer);
      const fitted=this.ravenFinish&&outfit;
      if(fitted){
        prepareFlatWorkshop(this);
        fittings=prepareFittings(this,state,mountPlayer,renderer,vr);
        this.mountPlayer(outfit);mountJoints(this,state);
      }
      if(!state.products){
        state.hoverMaterial??=partOutlineMaterial([.10,.58,.46],[.35,1,.84]);
        state.previews=previews;state.products=new Map();state.productGeometries=new Set();
        state.productMaterial=new T.MeshStandardMaterial({vertexColors:true,metalness:.36,roughness:.54});
        state.materials.add(state.productMaterial);
        // Variant panels are cached on first demand, never expanded across every
        // locked part or converted to thousands of outline edges on session start.
        for(const part of Object.values(catalog))for(const slot of part.allowed)
          if(!state.displayKit||!['head','core','arms','legs','booster'].includes(slot))shopProduct(state,slot,part.id);
        paintShop(state,{screen:'dock'},0,true,null);
      }
      if(fitted){
        if(!vr)warm=this.ravenFinish.warm(renderer,this);
        else if(!loading||this.ravenFinish.asset.look!=='s2')warm=warmStereoScene(renderer,this.scene,this.camera);
      }
    }
    await Promise.all([prepareParts.call(this,renderer,previews,vr),warm,fittings]);
  };
  p.primeHangarFinish=async function(renderer,card){
    // Build the visible deck and console with the same material state as the
    // first live frame. Tracking still calibrates against the player's pose.
    prepareDeckFloor(this);
    card.workshop.summaries=activeHangar.stationSummaries;
    const state=stageFor(this);
    // The map and arena board are usually hidden behind the initial console.
    // Paint and upload both during loading before the first walk can reveal them.
    await prepareWalkDisplays(state);
    if(this.closed)return;
    const position=this.tracking.position.clone(),eye=this.eyeY;
    this.eyeY=1.61;this.tracking.position.set(this.floor.x,1.61,this.floor.z);
    this.tracking.updateMatrixWorld(true);
    state.frame={card,stamp:performance.now(),reduced:true};
    try{
      this.drawPlayerHangar(renderer,card,0,true,null,true);
      renderer.xr.updateCamera(this.camera);
      // SORTIE-SKY-SHOP: the launch's black cut is first drawn on the press frame, with the hangar still in view.
      // Compile its program here with the rest of the deck (it is hidden until then).
      const dim=state.runway.fade,shown=dim.visible;dim.visible=true;
      try{renderer.compile(dim,renderer.xr.isPresenting?renderer.xr.getCamera():this.camera,this.scene);}finally{dim.visible=shown;}
      return warmStereoScene(renderer,this.scene,this.camera);
    }finally{
      state.frame=null;
      this.eyeY=eye;this.tracking.position.copy(position);
      this.tracking.updateMatrixWorld(true);
    }
  };
  p.dispose=function(){
    if(flat?.bay===this)flat=null;
    if(deckBay===this){deckBay=deckRenderer=null;}
    dropBayLight(this);
    const state=live.get(this);
    if(state){
      state.runway.detail?.dispose();
      if(state.orbitSlate){state.orbitSlate.geometry.dispose();state.orbitSlate.material.map.dispose();state.orbitSlate.material.dispose();}
      disposeLaunchCockpit(state.seat);
      state.runway.sky.dispose();
      if(state.fittings){
        for(const body of state.fittings.bodies.values()){
          if(body===this.hulls[0])continue;
          body.airframe?.dispose();
          body.root.traverse(o=>{if(!o.userData.flightPlate)o.geometry?.dispose();});
        }
        for(const attachment of state.fittings.weapons.values())if(!attachment.parent)
          attachment.traverse(o=>o.geometry?.dispose());
      }
      state.hoverMaterial?.dispose();
      state.moduleOutlineMaterial?.dispose();
      this.ravenFinish?.dispose();
      for(const texture of state.textures)texture.dispose();
      for(const material of state.materials)material.dispose();
      const geometries=new Set();
      state.rack.clear();state.featured.clear();
      for(const geometry of state.productGeometries??[])geometries.add(geometry);
      state.stage.traverse(o=>{if(o.geometry)geometries.add(o.geometry);});
      for(const geometry of geometries)geometry.dispose();
      live.delete(this);
    }
    return dispose.call(this);
  };
}
