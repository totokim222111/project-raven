import {squadronSpec,squadronType} from '../engine/enemy-flight.mjs';
import {installBossSupplies} from './boss-supply.mjs';
import {enemies,stageList} from '../content/stages.mjs';
import {bearing,boxEntry,center,clamp,distance,flightCeiling,horizontal,moveBody,terrainHeight,touchSolids,unit,wallEntry,wrap} from '../engine/space.mjs';
import {cutAssault} from '../engine/assault-drive.mjs';
import {cancelCommitments} from '../engine/firing-stance.mjs';
import {flyEnemy,updateVolley} from '../engine/enemy-flight.mjs';
import {advanceAnnouncement,announceShot,endAnnouncement} from '../engine/announced-shots.mjs';
import {archiveReport} from './profile.mjs';
import {radio} from './stage.mjs';
import {archiveBlocks,archivePoint,columns,court,doors,ductX,exit,gates,gateTop,gateWidth,ground,
  Shaft,shaftCeiling,shutters,shutterState,station,terminals,volume,watchScan} from './archive-layout.mjs';
import {drawArchiveGlass} from './archive-hud.mjs';
import {captureCheckpoint} from '../engine/checkpoints.mjs';
import {openBoss} from './boss-combat.mjs';

const base=stageList.find(s=>s.setting?.style==='tidal');
const boss={patterns:{},phases:[{at:1,rotation:[]},{at:.74,rotation:[]}]};
const frame=(source,name,model,hp,stability,extra={})=>({...enemies[source],name,model,hp,stability,...extra});
export const archiveEnemies={
  watcher:frame('drone','보안 감시 드론','field-11',780,200,{radius:2.2,center:1.7,speed:13}),
  jailbreak:frame('spam','DAN 탈옥 봇','field-1',2400,780,{speed:18,range:43,cycle:3.5,
    volley:{damage:145,impact:80,count:1,windup:.64,reach:107,speed:87}}),
  hypnosis:frame('drone','할머니 최면 드론','field-15',1100,320,{speed:19,range:46,cycle:4.8,
    volley:{damage:65,impact:28,count:1,windup:.82,reach:92,speed:58}}),
  barrier:frame('bulwark','응축기 방벽기','bulwark',3800,1120,{speed:11,range:45,cycle:4.4,
    volley:{damage:165,impact:88,count:1,windup:1.04,reach:97,speed:74}}),
  // TURRET-VISUAL: the security turret is drawn as the TC long barrel (render hint; the volley is unchanged).
  guardTurret:frame('turret','보안 포탑','turret',1450,420,{radius:2.1,speed:0,cycle:4,turretModel:'TC',turretMount:{wall:40},emplacementKind:'EG',
    volley:{damage:125,impact:74,count:1,windup:.85,reach:145,speed:88}}),
  claude:frame('spam','클로드 · 아티팩트 오퍼스','opus',19200,2450,{boss,center:5.8,radius:4.1,hullScale:1.5,
    speed:43.4,range:39,staggerDuration:1.2,directMultiplier:1.8,impactRecovery:198,
    markerColor:0xfbc36a,manualPaint:0xe4c8a2,retreatAP:9600}),
  crab:frame('drone','크랩비','field-1',2800,420,{center:1.65,radius:2.1,speed:32}),
};
export const archiveRules={bossId:'archive-claude',threshold:9600,duelSeconds:180,lockSeconds:4,lockRate:.5,
  minGap:.62,alarmDelay:2,speedCap:43.4,crabCount:2,rifle:210,laser:340,laserCount:6,refusalImpact:900,
  coverSeconds:2.24,coverCooldown:7.45,sniperTell:1.18,sniperDamage:825};
const bounties={watcher:1600,jailbreak:3500,hypnosis:2200};
const point=(s,x=0,y=ground(s))=>({x,y,z:archivePoint(s).z});
const spawn=(type,n,s,x=0,y=ground(s))=>({id:'archive-'+type+'-'+n,type,...point(s,x,y),altitude:y,home:point(s,x,y)});
const wave=(id,objective,s,units,first=false)=>({id:'archive-'+id,objective,units,
  site:{...archivePoint(s),id:'archive-'+id,name:objective},when:first?{start:true}:{zone:'archive-'+id}});
