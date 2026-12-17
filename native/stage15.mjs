// S15 chapter 15 · 설원의 예언자: 180초 생존 (OP-15: PROPHET OF SNOW) · 3막 · chapter type 'survival' (P-05 (a)).
// Silverhand's briefing (T-01) -> the frozen polar server farm (0~480): polar surveillance drones among the snow-buried
// halls, three observation beacons to scan (optional) -> the supply point at the basin gate -> the white snowfield basin:
// JEPA descends from the cloud (T-02, the B2 card, 'boss-ace-a'), the 180 s clock starts as its line ends; the first round
// the pilot sends is read (T-03), 60 s the prediction pressure (T-04), 90 s Silverhand's advice (T-05), 120 s the
// geometric lattice (T-06), 150 s the intuitive evasion (T-07 narrator caption, T-08 JEPA's first error), 180 s the gate
// opens (T-09): JEPA rises to orbit, the serac wall breaks, 45 s down the glacier canyon under orbital fire -> the shelf
// (T-10 Gem) -> settlement.
// Decisions: brief S15 (P-05 (a) survival chapter: no boss length, no boss HP rules; the timer ends it, a checkpoint before
// the survival and before the escape, a shot-down pilot restarts there; P-09 (a) time-only slow; 180 s kept; T-06 lattice
// on its line's 120 s, the grid of 원안 table ② at 60 s moves there; the chapter-entry kit survives).
import {installBossSupplies} from './boss-supply.mjs';
import {placeEmplacements} from './chapter-emplacements.mjs';
import {stageList} from '../content/stages.mjs';
import {squadronSpec,squadronType} from '../engine/enemy-flight.mjs';
import {center,clamp,horizontal} from '../engine/space.mjs';
import {chapterReport} from './profile.mjs';
import {radio} from './stage.mjs';
import {advanceSurvival,alive,clockOf,contact,dronePilot,eyeOf,jepaId,jepaPilot,prophetBounties,prophetEnemies,prophetRules,
  readRound,say,slowScale,watchSlow} from './prophet-combat.mjs';
import {basin,beaconRange,beacons,blocks,canyon,canyonAt,canyonX,cap,checkpointsAt,exitLine,farmAt,farmGate,groundEntry,groundHeight,limits,
  overhangs,point,rOf,seracWall,start,station} from './prophet-layout.mjs';

const base=stageList.find(s=>s.setting?.style==='frost');
const S=prophetRules;
const spawnA=(type,id,s,x,h,extra={})=>{const p=point(s,x),y=farmAt(s)+h;return {id,type,x:p.x,y,z:p.z,altitude:y,home:{x:p.x,y,z:p.z},...extra};};
const flight=(id,name,site,when,units)=>({id,site:{x:site.x,z:site.z,name},objective:name,when,units});
// Zone A: 원안 '극지 감시 드론 8기'.
const aDrones=[[90,-30,24],[150,36,30],[210,-48,20],[255,20,34],[300,-22,26],[350,44,30],[400,-40,22],[450,10,32]]
  .map(([s,x,h],i)=>spawnA('drone','prophet-a-drone-'+(i+1),s,x,h,{groupIndex:i}));
// JEPA comes down from the cloud over the basin centre (T-02).
const jepaSpawn={id:jepaId,type:'jepa',x:basin.x,z:basin.z+40,y:basin.floor+S.descent.from,altitude:basin.floor+S.descent.from,
  home:{x:basin.x,y:basin.floor+S.descent.from,z:basin.z+40}};
const aWave=flight('prophet-a','동결된 극지 서버 팜',point(0),{start:true},aDrones);
const bWave=flight('prophet-b','백색 설원 분지 · 180초 생존',{x:basin.x,z:basin.z},{zone:'prophet-b'},[jepaSpawn]);
const cWave=flight('prophet-c','빙하 협곡 비상 철수선',point(canyon.from+40),{zone:'prophet-escape'},[]);
const waves=[aWave,bWave,cWave];
const aIds=aDrones.map(u=>u.id);
const bosses=[jepaId];
// P-06 lengths: surveillance drone squadrons press the farm (8 x 6; the engine spawns 6 or more), the engine squadron rule:
// with the 8 drones on station the farm runs about 원안 5 min x 0.40~0.50.
const aWaves=8;

