import {finishFixedVolley,fixedVolleyAttack,startFixedVolley} from '../engine/emplacement-budget.mjs';
import {bearing,boxEntry,center,clamp,distance,flightCeiling,horizontal,moveBody,sphereEntry,terrainHeight,unit,wallEntry,worldMeters,wrap} from '../engine/space.mjs';
import {cap,covers,dome,floor,ink,point,station} from './abyss-layout.mjs';
import {openBoss} from './boss-combat.mjs';

export const deepId='abyss-deepseek',qwenId='abyss-qwen';
export const retreatAP=7360;
export const threeWayMinimum=20;
export const alive=u=>u?.hp>0&&!u.departed;
export const contact=(r,id)=>r.units.find(u=>u.id===id);
export const say=(r,n)=>r.radio('s08-t'+String(n).padStart(2,'0'));
const deep=u=>u.id===deepId;
const other=(r,u)=>contact(r,deep(u)?qwenId:deepId);
const aiming=(p,v,lead)=>({x:p.x+v.x*lead,y:p.y+v.y*lead,z:p.z+v.z*lead});
const factions={distill:'blue',expert:'gold',condenser:'blue',coolant:'gold'};
export const rivalInk=u=>u.spec.boss?deep(u)?ink.cobalt:ink.orange:factions[u.type]==='blue'?ink.cobalt:ink.orange;
const attacks={
  pulse:{damage:48,impact:21,speed:84,reach:worldMeters(325),tell:.46},
  ballistic:{damage:62,impact:33,speed:89,reach:worldMeters(315),tell:.51},
  energy:{damage:93,impact:47,speed:88,reach:worldMeters(435),tell:.64},
  explosive:{damage:112,impact:74,speed:73,reach:worldMeters(445),tell:.73},
  chill:{damage:140,impact:91,speed:85,reach:worldMeters(375),tell:.78},
  condenser:{damage:113,impact:88,speed:83,reach:worldMeters(315),tell:.87},
};
export const coolantVolley={...attacks.chill,windup:attacks.chill.tell,count:1};
function drive(r,u,p,dt,speed,arena=false){
  speed=clamp(speed,0,cap);
  const start=arena?{x:u.x,y:u.y,z:u.z}:null;
  if(arena){
    const d=horizontal(p,dome),keep=139;
    if(d>keep)p={...p,x:p.x*keep/d,z:dome.z+(p.z-dome.z)*keep/d};
  }
  const dir=unit(p.x-u.x,p.y-u.y,p.z-u.z),step=Math.min(speed*dt,distance(u,p));
  const y=u.y+dir.y*step;
  u.y=clamp(y,terrainHeight(u,r.stage),Math.min(flightCeiling(u,r.stage),arena?-67:Infinity));
  moveBody(u,dir.x*speed,dir.z*speed,step/Math.max(.01,speed),r.stage);
  if(start){
    const moved=distance(start,u),ratio=cap*dt/moved;
    if(ratio<1)Object.assign(u,{x:start.x+(u.x-start.x)*ratio,y:start.y+(u.y-start.y)*ratio,z:start.z+(u.z-start.z)*ratio});
  }
}
function rivalShot(r,u,v,origin,aim,stats,style,weapon=null){
  const player=v===r.actor,dir=unit(aim.x-origin.x,aim.y-origin.y,aim.z-origin.z);
  const p=r.shot(player?'enemy':'third',origin,dir,stats.speed,stats.damage,stats.impact,stats.reach,style,v.id,0,0,weapon);
  const color=rivalInk(u);
  Object.assign(p,{ownerId:u.id,abyssTarget:v,ink:color});
  if(u.spec.emplacementKind){
    p.emplacementAttack=fixedVolleyAttack(r,u);
    p.emplacementIncoming=true;
  }
  r.emit('enemyFire',{id:u.id,pos:origin,dir,action:style,color});
  if(!player&&u.spec.boss)r.emit('abyssCrossfire',{id:u.id,target:v.id,kind:style,pos:origin,shot:p.id});
}
function beam(r,u,v,origin,aim,damage,impact,width,pierce=false){
  const d=unit(aim.x-origin.x,aim.y-origin.y,aim.z-origin.z);
  const end=aiming(origin,d,182),wall=Math.min(1,wallEntry(origin,end,r.stage));
  let stop=wall,contact=wall<1;
  for(const target of pierce?[r.actor,other(r,u)]:[v]){
    if(!alive(target)||target.departing)continue;
    const at=sphereEntry(origin,end,center(target),target.radius+width);
    if(at>=wall)continue;
    const point=aiming(origin,d,at*182);
    r.hit(target,damage,impact,target===r.actor?'enemy':'third',point,1,'beam',origin,null,u.id);
    if(!pierce)stop=at;
    contact=true;
  }
  const endpoint=aiming(origin,d,stop*182);
  r.emit('enemyRay',{id:u.id,pos:origin,end:endpoint,diameter:width*2,
    color:rivalInk(u),contact,action:'beam'});
  if(v!==r.actor&&u.spec.boss)r.emit('abyssCrossfire',{id:u.id,target:v.id,kind:'beam',pos:origin});
  return endpoint;
}
function aimAttack(r,u,v,kind,tell,lead=.22){
  const p=aiming(center(v),v.travelVelocity,lead);
  if(u.spec.emplacementKind&&!startFixedVolley(r,u,coolantVolley,p,{keepStartCue:true}))return false;
  u.abyssAttack={target:v,kind,at:r.time+tell,point:p,index:0};
  // ACTION-3c: a rival-aimed native attack must not erase a pending shared-arsenal warning aimed at Raven.
  const arsenal=u.duelCombat?.attack?.at>r.time?u.duelCombat.attack.at:0;
  u.attackWarningUntil=v===r.actor?Math.max(r.time+tell,arsenal):arsenal;
  if(v===r.actor){
    r.emit('counterAim',{id:u.id,pos:center(u)});
    r.emit('incomingPing');
  }
  r.emit('abyssTell',{id:u.id,kind,seconds:tell,target:v.id,pos:center(u)});
  return true;
}
function intercept(r,origin,target,delay,speed){
  const velocity=target===r.actor?{x:target.vx,y:target.vy,z:target.vz}:target.travelVelocity;
  const body=center(target);
  let aim=body;
  for(let i=0;i<3;i++){
    const time=delay+distance(origin,aim)/speed;
    aim=aiming(body,velocity,time);
    const floor=terrainHeight({...target,x:aim.x,z:aim.z},r.stage);
    aim.y=Math.max(floor+target.center,aim.y);
  }
  return aim;
}
function fieldPilot(r,u,dt){
  const t=r.time,a=r.actor,s=station(a.z),home=u.home;
  if(u.stagger||u.recoil){u.abyssAttack=null;return;}
  if(u.abyssAttack){
    const {at,target,kind,point:p}=u.abyssAttack;
    if(t<at)return;
    u.abyssAttack=null;
    if(!alive(target)||!r.visible(u,target))return;
    const style={pulse:'pulse',ballistic:'enemy',energy:'beam',explosive:'missile',chill:'chill',condenser:'enemy'}[kind];
    const stats=attacks[kind];
    rivalShot(r,u,target,center(u),p,kind==='ballistic'?{...stats,speed:stats.speed*.85}:stats,style);
    if(u.spec.emplacementKind)finishFixedVolley(r,u,u.nextAbyss);
    if(target!==a)r.emit('abyssFieldFire',{id:u.id,target:target.id,kind});
    return;
  }
  const d=horizontal(u,a);
  const rival=u.waveId==='abyss-c'&&r.units.find(v=>alive(v)&&v.waveId===u.waveId&&!(v.emplacement&&!v.spec.emplacementKind)&&
    factions[v.type]!==factions[u.type]&&horizontal(u,v)<160&&r.visible(u,v));
  const v=(d<48||!rival)?a:rival;
  const range=distance(center(u),center(v));
  if(u.spec.speed>0&&s>=station(home.z)-159){
    const phase=u.seed+t*.58,side=u.groupIndex%3-1,squad=station(home.z);
    const toward=v===a&&d<117?bearing(u,a):0;
    const p=point(squad+Math.cos(phase)*9,home.x+Math.sin(phase)*5,
      Math.max(floor(squad)+.8,home.y+Math.sin(phase*1.2)*2));
    p.y=p.height;
    if(v===a&&d<117){
      p.x=clamp(a.x-Math.sin(toward)*48+Math.cos(toward)*side*12,-30,30);
      p.z=clamp(a.z+Math.cos(toward)*48+Math.sin(toward)*side*12,home.z-28,home.z+38);
      p.y=Math.max(floor(station(p.z))+.6,home.y+Math.sin(phase)*3);
    }
    drive(r,u,p,dt,Math.min(u.spec.speed,distance(u,p)*2.3));
  }
  u.yaw=bearing(u,v);
  if(t<(u.nextAbyss??u.cool)||!r.visible(u,v))return;
  const mode=u.type==='expert'?(u.groupIndex+Math.floor(t/14)+(u.hp<u.maxHp*.5?1:0))%3:0;
  const kind=u.type==='expert'?['ballistic','energy','explosive'][mode]:
    {distill:'pulse',coolant:'chill',condenser:'condenser'}[u.type];
  const w=attacks[kind];
  if(range>w.reach)return;
  const lead=v===a?w.tell*.43+Math.min(.48,range/w.speed):.23;
  if(aimAttack(r,u,v,kind,w.tell,lead))u.nextAbyss=t+u.spec.cycle+(u.seed%1)*.9;
}
export function bitPositions(u,t,radius){
  return Array.from({length:6},(_,i)=>{
    const angle=i*Math.PI/3+t*.82;
    return {x:u.x+Math.sin(angle)*radius,y:u.y+u.center+2.6+Math.sin(angle*2)*4,z:u.z+Math.cos(angle)*radius};
  });
}
function boost(r,u,kind,yaw,rise=0){
  const cost=deep(u)?13:21;
  if(r.time<(u.qbAt??0)||u.en<cost)return false;
  u.en-=cost;
  const cooldown=1.23+r.random()*(deep(u)?.48:.81);
  u.qbAt=r.time+cooldown;
  u.abyssBoost={yaw,rise,until:r.time+.42};
  r.emit('enemyBoost',{id:u.id,pos:center(u),dx:Math.sin(yaw),dz:-Math.cos(yaw)});
  r.emit('abyssEvade',{id:u.id,kind,delay:u.evadeCue&&r.time-u.evadeCue.start,cooldown,en:u.en});
  return true;
}
function coverPilot(r,u,v,dt){
  const state=u.abyssCover,t=r.time;
  if(!state)return false;
  if(t>=state.until){
    u.abyssCover=null;u.coverAt=t+3.8;
    return false;
  }
  const end=t<state.until-.72?state.hide:state.peek;
  const from=center(u),dest={...end,y:end.y+u.center};
  drive(r,u,boxEntry(from,dest,state.box,u.radius)!==Infinity?state.skirt:end,dt,cap,true);
  if(t>=state.until-.6&&r.visible(u,v)&&!u.abyssAttack){
    aimAttack(r,u,v,deep(u)?'core':'rifle',.36);
    u.coverAt=t+5.5;
    u.abyssCover=null;
  }
  return true;
}
function chooseCover(r,u,v){
  u.coverAt=r.time+3.1;
  for(const box of [...covers].sort((a,b)=>horizontal(a,u)-horizontal(b,u))){
    if(horizontal(box,u)>57||horizontal(box,v)<20)continue;
    const away=unit(box.x-v.x,0,box.z-v.z),d=box.w*.71+u.radius+1;
    const hide={x:box.x+away.x*d,y:box.bottom+3,z:box.z+away.z*d};
    if(wallEntry(center(v),{...hide,y:hide.y+u.center},r.stage)===Infinity)continue;
    const tangent=(u.x-box.x)*away.z-(u.z-box.z)*away.x>0?1:-1;
    const offset=d+7,tx=away.z*offset*tangent,tz=-away.x*offset*tangent;
    const skirt={x:box.x+tx,y:hide.y,z:box.z+tz};
    const peek={x:hide.x+tx,y:hide.y,z:hide.z+tz};
    const held=u.id===qwenId&&u.bossPhase===2?4.3:2.28;
    u.abyssCover={box,hide,skirt,peek,until:r.time+held};
    r.emit('abyssCover',{id:u.id,column:box.id});
    return;
  }
}
function resolve(r,u,attack){
  const {target:v,kind,index}=attack;
  if(!alive(v)||v.departing){u.abyssAttack=null;return;}
  const windup=attack.at-r.time;
  if(attack.committedIndex!==index&&windup<=.105){
    attack.committedIndex=index;
    const speed=kind==='torpedo'?112:kind==='rifle'?390:Infinity;
    attack.point=intercept(r,attack.bits?.[index]??center(u),v,Math.max(0,windup),speed);
    if(attack.bits){
      const p=attack.point;
      attack.cross[index]={...p,y:p.y+((index%3)-1)*.75};
    }
  }
  if(windup>0)return;
  const p=attack.point;
  if(kind==='feint'){
    const turned=boost(r,u,'feint',bearing(u,v)+(u.seed>3?1:-1)*1.57,.17);
    if(turned)u.abyssAttack=null;
    else aimAttack(r,u,v,deep(u)?'core':'rifle',deep(u)?.55:.34);
    r.emit('abyssFeint',{id:u.id,cancelled:turned,delay:turned?0:deep(u)?.55:.34});
    return;
  }
  const origin=center(u),yaw=bearing(u,v);
  if(kind==='torpedo'){
    const side=(index-3.5)*2.05;
    const tube={x:origin.x+Math.cos(yaw)*side,y:origin.y-3,z:origin.z+Math.sin(yaw)*side};
    // Preserve the launch fan while keeping its first segment above the coolant floor.
    const launch={x:p.x+Math.cos(yaw)*side*.55,y:Math.max(p.y-1.1,floor(station(p.z))+1.4),
      z:p.z+Math.sin(yaw)*side*.55};
    rivalShot(r,u,v,tube,launch,{speed:112,damage:190,impact:119,reach:220},'missile',
      {turnRate:.91,ignition:.12});
    if(++attack.index<8){attack.at+=.115;return;}
  }else if(kind==='core'){
    beam(r,u,v,origin,p,650,640,1.7,true);
    if(deep(u)&&u.bossPhase===2&&v===r.actor){
      const across={x:Math.cos(yaw),z:Math.sin(yaw)};
      const muzzle={x:origin.x+across.x*5,y:origin.y+2,z:origin.z+across.z*5};
      if(wallEntry(origin,muzzle,r.stage)===Infinity)
        beam(r,u,v,muzzle,{x:p.x-across.x*6,y:p.y,z:p.z-across.z*6},220,110,.80,true);
    }
  }else if(kind==='rifle'){
    const side=index?3.7:-3.7;
    const muzzle={x:origin.x+Math.cos(yaw)*side,y:origin.y,z:origin.z+Math.sin(yaw)*side};
    rivalShot(r,u,v,muzzle,p,{speed:390,damage:175,impact:125,reach:180},'beam');
    if(++attack.index<2){attack.at+=.145;return;}
  }else{
    const bit=attack.bits[index],target=attack.cross[index];
    const end=beam(r,u,v,bit,target,78,178,1.05);
    if(kind==='allrange'&&index===0)r.emit('abyssAllrangeFire',{id:u.id,pos:bit});
    (r.abyss.bitTraces??=[])[index]={start:bit,end,at:r.time};
    if(++attack.index<6){attack.at+=kind==='allrange'?.08:.17;return;}
  }
  u.abyssAttack=null;
  // A complete six-emitter discharge leaves a recoverable opening,
  // like a main-gun salvo. The other pilot's opening volley is unaffected.
  if(v===r.actor&&kind==='allrange'){
    openBoss(r,u,'recovery',1.65);
    u.nextShot=Math.max(u.nextShot??0,r.time+1.65);
  }
  if(v===r.actor&&['core','torpedo'].includes(kind)){
    u.duelWeakSide=u.bossPhase===1?-1:1;
    openBoss(r,u,'recovery',u.bossPhase===2?1.65:1.35);
  }
}
export function deployBits(r,u,v,kind='bits',story=false){
  const all=kind==='allrange',t=r.time;
  const yaw=bearing(v,u),dx=Math.cos(yaw),dz=Math.sin(yaw);
  const bits=all?Array.from({length:6},(_,i)=>{
    const row=i%3,side=i<3?-1:1,offset=side*(7.8+row%2*3.2);
    return {x:u.x+dx*offset+Math.sin(yaw)*3.6,
      y:u.y+u.center+(row-1)*4.5,z:u.z+dz*offset-Math.cos(yaw)*3.6};
  }):bitPositions(u,t,15);
  const cross=bits.map((_,i)=>{
    const theta=i*Math.PI/3+t*.82;
    return {x:v.x+Math.sin(theta)*-5,y:v.y+v.center+((i%3)-1)*3,z:v.z+Math.cos(theta)*-5};
  });
  aimAttack(r,u,v,kind,all?1.18:.72);
  Object.assign(u.abyssAttack,{bits,cross});
  if(story)r.abyss.storyBits={unit:u,attack:u.abyssAttack};
  if(all)r.abyss.bitLayout={poses:bits,until:t+1.18+.40+.095};
  r.emit('abyssBits',{id:u.id,count:6,kind,pos:center(v)});
}
export function advanceStoryBits(r){
  const volley=r.abyss.storyBits;
  if(!volley)return;
  const {unit,attack}=volley;
  resolve(r,unit,attack);
  if(!unit.abyssAttack)r.abyss.storyBits=null;
}
function bossTarget(r,u){
  const v=other(r,u),a=r.actor,t=r.time;
  if(!alive(v)||v.departing)return a;
  if(deep(u)&&u.hp<=retreatAP&&t-r.abyss.duelAt<threeWayMinimum&&r.visible(u,v))return v;
  const held=r.units.find(target=>target.id===u.aimId)??(u.aimId===a.id?a:null);
  if(held&&t<(u.aggroUntil??0))return held;
  if(t-r.abyss.duelAt<3.5)return v;
  const aggression=(u.pressure??0)*Math.exp(-(t-(u.pressureAt??0))/8);
  if(r.visible(u,v)&&(v.rivalDamage??0)<rivalQuota(v)&&
    (aggression<640||t>=(u.nextRivalAt??r.abyss.duelAt+7)))return v;
  if(aggression>=640||!r.visible(u,v))return a;
  return Math.floor((t-r.abyss.duelAt)/4)%3===1?a:v;
}
const rivalQuota=u=>Math.round((u.maxHp-(deep(u)?retreatAP:0))*.165);
function imperialOrbit(r,u,v,yaw,range,dt){
  const t=r.time-(u.imperialAt??r.abyss.solo),side=Math.sin(t*.33+u.seed)>0?1:-1;
  const desired=r.abyss.longRangeThreat?79:64;
  const pull=clamp((range-desired)*.9,-38,25),strafe=side*25;
  const height=clamp(v.y+13+Math.sin(t*.79)*11,-115,-75);
  drive(r,u,{x:u.x+Math.sin(yaw)*pull+Math.cos(yaw)*strafe,y:height,
    z:u.z-Math.cos(yaw)*pull+Math.sin(yaw)*strafe},dt,39,true);
}
function openingVolley(r,u,v){
  const t=r.time,start=r.abyss.duelAt,whale=deep(u);
  if(t<start+.23)return;
  const index=u.openingShots??0;
  if(index>=(whale?5:2)||t<start+.23+index*.145+(whale?0:.07))return;
  const origin=center(u),aim=center(v),side=whale?1:-1;
  origin.y+=side*2.6;aim.y+=side*1.3;
  rivalShot(r,u,v,origin,aim,{speed:112,damage:whale?190:175,impact:whale?119:125,reach:180},'beam');
  u.openingShots=index+1;
}
function diveMotion(r,u,dt){
  const end=r.abyss.diveEnd-r.time;
  const a=r.actor,age=r.time-r.abyss.diveAt;
  const dx=u.x-a.x,dz=u.z-a.z,yaw=Math.atan2(dx,-dz)+(age<.9?-1.5:.75);
  u.yaw=wrap(u.yaw+clamp(wrap(yaw-u.yaw),-2.2*dt,2.2*dt));
  if(end<.75){
    u.y-=28*dt;
    moveBody(u,Math.sin(yaw)*23,-Math.cos(yaw)*23,dt,r.stage);
    return;
  }
  const depth=end<1.05?-117:-113+Math.cos(age*.52)*4;
  drive(r,u,{x:u.x+Math.sin(yaw)*19,y:depth,z:u.z-Math.cos(yaw)*19},dt,end<1.7?28:15,true);
}
function bossPilot(r,u,dt){
  const state=r.abyss,t=r.time,a=r.actor;
  if(deep(u)&&state.diveAt!=null){diveMotion(r,u,dt);return;}
  if(!state.duelAt||u.departing)return;
  if(deep(u)&&u.bossPhase===1&&u.hp<=u.maxHp*.68){
    u.bossPhase=2;
    r.emit('bossPhase',{id:u.id,phase:2,pos:center(u)});
  }
  const v=bossTarget(r,u),yaw=bearing(u,v),range=distance(center(u),center(v));
  if(u.aimId!==v.id){
    u.aimId=v.id;
    u.aggroUntil=t+2.5;
    if(v!==a&&t>state.duelAt+3.5)u.nextRivalAt=t+10;
    r.emit('abyssAggro',{id:u.id,target:v.id,pressure:u.pressure??0});
  }
  const imperial=!deep(u)&&u.bossPhase===2;
  const regen=deep(u)?16:imperial?11:13;
  u.maxEn=100;u.en=clamp((u.en??100)+regen*dt,0,100);
  u.yaw=wrap(u.yaw+clamp(wrap(yaw-u.yaw),-3*dt,3*dt));
  if(t-state.duelAt<1.02&&v!==a){openingVolley(r,u,v);return;}
  if(state.storyBits?.unit===u)return;
  if(u.stagger||u.recoil){u.abyssAttack=u.abyssBoost=null;return;}
  if(u.abyssBoost?.until>t){
    const {yaw:q,rise}=u.abyssBoost;
    drive(r,u,{x:u.x+Math.sin(q)*16,y:u.y+rise*16,z:u.z-Math.cos(q)*16},dt,cap,true);
    if(u.abyssAttack&&['rifle','torpedo'].includes(u.abyssAttack.kind))resolve(r,u,u.abyssAttack);
    return;
  }
  const cue=u.evadeCue;
  if(cue&&t>cue.start+.30)u.evadeCue=null;
  else if(cue&&t>=cue.at){
    boost(r,u,cue.kind,yaw+cue.side*Math.PI/2,u.y< -89?.29:-.22);
    u.evadeCue=null;
  }
  if(u.abyssAttack){
    if(imperial&&u.abyssAttack.kind==='rifle')imperialOrbit(r,u,v,yaw,range,dt);
    resolve(r,u,u.abyssAttack);return;
  }
  if(coverPilot(r,u,v,dt))return;
  const wide=imperial&&state.longRangeThreat;
  const near=deep(u)?35:wide?54:28,far=v===a?wide?121:imperial?88:66:150;
  if(range<near||range>far){
    u.outsideAt??=t;
    if(t-u.outsideAt>=.65&&boost(r,u,'range',yaw+(range<near?Math.PI:0),Math.sign(v.y-u.y)*.18)){
      u.outsideAt=null;return;
    }
  }else u.outsideAt=null;
  if(v===a&&t>=(u.coverAt??state.duelAt+7)&&range<93)chooseCover(r,u,v);
  if(u.abyssCover)return;
  if(t>=(u.nextShot??state.duelAt+1.15)&&range<173&&r.visible(u,v)){
    const turn=u.attackIndex??0;
    u.attackIndex=turn+1;
    if(!deep(u)&&u.firstBits&&turn%4===2)deployBits(r,u,v,u.allrangeUsed?'allrange':'bits');
    else {
      const kind=deep(u)?turn%3===0?'core':'torpedo':'rifle';
      aimAttack(r,u,v,turn%5===3?'feint':kind,turn%5===3?.3:kind==='core'?.91:kind==='torpedo'?.68:.38,
        v===a?(kind==='torpedo'?.15:.24):.26);
    }
    u.nextShot=t+(deep(u)?2.05:imperial?1.24:1.64);
    return;
  }
  if(imperial){imperialOrbit(r,u,v,yaw,range,dt);return;}
  const side=Math.sin(t*.83+u.seed)>0?1:-1,ideal=v===a?(deep(u)?51:42):83;
  const pull=clamp((range-ideal)*.76,-23,34),strafe=21*side;
  const height=clamp(v.y+(deep(u)?4:8)+Math.sin(t*.73+u.seed)*8,-116,-71);
  drive(r,u,{x:u.x+Math.sin(yaw)*pull+Math.cos(yaw)*strafe,y:height,
    z:u.z-Math.cos(yaw)*pull+Math.sin(yaw)*strafe},dt,deep(u)?36:33,true);
}
export function pilot(r,u,dt){
  if(u.spec.boss)bossPilot(r,u,dt);
  else fieldPilot(r,u,dt);
  return true;
}
export function damage(r,u,amount,{by,action}){
  if(by==='third'){
    if(!u.spec?.boss)return Math.min(amount,Math.max(0,u.hp-180));
    // Each rival can win part of the fight. Only Raven can close the contract.
    const remaining=Math.min(rivalQuota(u)-(u.rivalDamage??0),u.hp-1);
    const scale=(u.maxHp-(deep(u)?retreatAP:0))/(u.spec.hp-(deep(u)?retreatAP:0));
    amount=Math.min(amount*scale*1.1,Math.max(0,remaining/(u.stagger?1.8:1)));
  }
  if(u.spec?.boss){
    if(by==='player'){
      u.pressure=(u.pressure??0)*Math.exp(-(r.time-(u.pressureAt??0))/8)+amount;
      u.pressureAt=r.time;
    }
  }
  if(u===r.actor&&action==='chill')u.delay=Math.max(u.delay,.32);
  return amount;
}
export function readPlayer(r,type,e){
  const state=r.abyss,t=r.time;
  if(type==='hurt'&&e.action==='chill'){
    state.frostUntil=t+3.8;
    r.emit('abyssFrost',{seconds:3.8});
  }
  if(type==='boost'&&e.kind==='qb'){
    const a=r.actor,key=Math.round(wrap(Math.atan2(a.qx,-a.qz)-a.yaw)*4/Math.PI),previous=state.lastBoost;
    state.lastBoost={key,count:previous?.key===key?previous.count+1:1};
  }
  if(type!=='fire'&&type!=='meleeStart')return;
  const previous=state.lastArm,a=r.actor;
  state.lastArm={key:e.slot,count:previous?.key===e.slot?previous.count+1:1};
  for(const u of r.bosses){
    if(!alive(u)||u.departing||u.evadeCue||u.qbAt>t+.18||u.en<21||
      distance(center(u),center(a))>108||!r.visible(u,a))continue;
    const yaw=bearing(a,u);
    if(Math.abs(wrap(yaw-r.view.yaw))>.42)continue;
    const read=state.lastArm.count>=3||state.lastBoost?.count>=3;
    if(r.random()>=(read?.38:.24))continue;
    u.evadeCue={kind:read?'read':'reaction',start:t,at:t+.18+r.random()*.091,side:r.random()<.5?-1:1};
  }
}
