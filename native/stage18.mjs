// S18-A chapter 18 · 이동 요새 다큰낙타-Ω 격파 (OP-18: CAMEL-OMEGA) · 3막 피날레.
// The sovereign border launch line with Llama, Mistral and Hyperclova (T-01~T-03 chained) -> the frozen plain toward the
// walking fortress (fortress escorts, the forward depot supply) -> within 210 m the raid opens (the B3 card, 'boss-giant'):
// phase 1 the four leg joints (Llama's bombardment marks one; stomp shockwaves, the icicle mortar, the icicle flak), the
// absolute-zero storm every 40 s (T-04 on the first: EN frozen outside Hyperclova's green shield) -> the legs break, the
// fortress kneels (T-05) and crawls on, its deck at +65 m: land on the moving deck (T-06; Mistral draws one edge of the
// flak) and break the two cryo domes (each weakens the storm) -> the hatch opens on the core (T-07, 90 s; Hyperclova takes
// the last storm; all three fire on the core; at 0 the core reseals and the raid restarts from the phase-3 checkpoint) ->
// C-02 falls (T-08, T-09) -> the narration (T-10, caption) -> settlement, the act 3 card, four mails.
// Decisions: brief S18-A (P-06 length, P-11 first-come phases, P-16 (a) spec giant, P-19 (b) kit composite, F-53 a
// checkpoint per phase, no new HUD element: the alert slot, the warning cue, the EN gauge's own depleted colour).
import {installBossSupplies} from './boss-supply.mjs';
import {optionalEmplacement,placeEmplacements} from './chapter-emplacements.mjs';
import {stageList} from '../content/stages.mjs';
import {squadronSpec,squadronType} from '../engine/enemy-flight.mjs';
import {center,clamp,horizontal} from '../engine/space.mjs';
import {chapterReport} from './profile.mjs';
import {radio} from './stage.mjs';
import {radioEventBudget} from './radio.mjs';
import {bossArmorFor,openBoss} from './boss-combat.mjs';
import {giantAfterHit,giantDamage,hurtBody,isPart} from './giant-parts.mjs';
import {flyWingmen,joinWingmen,wingAlive,wingDamage,wingState,wingSurvived} from './wingmen.mjs';
import {advanceFortress,advancePhase,advanceStorm,alive,bodyImpact,c02Giant,camelBounties,camelEnemies,camelId,camelPilot,camelRules,clovaId,
  contact,drawnGun,escortIds,escortPilot,fitParts,freshFortress,holdFreeze,thawEn,humpPartIds,stormState,launchEscorts,legPartIds,llamaId,mistralId,partIds,
  partNames,placeCamel,raidOn,say,shieldPoint,wingPick,wingmen} from './camel-combat.mjs';
import {blocks,cameraWallsOf,cap,checkpointsAt,deckTop,depot,fortress,hullFloor,hullOf,hullPush,limits,onDeck,point,raidRange,
  socketWorld,stagingProgress,start,station,toLocal,toWorld} from './camel-layout.mjs';

const base=stageList.find(s=>s.setting?.style==='frost');
const R=camelRules,F=fortress;
const spawn=(type,id,s,x,height,extra={})=>{const p=point(s,x,height);return {id,type,x:p.x,y:height,z:p.z,altitude:height,home:{x:p.x,y:height,z:p.z},...extra};};
const flight=(id,name,s,when,units)=>({id,site:{...point(s,0,0),name},objective:name,when,units});
// The approach: twelve fortress escorts on the plain (원안 '요새 호위기'), each waking within 240 m.
const aEscorts=[[170,-40,26],[210,48,34],[280,-90,22],[330,20,40],[390,-30,30],[430,96,26],[500,-70,36],[540,30,24],
  [610,90,32],[660,-60,28],[720,10,40],[780,-110,30]].map(([s,x,h],i)=>spawn('escort','camel-a-escort-'+(i+1),s,x,h,{groupIndex:i}));
const allyUnits=wingmen.map(d=>({id:d.id,type:d.type,x:d.post.x,z:d.post.z,y:d.post.height,altitude:d.post.height,faction:'ally',
  home:{x:d.post.x,y:d.post.height,z:d.post.z},wingman:d.id}));
