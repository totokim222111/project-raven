// S18-A chapter 18 combat: the walking fortress C-02 (pose, parts, phases, attacks), the absolute-zero storm (EN freeze,
// Hyperclova's shield), the icicle flak (EF on the deck sockets), the fortress escorts and the three allied wingmen.
// Decisions: brief S18-A (giant-parts.mjs and wingmen.mjs reused; P-11 first-come phases; spec-type giant, firepower by
// pattern; the storm warns on the existing alert slot and warning cue; the freeze shows in the existing EN gauge colour).
import {enemies} from '../content/stages.mjs';
import {flyEnemy,updateVolley} from '../engine/enemy-flight.mjs';
import {cutAssault} from '../engine/assault-drive.mjs';
import {ballisticPlan,fireEnemyProjectile} from '../engine/enemy-projectiles.mjs';
import {bearing,center,clamp,distance,horizontal,moveBody,terrainHeight,unit,worldMeters,wrap} from '../engine/space.mjs';
import {openBoss} from './boss-combat.mjs';
import {brokenParts,defineGiant,giantPhase,liveParts} from './giant-parts.mjs';
import {aggroTarget,defineWingman,wingAlive,wingState} from './wingmen.mjs';
import {llamaModel} from './llama-kit.mjs';
import {deckTop,fortress,ink,legIds,legPose,limits,onDeck,pathPose,point,socketWorld,toLocal,toWorld} from './camel-layout.mjs';

export const camelId='camel-c02',llamaId='camel-llama',mistralId='camel-mistral',clovaId='camel-hyperclova';
export const alive=u=>u?.hp>0&&!u.departed;
export const contact=(r,id)=>r.units.find(u=>u.id===id);
export const say=(r,n)=>r.radio('s18-t'+String(n).padStart(2,'0'));
const F=fortress;

const frame=(source,name,model,hp,stability,rest)=>({...enemies[source],boss:null,guard:null,fieldBoss:false,name,model,hp,stability,...rest});
const shot=(damage,speed,reach,impact,rest={})=>({windup:.6,count:1,interval:.15,damage,speed,reach:worldMeters(reach),impact,...rest});
// 원안 '요새 호위기': ice-shard drones (three-round bursts).
export const shardVolley=shot(52,64,132,18,{count:3,interval:.16,windup:.5});
const marker={unarmed:true,speed:0,altitude:0,volley:null,flightRole:'fixed'};
const emptyBoss={patterns:{},phases:[{at:1,rotation:[]},{at:.53,rotation:[]},{at:.23,rotation:[]}]};
// 원안 parts: legs 4 x 11,000, cryo domes 2 x 14,000, core 22,000. The body AP is their sum (94,000): the hull itself is
// armour (no damage); only the weak points pass AP to the body, so the phases fall exactly on the parts (P-11 both ways).
export const camelAp={leg:11000,hump:14000,core:22000,body:94000};
export const camelEnemies={
  escort:frame('drone','요새 호위 드론','field-14',1600,360,{center:1.8,radius:2.5,speed:18,cycle:2.2,range:34,volley:shardVolley,damage:52,
    manualPaint:0x9fb6c8}),
  camel:frame('spam','C-02 다큰낙타-Ω','camel-omega',camelAp.body,5200,{fieldModel:true,giant:true,boss:emptyBoss,speed:F.speed,
    staggerDuration:2.4,center:46,radius:12,markerColor:ink.cryoLight,impactRecovery:320}),
  leg:frame('spam','C-02 다리 관절','observatory-relay',camelAp.leg,99999,{...marker,center:1,radius:9,hullScale:.02}),
  hump:frame('spam','C-02 크라이오 동결 혹','observatory-relay',camelAp.hump,99999,{...marker,center:1,radius:14,hullScale:.02}),
  core:frame('spam','C-02 중앙 동결 코어','observatory-relay',camelAp.body,99999,{...marker,center:1,radius:8.5,hullScale:.02}),
  // Allies (원안 동맹 3인): existing rival frames, faction 'ally' per spawn.
  llama:frame('spam','라마 · 라마 본함 커스텀',llamaModel,21500,2650,{center:4.6,radius:4.6,hullScale:1.3,speed:42,unarmed:true}),
  mistral:frame('spam','미스트랄 · 르 프티 시로코','rival-mistral',11200,1580,{center:3.8,radius:4.4,speed:46,unarmed:true,manualPaint:0x3b82f6}),
  hyperclova:frame('spam','하이퍼클로바 · 그린 소버린','rival-hyperclova',15800,2250,{center:4.55,radius:5.6,speed:40,unarmed:true,manualPaint:0x10b981}),
};
export const partNames={'camel-leg-fl':'C-02 좌전방 다리 관절','camel-leg-fr':'C-02 우전방 다리 관절','camel-leg-rl':'C-02 좌후방 다리 관절',
  'camel-leg-rr':'C-02 우후방 다리 관절','camel-hump-f':'C-02 전방 크라이오 혹','camel-hump-r':'C-02 후방 크라이오 혹','camel-core':'C-02 중앙 동결 코어'};
