import * as T from 'three';

// TURRET-VISUAL: the emplacement family TA (twin short barrels), TB (launcher) and TC (long barrel).
// Each species is three rigid parts (base / yaw / pitch) at authored LODs that share one external atlas pair.
// The GLBs are read directly (geometry and empties only) so the atlas is fetched once per species.
export const turretSpecies=['TA','TB','TC'];
const kitRoot=new URL('../../assets/models/turrets/',import.meta.url);
// Shipped LODs per species: the emplacement contract allows LOD1 everywhere and LOD2 only for the ER sniper (TC).
export const turretLods={TA:[0,1],TB:[0,1],TC:[0,1,2]};
export const turretFiles=()=>turretSpecies.flatMap(s=>[s+'-basecolor.jpg',s+'-orm.jpg',
  ...['base','yaw','pitch'].flatMap(part=>turretLods[s].map(lod=>`${s}_${part}_LOD${lod}.glb`))]);
// Emplacement kind -> model look. Laser and sniper share TC and differ by lens and muzzle light.
export const emplacementLooks={
  EG:{species:'TA',muzzle:0xffc46a,lens:null,label:'기관포'},
  EF:{species:'TA',muzzle:0xd4c2ff,lens:null,label:'근접신관'},
  ES:{species:'TB',muzzle:0xffb066,lens:null,label:'미사일'},
  EM:{species:'TB',muzzle:0xffb066,lens:null,label:'유탄'},
  EL:{species:'TC',muzzle:0x86f3ff,lens:0x7fe9ff,label:'레이저'},
  ER:{species:'TC',muzzle:0xfff1dc,lens:0xffe2c4,label:'저격'},
};
const lampAmber=0xffa63a,lampRed=0xff3b30;

// A spec rendered with a turret model: emplacements (grade), an explicit stage hint (turretModel), or the
// chapter 7/8 `model:'turret'` hulls. Returns {species,scale,lens,muzzle} or null.
export function turretLook(spec,type){
  if(!spec)return null;
  if(spec.grade==='emplacement'){
    const look=emplacementLooks[type]??{species:spec.model,muzzle:0xffc46a,lens:null};
    return turretSpecies.includes(look.species)?{...look,scale:1,legacy:false}:null;
  }
  const species=spec.turretModel??(spec.model==='turret'?'TA':turretSpecies.includes(spec.model)?spec.model:null);
  if(!species)return null;
  return {species,scale:T.MathUtils.clamp((spec.radius??2.45)/2.45,.6,1.3),lens:spec.turretLens??null,
    muzzle:spec.turretMuzzle??0xffc46a,legacy:true};
}
export const turretModelId=(spec,type)=>{const look=turretLook(spec,type);return look?'turret:'+look.species:null;};
export const isTurretModel=model=>typeof model==='string'&&model.startsWith('turret:');

function readAccessor(json,bin,index){
  const a=json.accessors[index],view=json.bufferViews[a.bufferView];
  const size={SCALAR:1,VEC2:2,VEC3:3,VEC4:4}[a.type];
  const Type={5126:Float32Array,5125:Uint32Array,5123:Uint16Array,5121:Uint8Array}[a.componentType];
  if(!size||!Type)throw new Error('turret GLB: unsupported accessor');
  const offset=(view.byteOffset??0)+(a.byteOffset??0),bytes=Type.BYTES_PER_ELEMENT;
  const stride=view.byteStride??size*bytes;
  if(stride===size*bytes)return new Type(bin.slice(offset,offset+a.count*size*bytes));
  const out=new Type(a.count*size),source=new DataView(bin);
  const read={5126:'getFloat32',5125:'getUint32',5123:'getUint16',5121:'getUint8'}[a.componentType];
  for(let i=0;i<a.count;i++)for(let k=0;k<size;k++)out[i*size+k]=source[read](offset+i*stride+k*bytes,true);
  return out;
}
export function parseTurretGLB(buffer){
  const head=new DataView(buffer);
  if(head.getUint32(0,true)!==0x46546c67)throw new Error('turret GLB: bad magic');
  const jsonLength=head.getUint32(12,true);
  const json=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,20,jsonLength)));
  const binStart=20+jsonLength+8,bin=buffer.slice(binStart,binStart+head.getUint32(20+jsonLength,true));
  const node=json.nodes.find(n=>n.mesh!=null);
  if(node.rotation||node.scale||node.matrix)throw new Error('turret GLB: transformed mesh node');
  const primitive=json.meshes[node.mesh].primitives[0],geometry=new T.BufferGeometry();
  const attribute=(name,key,size)=>{if(primitive.attributes[key]!=null)geometry.setAttribute(name,new T.BufferAttribute(readAccessor(json,bin,primitive.attributes[key]),size));};
  attribute('position','POSITION',3);attribute('normal','NORMAL',3);attribute('uv','TEXCOORD_0',2);
  if(primitive.indices!=null)geometry.setIndex(new T.BufferAttribute(readAccessor(json,bin,primitive.indices),1));
  if(node.translation)geometry.translate(...node.translation);
  geometry.computeBoundingSphere();
  const empties={};
  for(const child of node.children??[]){
    const n=json.nodes[child];if(n.mesh!=null)continue;
    const [x,y,z]=n.translation??[0,0,0],o=node.translation??[0,0,0];
    empties[n.name]=new T.Vector3(x+o[0],y+o[1],z+o[2]);
  }
  for(const n of json.nodes)if(n.mesh==null&&!empties[n.name]&&!json.nodes.some(p=>p.children?.includes(json.nodes.indexOf(n))))
    empties[n.name]=new T.Vector3(...(n.translation??[0,0,0]));
  return {geometry,empties,triangles:(geometry.index?geometry.index.count:geometry.attributes.position.count)/3};
}

