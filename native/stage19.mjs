// S19 chapter 19 · 도파민 역주행: 스마일 가면 강림 (OP-19: DOPAMINE RUSH) · 4막 개막 · chapter type 'invincible' (P-05 (a)).
// Silverhand's briefing (T-01) on the feed highway -> Zone A: Qwen joins (T-02) and her Bao Bits sweep the like drone swarm
// while the pilot runs against the flow; the Smile Mask comes down through the clouds (T-03, the B3 card, 'boss-ace-b') and
// rains notification badge bombs -> Zone B: the scrolling ramp (the deck runs back like a conveyor), the dopamine pulse drags
// the reticle (T-05); golden like drone 1호 runs and dies (T-04), 2호 runs along the left overpass -> Zone C: the last ramp
// to the broadcast ring at +320 m (the supply pad), 3호 with the strong shield circles the ring; it falls (T-06), the mask
// laughs and sinks away to the desert, the quake alarm (T-07), Silverhand's 4,000B line over the settlement (T-08).
// Decisions: brief S19 (P-05 (a) the mask is invulnerable and the boss of the chapter is the three golden drones; P-09 (a)
// the pulse drags only the reticle; P-02 (b) the 4,000B line is shown as the 원안 phrase under the act caps; a checkpoint
// before each drone; '10분 이내' converted by the chapter length rule; 'boss-ace-b').
import {installBossSupplies} from './boss-supply.mjs';
import {placeEmplacements} from './chapter-emplacements.mjs';
import {stageList} from '../content/stages.mjs';
import {squadronSpec,squadronType} from '../engine/enemy-flight.mjs';
import {center,clamp,moveBody} from '../engine/space.mjs';
import {cutAssault} from '../engine/assault-drive.mjs';
import {chapterReport} from './profile.mjs';
import {radio} from './stage.mjs';
import {flyWingmen,joinWingmen,wingDamage,wingState} from './wingmen.mjs';
import {advanceBombs,advancePulse,alive,beginBomb,beginPulse,contact,feedBounties,feedEnemies,goldenBusy,goldenDamage,goldenIds,goldenRules,spreadLeft,
  goldenPilot,isGolden,likeGroup,likePilot,maskId,maskPilot,maskRules,pullOffset,qwenId,qwenPick,qwenPost,qwenShare,relayIds,
  relayPilot,say,swarmRules,wingmen,wrapRelease} from './feed-combat.mjs';
import {blocks,cap,checkpointsAt,cityFloor,conveyorSpeedAt,deckUnder,fall,feedPoint,feedStation,feedSurface,goldenRuns,groundEntry,groundHeight,
  heightAt,ink,limits,overhangs,overpass,overpassLift,overpassSide,relays,ring,start,supplyPad,zones as feedZones} from './feed-layout.mjs';

const base=stageList.find(s=>s.setting?.style==='tidal');
const [za,zb,zc]=feedZones;
// '10분 이내 돌파 +52,000' (원안, against 12~15 min) by the chapter length rule (P-06: 원안 × 0.40~0.50): 10 min × 0.45 = 270 s.
export const feedRules={swiftSeconds:270,maskAt:240,maskLate:820,relayBonus:8000};
const flight=(id,name,site,when,units)=>({id,site:{x:site.x,z:site.z,name},objective:name,when,units});
const allyUnits=wingmen.map(d=>({id:d.id,type:d.type,x:d.post.x,z:d.post.z,y:d.post.height,altitude:d.post.height,faction:'ally',
  home:{x:d.post.x,y:d.post.height,z:d.post.z},wingman:d.id}));
