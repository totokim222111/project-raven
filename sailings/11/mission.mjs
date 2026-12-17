import {barrier,flight,hull,station,wave,delay} from '../routing.mjs';
import {carrier,carrierSave,rendezvous} from '../carrier.mjs';
import {rivalSpec,trackPilot} from '../rival-flight.mjs';
import {openBoss} from '../boss-combat.mjs';
import {bearing,center,clamp,distance,horizontal} from '../../engine/space.mjs';

const qwenOrbit={x:0,z:-24,width:124,depth:128,orbit:1.12,height:15,amplitude:7.5,rate:1.05,intro:1.1};
const qwenOverdrive={...qwenOrbit,orbit:1.38,height:11,amplitude:8.5,rate:1.48};

const PATTERNS={
  bits:{name:'바오 비트 추적 탄막',kind:'barrage',windup:.80,freeze:.28,recovery:1.22,announcedDamage:1780},
  fan:{name:'심해 냉각 플라즈마 광선',kind:'plasma',windup:.76,freeze:.26,recovery:1.30,announcedDamage:2050},
  pulse:{name:'냉각 과압 펄스',kind:'ring',windup:.88,freeze:.34,recovery:1.35,announcedDamage:1620},
};
const order=['bits','fan','bits','pulse','fan'];

function aimLead(r,u,speed,fraction){
  const a=r.actor,p=center(a),v=a.travelVelocity??{x:0,y:0,z:0};
  const t=speed>0?Math.min(.88,distance(center(u),p)/speed):0;
  return {x:p.x+v.x*t*fraction,y:p.y+v.y*t*fraction,z:p.z+v.z*t*fraction};
}
function startAttack(r,u,key){
  const spec=PATTERNS[key];
  const point=aimLead(r,u,key==='bits'?78:106,.55);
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
  if(key==='bits'){
    const count=p2?12:8;
    const baseYaw=bearing(origin,point),basePitch=Math.atan2(point.y-origin.y,Math.max(1,horizontal(origin,point)));
    const weapon={kind:'barrage',name:attack.weapon.name,turnRate:(p2?74:66)*Math.PI/180,ignition:.13,
      guidanceSeconds:2.3,terminalDistance:12,trackingRange:p2?122:108,maxTurnAngle:p2?76:68,seekerFov:86};
    for(let i=0;i<count;i++){
      const half=count/2,side=i<half?-1:1,rank=i%half;
      const yaw=baseYaw+side*(.20+rank*.11),pitch=clamp(basePitch+.09+(rank%3)*.07,-.45,.70);
      const dir={x:Math.sin(yaw)*Math.cos(pitch),y:Math.sin(pitch),z:-Math.cos(yaw)*Math.cos(pitch)};
      const shot=r.shot('enemy',origin,dir,p2?82:76,385,105,195,'barrage',a.id,i,0,weapon);
      Object.assign(shot,{ownerId:u.id,bossRound:'barrage',bossAttack:attack});
    }
    r.emit('bossMissile',{id:u.id,pos:origin,style:'barrage',count});
  }else if(key==='fan'){
    const spreads=p2?[-.22,-.11,0,.11,.22]:[-.16,0,.16];
    for(const sp of spreads){
      const yaw=bearing(origin,point)+sp;
      const pitch=Math.atan2(point.y-origin.y,Math.max(1,horizontal(origin,point)));
      const dir={x:Math.sin(yaw)*Math.cos(pitch),y:Math.sin(pitch),z:-Math.cos(yaw)*Math.cos(pitch)};
      const shot=r.shot('enemy',origin,dir,108,p2?680:600,150,215,'plasma',a.id,0,5.2,{kind:'plasma',name:attack.weapon.name});
      Object.assign(shot,{ownerId:u.id,bossRound:'plasma',bossAttack:attack});
    }
    r.emit('bossFire',{id:u.id,kind:'plasma',pos:origin});
  }else if(key==='pulse'){
    const radius=28;
    r.emit('bossFire',{id:u.id,kind:'ring',pos:origin,radius});
    r.emit('blast',{pos:origin,radius,size:9,owner:'enemy',ownerId:u.id});
    if(distance(origin,center(a))<=radius){
      r.hit(a,p2?1620:1380,480,'enemy',center(a),1,'ring',origin,{bossAttack:attack},u.id);
    }
  }
  openBoss(r,u,'recovery',attack.recovery);
}

function pilot(r,u,dt){
  if(u.id!=='qwen')return false;
  const s=r.route,p2=u.hp<u.maxHp*.55;
  if(p2&&!s.p2Called){
    s.p2Called=true;
    if(r.stage.radio['s11-d'])r.radio('s11-d');
  }
  const t=trackPilot(r,u,dt,p2?qwenOverdrive:qwenOrbit);
  if(u.stagger>0||u.recoil>0){
    if(u.duelCombat?.attack)u.duelCombat=null;
    return true;
  }
  const attack=u.duelCombat?.attack;
  if(attack){
    if(r.time<=attack.tracksUntil)attack.point=aimLead(r,u,attack.key==='bits'?78:106,.52);
    if(r.time>=attack.at){
      u.duelCombat=null;
      releaseAttack(r,u,attack);
      u.nextPattern=r.time+(p2?2.35:2.95);
    }
    return true;
  }
  if(t>=(u.nextQb??2.4)){
    u.nextQb=t+(p2?2.9:4.0);
    u.flight.side*=-1;
    const face=bearing(u,r.actor),sx=Math.cos(face)*u.flight.side,sz=Math.sin(face)*u.flight.side;
    u.vx=sx*44;u.vz=sz*44;u.flight.climbUntil=r.time+.6;
    r.emit('enemyBoost',{id:u.id,pos:center(u),dx:sx,dz:sz});
  }
  if(u.sortieReady&&r.time>=(u.nextPattern??=r.time+1.8)){
    const idx=(u.patternIdx??0)%order.length;
    u.patternIdx=idx+1;
    startAttack(r,u,order[idx]);
  }
  return true;
}

