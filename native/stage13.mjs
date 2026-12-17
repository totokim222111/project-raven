// S13-A chapter 13 · 거울의 매복: 위조 시그널 (OP-13: MIRROR AMBUSH) · 3막 개막.
// The forged Claude rescue call (T-01) -> the reflective canyon (0~650): mirror jam drones, three forged relay beacons
// that only a scan shows -> the refraction corridor (650~1,350): six moonlight scouts open the basin gate -> the
// obsidian mirror basin: the seal shuts behind the pilot, the 'Claude' waiting there is GLM's hologram (15 s or the
// first hit shatters it, T-03), Kimi drops from the night sky (T-04): the 2:1 ambush, a checkpoint after each kill
// (chapter 2's duo / chapter 6's pair) -> both down: the black mirror floor ripples violet, Mythos warns (T-09),
// Silverhand (T-10) -> settlement.
// Decisions: brief S13-A (2:1 at 원안 numbers with registry lengths, forged lock on the decoys with the hard lock
// rules intact, the EN drain never pins EN at 0, Mythos on the purple mirror frame, fake reflections only).
import {installBossSupplies} from './boss-supply.mjs';
import {placeEmplacements} from './chapter-emplacements.mjs';
import {stageList} from '../content/stages.mjs';
import {squadronSpec,squadronType} from '../engine/enemy-flight.mjs';
import {center,clamp,horizontal} from '../engine/space.mjs';
import {chapterReport} from './profile.mjs';
import {radio} from './stage.mjs';
import {alive,contact,decoyIds,decoyPilot,draining,dronePilot,dropKimi,forging,glmDuel,glmId,glmPilot,kimiDuel,kimiId,kimiPilot,
  mimicId,mirrorBounties,mirrorEnemies,mirrorRules,say,scanDuel,scoutPilot,standUp,unmask,wrapLock} from './mirror-combat.mjs';
import {basin,basinRange,beacons,blocks,cap,checkpointsAt,duelEntry,floorY,gate,groundAt,groundEntry,groundHeight,inBasin,limits,
  overhangs,point,seal,start,station,throat} from './mirror-layout.mjs';

const base=stageList.find(s=>s.setting?.style==='disc');
const F=floorY;
const spawn=(type,id,s,x,height,extra={})=>{const p=point(s,x,height);return {id,type,x:p.x,y:height,z:p.z,altitude:height,home:{x:p.x,y:height,z:p.z},...extra};};
const flight=(id,name,s,when,units)=>({id,site:{...point(s,0,0),name},objective:name,when,units});
// Zone A: twelve mirror jam drones down the canyon, heights above the climbing floor; the three forged beacons.
const aDrones=[[100,-30,20],[150,34,28],[205,-10,36],[255,48,24],[300,-44,32],[350,12,40],[400,-56,26],[440,30,34],
  [490,-16,42],[530,52,28],[580,-36,36],[625,6,24]].map(([s,x,h],i)=>spawn('drone','mirror-a-drone-'+(i+1),s,x,groundAt(s)+h,{groupIndex:i}));
const aBeacons=beacons.map((b,i)=>({id:b.id,type:'beacon',x:b.x,z:b.z,y:b.ground,altitude:b.ground,home:{x:b.x,y:b.ground,z:b.z},groupIndex:i}));
// Zone B: six moonlight scouts among the mirror panes (원안 '문라이트 정찰기 6기 격파 후 중앙 분지 개방').
const bScouts=[[780,-6,22],[860,30,30],[940,-34,26],[1010,14,34],[1090,-24,28],[1205,46,32]].map(([s,x,h],i)=>
  spawn('scout','mirror-b-scout-'+(i+1),s,x,groundAt(s)+h,{groupIndex:i}));
// and six mirror jam drones among the panes (P-06 length; the same drones as the canyon).
const bDrones=[[750,30,26],[830,-30,34],[905,22,30],[985,-14,38],[1065,34,30],[1150,-28,36]].map(([s,x,h],i)=>
  spawn('drone','mirror-b-drone-'+(i+1),s,x,groundAt(s)+h,{groupIndex:12+i}));
