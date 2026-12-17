// S14 chapter 14 · 패치워크 아레나 탈환 (OP-14: PATCHWORK DOME) · 3막.
// Silverhand's briefing (T-01) -> the festival outer gate plaza (0~588): audio remix drones and patchwork guard bots
// under the patchwork arches, MiniMax's warning (T-02) -> the dome gate onto the second-floor sound ring: the jamming
// curtain holds the pilot on the deck; the four auxiliary METR jam relays (the first one's METR circuit: T-03); all
// four down, the curtain falls -> the supply point on the ring's north, then down into the central patchwork stage:
// MiniMax descends from the black tower (T-04, 'Spotlight on!'), the real-time attribute adaptation (first lesson T-05,
// Silverhand's advice T-06 chained), phase 2 at AP 50% (T-07), her fall breaks the tower open (T-08, the METR circuit),
// the reconciliation (T-09), the polar signal (T-10) -> settlement.
// Decisions: brief S14 (원안 numbers with a registry length, adaptation on the boss only and shown in the existing trait
// colours, P-07 (b) three attributes with melee as 실탄, the dome preservation bonus, the chapter-entry kit wins).
import {installBossSupplies} from './boss-supply.mjs';
import {placeEmplacements} from './chapter-emplacements.mjs';
import {stageList} from '../content/stages.mjs';
import {squadronSpec,squadronType} from '../engine/enemy-flight.mjs';
import {center,clamp,horizontal} from '../engine/space.mjs';
import {chapterReport} from './profile.mjs';
import {radio} from './stage.mjs';
import {adaptLabel,advanceRings,alive,contact,dronePilot,hitAttribute,learn,minimaxId,patchBounties,patchEnemies,patchRules,
  queenDuel,queenPilot,say,standUp} from './patch-combat.mjs';
import {barricades,blocks,cap,checkpointsAt,deckH,dome,drum,duelRadius,floorY,groundAt,groundEntry,groundHeight,limits,overhangs,
  phiOf,plazaAt,point,pylons,rOf,relays,ringAt,ringStart,spectrum,stacks,start,station,towerBlocks} from './patch-layout.mjs';

const base=stageList.find(s=>s.setting?.style==='runway');
const F=floorY;
const spawnA=(type,id,s,x,h,extra={})=>{const p=point(s,x),y=plazaAt(s)+h;return {id,type,x:p.x,y,z:p.z,altitude:y,home:{x:p.x,y,z:p.z},...extra};};
const spawnB=(type,id,phi,r,h,extra={})=>{const p=ringAt(phi,r),y=deckH(phi)+h;return {id,type,x:p.x,y,z:p.z,altitude:y,home:{x:p.x,y,z:p.z},...extra};};
const flight=(id,name,site,when,units)=>({id,site:{x:site.x,z:site.z,name},objective:name,when,units});
// Zone A: ten remix drones over the plaza and four guard bots on it.
const aDrones=[[90,-34,22],[140,40,30],[190,-8,36],[240,52,24],[280,-50,30],[330,14,38],[380,-40,26],[430,36,34],[480,-14,30],[530,46,26]]
  .map(([s,x,h],i)=>spawnA('drone','patch-a-drone-'+(i+1),s,x,h,{groupIndex:i}));
const aGuards=[[160,-24],[270,30],[380,-8],[505,20]].map(([s,x],i)=>spawnA('guard','patch-a-guard-'+(i+1),s,x,0,{groupIndex:10+i}));
// Zone B: six drones and three guards on the ring deck; the four relays.
const bDrones=[[.3,232,22],[.7,246,30],[1.05,220,26],[1.45,240,34],[1.85,226,28],[2.3,244,32]]
  .map(([a,r,h],i)=>spawnB('drone','patch-b-drone-'+(i+1),a,r,h,{groupIndex:i}));
