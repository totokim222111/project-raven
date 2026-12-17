// Rigid leg IK. All lengths are measured from the mounted part's pivots.
// The only persistent data are the contact point of each shoe and the sprung mass.
import * as T from 'three';
const {clamp,lerp,smoothstep}=T.MathUtils;
const TAU=Math.PI*2;
const v=()=>new T.Vector3(),q=()=>new T.Quaternion();
const easing=(rate,dt)=>1-Math.exp(-rate*dt);
const wrap=x=>Math.atan2(Math.sin(x),Math.cos(x));
const target=v(),axis=v(),pole=v(),knee=v(),lower=v(),a=v();
const qParent=q(),qSole=q(),qGrip=q(),correction=q(),toe=new T.Euler(0,0,0,'YXZ');

// Solve the intersection of the thigh and shin spheres. The pole picks the bend
// plane, so a reverse knee does not flip on an idle-to-boost transition.
export function placeLeg(leg,x,y,z,poleX,poleZ,pitch=0,yaw=0,roll=0){
  const {hip,shin,ankle,calf,heel}=leg;
  const lenA=leg.upperLength??=calf.length(),lenB=leg.lowerLength??=heel.length();
  if(!leg.upper){leg.upper=calf.clone().normalize();leg.lower=heel.clone().normalize();}
  axis.set(x,y,z).sub(hip.position);
  const reach=axis.length(),span=clamp(reach,Math.abs(lenA-lenB)+.001,lenA+lenB-.001);
  if(reach<1e-5)axis.set(0,-1,0);else axis.divideScalar(reach);
  target.copy(axis).multiplyScalar(span);
  const along=(lenA*lenA-lenB*lenB+span*span)/(2*span);
  const offset=Math.sqrt(Math.max(0,lenA*lenA-along*along));
  pole.set(poleX,0,poleZ);pole.addScaledVector(axis,-pole.dot(axis));
  if(pole.lengthSq()<1e-6)pole.set(1,0,0).addScaledVector(axis,-axis.x);
  knee.copy(axis).multiplyScalar(along).addScaledVector(pole.normalize(),offset);
  lower.subVectors(target,knee).normalize();
  hip.quaternion.setFromUnitVectors(leg.upper,knee.normalize());
  qParent.copy(hip.quaternion).invert();
  shin.quaternion.setFromUnitVectors(leg.lower,lower.applyQuaternion(qParent));
  qSole.setFromEuler(toe.set(pitch,yaw,roll,'YXZ'));
  ankle.quaternion.copy(shin.quaternion).invert().multiply(qParent).multiply(qSole);
  leg.reachError=Math.abs(reach-span);
}

