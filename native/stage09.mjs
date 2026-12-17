// S9-A chapter 9 · 눈물의 해적선 요격 (OP-09: TEARS OF THE FLAGSHIP).
// A escort fleet (0~850) -> B flagship flight deck and weight pods -> C hangar corridor and shutter ->
// D bridge duel with Llama. Decisions D-1~D-10 (brief v2 0-A) and the v3 rules apply.
import {squadronSpec,squadronType} from '../engine/enemy-flight.mjs';
import {installBossSupplies} from './boss-supply.mjs';
import {placeEmplacements} from './chapter-emplacements.mjs';
import {stageList} from '../content/stages.mjs';
import {center,clamp,distance,horizontal} from '../engine/space.mjs';
import {captureCheckpoint} from '../engine/checkpoints.mjs';
import {chapterReport} from './profile.mjs';
import {radio} from './stage.mjs';
import {radioEventBudget} from './radio.mjs';
import {radioTakeSeconds} from '../content/campaign/radio-audio.mjs';
import {overhangs,stepSupport,arena,auxMounts,bossStart,bridgeTop,buoyDisks,cap,checkpointsAt,deckTop,escortBlocks,escortDeck,escorts,fieldBlocked,
  fieldSupport,flagship,flakMounts,hangarCeiling,hangarFloor,hatch,inArena,landing,mastBlocks,podBlocks,podField,pods,
  point,sentryMounts,shutter,shutterDoor,station} from './ark-layout.mjs';
import {advancePhase,alive,arkEnemies,buffShots,clearBuff,contact,contain,fitTurret,llamaBazooka,llamaId,llamaSalvo,llamaVolley,
  pilot,podBonusWindow,podPulse,podPulseSeconds,say,supportName} from './ark-combat.mjs';

const base=stageList.find(s=>s.setting?.style==='tidal');
const spawn=(type,index,s,x,height,id='ark-'+type+'-'+index)=>{
  const p=point(s,x,height);
  return {id,type,x:p.x,y:height,z:p.z,altitude:height,home:{x:p.x,y:height,z:p.z},groupIndex:index};
};
const flight=(id,name,s,when,units,height=0)=>({id:'ark-'+id,site:{...point(s,0,height),name},objective:name,when,units});
const seaWave=flight('a','폭풍 외해 호위함대',0,{zone:'ark-sea-open'},[
  spawn('heavy',0,488,-22,escortDeck),spawn('heavy',1,769,26,escortDeck),
  ...[[150,18,26],[214,-20,34],[300,22,30],[372,-26,36],[436,24,40],[522,-30,32],[602,8,38],[648,-34,44],[690,-16,30],[760,30,40]]
    .map(([s,x,h],i)=>spawn('drone',i,s,x,h)),
]);
const deckWave=flight('b','본함 비행갑판',850,{zone:'ark-deck'},[
  ...pods.map((p,i)=>({...spawn('pod',i,p.s,p.x,deckTop),id:p.id})),
  spawn('heavy',2,1180,0,deckTop),
  ...[[1050,20,58],[1232,-18,62],[1330,14,60],[1404,-10,58]].map(([s,x,h],i)=>spawn('drone',i+10,s,x,h)),
],deckTop);
const hangarWave=flight('c','내부 격납고 · 동력 코어 통로',1450,{zone:'ark-interior'},[
  spawn('heavy',3,1540,0,hangarFloor),spawn('heavy',4,1570,-3,hangarFloor),
  ...[[1494,-7],[1502,7],[1546,-8],[1560,8],[1590,3],[1612,-7]].map(([s,x],i)=>spawn('scraper',i,s,x,hangarFloor+2)),
],hangarFloor);
const shutterWave=flight('shutter','주 추진기 셔터',1640,{zone:'ark-c-clear'},[
  {...spawn('shutter',0,shutter.s-8,0,hangarFloor),id:shutter.id},
],hangarFloor);
const bridgeWave=flight('d','최상부 함교 데크',1720,{zone:'ark-duel'},[
  {...spawn('llama',0,bossStart.s,bossStart.x,bossStart.height),id:llamaId},
],bridgeTop);
const waves=[seaWave,deckWave,hangarWave,shutterWave,bridgeWave];
const fieldIds=new Set([...seaWave.units,...deckWave.units,...hangarWave.units].filter(u=>u.type!=='pod').map(u=>u.id));
const hangarIds=hangarWave.units.map(u=>u.id);
// Later sea drones wait until the pilot is near so the fleet is met in steady contact (C-05, C-06).
const reserveAt=new Map(seaWave.units.filter(u=>u.type==='drone').map(u=>[u.id,station(u.z)-150]));

