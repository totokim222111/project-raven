import {barrier,flight,hull,station,delay} from '../routing.mjs';
import {pilotSpec} from '../rival-flight.mjs';
import {openBoss} from '../boss-combat.mjs';
import {jepaModel} from '../jepa-kit.mjs';
import {bearing,center,clamp,distance,horizontal,wrap} from '../../engine/space.mjs';

export const SURVIVE_SECONDS=120;
export const JEPA_ID='jepa-prophet';

const PATTERNS={
  leadSalvo:{name:'선행 궤적 예측 포격',kind:'plasma',windup:.90,freeze:.26,recovery:1.35,announcedDamage:2150},
  orbitRing:{name:'월드 모델 중력 파동',kind:'ring',windup:.96,freeze:.34,recovery:1.45,announcedDamage:1850},
  mirrorVolley:{name:'예측 구체 다연장 유도탄',kind:'barrage',windup:.86,freeze:.28,recovery:1.30,announcedDamage:1900},
};
const order=['leadSalvo','mirrorVolley','leadSalvo','orbitRing'];

function fmtClock(sec){
  const s=Math.max(0,Math.ceil(sec));
  return String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0');
}

function predictivePoint(r,u,speed){
  const a=r.actor,p=center(a),v=a.travelVelocity??{x:0,y:0,z:0};
  const t=speed>0?Math.min(1.05,distance(center(u),p)/speed):0;
  return {x:p.x+v.x*t*.78,y:p.y+v.y*t*.55,z:p.z+v.z*t*.78};
}
function startAttack(r,u,key){
  const spec=PATTERNS[key];
  const point=predictivePoint(r,u,key==='mirrorVolley'?80:118);
  const at=r.time+spec.windup,tracksUntil=at-spec.freeze;
  const attack={key,weapon:{name:spec.name,kind:spec.kind},point,yaw:bearing(u,r.actor),at,tracksUntil,
    phase:1,received:0,recovery:spec.recovery};
  u.duelCombat={attack};
  u.attackWarningUntil=Math.max(u.attackWarningUntil??0,at);
  r.emit('warning',{id:u.id,kind:spec.kind,name:spec.name,pos:center(u),windup:spec.windup,phase:1,
    announcedDamage:spec.announcedDamage,aimFreeze:spec.freeze,arsenal:true});
  return attack;
}
function releaseAttack(r,u,attack){
  const origin=center(u),a=r.actor;
  const {key,point}=attack;
  if(key==='leadSalvo'){
    for(const sp of [-.14,0,.14]){
      const yaw=bearing(origin,point)+sp,pitch=Math.atan2(point.y-origin.y,Math.max(1,horizontal(origin,point)));
      const dir={x:Math.sin(yaw)*Math.cos(pitch),y:Math.sin(pitch),z:-Math.cos(yaw)*Math.cos(pitch)};
      const shot=r.shot('enemy',origin,dir,122,720,175,260,'plasma',a.id,0,5.8,{kind:'plasma',name:attack.weapon.name});
      Object.assign(shot,{ownerId:u.id,bossRound:'plasma',bossAttack:attack});
    }
    r.emit('bossFire',{id:u.id,kind:'plasma',pos:origin});
  }else if(key==='mirrorVolley'){
    const count=10;
    const baseYaw=bearing(origin,point),basePitch=Math.atan2(point.y-origin.y,Math.max(1,horizontal(origin,point)));
    const weapon={kind:'barrage',name:attack.weapon.name,turnRate:70*Math.PI/180,ignition:.14,
      guidanceSeconds:2.3,terminalDistance:13,trackingRange:126,maxTurnAngle:72,seekerFov:86};
    for(let i=0;i<count;i++){
      const half=count/2,side=i<half?-1:1,rank=i%half;
      const yaw=baseYaw+side*(.22+rank*.11),pitch=clamp(basePitch+.08+(rank%2)*.08,-.45,.68);
      const dir={x:Math.sin(yaw)*Math.cos(pitch),y:Math.sin(pitch),z:-Math.cos(yaw)*Math.cos(pitch)};
      const shot=r.shot('enemy',origin,dir,80,385,105,215,'barrage',a.id,i,0,weapon);
      Object.assign(shot,{ownerId:u.id,bossRound:'barrage',bossAttack:attack});
    }
    r.emit('bossMissile',{id:u.id,pos:origin,style:'barrage',count});
  }else if(key==='orbitRing'){
    const radius=34;
    r.emit('bossFire',{id:u.id,kind:'ring',pos:origin,radius});
    r.emit('blast',{pos:origin,radius,size:12,owner:'enemy',ownerId:u.id});
    if(distance(origin,center(a))<=radius){
      r.hit(a,1700,540,'enemy',center(a),1,'ring',origin,{bossAttack:attack},u.id);
    }
  }
  openBoss(r,u,'recovery',attack.recovery);
}

