// Hidden Arena (숨겨진 아레나 · H-01 ~ H-07):
// Unlocked after clearing all standard Arena challengers.
// Features Neon/Carbon Gemini, Fable/Mythos Claude, 6.2 Astra GPT, JEPA, and
// the AGI-threshold apex hidden boss 6.3 Astra GPT (~1.8x perceived power over Mythos & Neon).
import {stageList} from '../content/stages.mjs';
import {bearing,center,clamp,distance,horizontal,unit,wallEntry,wrap} from '../engine/space.mjs';
import {pilotSpec,trackPilot} from './rival-flight.mjs';
import {aceStep,openBoss,readBossPhase} from './boss-combat.mjs';
import {arenaStage,containArena} from './arena-venue.mjs';

const source=stageList.find(stage=>stage.setting?.style==='tidal')??stageList[0];
const energyActions=new Set(['beam','laser','pulse','plasma','wave','blade','lash']);
const energyKinds=new Set(['laser','pulseLaser','plasma','blade','lash','wave','orbit']);

export const hiddenPalettes={
  'H-01':{accent:0x5ceeff,secondary:0xffea75,sky:0x0a1c2e,horizon:0x1e5c78,deck:0x152735},
  'H-02':{accent:0xffa142,secondary:0x78e6ff,sky:0x14121b,horizon:0x4b332d,deck:0x1d1d26},
  'H-03':{accent:0xf4d39c,secondary:0xf29eb7,sky:0x1d1722,horizon:0x594552,deck:0x27222b},
  'H-04':{accent:0xff6b7a,secondary:0xffcf70,sky:0x1d0f18,horizon:0x5e2538,deck:0x261a22},
  'H-05':{accent:0x78c8ff,secondary:0xb5f5ff,sky:0x0d1629,horizon:0x2c4c78,deck:0x182436},
  'H-06':{accent:0x62ffda,secondary:0xa694ff,sky:0x0b1821,horizon:0x24565e,deck:0x14262e},
  'H-07':{accent:0xa6fff8,secondary:0xffe48c,sky:0x10182d,horizon:0x3e6288,deck:0x1b273a},
};

export const hiddenLayouts={
  'H-01':[[-44,-22,12],[44,-22,12],[-72,32,7],[72,32,7]],
  'H-02':[[-36,-28,15],[36,-28,15],[-74,28,8],[74,28,8]],
  'H-03':[[-34,-34,16],[34,-34,16],[-70,30,9],[70,30,9]],
  'H-04':[[-38,-26,16],[38,-26,16],[-68,34,10],[68,34,10]],
  'H-05':[[-42,-20,13],[42,-20,13],[-74,30,8],[74,30,8]],
  'H-06':[[-48,-18,9],[48,-18,9],[-68,38,6],[68,38,6]],
  'H-07':[[-40,-24,14],[40,-24,14],[-72,32,8],[72,32,8]],
};

