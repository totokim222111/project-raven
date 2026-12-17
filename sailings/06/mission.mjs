import {turn} from '../vessel-support.mjs';
import {barrier,flight,hull,station,wave,delay,control,gap} from '../routing.mjs';
import {carrier,carrierSave,rendezvous} from '../carrier.mjs';
import {pilotSpec,trackPilot} from '../rival-flight.mjs';
import {aceStep,openBoss,readBossPhase} from '../boss-combat.mjs';
import {bearing,center,clamp,distance,horizontal,unit,wrap} from '../../engine/space.mjs';

// The strengths at all three receivers contribute to a single moving
// bearing. There is no winner-takes-all change to the beam itself.
export function listen(scores){
  const max=Math.max(...scores),e=scores.map(v=>Math.exp(v-max)),sum=e.reduce((a,b)=>a+b);
  return e.map(v=>v/sum);
}
export const channels=['west','relay','east'];
export const phrases=[[3.57,.32,1.53],[.98,.47,3.73],[.25,3.42,.25]].map(listen);
export function bearingOf(sources,weights){
  return sources.reduce((q,o,i)=>({x:q.x+o.x*weights[i],z:q.z+o.z*weights[i]}),{x:0,z:0});
}
export const eye=61.44,back=-85;
export function lensMotion(s,t,receivers,frame){
  const delay=.764,word=s?.phrase;
  frame??={weights:[0,0,0],prev:[0,0,0],start:0};
  const {weights,prev}=frame;
  if(word!==frame.word){
    frame.start=t;frame.word=word;
    for(let i=0;i<3;i++)prev[i]=weights[i];
  }
  const u=Math.min(Math.max(0,(t-frame.start)/delay),1),f=u*u*(3-2*u);
  frame.dark=s?.lightsOut!=null&&word!==2;
  for(let i=0;i<3;i++)weights[i]=word==null?0:prev[i]*(1-f)+phrases[word][i]*f;
  const mark=frame.mark=word==null?{x:114*Math.sin(t*.459),z:39+87*Math.cos(t*.459)}:bearingOf(receivers,weights);
  if(s?.newWord!=null&&word===0&&t-s.newWord<delay)mark.z+=34*(1-f);
  frame.yaw=Math.atan2(mark.x,mark.z-back);
  return frame;
}

const orbit={x:1,z:-8,width:136,depth:168,orbit:.96,height:13,amplitude:7,rate:.94,intro:1.1};
const dive={...orbit,orbit:1.22,height:7.5,amplitude:6.5,rate:1.42};
const energyActions=new Set(['beam','laser','pulse','plasma','wave','blade','lash']);
const energyKinds=new Set(['laser','pulseLaser','plasma','blade','lash','wave','orbit']);

const PATTERNS={
  missile:{name:'등대 미사일 일제 전개',kind:'barrage',windup:.84,freeze:.30,recovery:1.20,announcedDamage:1950},
  lance:{name:'이중 관통광',kind:'laser',windup:.80,freeze:.32,recovery:1.55,announcedDamage:2350},
  lance2:{name:'이중 관통광 · 연사',kind:'laser',windup:.78,freeze:.32,recovery:1.65,announcedDamage:2350,chain:true},
  proximity:{name:'근접신관 산개탄',kind:'proximity',windup:.76,freeze:.26,recovery:1.35,announcedDamage:1650},
  sweep:{name:'스텔라 저공 돌진',kind:'sweep',windup:.86,freeze:.32,recovery:2.05,announcedDamage:2150},
  surge:{name:'스텔라 펄스 파동',kind:'ring',windup:.95,freeze:.40,recovery:1.15,announcedDamage:1650},
};
const phase1Order=['missile','lance','proximity','lance','missile','sweep'];
const phase2Order=['lance2','missile','sweep','proximity','lance2','missile'];

