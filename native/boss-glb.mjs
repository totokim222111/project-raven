// BOSS-MECH-2: shared loader and hull dressing for the dedicated boss-frame GLBs (art-source/bosses/PIPELINE.md 6), used
// by exaone-kit (Tri-Wing Elysion) and llama-kit (D-10 A coat). The same contract and steps as BOSS-MECH-1's luna-kit:
// metres at hull frame scale, glTF +Y up, the frame faces +Z and her left is +X. The hull faces -Z, so every GLB point p
// maps to frame-local R_y(pi) p / scale. The runtime GLB is one skinned mesh (one atlas, rigid per-part weights); each part
// rides the nearest joint above its bone that the hull moves (the hull's own body, arms, hips and knees, plus a pelvis and
// any extra groups the kit names). The hull's moving nodes stay where the pose code drives them; only their pivots move.
// The simulation (centre height, radius, hit and lock checks) is not touched. No human figure is modelled (machines only).
import * as T from 'three';

export async function loadBossGlb(url,required){
  const {GLTFLoader}=await import('../vendor/three-addons/loaders/GLTFLoader.js');
  const doc=await new GLTFLoader().loadAsync(url);
  const scene=doc.scene;scene.updateMatrixWorld(true);
  const nodes=new Map();scene.traverse(o=>{if(o.name&&!nodes.has(o.name))nodes.set(o.name,o);});
  const missing=required.filter(name=>!nodes.has(name));
  if(missing.length)throw new Error('Boss GLB nodes missing: '+missing.join(', '));
  const meshes=[];scene.traverse(o=>{if(o.isMesh)meshes.push(o);});
  const atlas=meshes[0]?.material?.map;
  if(!atlas||meshes.some(m=>m.material.map!==atlas))throw new Error('Boss GLB must paint every part from one atlas');
  atlas.anisotropy=4;
  return {nodes,parts:meshes.flatMap(splitByJoint),atlas};
}
// A rigidly skinned mesh splits back into one geometry per bone (the bone with the largest weight on each triangle).
function splitByJoint(mesh){
  const g=mesh.geometry,index=g.index;
  if(!mesh.isSkinnedMesh||!g.attributes.skinIndex)return [{joint:mesh.parent?.name,geometry:g,matrix:mesh.matrixWorld}];
  const bones=mesh.skeleton.bones,si=g.attributes.skinIndex,sw=g.attributes.skinWeight,groups=new Map();
  for(let t=0;t<index.count;t+=3){
    const a=index.getX(t);let best=0;
    for(let k=1;k<4;k++)if(sw.getComponent(a,k)>sw.getComponent(a,best))best=k;
    const name=bones[si.getComponent(a,best)].name;
    if(!groups.has(name))groups.set(name,[]);
    groups.get(name).push(a,index.getX(t+1),index.getX(t+2));
  }
  return [...groups].map(([joint,corners])=>{
    const remap=new Map(),order=[];
    for(const v of corners)if(!remap.has(v)){remap.set(v,order.length);order.push(v);}
    const part=new T.BufferGeometry();
    for(const name of ['position','normal','uv','color']){
      const src=g.attributes[name];if(!src)continue;
      const data=new Float32Array(order.length*src.itemSize);
      order.forEach((v,i)=>{for(let k=0;k<src.itemSize;k++)data[i*src.itemSize+k]=src.getComponent(v,k);});
      part.setAttribute(name,new T.BufferAttribute(data,src.itemSize));
    }
    part.setIndex(corners.map(v=>remap.get(v)));
    return {joint,geometry:part,matrix:mesh.matrixWorld};
  });
}
// The hull finish reads tint (linear rgb) and glow; the GLB carries both in COLOR_0 (alpha = lamp), the atlas the rest.
function hullAttributes(source,matrix){
  const g=new T.BufferGeometry(),pos=source.attributes.position,n=pos.count,color=source.attributes.color;
  g.setAttribute('position',pos.clone());g.setAttribute('normal',source.attributes.normal.clone());
  g.setAttribute('uv',source.attributes.uv.clone());
  const tint=new Float32Array(n*3),glow=new Float32Array(n);
  for(let i=0;i<n;i++){
    tint[i*3]=color?color.getX(i):1;tint[i*3+1]=color?color.getY(i):1;tint[i*3+2]=color?color.getZ(i):1;
    glow[i]=color?.itemSize===4?color.getW(i):0;
  }
  g.setAttribute('tint',new T.BufferAttribute(tint,3));g.setAttribute('glow',new T.BufferAttribute(glow,1));
  g.setAttribute('edgeDistance',new T.Uint8BufferAttribute(new Uint8Array(n*3).fill(1),3));
  g.setIndex(source.index.clone());
  g.applyMatrix4(matrix);
  return g;
}
function mergeParts(parts){
  if(parts.length===1)return parts[0];
  const out=new T.BufferGeometry(),total=parts.reduce((s,g)=>s+g.attributes.position.count,0);
  for(const name of Object.keys(parts[0].attributes)){
    const first=parts[0].attributes[name],data=new first.array.constructor(total*first.itemSize);
    let at=0;for(const g of parts){data.set(g.attributes[name].array,at);at+=g.attributes[name].array.length;}
    out.setAttribute(name,new T.BufferAttribute(data,first.itemSize,first.normalized));
  }
  const index=new (total>65535?Uint32Array:Uint16Array)(parts.reduce((s,g)=>s+g.index.count,0));
  let at=0,base=0;
  for(const g of parts){for(let i=0;i<g.index.count;i++)index[at++]=g.index.getX(i)+base;base+=g.attributes.position.count;g.dispose();}
  out.setIndex(new T.BufferAttribute(index,1));
  return out;
}
// Dress a humanoid campaign hull with a boss GLB. `extra` adds moving groups the kit poses itself:
// [{name:'<prefix>-wings',parent:'body'}] (parent 'body', 'frame', or 'arm-L' / 'arm-R'). Returns the targets, the rest-pose
// sockets and the atlas.
export function dressBossGlb(glb,{root,body,frame,joints,limbs,scale},{prefix,extra=[]}){
  const toFrame=new T.Matrix4().makeScale(1/scale,1/scale,1/scale).multiply(new T.Matrix4().makeRotationY(Math.PI));
  const at=name=>new T.Vector3().setFromMatrixPosition(glb.nodes.get(name).matrixWorld).applyMatrix4(toFrame);
  // The hull's procedural plates leave; its moving nodes stay (the pose code drives them) and take the GLB pivots.
  const hullMaterial=body.children.find(o=>o.isMesh)?.material;
  const plates=[];root.traverse(o=>{if(o.isMesh)plates.push(o);});
  for(const mesh of plates){mesh.removeFromParent();mesh.geometry.dispose();}
  const bodyKey=prefix+'-body',pelvisKey=prefix+'-pelvis';
  const base=at(bodyKey).y;body.position.y=base;
  const pelvis=new T.Group();pelvis.name=pelvisKey;pelvis.position.copy(at(pelvisKey));frame.add(pelvis);
  const targets=new Map([[pelvisKey,pelvis],[bodyKey,body]]);
  const rest=new Map([[pelvisKey,at(pelvisKey)],[bodyKey,new T.Vector3(0,base,0)]]);
  const groups={};
  for(const {name,parent} of extra){
    const g=new T.Group();g.name=name;
    if(parent==='frame'){g.position.copy(at(name));frame.add(g);}
    else if(parent==='arm-L'||parent==='arm-R'){
      // BOSS-MECH-3 (opt-in): a group riding a hull arm, e.g. MiniMax's sonic cannon that dips and throbs on its own.
      const side=parent.slice(-1),arm=joints[side==='L'?0:1];
      if(!arm)continue;
      g.position.copy(at(name)).sub(at(`${prefix}-arm-${side}`));arm.add(g);
    }else{g.position.copy(at(name)).sub(at(bodyKey));body.add(g);}
    targets.set(name,g);rest.set(name,at(name));groups[name]=g;
  }
  // Hull arm-left / arm-right ride the frame's -X / +X: the GLB's L (+X) maps to the hull's left after the turn.
  for(const [i,side] of [[0,'L'],[1,'R']]){
    const armKey=`${prefix}-arm-${side}`,arm=joints[i];
    if(arm){arm.position.copy(at(armKey)).sub(at(bodyKey));targets.set(armKey,arm);rest.set(armKey,at(armKey));}
    const limb=limbs?.[i],hipKey=`${prefix}-hip-${side}`,kneeKey=`${prefix}-knee-${side}`;
    if(limb){
      limb.hip.scale.set(1,1,1);limb.hip.position.copy(at(hipKey));limb.ankle.position.copy(at(kneeKey)).sub(at(hipKey));
      targets.set(hipKey,limb.hip);targets.set(kneeKey,limb.ankle);rest.set(hipKey,at(hipKey));rest.set(kneeKey,at(kneeKey));
    }
  }
  const owner=part=>{for(let o=glb.nodes.get(part.joint);o;o=o.parent)if(targets.has(o.name))return o.name;return bodyKey;};
  // Every part merges into its moving joint (one draw per joint off the XR formation batch).
  const parts=new Map();
  for(const part of glb.parts){
    const key=owner(part);
    const local=new T.Matrix4().makeTranslation(rest.get(key).clone().negate()).multiply(toFrame).multiply(part.matrix);
    if(!parts.has(key))parts.set(key,[]);
    parts.get(key).push(hullAttributes(part.geometry,local));
  }
  const meshes={};
  for(const [key,list] of parts){
    const g=mergeParts(list);g.computeBoundingSphere();
    const mesh=new T.Mesh(g,hullMaterial);mesh.name=key+'-armor';mesh.castShadow=mesh.receiveShadow=true;
    targets.get(key).add(mesh);meshes[key]=mesh;
  }
  // Exhaust ports to the back thrusters; weapon sockets on both hands.
  const jets=body.children.filter(o=>o.userData.role==='main').sort((a,b)=>a.position.x-b.position.x);
  for(const [jet,side] of [[jets[0],'L'],[jets[1],'R']])if(jet&&glb.nodes.has('socket-jet-'+side))jet.position.copy(at('socket-jet-'+side)).sub(at(bodyKey));
  const sockets={};
  for(const [i,side] of [[0,'L'],[1,'R']]){
    const arm=joints[i];if(!arm||!glb.nodes.has('socket-hand-'+side))continue;
    const socket=new T.Group();socket.name=`${prefix}-socket-hand-${side}`;socket.position.copy(at('socket-hand-'+side)).sub(at(`${prefix}-arm-${side}`));
    arm.add(socket);sockets['hand'+side]=socket;
  }
  return {body,base,groups,meshes,sockets,atlas:glb.atlas,glb:true};
}
// The hull pose sets body.y from the hull's own base each frame; the GLB body pivot sits at its own height.
export function keepGlbBase(d,c){if(c.base!==d.base){d.body.position.y+=d.base-c.base;c.base=d.base;}}
