import * as T from 'three';
import {GLTFLoader} from '../vendor/three-addons/loaders/GLTFLoader.js';
import {approachDetail,lodMask,lodWeight} from './scenery-lod.mjs';
import {sceneryJSON,sceneryUrl} from './field-landmarks.mjs';
import {pace} from '../render/frame-budget.mjs';

const loader=new GLTFLoader();
const nearDistance=72,farDistance=228;

// Preserve glTF UVs, colors and finish across the primitives of one draw.
// The supplied kit uses opaque materials and a single UV set.
// XR-TRANSITION: a chapter's baked kit arrays are kept for the next visit to the same chapter
// (re-sortie after another chapter). Each visit wraps them in new attributes; the GPU buffers follow
// the geometry lifetime while the CPU arrays stay shared.
const bakeCache=new Map();
export const kitCache={hits:0,misses:0,bytes:0};
export function kitCacheKey(chapter,node,emissiveGain){return chapter+':'+node+':'+(emissiveGain??'auto');}
export function cachedBake(key,make){
  let entry=bakeCache.get(key);
  if(entry)kitCache.hits++;
  else{
    const g=make();kitCache.misses++;
    entry={index:g.index.array,attributes:Object.entries(g.attributes).map(([name,a])=>[name,a.array,a.itemSize])};
    kitCache.bytes+=entry.index.byteLength+entry.attributes.reduce((n,[,array])=>n+array.byteLength,0);
    bakeCache.set(key,entry);g.dispose();
  }
  const g=new T.BufferGeometry();
  for(const [name,array,size] of entry.attributes)g.setAttribute(name,new T.BufferAttribute(array,size));
  g.setIndex(new T.BufferAttribute(entry.index,1));
  return g;
}
export function bake(template,maps,emissiveGain){
  const position=[],normal=[],uv=[],base=[],emission=[],finish=[],index=[];
  const p=new T.Vector3(),n=new T.Vector3(),normalMatrix=new T.Matrix3();
  const slot=map=>map?maps.indexOf(map)+1:0;
  template.traverse(mesh=>{
    if(!mesh.isMesh)return;
    const {geometry:g,material:m,matrixWorld}=mesh;
    const offset=position.length/3;
    const color=[...m.color,slot(m.map)];
    const canvas=m.name==='gallery-wall-canvas-pixels';
    const gain=emissiveGain??(canvas?.52:m.name==='warehouse-cyan-windows'?.57:1.23);
    const light=[...m.emissive.clone().multiplyScalar(m.emissiveIntensity*gain),slot(m.emissiveMap)];
    normalMatrix.getNormalMatrix(matrixWorld);
    for(let i=0;i<g.attributes.position.count;i++){
      position.push(...p.fromBufferAttribute(g.attributes.position,i).applyMatrix4(matrixWorld));
      normal.push(...n.fromBufferAttribute(g.attributes.normal,i).applyNormalMatrix(normalMatrix));
      uv.push(g.attributes.uv.getX(i),g.attributes.uv.getY(i));
      base.push(...color);emission.push(...light);finish.push(m.metalness,m.roughness,Number(canvas));
    }
    for(let i=0;i<g.index.count;i++)index.push(offset+g.index.getX(i));
  });
  const g=new T.BufferGeometry();
  for(const [key,value,width] of [['position',position,3],['normal',normal,3],['uv',uv,2],
    ['kitBase',base,4],['kitEmission',emission,4],['kitFinish',finish,3]]){
    g.setAttribute(key,new T.Float32BufferAttribute(value,width));
  }
  g.setIndex(index);
  return g;
}