function aimLead(r,u,speed,fraction){
  const a=r.actor,p=center(a),v=a.travelVelocity??{x:0,y:0,z:0};
  const flight=speed>0?Math.min(.9,distance(center(u),p)/speed):0;
  const lead=flight*fraction;
  return {x:p.x+v.x*lead,y:p.y+v.y*lead,z:p.z+v.z*lead};
}
function startPattern(r,u,key,override={}){
  const spec=PATTERNS[key];
  const windup=override.windup??spec.windup,freeze=override.freeze??spec.freeze;
  const point=aimLead(r,u,key==='proximity'?68:key==='missile'?74:0,key==='lance'||key==='lance2'?.35:.55);
  const at=r.time+windup,tracksUntil=at-freeze;
  const attack={key,weapon:{name:spec.name,kind:spec.kind},point,yaw:bearing(u,r.actor),at,tracksUntil,
    phase:r.route.split?2:1,step:override.step??0,punish:!!override.punish,received:0,recovery:spec.recovery*.76};
  u.duelCombat={attack};
  u.attackWarningUntil=Math.max(u.attackWarningUntil??0,at);
  r.emit('warning',{id:u.id,kind:spec.kind,name:spec.name,pos:center(u),windup,phase:attack.phase,
    announcedDamage:attack.punish?2600:spec.announcedDamage,aimFreeze:freeze,arsenal:true});
  return attack;
}
function releasePattern(r,u,attack){
  const origin=center(u),a=r.actor,p2=Boolean(r.route.split);
  const {key,point}=attack;
  if(key==='surge'){
    const radius=26;
    r.emit('bossFire',{id:u.id,kind:'ring',pos:origin,radius});
    r.emit('bossArsenalFire',{id:u.id,kind:'ring',name:attack.weapon.name,pos:origin,phase:2,lanes:1});
    r.emit('blast',{pos:origin,radius,size:9,owner:'enemy',ownerId:u.id});
    if(distance(origin,center(a))<=radius){
      r.hit(a,PATTERNS.surge.announcedDamage,480,'enemy',center(a),1,'ring',origin,{bossAttack:attack},u.id);
    }
    openBoss(r,u,'recovery',attack.recovery);
    return;
  }
  if(key==='missile'){
    const count=p2?14:12;
    const baseYaw=bearing(origin,point),basePitch=Math.atan2(point.y-origin.y,Math.max(1,horizontal(origin,point)));
    // Boss missile turnRate uses rad/s in steerBossShot (64-76 deg/s), with strict angle & tracking range limits.
    const weapon={kind:'barrage',name:attack.weapon.name,turnRate:(p2?76:64)*Math.PI/180,ignition:.14,
      guidanceSeconds:p2?2.5:2.2,terminalDistance:13,trackingRange:p2?127:113,maxTurnAngle:p2?76:64,seekerFov:88};
    for(let i=0;i<count;i++){
      const half=count/2,side=i<half?-1:1,rank=i%half;
      const spreadYaw=side*(.22+rank*.11),spreadPitch=.10+(rank%3)*.08;
      const yaw=baseYaw+spreadYaw,pitch=clamp(basePitch+spreadPitch,-.5,.72);
      const dir={x:Math.sin(yaw)*Math.cos(pitch),y:Math.sin(pitch),z:-Math.cos(yaw)*Math.cos(pitch)};
      const shot=r.shot('enemy',origin,dir,p2?82:78,p2?420:380,115,205,'barrage',a.id,i,0,weapon);
      Object.assign(shot,{ownerId:u.id,bossRound:'barrage',bossAttack:attack});
    }
    r.emit('bossMissile',{id:u.id,pos:origin,style:'barrage',count});
    r.emit('bossArsenalFire',{id:u.id,kind:'barrage',name:attack.weapon.name,pos:origin,phase:attack.phase,lanes:count});
    openBoss(r,u,'recovery',attack.recovery);
    return;
  }
  if(key==='lance'||key==='lance2'){
    const dir=unit(point.x-origin.x,point.y-origin.y,point.z-origin.z);
    const end={x:origin.x+dir.x*220,y:origin.y+dir.y*220,z:origin.z+dir.z*220};
    const hit=r.trace(origin,end,[a],1.65,'enemy');
    const dmg=attack.punish?2600:attack.step>0?2050:PATTERNS[key].announcedDamage;
    if(hit.body)r.hit(hit.body,dmg,attack.step>0?460:540,'enemy',hit.pos,1,'beam',origin,{bossAttack:attack},u.id);
    r.emit('bossArsenalFire',{id:u.id,kind:'laser',name:attack.weapon.name,pos:origin,phase:attack.phase,lanes:1});
    r.emit('enemyRay',{id:u.id,pos:origin,end:hit.pos,hit:!!hit.body,dir,diameter:1.85});
    r.emit('enemyFire',{id:u.id,pos:origin,dir,action:'beam'});
    if(key==='lance2'&&attack.step===0){
      u.gemState.followAt=r.time+.24;
    }else{
      openBoss(r,u,'recovery',attack.recovery);
    }
    return;
  }
  if(key==='proximity'){
    const baseYaw=bearing(origin,point),basePitch=Math.atan2(point.y-origin.y,Math.max(1,horizontal(origin,point)));
    const weapon={kind:'proximity',name:attack.weapon.name,fuseRadius:4.6,blastRadius:7.8};
    for(let i=-1;i<=1;i++){
      const yaw=baseYaw+i*.13,pitch=basePitch+(i===0?.015:.035);
      const dir={x:Math.sin(yaw)*Math.cos(pitch),y:Math.sin(pitch),z:-Math.cos(yaw)*Math.cos(pitch)};
      const shot=r.shot('enemy',origin,dir,74,1150,420,185,'missile',null,0,0,weapon);
      Object.assign(shot,{ownerId:u.id,bossRound:'proximity',bossAttack:attack});
    }
    r.emit('enemyFire',{id:u.id,pos:origin,dir:unit(point.x-origin.x,point.y-origin.y,point.z-origin.z),action:'grenade'});
    r.emit('bossArsenalFire',{id:u.id,kind:'proximity',name:attack.weapon.name,pos:origin,phase:attack.phase,lanes:3});
    openBoss(r,u,'recovery',attack.recovery);
    return;
  }
  if(key==='sweep'){
    const dx=point.x-origin.x,dz=point.z-origin.z,flat=Math.max(1,Math.hypot(dx,dz));
    const dashX=dx/flat,dashZ=dz/flat;
    u.vx=dashX*46;u.vz=dashZ*46;
    const baseYaw=bearing(origin,point),pitch=Math.atan2(point.y-origin.y,flat);
    for(const offset of [-.14,0,.14]){
      const yaw=baseYaw+offset;
      const dir={x:Math.sin(yaw)*Math.cos(pitch),y:Math.sin(pitch),z:-Math.cos(yaw)*Math.cos(pitch)};
      const end={x:origin.x+dir.x*150,y:origin.y+dir.y*150,z:origin.z+dir.z*150};
      const hit=r.trace(origin,end,[a],1.60,'enemy');
      if(hit.body)r.hit(hit.body,2150,520,'enemy',hit.pos,1,'sweep',origin,{bossAttack:attack},u.id);
      r.emit('enemyRay',{id:u.id,pos:origin,end:hit.pos,hit:!!hit.body,dir,diameter:1.60});
    }
    r.emit('bossDash',{id:u.id,pos:origin,dir:{x:dashX,y:0,z:dashZ}});
    r.emit('bossArsenalFire',{id:u.id,kind:'sweep',name:attack.weapon.name,pos:origin,phase:attack.phase,lanes:3});
    // Honest big punish opening after a dive sweep.
    openBoss(r,u,'recovery',attack.recovery);
  }
}

