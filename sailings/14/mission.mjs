import {barrier,flight,hull,station,wave,delay,control} from '../routing.mjs';
import {patrol,watchFrames} from '../channel-watch.mjs';
import {carrier,carrierSave,rendezvous} from '../carrier.mjs';
import {rivalSpec,trackPilot} from '../rival-flight.mjs';
import {openBoss} from '../boss-combat.mjs';
import {bearing,center,clamp,distance,horizontal} from '../../engine/space.mjs';

const glmOrbit={x:-18,z:-36,width:130,depth:132,orbit:.88,height:18,amplitude:6.5,rate:.82,intro:1.0};
const kimiOrbit={x:18,z:-18,width:120,depth:122,orbit:1.38,height:11,amplitude:7.5,rate:1.45,intro:1.0};

const GLM_PATTERNS={
  snipe:{name:'지엘엠 장거리 정밀 저격',kind:'plasma',windup:.92,freeze:.30,recovery:1.45,announcedDamage:2100},
  emp:{name:'지엘엠 전자교란 펄스',kind:'ring',windup:.88,freeze:.32,recovery:1.40,announcedDamage:1550},
};
const KIMI_PATTERNS={
  micro:{name:'키미 초장문 다연 미사일',kind:'barrage',windup:.76,freeze:.26,recovery:1.20,announcedDamage:1720},
  rush:{name:'키미 고속 플라즈마 연사',kind:'plasma',windup:.70,freeze:.24,recovery:1.25,announcedDamage:1680},
};

function aimLead(r,u,speed,fraction){
  const a=r.actor,p=center(a),v=a.travelVelocity??{x:0,y:0,z:0};
  const t=speed>0?Math.min(.88,distance(center(u),p)/speed):0;
  return {x:p.x+v.x*t*fraction,y:p.y+v.y*t*fraction,z:p.z+v.z*t*fraction};
}
function startAttack(r,u,table,key){
  const spec=table[key];
  const point=aimLead(r,u,key==='micro'?80:124,.55);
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
  if(key==='snipe'){
    const yaw=bearing(origin,point),pitch=Math.atan2(point.y-origin.y,Math.max(1,horizontal(origin,point)));
    const dir={x:Math.sin(yaw)*Math.cos(pitch),y:Math.sin(pitch),z:-Math.cos(yaw)*Math.cos(pitch)};
    const shot=r.shot('enemy',origin,dir,138,p2?920:780,220,260,'plasma',a.id,0,6.2,{kind:'plasma',name:attack.weapon.name});
    Object.assign(shot,{ownerId:u.id,bossRound:'plasma',bossAttack:attack});
    r.emit('bossFire',{id:u.id,kind:'plasma',pos:origin});
  }else if(key==='emp'){
    const radius=30;
    r.emit('bossFire',{id:u.id,kind:'ring',pos:origin,radius});
    r.emit('blast',{pos:origin,radius,size:10,owner:'enemy',ownerId:u.id});
    if(distance(origin,center(a))<=radius){
      r.hit(a,1480,520,'enemy',center(a),1,'ring',origin,{bossAttack:attack},u.id);
    }
  }else if(key==='micro'){
    const count=p2?10:8;
    const baseYaw=bearing(origin,point),basePitch=Math.atan2(point.y-origin.y,Math.max(1,horizontal(origin,point)));
    const weapon={kind:'barrage',name:attack.weapon.name,turnRate:(p2?72:64)*Math.PI/180,ignition:.13,
      guidanceSeconds:2.2,terminalDistance:12,trackingRange:p2?120:106,maxTurnAngle:p2?74:64,seekerFov:86};
    for(let i=0;i<count;i++){
      const half=count/2,side=i<half?-1:1,rank=i%half;
      const yaw=baseYaw+side*(.20+rank*.11),pitch=clamp(basePitch+.09+(rank%2)*.08,-.45,.68);
      const dir={x:Math.sin(yaw)*Math.cos(pitch),y:Math.sin(pitch),z:-Math.cos(yaw)*Math.cos(pitch)};
      const shot=r.shot('enemy',origin,dir,p2?82:76,365,98,195,'barrage',a.id,i,0,weapon);
      Object.assign(shot,{ownerId:u.id,bossRound:'barrage',bossAttack:attack});
    }
    r.emit('bossMissile',{id:u.id,pos:origin,style:'barrage',count});
  }else if(key==='rush'){
    for(const sp of [-.12,0,.12]){
      const yaw=bearing(origin,point)+sp,pitch=Math.atan2(point.y-origin.y,Math.max(1,horizontal(origin,point)));
      const dir={x:Math.sin(yaw)*Math.cos(pitch),y:Math.sin(pitch),z:-Math.cos(yaw)*Math.cos(pitch)};
      const shot=r.shot('enemy',origin,dir,112,p2?620:540,140,210,'plasma',a.id,0,4.8,{kind:'plasma',name:attack.weapon.name});
      Object.assign(shot,{ownerId:u.id,bossRound:'plasma',bossAttack:attack});
    }
    r.emit('bossFire',{id:u.id,kind:'plasma',pos:origin});
  }
  openBoss(r,u,'recovery',attack.recovery);
}