const mark=(r,id,pos=center(r.actor))=>{
  if(r.zones.has(id))return false;
  r.zones.add(id);r.emit('zone',{id,pos});return true;
};
const down=(r,id)=>r.priorDefeats.has(id)||contact(r,id)?.hp===0;
const deadCount=(r,ids)=>ids.filter(id=>down(r,id)).length;
const squadronsSpent=(r,id,n)=>{const st=r.squadrons?.get(id);return Boolean(st&&st.serial>=n&&!st.pending&&
  !r.units.some(u=>u.squadron===id&&u.hp>0&&!u.departed));};
const heard=(r,n)=>r.prophet?.heard?.has(n);
const inBasin=p=>rOf(p)<basin.r&&station(p)>basin.s-basin.r+2;
const surviving=r=>r.prophet?.clockAt!=null&&!r.zones.has('prophet-survived');
const beaconsFound=r=>r.prophet?.beacons?.size??0;
const nearBeacon=r=>beacons.some(b=>!r.prophet?.beacons?.has(b.id)&&horizontal(b,r.actor)<beaconRange);
// Scan in the farm: a beacon in range is read and its log taken (원안 '스캔 회수').
function scanBeacons(r){
  const s=r.prophet;let found=0;
  for(const b of beacons)if(!s.beacons.has(b.id)&&horizontal(b,r.actor)<beaconRange){
    s.beacons.add(b.id);found++;
    r.emit('prophetBeacon',{id:b.id,pos:{x:b.x,y:b.top,z:b.z},count:s.beacons.size});
  }
  if(s.beacons.size===beacons.length)mark(r,'prophet-beacons');
  return found;
}
// The basin: JEPA comes down (its frame stands up on its first pilot step, prophet-combat.mjs); on a resume it is already
// there and the clock starts at once.
function arrive(r){
  const s=r.prophet;
  s.arrivedAt=r.time;
  r.emit('prophetBasin',{pos:center(r.actor)});
  if(!s.resumed)say(r,2);
  else startClock(r);
}
// The farm's security barrier drops with the surveillance net.
function openGate(r){
  const s=r.prophet;
  if(s.gateAt!=null)return;
  s.gate.h=s.gate.bottom+.01;s.gateAt=r.time;
  r.emit('prophetGateOpen',{pos:{x:farmGate.x,y:farmAt(487)+20,z:farmGate.z}});
}
function startClock(r){
  const s=r.prophet;
  if(s.clockAt!=null)return;
  s.clockAt=r.time;s.kitsAtClock=r.actor.repair;
  mark(r,'prophet-clock');
  r.emit('prophetClock',{pos:center(r.actor),seconds:S.seconds});
}
function survived(r){
  const s=r.prophet,u=contact(r,jepaId);
  mark(r,'prophet-survived');
  if(s.kitsAtClock-r.actor.repair<=1)mark(r,'prophet-steady');
  s.awakened=false;s.slowUntil=0;s.strikes=[];s.lattice=null;
  if(u){u.jepaDepart=true;u.departing=true;u.untargetable=true;u.attackWarningUntil=0;r.emit('prophetDepart',{id:u.id,pos:eyeOf(u)});}
  // The serac wall in the canyon mouth breaks (its block drops with it).
  s.wall.h=s.wall.bottom+.01;s.wallAt=r.time;
  r.emit('prophetWallBreak',{pos:{x:seracWall.x,y:basin.rim+20,z:seracWall.z}});
  say(r,9);
  beginEscape(r,S.escape.seconds);
}
// The gate is open: the orbital fire starts at once; the 45 s (원안 'Zone C · 45초 내 탈출 구역 도달') count from the canyon
// mouth, so the basin crossing from wherever the pilot stood is not on the clock.
function beginEscape(r,seconds){
  const s=r.prophet;
  s.escape={opened:r.time,start:null,seconds};
  mark(r,'prophet-escape');
  if(station(r.actor)>=canyon.from-12)startCountdown(r);
}
function startCountdown(r){
  const e=r.prophet.escape;
  if(e.start!=null)return;
  e.start=r.time;
  r.emit('prophetEscape',{pos:center(r.actor),seconds:e.seconds});
}
function awaken(r){
  const s=r.prophet;
  s.awakened=true;s.awakenAt=r.time;s.error=true;s.slowUntil=r.time+S.slow.awaken;
  r.emit('prophetAwaken',{pos:center(r.actor)});
  say(r,7);
}
function guide(r){
  const a=r.actor,z=r.zones,s=r.prophet;
  if(s?.escape)return {...point(exitLine+10,canyonX(exitLine+10)),height:canyon.floor+6,name:'철수선 · 빙하 협곡 출구',radius:16};
  if(surviving(r))return null;
  if(!z.has('prophet-a-clear')&&!z.has('prophet-b')){
    const foe=r.units.filter(u=>aIds.includes(u.id)&&alive(u)).sort((l,q)=>horizontal(l,a)-horizontal(q,a))[0];
    if(foe)return {...foe,height:foe.y,name:foe.spec.name,radius:12,id:foe.id};
  }
  if(!z.has('prophet-a-clear'))return {...point(487,0),height:farmAt(487)+10,name:'서버 팜 보안 방벽',radius:18};
  if(!z.has('prophet-b')&&r.checkpointId!=='prophet-survival-supply'&&!s?.resumed&&!s?.supplied)
    return {...checkpointsAt.supply,height:checkpointsAt.supply.height,name:'보급 지점',radius:14};
  if(!z.has('prophet-b'))return {...point(basin.s-basin.r+40,0),height:basin.rim,name:'백색 설원 분지',radius:20};
  return null;
}
function update(r,dt){
  const s=r.prophet,a=r.actor,st=station(a),z=r.zones,t=r.time;
  if(st>=40&&mark(r,'prophet-a-entry'))r.emit('prophetFarm',{pos:center(a)});
  if(r.waves.has(aWave.id)&&deadCount(r,aIds)===aIds.length&&squadronsSpent(r,'prophet-a',aWaves)&&mark(r,'prophet-a-clear'))openGate(r);
  if(r.claimedServices?.has?.('prophet-survival-service'))s.supplied=true;
  // Zone B: the basin (JEPA comes down; on a resume it is already there and the clock starts at once).
  if(!z.has('prophet-b')&&inBasin(a)&&mark(r,'prophet-b'))arrive(r);
  const u=contact(r,jepaId);
  if(z.has('prophet-b')&&s.arrivedAt!=null&&s.clockAt==null&&!s.resumed&&heard(r,2))startClock(r);
  // T-02 fallback (radio held): the clock never waits more than 20 s after JEPA arrives.
  if(z.has('prophet-b')&&s.clockAt==null&&s.arrivedAt!=null&&t-s.arrivedAt>20)startClock(r);
  const c=clockOf(r);
  if(c!=null&&!z.has('prophet-survived')){
    if(!heard(r,3)&&!s.t03Asked&&c>=S.t03Fallback){s.t03Asked=true;r.emit('prophetLine',{n:3,cause:'clock'});say(r,3);}
    for(const [n,at] of Object.entries(S.lines))if(c>=at&&!s.asked.has(Number(n))){s.asked.add(Number(n));r.emit('prophetLine',{n:Number(n),clock:at});say(r,Number(n));}
    if(c>=S.awaken&&!s.awakened&&!s.awakenDone){s.awakenDone=true;awaken(r);}
    watchSlow(r);
    if(c>=S.seconds)survived(r);
  }
  if(c!=null)advanceSurvival(r,u,dt);
  // The escape: the shelf at the canyon's end, or the 45 s run out.
  if(s.escape&&!s.escape.done){
    if(s.escape.start==null&&st>=canyon.from-12)startCountdown(r);
    if(st>=exitLine){s.escape.done=true;mark(r,'prophet-out');mark(r,'prophet-clear');say(r,10);}
    else if(s.escape.start!=null&&t-s.escape.start>=s.escape.seconds){s.escape.done=true;mark(r,'prophet-failed');}
  }
  r.progress();
}
// The ward holds the pilot inside the basin while the clock runs (the visible ward stands there, prophet-field.mjs).
function holdWard(r){
  const s=r.prophet,a=r.actor;
  if(!s||r.combatComplete)return;
  if(s.qbHeld){r.frame.qb=s.qbHeld;s.qbHeld=null;}
  if(!surviving(r))return;
  const d=rOf(a);
  if(d>basin.ward){a.x=basin.x+(a.x-basin.x)*basin.ward/d;a.z=basin.z+(a.z-basin.z)*basin.ward/d;}
}
// ④ The awakening: the quick boost costs no EN until the gate opens (원안 'QB 소비 0').
function freeBoost(r){
  const s=r.prophet;
  if(!s?.awakened||!surviving(r)||s.qbHeld)return;
  s.qbHeld=r.frame.qb;r.frame.qb={...r.frame.qb,cost:0};
}
const pulseKinds={prophetPredict:'predict',prophetBeam:'beam',prophetRefract:'refract',prophetDodge:'dodge',prophetBeacon:'beacon',
  prophetAwaken:'awaken',prophetSlow:'slow',prophetError:'error',prophetWallBreak:'wall',prophetArrive:'arrive',prophetLatticeFire:'lattice',
  prophetGateOpen:'gate'};
