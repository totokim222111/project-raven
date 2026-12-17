import {enemies as units} from '../content/stages.mjs';
import {bearing,center,displayMeters,distance,horizontal,wrap} from '../engine/space.mjs';
import {directKinds} from '../engine/armament.mjs';
import {terms} from '../ui/control-terms.mjs';
import {buildArena,palettes} from './arena-venue.mjs';
import {castArsenal,releaseArsenal} from './boss-combat.mjs';
import {damageAttribute,factory,defaultPaint} from './parts.mjs';
import {trainingAvailable,trainingComplete,trainingParts,trainingReward} from './profile.mjs';
import {pilotSignals} from './season.mjs';

// DISPLAY-SCALE: the pass thresholds stay in world metres; the goal text reads cockpit metres.
const landingHeight=15,chaseNear=40,chaseAltitude=[20,30],droneAltitude=18;
const m=v=>Math.round(displayMeters(v))+'m';
export const trainingPlace='ALL-BENCH 시뮬레이션 결투장';
export const trainingArt='./assets/art/raven-arena-simulation-c.webp';
const subject=(number,name,goal,checks,opponents,min,max)=>({
  id:'tr-0'+number,code:'TR-0'+number,name,goal,checks,opponents,min,max,
  course:number<=2?'기초 훈련':number<=5?'전투 훈련':number===8?'특수 기동':'응용 훈련',
  image:'./assets/flight/programs/tr-0'+number+'.webp',
  limit:min+'~'+max+'초',part:trainingParts['tr-0'+number],
});
export const trainingSubjects=[
  subject(1,'기본 기동','표식 5곳을 EN을 관리하며 통과',
    ['90초 안에 표식 5곳 통과',terms.qb+' 3회 이상','고도 '+m(landingHeight)+' 이상 표식에 착지 1회','EN 고갈 1회 이하'],'기동 코스 · 높은 블록 1개',60,90),
  subject(2,'락온',terms.soft+' → '+terms.hard+' → 전환',
    [terms.soft+' 상태 격파 1기',terms.hard+' 좌·우 전환 각 1회 이상, 총 3회 이상',terms.hard+' 유지 격파 2기'],'비무장 표적기 5기',60,90),
  subject(3,'예고 보고 회피','레이저·근접신관·탄막 예고 읽기',
    ['공격 5회 회피 · 피격 시 해당 회만 재시도','AP 유지'],'고정 포대 1기 · 엄폐 블록 4개',18,45),
  subject(4,'충격 누적과 직격','ACS 스태거 뒤 근접 직격, 정면 실드 측면 공략',
    ['방벽기 A 스태거 1회','방벽기 A 스태거 중 근접 명중 1회','방벽기 B 정면 판정 밖 명중으로 격파'],'응축기 방벽기 2기',60,90),
  subject(5,'스캔과 속성 상성','X '+terms.scan+' → 내성·취약 읽기 → 무장 고르기',
    [terms.scan+' 1회','표적 3기 격파','각 표적의 취약 속성 피해 비율 50% 이상'],'실탄 · 폭발 · 충격(ACS) 취약 표적 각 1기',60,90),
  subject(6,'어설트 부스트 추격','AB로 거리 좁히기',
    ['어설트 부스트로 '+m(chaseNear)+' 안 접근 2회','120초 안에 도주 표적 격파'],'위조 로그인 운반기 1기 · 고도 '+Math.round(displayMeters(chaseAltitude[0]))+'~'+m(chaseAltitude[1]),60,120),
  subject(7,'근접 무기','블레이드 진입·연격·공중 베기',
    ['지상 표적 근접 명중 1회','공중 표적 근접 명중 1회','이동 표적 근접 명중 1회','근접 2연격 1회'],'정지 표적 · 고도 '+m(droneAltitude)+' 드론 · 이동 표적',45,75),
  subject(8,'4각 호버링','공중에서 점프를 짧게 눌러 호버링 전환',
    ['고도 '+m(8)+' 이상에서 호버링 시작','고도 유지 3초','호버링 중 퀵 부스트 1회','점프를 짧게 눌러 해제 후 착지'],'QD-01 훈련기 대여',30,90),
];
export const trainingSubject=id=>trainingSubjects.find(s=>s.id===id);
export const trainingTitle=s=>s.code+' '+s.name;
export function trainingRewardLabel(p,s,short=false){
  if(p.training.rewarded.includes(s.id))return '수령 완료';
  const reward=trainingReward(p,s.id);
  const pay=reward.credits.toLocaleString('ko-KR')+' CR';
  if(reward.grant==='credits')return short?pay:pay+' (최대 보유)';
  const code=reward.part.toUpperCase();
  return short?code:code+' 1개'+(reward.credits?' + '+pay:'');
}
export function defeatDiagnosis(run,p=null){
  const starterOnly=run.stage?.episode===1&&(!p||!trainingAvailable(p));
  const hits=run.stats?.playerHits??0,ricochets=run.stats?.ricochets??0;
  if(ricochets>=6||(hits>=8&&ricochets/hits>=.28))
    return starterOnly?'유효 사거리 밖 도탄 다발 · AB로 접근해 카빈·블레이드 근접 교전 권장':'유효 사거리 밖 도탄 다발 · AB로 접근 후 교전 권장';
  if((run.stats?.qbRedlines??0)>=1||(run.redlines??0)>=2)
    return starterOnly?'연속 QB로 EN 고갈 · 착지 후 EN을 회복하며 경보에 맞춰 단발 회피 권장':'연속 QB로 EN 고갈 · 지면 회복 및 제너레이터 점검 권장';
  if((run.bossEngaged??run.engaged??0)>=35&&!(run.bossStaggers>0))
    return starterOnly?'ACS 스태거 미달 · 미사일(API-4)·카빈으로 충격 누적 후 펄스 블레이드 직격 권장':'ACS 스태거 미달 · 샷건·블레이드·미사일로 충격 누적 권장';
  const damage=run.arsenalDamage??{};
  if((run.stats?.received??0)>0&&((damage.laser??0)+(damage.proximity??0)+(damage.barrage??0)+(damage.sweep??0))>=run.stats.received*.35)
    return '예고 공격 피격 과다 · 경보음에 맞춘 단발 QB 회피 권장';
  return null;
}
export function recommendTraining(run,p){
  if(!trainingAvailable(p))return null;
  const damage=run.arsenalDamage??{};
  if(trainingAvailable(p,'tr-03')&&run.stats.received>0&&((damage.laser??0)+(damage.proximity??0)+(damage.barrage??0)+(damage.sweep??0))>=run.stats.received*.35)return 'tr-03';
  if((run.stats?.qbRedlines??0)>=1||run.redlines>=3)return 'tr-01';
  if(trainingAvailable(p,'tr-06')&&(run.stats?.ricochets??0)>=6)return 'tr-06';
  if(trainingAvailable(p,'tr-04')&&(run.bossEngaged??run.engaged)>=90&&!run.bossStaggers)return 'tr-04';
  const direct=run.frame.weapons.flatMap((w,i)=>directKinds.has(w.part?.kind)?[run.mounts[i]]:[]);
  return trainingAvailable(p,'tr-05')&&direct.length&&direct.every(m=>m.remaining===0)?'tr-05':null;
}

