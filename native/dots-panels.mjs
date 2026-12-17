// S11-A: remote weapon panels (Gpi's 〈닷츠 판넬〉), one data definition reused by every chapter and arena that flies them
// (11장, the S-01 arena, Gpi in 20·21·24·29장). The panels are real units: they fly, take hits, lock on and break.
// Two attacks (원안 11장 3.2):
//  - encircle: the live panels take slots on a sphere band around the pilot (open above and below), show their aim
//    lines, freeze the aim `lock` seconds before the shot and fire together (one beam each, a horizontal net through
//    the frozen point: a vertical burst or a sideways dash clears it). 원안 '구형 포위 후 일제 발사(140 × 8)'.
//  - converge: the panels form a line ahead of the owner and fire one converged beam (원안 '강제 결론' 1,450); the
//    owner vents for `vent` seconds afterwards (원안 '1.5초의 냉각 딜레이', the sure stagger chance).
// A broken panel comes back `respawn` seconds later as a new unit, docked on the owner. Docked panels ride the owner
// (inside her binders), take no damage and cannot be locked. Every shot is announced (warning + lock threat).
import {bearing,center,clamp,distance,horizontal,moveBody,unit,wrap} from '../engine/space.mjs';

export function definePanels(def){
  return {count:8,ring:25,speed:43.4,respawn:30,
    elevations:[17,-11,17,-11,17,-11,17,-11],
    encircle:{damage:140,impact:46,travel:2.2,tell:1.1,lock:.35,width:1.4,net:3.6,reach:90,recover:.6},
    converge:{damage:1450,impact:620,line:1.4,charge:2.3,lock:.55,radius:3.0,reach:260,spacing:2.6,ahead:7,vent:1.5,hold:.35},
    ...def};
}
const alive=u=>u?.hp>0&&!u.departed;
export const panelState=(r,def)=>(r.panelSystems??={})[def.owner]??={live:[...def.ids],spare:0,mode:'dock',queue:[],casts:0,converges:0};
export const livePanels=(r,def)=>panelState(r,def).live.map(id=>r.units.find(u=>u.id===id)).filter(alive);
export const isPanel=(def,u)=>Boolean(u?.panelOf===def.owner);
export const panelsOut=(r,def)=>panelState(r,def).mode!=='dock';
// Spawn rows for the owner's wave: the panels start docked on her.
export function panelSpawns(def,spawn){
  return def.ids.map((id,i)=>({id,type:def.type,x:spawn.x,y:spawn.y,z:spawn.z,altitude:spawn.altitude??spawn.y,home:{...spawn.home??spawn},panelOf:def.owner,panelIndex:i}));
}
function dockPose(owner,i){
  const side=i%2?1:-1,row=Math.floor(i/2),yaw=owner.yaw,fx=Math.sin(yaw),fz=-Math.cos(yaw),s=owner.spec.hullScale??1;
  return {x:owner.x-fx*1.6*s+fz*side*1.3*s,y:owner.y+owner.center+(.9-row*.5)*s,z:owner.z-fz*1.6*s-fx*side*1.3*s};
}
// Slots on the band around a point: an azimuth ring with alternating elevations, turning slowly.
function ringSlot(def,p,i,n,spin){
  const a=spin+i/n*Math.PI*2,e=def.elevations[i%def.elevations.length]*Math.PI/180,r=def.ring;
  return {x:p.x+Math.sin(a)*Math.cos(e)*r,y:p.y+Math.sin(e)*r,z:p.z-Math.cos(a)*Math.cos(e)*r};
}
function lineSlot(def,owner,aim,i,n){
  const yaw=bearing(owner,aim),fx=Math.sin(yaw),fz=-Math.cos(yaw),c=def.converge,o=center(owner);
  const pitch=Math.atan2(aim.y-o.y,Math.max(1,horizontal(o,aim)));
  const along=c.ahead+i*c.spacing;
  return {x:o.x+fx*along*Math.cos(pitch),y:o.y+Math.sin(pitch)*along,z:o.z+fz*along*Math.cos(pitch)};
}
// Fly a panel to its goal inside the speed cap (collisions through moveBody; height clamped by the chapter).
function fly(r,def,u,goal,dt,bounds){
  const dx=goal.x-u.x,dy=goal.y-(u.y+u.center),dz=goal.z-u.z,d=Math.hypot(dx,dy,dz);
  const pace=Math.min(def.speed,d*4);
  if(d>1e-3){
    const k=pace/d;
    moveBody(u,dx*k,dz*k,dt,r.stage);
    u.y+=clamp(dy*k*dt,-def.speed*dt,def.speed*dt);
  }
  if(bounds)bounds(u);
  u.vx=u.vy=u.vz=0;u.travelVelocity={x:0,y:0,z:0};
}
// Per frame from the chapter update: modes, slots, docking and respawns.
export function stepPanels(r,def,owner,dt,{bounds,hostile=true}={}){
  const s=panelState(r,def),t=r.time;
  // Respawns: a broken panel returns docked (a new unit id so the defeat ledger stays honest).
  for(let k=s.queue.length-1;k>=0;k--){
    if(t<s.queue[k]||!alive(owner))continue;
    s.queue.splice(k,1);
    const id=def.spares[s.spare++];if(!id)continue;
    const p=dockPose(owner,s.live.length);
    r.spawnFlight({id:def.owner+'-panels',units:[{id,type:def.type,x:p.x,y:p.y-.0,z:p.z,altitude:p.y,home:{x:p.x,y:p.y,z:p.z},panelOf:def.owner,panelIndex:s.live.length,dropped:true}]});
    s.live.push(id);
    r.emit('panelReturn',{id,owner:def.owner,pos:p});
  }
  const panels=livePanels(r,def);
  owner.apexDocked=s.mode==='dock'?panels.length:0;
  const stop=!alive(owner)||owner.departing||!hostile;
  if(stop&&s.mode!=='dock')recall(r,def);
  const n=panels.length;
  // The ring turns slowly while the panels travel and aim; it stops turning at the lock.
  if(s.mode==='out'||s.mode==='aim'&&t<s.lockAt)s.spinNow=(s.spinNow??s.spin)+.32*dt;
  panels.forEach((u,i)=>{
    u.untargetable=s.mode==='dock';
    u.attackWarningUntil=s.mode==='aim'||s.mode==='charge'?s.fireAt:0;
    if(s.mode==='dock'||!alive(owner)){const p=dockPose(owner,i);Object.assign(u,{x:p.x,y:p.y-u.center,z:p.z,yaw:owner.yaw});u.vx=u.vy=u.vz=0;return;}
    if(s.mode==='return'){
      const p=dockPose(owner,i);fly(r,def,u,p,dt,bounds);u.yaw=bearing(u,owner);
      return;
    }
    if(s.mode==='out'||s.mode==='aim'){
      const anchor=s.mode==='aim'&&t>=s.lockAt?s.frozen:center(r.actor);
      const goal=ringSlot(def,anchor,i,n,s.spinNow??s.spin);
      fly(r,def,u,goal,dt,bounds);u.yaw=bearing(u,r.actor);
      return;
    }
    if(s.mode==='line'||s.mode==='charge'||s.mode==='beam'){
      const goal=lineSlot(def,owner,s.frozen??center(r.actor),i,n);fly(r,def,u,goal,dt,bounds);u.yaw=bearing(u,s.frozen??r.actor);
    }
  });
  if(s.mode==='dock'||stop)return;
  // Encircle: travel -> aim (tell) -> fire -> return.
  if(s.mode==='out'&&t>=s.aimAt){
    s.mode='aim';s.fireAt=t+def.encircle.tell;s.lockAt=s.fireAt-def.encircle.lock;s.cast.at=s.fireAt;
    announce(r,def,owner,'encircle',def.encircle.tell,def.encircle.damage*n);
  }
  if(s.mode==='aim'){
    if(t<s.lockAt){const a=r.actor,v=a.travelVelocity??{x:0,y:0,z:0},p=center(a);s.frozen={x:p.x+v.x*.12,y:p.y+v.y*.12,z:p.z+v.z*.12};}
    if(t>=s.fireAt){fireNet(r,def,owner,panels);s.mode='return';s.returnAt=t+def.encircle.recover;s.casts++;}
  }
  // Converge: line up -> charge (aim follows until the lock) -> one beam -> vent.
  if(s.mode==='line'&&t>=s.chargeAt){
    s.mode='charge';s.fireAt=t+def.converge.charge;s.lockAt=s.fireAt-def.converge.lock;s.cast.at=s.fireAt;
    announce(r,def,owner,'converge',def.converge.charge,def.converge.damage);
  }
  if(s.mode==='charge'){
    if(t<s.lockAt){const a=r.actor,v=a.travelVelocity??{x:0,y:0,z:0},p=center(a),lead=Math.min(.25,s.lockAt-t);s.frozen={x:p.x+v.x*lead,y:p.y+v.y*lead,z:p.z+v.z*lead};}
    owner.yaw=wrap(owner.yaw+clamp(wrap(bearing(owner,s.frozen)-owner.yaw),-3*dt,3*dt));
    if(t>=s.fireAt){fireConverge(r,def,owner,panels);s.mode='beam';s.beamUntil=t+def.converge.hold;s.casts++;s.converges++;}
  }
  if(s.mode==='beam'&&t>=s.beamUntil){s.mode='return';s.returnAt=t+.2;r.emit('panelVent',{id:owner.id,seconds:def.converge.vent,pos:center(owner)});s.ventUntil=t+def.converge.vent;}
  if(s.mode==='return'&&t>=s.returnAt){
    const home=panels.every((u,i)=>distance(center(u),dockPose(owner,i))<3);
    if(home||t>=s.returnAt+2.5){s.mode='dock';r.emit('panelDock',{id:owner.id,pos:center(owner)});}
  }
}
function announce(r,def,owner,kind,windup,announcedDamage){
  const s=panelState(r,def);
  owner.attackWarningUntil=Math.max(owner.attackWarningUntil??0,r.time+windup);
  r.emit('warning',{id:owner.id,kind:kind==='converge'?'laser':'barrage',name:kind==='converge'?def.names.converge:def.names.encircle,pos:center(owner),
    windup,phase:owner.bossPhase,announcedDamage});
  r.emit('incomingPing');
  r.emit('panelTell',{id:owner.id,kind,windup,at:s.fireAt,lockAt:s.lockAt});
}
export function startEncircle(r,def,owner){
  const s=panelState(r,def),n=livePanels(r,def).length;
  if(s.mode!=='dock'||!n)return false;
  Object.assign(s,{mode:'out',start:r.time,aimAt:r.time+def.encircle.travel,spin:bearing(r.actor,owner)+Math.PI/n,spinNow:null,frozen:null,cast:{received:0,at:r.time+def.encircle.travel+def.encircle.tell,weapon:{kind:'barrage'}}});
  r.emit('panelDeploy',{id:owner.id,kind:'encircle',count:n,pos:center(owner)});
  return true;
}
export function startConverge(r,def,owner){
  const s=panelState(r,def),n=livePanels(r,def).length;
  if(s.mode!=='dock'||!n)return false;
  Object.assign(s,{mode:'line',start:r.time,chargeAt:r.time+def.converge.line,frozen:null,cast:{received:0,at:r.time+def.converge.line+def.converge.charge,weapon:{kind:'laser'}}});
  r.emit('panelDeploy',{id:owner.id,kind:'converge',count:n,pos:center(owner)});
  return true;
}
export function recall(r,def){
  const s=panelState(r,def);
  if(s.mode==='dock')return;
  s.mode='return';s.returnAt=r.time;s.frozen=null;
  for(const u of livePanels(r,def))u.attackWarningUntil=0;
}
// One beam per panel through the frozen point, spread sideways into a net (vertical gap above and below).
function fireNet(r,def,owner,panels){
  const s=panelState(r,def),c=def.encircle,a=r.actor,n=panels.length;
  panels.forEach((u,i)=>{
    const o=center(u),dir0=unit(s.frozen.x-o.x,s.frozen.y-o.y,s.frozen.z-o.z);
    // Sideways offset in the horizontal plane across the beam (the net), alternating sides.
    const side=((i%3)-1)*c.net,perp={x:-dir0.z,z:dir0.x},h=Math.hypot(perp.x,perp.z)||1;
    const target={x:s.frozen.x+perp.x/h*side,y:s.frozen.y,z:s.frozen.z+perp.z/h*side};
    const dir=unit(target.x-o.x,target.y-o.y,target.z-o.z),end={x:o.x+dir.x*c.reach,y:o.y+dir.y*c.reach,z:o.z+dir.z*c.reach};
    const hit=r.trace(o,end,[a],c.width,'enemy');
    if(hit.body)r.hit(a,c.damage,c.impact,'enemy',hit.pos,1,'beam',o,{bossAttack:s.cast},owner.id);
    r.emit('enemyRay',{id:u.id,pos:o,end:hit.pos,hit:!!hit.body,dir,diameter:.55,panel:true});
    u.attackWarningUntil=0;
  });
  r.emit('enemyFire',{id:owner.id,pos:center(owner),dir:unit(0,1,0),action:'beam'});
  r.emit('panelVolley',{id:owner.id,count:n,pos:s.frozen});
}
function fireConverge(r,def,owner,panels){
  const s=panelState(r,def),c=def.converge,a=r.actor,first=center(panels.at(-1)??owner);
  const dir=unit(s.frozen.x-first.x,s.frozen.y-first.y,s.frozen.z-first.z);
  const end={x:first.x+dir.x*c.reach,y:first.y+dir.y*c.reach,z:first.z+dir.z*c.reach};
  const hit=r.trace(first,end,[a],c.radius,'enemy');
  // Fewer panels, thinner beam: the damage keeps its 원안 value while at least four panels fly (the share below).
  const share=Math.min(1,panels.length/4);
  if(hit.body)r.hit(a,Math.round(c.damage*share),c.impact,'enemy',hit.pos,1,'beam',first,{bossAttack:s.cast},owner.id);
  r.emit('enemyRay',{id:owner.id,pos:first,end:hit.pos,hit:!!hit.body,dir,diameter:2*c.radius,panel:true,converge:true});
  r.emit('enemyFire',{id:owner.id,pos:first,dir,action:'beam'});
  r.emit('panelConverge',{id:owner.id,count:panels.length,pos:first,end:hit.pos,hit:!!hit.body});
  for(const u of panels)u.attackWarningUntil=0;
  owner.attackWarningUntil=0;
}
// Damage rule for the chapter's damage hook: docked panels take nothing (they sit inside the owner's binders).
export function panelDamage(r,def,u,damage){
  if(!isPanel(def,u))return null;
  return panelState(r,def).mode==='dock'?0:damage;
}
// A broken panel leaves the formation and queues its respawn.
export function panelBroken(r,def,id){
  const s=panelState(r,def),i=s.live.indexOf(id);
  if(i<0)return false;
  s.live.splice(i,1);s.queue.push(r.time+def.respawn);
  r.emit('panelBroken',{id,owner:def.owner,left:s.live.length});
  return true;
}
export const venting=(r,def)=>panelState(r,def).ventUntil>r.time;