// Part anchors are sockets on the walking pose (camel-layout socketWorld), not fixed model offsets: `at` is unused.
export const c02Giant=defineGiant({
  boss:camelId,scale:1,bodyArmor:0,joint:{armor:.6,marked:1.3},openCore:1.2,
  parts:[
    ...legIds.map(id=>({id:'camel-leg-'+id,kind:'joint',leg:id,socket:'knee-'+id,at:[0,0,0],hp:camelAp.leg,radius:9})),
    ...F.humps.map(h=>({id:'camel-hump-'+h.id,kind:'hump',socket:'hump-'+h.id,at:[0,0,0],hp:camelAp.hump,radius:14})),
    {id:'camel-core',kind:'core',socket:'core',at:[0,0,0],multiplier:1.15,radius:8.5},
  ],
  // P-11: phase 2 when the four legs break (or the body AP they carry is gone), phase 3 when both domes break.
  phases:[{ap:50/94,parts:{kind:'joint',broken:4}},{ap:22/94,parts:{kind:'hump',broken:2}}],
  exposed:(r,u)=>(u.raidPhase??1)>=3&&r.camel?.f.coreOpen===true,
  armoured:()=>true,
});
export const partIds=c02Giant.parts.map(p=>p.id);
export const legPartIds=c02Giant.parts.filter(p=>p.kind==='joint').map(p=>p.id);
export const humpPartIds=c02Giant.parts.filter(p=>p.kind==='hump').map(p=>p.id);
export const camelRules={
  // Phase 1 · stomp shockwave from a planted foot (jump it), the icicle mortar; phase 2 · the domes' cryo vents along the
  // deck (hover over it); phase 3 · the core's freeze pulse; the storm every 40 s in phases 1-2 (원안).
  stomp:{name:'빙결 충격파',tell:1.2,damage:620,impact:240,speed:50,reach:175,height:5},
  mortar:{name:'고드름 박격포',tell:.9,damage:380,impact:170,count:4,interval:.5,speed:60,gravity:40,blast:26},
  vent:{name:'크라이오 분출',tell:1.0,damage:540,impact:220,speed:34,reach:72,height:4.6},
  pulse:{name:'동결 맥동',tell:1.1,damage:520,impact:200,speed:36,reach:84,height:4.8},
  storm:{name:'절대 영도 한파 폭풍',every:40,lead:7,first:6,freeze:4,damage:900,impact:340,radius:46,height:44,
    weakFreeze:1.2,weakDamage:.35},
  // Phase 3: 원안 '제한 시간 90초, 요새 최후의 자폭 동결 차지'. When the time runs out the core shuts and the raid restarts
  // from the phase-3 checkpoint (brief recommendation).
  coreSeconds:90,
  escort:{every:40,count:3,cap:4,first:16},
  gaps:{1:4.6,2:4.2,3:7.4},
  breakStagger:2.6,crouchSeconds:2.4,
  // Wingmen support (원안 roles): Llama's bombardment marks a leg (armour off 15 s every 24 s); Mistral draws the flak on one
  // deck edge in phase 2 (8 s of every 13 s); Hyperclova raises the shield for each storm. Their own fire is support: a part
  // takes 35 % of it, the open core 20 %.
  markEvery:24,markFirst:5,markSeconds:15,draw:{every:13,seconds:8},thirdShare:{part:.35,core:.2},
  // S18-POLISH: Llama's rounds trail a muted amber (the bright flame orange wake read as smoke ribbons over every cut).
  llamaFire:{damage:300,impact:120,speed:150,reach:150,cycle:1.7,ink:0x8a6a45,style:'pulse'},
  mistralFire:{damage:180,impact:70,speed:220,reach:120,cycle:.9,ink:ink.rapier,style:'beam'},
  clovaFire:{damage:320,impact:140,speed:170,reach:140,cycle:1.9,ink:ink.emerald,style:'pulse'},
};
const R=camelRules;