const block=(id,x,z,w,d,h)=>({id,kind:'data-block',x,z,w,d,h,bottom:0});
const unit=(id,type,x,z,altitude=0)=>({id,type,x,z,altitude,faction:'enemy'});
const flight=(...units)=>[{id:'targets',when:{start:true},units}];
const course=[[-23,35,0],[-38,4,0],[-11,-27,16],[26,-49,0],[53,-15,0]];
const volleys=['laser','barrage','proximity','barrage','laser'];
const lockAngles=[0,-30,30,-63,63].map(n=>n*Math.PI/180);
const lockTargets=lockAngles.map((angle,i)=>unit('lock-'+i,'spam',35*Math.sin(angle),58-35*Math.cos(angle)));
const flightSpec={phases:[{at:1}]};
const types={
  spam:units.spam,drone:units.drone,courier:units.courier,
  'combo-spam':{...units.spam,hp:1600},
  battery:{...units.bulwark,name:'고정 포대',fieldBoss:false,boss:flightSpec},
  bulwark:{...units.bulwark,boss:undefined,fieldBoss:false,damage:units.bulwark.damage*.25,
    staggerDuration:3,volley:{...units.bulwark.volley,impact:60}},
  'training-kinetic':{...units.spam,boss:flightSpec,name:'실탄 시험기',hp:900},
  'training-explosive':{...units.drone,boss:flightSpec,name:'폭발 시험기',hp:900},
  'training-acs':{...units.bulwark,boss:flightSpec,fieldBoss:false,guard:undefined,name:'충격 시험기',hp:2450,stability:480,staggerDuration:3},
};

