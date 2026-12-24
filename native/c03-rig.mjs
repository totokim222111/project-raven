// What the drawing of C-03 (tools/c03/forge.mjs) and the machine in the field (c03-armour.mjs) must agree on. Its spine and
// the size of every node belong to worm-layout.mjs and sounder.mjs; here are the moving parts that hang on them. Drawn in
// the layout's own units (sounder.mjs `ratio` makes them the world's): x to its right, y its back, z toward the tail.
import * as T from 'three';
import {nodes,worm} from './worm-layout.mjs';
import {heartTurn} from './sounder.mjs';
import {aim,stroke} from './c02-rig.mjs';

export const hull=18.5,span=worm.seg,middle=1+worm.coreSeg;
// A ring is drawn once in each of two builds. Its bucket chain runs toward the tail and comes round after one pitch.
export const ringBones=['ring','chain'],pitch=span/8,builds=2;
export const rings=nodes.map((n,i)=>i).filter(i=>nodes[i].index!=null&&!nodes[i].film&&i!==middle);
export const trunkBones=['head','scroll','intake','core','doorU','doorL','ramU','rodU','ramL','rodL','boom1','boom2','heart','rotorA','rotorB','tail0','tail1','tail2',
  'lock1','wheel1','lock2','wheel2','lock3','wheel3'];
// The vault in the flank: two doors on hinges along the hull, each pushed by a pair of rams, and the boom that carries the heart out.
export const window={half:9.7,long:5.5,floor:5.4},hinge=[10.1,16.35],swing=1.98,ramZ=3.7;
export const ram={p:[5.1,10.6],q:[-3.0,-1.05],barrel:4.3,rod:6.0},stage=.36;
export const heartOut=open=>hull*(.55+.71*open);

const X=new T.Vector3(),Y=new T.Vector3(),Z=new T.Vector3(),turn=new T.Matrix4(),a=new T.Vector3(),b=new T.Vector3();
/** The frame of one node, rolled about its length. thin: how much narrower than the drawing it is. */
export function nodePose(out,fr,roll=0,thin=1){
  const c=Math.cos(roll),s=Math.sin(roll);
  X.set(fr.side.x*c-fr.up.x*s,fr.side.y*c-fr.up.y*s,fr.side.z*c-fr.up.z*s);
  Y.set(fr.up.x*c+fr.side.x*s,fr.up.y*c+fr.side.y*s,fr.up.z*c+fr.side.z*s);
  Z.set(-fr.f.x,-fr.f.y,-fr.f.z);
  return out.makeBasis(X.multiplyScalar(thin),Y.multiplyScalar(thin),Z).setPosition(fr.c.x,fr.c.y,fr.c.z);
}
export const thinner=i=>nodes[i].r/hull;
/** open: the doors, reach: the boom, both 0..1; clock drives what spins. locks: where the three clamps hold, y pointing away
    from the hull, or null for one that is gone. */
export function trunkPose(out,frames,{open=0,reach=open,clock=0,locks=null}={}){
  const g=name=>out[trunkBones.indexOf(name)];
  nodePose(g('head'),frames[0]);
  g('scroll').multiplyMatrices(g('head'),turn.makeRotationZ(.12*clock+.27*open));
  g('intake').multiplyMatrices(g('head'),turn.makeRotationZ(-.33*clock-.82*open));
  const core=nodePose(g('core'),frames[middle],heartTurn);
  for(const [side,s] of [['U',1],['L',-1]]){
    g('door'+side).multiplyMatrices(core,turn.makeRotationZ(-s*swing*open).setPosition(s*hinge[0],hinge[1],0));
    a.set(s*ram.p[0],ram.p[1],0);b.set(s*ram.q[0],ram.q[1],0).applyMatrix4(turn);
    stroke(g('ram'+side),g('rod'+side),a,b,ram);
    g('ram'+side).premultiply(core);g('rod'+side).premultiply(core);
  }
  const lift=heartOut(reach),rest=heartOut(0),y=lift-rest;
  g('boom1').multiplyMatrices(core,turn.makeTranslation(0,rest+y*stage,0));
  g('boom2').multiplyMatrices(core,turn.makeTranslation(0,rest+y*(stage+(1-stage)/2),0));
  g('heart').multiplyMatrices(core,turn.makeTranslation(0,lift,0));
  g('rotorA').multiplyMatrices(g('heart'),turn.makeRotationY(clock*1.7));
  g('rotorB').multiplyMatrices(g('heart'),turn.makeRotationY(-clock*1.1));
  for(let i=0;i<3;i++)nodePose(g('tail'+i),frames[frames.length-3+i]);
  for(let i=0;i<3;i++){
    const lock=g('lock'+(i+1)),wheel=g('wheel'+(i+1)),hold=locks==='apart'?turn.makeTranslation(60*(i+1),200,0):locks?.[i];
    if(!hold){lock.makeScale(0,0,0);wheel.makeScale(0,0,0);continue;}
    lock.copy(hold);wheel.multiplyMatrices(lock,turn.makeRotationY(clock*.21+i));
  }
  return out;
}
/** A straight train at rest, for shading and for looking at the clay. */
export function restFrames(gap=0){
  return nodes.map((n,i)=>({name:n.name,r:n.r,s0:n.s0,s1:n.s1,c:{x:0,y:0,z:(n.s0+n.s1)/2-(nodes[middle].s0+nodes[middle].s1)/2+Math.sign(i-middle)*gap},
    f:{x:0,y:0,z:-1},side:{x:1,y:0,z:0},up:{x:0,y:1,z:0}}));
}
export {aim};