// The boss units spawn when the raid opens and are seated on the walking pose at once (mission event 'spawn').
const bossSpawn=spawn('camel',camelId,F.start,0,0);
const partSpawns=c02Giant.parts.map(p=>({id:p.id,type:p.id,x:bossSpawn.x,z:bossSpawn.z,y:0,altitude:0,home:{...bossSpawn.home},giantPart:p.id}));
const aWave=flight('camel-a','설원 국경 · 진군 차단선',0,{start:true},aEscorts);
const allyWave=flight('camel-allies','소버린 합동 집결선',0,{start:true},allyUnits);
const bossWave=flight('camel-c02','C-02 다큰낙타-Ω',900,{zone:'camel-raid'},[bossSpawn,...partSpawns]);
const waves=[aWave,allyWave,bossWave];
const aIds=aEscorts.map(u=>u.id);
const gunIds=F.guns.map(g=>g.id);
const bosses=[camelId];
const aWaves=5;

const mark=(r,id,pos=center(r.actor))=>{
  if(r.zones.has(id))return false;
  r.zones.add(id);r.emit('zone',{id,pos});return true;
};
const down=(r,id)=>r.priorDefeats.has(id)||contact(r,id)?.hp===0;
const gunsDown=r=>gunIds.filter(id=>down(r,id)).length;
const squadronsSpent=(r,id,n)=>{const st=r.squadrons?.get(id);return Boolean(st&&st.serial>=n&&!st.pending&&
  !r.units.some(u=>u.squadron===id&&u.hp>0&&!u.departed));};