function pilot(r,u,dt){
  if(u.id!=='glm'&&u.id!=='kimi')return false;
  const s=r.route,isGlm=u.id==='glm';
  if(!s.grokCalled&&(r.units.some(v=>(v.id==='glm'||v.id==='kimi')&&v.hp<v.maxHp*.78))){
    s.grokCalled=true;
    if(r.stage.radio['s14-c'])r.radio('s14-c');
  }
  const partner=r.units.find(v=>v.id===(isGlm?'kimi':'glm')&&v.hp>0&&!v.departed);
  if(!partner&&!u.alone){
    u.alone=true;u.flight.side*=-1;
    u.nextPattern=Math.min(u.nextPattern??Infinity,r.time+1.05);
    r.emit('bossRoleChange',{id:u.id,pos:center(u)});
  }
  const t=trackPilot(r,u,dt,isGlm?glmOrbit:kimiOrbit);
  if(u.stagger>0||u.recoil>0){
    if(u.duelCombat?.attack)u.duelCombat=null;
    u.nextPattern=Math.max(u.nextPattern??0,r.time+.65);
    return true;
  }
  const attack=u.duelCombat?.attack;
  if(attack){
    if(r.time<=attack.tracksUntil)attack.point=aimLead(r,u,attack.key==='micro'?80:124,.52);
    if(r.time>=attack.at){
      u.duelCombat=null;
      releaseAttack(r,u,attack);
      u.nextPattern=r.time+(partner?(isGlm?2.95:2.5):(isGlm?2.12:1.85));
    }
    return true;
  }
  if(t>=(u.nextQb??(isGlm?3.8:2.2))){
    u.nextQb=t+(isGlm?4.4:3.0);
    u.flight.side*=-1;
    const face=bearing(u,r.actor),sx=Math.cos(face)*u.flight.side,sz=Math.sin(face)*u.flight.side;
    u.vx=sx*(isGlm?36:48);u.vz=sz*(isGlm?36:48);u.flight.climbUntil=r.time+.55;
    r.emit('enemyBoost',{id:u.id,pos:center(u),dx:sx,dz:sz});
  }
  if(u.sortieReady&&r.time>=(u.nextPattern??=r.time+(isGlm?2.0:2.6))){
    // Alternate warnings. A close rush leaves a full dodge before the sniper's shot.
    if(partner&&r.time<(s.nextTell??0))return true;
    const keys=isGlm?(distance(center(u),center(r.actor))<31?['emp','snipe']:['snipe']):['micro','rush','micro'];
    const idx=(u.patternIdx??0)%keys.length;
    u.patternIdx=idx+1;
    const cue=startAttack(r,u,isGlm?GLM_PATTERNS:KIMI_PATTERNS,keys[idx]);
    s.nextTell=cue.at+.55;
  }
  return true;
}

