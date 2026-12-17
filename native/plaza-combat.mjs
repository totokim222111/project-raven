// S10-A chapter 10 combat: roster, disposal batteries, the allied wingmen and the C-01 raid (parts, phases, attacks).
import {emplacements} from '../content/emplacements.mjs';
import {enemies} from '../content/stages.mjs';
import {flyEnemy,updateVolley} from '../engine/enemy-flight.mjs';
import {ballisticPlan,fireEnemyProjectile} from '../engine/enemy-projectiles.mjs';
import {bearing,center,clamp,distance,horizontal,moveBody,terrainHeight,unit,wallEntry,worldMeters,wrap} from '../engine/space.mjs';
import {openBoss} from './boss-combat.mjs';
import {anchorWorld,brokenParts,defineGiant,giantPhase,liveParts} from './giant-parts.mjs';
import {aggroTarget,defineWingman,supportShot,wingAlive,wingState,wingUnit} from './wingmen.mjs';
import {c01Body,c01Scale,c01Start,cap,gemPost,ink,plaza,plazaRange,sonnetPost,station} from './plaza-layout.mjs';

export const c01Id='raid-c01',gemId='plaza-gem',sonnetId='plaza-sonnet';
export const alive=u=>u?.hp>0&&!u.departed;
export const contact=(r,id)=>r.units.find(u=>u.id===id);
export const say=(r,n)=>r.radio('s10-t'+String(n).padStart(2,'0'));

const frame=(source,name,model,hp,stability,rest)=>({...enemies[source],boss:null,guard:null,fieldBoss:false,name,model,hp,stability,...rest});
const shot=(damage,speed,reach,impact,rest={})=>({windup:.6,count:1,interval:.15,damage,speed,reach:worldMeters(reach),impact,...rest});
// 원안 '화염방사 펄스(90/초)': four 45-damage pulses in a 0.66 s burst on a 2 s cycle = 90 per second in reach.
export const flameVolley=shot(45,58,126,16,{count:4,interval:.22,windup:.48});
const marker={unarmed:true,speed:0,altitude:0,volley:null,flightRole:'fixed'};
const emptyBoss={patterns:{},phases:[{at:1,rotation:[]},{at:.65,rotation:[]},{at:.30,rotation:[]}]};
export const plazaEnemies={
  drone:frame('drone','미확인 소각 드론','field-14',1150,300,{center:1.8,radius:2.5,speed:17,cycle:2.0,range:30,volley:flameVolley,damage:45,
    manualPaint:0x2a2526}),
  // C-01 (six-chapter model and shader, scale 1.3 = 52 m): a giant drawn by the field module (fieldModel).
  spider:frame('spam','C-01 가비지 소각로 스파이더','c01',68000,4200,{fieldModel:true,giant:true,boss:emptyBoss,speed:6,staggerDuration:2.4,
    center:c01Body.center,radius:c01Body.radius,markerColor:0xff7a45,impactRecovery:300}),
  // Parts: their own AP, lock and hit sphere. The field draws the C-01 legs and furnace; these units carry the target.
  joint:frame('spam','C-01 다리 관절','observatory-relay',7500,99999,{...marker,center:1,radius:6.4,hullScale:.02}),
  core:frame('spam','C-01 용광로 코어','observatory-relay',68000,99999,{...marker,center:1,radius:6.6,hullScale:.02}),
  // Allies (원안 AP 16,000 / 14,000): existing rival frames, faction 'ally' per spawn.
  gem:frame('spam','젬 · 더블 스텔라','stella',16000,1950,{center:4.2,radius:5.1,speed:40,unarmed:true}),
  sonnet:frame('spam','소네트 · 아티팩트 비바체 4.5','vivace',14000,1620,{center:4.5,radius:4.1,speed:40,unarmed:true}),
};
export const partNames={'raid-c01-joint-l1':'C-01 좌측 1번 관절','raid-c01-joint-l2':'C-01 좌측 2번 관절',
  'raid-c01-joint-r1':'C-01 우측 1번 관절','raid-c01-joint-r2':'C-01 우측 2번 관절','raid-c01-core':'C-01 용광로 코어'};