// --- the walking pose ----------------------------------------------------------------------------------------------------
export function freshFortress(progress=0){
  const p=pathPose(progress);
  return {p:progress,x:p.x,z:p.z,yaw:p.yaw,s:p.s,gait:0,crouch:0,heave:0,coreOpen:false,coreRise:0,broken:new Set(),walking:true,speed:F.speed,collapse:0};
}
export const raidOn=r=>r.camel?.duelAt!=null;
export const phaseOf=r=>contact(r,camelId)?.raidPhase??1;
export function advanceFortress(r,dt){
  const s=r.camel,f=s.f,u=contact(r,camelId),t=r.time;
  const phase=u?.raidPhase??1,down=s.downAt!=null;
  let speed=F.speed*(1-.12*f.broken.size);
  if(phase>=2)speed=F.crawl;
  if(phase>=3||down||u?.stagger>0||u?.recoil>0)speed=0;
  if(f.p>=F.maxProgress)speed=0;
  // Speed eases (a 180 m body does not stop dead).
  f.speed+=(speed-f.speed)*Math.min(1,dt*1.2);
  const step=f.speed*dt;
  f.p=Math.min(F.maxProgress,f.p+step);
  const pose=pathPose(f.p);f.x=pose.x;f.z=pose.z;f.yaw=pose.yaw;f.s=pose.s;
  f.walking=f.speed>.05;
  f.gait+=step/(F.stride*(phase>=2?.45:1));
  // Kneel (phase 2) and the fall (down): the body settles; the gait bob is small.
  const kneel=s.phase2At!=null?clamp((t-s.phase2At)/R.crouchSeconds,0,1):0;
  const fall=down?clamp((t-s.downAt)/3.2,0,1):0;
  f.crouch=F.crouch*(1-(1-kneel)**2)+fall*fall*36;
  f.collapse=fall;
  f.heave=down?0:Math.sin(f.gait*Math.PI*4)*(phase>=2?.25:.55);
  if(phase>=3&&!down){f.coreOpen=true;f.coreRise=Math.min(F.core.rise,(f.coreRise??0)+dt*1.4);}
  else if(!down&&s.coreClosed){f.coreOpen=false;f.coreRise=Math.max(0,(f.coreRise??0)-dt*2);}
  for(const id of legIds)if(contact(r,'camel-leg-'+id)?.giantBroken||(s.brokenLegs??[]).includes(id))f.broken.add(id);
}
// Put the body and every part on the pose (the giant-parts placement, read from sockets).
export function placeCamel(r){
  const s=r.camel,f=s.f,u=contact(r,camelId);
  if(!u)return;
  u.x=f.x;u.z=f.z;u.y=0;u.yaw=f.yaw;u.vx=u.vy=u.vz=0;
  u.center=Math.max(14,camelEnemies.camel.center-f.crouch);
  for(const p of c02Giant.parts){
    const v=contact(r,p.id);
    if(!v||v.departed)continue;
    if(u.hp<=0||u.departed){if(v.hp>0){v.hp=0;v.departed=true;}continue;}
    const w=socketWorld(f,p.socket);
    v.x=w.x;v.z=w.z;v.y=w.y-v.center;v.yaw=f.yaw;v.vx=v.vy=v.vz=0;
    v.travelVelocity??={x:0,y:0,z:0};
    if(p.kind==='core'){
      v.maxHp=u.maxHp+1;v.hp=u.hp+1;
      v.untargetable=!c02Giant.exposed(r,u,p);
      // Shut, the core sits inside the hull under the hatch (player rounds test every unit sphere, targetable or not).
      if(v.untargetable)v.y=deckTop(f)-14-v.center;
    }else if(p.kind==='hump')v.untargetable=(u.raidPhase??1)<2||v.hp<=0;
    else v.untargetable=!raidOn(r)||v.hp<=0;
  }
  u.untargetable=!raidOn(r);
}
// Part AP follows the body's registry length (bossBalance): 11,000 x length per leg, 14,000 x length per dome.
export function fitParts(r){
  const u=contact(r,camelId);
  if(!u)return;
  const k=u.maxHp/camelAp.body;
  for(const p of c02Giant.parts){
    const v=contact(r,p.id);
    if(!v||v.giantScale===k||p.kind==='core')continue;
    const max=Math.round(p.hp*k),ratio=v.maxHp>0?v.hp/v.maxHp:1;
    v.maxHp=max;v.hp=v.hp>0?Math.max(1,Math.round(ratio*max)):0;v.giantScale=k;
  }
}

