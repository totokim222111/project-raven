// S9-A chapter 9 combat: roster, field pilots, weight-pod buff, the Llama duel's own attacks.
import {emplacements} from '../content/emplacements.mjs';
import {enemies,stageList} from '../content/stages.mjs';
import {flyEnemy,updateVolley} from '../engine/enemy-flight.mjs';
import {ballisticPlan,fireEnemyProjectile} from '../engine/enemy-projectiles.mjs';
import {bearing,center,clamp,distance,horizontal,moveBody,terrainHeight,unit,worldMeters,wrap} from '../engine/space.mjs';
import {openBoss} from './boss-combat.mjs';
import {launchMode} from '../content/weapon-launch.mjs';
// Llama's frame (D-10 A coat, BZ-08 and twin pods on her joints) is defined once in llama-kit (shared with A-06).
import {llamaModel} from './llama-kit.mjs';
import {arena,auxMounts,bossStart,bridgeTop,cap,ink,station} from './ark-layout.mjs';

export const llamaId='ark-llama';
export const alive=u=>u?.hp>0&&!u.departed;
export const contact=(r,id)=>r.units.find(u=>u.id===id);
export const say=(r,n)=>r.radio('s09-t'+String(n).padStart(2,'0'));

const port=stageList[4];
const frame=(source,name,model,hp,stability,rest)=>({...enemies[source],boss:null,guard:null,fieldBoss:false,
  name,model,hp,stability,...rest});
const shot=(damage,speed,reach,impact,rest={})=>({windup:.66,count:1,interval:.15,damage,speed,reach:worldMeters(reach),impact,...rest});
// Field values. Drone and heavy numbers from the original table (heavy: cannon 310, rockets 95 x 6).
export const droneVolley=shot(48,84,325,21,{count:2,interval:.18,windup:.55});
export const cannonVolley={...shot(62,96,205,35,{windup:.74}),pellets:5};
export const rocketVolley=shot(95,70,300,40,{windup:.9,count:6,interval:.12,
  weapon:{kind:'missile',turnRate:.45,trail:'smoke',tracer:true,minAngularDegrees:.25}});
const marker={unarmed:true,speed:0,altitude:0,volley:null,flightRole:'fixed'};
const emptyBoss={patterns:{},phases:[{at:1,rotation:[]},{at:.5,rotation:[]},{at:.25,rotation:[]}]};
export const arkEnemies={
  drone:frame('drone','해적 요격 드론','field-11',950,260,{center:1.8,radius:2.4,speed:15,cycle:3.9,volley:droneVolley,damage:48}),
  heavy:frame('spam','파생 라마 중장형',port.enemies['파생 라마'].model,5400,1320,{center:2.9,radius:3.6,speed:12,cycle:3.4,
    range:34,flightRole:'heavy',hullScale:1.3,manualPaint:ink.rust,markerColor:ink.crimson,volley:cannonVolley,damage:62}),
  scraper:frame('spam','스크래퍼 봇',port.enemies['스크래퍼 봇'].model,1250,420,{speed:21,damage:110,range:7}),
  // Facility targets: the field module draws the GLB pod and shutter; the unit carries AP, lock and HUD.
  pod:frame('spam','오픈 가중치 살포 포드','observatory-relay',3200,99999,{...marker,center:8,radius:6.2,hullScale:.02}),
  shutter:frame('spam','주 추진기 셔터','observatory-relay',4000,99999,{...marker,center:8,radius:7,hullScale:.02}),
  llama:frame('spam','라마 · 라마 본함 커스텀',llamaModel,21500,2650,{boss:emptyBoss,speed:24,staggerDuration:1.2,
    directMultiplier:1.8,impactRecovery:178,center:4.6,radius:4.6,hullScale:1.62,markerColor:ink.gold}),
};
// Fixed batteries keep the turret family (models TA/TB, aim lamps, warnings, shared budget) with chapter values.
const em=emplacements.EM,eg=emplacements.EG;
const mortar=(damage,count,interval,blast)=>({...em.volley,damage,count,interval,
  weapon:{...em.volley.weapon,blastRadius:worldMeters(blast)}});