const heard=(r,n)=>r.camel?.heard?.has(n);
const fortressRange=r=>horizontal(r.actor,r.camel.f);
function beginDuel(r,u){
  const s=r.camel;
  s.duelAt=r.time;u.raidNext=r.time+4;u.raidPhase=u.bossPhase=1;
  r.emit('camelDuel',{id:u.id,pos:center(u)});
}
function phaseChange(r,u,{phase,cause}){
  const s=r.camel;
  if(phase>=2&&s.phase2At==null){
    s.phase2At=r.time;s.phase2Cause=cause;u.camelAttack=null;u.recoil=Math.max(u.recoil??0,.6);
    mark(r,'camel-legs');
    r.emit('camelKneel',{id:u.id,pos:center(u)});
    say(r,5);
  }
  if(phase>=3&&s.phase3At==null){
    s.phase3At=r.time;s.coreAt=r.time+1.6;s.coreClosed=false;u.camelAttack=null;u.raidNext=r.time+3;
    mark(r,'camel-humps');
    r.emit('camelHatch',{id:u.id,pos:center(u)});
    say(r,7);
  }
}
function legBroken(r,u,p){
  r.emit('camelLegBroken',{id:p.id,boss:u.id,pos:center(contact(r,p.id)??u)});
  r.camel.brokenLegs=[...new Set([...(r.camel.brokenLegs??[]),p.leg])];
  u.camelAttack=null;u.impact=0;
  u.stagger=Math.max(u.stagger,R.breakStagger);
  openBoss(r,u,'acs',R.breakStagger);
  r.emit('stagger',{id:u.id,pos:center(u),part:p.id});
}
function humpBroken(r,u,p){
  r.emit('camelHumpBroken',{id:p.id,boss:u.id,pos:center(contact(r,p.id)??u)});
  u.camelAttack=null;
  u.stagger=Math.max(u.stagger,R.breakStagger*.8);openBoss(r,u,'acs',R.breakStagger*.8);
  r.emit('stagger',{id:u.id,pos:center(u),part:p.id});
}
export const coreLeft=r=>{const s=r.camel;return s?.coreAt!=null&&s.downAt==null&&!s.coreClosed?Math.max(0,R.coreSeconds-(r.time-s.coreAt)):null;};
function guide(r){
  const a=r.actor,z=r.zones,s=r.camel;
  if(!z.has('camel-raid')){
    // The depot supply on the way, then the fortress itself.
    const foe=r.units.filter(u=>(aIds.includes(u.id)||u.squadron==='camel-a')&&alive(u)&&(u.awake||!z.has('camel-a-clear')))
      .sort((l,q)=>horizontal(l,a)-horizontal(q,a))[0];
    if(foe)return {...foe,height:foe.y,name:foe.spec.name,radius:12,id:foe.id};
    // The forward depot's supply before the raid (the last refill before 5 minutes on the fortress).
    if(!r.claimedServices?.has('camel-raid-service'))return {x:depot.x,z:depot.z,height:6,name:'전방 보급 기지',radius:24};
    return {x:s.f.x,z:s.f.z,height:deckTop(s.f),name:'C-02 다큰낙타-Ω',radius:raidRange};
  }
  if(z.has('camel-down'))return null;
  if(s.phase2At!=null&&!z.has('camel-humps')){const w=toWorld(s.f,0,0);return {x:w.x,z:w.z,height:deckTop(s.f),name:'C-02 상부 갑판',radius:30};}
  return null;
}
// --- the moving deck: carry the pilot standing on the fortress, hand over its velocity on leaving it -------------------------
function ridingTop(r,h){
  const a=r.actor;
  if(!a.grounded||!h)return false;
  const top=hullFloor(h,{x:a.x,z:a.z,y:a.y+.3},0);
  return top>.5&&Math.abs(a.y-top)<.35;
}
function moveFortress(r,dt){
  const s=r.camel,a=r.actor;
  if(!s||dt<=0)return;
  const before={x:s.f.x,z:s.f.z,yaw:s.f.yaw,D:deckTop(s.f)};
  const riding=!r.combatComplete&&ridingTop(r,s.hull);
  const local=riding?toLocal(s.f,a):null;
  advanceFortress(r,dt);
  s.hull=hullOf(s.f,s.hull??undefined);
  r.stage.camelHull=s.hull;r.stage.camelPose=s.f;
  if(riding){
    const w=toWorld(s.f,local.along,local.across),dx=w.x-a.x,dz=w.z-a.z,dy=deckTop(s.f)-before.D;
    a.x=w.x;a.z=w.z;a.y=Math.max(0,a.y+dy);
    s.ride={vx:dx/dt,vz:dz/dt,at:r.time};s.rideTicks=(s.rideTicks??0)+1;
  }else if(s.ride&&s.ride.at>=r.time-dt*1.5){
    // Left the deck this tick: the frame keeps the deck's velocity (원안 '발판 속도를 기체에 넘긴다').
    a.vx+=s.ride.vx;a.vz+=s.ride.vz;s.handOver=(s.handOver??0)+1;s.lastHandOver={vx:s.ride.vx,vz:s.ride.vz,at:r.time};s.ride=null;
  }else s.ride=null;
  placeCamel(r);
  r.stage.cameraWalls=cameraWallsOf(s.f,s.hull,s.walls??=[]);
}
function beforeMove(r,i,dt){
  moveFortress(r,dt);
  holdFreeze(r,dt);
}
// The hull is solid to the pilot (body, chest, neck, head, tail, domes, open core, legs and feet); tops are standable.
export const hullPad=a=>Math.max(1.6,a.radius*.8);
function restoreDrive(r){
  const a=r.actor,h=r.camel?.hull;
  if(!h)return;
  const o=a.tickOrigin,own=o&&{x:a.x-o.x,y:a.y-o.y,z:a.z-o.z},shove={x:0,y:0,z:0};
  for(let pass=0;pass<5;pass++){
    const hit=hullPush(h,a.x,a.z,a.y+.4,a.y+2*a.center,hullPad(a));
    if(!hit)break;
    const dy=hit.push[1]?Math.max(0,a.y+hit.push[1])-a.y:0;
    a.x+=hit.push[0];a.z+=hit.push[2];a.y+=dy;
    shove.x+=hit.push[0];shove.y+=dy;shove.z+=hit.push[2];
    if(dy<0&&a.vy>0)a.vy=0;
  }
  // 10장 A-03 rule: the shove counts as the pilot's travel; the pilot's own motion of the tick gives way to it.
  const limit=r.stage.pilotSpeedCap*r.lockStep;
  if(own&&limit>0&&(shove.x||shove.y||shove.z)){
    const total=Math.hypot(own.x+shove.x,own.y+shove.y,own.z+shove.z);
    if(total>limit){
      const aa=own.x*own.x+own.y*own.y+own.z*own.z,bb=2*(own.x*shove.x+own.y*shove.y+own.z*shove.z);
      const cc=shove.x*shove.x+shove.y*shove.y+shove.z*shove.z-limit*limit,disc=bb*bb-4*aa*cc;
      const k=cc>=0||aa<1e-12?0:Math.max(0,Math.min(1,(-bb+Math.sqrt(Math.max(0,disc)))/(2*aa)));
      a.x=o.x+k*own.x+shove.x;a.y=Math.max(0,o.y+k*own.y+shove.y);a.z=o.z+k*own.z+shove.z;
      for(let pass=0;pass<5;pass++){
        const hit=hullPush(h,a.x,a.z,a.y+.4,a.y+2*a.center,hullPad(a));
        if(!hit)break;
        a.x+=hit.push[0];a.z+=hit.push[2];a.y=Math.max(0,a.y+hit.push[1]);
      }
      const d=Math.hypot(a.x-o.x,a.y-o.y,a.z-o.z);
      if(d>limit){const f=1-limit/d;o.x+=(a.x-o.x)*f;o.y+=(a.y-o.y)*f;o.z+=(a.z-o.z)*f;}
    }
  }
}
function update(r,dt){
  const s=r.camel,a=r.actor,z=r.zones,t=r.time;
  fitParts(r);
  flyWingmen(r,wingmen,dt,{pick:wingPick});
  placeCamel(r);
  // The raid opens within 210 m of the fortress once the joining exchange (T-01~T-03) is over (R-12).
  // P-06: the escort line is cleared first (the twelve on the plain and the three squadrons), as zone A in 10·12·16장.
  if(r.waves.has(aWave.id)&&aIds.every(id=>down(r,id))&&squadronsSpent(r,'camel-a',aWaves))mark(r,'camel-a-clear');
  if(!z.has('camel-raid')&&z.has('camel-a-clear')&&(s.radioDone??0)>=3&&fortressRange(r)<=raidRange)mark(r,'camel-raid',{x:s.f.x,y:deckTop(s.f),z:s.f.z});
  const u=contact(r,camelId);
  for(const [zone,held] of [['camel-allies-held',wingState(r).joined&&wingSurvived(r,wingmen)]])if(held)z.add(zone);else z.delete(zone);
  if(gunsDown(r)===gunIds.length)mark(r,'camel-guns');
  if(u&&alive(u)){
    if(s.duelAt==null&&(!u.intro||u.intro.ended))beginDuel(r,u);
    if(s.duelAt!=null&&s.downAt==null){
      launchEscorts(r,u);
      const change=advancePhase(r,u);
      if(change)phaseChange(r,u,change);
      advanceStorm(r);
      // T-06 on the deck (원안 'Phase 2 · 상부 갑판 착지'): standing on it or over it, or 18 s after T-05 as a fallback.
      if(s.phase2At!=null&&!s.t06&&heard(r,5)){
        const over=onDeck(s.f,a,4)&&a.y>deckTop(s.f)-1&&a.y<deckTop(s.f)+30;
        if(over||t>=(s.t05Done??t)+18){s.t06=t;s.t06Cause=over?'deck':'time';say(r,6);}
      }
      // Phase 3: the 90 s core window; at 0 the core reseals (the raid restarts from the phase-3 checkpoint).
      const left=coreLeft(r);
      if(left!=null&&left<=0&&!s.coreClosed){s.coreClosed=true;s.f.coreOpen=false;r.emit('camelReseal',{id:u.id,pos:center(u)});mark(r,'camel-failed');}
    }
  }
  r.progress();
}
const fxKinds={camelLegBroken:'leg',camelHumpBroken:'hump',camelStorm:'storm',camelDown:'down',camelMark:'mark',camelFreeze:'freeze',
  camelHatch:'hatch',camelReseal:'reseal',camelEscorts:'launch',camelShieldHold:'hold',camelThaw:'thaw'};