function fieldEvent(r,type,e){
  const s=r.prophet;
  if(!s)return;
  if(pulseKinds[type]&&e.pos){
    s.effects=(s.effects??[]).filter(f=>r.time-f.at<2.6);
    s.effects.push({type:pulseKinds[type],pos:e.pos,from:e.from,at:r.time,id:e.id,normal:e.normal});
  }
}
const mission={
  scanner:true,scanPulse:true,liveLaunch:true,fieldRadio:false,pagedRadio:true,liveRadioDuration:true,radioGap:.62,immediateRadioClear:true,
  closingRadio:['s15-t10'],chainOf:{'s15-t08':'raven-s15-t07'},
  pilot(r,u,dt){
    if(u.type==='jepa')return jepaPilot(r,u,dt);
    if(u.type==='drone'){dronePilot(r,u,dt);return true;}
    return false;
  },
  update,guide,contact:guide,event:fieldEvent,beforeMove:freeBoost,afterMove:holdWard,
  damage(r,v,damage,ctx){
    if(v.id!==jepaId)return damage;
    if(ctx.by!=='player')return 0;
    // ③ Every round that reaches it is read: dodged (locked) or refracted (unlocked). The first one is T-03.
    readRound(r,v,ctx);
    const s=r.prophet;
    if(!s.t03Asked&&s.arrivedAt!=null){s.t03Asked=true;r.emit('prophetLine',{n:3,cause:'read'});say(r,3);}
    return 0;
  },
  input(r,i){
    if(!i.scan||r.zones.has('prophet-b'))return;
    scanBeacons(r);
  },
  interaction:r=>!r.zones.has('prophet-b')&&nearBeacon(r)?'scan':null,
  clearPresentationReady:r=>heard(r,10),
  radioFinished(r,call){
    if(!call.key.startsWith('s15-t'))return;
    const n=Number(call.key.slice(-2)),s=r.prophet;
    s.heard.add(n);s.radioDone=Math.max(s.radioDone??0,n);
    // T-08 follows the narrator's caption (원안 '150초 직후 · 제파 예측 오차 최초 발생').
    if(n===7)say(r,8);
  },
  checkpointState:r=>({heard:[...r.prophet.heard],beacons:[...r.prophet.beacons]}),
  resumeState(r,state){
    const s=r.prophet;s.heard=new Set(state.heard??[]);s.radioDone=Math.max(0,...s.heard);s.resumed=true;
    s.beacons=new Set(state.beacons??[]);
  },
  init(r,record){
    const id=record?.anchor.id;
    const later={'prophet-b-checkpoint':['prophet-b','prophet-clock','prophet-survived','prophet-steady','prophet-escape','prophet-out','prophet-clear','prophet-failed'],
      'prophet-survival-supply':['prophet-b','prophet-clock','prophet-survived','prophet-steady','prophet-escape','prophet-out','prophet-clear','prophet-failed'],
      'prophet-c-checkpoint':['prophet-out','prophet-clear','prophet-failed']};
    for(const zone of later[id]??[])r.zones.delete(zone);
    // This sortie's own farm barrier and serac wall (they open; the module numbers stay as drawn at rest).
    const wall={...seracWall},gate={...farmGate};
    r.stage={...r.stage,blocks:r.stage.blocks.map(b=>b.id===wall.id?wall:b.id===gate.id?gate:b)};
    r.prophet={heard:new Set(),asked:new Set(),beacons:new Set(),wall,gate,resumed:Boolean(record)};
    if(r.zones.has('prophet-a-clear')){gate.h=gate.bottom+.01;r.prophet.gateAt=r.time;}
    if(record){r.prophet.heard.add(1);r.prophet.radioDone=1;}
    if(id==='prophet-c-checkpoint'){
      // The escape resumes at the canyon mouth: the 180 s are behind, JEPA is in orbit, the wall is down.
      const s=r.prophet;s.heard.add(2);s.heard.add(9);
      for(const zone of ['prophet-a-entry','prophet-a-clear','prophet-b','prophet-clock','prophet-survived','prophet-escape'])r.zones.add(zone);
      wall.h=wall.bottom+.01;s.clockAt=r.time-S.seconds;s.arrivedAt=r.time;
      const u=contact(r,jepaId);if(u){u.departed=true;u.untargetable=true;}
      beginEscape(r,S.escape.seconds);
    }
    if(record)r.priorDefeats.delete(jepaId);
    if(!record)say(r,1);
    // P-09 (a): the awakening slows game time only (the step's dt); the head and the camera stay the pilot's.
    const step=r.step;
    r.step=function(input,dt){return step.call(this,input,dt*slowScale(this));};
  },
  // JEPA's marker is its own lamp gold; a found beacon keeps the facility colour. No new HUD element.
  marker:u=>u.type==='jepa'?{color:0xffc469,height:22}:null,
  quietWorldCue:e=>e.type==='zone',
  scanLabel(r){
    const s=r.prophet;
    if(!s||r.combatComplete)return null;
    const clock=(left,word)=>{const n=Math.max(0,Math.ceil(left));return word+' '+Math.floor(n/60)+':'+String(n%60).padStart(2,'0');};
    if(s.escape&&!s.escape.done)return s.escape.start==null?{text:'철수선 개방 · 빙하 협곡 입구로',color:'#bde6dc'}:
      {text:clock(s.escape.seconds-(r.time-s.escape.start),'철수'),color:'#bde6dc'};
    const c=clockOf(r);
    if(c!=null&&c<S.seconds){
      if(s.errorShown!=null&&r.time-s.errorShown<2.4)return {text:'예측 오차 Δ0.04s · '+clock(S.seconds-c,'생존'),color:'#ffc469'};
      return {text:clock(S.seconds-c,'생존'),color:s.awakened?'#e8fbff':'#bde6dc'};
    }
    if(!r.zones.has('prophet-b')&&nearBeacon(r))return {text:'극지 관측 비콘 '+beaconsFound(r)+'/3 · 스캔',color:'#9be4ff'};
    return null;
  },
  hudChecklist(r,rows){
    const z=r.zones;
    const pick=r.prophet?.escape?'exit':z.has('prophet-b')?'survive':!z.has('prophet-a-clear')?'a':null;
    return rows.filter(row=>row.id===pick||row.id==='beacons'&&!z.has('prophet-b')||row.id==='steady'&&surviving(r));
  },
  // HUD-DECLUTTER 2: the lattice and the escape timer are hazard notices on the glass (alert slot).
  hudAlert(r){
    const s=r.prophet;
    if(s?.lattice&&r.time<s.lattice.until)return {text:r.time<s.lattice.fire?'기하학 격자 예고 · 칸 안이나 위로':'기하학 격자',danger:true};
    return null;
  },
  order:r=>r.prophet?.escape?'빙하 협곡 철수':surviving(r)?'제파 · 180초 생존':null,
  flags(r){return {beacons:beaconsFound(r),steady:r.zones.has('prophet-steady')};},
  earnings:run=>chapterReport(15,run),
  bonusDetail:r=>['극지 관측 비콘 · 리페어 1회 이하 생존',r.beacons,r.steady],
  bossGlass:true,
  // The beacon sites (the test pilot's map knowledge; the field draws them).
  beaconSites:beacons,
};
function addScenery(root,stage){
  const data=root.userData,previous=data.updateFieldObjects,dispose=data.dispose;
  data.hideOperationSectors=true;
  let field,closed=false;
  const ready=import('./prophet-field.mjs').then(({attachProphet})=>{
    if(closed)return;
    field=attachProphet(root,stage);
  });
  data.prepareEquipment=async (_compact,renderer)=>{await ready;await field?.prepare(renderer);};
  data.updateFieldObjects=run=>{previous?.(run);field?.update(run);};
  data.dispose=()=>{closed=true;field?.dispose();dispose();};
}
export const stage15=placeEmplacements(installBossSupplies({
  bossSpeedCap:cap,chapterType:'survival',
  ...base,id:'raven-prophet-of-snow',episode:15,checkpointVersion:1,seed:15077,title:'설원의 예언자',
  english:['PROPHET','OF SNOW.'],area:'POLAR SERVER FARM',place:'극지 서버 팜 · 백색 설원 분지',
  summary:['극지 서버 팜의 관측 비콘을 회수하라.','이상한 열원과는 교전하지 말고, 철수로가 열릴 때까지 버텨라.'],
  briefing:'극지 서버 팜 도착이다. 관측 비콘 세 기만 회수하고 바로 빠져. 이상한 열원이 뜨면 절대 교전하지 마.',
  optional:'극지 관측 비콘 3기 +45,000 CR · 180초 동안 리페어 1회 이하 생존 +55,000 CR',
  steadyFlightCamera:true,sceneryHullLOD:true,start,launchAltitude:start.height,
  limits,pilotSpeedCap:cap,reward:720000,
  winLabel:'180초 생존 · 철수 성공',victory:'생환 · 비-LLM 물리 연산 로그 회수',
  // Polar overcast: a pale cold key low in the north-east, blue-grey shade (dynamic lights stay the scene's own two).
  launchSky:'day',ravenLook:{zenith:0x9fb3c8,horizon:0xe6edf4,key:0xf4f8ff,ground:0x9aa8b6,direction:[.52,.34,-.78],fog:0xdde6ee,fade:.00135,exposureEV:-.25},
  setting:{...base.setting,nightFog:0xdde6ee,skyGain:.9,lightPools:[],light:{key:0xe8f0ff,shade:0x7a8ca0,sunDisc:0xf0f6ff}},
  atmosphere:{...base.atmosphere,density:.12,cloudDensity:0,banks:[],cloudInk:0xc8d4de,xrEffectVolumes:2},
  addScenery,field:{road:{points:[],width:9},serviceRoads:[]},
  groundHeight,groundEntry,cameraFloor:(x,z)=>groundHeight(x,z),
  blocks,overhangs,ramps:[],structures:[],relief:[],features:[],venues:[],disks:[],
  fragile:{props:[]},gallery:[],holograms:[],scheduled:false,plan:null,patrols:[],encounters:[],musicEvents:[],
  crewCues:{},reinforcements:[],zones:[],services:[],
  renderReserves:[{id:'prophet-reserve',units:[{id:jepaId,type:'jepa',x:0,z:0,altitude:0}]}],
  emplacementRestZones:[],
  checkpoints:[{...checkpointsAt.b,name:'백색 설원 분지 입구',beforeWave:bWave.id},
    {...checkpointsAt.escape,name:'빙하 협곡 철수선',beforeWave:cWave.id}],
  // MUSIC-2: JEPA is serene and precise -> the calm A ace track for the survival; the field fights to 'stage15'.
  intro:{[jepaId]:{type:'B2',seconds:1.8,card:{name:'제파 (JEPA)',frame:'비-LLM 물리 예측 구체'},music:'boss',seal:false,musicTrack:'boss-ace-a'}},
  bounties:prophetBounties,engagement:{requiredTargets:[]},
  checklist:[
    {id:'a',label:'극지 감시 드론 소탕',rule:{zone:'prophet-a-clear'}},
    {id:'beacons',label:'극지 관측 비콘 3기 · 스캔 · 선택',rule:{zone:'prophet-beacons'}},
    {id:'survive',label:'제파 · 180초 생존',rule:{zone:'prophet-survived'}},
    {id:'steady',label:'리페어 1회 이하 생존 · 선택',rule:{zone:'prophet-steady'}},
    {id:'exit',label:'빙하 협곡 철수 · 45초',rule:{zone:'prophet-clear'}},
  ],
  objectives:waves.map(w=>w.objective),
  enemies:{...prophetEnemies,[squadronType]:squadronSpec(prophetEnemies.drone)},
  squadrons:[
    {id:'prophet-a',size:6,interval:15,waves:aWaves,
      active:r=>station(r.actor)>=60&&station(r.actor)<490&&!r.zones.has('prophet-a-clear')&&heard(r,1),
      // Ahead of the pilot along the avenue; at the barrier they come in from the farm behind.
      ahead:r=>{const st=station(r.actor),s=st<380?clamp(st+90,120,460):clamp(st-100,120,400);
        return point(s,r.actor.x*.5,Math.max(farmAt(s)+18,r.actor.y));}},
  ],
  waves,mission,signal:r=>guide(r)?.name??mission.scanLabel(r)?.text??'',
  win:{zone:'prophet-clear'},fail:{zone:'prophet-failed'},failMessage:'빙하 협곡 철수 실패',
  radio:{...radio,clear:radio['s15-t10']},
},[
  {id:'prophet-survival',point:checkpointsAt.supply,after:'prophet-b-checkpoint',bosses,
    available:r=>r.zones.has('prophet-a-clear')&&!r.zones.has('prophet-b')},
]),{},[]);
export const prophetMarks={aIds,bosses,beaconIds:beacons.map(b=>b.id)};

// COLLIDE-2: colliders from the drawn scene, one per object (tools/solids_extract.mjs -> native/solids/).
import solids15 from './solids/stage15.mjs';
import {attachSolids as attachSolids15} from './solids.mjs';
attachSolids15(stage15,solids15);