// --- the storm (EN freeze) and Hyperclova's shield ------------------------------------------------------------------------
export const humpsBroken=r=>brokenParts(r,c02Giant,'hump');
export function stormStrength(r){
  const n=humpsBroken(r);
  return {freeze:Math.max(1.2,R.storm.freeze-R.storm.weakFreeze*n)*(r.frame.freezeScale??1),damage:R.storm.damage*(1-R.storm.weakDamage*n)};
}
// The shield point: on the deck (the deck centre line near the pilot, it rides the fortress) when the pilot is up there,
// else on the snow 35 m toward the fortress and 35 m to the side (the pilot has the lead to reach it).
function planShield(r){
  const a=r.actor,f=r.camel.f,D=deckTop(f);
  if(onDeck(f,a,8)&&a.y>D-10){
    const l=toLocal(f,a);
    return {local:{along:clamp(l.along*.5,F.hull.rear+22,F.hull.front-18),across:0},up:D};
  }
  const toward=unit(f.x-a.x,0,f.z-a.z),side=Math.sin(r.time*.37+r.camel.storms)>0?1:-1;
  let x=a.x+toward.x*35-toward.z*35*side,z=a.z+toward.z*35+toward.x*35*side;
  // Never inside the fortress footprint.
  const l=toLocal(f,{x,z});if(Math.abs(l.across)<F.hull.half+40&&l.along>F.hull.rear-40&&l.along<F.hull.front+40){x=a.x-toward.x*25;z=a.z-toward.z*25;}
  x=clamp(x,-limits.x+30,limits.x-30);z=clamp(z,-limits.z+30,limits.z-30);
  return {x,z,up:0};
}
export function shieldPoint(r){
  const sh=r.camel?.storm?.shield;
  if(!sh)return null;
  if(sh.local){const w=toWorld(r.camel.f,sh.local.along,sh.local.across);return {x:w.x,y:deckTop(r.camel.f),z:w.z};}
  return {x:sh.x,y:sh.up,z:sh.z};
}
export const inShield=(r,p)=>{const c=shieldPoint(r);return Boolean(c&&Math.hypot(p.x-c.x,p.z-c.z)<=R.storm.radius&&p.y<=c.y+R.storm.height&&p.y>=c.y-6);};
export function stormState(r){
  const st=r.camel?.storm;
  if(!st)return null;
  if(st.at!=null&&r.time<st.at)return {phase:'warn',left:st.at-r.time};
  if(st.freezeUntil>r.time)return {phase:'freeze',left:st.freezeUntil-r.time};
  return null;
}
function tellStorm(r){
  const st=r.camel.storm,u=contact(r,camelId);
  st.warnAt=r.time;st.at=r.time+R.storm.lead;st.shield=planShield(r);st.hit=false;
  // The existing threat lock (the HUD's direction arc and the warning cue) holds through the whole lead.
  if(u)u.attackWarningUntil=Math.max(u.attackWarningUntil??0,st.at);
  r.emit('warning',{id:camelId,kind:'storm',name:R.storm.name,pos:u?center(u):center(r.actor),windup:R.storm.lead,announcedDamage:stormStrength(r).damage});
  r.emit('incomingPing');
  r.emit('camelStormTell',{pos:shieldPoint(r),at:st.at});
  r.camel.storms=(r.camel.storms??0)+1;
  if(r.camel.storms===1)say(r,4);
}
function fireStorm(r){
  const st=r.camel.storm,a=r.actor,u=contact(r,camelId),k=stormStrength(r);
  st.hit=true;st.firedAt=r.time;
  const safe=inShield(r,a);
  r.emit('camelStorm',{pos:center(u??a),safe,freeze:k.freeze});
  st.log.push({at:r.time,safe,freeze:safe?0:k.freeze});
  if(safe){r.emit('camelShieldHold',{pos:shieldPoint(r)});return;}
  r.hit(a,k.damage,R.storm.impact,'enemy',center(a),1,'blast',u?center(u):center(a),{bossAttack:{received:0,at:r.time,weapon:{kind:'storm'}}},camelId);
  // S18/19-D: a frame whose cold resistances take the whole freeze (frame.freezeScale 0: LG-11, CR-15) keeps its EN and AB.
  if(k.freeze>0)freezeEn(r,k.freeze);
}
// 원안 '전 전장 EN 즉시 동결': the EN holds its value and nothing spends or recovers it. The existing depleted state carries
// the gauge colour; the value is kept and given back when the ice breaks.
export function freezeEn(r,seconds){
  const a=r.actor,st=r.camel.storm;
  if(a.hp<=0)return;
  st.frozenEn??=a.en;
  st.freezeUntil=Math.max(st.freezeUntil??0,r.time+seconds);
  cutAssault(r,'redline');a.ab=false;a.cruise=false;
  if(a.flyHeld)a.awaitFlyRelease=true;
  a.enDepleted=true;a.delay=Math.max(a.delay,seconds);a.en=st.frozenEn;
  r.emit('camelFreeze',{pos:center(a),seconds});
}
// S18/19-D: the 17th-tier thaw (OS-THM's wave, a JB-12 stroke) breaks the ice now (holdFreeze gives the EN back).
export function thawEn(r,source){
  const st=r.camel?.storm;
  if(!st||st.frozenEn==null||!(st.freezeUntil>r.time))return false;
  st.freezeUntil=r.time;st.thaws=(st.thaws??0)+1;
  r.emit('camelThawBy',{pos:center(r.actor),source});
  return true;
}
export function holdFreeze(r,dt){
  const st=r.camel?.storm,a=r.actor;
  if(!st||st.frozenEn==null)return;
  if(st.freezeUntil>r.time){a.enDepleted=true;a.delay=Math.max(a.delay,st.freezeUntil-r.time+dt);a.en=st.frozenEn;return;}
  a.enDepleted=false;a.delay=0;a.en=st.frozenEn;st.frozenEn=null;
  r.emit('camelThaw',{pos:center(a)});
}
export function advanceStorm(r){
  const s=r.camel,st=s.storm,u=contact(r,camelId),t=r.time;
  if(!alive(u)||s.duelAt==null||s.downAt!=null)return;
  // Phase 3: Hyperclova takes the last storm on her own frame (원안 T-07); no new storm, a pending one is broken.
  if((u.raidPhase??1)>=3){if(st.at!=null&&!st.hit){st.at=null;st.shield=null;}return;}
  st.next??=s.duelAt+R.storm.first;
  if(st.at==null&&t>=st.next)tellStorm(r);
  if(st.at!=null&&!st.hit&&t>=st.at){fireStorm(r);st.next=st.at+R.storm.every-R.storm.lead;}
  if(st.hit&&t>st.firedAt+1.6){st.at=null;st.shield=null;st.hit=false;}
}