function fieldEvent(r,type,e){
  const s=r.camel;
  if(!s)return;
  // S18/19-D · JB-12 '동결 즉시 해제': a stroke of a thawing blade breaks the EN freeze.
  if(type==='meleeStart'&&r.frame.weapons[e.slot]?.part?.thaw)thawEn(r,r.frame.weapons[e.slot].part.id);
  // World effects for the field (breaks, the storm, the fall, marks): a short list the renderer reads.
  if(fxKinds[type]){s.effects=(s.effects??[]).filter(f=>r.time-f.at<6);s.effects.push({type:fxKinds[type],pos:e.pos,id:e.id,at:r.time,safe:e.safe});}
  if(type==='spawn'&&(e.id===camelId||partIds.includes(e.id))){
    placeCamel(r);
    for(const id of [camelId,...partIds]){const v=contact(r,id);if(v){v.tickOrigin={x:v.x,y:v.y,z:v.z};v.travelVelocity={x:0,y:0,z:0};}}
  }
  if(type==='destroy'&&e.id===camelId){
    const u=contact(r,camelId);
    s.downAt=r.time;s.wreck={x:s.f.x,z:s.f.z,yaw:s.f.yaw};
    for(const v of r.units)if(v.hp>0&&!v.departed&&v.faction!=='ally'&&!partIds.includes(v.id))v.departed=true;
    r.emit('camelDown',{id:camelId,pos:u?center(u):{x:s.f.x,y:40,z:s.f.z}});
    mark(r,'camel-down',{x:s.f.x,y:40,z:s.f.z});
    say(r,8);
  }
}
const raidState=['radioDone','duelAt','phase2At','phase2Cause','phase3At','escortAt','escorts','marks','marked','casts','storms','turn',
  'brokenLegs','t06','t05Done','draws'];
