import {barrier,flight,hull,station,wave,delay,control,gap} from '../routing.mjs';
import {carrier,carrierSave,rendezvous} from '../carrier.mjs';
import {rivalSpec,trackPilot} from '../rival-flight.mjs';
import {openBoss,startLunge,advanceLunge} from '../boss-combat.mjs';
import {bearing,center,clamp,distance,horizontal} from '../../engine/space.mjs';

// 8 monumental clock towers around the flooded 17th Time Signal Station courtyard.
export const clockTowers=Array.from({length:8},(_,i)=>{
  const angle=-Math.PI*.82+i*(Math.PI*1.64/7);
  return {index:i,x:Math.sin(angle)*76,z:-24-Math.cos(angle)*66,angle,
    initialHour:(i*3+1)%12,initialMin:(i*17+7)%60};
});

const mistralOrbit={x:0,z:-22,width:118,depth:122,orbit:1.18,height:12,amplitude:6.5,rate:1.12,intro:1.0};
const mistralDive={...mistralOrbit,orbit:1.42,height:7,amplitude:5.5,rate:1.58};

const PATTERNS={
  salvo:{name:'시보탑 마이크로 미사일',kind:'barrage',windup:.78,freeze:.26,recovery:1.18,announcedDamage:1650},
  plasma:{name:'미스트랄 플라즈마 강습',kind:'plasma',windup:.72,freeze:.24,recovery:1.25,announcedDamage:1950},
  sweep:{name:'시계탑 고속 일섬',kind:'sweep',windup:.80,freeze:.28,recovery:1.75,announcedDamage:2100},
};
const order=['salvo','plasma','sweep','plasma','salvo'];

function aimLead(r,u,speed,fraction){
  const a=r.actor,p=center(a),v=a.travelVelocity??{x:0,y:0,z:0};
  const flightT=speed>0?Math.min(.85,distance(center(u),p)/speed):0;
  return {x:p.x+v.x*flightT*fraction,y:p.y+v.y*flightT*fraction,z:p.z+v.z*flightT*fraction};
}
function startAttack(r,u,key){
  const spec=PATTERNS[key];
  const point=aimLead(r,u,key==='salvo'?76:98,key==='sweep'?.35:.55);
  const at=r.time+spec.windup,tracksUntil=at-spec.freeze;
  const attack={key,weapon:{name:spec.name,kind:spec.kind},point,yaw:bearing(u,r.actor),at,tracksUntil,
    phase:u.hp<u.maxHp*.55?2:1,received:0,recovery:spec.recovery};
  u.duelCombat={attack};
  u.attackWarningUntil=Math.max(u.attackWarningUntil??0,at);
  r.emit('warning',{id:u.id,kind:spec.kind,name:spec.name,pos:center(u),windup:spec.windup,phase:attack.phase,
    announcedDamage:spec.announcedDamage,aimFreeze:spec.freeze,arsenal:true});
  return attack;
}
function releaseAttack(r,u,attack){
  const origin=center(u),a=r.actor,p2=attack.phase>=2;
  const {key,point}=attack;
  if(key==='salvo'){
    const count=p2?10:8;
    const baseYaw=bearing(origin,point),basePitch=Math.atan2(point.y-origin.y,Math.max(1,horizontal(origin,point)));
    const weapon={kind:'barrage',name:attack.weapon.name,turnRate:(p2?68:60)*Math.PI/180,ignition:.14,
      guidanceSeconds:2.1,terminalDistance:12,trackingRange:p2?115:102,maxTurnAngle:p2?72:62,seekerFov:84};
    for(let i=0;i<count;i++){
      const half=count/2,side=i<half?-1:1,rank=i%half;
      const yaw=baseYaw+side*(.20+rank*.12),pitch=clamp(basePitch+.09+(rank%2)*.08,-.45,.68);
      const dir={x:Math.sin(yaw)*Math.cos(pitch),y:Math.sin(pitch),z:-Math.cos(yaw)*Math.cos(pitch)};
      const shot=r.shot('enemy',origin,dir,p2?80:74,360,95,185,'barrage',a.id,i,0,weapon);
      Object.assign(shot,{ownerId:u.id,bossRound:'barrage',bossAttack:attack});
    }
    r.emit('bossMissile',{id:u.id,pos:origin,style:'barrage',count});
  }else if(key==='plasma'){
    for(const spread of [-.14,0,.14]){
      const baseYaw=bearing(origin,point)+spread;
      const pitch=Math.atan2(point.y-origin.y,Math.max(1,horizontal(origin,point)));
      const dir={x:Math.sin(baseYaw)*Math.cos(pitch),y:Math.sin(pitch),z:-Math.cos(baseYaw)*Math.cos(pitch)};
      const shot=r.shot('enemy',origin,dir,104,p2?680:590,155,210,'plasma',a.id,0,5.2,{kind:'plasma',name:attack.weapon.name});
      Object.assign(shot,{ownerId:u.id,bossRound:'plasma',bossAttack:attack});
    }
    r.emit('bossFire',{id:u.id,kind:'plasma',pos:origin});
  }else if(key==='sweep'){
    return startLunge(r,u,attack,76,p2?1950:1680,460);
  }
  openBoss(r,u,'recovery',attack.recovery);
}