export const turretSpecs={
  flak:{...em,name:'해적 함선 대공 포대',hp:2800,stability:700,cycle:10,volley:mortar(260,2,.35,11)},
  sentry:{...eg,name:'3자매가 남긴 무인 방어 포대'},
  aux:{...em,name:'함교 보조 포탑',hp:2800,stability:700,cycle:10,volley:mortar(260,3,.6,11)},
};
export const turretBounty={flak:4500,sentry:1800,aux:0};
// The spawn and checkpoint paths build an emplacement from the shared catalog; this applies the chapter row.
export function fitTurret(r,u){
  const role=u.emplacement?.deployment?.arkRole;
  if(!role)return;
  const spec=turretSpecs[role];
  if(u.spec===spec)return;
  u.arkRole=role;u.spec=spec;u.stability=spec.stability;
  if(u.maxHp!==spec.hp){
    const old=u.maxHp;
    u.maxHp=spec.hp;u.hp=u.hp>=old?spec.hp:u.hp>0?Math.max(1,Math.round(u.hp/old*spec.hp)):0;
  }
  u.bounty=turretBounty[role];
}

// --- weight pods ------------------------------------------------------------------------------
export const podPulseSeconds=30,podBuffStep=.10,podBuffMax=3,podBonusWindow=180;
export const buffable=u=>alive(u)&&!u.spec.boss&&!u.emplacement&&!u.spec.unarmed;
export function podPulse(r){
  const s=r.ark,live=r.units.filter(u=>u.type==='pod'&&alive(u));
  if(!live.length||s.podsClear)return;
  s.buff=Math.min(podBuffMax,(s.buff??0)+1);s.pulseAt=r.time;
  for(const u of r.units)if(buffable(u))u.arkBuff=s.buff;
  r.emit('arkPodPulse',{level:s.buff,pods:live.map(u=>u.id),pos:center(live[0])});
}
export function clearBuff(r){
  r.ark.buff=0;
  for(const u of r.units)u.arkBuff=0;
  r.emit('arkBuffCleared',{});
}
// Buffed craft: scale the rounds fired this tick (all projectile weapons share this path).
export function buffShots(r,id){
  const u=contact(r,id);
  if(!u?.arkBuff||!buffable(u))return;
  const k=1+podBuffStep*u.arkBuff;
  for(const p of r.projectiles)if(p.ownerId===id&&!p.arkBuffed&&p.age<1e-6){p.damage*=k;p.arkBuffed=true;}
}

// --- field pilots -----------------------------------------------------------------------------
// Heavies guard their deck: a 55 m leash and never below the deck they were posted on.
function heavyPilot(r,u,dt){
  flyEnemy(r,u,dt);
  const home=u.home??u,away=horizontal(u,home);
  if(away>55)moveBody(u,(home.x-u.x)/away*u.spec.speed*1.6,(home.z-u.z)/away*u.spec.speed*1.6,dt,r.stage);
  const floor=Math.max(terrainHeight(u,r.stage),horizontal(u,home)<45?home.y-1:0);
  u.y=Math.max(floor,Math.min(u.y,floor+9+6*Math.max(0,Math.sin(r.time*.9+u.seed))));
  if(!u.aim&&r.time>=(u.rocketAt??r.time+2.5+u.seed%2)&&distance(center(u),center(r.actor))<rocketVolley.reach&&r.visible(u,r.actor)){
    u.rocketAt=r.time+u.spec.cycle*2.6;u.cool=0;
    updateVolley(r,u,dt,rocketVolley);
    return;
  }
  u.rocketAt??=r.time+2.5+u.seed%2;
  updateVolley(r,u,dt,u.aim?.volley??cannonVolley);
}
function scraperPilot(r,u,dt){
  flyEnemy(r,u,dt);u.cool-=dt;
  if(u.cool<=0&&distance(center(u),center(r.actor))<10&&r.visible(u,r.actor)){
    r.hit(r.actor,110,65,'enemy',center(r.actor),1,'blade',center(u));
    r.actor.en=Math.max(0,r.actor.en-180);u.cool=2.7;
  }
}

// --- the Llama duel ---------------------------------------------------------------------------
// Unique attacks run between the shared arsenal casts (boss-combat bossTactics). VLS is the pod
// salvo: it climbs out of the shoulder cells and comes down on a spaced carpet of amber impact rings.
// The launch mode comes from the MISSILE-2 launch table (content/weapon-launch.mjs): the twelve-cell shoulder pods
// (an MSL16_Pod variant, no shop row) fall under its 8-round rule and launch vertically. The flight itself stays
// the ballistic carpet in fireSalvo (climb out of the cells, come down on the amber rings).
export const llamaPods=Object.freeze({id:'ark-llama-pods',trajectory:'guided',burst:12,allowed:['rs','ls']});
export const llamaSalvo={launch:launchMode(llamaPods,'rs'),name:'해적 폭격 미사일',count:llamaPods.burst,damage:130,impact:70,speed:62,
  gravity:46,blast:12,spacing:9.4,tell:.9,interval:.045};