// 원안 '4개 관절(각 AP 7,500)' on the front four legs (T-05 '좌측 두 번째 관절' = L2), the furnace core x2.5.
export const c01Giant=defineGiant({
  boss:c01Id,scale:c01Scale,bodyArmor:.35,joint:{armor:.6,marked:1.3},openCore:1.5,
  parts:[
    {id:'raid-c01-joint-l1',kind:'joint',leg:'L1',at:[26.7,36,26.0],hp:7500,radius:6.4},
    {id:'raid-c01-joint-l2',kind:'joint',leg:'L2',at:[31.8,34.4,8.5],hp:7500,radius:6.4},
    {id:'raid-c01-joint-r1',kind:'joint',leg:'R1',at:[-26.7,36,26.0],hp:7500,radius:6.4},
    {id:'raid-c01-joint-r2',kind:'joint',leg:'R2',at:[-31.8,34.4,8.5],hp:7500,radius:6.4},
    {id:'raid-c01-core',kind:'core',at:[0,30.8,-13.5],multiplier:2.5,radius:6.6},
  ],
  // P-11: phase 2 at AP 65% or two joints broken, whichever comes first; phase 3 at AP 30%.
  phases:[{ap:.65,parts:{kind:'joint',broken:2}},{ap:.30}],
  exposed:(r,u)=>u.hatchOpen===true,
  armoured:(r,u)=>(u.raidPhase??1)<2,
});
export const raid={
  markEvery:25,markFirst:4,markSeconds:15,gemLaser:{damage:240,impact:110,speed:240,reach:150,cycle:1.6,ink:ink.sapphire,style:'beam'},
  sonnetFire:{damage:260,impact:90,speed:150,reach:120,cycle:1.15,ink:ink.amber,style:'pulse'},
  repairAt:.40,repairAmount:2000,
  wave:{name:'바닥 화염 파동',tell:1.2,damage:480,impact:240,speed:46,reach:210,height:4.2,town:.8},
  // ACT2-FINAL (A-03): one turn in 12 s (was 6 s) and a 0.5 rad/s wind-up turn (was 1.2): the legs reach 73 m from the
  // body centre, so the faster spin swept them through the pilot at up to 85 m/s (a shove over the 43.40 m/s cap, or the
  // cockpit inside a leg when the shove is held to the cap).
  beam:{name:'360도 회전 소각 빔',tell:1.4,damage:620,impact:320,seconds:12,reach:190,lead:100,town:1.2},
  mortar:{name:'3연속 화염 박격포',tell:.9,damage:330,impact:160,count:3,interval:.55,speed:58,gravity:40,blast:33,town:.6},
  // The charge breaks when the core takes `share` of the body AP in 8 s; Gem's orbital laser supplies `gem` of it per second.
  storm:{name:'전 구역 가비지 소각',charge:8,damage:2800,impact:700,town:12,share:.03,gem:.0011,every:32},
  crouchSeconds:1.4,hitStop:.6,breakStagger:2.6,stormStagger:4.5,turn:.24,drop:8,
};
export const townStart=100,townGoal=70;

// --- disposal batteries (자동 폐기 포대 = EM·EG) ---------------------------------------------------------
const em=emplacements.EM,eg=emplacements.EG;
export const turretSpecs={EM:{...em,name:'자동 폐기 포대 · 박격형'},EG:{...eg,name:'자동 폐기 포대 · 기관포'}};
export const turretBounty=3000;
export function fitTurret(r,u){
  const kind=u.emplacement?.deployment?.plazaRole;
  if(!kind)return;
  const spec=turretSpecs[kind];
  if(u.spec===spec)return;
  u.spec=spec;u.stability=spec.stability;u.bounty=turretBounty;
}

