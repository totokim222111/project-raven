import {tread,advanceFeet,releaseFront,advanceFront,frontReadout} from '../footfall.mjs';
import {legPose} from '../camel-layout.mjs';
export const SCALE=.405;
import {barrier,flight,hull,station,delay} from '../routing.mjs';
import {clearWay,pilotSpec} from '../rival-flight.mjs';
import {openBoss} from '../boss-combat.mjs';
import {enemies} from '../../content/stages.mjs';
import {bearing,center,clamp,distance,horizontal,wrap} from '../../engine/space.mjs';

export const C02_ID='c02-camel';
export const C02_ORIGIN={x:0,z:-46};
export const C02_LEGS=[
  {id:'c02-leg-fl',name:'C-02 좌전방 현가장갑',key:'fl',ox:-17,oz:16},
  {id:'c02-leg-fr',name:'C-02 우전방 현가장갑',key:'fr',ox:17,oz:16},
  {id:'c02-leg-rl',name:'C-02 좌후방 현가장갑',key:'rl',ox:-18,oz:-15},
  {id:'c02-leg-rr',name:'C-02 우후방 현가장갑',key:'rr',ox:18,oz:-15},
];

const PATTERNS={
  cryoSalvo:{name:'혹한 다연장 빙결 미사일',kind:'barrage',windup:.96,freeze:.32,recovery:1.55,announcedDamage:2050},
  frostBeam:{name:'빙결 주포 관통광',kind:'plasma',windup:1.05,freeze:.35,recovery:1.70,announcedDamage:2450},
  blizzard:{name:'극지 폭설 충격파',kind:'ring',windup:1.22,freeze:.40,recovery:1.80,announcedDamage:2250},
};
const order=['cryoSalvo','frostBeam','cryoSalvo','blizzard','frostBeam'];

function aimLead(r,u,speed,fraction){
  const a=r.actor,p=center(a),v=a.travelVelocity??{x:0,y:0,z:0};
  const t=speed>0?Math.min(.9,distance(center(u),p)/speed):0;
  return {x:p.x+v.x*t*fraction,y:p.y+v.y*t*fraction,z:p.z+v.z*t*fraction};
}
function startAttack(r,u,key){
  const spec=PATTERNS[key];
  const point=aimLead(r,u,key==='cryoSalvo'?76:116,.46);
  const at=r.time+spec.windup,tracksUntil=at-spec.freeze;
  const attack={key,weapon:{name:spec.name,kind:spec.kind},point,yaw:bearing(u,r.actor),at,tracksUntil,
    phase:u.coreOpen?2:1,received:0,recovery:spec.recovery};
  u.duelCombat={attack};
  u.attackWarningUntil=Math.max(u.attackWarningUntil??0,at);
  r.emit('warning',{id:u.id,kind:spec.kind,name:spec.name,pos:center(u),windup:spec.windup,phase:attack.phase,
    announcedDamage:spec.announcedDamage,aimFreeze:spec.freeze,arsenal:true});
  return attack;
}
function releaseAttack(r,u,attack){
  const origin={x:u.x,y:u.y+18,z:u.z},a=r.actor,p2=attack.phase>=2;
  const {key,point}=attack;
  if(key==='cryoSalvo'){
    const count=p2?14:10;
    const baseYaw=bearing(origin,point),basePitch=Math.atan2(point.y-origin.y,Math.max(1,horizontal(origin,point)));
    const weapon={kind:'barrage',name:attack.weapon.name,turnRate:(p2?64:56)*Math.PI/180,ignition:.15,
      guidanceSeconds:2.4,terminalDistance:14,trackingRange:p2?140:124,maxTurnAngle:p2?68:60,seekerFov:84};
    for(let i=0;i<count;i++){
      const half=count/2,side=i<half?-1:1,rank=i%half;
      const yaw=baseYaw+side*(.22+rank*.11),pitch=clamp(basePitch+.14+(rank%3)*.07,-.38,.72);
      const dir={x:Math.sin(yaw)*Math.cos(pitch),y:Math.sin(pitch),z:-Math.cos(yaw)*Math.cos(pitch)};
      const shot=r.shot('enemy',origin,dir,p2?80:74,420,125,220,'barrage',a.id,i,0,weapon);
      Object.assign(shot,{ownerId:u.id,bossRound:'barrage',bossAttack:attack});
    }
    r.emit('bossMissile',{id:u.id,pos:origin,style:'barrage',count});
  }else if(key==='frostBeam'){
    for(const sp of [-.10,0,.10]){
      const yaw=bearing(origin,point)+sp,pitch=Math.atan2(point.y-origin.y,Math.max(1,horizontal(origin,point)));
      const dir={x:Math.sin(yaw)*Math.cos(pitch),y:Math.sin(pitch),z:-Math.cos(yaw)*Math.cos(pitch)};
      const shot=r.shot('enemy',origin,dir,124,p2?860:720,200,250,'plasma',a.id,0,6.6,{kind:'plasma',name:attack.weapon.name});
      Object.assign(shot,{ownerId:u.id,bossRound:'plasma',bossAttack:attack});
    }
    r.emit('bossFire',{id:u.id,kind:'plasma',pos:origin});
  }else if(key==='blizzard'){
    releaseFront(r,u,attack,true);
  }
  openBoss(r,u,'recovery',attack.recovery);
}

