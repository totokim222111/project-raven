// Blender-authored Return Line R4 harbor & shared industrial scenery kit loader.
// Converts glTF material primitives into indexed env.alloy BufferGeometries so every
// sculpted model shares tide-surface.mjs baked shadows, wetness, reflections and fog
// with zero extra textures or shaders. Supports ?scenery=classic for instant A/B compare.
import * as T from 'three';
import {GLTFLoader} from '../vendor/three-addons/loaders/GLTFLoader.js';

export const KIT_MATERIALS=Object.freeze({
  m_pitch:[0x171F25,0],
  m_night:[0x0C151D,0],
  m_basalt:[0x242C32,0],
  m_hard:[0x2D3841,0],
  m_iron:[0x3A464E,0],
  m_steel:[0x536367,0],
  m_worn:[0x4C5F5E,0],
  m_alum:[0x7E888C,0],
  m_blue:[0x415663,0],
  m_cream:[0xB9B3A2,0],
  m_salt:[0xAAA89B,0],
  m_rust:[0x764536,0],
  m_clay:[0x9C4E2D,0],
  m_oxide:[0xA95935,0],
  m_brass:[0xB88241,0],
  m_yellow:[0xDF8C36,0],
  m_olive:[0x495749,0],
  m_concrete:[0x4E5557,-31],
  m_win_ind:[0x455359,-1],
  m_win_plant:[0x394852,-4],
  m_emit_amber:[0xFF9844,4.4],
  m_emit_amber_pulse:[0xFF9844,26.0],
  m_emit_warm:[0xFFD18E,3.3],
  m_emit_white:[0xFAF7E8,6.2],
  m_emit_red:[0xFF3912,6.8],
  m_emit_green:[0x2DE8B7,3.8],
  m_emit_cyan:[0x7BE2FA,3.1],
});

const loader=new GLTFLoader();
const colorTmp=new T.Color();
const dummy=new T.Object3D();
const tintColor=new T.Color();

export function classicScenery(){
  try{
    if(typeof location==='undefined')return false;
    return new URLSearchParams(location.search??'').get('scenery')==='classic';
  }catch{return false;}
}

let kitPromise=null;

function bakeNodeToAlloy(node){
  node.updateMatrixWorld(true);
  const pos=[],norm=[],plates=[],alloy=[],index=[];
  const v=new T.Vector3(),n=new T.Vector3(),nMat=new T.Matrix3();
  const invRoot=node.matrixWorld.clone().invert();
  const rel=new T.Matrix4();

  node.traverse(child=>{
    if(!child.isMesh||!child.geometry)return;
    const g=child.geometry;
    const pAttr=g.attributes.position,nAttr=g.attributes.normal,uvAttr=g.attributes.uv;
    if(!pAttr||!nAttr)return;
    rel.multiplyMatrices(invRoot,child.matrixWorld);
    nMat.getNormalMatrix(rel);

    const matName=(child.material?.name??'').replace(/\.\d+$/,'');
    const spec=KIT_MATERIALS[matName];
    let r,gCol,bCol,mode=0;
    if(spec){
      colorTmp.setHex(spec[0]);
      r=colorTmp.r;gCol=colorTmp.g;bCol=colorTmp.b;mode=spec[1];
    }else if(child.material?.color){
      r=child.material.color.r;gCol=child.material.color.g;bCol=child.material.color.b;
    }else{
      r=gCol=bCol=0.35;
    }

    let minU=Infinity,minV=Infinity,maxU=-Infinity,maxV=-Infinity;
    if(uvAttr){
      for(let i=0;i<uvAttr.count;i++){
        const u=uvAttr.getX(i),vv=uvAttr.getY(i);
        if(u<minU)minU=u;if(u>maxU)maxU=u;
        if(vv<minV)minV=vv;if(vv>maxV)maxV=vv;
      }
    }else{minU=minV=0;maxU=maxV=4;}
    const spanU=Math.max(0.5,maxU-minU),spanV=Math.max(0.5,maxV-minV);

    const offset=pos.length/3;
    for(let i=0;i<pAttr.count;i++){
      v.fromBufferAttribute(pAttr,i).applyMatrix4(rel);
      n.fromBufferAttribute(nAttr,i).applyNormalMatrix(nMat).normalize();
      pos.push(v.x,v.y,v.z);
      norm.push(n.x,n.y,n.z);
      const u=uvAttr?uvAttr.getX(i)-minU:0;
      const vv=uvAttr?uvAttr.getY(i)-minV:0;
      // Lit parts carry a sign instead of a face size: their span covers the whole model.
      plates.push(u,vv,mode>1&&mode<50?-spanU:spanU,spanV);
      alloy.push(r,gCol,bCol,mode);
    }
    if(g.index){
      for(let i=0;i<g.index.count;i++)index.push(offset+g.index.getX(i));
    }else{
      for(let i=0;i<pAttr.count;i++)index.push(offset+i);
    }
  });

  const out=new T.BufferGeometry();
  out.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  out.setAttribute('normal',new T.Float32BufferAttribute(norm,3));
  out.setAttribute('plates',new T.Float32BufferAttribute(plates,4));
  out.setAttribute('alloy',new T.Float32BufferAttribute(alloy,4));
  out.setIndex(index);
  out.computeBoundingSphere();
  return out;
}