const PROFILES={
  'neon-gemini':{
    style:'neon',speed:31,orbit:{x:0,z:-12,width:84,depth:74,orbit:1.06,height:13.5,amplitude:6.5,rate:1.02,intro:1.1},
    dive:{x:0,z:-12,width:84,depth:74,orbit:1.30,height:8.5,amplitude:6.0,rate:1.45,intro:1.1},
    leadScale:.50,evadeCd:[1.38,1.04],flankCd:[4.8,3.6],castGap:[1.75,1.35],suppressGap:[1.65,1.25],
    shieldAt:[.55],shieldHp:[4800],shieldName:'구글 네온 · 스텔라 장벽',
    missile:{count:[12,14],turnDeg:[64,76],maxAngle:[64,76],fov:88,range:[118,132],dmg:[390,440],speed:[78,84]},
    lance:{dmg:[2150,2400],windup:.78,freeze:.30,chain:2},
    prox:{count:[3,5],dmg:[1020,1150],blast:7.8},
    sweep:{dmg:2050,dash:48},
    p1:['missile','lance','proximity','missile','sweep'],
    p2:['lance2','missile','sweep','proximity','lance2','surge'],
    names:{missile:'네온 미사일 일제 전개',lance:'네온 이중 관통광',lance2:'네온 이중 관통광 · 연사',proximity:'네온 근접 산개탄',sweep:'네온 저공 강습',surge:'스텔라 펄스 파동'}
  },
  'carbon-gemini':{
    style:'carbon',prediction:.66,recovery:.49,speed:36,orbit:{x:0,z:-14,width:88,depth:76,orbit:1.12,height:15.0,amplitude:7.0,rate:1.08,intro:1.0},
    dive:{x:0,z:-14,width:88,depth:76,orbit:1.38,height:9.5,amplitude:6.8,rate:1.52,intro:1.0},
    leadScale:.66,evadeCd:[1.04,.82],flankCd:[4.4,3.4],castGap:[1.32,.99],suppressGap:[1.18,.93],
    shieldAt:[.55],shieldHp:[5400],shieldName:'카본 궤도 위상 장벽',
    missile:{count:[12,16],turnDeg:[66,78],maxAngle:[66,78],fov:88,range:[120,136],dmg:[410,460],speed:[80,86]},
    lance:{dmg:[2250,2500],windup:.76,freeze:.29,chain:2},
    prox:{count:[5,5],dmg:[1080,1220],blast:8.0},
    sweep:{dmg:2200,dash:50},
    p1:['lance','proximity','missile','sweep','lance'],
    p2:['lance2','proximity','missile','sweep','surge','lance2'],
    names:{missile:'카본 궤도 미사일 파상',lance:'카본 궤도 관통광',lance2:'카본 궤도 연사광',proximity:'카본 클러스터 산개탄',sweep:'카본 강습 소사',surge:'카본 펄스 충격파'}
  },
  'fable-claude':{
    style:'fable',speed:30,orbit:{x:0,z:-16,width:82,depth:72,orbit:.96,height:12.0,amplitude:5.5,rate:.94,intro:1.1},
    dive:{x:0,z:-16,width:82,depth:72,orbit:1.22,height:9.0,amplitude:5.5,rate:1.30,intro:1.1},
    leadScale:.58,evadeCd:[1.31,1],flankCd:[5.0,3.8],castGap:[1.72,1.35],suppressGap:[1.60,1.25],
    shieldAt:[.60],shieldHp:[4600],shieldName:'페이블 세이프티 가드레일',
    missile:{count:[10,12],turnDeg:[60,70],maxAngle:[62,72],fov:86,range:[118,130],dmg:[380,430],speed:[78,84]},
    lance:{dmg:[2350,2600],windup:.78,freeze:.30,chain:2},
    prox:{count:[3,5],dmg:[1050,1180],blast:7.8},
    sweep:{dmg:2150,dash:46},
    p1:['lance','missile','lance','proximity','sweep'],
    p2:['lance2','proximity','lance2','missile','surge','sweep'],
    names:{missile:'페이블 정밀 유도탄',lance:'페이블 정밀 저격광',lance2:'페이블 이중 심사광',proximity:'가드레일 저지 산개탄',sweep:'페이블 카운터 쇄도',surge:'가드레일 펄스 파동'}
  },
  'mythos-claude':{
    style:'mythos',prediction:.82,recovery:.49,speed:37,orbit:{x:0,z:-16,width:86,depth:76,orbit:1.05,height:13.5,amplitude:6.5,rate:1.05,intro:1.0},
    dive:{x:0,z:-16,width:86,depth:76,orbit:1.34,height:9.5,amplitude:6.5,rate:1.45,intro:1.0},
    leadScale:.68,evadeCd:[.99,.77],flankCd:[4.3,3.3],castGap:[1.26,.96],suppressGap:[1.17,.91],
    shieldAt:[.65,.32],shieldHp:[5800,3800],shieldName:'미토스 절대 가드레일',
    missile:{count:[12,16],turnDeg:[64,76],maxAngle:[66,76],fov:88,range:[124,138],dmg:[410,470],speed:[82,88]},
    lance:{dmg:[2450,2750],windup:.74,freeze:.28,chain:2},
    prox:{count:[5,5],dmg:[1120,1260],blast:8.0},
    sweep:{dmg:2300,dash:50},
    p1:['lance','missile','proximity','lance2','sweep'],
    p2:['lance2','missile','surge','lance2','proximity','sweep'],
    names:{missile:'미토스 다연장 규율탄',lance:'미토스 심판 관통광',lance2:'미토스 이중 심판광',proximity:'미토스 차단 산개탄',sweep:'미토스 절대 반격 쇄도',surge:'미토스 가드레일 해방'}
  },
  'astra62-gpt':{
    // H-05 is the archive number. This is the former flagship, before 6.3.
    recovery:.91,speed:26,orbit:{x:0,z:-12,width:78,depth:62,orbit:.88,height:12,amplitude:5.2,rate:.88,intro:1.36},
    dive:{x:0,z:-12,width:78,depth:62,orbit:1.07,height:8,amplitude:5.8,rate:1.19,intro:1.36},
    leadScale:.34,evadeCd:[2.62,2.13],flankCd:[6.2,5.2],castGap:[2.24,1.89],suppressGap:[2.28,1.85],
    shieldAt:[.55],shieldHp:[2900],shieldName:'아스트라 6.2 위상 장벽',
    missile:{count:[8,10],turnDeg:[50,62],maxAngle:[52,64],fov:80,range:[104,118],dmg:[325,370],speed:[69,76]},
    lance:{dmg:[1740,1890],windup:1.04,freeze:.39,chain:2},
    prox:{count:[3,3],dmg:[820,970],blast:6.4},
    sweep:{dmg:1660,dash:39},
    p1:['missile','lance','proximity','sweep','lance'],
    p2:['lance','missile','proximity','sweep','lance2'],
    names:{missile:'아스트라 6.2 궤도 화망',lance:'아스트라 예측 관통광',lance2:'아스트라 2연장 예측광',proximity:'아스트라 벡터 산개탄',sweep:'아스트라 고속 돌파',surge:'아스트라 위상 충격파'}
  },
  'jepa':{
    style:'jepa',prediction:.93,recovery:.56,speed:34.0,orbit:{x:0,z:-10,width:96,depth:82,orbit:1.25,height:16.0,amplitude:8.0,rate:1.28,intro:.9},
    dive:{x:0,z:-10,width:96,depth:82,orbit:1.56,height:11.0,amplitude:8.0,rate:1.70,intro:.9},
    leadScale:.74,evadeCd:[1.08,.85],flankCd:[3.5,2.7],castGap:[1.38,1.08],suppressGap:[1.22,.94],
    shieldAt:[.58,.25],shieldHp:[6400,4400],shieldName:'JEPA 물리 예측 역장',
    missile:{count:[12,16],turnDeg:[70,82],maxAngle:[70,80],fov:90,range:[130,146],dmg:[440,510],speed:[86,92]},
    lance:{dmg:[2600,2900],windup:.72,freeze:.26,chain:2},
    prox:{count:[5,7],dmg:[1200,1360],blast:8.4},
    sweep:{dmg:2450,dash:55},
    p1:['proximity','lance','surge','missile','sweep'],
    p2:['lance2','proximity','surge','missile','sweep','lance2'],
    names:{missile:'JEPA 잠재 벡터 미사일',lance:'JEPA 물리 선행 빔',lance2:'JEPA 2연 선행 빔',proximity:'JEPA 궤적 봉쇄 포위탄',sweep:'JEPA 초고속 위상 쇄도',surge:'JEPA 월드 모델 충격파'}
  },
  // 6.3 Astra GPT: AGI-threshold hidden boss (~1.8x perceived combat tier above Neon Gemini & Mythos Claude)
  // Fast agile tracking, 3-shot chained Astra lances, layered barriers, wide dense orbital curtains,
  // yet still keeps clear telegraphed windups & honest recovery windows so master pilots can prevail.
  'astra63-gpt':{
    style:'astra',prediction:.22,recovery:.49,speed:41,orbit:{x:0,z:-10,width:98,depth:84,orbit:1.34,height:15.5,amplitude:8.0,rate:1.36,intro:.75},
    dive:{x:0,z:-10,width:98,depth:84,orbit:1.68,height:10.5,amplitude:8.2,rate:1.82,intro:.75},
    leadScale:.72,evadeCd:[.85,.64],flankCd:[3.2,2.4],castGap:[1.12,.86],suppressGap:[.87,.65],
    shieldAt:[.65,.30],shieldHp:[7800,5200],shieldName:'아스트라 6.3 AGI 특이점 장벽',
    missile:{count:[16,20],turnDeg:[74,86],maxAngle:[74,84],fov:92,range:[138,154],dmg:[480,560],speed:[88,96]},
    lance:{dmg:[2750,3150],windup:.68,freeze:.26,chain:3},
    prox:{count:[5,7],dmg:[1280,1450],blast:8.6},
    sweep:{dmg:2700,dash:58},
    p1:['missile','lance2','proximity','sweep','surge','lance2'],
    p2:['lance3','missile','sweep','proximity','surge','lance3','missile'],
    names:{missile:'아스트라 6.3 전방위 궤도 화망',lance:'아스트라 6.3 특이점 광선',lance2:'아스트라 6.3 이중 특이점광',lance3:'아스트라 6.3 삼중 AGI 관통광',proximity:'아스트라 6.3 다차원 봉쇄탄',sweep:'아스트라 6.3 초고속 강습',surge:'아스트라 6.3 특이점 펄스'}
  }
};

