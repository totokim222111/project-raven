import * as T from 'three';
import {GLTFLoader} from '../vendor/three-addons/loaders/GLTFLoader.js';
import {bake as bakeKit,coverageAttribute,finishMaterial as kitMaterial,kitSilhouettes,kitSilhouetteMaterial,setProxyCoverage} from './field-building-kits.mjs';
import {lodWeight,opaqueDetail} from './scenery-lod.mjs';
import {sceneryUrl} from './field-landmarks.mjs';
import {boostRings,highwayLandmarks,highwayPoint,railOffset,trainCars,trainInitialStation,trainLayout} from './highway-layout.mjs';

const loader=new GLTFLoader();
const levels=[0,1];
const kitRanges={
  'highway-sign-gantry':[100,980,8.4,38],
  'highway-light-pole':[38,210,7.5,11],
  'maglev-rail-segment':[42,205,-3,23],
  'boost-ring':[27,580,10,26],
};

function place(node,p,y=p.height,yaw=Math.PI-p.yaw,scale=[1,1,1]){
  node.position.set(p.x,y,p.z);
  node.rotation.set(0,yaw,0,'YXZ');
  node.scale.fromArray(scale);
}

function kitPlacements(name){
  if(name==='boost-ring')return boostRings;
  if(name==='maglev-rail-segment')return Array.from({length:125},(_,i)=>highwayPoint(-120+40*i,railOffset));
  return highwayLandmarks[name];
}

function poseKit(name,node,p){
  if(name==='maglev-rail-segment'){
    const a=highwayPoint(p.s-20,railOffset),b=highwayPoint(p.s+20,railOffset);
    const dx=b.x-a.x,dy=b.height-a.height,dz=b.z-a.z;
    place(node,{x:(a.x+b.x)/2,z:(a.z+b.z)/2},(a.height+b.height)/2+1.1,
      Math.atan2(dx,dz),[1,1,Math.hypot(dx,dy,dz)/40]);
    node.rotation.x=-Math.atan2(dy,Math.hypot(dx,dz));
    // Pitch the top seam around the actual running surface.
    node.translateY(-8);
  }else if(name==='highway-light-pole'){
    place(node,p,p.height,-p.yaw-Math.sign(p.side)*Math.PI/2,[1,.69,.78]);
  }else if(name==='highway-sign-gantry'){
    place(node,p,p.height,-p.yaw,[1.68,1.30,1]);
  }else{
    place(node,p,p.height-3,Math.PI-p.yaw,[1.92,1,1]);
  }
  node.updateMatrix();
}