// Shared shading. Night silhouettes read from a moonlit rim on the upper faces and a low-frequency sky
// reflection (bare metal reflects, paint stays matte). Wrecks are scorched: darker, rougher, no sky.
export const turretShade={rim:{value:new T.Color(0x9fb7d6)},rimStrength:{value:.35},sky:{value:new T.Color(0x6f8aa6)},
  ground:{value:new T.Color(0x1d232b)},reflect:{value:.55}};
function shadeTurret(material,wreck){
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{turretRim:turretShade.rim,turretRimStrength:turretShade.rimStrength,
      turretSky:turretShade.sky,turretGround:turretShade.ground,turretReflect:turretShade.reflect});
    shader.fragmentShader='uniform vec3 turretRim,turretSky,turretGround;uniform float turretRimStrength,turretReflect;\n'+
      shader.fragmentShader.replace('#include <opaque_fragment>',`
        vec3 turretView=normalize(vViewPosition);
        float turretFacing=clamp(dot(normal,turretView),0.,1.);
        vec3 turretWorld=inverseTransformDirection(normal,viewMatrix);
        vec3 turretOut=inverseTransformDirection(reflect(-turretView,normal),viewMatrix);
        ${wreck?`outgoingLight*=.66;
        outgoingLight+=turretRim*pow(1.-turretFacing,3.)*smoothstep(-.1,.8,turretWorld.y)*turretRimStrength*.35;`:`
        vec3 turretTint=mix(turretGround,turretSky,smoothstep(-.25,.85,turretOut.y));
        vec3 turretCoat=mix(vec3(.035+pow(1.-turretFacing,3.)*.16),diffuseColor.rgb,metalnessFactor);
        outgoingLight+=turretTint*turretCoat*(1.-.72*roughnessFactor)*turretReflect;
        outgoingLight+=turretRim*pow(1.-turretFacing,2.6)*smoothstep(-.15,.75,turretWorld.y)*turretRimStrength;`}
        #include <opaque_fragment>`);
  };
  material.customProgramCacheKey=()=>'raven-turret-'+(wreck?'wreck':'live');
  return material;
}
function speciesMaterials(color,orm){
  const live=new T.MeshStandardMaterial({map:color,roughnessMap:orm,metalnessMap:orm,roughness:1,metalness:1});
  live.name='raven-turret';shadeTurret(live,false);
  const wreck=new T.MeshStandardMaterial({map:color,roughness:.92,metalness:.2,color:0x857a70});
  wreck.name='raven-turret-wreck';shadeTurret(wreck,true);
  return {live,wreck};
}