// An approach supplies the ordinary flight marker. The elevated platform also requires a
// grounded contact, so traversing the horizontal radius alone cannot clear the leg.
const movement={
  blocks:[block('landing',-11,-27,19,19,16)],
  waves:course.map(([x,z,height],i)=>({id:'mark-'+i,when:i?{after:'mark-'+(i-1)}:{start:true},
    approach:{x,z,height,radius:height?7:9,name:'표식 '+(i+1)},units:[]})),
  beforeWave(r,w){return !w.approach.height||r.actor.grounded&&r.actor.y>=landingHeight;},
  event(r,type,e){if(type==='boost'&&e.kind==='qb')r.training.qb=(r.training.qb??0)+1;},
  checks:r=>[course.every((_,i)=>r.waves.has('mark-'+i)),r.training.qb>=3,r.waves.has('mark-2'),(r.redlines??0)<=1],
  failed:r=>r.redlines>1,
};

const locking={
  waves:flight(...lockTargets),
  pilot(r,u){
    const target=lockTargets[Number(u.id.slice(-1))],angle=r.time*.65;
    const radius=2.25;
    u.x=target.x+radius*Math.sin(angle);u.z=target.z+radius*(1-Math.cos(angle));
    u.vx=radius*.65*Math.cos(angle);u.vz=radius*.65*Math.sin(angle);
  },
  switched(r,old,target){
    const s=r.training;
    if(!s.soft)return;
    const direction=wrap(bearing(r.actor,target)-bearing(r.actor,old));
    if(Math.abs(direction)<.02)return;
    s.switches=(s.switches??0)+1;
    s[direction<0?'left':'right']=true;
  },
  event(r,type,e){
    if(type!=='destroy'||!e.id.startsWith('lock-')||e.id!==r.targetId||r.fireControl.phase!=='ready')return;
    const s=r.training;
    if(!r.hard)s.soft=true;
    else if(s.switches>=3&&s.left&&s.right)s.hardKills=(s.hardKills??0)+1;
  },
  checks:r=>[r.training.soft,r.training.switches>=3&&r.training.left&&r.training.right,r.training.hardKills>=2],
  failed:r=>r.units.every(u=>u.hp<=0),
};

const evasion={
  waves:flight(unit('battery','battery',0,-47)),
  blocks:[block('cover-left',-27,17,12,16,13),block('cover-right',27,17,12,16,13),
    block('cover-far-left',-44,-25,16,14,15),block('cover-far-right',44,-25,16,14,15)],
  pilot(r,u){
    const s=r.training;
    if(s.attack&&r.time>=s.attack.at){
      s.inFlight=s.attack;
      releaseArsenal(r,u,s.attack);s.attack=null;
      s.cast=(s.cast??0)+1;s.lastRelease=r.time;
    }
    const index=s.cast??0;
    if(!s.attack&&!s.inFlight&&s.dodges<5&&r.time>=(s.nextTell??2.8)){
      s.attack=castArsenal(r,u,volleys[index%volleys.length],[.82,.72,.62,.56,.5][Math.min(index,4)]);
      s.nextTell=r.time+3.6;
    }
  },
  update(r){
    const s=r.training,volley=s.inFlight;
    if(!volley||r.projectiles.some(p=>p.bossAttack===volley&&p.life>0))return;
    // A fan counts once. Wait for every pellet to resolve before awarding a clean dodge.
    if(!s.hits.has(volley))s.dodges++;
    s.inFlight=null;
  },
  damage(_r,u,n){return u.id==='battery'?0:n;},
  arsenalHit(r,attack){r.training.hits.add(attack);},
  checks:r=>[r.training.dodges>=5,r.actor.hp>0],
};