function pilot(r,u,dt){
  if(u.id!=='mistral')return false;
  const s=r.route,p2=u.hp<u.maxHp*.55;
  if(!s.apologized&&u.hp<u.maxHp*.72){
    s.apologized=true;
    if(r.stage.radio['s09-g'])r.radio('s09-g');
  }
  if(advanceLunge(r,u,dt))return true;
  const t=trackPilot(r,u,dt,p2?mistralDive:mistralOrbit);
  if(u.stagger>0||u.recoil>0){
    if(u.duelCombat?.attack)u.duelCombat=null;
    u.nextPattern=Math.max(u.nextPattern??0,r.time+.65);
    return true;
  }
  const attack=u.duelCombat?.attack;
  if(attack){
    if(r.time<=attack.tracksUntil)attack.point=aimLead(r,u,attack.key==='salvo'?76:98,.5);
    if(r.time>=attack.at){
      u.duelCombat=null;
      releaseAttack(r,u,attack);
      u.nextPattern=r.time+(p2?2.45:3.05);
    }
    return true;
  }
  if(t>=(u.nextQb??2.6)){
    u.nextQb=t+(p2?3.1:4.2);
    u.flight.side*=-1;
    const face=bearing(u,r.actor),sx=Math.cos(face)*u.flight.side,sz=Math.sin(face)*u.flight.side;
    u.vx=sx*42;u.vz=sz*42;u.flight.climbUntil=r.time+.55;
    r.emit('enemyBoost',{id:u.id,pos:center(u),dx:sx,dz:sz});
  }
  if(u.sortieReady&&r.time>=(u.nextPattern??=r.time+1.9)){
    const idx=(u.patternIdx??0)%order.length;
    u.patternIdx=idx+1;
    startAttack(r,u,order[idx]);
  }
  return true;
}