export function finishMaterial(maps,look,clock,frame,marble,warehouse,progressive=true){
  const uniforms={clock,fog:{value:new T.Color(look.fog)},falloff:{value:look.fade},
    sun:{value:new T.Vector3(...look.direction).normalize()},
    key:{value:new T.Color(marble?0xffdaaa:look.key)},sky:{value:new T.Color(look.horizon)},
    gilt:{value:new T.Color(0xfbdc45)}};
  maps.forEach((map,i)=>{uniforms[`tex${i}`]={value:map};});
  return new T.ShaderMaterial({uniforms,side:T.DoubleSide,toneMapped:false,
    defines:{...(progressive&&{DISTANCE_LOD:1}),...(frame&&{GATE_SPAN:1}),...(marble&&{MARBLE:1}),...(warehouse&&{WAREHOUSE:1})},vertexShader:`
    #ifdef DISTANCE_LOD
      attribute float lodCoverage;
      varying float coverage;
    #endif
    attribute vec4 kitBase,kitEmission;
    attribute vec3 kitFinish;
    #ifdef GATE_SPAN
      attribute vec2 opening;
    #endif
    #ifdef WAREHOUSE
      attribute vec3 roofInk;
      varying vec4 roof;
    #endif
    varying vec3 P,N,finish;
    varying vec4 base,emission;
    varying vec2 q;
    varying float winding,height;
    void main(){
      vec3 p=position,n=normal;
      #ifdef GATE_SPAN
        p.x+=clamp(p.x/15.,-1.,1.)*opening.x;
        p.y+=clamp(p.y/25.,0.,1.)*opening.y;
        if(abs(position.x)<15.)n.x/=1.+opening.x/15.;
        if(position.y<25.)n.y/=1.+opening.y/25.;
      #endif
      mat4 world=modelMatrix*instanceMatrix;
      mat3 m=mat3(world);
      winding=sign(dot(cross(m[0],m[1]),m[2]));
      N=m*(n/vec3(dot(m[0],m[0]),dot(m[1],m[1]),dot(m[2],m[2])));
      P=(world*vec4(p,1.)).xyz;
      #ifdef DISTANCE_LOD
        coverage=lodCoverage;
      #endif
      base=kitBase;emission=kitEmission;finish=kitFinish;q=uv;
      height=length(m[1])*p.y;
      #ifdef WAREHOUSE
        roof=vec4(roofInk,smoothstep(20.,27.,position.y)*smoothstep(.15,.62,normal.y));
      #endif
      gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
    }`,fragmentShader:`
    uniform vec3 fog,sun,key,sky,gilt;
    uniform float falloff,clock;
    #ifdef DISTANCE_LOD
      varying float coverage;
      ${lodMask}
    #endif
    ${maps.map((_,i)=>`uniform sampler2D tex${i};`).join('\n')}
    varying vec3 P,N,finish;
    varying vec4 base,emission;
    varying vec2 q;
    varying float winding,height;
    #ifdef WAREHOUSE
      varying vec4 roof;
    #endif
    vec3 sampleKit(float slot,vec2 dx,vec2 dy){
      ${maps.map((_,i)=>`if(abs(slot-${i+1}.)<.4)return textureGrad(tex${i},q,dx,dy).rgb;`).join('\n')}
      return vec3(1.);
    }
    void main(){
      vec2 dx=dFdx(q),dy=dFdy(q);
      #ifdef DISTANCE_LOD
        if(coverage<1. && lodNoise(P)>=coverage)discard;
      #endif
      vec3 albedo=base.rgb*sampleKit(base.a,dx,dy);
      #ifdef WAREHOUSE
        float grain=dot(albedo,vec3(.2126,.7152,.0722));
        albedo=mix(albedo,roof.rgb*(.45+2.7*grain),roof.a*.78);
      #endif
      vec3 n=normalize(N)*(gl_FrontFacing?winding:-winding);
      vec3 toEye=cameraPosition-P,eye=normalize(toEye);
      #ifdef GATE_SPAN
        vec2 panel=vec2(abs(n.x)>abs(n.z)?P.z:P.x,P.y)/vec2(6.8,4.2);
        vec2 edge=min(fract(panel),1.-fract(panel)),aa=clamp(fwidth(panel),vec2(.003),vec2(.15));
        float joint=smoothstep(.018,.018+aa.x,edge.x)*smoothstep(.022,.022+aa.y,edge.y);
        float rib=smoothstep(.052,.052+aa.x,edge.x)*(1.-smoothstep(.099,.099+aa.x,edge.x));
        vec3 steel=mix(vec3(.12,.15,.17),vec3(.20,.17,.14),.5+.5*sin(dot(floor(panel),vec2(.83,2.19))));
        float upright=1.-smoothstep(.45,.8,abs(n.y));
        albedo=mix(albedo,steel*(.57+.40*joint+.19*rib),upright*.86);
      #endif
      float keyFacing=max(0.,dot(n,sun));
      float broad=.44+.23*(n.y*.5+.5);
      float shine=pow(max(0.,dot(n,normalize(sun+eye))),mix(56.,8.,finish.y));
      float rim=pow(1.-max(0.,dot(n,eye)),3.);
      vec3 tint=mix(vec3(.034),albedo,finish.x);
      vec3 lit=albedo*(broad+key*keyFacing*.67)+tint*key*shine*.65+sky*tint*rim*.85;
      #ifdef MARBLE
        float leaf=smoothstep(.08,.30,albedo.r-albedo.b)*smoothstep(.009,.17,albedo.g-albedo.b);
        leaf*=smoothstep(.41,.49,finish.x);
        lit=mix(lit,gilt*(.30+.67*sqrt(albedo.r))*(.74+.26*keyFacing),leaf*.73);
      #endif
      lit*=.68+.32*smoothstep(0.,2.8,height);
      vec3 glow=emission.rgb*sampleKit(emission.a,dx,dy);
      #ifdef GATE_SPAN
        glow+=vec3(.024,.102,.112)*rib*step(.84,fract(panel.y))*upright;
      #endif
      glow*=mix(1.,.88+.12*sin(q.y*16.+q.x*5.-clock*.85),finish.z);
      float haze=1.-exp(-max(0.,length(toEye)-22.)*falloff);
      gl_FragColor=vec4(mix(lit,fog,.91*haze)+glow*(1.-.86*haze),1.);
      #include <colorspace_fragment>
    }`});
}

