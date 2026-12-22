import * as T from 'three';
import {at,clamp,wallEntry} from '../engine/space.mjs';

const axis=new T.Vector3(0,1,0),normal=new T.Vector3(),side=new T.Vector3(),v1=new T.Vector3(),v2=new T.Vector3(),mid=new T.Vector3(),cross=new T.Vector3(),cap=new T.Quaternion();
const coral=0xff7552,amber=0xffce89,red=0xc65446;
const launchSockets=Array.from({length:4},()=>new T.Vector3());

function strip(view,from,to,radius,progress,dash,limited){
  normal.subVectors(to,from);const length=normal.length();if(length<.01)return;
  normal.multiplyScalar(1/length);side.crossVectors(normal,axis);
  if(side.lengthSq()<.001)side.set(1,0,0);else side.normalize();
  cap.setFromUnitVectors(axis,normal);
  const line=view.streaks,ink=dash?coral:amber;
  // Two edges give the actual radius even with the head pointing toward the player.
  for(const s of [-1,1]){
    v1.copy(from).addScaledVector(side,radius*s);v2.copy(to).addScaledVector(side,radius*s);
    mid.lerpVectors(v1,v2,.58);
    line.line(v1,mid,dash?.23:.17,red,'warning',.75);
    line.line(mid,v2,dash?.19:.15,ink,'warning',.88);
  }
  view.rings.add(to.x,to.y,to.z,radius,1,radius,ink,cap);
  // Route dividers move towards the committed endpoint; they are not a prediction of the player.
  const count=limited?2:Math.min(5,Math.max(2,Math.ceil(length/18)));
  for(let i=0;i<count;i++){
    const k=Math.min(.97,(i+progress*.75)/count+.05);
    mid.lerpVectors(from,to,k);v1.copy(mid).addScaledVector(side,-radius*.58);v2.copy(mid).addScaledVector(side,radius*.58);
    cross.copy(mid).addScaledVector(normal,Math.min(dash?2.3:1.3,length*.08));
    line.line(v1,cross,.16,ink,'warning',.86);line.line(v2,cross,.16,ink,'warning',.86);
  }
}

function cylinder(view,mark,radius,low,high,color,limited){
  if(radius<=0)return;
  view.rings.add(mark.x,low+.10,mark.z,radius,1,radius,color);
  if(high<=low+.2)return;
  view.rings.add(mark.x,high,mark.z,radius,1,radius,color);
  const count=limited?2:4;
  for(let i=0;i<count;i++){
    const a=(i/count)*2*Math.PI+Math.PI*.25,x=mark.x+Math.cos(a)*radius,z=mark.z+Math.sin(a)*radius;
    v1.set(x,low,z);v2.set(x,high,z);view.streaks.line(v1,v2,.15,color,'warning',.64);
  }
}

function rangeMark(view,run,b,p,m,i,t,limited){
  const high=m.high??(p.kind==='rain'?run.stage.limits.ceiling+run.actor.center+1:m.y+(p.height??8));
  cylinder(view,m,p.radius,m.y,high,coral,limited);
  const r=p.radius*(.19+.77*t);
  view.rings.add(m.x,m.y+.14,m.z,r,1,r,amber);
  const f=clamp((t-.13-i*.022)/.86,0,1);
  v1.lerpVectors(b.castOrigin,m,f);v1.y+=Math.sin(f*Math.PI)*(p.kind==='rain'?32:20)+1;
  view.chips.add(v1.x,v1.y,v1.z,1.3,1.5,1.3,0xffaa5f);
  view.flares.add(v1.x,v1.y,v1.z,2.6,2.6,1,amber,view.facing);
}