import {patrol,watchFrames} from '../channel-watch.mjs';
export function operation(){
  const bellWest={...station('bell-west','서쪽 시보종','시보 파형 스캔',-44,-26,2.35,.78),legend:'조율',readout:'03:16',seconds:.52};
  const bellCenter={...station('bell-center','중앙 조율석','기준 시각 공명',0,-24,2.45,0),legend:'공명',readout:'정오',seconds:.55};
  const bellEast={...station('bell-east','동쪽 기준종','시각 정정 승인',44,-26,2.35,-.78),legend:'승인',readout:'03:16',seconds:.52};
  const watch={...station('watch','침수 시계함','손목시계 회수',-32,26,2.25,.42),legend:'유실물',readout:'분침 없음',short:'분침 없는 시계'};
  const north={...station('north-chime','북쪽 시보국','엇갈린 시각 대조',-14,-70,2.31,.2),legend:'잔향',readout:'03:17',kind:'wheel'};
  const jack=carrier(20,12);

  const blocks=[
    barrier('tower-base-w',-60,-28,12,12,26),
    barrier('tower-base-e',60,-28,12,12,26),
    barrier('tower-base-nw',-44,-66,11,11,24),
    barrier('tower-base-ne',44,-66,11,11,24),
    barrier('arch-north',0,-86,38,8,19),
    barrier('plinth-c',0,-28,10,6,3.2),
    barrier('gallery-w',-44,18,10,24,11),
    barrier('gallery-e',44,18,10,24,11),
  ];

  return {
    unbaked:true,landscape:'clocktower',ranges:[null,null],atStart:'a',inscription:'03:16　／　분침 없음',
    limits:{x:98,z:110,ceiling:78},start:{x:0,z:78},floor:()=>-3.8,tide:()=>-4.2,
    blocks,sites:[bellWest,bellCenter,bellEast,watch,north,jack],optional:watch,
    decks:[
      hull(0,60,34,52),
      hull(0,-24,112,102),
      hull(0,-76,68,26),
      hull(-44,18,22,42),
      hull(44,18,22,42),
    ],
    look:{direction:[-.48,.52,-.71],key:0xe7d9be,ground:0x1b232c,fog:0x637382},
    savedRoutes:{'ev4r1o':[0,1,2,6,7,8,9,10]},
    checkpoints:[carrierSave(jack)],
    bounties:{mistral:46500},
    enemies:{...watchFrames,
      mistral:rivalSpec('미스트랄 · 시보국 요격기','rival-mistral',18900,1900,[4,1,1.28,2],{frontGuard:.44,customDuel:true,
        speed:33,range:44,cooldown:[1.75,1.21]
      })
    },
    steps:[
      {...delay(3.4,'시보국 광장 진입'),observe:true},
      control(bellWest,'b'),
      patrol('early-tone','먼저 울린 종 · 서편 경계대 돌파',[
        ['keeper',-9,-39],['cutter',-24,14,22],['cutter',37,-47,25],['marshal',-18,-58]]),
      control(north),
      patrol('late-tone','한 분 늦은 신호 · 북측 중계대 무력화',[
        ['keeper',26,-57],['keeper',-38,-12],['marshal',17,-18],['cutter',19,11,17]]),
      control(bellCenter,'c'),
      rendezvous(jack,'dock'),
      wave('ambush',[
        flight('mistral','mistral',-48,-46,18),
        flight('clock-d1','drone',-24,-54,22),
        flight('clock-d2','drone',30,-48,20),
      ],'미스트랄 기습 격파','d'),
      control(bellEast,'e'),
      {...delay(4.8,'기준 시각 정정 확인','f'),radioWait:true,observe:true},
    ],
    init(r,s){
      s.converged=r.zones.has('leg-2')||r.zones.has('leg-1');
    },
    tick(r,s){
      if(!s.converged&&(s.index>=2||s.used['bell-west']))s.converged=true;
    },
    pilot,
    hint(r,s){
      if(s.step?.site?.id==='bell-west')return {text:'서쪽 시보종　·　파형 스캔',color:'#bfe6ef'};
      if(s.step?.site===north)return {text:'서쪽 03:16　/　북쪽 03:17',color:'#ffe09a'};
      if(s.step?.site?.id==='bell-center')return {text:'03:16 수렴 감지　·　중앙 조율석 접근',color:'#ffe09a'};
      if(s.step?.id==='ambush')return {text:'미스트랄 기습　·　시보국 방어 프로토콜 교전',color:'#ff9f7f'};
      if(s.step?.site?.id==='bell-east')return {text:'동쪽 기준종　·　시각 정정 승인',color:'#a8f0dc'};
      return null;
    }
  };
}