export function loadHarborKit(){
  if(kitPromise)return kitPromise;
  const url=new URL('../../assets/flight/tide/harbor-kit.glb',import.meta.url).href;
  kitPromise=loader.loadAsync(url).then(gltf=>{
    const templates=new Map();
    for(const child of gltf.scene.children){
      const match=child.name.match(/^(.+)_lod([01])$/);
      if(!match)continue;
      const [,key,lodStr]=match;
      const entry=templates.get(key)??{};
      entry[Number(lodStr)]=bakeNodeToAlloy(child);
      templates.set(key,entry);
    }
    // Release raw glTF geometries/materials after baking into compact env.alloy buffers.
    gltf.scene.traverse(o=>{
      if(o.geometry)o.geometry.dispose();
      if(o.material){
        if(Array.isArray(o.material))o.material.forEach(m=>m.dispose());
        else o.material.dispose();
      }
    });
    return templates;
  }).catch(err=>{
    kitPromise=null;
    console.warn('Harbor Blender kit load failed, retaining procedural geometry',err);
    return null;
  });
  return kitPromise;
}

// The first berth carries many different families. Pack the fixed low-LOD
// items into longitudinal sections once before XR warmup. This preserves
// the world-space material coordinates previously supplied by instancing.
// Positions stay full precision. Normals, UVs and linear paint fit in 19 B.
export function wharfSection(items){
  const vertexCount=items.reduce((sum,item)=>sum+item.geom.attributes.position.count,0);
  const indexCount=items.reduce((sum,item)=>sum+item.geom.index.count,0);
  const index=vertexCount>65535?new Uint32Array(indexCount):new Uint16Array(indexCount);
  const p=new Float32Array(vertexCount*3),n=new Int8Array(vertexCount*3);
  const plates=new Uint16Array(vertexCount*4),alloy=new Uint16Array(vertexCount*4);
  const normal=new T.Matrix3(),point=new T.Vector3(),half=T.DataUtils.toHalfFloat;
  let offset=0,k=0;
  for(const {geom,matrix,tint} of items){
    const a=geom.attributes;
    normal.getNormalMatrix(matrix);
    for(let i=0;i<a.position.count;i++){
      const j=offset+i;
      point.fromBufferAttribute(a.position,i).applyMatrix4(matrix).toArray(p,j*3);
      point.fromBufferAttribute(a.normal,i).applyNormalMatrix(normal).multiplyScalar(127);
      n[j*3]=Math.round(point.x);n[j*3+1]=Math.round(point.y);n[j*3+2]=Math.round(point.z);
      const shade=tint&&a.alloy.getW(i)<=1?tint:null;
      const t=j*4;
      for(let c=0;c<4;c++)plates[t+c]=half(a.plates.array[i*4+c]);
      alloy[t]=half(a.alloy.getX(i)*(shade?.r??1));
      alloy[t+1]=half(a.alloy.getY(i)*(shade?.g??1));
      alloy[t+2]=half(a.alloy.getZ(i)*(shade?.b??1));
      alloy[t+3]=half(a.alloy.getW(i));
    }
    for(const i of geom.index.array)index[k++]=offset+i;
    offset+=a.position.count;
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.BufferAttribute(p,3));
  g.setAttribute('normal',new T.BufferAttribute(n,3,true));
  g.setAttribute('plates',new T.Float16BufferAttribute(plates,4));
  g.setAttribute('alloy',new T.Float16BufferAttribute(alloy,4));
  g.setIndex(new T.BufferAttribute(index,1));
  g.computeBoundingSphere();
  return g;
}