const stagger={
  waves:flight(unit('wall-a','bulwark',-18,24),unit('wall-b','bulwark',27,3)),
  pilot(r,u,dt){
    u.yaw=Math.PI; // The flank stays exposed when the pilot circles the stationary shield.
    if(u.stagger||u.recoil)return;
    u.cool=Math.max(0,u.cool-dt);
    if(u.cool>0||!r.visible(u,r.actor))return;
    const p=center(u),a=center(r.actor),length=distance(p,a);
    if(length<1)return;
    const aim={x:(a.x-p.x)/length,y:(a.y-p.y)/length,z:(a.z-p.z)/length};
    const shot=r.shot('enemy',p,aim,91,u.spec.damage,60,120,'enemy');
    shot.ownerId=u.id;
    r.emit('enemyFire',{id:u.id,pos:p,dir:aim,action:'rapid'});u.cool=4.5;
  },
  event(r,type,e){
    const s=r.training;
    if(type==='stagger'&&e.id==='wall-a')s.stagger=true;
    if(type==='hit'&&e.id==='wall-a'&&e.direct&&e.melee)s.direct=true;
  },
  afterHit(r,u,hp,{by,source}){
    if(u.id!=='wall-b'||by!=='player'||u.hp>0||hp<=0)return;
    const p=center(u),origin=source??center(r.actor),dx=origin.x-p.x,dz=origin.z-p.z,flat=Math.hypot(dx,dz);
    r.training.flank=flat<=.01||origin.y-p.y>=flat*u.spec.guard.upperSlope||
      dx*Math.sin(u.yaw)-dz*Math.cos(u.yaw)<=flat*u.spec.guard.frontCos;
  },
  checks:r=>[r.training.stagger,r.training.direct,r.training.flank],
  failed:r=>r.units.some(u=>u.hp<=0&&(u.id==='wall-a'&&!r.training.direct||u.id==='wall-b'&&!r.training.flank)),
};

const weakPoints={
  waves:flight(unit('kinetic','training-kinetic',-27,26),unit('explosive','training-explosive',25,15,8),
    unit('acs','training-acs',0,-10)),
  event(r,type){if(type==='bossScan')r.training.scan=true;},
  afterHit(r,u,hp,{by,part,staggerBefore}){
    if(by!=='player'||hp<=u.hp)return;
    const totals=r.training.damage[u.id]??={all:0,weak:0};
    const loss=hp-u.hp;
    totals.all+=loss;
    // ACS contributes AP damage by opening and exploiting a stagger window.
    const matched=u.id==='acs'?u.stagger>0||staggerBefore>0:part&&damageAttribute(part)===(u.id==='kinetic'?0:1);
    if(matched)totals.weak+=loss;
  },
  checks:r=>[r.training.scan,r.kills>=3,r.units.every(u=>u.hp<=0&&weakHalf(r,u.id))],
  failed:r=>r.units.some(u=>u.hp<=0&&!weakHalf(r,u.id)),
};
function weakHalf(r,id){
  const total=r.training.damage[id];
  return total?.all>0&&total.weak>=total.all*.5;
}