export const llamaBazooka={name:'오픈 웨이트 산탄 바주카',pellets:6,damage:120,impact:150,speed:82,reach:72,spread:.075,tell:.7,reload:1.6};
export const llamaVolley={name:'자유의 일제 사격',tell:2.2,punish:2.2,share:.29};
export const enrageSeconds=200;
export const supportName='함포 지원';
const bossVolley=(damage,speed,reach,impact,weapon)=>({windup:0,count:1,interval:0,damage,speed,reach,impact,weapon});

function tell(r,u,kind,name,windup,announcedDamage){
  u.attackWarningUntil=Math.max(u.attackWarningUntil??0,r.time+windup);
  r.emit('warning',{id:u.id,kind,name,pos:center(u),windup,phase:u.bossPhase,announcedDamage});
  r.emit('incomingPing');
}
function holdShared(u,until){
  const brain=u.duelCombat;
  if(brain){brain.nextAttack=Math.max(brain.nextAttack??0,until);brain.laserAt=Math.max(brain.laserAt??0,until+1.5);}
}
export function startUnique(r,u,kind){
  const t=r.time,a=r.actor;
  const at=t+(kind==='volley'?llamaVolley.tell:kind==='vls'?llamaSalvo.tell:llamaBazooka.tell);
  u.arkAttack={kind,at,index:0,cast:{received:0,at,weapon:{kind}},point:center(a),yaw:bearing(u,a)};
  holdShared(u,at+(kind==='volley'?llamaVolley.punish:2)+.4);
  if(kind==='volley'){
    tell(r,u,'volley',llamaVolley.name,llamaVolley.tell,Math.round(a.maxHp*llamaVolley.share));
    r.emit('counterAim',{id:u.id,pos:center(u)});
    r.emit('arkVolleyTell',{id:u.id,seconds:llamaVolley.tell,pos:center(u)});
  }else if(kind==='vls')tell(r,u,'missile',llamaSalvo.name,llamaSalvo.tell,llamaSalvo.damage*4);
  else tell(r,u,'burst',llamaBazooka.name,llamaBazooka.tell,llamaBazooka.damage*llamaBazooka.pellets);
  r.emit('arkUnique',{id:u.id,kind,at,pos:center(u)});
}
function carpet(r,u){
  const a=r.actor,v=a.travelVelocity??{x:a.vx,y:a.vy,z:a.vz},p=center(a),lead=1.6;
  const aim={x:p.x+v.x*lead,z:p.z+v.z*lead},yaw=bearing(u,aim),fx=Math.sin(yaw),fz=-Math.cos(yaw),g=llamaSalvo.spacing;
  const cells=[];
  for(let row=0;row<3;row++)for(let col=0;col<4;col++){
    const along=(row-1)*g,across=(col-1.5)*g+(row%2?g*.5:0);
    const x=aim.x+fx*along-fz*across,z=aim.z+fz*along+fx*across;
    cells.push({x:clamp(x,-arena.x+4,arena.x-4),z,y:0});
  }
  for(const c of cells)c.y=terrainHeight({...c,y:999,radius:.5},r.stage);
  return cells;
}
function fireSalvo(r,u,attack,direct=false){
  const origin=center(u),points=attack.points??=carpet(r,u);
  const i=attack.index,side=i%2?1:-1,yaw=bearing(u,r.actor);
  const cell={x:origin.x+Math.cos(yaw)*side*1.36*u.spec.hullScale,y:origin.y+1.2*u.spec.hullScale,z:origin.z+Math.sin(yaw)*side*1.36*u.spec.hullScale};
  const v=bossVolley(llamaSalvo.damage,llamaSalvo.speed,worldMeters(600),llamaSalvo.impact,
    {kind:'mortar',ballistic:true,gravity:llamaSalvo.gravity,blastRadius:worldMeters(llamaSalvo.blast),warningFromLaunch:true,
      trail:'smoke',tracer:true,minAngularDegrees:.25,launch:llamaSalvo.launch});
  const target=points[i%points.length];
  const plan=direct?null:ballisticPlan(r,cell,target,{x:0,y:0,z:0},v);
  const p=fireEnemyProjectile(r,u,cell,target,direct?{...v,speed:96,weapon:{...v.weapon,ballistic:false}}:v,r.actor,plan);
  Object.assign(p,{bossRound:'salvo',bossAttack:attack.cast,arkSalvo:true});
  if(i===0)r.emit('enemyFire',{id:u.id,pos:cell,dir:unit(0,1,0),action:'missile'});
}
function fireBazooka(r,u,attack,pellets=llamaBazooka.pellets,spread=llamaBazooka.spread){
  const origin=center(u),aim=attack.point,yaw=bearing(origin,aim),pitch=Math.atan2(aim.y-origin.y,horizontal(origin,aim));
  for(let i=0;i<pellets;i++){
    const off=(i-(pellets-1)/2)*spread,lift=(i%2?1:-1)*spread*.35;
    const dir={x:Math.sin(yaw+off)*Math.cos(pitch+lift),y:Math.sin(pitch+lift),z:-Math.cos(yaw+off)*Math.cos(pitch+lift)};
    const p=r.shot('enemy',origin,dir,llamaBazooka.speed,llamaBazooka.damage,llamaBazooka.impact,llamaBazooka.reach,'enemy',null,i);
    Object.assign(p,{ownerId:u.id,bossRound:'bazooka',bossAttack:attack.cast});
  }
  r.emit('enemyFire',{id:u.id,pos:origin,dir:unit(Math.sin(yaw),0,-Math.cos(yaw)),action:'nova'});
  r.emit('bossSignature',{id:u.id,name:llamaBazooka.name,pos:origin});
}
export function resolveUnique(r,u){
  const attack=u.arkAttack,t=r.time;
  if(!attack||t<attack.at)return;
  if(attack.kind==='bazooka'){
    attack.point=center(r.actor);
    fireBazooka(r,u,attack);
    u.arkAttack=null;
    openBoss(r,u,'recovery',llamaBazooka.reload);
    r.emit('arkReload',{id:u.id,seconds:llamaBazooka.reload,pos:center(u)});
    afterUnique(r,u,'bazooka');
    return;
  }
  if(attack.kind==='vls'){
    while(attack.index<llamaSalvo.count&&t>=attack.at+attack.index*llamaSalvo.interval){fireSalvo(r,u,attack);attack.index++;}
    if(attack.index>=llamaSalvo.count){u.arkAttack=null;openBoss(r,u,'recovery',1.2);afterUnique(r,u,'vls');}
    return;
  }
  // Free volley: every magazine at once (bazooka fan, the twelve cells flat, the arsenal), one shared budget.
  attack.point=center(r.actor);
  fireBazooka(r,u,attack,9,.11);
  attack.points=carpet(r,u);
  for(attack.index=0;attack.index<llamaSalvo.count;attack.index++)fireSalvo(r,u,attack,true);
  r.emit('bossArsenalFire',{id:u.id,kind:'volley',name:llamaVolley.name,pos:center(u),phase:u.bossPhase,lanes:21});
  r.emit('arkVolley',{id:u.id,pos:center(u)});
  u.arkAttack=null;
  openBoss(r,u,'recovery',llamaVolley.punish);
  afterUnique(r,u,'volley');
}
function afterUnique(r,u,kind){
  const s=r.ark,t=r.time;
  s.uniques=(s.uniques??0)+1;
  if(kind==='volley')s.volleys=(s.volleys??0)+1;
  // Phase 3 chains volley -> bazooka -> volley; earlier phases space the uniques out.
  if(u.bossPhase>=3&&kind==='volley'&&!s.chainBazooka){s.chainBazooka=true;s.nextUnique=t+llamaVolley.punish+.25;s.queued='bazooka';return;}
  if(u.bossPhase>=3&&kind==='bazooka'&&s.chainBazooka){s.chainBazooka=false;s.nextUnique=t+llamaBazooka.reload+.35;s.queued='volley';return;}
  s.nextUnique=t+((u.bossPhase>=3?7.5:u.bossPhase===2?8.5:10.5)+(kind==='volley'?1.5:0))*(s.enraged?.55:1);
}
function chooseUnique(r,u){
  const s=r.ark;
  if(s.queued){const k=s.queued;s.queued=null;return k;}
  if(u.bossPhase>=2&&!s.firstVolley){s.firstVolley=true;return 'volley';}
  const turn=s.uniqueTurn=(s.uniqueTurn??0)+1;
  if(u.bossPhase>=3)return turn%2?'volley':'vls';
  if(u.bossPhase===2)return ['bazooka','vls','volley'][turn%3];
  return turn%2?'bazooka':'vls';
}
export function contain(u){
  const s=station(u.z);
  if(Math.abs(u.x)>arena.x-u.radius)u.x=Math.sign(u.x)*(arena.x-u.radius);
  if(s<arena.s0+u.radius)u.z=900-(arena.s0+u.radius);
  if(s>arena.s1-u.radius)u.z=900-(arena.s1-u.radius);
  // Stay within reach of the bridge fight (no hiding high above the pilot's guns).
  u.y=Math.min(u.y,bridgeTop+30);
}
function llamaPilot(r,u,dt){
  const s=r.ark,t=r.time,a=r.actor;
  if(s.duelAt==null){u.yaw=bearing(u,a);u.vx=u.vy=u.vz=0;return true;}
  contain(u);
  // Soft enrage past 200 s: a quicker arsenal and closer uniques, so no duel stalls (empty magazines, pure evasion).
  if(!s.enraged&&t-s.duelAt>=enrageSeconds){s.enraged=t;u.bossBalance.arsenal=Math.max(u.bossBalance.arsenal??1,1.8);r.emit('arkEnrage',{id:u.id,pos:center(u)});}
  if(u.stagger>0||u.recoil>0){u.arkAttack=null;return true;}
  if(u.arkAttack){u.yaw=wrap(u.yaw+clamp(wrap(bearing(u,a)-u.yaw),-2.4*dt,2.4*dt));resolveUnique(r,u);return true;}
  const brain=u.duelCombat;
  if(!brain?.attack&&t>=(s.nextUnique??s.duelAt+4.2)&&u.bossOpeningUntil<=t&&r.visible(u,a)&&
     t>=(u.attackWarningUntil??0)){
    startUnique(r,u,chooseUnique(r,u));
    return true;
  }
  // Slow heavy brawler: drift to the near-mid band (25~45 m) above the bridge when the shared AI rests.
  const range=horizontal(u,a),yaw=bearing(u,a),side=Math.sin(t*.47+u.seed)>0?1:-1;
  const pull=clamp((range-35)*.6,-14,16),strafe=9*side;
  const goal={x:u.x+Math.sin(yaw)*pull+Math.cos(yaw)*strafe,z:u.z-Math.cos(yaw)*pull+Math.sin(yaw)*strafe};
  const speed=Math.min(u.spec.speed,Math.hypot(goal.x-u.x,goal.z-u.z)*1.4);
  const d=unit(goal.x-u.x,0,goal.z-u.z);
  moveBody(u,d.x*speed,d.z*speed,dt,r.stage);
  // Follow the pilot's altitude (down to the waves if need be) so the brawl stays at 25~45 m.
  const floor=terrainHeight(u,r.stage),height=clamp(a.y+6+Math.sin(t*.6+u.seed)*5,floor+2,bridgeTop+30);
  u.y=clamp(u.y+clamp(height-u.y,-9*dt,9*dt),floor,arena.ceiling-12);
  u.yaw=wrap(u.yaw+clamp(wrap(yaw-u.yaw),-2*dt,2*dt));
  contain(u);
  return true;
}

