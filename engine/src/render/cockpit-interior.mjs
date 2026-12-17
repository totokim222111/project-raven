import * as T from 'three';
import {makeCockpitHousing} from './cockpit-housing.mjs';

export const desk={x:0,y:-.994,z:-.935,rx:-.57,ry:0,w:.86,h:.35};
export const handset={x:.53,y:1.255,z:-.80,rx:.64,ry:-.34,w:.56,h:.215};
export const scanner={x:-.659,y:-.965,z:-.623,rx:-.72,ry:.24,w:.232,h:.232};
export const ravenDesk={...desk,y:-.705,z:-.89};
export const ravenScanner={...scanner,x:-.655,y:-.686,z:-.593,w:.18,h:.18};
export function cockpit(curved=false){
  const cabin=new T.Group();
  cabin.name='cockpit-canopy';
  const hull=makeCockpitHousing(curved?ravenDesk:desk,curved?ravenScanner:scanner,handset,curved);
  cabin.add(hull);cabin.userData.hull=hull;cabin.visible=false;
  return cabin;
}

// Only the housing moves. The stereo eye transforms, optical combiner,
// instrument mounts and radio plane all remain in the calibrated seat.
export function frameShock(event,run){
  const q=event.pos,a=run.actor;
  const x=q.x-a.x,z=q.z-a.z,yaw=run.view.yaw;
  const side=(x*Math.cos(yaw)+z*Math.sin(yaw))/Math.max(1,Math.hypot(x,z));
  const breach=event.type==='breach',landing=event.id==='titan';
  const power=event.feedback.power;
  return {at:run.time,side,mm:power*(landing?9.2:breach?7.3:event.id==='stride'?6.6:4.9),
    life:landing||breach?.49:.32,hz:landing?9.5:breach?11:14};
}
export function settleFrame(hull,time,shock,recoil,sway,reduced){
  let x=0,y=0,roll=0;
  if(!reduced){
    x=-sway*.003;
    if(recoil)x+=recoil.side*recoil.mm*.001*Math.sin(2*Math.PI*recoil.hz*recoil.age)*(1-recoil.age/recoil.life);
    if(shock){
      const t=time-shock.at;
      if(t>=0&&t<shock.life){
        const angle=t*shock.hz*2*Math.PI;
        const amplitude=.001*shock.mm*(1-t/shock.life)**2;
        // Leading vertical compression, then a weaker transverse ringing.
        y=-amplitude*(.83*Math.sin(angle)+.17*Math.sin(angle*1.74));
        x+=amplitude*shock.side*.47*Math.sin(angle*.82);
        roll=amplitude*shock.side*.28*Math.sin(angle*.73);
      }
    }
  }
  hull.position.set(x,y,0);hull.rotation.z=roll;
}

export function mountInstrument(mesh,socket){
  mesh.position.set(socket.x,socket.y,socket.z);mesh.rotation.set(socket.rx,socket.ry,0);
  mesh.updateMatrix();mesh.userData.mount=mesh.matrix.clone();
}

// A wide panel's bounding sphere can enter the frustum while its entire physical rectangle
// is above or below both lenses. Keep the live instrument on when either eye reaches an edge.
export function panelInLenses(mesh,frusta,count){
  const {width,height}=mesh.geometry.parameters,m=mesh.matrixWorld.elements;
  for(let i=0;i<count;i++){
    let outside=false;
    for(const plane of frusta[i].planes){
      const {x,y,z}=plane.normal;
      const radius=Math.abs(x*m[0]+y*m[1]+z*m[2])*width*.5+Math.abs(x*m[4]+y*m[5]+z*m[6])*height*.5;
      if(x*m[12]+y*m[13]+z*m[14]+plane.constant+radius<-.004){outside=true;break;}
    }
    if(!outside)return true;
  }
  return false;
}

