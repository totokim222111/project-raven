import * as T from 'three';

const colors=[0x48575c,0xabb6b5,0x5d6d76,0x1c2a32,0x52616a,0x0e1c22].map(c=>new T.Color(c));
const axis=new T.Vector3(),side=new T.Vector3(),top=new T.Vector3(),origin=new T.Vector3(),n=new T.Vector3(),e=new T.Vector3();
const rings=[[1.18,-.40],[1.21,-.10],[1.09,.02],[.78,.02],[.67,-.30],[.51,-.47]];

// A recessed ceramic throat and rolled lip share the parent's existing material and vertex buffer.
export function machinedMouth(batch,x,y,z,dx,dy,dz,r,segments=10){
  axis.set(dx,dy,dz).normalize();side.set(0,Math.abs(axis.y)<.9?1:0,Math.abs(axis.y)<.9?0:1).cross(axis).normalize();top.crossVectors(axis,side);origin.set(x,y,z);
  const verts=rings.map(([rad,depth])=>Array.from({length:segments},(_,i)=>{
    const a=i*Math.PI*2/segments;
    return origin.clone().addScaledVector(axis,r*depth).addScaledVector(side,r*rad*Math.cos(a)).addScaledVector(top,r*rad*Math.sin(a));
  }));
  function tri(a,b,c,col){
    n.crossVectors(e.subVectors(b,a),c.clone().sub(a)).normalize();
    for(const [i,q] of [a,b,c].entries())batch.vertex(q.x,q.y,q.z,n.x,n.y,n.z,col,0,0,i);
  }
  for(let k=1;k<verts.length;k++)for(let i=0;i<segments;i++){
    const j=(i+1)%segments,a=verts[k-1][i],b=verts[k-1][j],c=verts[k][i],d=verts[k][j];
    const col=k===4&&i%2?colors[4]:colors[k-1];
    tri(a,b,c,col);tri(b,d,c,col);
  }
  const last=verts.at(-1);
  for(let i=1;i<segments-1;i++)tri(last[0],last[i],last[i+1],colors[5]);
}