const mark=(r,id,pos=center(r.actor))=>{
  if(r.zones.has(id))return false;
  r.zones.add(id);r.emit('zone',{id,pos});return true;
};
// A squadron zone is spent once all its waves have flown and none of its craft is left.
const squadronsSpent=(r,id,waves)=>{const st=r.squadrons?.get(id);return Boolean(st&&st.serial>=waves&&!st.pending&&
  !r.units.some(u=>u.squadron===id&&u.hp>0&&!u.departed));};
// S9-POLISH B+C pacing (120~150 s for the chapter-entry and accelerated kits, enemies unchanged): the deck holds
// four six-craft squadrons 27 s apart, so a strong kit waits out the last wave and a light kit meets fewer craft.
const seaWaves=12,deckWaves=4;
const seaHeavies=['ark-heavy-0','ark-heavy-1'];
const deadCount=(r,ids)=>ids.filter(id=>r.priorDefeats.has(id)||contact(r,id)?.hp===0).length;
const onDeck=a=>a.grounded&&station(a.z)>=850&&station(a.z)<1450&&Math.abs(a.x)<39.6&&Math.abs(a.y-deckTop)<.6;
const onEscort=(a,e)=>a.grounded&&horizontal(a,e)<80&&a.y>=escortDeck-.2&&a.y<escortDeck+35;