let kit=null,kitPending=null;
export const turretKitReady=()=>Boolean(kit);
// Tests (Node) install a kit built from the GLB bytes without textures.
export function useTurretKit(value){kit=value;kitPending=null;}
export const turretKit=()=>kit;
// Load every shipped part once. The promise resolves to the kit or null (rigs then use the fallback shapes).
export function loadTurretKit(fetcher=globalThis.fetch){
  if(kit)return Promise.resolve(kit);
  if(kitPending)return kitPending;
  const textures=new T.TextureLoader();
  const texture=(name,srgb)=>textures.loadAsync(new URL(name,kitRoot).href).then(t=>{
    t.flipY=false;t.colorSpace=srgb?T.SRGBColorSpace:T.NoColorSpace;t.anisotropy=4;return t;});
  kitPending=Promise.all(turretSpecies.map(async species=>{
    const [color,orm,...parts]=await Promise.all([texture(species+'-basecolor.jpg',true),texture(species+'-orm.jpg',false),
      ...['base','yaw','pitch'].flatMap(part=>turretLods[species].map(lod=>fetcher(new URL(`${species}_${part}_LOD${lod}.glb`,kitRoot).href)
        .then(r=>{if(!r.ok)throw new Error('turret '+r.status);return r.arrayBuffer();}).then(parseTurretGLB)
        .then(model=>({part,lod,...model}))))]);
    const entry={species,materials:speciesMaterials(color,orm),textures:[color,orm],parts:{base:[],yaw:[],pitch:[]}};
    for(const p of parts)entry.parts[p.part][p.lod]=p;
    return [species,entry];
  })).then(rows=>{kit=Object.fromEntries(rows);return kit;}).catch(error=>{console.warn('Turret kit:',error.message);kitPending=null;return null;});
  return kitPending;
}
// Upload the atlases under the loading cover so the first turret in view costs nothing.
export function warmTurretKit(renderer){
  if(!kit||!renderer)return;
  for(const entry of Object.values(kit))for(const t of entry.textures)renderer.initTexture?.(t);
}

const fallbackMaterial=new T.MeshStandardMaterial({color:0x3a434c,roughness:.7,metalness:.35});
function fallbackParts(){
  const base=new T.CylinderGeometry(1.3,1.37,.68,12).translate(0,.34,0);
  const yaw=new T.BoxGeometry(2,1.5,2.2).translate(0,.75,.2);
  const pitch=new T.CylinderGeometry(.14,.16,2,8).rotateX(Math.PI/2).translate(0,0,-1);
  return {base:[{geometry:base,empties:{mount_yaw:new T.Vector3(0,.68,0)}}],
    yaw:[{geometry:yaw,empties:{mount_pitch:new T.Vector3(0,1.05,-.4),lamp_L:new T.Vector3(-.4,1.3,-.9),lamp_R:new T.Vector3(.4,1.3,-.9)}}],
    pitch:[{geometry:pitch,empties:{muzzle:new T.Vector3(0,0,-2)}}]};
}

// A rig object in the shape the battle view expects (root/body, empty limb lists, no jets).
export function makeTurretRig(look){
  const entry=kit?.[look.species],parts=entry?.parts??fallbackParts();
  const live=entry?.materials.live??fallbackMaterial,wreck=entry?.materials.wreck??fallbackMaterial;
  const root=new T.Group();root.name='turret-'+look.species;
  const lods=[];
  const level=(group,list,name)=>list.forEach((p,i)=>{
    if(!p)return;
    const mesh=new T.Mesh(p.geometry,live);mesh.name=`${name}-LOD${i}`;mesh.visible=i===0;
    group.add(mesh);(lods[i]??=[]).push(mesh);
  });
  const scaled=new T.Group();scaled.scale.setScalar(look.scale??1);root.add(scaled);
  level(scaled,parts.base,'base');
  const yawMount=parts.base.find(Boolean).empties.mount_yaw??new T.Vector3(0,.68,0);
  const yaw=new T.Group();yaw.name='turret-yaw';yaw.position.copy(yawMount);scaled.add(yaw);
  level(yaw,parts.yaw,'yaw');
  const yawEmpties=parts.yaw.find(Boolean).empties;
  const pitch=new T.Group();pitch.name='turret-pitch';pitch.position.copy(yawEmpties.mount_pitch??new T.Vector3(0,1,-.4));yaw.add(pitch);
  const recoil=new T.Group();recoil.name='turret-recoil';pitch.add(recoil);
  level(recoil,parts.pitch,'pitch');
  const muzzles=Object.entries(parts.pitch.find(Boolean).empties).filter(([name])=>name.startsWith('muzzle'))
    .sort(([a],[b])=>a.localeCompare(b)).map(([name,p])=>{const o=new T.Object3D();o.name=name;o.position.copy(p);recoil.add(o);return o;});
  const lamps=['lamp_L','lamp_R'].filter(n=>yawEmpties[n]).map(n=>{const o=new T.Object3D();o.name=n;o.position.copy(yawEmpties[n]);yaw.add(o);return o;});
  const yawTop=parts.yaw.find(Boolean).geometry;yawTop.computeBoundingBox();
  // Pop-up cover: the yaw housing sinks into the base ring until only its roof caps the ring.
  const sink=Math.max(0,yawTop.boundingBox.max.y-.28);
  return {root,body:root,arms:[],legs:[],rotors:[],walkers:[],nozzles:[],liftNozzles:[],exhaustPorts:[],waistClass:null,
    turret:{look,species:look.species,yaw,pitch,recoil,scaled,lods,muzzles,lamps,mountY:yawMount.y,sink,live,wreck,
      lod:0,fired:-Infinity,firedFlash:0,lamp:null,charge:null,cover:1,wrecked:false}};
}

