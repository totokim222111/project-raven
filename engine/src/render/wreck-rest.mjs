// How a broken hull comes to rest. The outermost points of every joint still attached stand for its shape.
// Once the script of the fall lets go, the weight pulls the hull over whatever it stands on until that lies under
// the middle of the mass, so no wreck stays leaning on one elbow.
import {Matrix4,Quaternion,Vector3} from 'three';

const give=.14; // Crushed plates and the deck take up this much, and the load spreads over it.
const drop=22; // The same pull as the pieces that fly off.
const turn=new Matrix4(),pose=new Matrix4(),point=new Vector3(),axis=new Vector3(),step=new Quaternion(),bend=new Quaternion(),hang=new Vector3();
// Joints that carry a limb: first and last of the chain, what the hand holds, and how far it may sink from where it buckled.
const chains=[[3,5,21,1.5],[6,8,22,1.5],[9,11,-1,1.1],[12,14,-1,1.1],[15,17,-1,1.1],[18,20,-1,1.1],[4,5,21,.9],[7,8,22,.9],[10,11,-1,.75],[13,14,-1,.75],[16,17,-1,.75],[19,20,-1,.75]];

export class WreckRest{
  // `torn` are the nodes whose limbs fly on their own.
  constructor(air,nodes,torn,scale=1){
    const off=new Set(torn),{joint,points}=air.footing;
    const held=node=>{for(let n=node;n;n=n.parent)if(off.has(n))return false;return true;};
    this.rows=[];this.scale=scale;let tall=0;
    for(let k=0;k<joint.length;k++){
      if(!nodes[joint[k]]||!held(nodes[joint[k]]))continue;
      const at=points.subarray(k*42,k*42+42),low=[9,9,9],high=[-9,-9,-9];
      for(let i=0;i<42;i++){low[i%3]=Math.min(low[i%3],at[i]);high[i%3]=Math.max(high[i%3],at[i]);}
      const [w,h,d]=[0,1,2].map(i=>high[i]-low[i]+.01);
      this.rows.push({joint:joint[k],low:0,where:new Vector3(),matrix:air.joints[joint[k]],at,mass:w*h*d,mid:[0,1,2].map(i=>(low[i]+high[i])/2),floor:0});
      tall=Math.max(tall,w,h,d);
    }
    this.limbs=[];
    for(const [first,last,held_,limit] of chains){
      const node=nodes[first],rows=this.rows.filter(r=>r.joint>=first&&r.joint<=last||r.joint===held_);
      if(node&&rows.length&&held(node))this.limbs.push({node,rows,limit,spin:0,axis:new Vector3(),sag:new Quaternion(),base:node.quaternion.clone(),done:0});
    }
    this.slack=this.limbs.length>0;this.age=0;
    this.cloud=new Float32Array(this.rows.length*14*4);
    this.spin=new Vector3();this.foot=new Vector3();this.heart=new Vector3();
    this.last=new Quaternion();this.low=this.flat=0;this.size=scale;this.still=0;this.free=false;
  }
  // `low` is the clearance of the point nearest its deck, `flat` the height of the lowest point.
  // Height of the lowest point, where the load is carried and where the middle of the mass is: world axes, from the root.
  // `floor(x,y,z)` tells how much higher the deck stands under that spot than under the root.
  read(q,floor){
    turn.makeRotationFromQuaternion(q);if(this.scale!==1)turn.scale(point.setScalar(this.scale));
    let low=Infinity,flat=Infinity,weight=0,n=0,reach=0;this.heart.set(0,0,0);
    for(const r of this.rows){
      pose.multiplyMatrices(turn,r.matrix);
      point.set(...r.mid).applyMatrix4(pose);this.heart.addScaledVector(point,r.mass);weight+=r.mass;r.where.copy(point);r.low=Infinity;
      const deck=floor?floor(point.x,point.y,point.z):0;
      for(let i=0;i<42;i+=3){
        point.set(r.at[i],r.at[i+1],r.at[i+2]).applyMatrix4(pose);
        const y=point.y-deck;this.cloud[n++]=point.x;this.cloud[n++]=y;this.cloud[n++]=point.z;this.cloud[n++]=point.y;
        if(y<low)low=y;if(y<r.low)r.low=y;if(point.y<flat)flat=point.y;reach=Math.max(reach,point.lengthSq());
      }
    }
    this.heart.multiplyScalar(1/Math.max(weight,1e-9));this.low=low;this.flat=flat;this.size=Math.sqrt(reach);
    let load=0;this.foot.set(0,0,0);
    for(let i=0;i<n;i+=4){
      const w=give-(this.cloud[i+1]-low);if(w<=0)continue;
      this.foot.x+=this.cloud[i]*w;this.foot.y+=this.cloud[i+3]*w;this.foot.z+=this.cloud[i+2]*w;load+=w;
    }
    this.foot.multiplyScalar(1/load);
    return this;
  }
  // Nothing holds the limbs up any more. Each swings down about its own joint until it touches the deck or runs out of play.
  droop(q,dt){
    if(!this.slack)return;
    let moving=false;
    turn.makeRotationFromQuaternion(q);if(this.scale!==1)turn.scale(point.setScalar(this.scale));
    for(const l of this.limbs){
      if(l.done>.3)continue;
      let low=Infinity,mass=0;hang.set(0,0,0);
      for(const r of l.rows){low=Math.min(low,r.low);hang.addScaledVector(r.where,r.mass);mass+=r.mass;}
      hang.multiplyScalar(1/mass);
      // The pivot in the same axes as the points: world axes, from the root.
      l.node.updateWorldMatrix(true,false);
      const root=this.root??=(()=>{let n=l.node;while(n.parent&&!n.parent.isScene)n=n.parent;return n;})();
      point.setFromMatrixPosition(l.node.matrixWorld).sub(axis.setFromMatrixPosition(root.matrixWorld));
      const x=hang.x-point.x,y=hang.y-point.y,z=hang.z-point.z,out=Math.hypot(x,z),long=Math.hypot(out,y);
      const spare=low-this.low,used=2*Math.acos(Math.min(1,Math.abs(l.sag.w)));
      if(spare<.09||used>=l.limit||out<.12*long||long<.02){l.spin*=Math.exp(-20*dt);l.done+=dt;continue;}
      l.done=0;moving=true;
      l.spin=(l.spin+drop*out/(long*long*1.33)*dt)*Math.exp(-2.6*dt);
      // Never deeper than the clearance that is left.
      const angle=Math.min(l.spin*dt,spare/Math.max(long*1.6,.1),l.limit-used);
      l.node.parent.getWorldQuaternion(bend);
      step.setFromAxisAngle(axis.set(z/out,0,-x/out),angle);
      l.sag.premultiply(step.premultiply(bend.clone().invert()).multiply(bend)).normalize();
    }
    if(!moving&&this.limbs.every(l=>l.done>.3)||this.age>5)this.slack=false;
  }
  // After the hinges have been set for this frame.
  hold(driven){for(const l of this.limbs){if(!driven.has(l.node))l.node.quaternion.copy(l.base);l.node.quaternion.premultiply(l.sag);}}
  letGo(){for(const l of this.limbs)l.node.quaternion.copy(l.base);}
  // A place for a flame: somewhere between two joints. The trunk burns longest; rows are in joint order, head and trunk first.
  seam(){
    const n=this.rows.length;if(!n)return null;
    const s={a:this.rows[Math.min(n-1,Math.floor(Math.random()**1.7*n))],b:this.rows[Math.min(n-1,Math.floor(Math.random()*3))],k:Math.random(),at:new Vector3()};
    (this.seams??=[]).push(s);if(this.seams.length>16)this.seams.shift();
    return s.at;
  }
  // The flames ride on the hull as it goes over.
  carry(q,at){
    if(!this.seams?.length)return;
    turn.makeRotationFromQuaternion(q);if(this.scale!==1)turn.scale(point.setScalar(this.scale));
    for(const s of this.seams){
      s.at.set(...s.a.mid).applyMatrix4(pose.multiplyMatrices(turn,s.a.matrix));
      s.at.lerp(point.set(...s.b.mid).applyMatrix4(pose.multiplyMatrices(turn,s.b.matrix)),s.k).add(at);
    }
  }
  // The script of the fall holds the hull. Remember how fast it is turning when it lets go.
  follow(q,dt){
    if(dt>0){
      step.copy(this.last).invert().premultiply(q);if(step.w<0)step.set(-step.x,-step.y,-step.z,-step.w);
      const s=Math.hypot(step.x,step.y,step.z),angle=2*Math.atan2(s,step.w);
      this.spin.set(step.x,step.y,step.z).multiplyScalar(s>1e-6?Math.min(angle/dt,3)/s:0);
    }
    this.last.copy(q);
  }
  // One step of the hull on its own. Turns `q`, returns how far the root slides so that the load stays where it is.
  settle(q,dt,floor,out){
    out.set(0,0,0);
    this.read(q,floor);
    this.age+=dt;
    if(this.still>.4&&!this.slack)return out;
    // Whatever still moves after four seconds is brought to a stop.
    const tired=Math.min(1,Math.max(0,(this.age-2.4)/1.2));
    const {foot,heart,spin}=this,x=heart.x-foot.x,y=heart.y-foot.y,z=heart.z-foot.z,span=.30*this.size,off=Math.hypot(x,z)/span;
    // Bent steel does not roll on for ever like a wheel: near its balance it stays as it lies.
    const grip=Math.min(1,Math.max(0,(off-.05)/.13)),pull=drop*1.35/(span*span+x*x+y*y+z*z)*grip*grip*(3-2*grip);
    spin.x+=pull*z*dt;spin.z-=pull*x*dt;
    spin.multiplyScalar(Math.exp(-(1.5+9*Math.exp(-off*off*14)+16*tired*tired)*dt));spin.y*=Math.exp(-6*dt);
    const rate=spin.length();
    this.still=rate<.04&&(off<.22||tired===1)?this.still+dt:0;
    if(rate>1e-5){
      step.setFromAxisAngle(axis.copy(spin).multiplyScalar(1/rate),Math.min(rate*dt,.12));
      point.copy(foot).applyQuaternion(step);out.set(foot.x-point.x,0,foot.z-point.z);
      q.premultiply(step).normalize();this.read(q,floor);
    }
    return out;
  }
}
