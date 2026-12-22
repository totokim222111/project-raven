// Weight for the patrol fleet. The simulation only knows where a hull is; these
// springs turn its accelerations, shots and hits into joint motion. Nothing
// here feeds back into collision or timing.
import * as T from 'three';
import {walkerRole,wingRole,heavyRole} from './watch-joints.mjs';

const matrix=()=>new T.Matrix4(),vector=()=>new T.Vector3();
const one=new T.Vector3(1,1,1),orient=new T.Quaternion(),turn=new T.Euler();
const matrixA=matrix(),pivot=vector();
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),mix=(a,b,t)=>a+(b-a)*t;
const smooth=(v,a,b)=>{const t=clamp((v-a)/(b-a),0,1);return t*t*(3-2*t);};

// A damped spring with room to overshoot. `kick` is added straight to its speed.
class Spring{
  constructor(rate,damping){this.k=rate*rate;this.c=2*rate*damping;this.x=0;this.v=0;}
  step(goal,dt){
    // Two sub-steps keep a stiff joint stable through a 20 Hz stall.
    const h=dt*.5;
    for(let i=0;i<2;i++){this.v+=((goal-this.x)*this.k-this.v*this.c)*h;this.x+=this.v*h;}
    return this.x;
  }
}
export function makeMotion(u){
  const seed=Math.abs(Number(u?.seed)||0);
  return {at:null,seed,vx:0,vy:0,vz:0,forward:0,right:0,climb:0,thrust:0,flash:0,shot:0,aim:0,pitch:0,fly:0,alarm:0,side:1,reaction:null,hp:null,
    lean:new Spring(9.5,.52),bank:new Spring(8.6,.50),sink:new Spring(13,.46),twist:new Spring(12,.58),
    headX:new Spring(17,.50),headY:new Spring(14,.62),recoil:new Spring(31,.42),jerk:new Spring(20,.40),
    armX:new Spring(15,.60),armY:new Spring(15,.62),offX:new Spring(12,.56),offY:new Spring(12,.60),
    gimbalX:new Spring(19,.68),gimbalY:new Spring(19,.68),pack:new Spring(11,.55),jolt:new Spring(16,.34)};
}
export function readMotion(c,rig,u,time,alert){
  const m=c.motion,dt=m.at==null?0:clamp(time-m.at,0,.05);
  m.at=time;m.dt=dt;m.time=time;
  const vx=u.vx??0,vy=u.vy??0,vz=u.vz??0,sy=Math.sin(u.yaw||0),cy=Math.cos(u.yaw||0);
  // Local axes: ahead is the nose, right is the pilot's right hand.
  m.forward=vx*sy-vz*cy;m.right=vx*cy+vz*sy;
  if(dt>0){
    const inv=1/dt,ax=clamp((vx-m.vx)*inv,-160,160),ay=clamp((vy-m.vy)*inv,-160,160),az=clamp((vz-m.vz)*inv,-160,160),f=1-Math.exp(-16*dt);
    m.ahead=mix(m.ahead??0,ax*sy-az*cy,f);m.beam=mix(m.beam??0,ax*cy+az*sy,f);m.lift=mix(m.lift??0,ay,f);
  }
  m.ahead??=0;m.beam??=0;m.lift??=0;
  m.vx=vx;m.vy=vy;m.vz=vz;m.climb=vy;
  m.fly=mix(m.fly,rig.motor?.flying??Number(rig.airborne??(!u.grounded&&u.y>.2)),1-Math.exp(-10*dt));
  const speed=Math.hypot(vx,vz),dash=u.flight?.dash>0||u.qb>0;
  m.dash=mix(m.dash??0,Number(dash),1-Math.exp(-(dash?26:7)*dt));
  const demand=clamp(speed/(u.spec?.speed||20)*.42+Math.abs(m.ahead)*.006+Math.abs(m.beam)*.006+Math.max(0,vy)*.04,0,1)*(speed>2||m.fly>.4?1:.2);
  m.thrust=mix(m.thrust,Math.max(demand*(.35+.65*m.fly),m.dash),1-Math.exp(-(demand>m.thrust?18:8)*dt));
  // Shots. The rules raise patrolKick to one on the firing frame.
  const kick=rig.patrolKick??0;
  if(kick>m.shot+.2){
    m.recoil.v-=2.9;m.jerk.v+=c.heavy?1.25:1.7;m.jolt.v+=.22;m.side=-m.side;m.burst=1;
  }
  m.shot=kick;m.burst=Math.max(0,(m.burst??0)-dt*5.5);
  // Hits. A new reaction object carries the local direction of the blow.
  const blow=rig.reaction;
  if(blow&&blow!==m.reaction){
    const f=clamp(blow.force??.5,.15,2.2)*(c.heavy?.62:1);
    m.lean.v+=(blow.z??0)*-2.9*f;m.bank.v+=(blow.x??0)*3.1*f;m.twist.v+=(blow.x??0)*2.2*f*m.side;
    m.headX.v+=(blow.z??0)*-5.5*f;m.headY.v+=(blow.x??0)*6.5*f;m.armX.v+=2.4*f;m.offX.v-=2.8*f;m.sink.v-=.62*f;m.jolt.v+=f*.9;
    m.flash=Math.max(m.flash,clamp(.34+.40*f,0,1));
  }
  m.reaction=blow;
  if(m.hp!=null&&u.hp<m.hp-.5)m.flash=Math.max(m.flash,clamp(.30+(m.hp-u.hp)/(u.maxHp||u.hp||1)*4.2,0,1));
  m.hp=u.hp??null;m.flash=Math.max(0,m.flash-dt*7.2);
  const point=u.aim?.point,eye=u.center??(c.model==='tern'?1.4:c.scale*.62);
  let pitch=0;
  if(point&&Number.isFinite(point.y))pitch=clamp(Math.atan2(point.y-(u.y??0)-eye,Math.hypot(point.x-u.x,point.z-u.z)||1),-.72,.85);
  else if(rig.carrier)pitch=clamp((rig.carrier.rotation.x+(rig.body?.rotation.x??0))*.8,-.5,.6);
  const aiming=alert||!!u.pattern||u.aim?.left>0;
  m.aim=mix(m.aim,Number(aiming),1-Math.exp(-(aiming?13:4)*dt));
  m.pitch=mix(m.pitch,pitch,1-Math.exp(-15*dt));
  m.alarm=mix(m.alarm,Number(alert),1-Math.exp(-11*dt));
  return m;
}

