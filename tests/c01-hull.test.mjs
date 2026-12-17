// S10-POLISH: the C-01 hull outside the renderer (native/c01-hull.mjs) stands where the drawn legs stand. The reference is
// the drawn skeleton itself (assets/bosses/c01-manifest.json bones in three.js) run through the leg solver of
// incinerator.mjs line for line; the walls the chase camera reads cover the hull and leave the camera pivot clear.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from 'three';
import {freshPose,solvePose,poseHull,hullWalls,hullContact,insideHull} from '../dist/src/raven/c01-hull.mjs';
import {incineratorMotion} from '../dist/src/raven/border-layout.mjs';
import {boxEntry} from '../dist/src/engine/space.mjs';

const manifest=JSON.parse(readFileSync(new URL('../assets/bosses/c01-manifest.json',import.meta.url),'utf8'));
function drawnSkeleton(scale){
  const ax={X:new T.Vector3(1,0,0),Y:new T.Vector3(0,1,0)},clamp=T.MathUtils.clamp,rad=T.MathUtils.degToRad;
  const group=new T.Group(),parts=new Map();
  for(const [name,row] of Object.entries(manifest.hierarchy)){const bone=new T.Bone();bone.name=name;bone.position.fromArray(row.translationMetres);bone.quaternion.fromArray(row.rotationXYZW);parts.set(name,{bone,rest:bone.quaternion.clone()});}
  for(const [name,row] of Object.entries(manifest.hierarchy))(parts.get(row.parent)?.bone??group).add(parts.get(name).bone);
  group.scale.setScalar(scale);group.rotation.order='YXZ';
  const {stride,stance,lift,rotations}=incineratorMotion;
  const legs=Object.entries(manifest.legs).map(([id,data],i)=>{const foot=parts.get('socket-foot-'+id).bone;return {id,foot,placement:new T.Vector3().fromArray(manifest.hierarchy[foot.name].pivotInRootMetres),planted:false,
    phaseShift:(i%2===Math.floor(i/4)?0:.5)+(i%4)*.04,joints:Object.entries(data).map(([joint,{node}])=>({...parts.get(node),axes:Object.entries(rotations[joint]).map(([axis,range])=>({axis:ax[axis],min:rad(range[0]),max:rad(range[1]),angle:0}))}))};});
  const pivot=new T.Vector3(),axis=new T.Vector3(),a=new T.Vector3(),b=new T.Vector3(),target=new T.Vector3(),q=new T.Quaternion(),delta=new T.Quaternion(),cross=new T.Vector3();
  const orient=j=>{j.bone.quaternion.copy(j.rest);for(const e of j.axes)j.bone.quaternion.multiply(delta.setFromAxisAngle(e.axis,e.angle));};
  const solve=(leg,goal)=>{for(let pass=0;pass<3;pass++)for(let j=leg.joints.length-1;j>=0;j--){const joint=leg.joints[j];for(const e of joint.axes){
    joint.bone.getWorldPosition(pivot);joint.bone.getWorldQuaternion(q);axis.copy(e.axis).applyQuaternion(q).normalize();
    leg.foot.getWorldPosition(a).sub(pivot);b.copy(goal).sub(pivot);a.addScaledVector(axis,-a.dot(axis));b.addScaledVector(axis,-b.dot(axis));
    e.angle=clamp(e.angle+Math.atan2(cross.crossVectors(a,b).dot(axis),a.dot(b)),e.min,e.max);orient(joint);}}};
  let wasWalking=false;
  return {parts,legs,update(unit,opts){
    group.position.set(unit.x,unit.y-(opts.crouch??0),unit.z);group.rotation.y=Math.PI-unit.yaw;group.rotation.x=opts.pitch??0;
    const walking=Boolean(opts.walking);group.updateMatrixWorld(true);
    for(const leg of legs){
      const phase=((unit.gait??0)+leg.phaseShift)%1,landed=phase<stance;
      if(!walking&&wasWalking)for(const joint of leg.joints){for(const x of joint.axes)x.angle=0;orient(joint);}
      if(opts.limp?.has(leg.id)){for(const [j,joint] of leg.joints.entries())for(const x of joint.axes)x.angle=clamp([0,.55,-.75,.5][j]*(x.axis===ax.X?1:0),x.min,x.max);
        for(const joint of leg.joints)orient(joint);leg.planted=false;continue;}
      const swing=clamp((phase-stance)/(1-stance),0,1),offset=!walking?0:landed?stride*(stance/2-phase):stride*stance*(T.MathUtils.smoothstep(swing,0,1)-.5);
      target.copy(leg.placement);target.z+=offset;group.localToWorld(target);target.x=leg.planted&&landed?leg.contactX:target.x;
      target.y=walking?Math.sin(swing*Math.PI)*lift*scale:0;
      solve(leg,target);if(landed&&!leg.planted)leg.contactX=target.x;leg.planted=landed;
    }
    wasWalking=walking;group.updateMatrixWorld(true);
  }};
}