function pilot(r,u,dt){
  if(u.id!=='gem')return false;
  const s=r.route;
  readBossPhase(r,u);
  const st=u.gemState??={turn:0,nextCast:r.time+1.4,followAt:null,punishAt:0,flankAt:r.time+4.2};
  const slipping=aceStep(r,u,dt,s.split?.96:1.33,'neon');
  const t=slipping?r.time-u.entryAt:trackPilot(r,u,dt,s.split?dive:orbit);
  if(u.stagger>0||u.recoil>0){
    if(u.duelCombat?.attack){
      u.duelCombat.attack=null;
      r.emit('interrupt',{id:u.id,pos:center(u)});
    }
    st.followAt=null;
    st.nextCast=Math.max(st.nextCast,r.time+.70);
    return true;
  }
  const attack=u.duelCombat?.attack;
  if(attack){
    if(r.time<attack.tracksUntil){
      const lead=attack.key==='lance'||attack.key==='lance2'?.32:.50;
      Object.assign(attack.point,aimLead(r,u,attack.key==='proximity'?74:attack.key==='missile'?78:0,lead));
      attack.yaw=bearing(u,r.actor);
    }
    if(r.time>=attack.at){
      u.duelCombat.attack=null;
      releasePattern(r,u,attack);
      const gapSeconds=s.split?1.26:1.69;
      st.nextCast=r.time+gapSeconds;
    }
    return true;
  }
  if(st.followAt!=null&&r.time>=st.followAt){
    st.followAt=null;
    startPattern(r,u,'lance2',{windup:.68,freeze:.28,step:1});
    return true;
  }
  if(slipping&&r.time<st.nextCast)return true;
  // Active rear-flanking dash when sitting in front of the player's nose.
  if(u.sortieReady&&(u.bossOpeningUntil??0)<=r.time&&r.time>=st.flankAt){
    st.flankAt=r.time+(s.split?3.35:4.65);
    if(Math.abs(wrap(bearing(r.actor,u)-r.actor.yaw))<.70){
      u.flight.side*=-1;
      const flankAngle=r.actor.yaw+u.flight.side*Math.PI*.62;
      const dx=Math.sin(flankAngle),dz=-Math.cos(flankAngle);
      u.vx=dx*(s.split?48:42);u.vz=dz*(s.split?48:42);
      r.emit('enemyBoost',{id:u.id,pos:center(u),dx,dz});
    }
  }
  // Honest punish when the pilot drains into EN redline or ACS stagger (still keeps full 0.78s warning).
  if(u.sortieReady&&(r.actor.enDepleted||r.actor.stagger>0)&&r.time>=st.punishAt&&r.visible(u,r.actor)){
    st.punishAt=r.time+3.2;
    startPattern(r,u,s.split?'lance2':'lance',{windup:.78,freeze:.30,punish:true});
    return true;
  }
  if(u.sortieReady&&r.time>=st.nextCast&&r.visible(u,r.actor)){
    const order=s.split?phase2Order:phase1Order;
    const dist=horizontal(u,r.actor);
    const chosen=dist<26&&st.turn%2===1?'sweep':order[st.turn%order.length];
    st.turn++;
    startPattern(r,u,chosen);
    return true;
  }
  if(t>=(u.turn??2.4)){
    u.turn=t+(s.split?3.9:4.8);
    u.flight.side*=-1;s.turnAt=r.time;
    s.channel=2-s.channel;
    // Periodically dart away/laterally so passive far-range players drift into ricochet distance (>270m display).
    const away=unit(u.x-r.actor.x,0,u.z-r.actor.z);
    const side=Math.sign(s.channel-1)||1;
    const dx=side*.68+away.x*.74,dz=(u.z<0?.28:-.28)+away.z*.74;
    const mag=Math.max(1,Math.hypot(dx,dz));
    u.vx=dx/mag*36;u.vz=dz/mag*36;
    u.flight.climbUntil=r.time+1.25;
    r.emit('enemyBoost',{id:u.id,pos:center(u),dx:dx/mag,dz:dz/mag});
    s.phrase=s.channel===0?0:1;
  }
  return true;
}

