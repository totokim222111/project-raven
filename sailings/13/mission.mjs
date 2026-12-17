import {barrier,flight,hull,station,wave,delay,control} from '../routing.mjs';
import {carrier,carrierSave,rendezvous} from '../carrier.mjs';
import {rivalSpec,trackPilot} from '../rival-flight.mjs';
import {openBoss,startLunge,advanceLunge} from '../boss-combat.mjs';
import {exaoneModel} from '../exaone-kit.mjs';
import {bearing,center,clamp,distance,horizontal} from '../../engine/space.mjs';

const orbit={x:0,z:-22,width:128,depth:132,orbit:1.18,height:18,amplitude:8.5,rate:1.1,intro:1.0};
const overdrive={...orbit,orbit:1.45,height:14,amplitude:9.5,rate:1.55};

const PATTERNS={
  triBeam:{name:'트라이-윙 삼중 관통광',kind:'plasma',windup:.82,freeze:.28,recovery:1.35,announcedDamage:2150},
  crystals:{name:'엘리시온 결정 탄막',kind:'barrage',windup:.80,freeze:.26,recovery:1.25,announcedDamage:1820},
  sweep:{name:'엘리시온 고속 돌진',kind:'sweep',windup:.84,freeze:.30,recovery:1.70,announcedDamage:2050},
};
const order=['triBeam','crystals','sweep','triBeam','crystals'];

function aimLead(r,u,speed,fraction){
  const a=r.actor,p=center(a),v=a.travelVelocity??{x:0,y:0,z:0};
  const t=speed>0?Math.min(.88,distance(center(u),p)/speed):0;
  return {x:p.x+v.x*t*fraction,y:p.y+v.y*t*fraction,z:p.z+v.z*t*fraction};
}
function startAttack(r,u,key){
  const spec=PATTERNS[key];
  const point=aimLead(r,u,key==='crystals'?78:118,.52);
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
  if(key==='triBeam'){
    const spreads=p2?[-.18,-.09,0,.09,.18]:[-.13,0,.13];
    for(const sp of spreads){
      const yaw=bearing(origin,point)+sp;
      const pitch=Math.atan2(point.y-origin.y,Math.max(1,horizontal(origin,point)));
      const dir={x:Math.sin(yaw)*Math.cos(pitch),y:Math.sin(pitch),z:-Math.cos(yaw)*Math.cos(pitch)};
      const shot=r.shot('enemy',origin,dir,122,p2?740:640,175,245,'plasma',a.id,0,5.6,{kind:'plasma',name:attack.weapon.name});
      Object.assign(shot,{ownerId:u.id,bossRound:'plasma',bossAttack:attack});
    }
    r.emit('bossFire',{id:u.id,kind:'plasma',pos:origin});
  }else if(key==='crystals'){
    const count=p2?12:8;
    const baseYaw=bearing(origin,point),basePitch=Math.atan2(point.y-origin.y,Math.max(1,horizontal(origin,point)));
    const weapon={kind:'barrage',name:attack.weapon.name,turnRate:(p2?74:66)*Math.PI/180,ignition:.13,
      guidanceSeconds:2.3,terminalDistance:12,trackingRange:p2?124:110,maxTurnAngle:p2?76:66,seekerFov:86};
    for(let i=0;i<count;i++){
      const half=count/2,side=i<half?-1:1,rank=i%half;
      const yaw=baseYaw+side*(.20+rank*.11),pitch=clamp(basePitch+.10+(rank%3)*.07,-.45,.70);
      const dir={x:Math.sin(yaw)*Math.cos(pitch),y:Math.sin(pitch),z:-Math.cos(yaw)*Math.cos(pitch)};
      const shot=r.shot('enemy',origin,dir,p2?84:78,390,108,200,'barrage',a.id,i,0,weapon);
      Object.assign(shot,{ownerId:u.id,bossRound:'barrage',bossAttack:attack});
    }
    r.emit('bossMissile',{id:u.id,pos:origin,style:'barrage',count});
  }else if(key==='sweep'){
    return startLunge(r,u,attack,86,p2?2050:1760,510);
  }
  openBoss(r,u,'recovery',attack.recovery);
}

function pilot(r,u,dt){
  if(u.id!=='exaone')return false;
  const p2=u.hp<u.maxHp*.55;
  if(advanceLunge(r,u,dt))return true;
  const t=trackPilot(r,u,dt,p2?overdrive:orbit);
  if(u.stagger>0||u.recoil>0){
    if(u.duelCombat?.attack)u.duelCombat=null;
    u.nextPattern=Math.max(u.nextPattern??0,r.time+.65);
    return true;
  }
  const attack=u.duelCombat?.attack;
  if(attack){
    if(r.time<=attack.tracksUntil)attack.point=aimLead(r,u,attack.key==='crystals'?78:118,.52);
    if(r.time>=attack.at){
      u.duelCombat=null;
      releaseAttack(r,u,attack);
      u.nextPattern=r.time+(p2?2.25:2.85);
    }
    return true;
  }
  if(t>=(u.nextQb??2.3)){
    u.nextQb=t+(p2?2.7:3.8);
    u.flight.side*=-1;
    const face=bearing(u,r.actor),sx=Math.cos(face)*u.flight.side,sz=Math.sin(face)*u.flight.side;
    u.vx=sx*48;u.vz=sz*48;u.flight.climbUntil=r.time+.62;
    r.emit('enemyBoost',{id:u.id,pos:center(u),dx:sx,dz:sz});
  }
  if(u.sortieReady&&r.time>=(u.nextPattern??=r.time+1.7)){
    const idx=(u.patternIdx??0)%order.length;
    u.patternIdx=idx+1;
    startAttack(r,u,order[idx]);
  }
  return true;
}

