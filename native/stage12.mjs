// S12-A chapter 12 · 중립 허브와 회색 버튼 (OP-12: GRAY LOGOUT) · 2막 피날레.
// The snow sniper canyon under the hub's warned rail line (0~700) -> the tri-wing relay room, six research guards and
// four jammer towers (700~1,455) -> the observation dome duel with Exaone (AI pilot T4) -> AP 35%: the stray shot breaks
// the floor seal, the gray LOGOUT monolith rises, the blackout ceasefire (light, sound and HUD only; the camera stays
// the pilot's, X-1) -> T-06~T-09 -> Exaone leaves through the broken vault -> T-10 narration -> settlement, act card.
// Decisions: brief S12-A (35% ceasefire, T4 + gimmicks, ER sight line, chapter 4 jam/echo logic, jammers as facilities).
import {installBossSupplies} from './boss-supply.mjs';
import {placeEmplacements} from './chapter-emplacements.mjs';
import {stageList} from '../content/stages.mjs';
import {squadronSpec,squadronType} from '../engine/enemy-flight.mjs';
import {center,clamp,horizontal} from '../engine/space.mjs';
import {chapterReport} from './profile.mjs';
import {radio} from './stage.mjs';
import {radioEventBudget} from './radio.mjs';
import {advanceSnipe,alive,beginCeasefire,contact,dronePilot,echoIds,echoPilot,exaoneDuel,exaoneId,exaonePilot,guardPilot,hubBounties,
  hubEnemies,hubRules,jammerPulse,perchId,perchOrigin,perchSees,say,scanDuel,sniping,startSnipe,triWingRing} from './hub-combat.mjs';
import {blocks,cap,checkpointsAt,corridors,dome,domeRange,doors,duelEntry,floorY,groundEntry,groundHeight,hub,inDome,jammers,limits,
  monolith,overhangs,perch,point,start,station} from './hub-layout.mjs';

const base=stageList.find(s=>s.setting?.style==='tidal');
const spawn=(type,id,s,x,height,extra={})=>{const p=point(s,x,height);return {id,type,x:p.x,y:height,z:p.z,altitude:height,home:{x:p.x,y:height,z:p.z},...extra};};
const flight=(id,name,s,when,units)=>({id,site:{...point(s,0,0),name},objective:name,when,units});
// Zone A: twelve recon drones over the canyon (원안 '중립 정찰 드론 돌파'), heights above the climbing floor.
const groundS=s=>groundHeight(0,point(s).z);
const aDrones=[[110,-26,22],[150,30,30],[205,-8,40],[250,46,26],[300,-40,34],[350,14,44],[400,-56,28],[440,34,36],
  [500,-14,46],[545,52,30],[595,-34,38],[640,8,26]].map(([s,x,h],i)=>spawn('drone','hub-a-drone-'+(i+1),s,x,groundS(s)+h,{groupIndex:i}));
// Zone B: six research guards on the hall floor (원안 '연구 경비 이각기 6기 소탕') and the four jammer towers.
const bGuards=[[860,-8],[960,32],[1050,-32],[1130,8],[1230,-10],[1320,30]].map(([s,x],i)=>spawn('guard','hub-b-guard-'+(i+1),s,x,floorY,{groupIndex:i}));
const bJammers=jammers.map((j,i)=>({id:j.id,type:'jammer',x:j.x,z:j.z,y:floorY,altitude:floorY,home:{x:j.x,y:floorY,z:j.z},groupIndex:i}));
const perchUnit={id:perchId,type:'perch',x:perch.x,z:perch.z,y:perch.height,altitude:perch.height,home:{x:perch.x,y:perch.height,z:perch.z}};
const bossSpawn=spawn('exaone',exaoneId,1700,0,floorY+26);
const aWave=flight('hub-a','설산 저격 협곡',0,{start:true},[...aDrones,perchUnit]);
const bWave=flight('hub-b','삼각 날개 전자전 중계실',720,{zone:'hub-door-open'},[...bGuards,...bJammers]);
const bossWave=flight('hub-c','최상층 관측 천장 돔',1600,{zone:'hub-duel'},[bossSpawn]);
const waves=[aWave,bWave,bossWave];
const aIds=aDrones.map(u=>u.id),guardIds=bGuards.map(u=>u.id),jammerIds=bJammers.map(u=>u.id);