function gemDamage(r,v,damage,{by,action,swing}={}){
  if(v.id!=='gem'||by!=='player')return damage;
  const ricochet=Boolean(swing?.ricochet);
  if(v.barrier>0){
    const part=r.frame.weapons[swing?.slot]?.part;
    const pulse=Boolean(part?.interference);
    const energyOrMelee=Boolean(energyActions.has(action)||part?.energy||energyKinds.has(part?.kind));
    const shieldScale=ricochet?.10:pulse?3.5:energyOrMelee?2.3:1.10;
    const shieldHit=Math.round(damage*shieldScale);
    v.barrier=Math.max(0,v.barrier-shieldHit);
    if(v.barrier<=0){
      v.barrier=0;v.impact=0;v.stagger=3.45;
      if(v.duelCombat?.attack)v.duelCombat.attack=null;
      r.bossStaggers=(r.bossStaggers??0)+1;r.stats.stagger++;
      r.emit('shieldDrop',{id:v.id,pos:center(v)});
      r.emit('blast',{pos:center(v),radius:14,size:7,owner:'player'});
      r.emit('stagger',{id:v.id,pos:center(v)});
      return Math.round(damage*1.35);
    }
    return Math.max(1,Math.round(damage*.20));
  }
  if(ricochet)return Math.max(1,Math.round(damage*.45));
  if(v.stagger>0)return Math.round(damage*1.31);
  if(v.bossOpeningUntil>r.time)return Math.round(damage*.85);
  return Math.max(1,Math.round(damage*.34));
}