// --- field craft ---------------------------------------------------------------------------------------------------------
function orbitAlly(r,u,ally,dt){
  const t=r.time,a=center(ally),side=Math.sin(t*.8+u.seed)>0?1:-1,yaw=bearing(ally,u);
  const goal={x:ally.x+Math.sin(yaw+side*.6)*28,z:ally.z-Math.cos(yaw+side*.6)*28,y:a.y+Math.sin(t*.9+u.seed)*4};
  const d=unit(goal.x-u.x,0,goal.z-u.z),pace=Math.min(u.spec.speed,Math.hypot(goal.x-u.x,goal.z-u.z)*1.5);
  moveBody(u,d.x*pace,d.z*pace,dt,r.stage);
  u.y=clamp(u.y+clamp(goal.y-u.y,-8*dt,8*dt),terrainHeight(u,r.stage)+1,r.stage.limits.ceiling-4);
  u.yaw=wrap(u.yaw+clamp(wrap(bearing(u,ally)-u.yaw),-3*dt,3*dt));
  u.cool-=dt;
  if(u.cool>0||distance(center(u),a)>shardVolley.reach||!r.visible(u,ally))return;
  u.cool=u.spec.cycle;
  for(let i=0;i<shardVolley.count;i++){
    const o=center(u),dir=unit(a.x-o.x,a.y-o.y,a.z-o.z);
    const p=r.shot('enemy',o,dir,shardVolley.speed,shardVolley.damage,shardVolley.impact,shardVolley.reach,'enemy',ally.id,0,i*.03);
    Object.assign(p,{ownerId:u.id,abyssTarget:ally});
  }
  r.emit('enemyFire',{id:u.id,pos:center(u),dir:unit(a.x-u.x,a.y-u.y,a.z-u.z),action:'rapid',target:ally.id});
}
// Escorts hold their posts until the pilot is within their wake range, then fight the pilot or the ally that drew them.
export function escortPilot(r,u,dt,wings){
  if(!u.awake){
    const near=horizontal(u,r.actor)<(u.wakeRange??240)||u.hurt>0||u.dropped;
    if(!near){u.vx=u.vy=u.vz=0;u.yaw=bearing(u,r.actor);u.y=(u.home?.y??u.y)+Math.sin(r.time*1.3+u.seed)*.6;return;}
    u.awake=r.time;
  }
  const ally=aggroTarget(r,wings,u);
  if(ally){orbitAlly(r,u,ally,dt);return;}
  flyEnemy(r,u,dt);updateVolley(r,u,dt,shardVolley);
}