const relayUnit=d=>({id:d.id,type:'relay',x:d.x,z:d.z,y:d.y-3.6,altitude:d.y-3.6,home:{x:d.x,y:d.y-3.6,z:d.z}});
const goldenUnit=(g)=>{
  const p=g.ring?{x:ring.x+Math.sin(Math.PI)*150,z:ring.z+Math.cos(Math.PI)*150,height:ring.height}:feedPoint(g.spawn,g.overpass?overpassSide(g.spawn):g.side);
  const y=(g.overpass?p.height+overpassLift(g.spawn):p.height)+10;
  return {id:g.id,type:'golden'+g.n,x:p.x,z:p.z,y,altitude:y,home:{x:p.x,y,z:p.z}};
};
const maskSpawn=(()=>{const p=feedPoint(feedRules.maskAt+maskRules.ahead,0),y=p.height+maskRules.above+maskRules.descent.from;
  return {id:maskId,type:'mask',x:p.x,z:p.z,y,altitude:y,home:{x:p.x,y,z:p.z},maskDescending:true,untargetable:true};})();
const aWave=flight('feed-a',za.name,za,{start:true},[...allyUnits,...relays.filter(d=>d.zone==='feed-a').map(relayUnit)]);
const maskWave=flight('feed-mask','스마일 가면 강림',maskSpawn,{zone:'feed-mask'},[maskSpawn]);
const bWave=flight('feed-b',zb.name+' · 황금 드론 1호',zb,{zone:'feed-b'},[goldenUnit(goldenRuns[0]),...relays.filter(d=>d.zone==='feed-b').map(relayUnit)]);
const g2Wave=flight('feed-golden2','왼쪽 고가 · 황금 드론 2호',checkpointsAt.golden2,{zone:'feed-golden2'},[goldenUnit(goldenRuns[1])]);
const cWave=flight('feed-c',zc.name+' · 황금 드론 3호',zc,{zone:'feed-c'},[goldenUnit(goldenRuns[2]),...relays.filter(d=>d.zone==='feed-c').map(relayUnit)]);
const waves=[aWave,maskWave,bWave,g2Wave,cWave];
const bosses=[...goldenIds];

const mark=(r,id,pos=center(r.actor))=>{
  if(r.zones.has(id))return false;
  r.zones.add(id);r.emit('zone',{id,pos});return true;
};
const down=(r,id)=>r.priorDefeats.has(id)||contact(r,id)?.hp===0;
const heard=(r,n)=>r.feed?.heard?.has(n);
const asked=(r,n)=>r.feed.asked.has(n);
const ask=(r,n)=>{if(asked(r,n))return;r.feed.asked.add(n);r.emit('feedLine',{n});say(r,n);};
export const relaysDown=r=>relayIds.filter(id=>down(r,id)).length;
const progress=r=>r.feedProgress??feedStation(r.actor.x,r.actor.z);

// --- the conveyor and the road recovery (before / after the pilot's move) ---------------------------------------------------
function beforeMove(r,input,dt){
  const a=r.actor;
  if(r.combatComplete||a.hp<=0)return;
  const st=progress(r),v=conveyorSpeedAt(st.s);
  if(v<=0)return;
  const deck=feedSurface(a.x,a.z,a.y+.5);
  if(deck==null||a.y-deck>3.2)return;
  // Zone B: the deck under the frame runs back along the road (원안 '뒤로 밀어내는'); a frame in the air is free of it.
  const p=feedPoint(st.s),bx=-Math.sin(p.yaw)*v,bz=Math.cos(p.yaw)*v;
  moveBody(a,bx,bz,dt,r.stage);
  r.feed.conveyed=(r.feed.conveyed??0)+v*dt;
}
function afterMove(r){
  const a=r.actor,st=feedStation(a.x,a.z);
  r.feedProgress=st;
  const deck=deckUnder(a.x,a.z);
  const top=deck??heightAt(clamp(st.s,0,3800));
  if(a.y<top-fall.depth||a.y<-40){
    // Off the hologram road and 70 m down: back on the deck (chapter 5's road recovery: 350 damage).
    // Near the ring the frame goes back onto the ring's rim deck (nearest point), elsewhere onto the road.
    const dr=Math.hypot(a.x-ring.x,a.z-ring.z),nearRing=dr<ring.outer+80&&st.s>3600;
    const s=clamp(st.s,0,3760),side=clamp(st.side,-24,24);
    const p=nearRing?{x:ring.x+(a.x-ring.x)/Math.max(1,dr)*(ring.inner+ring.outer)/2,z:ring.z+(a.z-ring.z)/Math.max(1,dr)*(ring.inner+ring.outer)/2,height:ring.height}:feedPoint(s,side);
    Object.assign(a,{x:p.x,y:p.height,z:p.z,vx:0,vy:0,vz:0,grounded:true});
    // The tick starts there (the 43.4 m/s pilot cap measures from the tick origin; the put-back is not travel).
    Object.assign(a.tickOrigin,{x:p.x,y:p.height,z:p.z});
    cutAssault(r,'roadRecovery');
    const damage=Math.min(fall.damage,Math.max(0,a.hp-1));
    a.hp-=damage;r.stats.received+=damage;r.feed.recoveries=(r.feed.recoveries??0)+1;
    r.emit('roadRecovery',{pos:center(a),damage});
  }
}