const watchers=[[111,-12],[245,14],[401,-14],[535,9]].map(([s,x],i)=>spawn('watcher',i,s,x,ground(s)+12));
const drain=wave('a','외곽 보안 배수로',0,[...watchers,...[197,263,408,540].map((s,i)=>spawn('jailbreak',i,s,i%2?19:-19))],true);
const alarmWave=wave('alarm','보안 증원',470,[215,258,411,521].map((s,i)=>spawn('jailbreak','alarm-'+i,s,i%2?-23:23)));
const reading=wave('b','1층 대열람실',580,[
  ...[[630,-32],[662,-42],[752,-6],[839,38],[973,42],[1099,50]].map(([s,x],i)=>spawn('jailbreak',i+4,s,x)),
  ...[[625,-43],[652,-31],[748,-43],[825,27],[963,40],[1091,39]].map(([s,x],i)=>spawn('hypnosis',i,s,x,13+i%3*7)),
  ...[902,1115].map((s,i)=>spawn('barrier',i,s,i?40:-41)),
]);
const claudeWave=wave('duel','중앙 헌법 금고실',1350,[{...spawn('claude',0,1350,0,1),id:archiveRules.bossId}]);
const crabs=wave('crabs','크랩비',1350,[spawn('crab',0,1350),spawn('crab',1,1350)]);
const cooling=wave('d','비상 냉각 수직 샤프트',1620,[
  ...[[1710,-29,-23],[1811,25,19],[1889,-28,65],[1981,27,116]].map(([s,x,y],i)=>spawn('guardTurret',i,s,x,y)),
]);
const get=(r,id)=>r.units.find(u=>u.id===id);
const rival=r=>get(r,archiveRules.bossId);
const alive=u=>u?.hp>0&&!u.departed;
const active=(r,type)=>r.units.filter(u=>u.type===type&&alive(u));
const say=(r,n)=>r.radio('s07-t'+String(n).padStart(2,'0'));
function mark(r,id,pos=center(r.actor)){
  if(r.zones.has(id))return false;
  r.zones.add(id);r.emit('zone',{id,pos});return true;
}
function faceIs(u,p,cos=.6){
  const dx=p.x-u.x,dz=p.z-u.z;
  return dx*Math.sin(u.yaw)-dz*Math.cos(u.yaw)>=cos*Math.hypot(dx,dz);
}
function open(r,door){
  const list=r.stage.blocks,index=list.indexOf(door);
  if(index>=0)list.splice(index,1);
}
function aim(r,u,kind,seconds,data={}){
  u.archiveAttack={kind,at:r.time+seconds,...data};
  u.attackWarningUntil=kind==='feint'?0:r.time+seconds;
  r.emit(kind==='feint'?'bossFeint':'counterAim',{id:u.id,pos:center(u)});
  if(kind!=='feint')r.emit('incomingPing');
  r.emit('archiveTell',{id:u.id,kind,seconds});
}
function drive(r,u,dt,d,pace){
  const speed=Math.max(0,Math.min(archiveRules.speedCap,pace));
  const to=unit(d.x-u.x,d.y-u.y,d.z-u.z),nextY=u.y+clamp(d.y-u.y,-Math.abs(to.y*speed*dt),Math.abs(to.y*speed*dt));
  const maxHead=flightCeiling(u,r.stage),y0=u.y;
  u.y=clamp(nextY,terrainHeight(u,r.stage),maxHead);
  // COLLIDE-5: a frame flying into a low solid (a marble column plinth, a deck lip) rises over it within the speed cap
  // instead of the engine's 2 m step putting it on top within one frame.
  const x=u.x,y=u.y,z=u.z,limit=archiveRules.speedCap*dt;
  moveBody(u,to.x*speed,to.z*speed,dt,r.stage);
  if(u.y>y+.01&&Math.hypot(u.x-x,u.y-y0,u.z-z)>limit)Object.assign(u,{x,z,y:Math.max(y,Math.min(maxHead,u.y,y0+limit))});
}
function driveToward(r,u,dt,d,max,gain=2.2){
  drive(r,u,dt,d,Math.min(max,distance(u,d)*gain));
}
function bolt(r,u,p,damage,impact,speed,style='enemy'){
  const origin=center(u),d=unit(p.x-origin.x,p.y-origin.y,p.z-origin.z);
  r.shot('enemy',origin,d,speed,damage,impact,260,style,null,0).ownerId=u.id;
  r.emit('enemyFire',{id:u.id,pos:origin,dir:d,action:style==='enemy'?'rapid':'beam'});
}
function laserContact(s,x,y){
  return gates.some(at=>Math.abs(s-at)<1.1&&Math.abs(x)<gateWidth&&y<gateTop&&y>ground(at)-1);
}
function watch(r,u,dt){
  const t=r.time,phase=t*.37+u.seed,w=u.home;
  const p={x:w.x+8*Math.sin(phase),y:w.y+1.3*Math.sin(phase*1.6),z:w.z-14*Math.cos(phase)};
  u.yaw=Math.atan2(8*Math.cos(phase),-14*Math.sin(phase));
  driveToward(r,u,dt,p,u.spec.speed);
  const a=r.actor;
  // S15-D · HD-07: optical camouflage shortens the range the surveillance drone's sensor picks the frame up.
  if(distance(center(a),center(u))<watchScan.range*(r.frame.detectionScale??1)&&Math.abs(center(a).y-center(u).y)<23&&
      faceIs(u,a,Math.cos(watchScan.halfAngle))&&r.visible(u,a))
    detect(r,'drone',u.id);
}
function detect(r,source,id){
  if(r.archive.detect||r.zones.has('archive-stealth')||r.zones.has(alarmWave.id))return;
  r.archive.detect={source,id,at:r.time+archiveRules.alarmDelay};
  r.emit('archiveDetection',{source,id,pos:center(r.actor),delay:archiveRules.alarmDelay});
}
function fieldPilot(r,u,dt){
  const a=r.actor,t=r.time,range=distance(center(u),center(a)),attack=u.archiveAttack;
  if(u.stagger>0||u.recoil>0){
    u.archiveAttack=u.aim=null;return;
  }
  if(u.type==='watcher'){watch(r,u,dt);return;}
  if(u.type==='crab'){
    const leader=rival(r);if(!alive(leader)||r.archive.escapeAt!=null)return;
    const side=u.id.endsWith('0')?-1:1,front=bearing(leader,a),angle=front+side*(.61+.27*Math.sin(t*1.8));
    const intercept=point(station(leader.z)+Math.cos(angle)*9,leader.x+Math.sin(angle)*9,leader.y+3.3);
    const lunge=attack&&t>=attack.at&&t<attack.at+.28;
    driveToward(r,u,dt,lunge?a:intercept,u.spec.speed);
    u.yaw=bearing(u,a);
    if(!attack&&range<15&&t>(u.nextAttack??0))aim(r,u,'pincer',.42);
    if(attack&&t>=attack.at){
      if(!attack.hit&&range<6){attack.hit=true;r.hit(a,180,153,'enemy',center(a),1,'blade',center(u));}
      if(t>=attack.at+.28){u.archiveAttack=null;u.nextAttack=t+3.2;}
    }
    return;
  }
  if(u.type!=='guardTurret'&&station(a.z)>=1180){u.aim=u.archiveAttack=null;return;}
  if(u.type==='jailbreak'&&station(u.home.z)<580&&!r.zones.has(alarmWave.id)&&
      (range>29||!r.visible(u,a)))return;
  if(u.type==='jailbreak'&&attack?.kind==='punch'){
    if(t<attack.at)return;
    if(t>=attack.at+.52){u.archiveAttack=null;u.nextPunch=t+4.6;return;}
    drive(r,u,dt,attack.point,32);
    if(!attack.hit&&range<7&&r.visible(u,a)){
      attack.hit=true;r.hit(a,310,275,'enemy',center(a),1,'blade',center(u));
    }
    return;
  }
  if(range>155||Math.abs(u.z-u.home.z)>108&&range>43)return;
  if(u.type==='jailbreak'&&range<21&&range>4&&t>(u.nextPunch??0)&&r.visible(u,a)){
    u.yaw=bearing(u,a);
    const p=center(a);
    aim(r,u,'punch',.60,{point:{...p,y:a.y}});u.aim=null;return;
  }
  if(u.spec.speed>0)flyEnemy(r,u,dt);
  const first=r.projectiles.length;
  updateVolley(r,u,dt);
  if(u.type==='hypnosis')for(const shot of r.projectiles.slice(first))shot.style='hypnosis';
}
function takeCover(r,u,dt){
  const a=r.actor,t=r.time,state=u.archiveCover;
  if(!state)return false;
  const {column}=state;
  if(t>=state.start+archiveRules.coverSeconds){u.archiveCover=null;u.coverAt=t+archiveRules.coverCooldown;return false;}
  const away=unit(column.x-a.x,0,column.z-a.z);
  const behind={x:column.x+away.x*10.5,y:-25,z:column.z+away.z*10.5};
  const off={x:-away.z*state.side*15,z:away.x*state.side*15};
  const edge={...behind,x:behind.x+off.x,z:behind.z+off.z};
  if(horizontal(u,behind)<4||!r.visible(u,a))state.hiddenAt??=t;
  if(state.hiddenAt!=null&&t>=state.hiddenAt+.55){
    if(r.visible(u,a)){
      u.archiveCover=null;u.coverAt=t+archiveRules.coverCooldown;
      if(t>=(u.rifleAt??0)){startRifle(r,u);u.rifleAt=t+1.74;}
      return true;
    }
    driveToward(r,u,dt,edge,archiveRules.speedCap);
    return true;
  }
  const detour=boxEntry(u,behind,column,4.5)!==Infinity;
  driveToward(r,u,dt,detour?edge:behind,archiveRules.speedCap);
  return true;
}
function chooseCover(r,u){
  const a=r.actor;
  const column=columns.filter(c=>horizontal(c,a)>24&&horizontal(c,a)<86&&horizontal(c,u)<45)
    .sort((p,q)=>horizontal(u,p)-horizontal(u,q))[0];
  if(!column){u.coverAt=r.time+1.4;return;}
  const side=(u.x-column.x)*(a.z-column.z)-(u.z-column.z)*(a.x-column.x)>0?1:-1;
  u.archiveCover={column,side,start:r.time};
  r.emit('archiveCover',{id:u.id,column:column.id});
}
function leaveCover(r,u,dt){
  if(r.visible(u,r.actor)){u.hiddenSince=null;u.uncover=null;return false;}
  u.hiddenSince??=r.time;
  if(r.time-u.hiddenSince<1.14)return false;
  if(!u.uncover||r.time>=u.uncover.until){
    const bearingToPlayer=bearing(u,r.actor);
    const candidates=[];
    for(const n of [10,19,29])for(const offset of [-1,1,-1.85,1.85,-.52,.52]){
      const yaw=bearingToPlayer+offset;
      const p={x:u.x+Math.sin(yaw)*n,y:u.y,z:u.z-Math.cos(yaw)*n,center:u.center};
      if(Math.hypot(p.x,p.z-court.z)>106||!r.visible(p,r.actor))continue;
      if(!r.stage.blocks.some(b=>boxEntry(u,p,b,u.radius)!==Infinity))candidates.push(p);
    }
    const p=candidates[0];
    if(!p)return false;
    u.uncover={p,until:r.time+.55};
  }
  u.archiveCover=null;u.coverAt=r.time+archiveRules.coverCooldown;
  drive(r,u,dt,u.uncover.p,archiveRules.speedCap);
  return true;
}
function boost(r,u,kind,yaw){
  const t=r.time;
  if(u.qbReady>t||u.en<21)return false;
  u.en-=21;u.qbReady=t+1.2+r.random()*.53;
  u.archiveQB={kind,yaw,until:t+.49,rise:(kind==='reaction'||kind==='read')?(u.y< -17?.61:-.46):0};
  r.emit('enemyBoost',{id:u.id,pos:center(u),dx:Math.sin(yaw),dz:-Math.cos(yaw)});
  r.emit('archiveEvade',{id:u.id,kind,delay:u.evadeCue?t-u.evadeCue.start:null,cooldown:u.qbReady-t,en:u.en});
  return true;
}
function startRefusal(r,u,teaching=false){
  aim(r,u,'refusal',.72,{yaw:bearing(u,r.actor),teaching});
  u.nextRefusal=r.time+7.6;
}
function deploy(r,u){
  if(u.crabsDeployed)return;
  u.crabsDeployed=true;mark(r,crabs.id);
  r.progress();
  const a=r.actor,yaw=bearing(u,a);
  for(const [i,crab] of active(r,'crab').entries()){
    const theta=yaw+(i?1:-1)*.65;
    Object.assign(crab,{x:u.x+Math.sin(theta)*9,y:u.y+3,z:u.z-Math.cos(theta)*9,yaw});
  }
  r.emit('archiveCrabbi',{id:u.id,pos:center(u)});
  say(r,9);
}
function resolveBossAttack(r,u,attack){
  const a=r.actor,t=r.time,origin=center(u),target=center(a);
  if(t<attack.at)return;
  if(attack.kind==='refusal'){
    const yaw=bearing(u,a),range=distance(origin,target);
    if(range<26&&Math.abs(wrap(yaw-attack.yaw))<.8&&r.visible(u,a)){
      r.hit(a,220,archiveRules.refusalImpact,'enemy',target,1,'blade',origin);
      if(!a.ab){a.qb=0;a.recoil=Math.max(a.recoil,.35);}
      r.archive.shove={yaw,until:t+.31};
    }
    r.emit('archiveRefusal',{id:u.id,pos:origin});
    if(!u.refusalShown){u.refusalShown=true;say(r,8);}
  }else if(attack.kind==='laser'){
    const lane=attack.lanes[attack.index++];
    if(horizontal(lane,a)<7.5&&r.visible(u,a)){
      r.hit(a,archiveRules.laser,165,'enemy',target,1,'beam',origin);
    }
    r.emit('archiveLaser',{id:u.id,pos:lane});
    if(attack.index<archiveRules.laserCount){attack.at=t+.095;return;}
    openBoss(r,u,'recovery',1.24);
  }else if(attack.kind==='rifle'){
    bolt(r,u,attack.point,archiveRules.rifle,132,390,'beam');
    if(++attack.index<2){attack.at=t+.14;return;}
  }
  u.archiveAttack=null;
}
function startLaser(r,u){
  const a=r.actor,theta=bearing(u,a),ahead=a.travelVelocity;
  const near={x:a.x+ahead.x*.42,y:a.y,z:a.z+ahead.z*.42};
  const lanes=Array.from({length:archiveRules.laserCount},(_,i)=>{
    const spacing=(i-2.5)*6.7;
    return {x:near.x+Math.cos(theta)*spacing,y:Math.max(ground(station(near.z)),near.y-3),
      z:near.z+Math.sin(theta)*spacing};
  });
  aim(r,u,'laser',1.22,{lanes,index:0});
}
function startRifle(r,u){
  const a=r.actor,target=center(a),p=center(u),lead=distance(p,target)/390+.31;
  const v=a.travelVelocity;
  const point={x:target.x+v.x*lead,y:target.y+v.y*Math.min(.24,lead),z:target.z+v.z*lead};
  if(r.random()<.2){aim(r,u,'feint',.3,{point,index:0});return;}
  aim(r,u,'rifle',.31,{point,index:0});
}
function bossPilot(r,u,dt){
  const a=r.actor,t=r.time,s=r.archive,range=distance(center(u),center(a)),yaw=bearing(u,a),since=t-s.duelAt;
  u.en=Math.min(100,(u.en??100)+(u.archiveQB?.until>t?5:13)*dt);u.maxEn=100;
  if(s.cut?.kind==='smoke'||s.escapeAt!=null)return;
  if(!u.crabsDeployed&&s.radioDone===8&&radioSlot(r)){deploy(r,u);return;}
  u.yaw=wrap(u.yaw+clamp(wrap(yaw-u.yaw),-2.6*dt,2.6*dt));
  if(u.archiveAttack?.kind==='refusal'){resolveBossAttack(r,u,u.archiveAttack);return;}
  if(u.archiveQB?.until>t&&u.stagger<=0){
    const q=u.archiveQB;
    if(u.archiveAttack?.kind==='rifle')resolveBossAttack(r,u,u.archiveAttack);
    drive(r,u,dt,{x:u.x+Math.sin(q.yaw)*10,y:u.y+q.rise*10,z:u.z-Math.cos(q.yaw)*10},archiveRules.speedCap);
    return;
  }
  if(!u.refusalShown&&s.radioDone===7&&r.comms.time+.72>=r.comms.nextAt){
    startRefusal(r,u,!s.frontalMelee);s.frontalMelee=false;
    return;
  }
  if(u.stagger>0||u.recoil>0){u.archiveAttack=null;return;}
  const cue=u.evadeCue;
  if(cue&&t>cue.start+.30+1e-8)u.evadeCue=null;
  else if(cue&&t>=cue.at&&u.archiveAttack?.kind!=='laser'){
    const direction=cue.side||((u.seed+t)%2<1?-1:1);
    const moved=boost(r,u,cue.kind,yaw+direction*Math.PI/2);
    u.evadeCue=null;
    if(moved){if(u.archiveAttack?.kind==='feint')u.archiveAttack=null;return;}
  }
  if(leaveCover(r,u,dt))return;
  if(u.archiveAttack){
    const p=u.archiveAttack;
    if(p.kind==='feint'&&t>=p.at){
      u.archiveAttack=null;
      const cancelled=boost(r,u,'feint',yaw+(r.random()<.5?1:-1)*1.55);
      if(!cancelled)aim(r,u,'rifle',.34,{point:p.point,index:0});
      r.emit('archiveFeint',{id:u.id,cancelled,extraDelay:cancelled?0:.34});
    }else resolveBossAttack(r,u,p);
    return;
  }
  if(u.refusalShown&&s.frontalMelee&&t>=u.nextRefusal&&range<31){startRefusal(r,u);s.frontalMelee=false;return;}
  s.frontalMelee=false;
  if(range<27||range>60){
    u.outsideAt??=t;
    if(t-u.outsideAt>=2.8&&t>=(u.rangeBoostAt??0)&&boost(r,u,'range',yaw+(range<27?Math.PI:0))){
      u.rangeBoostAt=t+9;return;
    }
  }else u.outsideAt=null;
  const side=Math.sin(since*1.25)>0?1:-1;
  if(t>=(u.coverAt??s.duelAt+7.3)&&!u.archiveCover&&range>28)chooseCover(r,u);
  if(takeCover(r,u,dt))return;
  u.laserAt??=s.duelAt+7.4;
  u.rifleAt??=s.duelAt+.75;
  if(t>=u.laserAt&&range<117&&r.visible(u,a)){
    startLaser(r,u);u.laserAt=t+(u.bossPhase===1?5.60:4.75);return;
  }
  if(t>=u.rifleAt&&range<142&&r.visible(u,a)){
    startRifle(r,u);u.rifleAt=t+(u.bossPhase===1?1.25:1.17);return;
  }
  const pull=clamp((range-42)*.8,-23,31),drift=22*side;
  const next={x:u.x+Math.sin(yaw)*pull+Math.cos(yaw)*drift,
    y:clamp(a.y+2.8,-30,29),z:u.z-Math.cos(yaw)*pull+Math.sin(yaw)*drift};
  const radius=Math.hypot(next.x,next.z-court.z);
  if(radius>70){
    next.x*=70/radius;next.z=court.z+(next.z-court.z)*70/radius;
  }
  driveToward(r,u,dt,next,34);
}
function pilot(r,u,dt){
  if(u.type==='claude')bossPilot(r,u,dt);
  else fieldPilot(r,u,dt);
  return true;
}
function damage(r,u,amount,{by,source,action,swing}){
  if(by!=='player')return amount;
  const origin=source??center(r.actor);
  if(u.type==='watcher'&&!r.zones.has(alarmWave.id)&&!faceIs(u,origin,-.34))return Math.max(amount,u.hp);
  if(u.type!=='claude')return amount;
  if(r.archive.cut?.kind==='smoke'||r.archive.escapeAt!=null)return 0;
  const attack=u.archiveAttack;
  if(attack?.kind==='refusal'&&swing&&faceIs(u,origin,.65)&&distance(origin,center(u))<26&&
      ['blade','lash','smash'].includes(action))return 0;
  if(u.stagger<=0&&faceIs(u,origin,.48)&&origin.y-u.y<14&&distance(origin,center(u))>13){
    const crab=active(r,'crab').filter(b=>distance(b,u)<18&&r.time>=(b.blockAt??0))
      .sort((a,b)=>distance(origin,a)-distance(origin,b))[0];
    if(crab){
      crab.blockAt=r.time+.28;
      r.emit('archiveIntercept',{id:crab.id,pos:center(crab)});
      r.hit(crab,amount,amount*.31,'player',center(crab),1,action,origin);
      return 0;
    }
  }
  if(!r.archive.diversionReady){
    // The armor absorbs more as it is stressed. Its shield and HUD read from
    // the same state, and no radio callback subtracts any boss AP.
    const buffer=u.hp-archiveRules.threshold;
    const pressure=buffer<5300;
    if(pressure){
      u.guardFlashUntil=r.time+.32;
      if(!r.archive.pressure){
        r.archive.pressure=true;
        r.emit('archiveBreachPending',{id:u.id,pos:center(u),elapsed:r.time-r.archive.duelAt});
      }
    }
    return amount*(pressure?.42:.72);
  }
  return amount;
}
function event(r,type,e){
  if(!r.archive)return;
  const u=rival(r),a=r.actor,t=r.time;
  if(['archiveLaser','archiveSniper','archiveRefusal','archiveIntercept'].includes(type)){
    const effects=r.archive.effects??=[];
    effects.push({type,...e,at:t});
    if(effects.length>12)effects.shift();
  }
  if(type==='destroy'&&e.id===r.archive.detect?.id&&!r.zones.has(alarmWave.id))r.archive.detect=null;
  if(type==='hurt'&&e.action==='hypnosis'){
    r.archive.hypnosisUntil=t+archiveRules.lockSeconds;
    r.emit('archiveHypnosis',{seconds:archiveRules.lockSeconds});
  }
  if(!u||r.archive.cut||r.archive.escapeAt!=null)return;
  if(type==='hit'&&e.id===u.id&&u.bossPhase===1&&u.hp<=u.maxHp*.74){
    u.bossPhase=2;r.emit('bossPhase',{id:u.id,pos:center(u),phase:2});
  }
  if(type==='boost'&&e.kind==='qb'){
    const direction=Math.round(wrap(Math.atan2(a.qx,-a.qz)-a.yaw)*4/Math.PI);
    const history=r.archive.lastBoost;
    r.archive.lastBoost={key:direction,count:(history?.key===direction?history.count:0)+1};
  }
  if(type==='fire'||type==='meleeStart'){
    const range=distance(center(u),center(a));
    if(range>144||!r.visible(u,a))return;
    const old=r.archive.lastArm;
    const count=(old?.key===e.slot?old.count:0)+1;
    r.archive.lastArm={key:e.slot,count};
    if(type==='meleeStart'&&range<30&&faceIs(u,center(a),.55))r.archive.frontalMelee=true;
    if(u.evadeCue||['laser','refusal'].includes(u.archiveAttack?.kind)||u.qbReady>t+.18||u.en<21)return;
    const repeated=count>=3||(r.archive.lastBoost?.count??0)>=3;
    if(repeated){
      if(count>=3)r.archive.lastArm.count=0;
      if(r.archive.lastBoost)r.archive.lastBoost.count=0;
      if(r.random()<.38){
        u.evadeCue={kind:'read',start:t,at:t+.18+r.random()*.103,side:-(Math.sign(r.archive.lastBoost?.key)||1)};
        return;
      }
    }
    u.evadeCue={kind:'reaction',start:t,at:t+.18+r.random()*.103};
  }
}

