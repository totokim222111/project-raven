import {horizontal} from './space.mjs';

const xy=p=>p.at?{x:p.at[0],z:p.at[1]}:p;
function direction(a,b){
  const dx=b.x-a.x,dz=b.z-a.z,length=Math.hypot(dx,dz);
  return {x:length?dx/length:0,z:length?dz/length:0,length};
}
const dot=(dx,dz,v)=>dx*v.x+dz*v.z;

// Decorative bends describe a flight line in plan view. Its gates span the lane at any altitude.
function routeGeometry(run,next){
  if(run.guideTrace?.next===next)return run.guideTrace;
  const origin=next.from?{x:next.from[0],z:next.from[1]}:run.sector?.site||run.stage.start;
  const bends=(next.via||[]).map(f=>({...xy(f),height:f.height??0,name:f.name,radius:f.radius??70,vertical:f.vertical??30}));
  const points=[origin,...bends,next];
  const axis=direction(origin,next);
  const gates=points.slice(1).map((point,i)=>{
    const incoming=direction(points[i],point),following=points[i+2]||(next.onward&&{x:next.onward[0],z:next.onward[1]});
    const outgoing=following?direction(point,following):incoming;
    const bisector=direction({x:0,z:0},{x:incoming.x+outgoing.x,z:incoming.z+outgoing.z});
    return {x:point.x,z:point.z,normal:bisector.length>.45?bisector:incoming,axis,following,outgoing,
      straight:dot(incoming.x,incoming.z,axis)>.23&&dot(outgoing.x,outgoing.z,axis)>.23,
      radius:point.radius??70};
  });
  run.guideTrace={next,bends,gates,x:origin.x,z:origin.z};
  return run.guideTrace;
}

function passed(gate,actor,trace){
  const dx=actor.x-gate.x,dz=actor.z-gate.z;
  if(dx*dx+dz*dz<=gate.radius**2)return true;
  const mx=actor.x-trace.x,mz=actor.z-trace.z;
  const forward=dot(dx,dz,gate.normal),motion=dot(mx,mz,gate.normal);
  const lateral=Math.abs(dx*gate.normal.z-dz*gate.normal.x);
  if(forward>=0&&motion>.00001&&lateral<=Math.max(gate.radius*2.4,72))return true;
  // Outside the lane, use the leg heading as a second reference. A sideways strafe or a retreat
  // cannot unlock a distant gate. Hairpins retain the local approach or an actual downstream rejoin.
  if(!gate.straight||dot(mx,mz,gate.axis)<=Math.hypot(mx,mz)*.46)return false;
  const along=dot(dx,dz,gate.axis);
  if(along>=0&&(forward>=0||along>Math.max(gate.radius,36)))return true;
  // A wide pilot can put a bend behind their velocity vector before crossing the nominal
  // bisector. Hand off when the next landmark is ahead along that same actual flight.
  const next=gate.following;
  return next&&along>=-Math.min(85,lateral*.45)&&dx*mx+dz*mz>0&&
    (next.x-actor.x)*mx+(next.z-actor.z)*mz>0;
}

export function guidePoint(run){
  const next=run.waypoint;
  if(!next)return null;
  return routeGeometry(run,next).bends[run.routeIndex]||next;
}

function rejoined(gate,actor,trace){
  const dx=actor.x-gate.x,dz=actor.z-gate.z;
  if(dx*dx+dz*dz<=gate.radius**2)return true;
  const out=gate.outgoing,along=dot(dx,dz,out),side=Math.abs(dx*out.z-dz*out.x);
  const mx=actor.x-trace.x,mz=actor.z-trace.z;
  return along>Math.min(28,out.length*.15)&&along<out.length&&side<Math.min(42,gate.radius*1.5)&&
    dot(mx,mz,out)>Math.hypot(mx,mz)*.55;
}

export function advanceGuide(run){
  const next=run.waypoint,via=next.via||[],trace=routeGeometry(run,next),actor=run.actor;
  const entered=horizontal(actor,next)<=next.radius||next.flyThrough&&passed(trace.gates.at(-1),actor,trace);
  let cursor=run.routeIndex;
  if(entered)cursor=via.length;
  else{
    // Catch a real rejoin beyond the current bend. Never accept the infinite gate plane of a
    // future bend on a folded road while still on the opposite side of that road.
    for(let i=via.length-1;i>cursor;i--){
      if(rejoined(trace.gates[i],actor,trace)){cursor=i+1;break;}
    }
    while(cursor<via.length&&passed(trace.gates[cursor],actor,trace))cursor++;
  }
  // Passing several marks in one update still delivers each scripted handoff once and in order.
  for(let i=run.routeIndex;i<cursor;i++)if(via[i].radio)run.radio(via[i].radio);
  run.routeIndex=cursor;trace.x=actor.x;trace.z=actor.z;
  return Boolean(entered);
}