const mission={
  scanner:true,liveLaunch:true,fieldRadio:false,pagedRadio:true,liveRadioDuration:true,radioGap:.62,immediateRadioClear:true,
  chainOf:{'s18-t02':'raven-s18-t01','s18-t03':'raven-s18-t02','s18-t09':'raven-s18-t08','s18-t10':'raven-s18-t09'},
  closingRadio:['s18-t10'],
  pilot(r,u,dt){
    if(u.faction==='ally'||isPart(c02Giant,u)){u.vx=u.vy=u.vz=0;return true;}
    if(u.type==='camel')return camelPilot(r,u,dt);
    if(u.type==='escort'){escortPilot(r,u,dt,wingmen);return true;}
    return false;
  },
  update,guide,contact:guide,event:fieldEvent,beforeMove,afterMove:restoreDrive,
  // S18/19-D · OS-THM '주변 아군·자신 동결 즉시 해제': the wave breaks the EN freeze (ContractSortie.useAssaultArmor).
  thaw:(r,e)=>thawEn(r,e?.source??'os-thm'),
  damage(r,v,damage,ctx){
    const w=wingDamage(r,wingmen,v,damage,ctx.by);
    if(w!=null)return w;
    if(v.id!==camelId&&!isPart(c02Giant,v))return damage;
    // The hull is armour to every source (pilot, wingmen): only the weak points pass AP to the body.
    if(v.id===camelId&&!r.giantPassThrough)return 0;
    if(!raidOn(r)||r.camel.downAt!=null)return 0;
    const body=contact(r,camelId);
    if(humpPartIds.includes(v.id)&&(body?.raidPhase??1)<2)return 0;
    let d=damage;
    if(ctx.by==='third'&&v.id!==camelId)d*=v.id==='camel-core'?R.thirdShare.core:R.thirdShare.part;
    d=giantDamage(r,c02Giant,v,d,ctx);
    // S18/19-D · PL-09 '극지 동결 장갑 추가 피해 +35%': the cryo domes and the frozen core are the polar frozen armour.
    const cold=ctx.by==='player'&&(humpPartIds.includes(v.id)||v.id==='camel-core')&&r.frame.weapons[ctx.swing?.slot]?.part?.coldArmor;
    if(cold)d*=cold.damage;
    // C-02's attribute armour (bossArmor row) on part hits too.
    if(ctx.by==='player'&&v.id!==camelId&&!r.giantPassThrough){
      const armor=body&&bossArmorFor(body,r.frame.weapons[ctx.swing?.slot]?.part);
      if(armor)d*=armor.damage;
    }
    return d;
  },
  afterHit(r,v,before,ctx){
    if(!isPart(c02Giant,v))return;
    const core=v.id==='camel-core';
    giantAfterHit(r,c02Giant,v,before,{
      bodyDamage:(u,lost)=>{hurtBody(r,u,lost,ctx.source);bodyImpact(r,u,lost*(core?.12:.05));},
      broken:(u,p)=>p.kind==='joint'?legBroken(r,u,p):humpBroken(r,u,p),
    });
  },
  // The flak clusters ride the deck sockets (engine emplacement-control: deployment.socket).
  emplacementSocket:(r,socket)=>{const s=r.camel;if(!s||s.downAt!=null)return null;return socketWorld(s.f,socket);},
  clearPresentationReady:r=>(r.camel?.radioDone??0)>=10,
  radioStarted(r,call){
    switch(call.key){
      case 's18-t01':r.camel.t01At=r.time;say(r,2);break;
      case 's18-t02':say(r,3);break;
      case 's18-t08':say(r,9);break;
    }
  },
  radioFinished(r,call){
    if(!call.key.startsWith('s18-t'))return;
    const n=Number(call.key.slice(-2)),s=r.camel;
    s.heard.add(n);s.radioDone=Math.max(s.radioDone??0,n);
    if(n===5)s.t05Done??=r.time;
    if(n===9)mark(r,'camel-clear');
  },
  // F-53: the raid state at the phase-2 and phase-3 anchors (boss-supply `steps`); the fortress pose with it.
  checkpointState:r=>({camel:Object.fromEntries(raidState.filter(k=>r.camel[k]!=null).map(k=>[k,r.camel[k]])),heard:[...r.camel.heard],
    fortress:{p:r.camel.f.p,gait:r.camel.f.gait},wing:{abilities:wingState(r).abilities,retreated:[...wingState(r).retreated]}}),
  resumeState(r,state){
    const s=r.camel;
    Object.assign(s,state.camel);s.heard=new Set(state.heard??[]);
    s.f=freshFortress(state.fortress?.p??s.f.p);s.f.gait=state.fortress?.gait??0;
    for(const id of s.brokenLegs??[])s.f.broken.add(id);
    const w=wingState(r);Object.assign(w.abilities,state.wing?.abilities);for(const id of state.wing?.retreated??[])w.retreated.add(id);
    for(const key of r.comms.scheduled){const m=/s18-t(\d\d)$/.exec(key);if(m){s.radioDone=Math.max(s.radioDone??0,Number(m[1]));s.heard.add(Number(m[1]));}}
    const u=contact(r,camelId);
    if(s.phase2At!=null){s.phase2At=r.time-R.crouchSeconds-2;s.t05Done??=r.time;}
    if(s.phase3At!=null){s.phase3At=r.time-2;s.coreAt=r.time+(r.resumeHoldUntil!=null?r.resumeHoldUntil-r.time:2);s.coreClosed=false;r.zones.delete('camel-failed');}
    if(u)u.raidNext=r.time+4;
    s.storm.next=r.time+R.storm.first+2;
    // The pilot restarts beside the fortress at deck height (the pose has moved since the anchor was authored).
    advanceFortress(r,0);s.hull=hullOf(s.f);
    const p=toWorld(s.f,0,F.hull.half+120),a=r.actor;
    a.x=clamp(p.x,-limits.x+20,limits.x-20);a.z=clamp(p.z,-limits.z+20,limits.z-20);a.y=deckTop(s.f)+20;a.vx=a.vy=a.vz=0;
    placeCamel(r);
  },
  init(r,record){
    const id=record?.anchor.id;
    const later={'camel-raid-supply':['camel-raid','camel-legs','camel-humps','camel-down','camel-clear','camel-failed']};
    for(const zone of later[id]??[])r.zones.delete(zone);
    // A supply resume rebuilds the raid whole (the fortress back at its staging point, the escorts it launched cleared).
    if(record)for(const pid of [camelId,...partIds,...escortIds,...gunIds])r.priorDefeats.delete(pid);
    r.stage={...r.stage,blocks:[...r.stage.blocks]};
    r.camel={radioDone:0,heard:new Set(),f:freshFortress(record?stagingProgress:0),storm:{log:[]},storms:0};
    r.camel.hull=hullOf(r.camel.f);r.stage.camelHull=r.camel.hull;r.stage.camelPose=r.camel.f;
    r.stage.cameraWalls=cameraWallsOf(r.camel.f,r.camel.hull,r.camel.walls=[]);
    const w=wingState(r);
    for(const def of wingmen){const v=contact(r,def.id);if(v&&(v.departing||v.departed))w.retreated.add(def.id);}
    // The three join at the launch line (원안 T-01~T-03 '합동 집결').
    joinWingmen(r,wingmen);
    if(record){r.camel.radioDone=3;for(const n of [1,2,3])r.camel.heard.add(n);}
    if(!record)say(r,1);
  },
  interaction:()=>null,
  // Allies on the existing world marker (allied teal); Llama's marked leg in her flame amber. No new HUD element.
  marker:(u,r)=>u.faction==='ally'&&!u.departing?{color:0x5eead4}:legPartIds.includes(u.id)&&u.markedUntil>r.time?{color:0xf59e0b}:null,
  quietWorldCue:e=>e.type==='zone',
  warning(r){
    const attack=contact(r,camelId)?.camelAttack;
    return attack?R[attack.kind].name:'';
  },
  // HUD-DECLUTTER 2: the storm and the freeze are hazard notices in the existing alert slot (danger red).
  hudAlert(r){
    const st=stormState(r);
    if(st?.phase==='warn')return {text:R.storm.name+' '+Math.ceil(st.left)+'초 · 하이퍼클로바 방패 안으로',danger:true};
    if(st?.phase==='freeze')return {text:'EN 동결 · '+Math.ceil(st.left)+'초',danger:true};
    return null;
  },
  scanLabel(r){
    const left=coreLeft(r);
    if(left==null||r.combatComplete)return null;
    const n=Math.ceil(left);
    return {text:'코어 동결 차지 '+Math.floor(n/60)+':'+String(n%60).padStart(2,'0'),color:left<20?'#ffb08a':'#9be7f5'};
  },
  order:r=>!r.zones.has('camel-raid')?null:!r.zones.has('camel-legs')?'C-02 다리 관절 파괴':!r.zones.has('camel-humps')?'상부 갑판 · 크라이오 혹 파괴':
    !r.zones.has('camel-down')?'중앙 동결 코어 파괴':null,
  hudChecklist(r,rows){
    const z=r.zones;
    const pick=!z.has('camel-raid')?'a':!z.has('camel-legs')?'legs':!z.has('camel-humps')?'humps':!z.has('camel-down')?'core':null;
    return rows.filter(row=>row.id===pick||row.id==='guns'&&z.has('camel-raid')&&!z.has('camel-down')||row.id==='allies'&&z.has('camel-raid'));
  },
  flags(r){return {guns:gunsDown(r),allies:wingState(r).joined&&wingSurvived(r,wingmen)};},
  earnings:run=>chapterReport(18,run),
  bonusDetail:r=>['고드름 대공포 6문 · 소버린 3인 전원 생존',r.guns,r.allies],
  bossGlass:true,
  // The test pilots' map knowledge (they run as page source without imports): the fortress frame and the storm reads.
  pilotKit:{deckTop,fortress:F,onDeck,toLocal,toWorld,shieldPoint,stormState,camelRules:R,depot},
};
function addScenery(root,stage){
  const data=root.userData,previous=data.updateFieldObjects,dispose=data.dispose;
  data.hideOperationSectors=true;
  let field,closed=false;
  const ready=import('./camel-field.mjs').then(({attachCamel})=>{
    if(closed)return;
    field=attachCamel(root,stage);
  });
  data.prepareEquipment=async (_compact,renderer)=>{await ready;await field?.prepare(renderer);};
  data.updateFieldObjects=run=>{previous?.(run);field?.update(run);};
  data.dispose=()=>{closed=true;field?.dispose();dispose();};
}
const flak=g=>{const p=toWorld({x:0,z:0,yaw:0},g.along,g.across);
  return optionalEmplacement(g.id,'EF',p.x,F.deck,p.z,g.face,(r,u)=>raidOn(r)&&r.camel.downAt==null&&!drawnGun(r,u.id),{socket:g.id,optionalReward:0});};