function pilot(r,u,dt){
  const s=r.route;
  if(u.faction==='ally'){
    const boss=r.units.find(v=>v.id===C02_ID&&v.hp>0&&!v.departed);
    const anchor=boss??r.actor;
    const offset=u.id==='ally-llama'?0:Math.PI;
    u.orbitAngle=(u.orbitAngle??offset)+dt*.62;
    const tx=anchor.x+Math.sin(u.orbitAngle)*50,tz=anchor.z+Math.cos(u.orbitAngle)*50;
    u.vx=clamp((tx-u.x)*1.8,-24,24);u.vz=clamp((tz-u.z)*1.8,-24,24);
    u.x+=u.vx*dt;u.z+=u.vz*dt;
    u.y=clamp((u.y??18)+(clearWay(r,u,20+Math.sin(r.time*1.3+offset)*4,{aside:false}).y-(u.y??18))*Math.min(1,dt*3),8,46);
    u.yaw=bearing(u,anchor);
    if(boss){
      u.supportAt??=(r.time+2.2);
      if(r.time>=u.supportAt){
        u.supportAt=r.time+2.5;
        const leg=r.units.find(v=>v.id.startsWith('c02-leg-')&&v.hp>0&&!v.departed);
        const focus=leg??boss;
        const from=center(u),to=center(focus),d=Math.max(1,distance(from,to));
        r.shot('player',from,{x:(to.x-from.x)/d,y:(to.y-from.y)/d,z:(to.z-from.z)/d},116,250,80,220,'plasma',focus.id,0,3.2,{kind:'plasma',name:'합동 지원 사격'});
      }
    }
    return true;
  }
  if(u.id.startsWith('c02-leg-')){
    const boss=r.units.find(v=>v.id===C02_ID);
    const def=C02_LEGS.find(o=>o.id===u.id);
    if(boss&&def){
      const c=Math.cos(boss.yaw),sn=Math.sin(boss.yaw);
      const {knee,ankle}=legPose({...boss,broken:new Set(C02_LEGS.filter(l=>s.brokenLegs?.has(l.id)).map(l=>l.key))},def.key);
      const dx=(knee.across+ankle.across)*.5*SCALE,dz=-(knee.along+ankle.along)*.5*SCALE;
      u.x=boss.x+dx*c-dz*sn;
      u.z=boss.z+dx*sn+dz*c;
      u.y=(knee.up+ankle.up)*.5*SCALE-u.center;u.vx=u.vy=u.vz=0;
      if(boss.hp<=0&&u.hp>0)u.hp=0;
    }
    return true;
  }
  if(u.id!==C02_ID)return false;

  if(u.gait==null)u.yaw=2.68;
  const face=bearing(u,r.actor);
  const turn=clamp(wrap(face-u.yaw),-.58*dt,.58*dt);u.yaw=wrap(u.yaw+turn);
  const dist=horizontal(u,r.actor);
  const walk=u.stagger>0||u.duelCombat?.attack?0:dist>66?5.4:dist<34?-2.0:1.8;
  u.vx=Math.sin(u.yaw)*walk;u.vz=-Math.cos(u.yaw)*walk;
  u.x=clamp(u.x+u.vx*dt,-44,44);u.z=clamp(u.z+u.vz*dt,-70,12);
  u.y=0;u.grounded=true;
  tread(u,walk,turn,dt,{cycle:12.5,span:19,pace:24});

  // Destructible suspension legs -> massive shock damage + stagger + core hatch exposure!
  s.brokenLegs??=new Set();
  for(const def of C02_LEGS){
    const leg=r.units.find(v=>v.id===def.id);
    if(leg&&leg.hp<=0&&!s.brokenLegs.has(def.id)){
      s.brokenLegs.add(def.id);
      u.hp=Math.max(1,u.hp-7000);
      u.duelCombat=null;
      u.stagger=Math.max(u.stagger??0,4.8);
      u.crouch=Math.min(10,(u.crouch??0)+2.2);
      openBoss(r,u,'acs',4.8);
      r.emit('stagger',{id:u.id,pos:center(u),part:def.id});
      s.flash={text:`${def.name} 파괴! C-02 차체 붕괴 · 스태거!`,until:r.time+2.8};
    }
  }

  advanceFeet(r,u,s.brokenLegs,SCALE);
  const p2=u.hp<u.maxHp*.55||s.brokenLegs.size>=2;
  u.coreOpen=p2;
  if(p2&&!s.p2Called){
    s.p2Called=true;
    if(r.stage.radio['s18-d'])r.radio('s18-d');
    r.spawnFlight({id:'c02-escorts',units:[
      flight('c02-e1','drone',u.x-30,u.z+20,28),
      flight('c02-e2','drone',u.x+30,u.z+20,28),
    ]});
  }
  if(!s.gemCalled&&s.elapsed>8&&s.step?.id==='c02-raid'){
    s.gemCalled=true;
    if(r.stage.radio['s18-c'])r.radio('s18-c');
  }

  if(u.stagger>0||u.recoil>0){
    if(u.duelCombat?.attack)u.duelCombat=null;
    return true;
  }
  const attack=u.duelCombat?.attack;
  if(attack){
    if(r.time<=attack.tracksUntil)attack.point=aimLead(r,u,attack.key==='cryoSalvo'?76:116,.46);
    if(r.time>=attack.at){
      u.duelCombat=null;
      releaseAttack(r,u,attack);
      u.nextPattern=r.time+(p2?2.03:2.94);
    }
    return true;
  }
  u.nextPattern??=r.time+2.3;
  if(r.time>=u.nextPattern){
    const idx=(u.patternIdx??0)%order.length;
    u.patternIdx=idx+1;
    startAttack(r,u,order[idx]);
  }
  return true;
}

