// What the drawing of C-02 (tools/c02/forge.mjs) and the machine in the field (c02-armour.mjs) must agree on: which bones
// there are, where they rest and how the jacks of a leg reach between them. World units, x to the machine's left, y up,
// z ahead of it. camel-layout.mjs owns the legs themselves.
import * as T from 'three';
import {fortress as F,legIds,legPose} from './camel-layout.mjs';

export const size=.405;
// Along a leg's bones z runs down the bone and y looks ahead.
export const limbBones=['thigh','shin','foot','gear','hip0','hip1','knee0','knee1','heel0','heel1'];
export const trunkBones=['hull','neck','head','brace0','brace1','tail0','tail1','tail2','tail3','tail4',
  'shutterF','shutterR','rotorF','rotorR','hatchL','hatchR','core','mount','gun','radar','fan'];
export const thigh=F.thigh*size,shin=F.shin*size,deck=F.deck*size,belly=F.bottom*size,ankle=F.foot.h*size;
export const hipAt=[F.hips.across*size,(F.bottom+2)*size],hipZ=[F.hips.front*size,F.hips.rear*size];
export const domes=F.humps.map(h=>h.along*size),coreZ=F.core.along*size,flak=F.guns.map(g=>[-g.across*size,g.along*size]);
// Where the turning parts of the trunk hang.
export const neckAt=[0,28.7,23.9],headAt=[0,35.7,30.5],tailAt=[0,27.4,-24.1],link=2.62,droop=[5,12,20,28,36],
  mountAt=[0,20.1,0],gunAt=[0,-2.1,0],radarAt=[0,37.35,17.6],fanAt=[0,23.2,-24.35];
// Jacks: what the barrel stands on and where, what the rod pushes and where, how long the two are drawn.
export const hipJack=[-8.2,-6.7],jacks=[
  {base:'hull',p:[0,.25,0],load:'thigh',q:[0,-2.2,3.4],barrel:5.0,rod:5.9},
  {base:'thigh',p:[0,-2.1,1.9],load:'shin',q:[0,-3.0,2.2],barrel:5.5,rod:6.2},
  {base:'foot',p:[0,2.25,-3.0],load:'shin',q:[0,-1.75,7.7],barrel:4.3,rod:4.7}
];
export const brace={p:[0,26.1,25.4],q:[0,-1.35,4.3],barrel:3.0,rod:3.5};

const X=new T.Vector3(1,0,0),x=new T.Vector3(),y=new T.Vector3(),z=new T.Vector3(),a=new T.Vector3(),b=new T.Vector3();
const spin=new T.Matrix4();
const point=(out,p)=>out.set(-p.across,p.up,p.along).multiplyScalar(size);
// z runs from one point to the other, x stays as near to `side` as that allows. long: how far the drawing is drawn out along z.
export function aim(out,from,to,side=X,long=1){
  z.subVectors(to,from).normalize();x.copy(side).addScaledVector(z,-z.dot(side)).normalize();y.crossVectors(z,x);
  return out.makeBasis(x,y,z.multiplyScalar(long)).setPosition(from);
}
/** A barrel at one point and the rod that leaves it for the other. The rod always ends inside the barrel. */
export function stroke(barrel,rod,from,to,{barrel:l,rod:r}){
  const d=from.distanceTo(to);
  aim(barrel,from,to);
  return aim(rod,to,from,X,Math.min(Math.max(1,(d-l+.4)/r),(d-.15)/r));
}
const hip=new T.Vector3(),knee=new T.Vector3(),heel=new T.Vector3(),foot=new T.Vector3(),d0=new T.Vector3(),d1=new T.Vector3();
/** Fills the ten matrices of one leg from camel-layout's legPose. */
export function limbPose(out,leg){
  point(hip,leg.hip);point(knee,leg.knee);point(heel,leg.ankle);point(foot,leg.foot);
  aim(out[0],hip,knee);aim(out[1],knee,heel);out[2].makeTranslation(foot.x,foot.y,foot.z);
  // The gear between the forks turns faster than the knee bends.
  const bend=d0.subVectors(knee,hip).angleTo(d1.subVectors(heel,knee));
  out[3].multiplyMatrices(out[1],spin.makeRotationX(bend*2.75));
  jacks.forEach((jack,i)=>{
    a.fromArray(jack.p);
    if(jack.base==='hull'){a.add(hip);a.z+=hipJack[leg.id[0]==='f'?0:1];}else a.applyMatrix4(out[limbBones.indexOf(jack.base)]);
    b.fromArray(jack.q).applyMatrix4(out[limbBones.indexOf(jack.load)]);
    stroke(out[4+2*i],out[5+2*i],a,b,jack);
  });
  return out;
}
export const restLeg=(id='fl')=>legPose({walking:false,gait:0,crouch:0},id);

const turn=new T.Matrix4(),e=new T.Euler(),at=new T.Vector3(),to=new T.Vector3(),mirror=new T.Vector3(-1,0,0);
const level=(out,p,rx=0,ry=0,rz=0)=>out.makeRotationFromEuler(e.set(rx,ry,rz,'YXZ')).setPosition(p[0],p[1],p[2]);
/** The trunk in its own frame, body at rest height. m: {nod, sway, look: [yaw, pitch], wag, wave, open, clock, aim: [yaw, pitch], core, beat, stop} */
export function trunkPose(out,m={}){
  const g=name=>out[trunkBones.indexOf(name)],{open=0,clock=0,core=0}=m;
  g('hull').identity();
  // The neck runs from the chest to the skull and only leans; the skull keeps level and looks for the pilot.
  aim(g('neck'),at.fromArray(neckAt),to.fromArray(headAt));
  const long=at.distanceTo(to);
  turn.makeRotationFromEuler(e.set(m.nod??0,m.sway??0,0,'YXZ'));g('neck').multiply(turn);
  at.set(0,0,long).applyMatrix4(g('neck'));
  level(g('head'),[at.x,at.y,at.z],-(m.look?.[1]??0),m.look?.[0]??0);
  a.fromArray(brace.p);b.fromArray(brace.q).applyMatrix4(g('neck'));stroke(g('brace0'),g('brace1'),a,b,brace);
  a.fromArray(tailAt);let bearing=0;
  for(let i=0;i<5;i++){
    bearing+=(m.wag??0)*(.35+.65*Math.sin((m.wave??0)-i*.7));
    const dip=(droop[i]+(m.sag??0)*i*4)*Math.PI/180;
    b.set(Math.sin(bearing)*Math.cos(dip),-Math.sin(dip),-Math.cos(bearing)*Math.cos(dip)).multiplyScalar(link).add(a);
    aim(g('tail'+i),a,b,mirror);a.copy(b);
  }
  domes.forEach((zed,i)=>{
    level(g('shutter'+'FR'[i]),[0,deck+open*2.65,zed]);level(g('rotor'+'FR'[i]),[0,deck,zed],0,(i?-1:1)*clock*.9);
  });
  for(const [name,s] of [['hatchL',1],['hatchR',-1]])level(g(name),[s*2.95*open,deck,coreZ]);
  level(g('core'),[0,deck-1.3+core*1.3,coreZ],0,clock*.5);
  level(g('mount'),mountAt,0,m.aim?.[0]??0);
  g('gun').multiplyMatrices(g('mount'),level(turn,gunAt,-(m.aim?.[1]??0)));
  level(g('radar'),radarAt,0,clock*1.1);level(g('fan'),fanAt,0,0,clock*3.2);
  return out;
}
export {legIds,legPose};