// Calibrate the fixed seat against both lenses. Only optical or IPD changes alter the hull, never head turns.
export class CabinAperture{
  constructor(cabin,panels){
    this.cabin=cabin;this.panels=panels;this.hull=cabin.userData.hull;
    this.position=this.hull.geometry.attributes.position.array.slice();
    this.normal=this.hull.geometry.attributes.normal.array.slice();
    this.eye=new T.Vector3();this.ray=new T.Vector3();this.head=new T.Vector3();
    this.centerRotation=new T.Quaternion();this.firstRotation=new T.Quaternion();this.relative=new T.Quaternion();
    this.matrix=new T.Matrix4();this.span=[0,0,0];
    this.sample=new Float64Array(11);this.optics=Array.from({length:2},()=>new Float64Array(11).fill(Infinity));
  }
  fit(eyes){
    if(!eyes.length)return;
    this.head.set(0,0,0);
    for(const e of eyes)this.head.add(this.eye.setFromMatrixPosition(e.matrix));
    this.head.divideScalar(eyes.length);
    this.centerRotation.setFromRotationMatrix(eyes[0].matrix);
    if(eyes[1])this.centerRotation.slerp(this.firstRotation.setFromRotationMatrix(eyes[1].matrix),.5);
    this.ray.set(0,0,-1).applyQuaternion(this.centerRotation);this.heading=Math.atan2(-this.ray.x,-this.ray.z);
    this.centerRotation.invert();
    let horizontal=0,up=0,down=0,skew=0,changed=false;
    for(let i=0;i<Math.min(eyes.length,2);i++){
      const e=eyes[i],p=e.projectionMatrix.elements,old=this.optics[i];
      this.eye.setFromMatrixPosition(e.matrix).sub(this.head).applyQuaternion(this.centerRotation);
      this.relative.setFromRotationMatrix(e.matrix).premultiply(this.centerRotation);
      const values=this.sample,sign=this.relative.w<0?-1:1;
      values[0]=p[0];values[1]=p[5];values[2]=p[8];values[3]=p[9];
      values[4]=this.eye.x;values[5]=this.eye.y;values[6]=this.eye.z;
      values[7]=sign*this.relative.x;values[8]=sign*this.relative.y;values[9]=sign*this.relative.z;values[10]=sign*this.relative.w;
      for(let j=0;j<values.length;j++)if(Math.abs(old[j]-values[j])>.0005){old[j]=values[j];changed=true;}
    }
    if(!changed)return;
    for(let i=0;i<Math.min(eyes.length,2);i++){
      const [fx,fy,cx,cy,ex,ey,ez,qx,qy,qz,qw]=this.optics[i];this.relative.set(qx,qy,qz,qw);
      skew=Math.max(skew,Math.abs(cx));
      for(const x of [-.90,.90])for(const y of [-.80,.80]){
        const ray=this.ray.set((x+cx)/fx,(y+cy)/fy,-1).applyQuaternion(this.relative),d=Math.max(.18,-ray.z);
        const sx=ray.x/d*(1+ez/.85)+ex/.85,sy=ray.y/d*(1+ez/.80)+ey/.80;
        horizontal=Math.max(horizontal,Math.abs(sx));up=Math.max(up,sy);down=Math.max(down,-sy);
      }
    }
    // The clearance also covers front-jamb thickness and the opposite eye on a canted placement.
    horizontal*=1+Math.min(.045,skew*.35);up*=1.020;down*=1.012;
    this.span=[horizontal,up,down];
    if(this.hull.userData.canopy)return;
    const geometry=this.hull.geometry,pos=geometry.attributes.position,norm=geometry.attributes.normal;
    for(let i=0;i<pos.count;i++){
      const j=i*3,y=this.position[j+1],sy=y>=0?up:down;
      pos.setXYZ(i,this.position[j]*horizontal,y*sy,this.position[j+2]);
      this.ray.set(this.normal[j]/horizontal,this.normal[j+1]/sy,this.normal[j+2]).normalize();
      norm.setXYZ(i,this.ray.x,this.ray.y,this.ray.z);
    }
    pos.needsUpdate=norm.needsUpdate=true;geometry.computeBoundingSphere();geometry.computeBoundingBox();
    for(const mesh of this.panels){
      const mount=mesh.userData.mount;if(!mount)continue;
      this.matrix.makeScale(horizontal,mount.elements[13]>=0?up:down,1);
      mesh.matrix.multiplyMatrices(this.matrix,mount);mesh.matrixAutoUpdate=false;mesh.matrixWorldNeedsUpdate=true;
    }
  }
}