const lodFor=(t,distance,hint)=>{
  const levels=t.lods.length-1,max=Math.min(levels,hint?.max??1),edges=hint?.distances??[160];
  let lod=0;
  for(let i=0;i<edges.length&&i<max;i++){
    // Hysteresis: switch out at the edge, back in 8 % closer.
    const edge=edges[i]*(t.lod>i?.92:1);
    if(distance>edge)lod=i+1;
  }
  return Math.min(lod,max);
};
function showLod(t,lod){
  if(t.lod===lod)return;
  t.lods.forEach((meshes,i)=>{for(const m of meshes)m.visible=i===lod;});
  t.lod=lod;
}

// Pose from the emplacement contract (`run.emplacements` row) or, for the legacy turret hulls, from the body.
// `state` is the contract row (or null), `shot` the announced shot of this source (or null).
export function poseTurret(rig,body,time,dt,state=rig.turretState,shot=rig.turretShot){
  const t=rig.turret,root=rig.root,look=t.look;
  const destroyed=Boolean(state?.destroyed||body.hp<=0);
  root.position.set(body.x,body.y,body.z);
  let baseYaw,yaw,pitch,cover=1,awake,aiming;
  if(state){
    baseYaw=state.baseYaw;yaw=state.yaw;pitch=state.pitch;cover=state.coverOpen;awake=state.awake;aiming=state.aiming;
  }else{
    // Legacy turrets keep the base fixed (the chapter's hint or north) and turn the housing toward the pilot.
    baseYaw=rig.turretBaseYaw??0;yaw=body.yaw??0;
    const target=body.aim?.point??rig.turretTarget;
    pitch=target?Math.atan2(target.y-(body.y+(body.center??2)),Math.hypot(target.x-body.x,target.z-body.z)):0;
    pitch=T.MathUtils.clamp(pitch,-5*Math.PI/180,60*Math.PI/180);
    aiming=Boolean(body.aim);awake=aiming||Boolean(rig.turretAwake);
  }
  root.rotation.set(0,-baseYaw,0);
  t.yaw.rotation.y=-(yaw-baseYaw);
  // TURRET-PLACE: the wall bracket is built along world ±x; keep it on the wall whatever the base yaw.
  if(t.bracket)t.bracket.rotation.y=baseYaw;
  // Ease toward the commanded pitch so a legacy aim change never snaps the barrel.
  const pitchGoal=destroyed?-.16:pitch;
  t.pitch.rotation.x=t.pitch.rotation.x+(pitchGoal-t.pitch.rotation.x)*(1-Math.exp(-(state?30:9)*dt));
  t.cover=cover;
  t.yaw.position.y=t.mountY-(1-cover)*t.sink;
  // Recoil: the pitch group slides back 22 cm and returns over .32 s.
  const kick=Math.max(0,1-(time-t.fired)/.32);
  t.recoil.position.z=.22*kick*kick;
  t.firedFlash=Math.max(0,1-(time-t.fired)/.09);
  showLod(t,lodFor(t,rig.turretDistance??0,state?.lodHint??(look.legacy?{max:1,distances:[160]}:null)));
  if(destroyed!==t.wrecked){
    t.wrecked=destroyed;
    for(const meshes of t.lods)for(const m of meshes)m.material=destroyed?t.wreck:t.live;
  }
  if(destroyed){
    // Scorched wreck: the housing slumps on its ring, lamps dark.
    t.yaw.rotation.z=.11;t.yaw.position.y=t.mountY-.22;t.lamp=null;t.charge=null;return;
  }
  t.yaw.rotation.z=0;
  // Lamps: dormant off; awake amber; aiming amber pulse; a telegraphed shot at the pilot blinks red (6 Hz).
  if(!awake||cover<1)t.lamp=null;
  else if(shot)t.lamp={color:lampRed,power:shot.blink?(shot.grade==='critical'?1:shot.grade==='heavy'?.86:.7):.16,danger:true};
  else if(aiming)t.lamp={color:lampAmber,power:.78+.22*Math.cos(time*Math.PI*8),danger:false};
  else t.lamp={color:lampAmber,power:.5,danger:false};
  // Charge light at the muzzle: the EL laser swells through its wind-up; the ER sniper shows a scope glint.
  t.charge=null;
  if(shot&&(shot.kind==='laser'||shot.kind==='sniperFast'||shot.kind==='sniperHeavy')){
    const span=Math.max(.05,time-shot.start+shot.remaining),progress=T.MathUtils.clamp((time-shot.start)/span,0,1);
    t.charge={color:look.muzzle,size:shot.kind==='laser'?.35+1.55*progress*progress:.3+.6*progress,power:.45+.55*progress,
      flicker:shot.locked&&!shot.blink};
  }else if(awake&&look.lens&&cover>=1)t.charge={color:look.lens,size:.24,power:.35,flicker:false};
}