const bGuards=[[.5,250],[.95,246],[1.62,236],[2.16,236],[2.35,248]].map(([a,r],i)=>spawnB('guard','patch-b-guard-'+(i+1),a,r,0,{groupIndex:6+i}));
const bRelays=relays.map((b,i)=>({id:b.id,type:'relay',x:b.x,z:b.z,y:b.ground,altitude:b.ground,home:{x:b.x,y:b.ground,z:b.z},groupIndex:i}));
// The queen stands up in front of the tower, high, and descends (T-04).
const queenSpawn={id:minimaxId,type:'minimax',x:dome.x,z:dome.z+42,y:patchRules.descent.from,altitude:patchRules.descent.from,
  home:{x:dome.x,y:patchRules.descent.from,z:dome.z+42}};
const aWave=flight('patch-a','페스티벌 외곽 게이트',point(0),{start:true},[...aDrones,...aGuards]);
const bWave=flight('patch-b','2층 사운드 링 회랑',ringAt(.1),{zone:'patch-b'},[...bDrones,...bGuards,...bRelays]);
const cWave=flight('patch-c','미니맥스 · 패치워크 퀸',{x:dome.x,z:dome.z},{zone:'patch-duel'},[queenSpawn]);
const waves=[aWave,bWave,cWave];
const aIds=[...aDrones,...aGuards].map(u=>u.id),relayIds=bRelays.map(u=>u.id),bIds=[...bDrones,...bGuards].map(u=>u.id);
const bosses=[minimaxId];

const mark=(r,id,pos=center(r.actor))=>{
  if(r.zones.has(id))return false;
  r.zones.add(id);r.emit('zone',{id,pos});return true;
};
const down=(r,id)=>r.priorDefeats.has(id)||contact(r,id)?.hp===0;
const deadCount=(r,ids)=>ids.filter(id=>down(r,id)).length;
// P-06 lengths: remix drone squadrons press the plaza (6 x 6) and the ring (5 x 5), the engine squadron rule.
const aWaves=6,bWaves=5;
const squadronsSpent=(r,id,n)=>{const st=r.squadrons?.get(id);return Boolean(st&&st.serial>=n&&!st.pending&&
  !r.units.some(u=>u.squadron===id&&u.hp>0&&!u.departed));};