function motionState(){
  return {cycle:0,pace:0,dash:0,rush:0,flying:0,glide:0,weight:0,impact:0,
    down:0,turn:0,side:0,ahead:1,quickX:0,quickZ:0,brake:0,lastSpeed:0,
    prevY:0,angular:0,age:0,planted:0,landing:0};
}
function oscillate(m,dt){
  // Critically damped suspension. Closed form survives slow capture and pauses.
  const rate=16.5,vc=m.impact+rate*m.weight,h=Math.exp(-rate*dt);
  m.weight=(m.weight+vc*dt)*h;
  m.impact=(m.impact-rate*vc*dt)*h;
}
function locomotion(rig,body,dt,airborne){
  const m=rig.motor??=motionState(),s=rig.root.scale.x||1;
  const vx=body.vx||0,vz=body.vz||0,speed=Math.hypot(vx,vz)/s;
  const yaw=-rig.root.rotation.y;
  m.cos=Math.cos(yaw);m.sin=Math.sin(yaw);
  const step=easing(13,dt),fast=easing(21,dt);
  const deltaYaw=wrap(yaw-(m.lastYaw??yaw));
  const travelX=(body.x-(m.lastX??body.x))/s,travelZ=(body.z-(m.lastZ??body.z))/s;
  const move=Math.hypot(travelX,travelZ);
  const teleported=move>Math.max(4,1.8*speed*dt);
  const ab=!!body.ab||!!body.bossMotion,quick=body.qb>0||body.flight?.dash>0||rig.signal?.quick===true;
  const hover=rig.legKind==='quad'&&airborne&&!ab&&
    (body.hovering||(rig.pilot&&Math.abs(body.vy??0)<3.1&&!body.stagger));
  m.skimming=!!rig.patrol&&speed>(m.skimming?8:10.5);
  const glide=m.skimming||!!body.glide||ab||quick||hover||body.hover||Boolean(body.spec?.flightRole&&speed>14);
  m.hover=lerp(m.hover??0,hover?1:0,step);
  const dy=body.vy??(dt>0?(body.y-(m.lastY??body.y))/dt:0);
  if(!airborne&&m.wasAir&&!teleported){
    m.impact+=clamp(-m.prevY*.56,2.4,17);
    m.landing=1;
  }
  if(teleported){m.impact=0;m.weight=0;m.cycle=0;}
  m.landing=Math.max(0,m.landing-dt*3.8);
  m.wasAir=airborne;m.prevY=dy;m.lastY=body.y;
  m.lastX=body.x;m.lastZ=body.z;m.lastYaw=yaw;
  oscillate(m,dt);
  m.flying=lerp(m.flying,airborne?1:0,airborne?step:fast);
  m.glide=lerp(m.glide,glide?smoothstep(speed,.9,7):0,step);
  m.rush=lerp(m.rush,ab?1:0,step);
  m.dash=lerp(m.dash,quick?1:0,easing(quick?33:11,dt));
  if(quick){
    const x=rig.signal?.quickX??body.qx??vx,z=rig.signal?.quickZ??body.qz??vz,l=Math.hypot(x,z)||1;
    m.quickX=(x*m.cos+z*m.sin)/l;
    m.quickZ=(z*m.cos-x*m.sin)/l;
  }
  m.turn=lerp(m.turn,clamp(deltaYaw/Math.max(.01,dt),-2.2,2.2),step);
  if(speed>.23){
    m.side=lerp(m.side,(vx*m.cos+vz*m.sin)/(speed*s),fast);
    m.ahead=lerp(m.ahead,(vx*m.sin-vz*m.cos)/(speed*s),fast);
  }
  const stop=clamp((m.lastSpeed-speed)/Math.max(.002,dt)/76,0,1);
  m.brake=lerp(m.brake,stop,easing(stop>m.brake?22:8,dt));m.lastSpeed=speed;
  const stride=rig.legKind==='heavy'?3.05:rig.legKind==='quad'?3.37:3.54;
  const walk=glide||airborne?0:smoothstep(speed,.1,2);
  m.pace=lerp(m.pace,walk,step);
  m.rate=clamp(speed,0,14);
  const miles=!teleported&&move>1e-6?move:speed*dt;
  const stepLength=lerp(1.32,stride,smoothstep(speed,0,6));
  if(!airborne&&!glide)m.cycle=(m.cycle+Math.min(2.92*dt,miles/stepLength)+Math.abs(deltaYaw)*.79)%1;
  // Increase the aerial fraction when speed is too high for a supported
  // half-cycle. An extra leg pair has less fore/aft clearance at the hip.
  const travelPerCycle=Math.max(stepLength,speed/2.92);
  const span=rig.legKind==='quad'?.893:1.485;
  m.duty=Math.min(lerp(.59,.43,smoothstep(speed,3,10)),span/travelPerCycle);
  m.stroke=.5*travelPerCycle*m.duty*m.pace;
  m.phase=m.cycle*TAU;
  m.stationary=Math.abs(m.turn)<.045&&speed<.08;
  m.teleported=teleported;
  m.mode=quick?'quick':ab?'assault':body.abPhase==='charge'?'charge':hover?'hover':airborne?'air':
    m.landing>.01?'land':glide&&speed>1?'glide':walk>.01?'walk':m.stationary?'idle':'pivot';
  return m;
}