export class KitPlacer{
  constructor(root,env,low=false){
    this.root=root;
    this.env=env;
    this.low=low;
    this.buckets=new Map();
    this.parentIds=new WeakMap();
    this.nextParentId=1;
    this.replacements=[];
    this.upgrades=[];
    this.disposed=false;
    this.applied=false;
    this.group=null;
    this.extraMeshes=[];
  }
  add(name,x,y,z,{rx=0,ry=0,rz=0,sx=1,sy=1,sz=1,tint=null,parent=null}={}){
    let pid=0;
    if(parent){
      pid=this.parentIds.get(parent);
      if(!pid){pid=this.nextParentId++;this.parentIds.set(parent,pid);}
    }
    const key=pid+'::'+name;
    let list=this.buckets.get(key);
    if(!list){list={name,parent,items:[]};this.buckets.set(key,list);}
    list.items.push({x,y,z,rx,ry,rz,sx,sy,sz,tint});
  }
  replace(mesh){
    if(mesh)this.replacements.push(mesh);
  }
  upgrade(parent,legacyMesh,kitName,{x=0,y=0,z=0,rx=0,ry=0,rz=0,sx=1,sy=1,sz=1,name=null,fixed=false}={}){
    this.upgrades.push({parent,legacyMesh,kitName,x,y,z,rx,ry,rz,sx,sy,sz,name,fixed});
  }
  async apply(){
    if(this.applied||this.disposed||classicScenery()||typeof window==='undefined')return false;
    const templates=await loadHarborKit();
    // XR warm-up and the first compact flight share one asynchronous kit load.
    // Only the first waiter may insert the meshes on this wharf.
    if(!templates||this.disposed||this.applied)return false;
    this.applied=true;
    const lod=this.low?1:0;

    // 1. Dynamic / individual upgraded meshes (ferry hull/doors/ramp, sea-gate leaf, kiosks)
    for(const u of this.upgrades){
      const entry=templates.get(u.kitName);
      const geom=entry?.[lod]??entry?.[0];
      if(!geom||!u.parent)continue;
      if(this.low&&u.fixed&&u.parent.parent===this.root){
        // Only a fixed kiosk shell is folded in. Its screen, ticket,
        // status border and controls all stay on their live parent.
        dummy.position.set(u.x,u.y,u.z);dummy.rotation.set(u.rx,u.ry,u.rz);
        dummy.scale.set(u.sx,u.sy,u.sz);dummy.updateMatrix();u.parent.updateMatrix();
        dummy.applyMatrix4(u.parent.matrix);
        const p=dummy.position,r=dummy.rotation,s=dummy.scale;
        this.add(u.kitName,p.x,p.y,p.z,{rx:r.x,ry:r.y,rz:r.z,sx:s.x,sy:s.y,sz:s.z});
        if(u.legacyMesh)u.legacyMesh.visible=false;
        continue;
      }
      const mesh=new T.Mesh(geom,this.env.alloy);
      mesh.name=u.name??('kit/'+u.kitName);
      mesh.position.set(u.x,u.y,u.z);
      mesh.rotation.set(u.rx,u.ry,u.rz);
      mesh.scale.set(u.sx,u.sy,u.sz);
      mesh.userData.sharedKitGeom=true;
      u.parent.add(mesh);
      this.extraMeshes.push(mesh);
      if(u.legacyMesh)u.legacyMesh.visible=false;
    }

    // 2. Instanced static architectural & prop meshes (1 draw call per asset family!)
    const group=this.group=new T.Group();
    group.name='harbor-blender-kit';
    this.root.add(group);
    const sections=this.packWharf?[[],[],[]]:null;
    const inverse=new T.Matrix4(),local=new T.Matrix4();
    if(sections){
      this.root.updateWorldMatrix(true,false);
      inverse.copy(this.root.matrixWorld).invert();
    }
    for(const {name,parent,items} of this.buckets.values()){
      if(!items.length)continue;
      const entry=templates.get(name);
      const geom=entry?.[lod]??entry?.[0];
      if(!geom)continue;
      const host=parent??group;
      if(sections){
        host.updateWorldMatrix(true,false);
        local.multiplyMatrices(inverse,host.matrixWorld);
        for(const it of items){
          dummy.position.set(it.x,it.y,it.z);dummy.rotation.set(it.rx,it.ry,it.rz);
          dummy.scale.set(it.sx,it.sy,it.sz);dummy.updateMatrix();
          const matrix=new T.Matrix4().multiplyMatrices(local,dummy.matrix),z=matrix.elements[14];
          sections[z< -345?0:z< -98?1:2].push({matrix,geom,tint:it.tint==null?null:new T.Color(it.tint)});
        }
        continue;
      }
      const inst=new T.InstancedMesh(geom,this.env.alloy,items.length);
      inst.name='kit-inst/'+name;
      inst.userData.sharedKitGeom=true;
      const hasTint=items.some(it=>it.tint!=null);
      for(let i=0;i<items.length;i++){
        const it=items[i];
        dummy.position.set(it.x,it.y,it.z);
        dummy.rotation.set(it.rx,it.ry,it.rz);
        dummy.scale.set(it.sx,it.sy,it.sz);
        dummy.updateMatrix();
        inst.setMatrixAt(i,dummy.matrix);
        if(hasTint){
          tintColor.setHex(it.tint??0xffffff);
          inst.setColorAt(i,tintColor);
        }
      }
      inst.instanceMatrix.needsUpdate=true;
      if(inst.instanceColor)inst.instanceColor.needsUpdate=true;
      inst.frustumCulled=false;
      host.add(inst);
      this.extraMeshes.push(inst);
    }

    if(sections)for(const [i,items] of sections.entries()){
      if(!items.length)continue;
      const m=new T.Mesh(wharfSection(items),this.env.alloy);
      m.name='fixed wharf '+i;m.userData.ownedSection=true;
      group.add(m);this.extraMeshes.push(m);
    }
    // 3. Hide superseded procedural fallback meshes (keeps dock-solids.mjs collision intact!)
    for(const m of this.replacements)m.visible=false;
    return true;
  }
  dispose(){
    this.disposed=true;
    for(const m of this.extraMeshes){
      m.removeFromParent();
      if(m.isInstancedMesh)m.dispose();
      if(m.userData.ownedSection)m.geometry.dispose();
    }
    this.extraMeshes.length=0;
    this.group?.removeFromParent();
    this.group=null;
  }
}
