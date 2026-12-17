// S9-POLISH: Llama's boss frame, one definition for chapter 9 and the A-06 arena.
// The hull is Gulf's rival-llama (shape, joints, motion unchanged). This module owns everything that makes it
// "라마 본함 커스텀": the D-10 A pirate coat (stage09-art-fix shop report, llama-coat-q34), the right-hand BZ-08 x3.2
// and the twin twelve-cell shoulder pods. The rig builder calls `dress` while the template hull is built, so the
// weapons are rig children like the player's attachWeapon mounts: the bazooka rides the right arm joint, each pod
// rides a hinge on the torso that follows its shoulder (aim, waist twist, lean, recoil and a share of arm swing).
// A user of the model awaits prepareLlamaGear() in its field prepareEquipment, before the traffic templates are made.
// BOSS-MECH-2: the frame now wears the dedicated GLB `assets/models/bosses/llama.glb` (per-part TRELLIS.2 shells on this
// hull's own pivots, one 2K atlas; art-source/bosses/PIPELINE.md, loader boss-glb.mjs): the coat, the BZ-08 on the right
// hand socket and the twin pods on the same shoulder hinges. The retoned hull + ark-llama-arms composition below stays as
// the fallback when the GLB cannot load. No human figure is modelled anywhere (a machine frame only).
import * as T from 'three';
import {hullDesigns} from '../content/campaign/hulls.mjs';
import {dressBossGlb,keepGlbBase,loadBossGlb} from './boss-glb.mjs';

export const llamaModel='rival-llama-coat';
// D-10 A coat (sRGB). paint/trim/light replace the hull pigments; tones remap the hull's fixed steel and navy
// trims (cream instead of cold grey); crest tints the hat fin's tip. The sheet's #1F2430 sits under the combat
// finish's rubber threshold (linear luma < .058 renders as black rubber), so the navy is lifted to #353E52, near the
// threshold so it reads as painted navy, not black, against the night storm.
// (S9-A cause: #1B2333 body = black rubber, #7D6230 trim = khaki, untouched #9BABAD/#B9CDD1 = white plates,
// stock ivory shop weapons on the root; the rig itself carried the coat tints.)
export const llamaCoat={paint:0x353e52,trim:0xc8902c,light:0x45d3c2,crest:0xc8262b,
  tones:{0x9babad:0xe6d6ba,0xb9cdd1:0xd8c8aa,0x435365:0x2b3242}};
export const llamaGearUrl=new URL('../../assets/models/bosses/ark-llama-arms.glb',import.meta.url).href;
// Right arm joint: triangles of the built-in barrel ahead of the hand (arm-local z) give way to the held BZ-08,
// the same cut as the approved sheet (Blender y > 1.15 at frame scale 2.19).
const barrelCut=-.50;
// Pod hinges follow this share of their shoulder's swing, inside the sheet's measured clearance (arm ±30°).
const podFollow={pitch:.35,roll:.30,maxPitch:.32,maxRoll:.20};

export const llamaGlbUrl=new URL('../../assets/models/bosses/llama.glb',import.meta.url).href;
const llamaGlbRequired=['llama-pelvis','llama-body','llama-head','llama-arm-L','llama-arm-R','llama-hip-L','llama-hip-R',
  'llama-knee-L','llama-knee-R','llama-hand-L','llama-hand-R','llama-pod-L','llama-pod-R','socket-hand-L','socket-hand-R',
  'socket-shoulder-L','socket-shoulder-R','socket-jet-L','socket-jet-R'];