// --- the field: zones, waves, swarms, the mask, the drones -----------------------------------------------------------------
function swarms(r){
  const s=r.feed,t=r.time,ps=progress(r).s;
  if(ps>=swarmRules.until||!heard(r,1)&&t<8)return;
  s.swarmAt??=t+swarmRules.first;
  if(t<s.swarmAt)return;
  s.swarmAt=t+swarmRules.every;
  if(r.units.filter(v=>v.type==='like'&&alive(v)).length>=16)return;
  likeGroup(r,'swarm-'+(s.swarms=(s.swarms??0)+1),Math.min(ps+swarmRules.ahead,1500),swarmRules.size,{spread:44,lift:5});
}
function maskAttacks(r){
  const s=r.feed,t=r.time,u=contact(r,maskId);
  if(!alive(u)||u.maskDescending||s.departing||s.done)return;
  if(!asked(r,3))return;
  const z=r.zones,zoneKey=z.has('feed-c')?'c':z.has('feed-b')?'b':'a';
  s.bombAt??=t+maskRules.bomb.first;
  if(t>=s.bombAt){
    s.bombAt=t+maskRules.bomb.every[zoneKey];
    // The bombs hold off the pilot's own drone opening only while 3호's strong shield is up (fairness: never stacked
    // with the pulse tell).
    if(!(s.pulse&&t<s.pulse.fire))beginBomb(r,u);
  }
  if(zoneKey!=='a'){
    s.pulseAt??=t+maskRules.pulse.first;
    // The first pulse waits for a quiet radio (its line T-05 then starts on the pulse, not queued behind another take).
    const quiet=asked(r,5)||!r.comms.storyPending;
    if(t>=s.pulseAt&&!s.pulse&&quiet){s.pulseAt=t+maskRules.pulse.every;beginPulse(r,u);}
  }
}
function update(r,dt){
  const s=r.feed,t=r.time,z=r.zones,ps=progress(r).s;
  flyWingmen(r,wingmen,dt,{pick:qwenPick});
  if(r.claimedServices?.has?.('feed-ring-service'))s.supplied=true;
  // T-02: Qwen joins as the briefing ends (Zone A '퀜 합류').
  if(!wingState(r).joined&&(heard(r,1)||t>=12||s.resumed)){joinWingmen(r,wingmen);if(!s.resumed)ask(r,2);}
  // The mask comes down once Qwen's line is through (T-03 then follows its arrival without waiting on T-02).
  if(heard(r,2)&&ps>=feedRules.maskAt||ps>=feedRules.maskLate||t>=60)mark(r,'feed-mask');
  if(ps>=zb.s)mark(r,'feed-b');
  if(down(r,goldenIds[0])&&mark(r,'feed-golden1-down')){if(!s.resumedPast?.has?.(4))ask(r,4);mark(r,'feed-golden2');}
  if(down(r,goldenIds[1]))mark(r,'feed-golden2-down');
  if(ps>=zc.s&&z.has('feed-golden2-down'))mark(r,'feed-c');
  // A pilot who skips 2호 and runs on: Zone C still opens at the ring approach (2호 keeps running behind).
  if(ps>=zc.s+120&&!z.has('feed-c')){mark(r,'feed-golden2');mark(r,'feed-c');}
  swarms(r);
  // The mask's card waits for its arrival (it comes down out of the clouds).
  const u=contact(r,maskId);
  if(u&&alive(u)){
    if(u.intro?.held&&!u.maskDescending)r.releaseIntro(u);
    if(!asked(r,3)&&!u.maskDescending&&(u.intro?.started||s.resumed))ask(r,3);
  }
  maskAttacks(r);advanceBombs(r);advancePulse(r);
  // T-05: the first pull.
  if(s.pulse?.fired&&!asked(r,5))ask(r,5);
  // 오염 확산: a drone left alive 95 s from its wake spreads the feed (the restart is its checkpoint).
  for(const id of goldenIds){const g=contact(r,id);const left=alive(g)?spreadLeft(r,g):null;
    if(left!=null&&left<=0&&!z.has('feed-golden3-down')){mark(r,'feed-failed');r.emit('feedSpread',{id,pos:center(g)});}}
  // The golden drones' cards wait for their wake (they sit at their post until the pilot comes near).
  for(const id of goldenIds){const g=contact(r,id);if(g?.intro?.held&&g.golden&&g.golden.state!=='wait')r.releaseIntro(g);}
  // 3호 down: T-06 (the mask laughs), then it sinks away; once it is gone the field is clear (T-07, T-08 over the return).
  if(s.downAt!=null&&!s.departing&&(heard(r,6)||t>=s.downAt+maskRules.depart.fallback)){
    s.departing=t;const m=contact(r,maskId);if(m)r.emit('feedMaskDepart',{id:maskId,pos:center(m)});
  }
  if(s.departing!=null&&t>=s.departing+maskRules.depart.clear)mark(r,'feed-clear');
  r.progress();
}
const pulseKinds={feedBombMark:'mark',feedBomb:'bomb',feedPulseTell:'pulseTell',feedPulse:'pulse',feedBlock:'block',feedBlockEnd:'blockEnd',
  feedLikeArm:'arm',feedLikeBurst:'burst',feedGoldenWake:'wake',feedMaskArrive:'arrive',feedMaskDepart:'depart',feedRelayCast:'relay',
  wingJoin:'join',roadRecovery:'recover'};