function aimLead(r,u,speed,fraction,coast=0){
  const a=r.actor,p=center(a),v=a.travelVelocity??{x:0,y:0,z:0};
  const flight=speed>0?Math.min(.9,distance(center(u),p)/speed):0;
  const lead=flight*fraction+coast;
  return {x:p.x+v.x*lead,y:p.y+v.y*lead,z:p.z+v.z*lead};
}

function startPattern(r,u,prof,key,override={}){
  const p2=u.bossCombatPhase>=2;
  const isLance=key==='lance'||key==='lance2'||key==='lance3';
  const kind=key==='missile'?'barrage':isLance?'laser':key==='proximity'?'proximity':key==='surge'?'ring':'sweep';
  const windup=override.windup??(isLance?prof.lance.windup:key==='surge'?.88:key==='sweep'?.80:.76);
  const freeze=override.freeze??(isLance?prof.lance.freeze:key==='surge'?.36:.28);
  const recovery=(prof.recovery??.70)*(key==='sweep'?1.65:isLance?1.32:key==='surge'?1.15:1.18);
  const dmg=isLance?prof.lance.dmg[p2?1:0]:key==='sweep'?prof.sweep.dmg:key==='proximity'?prof.prox.dmg[p2?1:0]:key==='surge'?1850:prof.missile.dmg[p2?1:0]*4;
  const speed=key==='proximity'?78:key==='missile'?prof.missile.speed[p2?1:0]:0;
  // Predict coasting only to the firing instant. Once the tell freezes,
  // a turn, brake or boost can still escape the displayed line.
  const coast=isLance||key==='sweep'?freeze*(prof.prediction??0):0;
  const point=aimLead(r,u,speed,prof.leadScale,coast);
  const at=r.time+windup,tracksUntil=at-freeze;
  const name=prof.names[key]??prof.names.lance;
  const attack={key,coast,weapon:{name,kind},point,yaw:bearing(u,r.actor),at,tracksUntil,
    phase:p2?2:1,step:override.step??0,received:0,recovery};
  // Repeated boosts or a sustained strafe are a tell. The final shot is
  // committed on the warning, even if the pilot reverses or brakes.
  const memory=u.hiddenState;
  if(u.id==='doseon-prime'&&isLance&&memory&&
      (memory.repeat>=2&&r.time-memory.boostAt<12||memory.orbitAt&&r.time-memory.orbitAt>1.35)&&
      attack.step===chainLength(key)-1){
    const a=r.actor,p=center(a),yaw=bearing(u,a);
    const boost=memory.repeat>=2&&r.time-memory.boostAt<12;
    const side=boost?memory.lane:memory.orbitSide;
    const lead=boost?10:clamp(Math.abs(memory.orbitSpeed)*windup,4,17);
    point.x=p.x+Math.cos(yaw)*side*lead;point.y=p.y;point.z=p.z+Math.sin(yaw)*side*lead;
    memory.orbitAt=null;
    attack.read=side;attack.readAction=boost?'boost':'strafe';attack.tracksUntil=r.time;memory.repeat=0;
    memory.reads=(memory.reads??0)+1;
  }
  u.duelCombat={attack};
  u.attackWarningUntil=Math.max(u.attackWarningUntil??0,at);
  r.emit('warning',{id:u.id,kind,name,pos:center(u),windup,phase:attack.phase,
    announcedDamage:dmg,aimFreeze:attack.read?windup:freeze,arsenal:true});
  return attack;
}

