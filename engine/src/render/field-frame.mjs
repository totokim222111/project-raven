// Rigid modular airframe. Joint-local plate data are common between battle and
// berth. A slot submits one indexed batch, even with animated left/right limbs.
import * as T from 'three';
import {node,addBatch,Batch} from './geometry.mjs';
import {cannonStance} from '../engine/firing-stance.mjs';
import {exhaustSocket} from './workshop.mjs';
import {ravenRack} from './raven-frame.mjs';
import {loadFinishAtlas,armorBevels} from './semireal-finish.mjs';
import {plateDesign,addDress,outlet} from './panel-kits.mjs';
import {paintFrame,frameSurface} from './field-surface.mjs';
import {isStandaloneXR} from './xr-budget.mjs';

const v=(...p)=>new T.Vector3(...p),M=()=>new T.Matrix4();
const slots=['head','core','arms','legs','booster'];
const upper=['upper.R','lower.R','hand.R','upper.L','lower.L','hand.L'];
const lower=['thigh.R','shin.R','foot.R','thigh.L','shin.L','foot.L'];
export const fieldJoints=['head','core','pelvis',...upper,...lower,...lower.map(k=>'rear.'+k)];
const ids=new Map(fieldJoints.map((k,i)=>[k,i]));
const joints={head:['head'],core:['core','pelvis','guard'],arms:upper,legs:lower,booster:[]};
const textures={},prism={},tables=new Map(),meshes=new Map();
const url=file=>new URL('../../assets/flight/'+file,import.meta.url).href;
// Keep successful resources shared. If a request failed, an arena reselect or
// a later sortie may retry just that resource, even without a page reload.
const pending=new Map();
function request(key,load){
  if(!pending.has(key))pending.set(key,load().catch(error=>{pending.delete(key);throw error;}));
  return pending.get(key);
}
export function parseFrame(data){
  const bytes=new DataView(data).getUint32(0,true);
  const head=JSON.parse(new TextDecoder().decode(new Uint8Array(data,4,bytes)));
  for(const [name,item] of Object.entries(head.parts)){
    const offset=4+bytes+item.offset;
    item.values=new Int16Array(data,offset,8*item.vertex);
    item.triangles=new Uint16Array(data,offset+16*item.vertex,item.indices);
    if(!ids.has(item.joint)||item.indices%3||!item.vertex)throw Error('Invalid plate '+name);
  }
  return head;
}
async function loadTable(tier,family='legacy'){
  const r=await fetch(url(family+'-'+tier+'.bin'));
  if(!r.ok)throw Error('Airframe '+r.status);
  tables.set(family+'/'+tier,parseFrame(await r.arrayBuffer()));
}
async function map(key,name,atlas=textures){
  const t=await new T.TextureLoader().loadAsync(url(name));
  t.flipY=false;t.anisotropy=key==='color'?4:2;
  t.colorSpace=key==='color'||key==='mobile'?T.SRGBColorSpace:T.NoColorSpace;
  t.name='LD-'+key;t.needsUpdate=true;atlas[key]=t;
}
function pack(family,tier){
  return request(family+'/'+tier,()=>loadTable(tier,family));
}
function paint(key,name,atlas){
  return request(name,()=>map(key,name,atlas));
}
export function prepareFieldFrame(hi=!/Android|OculusBrowser|Mobile/i.test(globalThis.navigator?.userAgent??'')){
  const jobs=[pack('legacy','flight'),paint('mobile','steel-mobile.webp',textures)];
  if(hi){
    jobs.push(pack('legacy','hangar'),paint('color','steel.jpg',textures),
      paint('surface','steel-surface.webp',textures),paint('normal','steel-normal.webp',textures));
    if(typeof document!=='undefined')jobs.push(request('finish',async()=>{
      const {finish,cube}=await loadFinishAtlas();Object.assign(textures,{finish,cube});
    }));
  }
  return Promise.all(jobs);
}
export async function prepareOpposition(hi,includeSpark=false){
  const list=[prepareFieldFrame(hi),pack('legacy','patrol')];
  if(includeSpark){
    list.push(pack('spark','flight'),pack('spark','patrol'),paint('mobile','prism-mobile.webp',prism));
    if(hi)list.push(pack('spark','hangar'),paint('color','prism.jpg',prism),
      paint('normal','prism-normal.webp',prism),paint('surface','prism-surface.webp',prism));
  }
  await Promise.all(list);
  if(hi&&includeSpark)Object.assign(prism,{finish:textures.finish,cube:textures.cube});
}
export const frameReady=(family='legacy')=>!!((family==='spark'?prism:textures).mobile&&tables.has(family+'/flight'));
export const frameLevelReady=(family,tier)=>tables.has(family+'/'+tier)&&(tier!=='hangar'||!!(family==='spark'?prism:textures).normal);
export function levelFor(renderer,quality){
  return !(renderer?.xr?.isPresenting&&isStandaloneXR())&&quality!=='low'&&tables.has('legacy/hangar')&&textures.normal?'hangar':'flight';
}
// Unit scales are in metres, positions are relative to the relevant hinge.
// Project the local segment axis onto the mount span and keep the cross section.
function segment(from,to,width,depth){
  const start=from.clone().normalize(),end=to.clone().normalize();
  const k=to.length()/from.length();
  const q=new T.Quaternion().setFromUnitVectors(start,end);
  const result=M().makeRotationFromQuaternion(q);
  const basis=v(0,0,1),x=start.clone().cross(basis).normalize(),z=x.clone().cross(start).normalize();
  const axes=M().makeBasis(x,start,z);
  return result.multiply(axes).multiply(M().makeScale(width,k,depth)).multiply(axes.transpose());
}
const next={pelvis:'core',core:'head',upper:'lower',lower:'hand',thigh:'shin',shin:'foot'};
function pieceMap(head,rig,part,design,rear){
  const name=part.joint,k=name.split('.')[0],suffix=name.slice(k.length);
  const anchor=v(...head.pivots[name]);
  const width=design.width,depth=design.depth,spark=rig.family==='spark';
  let basis=M();
  if(k==='head')basis.makeScale(3.86*width,3.78*design.height,4.22*depth);
  else if(k==='hand')basis.makeScale(3.92,3.88,3.93);
  else if(k==='foot')basis.makeScale(4.18*width,rig.footHeight/anchor.y,4.28*depth);
  else{
    const child=next[k]+suffix;
    const diff=v(...head.pivots[child]).sub(anchor);
    const end=rig.bones[(rear?'rear.':'')+child].position.clone();
    if(k==='pelvis'||k==='core')end.sub(rig.bones[name].position);
    const scale=k==='core'?4.81:k==='pelvis'?4.38:k==='upper'?4.47:4.16;
    basis=segment(diff,end,(spark?4.22:scale)*width,4.11*depth);
  }
  if(k==='head')anchor.z-=.004;
  return basis.multiply(M().makeTranslation(-anchor.x,-anchor.y,-anchor.z));
}
function buildModule(rig,slot,id,tier){
  const spark=rig.family==='spark'&&slot!=='booster';
  const design=spark?{family:'biped',height:1,width:1,depth:1}:plateDesign(slot,id);
  const key=[rig.family,tier,slot,id??'',slot==='legs'?design.family:'',rig.short?1:0].join('/');
  if(meshes.has(key))return meshes.get(key);
  const head=tables.get(rig.family+'/'+tier),p=[],n=[],uv=[],pin=[],indices=[],colors=[],lit=[];
  const vertex=v(),normal=v(),nm=new T.Matrix3(),world=M();
  function begin(name,local=M()){
    const i=ids.get(name);
    const origin=rig.bind[i];
    world.multiplyMatrices(origin,local);nm.getNormalMatrix(world);
    return i;
  }
  function push(joint,x,y,z,nx,ny,nz,u,w,r,g,b,light){
    vertex.set(x,y,z).applyMatrix4(world);normal.set(nx,ny,nz).applyMatrix3(nm).normalize();
    p.push(vertex.x,vertex.y,vertex.z);n.push(normal.x,normal.y,normal.z);uv.push(u,w);
    pin.push(joint);colors.push(r,g,b);lit.push(light);
  }
  const sides=slot==='legs'&&design.family==='quad'?[false,true]:[false];
  if(!design.cover)for(const rear of sides)for(const name of joints[slot]){
    const part=head.parts[name],q=part.values;
    const joint=begin((rear?'rear.':'')+part.joint,pieceMap(head,rig,part,design,rear));
    const offset=pin.length;
    for(let i=0;i<q.length;i+=8)
      push(joint,q[i]/32767,q[i+1]/32767,q[i+2]/32767,q[i+3],q[i+4],q[i+5],q[i+6]/32767,q[i+7]/32767,0,0,0,0);
    for(const index of part.triangles)indices.push(offset+index);
  }
  const start=pin.length;
  if(!spark)for(const rear of sides)addDress(slot,design,(joint,fn)=>{
    const b=new Batch('armor',tier);fn(b);
    const index=begin((rear?'rear.':'')+joint);
    for(let i=0;i<b.pos.length;i+=3){
      indices.push(pin.length);
      push(index,b.pos[i],b.pos[i+1],b.pos[i+2],b.norm[i],b.norm[i+1],b.norm[i+2],
        -2,0,b.tint[i],b.tint[i+1],b.tint[i+2],b.glow[i/3]);
    }
  },tier!=='hangar',rear);
  const g=new T.BufferGeometry();
  g.name='LD/'+key;
  if(slot==='legs'){
    // Cache soles in the cradle's unposed coordinates once for each geometry.
    // This follows actual tread contact even when two boot designs share a hinge.
    const pads=g.userData.pads=[];
    for(const rear of sides){
      const joint=ids.get((rear?'rear.':'')+'foot.R'),bounds=new T.Box3();
      for(let i=0;i<pin.length;i++)if(pin[i]===joint&&p[3*i+1]<=.08)
        bounds.expandByPoint(vertex.fromArray(p,3*i));
      if(!bounds.isEmpty()){
        const center=bounds.getCenter(v()),size=bounds.getSize(v());
        pads.push(new T.Vector4(Math.abs(center.x),center.z,size.x*.385,size.z*.413));
      }
    }
  }
  for(const [name,a,count] of [['position',p,3],['normal',n,3],['uv',uv,2],['tint',colors,3],['glow',lit,1]])
    g.setAttribute(name,new T.Float32BufferAttribute(a,count));
  g.setAttribute('hinge',new T.Uint8BufferAttribute(pin,1));g.setIndex(indices);
  if(tier==='hangar'){
    // Only the new castings are faceted. Preserve the baked seam and bevel
    // normals of the artist mesh, including the closed dark faces at pivots.
    const position=new T.BufferAttribute(g.attributes.position.array.subarray(3*start),3);
    const edges=armorBevels(position,null,null,.79);
    const values=new Uint16Array(pin.length*4).fill(65535);
    values.set(edges.array,start*4);
    g.setAttribute('edgeGauge',new T.BufferAttribute(values,4,true));
  }
  g.computeBoundingBox();g.computeBoundingSphere();
  g.userData.partId=id||'base-'+slot;g.userData.slot=slot;
  meshes.set(key,g);
  return g;
}