// The sea drones also hold until T-01 is nearly over, so the first kill lands after the briefing (T-02, F-40).
const seaOpen=r=>r.ark?.t01At!=null&&r.time-r.ark.t01At>=seaHold;
const seaHold=Math.max(4,(radioTakeSeconds['raven-s09-t01']??12.4)-.4);
function formation(r,flight){
  if(flight.id!==seaWave.id)return flight;
  const current=station(r.actor.z),pending=r.arkReserves??=new Map();
  const units=flight.units.filter(u=>{
    const earliest=reserveAt.get(u.id);
    if(earliest==null||current>=earliest&&seaOpen(r))return true;
    pending.set(u.id,{flight,unit:u,earliest});
    return false;
  });
  return units.length===flight.units.length?flight:{...flight,units};
}
function rebuild(r){
  const s=r.ark,wrecked=new Set(pods.filter(p=>r.priorDefeats.has(p.id)||contact(r,p.id)?.hp===0).map(p=>p.id));
  s.wrecked=wrecked;
  // A live pod is its own unit sphere for shots and sight (its shell stands in the height field); wrecks get boxes.
  r.stage.blocks=[...flagship,...escortBlocks,...mastBlocks,...pods.filter(p=>wrecked.has(p.id)).flatMap(p=>podBlocks(p,true)),
    ...(r.zones.has('ark-b-clear')?[]:[hatch]),...(r.zones.has('ark-shutter-down')?[]:[shutterDoor]),
    ...(r.bossSeal?[r.bossSeal.block]:[])];
  r.stage.arkFields=pods.map(p=>podField(p,wrecked.has(p.id)));
}
function guide(r){
  const a=r.actor,st=station(a.z);
  if(!r.zones.has('ark-a-clear')){
    const foe=r.units.filter(u=>(seaHeavies.includes(u.id)||u.squadron==='ark-sea')&&alive(u)).sort((l,q)=>horizontal(l,a)-horizontal(q,a))[0];
    if(foe)return {...foe,height:foe.y,name:foe.spec.name,radius:18,id:foe.id};
  }
  if(!r.zones.has('ark-deck')){
    if(st<420)return {...landing(escorts[1]),name:'호위 구축함',radius:16};
    if(st<700)return {...landing(escorts[2]),name:'호위 구축함',radius:16};
    return {...point(884,0,deckTop),name:'본함 비행갑판',radius:24};
  }
  if(!r.zones.has('ark-pods-clear')){
    const live=pods.map(p=>({p,u:contact(r,p.id)})).filter(({u})=>alive(u)).sort((l,q)=>horizontal(l.u,a)-horizontal(q.u,a))[0];
    if(live)return {...live.p,height:deckTop+8,name:'오픈 가중치 살포 포드',radius:12,id:live.p.id};
  }
  if(!r.zones.has('ark-b-clear')){
    const foe=r.units.filter(u=>u.squadron==='ark-deck'&&alive(u)).sort((l,q)=>horizontal(l,a)-horizontal(q,a))[0];
    if(foe)return {...foe,height:foe.y,name:foe.spec.name,radius:18,id:foe.id};
  }
  if(!r.zones.has('ark-interior'))return {...point(1465,0,hangarFloor),name:'내부 격납고',radius:14};
  if(!r.zones.has('ark-c-clear')){
    const foe=r.units.filter(u=>hangarIds.includes(u.id)&&alive(u)).sort((l,q)=>horizontal(l,a)-horizontal(q,a))[0];
    if(foe)return {...foe,height:foe.y,name:foe.spec.name,radius:18};
  }
  if(!r.zones.has('ark-shutter-down'))return {...shutter,height:hangarFloor+8,name:'주 추진기 셔터',radius:16};
  if(!r.zones.has('ark-duel'))return {...point(1651,0,bridgeTop+2),name:'최상부 함교',radius:12};
  return null;
}
function beginDuel(r,u){
  const s=r.ark;
  s.duelAt=r.time;s.nextUnique=r.time+4.2;
  u.en=u.maxEn=100;
  r.emit('arkDuel',{id:u.id,pos:center(u)});
  say(r,5);
}
function update(r,dt){
  const s=r.ark,a=r.actor,st=station(a.z);
  for(const [id,{flight,unit,earliest}] of r.arkReserves??[]){
    if(st<earliest||!seaOpen(r))continue;
    r.arkReserves.delete(id);r.spawnFlight({...flight,units:[unit]});
  }
  for(const u of r.units)fitTurret(r,u);
  if(seaOpen(r))mark(r,'ark-sea-open');
  // Landing on the second escort or flying past it saves the A checkpoint (resume on its landing deck).
  if(!r.zones.has('ark-escort-2')&&(onEscort(a,escorts[1])||st>=escorts[1].s)&&mark(r,'ark-escort-2'))captureCheckpoint(r,'before','escort');
  if(st>=560)mark(r,'ark-b-approach');
  // A gate (원안 '호위함대 돌파'): the escort heavies and every sea squadron before the flagship deck counts.
  if(r.waves.has(seaWave.id)&&deadCount(r,seaHeavies)===2&&squadronsSpent(r,'ark-sea',seaWaves))mark(r,'ark-a-clear');
  if(r.zones.has('ark-a-clear')&&onDeck(a)&&mark(r,'ark-deck')){s.deckAt=r.time;s.nextPulse=r.time+podPulseSeconds;say(r,3);}
  if(s.deckAt!=null&&!s.podsClear&&r.time>=s.nextPulse){s.nextPulse+=podPulseSeconds;podPulse(r);}
  if(!s.podsClear&&r.waves.has(deckWave.id)&&deadCount(r,pods.map(p=>p.id))===pods.length){
    s.podsClear=true;
    if(mark(r,'ark-pods-clear')){clearBuff(r);say(r,4);rebuild(r);}
  }
  if(deadCount(r,flakMounts.map(m=>m.id))===flakMounts.length)mark(r,'ark-flak-clear');
  // The hatch opens once the pods are down and the deck squadrons are spent (B 'swarm + 목표').
  if(s.podsClear&&squadronsSpent(r,'ark-deck',deckWaves)&&mark(r,'ark-b-clear'))rebuild(r);
  if(r.zones.has('ark-b-clear')&&st>=1450&&a.y<hangarCeiling-1)mark(r,'ark-interior');
  if(r.waves.has(hangarWave.id)&&deadCount(r,hangarIds)===hangarIds.length)mark(r,'ark-c-clear');
  if(r.waves.has(shutterWave.id)&&deadCount(r,[shutter.id])===1&&mark(r,'ark-shutter-down')){
    rebuild(r);r.emit('arkShutterDown',{id:shutter.id,pos:{x:shutter.x,y:hangarFloor+8,z:shutter.z}});
  }
  // B2 starts when the pilot clears the shaft at bridge height, so the boss and its card are in view.
  if(r.zones.has('ark-shutter-down')&&st>=shutter.s+6&&a.y>=bridgeTop-2)mark(r,'ark-duel');
  const u=contact(r,llamaId);
  if(u&&alive(u)){
    if(s.duelAt==null&&(!u.intro||u.intro.ended))beginDuel(r,u);
    advancePhase(r,u);
    contain(u);
    // Auxiliary turrets stay shut (no lock, no damage) until phase 2 opens their covers.
    for(const m of auxMounts){
      const v=contact(r,m.id);
      if(v)v.untargetable=v.hp>0&&(v.emplacement?.coverOpen??0)<1;
    }
  }
  r.progress();
}
function applyDrive(r){
  if(r.combatComplete)return;
  const a=r.actor,s=r.ark;
  s.previous={x:a.x,y:a.y,z:a.z};
  // The sea is a safe floor: no damage, only the airborne EN rate (stage.weakGround), never a dead end.
}
function restoreDrive(r,dt){
  const a=r.actor,s=r.ark,p=s.previous;
  if(!p)return;
  const list=r.stage.arkFields;
  if(fieldBlocked(list,a)){
    const end={x:a.x,z:a.z};
    a.x=end.x;a.z=p.z;
    if(fieldBlocked(list,a)){a.x=p.x;a.z=end.z;if(fieldBlocked(list,a)){a.x=p.x;a.z=p.z;}}
  }
  if(r.waves.has(bridgeWave.id)&&s.duelAt!=null&&!r.combatComplete){
    a.x=clamp(a.x,-arena.x+a.radius,arena.x-a.radius);
    const at=station(a.z);
    if(at<arena.s0+a.radius)a.z=900-(arena.s0+a.radius);
    if(at>arena.s1-a.radius)a.z=900-(arena.s1-a.radius);
  }
  const moved=distance(a,p),max=cap*dt;
  if(moved>max+1e-8){const k=max/moved;a.x=p.x+(a.x-p.x)*k;a.y=p.y+(a.y-p.y)*k;a.z=p.z+(a.z-p.z)*k;}
}
function fieldEvent(r,type,e){
  const s=r.ark;
  if(!s)return;
  if(type==='spawn'){const u=contact(r,e.id);if(u){fitTurret(r,u);if(s.buff&&!s.podsClear)u.arkBuff=0;}}
  if(type==='enemyFire'&&e.id)buffShots(r,e.id);
  if(type==='destroy'){
    const u=contact(r,e.id);
    if(!u)return;
    if(station(u.z)<850&&!s.firstKill&&u.id!==r.actor.id&&!u.emplacement){
      s.firstKill=r.time;r.emit('arkFirstKill',{id:u.id,pos:center(u)});
      if(s.t01Done)say(r,2);
    }
    if(u.type==='pod'){(s.podTimes??={})[u.id]=r.time;r.emit('arkPodDown',{id:u.id,pos:center(u)});rebuild(r);}
    if(u.id===llamaId){
      s.downAt=r.time;
      r.emit('arkSinking',{id:u.id,pos:center(u)});
      mark(r,'ark-clear',center(u));
    }
  }
  if(type==='bossPhase'&&e.id===llamaId&&e.phase===2&&!s.phase2At){
    // Phase 2 hit-stop on the boss only (0.45 s, no invulnerability), then T-06.
    const u=contact(r,llamaId);
    if(u){u.recoil=Math.max(u.recoil??0,.45);u.arkAttack=null;r.emit('arkHitStop',{id:u.id,seconds:.45,pos:center(u)});}
    s.phase2At=r.time;s.nextUnique=Math.min(s.nextUnique??Infinity,r.time+1.2);say(r,6);
  }
}
const mission={
  scanner:true,liveLaunch:true,fieldRadio:false,pagedRadio:true,liveRadioDuration:true,radioGap:.62,immediateRadioClear:true,
  chainOf:{'s09-t07':'raven-s09-t06','s09-t09':'raven-s09-t08'},
  closingRadio:['s09-t08'],endingRadio:['s09-t09','s09-t10'],
  formation,pilot,update,guide,contact:guide,event:fieldEvent,
  beforeMove:r=>applyDrive(r),afterMove:restoreDrive,
  // Fixed batteries cease fire while Llama's free volley is announced (no stacked tells, v2 8.4 / plan 4.3).
  emplacementCeasefire:r=>Boolean(contact(r,llamaId)?.arkAttack?.kind==='volley'),
  clearPresentationReady:r=>(r.ark.radioDone??0)>=10,
  radioStarted(r,call){
    const s=r.ark;
    switch(call.key){
      case 's09-t01':s.t01At=r.time;break;
      case 's09-t06':say(r,7);break;
      case 's09-t08':say(r,9);break;
    }
  },
  radioFinished(r,call){
    if(!call.key.startsWith('s09-t'))return;
    const s=r.ark,n=Number(call.key.slice(-2));
    s.radioDone=Math.max(s.radioDone??0,n);
    if(n===1){s.t01Done=r.time;if(s.firstKill!=null)say(r,2);}
    if(n===9){
      const u=contact(r,llamaId),pos=u?center(u):{...bossStart,y:bridgeTop};
      s.podAt=r.combatComplete?r.flightTime??r.time:r.time;r.emit('arkEscapePod',{id:llamaId,pos});
      say(r,10);
    }
  },
  init(r,record){
    const id=record?.anchor.id;
    const later={'ark-escort-checkpoint':['ark-b-approach','ark-deck','ark-interior','ark-duel'],
      'ark-deck-checkpoint':['ark-interior','ark-duel'],'ark-interior-checkpoint':['ark-duel'],'ark-llama-supply':['ark-duel']};
    for(const zone of [...(later[id]??[]),'ark-clear'])r.zones.delete(zone);
    // Squadron progress is not saved: a resume past a gate keeps the gate open.
    if(id==='ark-deck-checkpoint')r.zones.add('ark-a-clear');
    if(['ark-interior-checkpoint','ark-llama-supply'].includes(id))r.zones.add('ark-b-clear');
    r.stage={...r.stage,blocks:[...r.stage.blocks]};
    r.ark={radioDone:0,podsClear:r.zones.has('ark-pods-clear'),buff:0};
    if(r.zones.has('ark-deck')){r.ark.deckAt=r.time;r.ark.nextPulse=r.time+podPulseSeconds;}
    r.arkReserves??=new Map();
    rebuild(r);
    if(!record)say(r,1);
    else r.ark.t01Done=r.time;
  },
  interaction:()=>null,
  quietWorldCue:e=>e.type==='zone',
  warning(r){
    const u=contact(r,llamaId),attack=u?.arkAttack;
    if(attack)return {volley:llamaVolley.name,vls:llamaSalvo.name,bazooka:llamaBazooka.name}[attack.kind];
    return '';
  },
  hudChecklist(r,rows){
    const pick=!r.zones.has('ark-a-clear')?'escort':!r.zones.has('ark-deck')?'deck':!r.zones.has('ark-pods-clear')?'pods':!r.zones.has('ark-c-clear')?'interior':
      !r.zones.has('ark-shutter-down')?'shutter':'llama';
    return rows.filter(row=>row.id===pick||row.id==='flak'&&r.zones.has('ark-deck')&&!r.zones.has('ark-interior'));
  },
  flags(r){
    const s=r.ark,window=s.deckAt==null?0:s.deckAt+podBonusWindow;
    const timed=pods.filter(p=>(s.podTimes?.[p.id]??Infinity)<=window+1e-8).length;
    return {pods:timed,flak:deadCount(r,flakMounts.map(m=>m.id))===flakMounts.length};
  },
  earnings:run=>chapterReport(9,run),
  bonusDetail:r=>['살포 포드 · 대공 포대 전멸',r.pods,r.flak],
  bossGlass:true,
};
function addScenery(root,stage){
  const data=root.userData,previous=data.updateFieldObjects,dispose=data.dispose;
  data.hideOperationSectors=true;
  let field,closed=false;
  const ready=import('./ark-field.mjs').then(({attachArk,prepareArchiveWorldEffects})=>{
    if(closed)return;
    field=attachArk(root,stage);
    data.prepareWorldEffects=prepareArchiveWorldEffects;
  });
  data.prepareEquipment=async (_compact,renderer)=>{await ready;await field?.prepare(renderer);};
  data.updateFieldObjects=run=>{previous?.(run);field?.update(run);};
  data.dispose=()=>{closed=true;field?.dispose();dispose();};
}
const turret=(m,role,type,yaw,activeWhen,extra={})=>({id:m.id,type,x:m.x,z:m.z,altitude:m.top??m.height,
  // optionalReward 0: their bounty (u.bounty) sits under the chapter ceiling like every craft, no separate bonus.
  emplacement:{yaw,activeWhen,arkRole:role,optionalReward:0,...extra}});