const mark=(r,id,pos=center(r.actor))=>{
  if(r.zones.has(id))return false;
  r.zones.add(id);r.emit('zone',{id,pos});return true;
};
const deadCount=(r,ids)=>ids.filter(id=>r.priorDefeats.has(id)||contact(r,id)?.hp===0).length;
// P-06 lengths: recon drone squadrons press the canyon (3 x 6) and the hall (2 x 6), the engine squadron rule (8~10장).
const aWaves=3,bWaves=2;
const squadronsSpent=(r,id,waves)=>{const st=r.squadrons?.get(id);return Boolean(st&&st.serial>=waves&&!st.pending&&
  !r.units.some(u=>u.squadron===id&&u.hp>0&&!u.departed));};
const jammersDown=r=>deadCount(r,jammerIds);
// Doors and the monolith collider are this sortie's own copies (the field reads them from r.hub).
function openDoor(r,door,dt){
  const top=door.top;
  door.bottom=Math.min(top-.5,door.bottom+dt*16);
  return door.bottom>=top-.5;
}
function beginDuel(r,u){
  const s=r.hub;
  s.duelAt=r.time;
  r.emit('hubDuel',{id:u.id,pos:center(u)});
}
function guide(r){
  const a=r.actor,st=station(a.z),z=r.zones;
  if(!z.has('hub-a-clear')){
    const foe=r.units.filter(u=>aIds.includes(u.id)&&alive(u)).sort((l,q)=>horizontal(l,a)-horizontal(q,a))[0];
    if(foe)return {...foe,height:foe.y,name:foe.spec.name,radius:12,id:foe.id};
  }
  if(!z.has('hub-b'))return {...point(corridors.entry.s0+20,0,floorY),height:floorY,name:'삼각 날개 전자전 중계실',radius:16};
  if(!z.has('hub-b-clear')){
    const foe=r.units.filter(u=>guardIds.includes(u.id)&&alive(u)).sort((l,q)=>horizontal(l,a)-horizontal(q,a))[0];
    if(foe)return {...foe,height:foe.y,name:foe.spec.name,radius:12,id:foe.id};
    return null;
  }
  if(!z.has('hub-duel'))return {...point(duelEntry+8,0,floorY),height:floorY,name:'최상층 관측 천장 돔',radius:20};
  return null;
}
function updatePerch(r){
  const s=r.hub,t=r.time,a=r.actor,u=contact(r,perchId);
  if(!u||!alive(u))return;
  const origin=perchOrigin();
  if(sniping(r)?.sourceId===perchId){advanceSnipe(r,u,origin);return;}
  if(r.zones.has('hub-b')||s.ceaseAt!=null)return;
  const st=station(a.z);
  // T-02: the first warning shot (beside the pilot) once T-01 is over and the pilot is in the canyon.
  if(!s.warned){
    if((s.radioDone??0)>=1&&st>=60&&(perchSees(r)||st>=140)){
      s.warned=true;startSnipe(r,u,{miss:hubRules.perch.warnMiss,reach:hubRules.perch.reach,origin});
      s.perchAt=t+hubRules.perch.every;say(r,2);
    }
    return;
  }
  // A finished drone marker calls the line at once; otherwise an exposed pilot draws it every 11 s.
  const marked=s.markedUntil>t;
  if((marked||t>=(s.perchAt??0))&&perchSees(r)){
    startSnipe(r,u,{reach:hubRules.perch.reach,origin});
    s.markedUntil=0;s.perchAt=t+hubRules.perch.every;
  }
}
function update(r,dt){
  const s=r.hub,a=r.actor,st=station(a.z),z=r.zones,t=r.time;
  // Zone A: all twelve drones down opens the hub's entry shutter.
  if(r.waves.has(aWave.id)&&deadCount(r,aIds)===aIds.length&&squadronsSpent(r,'hub-a',aWaves)&&mark(r,'hub-a-clear'))r.emit('hubDoor',{id:'entry'});
  if(z.has('hub-a-clear')&&!z.has('hub-door-open')&&openDoor(r,s.doors.entry,dt))mark(r,'hub-door-open');
  updatePerch(r);
  // Zone B: entering the corridor (T-03).
  if(z.has('hub-door-open')&&st>=corridors.entry.s0+8&&a.y<corridors.entry.top&&mark(r,'hub-b')){
    say(r,3);
    const p=contact(r,perchId);if(p){p.departed=true;r.emit('hubPerchGone',{id:p.id,pos:center(p)});}
    if(sniping(r)?.sourceId===perchId)r.shotAnnouncements.delete('hub-snipe');
  }
  for(const u of r.units)if(u.type==='jammer'&&alive(u))jammerPulse(r,u);
  if(r.waves.has(bWave.id)&&deadCount(r,guardIds)===guardIds.length&&squadronsSpent(r,'hub-b',bWaves)&&mark(r,'hub-b-clear'))r.emit('hubDoor',{id:'exit'});
  if(z.has('hub-b-clear')&&!z.has('hub-gate-open')&&openDoor(r,s.doors.exit,dt))mark(r,'hub-gate-open');
  if(jammersDown(r)===jammerIds.length)mark(r,'hub-jammers');
  // Zone C: through the gate into the dome (T-04 lands on the entry; R-12).
  if(z.has('hub-gate-open')&&!z.has('hub-duel')&&(s.radioDone??0)>=3&&st>=duelEntry&&inDome(a,-6)&&mark(r,'hub-duel'))say(r,4);
  const u=contact(r,exaoneId);
  if(u&&alive(u)){
    if(s.duelAt==null&&(!u.intro||u.intro.ended))beginDuel(r,u);
    if(s.duelAt!=null&&s.ceaseAt==null){
      exaoneDuel(r,u,dt);
      if(triWingRing(r,u)&&s.rings===1)say(r,5);
      if(u.hubRing&&t>(s.ringFlashUntil??0))u.hubRing=false;
    }
  }
  // The ceasefire: the seal breaks, the monolith rises (its collider grows with it), the light goes out.
  if(s.ceaseAt!=null){
    const k=clamp((t-s.monolithAt)/monolith.riseSeconds,0,1),m=s.monolith;
    m.h=floorY-.6+monolith.rise*k*k*(3-2*k);
    if(k>=1)mark(r,'hub-monolith');
  }
  r.progress();
}
// The pilot stays inside the dome while the duel runs (the drum and vault hold already; this keeps the gate shut).
function restoreDrive(r){
  const s=r.hub,a=r.actor;
  if(s?.duelAt==null||r.combatComplete)return;
  const d=domeRange(a),max=dome.radius-3;
  if(d>max){a.x=dome.x+(a.x-dome.x)*max/d;a.z=dome.z+(a.z-dome.z)*max/d;}
}
const pulseKinds={hubRing:'ring',hubJam:'jam',hubEcm:'ecm',hubScan:'scan'};
function fieldEvent(r,type,e){
  const s=r.hub;
  if(!s)return;
  // World pulses for the field (ring, jammer, ECM, scan): a short list the renderer reads.
  if(pulseKinds[type]&&e.pos){
    s.effects=(s.effects??[]).filter(f=>r.time-f.at<1.5);
    s.effects.push({type:pulseKinds[type],pos:e.pos,at:r.time});
  }
  if(type==='destroy'&&jammerIds.includes(e.id)){
    const j=s.masts[e.id];if(j)j.h=j.bottom+.01;
    r.emit('hubJammerDown',{id:e.id,pos:e.pos,count:jammersDown(r)});
  }
}
const ceasing=r=>r.hub?.ceaseAt!=null;
const mission={
  scanner:true,scanPulse:true,liveLaunch:true,fieldRadio:false,pagedRadio:true,liveRadioDuration:true,radioGap:.62,immediateRadioClear:true,
  chainOf:{'s12-t07':'raven-s12-t06','s12-t08':'raven-s12-t07','s12-t09':'raven-s12-t08'},
  closingRadio:['s12-t10'],
  pilot(r,u,dt){
    if(u.type==='jammer'||u.type==='perch'){u.vx=u.vy=u.vz=0;return true;}
    if(u.type==='exaone')return exaonePilot(r,u,dt);
    if(u.type==='echo')return echoPilot(r,u,dt);
    if(u.type==='drone'){dronePilot(r,u,dt);return true;}
    if(u.type==='guard'){guardPilot(r,u,dt);return true;}
    return false;
  },
  update,guide,contact:guide,event:fieldEvent,afterMove:restoreDrive,
  damage(r,v,damage,ctx){
    if(ctx.by!=='player')return damage;
    // The ceasefire scene: nothing is a target any more.
    if(ceasing(r)&&v!==r.actor)return 0;
    // An afterimage breaks on the first hit: it pops (no kill, no wreck; it was never a frame).
    if(v.type==='echo'){if(!v.departed){v.departed=true;r.emit('hubEchoPop',{id:v.id,pos:center(v)});}return 0;}
    return damage;
  },
  afterHit(r,v){
    if(v.id===exaoneId&&v.hp<=hubRules.retreat&&!ceasing(r)&&beginCeasefire(r,v)){mark(r,'hub-cease');say(r,6);}
  },
  // X scan: during the duel it holds the real signal; the ceasefire holds fire (the pilot still looks and moves freely).
  input(r,i){
    if(i.scan&&r.hub?.duelAt!=null&&!ceasing(r))scanDuel(r);
    if(ceasing(r))i.fire=[false,false,false,false];
  },
  interaction:r=>r.hub?.duelAt!=null&&!ceasing(r)&&r.units.some(u=>u.type==='echo'&&alive(u)&&!u.untargetable)?'scan':null,
  clearPresentationReady:r=>(r.hub?.radioDone??0)>=10,
  radioStarted(r,call){
    // The ceasefire exchange runs as one chain (T-06 -> T-07 -> T-08 -> T-09).
    if(call.key==='s12-t06')say(r,7);
    if(call.key==='s12-t07')say(r,8);
    if(call.key==='s12-t08')say(r,9);
    if(call.key==='s12-t09'){
      // She hands over the frequency, then climbs out through the broken vault (원안 '비밀 주파수 전달 후 이탈').
      const u=contact(r,exaoneId);if(u&&!u.departing)u.departing=r.time+Math.max(4,radioEventBudget('raven-s12-t09')*.8);
    }
  },
  radioFinished(r,call){
    if(!call.key.startsWith('s12-t'))return;
    const n=Number(call.key.slice(-2));
    r.hub.radioDone=Math.max(r.hub.radioDone??0,n);
    if(n===4)r.hub.t04Done??=r.time;
    if(n===9){const u=contact(r,exaoneId);if(u){u.departed=true;}mark(r,'hub-clear');}
  },
  init(r,record){
    const id=record?.anchor.id;
    const later={'hub-b-checkpoint':['hub-b','hub-b-clear','hub-gate-open','hub-jammers','hub-duel','hub-cease','hub-monolith','hub-clear'],
      'hub-exaone-supply':['hub-duel','hub-cease','hub-monolith','hub-clear']};
    for(const zone of later[id]??[])r.zones.delete(zone);
    if(record)for(const pid of [exaoneId,...echoIds])r.priorDefeats.delete(pid);
    // This sortie's own doors, masts and monolith (they move; the module numbers stay as drawn at rest).
    const own=b=>({...b});
    const entry=own(doors.entry),exit=own(doors.exit),m=own(monolith.block);
    entry.top=corridors.entry.top;exit.top=corridors.exit.top;
    const masts=Object.fromEntries(jammers.map(j=>[j.id,own(j.mast)]));
    // By id: a second init (a test fixture) replaces the copies the first one made.
    const swap=new Map([[doors.entry.id,entry],[doors.exit.id,exit],[monolith.block.id,m],...jammers.map(j=>[j.mast.id,masts[j.id]])]);
    r.stage={...r.stage,blocks:r.stage.blocks.map(b=>swap.get(b.id)??b)};
    r.hub={radioDone:0,doors:{entry,exit},masts,monolith:m,podLog:Boolean(r.frame.exaonePodLog)};
    for(const jid of jammerIds)if(r.priorDefeats.has(jid))masts[jid].h=masts[jid].bottom+.01;
    if(r.hub.podLog)r.zones.add('hub-pod-log');
    if(r.zones.has('hub-a-clear')){entry.bottom=entry.top-.5;r.zones.add('hub-door-open');}
    if(r.zones.has('hub-b-clear')){exit.bottom=exit.top-.5;r.zones.add('hub-gate-open');}
    // A resume past an exchange already heard it (the gates read radioDone).
    r.hub.radioDone=r.zones.has('hub-b')?3:record?1:0;
    if(record)r.hub.warned=true;
    // Soft lock release (the ring, ECM, jammers): the soft target stays clear while the jam lasts; a hard lock stays.
    const updateLock=r.updateLock.bind(r);
    r.updateLock=(i,dt)=>{updateLock(i,dt);if(!r.hard&&r.hub.softOffUntil>r.time&&r.targetId)r.clearTarget();};
    if(!record)say(r,1);
  },
  // Identified frame and hollow afterimages on the existing world marker (no new HUD element; red stays for danger).
  marker:(u,r)=>u.type==='echo'&&u.untargetable?{color:0xf59e0b}:u.id===exaoneId&&r.hub?.identifiedUntil>r.time&&!u.hubCease?{color:0x7dd3fc}:null,
  quietWorldCue:e=>e.type==='zone',
  warning(r){
    const s=sniping(r);
    return s?hubRules.sniper.name:'';
  },
  scanLabel(r){
    const s=r.hub;
    if(!s||r.combatComplete||s.duelAt==null||ceasing(r))return null;
    if(s.identifiedUntil>r.time)return {text:'본체 신호 고정 · '+Math.ceil(s.identifiedUntil-r.time)+'초',color:'#7fe3d4'};
    if(r.units.some(u=>u.type==='echo'&&alive(u)))return {text:'잔상 2기 · 스캔으로 본체 식별',color:'#f5a35b'};
    return null;
  },
  // The jammers narrow the FCS second-stage reach while they stand (4 standing: 60 %), and haze the duel if any survived.
  secondaryRange(r){
    const live=jammerIds.length-jammersDown(r);
    if(r.hub?.duelAt!=null)return live?.85:1;
    return r.zones.has('hub-door-open')?1-.1*live:1;
  },
  hudChecklist(r,rows){
    const z=r.zones;
    const pick=!z.has('hub-a-clear')?'a':!z.has('hub-b-clear')?'b':!z.has('hub-cease')?'exaone':null;
    return rows.filter(row=>row.id===pick||row.id==='jammers'&&z.has('hub-door-open')&&!z.has('hub-duel')||row.id==='pod'&&z.has('hub-pod-log'));
  },
  // Blackout ceasefire: the HUD goes dark (radio cards stay) and the score falls silent; the world light dims (field).
  hudOff:r=>ceasing(r),
  musicCue:r=>ceasing(r)?'silent':null,
  flags(r){
    return {jammers:jammersDown(r),podLog:Boolean(r.hub?.podLog)};
  },
  earnings:run=>chapterReport(12,run),
  bonusDetail:r=>['재머 타워 · 6장 포드 로그',r.jammers,r.podLog],
  bossGlass:true,
};
function addScenery(root,stage){
  const data=root.userData,previous=data.updateFieldObjects,dispose=data.dispose;
  data.hideOperationSectors=true;
  let field,closed=false;
  const ready=import('./hub-field.mjs').then(({attachHub})=>{
    if(closed)return;
    field=attachHub(root,stage);
  });
  data.prepareEquipment=async (_compact,renderer)=>{await ready;await field?.prepare(renderer);};
  data.updateFieldObjects=run=>{previous?.(run);field?.update(run);};
  data.dispose=()=>{closed=true;field?.dispose();dispose();};
}
export const stage12=placeEmplacements(installBossSupplies({
  bossSpeedCap:cap,
  ...base,id:'raven-neutral-hub',episode:12,checkpointVersion:1,seed:12077,title:'중립 허브와 회색 버튼',
  english:['GRAY','LOGOUT.'],area:'ELYSION NEUTRAL HUB',place:'설산 정상 · 엘리시온 중립 연산 허브',
  summary:['지피가 넘긴 좌표의 중립 연산 허브로 올라가라.','저격선을 피해 중앙 돔까지 돌파하라.'],
  briefing:'지피가 넘긴 좌표다. 설산 정상의 중립 연산 허브로 올라가라. 장거리 저격선이 깔려 있다.',
  optional:'재머 타워 4기 +36,000 CR · 6장 무인 포드 로그 연동 +40,000 CR',
  steadyFlightCamera:true,sceneryHullLOD:true,start,launchAltitude:start.height,
  limits,pilotSpeedCap:cap,reward:600000,
  winLabel:'정전 협상',victory:'정전 성립 · 회색 로그아웃 버튼 노출',
  // S12-POLISH: the key art's cold evening (low sun from the right, pink horizon, lavender haze; hub-field paints the sky).
  launchSky:'day',ravenLook:{zenith:0x6d7ea3,horizon:0xe8c3cb,key:0xffe6dc,ground:0x8d90a8,direction:[.74,.42,.3],fog:0xd3c8d8,fade:.0011},
  setting:{...base.setting,nightFog:0xd3c8d8,skyGain:.9,lightPools:[],light:{key:0xffe6dc,shade:0x6d86ad,sunDisc:0}},
  atmosphere:{...base.atmosphere,density:.12,cloudDensity:0,banks:[],cloudInk:0xdbe3ec,xrEffectVolumes:2},
  addScenery,field:{road:{points:[],width:9},serviceRoads:[]},
  groundHeight,groundEntry,cameraFloor:(x,z)=>groundHeight(x,z),
  blocks,overhangs,ramps:[],structures:[],relief:[],features:[],venues:[],disks:[],
  fragile:{props:[]},gallery:[],holograms:[],scheduled:false,plan:null,patrols:[],encounters:[],musicEvents:[],
  crewCues:{},reinforcements:[],zones:[],services:[],
  renderReserves:[{id:'hub-echoes',units:echoIds.slice(0,4).map(id=>({id,type:'echo',x:0,z:0,altitude:0}))}],
  emplacementRestZones:[],
  checkpoints:[{...checkpointsAt.b,name:'중립 허브 진입로',beforeWave:bWave.id}],
  intro:{[exaoneId]:{type:'B2',seconds:1.8,card:{name:'엑사원',frame:'트라이-윙 엘리시온'},music:'boss',seal:false}},
  bounties:hubBounties,engagement:{requiredTargets:[]},
  checklist:[
    {id:'a',label:'중립 정찰 드론 소탕 · 허브 진입',rule:{zone:'hub-a-clear'}},
    {id:'b',label:'연구 경비 이각기 6기 격파',rule:{zone:'hub-b-clear'}},
    {id:'jammers',label:'전자전 재머 타워 4기 · 선택',targets:jammerIds},
    {id:'exaone',label:'엑사원 · 정전 협상',rule:{zone:'hub-cease'}},
    {id:'pod',label:'6장 무인 포드 로그 연동 · 선택',rule:{zone:'hub-pod-log'}},
  ],
  objectives:waves.map(w=>w.objective),
  enemies:{...hubEnemies,[squadronType]:squadronSpec(hubEnemies.drone)},
  squadrons:[
    {id:'hub-a',size:6,interval:16,waves:aWaves,
      active:r=>station(r.actor.z)>=90&&!r.zones.has('hub-a-clear')&&(r.hub?.radioDone??0)>=1,
      ahead:r=>point(clamp(station(r.actor.z)+90,140,660),r.actor.x*.5,Math.max(groundS(clamp(station(r.actor.z)+90,140,660))+16,r.actor.y))},
    {id:'hub-b',size:6,interval:14,waves:bWaves,
      active:r=>r.zones.has('hub-b')&&!r.zones.has('hub-b-clear'),
      ahead:r=>point(clamp(station(r.actor.z)+70,800,1340),0,floorY+16)},
  ],
  waves,mission,signal:r=>guide(r)?.name??'',
  win:{zone:'hub-clear'},radio:{...radio,clear:radio['s12-t10']},
},[
  {id:'hub-exaone',point:checkpointsAt.supply,after:'hub-b-checkpoint',bosses:[exaoneId],
    available:r=>r.zones.has('hub-b-clear')&&!r.zones.has('hub-cease')},
]),{},[]);
export const hubMarks={aIds,guardIds,jammerIds,radioEventBudget,hub};

// COLLIDE-2: colliders from the drawn scene, one per object (tools/solids_extract.mjs -> native/solids/).
import solids12 from './solids/stage12.mjs';
import {attachSolids as attachSolids12} from './solids.mjs';
attachSolids12(stage12,solids12);