function pilot(r,u,dt){
  if(u.id!==JEPA_ID)return false;
  // JEPA hovers smoothly along a colossal high polar arc above the caldera
  u.orbit=(u.orbit??0)+dt*.38;
  const tx=Math.sin(u.orbit)*44,tz=-28+Math.cos(u.orbit)*34;
  u.vx=clamp((tx-u.x)*1.4,-18,18);
  u.vz=clamp((tz-u.z)*1.4,-18,18);
  u.x+=u.vx*dt;u.z+=u.vz*dt;
  u.y=clamp((u.y??26)+(26+Math.sin(r.time*.9)*5-(u.y??26))*Math.min(1,dt*2.4),16,42);
  const face=bearing(u,r.actor);
  u.yaw=wrap(u.yaw+clamp(wrap(face-u.yaw),-2.4*dt,2.4*dt));

  if(u.stagger>0||u.recoil>0){
    if(u.duelCombat?.attack)u.duelCombat=null;
    return true;
  }
  const attack=u.duelCombat?.attack;
  if(attack){
    if(r.time<=attack.tracksUntil)attack.point=predictivePoint(r,u,attack.key==='mirrorVolley'?80:118);
    if(r.time>=attack.at){
      u.duelCombat=null;
      releaseAttack(r,u,attack);
      u.nextPattern=r.time+2.85;
    }
    return true;
  }
  if(r.time>=(u.nextPattern??=r.time+2.2)){
    const idx=(u.patternIdx??0)%order.length;
    u.patternIdx=idx+1;
    startAttack(r,u,order[idx]);
  }
  return true;
}

export function operation(){
  const polarCore={...station('polar-core','동결 관측 비콘','관측 코어 회수',-44,-46,2.2,.5),legend:'유실물',readout:'궤적 코어',short:'동결 궤적 관측 코어'};

  const blocks=[
    barrier('ice-pillar-nw',-56,-56,12,12,24),
    barrier('ice-pillar-ne',56,-56,12,12,24),
    barrier('ice-pillar-sw',-54,14,11,11,20),
    barrier('ice-pillar-se',54,14,11,11,20),
    barrier('cooling-ruin-n',0,-90,46,12,30),
  ];

  return {
    unbaked:true,landscape:'polar-caldera',ranges:[null,null],atStart:'a',inscription:'JEPA　／　WORLD-MODEL',
    limits:{x:102,z:112,ceiling:86},start:{x:0,z:80},floor:()=>-3.8,tide:()=>-4.2,
    blocks,sites:[polarCore],optional:polarCore,
    decks:[
      hull(0,66,40,44),
      hull(0,-24,146,138),
      hull(0,-84,78,24),
    ],
    look:{direction:[-.46,.54,-.70],key:0xedf4ff,ground:0x2b3646,fog:0x9eb2c6},
    checkpoints:[],
    // This survival encounter is entered by a timer, outside the wave list.
    briefUnits:[{id:JEPA_ID,type:'jepa'}],
    bounties:{jepa:70000},
    enemies:{
      jepa:pilotSpec('제파 · 월드 모델 구체',jepaModel,42000,3200,[4,2.4,.85,2.4],{customDuel:true,fieldModel:true,speed:22,range:74,radius:11,center:12})
    },
    steps:[
      {...delay(3.0,'극지 백색 칼데라 진입'),observe:true},
      {
        kind:'survive',id:'survive-jepa',label:'관측 데이터 전송 완료까지 120초 생존 (격파 불필요)',
        start(r,s){
          s.timer=SURVIVE_SECONDS;s.gemCalled=false;s.claudeCalled=false;s.earlyBreak=false;
          r.spawnFlight({id:'jepa-field',units:[
            flight(JEPA_ID,'jepa',0,-34,26),
            flight('pd-1','drone',-38,-22,20),
            flight('pd-2','drone',38,-22,20),
          ]});
        },
        test(r,s){
          const jepa=r.units.find(u=>u.id===JEPA_ID);
          if(jepa&&jepa.hp<=jepa.maxHp*.5){
            s.earlyBreak=true;
            s.log.receipt=true;r.zones.add('cargo');
            return true;
          }
          return (s.timer??SURVIVE_SECONDS)<=0;
        },
        leave(r){
          for(const u of r.units)if(u.faction!=='ally')u.departed=true;
        }
      },
      {...delay(4.4,'관측 데이터 해석','d'),radioWait:true,observe:true},
      {...delay(3.2,'3막 분기 작전 승인','e'),radioWait:true,observe:true},
    ],
    init(r,s){
      s.timer=null;
    },
    tick(r,s,dt){
      if(s.step?.id!=='survive-jepa')return;
      s.timer=Math.max(0,(s.timer??SURVIVE_SECONDS)-dt);
      const elapsed=SURVIVE_SECONDS-s.timer;
      if(elapsed>=20&&!s.gemCalled){s.gemCalled=true;if(r.stage.radio['s16-b'])r.radio('s16-b');}
      if(elapsed>=60&&!s.claudeCalled){s.claudeCalled=true;if(r.stage.radio['s16-c'])r.radio('s16-c');}
    },
    pilot,
    hint(r,s){
      if(s.step?.id==='survive-jepa'){
        const pct=Math.min(100,Math.round((1-(s.timer??SURVIVE_SECONDS)/SURVIVE_SECONDS)*100));
        return {text:`제파 관측 전송 ${pct}% · 남은 ${fmtClock(s.timer)} (생존 또는 50% 돌파)`,color:'#a8f2ff'};
      }
      return null;
    }
  };
}