function cast(view,run,b,limited){
  const p=b.pattern;if(!p)return;
  const t=clamp(b.phase/Math.max(.001,p.windup),0,1),start=b.castOrigin,lanes=b.lanes||[];
  if(b.supportCast){
    const rack=b.supportCast;
    for(const lane of rack.lanes){
      view.streaks.line(lane.from,lane.to,.16+.10*t,amber,'warning',.61+.22*t);
      view.flares.add(lane.from.x,lane.from.y,lane.from.z,1.25,1.25,1,amber,view.facing);
    }
    for(const [i,mark] of rack.marks.entries())rangeMark(view,run,b,rack.weapon,mark,i,t,limited);
  }
  if(p.kind==='mortar'||p.kind==='rain'){
    for(const [i,m] of (b.marks||[]).entries())rangeMark(view,run,b,p,m,i,t,limited);
  }else if(p.kind==='sweep'){
    const arc=p.arc??.40,r=p.radius??1.1;
    for(const part of [-.5,0,.5]){
      const yaw=b.castYaw+part*arc,pitch=b.castPitch+part*(p.pitchArc??0),d=Math.cos(pitch)*p.reach;
      const end={x:start.x+Math.sin(yaw)*d,y:start.y+Math.sin(pitch)*p.reach,z:start.z-Math.cos(yaw)*d};
      const hit=wallEntry(start,end,run.stage),to=hit<1?at(start,end,hit):end;
      if(part===0)strip(view,start,to,r,t,false,limited);
      else view.streaks.line(start,to,.16,coral,'warning',.65);
    }
  }else if(p.kind==='ring'){
    const y=b.castGround??0;
    view.rings.add(start.x,y+.12,start.z,p.reach,1,p.reach,red);
    const radius=Math.max(.2,(p.width??2.3)*2+5*t);
    if(p.bands){for(const [low,high] of p.bands)cylinder(view,start,radius,y+low,y+high,coral,limited);}
    else cylinder(view,start,radius,y,y+(p.height??3.6),coral,limited);
  }else if(p.kind==='heal'){
    const r=6*(1-.31*t);cylinder(view,b,r,b.y+.3,b.y+b.center*1.8,0x6cdaa2,limited);
    v1.set(b.x,b.y+.25,b.z);v2.set(b.x,b.y+b.center*1.9,b.z);
    view.beams.line(v1,v2,r*.37,0x67dca9,'exhaust',.34+.16*t);
    if(b.channelTargetId&&p.donate){
      const peer=run.units.find(u=>u.id===b.channelTargetId&&u.hp>0&&!u.departed);
      if(peer){
        v1.set(b.x,b.y+b.center,b.z);v2.set(peer.x,peer.y+peer.center,peer.z);
        view.streaks.line(v1,v2,.12+t*.27,0xff99ae,'warning',.8);
      }
    }
  }else if(p.kind==='barrage'||p.kind==='missile'){
    // The plugged-in missile's blast radius applies on contact. These short fingers only show the launch fan.
    let sockets=0;
    for(const lane of lanes){
      v1.lerpVectors(lane.from,lane.to,.20);v2.lerpVectors(lane.from,lane.to,.53);
      view.streaks.line(lane.from,v1,.22,coral,'warning',.82);view.streaks.line(v2,lane.to,.16,amber,'warning',.73);
      let seen=false;
      for(let j=0;j<sockets;j++)if(launchSockets[j].distanceToSquared(lane.from)<.04){seen=true;break;}
      if(!seen&&sockets<launchSockets.length)launchSockets[sockets++].copy(lane.from);
    }
    for(let j=0;j<sockets;j++){
      const p=launchSockets[j],size=1.0+t*1.2;
      view.flares.add(p.x,p.y,p.z,size,size,1,coral,view.facing);
    }
  }else{
    for(const lane of lanes)strip(view,lane.from,lane.to,lane.radius??p.radius??.7,t,p.kind==='charge',limited);
  }
  const color=p.kind==='heal'?0x9affc1:coral;
  gather(view,b,start,t,5.4,color,limited);
}

// A weapon drinking power: a tight core at the front of the hull and sparks falling into it.
// The machine behind it stays visible. The lanes on the ground still carry the warning itself.
const sparkDirections=Array.from({length:7},(_,i)=>{const y=1-2*(i+.5)/7,r=Math.sqrt(1-y*y),a=i*2.39996;return [Math.cos(a)*r,y,Math.sin(a)*r];});
function gather(view,b,start,t,size,ink,limited){
  const front=Math.max(.6,b.radius*.72),x=start.x+Math.sin(b.yaw)*front,y=start.y,z=start.z-Math.cos(b.yaw)*front;
  const core=.5+size*(.20+.24*t);
  view.flares.add(x,y,z,core,core,1,ink,view.facing);
  const count=limited?4:7;
  for(let i=0;i<count;i++){
    const phase=(t*2.8+i*.382)%1,d=(1-phase)*size*.62+.25,[dx,dy,dz]=sparkDirections[i];
    v1.set(x+dx*d,y+dy*d,z+dz*d);v2.set(x+dx*(d+.55+size*.08),y+dy*(d+.55+size*.08),z+dz*(d+.55+size*.08));
    view.streaks.line(v1,v2,.13,ink,'tracer',phase*(.35+.65*t));
  }
}