// --- field craft --------------------------------------------------------------------------------------
// Drones hold their posts until the pilot is near (no 600 m swarm on the avenue), then fight the pilot or
// the ally that drew them (aggro share).
function orbitAlly(r,u,ally,dt){
  const t=r.time,a=center(ally),side=Math.sin(t*.8+u.seed)>0?1:-1,yaw=bearing(ally,u);
  const goal={x:ally.x+Math.sin(yaw+side*.6)*26,z:ally.z-Math.cos(yaw+side*.6)*26,y:a.y+Math.sin(t*.9+u.seed)*4};
  const d=unit(goal.x-u.x,0,goal.z-u.z),pace=Math.min(u.spec.speed,Math.hypot(goal.x-u.x,goal.z-u.z)*1.5);
  moveBody(u,d.x*pace,d.z*pace,dt,r.stage);
  u.y=clamp(u.y+clamp(goal.y-u.y,-8*dt,8*dt),terrainHeight(u,r.stage)+1,r.stage.limits.ceiling-4);
  u.yaw=wrap(u.yaw+clamp(wrap(bearing(u,ally)-u.yaw),-3*dt,3*dt));
  u.cool-=dt;
  if(u.cool>0||distance(center(u),a)>flameVolley.reach||!r.visible(u,ally))return;
  u.cool=u.spec.cycle;
  for(let i=0;i<flameVolley.count;i++){
    const o=center(u),dir=unit(a.x-o.x,a.y-o.y,a.z-o.z);
    const p=r.shot('enemy',o,dir,flameVolley.speed,flameVolley.damage,flameVolley.impact,flameVolley.reach,'enemy',ally.id,0,i*.03);
    Object.assign(p,{ownerId:u.id,abyssTarget:ally});
  }
  r.emit('enemyFire',{id:u.id,pos:center(u),dir:unit(a.x-u.x,a.y-u.y,a.z-u.z),action:'rapid',target:ally.id});
}
export function dronePilot(r,u,dt,wings){
  if(!u.awake){
    const near=Math.abs(station(u.z)-station(r.actor.z))<(u.wakeRange??210)||u.hurt>0||u.dropped;
    if(!near){u.vx=u.vy=u.vz=0;u.yaw=bearing(u,r.actor);u.y=(u.home?.y??u.y)+Math.sin(r.time*1.3+u.seed)*.6;return;}
    u.awake=r.time;
  }
  const ally=aggroTarget(r,wings,u);
  if(ally){orbitAlly(r,u,ally,dt);return;}
  flyEnemy(r,u,dt);updateVolley(r,u,dt,flameVolley);
}