test('C-01 hull legs follow the drawn leg solver (walk, turn, crouch, limp, pitch)',()=>{
  const drawn=drawnSkeleton(1.3),pose=freshPose(),w=new T.Vector3();
  const body={x:3,y:0,z:-470,yaw:.3,gait:0,crouch:0,pitch:0};
  let worst=0;
  for(let i=0;i<900;i++){
    const walking=i>100&&i<500;if(walking){body.gait+=.012;body.yaw+=.002;}
    body.crouch=i>600?Math.min(13,(i-600)*.2):0;body.pitch=i>700?.07:0;
    const limp=i>650?new Set(['L1','R2']):null;
    drawn.update(body,{walking,crouch:body.crouch,pitch:body.pitch,limp});solvePose(pose,body,{walking,limp});
    const hull=poseHull(pose,body);
    drawn.legs.forEach((leg,k)=>{
      for(const [m,bone] of ['femur','tibia','tarsus'].entries()){
        drawn.parts.get(`c01-leg-${leg.id}-${bone}`).bone.getWorldPosition(w);const p=hull.segments[k*3+m].a;
        worst=Math.max(worst,Math.hypot(w.x-p[0],w.y-p[1],w.z-p[2]));
      }
      leg.foot.getWorldPosition(w);const p=hull.segments[k*3+2].b;worst=Math.max(worst,Math.hypot(w.x-p[0],w.y-p[1],w.z-p[2]));
    });
  }
  assert.ok(worst<.05,'max joint deviation '+worst);
});

test('C-01 camera walls cover the hull and leave the arm root clear; the push frees a frame from a leg',()=>{
  const pose=freshPose(),body={x:0,y:0,z:-470,yaw:.6,gait:0,crouch:0,pitch:0};
  for(let i=0;i<6;i++)solvePose(pose,body);
  const hull=poseHull(pose,body);
  const walls=hullWalls(hull,{x:0,z:-470},[]);
  assert.ok(walls.length>=24+9,walls.length);
  // Every leg-bone midpoint and body-box centre is inside some wall.
  const inWall=p=>walls.some(w=>{const s=Math.sin(w.yaw),c=Math.cos(w.yaw),x=p[0]-w.x,z=p[2]-w.z;
    return boxEntry({x:w.x+x*c-z*s,y:p[1],z:w.z+x*s+z*c},{x:w.x+x*c-z*s,y:p[1],z:w.z+x*s+z*c},w,0)!==Infinity;});
  for(const g of hull.segments)assert.ok(inWall(g.a.map((v,i)=>(v+g.b[i])/2)),g.leg);
  // A pivot inside a wall removes that wall (the arm starts at the frame's head).
  const g=hull.segments[4],mid=g.a.map((v,i)=>(v+g.b[i])/2),pivot={x:mid[0],y:mid[1],z:mid[2]};
  assert.ok(insideHull(hull,pivot));
  const clear=hullWalls(hull,pivot,[pivot]);
  assert.ok(clear.every(w=>{const s=Math.sin(w.yaw),c=Math.cos(w.yaw),x=pivot.x-w.x,z=pivot.z-w.z;
    return Math.abs(x*c-z*s)>=w.w/2+.7||Math.abs(x*s+z*c)>=w.d/2+.7||pivot.y<=w.bottom-.7||pivot.y>=w.h+.7;}));
  // A frame standing in the tibia is pushed out until clear of it.
  let x=mid[0],y=mid[1],z=mid[2],k=0;
  for(;k<8;k++){const hit=hullContact(hull,x,z,y-2,y+2,1.6);if(!hit)break;x+=hit.push[0];y+=hit.push[1];z+=hit.push[2];}
  assert.ok(k<8,'pushes');
  assert.equal(insideHull(hull,{x,y,z}),null);
});