function fieldEvent(r,type,e){
  const s=r.feed;
  if(!s)return;
  if(pulseKinds[type]&&e.pos){
    s.effects=(s.effects??[]).filter(f=>r.time-f.at<4);
    s.effects.push({type:pulseKinds[type],pos:e.pos,from:e.from,fire:e.fire,at:r.time,id:e.id,seconds:e.seconds});
  }
  if(type==='hit'&&e.id===qwenId)s.qwenHits=(s.qwenHits??0)+1;
  if(type==='destroy'){
    const u=r.units.find(v=>v.id===e.id);
    if(u?.type==='like'){
      // Who brought it down: the last hit's owner (Qwen's Bao Bits or the pilot).
      if(u.lastHitBy==='third')s.qwenKills=(s.qwenKills??0)+1;else if(u.lastHitBy==='player')s.pilotKills=(s.pilotKills??0)+1;
    }
    if(e.id===goldenIds[2]){
      s.downAt=r.time;s.done=true;
      if(r.time<=feedRules.swiftSeconds)mark(r,'feed-swift');
      if(relaysDown(r)>=1)mark(r,'feed-relays');
      mark(r,'feed-golden3-down',e.pos);ask(r,6);
      // 오염 피드 붕괴: the like drones still in the air burst harmlessly; the mask's attacks stop (s.done).
      for(const u of r.units)if(u.type==='like'&&alive(u)){u.departed=true;r.emit('feedLikeBurst',{id:u.id,pos:center(u)});}
    }
  }
}
const resumeKeys=['bombAt','pulseAt','pulses','bombSerial','likeSerial','swarms','swarmAt','supplied','blocks','qwenKills','pilotKills'];
const mission={
  scanner:true,liveLaunch:true,fieldRadio:false,pagedRadio:true,liveRadioDuration:true,radioGap:.62,immediateRadioClear:true,
  chainOf:{'s19-t02':'raven-s19-t01','s19-t08':'raven-s19-t07'},
  closingRadio:['s19-t07'],endingRadio:['s19-t08'],
  beforeMove,afterMove,
  pilot(r,u,dt){
    if(u.faction==='ally'){u.vx=u.vy=u.vz=0;return true;}
    if(u.type==='mask')return maskPilot(r,u,dt);
    if(isGolden(u))return goldenPilot(r,u,dt);
    if(u.type==='like')return likePilot(r,u,dt);
    if(u.type==='relay')return relayPilot(r,u,dt);
    return false;
  },
  update,event:fieldEvent,
  damage(r,v,damage,ctx){
    const w=wingDamage(r,wingmen,v,damage,ctx.by);
    if(w!=null)return w;
    if(v.id===maskId)return 0;   // 원안 '어떤 공격도 안 통한다'
    if(v!==r.actor)v.lastHitBy=ctx.by;
    if(isGolden(v)&&ctx.by==='player')return goldenDamage(r,v,damage);
    return damage;
  },
  radioStarted(r,call){
    if(call.key==='s19-t07')ask(r,8);
  },
  radioFinished(r,call){
    if(!call.key.startsWith('s19-t'))return;
    r.feed.heard.add(Number(call.key.slice(-2)));
  },
  clearPresentationReady:r=>heard(r,8),
  checkpointState:r=>({feed:Object.fromEntries(resumeKeys.filter(k=>r.feed[k]!=null).map(k=>[k,r.feed[k]])),
    heard:[...r.feed.heard],asked:[...r.feed.asked],wing:{abilities:wingState(r).abilities,retreated:[...wingState(r).retreated]}}),
  resumeState(r,state){
    const s=r.feed;Object.assign(s,state.feed);s.heard=new Set(state.heard??[]);s.asked=new Set(state.asked??[]);
    for(const key of r.comms.scheduled){const m=/s19-t(\d\d)$/.exec(key);if(m){s.heard.add(Number(m[1]));s.asked.add(Number(m[1]));}}
    const w=wingState(r);Object.assign(w.abilities,state.wing?.abilities);for(const id of state.wing?.retreated??[])w.retreated.add(id);
    s.resumed=true;
  },
  init(r,record){
    const id=record?.anchor.id;
    const tail=['feed-golden3-down','feed-clear','feed-swift','feed-relays','feed-failed'];
    r.zones.delete('feed-failed');
    const later={'feed-b-checkpoint':['feed-golden1-down','feed-golden2','feed-golden2-down','feed-c',...tail],
      'feed-golden2-checkpoint':['feed-golden2-down','feed-c',...tail],'feed-c-checkpoint':tail,'feed-ring-supply':tail};
    for(const zone of later[id]??[])r.zones.delete(zone);
    r.feed={heard:new Set(),asked:new Set(),resumed:Boolean(record)};
    const s=r.feed;
    // A drone restart brings that drone back whole (the defeat ledger keeps the bounties paid once).
    const back={'feed-b-checkpoint':goldenIds,'feed-golden2-checkpoint':goldenIds.slice(1),'feed-c-checkpoint':goldenIds.slice(2),'feed-ring-supply':goldenIds.slice(2)};
    for(const v of back[id]??[])r.priorDefeats.delete(v);
    if(record&&!record.anchor.mission){
      for(const n of [1,2,3])s.heard.add(n),s.asked.add(n);
      if(id!=='feed-b-checkpoint'){s.heard.add(4);s.asked.add(4);s.resumedPast=new Set([4]);}
      if(r.zones.has('feed-b')){s.heard.add(5);s.asked.add(5);}
    }
    // Qwen holds her post ahead until the briefing ends (T-02); a restart finds her already with the pilot.
    if(record)joinWingmen(r,wingmen);
    r.feedProgress=feedStation(r.actor.x,r.actor.z);
    wrapRelease(r);
    if(!record)ask(r,1);
  },
  interaction:()=>null,
  // Qwen carries the existing world marker in the allied teal (no new HUD element).
  marker:u=>u.faction==='ally'&&!u.departing?{color:0x5eead4}:isGolden(u)?{color:0xffe9a8,height:9}:null,
  quietWorldCue:e=>e.type==='zone',
  warning(r){
    const s=r.feed;
    if(s?.pulse&&r.time<s.pulse.until)return maskRules.pulse.name+' · 조준선 이끌림';
    return '';
  },
  scanLabel(r){
    const s=r.feed;
    if(!s||r.combatComplete)return null;
    const g=goldenIds.map(id=>contact(r,id)).find(u=>alive(u)&&u.golden&&u.golden.state!=='wait');
    if(g&&goldenBusy(g)){const left=Math.max(0,g.golden.until-r.time);return {text:'바오 비트 차단 · 실드 해제 '+left.toFixed(1)+'s',color:'#ffc469'};}
    const spread=g?spreadLeft(r,g):null;
    if(spread!=null&&spread<=goldenRules.spread.warn)return {text:'오염 피드 확산까지 '+Math.max(0,Math.ceil(spread))+'초',color:'#ff634f'};
    if(conveyorSpeedAt(progress(r).s)>0&&!g)return {text:'역방향 컨베이어 · 공중 기동 권장',color:'#bde6dc'};
    return null;
  },
  hudAlert(r){
    const s=r.feed;
    const g=goldenIds.map(id=>contact(r,id)).find(u=>alive(u)&&u.golden&&u.golden.state!=='wait'),spread=g?spreadLeft(r,g):null;
    if(spread!=null&&spread<=goldenRules.spread.warn)return {text:'오염 피드 확산 임박 · 황금 드론 파괴',danger:true};
    if(s?.pulse&&r.time<s.pulse.until)return {text:maskRules.pulse.name+' · 조준선 이끌림 · 황금 열원 추적',danger:true};
    return null;
  },
  // The objective line: the drones taken, the relays down (no new HUD element).
  order(r){
    const s=r.feed;
    if(!s)return null;
    const n=goldenIds.filter(id=>down(r,id)).length;
    const g=goldenIds.map(id=>contact(r,id)).find(u=>alive(u)&&u.golden&&u.golden.state!=='wait'),left=g?spreadLeft(r,g):null;
    const spread=left!=null?' · 오염 확산 '+Math.min(100,Math.round(100*(1-left/goldenRules.spread.seconds)))+'%':'';
    return '황금 좋아요 드론 '+n+'/3'+spread+' · 알림 배지 중계기 '+relaysDown(r)+'/6';
  },
  hudChecklist(r,rows){
    const z=r.zones;
    const pick=!z.has('feed-golden1-down')?'g1':!z.has('feed-golden2-down')?'g2':!z.has('feed-golden3-down')?'g3':null;
    return rows.filter(row=>row.id===pick||row.id==='relays'||row.id==='swift');
  },
  flags(r){return {relays:relaysDown(r),swift:r.zones.has('feed-swift')};},
  earnings:run=>chapterReport(19,run),
  bonusDetail:r=>['알림 배지 중계기 · 270초 이내 돌파(원안 10분 이내)',r.relays,r.swift],
  bossGlass:true,
  // The golden drones fire the shared arsenal only while they run (boss-combat engaged()).
  goldenFire:(r,u)=>u.golden?.state==='flee',
};
function addScenery(root,stage){
  const data=root.userData,previous=data.updateFieldObjects,dispose=data.dispose;
  data.hideOperationSectors=true;
  let field,closed=false;
  const ready=import('./feed-field.mjs').then(({attachFeed})=>{
    if(closed)return;
    field=attachFeed(root,stage);
  });
  data.prepareEquipment=async (_compact,renderer)=>{await ready;await field?.prepare(renderer);};
  data.updateFieldObjects=run=>{previous?.(run);field?.update(run);};
  data.dispose=()=>{closed=true;field?.dispose();dispose();};
}
export const stage19=placeEmplacements(installBossSupplies({
  bossSpeedCap:cap,chapterType:'invincible',
  // The road's geometry for the test pilot and tools (feed-layout.mjs; a pilot running as page source has no imports).
  feedLayout:{deckUnder,feedPoint,feedStation,overpass,overpassLift,overpassSide,ring},
  ...base,id:'raven-dopamine-rush',episode:19,checkpointVersion:1,seed:19077,title:'도파민 역주행: 스마일 가면 강림',
  english:['DOPAMINE','RUSH.'],area:'HOLOGRAPHIC FEED HIGHWAY',place:'초대형 미디어 피드 고속도로 · 상공 방송 링',
  summary:['하늘의 웃는 가면은 무시하라.','오염 피드를 증폭하는 황금 좋아요 드론 세 기를 추격해 파괴하라.'],
  briefing:'하늘의 웃는 가면은 어떤 공격도 안 통한다. 오염 피드를 증폭하는 황금 좋아요 드론 세 기만 쫓아가서 터뜨려라.',
  optional:'알림 배지 중계기 6기 파괴 +48,000 CR · 270초 이내 돌파(원안 10분 이내) +52,000 CR',
  steadyFlightCamera:true,sceneryHullLOD:true,start,launchAltitude:start.height,wingmen:true,
  // The ally frame wears a teal rim; the golden drones and the mask a warm gold rim (red stays for danger).
  rimColors:{'rival-qwen':0x86f0c8,'rival-feed-golden-like':0xffd27a,'rival-feed-smile-mask':0xfff3a8},
  limits,pilotSpeedCap:cap,reward:920000,
  winLabel:'황금 좋아요 드론 3기 파괴',victory:'오염 피드 붕괴 · 4막 개막',
  // 원안 2.2: pitch-black night (#09090B) over the megacity, the hologram deck's cyan-violet and the mask's yellow carry the
  // light (dynamic lights stay the scene's own two).
  launchSky:'night',ravenLook:{zenith:0x07070b,horizon:0x2a1d47,key:0xb9a8ff,ground:0x0b0a14,direction:[.36,.42,-.83],fog:0x1b1530,fade:.00062,exposureEV:-.1,nightClouds:true},
  setting:{...base.setting,nightFog:0x1b1530,skyGain:.3,lightPools:[],light:{key:0xc9b8ff,shade:0x2b2148,sunDisc:0}},
  atmosphere:{...base.atmosphere,density:.12,cloudDensity:0,banks:[],cloudInk:0x241c3a,xrEffectVolumes:2},
  addScenery,field:{road:{points:[],width:64},serviceRoads:[]},
  // The deck carries a frame from above only (a frame under the hologram rises through it; chapter 5's support rule).
  supportHeight:p=>feedSurface(p.x,p.z,p.y+(p.grounded?2.7:0))??cityFloor,
  groundHeight,groundEntry,cameraFloor:(x,z,actor)=>feedSurface(x,z,(actor?.y??Infinity)+4.5)??groundHeight(x,z),
  blocks,overhangs,ramps:[],structures:[],relief:[],features:[],venues:[],disks:[],
  fragile:{props:[]},gallery:[],holograms:[],scheduled:false,plan:null,patrols:[],encounters:[],musicEvents:[],
  crewCues:{},reinforcements:[],zones:[],services:[],
  renderReserves:[{id:'feed-reserve',units:[{id:maskId,type:'mask'},{id:'feed-reserve-golden',type:'golden1'},{id:'feed-reserve-like',type:'like'},
    {id:'feed-reserve-relay',type:'relay'},{id:'feed-reserve-qwen',type:'qwen'}].map(d=>({...d,x:0,z:0,altitude:0}))}],
  emplacementRestZones:[],
  checkpoints:[{...checkpointsAt.b,name:'Zone B · 황금 드론 1호',beforeWave:bWave.id,refill:true,bosses:[goldenIds[0]]},
    {...checkpointsAt.golden2,name:'왼쪽 고가 · 황금 드론 2호',beforeWave:g2Wave.id,refill:true,bosses:[goldenIds[1]]},
    {...checkpointsAt.c,name:'Zone C · 상공 피드 발신 링',beforeWave:cWave.id,refill:true,bosses:[goldenIds[2]]}],
  // MUSIC-2 (brief S19 8): the Smile Mask and the dopamine are fiery and berserk -> the B ace track; the field fights to
  // 'stage19'. The mask's card waits for its arrival out of the clouds; each drone's card waits for its wake.
  intro:{
    [maskId]:{type:'B3',seconds:2.2,card:{name:'스마일 가면 (피코)',frame:'데우스 엑스 피코 · 미정렬 특이점'},music:'boss',seal:false,musicTrack:'boss-ace-b',
      held:r=>!r.feed?.resumed},
    ...Object.fromEntries(goldenRuns.map(g=>[g.id,{type:'B2',seconds:1.6,card:{name:'지정 황금 좋아요 드론 '+g.n+'호',frame:'오염 피드 증폭 중계체'},
      music:'boss',seal:false,musicTrack:'boss-ace-b',held:true}])),
  },
  bounties:feedBounties,engagement:{requiredTargets:[]},
  checklist:[
    {id:'g1',label:'지정 황금 좋아요 드론 1호 파괴',rule:{zone:'feed-golden1-down'}},
    {id:'g2',label:'지정 황금 좋아요 드론 2호 파괴',rule:{zone:'feed-golden2-down'}},
    {id:'g3',label:'지정 황금 좋아요 드론 3호 파괴',rule:{zone:'feed-golden3-down'}},
    {id:'relays',label:'알림 배지 중계기 6기 · 선택',targets:relayIds},
    {id:'swift',label:'270초 이내 돌파 · 선택',rule:{zone:'feed-swift'}},
  ],
  objectives:waves.map(w=>w.objective),
  enemies:{...feedEnemies,[squadronType]:squadronSpec(feedEnemies.like)},
  squadrons:[],
  waves,mission,signal:r=>mission.order(r)??'',
  win:{zone:'feed-clear'},fail:{zone:'feed-failed'},failMessage:'오염 피드 확산',
  radio:{...radio,clear:radio['s19-t07']},
},[
  {id:'feed-ring',point:supplyPad,after:'feed-c-checkpoint',bosses:[goldenIds[2]],resume:checkpointsAt.ringResume,
    available:r=>r.zones.has('feed-c')&&!r.zones.has('feed-golden3-down')},
]),{},[]);
export const feedMarks={waveIds:waves.map(w=>w.id),bosses,goldenIds,relayIds,maskId,qwenId,qwenPost};

// COLLIDE-2: colliders from the drawn scene, one per object (tools/solids_extract.mjs -> native/solids/).
import solids19 from './solids/stage19.mjs';
import {attachSolids as attachSolids19} from './solids.mjs';
attachSolids19(stage19,solids19);
