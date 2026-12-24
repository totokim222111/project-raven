import {barrier,flight,hull,station,wave,delay,control} from '../routing.mjs';
import {pilotSpec} from '../rival-flight.mjs';
import {tread,advanceFeet,releaseFront,advanceFront,frontReadout} from '../footfall.mjs';
import {followBearing} from '../c01-hull.mjs';
import {outlet,worldLink,foreTilt,magnification} from '../widow-layout.mjs';
import {openBoss} from '../boss-combat.mjs';
import {enemies} from '../../content/stages.mjs';
import {bearing,center,clamp,distance,horizontal,wrap} from '../../engine/space.mjs';

export const C01_ID='c01-boss';
export const C01_ORIGIN={x:0,z:-42};
export const LEG_OFFSETS=[
  {id:'c01-leg-fl',name:'C-01 좌전방 냉각각',leg:'L1',ox:-15,oz:14},
  {id:'c01-leg-fr',name:'C-01 우전방 냉각각',leg:'R1',ox:15,oz:14},
  {id:'c01-leg-rl',name:'C-01 좌후방 냉각각',leg:'L4',ox:-16,oz:-13},
  {id:'c01-leg-rr',name:'C-01 우후방 냉각각',leg:'R4',ox:16,oz:-13},
];

const PATTERNS={
  barrage:{name:'소각로 다연장 탄막',kind:'barrage',windup:.95,freeze:.32,recovery:1.55,announcedDamage:1950},
  beam:{name:'주 노심 소각 광선',kind:'plasma',windup:1.05,freeze:.35,recovery:1.75,announcedDamage:2400},
  storm:{name:'과열 슬래그 폭풍',kind:'ring',windup:1.25,freeze:.42,recovery:1.85,announcedDamage:2200},
};
const order=['barrage','beam','barrage','storm','beam'];

function aimLead(r,u,speed,fraction){
  const a=r.actor,p=center(a),v=a.travelVelocity??{x:0,y:0,z:0};
  const t=speed>0?Math.min(.9,distance(center(u),p)/speed):0;
  return {x:p.x+v.x*t*fraction,y:p.y+v.y*t*fraction,z:p.z+v.z*t*fraction};
}
function startAttack(r,u,key){
  const spec=PATTERNS[key];
  const point=aimLead(r,u,key==='barrage'?74:112,.45);
  const at=r.time+spec.windup,tracksUntil=at-spec.freeze;
  const attack={key,weapon:{name:spec.name,kind:spec.kind},point,yaw:bearing(u,r.actor),at,tracksUntil,
    phase:u.hatchOpen?2:1,received:0,recovery:spec.recovery};
  u.duelCombat={attack};
  u.attackWarningUntil=Math.max(u.attackWarningUntil??0,at);
  r.emit('warning',{id:u.id,kind:spec.kind,name:spec.name,pos:center(u),windup:spec.windup,phase:attack.phase,
    announcedDamage:spec.announcedDamage,aimFreeze:spec.freeze,arsenal:true});
  return attack;
}
function releaseAttack(r,u,attack){
  const origin=attack.key==='beam'?worldLink(u,r.route.brokenLegs,{x:0,y:21.58,z:21.6}):{x:u.x,y:u.y+15,z:u.z};
  const a=r.actor,p2=attack.phase>=2;
  const {key,point}=attack;
  if(key==='barrage'){
    const count=p2?14:10;
    u.volleyTime=r.time;
    const flash=outlet(u,r.route.brokenLegs,1,0);
    const weapon={kind:'barrage',name:attack.weapon.name,turnRate:(p2?62:56)*Math.PI/180,ignition:.16,
      guidanceSeconds:2.4,terminalDistance:14,trackingRange:p2?136:122,maxTurnAngle:p2?66:58,seekerFov:84};
    for(let i=0;i<count;i++){
      const half=count/2,side=i<half?-1:1,rank=i%half;
      const port=outlet(u,r.route.brokenLegs,side,rank);
      const baseYaw=bearing(port,point),basePitch=Math.atan2(point.y-port.y,Math.max(1,horizontal(port,point)));
      const yaw=baseYaw+side*(.22+rank*.11),pitch=clamp(basePitch+.14+(rank%3)*.07,-.38,.72);
      const dir={x:Math.sin(yaw)*Math.cos(pitch),y:Math.sin(pitch),z:-Math.cos(yaw)*Math.cos(pitch)};
      const shot=r.shot('enemy',port,dir,p2?78:72,410,120,215,'barrage',a.id,i,0,weapon);
      Object.assign(shot,{ownerId:u.id,bossRound:'barrage',bossAttack:attack});
    }
    r.emit('bossMissile',{id:u.id,pos:flash,style:'barrage',count});
  }else if(key==='beam'){
    for(const sp of [-.10,0,.10]){
      const yaw=bearing(origin,point)+sp;
      const pitch=Math.atan2(point.y-origin.y,Math.max(1,horizontal(origin,point)));
      const dir={x:Math.sin(yaw)*Math.cos(pitch),y:Math.sin(pitch),z:-Math.cos(yaw)*Math.cos(pitch)};
      const shot=r.shot('enemy',origin,dir,118,p2?820:690,190,240,'plasma',a.id,0,6.4,{kind:'plasma',name:attack.weapon.name});
      Object.assign(shot,{ownerId:u.id,bossRound:'plasma',bossAttack:attack});
    }
    r.emit('bossFire',{id:u.id,kind:'plasma',pos:origin});
  }else if(key==='storm'){
    releaseFront(r,u,attack,false);
  }
  openBoss(r,u,'recovery',attack.recovery);
}