// --- C-02 attacks --------------------------------------------------------------------------------------------------------
function tell(r,u,kind,name,windup,announcedDamage){
  u.attackWarningUntil=Math.max(u.attackWarningUntil??0,r.time+windup);
  r.emit('warning',{id:u.id,kind,name,pos:center(u),windup,phase:u.raidPhase,announcedDamage});
  r.emit('incomingPing');
}
const castBudget=(kind,at)=>({received:0,at,weapon:{kind}});
const targets=r=>[r.actor,contact(r,llamaId),contact(r,mistralId),contact(r,clovaId)];
function hurt(r,v,amount,impact,source,cast,action){
  if(v===r.actor)r.hit(v,amount,impact,'enemy',center(v),1,action,source,{bossAttack:cast},camelId);
  else if(wingAlive(v))r.hit(v,amount,impact,'enemy',center(v),1,action,source,null,camelId);
}
// The planted front foot nearest the pilot (the stomp's ring centre).
function stompFoot(r){
  const f=r.camel.f,a=r.actor;let best=null;
  for(const id of legIds){const leg=legPose(f,id),foot=toWorld(f,leg.foot.along,leg.foot.across);
    const d=Math.hypot(foot.x-a.x,foot.z-a.z);if(!best||d<best.d)best={x:foot.x,z:foot.z,d,id};}
  return best;
}
function startAttack(r,u,kind){
  const t=r.time,spec=R[kind],at=t+spec.tell;
  const attack={kind,start:t,at,index:0,cast:castBudget(kind,at),hits:new Set()};
  const f=r.camel.f,D=deckTop(f);
  if(kind==='stomp'){const foot=stompFoot(r);attack.origin={x:foot.x,y:0,z:foot.z};attack.foot=foot.id;}
  if(kind==='vent'){attack.origins=liveParts(r,c02Giant,'hump').map(v=>({x:v.x,y:D,z:v.z,id:v.id}));if(!attack.origins.length)return false;}
  if(kind==='pulse'){const w=socketWorld(f,'core');attack.origin={x:w.x,y:D,z:w.z};}
  u.camelAttack=attack;
  tell(r,u,kind,spec.name,at-t,kind==='mortar'?spec.damage*2:spec.damage);
  r.emit('camelTell',{id:u.id,kind,at,pos:attack.origin??center(u),origins:attack.origins});
  return true;
}
function fireMortar(r,u,attack){
  const spec=R.mortar,a=r.actor,origin=socketWorld(r.camel.f,'mortar');
  const v={windup:0,count:1,interval:0,damage:spec.damage,speed:spec.speed,reach:worldMeters(900),impact:spec.impact,
    weapon:{kind:'mortar',ballistic:true,gravity:spec.gravity,blastRadius:worldMeters(spec.blast),warningFromLaunch:true,trail:'smoke',tracer:true,minAngularDegrees:.3}};
  const vel=a.travelVelocity??{x:a.vx,y:0,z:a.vz},lead=.6+attack.index*.35;
  const target={x:a.x+vel.x*lead,y:terrainHeight(a,r.stage),z:a.z+vel.z*lead};
  const plan=ballisticPlan(r,origin,target,{x:0,y:0,z:0},v);
  const p=fireEnemyProjectile(r,u,origin,target,v,a,plan);
  Object.assign(p,{bossRound:'salvo',bossAttack:attack.cast,camelMortar:true});
  r.emit('enemyFire',{id:u.id,pos:origin,dir:unit(0,1,0),action:'missile'});
}
// A ring along a surface: ground (stomp) or the deck (vent, pulse). A body more than `height` over it jumps it; the deck
// rings only run over the deck footprint.
function resolveRing(r,u,attack,dt,origins,spec,deck){
  const age=r.time-attack.at,radius=6+spec.speed*age,last=6+spec.speed*Math.max(0,age-dt);
  attack.radius=radius;
  const f=r.camel.f;
  for(const v of targets(r)){
    if(!v||attack.hits.has(v.id)||v.hp<=0||v.departing)continue;
    if(deck&&!onDeck(f,v,2))continue;
    for(const o of origins){
      const d=Math.hypot(v.x-o.x,v.z-o.z);
      if(d>last-1.5&&d<=radius+1.5&&v.y<o.y+spec.height&&v.y>o.y-3){attack.hits.add(v.id);hurt(r,v,spec.damage,spec.impact,{x:o.x,y:o.y+1,z:o.z},attack.cast,'smash');break;}
    }
  }
  return radius>=spec.reach;
}
function resolve(r,u,dt){
  const attack=u.camelAttack,t=r.time;
  if(t<attack.at)return;
  let done=false;
  if(attack.kind==='stomp')done=resolveRing(r,u,attack,dt,[attack.origin],R.stomp,false);
  else if(attack.kind==='vent')done=resolveRing(r,u,attack,dt,attack.origins,R.vent,true);
  else if(attack.kind==='pulse')done=resolveRing(r,u,attack,dt,[attack.origin],R.pulse,true);
  else if(attack.kind==='mortar'){
    while(attack.index<R.mortar.count&&t>=attack.at+attack.index*R.mortar.interval){fireMortar(r,u,attack);attack.index++;}
    done=attack.index>=R.mortar.count;
  }
  if(!done)return;
  r.camel.casts=(r.camel.casts??0)+1;
  u.camelAttack=null;
  const phase=u.raidPhase??1;
  u.raidNext=t+R.gaps[Math.min(3,phase)];
  if(attack.kind==='stomp'||attack.kind==='pulse')openBoss(r,u,'recovery',1.2);
}
function nextKind(r,u){
  const s=r.camel,phase=u.raidPhase??1,turn=s.turn=(s.turn??0)+1;
  if(phase>=3)return 'pulse';
  if(phase>=2)return ['vent','mortar','vent','vent','mortar'][turn%5];
  return turn%2?'stomp':'mortar';
}
export function camelPilot(r,u,dt){
  const s=r.camel;
  u.vx=u.vy=u.vz=0;u.travelVelocity??={x:0,y:0,z:0};
  if(!s||s.duelAt==null||s.downAt!=null)return true;
  if(u.stagger>0||u.recoil>0){u.camelAttack=null;return true;}
  if(u.camelAttack){resolve(r,u,dt);return true;}
  // The phase-2 kneel and the phase-3 hatch take their time before the next pattern.
  if(s.phase2At!=null&&r.time<s.phase2At+R.crouchSeconds+1.2)return true;
  if(r.time>=(u.raidNext??s.duelAt+4)&&(u.bossOpeningUntil??0)<=r.time&&r.time>=(r.resumeHoldUntil??0)){
    if(!startAttack(r,u,nextKind(r,u)))u.raidNext=r.time+1;
  }
  return true;
}
export function advancePhase(r,u){
  if(!alive(u))return null;
  const phase=giantPhase(r,c02Giant,u),old=u.raidPhase??1;
  if(phase<=old)return null;
  u.raidPhase=u.bossPhase=phase;
  const cause=phase===2?(brokenParts(r,c02Giant,'joint')>=4?'legs':'ap'):(brokenParts(r,c02Giant,'hump')>=2?'humps':'ap');
  r.emit('bossPhase',{id:u.id,phase,pos:center(u),cause});
  return {phase,cause};
}
export function bodyImpact(r,u,impact){
  if(u.hp<=0||impact<=0||u.stagger>0)return;
  u.impact+=impact;
  if(u.impact>=u.stability){
    u.impact=0;u.stagger=u.spec.staggerDuration;u.camelAttack=null;
    openBoss(r,u,'acs',u.spec.staggerDuration);
    r.emit('stagger',{id:u.id,pos:center(u)});
  }
}
// Escort launches from the fortress back (원안 '요새 호위기 수당'): three every 40 s while fewer than four fly.
export const escortIds=Array.from({length:40},(_,i)=>'camel-escort-'+(i+1));
export function launchEscorts(r,u){
  const s=r.camel;
  if((u.raidPhase??1)>=3)return;
  s.escortAt??=s.duelAt+R.escort.first;
  if(r.time<s.escortAt||u.stagger>0)return;
  s.escortAt=r.time+R.escort.every;
  const live=r.units.filter(v=>v.id.startsWith('camel-escort-')&&alive(v)).length;
  const n=Math.min(R.escort.count,R.escort.cap-live);
  if(n<=0)return;
  const units=[],D=deckTop(s.f);
  for(let i=0;i<n;i++){
    const id=escortIds[s.escorts=(s.escorts??0)]??null;if(!id)break;s.escorts++;
    const w=toWorld(s.f,-20+i*20,(i-1)*14);
    units.push({id,type:'escort',x:w.x,z:w.z,altitude:D+12,y:D+12,home:{x:w.x,y:D+8,z:w.z},dropped:true,groupIndex:i});
  }
  if(!units.length)return;
  r.spawnFlight({id:'camel-escorts',units});
  r.emit('camelEscorts',{id:u.id,count:units.length,pos:center(u)});
}