let gear=null,loading=null,llamaGlb=null;
export const llamaGearReady=()=>Boolean(gear||llamaGlb);
export const llamaGlbReady=()=>Boolean(llamaGlb);
export function prepareLlamaGear(){
  loading??=Promise.all([
    import('../vendor/three-addons/loaders/GLTFLoader.js')
      .then(({GLTFLoader})=>new GLTFLoader().loadAsync(llamaGearUrl))
      .then(doc=>{
        const parts={};
        for(const name of ['LlamaGear_ArmR','LlamaGear_PodL','LlamaGear_PodR']){
          const mesh=doc.scene.getObjectByName(name);
          if(!mesh?.isMesh)throw new Error('Llama gear part missing: '+name);
          parts[name]={geometry:tinted(mesh.geometry),origin:mesh.position.clone()};
        }
        gear=parts;
      })
      .catch(error=>console.warn('Llama gear unavailable',error)),
    loadBossGlb(llamaGlbUrl,llamaGlbRequired).then(g=>{llamaGlb=g;}).catch(error=>console.warn('Llama GLB unavailable, kit frame kept',error)),
  ]).then(()=>{if(!gear&&!llamaGlb)loading=null;});
  return loading;
}
// The sheet's linear vertex colours become the hull's tint attribute (same finish, rim and formation batch).
function tinted(source){
  const g=source.clone(),color=g.attributes.color,n=g.attributes.position.count;
  const tint=new Float32Array(n*3);
  for(let i=0;i<n;i++){tint[i*3]=color.getX(i);tint[i*3+1]=color.getY(i);tint[i*3+2]=color.getZ(i);}
  g.deleteAttribute('color');
  g.setAttribute('tint',new T.BufferAttribute(tint,3));
  g.setAttribute('glow',new T.BufferAttribute(new Float32Array(n),1));
  g.setAttribute('uv',new T.BufferAttribute(new Float32Array(n*2),2));
  g.computeBoundingSphere();
  return g;
}
const linear=hex=>new T.Color(hex);
const near=(c,r,g,b)=>Math.abs(c.r-r)+Math.abs(c.g-g)+Math.abs(c.b-b)<1e-4;
function retone(root,body,h){
  const table=Object.entries(llamaCoat.tones).map(([from,to])=>[linear(Number(from)),linear(to)]);
  const paint=linear(h.paint),crest=linear(llamaCoat.crest),hull=body.children.find(o=>o.isMesh);
  root.traverse(mesh=>{
    const tint=mesh.isMesh&&mesh.geometry.attributes.tint;
    if(!tint)return;
    const pos=mesh.geometry.attributes.position;
    for(let i=0;i<tint.count;i++){
      const r=tint.getX(i),g=tint.getY(i),b=tint.getZ(i);
      // Hat crest: the fin's tip above the crown (paint verts above y 1.3, the only paint that high).
      if(mesh===hull&&near(paint,r,g,b)&&pos.getY(i)>1.3&&Math.abs(pos.getX(i))<.2){tint.setXYZ(i,crest.r,crest.g,crest.b);continue;}
      for(const [from,to] of table)if(near(from,r,g,b)){tint.setXYZ(i,to.r,to.g,to.b);break;}
    }
    tint.needsUpdate=true;
  });
}
// Drop the right arm's barrel triangles (non-indexed batch; every attribute keeps the surviving corners).
function cutBarrel(mesh){
  const g=mesh.geometry,pos=g.attributes.position,keep=[];
  for(let i=0;i<pos.count;i+=3)if((pos.getZ(i)+pos.getZ(i+1)+pos.getZ(i+2))/3>=barrelCut)keep.push(i);
  if(keep.length*3===pos.count)return;
  const next=new T.BufferGeometry();
  for(const [name,attr] of Object.entries(g.attributes)){
    const size=attr.itemSize,data=new attr.array.constructor(keep.length*3*size);
    keep.forEach((first,k)=>data.set(attr.array.subarray(first*size,(first+3)*size),k*3*size));
    next.setAttribute(name,new T.BufferAttribute(data,size,attr.normalized));
  }
  next.computeBoundingSphere();
  mesh.geometry=next;g.dispose();
}
function dress(args){
  return llamaGlb?dressGlb(args):dressKit(args);
}
// GLB frame: the pods ride their own hinges on the body (same pivots and follow rule as the kit), the BZ-08 the right arm.
function dressGlb(args){
  const d=dressBossGlb(llamaGlb,args,{prefix:'llama',extra:[{name:'llama-pod-L',parent:'body'},{name:'llama-pod-R',parent:'body'}]});
  const [left,right]=args.joints;
  const pods=[[d.groups['llama-pod-L'],left],[d.groups['llama-pod-R'],right]].filter(([hinge,arm])=>hinge&&arm).map(([hinge,arm])=>({hinge,arm}));
  return {...d,pods,armed:true,pose:poseGlb};
}
function poseGlb(d,c){keepGlbBase(d,c);poseGear(d);}
function dressKit({root,body,joints,h}){
  retone(root,body,h);
  const dressing={pods:[],armed:false,pose:poseGear};
  const right=joints[1],left=joints[0],armMesh=right?.children.find(o=>o.isMesh);
  if(!gear||!armMesh)return dressing;
  cutBarrel(armMesh);
  const material=armMesh.material;
  const bazooka=new T.Mesh(gear.LlamaGear_ArmR.geometry,material);
  bazooka.name='llama-bz08';right.add(bazooka);
  for(const [tag,arm] of [['L',left],['R',right]]){
    const part=gear['LlamaGear_Pod'+tag],hinge=new T.Group();
    hinge.name='llama-pod-hinge-'+tag;hinge.position.copy(part.origin);body.add(hinge);
    const pod=new T.Mesh(part.geometry,material);pod.name='llama-pod-'+tag;hinge.add(pod);
    dressing.pods.push({hinge,arm});
  }
  dressing.armed=true;
  return dressing;
}
function poseGear(d){
  for(const {hinge,arm} of d.pods){
    hinge.rotation.x=T.MathUtils.clamp(arm.rotation.x*podFollow.pitch,-podFollow.maxPitch,podFollow.maxPitch);
    hinge.rotation.z=T.MathUtils.clamp(arm.rotation.z*podFollow.roll,-podFollow.maxRoll,podFollow.maxRoll);
  }
}
if(hullDesigns['rival-llama']&&!hullDesigns[llamaModel])
  hullDesigns[llamaModel]={...hullDesigns['rival-llama'],paint:llamaCoat.paint,trim:llamaCoat.trim,light:llamaCoat.light,dress};