export function operation(){
  const cryoShard={...station('cryo-shard','동결 낙하 함체','빙결 코어 회수',-46,-74,2.2,.4),legend:'유실물',readout:'빙결 코어',short:'빙결 노심 코어 조각'};

  const blocks=[
    barrier('glacier-nw',-60,-58,12,12,24),
    barrier('glacier-ne',60,-58,12,12,24),
    barrier('glacier-sw',-58,12,12,12,20),
    barrier('glacier-se',58,12,12,12,20),
    barrier('fort-wall-n',0,-94,72,10,22),
  ];

  const resolveBranch=(run)=>{
    if(run.branch)return run.branch;
    const saved=run.campaignProfile?.altBranchesCleared??[];
    if(saved.includes('act3-doseon-trace'))return 'act3-doseon-trace';
    if(saved.includes('act3-sovereign')&&!saved.includes('act3-frontier'))return 'act3-sovereign';
    return 'act3-frontier';
  };

  return {
    unbaked:true,landscape:'camel-snowfield',ranges:[null,null],atStart:'a',inscription:'C-02　／　ACT3 CLEAR',
    resolveBranch,
    limits:{x:104,z:114,ceiling:86},start:{x:0,z:82},floor:()=>-3.8,tide:()=>-4.2,
    blocks,sites:[cryoShard],optional:cryoShard,
    decks:[
      hull(0,68,44,44),
      hull(0,-24,148,142),
      hull(0,-88,80,24),
    ],
    look:{direction:[-.50,.46,-.73],key:0xdcecff,ground:0x233040,fog:0x869db4},
    // Old sorties recorded the tender as leg 1. Keep its anchor for retries.
    savedRoutes:{'193urlr':[0,1,1]},
    checkpoints:[{id:'anchor-sherpa',beforeWave:'c02-raid',x:0,z:58,yaw:0,height:0,name:'극지 전선'}],
    bounties:{c02Boss:80000,c02Leg:7500},
    enemies:{
      c02Boss:{...enemies.bulwark,fieldModel:true,customDuel:true,giant:true,name:'C-02 다큰낙타-Ω',model:'spider',hp:68000,stability:4200,speed:8,range:100,radius:13,center:24,
        boss:{patterns:{},phases:[{at:1,rotation:[]}]}},
      c02Leg:{...enemies.spam,fieldModel:true,name:'C-02 현가장갑 관절',model:'bulwark',hp:7200,stability:1500,speed:0,range:0,radius:4.5,center:3.5,boss:null},
      allyLlama:pilotSpec('라마 · 오픈 소버린 [동맹]','rival-llama',36000,2800,[2,2,1,2],{speed:24,range:60}),
      allyGemini:pilotSpec('제미니 · 더블 스텔라 [동맹]','rival-gem-neon',36000,2800,[2,2,1,2],{speed:26,range:62}),
      allyClova:pilotSpec('하이퍼클로바 · 방패 호위 [동맹]','rival-hyperclova',40000,3200,[2,2,1,2],{speed:22,range:56}),
    },
    steps:[
      {...delay(3.0,'북부 극지 설원 전선 진입'),observe:true},
      {
        kind:'flight',id:'c02-raid',label:'이동 요새 C-02 다큰낙타-Ω 격파',line:'b',
        units:[
          flight(C02_ID,'c02Boss',C02_ORIGIN.x,C02_ORIGIN.z,0),
          ...C02_LEGS.map(o=>flight(o.id,'c02Leg',C02_ORIGIN.x+o.ox,C02_ORIGIN.z+o.oz,3.5)),
        ],
        start(r,s){
          const secondAlly=s.branch==='act3-sovereign'
            ?{id:'ally-clova',type:'allyClova',x:38,z:32,y:18,altitude:18,faction:'ally'}
            :{id:'ally-gemini',type:'allyGemini',x:38,z:32,y:18,altitude:18,faction:'ally'};
          const units=[
            {id:'ally-llama',type:'allyLlama',x:-38,z:32,y:18,altitude:18,faction:'ally'},
            secondAlly,
          ].filter(ally=>!r.units.some(u=>u.id===ally.id));
          if(units.length)r.spawnFlight({id:'act3-allies',units});
        },
        test(r){
          const boss=r.units.find(u=>u.id===C02_ID);
          return Boolean(boss&&boss.hp<=0);
        }
      },
      {...delay(4.6,'아스트라 6.3 각성 예고','e'),radioWait:true,observe:true},
      {...delay(3.6,'3막 완결 승인','f'),radioWait:true,observe:true},
    ],
    init(r,s){
      s.brokenLegs=new Set();s.p2Called=false;s.gemCalled=false;
    },
    tick(r,s){
      if(s.step?.id==='c02-raid'){
        const boss=r.units.find(u=>u.id===C02_ID);
        advanceFront(r,s,boss);
        if(boss&&boss.hp<=0){
          for(const def of C02_LEGS){
            const leg=r.units.find(v=>v.id===def.id);
            if(leg&&leg.hp>0)leg.hp=0;
          }
          for(const u of r.units)if(u.faction!=='ally'&&u.hp>0)u.departed=true;
        }
      }
    },
    damage(r,u,value,info){
      if(u.id!==C02_ID||info.by!=='player')return value;
      if(u.stagger>0)return value;
      // Slab armour closes during the return stroke. A broken pair of
      // suspension joints leaves the core exposed for the rest of the fight.
      if(u.coreOpen){
        if((r.route.brokenLegs?.size??0)>=2||u.bossOpeningUntil>r.time)return value;
        info.impact*=.81;
        return value*.54;
      }
      const joints=r.route.brokenLegs?.size??0;
      if(u.bossOpeningUntil>r.time)return value*.85;
      info.impact*=.66;
      return value*(joints?.64:.34);
    },
    pilot,
    hint(r,s){
      if(s.step?.id==='c02-raid'){
        const boss=r.units.find(u=>u.id===C02_ID);
        const warning=frontReadout(r,s,boss);
        if(warning)return warning;
        if(boss?.stagger>0)return {text:'자세 붕괴　·　노심 노출 '+boss.stagger.toFixed(1)+'초',color:'#9bf7e4'};
        const broken=s.brokenLegs?.size??0;
        const tag=s.p2Called?'등부 코어 노출!':'현가장갑 파괴 '+broken+'/2';
        return {text:`C-02 다큰낙타-Ω 합동 교전 · ${tag}`,color:'#9ef0ff'};
      }
      return null;
    }
  };
}