export async function loadBuildingKits(chapter,rows,look,clock){
  if(!rows)return null;
  const [manifest,{scene}]=await Promise.all([sceneryJSON(chapter,'kit-manifest.json'),loader.loadAsync(sceneryUrl(chapter,'kit.glb'))]);
  const group=new T.Group(),models=[],candidates=[],textures=new Set(),sourceSurfaces=new Set();
  const silhouette=kitSilhouetteMaterial(look);
  let lastTime,lastPosition=new T.Vector3(Infinity,0,0);
  const triangleBudget=chapter===1?54000:69000;
  group.name='raven-building-kits';
  scene.updateMatrixWorld(true);
  scene.traverse(mesh=>{if(mesh.isMesh)sourceSurfaces.add(mesh.material);});
  for(const [type,entry] of Object.entries(manifest.modules)){
    const placements=rows.filter(row=>row.module===type);
    const frame=type==='dock-gate-frame';
    const warehouse=type==='dock-warehouse';
    const levels=[entry.levels.lod0,entry.levels.lod1];
    const templates=levels.map(level=>scene.getObjectByName(level.node));
    const maps=[];
    for(const template of templates)template.traverse(mesh=>{
      if(!mesh.isMesh)return;
      for(const map of [mesh.material.map,mesh.material.emissiveMap]){
        if(!map||maps.includes(map))continue;
        map.minFilter=T.LinearMipmapLinearFilter;
        map.magFilter=T.LinearFilter;
        map.generateMipmaps=true;
        map.needsUpdate=true;
        maps.push(map);textures.add(map);
      }
    });
    const material=finishMaterial(maps,look,clock,frame,chapter===4,warehouse);
    await pace();
    const meshes=templates.map((template,i)=>{
      const g=cachedBake(kitCacheKey(chapter,levels[i].node),()=>bake(template,maps));
      g.setAttribute('lodCoverage',coverageAttribute(placements.length));
      if(frame)g.setAttribute('opening',new T.InstancedBufferAttribute(new Float32Array(2*placements.length),2).setUsage(T.DynamicDrawUsage));
      if(warehouse)g.setAttribute('roofInk',new T.InstancedBufferAttribute(new Float32Array(3*placements.length),3).setUsage(T.DynamicDrawUsage));
      const mesh=new T.InstancedMesh(g,material,placements.length);
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      mesh.name=levels[i].node;
      mesh.frustumCulled=false;
      mesh.count=0;group.add(mesh);
      return mesh;
    });
    const m=new T.Object3D(),box=new T.Box3(),transformed=new T.Box3();
    const lodBounds=meshes.map(({geometry})=>{
      geometry.computeBoundingBox();
      return geometry.boundingBox;
    });
    const instances=placements.map(row=>{
      m.position.fromArray(row.position);m.rotation.set(0,row.yaw??0,row.roll??0,'YXZ');
      m.scale.fromArray(row.scale);m.updateMatrix();
      box.makeEmpty();
      for(const local of lodBounds){
        transformed.copy(local);
        if(frame){
          const [width,height]=row.opening;
          // The authored opening keeps both stretches monotone. Warp the
          // extrema as the vertex shader does before applying the placement.
          for(const end of [transformed.min,transformed.max]){
            end.x+=T.MathUtils.clamp(end.x/15,-1,1)*width;
            end.y+=T.MathUtils.clamp(end.y/25,0,1)*height;
          }
        }
        box.union(transformed.applyMatrix4(m.matrix));
      }
      const bounds=box.getBoundingSphere(new T.Sphere()),sphere=bounds.clone();sphere.radius+=14;
      return {row,matrix:m.matrix.clone(),bounds,sphere,roof:new T.Color(row.roof??0x636775),farCost:levels[1].triangles,
        upgrade:levels[0].triangles,level:-1,cover:[0,0],distance:Infinity};
    });
    const proxy=kitSilhouettes(type,meshes[1].geometry,placements.map((row,i)=>({matrix:instances[i].matrix,opening:row.opening})),silhouette);
    group.add(proxy);
    models.push({meshes,instances,submitted:[[],[]],proxy});
  }
  scene.traverse(mesh=>{if(mesh.isMesh)mesh.geometry.dispose();});
  sourceSurfaces.forEach(surface=>surface.dispose());

  function update({actor:a,time,flightTime},frusta,bossBackdrop,partitions=[]){
    time=flightTime??time;
    const jump=lastPosition.distanceToSquared(a)>120**2;
    const dt=lastTime==null||time<lastTime||jump?.45:time-lastTime;lastTime=time;lastPosition.copy(a);
    const compact=Boolean(frusta)&&(chapter===1||chapter===4);
    candidates.length=0;
    for(const {instances} of models)for(const item of instances){
      const {position:[x,y,z],reach:authoredReach=farDistance,focus=0}=item.row;
      const reach=compact?Math.min(authoredReach,chapter===4?126:146):authoredReach;
      item.distance=Math.hypot(a.x-x,a.y-y-focus,a.z-z);
      item.near=!bossBackdrop&&item.distance<(compact?55:nearDistance+18)+(item.level===0?7:0);
      item.reach=reach;
      item.inView=!compact||frusta.some(frustum=>frustum.intersectsSphere(item.sphere));
      if(item.inView&&compact){
        // Only drop the detailed draw when a static partition covers the
        // entire fitting from the cockpit. The distant silhouette stays.
        const {center,radius}=item.bounds,depth=center.z-a.z;
        if(Math.abs(depth)>radius+3&&partitions.some(wall=>{
          const slice=(wall.z-a.z)/depth;
          if(slice<=0||slice>=1-(radius+2)/Math.abs(depth))return false;
          const margin=2+(Math.abs(wall.z-a.z)+2)*radius/(Math.abs(depth)-radius);
          const throughX=T.MathUtils.lerp(a.x,center.x,slice),throughY=T.MathUtils.lerp(a.y+a.center,center.y,slice);
          return Math.abs(throughX-wall.x)+margin<wall.w/2&&throughY-margin>wall.bottom&&throughY+margin<wall.h;
        }))item.inView=false;
      }
      const quayEdge=item.row.id.startsWith('quay-edge/');
      item.priority=item.distance-(item.level>=0?8:0)-(item.row.opening?34:0)+(quayEdge?39:0);
      if(item.inView&&item.distance<reach+28+(item.level>=0?12:0))candidates.push(item);
      item.level=-1;
    }
    candidates.sort((a,b)=>a.priority-b.priority);
    const spillway=chapter===1?T.MathUtils.smoothstep(a.z,245,282)*(1-T.MathUtils.smoothstep(a.z,530,576)):0;
    let budget=compact?(chapter===1?14500:18000):T.MathUtils.lerp(triangleBudget,16000,spillway);
    let upgrades=compact?(chapter===1?0:8000):T.MathUtils.lerp(13500,4900,spillway);
    for(const item of candidates){
      if(item.farCost>budget)continue;
      item.level=1;
      budget-=item.farCost;
      if(item.near&&item.upgrade<=upgrades&&item.upgrade<=budget){
        item.level=0;
        budget-=item.upgrade;
        upgrades-=item.upgrade;
      }
    }
    for(const {instances,proxy} of models){
      for(const item of instances){
      const detail=item.level===0?lodWeight(item.distance,nearDistance,32):0;
      const low=item.level>=0?lodWeight(item.distance,item.reach,52):0;
      item.cover[0]=approachDetail(item.cover[0],detail,dt);
      item.cover[1]=approachDetail(item.cover[1],low,dt);
      }
      setProxyCoverage(proxy,instances.map(item=>1-item.cover[1]));
    }
    for(const {meshes,instances,submitted} of models)for(const [level,mesh] of meshes.entries()){
      const previous=submitted[level],opening=mesh.geometry.getAttribute('opening'),roofInk=mesh.geometry.getAttribute('roofInk');
      const coverage=mesh.geometry.getAttribute('lodCoverage');
      let count=0,changed=false,fadeChanged=false;
      for(const item of instances){
        const weight=item.cover[level];
        if(!item.inView||weight<=0||level===1&&item.cover[0]>=1)continue;
        if(Math.abs(coverage.getX(count)-weight)>1e-5){coverage.setX(count,weight);fadeChanged=true;}
        if(previous[count]!==item){
          mesh.setMatrixAt(count,item.matrix);
          if(opening)opening.setXY(count,...item.row.opening);
          if(roofInk)roofInk.setXYZ(count,item.roof.r,item.roof.g,item.roof.b);
          previous[count]=item;changed=true;
        }
        count++;
      }
      previous.length=mesh.count=count;
      mesh.visible=count>0;
      if(fadeChanged)coverage.needsUpdate=true;
      if(changed){
        mesh.instanceMatrix.needsUpdate=true;
        if(opening)opening.needsUpdate=true;
        if(roofInk)roofInk.needsUpdate=true;
      }
    }
  }
  function dispose(){
    group.removeFromParent();
    silhouette.dispose();
    for(const {meshes,proxy} of models){
      proxy.geometry.dispose();proxy.dispose();
      meshes[0].material.dispose();
      for(const mesh of meshes){mesh.geometry.dispose();mesh.dispose();}
    }
    textures.forEach(map=>map.dispose());
  }
  return {group,update,dispose};
}