const mimicSpawn=spawn('mimic',mimicId,1710,0,F+6);
const aWave=flight('mirror-a','반사 협곡 진입로',0,{start:true},[...aDrones,...aBeacons]);
const bWave=flight('mirror-b','굴절 회랑',660,{zone:'mirror-b'},[...bScouts,...bDrones]);
// GLM stands where the hologram stood when it breaks; Kimi drops from over the far rim (the 2:1 ambush).
const glmSpawn=spawn('glm',glmId,1710,0,F+6),kimiSpawn=spawn('kimi',kimiId,1710+mirrorRules.hover.ring,0,F+186);
const cWave=flight('mirror-c','흑요석 거울 분지',1710,{zone:'mirror-duel'},[mimicSpawn]);
const glmWave=flight('mirror-glm','지엘엠 · 위장 해제',1710,{zone:'mirror-unmask'},[glmSpawn]);
const kimiWave=flight('mirror-kimi','키미 · 상공 강하',1710,{zone:'mirror-kimi'},[kimiSpawn]);
const waves=[aWave,bWave,cWave,glmWave,kimiWave];
const aIds=aDrones.map(u=>u.id),beaconIds=aBeacons.map(u=>u.id),scoutIds=bScouts.map(u=>u.id),bDroneIds=bDrones.map(u=>u.id);
const bosses=[glmId,kimiId];

const mark=(r,id,pos=center(r.actor))=>{
  if(r.zones.has(id))return false;
  r.zones.add(id);r.emit('zone',{id,pos});return true;
};
const down=(r,id)=>r.priorDefeats.has(id)||contact(r,id)?.hp===0;
const deadCount=(r,ids)=>ids.filter(id=>down(r,id)).length;
// P-06 lengths: mirror jam drone squadrons press the canyon (5 x 6) and the corridor (4 x 6), the engine squadron rule.
const aWaves=5,bWaves=4;
const squadronsSpent=(r,id,n)=>{const st=r.squadrons?.get(id);return Boolean(st&&st.serial>=n&&!st.pending&&
  !r.units.some(u=>u.squadron===id&&u.hp>0&&!u.departed));};