function makeKits(source,look,clock,releaseGeometry,releaseMaterial){
  const group=new T.Group(),kits=[],node=new T.Object3D();
  source.updateMatrixWorld(true);
  const silhouette=kitSilhouetteMaterial(look);releaseMaterial.add(silhouette);
  for(const [name,[near,far,focus,radius]] of Object.entries(kitRanges)){
    const templates=levels.map(level=>source.getObjectByName(name+'-lod'+level));
    const maps=[...new Set(templates.flatMap(template=>
      [template,...template.children].flatMap(mesh=>[mesh.material.map,mesh.material.emissiveMap]).filter(Boolean)))];
    const material=kitMaterial(maps,look,clock,false,false,false);
    releaseMaterial.add(material);
    const rows=kitPlacements(name).map(p=>{
      poseKit(name,node,p);
      return {p,sphere:new T.Sphere(new T.Vector3(p.x,p.height+focus,p.z),radius),
        matrix:node.matrix.clone(),cover:[0,0],flash:false};
    });
    const batches=templates.map(template=>{
      const geometry=bakeKit(template,maps,name==='boost-ring'?2.2:1.75);
      geometry.setAttribute('lodCoverage',coverageAttribute(rows.length));
      releaseGeometry.add(geometry);
      const mesh=new T.InstancedMesh(geometry,material,rows.length);
      mesh.name=template.name;
      mesh.frustumCulled=false;
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      mesh.count=0;
      group.add(mesh);
      return {mesh,submitted:[]};
    });
    const proxy=name==='maglev-rail-segment'?null:kitSilhouettes(name,batches[1].mesh.geometry,rows,silhouette);
    if(proxy){group.add(proxy);releaseGeometry.add(proxy.geometry);}
    kits.push({name,near,far,focus,rows,batches,proxy});
  }
  const flash=new T.Matrix4(),projection=new T.Matrix4(),frusta=[new T.Frustum(),new T.Frustum()];
  function update(run,s,eyes){
    const a=run.actor,t=run.flightTime??run.time;
    for(const [i,eye] of eyes.entries()){
      projection.multiplyMatrices(eye.projectionMatrix,eye.matrixWorldInverse);
      frusta[i].setFromProjectionMatrix(projection,eye.coordinateSystem,eye.reversedDepth);
    }
    for(const {name,near,far,focus,rows,batches,proxy} of kits){
      // Narrow the ring's crossover so a close approach doesn't submit both full meshes for long.
      const blend=name==='boost-ring'?8:Math.max(18,near*.36);
      for(const row of rows){
        const {p}=row;
        row.flash=name==='boost-ring'&&run.ringFlash?.s===p.s&&run.ringFlash.until>t;
        const available=name!=='boost-ring'||!run.zones.has('ring-'+p.s)||row.flash;
        const distance=Math.hypot(a.x-p.x,a.z-p.z,a.y-p.height-focus);
        row.cover[0]=available?lodWeight(distance,near,blend):0;
        row.cover[1]=available?lodWeight(distance,far,100):0;
        row.inView=eyes.length>0&&(frusta[0].intersectsSphere(row.sphere)||
          eyes.length===2&&frusta[1].intersectsSphere(row.sphere));
        row.proxyCover=available?(row.inView?1-row.cover[1]:1):0;
      }
      if(proxy)setProxyCoverage(proxy,rows.map(row=>row.proxyCover));
      for(const [level,{mesh,submitted}] of batches.entries()){
        const coverage=mesh.geometry.getAttribute('lodCoverage');
        let count=0,changed=false,fadeChanged=false;
        for(const row of rows){
          const amount=row.cover[level];
          if(amount<=0||level===1&&row.cover[0]>=1||!row.inView)continue;
          if(Math.abs(coverage.getX(count)-amount)>1e-5){coverage.setX(count,amount);fadeChanged=true;}
          if(row.flash||row!==submitted[count]){
            mesh.setMatrixAt(count,row.flash?flash.copy(row.matrix).scale(flashScale):row.matrix);
            submitted[count]=row.flash?null:row;
            changed=true;
          }
          count++;
        }
        mesh.count=submitted.length=count;
        mesh.visible=count>0;
        if(changed)mesh.instanceMatrix.needsUpdate=true;
        if(fadeChanged)coverage.needsUpdate=true;
      }
    }
  }
  return {group,update};
}

const flashScale=new T.Vector3(1.1,1.1,1);
const lightLevels={
  'tollgate-arch':2.3,'rest-area-deck':2.4,'bay-bridge-pylon':2.1,'terminal-tunnel-portal':2.7,
};