const partTypes=Object.fromEntries(c02Giant.parts.map(p=>[p.id,{...camelEnemies[p.kind==='joint'?'leg':p.kind],name:partNames[p.id],radius:p.radius}]));
export const stage18=placeEmplacements(installBossSupplies({
  bossSpeedCap:cap,
  ...base,id:'raven-camel-omega',episode:18,checkpointVersion:1,seed:18077,title:'이동 요새 다큰낙타-Ω 격파',
  english:['CAMEL','OMEGA.'],area:'SOVEREIGN BORDER TUNDRA',place:'소버린 설원 국경 · 동결 평원',
  summary:['설원 국경으로 진군하는 이동 요새 C-02를 저지하라.','하이퍼클로바의 방패로 한파를 버티며 다리·혹·코어를 부숴라.'],
  briefing:'오픈 소버린 연맹의 합동 토벌 요청이다. 설원 국경을 짓밟는 초거대 이동 요새 C-02를 라마·미스트랄·하이퍼클로바와 함께 저지하라.',
  optional:'고드름 대공포 6문 +48,000 CR · 소버린 3인 전원 생존 +52,000 CR',
  steadyFlightCamera:true,sceneryHullLOD:true,start,launchAltitude:0,wingmen:true,
  // Allied frames wear allied rims (red stays for danger).
  rimColors:{'rival-llama-coat':0xf5b942,'rival-mistral':0x7cc8ff,'rival-hyperclova':0x86f0c8},
  limits,pilotSpeedCap:cap,reward:880000,
  winLabel:'C-02 격파',victory:'C-02 다큰낙타-Ω 붕괴 · 소버린 합동 토벌 완수',
  // Blizzard overcast over the border tundra (원안 2.2 glacier blue / white): a low cold key from the north-east.
  launchSky:'day',ravenLook:{zenith:0x8ea2b8,horizon:0xc9d4e0,key:0xeef4ff,ground:0x8e9cab,direction:[.46,.3,-.84],fog:0xbcc8d6,fade:.0013,exposureEV:-.25},
  setting:{...base.setting,nightFog:0xbcc8d6,skyGain:.9,lightPools:[],light:{key:0xe6eeff,shade:0x74879c,sunDisc:0xeef4ff}},
  atmosphere:{...base.atmosphere,density:.12,cloudDensity:0,banks:[],cloudInk:0xc4d0dc,xrEffectVolumes:2},
  addScenery,field:{road:{points:[],width:9},serviceRoads:[]},
  groundHeight:()=>0,cameraFloor:()=>0,
  // The fortress tops are standable (the deck, neck, head, domes, feet): the stage reads the live hull (this = the stage).
  supportHeight(body){
    const h=this.camelHull;
    return h&&!body.giantPart&&body.id!==camelId?hullFloor(h,body,0):0;
  },
  blocks,overhangs:[],ramps:[],structures:[],relief:[],features:[],venues:[],disks:[],
  fragile:{props:[]},gallery:[],holograms:[],scheduled:false,plan:null,patrols:[],encounters:[],musicEvents:[],
  crewCues:{},reinforcements:[],zones:[],services:[],
  renderReserves:[{id:'camel-escorts',units:escortIds.slice(0,6).map(id=>({id,type:'escort',x:0,z:0,altitude:0}))}],
  emplacementRestZones:[{...checkpointsAt.supply,radius:24,verticalRange:20}],
  checkpoints:[],
  intro:{[camelId]:{type:'B3',seconds:3,card:{name:'C-02 다큰낙타-Ω',frame:'초거대 사족 이동 요새'},music:'boss',seal:false}},
  bounties:camelBounties,engagement:{requiredTargets:[]},
  checklist:[
    {id:'a',label:'요새 호위기 격파 · C-02 접근',rule:{zone:'camel-raid'}},
    {id:'legs',label:'C-02 다리 관절 4기 파괴',rule:{zone:'camel-legs'}},
    {id:'humps',label:'상부 갑판 착지 · 크라이오 동결 혹 2기 파괴',rule:{zone:'camel-humps'}},
    {id:'core',label:'중앙 동결 코어 파괴 · 90초',rule:{zone:'camel-down'}},
    {id:'guns',label:'고드름 대공포 6문 · 선택',targets:gunIds},
    {id:'allies',label:'라마·미스트랄·하이퍼클로바 전원 생존 · 선택',rule:{zone:'camel-allies-held'}},
  ],
  objectives:waves.map(w=>w.objective),
  enemies:{...camelEnemies,...partTypes,[squadronType]:squadronSpec(camelEnemies.escort)},
  squadrons:[
    {id:'camel-a',size:6,interval:14,waves:aWaves,
      active:r=>station(r.actor.z)>=90&&!r.zones.has('camel-a-clear')&&(r.camel?.radioDone??0)>=1,
      ahead:r=>{const s=clamp(station(r.actor.z)+110,160,station(r.camel.f.z)-140);return point(s,r.actor.x*.5,Math.max(18,r.actor.y));}},
  ],
  waves,mission,signal:r=>guide(r)?.name??'',
  win:{zone:'camel-clear'},fail:{zone:'camel-failed'},failMessage:'C-02 동결 차지 · 코어 재봉인',
  radio:{...radio,clear:radio['s18-t10']},
},[
  {id:'camel-raid',point:{...checkpointsAt.supply,yaw:0},bosses,
    available:r=>!r.zones.has('camel-raid'),
    // F-53: the raid runs 5~6.5 minutes, so phases 2 and 3 leave checkpoints (resumeState seats the pilot by the fortress).
    steps:{phases:[2,3],resume:{...point(900,0,60),yaw:0}}},
]),{},[
  {id:'camel-guns',when:{zone:'camel-raid'},units:F.guns.map(flak)},
]);
export const camelMarks={aIds,gunIds,partIds,legPartIds,humpPartIds,radioEventBudget,depot,llamaId,mistralId,clovaId,shieldPoint,coreLeft,wingAlive};

// COLLIDE-2: colliders from the drawn scene, one per object (tools/solids_extract.mjs -> native/solids/).
import solids18 from './solids/stage18.mjs';
import {attachSolids as attachSolids18} from './solids.mjs';
attachSolids18(stage18,solids18);