function drawDuelAttack(view,run,b,limited){
  const attack=b.duelCombat?.attack;
  if(!attack||attack.at<=run.time)return;
  const windup=Math.max(.05,attack.windup??.8);
  const t=clamp(1-(attack.at-run.time)/windup,0,1);
  const start={x:b.x,y:b.y+b.center,z:b.z};
  const kind=attack.weapon?.kind;
  const pt=attack.point??{x:run.actor.x,y:run.actor.y+run.actor.center,z:run.actor.z};
  if(kind==='laser'){
    normal.set(pt.x-start.x,pt.y-start.y,pt.z-start.z);
    const len=normal.length();
    if(len>.1){
      normal.multiplyScalar(1/len);
      const end={x:start.x+normal.x*220,y:start.y+normal.y*220,z:start.z+normal.z*220};
      const hit=wallEntry(start,end,run.stage),to=hit<1?at(start,end,hit):end;
      strip(view,start,to,1.65,t,false,limited);
      view.streaks.line(start,to,.22+t*.28,coral,'warning',.85);
    }
    gather(view,b,start,t,6.4,coral,limited);
    return;
  }
  if(kind==='sweep'){
    const baseYaw=Math.atan2(pt.x-start.x,-(pt.z-start.z));
    const flat=Math.max(1,Math.hypot(pt.x-start.x,pt.z-start.z));
    const pitch=Math.atan2(pt.y-start.y,flat);
    for(const offset of [-.16,0,.16]){
      const yaw=baseYaw+offset,d=Math.cos(pitch)*150;
      const end={x:start.x+Math.sin(yaw)*d,y:start.y+Math.sin(pitch)*150,z:start.z-Math.cos(yaw)*d};
      const hit=wallEntry(start,end,run.stage),to=hit<1?at(start,end,hit):end;
      if(offset===0)strip(view,start,to,1.55,t,true,limited);
      else view.streaks.line(start,to,.22,coral,'warning',.82);
    }
    gather(view,b,start,t,6.2,coral,limited);
    return;
  }
  if(kind==='barrage'||kind==='missile'){
    const sx=Math.cos(b.yaw),sz=Math.sin(b.yaw),podOffset=Math.max(2.2,b.radius*.78);
    for(const side of [-1,1]){
      const px=start.x+side*sx*podOffset,py=start.y+1.6,pz=start.z+side*sz*podOffset;
      view.flares.add(px,py,pz,1.1+t*1.5,1.1+t*1.5,1,amber,view.facing);
      const rays=limited?2:4;
      for(let k=0;k<rays;k++){
        const spread=side*(.25+k*.22),yaw=b.yaw+spread,pitch=.24+(k%2)*.22;
        v1.set(px,py,pz);
        v2.set(px+Math.sin(yaw)*Math.cos(pitch)*18,py+Math.sin(pitch)*18,pz-Math.cos(yaw)*Math.cos(pitch)*18);
        view.streaks.line(v1,v2,.24,k%2?amber:coral,'warning',.78);
      }
    }
    return;
  }
  if(kind==='proximity'||kind==='grenade'||kind==='bomb'){
    const marks=attack.marks;
    if(marks?.length){
      for(const m of marks){
        cylinder(view,m,m.radius??7.2,m.y,m.y+8,coral,limited);
        const shrink=(m.radius??7.2)*(.22+.76*t);
        view.rings.add(m.x,m.y+.18,m.z,shrink,1,shrink,amber);
        view.streaks.line(start,m,.18,amber,'warning',.55);
      }
    }else{
      const baseYaw=Math.atan2(pt.x-start.x,-(pt.z-start.z));
      const flat=Math.max(1,Math.hypot(pt.x-start.x,pt.z-start.z));
      const pitch=Math.atan2(pt.y-start.y,flat);
      const fan=attack.fan??[-.16,0,.16];
      for(const offset of fan){
        const yaw=baseYaw+offset,reach=Math.min(180,flat+18),d=Math.cos(pitch)*reach;
        const end={x:start.x+Math.sin(yaw)*d,y:Math.max(0.2,start.y+Math.sin(pitch)*reach),z:start.z-Math.cos(yaw)*d};
        view.streaks.line(start,end,.24,offset===0?coral:amber,'warning',.78);
        view.rings.add(end.x,end.y+.15,end.z,4.8,1,4.8,coral);
      }
    }
    gather(view,b,start,t,5.0,amber,limited);
  }
}