const A=vector(),B=vector(),K=vector(),axis=vector(),pole=vector(),to=vector(),bind=vector(),foot=vector();
function solve(m,a,b,from,goal){
  orient.setFromUnitVectors(bind.subVectors(b,a).normalize(),to.subVectors(goal,from).normalize());
  m.compose(from,orient,one).multiply(matrixA.makeTranslation(-a.x,-a.y,-a.z));
}
function hinge(m,o,x=0,y=0,z=0,parent=null,dx=0,dy=0,dz=0){
  pivot.set(o.x+dx,o.y+dy,o.z+dz);
  orient.setFromEuler(turn.set(x,y,z,'YXZ'));
  m.compose(pivot,orient,one).multiply(matrixA.makeTranslation(-o.x,-o.y,-o.z));
  if(parent)m.premultiply(parent);
}
// Two-bone leg. The bind pose supplies the bend direction, so the walker keeps
// its reversed knee and the crawler its forward one.
function planted(m,j,hip,side,lift,ahead,toe,air,spread){
  const a=vectors(j,hip,0),k=vectors(j,hip+1,1),b=vectors(j,hip+2,2);
  A.copy(a).applyMatrix4(m[1]);
  B.copy(b);B.x+=side+spread;B.y+=lift;B.z+=ahead;
  const thigh=a.distanceTo(k),shin=k.distanceTo(b);
  axis.subVectors(B,A);
  const d=clamp(axis.length(),Math.abs(thigh-shin)+.03,thigh+shin-.0006);
  axis.normalize();B.copy(A).addScaledVector(axis,d);
  const along=(d*d+thigh*thigh-shin*shin)/(2*d);
  pole.subVectors(k,a).addScaledVector(axis,-pole.dot(axis)).normalize();
  K.copy(A).addScaledVector(axis,along).addScaledVector(pole,Math.sqrt(Math.max(0,thigh*thigh-along*along)));
  solve(m[hip],a,k,A,K);solve(m[hip+1],k,b,K,B);
  foot.subVectors(B,b);
  hinge(m[hip+2],b,toe,0,0,null,foot.x,foot.y,foot.z);
}
const legPoints=[vector(),vector(),vector()];
const vectors=(j,i,n)=>legPoints[n].set(j[i].x,j[i].y,j[i].z);