// The rest transforms are also used by the dismounted parts viewer.
export function makeFieldRig(f,tracks,root=new T.Group()){
  const spark=f.family==='spark',short=!!(tracks||f.legModel),own=f.stance,bindY=own?own.waist:spark?2.95:short?1.86:2.28;
  // A named boss hull brings its own skeleton. Offsets are written for the pilot's right side.
  const put=(name,side,x,y,z)=>{
    if(!own)return [x,y,z];
    const at=own[side>0?'R':'L']?.[name]??own[name];
    return [at[0]*side,at[1],at[2]];
  };
  const body=node(root,0,bindY,0),head=node(body,...put('head',1,0,spark?.898:1.309,spark?.062:-.106));
  const bones={pelvis:node(body,0,0,0),core:node(body,...put('chest',1,0,spark?.278:.224,0)),head};
  head.name='sensor-hinge';body.name='waist';
  const rig={root,body,head,bones,bindY,short,family:spark?'spark':'legacy',footHeight:own?own.sole:spark?.493:.516,ravenFrame:true,tracks,grips:[],
    arms:[],forearms:[],hands:[],legs:[],rearLegs:[],nozzles:[],liftNozzles:[],carriages:[]};
  for(const side of [-1,1]){
    const end=side>0?'.R':'.L',slot=side>0?0:1;
    const arm=bones['upper'+end]=node(body,...put('shoulder',side,side*.899,spark?.645:1.017,spark?.10:.019));
    const lower=bones['lower'+end]=node(arm,...put('elbow',side,side*.132,spark?-.483:-.631,.024));
    const hand=bones['hand'+end]=node(lower,...put('wrist',side,side*.079,-.651,-.294));
    arm.name='shoulder'+end;lower.name='elbow'+end;hand.name='wrist'+end;
    arm.userData.melee=f.weapons[slot]?.family==='melee';
    rig.arms.push(arm);rig.forearms.push(lower);rig.hands.push(hand);
    const grip=node(hand,...put('grip',side,side*.035,-.166,-.144));
    grip.name='socket.arm'+end;
    rig.grips[slot]=grip;
    f.attachWeapon?.(grip,slot);
    const back=f.weapons[slot+2];
    const collar=node(body,...put('rack',side,side*.829,spark?1.122:1.605,spark?.391:.139));
    collar.userData.seatZ=collar.position.z;
    collar.name='socket.back'+end;
    if(back&&cannonStance(back)){
      collar.name='recoiling-'+back.action;
      rig.carriages[slot+2]=collar;
    }
    rig.grips[slot+2]=collar;
    f.attachWeapon?.(collar,slot+2);
    const jet=exhaustSocket(bones.core,'heavy','main',side);
    jet.position.set(side*outlet.x,outlet.y,outlet.z);
    jet.quaternion.identity();jet.userData.throatRadius=outlet.r;
    rig.nozzles.push(jet);
    const rack=own?null:addBatch(body,b=>ravenRack(b,f,side,!!back?.part),'armor',!!f.motif);
    if(spark&&rack)rack.position.y-=.408;
    for(const rear of [false,true]){
      const prefix=rear?'rear.':'';
      const hip=bones[prefix+'thigh'+end]=node(root,...(own?put(rear?'rearHip':'hip',side).map((v,k)=>k===1?v+bindY:v):[side*(rear?.514:spark?.342:short?.56:.426),short?1.89:bindY+.004,rear?.61:.023]));
      const shin=bones[prefix+'shin'+end]=node(hip,...put(rear?'rearKnee':'knee',side,side*(short?0:spark?.122:rear?.43:.073),short?-.84:spark?-.978:-.844,rear?.354:-.067));
      const ankle=bones[prefix+'foot'+end]=node(shin,...put(rear?'rearAnkle':'ankle',side,side*(rear?.21:spark?.211:.085),spark?-1.483:-.924,rear?.183:.086));
      hip.name=prefix+'hip'+end;shin.name=prefix+'knee'+end;ankle.name=prefix+'ankle'+end;
      if(!tracks&&!(rear&&short)){
        const leg={hip,shin,ankle,side,rear,bindY:hip.position.y,
          base:hip.position.clone(),calf:shin.position.clone(),heel:ankle.position.clone()};
        leg.padJet=exhaustSocket(ankle,'heavy','lift',side);
        leg.padJet.position.set(.034*side,-.455,rear?.569:.365);
        leg.padJet.quaternion.setFromUnitVectors(v(0,0,1),v(0,-1,0));
        leg.padJet.userData.throatRadius=.147;
        if(rear){
          rig.rearLegs.push(leg);
        }
        else{
          rig.legs.push(leg);
          if(f.legModel)f.attachLegs?.(hip,shin,side);
          const lift=exhaustSocket(shin,'heavy','lift',side);
          lift.position.set(side*.033,-.55,.363);leg.lift=lift;rig.liftNozzles.push(lift);
        }
      }
    }
  }
  if(tracks)rig.liftNozzles.push(...tracks.lift);
  body.rotation.y=-.065;head.rotation.y=.10;
  for(const [i,arm] of rig.arms.entries()){arm.rotation.x=.09;arm.rotation.z=i?.055:-.055;}
  root.updateMatrixWorld(true);
  rig.bind=fieldJoints.map(name=>bones[name].matrixWorld.clone());
  const inverse=rig.bind.map(m=>m.clone().invert()),deltas=rig.bind.map(()=>M());
  const panels=new T.Group(),members=new Map(),materials=new Map(),worldInverse=M();
  panels.name='LD-modules';root.add(panels);
  let held=false,tier='',last=null,highlight=null;
  function refresh(){
    if(held)return;
    worldInverse.copy(root.matrixWorld).invert();
    for(let i=0;i<fieldJoints.length;i++)
      deltas[i].multiplyMatrices(worldInverse,bones[fieldJoints[i]].matrixWorld).multiply(inverse[i]);
  }
  function swap(outfit,requested=tier||levelFor(null)){
    if(requested===tier&&last===outfit)return;
    tier=requested;last=outfit;
    const assembly=outfit.build?.assembly??{};
    rig.legKind=own?own.legs:spark?'biped':short?(tracks?'tracks':'model'):plateDesign('legs',assembly.legs).family;
    if(rig.rearLegs.length){
      const lift=rig.liftNozzles,hadRear=lift.length>2,quad=rig.legKind==='quad';
      if(hadRear!==quad){
        lift.length=0;
        for(const leg of rig.legs)lift.push(quad?leg.padJet:leg.lift);
        if(quad)for(const rear of rig.rearLegs)lift.push(rear.padJet);
        if(rig.exhaustPorts)rig.exhaustPorts=[...rig.nozzles,...lift,...rig.maneuverNozzles];
      }
    }
    for(const slot of slots){
      if(own||short&&slot==='legs')continue;
      const id=assembly[slot]??null;
      const geometry=buildModule(rig,slot,id,tier);
      const key=tier+'/'+slot;
      if(!materials.has(key))materials.set(key,frameSurface(spark?prism:textures,deltas,tier,slot,spark));
      const material=materials.get(key);
      paintFrame(material,outfit);
      material.uniforms.selected.value=highlight===slot?1:0;
      let piece=members.get(slot);
      if(!piece){
        piece=new T.Mesh(geometry,material);
        piece.frustumCulled=false;
        piece.userData.flightPlate=slot;
        piece.castShadow=true;piece.receiveShadow=true;
        panels.add(piece);members.set(slot,piece);
      }
      piece.name='LD-'+geometry.userData.partId;
      piece.userData.partId=geometry.userData.partId;
      piece.geometry=geometry;piece.material=material;
    }
    panels.userData.level=tier;
    panels.userData.parts=Object.fromEntries([...members].map(([key,m])=>[key,m.userData.partId]));
  }
  rig.airframe={panels,members,swap,refresh,
    get level(){return tier;},get legKind(){return rig.legKind;},
    sample(slot,id,level=tier){
      if(short||!slots.includes(slot)||id==='tk-07'||id==='lg-06')return null;
      const geometry=buildModule(rig,slot,id,level);
      const key='sample/'+level+'/'+slot;
      if(!materials.has(key))materials.set(key,frameSurface(spark?prism:textures,deltas,level,slot,spark));
      const material=materials.get(key);
      paintFrame(material,{armorColor:0xbcb8ab,trim:0x434e55,sensor:0xffb454});
      const piece=new T.Mesh(geometry,material);
      piece.name=geometry.name;piece.userData.flightPlate=slot;
      return piece;
    },
    setLevel(requested){if(requested!==tier)swap(last,requested);},
    hold(){
      held=true;
      for(const m of deltas)m.identity();
      panels.removeFromParent();
      return panels;
    },
    focus(slot){
      highlight=slot;
      for(const [key,piece] of members)piece.material.uniforms.selected.value=slot===key?1:0;
    },
    dispose(){for(const m of materials.values())m.dispose();materials.clear();}
  };
  swap(f,f.frameLevel??levelFor(null));
  // Called once per simulation pose, before either eye collects draw commands.
  rig.airframe.bindUpdate=()=>{root.updateWorldMatrix(true,true);refresh();};
  return rig;
}