function legCycle(rig,leg,body,m,dt,spread,defeat){
  const {side:s,rear,hip,base,calf,heel}=leg;
  const quad=rig.legKind==='quad',reverse=rig.legKind==='reverse';
  const scale=rig.root.scale.x||1;
  const pivot=m.turn*(m.stationary?0:1)*(1-m.glide)*(1-m.flying);
  const {pace,glide,dash,rush,flying,quickX,quickZ}=m;
  const settle=1-Math.max(glide,rush,dash,flying);
  hip.position.copy(base);
  const torso=rig.body.position;
  hip.position.x+=torso.x*.81;
  hip.position.y+=torso.y-rig.bindY;
  hip.position.z+=torso.z*.84;
  const phase=(m.cycle+(s>0?.5:0)+(rear?.5:0))%1;
  const duty=m.duty;
  const contact=phase<duty,t=contact?phase/duty:(phase-duty)/(1-duty);
  const smooth=t*t*(3-2*t),lift=contact?0:Math.sin(t*Math.PI)**2;
  const wave=contact?1-2*t:2*smooth-1;
  const reach=m.stroke*wave;
  let x=base.x+calf.x+heel.x+s*(spread+(quad?.093:0));
  let z=base.z+calf.z+heel.z+(quad?(rear?-.115:-.332):s*.035);
  x+=m.side*reach*.925-s*.182*glide*m.side+.07*s*pace*lift;
  z-=m.ahead*reach+.121*pivot*wave*s;
  const slide=(s===1?-.266:.42)*glide;
  z+=slide*m.ahead+glide*.105;
  x-=m.side*slide;
  const qbTrailing=s*quickX<=0;
  x-=quickX*dash*(qbTrailing?.588:.247);
  z-=quickZ*dash*(qbTrailing?.724:.451);
  z+=rush*(s===1?.746:.512)+flying*(s===1?.14:.342)-m.brake*m.ahead*.266;
  const hock=reverse?.072:0;
  const swing=lift*(pace*(.329+hock)+Math.min(.218,Math.abs(pivot)*.136));
  const kneeUp=defeat*(s<0?.098:.018);
  let y=rig.footHeight+swing+flying*(s===1?.426:.261)+rush*.136+
    dash*(qbTrailing?.069:.301)+glide*.026+kneeUp;
  // Four level thrust outlets. Spread the bogies diagonally around the
  // centre of mass, then let both pairs sweep back under lateral load.
  const flare=quad?m.hover*(1-.354*dash):0;
  if(flare>0){
    x+=s*flare*(rear?.652:.972);
    z+=flare*(rear?.256:-.773);
    y=lerp(y,rig.footHeight+1.093+.086*dash+.047*s*m.side*glide,flare);
  }
  const lock=contact&&pace>.78&&settle>.92&&Math.abs(pivot)<1.5&&!m.teleported;
  if(lock){
    if(leg.planted){
      // Undo root translation and heading while the shoe is bearing weight.
      const dx=(leg.shoeX-body.x)/scale,dz=(leg.shoeZ-body.z)/scale;
      const tx=dx*m.cos+dz*m.sin,tz=dz*m.cos-dx*m.sin;
      if(Math.hypot(tx-x,tz-z)<.84){x=tx;z=tz;}
      else leg.planted=false;
    }
    m.planted++;
  }
  if(defeat>.001)z+=defeat*(s===1?-.622:.673);
  let pitch=lift*(t-.46)*pace*.95-flying*.365-rush*.271-dash*(qbTrailing?.214:.056);
  pitch=lerp(pitch,(rear?.104:-.104)-.117*glide,flare);
  const yaw=-s*(quad?.178+.343*flare:.072)+(lock&&leg.planted?clamp(wrap(-rig.root.rotation.y-leg.shoeYaw),-.33,.33):0);
  // Keep a planted ankle at full sole height, limiting horizontal reach when
  // the projected target is past the two-link limit.
  const dx=x-hip.position.x,dz=z-hip.position.z;
  const maxReach=(leg.upperLength??calf.length())+(leg.lowerLength??heel.length())-.004;
  const radius=Math.sqrt(Math.max(.0001,maxReach*maxReach-(hip.position.y-y)**2));
  const ratio=Math.min(1,radius/Math.max(.0001,Math.hypot(dx,dz)));
  x=hip.position.x+dx*ratio;z=hip.position.z+dz*ratio;
  if(lock&&!leg.planted){
    leg.shoeX=body.x+(x*m.cos-z*m.sin)*scale;
    leg.shoeZ=body.z+(z*m.cos+x*m.sin)*scale;
    leg.shoeYaw=-rig.root.rotation.y;
  }
  leg.planted=lock;
  if(!leg.pin||m.teleported)leg.pin=v().set(x,y,z);
  const rate=lock||m.teleported?1:easing(dash>.24?33:26,dt);
  leg.pin.lerp(a.set(x,y,z),rate);
  if(!airborneClearance(m)&&contact&&settle>.92)leg.pin.y=y;
  // The rear pair flexes away from the front pair to avoid crossing.
  placeLeg(leg,leg.pin.x,leg.pin.y,leg.pin.z,s*(quad?.88+.492*flare:.233),reverse||rear?1:-1,
    pitch,yaw,-quickX*dash*.126);
}
const airborneClearance=m=>m.flying>.09||m.rush>.055||m.dash>.086;

