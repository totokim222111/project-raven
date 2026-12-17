// A moving field object and its support points use the same animation clock.
// Parts are indexed in the base pose. Only hinged groups rebuild when folding.
import * as T from 'three';
import {tenderPose} from './carrier.mjs';
import {moveBody,movingGrid,terrainHeight} from '../engine/space.mjs';
const ease=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};
export const bow=15.2,curb=2.15,berthZ=-4.39-bow;
const hinge=berthZ+15.22;
export const outerTrip=197;
export function haulGate(s,t){
  return 24.8*ease((t-(s?.used?.hoist??Infinity)-.31)/7.6);
}
export function aboard(r){
  return !!r.stage.links?.ferry&&riding(r.stage.links.ferry.body,r.actor);
}
export function ferryMotion(run,state){
  const t=run.flightTime??run.time;
  const start=state?.holdHull?Infinity:(state?.castOff??state?.used?.mooring??Infinity);
  const elapsed=Math.max(0,t-start);
  // Ease into and out of a constant-speed leg, integrating the velocity
  // through the acceleration ramps so the upper deck never snaps.
  const u=Math.max(0,elapsed-1.86),ramp=2.74,duration=34;
  const distance=u<ramp?.5*u*u/ramp:u<duration-ramp?u-ramp*.5:
    duration-ramp-.5*Math.pow(Math.max(0,duration-u),2)/ramp;
  const open=1.-ease((elapsed-.97)/1.82);
  const y=Math.sin(run.time)*.063;
  return {open,y,z:-outerTrip*distance/(duration-ramp),arrived:u>=duration,ropes:elapsed<.57&&!state?.holdHull,
    angle:-Math.PI*.497*(1.-ease(open*1.62)),spread:2.01*ease((open-.41)*1.71)};
}
const mat=new T.Matrix4(),attitude=new T.Matrix4(),euler=new T.Euler(),hullPose={};
function steer(vehicle,x,y,z){
  const p=vehicle.origin;
  if(!p.axes)p.axes=new Float64Array(16);
  p.axes.set(mat.elements);p.x=x;p.y=y;p.z=z;
  p.revision=(p.revision??0)+1;
}
// A mesh tagged with this pivot exports steel in its own coordinates.
// The same animation drives the rendered transform and the contact frame.
export function mount(object,name){
  object.userData.solidJoint=name;
  return object;
}
export function orient(link,x,y,z,q,on=true){
  if(!link)return;
  link.body.enabled=link.fine.enabled=on;
  if(!on)return;
  const p=link.origin;
  if(p.x===x&&p.y===y&&p.z===z&&p.rotation?.equals(q))return;
  (p.rotation??=new T.Quaternion()).copy(q);
  mat.makeRotationFromQuaternion(q);
  steer(link,x,y,z);
}
const spin=new T.Quaternion();
export function turn(link,x,y,z,rx=0,ry=0,rz=0){
  orient(link,x,y,z,spin.setFromEuler(euler.set(rx,ry,rz)));
}
export function leverAngle(o,s){
  const m=s.used[o.id]!=null?1:s.link===o.id?Math.min(1,s.read/(o.seconds??.48)):0;
  return o.kind==='wheel'?-m*Math.PI*1.4:.42+2.24*m;
}
const leverQ=new T.Quaternion();
function setLever(link,o,s){
  const a=o.yaw??0,angle=leverAngle(o,s);
  leverQ.setFromEuler(euler.set(0,a,0)).multiply(spin.setFromEuler(
    o.kind==='wheel'?euler.set(0,0,angle):euler.set(angle,0,0)));
  orient(link,o.x+1.321*Math.sin(a),o.y-.958,o.z+1.321*Math.cos(a),leverQ);
}
function boardSupply(link,h,time){
  link.body.enabled=link.fine.enabled=tenderPose(h,time,hullPose);
  if(!link.body.enabled)return;
  const {x,y,z,rx,ry,rz}=hullPose,o=h.site,a=o.yaw??0;
  mat.makeRotationY(a).multiply(attitude.makeRotationFromEuler(euler.set(rx,ry,rz)));
  steer(link,o.x+x*Math.cos(a)+z*Math.sin(a),o.y+y,o.z+z*Math.cos(a)-x*Math.sin(a));
}
export function syncTraffic(run,s){
  const stage=run.stage,parts=stage.links;
  if(!parts)return;
  for(const o of stage.berth.sites){
    const link=parts['clutch-'+o.id];
    if(link)setLever(link,o,s);
  }
  if(parts.supply)boardSupply(parts.supply,s.haul,run.time);
  stage.berth.syncMoving?.(run,s,parts);
  if(parts['lock-I']||parts['car-0']){
    for(const b of stage.blocks){
      const link=b.dynamic&&parts[b.id];
      if(!link)continue;
      if(b.id.startsWith('lock-'))translateLift(link,run.actor,b.bottom+1);
      if(b.id.startsWith('car-')){
        const p=stage.berth.carriage(s.trail??0,Number(b.id.at(-1)));
        const v=link.origin;
        if(v.x===p.x&&v.y===p.y&&v.z===p.z&&v.turn===p.angle)continue;
        v.turn=p.angle;
        mat.makeRotationY(p.angle);
        steer(link,p.x,p.y,p.z);
      }
    }
  }
}
export function attachments(stage,definitions){
  if(!definitions)return stage;
  const bodies=[],wires=[],links={};
  for(const [name,[body,fine]] of Object.entries(definitions)){
    const origin={x:0,y:0,z:0};
    const a=movingGrid(body,origin),b=movingGrid(fine,origin);
    if(name==='supply')a.enabled=b.enabled=false;
    bodies.push(a);wires.push(b);
    links[name]={origin,body:a,fine:b,base:[body,fine],angle:0};
  }
  for(const block of stage.blocks)if(block.dynamic&&links[block.id])block.physics=false;
  const rigging={movers:wires};
  const sightline={...stage.sightline,movers:bodies,rigging,wire:stage.wire};
  return {...stage,movers:bodies,rigging,links,sightline};
}
function fold(link,a){
  if(link.angle===a)return;
  link.angle=a;
  const c=Math.cos(a),s=Math.sin(a);
  for(let i=0;i<2;i++){
    const group=i?link.fine:link.body;
    const parts=link.base[i].map(o=>{
      // The ferry flap is made entirely from locally axis-aligned leaves.
      const y=(o.bottom+o.h)*.5,z=o.z-hinge;
      return {id:o.id,shape:'tilt',x:o.x,y:y*c-z*s,z:hinge+y*s+z*c,
        sx:o.w,sy:o.h-o.bottom,sz:o.d,rx:a,structure:true};
    });
    Object.assign(group,movingGrid(parts,link.origin));
  }
}
const offshore=()=>-Infinity;
function riding(group,a){
  if(!a?.grounded)return false;
  const {x,z}=group.offset,margin=a.radius*.64;
  const px=a.x-x,pz=a.z-z;
  if(px<group.minX-margin||px>group.maxX+margin||pz<group.minZ-margin||pz>group.maxZ+margin)return false;
  // Use the exact support function used by flight. A foot can rest on
  // a raised ventilator even if the centre of the rig clears it.
  group.surface??={groundHeight:offshore,movers:[group]};
  return Math.abs(a.y-terrainHeight(a,group.surface))<.061;
}
// Translate a carrier in its track frame. Passengers are evaluated against
// its contact mesh from the preceding tick, before changing the offset.
export function translateRail(link,run,x,y,z){
  if(!link)return;
  const p=link.origin;
  if(p.x===x&&p.y===y&&p.z===z)return;
  if(p.placed){
    const carry=a=>{
      if(!a)return;
      const onDeck=riding(link.body,a);
      if(a===run.actor){
        // Preserve the carrier's momentum through a short hop. Boosting
        // away or landing on other steel releases the reference frame.
        if(onDeck)p.passengerUntil=run.time+1.26;
        else if(a.grounded||a.ab||a.qb>0||a.poweredClimb)p.passengerUntil=0;
        else if(run.time<p.passengerUntil){
          moveBody(a,(x-p.x)*60,(z-p.z)*60,1/60,run.stage);return;
        }
      }
      if(!onDeck)return;
      a.x+=x-p.x;a.y+=y-p.y;a.z+=z-p.z;
    };
    carry(run.actor);
    for(const u of run.units)if(u.hp>0&&!u.departed)carry(u);
  }
  p.placed=true;p.x=x;p.y=y;p.z=z;
}
export function translateLift(link,actor,y){
  const p=link.origin;
  if(p.y===y)return;
  if(riding(link.body,actor))actor.y+=y-p.y;
  p.y=y;
}
export function sail(run,state){
  const parts=run.stage.links;
  if(!parts?.ferry)return;
  const f=ferryMotion(run,state);
  const from=parts.ferry.origin;
  if(riding(parts.ferry.body,run.actor)){
    run.actor.z+=f.z-from.z;
    run.actor.y+=f.y-from.y;
  }
  for(const key of ['ferry','slip','port','starboard']){
    const v=parts[key]?.origin;
    if(!v)continue;
    v.z=f.z;v.y=f.y;
    if(key==='port'||key==='starboard')v.x=(key==='port'?-1:1)*(f.spread+.001);
  }
  if(parts.lines)parts.lines.fine.enabled=parts.lines.body.enabled=f.ropes;
  if(parts.slip)fold(parts.slip,f.angle);
}