export async function loadHighwayModels(look,clock,speed){
  const [landmarks,track,consist]=await Promise.all(['hd','kit','train'].map(async name=>
    (await loader.loadAsync(sceneryUrl(5,name+'.glb'))).scene));
  const group=new T.Group(),geometry=new Set(),materials=new Set(),textures=new Set(),objects=[],sockets=new Map();
  const train=new T.Group();
  train.name='HYPER-TRAIN-09';
  group.add(train);
  const parked={cars:trainCars(trainInitialStation),broken:false};
  const cargoGeometry=new T.OctahedronGeometry(1.9),cargoMaterial=new T.MeshBasicMaterial({color:0xffbc60,toneMapped:false});
  const cargoGlow=new T.InstancedMesh(cargoGeometry,cargoMaterial,3),corePose=new T.Object3D();
  cargoGlow.name='train-cargo-emitter';
  cargoGlow.count=0;cargoGlow.frustumCulled=false;
  geometry.add(cargoGeometry);materials.add(cargoMaterial);group.add(cargoGlow);
  for(const source of [landmarks,track,consist])source.traverse(mesh=>{
    if(!mesh.isMesh)return;
    geometry.add(mesh.geometry);
    materials.add(mesh.material);
    for(const texture of [mesh.material.map,mesh.material.emissiveMap])if(texture)textures.add(texture);
  });
  for(const texture of textures){
    texture.generateMipmaps=true;
    texture.minFilter=T.LinearMipmapLinearFilter;
    texture.anisotropy=2;
    texture.needsUpdate=true;
  }
  const kits=makeKits(track,look,clock,geometry,materials);
  group.add(kits.group);
  const haze={value:new T.Color(look.fog).multiplyScalar(.52)};
  const sky={value:new T.Color(look.key)};
  const key={value:new T.Vector3(...look.direction).normalize()};
  for(const material of materials){
    if(!material.isMeshStandardMaterial)continue;
    const trackLight=material.name.startsWith('train-');
    const warm=material.name.startsWith('rest-area-deck');
    const model=material.name.replace(/-(paint|lamps)$/,'');
    material.emissiveIntensity*=lightLevels[model]??(trackLight?2.5:1);
    material.toneMapped=false;
    material.fog=false;
    material.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,{highwaySky:sky,highwayKey:key,highwayHaze:haze,highwayTrainSpeed:speed});
      shader.vertexShader='varying vec3 highwayPoint;\n'+shader.vertexShader.replace('#include <project_vertex>',
        '#include <project_vertex>\nhighwayPoint=(modelMatrix*vec4(transformed,1.)).xyz;');
      shader.fragmentShader=`
        uniform vec3 highwaySky,highwayKey,highwayHaze;
        uniform float highwayTrainSpeed;
        varying vec3 highwayPoint;
      `+shader.fragmentShader.replace('#include <opaque_fragment>',`
        vec3 N=inverseTransformDirection(normal,viewMatrix);
        float form=.42+.34*max(0.,N.y)+.30*max(0.,dot(N,highwayKey));
        vec3 ambient=diffuseColor.rgb*form*highwaySky;
        ${warm?'ambient+=diffuseColor.rgb*vec3(.28,.12,.04);':''}
        vec3 emission=totalEmissiveRadiance;
        ${trackLight?`
          emission*=.91+.62*highwayTrainSpeed;
          float rim=pow(1.-abs(dot(N,normalize(cameraPosition-highwayPoint))),2.8);
          emission+=vec3(.95,.265,.035)*rim*1.28;
        `:''}
        float haze=(1.-exp(-length(cameraPosition-highwayPoint)*.00091))*.73;
        outgoingLight=mix((outgoingLight-totalEmissiveRadiance)*.52+ambient,highwayHaze,haze)+emission*(1.-haze*.85);
        #include <opaque_fragment>
      `);
    };
    material.customProgramCacheKey=()=>`raven-highway-${trackLight}-${warm}`;
  }
  for(const [name,points] of Object.entries(highwayLandmarks)){
    if(!lightLevels[name])continue;
    for(const p of points){
      const node=new T.Group();
      node.name=name+'-'+p.s;
      if(name==='rest-area-deck'){
        place(node,highwayPoint(p.s,54),p.height-2.9,-p.yaw,[.63,1,1.6]);
      }else if(name==='bay-bridge-pylon'){
        const road=highwayPoint(p.s);
        place(node,road,road.height-42,Math.PI-road.yaw,[1.87,1,1.55]);
      }else if(name==='terminal-tunnel-portal'){
        const entrance=highwayPoint(p.s+22,p.side);
        place(node,entrance,p.height,-p.yaw,[1.53,1,1.14]);
      }else place(node,p,p.height,Math.PI-p.yaw,[1.08,1,1]);
      const lods=levels.map(level=>landmarks.getObjectByName(name+'-lod'+level).clone());
      node.add(...lods);
      group.add(node);
      objects.push({node,blend:opaqueDetail(lods,materials,'highwayPoint'),near:name==='bay-bridge-pylon'?65:100});
    }
  }
  const cars=trainLayout.map(layout=>{
    const node=consist.getObjectByName(layout.name);
    const lods=levels.map(level=>node.getObjectByName(layout.name+'-lod'+level));
    const hatches=lods.map((lod,level)=>lod.getObjectByName(layout.name+'-engine-hatch-lod'+level)).filter(Boolean);
    // Keep the GLB's socket and adapt its local offset to the original hitbox.
    for(const [name,[x,y,z]] of Object.entries(layout.sockets)){
      const socket=node.getObjectByName(name),mount=new T.Object3D();
      mount.position.set(x,y,z).sub(socket.position);
      socket.add(mount);
      sockets.set(name,mount);
    }
    train.add(node);
    return {node,hatches,blend:opaqueDetail(lods,materials,'highwayPoint')};
  });
  const world=new T.Vector3();
  function attachment(id){
    const mount=sockets.get(id);
    if(train.visible&&mount)return world.setFromMatrixPosition(mount.matrixWorld);
  }
  function update(run,s){
    const a=run.actor;
    for(const row of objects){
      const range=Math.hypot(row.node.position.x-a.x,row.node.position.z-a.z);
      row.blend.set(lodWeight(range,row.near,44));
    }
    const state=run.train??(!run.stage.arenaRank?parked:null);
    train.visible=!!state;cargoGlow.count=0;
    if(!train.visible)return;
    const engine=run.units.find(unit=>unit.id==='socket-engine-core');
    for(const [i,row] of cars.entries()){
      const p=state.cars[i],{node}=row;
      place(node,p);
      if(state.broken){
        node.rotation.z=(i%2?1:-1)*(.07+i*.034);
        node.position.y-=i===0?2.8:.55;
      }
      const distance=Math.hypot(a.x-p.x,a.y-p.height-3.5,a.z-p.z);
      row.blend.set(lodWeight(distance,65,32));
      for(const hatch of row.hatches)hatch.visible=!engine||engine.departed;
    }
    train.updateWorldMatrix(true,true);
    for(const unit of run.units){
      if(unit.type!=='cargo'||unit.hp<=0||unit.departed)continue;
      const socket=attachment(unit.id);
      if(!socket)continue;
      corePose.position.copy(socket);corePose.position.y+=1.1;
      corePose.rotation.y=run.time*.7;
      corePose.scale.set(1,1.35,1);
      corePose.updateMatrix();
      cargoGlow.setMatrixAt(cargoGlow.count++,corePose.matrix);
    }
    if(cargoGlow.count)cargoGlow.instanceMatrix.needsUpdate=true;
  }
  function prepare(renderer){
    if(!renderer)return;
    const indices=new Set(),vertices=new Set();
    group.traverse(node=>{
      if(!node.isMesh)return;
      if(node.geometry.index)indices.add(node.geometry.index);
      for(const attr of Object.values(node.geometry.attributes))vertices.add(attr);
      if(node.instanceMatrix)vertices.add(node.instanceMatrix);
    });
    for(const texture of textures)if(renderer.properties.get(texture).__version!==texture.version)
      renderer.initTexture(texture);
    if(renderer.xr.isPresenting)renderer.prepareXRBuffers?.(indices,vertices);
  }
  function dispose(){
    group.removeFromParent();
    group.traverse(node=>{if(node.isInstancedMesh)node.dispose();});
    for(const item of [...geometry,...materials,...textures])item.dispose();
  }
  return {group,update,updateKits:kits.update,attachment,prepare,dispose};
}