export const coverageAttribute=count=>new T.InstancedBufferAttribute(new Float32Array(count),1).setUsage(T.DynamicDrawUsage);

// Distant kit batches retain their large forms using a handful of opaque faces.
export function kitSilhouettes(type,geometry,rows,material){
  geometry.computeBoundingBox();
  const {min,max}=geometry.boundingBox,center=geometry.boundingBox.getCenter(new T.Vector3());
  const dims=geometry.boundingBox.getSize(new T.Vector3());
  const span=/gate-frame|gantry|arcade/.test(type),pole=type==='highway-light-pole';
  const matrix=new T.Matrix4(),part=new T.Matrix4(),q=new T.Quaternion(),position=new T.Vector3(),scale=new T.Vector3();
  const n=span?3:pole?2:1;
  const shape=type==='boost-ring'?new T.TorusGeometry(.43,.07,4,12):new T.BoxGeometry(1,1,1);
  const batch=new T.InstancedMesh(shape,material,rows.length*n);
  batch.name=type+'-silhouettes';
  batch.userData.partsPerInstance=n;
  const cover=coverageAttribute(rows.length*n);cover.array.fill(1);
  shape.setAttribute('lodCoverage',cover);
  let index=0;
  for(const row of rows){
    const [width=0,height=0]=row.opening??[];
    const w=dims.x+width*2,h=dims.y+height,y=center.y+height/2;
    const add=(x,y,z,a,b,c)=>{
      part.compose(position.set(x,y,z),q,scale.set(a,b,c));
      batch.setMatrixAt(index++,matrix.multiplyMatrices(row.matrix,part));
    };
    if(span){
      const pier=Math.min(w*.18,7),header=Math.min(h*.28,8);
      for(const side of [-1,1])add(center.x+side*(w-pier)*.5,y,center.z,pier,h,dims.z);
      add(center.x,max.y+height-header*.5,center.z,Math.max(1,w-2*pier),header,dims.z);
    }else if(pole){
      const shaft=Math.min(1,dims.x*.30);
      add(min.x+shaft*.5,center.y,center.z,shaft,dims.y,shaft);
      add(center.x,max.y-.5,center.z,dims.x,1,dims.z);
    }else add(center.x,y,center.z,w,h,dims.z);
  }
  batch.computeBoundingSphere();
  return batch;
}