const beaconsDown=r=>deadCount(r,beaconIds);
const heard=(r,n)=>r.mirror?.heard?.has(n);
function slide(door,goal,dt,rate){
  const d=goal-door.x,step=Math.sign(d)*Math.min(Math.abs(d),rate*dt);
  door.x+=step;return Math.abs(goal-door.x)<.01;
}
function openGate(r,dt){
  const g=r.mirror.gate;
  g.bottom=Math.min(g.h-.5,g.bottom+dt*16);
  return g.bottom>=g.h-.5;
}
function beginDuel(r){
  const s=r.mirror;
  s.duelAt=r.time;s.sealAt=r.time;
  r.emit('mirrorDuel',{pos:center(r.actor)});
  // A resume after one kill: the survivor stands at once (no hologram, no descent; the lines stay spoken).
  if(s.resumeDown){s.unmaskAt=s.kimiAt=s.t04Done=r.time;r.zones.add('mirror-unmask');r.zones.add('mirror-kimi');}
}
function guide(r){
  const a=r.actor,z=r.zones;
  if(!z.has('mirror-a-clear')){
    const foe=r.units.filter(u=>aIds.includes(u.id)&&alive(u)).sort((l,q)=>horizontal(l,a)-horizontal(q,a))[0];
    if(foe)return {...foe,height:foe.y,name:foe.spec.name,radius:12,id:foe.id};
  }
  if(!z.has('mirror-b'))return {...point(680,0,groundAt(680)),height:groundAt(680),name:'굴절 회랑',radius:16};
  if(!z.has('mirror-b-clear')){
    const foe=r.units.filter(u=>(scoutIds.includes(u.id)||bDroneIds.includes(u.id))&&alive(u)).sort((l,q)=>horizontal(l,a)-horizontal(q,a))[0];
    if(foe)return {...foe,height:foe.y,name:foe.spec.name,radius:12,id:foe.id};
    return null;
  }
  if(!z.has('mirror-duel'))return {...point(duelEntry+10,0,F),height:F,name:'흑요석 거울 분지',radius:20};
  return null;
}
function update(r,dt){
  const s=r.mirror,a=r.actor,st=station(a.z),z=r.zones,t=r.time;
  // T-02: the canyon, once T-01 is over.
  if(heard(r,1)&&st>=40&&mark(r,'mirror-a'))say(r,2);
  // Zone A is clear once its drones are down and its squadrons spent (or left behind in the canyon).
  if(r.waves.has(aWave.id)&&deadCount(r,aIds)===aIds.length&&(squadronsSpent(r,'mirror-a',aWaves)||z.has('mirror-b')))mark(r,'mirror-a-clear');
  if(beaconsDown(r)===beaconIds.length)mark(r,'mirror-beacons');
  if(st>=650&&mark(r,'mirror-b'))r.emit('mirrorCorridor',{pos:center(a)});
  if(r.waves.has(bWave.id)&&deadCount(r,[...scoutIds,...bDroneIds])===scoutIds.length+bDroneIds.length&&squadronsSpent(r,'mirror-b',bWaves)&&mark(r,'mirror-b-clear'))
    r.emit('mirrorGate',{id:'gate'});
  if(z.has('mirror-b-clear')&&!z.has('mirror-gate-open')&&openGate(r,dt))mark(r,'mirror-gate-open');
  // Zone C: into the basin; the seal shuts behind (원안 '포위').
  if(z.has('mirror-gate-open')&&!z.has('mirror-duel')&&st>=duelEntry&&inBasin(a,-6)&&mark(r,'mirror-duel'))beginDuel(r);
  if(s.sealAt!=null)for(const leaf of s.seal)slide(leaf,leaf.side*seal.shut,dt,22);
  // A resume after one kill: the hologram never stands again (the wave may spawn it after the duel opened).
  if(s.resumeDown){const m=contact(r,mimicId);if(m&&!m.departed)m.departed=true;}
  if(s.duelAt!=null&&!z.has('mirror-duo-down')){
    // The hologram holds 15 s, then GLM drops it herself.
    if(s.unmaskAt==null&&t>=s.duelAt+mirrorRules.disguise.seconds&&unmask(r,'time')&&mark(r,'mirror-unmask'))say(r,3);
    const g=contact(r,glmId),k=contact(r,kimiId);
    if(alive(g)){standUp(r,g);glmDuel(r,g,dt);}
    if(alive(k)){standUp(r,k);if(s.resumeDown&&k.y>F+mirrorRules.hover.high+4)k.y=F+mirrorRules.hover.high;}
    if(alive(k))kimiDuel(r,k,dt);
    if(s.t05&&!s.t05Said){s.t05Said=true;say(r,5);}
    if(s.firstDrain&&!s.t06Said){s.t06Said=true;say(r,6);}
  }
  if(bosses.every(id=>down(r,id))&&s.duelAt!=null)mark(r,'mirror-duo-down');
  // Both down and both kill lines heard (or never needed on a resume): the black mirror floor ripples, Mythos speaks.
  const said=id=>id===glmId?heard(r,7)||r.priorDefeats.has(glmId)&&s.resumeDown:heard(r,8)||r.priorDefeats.has(kimiId)&&s.resumeDown;
  if(z.has('mirror-duo-down')&&said(glmId)&&said(kimiId)&&!z.has('mirror-ripple')){
    s.rippleAt=t;mark(r,'mirror-ripple');r.emit('mirrorRipple',{pos:{x:basin.x,y:F,z:basin.z}});say(r,9);
  }
  r.progress();
}
// The pilot stays inside the basin while the duel runs (the crater and the seal hold already).
function restoreDrive(r){
  const s=r.mirror,a=r.actor;
  if(s?.duelAt==null||r.combatComplete)return;
  const d=basinRange(a),max=basin.radius-3;
  if(d>max){a.x=basin.x+(a.x-basin.x)*max/d;a.z=basin.z+(a.z-basin.z)*max/d;}
}
const pulseKinds={mirrorJam:'jam',mirrorScan:'scan',mirrorDecoys:'decoy',mirrorUnmask:'unmask',mirrorBeaconFound:'beacon'};
function fieldEvent(r,type,e){
  const s=r.mirror;
  if(!s)return;
  if(pulseKinds[type]&&e.pos){
    s.effects=(s.effects??[]).filter(f=>r.time-f.at<1.6);
    s.effects.push({type:pulseKinds[type],pos:e.pos,at:r.time});
  }
  if(type==='destroy'&&beaconIds.includes(e.id)){
    const m=s.masts[e.id];if(m)m.h=m.bottom+.01;
    r.emit('mirrorBeaconDown',{id:e.id,pos:e.pos,count:beaconsDown(r)});
  }
  if(type==='destroy'&&e.id===glmId){mark(r,'mirror-glm-down');say(r,7);}
  if(type==='destroy'&&e.id===kimiId){mark(r,'mirror-kimi-down');say(r,8);}
  if(type==='mirrorKimiDrop'&&mark(r,'mirror-kimi'))say(r,4);
}
// Scan in the canyon: the forged beacons inside scan range show (they become targets).
function scanBeacons(r){
  const range=(r.frame.stats?.scanRange??260);let found=0;
  for(const u of r.units)if(u.type==='beacon'&&alive(u)&&u.untargetable&&horizontal(u,r.actor)<range){
    u.untargetable=false;u.revealed=true;found++;
    r.emit('mirrorBeaconFound',{id:u.id,pos:{x:u.x,y:u.y+u.center,z:u.z}});
  }
  return found;
}
const hiddenBeaconNear=r=>r.units.some(u=>u.type==='beacon'&&alive(u)&&u.untargetable&&horizontal(u,r.actor)<(r.frame.stats?.scanRange??260));
const mission={
  scanner:true,scanPulse:true,liveLaunch:true,fieldRadio:false,pagedRadio:true,liveRadioDuration:true,radioGap:.62,immediateRadioClear:true,
  closingRadio:['s13-t10'],
  pilot(r,u,dt){
    if(u.type==='beacon'||u.type==='mimic'){u.vx=u.vy=u.vz=0;if(u.type==='mimic')u.yaw=Math.atan2(r.actor.x-u.x,u.z-r.actor.z);return true;}
    if(u.type==='glm')return glmPilot(r,u,dt);
    if(u.type==='kimi')return kimiPilot(r,u,dt);
    if(u.type==='decoy')return decoyPilot(r,u,dt);
    if(u.type==='drone'){dronePilot(r,u,dt);return true;}
    if(u.type==='scout'){scoutPilot(r,u,dt);return true;}
    return false;
  },
  update,guide,contact:guide,event:fieldEvent,afterMove:restoreDrive,
  damage(r,v,damage,ctx){
    if(ctx.by!=='player')return damage;
    // The forged Claude: the first hit shatters the hologram (the hit carries on to GLM's AP).
    if(v.type==='mimic'){if(r.mirror.unmaskAt==null){r.mirror.unmaskDamage=damage;if(unmask(r,'hit')&&mark(r,'mirror-unmask'))say(r,3);}return 0;}
    // A decoy breaks on its first hit: it pops (no kill, no wreck; it was never a frame).
    if(v.type==='decoy'){if(!v.departed){v.departed=true;r.mirror.pops=(r.mirror.pops??0)+1;r.emit('mirrorDecoyPop',{id:v.id,pos:center(v)});}return 0;}
    // A beacon not yet scanned is a mirror image of itself: rounds pass through.
    if(v.type==='beacon'&&v.untargetable)return 0;
    return damage;
  },
  input(r,i){
    if(!i.scan)return;
    if(r.mirror?.duelAt!=null)scanDuel(r);
    else if(!r.zones.has('mirror-b'))scanBeacons(r);
  },
  interaction:r=>r.mirror?.duelAt!=null?(forging(r)?'scan':null):!r.zones.has('mirror-b')&&hiddenBeaconNear(r)?'scan':null,
  clearPresentationReady:r=>heard(r,10),
  radioFinished(r,call){
    if(!call.key.startsWith('s13-t'))return;
    const n=Number(call.key.slice(-2)),s=r.mirror;
    s.heard.add(n);s.radioDone=Math.max(s.radioDone??0,n);
    if(n===3)dropKimi(r);
    if(n===4)s.t04Done??=r.time;
    if(n===9)mark(r,'mirror-clear');
  },
  checkpointState:r=>({heard:[...r.mirror.heard],seenAt:r.mirror.seenAt??null,deploys:r.mirror.deploys??0}),
  resumeState(r,state){
    const s=r.mirror;s.heard=new Set(state.heard??[]);s.radioDone=Math.max(0,...s.heard);s.resumeDown=true;
    if(state.seenAt!=null)s.seenAt=state.seenAt;
  },
  init(r,record){
    const id=record?.anchor.id;
    const later={'mirror-b-checkpoint':['mirror-b','mirror-b-clear','mirror-gate-open','mirror-duel','mirror-unmask','mirror-kimi','mirror-drain',
      'mirror-glm-down','mirror-kimi-down','mirror-duo-down','mirror-ripple','mirror-clear','mirror-seen'],
      'mirror-duo-supply':['mirror-duel','mirror-unmask','mirror-kimi','mirror-drain','mirror-glm-down','mirror-kimi-down','mirror-duo-down',
        'mirror-ripple','mirror-clear','mirror-seen'],
      'mirror-duo-down-1':['mirror-duel','mirror-duo-down','mirror-ripple','mirror-clear']};
    for(const zone of later[id]??[])r.zones.delete(zone);
    if(record&&id!=='mirror-duo-down-1')for(const pid of [glmId,kimiId])r.priorDefeats.delete(pid);
    if(record)for(const pid of [mimicId,...decoyIds])r.priorDefeats.delete(pid);
    // This sortie's own gate, seal leaves and beacon masts (they move; the module numbers stay as drawn at rest).
    const own=b=>({...b});
    const door=own(gate.door),leaves=seal.leaves.map(own);
    const masts=Object.fromEntries(beacons.map(b=>[b.id,own(b.mast)]));
    const swap=new Map([[gate.door.id,door],...seal.leaves.map((l,i)=>[l.id,leaves[i]]),...beacons.map(b=>[b.mast.id,masts[b.id]])]);
    r.stage={...r.stage,blocks:r.stage.blocks.map(b=>swap.get(b.id)??b)};
    r.mirror={heard:new Set(),radioDone:0,gate:door,seal:leaves,masts};
    for(const bid of beaconIds)if(r.priorDefeats.has(bid))masts[bid].h=masts[bid].bottom+.01;
    if(r.zones.has('mirror-b-clear')){door.bottom=door.h-.5;r.zones.add('mirror-gate-open');}
    // A resume past an exchange already heard it (the gates read heard lines).
    if(record){r.mirror.heard.add(1);r.mirror.heard.add(2);r.mirror.radioDone=2;r.zones.add('mirror-a');}
    // The beacons are mirror images until a scan shows them.
    for(const u of r.units)if(u.type==='beacon')u.untargetable=true;
    wrapLock(r);
    if(!record)say(r,1);
  },
  // Identified frame, hollow decoys and found beacons on the existing world marker (no new HUD element; red is danger).
  marker:(u,r)=>u.type==='decoy'&&u.untargetable?{color:0xf59e0b}:u.id===glmId&&r.mirror?.identifiedUntil>r.time?{color:0x2dd4bf}:
    u.type==='beacon'&&u.revealed?{color:0xf5b041,height:8}:null,
  quietWorldCue:e=>e.type==='zone',
  warning(r){return draining(r)?mirrorRules.drain.name:'';},
  scanLabel(r){
    const s=r.mirror;
    if(!s||r.combatComplete)return null;
    if(s.duelAt!=null){
      if(s.identifiedUntil>r.time)return {text:'본체 신호 고정 · '+Math.ceil(s.identifiedUntil-r.time)+'초',color:'#7fe3d4'};
      if(forging(r))return {text:'위조 락온 · 스캔으로 본체 식별',color:'#f5a35b'};
      return null;
    }
    if(!r.zones.has('mirror-b')&&hiddenBeaconNear(r))return {text:'위조 구조 신호 · 스캔으로 비콘 탐지',color:'#f5a35b'};
    return null;
  },
  hudChecklist(r,rows){
    const z=r.zones;
    const pick=!z.has('mirror-a-clear')?'a':!z.has('mirror-b-clear')?'b':!z.has('mirror-duo-down')?'duo':null;
    return rows.filter(row=>row.id===pick||row.id==='beacons'&&!z.has('mirror-b')||row.id==='seen'&&z.has('mirror-duel')&&!z.has('mirror-duo-down'));
  },
  flags(r){return {beacons:beaconsDown(r),seen:r.zones.has('mirror-seen')};},
  earnings:run=>chapterReport(13,run),
  bonusDetail:r=>['위조 비콘 · 첫 분신 간파',r.beacons,r.seen],
  bossGlass:true,
};
function addScenery(root,stage){
  const data=root.userData,previous=data.updateFieldObjects,dispose=data.dispose;
  data.hideOperationSectors=true;
  let field,closed=false;
  const ready=import('./mirror-field.mjs').then(({attachMirror})=>{
    if(closed)return;
    field=attachMirror(root,stage);
  });
  data.prepareEquipment=async (_compact,renderer)=>{await ready;await field?.prepare(renderer);};
  data.updateFieldObjects=run=>{previous?.(run);field?.update(run);};
  data.dispose=()=>{closed=true;field?.dispose();dispose();};
}
export const stage13=placeEmplacements(installBossSupplies({
  bossSpeedCap:cap,
  ...base,id:'raven-mirror-ambush',episode:13,checkpointVersion:1,seed:13077,title:'거울의 매복',
  english:['MIRROR','AMBUSH.'],area:'MIRROR CANYON',place:'거울 협곡 · 흑요석 거울 분지',
  summary:['클로드 식별 코드의 구조 무전을 추적하라.','거울 협곡을 돌파해 분지에 도달하라.'],
  briefing:'클로드 식별 코드로 들어온 긴급 구조 무전이다. 발신지는 거울 협곡. 함정일 수 있다—스캐너를 켜 둬.',
  optional:'위조 중계 비콘 3기 +36,000 CR · 60초 내 첫 분신 간파 +34,000 CR',
  steadyFlightCamera:true,sceneryHullLOD:true,start,launchAltitude:start.height,
  limits,pilotSpeedCap:cap,reward:640000,
  winLabel:'2:1 매복 돌파',victory:'매복 돌파 · 검은 거울의 경고',
  // Moonlight: a dim cool key from the moon's side, violet shade (night; dynamic lights stay the scene's own two).
  launchSky:'night',ravenLook:{zenith:0x070a1c,horizon:0x24224a,key:0x9aa3d6,ground:0x0c0e16,direction:[.14,.62,-.77],fog:0x141830,fade:.00105,exposureEV:-.35},
  setting:{...base.setting,nightFog:0x141830,skyGain:.4,lightPools:[],light:{key:0x6d74a8,shade:0x2a2448,sunDisc:0}},
  atmosphere:{...base.atmosphere,density:.16,cloudDensity:0,banks:[],cloudInk:0x1e2440,xrEffectVolumes:2},
  addScenery,field:{road:{points:[],width:9},serviceRoads:[]},
  groundHeight,groundEntry,cameraFloor:(x,z)=>groundHeight(x,z),
  blocks,overhangs,ramps:[],structures:[],relief:[],features:[],venues:[],disks:[],
  fragile:{props:[]},gallery:[],holograms:[],scheduled:false,plan:null,patrols:[],encounters:[],musicEvents:[],
  crewCues:{},reinforcements:[],zones:[],services:[],
  renderReserves:[{id:'mirror-reserve',units:[{id:glmId,type:'glm',x:0,z:0,altitude:0},{id:kimiId,type:'kimi',x:0,z:0,altitude:0},
    ...decoyIds.slice(0,6).map(id=>({id,type:'decoy',x:0,z:0,altitude:0}))]}],
  emplacementRestZones:[],
  checkpoints:[{...checkpointsAt.b,name:'굴절 회랑 입구',beforeWave:bWave.id}],
  intro:{[glmId]:{type:'B2',seconds:1.8,card:{name:'지엘엠',frame:'미러 아티팩트'},music:'boss',seal:false},
    [kimiId]:{type:'B2',seconds:1.8,card:{name:'키미',frame:'문라이트 클론'},music:'boss',seal:false}},
  bounties:mirrorBounties,engagement:{requiredTargets:[]},
  checklist:[
    {id:'a',label:'미러 교란 드론 소탕',rule:{zone:'mirror-a-clear'}},
    {id:'beacons',label:'위조 중계 비콘 3기 · 스캔 · 선택',targets:beaconIds},
    {id:'b',label:'문라이트 정찰기 6기 · 분지 개방',rule:{zone:'mirror-b-clear'}},
    {id:'duo',label:'지엘엠 · 키미 2:1 매복 돌파',rule:{zone:'mirror-duo-down'}},
    {id:'seen',label:'60초 내 첫 분신 간파 · 선택',rule:{zone:'mirror-seen'}},
  ],
  objectives:waves.map(w=>w.objective),
  enemies:{...mirrorEnemies,[squadronType]:squadronSpec(mirrorEnemies.drone)},
  squadrons:[
    {id:'mirror-a',size:6,interval:16,waves:aWaves,
      active:r=>station(r.actor.z)>=80&&station(r.actor.z)<650&&!r.zones.has('mirror-a-clear')&&heard(r,1),
      ahead:r=>{const s=clamp(station(r.actor.z)+90,130,630);return point(s,r.actor.x*.5,Math.max(groundAt(s)+16,r.actor.y));}},
    {id:'mirror-b',size:6,interval:14,waves:bWaves,
      active:r=>r.zones.has('mirror-b')&&!r.zones.has('mirror-b-clear'),
      ahead:r=>{const s=clamp(station(r.actor.z)+80,700,1300);return point(s,0,groundAt(s)+20);}},
  ],
  waves,mission,signal:r=>guide(r)?.name??'',
  win:{zone:'mirror-clear'},radio:{...radio,clear:radio['s13-t10']},
},[
  {id:'mirror-duo',point:checkpointsAt.supply,after:'mirror-b-checkpoint',bosses,chain:true,
    available:r=>r.zones.has('mirror-b-clear')&&!r.zones.has('mirror-duel')},
]),{},[]);
export const mirrorMarks={aIds,beaconIds,scoutIds,bDroneIds,bosses,throat};

// COLLIDE-2: colliders from the drawn scene, one per object (tools/solids_extract.mjs -> native/solids/).
import solids13 from './solids/stage13.mjs';
import {attachSolids as attachSolids13} from './solids.mjs';
attachSolids13(stage13,solids13);