function gimbal(rig,body,m,dt,brace,coil,follow,airborne){
  const upper=rig.body,neck=rig.head;
  const {dash,rush,glide,flying,side,quickX,quickZ,pace}=m;
  // The pelvis carries the hips. Counter-rotate it under the aiming turntable.
  if(rig.bones?.pelvis){
    const hips=rig.bones.pelvis;
    hips.quaternion.copy(upper.quaternion).invert();
    hips.quaternion.multiply(correction.setFromEuler(toe.set(
      -.041*rush,.072*Math.sin(m.phase)*pace,.039*Math.cos(m.phase)*pace,'YXZ')));
  }
  const look=-clamp((rig.waistDrive?.twist??0)*.186+m.turn*.099,-.375,.375);
  if(neck){
    neck.rotation.set(
      .022+clamp(-upper.rotation.x*.79,-.24,.364)+.018*Math.sin(m.age*1.38),
      lerp(neck.rotation.y,look,easing(17,dt)),-upper.rotation.z*.59,'YXZ');
  }
  for(let i=0;i<rig.arms.length;i++){
    const arm=rig.arms[i],elbow=rig.forearms?.[i],hand=rig.hands?.[i];
    const sideSign=i===1?1:-1,info=arm.userData,swing=body.swings?.[1-i];
    const kick=info.kick||0,balance=Math.sin(m.phase+.38)*pace*sideSign;
    const tucked=dash*.7+rush*.45+flying*.21,point=info.melee?.09:.31;
    const aim=(body.pattern||rig.aimPulse>0?1:rig.signal?.brace??0);
    const pistol=info.melee?0:1;
    const reaction=swing?1:Math.min(1,(info.cut||0)*1.36);
    const armSwing=balance*(.182-.104*aim);
    if(!elbow){
      arm.rotation.x+=armSwing-.262*tucked;
      arm.rotation.z+=sideSign*(.11*glide+.174*dash);
      continue;
    }
    if(body.bareHands||swing?.bare){
      // Local -Z is forward. Roll the near shoulder in as the elbow opens,
      // leaving the off hand folded in guard at chest height.
      const extend=swing?.bare?follow:0,draw=swing?.bare?coil:0;
      arm.rotation.set(.27-.61*draw+1.23*extend+.08*armSwing,
        sideSign*(.06+.23*draw-.41*extend),sideSign*(.19+.24*draw-.11*extend),'YXZ');
      elbow.rotation.set(1.36+.27*draw-1.32*extend,sideSign*.06,-sideSign*(.26-.24*extend),'ZXY');
      hand.rotation.set(-.29+.16*extend,0,sideSign*(.32-.27*extend));
      continue;
    }
    const wind=lerp(1,0,reaction);
    // The old shoulder already contains close attacks, stagger and recoil.
    arm.rotation.x+=wind*(-.201*pistol+armSwing-.394*tucked-.14*glide+.11*kick);
    arm.rotation.z+=wind*sideSign*(.101+tucked*.267+.11*glide+.051*balance);
    arm.rotation.y+=wind*(-.081*sideSign+.079*side+.128*quickX*dash);
    const flex=point+.093*brace+.173*aim+.168*tucked+.196*kick+.157*Math.max(0,-balance);
    const strike=.512*coil-.322*follow;
    elbow.rotation.set(lerp(flex,strike,reaction),sideSign*(.024+.097*reaction),
      -sideSign*(.044+.144*tucked+.182*reaction),'ZXY');
    // Solve wrist against shoulder + elbow. Aimed equipment stays level despite
    // hip lean and piston travel, except on the authored close-range stroke.
    qParent.copy(upper.quaternion).multiply(arm.quaternion).multiply(elbow.quaternion).invert();
    const pitch=-.092-.168*(info.melee?1:0)-.213*rush+.132*kick+.103*aim+.098*quickZ*dash;
    qGrip.setFromEuler(toe.set(pitch,upper.rotation.y+.026*sideSign+.091*quickX*dash,
                                upper.rotation.z*.34+sideSign*(.066+.137*tucked),'YXZ'));
    hand.quaternion.multiplyQuaternions(qParent,qGrip).slerp(correction.identity(),reaction*.91);
  }
}
export function driveJoints(rig,body,time,dt,{fly,walk,bracing=0,coil=0,throwing=0,charge=0,backlash=0}){
  dt=clamp(dt,0,.086);
  const m=locomotion(rig,body,dt,fly);
  const {pace,phase,side,ahead,dash,quickX,quickZ,rush,glide,flying,brake}=m;
  const tracks=!!rig.tracks,quad=rig.legKind==='quad',reverse=rig.legKind==='reverse';
  const signal=rig.pilot?rig.signal:null;
  const limp=signal?.slump??0;
  const kneel=Math.max(body.defeatKneel??0,limp*.79);
  m.age+=dt;m.planted=0;
  const trunk=rig.body;
  const rise=(.037*Math.cos(2*phase-.22)-.196)*pace;
  const compression=clamp(m.weight,0,.344)+.071*brake;
  const ride=reverse?.214:quad?.132:.086;
  const lateral=quickX*dash*.192+side*glide*.094;
  const leanX=quickZ*dash*.207-.113*rush-.076*ahead*glide+.144*brake*ahead;
  trunk.rotation.x+=leanX-.082*pace+.145*compression+.012*Math.sin(m.age*2.07);
  trunk.rotation.z-=lateral+.028*pace*Math.cos(phase);
  trunk.position.x+=lateral*.654+.076*Math.sin(phase)*pace;
  trunk.position.z+=quickZ*dash*.152-.111*rush-.023*pace+.082*brake;
  if(!tracks&&rig.legs.length){
    trunk.position.y+=rise-ride-compression-.173*glide-.155*dash+.107*flying
      -.045*Math.sin(time*8)*walk+.012*Math.sin(m.age*2.01);
    trunk.position.y=Math.max(trunk.position.y,rig.bindY-1.071);
  }else trunk.position.y-=.439*compression+.074*dash;
  if(signal){
    const plant=m.landing*signal.load;
    trunk.position.y-=limp*.51+.104*plant+.085*signal.brace*(1-flying);
    trunk.position.x-=limp*.12;
    trunk.rotation.x+=.252*limp-.246*signal.approach+.193*signal.flare+.096*plant;
    trunk.rotation.z+=.114*signal.bank*flying;
  }
  gimbal(rig,body,m,dt,bracing,coil,throwing,fly);
  if(!tracks&&!rig.short){
    const spread=.032+.118*bracing+.126*backlash+.055*charge+.044*dash;
    for(const leg of rig.legs)legCycle(rig,leg,body,m,dt,spread,kneel);
    if(quad)for(const leg of rig.rearLegs)legCycle(rig,leg,body,m,dt,spread,kneel);
  }else if(!tracks){
    // Dedicated raised-heel mount. The boot is rigidly built into its shin casting.
    for(let i=0;i<rig.legs.length;i++){
      const leg=rig.legs[i],sign=i?1:-1;
      leg.hip.position.y+=trunk.position.y-rig.bindY;
      leg.hip.rotation.x=sign*.39*Math.sin(phase)*pace-.31*dash-.342*flying-.221*glide;
      leg.shin.rotation.x=-.021-.41*compression-.291*flying-.104*pace+.223*rush;
    }
  }
}