export function kitSilhouetteMaterial(look){
  const ink=new T.Color(look.fog).lerp(new T.Color(look.ground),.68);
  return new T.ShaderMaterial({toneMapped:false,polygonOffset:true,polygonOffsetFactor:2,polygonOffsetUnits:2,
    uniforms:{ink:{value:ink},fog:{value:new T.Color(look.fog)},fade:{value:look.fade}},vertexShader:`
    attribute float lodCoverage;
    varying float coverage;
    varying vec3 world;
    void main(){
      coverage=lodCoverage;
      world=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;
      gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
    }`,fragmentShader:`
    varying float coverage;
    varying vec3 world;
    uniform vec3 ink,fog;
    uniform float fade;
    ${lodMask}
    void main(){
      if(coverage<1. && lodNoise(world)<1.-coverage)discard;
      float haze=1.-exp(-length(cameraPosition-world)*fade);
      gl_FragColor=vec4(mix(ink,fog,haze),1.);
      #include <colorspace_fragment>
    }`});
}

export function setProxyCoverage(mesh,weights){
  const attr=mesh.geometry.getAttribute('lodCoverage'),pieces=mesh.userData.partsPerInstance;
  let changed=false;
  for(let i=0;i<weights.length;i++)for(let j=0;j<pieces;j++){
    const index=i*pieces+j,weight=weights[i];
    if(Math.abs(attr.getX(index)-weight)>1e-5){attr.setX(index,weight);changed=true;}
  }
  if(changed)attr.needsUpdate=true;
}