// A wall bracket for a turret hung inside a shaft (chapter hint `turretMount:{wall}`: the wall plane at |x| = wall).
const bracketMaterial=new T.MeshStandardMaterial({color:0x2c3238,roughness:.62,metalness:.55});
bracketMaterial.name='raven-turret-bracket';
export function ensureTurretMount(rig,mount,body){
  const t=rig.turret;
  if(!mount||t.bracket)return t.bracket??null;
  const side=Math.sign(body.x)||1,reach=Math.max(1.2,mount.wall-Math.abs(body.x)),scale=t.look.scale??1;
  const parts=[new T.BoxGeometry(2.9,.34,2.9).translate(0,-.17,0),
    new T.BoxGeometry(reach/scale,.62,.9).translate(side*reach/scale/2,-.5,0),
    new T.BoxGeometry(.5,1.0,.9).translate(side*reach/scale*.62,-1.05,0).rotateZ(0),
    new T.BoxGeometry(.3,2.6,2.2).translate(side*(reach/scale-.15),-.6,0)];
  const geometry=mergeBoxes(parts);
  t.bracket=new T.Mesh(geometry,bracketMaterial);t.bracket.name='turret-wall-bracket';t.scaled.add(t.bracket);
  return t.bracket;
}
function mergeBoxes(list){
  const position=[],normal=[],index=[];let offset=0;
  for(const g of list){
    const geo=g.index?g:g;position.push(...geo.attributes.position.array);normal.push(...geo.attributes.normal.array);
    for(const i of geo.index.array)index.push(i+offset);offset+=geo.attributes.position.count;geo.dispose();
  }
  const out=new T.BufferGeometry();out.setAttribute('position',new T.Float32BufferAttribute(position,3));
  out.setAttribute('normal',new T.Float32BufferAttribute(normal,3));out.setIndex(index);out.computeBoundingSphere();return out;
}

const worldPoint=new T.Vector3();
// Lamp and muzzle glows as additive flares (no extra draw call). Night raises lamp size.
export function drawTurretGlows(view,rig,night){
  const t=rig.turret;
  if(!rig.root.visible)return;
  rig.root.updateWorldMatrix(true,true);
  const scale=t.look.scale??1;
  if(t.lamp){
    const size=(.42+.34*night)*scale*(.55+.45*t.lamp.power);
    for(const lamp of t.lamps){
      worldPoint.setFromMatrixPosition(lamp.matrixWorld);
      view.flares.add(worldPoint.x,worldPoint.y,worldPoint.z,size,size,1,scaleColor(t.lamp.color,t.lamp.power),view.facing);
    }
  }
  const muzzle=t.muzzles[0];
  if(muzzle&&t.charge&&!(t.charge.flicker&&Math.floor(view.time*12)%2)){
    worldPoint.setFromMatrixPosition(muzzle.matrixWorld);
    const size=t.charge.size*scale;
    view.flares.add(worldPoint.x,worldPoint.y,worldPoint.z,size,size,1,scaleColor(t.charge.color,t.charge.power),view.facing);
  }
  if(t.firedFlash>0)for(const m of t.muzzles){
    worldPoint.setFromMatrixPosition(m.matrixWorld);
    const size=(.55+.75*t.firedFlash)*scale;
    view.flares.add(worldPoint.x,worldPoint.y,worldPoint.z,size,size,1,scaleColor(t.look.muzzle,t.firedFlash),view.facing);
  }
}
const ink=new T.Color();
function scaleColor(hex,power){return ink.setHex(hex).multiplyScalar(Math.max(0,Math.min(1.2,power)));}
export function turretMuzzleWorld(rig,target=new T.Vector3()){
  const m=rig.turret.muzzles[0];
  if(!m)return null;
  rig.root.updateWorldMatrix(true,true);
  return target.setFromMatrixPosition(m.matrixWorld);
}
export function turretTriangles(rig){
  let n=0;
  for(const m of rig.turret.lods[rig.turret.lod]??[]){const g=m.geometry;n+=(g.index?g.index.count:g.attributes.position.count)/3;}
  return n;
}
