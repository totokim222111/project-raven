// BERTH-00. Simulation owns actor positions. The camera and the two
// damage sockets use the same pose as the heavy patrol rig.
import {giantPose,socket,axle,sole,worldPoint,firstLift,period,landing} from './cast-rig.mjs';
export {giantPose,socket};
import {ports,drumRows,scheduled,outletAt} from './cast-layout.mjs';
import {hiddenController} from './hidden-arena.mjs';
import {center,bearing,clamp} from '../engine/space.mjs';
import {flight,delay} from './routing.mjs';

const key='astra-intercept';
export const duel=hiddenController({style:'astra63-gpt',name:'아스트라 6.3',
  frameName:'GPT · 아스트라 6.3',model:'rival-gpt-astra63',ap:38200,acs:4360,balance:[5,1,1,2,1]},key);
export const enlargement=32;
export const giantHp=43800;
const alive=u=>u&&u.hp>0&&!u.departed;
const find=(r,id)=>r.units.find(u=>u.id===id);
const ease=t=>{t=clamp(t,0,1);return t*t*(3-2*t);};
export const giantPart=id=>id==='cast-head'||id==='cast-core';
export function interceptAt(t){
  const q=ease((t-2.45)/4.6);
  return {x:-127+138*q,y:121-95*q,z:-123+55*q};
}
export function placeCast(u){
  if(u.type==='castHead'||u.type==='castCore'){
    u.id=u.type==='castHead'?'cast-head':'cast-core';
    Object.assign(u,{x:0,z:-90,altitude:0});
  }
  if(u.type==='astral'){
    u.id=key;Object.assign(u,{x:11,z:-68,altitude:22});
  }
}
function camera(c,look,t,hitAt=6){
  // A slow pan across the empty berth, impact, then a cut onto the
  // approaching interceptor. Head tracking always owns the XR view.
  const v=interceptAt(t);
  if(t<2.9){
    const q=socket(hitAt,true,t);
    c.position.set(-12-5*t,68+t*4,77);look.set((v.x+q.x*2)/3,(v.y+q.y*3)/4-11,(q.z*3+v.z)/4);
  }else if(t<6.48){
    const q=socket(hitAt,false,t);
    c.position.set(-57,34,69);look.set(q.x,Math.max(17,q.y-4),q.z);
  }else{
    c.position.set(v.x+5.8,v.y+2,v.z+14+ease((t-6.48)/3)*5);look.set(v.x,v.y,v.z);
  }
}
export function interception(){
  return {...delay(10.6,'미등록 신호 수신'),observe:true,radioWait:true,cut:true,camera,
    start(r,s){
      s.hitAt=s.titanTime??6;
      s.castAim=null;s.lastCam=null;
      for(const p of r.projectiles)p.life=0;
      r.spawnFlight({id:'arrival-63',units:[{...flight('distant-63','support-astra',-127,-123,117),faction:'ally'}]});
      r.targetId=null;
    },
    leave(r,s){
      const u=find(r,'distant-63');
      if(u){
        if(s.director)u.overwatch={at:r.time,...center(u)};
        else u.departed=true;
      }
      s.giantGone=true;
    }};
}
export function interceptPilot(r,u,dt){
  const s=r.route;
  if(u.id===key)return duel.pilot(r,u,dt);
  if(u.id==='distant-63'){
    const hold=u.overwatch,dtHold=hold?r.time-hold.at:0,q=ease(dtHold/4.4);
    const v=hold?{x:hold.x+(-48-hold.x)*q,y:hold.y+(58-hold.y)*q+2*Math.sin(dtHold*.8),z:hold.z+(-104-hold.z)*q}:interceptAt(s.elapsed);
    const aim=!hold&&s.elapsed<2?socket(s.hitAt,true,0,s.failedDrive):r.actor;
    u.x=v.x;u.y=v.y-u.center;u.z=v.z;u.yaw=bearing(u,aim);u.vx=u.vy=u.vz=0;
    u.untargetable=true;
    return true;
  }
  if(!giantPart(u.id)&&u.type!=='castAxle')return false;
  const p=u.type==='castAxle'?axle(giantPose(s.elapsed,0,s.failedDrive),u.id==='cast-left'?-1:1):
    socket(s.elapsed,u.id==='cast-head',0,s.failedDrive);
  u.x=p.x;u.y=p.y-u.center;u.z=p.z;u.vx=u.vy=u.vz=0;u.untargetable=s.elapsed<3.1;
  return true;
}
export function titanDamage(r,u,amount,info){
  if(u.id===key)return duel.damage(r,u,amount,info);
  if(!giantPart(u.id))return amount;
  if(u.untargetable||r.route.step?.cut)return 0;
  // Cap even a lethal stagger burst so the arrival plays exactly once.
  const broken=r.route.failedDrive!=null;
  const factor=u.id==='cast-head'?1.55:broken?1.38:r.actor.y>u.y-9?.82:.27;
  return Math.min(Math.max(0,u.hp-1),Math.ceil(amount*factor));
}
export function titanHit(r,u,before){
  if(u.id===key)duel.afterHit(r,u,before);
  if(u.type==='castAxle'&&u.hp<=0&&r.route.failedDrive==null){
    r.route.failedDrive=r.route.elapsed;
    r.emit('blast',{pos:center(u),radius:12,size:10,owner:'player',ownerId:u.id,
      feedback:{power:.48,both:true,ms:135}});
    r.emit('shieldDrop',{id:'cast-core',pos:center(u)});
  }
  if(!giantPart(u.id))return;
  u.hp=Math.max(1,u.hp);
  const other=find(r,u.id==='cast-head'?'cast-core':'cast-head');
  if(other)other.hp=u.hp;
}
// Shared with the chase camera. The bounding volumes belong to this
// sortie and follow the rig even while the machine is airborne.
function castClearance(r,s,pose){
  const walls=s.castWalls??=[];
  if(r.stage.cameraWalls!==walls)r.stage={...r.stage,cameraWalls:walls};
  const a=r.actor,cy=a.y+a.center;
  let count=0,dx=0,dz=0,deepest=0;
  function shield(p,radius,height){
    const bottom=p.y-height,top=p.y+height;
    if(cy<bottom-20||cy>top+20)return;
    const wall=walls[count]??={};
    count++;
    wall.x=p.x;wall.z=p.z;wall.yaw=0;
    wall.bottom=bottom;wall.h=top;wall.w=wall.d=radius*1.7;
    if(a.y>=top||cy+a.center<bottom)return;
    const x=a.x-p.x,z=a.z-p.z,d=Math.hypot(x,z);
    const depth=radius+a.radius+1.3-d;
    if(depth<=deepest)return;
    deepest=depth;dx=d>.01?x/d:0;dz=d>.01?z/d:1;
  }
  for(const side of [-1,1]){
    const p=sole(pose,side),q=worldPoint(pose,side<0?10:13,16*side,45,1);
    const hip=worldPoint(pose,2,14*side,72,0);
    shield({x:p.x,y:p.y+6,z:p.z+5},13,7);
    for(const [start,end] of [[p,q],[q,hip]]){
      for(let i=1;i<=3;i++){
        const f=i/3;
        shield({x:start.x+(end.x-start.x)*f,y:start.y+(end.y-start.y)*f,z:start.z+(end.z-start.z)*f},i===3?13.8:12,9);
      }
    }
  }
  shield(worldPoint(pose,1,0,84,0),24,21);
  shield(worldPoint(pose,0,0,110,0),11,10);
  walls.length=count;
  if(deepest>0){
    // Peel off tangentially without cancelling a boost or steering the view.
    const d=Math.min(deepest,1.24),inward=Math.min(0,a.vx*dx+a.vz*dz);
    a.x+=dx*d;a.z+=dz*d;a.vx-=inward*dx;a.vz-=inward*dz;
  }
}
export function titanTick(r,s){
  const t=s.elapsed;
  if(s.step.cast&&t>3)castClearance(r,s,giantPose(t,0,s.failedDrive));
  else if(s.castWalls?.length)s.castWalls.length=0;
  if(t>=4&&!s.promise&&s.step.units?.some(v=>v.type==='astral')){
    s.promise=true;r.radio('s28-ti');
  }
  if(s.step.cast){
    const previous=s.titanTime??-1;
    s.titanTime=t;
    const cross=at=>previous<at&&t>=at;
    const index=Math.max(0,Math.floor((t-firstLift+.74)/period));
    const lift=firstLift+period*index,land=landing+period*index;
    if(cross(3.11)){
      const body=giantPose(t);
      const units=[-1,1].map(side=>{
        const q=axle(body,side);
        return flight(side<0?'cast-left':'cast-right','castAxle',q.x,q.z,q.y-7.5);
      });
      // Optional targets ride the rig. They never gate the execution or
      // change the authored wave signature of an existing checkpoint.
      r.spawnFlight({id:'cast-drive',units},null,false);
    }
    if(cross(3.26)||cross(lift-.35)&&!index){
      for(const side of [-1,1]){
        const foot=sole(giantPose(t,0,s.failedDrive),side);
        s.contacts?.strike(r,{...foot,y:-2},21,'wash',1.06);
      }
    }
    if(cross(lift-.55)){
      r.emit('enemyBoost',{id:'cast-lift',pos:socket(t,false,0,s.failedDrive),dx:0,dz:-1,heavy:true,
        sfxGain:2.25,feedback:{pitch:.42,both:true,power:.29,ms:195}});
    }
    if(cross(land)){
      for(const side of [-1,1]){
        const p=sole(giantPose(land,0,s.failedDrive),side);
        s.contacts?.strike(r,{...p,y:0},13,'titan',1.27);
      }
    }
    for(const side of [-1,1]){
      const step=land+(side<0?2.99:4.96);
      if(cross(step))s.contacts?.strike(r,{...sole(giantPose(step),side),y:0},10,'stride',1.08);
    }
    const core=find(r,'cast-core'),head=find(r,'cast-head');
    if(!core||!head)return;
    if(Math.min(core.hp,head.hp)<=giantHp*.085){
      for(const part of r.units)if(part.type==='castAxle')part.departed=true;
      for(const u of [head,core]){u.untargetable=true;u.departed=true;}
      return;
    }
    // Hold the first reaction until both soles clear the water.
    if(cross(firstLift+.83)&&!s.flightRemark){
      s.flightRemark=true;r.radio('s28-th');
    }
    if(t>=(s.castNext??4)&&!s.castAim){
      const descending=(s.sweep??0)%2===0;
      const name=descending?'공석 · 하행 연동':'공석 · 상행 연동';
      const weapon={kind:'plasma',name};
      s.castAim={at:r.time+1.48,point:center(r.actor),descending,next:0,received:0,weapon,tracksUntil:r.time,key:'lance'};
      s.sweep=(s.sweep??0)+1;
      core.duelCombat={attack:s.castAim};
      r.emit('warning',{id:core.id,kind:'laser',name,pos:center(core),windup:1.48,aimFreeze:1.48,announcedDamage:2050});
    }
    const cam=s.castAim;
    if(!cam)return;
    while(cam.next<drumRows.length){
      const row=cam.descending?cam.next:drumRows.length-1-cam.next;
      if(r.time<scheduled(cam,row))break;
      const pose=giantPose(t,0,s.failedDrive),point=cam.point;
      for(let k=row*2;k<row*2+2;k++){
        const port=ports[k];
        if(row>=3&&find(r,port.side<0?'cast-left':'cast-right')?.hp<=0)continue;
        const o=outletAt(pose,port);
        const d={x:point.x-o.x+port.side*(cam.next*4.85),y:point.y-o.y,z:point.z-o.z};
        const len=Math.hypot(d.x,d.y,d.z)||1;
        for(const axis in d)d[axis]/=len;
        const p=r.shot('enemy',o,d,118,870,224,355,'plasma',null,0,3.6,cam.weapon);
        p.ownerId=core.id;p.bossAttack=cam;p.castPort=k;
        r.emit('enemyFire',{id:core.id,pos:o,action:'rapid'});
      }
      cam.next++;
    }
    if(cam.next===drumRows.length){
      s.lastCam=cam;s.castAim=null;core.duelCombat=null;s.castNext=t+(core.hp<giantHp*.5?1.93:2.86);
    }
    return;
  }
  if(!s.step.cut)return;
  if(t>=1.85&&!s.executed){
    s.executed=true;
    r.emit('blast',{pos:socket(s.hitAt,true,0,s.failedDrive),radius:24,size:28,owner:'enemy',ownerId:'distant-63',
      feedback:{power:.65,both:true,ms:165}});
    r.radio('s28-td');
  }
  if(t>=5.34&&!s.foundered){
    s.foundered=true;
    const p=socket(s.hitAt,false,t,s.failedDrive);
    s.contacts?.strike(r,{x:p.x,y:-2,z:p.z+19},44,'wash',1.34);
  }
  if(t>=4.85&&!s.veto){s.veto=true;r.radio('s28-te');}
  if(t>=7.7&&!s.limit){s.limit=true;r.radio('s28-tf');}
}