function afterHit(r,u,before){
  if(u.id!=='gem')return;
  if(before>u.maxHp*.55&&u.hp<=u.maxHp*.55&&!r.route.split){
    r.route.split=r.time;u.bossCombatPhase=2;r.radio('s06-f');u.flight.side*=-1;
    // The second channel can take over even during an ACS break.
    u.stagger=0;u.recoil=0;u.impact=0;u.bossOpeningUntil=r.time;
    u.barrier=4200;u.barrierMax=4200;
    u.gemState??={turn:0,nextCast:r.time+1.8,followAt:null,punishAt:0};
    u.gemState.followAt=null;
    r.emit('bossPhase',{id:u.id,phase:2,pos:center(u)});
    if(u.stagger<=0)startPattern(r,u,'surge');
  }
}

const receiver=(k,x,z)=>({...station(channels[k],['서측','중앙','동측'][k]+' 수신기','신호 수신',x,z,2.37,(1-k)*.348),
  legend:['서쪽','중앙','동쪽'][k],readout:'기록',kind:'wheel',seconds:.41});
function decode(sites,n){
  const weights=phrases[n],target=sites[weights.indexOf(Math.max(...weights))];
  return {kind:'use',label:n===2?'남은 목소리 수신':'가장 밝은 수신기 찾기',line:['b','c',null][n],
    choices:()=>sites,marker:()=>target,
    start(r,s){s.phrase=n;s.newWord=r.time;},
    perform(r,s,o){
      if(o!==target){
        s.flash={text:'약한 신호　·　다른 수신기 확인',until:r.time+1.91};
        s.reject=r.time;r.emit('machine',{action:'release',id:o.id});return false;
      }
      s.reject=null;
      s.flash={text:n===2?'03 : 16':(n+1)+'　/　2',until:r.time+1.7};
      r.emit('machine',{action:'chime',id:o.id});return true;
    }
  };
}
export function operation(){
  const key={...station('light','등명기','열쇠 돌리기',0,72,2.35),legend:'등명기',readout:'송신',kind:'wheel'};
  const strip=[receiver(0,-48,29),receiver(1,0,-52),receiver(2,48,29)];
  const jack=carrier(-14,5);
  const glove={...station('mitt','기숙사 보관함','장갑 회수',-60,-19,2.04,.884),legend:'당직',readout:'반납',short:'장갑'};
  const blocks=[barrier('tower',0,-85,24,24,74),barrier('power',0,65,9.2,9,8),
    barrier('hostel',-69,-26,14,20,12)];
  for(const o of strip)blocks.push(barrier('mast-'+o.id,o.x,o.z-6,8,9,20));
  for(const k of [-1,1]){
    blocks.push(barrier('sill-'+k,k*49,83,16,34,48),barrier('dock-'+k,k*62,-68,22,39,29),
       barrier('rib-'+k,k*31,-31,9,18,6.2),barrier('pier-'+k,k*27,55,11,21,13.7));
  }
  return {
    landscape:'light',inscription:'야간 당직자　／　2',atStart:'a',limits:{x:78,z:110,ceiling:89},
    start:{x:0,z:102},floor:()=>-1.93,blocks,sites:[key,...strip,glove,jack],optional:glove,receivers:strip,
    decks:[hull(0,72.5,25,79),hull(0,14,142,38),hull(-48,38.5,21,11),hull(48,38.5,21,11),hull(0,-41,41,72),hull(-59,-26,29,42),hull(52,-31,28,52)],
    look:{direction:[.23,.693,-.688],key:0xd4ebfd,ground:0x142229,fog:0x2a5c6c},
    checkpoints:[carrierSave(jack)],bounties:{gem:45200},
    enemies:{gem:pilotSpec('제미니 · 더블 스텔라','stella',31000,2250,[3,1,1.0,2,1.0],
      {speed:30.5,range:92,staggerDuration:3.10,impactRecovery:205,customDuel:true})},
    steps:[
      control(key),decode(strip,0),
      wave('listen',[flight('kite-1','drone',-38,61,17),flight('kite-2','drone',20,17,11),flight('led-1','spam',-4,6),
                     flight('kite-3','drone',57,11,17),flight('kite-4','drone',-19,-3,9)],'통역소 경비 격파'),
      decode(strip,1),delay(3.62,'두 마디 재생','d'),rendezvous(jack,'dock'),
      {...wave('gem-arrival',[flight('gem','gem',2,-42,24)],'제미니의 개입 저지','e'),
       start(r,s){s.channel=2;s.phrase=1;s.arrival=r.time;},
       leave(r,s){s.lightsOut=r.time;r.radio('s06-h');}},
      delay(2.14,'통역 중단'),decode(strip,2),
      {...delay(6.33,'회신 기록 수신','g'),radioWait:true,start(r,s){s.overheard=r.time;}}
    ],
    pilot,damage:gemDamage,afterHit,
    hudAlert(r){
      const gem=r.units.find(u=>u.id==='gem'&&u.hp>0);
      if(!gem)return null;
      if(gem.barrier>0){
        const pct=Math.ceil(100*gem.barrier/(gem.barrierMax||4200));
        return {text:'스텔라 펄스 장벽 '+pct+'% · 근접·에너지로 파쇄',danger:false};
      }
      if(gem.stagger>0)return {text:'ACS 스태거 · 고화력 직격 기회',danger:false};
      return null;
    },
    syncMoving(r,s,parts){
      const f=s.lens=lensMotion(s,r.time,strip,s.lens);
      if(!parts.beacon)return;
      parts.beacon.body.enabled=parts.beacon.fine.enabled=!f.dark;
      if(!f.dark)turn(parts.beacon,0,eye,back,0,f.yaw);
    },
    init(r,s,record){
      if(record)s.used.west=s.used.east=r.time-36;
    },
    hint(r,s){
      if(s?.flash?.until>r.time)return;
      if(s?.step?.marker&&s.elapsed>4.1){
        const o=s.step.marker();
        if(gap(o,r.actor)>o.reach)return {text:o.name+'　·　수신 대기',color:'#a6ebea'};
      }
    }
  };
}