export function pilot(r,u,dt){
  if(u.stagger>0||u.recoil>0)return u.spec.boss?llamaPilot(r,u,dt):true;
  switch(u.type){
    case 'pod':case 'shutter':u.vx=u.vy=u.vz=0;return true;
    case 'heavy':heavyPilot(r,u,dt);return true;
    case 'scraper':scraperPilot(r,u,dt);return true;
    case 'drone':flyEnemy(r,u,dt);updateVolley(r,u,dt,droneVolley);return true;
    case 'llama':return llamaPilot(r,u,dt);
  }
  return false;
}
// Phase 3 (D-1): both auxiliary turrets cut after phase 2 opened, or AP 25%, whichever comes first.
export function advancePhase(r,u){
  if(!alive(u)||u.bossPhase<2||u.bossPhase>=3)return;
  const aux=auxMounts.map(m=>contact(r,m.id));
  const cut=aux.every(v=>v&&v.hp<=0);
  if(cut||u.hp<=u.maxHp*.25){
    u.bossPhase=3;r.ark.phase3=cut?'turrets':'ap';
    r.emit('bossPhase',{id:u.id,phase:3,pos:center(u),cause:r.ark.phase3});
  }
}
export function resetDuel(u){
  Object.assign(u,{x:bossStart.x,z:bossStart.z,y:bossStart.height,arkAttack:null});
}
export {cap};