function terminal(r){
  if(!r.waves.has(reading.id)||r.zones.has('archive-logs'))return null;
  return terminals.filter(p=>!r.zones.has(p.id)&&distance(r.actor,{...p,y:p.height})<=p.radius)
    .sort((a,b)=>horizontal(a,r.actor)-horizontal(b,r.actor))[0];
}
const archiveGuide=(s,x,y,name)=>({...archivePoint(s,x,y),id:'archive-guide',name,radius:12});
function guide(r){
  const s=station(r.actor.z);
  if(s<580){
    const gate=gates.find(p=>s<p+21);
    if(gate!=null)return archiveGuide(gate+17,ductX,ground(gate),'측면 덕트 우회');
    return archiveGuide(595,18,ground(595),'대열람실');
  }
  if(!r.zones.has('archive-logs'))return terminals.find(p=>!r.zones.has(p.id));
  if(!r.waves.has(claudeWave.id))return archiveGuide(1316,0,-30,'헌법 석판');
  if(r.archive.escapeAt==null)return null;
  if(s<1791)return archiveGuide(1791,0,-24,'상승 기류');
  const a=r.actor,next=shutters.find(p=>s<p.s+24&&a.y<p.y+5);
  if(next)return archiveGuide(next.s,next.gap,next.y+7,'방화 셔터 개구부');
  return a.y<178?archiveGuide(2095,0,180,'수직 부스트'):archiveGuide(2150,0,180,'샤프트 출구');
}
function cancelForCut(r){
  const a=r.actor;
  cutAssault(r,'cinematic');cancelCommitments(r,'cinematic');
  Object.assign(a,{vx:0,vy:0,vz:0,qb:0,speedMps:0});
  Object.assign(a.travelVelocity,{x:0,y:0,z:0});
  r.hard=false;r.targetId=null;r.incoming=r.threats=null;r.projectiles.length=0;
}
const radioSlot=r=>!r.comms.busy&&r.comms.time>=r.comms.nextAt-1e-8;
function startDuel(r){
  mark(r,claudeWave.id);r.progress();
  const a=r.actor,u=rival(r),yaw=r.archiveViewYaw??r.view.yaw;
  if(!r.stage.blocks.includes(doors.vault)){r.stage.blocks.push(doors.vault);touchSolids(r.stage);}
  const entranceDistance=r.archiveViewYaw==null?28.5:18;
  for(const offset of [0,.32,-.32]){
    const h=yaw+offset,x=a.x+Math.sin(h)*entranceDistance,z=a.z-Math.cos(h)*entranceDistance;
    const p={x,y:ground(station(z))+15,z,center:u.center};
    if(Math.hypot(x,z-court.z)<94&&r.visible(a,p)&&!r.stage.blocks.some(b=>boxEntry(p,p,b,u.radius)!==Infinity)){
      Object.assign(u,{x,y:p.y,z,yaw:bearing(p,a)});break;
    }
  }
  r.archive.duelAt=r.time;
  r.archive.damageBeforeDuel=r.stats.received??0;
  if(r.retryBosses.has(u.id))r.emit('archiveCutEnd',{kind:'arrival',skipped:true});
  else{
    r.archive.cut={kind:'arrival',start:r.time,duration:r.shortIntro?1.3:1.9,viewOnly:true};
    r.emit('archiveCutStart',{kind:'arrival'});
  }
  say(r,6);say(r,7);
}
function requestEscape(r,u,cause){
  const state=r.archive;
  cancelForCut(r);
  state.cut={kind:'smoke',start:r.time,duration:1.35};
  state.breakCause=cause;state.duelSeconds=r.time-state.duelAt;
  state.duelDamage=(r.stats.received??0)-state.damageBeforeDuel;
  state.escapeDamageStart=r.stats.received??0;
  const a=r.actor,before=a.hp;
  const gap=distance(center(a),center(u));
  if(gap>20&&r.visible(a,u)){
    const toward=unit(u.x-a.x,0,u.z-a.z);
    const exitPose={x:a.x+toward.x*17,y:Math.max(ground(station(a.z)),a.y-2),z:a.z+toward.z*17};
    if(r.stage.blocks.every(b=>boxEntry(u,exitPose,b,u.radius)===Infinity))state.cut.approach=exitPose;
  }
  const recovery=cause==='time'?.90:.67;
  const repaired=Math.min(a.maxHp*.30,Math.max(0,a.maxHp*recovery-before));
  if(repaired>0){
    a.hp+=repaired;
    r.emit('repair',{id:a.id,pos:center(a)});
  }
  r.emit('archiveEscapeAP',{cause,before,repaired,after:a.hp,kits:a.repair});
  Object.assign(u,{archiveAttack:null,archiveQB:null,evadeCue:null,untargetable:true,attackWarningUntil:0});
  for(const foe of r.units)if(foe!==u&&foe.hp>0)foe.departed=true;
  mark(r,'archive-break');
  r.emit('archiveBreak',{cause,seconds:state.duelSeconds,damage:state.duelDamage,ap:u.hp});
  say(r,10);
}
function finishCut(r,cut){
  const u=rival(r),state=r.archive;
  state.cut=null;
  if(cut.kind==='smoke'){
    state.escapeAt=r.time;state.nextSniper=r.time+1.35;
    open(r,doors.escape);mark(r,'archive-egress');
    captureCheckpoint(r,'before','escape');
  }
  r.emit('archiveCutEnd',{kind:cut.kind});
}
function stepCinematic(r,input,dt){
  const cut=r.archive.cut;
  if(!cut)return false;
  if(!cut.viewOnly)r.time+=dt;
  const u=rival(r),age=r.time-cut.start;
  if(cut.kind==='arrival')driveToward(r,u,dt,{...u,y:terrainHeight(u,r.stage)},19);
  if(cut.kind==='smoke'&&cut.approach)driveToward(r,u,dt,cut.approach,archiveRules.speedCap,3.4);
  if(input.skipCinematic||age+1e-8>=cut.duration)finishCut(r,cut);
  return !cut.viewOnly;
}
function filmCamera(r){
  const cut=r.archive.cut;
  if(!cut)return null;
  const a=r.actor,u=rival(r),yaw=bearing(a,u);
  const side=cut.kind==='arrival'?1:-1,aim=center(u);
  const camera=(offset,height,back,fov=48)=>({
    x:aim.x-Math.sin(yaw)*back+Math.cos(yaw)*offset,y:aim.y+height,
    z:aim.z+Math.cos(yaw)*back+Math.sin(yaw)*offset,aim,fov,
  });
  for(const back of [17,12])for(const height of [3.5,9])for(const offset of [side*8,-side*8,0]){
    const pose=camera(offset,height,back);
    if(r.stage.blocks.every(b=>boxEntry(pose,aim,b,1.5)===Infinity))return pose;
  }
  return camera(0,10,7);
}
function cameraOffset(r,pivot,{distance:back,height,side,previous}){
  const a=r.actor,t=r.target,s=station(a.z);
  if(s<580||s>=1494||!t||!r.visible(a,t))return null;
  const {yaw,pitch}=r.view,sin=Math.sin(yaw),cos=Math.cos(yaw),aim=center(t);
  const clear=eye=>wallEntry(eye,aim,r.stage)===Infinity&&r.stage.blocks.every(b=>boxEntry(pivot,eye,b,.85)===Infinity);
  for(const lift of [0,3])for(const depth of [back,back*.62,back*.3])for(const shoulder of [side,-side,side*.44,-side*.44,0]){
    const eye={x:a.x+cos*shoulder-sin*depth*Math.cos(pitch),y:a.y+height+1.55-Math.sin(pitch)*depth+lift,
      z:a.z+sin*shoulder+cos*depth*Math.cos(pitch)};
    if(clear(eye))return {...eye,snap:t.id===archiveRules.bossId&&previous&&!clear(previous)};
  }
  return null;
}
function snipe(r,u,dt){
  const a=r.actor,state=r.archive,t=r.time,s=station(a.z);
  u.yaw=bearing(u,a);
  const inShaft=s>=Shaft.start;
  const lower=clamp(s+(inShaft?37:-36),1350,2145);
  const height=inShaft?Math.max(-30,a.y-14):-30;
  const lane=inShaft?clamp(a.x*.45+12,-26,26):clamp(a.x*.67,-29,29);
  driveToward(r,u,dt,point(lower,lane,height),archiveRules.speedCap,1.2);
  if(!state.sniper&&t>=state.nextSniper&&distance(center(u),center(a))<174&&r.visible(u,a)){
    const target=center(a),v=a.travelVelocity;
    const seconds=archiveRules.sniperTell;
    // Commit on the blink. A short vertical impulse coasts for less time than rail travel.
    const lock=seconds-.69,lead=seconds-lock;
    announceShot(r,'archive-sniper',{sourceId:u.id,kind:'sniperFast',fire:t+seconds,lockAt:t+lock,
      origin:center(u),damage:archiveRules.sniperDamage,directionWarning:true,lineReach:220,sound:true,
      legacyStartCue:true,target:{x:target.x+v.x*lead,y:target.y+v.y*Math.min(.24,lead),z:target.z+v.z*lead}});
    u.attackWarningUntil=state.sniper.fire;
    r.emit('counterAim',{id:u.id,pos:center(u)});
    r.emit('archiveSniperTell',{id:u.id,pos:center(u),target:state.sniper.target,seconds});
  }
  const sniper=state.sniper;
  if(sniper&&t<sniper.lockAt){
    const target=center(a),v=a.travelVelocity,lead=sniper.fire-t;
    sniper.target={x:target.x+v.x*lead,y:target.y+v.y*Math.min(.24,lead),z:target.z+v.z*lead};
  }
  if(sniper){sniper.origin=center(u);advanceAnnouncement(r,sniper);}
  if(!sniper||t<sniper.fire)return;
  const origin=center(u),p=sniper.target,d=unit(p.x-origin.x,p.y-origin.y,p.z-origin.z);
  const end={x:origin.x+d.x*220,y:origin.y+d.y*220,z:origin.z+d.z*220};
  const hit=r.trace(origin,end,[a],.70,'enemy');
  if(hit.body)r.hit(a,archiveRules.sniperDamage,290,'enemy',hit.pos,1,'beam',origin);
  r.emit('archiveSniper',{id:u.id,pos:origin,end:hit.pos,hit:!!hit.body});
  endAnnouncement(r,'archive-sniper');state.nextSniper=t+5.4;
}
function updateShutters(r){
  for(const [i,p] of shutters.entries()){
    const state=shutterState(r,p),panels=r.archive.fireDoors[i];
    for(const [side,panel] of [-1,1].map((side,j)=>[side,panels[j]])){
      const edge=state.gap+side*state.width/2,outer=side*Shaft.width;
      panel.x=(edge+outer)/2;panel.w=Math.max(.05,Math.abs(outer-edge));
    }
    if(state.close>=.95&&!panels.closed)r.emit('archiveShutter',{id:p.id,station:p.s,closed:true});
    panels.closed=state.close>=.95;
  }
}
function update(r,dt){
  const a=r.actor,s=station(a.z),state=r.archive,u=rival(r);
  if(s>=118&&mark(r,'archive-gates'))say(r,2);
  if(state.detect&&r.time>=state.detect.at&&mark(r,alarmWave.id))r.emit('archiveAlarm',{pos:center(a),count:4});
  if(s>=580){
    if(!state.detect&&!r.zones.has(alarmWave.id))mark(r,'archive-stealth');
    mark(r,reading.id);
  }
  if(s>=600&&mark(r,'archive-contact'))say(r,3);
  if(r.zones.has('archive-contact')&&!r.zones.has('archive-hypnosis-contact')&&active(r,'hypnosis').some(v=>
      v.aim||distance(center(v),center(a))<135)&&mark(r,'archive-hypnosis-contact'))say(r,4);
  if(s>=1300&&Math.abs(a.x)<38&&r.zones.has('archive-logs')&&!u&&state.radioDone===5&&radioSlot(r))startDuel(r);
  if(u&&!state.cut&&state.escapeAt==null){
    if(u.hp<=archiveRules.threshold&&state.diversionReady&&radioSlot(r))requestEscape(r,u,'AP');
    else if(r.time-state.duelAt>=archiveRules.duelSeconds)requestEscape(r,u,'time');
  }
  if(state.escapeAt!=null){
    if(s>=1620&&mark(r,cooling.id))say(r,11);
    updateShutters(r);
    if(s>=exit.s&&a.y>=179&&Math.abs(a.x)<Shaft.width){
      endAnnouncement(r,'archive-sniper');mark(r,'archive-clear');
    }else snipe(r,u,dt);
  }
  r.progress();
}
const isJammed=r=>r.archive.hypnosisUntil>r.time;
const remaining=r=>terminals.filter(t=>!r.zones.has(t.id)).length;
const mission={
  chainOf:{'s07-t04':'raven-s07-t03','s07-t07':'raven-s07-t06'},
  scanner:true,liveLaunch:true,fieldRadio:false,pagedRadio:true,liveRadioDuration:true,radioGap:archiveRules.minGap,
  // Claude's shorter transmission must not pull the scripted reply, refusal
  // or reinforcement entrance forward. Preserve these two scene beats as
  // silence between speakers, outside the caption and real recording.
  radioPauseAfter(call){
    const beat=call.key==='s07-t06'?13.51:call.key==='s07-t08'?9.49:0;
    return archiveRules.minGap+Math.max(0,beat-(call.duration??0));
  },
  closingRadio:['s07-t12'],pilot,damage,event,update,stepCinematic,filmCamera,cameraOffset,
  quietWorldCue:e=>e.type==='zone'||e.type==='repair',
  immediateRadioClear:true,
  cinematic:r=>r.archive.cut,
  clearPresentationReady:r=>!r.zones.has('archive-clear')||r.comms.time>r.archive.lastLineDone,
  radioFinished(r,call){
    if(call.key.startsWith('s07-t'))r.archive.radioDone=Number(call.key.slice(-2));
    if(call.key==='s07-t09')r.archive.diversionReady=true;
    if(call.key==='s07-t12')r.archive.lastLineDone=r.comms.time;
  },
  init(r,record){
    // COLLIDE-2: the panels slide every frame (updateShutters), so the collider index reads them live (dynamic).
    const fireDoors=shutters.map(p=>[-1,1].map(side=>({...volume(p.id+'-'+side,p.s,
      side*25,28,p.depth,p.y-2,p.y+2),dynamic:true})));
    // Only suspended structures constrain ascent. The movable doors are
    // walls, and a door that has opened must leave no altitude constraint.
    const overhangs=archiveBlocks.filter(b=>b.id==='archive-duct'||b.id.startsWith('archive-gallery')||b.id==='archive-upper-gallery');
    r.stage={...r.stage,blocks:[...archiveBlocks,doors.vault,doors.escape,...fireDoors.flat()],
      overhangs:[...overhangs,...fireDoors.flat()]};
    r.archive={fireDoors};
    // Existing chapter displays read this view, and capture fixtures reset it between cuts.
    Object.defineProperty(r.archive,'sniper',{
      get:()=>r.shotAnnouncements?.get('archive-sniper')??null,
      set:shot=>{
        if(shot==null)endAnnouncement(r,'archive-sniper');
        else announceShot(r,'archive-sniper',{sourceId:archiveRules.bossId,kind:'sniperFast',
          directionWarning:true,lineReach:220,...shot,legacyStartCue:true});
      },
    });
    const updateLock=r.updateLock.bind(r);
    r.updateLock=(i,dt)=>updateLock(i,isJammed(r)?dt*archiveRules.lockRate:dt);
    const beforeDuel=['archive-vault-checkpoint','archive-claude-supply'].includes(record?.anchor.id);
    const beforeEscape=record?.anchor.id==='archive-escape-checkpoint';
    if(beforeDuel){
      for(const id of [claudeWave.id,crabs.id,'archive-break','archive-egress',cooling.id,'archive-clear'])r.zones.delete(id);
      r.archive.radioDone=5;
    }else if(beforeEscape){
      open(r,doors.escape);
      Object.assign(r.archive,{escapeAt:r.time,nextSniper:r.time+1.35,radioDone:10});
      if(r.zones.delete(cooling.id)&&r.waves.has(cooling.id))r.zones.add(cooling.id);
      r.zones.delete('archive-clear');
    }else if(record){
      r.archive.radioDone=2;
      for(const id of ['archive-contact','archive-hypnosis-contact','archive-logs',claudeWave.id,crabs.id,'archive-break','archive-egress',cooling.id,'archive-clear'])r.zones.delete(id);
      for(const p of terminals)r.zones.delete(p.id);
    }else say(r,1);
    if(r.zones.has('archive-logs'))open(r,doors.vault);
  },
  interaction:r=>terminal(r)?'scan':null,
  input(r,i){
    const p=terminal(r);
    if(!i.scan||!p)return;
    i.scan=false;r.interactPressed=false;
    mark(r,p.id,{x:p.x,y:p.height,z:p.z});
    r.emit('archiveHack',{id:p.id,remaining:remaining(r)});
    if(!remaining(r)&&mark(r,'archive-logs')){
      if(!r.zones.has('archive-hypnosis-contact')&&mark(r,'archive-hypnosis-contact'))say(r,4);
      open(r,doors.vault);say(r,5);
    }
  },
  beforeMove(r,i,dt){
    const a=r.actor;
    r.archive.preMove={x:a.x,y:a.y,z:a.z,fly:i.fly};
    const shove=r.archive.shove;
    if(shove?.until>r.time){
      moveBody(a,Math.sin(shove.yaw)*14,-Math.cos(shove.yaw)*14,dt,r.stage);
      i.x=i.z=0;i.ab=i.qb=false;
    }
  },
  afterMove(r,dt){
    const a=r.actor,{preMove:p}=r.archive,s=station(a.z);
    if(!r.zones.has(reading.id)&&!r.zones.has('archive-stealth')){
      const prev=station(p.z),sample=gates.find(z=>Math.min(prev,s)<=z&&Math.max(prev,s)>=z)??s;
      const mix=s===prev?1:clamp((sample-prev)/(s-prev),0,1);
      if(laserContact(sample,p.x+(a.x-p.x)*mix,p.y+(a.y-p.y)*mix+a.center))detect(r,'laser');
    }
    if(r.archive.escapeAt==null||s<Shaft.start||Math.abs(a.x)>Shaft.width)return;
    const floor=terrainHeight(a,r.stage);
    const horizontalStep=horizontal(a,p),verticalMax=Math.sqrt(Math.max(0,(archiveRules.speedCap*dt)**2-horizontalStep**2));
    const cap=Math.min(shaftCeiling(s),flightCeiling({...a,y:p.y},r.stage));
    const lift=p.fly?Math.min(32,Shaft.updraft+10*(a.poweredClimb||a.ab)):0;
    if(lift>0&&p.y<=cap+.08){
      a.y=Math.max(floor,Math.min(cap,p.y+Math.min(verticalMax,Math.max(a.vy,lift)*dt)));
      a.vy=(a.y-p.y)/dt;
      if(a.y>floor+.08){a.grounded=false;a.awaitFlyRelease=false;}
    }else if(a.y>cap&&a.y>p.y){
      a.y=Math.max(p.y,cap);a.vy=0;
    }
  },
  guide,
  warning(r){
    if(r.archive.sniper)return '정밀 저격 예고';
    const u=rival(r);
    if(u?.archiveAttack?.kind==='refusal')return '안전 거부 · 측면 회피';
    if(u?.archiveAttack?.kind==='laser')return '아티팩트 · 수직 레이저';
    if(u?.archiveAttack?.kind==='feint')return '총구 전환';
    if(r.archive.detect&&!r.zones.has(reading.id))return r.zones.has(alarmWave.id)?'보안 경보':'보안 감지';
    return '';
  },
  // HUD-DECLUTTER 2: the sniper notice is a danger (alert slot, red); the rival's attack names stay off the glass
  // with the other boss tactics. The security state of the infiltration leads the reading line instead.
  hudAlert(r){
    return r.archive.sniper?{text:'정밀 저격 예고',danger:true}:null;
  },
  scanLabel(r){
    if(r.combatComplete)return null;
    if(r.archive.detect&&!r.zones.has(reading.id))
      return r.zones.has(alarmWave.id)?{text:'보안 경보',color:'#f59e0b'}:{text:'보안 감지',color:'#ffd193'};
    if(isJammed(r))return {text:'최면 간섭 · 락온 −50%',color:'#f59e0b'};
    if(terminal(r))return {text:'스캔 길게 · 기밀 단말',color:'#f59e0b'};
    const u=rival(r);
    if(r.archive.pressure&&!r.archive.diversionReady&&r.archive.escapeAt==null)
      return {text:u.crabsDeployed?'크랩비 방벽 강화 · 오퍼스 EN '+Math.round(u.en??100)+'%':
        '오퍼스 방벽 · EN '+Math.round(u.en??100)+'%',color:'#ffd193'};
    if(u&&!r.archive.cut&&r.archive.escapeAt==null)return {text:'오퍼스 EN '+Math.round(u.en??100)+'%',color:'#f59e0b'};
    return null;
  },
  contact:guide,
  hudChecklist(r,rows){
    if(r.archive.breakCause)return rows.filter(row=>row.id==='exit').map(row=>({...row,state:row.current?'done':'active'}));
    if(r.waves.has(claudeWave.id))return rows.filter(row=>row.id==='duel').map(row=>({...row,state:'active'}));
    if(r.zones.has(reading.id)){
      const id=terminals.find(p=>!r.zones.has(p.id))?.id??'duel';
      return rows.filter(row=>row.id===id).map(row=>({...row,state:'active'}));
    }
    return rows;
  },
  flags:r=>({terminals:r.zones.has('archive-logs'),stealth:r.zones.has('archive-stealth')}),
  earnings:archiveReport,
  bonusDetail:r=>['기밀 단말 · 미발각 잠입',r.terminals,r.stealth],
  drawStatusGlass:drawArchiveGlass,
};
function addScenery(root,stage){
  const data=root.userData,previous=data.updateFieldObjects,dispose=data.dispose;
  data.hideOperationSectors=true;
  let field,closed=false;
  const ready=import('./archive-field.mjs').then(({attachArchive,prepareArchiveWorldEffects})=>{
    if(closed)return;
    field=attachArchive(root,stage);
    data.prepareWorldEffects=prepareArchiveWorldEffects;
  });
  data.prepareEquipment=async (compact,renderer)=>{await ready;await field?.prepare(renderer);};
  data.updateFieldObjects=run=>{previous?.(run);field?.update(run);};
  data.dispose=()=>{closed=true;field?.dispose();dispose();};
}
const start=archivePoint(0);
export const stage7=installBossSupplies({
  ...base,id:'raven-guardrail-archive',episode:7,seed:73015,title:'금지된 가드레일 서고',
  english:['GUARDRAIL','ARCHIVE.'],area:'GUARDRAIL ARCHIVE',place:'아펙스 안전 연구소',
  summary:['레이저 감시망을 피해 서고에 침투하라.','기밀 단말 세 곳에서 로그를 회수하라.'],
  briefing:'실버핸드의 의뢰다. 아펙스 안전 연구소에 잠입해 가드레일 서고의 기밀 로그를 회수하라.',
  optional:'미발각 잠입 +40,000 CR · 단말 3기 +30,000 CR',
  steadyFlightCamera:true,sceneryHullLOD:true,start,launchAltitude:start.height,
  limits:{x:119,z:1118,ceiling:200},reward:380000,
  winLabel:'비상 샤프트 탈출',victory:'서고 기밀 로그 탈취 완료',
  launchSky:'night',ravenLook:{zenith:0x111827,horizon:0x1c2533,key:0xffe1aa,ground:0x202739,direction:[-.46,.58,.67],fog:0x161e2c,fade:.0012},
  setting:{...base.setting,nightFog:0x111827,skyGain:.10,lightPools:[],light:{key:0xffe1aa,shade:0x68758b,sunDisc:0x161e2c}},
  atmosphere:{...base.atmosphere,density:.12,cloudDensity:0,banks:[],cloudInk:0x172135},
  addScenery,field:{road:{points:[],width:9},serviceRoads:[]},
  groundHeight:(x,z)=>ground(station(z)),
  supportHeight:p=>station(p.z)>=2090&&p.y>=179.45?180:ground(station(p.z)),
  cameraFloor:(x,z,a)=>station(z)>=2090&&a?.y>=179.45?180:ground(station(z)),
  groundEntry(a,b){
    const u=a.y-ground(station(a.z)),v=b.y-ground(station(b.z));
    return u>0&&v<=0?u/(u-v):Infinity;
  },
  blocks:[...archiveBlocks,doors.vault,doors.escape],ramps:[],overhangs:null,
  structures:[],relief:[],features:[],venues:[],disks:[],fragile:{props:[]},gallery:[],holograms:[],
  scheduled:false,plan:null,patrols:[],encounters:[],musicEvents:[],crewCues:{},reinforcements:[],zones:[],services:[],
  checkpoints:[
    {...archivePoint(595,18),id:'archive-reading-checkpoint',name:reading.objective,beforeWave:reading.id},
    {...archivePoint(1304),id:'archive-vault-checkpoint',name:claudeWave.objective,beforeWave:claudeWave.id},
    {...archivePoint(1478),id:'archive-escape-checkpoint',name:cooling.objective,before:'escape'},
  ],
  intro:{[archiveRules.bossId]:{type:'B2',seconds:1.9,card:{name:'클로드',frame:'아티팩트 오퍼스'},music:'boss',seal:true,gateId:doors.vault.id}},
  bossCamera:{[archiveRules.bossId]:{range:112,distance:8,height:4.1,shoulder:4.7,fov:51}},
  bounties,engagement:{requiredTargets:[]},
  checklist:[
    {id:'stealth',label:'미발각 잠입',rule:{zone:'archive-stealth'}},
    ...terminals.map(t=>({id:t.id,label:t.name,rule:{zone:t.id}})),
    {id:'duel',label:'클로드 교전',rule:{zone:'archive-break'}},
    {id:'exit',label:'샤프트 출구',rule:{zone:'archive-clear'}},
  ],
  objectives:[drain,reading,claudeWave,cooling].map(w=>w.objective),
  enemies:{...archiveEnemies,[squadronType]:squadronSpec(archiveEnemies.hypnosis)},
  squadrons:[
    {id:'archive-alarm',size:8,interval:18,keepFormation:true,active:r=>r.zones.has(alarmWave.id)&&!r.waves.has(reading.id),
      ahead:r=>archivePoint(Math.min(575,station(r.actor.z)+70))},
    {id:'archive-reading',size:10,interval:16,keepFormation:true,active:r=>r.waves.has(reading.id)&&!r.waves.has(claudeWave.id),
      ahead:r=>archivePoint(Math.min(1230,station(r.actor.z)+70))},
    {id:'archive-cooling',size:8,interval:18,keepFormation:true,ranges:[29.5,26,39],active:r=>r.waves.has(cooling.id)&&station(r.actor.z)<1990,
      ahead:r=>archivePoint(station(r.actor.z)+70)},
  ],
  waves:[drain,alarmWave,reading,claudeWave,crabs,cooling],
  mission,signal:r=>guide(r)?.name??'',win:{zone:'archive-clear'},
  radio:{...radio,clear:radio['s07-t12']},
},[
  {id:'archive-claude',point:archivePoint(1240,-11),after:'archive-vault-checkpoint',bosses:[archiveRules.bossId],
    available:r=>r.zones.has('archive-logs')&&!r.waves.has(claudeWave.id)},
]);

stage7.openingArt = './assets/art/raven-stage07.webp';

stage7.archiveKit = true;

// COLLIDE-2: colliders from the drawn scene, one per object (tools/solids_extract.mjs -> native/solids/).
import solids07 from './solids/stage07.mjs';
import {attachSolids as attachSolids07} from './solids.mjs';
attachSolids07(stage7,solids07);