// --- wingmen -------------------------------------------------------------------------------------------------------------
// Llama's bombardment (원안 '라마의 포격으로 약화된 다리 관절'): every 24 s the live leg nearest the pilot's view is marked for
// 15 s (its armour is off: x1.3 instead of x0.6), her shells walk onto it.
export function markLeg(r,llama){
  const u=contact(r,camelId);
  if(!alive(u)||r.camel?.duelAt==null||(u.raidPhase??1)>=2)return false;
  const live=liveParts(r,c02Giant,'joint');
  if(!live.length)return false;
  const pick=live.sort((p,q)=>Math.abs(wrap(bearing(r.actor,p)-r.view.yaw))-Math.abs(wrap(bearing(r.actor,q)-r.view.yaw)))[0];
  pick.markedUntil=r.time+R.markSeconds;
  r.camel.marks=(r.camel.marks??0)+1;r.camel.marked=pick.id;
  r.emit('camelMark',{id:pick.id,by:llama.id,seconds:R.markSeconds,pos:center(pick),first:r.camel.marks===1});
  return true;
}
// Mistral draws the flak on one deck edge in phase 2 (원안 '대공포 시선을 끌어줌'): those three guns fire at her, not at the pilot.
export function drawFlak(r,mistral){
  const u=contact(r,camelId);
  if(!alive(u)||(u.raidPhase??1)<2)return false;
  const side=(r.camel.draws=(r.camel.draws??0)+1)%2?-1:1;
  r.camel.drawn={side,until:r.time+R.draw.seconds};
  r.emit('camelDraw',{id:mistral.id,side,seconds:R.draw.seconds,pos:center(mistral)});
  return true;
}
export const drawnGun=(r,gunId)=>{const d=r.camel?.drawn;if(!d||d.until<=r.time)return false;const g=F.guns.find(q=>q.id===gunId);return Boolean(g&&Math.sign(g.across)===d.side);};
function corePick(r){const c=contact(r,'camel-core');return c&&!c.untargetable&&c.hp>0?c:null;}
function pickFor(r,def,u){
  const boss=contact(r,camelId),raid=alive(boss)&&r.camel?.duelAt!=null;
  if(raid){
    const core=corePick(r);if(core)return core;
    if(def.id===llamaId){const marked=liveParts(r,c02Giant,'joint').find(v=>v.markedUntil>r.time);if(marked)return marked;}
    if(def.id===clovaId&&(boss.raidPhase??1)>=2){const h=liveParts(r,c02Giant,'hump').find(v=>!v.untargetable);if(h)return h;}
  }
  const reach=def.fire.reach;
  return r.units.filter(v=>v.type==='escort'&&alive(v)&&distance(center(v),center(u))<reach&&r.visible(u,v))
    .sort((a,b)=>horizontal(a,r.actor)-horizontal(b,r.actor))[0]??null;
}
export const wingPick=(r,def,u)=>pickFor(r,def,u);
// Hyperclova holds the shield point through each storm (원안 '그린 이지스 방패'); Mistral circles the drawn edge.
function clovaHold(r){const p=shieldPoint(r);return p?{x:p.x,y:p.y+6,z:p.z}:null;}
function mistralHold(r){
  const d=r.camel?.drawn;if(!d||d.until<=r.time)return null;
  const f=r.camel.f,t=r.time,along=Math.sin(t*.7)*40;const w=toWorld(f,along,d.side*(F.hull.half+46));
  return {x:w.x,y:deckTop(f)+18,z:w.z};
}
export const llamaPost=point(-18,-60,14),mistralPost=point(-14,60,10),clovaPost=point(-24,22,8);
export const wingmen=[
  defineWingman({id:llamaId,type:'llama',post:llamaPost,slot:{side:-40,up:14,back:-6},damageTaken:.5,fire:R.llamaFire,speed:48,
    aggro:{range:70,share:.25},abilities:[{id:'mark',first:null,every:R.markEvery,
      // The first bombardment waits for the storm call (T-04) so the raid's opening lines stay in order.
      when:r=>r.camel?.duelAt!=null&&r.time>=r.camel.duelAt+R.markFirst&&(r.camel.radioDone??0)>=4,act:(r,u)=>markLeg(r,u)}]}),
  defineWingman({id:mistralId,type:'mistral',post:mistralPost,slot:{side:42,up:10,back:-4},damageTaken:.5,fire:R.mistralFire,speed:52,
    aggro:{range:76,share:.5},hold:r=>mistralHold(r),abilities:[{id:'draw',first:null,every:R.draw.every,
      when:r=>phaseOf(r)>=2&&phaseOf(r)<3&&r.camel?.downAt==null,act:(r,u)=>drawFlak(r,u)}]}),
  defineWingman({id:clovaId,type:'hyperclova',post:clovaPost,slot:{side:26,up:3,back:14},damageTaken:.4,fire:R.clovaFire,speed:50,
    aggro:{range:60,share:.2},hold:r=>clovaHold(r),abilities:[]}),
];
export const camelBounties={escort:2600,camel:0,leg:0,hump:0,core:0,llama:0,mistral:0,hyperclova:0,EF:0,...Object.fromEntries(partIds.map(id=>[id,0]))};
export {wingState};