export function bossWarnings(view,run){
  const limited=view.quality==='low'||(view.renderer.xr.isPresenting&&view.standalone)||view.lowMotion;
  const bosses=run.bosses??(run.boss?[run.boss]:[]);
  for(const b of bosses){
    if(b.hp<=0)continue;
    cast(view,run,b,limited);
    drawDuelAttack(view,run,b,limited);
    if(b.shieldUntil>run.time&&b.stagger<=0){
      const sx=Math.cos(b.yaw),sz=Math.sin(b.yaw),x=b.x+sz*b.radius,z=b.z-sx*b.radius;
      const y=b.y+b.center*1.04,w=b.radius*.92,h=b.radius*.48;
      for(const sign of [-1,1]){
        v1.set(x-w*sx,y+h*sign,z-w*sz);v2.set(x+w*sx,y+h*sign,z+w*sz);
        view.streaks.line(v1,v2,.20,0x8bf9ad,'warning',.86);
        v1.set(x+w*sx*sign,y-h,z+w*sz*sign);v2.set(x+w*sx*sign,y+h,z+w*sz*sign);
        view.streaks.line(v1,v2,.20,0x8bf9ad,'warning',.86);
      }
    }
    if(b.bossPhase>1){
      const hot=b.bossPhase>2?0xff5f4a:0xffbe73,s=b.spec?.fieldBoss?1.05:2.08;
      for(const side of [-1,1]){
        const x=b.x+side*s*Math.cos(b.yaw),z=b.z+side*s*Math.sin(b.yaw),y=b.y+b.center+.8;
        view.flares.add(x,y,z,s*1.32,s*1.32,1,hot,view.facing);
        if(b.bossPhase>2){
          v1.set(x,y,z);v2.set(x+.36*side,y+.78,z+.26);view.streaks.line(v1,v2,.21,hot,'muzzle',.68);
        }
      }
    }
    if(b.bossMotion){
      const m=b.bossMotion;
      const contact={x:b.x,y:b.y+b.center,z:b.z};
      cap.setFromUnitVectors(axis,normal.subVectors(m.to,m.from).normalize());
      view.rings.add(contact.x,contact.y,contact.z,m.radius,1,m.radius,amber,cap);
      view.beams.line(contact,m.from,Math.min(.72,m.radius*.2),coral,'exhaust',.81);
    }
    if(b.flight?.exposed>0){
      const size=2.7+Math.min(b.flight.exposed,1.2)*2.4;
      view.flares.add(b.x,b.y+b.center,b.z,size,size,1,0x83ffec,view.facing);
    }
  }
  for(const h of run.hazards){
    if(h.age<0){
      if(h.kind==='laser')strip(view,h.pos,h.end,h.radius??1.1,clamp(1+h.age/.64,0,1),false,limited);
      if(h.kind==='blast')view.rings.add(h.pos.x,h.pos.y+.13,h.pos.z,h.radius,1,h.radius,amber);
      if(h.kind==='ring')view.rings.add(h.pos.x,h.pos.y+.13,h.pos.z,h.width*2,1,h.width*2,amber);
      continue;
    }
    if((h.kind==='laser'||h.kind==='sweep')&&h.end){
      const diameter=2*(h.radius??h.width??1.1);
      view.beams.line(h.pos,h.end,diameter,coral,'beam',view.lowMotion?.78:1,h.id*.42||0);
      view.flares.add(h.end.x,h.end.y,h.end.z,3.1,3.1,1,amber,view.facing);
    }else if(h.kind==='blast'){
      cylinder(view,h.pos,h.radius,h.pos.y,h.high,coral,limited);
      const height=h.high-h.pos.y;
      if(height>.20){
        v1.copy(h.pos);v2.set(h.pos.x,h.high,h.pos.z);
        view.beams.line(v1,v2,h.radius*.48,amber,'exhaust',limited?.37:.48,h.id*.42||0);
      }
    }else if(h.kind==='ring'){
      const r=h.age/h.life*h.reach,w=h.width??2.3,low=h.pos.y,high=h.high??(low+3.6);
      cylinder(view,h.pos,r+w,low,high,coral,limited);
      if(r>w)view.rings.add(h.pos.x,low+.12,h.pos.z,r-w,1,r-w,amber);
    }
  }
}