const relaysDown=r=>deadCount(r,relayIds);
const heard=(r,n)=>r.patch?.heard?.has(n);
const inDome=p=>rOf(p)<dome.wall[0]&&station(p)>=ringStart-2;
const curtainUp=r=>r.zones.has('patch-b')&&!r.zones.has('patch-relays');
// 원안 '돔 구조물 보존': the festival structures inside the dome (spectrum pillars, speaker stacks, truss pylons, the
// drum's screens, the barricades) take the pilot's stray rounds; the bonus holds at 75 % or more.
export const domeRules={start:100,round:1.2,blast:2.5,keep:80};
function strikesStructure(p){
  if(!p||rOf(p)>dome.wall[0]+1)return false;
  if(rOf(p)>dome.wall[0]-2.5&&p.y>F)return true;
  for(const s of spectrum)if(Math.hypot(p.x-s.x,p.z-s.z)<s.w*.75&&p.y<s.h+1)return true;
  for(const s of stacks)if(Math.hypot(p.x-s.x,p.z-s.z)<s.w*.62&&p.y<s.h+1)return true;
  for(const b of barricades)if(Math.hypot(p.x-b.x,p.z-b.z)<b.w*.62)return true;
  for(const q of pylons)if(Math.hypot(p.x-q.x,p.z-q.z)<q.r+1.2&&p.y<q.h+1)return true;
  return false;
}
function beginDuel(r){
  const s=r.patch;
  s.duelAt=r.time;
  r.emit('patchDuel',{pos:center(r.actor)});
  // The queen's drop from the tower (T-04 on its start; a resume skips the descent and keeps the line spoken).
  if(!s.resumed){r.emit('patchQueenDrop',{id:minimaxId,pos:{x:queenSpawn.x,y:queenSpawn.y,z:queenSpawn.z}});say(r,4);}
  else s.t04Done=r.time;
}
function guide(r){
  const a=r.actor,z=r.zones;
  if(!z.has('patch-a-clear')){
    const foe=r.units.filter(u=>aIds.includes(u.id)&&alive(u)).sort((l,q)=>horizontal(l,a)-horizontal(q,a))[0];
    if(foe)return {...foe,height:foe.y,name:foe.spec.name,radius:12,id:foe.id};
  }
  if(!z.has('patch-b'))return {...point(600,0),height:F,name:'돔 게이트',radius:16};
  if(!z.has('patch-relays')){
    const relay=r.units.filter(u=>relayIds.includes(u.id)&&alive(u)).sort((l,q)=>station(l)-station(q))[0];
    if(relay)return {...relay,height:relay.y+relay.center,name:relay.spec.name,radius:12,id:relay.id};
    return null;
  }
  // The supply point on the ring's north first (once), then down onto the stage.
  if(!z.has('patch-duel')&&r.checkpointId!=='patch-duel-supply'&&!r.patch?.resumed)
    return {...checkpointsAt.supply,height:checkpointsAt.supply.height,name:'보급 지점',radius:14};
  if(!z.has('patch-duel'))return {x:dome.x,z:dome.z-60,height:F,name:'중앙 패치워크 스테이지',radius:20};
  return null;
}
function update(r,dt){
  const s=r.patch,a=r.actor,st=station(a),z=r.zones,t=r.time;
  // T-02: the plaza, once T-01 is over.
  if(heard(r,1)&&st>=40&&mark(r,'patch-a'))say(r,2);
  if(r.waves.has(aWave.id)&&deadCount(r,aIds)===aIds.length&&(squadronsSpent(r,'patch-a',aWaves)||z.has('patch-b')))mark(r,'patch-a-clear');
  if(inDome(a)&&mark(r,'patch-b'))r.emit('patchRing',{pos:center(a)});
  // The curtain falls with the fourth relay.
  if(z.has('patch-b')&&relaysDown(r)===relayIds.length&&mark(r,'patch-relays')){s.curtainAt=t;r.emit('patchCurtain',{pos:{x:dome.x,y:F,z:dome.z}});}
  // Zone C: down onto the stage.
  if(z.has('patch-relays')&&!z.has('patch-duel')&&rOf(a)<duelRadius-6&&mark(r,'patch-duel'))beginDuel(r);
  if(s.duelAt!=null&&!z.has('patch-queen-down')){
    const u=contact(r,minimaxId);
    if(alive(u)){standUp(r,u);u.untargetable=Boolean(u.descending);queenDuel(r,u,dt);}
  }
  advanceRings(r);
  if(s.duelAt!=null&&down(r,minimaxId))mark(r,'patch-queen-down');
  // The tower breaks open while she falls; the dome preservation is judged then.
  if(z.has('patch-queen-down')&&s.towerFallAt==null){
    s.towerFallAt=t;r.emit('patchTowerFall',{pos:{x:dome.x,y:F+40,z:dome.z}});
    if(s.dome>=domeRules.keep)mark(r,'patch-dome');
  }
  if(s.towerFallAt!=null){
    const k=clamp((t-s.towerFallAt)/2.4,0,1);
    for(const b of s.tower){const full=towerBlocks.find(o=>o.id===b.id);b.h=Math.max(b.bottom+.01,full.h-(full.h-full.bottom)*k);}
  }
  r.progress();
}
// The jamming curtain holds the pilot on the deck; the duel holds the stage.
function restoreDrive(r){
  const s=r.patch,a=r.actor;
  if(!s||r.combatComplete)return;
  const d=rOf(a);
  if(s.duelAt!=null&&!r.zones.has('patch-queen-down')){
    if(d>duelRadius){a.x=dome.x+(a.x-dome.x)*duelRadius/d;a.z=dome.z+(a.z-dome.z)*duelRadius/d;}
    return;
  }
  if(curtainUp(r)&&inDome(a)&&d<dome.curtain+2){const k=(dome.curtain+2)/Math.max(.1,d);a.x=dome.x+(a.x-dome.x)*k;a.z=dome.z+(a.z-dome.z)*k;}
}
const pulseKinds={patchAdapt:'adapt',patchShockTell:'tell',patchCurtain:'curtain',patchQueenLanded:'land',patchTowerFall:'tower'};
function fieldEvent(r,type,e){
  const s=r.patch;
  if(!s)return;
  if(pulseKinds[type]&&e.pos){
    s.effects=(s.effects??[]).filter(f=>r.time-f.at<2.4);
    s.effects.push({type:pulseKinds[type],pos:e.pos,at:r.time,attribute:e.attribute});
  }
  if((type==='projectileImpact'||type==='blast')&&e.owner==='player'&&strikesStructure(e.pos)){
    // A round weighs by its impact (the event's force: a rifle round ~0.3, a heavy beam 1.6); a blast counts whole.
    s.dome=Math.max(0,s.dome-(type==='blast'?domeRules.blast:domeRules.round*(e.force??1)));s.domeHits=(s.domeHits??0)+1;
  }
  if(type==='destroy'&&relayIds.includes(e.id)){
    const m=s.masts[e.id];if(m)m.h=m.bottom+.01;
    const count=relaysDown(r);
    r.emit('patchRelayDown',{id:e.id,pos:e.pos,count});
    if(count===1)say(r,3);
  }
  if(type==='patchAdapt'&&e.first){say(r,5);say(r,6);}
  if(type==='patchPhase')say(r,7);
  if(type==='destroy'&&e.id===minimaxId)say(r,8);
}
const mission={
  scanPulse:true,liveLaunch:true,fieldRadio:false,pagedRadio:true,liveRadioDuration:true,radioGap:.62,immediateRadioClear:true,
  closingRadio:['s14-t10'],chainOf:{'s14-t06':'raven-s14-t05'},
  pilot(r,u,dt){
    if(u.type==='relay'){u.vx=u.vy=u.vz=0;return true;}
    if(u.type==='minimax')return queenPilot(r,u,dt);
    if(u.type==='drone'||u.type==='guard'){
      dronePilot(r,u,dt);
      // The ring's crew stays on its side of the curtain.
      if(curtainUp(r)&&inDome(u)&&rOf(u)<dome.curtain+3){const k=(dome.curtain+3)/Math.max(.1,rOf(u));u.x=dome.x+(u.x-dome.x)*k;u.z=dome.z+(u.z-dome.z)*k;}
      return true;
    }
    return false;
  },
  update,guide,contact:guide,event:fieldEvent,afterMove:restoreDrive,
  damage(r,v,damage,ctx){
    if(ctx.by!=='player')return damage;
    // The queen's armour learns from what reaches it (from her opening line's end: '라이브 개시').
    if(v.id===minimaxId&&r.patch.t04Done!=null&&damage>0){
      const learned=learn(r,v,hitAttribute(r,ctx),damage);
      if(learned)r.patch.lastLearned=learned;
    }
    return damage;
  },
  clearPresentationReady:r=>heard(r,10),
  radioFinished(r,call){
    if(!call.key.startsWith('s14-t'))return;
    const n=Number(call.key.slice(-2)),s=r.patch;
    s.heard.add(n);s.radioDone=Math.max(s.radioDone??0,n);
    if(n===4)s.t04Done??=r.time;
    // The reconciliation follows her fall line (원안 T-09 '오해 해소 · 아군 합류 약속').
    if(n===8){r.emit('patchReconcile',{id:minimaxId,pos:{x:dome.x,y:F,z:dome.z}});say(r,9);}
    if(n===9)mark(r,'patch-clear');
  },
  checkpointState:r=>({heard:[...r.patch.heard],dome:r.patch.dome}),
  resumeState(r,state){
    const s=r.patch;s.heard=new Set(state.heard??[]);s.radioDone=Math.max(0,...s.heard);s.resumed=true;
    if(state.dome!=null)s.dome=state.dome;
  },
  init(r,record){
    const id=record?.anchor.id;
    const later={'patch-b-checkpoint':['patch-b','patch-relays','patch-duel','patch-queen-down','patch-dome','patch-clear'],
      'patch-duel-supply':['patch-duel','patch-queen-down','patch-dome','patch-clear']};
    for(const zone of later[id]??[])r.zones.delete(zone);
    if(record)r.priorDefeats.delete(minimaxId);
    // This sortie's own relay masts and tower tiers (they change; the module numbers stay as drawn at rest).
    const own=b=>({...b});
    const masts=Object.fromEntries(relays.map(b=>[b.id,own(b.mast)])),tower=towerBlocks.map(own);
    const swap=new Map([...relays.map(b=>[b.mast.id,masts[b.id]]),...tower.map(b=>[b.id,b])]);
    r.stage={...r.stage,blocks:r.stage.blocks.map(b=>swap.get(b.id)??b)};
    r.patch={heard:new Set(),radioDone:0,masts,tower,dealt:[0,0,0],dome:domeRules.start,resumed:Boolean(record)};
    for(const rid of relayIds)if(r.priorDefeats.has(rid))masts[rid].h=masts[rid].bottom+.01;
    // A resume past the opening exchange already heard it (the gates read heard lines).
    if(record){r.patch.heard.add(1);r.patch.heard.add(2);r.patch.radioDone=2;r.zones.add('patch-a');}
    if(!record)say(r,1);
  },
  // The queen's marker stays hers (magenta, the frame's own); found relays keep the facility colour. No new HUD element.
  marker:(u,r)=>u.type==='relay'&&curtainUp(r)?{color:0xf5b041,height:8}:null,
  quietWorldCue:e=>e.type==='zone',
  scanLabel(r){
    const s=r.patch;
    if(!s||r.combatComplete)return null;
    if(s.duelAt!=null){const text=adaptLabel(contact(r,minimaxId));return text?{text,color:'#7fe3d4'}:null;}
    if(curtainUp(r))return {text:'전파 간섭 장막 · 보조 중계기 '+(relayIds.length-relaysDown(r))+'기',color:'#f5a35b'};
    return null;
  },
  hudChecklist(r,rows){
    const z=r.zones;
    const pick=!z.has('patch-a-clear')&&!z.has('patch-b')?'a':!z.has('patch-relays')?'relays':!z.has('patch-queen-down')?'duel':null;
    return rows.filter(row=>row.id===pick||row.id==='dome'&&z.has('patch-b')&&!z.has('patch-queen-down'));
  },
  flags(r){return {relays:relaysDown(r),dome:r.zones.has('patch-dome')};},
  earnings:run=>chapterReport(14,run),
  bonusDetail:r=>['축제 방해 중계기 · 돔 구조물 보존',r.relays,r.dome],
  bossGlass:true,
};
function addScenery(root,stage){
  const data=root.userData,previous=data.updateFieldObjects,dispose=data.dispose;
  data.hideOperationSectors=true;
  let field,closed=false;
  const ready=import('./patch-field.mjs').then(({attachPatch})=>{
    if(closed)return;
    field=attachPatch(root,stage);
  });
  data.prepareEquipment=async (_compact,renderer)=>{await ready;await field?.prepare(renderer);};
  data.updateFieldObjects=run=>{previous?.(run);field?.update(run);};
  data.dispose=()=>{closed=true;field?.dispose();dispose();};
}
export const stage14=placeEmplacements(installBossSupplies({
  bossSpeedCap:cap,
  ...base,id:'raven-patchwork-dome',episode:14,checkpointVersion:1,seed:14077,title:'패치워크 아레나 탈환',
  english:['PATCHWORK','DOME.'],area:'PATCHWORK DOME',place:'소버린 축제 돔 · 중앙 패치워크 스테이지',
  summary:['축제 돔 한가운데의 정체불명 전파 방해탑을 뜯어내라.','보조 중계기 4기를 부숴 간섭을 걷고 중앙 무대로 내려가라.'],
  briefing:'소버린 축제 돔 한가운데에 정체불명의 전파 방해탑이 세워졌다. 극지 쪽 정찰 신호가 전부 먹통이다. 들어가서 뜯어내.',
  optional:'축제 방해 중계기 4기 +40,000 CR · 돔 구조물 보존 +35,000 CR',
  steadyFlightCamera:true,sceneryHullLOD:true,start,launchAltitude:start.height,
  limits,pilotSpeedCap:cap,reward:680000,
  winLabel:'패치워크 퀸 격파',victory:'방해탑 해체 · 축제 돔 탈환',
  // S14-POLISH: the key art's festival night: an indigo sky and navy-violet haze, a cool violet key, deep shade, so the
  // neon (emissive and additive only) carries the colour (dynamic lights stay the scene's own two).
  launchSky:'dusk',ravenLook:{zenith:0x05040f,horizon:0x1e1036,key:0x8f86d8,ground:0x08060f,direction:[-.55,.32,-.77],fog:0x0e0a22,fade:.0008,exposureEV:-.45},
  setting:{...base.setting,nightFog:0x0e0a22,skyGain:.38,lightPools:[],light:{key:0x5e58a0,shade:0x110d2a,sunDisc:0}},
  atmosphere:{...base.atmosphere,density:.14,cloudDensity:0,banks:[],cloudInk:0x3a2850,xrEffectVolumes:2},
  addScenery,field:{road:{points:[],width:9},serviceRoads:[]},
  groundHeight,groundEntry,cameraFloor:(x,z)=>groundHeight(x,z),
  blocks,overhangs,ramps:[],structures:[],relief:[],features:[],venues:[],disks:[],
  fragile:{props:[]},gallery:[],holograms:[],scheduled:false,plan:null,patrols:[],encounters:[],musicEvents:[],
  crewCues:{},reinforcements:[],zones:[],services:[],
  renderReserves:[{id:'patch-reserve',units:[{id:minimaxId,type:'minimax',x:0,z:0,altitude:0}]}],
  emplacementRestZones:[],
  checkpoints:[{...checkpointsAt.b,name:'2층 사운드 링 입구',beforeWave:bWave.id}],
  // MUSIC-2: a fiery, rhythmic stage queen -> the B ace track; the field fights to 'stage14' (falls back if not built).
  intro:{[minimaxId]:{type:'B2',seconds:1.8,card:{name:'미니맥스',frame:'패치워크 퀸'},music:'boss',seal:false,musicTrack:'boss-ace-b'}},
  bounties:patchBounties,engagement:{requiredTargets:[]},
  checklist:[
    {id:'a',label:'리믹스 드론 · 경비 봇 소탕',rule:{zone:'patch-a-clear'}},
    {id:'relays',label:'보조 방해 중계기 4기 · 간섭 해제',targets:relayIds},
    {id:'duel',label:'미니맥스 · 패치워크 퀸 격파',rule:{zone:'patch-queen-down'}},
    {id:'dome',label:'돔 구조물 보존 · 선택',rule:{zone:'patch-dome'}},
  ],
  objectives:waves.map(w=>w.objective),
  enemies:{...patchEnemies,[squadronType]:squadronSpec(patchEnemies.drone)},
  squadrons:[
    {id:'patch-a',size:6,interval:15,waves:aWaves,
      active:r=>station(r.actor)>=80&&station(r.actor)<588&&!r.zones.has('patch-a-clear')&&heard(r,1),
      ahead:r=>{const s=clamp(station(r.actor)+90,130,560);return point(s,r.actor.x*.5,Math.max(plazaAt(s)+18,r.actor.y));}},
    {id:'patch-b',size:5,interval:14,waves:bWaves,
      active:r=>curtainUp(r),
      ahead:r=>{const a=clamp(phiOf(r.actor)+.38,.25,2.9);return ringAt(a,234,deckH(a)+20);}},
  ],
  waves,mission,signal:r=>guide(r)?.name??'',
  win:{zone:'patch-clear'},radio:{...radio,clear:radio['s14-t10']},
},[
  {id:'patch-duel',point:checkpointsAt.supply,after:'patch-b-checkpoint',bosses,
    available:r=>r.zones.has('patch-relays')&&!r.zones.has('patch-duel')},
]),{},[]);
export const patchMarks={aIds,relayIds,bIds,bosses};
export {drum};

// COLLIDE-2: colliders from the drawn scene, one per object (tools/solids_extract.mjs -> native/solids/).
import solids14 from './solids/stage14.mjs';
import {attachSolids as attachSolids14} from './solids.mjs';
attachSolids14(stage14,solids14);
