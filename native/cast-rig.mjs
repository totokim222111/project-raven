import * as T from 'three';

// Metres, looking down the berth (+Z). Same joint order as field-frame.
const rest=[[0,107,4],[0,77,0],[0,72,0],
  [-29,105,0],[-35,84,1],[-37,65,11],[29,105,0],[35,84,1],[37,65,11],
  [-14,72,0],[-16,45,0],[-19,16,0],[14,72,0],[16,45,0],[19,16,0]];
const parents=[1,2,-1,1,3,4,1,6,7,2,9,10,2,12,13];
const order=[2,1,0,3,4,5,6,7,8,9,10,11,12,13,14];
const names=['head','core','pelvis','upper.R','lower.R','hand.R','upper.L','lower.L','hand.L',
  'thigh.R','shin.R','foot.R','thigh.L','shin.L','foot.L'];
const ease=T.MathUtils.smoothstep, mix=T.MathUtils.lerp;
export const firstLift=5.2,airtime=4.6,period=10.8;
export const landing=firstLift+airtime;
export const portJoint=p=>p.row<2?1:p.row===2?2:(p.side<0?9:12)+p.row-3;
export function giantPose(t,fall=0,fault=Infinity){
  const n=Math.max(0,Math.floor((t-firstLift)/period)),f=t-firstLift-n*period;
  const side=n%2?-1:1,first=n===0;
  const a=T.MathUtils.clamp(f/airtime,0,1),progress=ease(a,0,1);
  const impact=f-airtime,walk=ease(impact,1.02,4.96);
  const sink=ease(fall,1.86,6.32),rise=ease(t,0,3.8);
  const compression=ease(f,-1.16,-.39)*(1-ease(f,-.39,.12))
    +ease(impact,0,.29)*(1-ease(impact,.29,1.42))
    +ease(f,period-1.16,period-.39)*(1-ease(f,period-.39,period+.12));
  const flight=ease(a,0,.25)*(1-ease(a,.68,1));
  // Thrust builds slowly. The final metre is uncushioned, then the suspension takes the load.
  const altitude=59*(a*a*(1-a)*6.75);
  const x=mix(first?-9:-side*9,side*9,progress);
  const z=mix(first?-134:-42,-68,progress)+26*walk;
  const y=mix(first?-3.7:0,0,progress)-105*(1-rise)+altitude;
  // A broken actuator yields under load. The IK solver keeps both feet
  // planted and folds the knee further on the next touchdown.
  const buckle=ease(t-fault,0,1.14)*(1-flight*.81)*(1-sink);
  const press=(1-rise)*.78+compression+.74*buckle;
  const roll=Math.sin(walk*Math.PI*2);
  const shift=-2.86-press*13.6-1.6*roll*roll-buckle*7.6;
  const pitch=-.94*sink;
  return {x,y:y*(1-sink)-83*sink,z:z-(z+157)*sink,pitch,t,fall,shift,flight,side,buckle,
    walk,roll,press,sink,impact,thrust:ease(f,-.72,.45)*(1-ease(a,.58,.96))*(1-sink)};
}
export function automaton(){
  const bones=rest.map((pt,i)=>{
    const b=new T.Bone();b.name='C00.'+names[i];b.position.set(...pt);
    if(parents[i]>=0)b.position.sub(new T.Vector3(...rest[parents[i]]));
    return b;
  });
  for(const i of order)if(parents[i]>=0)bones[parents[i]].add(bones[i]);
  const root=bones[2];
  root.updateMatrixWorld(true);
  const skeleton=new T.Skeleton(bones);
  const delta=bones.map(()=>new T.Matrix4()),local=bones.map(()=>new T.Matrix4());
  function pose(state){
    const {t,flight,walk,press,shift,sink,side,roll,impact}=state;
    const twist=.42*Math.sin(t*1.02)+side*flight*.21;
    const kick=impact<0?0:Math.sin(impact*11)*Math.exp(-impact*3.8);
    root.position.set(-roll*3.5,72+shift-sink*17,0);
    root.rotation.set(0,0,0);
    bones[1].rotation.set(.07+.34*press-.17*flight+.46*sink+.09*kick,twist,-.055*roll+.12*side*flight,'YXZ');
    bones[0].rotation.set(.13-.31*press+.19*flight+.64*sink,-.72*twist,-.13*side*flight);
    for(const s of [-1,1]){
      const upper=s<0?3:6,hip=s<0?9:12;
      const swing=s*(roll*.41+.25*Math.sin(t*1.02-.48));
      bones[upper].rotation.set(swing+.57*flight-.39*press+.45*sink,.17*s,s*(.086+.35*flight+.19*press));
      bones[upper+1].rotation.set(-.23-.42*press-.33*flight-.21*swing-.77*sink,0,s*.08);
      bones[upper+2].rotation.set(.13+.22*Math.sin(t*2.4+s)-.33*flight,.15*s,0);
      // Two-link IK in the sagittal plane. While the other leg advances,
      // keep this sole still on the quay. Each knee folds with a different lag in flight.
      const step=T.MathUtils.clamp(walk*2-(s<0?0:1),0,1);
      const lift=Math.sin(Math.PI*step)**2;
      const dz=26*(ease(step,0,1)-walk);
      const vertical=56+shift-lift*8.7,offset=s*5,reach=offset+roll*3.5;
      const dy=Math.sqrt(vertical*vertical+reach*reach-offset*offset);
      const cant=Math.atan2(reach,vertical)-Math.atan2(offset,dy);
      const knee=Math.acos(T.MathUtils.clamp((dz*dz+dy*dy-27**2-29**2)/(2*27*29),-1,1));
      const hipPitch=-Math.atan2(dz,dy)-Math.atan2(29*Math.sin(knee),27+29*Math.cos(knee));
      const trailing=s*side,lag=Math.sin(impact*2.1+s*.85);
      const thigh=mix(hipPitch,.07+.44*trailing+.2*lag,flight)-.8*sink;
      const shin=mix(knee,.94-.32*trailing-.19*lag,flight)+1.38*sink;
      bones[hip].rotation.set(thigh,0,cant+.17*s*flight,'ZXY');
      bones[hip+1].rotation.set(shin,0,0);
      bones[hip+2].rotation.set(-thigh-shin+flight*(.89+.22*lag)+lift*.22,0,-cant);
    }
    // Derive attachment transforms in cast space, independent of when the
    // renderer traverses the scene or how often an XR frame draws.
    for(const i of order){
      bones[i].updateMatrix();
      if(i===2)local[i].copy(root.matrix);
      else local[i].multiplyMatrices(local[parents[i]],bones[i].matrix);
      delta[i].multiplyMatrices(local[i],skeleton.boneInverses[i]);
    }
  }
  return {root,skeleton,delta,pose};
}
const model=automaton(),point=new T.Vector3();
let lastTime,lastFall,lastBuckle;
export function worldPoint(state,id,x,y,z){
  if(lastTime!==state.t||lastFall!==state.fall||lastBuckle!==state.buckle){
    lastBuckle=state.buckle;
    model.pose(state);lastTime=state.t;lastFall=state.fall;
  }
  point.set(x,y,z).applyMatrix4(model.delta[id]);
  const c=Math.cos(state.pitch),s=Math.sin(state.pitch);
  return {x:state.x+point.x,y:state.y+c*point.y-s*point.z,z:state.z+s*point.y+c*point.z};
}
export function axle(state,side){
  return worldPoint(state,side<0?10:13,17*side,43,19.4);
}
export function socket(t,head,fall=0,fault=Infinity){
  return worldPoint(giantPose(t,fall,fault),head?0:1,0,head?113:90,head?16:30);
}
export function sole(state,side){
  return worldPoint(state,side<0?11:14,19*side,0,0);
}