function pilot(r,u,dt){
  const s=r.route;
  if(u.faction==='ally'){
    // Ally ace (Gemini for Frontier / Llama for Sovereign) orbits C-01 and provides real fire support
    const boss=r.units.find(v=>v.id===C01_ID&&v.hp>0&&!v.departed);
    const anchor=boss??r.actor;
    u.orbitAngle=(u.orbitAngle??.6)+dt*.68;
    const tx=anchor.x+Math.sin(u.orbitAngle)*46,tz=anchor.z+Math.cos(u.orbitAngle)*46;
    const dx=tx-u.x,dz=tz-u.z;
    u.vx=clamp(dx*1.8,-24,24);u.vz=clamp(dz*1.8,-24,24);
    u.x+=u.vx*dt;u.z+=u.vz*dt;
    u.y=clamp((u.y??18)+(20+Math.sin(r.time*1.4)*4-(u.y??18))*Math.min(1,dt*3),8,38);
    u.yaw=bearing(u,anchor);
    if(boss){
      u.supportAt=(u.supportAt??(r.time+2.2));
      if(r.time>=u.supportAt){
        u.supportAt=r.time+2.4;
        // Prefer targeting intact leg joints first to help the player break them
        const leg=r.units.find(v=>v.id.startsWith('c01-leg-')&&v.hp>0&&!v.departed);
        const focus=leg??boss;
        const from=center(u),to=center(focus);
        const d=Math.max(1,distance(from,to));
        const dir={x:(to.x-from.x)/d,y:(to.y-from.y)/d,z:(to.z-from.z)/d};
        r.shot('player',from,dir,115,240,75,210,'plasma',focus.id,0,3.2,{kind:'plasma',name:'동맹 지원 사격'});
      }
    }
    return true;
  }
  if(u.id.startsWith('c01-leg-')){
    // Sync each destructible cooling leg joint around the C-01 spider body
    const boss=r.units.find(v=>v.id===C01_ID);
    const def=LEG_OFFSETS.find(o=>o.id===u.id);
    if(boss&&def){
      const pad=boss.pads?.[def.leg];
      const front=def.leg.endsWith('1'),sign=def.leg.startsWith('L')?1:-1;
      const joint=pad?followBearing(boss,foreTilt(s.brokenLegs),pad,def.leg,magnification):
        worldLink(boss,s.brokenLegs,{x:sign*(front?26.65938:24.73054),y:front?36:32,z:front?25.9786:-28.02317});
      u.x=joint.x;u.z=joint.z;u.y=joint.y-u.center;u.vx=u.vy=u.vz=0;
      if(boss.hp<=0&&u.hp>0)u.hp=0;
    }
    return true;
  }
  if(u.id!==C01_ID)return false;

  // Giant Incinerator C-01 slow menacing rotation, stride, and 2-phase combat
  if(u.gait==null)u.yaw=Math.PI;
  const face=bearing(u,r.actor);
  const turn=clamp(wrap(face-u.yaw),-.65*dt,.65*dt);u.yaw=wrap(u.yaw+turn);
  const dist=horizontal(u,r.actor);
  const walk=u.stagger>0||u.duelCombat?.attack?0:dist>62?5.2:dist<30?-2.4:1.6;
  u.vx=Math.sin(u.yaw)*walk;u.vz=-Math.cos(u.yaw)*walk;
  u.x=clamp(u.x+u.vx*dt,-42,42);u.z=clamp(u.z+u.vz*dt,-68,14);
  u.y=0;u.grounded=true;
  tread(u,walk,turn,dt,{cycle:12,span:70,pace:64});

  // Detect freshly broken leg joints -> massive stagger + shock damage to C-01!
  s.brokenLegs??=new Set();
  for(const def of LEG_OFFSETS){
    const leg=r.units.find(v=>v.id===def.id);
    if(leg&&leg.hp<=0&&!s.brokenLegs.has(def.id)){
      s.brokenLegs.add(def.id);
      u.hp=Math.max(1,u.hp-5500);
      u.duelCombat=null;
      u.stagger=Math.max(u.stagger??0,4.5);
      u.crouch=Math.min(12,(u.crouch??0)+2.5);u.center=34-u.crouch;
      openBoss(r,u,'acs',4.5);
      r.emit('stagger',{id:u.id,pos:center(u),part:def.id});
      s.flash={text:`${def.name} 파괴! C-01 스태거 노출!`,until:r.time+2.8};
    }
  }

  advanceFeet(r,u,s.brokenLegs);
  // Phase 2 overdrive at 50% HP: Silverhand warning + escort drone drop
  const p2=u.hp<u.maxHp*.5||s.brokenLegs.size>=2;
  u.hatchOpen=p2;
  if(p2&&!s.p2Triggered){
    s.p2Triggered=true;
    if(r.stage.radio['s12-d'])r.radio('s12-d');
    r.spawnFlight({id:'c01-escorts',units:[
      flight('c01-e1','drone',u.x-28,u.z+18,28),
      flight('c01-e2','drone',u.x+28,u.z+18,28),
      flight('c01-e3','drone',u.x,u.z-24,32),
    ]});
  }

  if(u.stagger>0||u.recoil>0){
    if(u.duelCombat?.attack)u.duelCombat=null;
    return true;
  }
  const attack=u.duelCombat?.attack;
  if(attack){
    if(r.time<=attack.tracksUntil)attack.point=aimLead(r,u,attack.key==='barrage'?74:112,.45);
    if(r.time>=attack.at){
      u.duelCombat=null;
      releaseAttack(r,u,attack);
      u.nextPattern=r.time+(p2?2.16:3.04);
    }
    return true;
  }
  u.nextPattern??=r.time+2.4;
  if(r.time>=u.nextPattern){
    const idx=(u.patternIdx??0)%order.length;
    u.patternIdx=idx+1;
    startAttack(r,u,order[idx]);
  }
  return true;
}

