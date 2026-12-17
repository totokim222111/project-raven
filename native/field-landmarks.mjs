import * as T from 'three';
import {GLTFLoader} from '../vendor/three-addons/loaders/GLTFLoader.js';
import {mergeGeometries} from '../vendor/three-addons/utils/BufferGeometryUtils.js';
import {approachDetail,lodWeight,opaqueDetail} from './scenery-lod.mjs';
import {landmarks} from './landmark-placements.mjs';

const loader=new GLTFLoader();
const up=new T.Vector3(0,1,0);

export function sceneryUrl(chapter,suffix){
  return new URL(`../../assets/scenery/stage0${chapter}-${suffix}`,import.meta.url).href;
}

export async function sceneryJSON(chapter,suffix){
  const response=await fetch(sceneryUrl(chapter,suffix));
  if(!response.ok)throw new Error(`Scenery ${chapter}/${suffix}: HTTP ${response.status}`);
  return response.json();
}

function lightLandmark(material,look,clock,detail,exposure){
  const canvas=material.name==='gallery-canvas-pixels';
  const spillwayPaint=material.name==='spillway-wreck-paint-and-signals';
  const glass=material.name==='dome-leaded-glass';
  const dome=material.name.startsWith('dome-')||material.name.startsWith('stained-glass-dome-');
  const freighter=/^(broken-freighter|freighter-)/.test(material.name);
  const freighterWindow=/^freighter-(bridge-glass|cyan-port)/.test(material.name);
  const frameGold=/^frame-gold-(body|highlight)$/.test(material.name);
  const textured=!glass&&(dome||freighter||/^(crimson-sea-gate|orbital-telescope-pair)/.test(material.name));
  const workshop=material.name.startsWith('workshop-slip-');
  const workshopSignal=material.name==='workshop-slip-signals';
  const spire=material.name.startsWith('broadcast-spire')||material.name==='spire-ring-jacket';
  const bright=/^(spillway-cyan-distress|quarantine-.*alarm|spire-magenta|spire-peach)/.test(material.name);
  material.fog=false;
  material.toneMapped=false;
  material.forceSinglePass=true;
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{
      landmarkSky:{value:new T.Color(look.horizon)},
      landmarkFog:{value:new T.Color(look.fog)},
      landmarkFade:{value:look.fade},
      landmarkSun:{value:new T.Vector3(...look.direction).normalize()},
      landmarkClock:clock,
      landmarkExposure:exposure,
      ...(textured&&{detailColor:detail.color,detailNR:detail.nr}),
    });
    shader.vertexShader='varying vec3 landmarkPoint;\n'+
      shader.vertexShader.replace('#include <project_vertex>',
        '#include <project_vertex>\nlandmarkPoint=(modelMatrix*vec4(transformed,1.)).xyz;');
    shader.fragmentShader=`
      uniform vec3 landmarkSky,landmarkFog,landmarkSun;
      uniform float landmarkFade,landmarkClock,landmarkExposure;
      ${textured?'uniform sampler2D detailColor,detailNR;':''}
      varying vec3 landmarkPoint;
    `+shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 toEye=cameraPosition-landmarkPoint;
      vec3 eyeVector=normalize(toEye);
      vec3 N=inverseTransformDirection(normal,viewMatrix);
      float rim=pow(1.-max(dot(N,eyeVector),0.),2.);
      float key=max(dot(N,landmarkSun),0.);
      float top=.58+.42*N.y;
      vec3 ambient=diffuseColor.rgb*(.40+.65*top+.36*key);
      vec3 metallicRim=landmarkSky*(.045+.31*rim)*(1.-.60*roughnessFactor);
      vec3 emission=totalEmissiveRadiance;
      ${spillwayPaint?`
        vec2 wall=vec2(abs(N.x)>abs(N.z)?landmarkPoint.z:landmarkPoint.x,landmarkPoint.y);
        vec2 uv=wall/vec2(7.4,3.8);
        uv.x+=.5*mod(floor(uv.y),2.);
        vec2 edge=min(fract(uv),1.-fract(uv));
        vec2 aa=clamp(fwidth(uv),vec2(.003),vec2(.18));
        float seam=1.-smoothstep(.016,.016+aa.x,edge.x)*smoothstep(.018,.018+aa.y,edge.y);
        float rib=smoothstep(.055,.055+aa.y,edge.y)*(1.-smoothstep(.10,.10+aa.y,edge.y));
        vec3 plate=mix(vec3(.145,.183,.203),vec3(.238,.168,.113),.5+.5*sin(dot(floor(uv),vec2(1.41,2.47))));
        float wallFace=1.-smoothstep(.48,.86,abs(N.y));
        ambient=mix(ambient,plate*(.42+.45*key+.25*top)*(1.-.48*seam+.27*rib),wallFace*.95);
        emission=mix(emission,vec3(.021,.123,.125)*rib*step(.73,fract(uv.x)),wallFace);
      `:""}
      ${canvas ? 'emission*=.84+.13*sin(vEmissiveMapUv.y*16.+vEmissiveMapUv.x*5.-landmarkClock*.85);' : ''}
      ${glass ? 'emission*=.56;' : ''}
      ${bright?'emission*=1.85;':''}
      ${workshop?'ambient=ambient*vec3(1.35,1.16,.95)+diffuseColor.rgb*vec3(.16,.085,.033);':''}
      ${workshopSignal?'emission*=1.55;':''}
      ${spire?'ambient+=diffuseColor.rgb*.37;metallicRim+=vec3(.31,.065,.105)*rim;':''}
      ${freighterWindow?'emission+=vec3(.015,.37,.53)*(.65+.35*key);':''}
      ${textured?`
        float surfaceDetail=1.-smoothstep(42.,145.,length(toEye));
        if(surfaceDetail>.01){
          vec3 p=landmarkPoint*.30;
          vec3 w=pow(abs(N),vec3(3.));w/=w.x+w.y+w.z;
          vec3 tex=texture2D(detailColor,p.zy).rgb*w.x+texture2D(detailColor,p.xz).rgb*w.y+
            texture2D(detailColor,p.xy).rgb*w.z;
          vec2 grain=texture2D(detailNR,p.zy).rg*w.x+texture2D(detailNR,p.xz).rg*w.y+
            texture2D(detailNR,p.xy).rg*w.z;
          float mineral=.85+.65*dot(tex,vec3(.2126,.7152,.0722))+.21*dot(grain-.5,vec2(.7,.3));
          ambient*=mix(1.,mineral,.82*surfaceDetail);
        }
      `:''}
      float haze=1.-exp(-max(0.,length(toEye)-22.)*landmarkFade);
      vec3 form=max(outgoingLight-totalEmissiveRadiance,vec3(0.))${spillwayPaint?'*mix(.14,1.,smoothstep(.55,.88,abs(N.y)))':''};
      ${frameGold?'ambient*=vec3(1.10,1.44,.76);form*=vec3(1.02,1.25,.82);':''}
      ${freighter&&!freighterWindow?`
        vec3 p=landmarkPoint;
        float weather=sin(p.x*.35+sin(p.z*.29))*cos(p.y*.91+p.z*.23);
        float rust=smoothstep(-.18,.59,weather+.31*sin(p.z*.63+p.y*1.83));
        float edge=1.-smoothstep(.04,.14,abs(fract(p.y*.29)-.5));
        vec3 steel=vec3(.25,.33,.38);
        vec3 oxide=vec3(.49,.21,.105);
        ambient*=mix(steel,oxide,rust)*mix(.78,1.17,edge);
        form*=mix(steel,oxide,rust)*.63;
        metallicRim*=.67;
      `:''}
      outgoingLight=mix(form*.67+ambient+metallicRim,landmarkFog,.89*haze)+emission*(1.-.83*haze);
      outgoingLight*=landmarkExposure;
      #include <opaque_fragment>
    `);
  };
  material.customProgramCacheKey=()=>`raven-landmark-${[canvas,glass,textured,spire,bright,workshop,workshopSignal,freighter,freighterWindow,frameGold,spillwayPaint].map(Number).join('')}`;
}

// Solid-painted parts with the same lighting program can share one indexed
// draw. Keep independently animated pivots and textured surfaces intact.
function batchLandmark(template,level,geometry,surfaces){
  const joints=new Set((level.subnodes??[]).filter(part=>part.role.startsWith('rotate-'))
    .map(part=>template.getObjectByName(part.node)));
  const buckets=new Map();
  template.traverse(mesh=>{
    if(mesh===template||joints.has(mesh)||!mesh.isMesh||mesh.children.length||mesh.isSkinnedMesh)return;
    const m=mesh.material,g=mesh.geometry;
    if(!m.isMeshStandardMaterial||m.isMeshPhysicalMaterial||m.transparent||m.opacity!==1||m.alphaTest||
      Object.keys(m).some(key=>key.endsWith('Map')&&m[key])||m.map||
      g.attributes.color||Object.keys(g.morphAttributes).length)return;
    let pivot=mesh.parent;
    while(pivot!==template&&!joints.has(pivot))pivot=pivot.parent;
    const key=[pivot.id,m.side,m.customProgramCacheKey(),mesh.renderOrder,m.flatShading,m.depthWrite].join('/');
    if(!buckets.has(key))buckets.set(key,{pivot,parts:[]});
    buckets.get(key).parts.push(mesh);
  });
  const inverse=new T.Matrix4(),matrix=new T.Matrix4(),emission=new T.Color();
  for(const {pivot,parts} of buckets.values()){
    if(parts.length<2||parts.some(mesh=>!mesh.geometry.index||!mesh.geometry.attributes.normal))continue;
    inverse.copy(pivot.matrixWorld).invert();
    const sources=parts.map(mesh=>{
      const source=mesh.geometry,m=mesh.material,g=new T.BufferGeometry();
      g.setAttribute('position',source.attributes.position.clone());
      g.setAttribute('normal',source.attributes.normal.clone());
      g.setIndex(source.index.clone());
      matrix.multiplyMatrices(inverse,mesh.matrixWorld);
      g.applyMatrix4(matrix);
      if(matrix.determinant()<0){
        const index=g.index.array;
        for(let i=0;i<index.length;i+=3)[index[i+1],index[i+2]]=[index[i+2],index[i+1]];
      }
      const count=g.attributes.position.count;
      const tint=new Float32Array(count*3),finish=new Float32Array(count*2),glow=new Float32Array(count*3);
      emission.copy(m.emissive).multiplyScalar(m.emissiveIntensity);
      for(let i=0;i<count;i++){
        m.color.toArray(tint,i*3);emission.toArray(glow,i*3);
        finish[i*2]=m.roughness;finish[i*2+1]=m.metalness;
      }
      g.setAttribute('color',new T.BufferAttribute(tint,3));
      g.setAttribute('partFinish',new T.BufferAttribute(finish,2));
      g.setAttribute('partEmission',new T.BufferAttribute(glow,3));
      return g;
    });
    const combined=mergeGeometries(sources);
    sources.forEach(g=>g.dispose());
    if(!combined)continue;
    const source=parts[0].material,material=source.clone();
    material.color.setHex(0xffffff);material.emissive.setHex(0);material.emissiveIntensity=1;
    material.vertexColors=true;
    material.onBeforeCompile=(shader,renderer)=>{
      source.onBeforeCompile(shader,renderer);
      const varyings='varying vec2 landFinish;varying vec3 landEmission;\n';
      shader.vertexShader='attribute vec2 partFinish;attribute vec3 partEmission;\n'+varyings+
        shader.vertexShader.replace('#include <begin_vertex>',
          '#include <begin_vertex>\nlandFinish=partFinish;landEmission=partEmission;');
      shader.fragmentShader=varyings+shader.fragmentShader
        .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=landFinish.x;')
        .replace('#include <metalnessmap_fragment>','#include <metalnessmap_fragment>\nmetalnessFactor=landFinish.y;')
        .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance=landEmission;');
    };
    material.customProgramCacheKey=()=>source.customProgramCacheKey()+'-vertex-finish';
    const mesh=new T.Mesh(combined,material);
    mesh.name=pivot.name+'-painted-parts';mesh.renderOrder=parts[0].renderOrder;
    parts.forEach(part=>part.removeFromParent());
    pivot.add(mesh);geometry.add(combined);surfaces.add(material);
  }
}

export async function loadLandmarks(chapter,look,clock,detail,exposure){
  const manifest=await sceneryJSON(chapter,'manifest.json');
  const byRoot=new Map(Object.values(manifest.landmarks).map(entry=>[entry.levels.lod0.node.slice(0,-5),entry]));
  for(const key of Object.keys(landmarks[chapter-1])){
    if(!byRoot.has(key))throw new Error(`Scenery ${chapter} has no LOD pair for ${key}`);
  }
  const {scene}=await loader.loadAsync(sceneryUrl(chapter,'hd.glb'));
  const textures=new Set(),surfaces=new Set(),geometry=new Set();
  scene.traverse(mesh=>{
    if(!mesh.isMesh)return;
    geometry.add(mesh.geometry);
    surfaces.add(mesh.material);
  });
  for(const surface of surfaces){
    lightLandmark(surface,look,clock,detail,exposure);
    for(const map of [surface.map,surface.emissiveMap]){
      if(!map)continue;
      map.minFilter=T.LinearMipmapLinearFilter;
      map.magFilter=T.LinearFilter;
      map.generateMipmaps=true;
      map.needsUpdate=true;
      textures.add(map);
    }
  }

  const group=new T.Group(),instances=[];
  group.name='raven-landmarks';
  scene.updateMatrixWorld(true);
  for(const [key,placements] of Object.entries(landmarks[chapter-1])){
    const label=key.split('__')[1],entry=byRoot.get(key),levels=[entry.levels.lod0,entry.levels.lod1];
    const templates=levels.map(level=>scene.getObjectByName(level.node));
    templates.forEach((template,i)=>batchLandmark(template,levels[i],geometry,surfaces));
    const [w,h,d]=entry.dimensionsMetres;
    for(const [index,{position,yaw,pitch=0,roll=0,size,scale=[1,1,1]}] of placements.entries()){
      const node=new T.Group();
      node.name=`landmark-${label}-${index+1}`;
      node.position.fromArray(position);
      node.rotation.set(pitch,yaw,roll,'YXZ');
      node.scale.fromArray(scale).multiplyScalar(size/Math.max(w,h,d));
      const lods=templates.map(model=>model.clone()),motion=[];
      for(const [i,lod] of lods.entries()){
        if(i===0)lod.visible=false;
        node.add(lod);
        for(const [j,part] of (levels[i].subnodes??[]).entries()){
          if(!part.role.startsWith('rotate-'))continue;
          const moving=lod.getObjectByName(part.node);
          motion.push({moving,rest:moving.quaternion.clone(),
            axis:part.rotationAxis?new T.Vector3(...part.rotationAxis).normalize():up,
            speed:(.14+j*.054)*(j%2?-1:1)*(label==='broadcast-spire'?2.2:1)});
        }
      }
      group.add(node);
      const center=new T.Vector3(0,h*.43,0).multiply(node.scale).add(node.position);
      const radius=Math.hypot(w*node.scale.x,h*node.scale.y,d*node.scale.z)/2;
      const blend=opaqueDetail(lods,surfaces,'landmarkPoint');
      instances.push({key,label,node,lods,motion,center,radius,blend,
        threshold:T.MathUtils.clamp(radius*2.3,78,340),level:1,distance:0});
    }
  }

  const phase=new T.Quaternion(),nearby=[],bounds=new T.Sphere(),lastPosition=new T.Vector3(Infinity,0,0);
  let lastTime;
  function update(run,active,frusta,bossBackdrop){
    const a=run.actor;
    const time=run.flightTime??run.time,jump=lastPosition.distanceToSquared(a)>120**2;
    const dt=lastTime==null||time<lastTime||jump?.45:time-lastTime;
    lastTime=time;lastPosition.copy(a);nearby.length=0;
    const compact=Boolean(frusta)&&(chapter===1||chapter===4);
    for(const item of instances){
      const {center,radius,threshold,level}=item;
      item.distance=Math.hypot(a.x-center.x,a.y-center.y,a.z-center.z);
      item.detailRange=compact?Math.min(threshold,chapter===1?56:110):threshold;
      bounds.set(center,radius+18);
      item.node.visible=!compact||frusta.some(frustum=>frustum.intersectsSphere(bounds));
      if(item.node.visible&&item.distance<item.detailRange+22+(level===0?8:0))nearby.push(item);
    }
    nearby.sort((a,b)=>a.distance/a.threshold-b.distance/b.threshold);
    for(const info of active){info.landmark=null;info.lod=null;info.distance=Infinity;}
    const detailSlots=bossBackdrop?0:compact&&chapter===1?0:compact||chapter===3?1:2;
    for(const item of instances){
      const {blend,motion,label,distance,key,detailRange}=item;
      const priority=nearby.indexOf(item);
      item.level=priority>=0&&priority<detailSlots?0:1;
      const weight=item.level===0?lodWeight(distance,detailRange,44):0;
      blend.set(approachDetail(blend.amount.value,weight,dt));
      for(const {moving,rest,axis,speed} of motion){
        moving.quaternion.copy(rest).multiply(phase.setFromAxisAngle(axis,run.time*speed));
      }
      const info=active['ABCD'.indexOf(key[0])];
      if(distance<info.distance)Object.assign(info,{landmark:label,lod:item.level===0?'near':'far',distance});
    }
  }
  function dispose(){
    group.removeFromParent();
    for(const g of geometry)g.dispose();
    for(const surface of surfaces)surface.dispose();
    for(const texture of textures)texture.dispose();
  }
  return {group,instances,update,dispose};
}