const deckBattery=r=>station(r.actor.z)>=600&&!r.zones.has('ark-interior');
const corridorBattery=r=>r.zones.has('ark-interior')&&!r.zones.has('ark-shutter-down');
const start=landing(escorts[0]);
export const stage9=placeEmplacements(installBossSupplies({
  bossSpeedCap:cap,
  ...base,id:'raven-tears-flagship',episode:9,checkpointVersion:1,seed:93417,title:'눈물의 해적선 요격',
  english:['TEARS OF THE','FLAGSHIP.'],area:'STORM OUTER SEA',place:'폭풍 외해 · 오픈 소버린 기함 LLAMA-ARK',
  summary:['해적 함선의 항로를 차단하라.','접근 후 함선의 동력부를 찾아 저지하라.'],
  briefing:'해적 함선의 항로를 차단하라. 접근 후 함선의 동력부를 찾아 저지하라.',
  optional:'살포 포드 기당 +8,000 CR · 대공 포대 전멸 +28,000 CR',
  steadyFlightCamera:true,sceneryHullLOD:true,start,launchAltitude:start.height,
  limits:{x:150,z:960,ceiling:160},pilotSpeedCap:cap,reward:460000,
  winLabel:'라마 격파',victory:'기함 동력 정지 · 라마 탈출',
  launchSky:'night',ravenLook:{zenith:0x060d12,horizon:0x0e1c23,key:0x9fb2c0,ground:0x070f14,direction:[-.36,.74,.57],fog:0x0b171d,fade:.0026},
  setting:{...base.setting,nightFog:0x0b171d,skyGain:.06,lightPools:[],light:{key:0x7a8e9c,shade:0x22303a,sunDisc:0x6d7f8c}},
  atmosphere:{...base.atmosphere,density:.16,cloudDensity:0,banks:[],cloudInk:0x0e1a22,xrEffectVolumes:2},
  addScenery,field:{road:{points:[],width:9},serviceRoads:[]},
  groundHeight:()=>0,cameraFloor:()=>0,weakGround:[[[-160,-980],[160,-980],[160,980],[-160,980]]],
  supportHeight(body){return stepSupport(body,fieldSupport(this.arkFields??[],body,0));},
  // COLLIDE-9: the destroyers and the mast are solids now (shots, sight and the camera read them in the index); live
  // pods are their own unit spheres for shots and sight, and the pod fields hold only their standable shells.
  groundEntry(a,b){return a.y>0&&b.y<=0?a.y/(a.y-b.y):Infinity;},
  blocks:[...flagship,...escortBlocks,...mastBlocks,hatch,shutterDoor],
  arkFields:pods.map(p=>podField(p,false)),
  overhangs,ramps:[],structures:[],relief:[],features:[],venues:[],disks:buoyDisks,
  fragile:{props:[]},gallery:[],holograms:[],scheduled:false,plan:null,patrols:[],encounters:[],musicEvents:[],
  crewCues:{},reinforcements:[],zones:[],services:[],
  emplacementRestZones:[{...checkpointsAt.deck,radius:18,verticalRange:12},{...checkpointsAt.supply,radius:22,verticalRange:30}],
  emplacementGroups:{'ark-flak':{order:['A','B'],interval:5},'ark-aux':{order:['A','B'],interval:4}},
  checkpoints:[
    {...checkpointsAt.escort,name:'호위 구축함',before:'escort'},
    {...checkpointsAt.deck,name:'본함 비행갑판',beforeWave:deckWave.id},
    {...checkpointsAt.interior,name:'내부 격납고',beforeWave:hangarWave.id},
  ],
  intro:{[llamaId]:{type:'B2',seconds:1.8,card:{name:'라마',frame:'라마 본함 커스텀'},music:'boss',seal:false}},
  bossCamera:{[llamaId]:{range:124,distance:8,height:4.1,shoulder:4.1,fov:51}},
  bounties:{heavy:6500,drone:1800,scraper:2200,pod:0,shutter:0,medium:1800},engagement:{requiredTargets:[]},
  checklist:[
    {id:'escort',label:'해적 요격 드론 · 파생 라마 중장형 격파',rule:{zone:'ark-a-clear'}},
    {id:'deck',label:'본함 갑판 도달',rule:{zone:'ark-deck'}},
    {id:'pods',label:'오픈 가중치 살포 포드 4기 파괴',rule:{zone:'ark-pods-clear'}},
    {id:'flak',label:'해적 함선 대공 포대 전멸',rule:{zone:'ark-flak-clear'}},
    {id:'interior',label:'파생 라마 중장형 · 스크래퍼 봇 격파',rule:{zone:'ark-c-clear'}},
    {id:'shutter',label:'주 추진기 셔터 폭파',rule:{zone:'ark-shutter-down'}},
    {id:'llama',label:'라마 격파',rule:{zone:'ark-clear'}},
  ],
  objectives:waves.map(w=>w.objective),
  enemies:{...arkEnemies,[squadronType]:squadronSpec(arkEnemies.drone)},
  squadrons:[
    {id:'ark-sea',size:8,interval:12,waves:seaWaves,
      active:r=>station(r.actor.z)>=12&&station(r.actor.z)<900&&r.ark?.t01At!=null&&r.time-r.ark.t01At>=seaHold&&!r.zones.has('ark-a-clear'),
      ahead:r=>point(station(r.actor.z)+70,r.actor.x*.5,r.actor.y)},
    {id:'ark-deck',size:6,interval:27,waves:deckWaves,
      active:r=>r.zones.has('ark-deck')&&!r.zones.has('ark-b-clear'),
      ahead:r=>point(clamp(station(r.actor.z)+60,880,1400),0,deckTop+10)},
  ],
  waves,mission,signal:r=>guide(r)?.name??'',
  win:{zone:'ark-clear'},radio:{...radio,clear:radio['s09-t08']},
},[
  {id:'ark-llama',point:checkpointsAt.supply,after:'ark-interior-checkpoint',bosses:[llamaId],
    available:r=>r.zones.has('ark-shutter-down')&&!r.zones.has('ark-clear')},
]),{},[
  {id:'ark-flak',when:{zone:'ark-b-approach'},units:flakMounts.map((m,i)=>turret(m,'flak','EM',m.side<0?Math.PI/2:-Math.PI/2,deckBattery,
    {group:{id:'ark-flak',team:i%2?'B':'A'}}))},
  {id:'ark-sentries',when:{zone:'ark-interior'},units:sentryMounts.map(m=>turret(m,'sentry','EG',Math.PI,corridorBattery))},
  {id:'ark-aux',when:{zone:'ark-duel'},units:auxMounts.map((m,i)=>turret({...m,top:bridgeTop+1.4},'aux','EM',0,
    r=>alive(contact(r,llamaId)),{cover:{openWhen:{phase:2,boss:llamaId},seconds:.8},group:{id:'ark-aux',team:i?'B':'A'}}))},
]);
export const arkMarks={fieldIds:[...fieldIds],hangarIds,supportName,inArena,radioEventBudget};
// COLLIDE-9: one drawn object = one collider (tools/solids_extract.mjs --stage 9; rules in tools/solids/families.mjs).
import solids09 from './solids/stage09.mjs';
import {attachSolids as attachSolids09} from './solids.mjs';
attachSolids09(stage9,solids09);
// MERGE-COLLIDE9: the corridor's pipe runs (both walls, |x| 10..11, under 1.5 m tall) stay solid for bodies and shots
// but are left out of the chase camera's spring arm (camera:false, gulf render/camera-boom.mjs armClear), so flying
// under them no longer folds the arm into the frame. The catwalk keeps blocking the camera (it folded nothing).
for(const s of stage9.solids)if(s.family==='ark-corridor'&&s.h-(s.bottom??0)<1.5&&Math.abs(s.x)>10&&Math.abs(s.x)<11)s.camera=false;