export function operation(){
  const v1={...station('valve-sw','남서 냉각 밸브','유량 스캔',-44,12,2.1,.4),legend:'밸브 1',readout:'심해수',seconds:.5};
  const v2={...station('valve-nw','북서 냉각 밸브','유량 스캔',-44,-54,2.1,.4),legend:'밸브 2',readout:'심해수',seconds:.5};
  const v3={...station('valve-ne','북동 냉각 밸브','유량 스캔',44,-54,2.1,-.4),legend:'밸브 3',readout:'심해수',seconds:.5};
  const v4={...station('valve-se','남동 냉각 밸브','유량 스캔',44,12,2.1,-.4),legend:'밸브 4',readout:'심해수',seconds:.5};
  const valves=[v1,v2,v3,v4];
  const coolantLog={...station('coolant-log','침수 냉각 단말','냉각 로그 회수',0,-76,2.2,0),legend:'유실물',readout:'열원 기록',short:'침수 냉각 로그'};
  const jack=carrier(0,38);

  const blocks=[
    barrier('pipe-stack-nw',-32,-42,10,10,28),
    barrier('pipe-stack-ne',32,-42,10,10,28),
    barrier('pipe-stack-sw',-32,2,10,10,26),
    barrier('pipe-stack-se',32,2,10,10,26),
    barrier('pump-house-w',-60,-20,12,34,14),
    barrier('pump-house-e',60,-20,12,34,14),
    barrier('manifold-n',0,-86,52,10,22),
  ];

  return {
    unbaked:true,landscape:'deep-cooling',ranges:[null,null],atStart:'a',inscription:'C-01　／　냉각 직결',
    limits:{x:96,z:108,ceiling:76},start:{x:0,z:78},floor:()=>-4.2,tide:()=>-4.5,
    blocks,sites:[...valves,coolantLog,jack],optional:coolantLog,
    decks:[
      hull(0,66,36,44),
      hull(0,-20,126,124),
      hull(0,-78,64,26),
    ],
    look:{direction:[-.35,.32,-.88],key:0x8dbad0,ground:0x0e1820,fog:0x1b2c38},
    checkpoints:[carrierSave(jack)],
    bounties:{qwen:52000},
    enemies:{
      qwen:rivalSpec('퀜 · 바오 비트','rival-qwen',21800,2100,[4,1,1.32,2],{customDuel:true,
        speed:32.8,range:48
      })
    },
    steps:[
      {...delay(3.2,'심해 냉각 플랜트 침투'),observe:true},
      {
        kind:'use',id:'scan-valves',label:'냉각 밸브 4곳 정찰 스캔',
        choices:s=>valves.filter(v=>!s.scannedValves?.has(v.id)),
        start(r,s){
          s.scannedValves=new Set();s.deepseekCalled=false;
          r.spawnFlight({id:'plant-patrol',units:[
            flight('dp-1','drone',-38,-20,18),
            flight('dp-2','drone',38,-20,18),
            flight('dp-3','spam',0,-52,10),
          ]});
        },
        perform(r,s,o){
          s.scannedValves.add(o.id);
          s.flash={text:`냉각 밸브 ${s.scannedValves.size} / 4 스캔 완료`,until:r.time+2.2};
          if(s.scannedValves.size>=2&&!s.deepseekCalled){
            s.deepseekCalled=true;
            if(r.stage.radio['s11-b'])r.radio('s11-b');
          }
          return s.scannedValves.size>=valves.length;
        }
      },
      rendezvous(jack,'dock'),
      wave('qwen-ambush',[
        flight('qwen','qwen',0,-56,22),
        flight('qb-1','drone',-34,-48,20),
        flight('qb-2','drone',34,-48,20),
      ],'퀜(바오 비트) 격파','c'),
      {...delay(4.4,'열교환 라인 역추적 확인','e'),radioWait:true,observe:true},
      {...delay(3.2,'다음 항로 승인','f'),radioWait:true,observe:true},
    ],
    init(r,s){
      s.scannedValves=new Set();
    },
    pilot,
    hint(r,s){
      if(s.step?.id==='scan-valves'){
        return {text:`암흑 정찰 · 냉각 밸브 ${s.scannedValves?.size??0}/4 스캔`,color:'#8de8f2'};
      }
      if(s.step?.id==='qwen-ambush'){
        return {text:'경보 발령 · 퀜(바오 비트) 교전',color:'#c7a8ff'};
      }
      return null;
    }
  };
}
