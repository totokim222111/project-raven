import * as T from 'three';
const normals=new T.Vector3(),tip=new T.Vector3(),q=new T.Quaternion();
function sign(text){
 const c=document.createElement('canvas');c.width=384;c.height=112;const g=c.getContext('2d');
 g.fillStyle='rgba(15,32,35,.94)';g.fillRect(0,0,384,112);g.fillStyle='#a3d6c8';g.fillRect(0,0,5,112);
 g.font='bold 43px "Malgun Gothic",sans-serif';g.fillStyle='#e7e6ce';g.textAlign='center';g.fillText(text,192,72);
 const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;
 return new T.Mesh(new T.PlaneGeometry(1,.292),new T.MeshBasicMaterial({map:tex,transparent:true,toneMapped:false,side:T.DoubleSide}));
}
export class StationPointers{
 constructor(view){
   this.view=view;this.root=new T.Group();view.bay.add(this.root);
   this.pads=[];this.slots=[];this.ray=new T.Raycaster();this.ray.far=18;this.wrist=sign('작전 메뉴');
   this.wrist.scale.setScalar(.145);this.wrist.position.set(.065,.064,-.045);
   this.wrist.rotation.x=-.65;this.wrist.visible=false;this.attached=null;
   const padGeo=new T.CylinderGeometry(1.14,1.24,.12,18);
   for(const [id,name,x,z,color] of [['assembly','조립',-4.7,5.4,0x82bcb2],['shop','상점',5.5,4.1,0xd0a46b],['arena','아레나',6.3,-4,0xbb8e83],['sortie','출격',-6.2,-3.9,0x809db6]]){
     const pad=new T.Mesh(padGeo,new T.MeshStandardMaterial({color,emissive:color,emissiveIntensity:.15,roughness:.55}));
     pad.position.set(x,.12,z);this.root.add(pad);
     const label=sign(name);label.position.set(x,1.18,z);label.scale.setScalar(1.26);this.root.add(label);
     this.pads.push({id,pad,label,point:new T.Vector3(x,.1,z+1.9)});
   }
 }
 update(hands,page){
   if(!this.slots.length&&this.view.model){
     for(const [id,name] of [['ra','오른손'],['la','왼손'],['rs','오른어깨'],['ls','왼어깨']]){
       const socket=this.view.model.mounts[id],tag=sign(name);this.view.scene.add(tag);
       normalizeTag(tag);this.slots.push({id,tag,socket});
     }
   }
   const xr=this.view.renderer.xr.isPresenting,hangar=this.view.mode==='hangar',fit=hangar&&['assembly','fitting'].includes(page);
   const actualCamera=xr?this.view.renderer.xr.getCamera():this.view.camera;actualCamera.getWorldPosition(tip);
   for(const p of this.pads)p.label.lookAt(tip);
   for(const s of this.slots){s.tag.visible=fit;if(fit){s.socket.getWorldPosition(s.tag.position);s.tag.position.y+=.77;s.tag.lookAt(tip);}}
   const left=hands.find(h=>h.source?.handedness==='left');const palm=left?.controller.getWorldQuaternion(q);
   const faceUp=palm&&normals.set(0,1,0).applyQuaternion(palm).y>.28&&tip.distanceTo(left.controller.getWorldPosition(normals))<.66;
   this.wrist.visible=xr&&this.view.mode==='flight'&&!!faceUp&&Math.abs(q.z)>.25;
   if(left&&this.attached!==left){left.controller.add(this.wrist);this.attached=left;}
 }
 get(ray){
   if(this.view.mode!=='hangar')return null;const candidates=[...this.pads.flatMap(p=>[p.pad,p.label]),...this.slots.filter(s=>s.tag.visible).map(s=>s.tag)];
   const hit=ray.intersectObjects(candidates,false)[0];if(!hit)return null;
   const pad=this.pads.find(s=>s.pad===hit.object||s.label===hit.object);if(pad)return {index:-3,station:pad.id,point:pad.point,distance:hit.distance};
   const s=this.slots.find(s=>s.tag===hit.object);return s?{index:-4,action:'slot:'+s.id,point:hit.point,distance:hit.distance}:null;
 }
 wristHit(h){
   if(!this.wrist.visible||h.source?.handedness!=='right')return false;
   const xyz=h.controller.getWorldPosition(new T.Vector3()),dir=new T.Vector3(0,0,-1).applyQuaternion(h.controller.getWorldQuaternion(q));
   this.ray.set(xyz,dir);return !!this.ray.intersectObject(this.wrist,false)[0];
 }
}
function normalizeTag(t){t.scale.setScalar(1.26);t.visible=false;}