const chaseRadius=58,chaseSpeed=30;
const pursuit={
  waves:flight(unit('courier','courier',0,-chaseRadius,24)),
  pilot(r,u){
    const angle=r.time*chaseSpeed/chaseRadius;
    u.x=chaseRadius*Math.sin(angle);u.z=-chaseRadius*Math.cos(angle);
    u.y=(chaseAltitude[0]+chaseAltitude[1])/2+(chaseAltitude[1]-chaseAltitude[0])/2*Math.sin(angle);
    u.vx=chaseSpeed*Math.cos(angle);u.vz=chaseSpeed*Math.sin(angle);
    u.yaw=bearing(u,{x:u.x+u.vx,z:u.z+u.vz});
  },
  update(r){
    const s=r.training,u=r.units[0],near=distance(center(u),center(r.actor))<=chaseNear;
    if(u.hp>0&&near&&!s.near&&r.actor.ab)s.entries=(s.entries??0)+1;
    s.near=near;
  },
  checks:r=>[r.training.entries>=2,r.kills>=1],
  failed:r=>r.kills>=1&&!(r.training.entries>=2),
};

const melee={
  waves:flight(unit('ground','combo-spam',0,37),unit('air','drone',-20,7,droneAltitude),unit('moving','spam',27,-16)),
  pilot(r,u){
    if(u.id!=='moving'||u.stagger||u.recoil)return;
    u.x=27+14*Math.sin(r.time*.45);u.vx=6.3*Math.cos(r.time*.45);
  },
  event(r,type,e){
    const s=r.training;
    if(type==='meleeStart'&&e.chainStep===1)s.chain.delete(e.slot);
    if(type!=='hit'||!e.melee)return;
    s.melee.add(e.id);
    if(e.chainStep===1)s.chain.add(e.slot);
    if(e.chainStep===2&&s.chain.has(e.slot))s.combo=true;
  },
  checks:r=>[...['ground','air','moving'].map(id=>r.training.melee.has(id)),r.training.combo],
  failed:r=>r.units.some(u=>u.hp<=0&&!r.training.melee.has(u.id))||r.kills>=3&&!r.training.combo,
};