// How each role carries itself. stance: foot spread, guard: how high the off hand sits.
const manner=[];
manner[walkerRole.patrol]={stride:1.05,crouch:.004,stance:0,rest:.62,guard:.18,scan:1};
manner[walkerRole.lead]={stride:.92,crouch:-.004,stance:.004,rest:.44,guard:.30,scan:.55};
manner[walkerRole.raider]={stride:1.30,crouch:.030,stance:.018,rest:.34,guard:.72,scan:1.6};
manner[walkerRole.guard]={stride:.80,crouch:.010,stance:.010,rest:.40,guard:.92,scan:.4};
manner[walkerRole.hauler]={stride:.86,crouch:.016,stance:.016,rest:.54,guard:.34,scan:.7};
manner[walkerRole.marshal]={stride:.84,crouch:.002,stance:.012,rest:.36,guard:.46,scan:.45};
manner[walkerRole.battery]={stride:.70,crouch:.034,stance:.030,rest:.50,guard:.30,scan:.35};
manner[walkerRole.warden]={stride:.76,crouch:.002,stance:.014,rest:.32,guard:1.02,scan:.3};

export function poseWalker(p,c,rig,u,time){
  const j=c.joints,m=c.motion,dt=m.dt,w=manner[c.role]??manner[0],big=heavyRole(c.role),body=rig.body?.rotation,motor=rig.motor;
  const speed=Math.hypot(m.forward,m.right),top=u.spec?.speed||18,fly=m.fly;
  const phase=motor?.phase??time*5,skim=Number(!!motor?.skimming);
  const gait=m.dash>.4?0:Math.min(1,speed/8)*(motor?.pace??1)*(1-fly)*(1-skim*.8);
  const fast=clamp(speed/top,0,1.35),ahead=clamp(m.forward/top,-1.2,1.2),beam=clamp(m.right/top,-1.2,1.2);
  const stunned=u.stagger>0?1:0,windup=u.pattern?.phase==='windup'?1:0;
  // Lean into the drive, dig in on the brakes, and settle past centre when it stops.
  const lean=m.lean.step(.10*ahead+.16*fly*ahead+.0032*clamp(m.ahead,-70,70)+.10*m.dash*Math.sign(ahead||1)+.20*stunned+.05*windup,dt);
  const bank=m.bank.step(-.10*beam*(1+fly)-.0036*clamp(m.beam,-70,70)*(1+.6*m.dash),dt);
  const sink=m.sink.step(-w.crouch-.030*skim-(motor?.landing??0)*.074-.085*stunned-.020*m.aim*(1-fly)-.0009*clamp(m.lift,-40,60),dt);
  const waist=clamp(body?.y??0,-.86,.86),twist=m.twist.step(waist,dt),jerk=m.jerk.step(0,dt),jolt=m.jolt.step(0,dt);
  const recoil=m.recoil.step(0,dt);
  const breathe=Math.sin(time*1.9+m.seed)*.0022,sway=Math.cos(phase)*gait,bob=Math.cos(phase*2);
  // Pelvis: weight goes over the planted foot, hips lead the shoulders.
  hinge(p[1],j[1],-lean*.34,sway*.040+twist*.10,-bank*.42-Math.sin(phase)*.050*gait,null,
    .021*Math.sin(phase)*gait+bank*.10,sink-gait*(.016+.013*bob)+breathe,lean*.075);
  const sag=-(body?.x??0)*.20;
  hinge(p[0],j[0],lean*.96+sag+.035*gait*bob*.4-jerk*.045,twist*.90-sway*.075,-bank*.92+Math.sin(phase)*.034*gait+jolt*.050*m.side,p[1],0,0,-jerk*.004);
  const pitchTorso=lean*.62+sag;
  for(let h=0;h<2;h++){
    const s=h?1:-1,f=phase+h*Math.PI,wave=Math.cos(f)*gait*w.stride,raise=Math.max(0,Math.sin(f))*gait;
    // Grounded feet follow the direction of travel. In flight the lead leg tucks and the other trails.
    const course=speed>.4?1/speed:0,goAhead=m.forward*course,goSide=-m.right*course;
    const tuck=fly*(h?.052:.112)*(big?.62:1),trail=fly*(.030+.085*clamp(ahead,-.7,1))+m.dash*(.055*Math.sign(ahead||1))+.0009*clamp(m.ahead,-50,50)*fly;
    const lift=raise*(big?.056:.078)+tuck,reach=wave*(big?.088:.112);
    planted(p,j,h?5:2,reach*goSide+bank*.15*fly,lift,reach*goAhead-trail-(big?.010:.022)*fly,
      -raise*Math.cos(f)*.34*goAhead+fly*(.34+.30*ahead)+m.dash*.16-lean*.18*(1-fly),fly,s*(w.stance+.012*m.aim*(1-fly)-.010*fly));
  }
  // The weapon arm: shoulder follows the torso, elbow cancels it so the bore stays on the pilot's line.
  const aim=m.aim,swing=Math.cos(phase)*gait;
  const down=mix(w.rest+.10*Math.sin(time*.9+m.seed),-m.pitch,aim);
  const shoulder=m.armX.step(mix(.10-swing*.20+fly*.24,-.34-.30*m.pitch,aim)+jerk*.075,dt);
  const inward=m.armY.step(mix(-.05,-.10+waist*.05,aim),dt);
  hinge(p[8],j[8],shoulder,inward,.05+.10*fly-.05*aim+bank*.24,p[0],0,0,-Math.abs(jerk)*.006);
  hinge(p[9],j[9],down-shoulder-pitchTorso-Math.abs(recoil)*1.05-jerk*.030,inward*-.6,0,p[8],0,0,recoil*.16);
  hinge(p[15],j[15],0,0,0,p[9],0,0,clamp(recoil*1.5,-.085,.012));
  // Off hand: a shield comes up in front of the core, a claw winds back before it strikes.
  const guard=(u.guarded||u.shielded||aim>.4?1:.25)*w.guard,strike=c.role===walkerRole.raider?windup*.9:0;
  const off=m.offX.step(mix(.16+swing*.22+fly*.20,-.46*w.guard,guard)+strike,dt),cover=m.offY.step(-.10-.46*guard+.5*strike,dt);
  hinge(p[10],j[10],off,cover*.55,-.05-.10*fly+bank*.24+.10*guard,p[0]);
  hinge(p[11],j[11],mix(.46-swing*.15,.10-off*.7-m.pitch*.35,guard)-pitchTorso*.6,cover,-.06*guard,p[10]);
  // Sensor head hunts while idle, snaps onto the target and gets thrown by a hit.
  const look=Math.sin(time*(.53+.11*w.scan)+m.seed*1.7),glance=smooth(look,-.35,.35)*2-1;
  const hx=m.headX.step(mix(.04+.05*Math.sin(time*.71+m.seed),-m.pitch*.92,aim)-pitchTorso*.75+.16*stunned,dt);
  const hy=m.headY.step(mix(glance*.46*w.scan*(1-.5*fast),clamp((waist-twist)*2.2,-.5,.5),aim),dt);
  hinge(p[12],j[12],hx,hy,bank*.34,p[0]);
  // Shoulder mounts elevate independently and take turns with the blow-back.
  const rail=c.role===walkerRole.battery,box=c.role===walkerRole.marshal||c.role===walkerRole.lead||c.role===walkerRole.raider;
  const elevate=m.pack.step(rail?mix(.10,-m.pitch,aim)-pitchTorso*.8:box?-.46*aim:0,dt);
  for(const h of [0,1]){
    const turnRate=c.role===walkerRole.hauler&&h?.34*glance*(1-aim):0,own=m.side===(h?1:-1)?1:0;
    hinge(p[13+h],j[13+h],elevate+(box?own*m.burst*.10:0),turnRate,jolt*.05,p[0],0,0,rail?-own*m.burst*m.burst*.052:0);
  }
  // Thrust vectoring. Each bell swings toward the side that has to be pushed.
  const need=clamp(.34+.0060*(m.lift+18)*fly+.06*m.climb,-.2,1.25),back=clamp(m.forward*.055+m.ahead*.018,-1,1);
  const gx=m.gimbalX.step(-mix(.12,need,fly)*(1-.72*Math.max(0,back))-.55*Math.max(0,-back),dt);
  const gy=m.gimbalY.step(clamp(m.right*.028+m.beam*.013,-.62,.62),dt);
  const roll=clamp(bank*1.6,-.34,.34);
  hinge(p[16],j[16],gx-roll,gy-.06,0,p[0]);hinge(p[17],j[17],gx+roll,gy+.06,0,p[0]);
}