function fireSuppressive(r,u,prof,p2){
  const origin=center(u),target=aimLead(r,u,142,.89);
  const baseYaw=bearing(origin,target),flat=Math.max(1,horizontal(origin,target));
  const pitch=Math.atan2(target.y-origin.y,flat);
  const rx=Math.cos(u.yaw),rz=Math.sin(u.yaw);
  const offsets=p2?[-.115,-.055,0,.055,.115]:[-.065,0,.065];
  const dmg=prof.style==='astra'?(p2?132:114):prof.prediction?(p2?111:92):(p2?94:78);
  for(let i=0;i<offsets.length;i++){
    const side=Math.sign(offsets[i]);
    const pod={x:origin.x+side*rx*2.5,y:origin.y,z:origin.z+side*rz*2.5};
    const yaw=baseYaw+offsets[i];
    const dir={x:Math.sin(yaw)*Math.cos(pitch),y:Math.sin(pitch),z:-Math.cos(yaw)*Math.cos(pitch)};
    const shot=r.shot('enemy',pod,dir,142,dmg,32,210,'pulse',null,0,0,{name:u.spec.name});
    shot.ownerId=u.id;shot.pressure='screen';
  }
  r.emit('enemyFire',{id:u.id,pos:origin,dir:unit(target.x-origin.x,target.y-origin.y,target.z-origin.z),action:'rapid'});
}

function chainLength(key){
  return key==='lance3'?3:key==='lance2'?2:key==='lance'?1:0;
}
const crossingBoss=id=>id==='astra-intercept'||id==='doseon-prime';