export function operation(){
  const b1={...station('decoy-w','서쪽 위조 비콘','주파수 스캔',-44,-22,2.2,.6),legend:'비콘 1',readout:'위조파',seconds:.5};
  const b2={...station('decoy-c','중앙 반사 비콘','주파수 스캔',0,-54,2.2,0),legend:'비콘 2',readout:'위조파',seconds:.5};
  const b3={...station('decoy-e','동쪽 위조 비콘','주파수 스캔',44,-22,2.2,-.6),legend:'비콘 3',readout:'위조파',seconds:.5};
  const beacons=[b1,b2,b3];
  const recorder={...station('spoof-log','침수 중계 단말','기록기 회수',-38,-68,2.2,.4),legend:'유실물',readout:'위조파 기록',short:'위조 주파수 기록기'};
  const live={...station('true-beacon','수면 아래 원본 신호','원본 파형 복구',0,-64,2.2,0),legend:'원본',readout:'위상 반전',kind:'wheel'};
  const jack=carrier(0,32);

  const blocks=[
    barrier('obelisk-nw',-56,-56,9,9,32),
    barrier('obelisk-ne',56,-56,9,9,32),
    barrier('obelisk-w',-64,-12,9,9,30),
    barrier('obelisk-e',64,-12,9,9,30),
    barrier('obelisk-n',0,-86,14,10,34),
  ];

  return {
    unbaked:true,landscape:'mirror-sea',ranges:[null,null],atStart:'a',inscription:'SPOOF　／　PATCHWORK',
    limits:{x:98,z:108,ceiling:80},start:{x:0,z:76},floor:()=>-3.8,tide:()=>-4.0,
    blocks,sites:[...beacons,recorder,live,jack],
    savedRoutes:{'58bnqd':[0,1,5,6,7,8,9]},optional:recorder,
    decks:[
      hull(0,62,36,46),
      hull(0,-22,138,132),
      hull(0,-80,68,24),
    ],
    look:{direction:[-.38,.36,-.85],key:0xc2d5ff,ground:0x101829,fog:0x1f2b42},
    checkpoints:[carrierSave(jack)],
    bounties:{glm:36000,kimi:36000},
    enemies:{...watchFrames,
      glm:rivalSpec('지엘엠 · 저격 교란기','rival-glm',16200,1750,[4,1,1.16,2],{frontGuard:.53,customDuel:true,speed:29.4,range:62,cooldown:[1.72,1.25]}),
      kimi:rivalSpec('키미 · 초고속 협공기','rival-kimi',15400,1650,[4,1,1.19,2],{frontGuard:.55,customDuel:true,speed:34.2,range:44,cooldown:[1.57,1.08]}),
    },
    steps:[
      {...delay(3.0,'월광 거울 해역 진입'),observe:true},
      {
        kind:'use',id:'scan-beacons',label:'위조 비콘 3기 역추적 스캔',
        choices:s=>beacons.filter(b=>!s.scannedBeacons?.has(b.id)),
        start(r,s){
          s.scannedBeacons=new Set();
          r.spawnFlight({id:'mirror-scouts',units:[
            flight('ms-1','drone',-36,-42,20),
            flight('ms-2','drone',36,-42,20),
          ]});
        },
        perform(r,s,o){
          s.scannedBeacons.add(o.id);
          s.flash={text:`위조 비콘 ${s.scannedBeacons.size} / 3 역추적`,until:r.time+2.2};
          return s.scannedBeacons.size>=beacons.length;
        }
      },
      patrol('mirror-relay','세 비콘을 잇는 중계 편대 격파',[
        ['cutter',-48,-54,16],['keeper',24,-45,11],['marshal',0,-71],['cutter',48,10,19]
      ]),
      control(live),
      patrol('mirror-reverse','귀환로를 봉쇄한 위조 편대 격파',[
        ['keeper',-38,1,8],['cutter',0,-27,23],['keeper',40,-1,10],['marshal',0,26]
      ]),
      rendezvous(jack,'dock'),
      wave('mirror-ambush',[
        flight('glm','glm',-42,-56,22),
        flight('kimi','kimi',42,-44,18),
      ],'지엘엠 & 키미 2:1 매복 돌파','b'),
      {...delay(4.4,'위조 주파수 해독','d'),radioWait:true,observe:true},
      {...delay(3.2,'패치워크 돔 항로 승인','e'),radioWait:true,observe:true},
    ],
    init(r,s){
      s.scannedBeacons=new Set();
      s.grokCalled=false;
    },
    pilot,
    hint(r,s){
      if(s.step?.id==='scan-beacons')return {text:`거울 해역 · 위조 비콘 ${s.scannedBeacons?.size??0}/3 스캔`,color:'#9ee8ff'};
      if(s.step?.site===live)return {text:'세 신호 일치　·　수면 아래 원본 복구',color:'#91f8de'};
      if(s.step?.id==='mirror-ambush'){
        const solo=r.units.find(u=>u.alone&&u.hp>0);
        return {text:solo?(solo.id==='glm'?'지엘엠　·　저격 간격 단축':'키미　·　연속 돌진 주의'):'지엘엠 저격　·　키미 접근',color:'#ffd08a'};
      }
      return null;
    }
  };
}
