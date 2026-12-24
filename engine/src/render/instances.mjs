import * as T from 'three';

const object=new T.Object3D(),tint=new T.Color(),up=new T.Vector3(0,1,0),direction=new T.Vector3();
// Three uploads the entire reserved pool unless an element range is specified.
export function uploadActive(attribute,count){
  if(!attribute||!count)return;
  attribute.clearUpdateRanges();attribute.addUpdateRange(0,count*attribute.itemSize);attribute.needsUpdate=true;
}
export class Instances{
  constructor(parent,geometry,material,count){
    this.mesh=new T.InstancedMesh(geometry,material,count);this.mesh.frustumCulled=false;this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    this.mesh.count=0;this.capacity=count;this.n=0;parent.add(this.mesh);
  }
  visibleTo(frusta,count){
    this.frusta=frusta;this.eyeCount=count;
    if(frusta&&!this.bounds){
      this.mesh.geometry.computeBoundingSphere();
      this.bounds=new T.Sphere();
      // All effect geometries are centred, including any local offset in the conservative radius.
      const local=this.mesh.geometry.boundingSphere;this.extent=local.radius+local.center.length();
    }
  }
  add(x,y,z,sx,sy,sz,color,quat){
    if(this.n>=this.capacity)return;
    if(this.frusta){
      const b=this.bounds;b.center.set(x,y,z);b.radius=this.extent*Math.max(Math.abs(sx),Math.abs(sy),Math.abs(sz))+.12;
      if(!this.frusta[0].intersectsSphere(b)&&!(this.eyeCount>1&&this.frusta[1].intersectsSphere(b)))return;
    }
    object.position.set(x,y,z);object.scale.set(sx,sy,sz);if(quat)object.quaternion.copy(quat);else object.quaternion.identity();
    object.updateMatrix();this.mesh.setMatrixAt(this.n,object.matrix);this.mesh.setColorAt(this.n,tint.set(color));this.n++;
  }
  // A flat card leaves the fourth element of its depth column free. The soft materials read the deck it hangs over from there.
  over(n,deck){if(this.n>n)this.mesh.instanceMatrix.array[n*16+11]=deck==null||!Number.isFinite(deck)?0:deck||1e-4;}
  line(a,b,width,color){
    direction.set(b.x-a.x,b.y-a.y,b.z-a.z);const length=direction.length();if(length<.001)return;
    object.quaternion.setFromUnitVectors(up,direction.multiplyScalar(1/length));
    this.add((a.x+b.x)/2,(a.y+b.y)/2,(a.z+b.z)/2,width,length,width,color,object.quaternion);
  }
  end(){
    this.mesh.count=this.n;this.mesh.visible=this.n>0;
    if(this.n){uploadActive(this.mesh.instanceMatrix,this.n);uploadActive(this.mesh.instanceColor,this.n);}
    this.n=0;
  }
}