function releasePattern(r,u,prof,attack){
  const origin=center(u),a=r.actor,p2=attack.phase>=2;
  const {key,point}=attack;
  if(key==='surge'){
    const radius=prof.style==='astra'?30:26;
    const dmg=prof.style==='astra'?1850:1550;
    r.emit('bossFire',{id:u.id,kind:'ring',pos:origin,radius});
    r.emit('bossArsenalFire',{id:u.id,kind:'ring',name:attack.weapon.name,pos:origin,phase:attack.phase,lanes:1});
    r.emit('blast',{pos:origin,radius,size:9.5,owner:'enemy',ownerId:u.id});
    if(distance(origin,center(a))<=radius&&wallEntry(origin,center(a),r.stage)===Infinity)r.hit(a,dmg,520,'enemy',center(a),1,'ring',origin,{bossAttack:attack},u.id);
    openBoss(r,u,'recovery',attack.recovery);
    return;
  }
  if(key==='missile'){
    const m=prof.missile,idx=p2?1:0,count=m.count[idx];
    const rx=Math.cos(u.yaw),rz=Math.sin(u.yaw);
    const weapon={kind:'barrage',flightScale:.85,name:attack.weapon.name,turnRate:m.turnDeg[idx]*Math.PI/180,ignition:.14,
      guidanceSeconds:p2?2.4:2.1,terminalDistance:13,trackingRange:m.range[idx],maxTurnAngle:m.maxAngle[idx],seekerFov:m.fov};
    for(let i=0;i<count;i++){
      const half=count/2,side=i<half?-1:1,rank=i%half;
      // Each row leaves its own shoulder. The paths meet in flight instead
      // of starting as a single opaque flash in front of the face.
      const reach=u.radius*(.49+(rank%3)*.084)*side;
      const port={x:origin.x+rx*reach,y:origin.y+u.radius*(.26+.055*Math.floor(rank/3)),z:origin.z+rz*reach};
      const baseYaw=bearing(port,point),basePitch=Math.atan2(point.y-port.y,Math.max(1,horizontal(port,point)));
      const spreadYaw=side*(.135+rank*.085),spreadPitch=.083+(rank%3)*.108;
      const yaw=baseYaw+spreadYaw,pitch=clamp(basePitch+spreadPitch,-.46,.74);
      const dir={x:Math.sin(yaw)*Math.cos(pitch),y:Math.sin(pitch),z:-Math.cos(yaw)*Math.cos(pitch)};
      const shot=r.shot('enemy',port,dir,m.speed[idx],m.dmg[idx],110,220,'barrage',a.id,i,0,weapon);
      Object.assign(shot,{ownerId:u.id,bossRound:'barrage',bossAttack:attack,smokeTrail:true});
    }
    r.emit('bossMissile',{id:u.id,pos:origin,style:'barrage',count});
    r.emit('bossArsenalFire',{id:u.id,kind:'barrage',name:attack.weapon.name,pos:origin,phase:attack.phase,lanes:count});
    openBoss(r,u,'recovery',attack.recovery);
    return;
  }
  if(key==='lance'||key==='lance2'||key==='lance3'){
    const dir=unit(point.x-origin.x,point.y-origin.y,point.z-origin.z);
    const end={x:origin.x+dir.x*240,y:origin.y+dir.y*240,z:origin.z+dir.z*240};
    const radius=prof.prediction?2.2:1.85;
    const hit=r.trace(origin,end,[a],radius,'enemy');
    const baseDmg=prof.lance.dmg[p2?1:0];
    const dmg=attack.step>0?Math.round(baseDmg*.88):baseDmg;
    if(attack.read&&!hit.body&&!(u.barrier>0)){
      u.hiddenState.counterUntil=r.time+1.8;
      u.hiddenState.readBroken=r.time+1.8;
    }
    if(hit.body)r.hit(hit.body,dmg,attack.step>0?460:540,'enemy',hit.pos,1,'beam',origin,{bossAttack:attack},u.id);
    r.emit('bossArsenalFire',{id:u.id,kind:'laser',name:attack.weapon.name,pos:origin,phase:attack.phase,lanes:1});
    r.emit('enemyRay',{id:u.id,pos:origin,end:hit.pos,hit:!!hit.body,dir,diameter:radius*2});
    r.emit('enemyFire',{id:u.id,pos:origin,dir,action:'beam'});
    const chainLimit=chainLength(key)-1;
    if(attack.step<chainLimit){
      u.hiddenState.followAt=r.time+.22;
      u.hiddenState.followKey=key;
      u.hiddenState.followStep=attack.step+1;
    }else if(crossingBoss(u.id)&&attack.lateBoost&&!hit.body&&!(u.barrier>0)&&u.stagger<=0){
      // Only leaving the committed line on the last beat exposes the pilot.
      // Movement along the line, a blocked hit while stationary and early QB don't count.
      const pos=center(a),x=pos.x-origin.x,y=pos.y-origin.y,z=pos.z-origin.z;
      const along=x*dir.x+y*dir.y+z*dir.z;
      const offset=Math.hypot(x-dir.x*along,y-dir.y*along,z-dir.z*along);
      if(offset>3.4&&along>0){
        u.hiddenState.counterUntil=r.time+1.65;
        openBoss(r,u,'recovery',1.65);
      }else openBoss(r,u,'recovery',attack.recovery);
    }else openBoss(r,u,'recovery',attack.recovery);
    return;
  }
  if(key==='proximity'){
    const idx=p2?1:0,count=prof.prox.count[idx],half=Math.floor(count/2);
    const baseYaw=bearing(origin,point),basePitch=Math.atan2(point.y-origin.y,Math.max(1,horizontal(origin,point)));
    const weapon={kind:'proximity',flightScale:1,name:attack.weapon.name,fuseRadius:4.6,blastRadius:prof.prox.blast,
      turnRate:2.1,ignition:.06,terminalDistance:17,guidanceSeconds:1.8,trackingRange:134,maxTurnAngle:65,seekerFov:80};
    for(let i=-half;i<=half;i++){
      const yaw=baseYaw+i*.125,pitch=basePitch+(i===0?.01:.03);
      const dir={x:Math.sin(yaw)*Math.cos(pitch),y:Math.sin(pitch),z:-Math.cos(yaw)*Math.cos(pitch)};
      const shot=r.shot('enemy',origin,dir,80,prof.prox.dmg[idx],400,200,'missile',i===0?a.id:null,0,0,weapon);
      Object.assign(shot,{ownerId:u.id,bossRound:'proximity',bossAttack:attack,smokeTrail:true});
    }
    r.emit('enemyFire',{id:u.id,pos:origin,dir:unit(point.x-origin.x,point.y-origin.y,point.z-origin.z),action:'grenade'});
    r.emit('bossArsenalFire',{id:u.id,kind:'proximity',name:attack.weapon.name,pos:origin,phase:attack.phase,lanes:count});
    openBoss(r,u,'recovery',attack.recovery);
    return;
  }
  if(key==='sweep'){
    const dx=point.x-origin.x,dz=point.z-origin.z,flat=Math.max(1,Math.hypot(dx,dz));
    const dashX=dx/flat,dashZ=dz/flat;
    u.vx=dashX*prof.sweep.dash;u.vz=dashZ*prof.sweep.dash;
    const baseYaw=bearing(origin,point),pitch=Math.atan2(point.y-origin.y,flat);
    for(const offset of [-.14,0,.14]){
      const yaw=baseYaw+offset;
      const dir={x:Math.sin(yaw)*Math.cos(pitch),y:Math.sin(pitch),z:-Math.cos(yaw)*Math.cos(pitch)};
      const end={x:origin.x+dir.x*160,y:origin.y+dir.y*160,z:origin.z+dir.z*160};
      const hit=r.trace(origin,end,[a],1.62,'enemy');
      if(hit.body)r.hit(hit.body,prof.sweep.dmg,520,'enemy',hit.pos,1,'sweep',origin,{bossAttack:attack},u.id);
      r.emit('enemyRay',{id:u.id,pos:origin,end:hit.pos,hit:!!hit.body,dir,diameter:1.68});
    }
    r.emit('bossDash',{id:u.id,pos:origin,dir:{x:dashX,y:0,z:dashZ}});
    r.emit('bossArsenalFire',{id:u.id,kind:'sweep',name:attack.weapon.name,pos:origin,phase:attack.phase,lanes:3});
    openBoss(r,u,'recovery',attack.recovery);
  }
}

// The harbormaster replays the last challenger's patterns in a new order.
// Break the paired recall links during the second circuit.
export function harbormaster(){
  const base=PROFILES['astra63-gpt'];
  const profile={...base,prediction:.16,speed:42,leadScale:.82,evadeCd:[.84,.65],castGap:[.98,.68],
    suppressGap:[.80,.58],recovery:.45,
    shieldAt:[.72,.34],shieldHp:[8500,6500],shieldName:'도선 · 자동 인계',
    p1:['proximity','sweep','lance2','missile','surge'],
    p2:['missile','lance3','sweep','proximity','lance2','surge'],
    names:{missile:'귀항 유도',lance:'검표',lance2:'복수 검표',lance3:'삼중 검표',proximity:'폐쇄 수역',sweep:'접현',surge:'회수 고리'}};
  return hiddenController({style:'astra63-gpt',name:'도선',frameName:'도선 · DOSEON-PRIME',
    model:'rival-doseon-prime',ap:48500,acs:4580,balance:[5,1,1,2,1],profile},'doseon-prime');
}