export function operation(){
  const wreckScan={...station('wreck-core','C-01 노심 잔해','제어 칩 스캔',0,-18,2.4,0),legend:'잔해 스캔',readout:'각인 확인',seconds:.58};
  const armorShard={...station('furnace-plate','북쪽 배수로 잔해','용융 장갑 회수',-44,-72,2.2,.4),legend:'유실물',readout:'용융 장갑',short:'용융 장갑 파편'};

  const blocks=[
    barrier('pillar-nw',-56,-56,12,12,24),
    barrier('pillar-ne',56,-56,12,12,24),
    barrier('pillar-sw',-56,10,12,12,22),
    barrier('pillar-se',56,10,12,12,22),
    barrier('ruin-n',0,-92,68,10,20),
  ];

  const resolveBranch=(run)=>{
    if(run.branch==='act2-sovereign'||run.branch==='act2-frontier')return run.branch;
    const saved=run.campaignProfile?.altBranchesCleared??[];
    if(saved.includes('act2-sovereign')&&!saved.includes('act2-frontier'))return 'act2-sovereign';
    return 'act2-frontier';
  };

  const stepsFor=(run,branch)=>{
    const sov=branch==='act2-sovereign';
    return [
      {...delay(3.0,'국경 냉각 광장 진입'),observe:true},
      {
        kind:'flight',id:'c01-raid',label:'거대 소각 병기 C-01 격파',line:sov?'c':'b',
        units:[
          flight(C01_ID,'c01Boss',C01_ORIGIN.x,C01_ORIGIN.z,0),
          ...LEG_OFFSETS.map(o=>flight(o.id,'c01Leg',C01_ORIGIN.x+o.ox,C01_ORIGIN.z+o.oz,3.2)),
        ],
        start(r,s){
          const allyId=sov?'ally-llama':'ally-gemini';
          // A restored pre-wave checkpoint already includes the escort.
          if(r.units.some(u=>u.id===allyId))return;
          const allyType=sov?'allyLlama':'allyGemini';
          r.spawnFlight({id:'act2-ally',units:[{
            id:allyId,type:allyType,x:sov?-36:36,z:34,y:18,altitude:18,faction:'ally'
          }]});
        },
        test(r){
          const boss=r.units.find(u=>u.id===C01_ID);
          return Boolean(boss&&boss.hp<=0);
        }
      },
      control(wreckScan,'e'),
      {...delay(4.6,'동맹 교신 확인',sov?'g':'f'),radioWait:true,observe:true},
      {...delay(3.6,'2막 완결 보고','h'),radioWait:true,observe:true},
    ];
  };

  return {
    unbaked:true,landscape:'incinerator-plaza',ranges:[null,null],atStart:'a',inscription:'DOSEON-CTRL-0316',
    resolveBranch,stepsFor,
    limits:{x:102,z:112,ceiling:84},start:{x:0,z:82},floor:()=>-3.8,tide:()=>-4.2,
    blocks,sites:[wreckScan,armorShard],optional:armorShard,
    decks:[
      hull(0,68,42,42),
      hull(0,-24,142,138),
      hull(0,-86,78,24),
    ],
    look:{direction:[-.52,.36,-.77],key:0xffb882,ground:0x231614,fog:0x4b2b22},
    // Old sorties recorded the tender as leg 1. Keep its anchor for retries.
    savedRoutes:{'u6p8v4':[0,1,1]},
    checkpoints:[{id:'anchor-sherpa',beforeWave:'c01-raid',x:0,z:60,yaw:0,height:0,name:'소각 광장'}],
    bounties:{c01Boss:68000,c01Leg:6000},
    enemies:{
      c01Boss:{...enemies.spider,fieldModel:true,customDuel:true,giant:true,name:'C-01 가비지 소각로',model:'spider',hp:54000,stability:3800,speed:8,range:95,radius:21.5,center:34,
        boss:{patterns:{},phases:[{at:1,rotation:[]}]}},
      c01Leg:{...enemies.spam,fieldModel:true,name:'C-01 냉각각 관절',model:'bulwark',hp:6200,stability:1400,speed:0,range:0,radius:5.8,center:3.5,boss:null},
      allyGemini:pilotSpec('제미니 · 더블 스텔라 [동맹]','rival-gem-neon',32000,2600,[2,2,1,2],{speed:26,range:60}),
      allyLlama:pilotSpec('라마 · 오픈 소버린 [동맹]','rival-llama',34000,2800,[2,2,1,2],{speed:24,range:58}),
    },
    steps:stepsFor({},'act2-frontier'),
    init(r,s){
      s.brokenLegs=new Set();
      s.p2Triggered=false;
    },
    tick(r,s){
      // Ensure C-01 wave completes as soon as the main C-01 core body is destroyed (even if legs remain)
      if(s.step?.id==='c01-raid'){
        const boss=r.units.find(u=>u.id===C01_ID);
        advanceFront(r,s,boss);
        if(boss&&boss.hp<=0){
          for(const def of LEG_OFFSETS){
            const leg=r.units.find(u=>u.id===def.id);
            if(leg&&leg.hp>0)leg.hp=0;
          }
        }
      }
    },
    damage(r,u,value,info){
      if(u.id!==C01_ID||info.by!=='player')return value;
      if(u.stagger>0)return value;
      // Slab armour closes during the return stroke. A broken pair of
      // suspension joints leaves the core exposed for the rest of the fight.
      if(u.hatchOpen){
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
      if(s.step?.id==='c01-raid'){
        const boss=r.units.find(u=>u.id===C01_ID);
        const warning=frontReadout(r,s,boss);
        if(warning)return warning;
        if(boss?.stagger>0)return {text:'자세 붕괴　·　노심 노출 '+boss.stagger.toFixed(1)+'초',color:'#9bf7e4'};
        const broken=s.brokenLegs?.size??0;
        return boss?.hatchOpen?{text:'소각로 개방　·　노심 집중 공격',color:'#ffca84'}:
          {text:'노심 장갑　·　냉각각 파괴 '+broken+'/2',color:'#ffaa72'};
      }
      if(s.step?.site?.id==='wreck-core'){
        return {text:'C-01 노심 잔해 접근 · 제어 칩 스캔',color:'#ffe299'};
      }
      return null;
    }
  };
}