export function poseWing(p,c,rig,u,time){
  const j=c.joints,m=c.motion,dt=m.dt,body=rig.body?.rotation,top=u.spec?.speed||23;
  const ahead=clamp(m.forward/top,-1.2,1.2),beam=clamp(m.right/top,-1.2,1.2),cutter=c.role===wingRole.cutter,buoy=c.role===wingRole.buoy;
  const stunned=u.stagger>0?1:0,gust=Math.sin(time*2.3+m.seed)*.021+Math.sin(time*3.7+m.seed*2.1)*.012;
  const lean=m.lean.step(.16*ahead+.0038*clamp(m.ahead,-80,80)+.18*m.dash+stunned*.32,dt);
  const bank=m.bank.step((-.40*beam-.0050*clamp(m.beam,-80,80))*(buoy?.45:1)*(cutter?1.35:1)+stunned*.4*Math.sin(time*9),dt);
  const twist=m.twist.step(clamp(body?.y??0,-.9,.9),dt),jerk=m.jerk.step(0,dt),jolt=m.jolt.step(0,dt),recoil=m.recoil.step(0,dt);
  const heave=m.sink.step(-.0011*clamp(m.lift,-60,60),dt);
  hinge(p[0],j[0],lean-jerk*.035+gust*.5,twist*.55,-bank+gust+jolt*.10*m.side,null,0,heave+Math.sin(time*1.7+m.seed)*.012,-jerk*.006);
  const hunt=Math.sin(time*.83+m.seed),aim=m.aim;
  hinge(p[1],j[1],m.headX.step(mix(.18+.10*hunt,-m.pitch,aim)-lean,dt),m.headY.step(mix((smooth(hunt,-.4,.4)*2-1)*.62,(twist)*.3,aim),dt),bank*.55,p[0]);
  // Pods lead the hull: they tilt into the turn first, then the fuselage follows its own spring.
  const tilt=m.gimbalX.step(clamp(.36*ahead+.010*m.ahead+.42*m.dash-.05*m.climb,-.62,.86),dt),yaw=m.gimbalY.step(clamp(.020*m.beam,-.30,.30),dt);
  for(let i=0;i<2;i++){
    const s=i?1:-1,pod=i?4:2,fan=pod+1,wingAt=i?8:7;
    hinge(p[pod],j[pod],tilt+s*bank*.34,yaw,-bank*.30+s*.035,p[0]);
    const spin=rig.rotors?.[i]?.rotation.y??time*(i?34:-34);
    hinge(p[fan],j[fan],0,spin,0,p[pod]);
    // Wings load up with lift. The cutter also shears its blades forward in a dash.
    const flex=clamp(.0022*m.lift+.05*Math.abs(beam),-.16,.24)+(buoy?0:Math.sin(time*2.6+m.seed+i)*.018);
    hinge(p[wingAt],j[wingAt],-tilt*.55-bank*s*.30,cutter?-s*(.10-.42*m.dash):s*.16*m.dash,s*flex-s*.03,p[pod]);
  }
  hinge(p[6],j[6],mix(.05,-m.pitch,aim)-lean,twist*.2,0,p[0],0,0,clamp(recoil*.6,-.034,.006));
  hinge(p[9],j[9],-lean*.5+m.climb*-.006,clamp(-m.beam*.010-bank*.35,-.42,.42),0,p[0]);
}