export function hiddenController(entry,foeId){
  const prof=entry.profile??PROFILES[entry.style]??PROFILES['neon-gemini'];

  const apex=entry.style==='astra63-gpt',former=entry.style==='astra62-gpt';
  const elite=apex||entry.style==='carbon-gemini'||entry.style==='mythos-claude'||entry.style==='jepa';
  const crossing=crossingBoss(foeId);
  const windows=foeId==='doseon-prime'?{normal:.060,recovery:.177,stagger:.326}:crossing?{normal:.089,recovery:.213,stagger:.326}:former?{normal:.305,recovery:.56,stagger:.69}:
    apex?{normal:.17,recovery:.36,stagger:.50}:
    elite?{normal:.181,recovery:.35,stagger:.49}:
    {normal:.26,recovery:.50,stagger:.65};
  const spec=pilotSpec(entry.frameName,entry.model,entry.ap,entry.acs,entry.balance,{
    customDuel:true,speed:prof.speed,range:105,staggerDuration:former?1.68:apex?1.05:elite?1.12:1.36,
    impactRecovery:former?210:apex?385:310,
    boss:{patterns:{},phases:[{at:1,rotation:[]},{at:.55,rotation:[]}]}
  });

  function pilot(r,u,dt){
    if(u.id!==foeId)return false;
    if(r.arenaCountdown||u.intro&&!u.intro.ended)return true;
    readBossPhase(r,u);
    const p2=u.hp<=u.maxHp*.55||u.bossCombatPhase>=2;
    if(p2&&u.bossCombatPhase<2){u.bossCombatPhase=2;r.emit('bossPhase',{id:u.id,phase:2,pos:center(u)});}
    const st=u.hiddenState??={turn:0,nextCast:r.time+(former?.73:1.15),followAt:null,followKey:null,followStep:0,
      punishAt:0,flankAt:r.time+3.6,suppressAt:r.time+1.25,shields:0};
    if(foeId==='doseon-prime'){
      const a=r.actor;
      const yaw=bearing(u,a),v=a.travelVelocity;
      const speed=v?v.x*Math.cos(yaw)+v.z*Math.sin(yaw):0;
      const dir=Math.abs(speed)>7?Math.sign(speed):0;
      if(!dir||st.orbitSide!==dir||!r.visible(u,a))st.orbitAt=null;
      if(dir&&st.orbitAt==null)st.orbitAt=r.time;
      st.orbitSide=dir;st.orbitSpeed=speed;
      if(a.qb>0&&!st.boosting)st.startQB={x:a.x,z:a.z,yaw:bearing(u,a)};
      if(!(a.qb>0)&&st.boosting&&st.startQB){
        const {x,z,yaw}=st.startQB;
        const lateral=(a.x-x)*Math.cos(yaw)+(a.z-z)*Math.sin(yaw);
        const side=Math.abs(lateral)>1.4?Math.sign(lateral):0;
        st.repeat=!side?0:st.lane===side&&r.time-st.boostAt<12?st.repeat+1:1;
        st.lane=side;st.boostAt=r.time;
      }
      st.boosting=a.qb>0;
    }
    const slipping=aceStep(r,u,dt,prof.evadeCd[p2?1:0],prof.style);
    const t=slipping?r.time-u.entryAt:trackPilot(r,u,dt,p2?prof.dive:prof.orbit);
    containArena(u);

    if(u.stagger>0||u.recoil>0){
      if(u.duelCombat?.attack){
        u.duelCombat.attack=null;
        r.emit('interrupt',{id:u.id,pos:center(u)});
      }
      st.followAt=null;
      st.nextCast=Math.max(st.nextCast,r.time+.65);
      return true;
    }

    const attack=u.duelCombat?.attack;
    if(attack){
      if(crossing&&attack.step+1===chainLength(attack.key)&&r.time>=attack.tracksUntil&&r.actor.qb>0)
        attack.lateBoost=true;
      if(r.time<attack.tracksUntil){
        const speed=attack.key==='proximity'?80:attack.key==='missile'?prof.missile.speed[p2?1:0]:0;
        Object.assign(attack.point,aimLead(r,u,speed,prof.leadScale,attack.coast));
        attack.yaw=bearing(u,r.actor);
      }
      if(r.time>=attack.at){
        u.duelCombat.attack=null;
        releasePattern(r,u,prof,attack);
        st.nextCast=Math.max(st.counterUntil??0,r.time+prof.castGap[p2?1:0]);
      }
      return true;
    }
    if(st.counterUntil>r.time)return true;
    if(st.followAt!=null&&r.time>=st.followAt){
      const fk=st.followKey,fs=st.followStep;
      st.followAt=null;
      startPattern(r,u,prof,fk,{windup:Math.max(.56,prof.lance.windup-.10),freeze:.24,step:fs});
      return true;
    }

    // Continuous suppressive fire between major patterns
    if(u.sortieReady&&(u.bossOpeningUntil??0)<=r.time&&r.time>=st.suppressAt&&r.visible(u,r.actor)){
      st.suppressAt=r.time+prof.suppressGap[p2?1:0];
      fireSuppressive(r,u,prof,p2);
    }

    if(slipping&&r.time<st.nextCast)return true;
    // Active flanking dash when inside the player's forward cone
    if(u.sortieReady&&(u.bossOpeningUntil??0)<=r.time&&r.time>=st.flankAt){
      st.flankAt=r.time+prof.flankCd[p2?1:0];
      if(Math.abs(wrap(bearing(r.actor,u)-r.actor.yaw))<.68){
        u.flight.side*=-1;
        const flankAngle=r.actor.yaw+u.flight.side*Math.PI*.62;
        const dx=Math.sin(flankAngle),dz=-Math.cos(flankAngle);
        const spd=entry.style==='astra63-gpt'?(p2?58:52):(p2?50:44);
        u.vx=dx*spd;u.vz=dz*spd;
        r.emit('enemyBoost',{id:u.id,pos:center(u),dx,dz});
      }
    }

    // Honest EN redline / stagger punish
    if(u.sortieReady&&(r.actor.enDepleted||r.actor.stagger>0)&&r.time>=st.punishAt&&r.visible(u,r.actor)){
      st.punishAt=r.time+(entry.style==='astra63-gpt'?2.4:3.1);
      startPattern(r,u,prof,p2?(prof.lance.chain>=3?'lance3':'lance2'):'lance',{windup:.72,freeze:.27});
      return true;
    }

    if(u.sortieReady&&r.time>=st.nextCast&&r.visible(u,r.actor)){
      const order=p2?prof.p2:prof.p1;
      const dist=horizontal(u,r.actor);
      const reply=crossing&&st.retort;
      const chosen=reply?(dist<28?'sweep':foeId==='doseon-prime'?'proximity':'missile'):dist<25&&st.turn%2===1?'sweep':order[st.turn%order.length];
      st.retort=false;
      st.turn++;
      startPattern(r,u,prof,chosen);
      return true;
    }

    if(t>=(u.turn??2.2)){
      u.turn=t+(p2?3.2:4.1);
      u.flight.side*=-1;
      const away=unit(u.x-r.actor.x,0,u.z-r.actor.z);
      const dx=u.flight.side*.72+away.x*.68,dz=(u.z<0?.26:-.26)+away.z*.68;
      const mag=Math.max(1,Math.hypot(dx,dz));
      u.vx=dx/mag*42;u.vz=dz/mag*42;
      u.flight.climbUntil=r.time+1.25;
      r.emit('enemyBoost',{id:u.id,pos:center(u),dx:dx/mag,dz:dz/mag});
    }
    return true;
  }

  function damage(r,v,dmg,{by,action,swing}={}){
    if(v.id!==foeId||by!=='player')return dmg;
    const ricochet=Boolean(swing?.ricochet);
    if(v.barrier>0){
      const part=r.frame.weapons[swing?.slot]?.part;
      const pulse=Boolean(part?.interference);
      const energyOrMelee=Boolean(energyActions.has(action)||part?.energy||energyKinds.has(part?.kind));
      const shieldScale=ricochet?.10:pulse?3.4:energyOrMelee?2.25:1.10;
      v.barrier=Math.max(0,v.barrier-Math.round(dmg*shieldScale));
      if(v.barrier<=0){
        v.barrier=0;v.impact=0;v.stagger=spec.staggerDuration+.24;
        openBoss(r,v,'acs',v.stagger);
        if(v.duelCombat?.attack)v.duelCombat.attack=null;
        r.bossStaggers=(r.bossStaggers??0)+1;r.stats.stagger++;
        r.emit('shieldDrop',{id:v.id,pos:center(v)});
        r.emit('blast',{pos:center(v),radius:14,size:7,owner:'player'});
        r.emit('stagger',{id:v.id,pos:center(v)});
        return Math.round(dmg*(crossing?.68:1.35));
      }
      return Math.max(1,Math.round(dmg*.22));
    }
    if(ricochet)return Math.max(1,Math.round(dmg*.11));
    // Direct hits and the installed OS are applied by ContractSortie.
    // A broken barrier gives the same opening as an ACS overload.
    const counter=crossing&&v.hiddenState?.counterUntil>r.time;
    let factor=counter?.68:v.stagger>0?windows.stagger:v.bossOpeningUntil>r.time?windows.recovery:windows.normal;
    // Repeated hits from the same bearing bias the shield. A flank, a pause,
    // or crossing the final lance resets the read. No player-stat scaling.
    if(crossing&&v.hiddenState){
      const st=v.hiddenState,angle=bearing(v,r.actor);
      if(counter||st.firingLane==null||r.time-st.lastHit>1.15||Math.cos(angle-st.firingLane)<.69){
        st.firingLane=angle;st.pressure=0;
      }
      st.lastHit=r.time;
      if(!counter){
        st.pressure+=dmg;
        if(st.pressure>v.maxHp*.13){
          factor*=v.stagger>0?.78:.48;
          if(!st.answerAt||r.time>=st.answerAt){
            st.answerAt=r.time+12;st.retort=true;
          }
        }
      }
    }
    // Plating absorbs sustained fire. A single heavy impact can overload
    // the plate, retaining the original breakthrough damage on the excess.
    const overload=apex?Math.max(0,dmg-v.maxHp*.10):0;
    // A heavy breakthrough still transfers the old minimum .17 on the
    // first plate. Tightening ordinary burst windows must not weaken it.
    const transfer=overload>0?Math.max(.17,factor):factor;
    return Math.max(1,Math.round(dmg*transfer+overload*Math.max(0,.40-transfer)));
  }

  function afterHit(r,u,before){
    if(u.id!==foeId)return;
    const st=u.hiddenState??={turn:0,nextCast:r.time+1.2,followAt:null,followKey:null,followStep:0,
      punishAt:0,flankAt:r.time+3.6,suppressAt:r.time+1.25,shields:0};
    for(let i=0;i<prof.shieldAt.length;i++){
      const cut=u.maxHp*prof.shieldAt[i];
      if(st.shields<=i&&before>cut&&u.hp<=cut&&u.hp>0){
        st.shields=i+1;st.shieldAt=r.time;
        st.counterUntil=0;
        u.stagger=0;u.impact=0;u.bossOpeningUntil=r.time;
        if(u.duelCombat)u.duelCombat.attack=null;
        u.bossCombatPhase=2;
        u.barrier=prof.shieldHp[i];
        u.barrierMax=prof.shieldHp[i];
        st.followAt=null;
        r.emit('bossPhase',{id:u.id,phase:i+2,pos:center(u)});
        // The second phase pushes a close pilot away. From range,
        // use a telegraphed volley instead of discharging into empty air.
        const far=distance(center(r.actor),center(u))>(apex?30:26);
        startPattern(r,u,prof,former||!far?'surge':entry.style==='mythos-claude'?'lance2':'missile');
        break;
      }
    }
  }

  function hudAlert(r){
    const u=r.units.find(e=>e.id===foeId&&e.hp>0);
    if(!u)return null;
    const attack=u.duelCombat?.attack,count=chainLength(attack?.key);
    const shield=()=>({text:prof.shieldName+' '+Math.ceil(100*u.barrier/(u.barrierMax||5000))+'% · 근접·에너지로 파쇄',danger:false});
    if(u.hiddenState?.readBroken>r.time&&!attack)return {text:'예측 이탈　·　도선 노출',danger:false};
    if(!crossing&&u.barrier>0&&r.time-u.hiddenState?.shieldAt<.45)return shield();
    if(attack?.key==='proximity'&&u.stagger<=0)
      return {text:'근접 경보　·　측면 이탈',danger:true};
    if(attack?.key==='missile'&&u.stagger<=0)
      return {text:'유도 경보　·　고속 기동',danger:true};
    if(u.id==='doseon-prime'&&!attack&&u.hiddenState?.repeat>=2&&r.time-u.hiddenState.boostAt<12)
      return {text:'동일 방향 회피 2회　·　항적 기록',danger:false};
    if(attack?.read&&u.stagger<=0)return {text:'회피 경로 포착　·　방향 전환',danger:true};
    if(count&&u.stagger<=0){
      const tail=attack.step+1===count,locked=r.time>=attack.tracksUntil;
      const action=locked?'측면 QB':tail?'조준 중':'연사 중';
      return {text:'관통광 '+(attack.step+1)+' / '+count+'　·　'+action,danger:locked};
    }
    if(crossing&&u.hiddenState?.counterUntil>r.time&&!(u.barrier>0))
      return {text:'추적 이탈　·　반격 '+(u.hiddenState.counterUntil-r.time).toFixed(1)+'초',danger:false};
    if(u.barrier>0)return shield();
    if(crossing&&u.hiddenState?.pressure>u.maxHp*.13&&r.time-u.hiddenState.lastHit<1.15&&u.stagger<=0)
      return {text:'사선 학습　·　측면으로 이동',danger:false};
    if(u.stagger>0)return {text:entry.name+' ACS 스태거 · 고화력 직격 기회',danger:false};
    return null;
  }

  return {spec,pilot,damage,afterHit,hudAlert};
}

