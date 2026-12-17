import * as T from 'three';

const slices=64;
function ringGeometry(inner,outer){
  const vertices=[];
  const point=(r,i)=>[r*Math.cos(2*Math.PI*i/slices),0,r*Math.sin(2*Math.PI*i/slices)];
  for(let i=0;i<slices;i++)vertices.push(...point(inner,i),...point(outer,i),...point(outer,i+1),...point(inner,i),...point(outer,i+1),...point(inner,i+1));
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  return geometry;
}

export class WorkMarker{
  constructor(scene){
    this.root=new T.Group();this.root.name='fieldwork-radius';this.root.visible=false;
    const mat=new T.MeshBasicMaterial({transparent:true,opacity:.58,side:T.DoubleSide,depthWrite:false,toneMapped:false});
    mat.forceSinglePass=true;
    this.boundary=new T.Mesh(ringGeometry(.978,1),mat);
    this.fill=new T.Mesh(ringGeometry(.90,.963),mat.clone());this.fill.material.opacity=.95;
    this.root.add(this.boundary,this.fill);scene.add(this.root);
  }
  update(run){
    const task=run.task;
    this.root.visible=!!task&&run.status==='active';
    if(!this.root.visible)return;
    if(this.task!==task){
      this.task=task;this.root.position.set(task.x,task.height+.34,task.z);
      this.root.scale.setScalar(task.radius);
      const color=task.kind==='scan'?0x88d8ff:0xffce76;
      this.fill.material.color.setHex(color);this.boundary.material.color.setHex(color);
    }
    const count=Math.min(slices,Math.floor(slices*run.taskElapsed/task.seconds))*6;
    this.fill.visible=count>0;this.fill.geometry.setDrawRange(0,count);
  }
}