// --- C-01 --------------------------------------------------------------------------------------------
function tell(r,u,kind,name,windup,announcedDamage){
  u.attackWarningUntil=Math.max(u.attackWarningUntil??0,r.time+windup);
  r.emit('warning',{id:u.id,kind,name,pos:center(u),windup,phase:u.raidPhase,announcedDamage});
  r.emit('incomingPing');
}
export function headPoint(u){return anchorWorld(c01Giant,u,[0,21.6,21.6],(u.crouch??0)*.9);}
const castBudget=(r,u,kind,at)=>({received:0,at,weapon:{kind}});
function hurt(r,v,amount,impact,source,cast,action){
  if(v===r.actor)r.hit(v,amount,impact,'enemy',center(v),1,action,source,{bossAttack:cast},c01Id);
  else if(wingAlive(v))r.hit(v,amount,impact,'enemy',center(v),1,action,source,null,c01Id);
}
function burnTown(r,amount){const s=r.plaza;if(s)s.town=Math.max(0,s.town-amount);}
function startAttack(r,u,kind){
  const t=r.time,a=r.actor,spec=raid[kind];
  const at=t+(kind==='storm'?spec.charge:spec.tell);
  const attack={kind,start:t,at,index:0,cast:castBudget(r,u,kind,at),hits:new Set()};
  if(kind==='beam'){
    // The sweep starts `lead` degrees short of the pilot and turns toward them (time to climb or take cover).
    attack.dir=Math.sin(t*1.7+u.seed)>0?1:-1;
    attack.from=bearing(u,a)-attack.dir*spec.lead*Math.PI/180;attack.angle=attack.from;
  }
  if(kind==='storm'){attack.impact=0;u.raidStorm=attack;}
  u.raidAttack=attack;
  tell(r,u,kind==='storm'?'storm':kind==='wave'?'wave':kind==='beam'?'beam':'mortar',spec.name,at-t,
    kind==='storm'?spec.damage:kind==='mortar'?spec.damage*2:spec.damage);
  r.emit('raidTell',{id:u.id,kind,at,pos:center(u)});
}
function fireMortar(r,u,attack){
  const spec=raid.mortar,a=r.actor,origin=anchorWorld(c01Giant,u,[0,33,-8],(u.crouch??0));
  const v={windup:0,count:1,interval:0,damage:spec.damage,speed:spec.speed,reach:worldMeters(900),impact:spec.impact,
    weapon:{kind:'mortar',ballistic:true,gravity:spec.gravity,blastRadius:worldMeters(spec.blast),warningFromLaunch:true,trail:'smoke',tracer:true,minAngularDegrees:.3}};
  const vel=a.travelVelocity??{x:a.vx,y:0,z:a.vz},lead=.6+attack.index*.35;
  const target={x:a.x+vel.x*lead,y:terrainHeight(a,r.stage),z:a.z+vel.z*lead};
  const plan=ballisticPlan(r,origin,target,{x:0,y:0,z:0},v);
  const p=fireEnemyProjectile(r,u,origin,target,v,a,plan);
  Object.assign(p,{bossRound:'salvo',bossAttack:attack.cast,raidMortar:true});
  r.emit('enemyFire',{id:u.id,pos:origin,dir:unit(0,1,0),action:'missile'});
}
// The ring travels along the plaza floor; a pilot more than `height` above the floor jumps it.
function resolveWave(r,u,attack,dt){
  const spec=raid.wave,age=r.time-attack.at,radius=12+spec.speed*age,last=12+spec.speed*Math.max(0,age-dt);
  attack.radius=radius;
  for(const v of [r.actor,contact(r,gemId),contact(r,sonnetId)]){
    if(!v||attack.hits.has(v.id)||v.hp<=0)continue;
    const d=horizontal(u,v);
    if(d>last-1.5&&d<=radius+1.5&&v.y<spec.height){attack.hits.add(v.id);hurt(r,v,spec.damage,spec.impact,center(u),attack.cast,'smash');}
  }
  if(radius>=spec.reach)return true;
}
// A wall of fire from the head to the floor sweeps 360 degrees: climb above it or put a building between.
function resolveBeam(r,u,attack,dt){
  const spec=raid.beam,turn=Math.PI*2/spec.seconds,prev=attack.angle;
  attack.angle=prev+attack.dir*turn*dt;u.yaw=attack.angle;
  const head=headPoint(u);attack.head=head;
  for(const v of [r.actor,contact(r,gemId),contact(r,sonnetId)]){
    if(!v||attack.hits.has(v.id)||v.hp<=0||v.departing)continue;
    const d=horizontal(u,v);if(d>spec.reach)continue;
    const b=bearing(u,v),swept=wrap(b-prev)*attack.dir;
    if(swept<0||swept>turn*dt+1e-3)continue;
    if(v.y>head.y+4)continue;
    const from={x:head.x,y:clamp(v.y+v.center,1,head.y),z:head.z};
    if(wallEntry(from,center(v),r.stage)<1)continue;
    attack.hits.add(v.id);hurt(r,v,spec.damage,spec.impact,head,attack.cast,'beam');
  }
  if(Math.abs(attack.angle-attack.from)>=Math.PI*2)return true;
}
function resolveStorm(r,u,attack){
  const spec=raid.storm;
  for(const v of [r.actor,contact(r,gemId),contact(r,sonnetId)])if(v&&v.hp>0)hurt(r,v,spec.damage,spec.impact,center(u),attack.cast,'blast');
  burnTown(r,spec.town);
  r.emit('raidStorm',{id:u.id,broken:false,pos:center(u)});
  u.raidStorm=null;
}
// The core's ACS during the charge (AP the core and body lose, Gem's orbital laser): break it to cancel.
export function stormImpact(r,u,amount){
  const st=u.raidStorm;
  if(!st||u.raidAttack!==st||r.time>=st.at||amount<=0)return;
  st.impact+=amount;
  if(st.impact>=raid.storm.share*u.maxHp){
    u.raidAttack=null;u.raidStorm=null;
    u.stagger=raid.stormStagger;u.impact=0;
    openBoss(r,u,'acs',raid.stormStagger);
    r.emit('stagger',{id:u.id,pos:center(u)});
    r.emit('raidStorm',{id:u.id,broken:true,pos:center(u)});
    r.plaza.stormsBroken=(r.plaza.stormsBroken??0)+1;r.plaza.stormAt=r.time+raid.storm.every;
    u.raidNext=r.time+raid.stormStagger+2;
  }
}
export function bodyImpact(r,u,impact){
  if(u.hp<=0||impact<=0)return;
  if(u.stagger>0)return;
  u.impact+=impact;
  if(u.impact>=u.stability){
    u.impact=0;u.stagger=u.staggerDuration;u.raidAttack=null;u.raidStorm=null;
    openBoss(r,u,'acs',u.staggerDuration);
    r.emit('stagger',{id:u.id,pos:center(u)});
  }
}
function nextKind(r,u){
  const s=r.plaza,phase=u.raidPhase??1,turn=s.turn=(s.turn??0)+1;
  if(phase>=3&&r.time>=(s.stormAt??0))return 'storm';
  if(phase>=2)return ['mortar','wave','beam','mortar','beam','wave'][turn%6];
  return turn%2?'wave':'beam';
}
function resolve(r,u,dt){
  const attack=u.raidAttack,t=r.time;
  if(t<attack.at){
    if(attack.kind==='beam')u.yaw=wrap(u.yaw+clamp(wrap(attack.from-u.yaw),-.5*dt,.5*dt));
    return;
  }
  // ACT2-FINAL (A-03): the sweep begins where the wind-up turn brought the head (1.2 rad/s for the tell can fall short
  // of the 100-degree lead). Before, the body snapped up to 74 degrees in one tick and its legs swept the pilot with it.
  if(attack.kind==='beam'&&!attack.begun){attack.begun=true;attack.from=attack.angle=u.yaw;}
  let done=false;
  if(attack.kind==='wave')done=resolveWave(r,u,attack,dt);
  else if(attack.kind==='beam')done=resolveBeam(r,u,attack,dt);
  else if(attack.kind==='mortar'){
    while(attack.index<raid.mortar.count&&t>=attack.at+attack.index*raid.mortar.interval){fireMortar(r,u,attack);attack.index++;}
    done=attack.index>=raid.mortar.count;
  }else if(attack.kind==='storm'){resolveStorm(r,u,attack);done=true;r.plaza.stormAt=t+raid.storm.every;}
  if(!done)return;
  if(attack.kind!=='storm')burnTown(r,raid[attack.kind].town);
  r.plaza.casts=(r.plaza.casts??0)+1;
  u.raidAttack=null;
  const phase=u.raidPhase??1,broken=brokenParts(r,c01Giant,'joint');
  const gap=(phase>=3?3.4:phase===2?4.0:4.6)*(1+.06*broken);
  u.raidNext=t+gap;
  if(attack.kind==='beam'||attack.kind==='storm')openBoss(r,u,'recovery',1.4);
}
// Turn toward the pilot (slower per broken joint) and keep 34~70 m from the fountain centre (off the basin drums).
function stance(r,u,dt){
  const a=r.actor,broken=brokenParts(r,c01Giant,'joint'),turn=raid.turn*(1-.18*broken)*(u.crouch?.6:1);
  const before=u.yaw;
  u.yaw=wrap(u.yaw+clamp(wrap(bearing(u,a)-u.yaw),-turn*dt,turn*dt));
  let walked=0;
  if(!u.crouch&&horizontal(u,a)>150){
    const d=unit(a.x-u.x,0,a.z-u.z),step=u.spec.speed*dt;
    const nx=u.x+d.x*step,nz=u.z+d.z*step;
    const fromCentre=Math.hypot(nx-plaza.x,nz-plaza.z);
    if(fromCentre<=70&&fromCentre>=34){u.x=nx;u.z=nz;walked=step;}
  }
  u.gait=(u.gait??0)+(walked+Math.abs(wrap(u.yaw-before))*40)/(14*c01Scale);
}
export function c01Pilot(r,u,dt){
  const s=r.plaza;
  u.vx=u.vy=u.vz=0;u.travelVelocity={x:0,y:0,z:0};
  if(!s||s.duelAt==null){u.yaw=bearing(u,r.actor);return true;}
  // Crouch (phase 2): the body settles over 1.4 s, then the furnace hatch opens.
  if(u.crouchFrom!=null){
    const k=clamp((r.time-u.crouchFrom)/raid.crouchSeconds,0,1);
    u.crouch=c01Body.crouch*(1-(1-k)**2);
    if(k>=1&&!u.hatchOpen){u.hatchOpen=true;r.emit('raidHatch',{id:u.id,pos:center(u)});}
  }
  if(u.stagger>0||u.recoil>0){
    if(u.raidAttack&&u.raidAttack.kind!=='storm')u.raidAttack=null;
    if(u.raidAttack?.kind==='storm'){u.raidAttack=null;u.raidStorm=null;}
    return true;
  }
  if(u.raidAttack){resolve(r,u,dt);return true;}
  stance(r,u,dt);
  if(r.time>=(u.raidNext??s.duelAt+3.2)&&(u.bossOpeningUntil??0)<=r.time)startAttack(r,u,nextKind(r,u));
  return true;
}
// Phase reads (P-11). Returns the new phase or null.
export function advancePhase(r,u){
  if(!alive(u))return null;
  const phase=giantPhase(r,c01Giant,u),old=u.raidPhase??1;
  if(phase<=old)return null;
  u.raidPhase=u.bossPhase=phase;
  const cause=phase===2?(u.hp<=u.maxHp*c01Giant.phases[0].ap?'ap':'joints'):'ap';
  r.emit('bossPhase',{id:u.id,phase,pos:center(u),cause});
  return {phase,cause};
}
// Gem's orbital mark (원안 '25초마다 약점 관절 마킹, 피해 +30%'): the first goes on the left second joint (T-05).
export function markJoint(r,gem){
  const u=contact(r,c01Id);
  if(!alive(u)||r.plaza?.duelAt==null)return false;
  const live=liveParts(r,c01Giant,'joint');
  if(!live.length)return false;
  const first=!r.plaza.marks;
  const pick=first?live.find(v=>v.id==='raid-c01-joint-l2')??live[0]:
    live.sort((a,b)=>Math.abs(wrap(bearing(r.actor,a)-r.view.yaw))-Math.abs(wrap(bearing(r.actor,b)-r.view.yaw)))[0];
  pick.markedUntil=r.time+raid.markSeconds;
  r.plaza.marks=(r.plaza.marks??0)+1;r.plaza.marked=pick.id;
  r.emit('raidMark',{id:pick.id,by:gem.id,seconds:raid.markSeconds,pos:center(pick),first});
  if(first)say(r,5);
  return true;
}
// Gem fires her orbital laser at the marked joint, the open core, else the body; Sonnet takes the drones first.
export function gemPick(r,def,u){
  const boss=contact(r,c01Id);
  if(alive(boss)&&r.plaza?.duelAt!=null){
    const marked=liveParts(r,c01Giant,'joint').find(v=>v.markedUntil>r.time);
    const core=contact(r,'raid-c01-core');
    return marked??(core&&!core.untargetable&&core.hp>0?core:boss);
  }
  return r.units.filter(v=>v.type==='drone'&&alive(v)&&distance(center(v),center(u))<raid.gemLaser.reach&&r.visible(u,v))
    .sort((a,b)=>distance(a,u)-distance(b,u))[0]??null;
}
export function sonnetPick(r,def,u){
  return r.units.filter(v=>v.type==='drone'&&alive(v)&&v.awake&&distance(center(v),center(u))<raid.sonnetFire.reach&&r.visible(u,v))
    .sort((a,b)=>horizontal(a,r.actor)-horizontal(b,r.actor))[0]??null;
}
export function sonnetRepair(r,sonnet){
  const a=r.actor;
  if(a.hp>a.maxHp*raid.repairAt||a.hp<=0)return false;
  a.hp=Math.min(a.maxHp,a.hp+raid.repairAmount);
  r.emit('wingRepair',{id:sonnet.id,amount:raid.repairAmount,pos:center(a)});
  say(r,7);
  return true;
}
export const wingmen=[
  defineWingman({id:sonnetId,type:'sonnet',post:sonnetPost,slot:{side:28,up:7,back:-16},damageTaken:.6,fire:raid.sonnetFire,
    aggro:{range:72,share:.5},abilities:[{id:'repair',limit:1,when:r=>r.actor.hp<=r.actor.maxHp*raid.repairAt,act:(r,u)=>sonnetRepair(r,u)}]}),
  defineWingman({id:gemId,type:'gem',post:gemPost,slot:{side:-32,up:30,back:-10},damageTaken:.6,fire:raid.gemLaser,speed:52,
    aggro:{range:60,share:.18},abilities:[{id:'mark',first:null,every:raid.markEvery,
      // The first mark waits for the C-01 broadcast (T-04) to end so T-05 lands on it.
      when:r=>r.plaza?.duelAt!=null&&r.time>=r.plaza.duelAt+raid.markFirst&&(r.plaza.radioDone??0)>=4,
      act:(r,u)=>markJoint(r,u)}]}),
];
export const wingPick=(r,def,u)=>def.id===gemId?gemPick(r,def,u):sonnetPick(r,def,u);
export {cap,wingState,wingUnit};