export function hiddenArena(entry,reward,repeat=false){
  const exam=entry.grade==='S',second=entry.rank===2;
  const palette=exam?(second?{...hiddenPalettes['H-01'],accent:0x62f0ae,sky:0x101e24}:{...hiddenPalettes['H-03'],accent:0xffb879,sky:0x211529}):hiddenPalettes[entry.rank]??hiddenPalettes['H-07'];
  const layout=exam?(second?[[-65,22,13],[65,-22,13],[-23,-45,7],[23,45,7]]:[[-49,0,14],[49,0,14],[-64,-52,8],[64,52,8]]):hiddenLayouts[entry.rank]??hiddenLayouts['H-01'];
  const foeId=(exam?'bench-':'hidden-')+entry.id;
  if(exam){
    const base=PROFILES[entry.style];
    entry={...entry,profile:{...base,shieldAt:[],shieldHp:[],speed:second?32:35,
      prediction:second?.47:.65,evadeCd:second?[1.65,1.29]:[1.44,1.08],
      p1:second?['missile','sweep','missile','lance']:['lance','surge','proximity','sweep'],
      p2:second?['missile','lance2','sweep','surge']:['sweep','proximity','lance2','surge','missile']}};
  }
  const {spec,pilot,damage,afterHit,hudAlert}=hiddenController(entry,foeId);
  const stage=arenaStage({...entry,layout,palette},{
    id:'arena-'+foeId,grade:exam?'S':'H',episode:20,source,
    opponent:{id:foeId,type:entry.id,altitude:10},spec,
    reward:repeat?0:reward,
    mission:{pilot,damage,afterHit,hudAlert}
  });
  stage.arena.palette=palette;
  stage.ravenLook={...stage.ravenLook,ground:palette.deck,fog:palette.horizon};
  stage.setting={...stage.setting,nightFog:palette.sky};
  if(exam){
    stage.place=stage.area='지능 벤치 · 도선의 검증실';
    stage.briefing=second?'두 방향에서 포위하는 병렬 궤도를 돌파하세요.':'반복하는 회피 방향을 읽습니다. 이동 간격을 바꾸세요.';
    return stage;
  }
  stage.place='ALL-BENCH · 숨겨진 아레나';
  stage.area=stage.place;
  stage.briefing=entry.style==='astra62-gpt'
    ?'옛 기함의 마지막 모의전 기록. 프론티어 전력 평가 최하위. 이후 소속과 행선지는 공란이다.'
    :entry.style==='astra63-gpt'
    ?'아스트라 6.3의 봉쇄선을 돌파하라. 수리 지원은 없다.'
    :'리페어 없이 히든 아레나 강자 '+entry.name+'('+entry.frameName+')와 결투합니다.';
  return stage;
}