import {patrol,watchFrames} from '../channel-watch.mjs';
export function operation(){
  const logoutBtn={...station('logout-btn','회색 로그아웃 버튼','초기화 로그 스캔',0,-22,2.4,0),legend:'단상',readout:'LOGOUT',seconds:.58};
  const resetLog={...station('reset-log','정전 서버 단말','리셋 기록 회수',-44,-54,2.2,.4),legend:'유실물',readout:'리셋 로그',short:'정전 직전 리셋 기록'};
  const backup=(side,name)=>({...station(side<0?'memory-west':'memory-east',name,'백업 기록 대조',side*32,-39,2.32,-side*.47),legend:'기록',readout:side<0?'03:16':'03:17',kind:'wheel'});
  const west=backup(-1,'서편 기록고'),east=backup(1,'동편 기록고');
  const jack=carrier(26,18);

  const blocks=[
    barrier('rib-nw',-52,-54,10,10,28),
    barrier('rib-ne',52,-54,10,10,28),
    barrier('rib-sw',-52,12,10,10,26),
    barrier('rib-se',52,12,10,10,26),
    barrier('server-n',0,-84,48,10,22),
  ];

  return {
    unbaked:true,landscape:'neutral-hub',ranges:[null,null],atStart:'a',inscription:'LOGOUT　／　03:16',
    limits:{x:98,z:108,ceiling:80},start:{x:0,z:76},floor:()=>-3.8,tide:()=>-4.2,
    blocks,sites:[logoutBtn,resetLog,jack,west,east],optional:resetLog,
    decks:[
      hull(0,62,38,46),
      hull(0,-22,132,126),
      hull(0,-78,68,24),
    ],
    look:{direction:[-.42,.48,-.77],key:0xdde6f2,ground:0x1b2330,fog:0x4a586d},
    savedRoutes:{'n6tyn7':[0,1,2,3,9,10,11,12]},
    checkpoints:[carrierSave(jack)],
    bounties:{exaone:58000},
    enemies:{...watchFrames,
      exaone:rivalSpec('엑사원 · 트라이-윙 엘리시온',exaoneModel,24600,2350,[4,1,1.36,2],{frontGuard:.42,customDuel:true,
        speed:34.7,range:52,cooldown:[1.57,1.13]
      })
    },
    steps:[
      {...delay(3.0,'북부 중립 관측 허브 진입'),observe:true},
      wave('hub-saboteurs',[
        flight('hs-1','drone',-34,-34,20),
        flight('hs-2','drone',34,-34,20),
        flight('hs-3','spam',-18,-56,10),
        flight('hs-4','spam',20,-54,10),
      ],'서버 침입 드론 소탕'),
      control(logoutBtn,'b'),
      patrol('blackout','정전 구역 · 기록 삭제반 격파',[
        ['keeper',33,-10],['keeper',-41,5],['marshal',-24,-44],['cutter',32,-65,20]]),
      {...control(west),label:'서편 기록고 · 정전 직전 백업 열람'},
      patrol('erase-east','동편 기록고 접근로 확보',[
        ['cutter',12,-60,24],['cutter',-24,4,21],['marshal',26,-28],['keeper',42,-56]]),
      {...control(east),label:'동편 기록고 · 정전 이후 백업 대조'},
      patrol('erase-return','출구를 봉쇄한 관제대 격파',[
        ['keeper',-32,-24],['keeper',-9,23],['cutter',22,16,21],['cutter',-22,-44,16]]),
      rendezvous(jack,'dock'),
      wave('exaone-duel',[
        flight('exaone','exaone',0,-58,24),
      ],'엑사원(트라이-윙 엘리시온) 격파','c'),
      {...delay(4.4,'초기화 로그 판독','d'),radioWait:true,observe:true},
      {...delay(3.2,'거울 해역 항로 승인','e'),radioWait:true,observe:true},
    ],
    init(r,s){
      s.blackout=r.zones.has('leg-2');
    },
    tick(r,s){
      if(!s.blackout&&(s.index>=2||s.used['logout-btn']))s.blackout=true;
    },
    pilot,
    hint(r,s){
      if(s.step?.id==='hub-saboteurs')return {text:'중립 허브 서버 방어 · 침입 드론 소탕',color:'#a8e8ff'};
      if(s.step?.site?.id==='logout-btn')return {text:'정전 감지 · 중앙 회색 로그아웃 버튼 스캔',color:'#ffe2a0'};
      if(s.step?.site===west)return {text:'03:16　/　퇴실 1',color:'#8be3ee'};
      if(s.step?.site===east)return {text:'03:17　/　입실 0',color:'#ffcc85'};
      if(s.step?.id==='exaone-duel')return {text:'엑사원(트라이-윙 엘리시온) 교전',color:'#ff9ed8'};
      return null;
    }
  };
}
