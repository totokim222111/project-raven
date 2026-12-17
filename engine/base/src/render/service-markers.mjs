import * as T from 'three';
import {serviceAvailable} from '../engine/field-support.mjs';

const slices=64;
const green=0x79f2b1,cyan=0x7de8fa,pale=0xe4f7c9;
const mat=(color,opacity=1)=>new T.MeshBasicMaterial({color,transparent:opacity<1,opacity,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,toneMapped:false});
const band=(inner,outer,segments)=>new T.RingGeometry(inner,outer,segments).rotateX(-Math.PI/2);
function part(parent,geometry,material,x=0,y=0,z=0){
  const mesh=new T.Mesh(geometry,material);mesh.position.set(x,y,z);parent.add(mesh);return mesh;
}
// Docking lights never articulate. Bake the per-lamp tint and opacity along with the positions.
function bakeLights(group,material){
  group.updateMatrixWorld(true);
  const positions=[],colors=[],indices=[],p=new T.Vector3();
  group.traverse(mesh=>{
    if(!mesh.isMesh)return;
    const {position}=mesh.geometry.attributes,{color,opacity}=mesh.material,offset=positions.length/3;
    for(let i=0;i<position.count;i++){
      p.fromBufferAttribute(position,i).applyMatrix4(mesh.matrixWorld);
      positions.push(p.x,p.y,p.z);colors.push(color.r,color.g,color.b,opacity);
    }
    for(const i of mesh.geometry.index.array)indices.push(i+offset);
  });
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,4));geometry.setIndex(indices);
  return new T.Mesh(geometry,material);
}

export class ServiceMarkers{
  constructor(scene,stage){
    this.root=new T.Group();this.root.name='field-support';scene.add(this.root);
    this.services=[];
    const border=band(.982,1,slices),stroke=mat(green,.76),bright=mat(pale,.94),bar=new T.BoxGeometry(1,1,1);
    const lights=mat(0xffffff);lights.transparent=true;lights.vertexColors=true;
    for(const s of stage.services||[]){
      const root=new T.Group();root.name='service-'+s.id;this.root.add(root);
      root.position.set(s.x,s.height,s.z);root.visible=false;
      part(root,border,stroke,0,.16).scale.set(s.radius,1,s.radius);
      const progress=part(root,band(.91,.955,slices),bright,0,.19);progress.scale.set(s.radius,1,s.radius);
      const lamps=new T.Group();
      for(let i=0;i<4;i++){
        const guide=new T.Group();guide.rotation.y=i*Math.PI/2;lamps.add(guide);
        part(guide,bar,bright,0,.42,s.radius).scale.set(Math.min(3,s.radius*.36),.32,.37);
        const upper=Math.max(1,s.vertical);
        part(guide,bar,stroke,0,upper*.5,s.radius).scale.set(.18,upper,.18);
        part(guide,bar,bright,0,upper,s.radius).scale.set(1.15,.23,.29);
      }
      const beacon=new T.Group();lamps.add(beacon);
      for(const sign of [-1,1]){
        part(beacon,bar,bright,sign*.68,1.9,0).scale.set(.37,1.5,.45);
        part(beacon,bar,stroke,sign*.41,1.16,0).scale.set(.82,.32,.45);
      }
      const guides=bakeLights(lamps,lights);guides.name='service-coupler';root.add(guides);
      this.services.push({s,root,progress});
    }
    this.checkpoint=new T.Group();this.checkpoint.name='checkpoint-signal';this.root.add(this.checkpoint);
    const checkpointMaterial=mat(cyan,.82);
    const rings=new T.Group();
    part(rings,band(.94,1,40),checkpointMaterial).scale.set(4,1,4);
    part(rings,band(.91,1,40),checkpointMaterial,0,.33).scale.set(3.1,1,3.1);
    this.checkpoint.add(bakeLights(rings,lights));bar.dispose();checkpointMaterial.dispose();
    for(const ring of rings.children)ring.geometry.dispose();
    this.reset();
  }
  reset(){this.remaining=0;this.checkpoint.visible=false;}
  event(e){
    if((e.type==='checkpoint'||e.type==='checkpointResume')&&e.pos){
      this.checkpoint.position.set(e.pos.x,e.pos.y+.19,e.pos.z);this.remaining=1.7;
    }
  }
  update(run,dt){
    this.checkpoint.visible=this.remaining>0;
    this.remaining=Math.max(0,this.remaining-dt);
    for(const {s,root,progress} of this.services){
      root.visible=run.status==='active'&&serviceAvailable(run,s)&&Math.hypot(run.actor.x-s.x,run.actor.z-s.z)<700;
      if(root.visible){
        const count=Math.min(slices,Math.floor(slices*(run.nearService===s.id?run.serviceElapsed:0)/s.seconds))*6;
        progress.visible=count>0;progress.geometry.setDrawRange(0,count);
      }
    }
  }
}