// No opponents, timers to hit, or profile requirements. Let trainees repeat
// a failed approach without reloading the simulator. All checks come from
// live physics and edge events, including explicit disengagement.
const hoverPractice={
  waves:flight(),
  event(r,type,e){
    const a=r.actor,h=r.training;
    if(type==='hoverStart'){
      h.validHover=a.y>=8;h.released=false;
      if(h.validHover){h.captured=true;h.started=r.time;h.reference=a.y;}
    }
    if(type==='boost'&&e.kind==='qb'&&h.validHover&&a.hovering)h.evaded=true;
    if(type==='hoverEnd'){
      h.released=Boolean(h.validHover&&e.reason==='tap'&&h.evaded&&h.hold>=3);
      h.validHover=false;
    }
  },
  update(r){
    const a=r.actor,h=r.training;
    if(h.validHover&&a.hovering){
      if(a.y<8||Math.abs(a.y-h.reference)>.24){h.started=r.time;h.reference=a.y;}
      h.hold=Math.max(h.hold??0,Math.min(3,r.time-h.started));
    }
    if(h.released&&a.grounded&&!a.enDepleted)h.landed=true;
  },
  hint(r){
    const a=r.actor,h=r.training;
    if(h.released)return '조작을 멈추고 착지';
    if(a.enDepleted)return '착지 후 EN 회복';
    if(!h.validHover)return a.hovering?'점프 짧게 · 해제 후 더 높이 상승':
      a.y<8?'점프 길게 · '+m(8)+' 이상 상승':'점프를 뗐다가 짧게 · 호버링';
    if(!(h.hold>=3))return '점프에서 손을 떼고 고도 유지';
    return h.evaded?'점프 짧게 · 해제 후 착지':'좌우 이동하며 퀵 부스트';
  },
  checks:r=>[r.training.captured,r.training.hold>=3,r.training.evaded,r.training.landed]
};
const lessons=[movement,locking,evasion,stagger,weakPoints,pursuit,melee,hoverPractice];
const checkId=i=>'training-check-'+i;
const hudLabels=[
  ['표식 5곳 통과','퀵 부스트 3회','높은 표식 착지','EN 고갈 1회 이하'],
  [terms.soft+' 격파','전환',terms.hard+' 격파 2기'],
  ['회피 성공','AP 유지'],
  ['방벽기 A 스태거','스태거 중 근접 명중','방벽기 B 측면 격파'],
  ['스캔 1회','표적 3기 격파','취약 속성 피해 50%'],
  ['AB 접근 2회','도주 표적 격파'],
  ['지상 근접 명중','공중 근접 명중','이동 표적 근접 명중','근접 2연격'],
  ['고도 '+m(8)+' 호버링','고도 유지','공중 퀵 부스트','해제 후 착지'],
];
// ONB-3-VISUAL: every checklist row carries its own count (or time left), from the same state the checks read.
const of=(n,total)=>Math.min(n??0,total)+'/'+total,flag=v=>of(Number(Boolean(v)),1);
const left=(r,s)=>Math.max(0,Math.ceil(s.max-r.time))+'초';
const hudProgress=[
  [r=>of(course.filter((_,i)=>r.waves.has('mark-'+i)).length,5),r=>of(r.training.qb,3),r=>flag(r.waves.has('mark-2')),
    r=>(r.redlines??0)+'/1'],
  [r=>flag(r.training.soft),r=>'좌'+Number(Boolean(r.training.left))+'·우'+Number(Boolean(r.training.right))+' '+of(r.training.switches,3),
    r=>of(r.training.hardKills,2)],
  [r=>of(r.training.dodges,5),r=>Math.max(0,Math.ceil(r.actor.hp/r.actor.maxHp*100))+'%'],
  [r=>flag(r.training.stagger),r=>flag(r.training.direct),r=>flag(r.training.flank)],
  [r=>flag(r.training.scan),r=>of(r.kills,3),r=>of(r.units.filter(u=>u.hp<=0&&weakHalf(r,u.id)).length,3)],
  [r=>of(r.training.entries,2),r=>flag(r.kills>=1)],
  [...['ground','air','moving'].map(id=>r=>flag(r.training.melee.has(id))),r=>flag(r.training.combo)],
  [r=>flag(r.training.captured),r=>Math.floor((r.training.hold??0)*10)/10+'/3초',r=>flag(r.training.evaded),r=>flag(r.training.landed)],
];
// The result keeps the checklist's short labels and counts, so every row reads at the board's letter size.
export function trainingResultRows(run){
  const s=trainingSubject(run.stage.trainingId),index=trainingSubjects.indexOf(s),checks=lessons[index].checks(run);
  return hudLabels[index].map((label,i)=>({label:(checks[i]?'✓ ':'○ ')+label,
    value:hudProgress[index][i](run,s)+' · '+(checks[i]?'달성':'미달')}));
}
// The program speaks on a change in the exercise. Fast pilots never wait for a voice prompt.
function guidance(r,index){
  const h=r.training;
  if(!h.guided||r.time<.1||r.actor.hp<=0||!r.comms||r.comms.busy)return;
  let key;
  if(!h.welcomed){
    key='gdn-in'+String(index+1).padStart(2,'0');
    h.welcomed=true;
  }else if(index===1&&h.soft&&!r.hard)key='gdn-lock';
  else if(index===2&&h.hits.size&&h.dodges<4&&!h.attack)key='gdn-retry';
  else if(index===7&&h.evaded&&h.hold>=3&&h.validHover&&!h.released)key='gdn-land';
  if(key&&!h.spoken.has(key)){
    h.spoken.add(key);
    r.radio(key);
  }
}
// A lesson starts with a complete, independent issue, even if the saved frame cannot launch.
export function trainingRig(id){
  if(!trainingSubject(id))return null;
  const assembly={...factory};
  if(['tr-01','tr-03','tr-06'].includes(id)){assembly.la=null;assembly.rs=null;}
  if(id==='tr-07'){assembly.ra=null;assembly.rs=null;}
  if(id==='tr-08')assembly.legs='qd-01';
  return {assembly,paint:{...defaultPaint},up:{atk:0,def:0,hp:0,kits:0,repair:0},
    inventory:[],unlocks:{},osTuning:{}};
}
export function trainingStage(id,p){
  const s=trainingSubject(typeof id==='string'?id:id?.id);
  if(!s)return null;
  const index=trainingSubjects.indexOf(s),lesson=lessons[index];
  const guided=p.tutorial?.mode==='always'||(p.tutorial?.mode!=='off'&&!trainingComplete(p,s.id));
  const palette={...palettes.D,sky:0x485f75,horizon:0xb3c9d8,accent:0x839eb5,secondary:0xf8bb68,deck:0x39485a};
  const reward=trainingReward(p,s.id);
  // The instructor can still explain a replay. Only a real equipment
  // issue warrants the dispatch line, including in always-on mode.
  const dispatch=s.id==='tr-03'?'gdn-trace':reward.grant==='unit'?'gdn-pass':null;
  const checklist=hudLabels[index].map((label,i)=>({id:checkId(i),label,rule:{zone:checkId(i)},
    progress:r=>r.training?{text:hudProgress[index][i](r,s)}:null}));
  return {
    id:'raven-'+s.id,trainingId:s.id,title:s.name,
    loaner:trainingRig(s.id),
    place:trainingPlace,area:trainingPlace,
    arena:{format:s.code,grade:'D',venue:'simulation',palette,temporary:false,name:s.name,frame:s.opponents,portrait:null,training:true},
    buildVenue:buildArena,seed:170+index,start:{x:0,z:58},launchAltitude:0,limits:{x:147,z:147,ceiling:96},
    setting:{style:'tidal',nightFog:palette.sky,light:{key:0xe2eef7,shade:0x8b9eac,sunDisc:0}},
    ravenLook:{direction:[-.45,.65,-.59],key:0xe2eef7,ground:palette.deck,fog:palette.horizon},
    atmosphere:{density:0,cloudDensity:0,banks:[]},steadyFlightCamera:true,sceneryHullLOD:true,
    blocks:lesson.blocks??[],waves:lesson.waves,enemies:types,checklist,checklistAll:true,openingArt:s.image,
    relief:[],structures:[],zones:[],checkpoints:[],services:[],objectives:[],patrols:[],radio:guided?pilotSignals:{},
    win:{zone:'training-pass'},fail:{zone:'training-fail'},failMessage:'훈련 합격 조건 미달',
    winLabel:s.goal,victory:'훈련 합격',briefing:s.goal,summary:[s.opponents],reward:reward.credits,signal:()=>'',
    mission:{
      fieldRadio:false,liveLaunch:true,liveRadioDuration:true,closingRadio:guided&&dispatch&&pilotSignals[dispatch]?[dispatch]:[],contact:()=>null,
      heading:r=>lesson.hint?lesson.hint(r)+' · '+left(r,s):s.code+' · 남은 '+left(r,s),
      init(r){r.training={guided,spoken:new Set(),dodges:0,hits:new Set(),damage:{},melee:new Set(),chain:new Set()};},
      pilot(r,u,dt){lesson.pilot?.(r,u,dt);return true;},
      beforeWave:lesson.beforeWave,
      damage:lesson.damage,afterHit:lesson.afterHit,event:lesson.event,switched:lesson.switched,arsenalHit:lesson.arsenalHit,
      update(r){
        lesson.update?.(r);
        const checks=lesson.checks(r);
        checks.forEach((done,i)=>{if(done)r.zones.add(checkId(i));else r.zones.delete(checkId(i));});
        if(r.time>s.max+1e-8)r.zones.add('training-fail');
        else if(checks.every(Boolean))r.zones.add('training-pass');
        else if(lesson.failed?.(r))r.zones.add('training-fail');
        if(r.zones.has('training-pass')||r.zones.has('training-fail'))r.progress(0);
        else guidance(r,index);
      },
      flags:r=>({passed:r.zones.has('training-pass')&&r.actor.hp>0}),
      earnings:r=>({id:r.id,trainingId:s.id,passed:r.flags.passed,time:r.time,kills:r.kills,
        net:r.flags.passed?reward.credits:0,base:0,bonus:0,bounty:0,ammo:0,repair:0,
        grant:r.flags.passed?reward.grant:undefined}),
      checks:r=>lesson.checks(r).map(Boolean),
    },
  };
}
