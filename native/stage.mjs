import {optionalEmplacement,placeEmplacements} from './chapter-emplacements.mjs';
import {squadronSpec,squadronType} from '../engine/enemy-flight.mjs';
import {installBossSupplies} from './boss-supply.mjs';
import {firstStage as harbor,enemies} from '../content/stages.mjs';
import {addRavenScenery,ravenLook} from './map-look.mjs';
import {cutGround,deckRamp,serverRackRows,spillway} from './field-terrain.mjs';
import {salvageScenery} from './salvage.mjs';
import {report} from './profile.mjs';
import {radioLines,contracts} from './script.mjs';

export const radio=Object.fromEntries(radioLines.map(r=>[r.id,[r.speaker,r.text,r.face,r.lane==='hostile','raven-'+r.id,r.mood]]));
const [ravine,canal,wall,pad,boss]=harbor.waves;
const cloneSite=(wave,order)=>({...wave,site:{...wave.site,order},radio:null,
  approach:wave.approach&&{...wave.approach,order,via:wave.approach.via.map(({radio,...fix})=>fix)}});
function card(wave,name,x,z,height,when,units,line,encounter=null){
  const site={name,x,z,height,radius:24};
  return {...cloneSite(wave,'경비를 격파한 뒤 모델 카드를 스캔한다.'),when,units,
    targets:units.map(u=>u.id),radio:encounter,objective:name+' · 경비 제거 필요',
    card:site,scanLine:line,taskAnnounced:true,
    task:{...site,kind:'scan',vertical:18,seconds:.72,trigger:true,requiredGuards:true,done:name+' 판독 완료'}};
}
const spam=(prefix,points)=>points.map(([x,z],i)=>({id:prefix+'-'+(i+1),type:'spam',x,z}));
const start={x:0,z:1125};
const first=card(ravine,'모델 카드 #1',0,655,0,{start:true},
  spam('grave-guard',[[-22,683],[22,675],[-16,645],[23,635]]),'t03');
first.site={...first.site,name:'폐기 모델 협곡',z:first.card.z,radius:65,from:[start.x,start.z]};
first.approach=first.site;
const intake=card(canal,'모델 카드 #2',-54,389,49,{taskComplete:first.id},
  [...canal.units,{id:'quay-sentry',type:'spam',x:-24,z:300},{id:'courier-runner',type:'courier',x:-52,z:305,altitude:20}],'t04');
intake.approach.from=[first.card.x,first.card.z];
const walls=card(wall,'모델 카드 #3',8,124,2,{taskComplete:intake.id},
  [...wall.units,{id:'wall-east',type:'bulwark',x:48,z:86,altitude:0}],'t05','t11');
const service={...cloneSite(pad,'건선거에 착지해 한 번 보급하거나 게이트로 바로 진입한다.'),when:{taskComplete:walls.id}};
const finalSite={id:'scan-4',name:'모델 카드 #4',x:4,z:-259,height:0,radius:23,vertical:18,via:[]};
const finalCard={id:finalSite.id,site:finalSite,card:finalSite,approach:finalSite,when:{after:service.id},
  units:[],targets:[],objective:'모델 카드 #4에 접근',taskAnnounced:true,
  task:{...finalSite,kind:'scan',seconds:.8,trigger:true,signalVisible:r=>!r.zones.has('card-read-interrupted')&&!r.waves.has(arena.id),done:'판독 중단 · 식별 정보 잠김'}};
const arena={...cloneSite(boss,'골렘을 격파해 카드 판독을 계속한다.'),approach:null,when:{zone:'card-screen-cleared'},radio:'t12',
  units:boss.units.map(unit=>({...unit,z:-294}))};
const fleet={...enemies};
for(const [id,hp,stability] of [['spam',750,280],['drone',520,200],['courier',2800,850],['bulwark',4200,1100],['amenWarden',6800,1350],['shrimp',16500,2200]])fleet[id]={...enemies[id],hp,stability};
fleet.shrimp.staggerDuration=5;
fleet.shrimp.impactRecovery=350;
fleet.shrimp.stability=2450;
fleet.shrimp.guard={...fleet.shrimp.guard,frontCos:.41,upperSlope:.51};
const pattern=enemies.shrimp.boss;
fleet.shrimp.boss={...pattern,heal:null,rack:null,phases:[
  {...pattern.phases[0],rotation:['soy','charge']},
  {...pattern.phases[1],at:.5,rotation:['charge','soy']}
]};
const wreck={...harbor.zones[0],name:'폐선 송신기',x:-85,z:364,reward:0,radio:'t09',after:'intake'};
export const hiddenWing={id:'wreck-warden',site:wreck,deployment:{},units:[{id:'amen-2',type:'amenWarden',x:-108,z:342,altitude:0}]};
export const golemWing={id:'golem-wing',deployment:{},units:[[-23,-212,24],[30,-224,34],[39,-187,16]].map(([x,z,altitude],i)=>({id:'golem-drone-'+i,type:'drone',x,z,altitude}))};
const cards=[first,intake,walls];
const waves=[...cards,service,finalCard,arena];
const interrupted='판독 중단 · 식별 정보 잠김';
const sceneFlags=['card-read-interrupted','identity-revealed','graveyard-debrief'];
function finishCard(run){
  run.completedTasks.add('scan-4');
}
function sendSurvivorSignal(run){
  if(run.status==='lost'||!run.survivorSignalPending||run.comms.busy)return;
  run.survivorSignalPending=false;
  run.emit('survivorTransmission',{id:'survivor'});
  run.radio('t08');
}
const mission={
  earnings:report,bonusDetail:r=>['블랙박스 · 호위대장',r.salvage,r.ace],
  scanner:true,liveLaunch:true,closingRadio:['t06','t14'],
  chainOf:{t02:'raven-t01',t10:'raven-t09',t14:'raven-t06'},
  optionalRadio:['t08','t09','t10','ace-down'],
  radioSources:{t10:'amen-2','ace-down':'amen-2'},defeatCalls:['ace-down'],
  init(run,record){
    if(!record&&!run.opening){run.radio('t01');run.radio('t02');}
    else for(const key of sceneFlags)run.zones.delete(key);
    if(record&&run.zones.has('relic')&&!run.priorDefeats.has('amen-2')&&!run.units.some(u=>u.id==='amen-2'))run.spawnFlight(hiddenWing);
    run.scanReady=0;
  },
  event(run,type,data){
    if(type==='fieldDone'){
      const card=cards.find(w=>w.id===data.id);
      if(card)run.radio(card.scanLine);
      if(data.id===finalCard.id){
        run.completedTasks.delete(finalCard.id);
        run.zones.add('card-read-interrupted');
        run.sector={...run.sector,task:null};
        run.scanWaveId=null;
      }
    }
    if(type==='zone'&&data.id==='relic'&&!run.units.some(u=>u.id==='amen-2')){
      run.spawnFlight(hiddenWing);run.radio('t10');
    }
    if(type==='zone'&&data.id==='survivor'){
      run.survivorSignalPending=true;sendSurvivorSignal(run);
    }
    if(type==='bossPhase'&&data.id==='shrimp'&&data.phase===2&&!run.units.some(u=>u.waveId===golemWing.id))run.spawnFlight(golemWing);
    if(type==='destroy'&&data.id==='amen-2')run.radio('ace-down');
    if(type==='destroy'&&data.id==='shrimp')finishCard(run);
  },
  update(run){
    // A checkpoint can retain a boss defeat just before T-06 finishes.
    if(!run.combatComplete&&run.waves.has(arena.id)&&run.priorDefeats.has('shrimp'))finishCard(run);
  },
  radioFinished(run,call){
    if(call.takeId==='raven-t03'&&run.status!=='lost'){
      run.emit('graveyardAlert',{id:'intake'});
      run.radio('t07',true);
    }
    if(call.takeId==='raven-t06')run.zones.add('identity-revealed');
    if(call.takeId==='raven-t14')run.zones.add('graveyard-debrief');
    sendSurvivorSignal(run);
  },
  callsign:run=>run.zones.has('identity-revealed')?'RAVEN-00':'UNREGISTERED',
  cardMarker(run){
    const wave=run.sector;
    if(!wave?.card||run.completedTasks.has(wave.id))return null;
    const locked=wave.task?.requiredGuards&&!run.task||wave.id===finalCard.id&&run.zones.has('card-read-interrupted')&&!run.zones.has('card-screen-cleared');
    return locked?{...wave.card,name:'경비 제거 필요'}:wave.card;
  },
  scanLabel(run){
    if(run.waves.has(arena.id)&&!run.zones.has('identity-revealed'))
      return {text:run.combatComplete?'카드 판독 완료':interrupted,color:'#ffd48e'};
  },
  flags(run){return {
      box:run.zones.has('blackbox'),relic:run.zones.has('relic'),ace:run.claimedBounties.has('amen-2')||run.priorDefeats.has('amen-2')||run.units.some(u=>u.id==='amen-2'&&u.hp<=0)
  };},
  interaction(run){
    const t=run.task,a=run.actor;
    if(t?.trigger&&run.scanWaveId!==run.sector.id&&run.time>=run.scanReady&&Math.hypot(a.x-t.x,a.z-t.z)<=t.radius&&Math.abs(a.y-t.height)<=t.vertical)return 'scan';
  },
  input(run,i,input){
    if(run.releaseScanner){
      i.fire[0]=false;
      if(!input.fire[0])run.releaseScanner=false;
    }
    if(run.task?.trigger&&!run.releaseScanner){
      const task=run.task,a=run.actor;
      if((i.fire[0]||i.scan)&&run.time>=run.scanReady&&Math.hypot(a.x-task.x,a.z-task.z)<=task.radius&&Math.abs(a.y-task.height)<=task.vertical&&run.scanWaveId!==run.sector.id){
        run.scanWaveId=run.sector.id;run.scanReady=run.time+run.frame.stats.scanCycle;
        if(i.fire[0]){i.fire[0]=false;run.releaseScanner=true;}
      }
    }
  }
};
const retired=/^(quarantine-bay|launch-control|scan-bank|inspection|cooling-north|intake-lock|pump-bank|cooling-west)(?:$|\/)/;
const showStructure=b=>!retired.test(b.id)&&b.id!=='intake-drumyard'&&b.id!=='gate-terminal';
// Render placements share the authored collision coordinates. Size is width, height, depth.
const replaceable=/^(spillway-|relay-|freight-|lift-winch|compressor|east-ruin|signal-wall|west-drywall|east-drywall|boss-|gate-|pressure-floodgate|(?:cut|crest)-(?:[01]-|2-1$|3-0$))/;
const westPier='pressure-floodgate--1',pierSetback=7;
export const stage1BuildingPlacements=Object.fromEntries(harbor.structures.filter(b=>showStructure(b)&&replaceable.test(b.id))
  .map(({id,x,z,w,h,d,bottom=0})=>[id,{position:[x,bottom,z],yaw:0,size:[w,h-bottom,d]}]));
stage1BuildingPlacements[westPier].position[0]-=pierSetback;
const {position:[gateX,gateY,gateZ],size:[,,gateDepth]}=stage1BuildingPlacements['gate-west'];
const eastGate=stage1BuildingPlacements['gate-east'];
const gateSpan=eastGate.position[0]-gateX;
stage1BuildingPlacements['gate-01-lintel']={position:[gateX+gateSpan/2,gateY+eastGate.size[1]-1.95,gateZ],
  yaw:0,size:[gateSpan+3,7.41,gateDepth*.72+.8]};
for(const {id,direction,volumes} of harbor.harbor.installations.filter(showStructure)){
  for(const {part,x,z,w,h,d,bottom=0} of volumes){
    if(part!=='switchroom'&&part!=='pump')continue;
    stage1BuildingPlacements[id+'/'+part]={position:[x,bottom,z],yaw:direction<0?Math.PI:0,size:[w,h-bottom,d]};
  }
}
const terraces=[];
for(const side of [-1,1])for(let tier=0;tier<3;tier++){
  const x=side*(44+tier*5),z=229-tier*18+(side===1?7:0),h=4+tier*8,w=44-tier*6,d=13;
  const id='quarantine-terrace/'+side+'/'+tier;
  terraces.push({id,kind:'landmark',x,z,w,d,h,pigment:0x35404a});
  stage1BuildingPlacements[id]={position:[x,0,z],yaw:0,size:[w,h,d]};
}
const serverRacks=serverRackRows();
const rackBlocks=serverRacks.map(({x,z,w,d,h},i)=>({id:'server-rack/'+i,kind:'landmark',x,z,w,d,h}));
const streetRacks=new Set();
for(const [i,b] of serverRacks.entries()){
  if(b.z<535||Math.abs(b.x)>51||b.z>775&&b.i%3!==1||b.z<=775&&b.i%4===0)continue;
  streetRacks.add(b);
  stage1BuildingPlacements['server-rack/'+i]={position:[b.x,0,b.z],yaw:b.side*Math.PI/2,size:[b.w,b.h,b.d]};
}
const dimensions={ 'dock-warehouse':[39.89,35,30.73], 'dock-tower':[20,60,20], 'dock-barrier-slab':[24,8,4] };
function harborKit(){
  const buildings=stage1BuildingPlacements,rows=[];
  const frame=(id,left,right,y,lintelBottom,lintelHeight,d)=>{
    const x=(left.position[0]+right.position[0])*.5,z=left.position[2];
    const pillar=left.size[0],clear=right.position[0]-left.position[0]-pillar;
    const scale=[pillar/8,lintelHeight/7,d/12];
    rows.push({id,module:'dock-gate-frame',position:[x,y,z],scale,reach:420,
      opening:[clear*.5/scale[0]-15,(lintelBottom-y)/scale[1]-25],focus:(lintelBottom-y)*.53});
  };
  const lintel=buildings['gate-01-lintel'];
  frame('gate-01-lintel',buildings['gate-west'],buildings['gate-east'],0,lintel.position[1],lintel.size[1],lintel.size[2]);
  frame('pressure-floodgate',buildings['pressure-floodgate--1'],buildings['pressure-floodgate-1'],0,65,9,16);
  frame('freight-overpass',buildings['freight-overpass--1'],buildings['freight-overpass-1'],0,51,9,17);
  const variation=[1.14,.93,1.20,1.05,.85,1.11,.98];
  for(const [i,[id,{position,yaw:original,size:[w,h,d]}]] of Object.entries(buildings).entries()){
    if(/^(gate-|pressure-floodgate|freight-overpass)/.test(id))continue;
    const module=id.startsWith('quarantine-terrace/')||h<10?'dock-barrier-slab':
      h>37||id.startsWith('server-rack/')&&i%3===0?'dock-tower':'dock-warehouse';
    const [a,b,c]=dimensions[module];
    const [x]=position;
    const warehouse=module==='dock-warehouse',stagger=warehouse&&id.startsWith('server-rack/')&&position[2]>590;
    const yaw=stagger?(x<0?1.25+i%3*.13:-.94-i%4*.15):module==='dock-barrier-slab'?original:i%4===0?Math.PI+.09:
      (original||Math.sign(x)*-Math.PI/2)+(i%5-2)*.085;
    const cos=Math.abs(Math.cos(yaw)),sin=Math.abs(Math.sin(yaw));
    const [sx,sz]=cos>sin?[w/a,d/c]:[d/a,w/c];
    const fit=Math.min(w/(a*sx*cos+c*sz*sin),d/(a*sx*sin+c*sz*cos));
    const flip=i%3===1?-1:1,twist=variation[i%variation.length];
    const street=id.startsWith('server-rack/'),towardStreet=street&&cos<sin;
    const facade=towardStreet?1.20:1;
    const p=[x+(towardStreet?Math.sign(x)*w*.1:0)+(stagger&&x>0?3:0),position[1],
      position[2]+(stagger?(x<0?-3:8)+(i%4)*2:warehouse&&x>0?(i%3+1)*3.5:0)];
    const roof=stagger&&x>0?[0x766249,0x515f51,0x805b4c][i%3]:[0x42617d,0x4f6654,0x636775][i%3];
    const height=stagger?h/b*(x<0?1.08:.77)*twist:h/b*(warehouse?twist:1);
    rows.push({id,module,position:p,yaw,scale:[sx*fit*flip,height,sz*fit*facade],focus:h*.45,roof});
    // Alternate the backs of the street. These sit beyond the old cover line.
    if(id.startsWith('server-rack/')&&i%2===0){
      const side=Math.sign(x);
      const tower=i%4===0;
      rows.push({id:id+'/back',module:tower?'dock-tower':'dock-warehouse',position:[x+side*32,0,position[2]-8-i%5*2],
        yaw:side*-1.1+i%3*.27,scale:[flip*twist,twist*(tower?.92:1),twist],focus:tower?28:15,reach:245,roof});
    }
  }
  for(const [i,[x,z,s]] of [[-121,449,1],[-121,424,.98],[-121,400,1.02],[-121,376,1],
    [-121,352,1],[-121,328,1],[-121,304,1],[-25,449,.95],[-25,425,1.05],[-25,401,.95],
    [37,571,.94],[-37,581,1.08],[-28,-139,.93],[36,-144,1.13]].entries()){
    rows.push({id:'quay-edge/'+i,module:'dock-barrier-slab',position:[x,0,z],yaw:Math.PI/2,
      scale:[s,.39+s*.14,.78],focus:2,reach:155});
  }
  rows.push({id:'outer-gate/west',module:'dock-warehouse',position:[-57,0,-248],yaw:1.15,
    scale:[1.10,.85,.92],focus:15,reach:150,roof:0x42617d},
  {id:'outer-gate/east',module:'dock-tower',position:[59,0,-260],yaw:-.82,
    scale:[-1.05,.85,1.12],focus:23,reach:155});
  return rows;
}
const buildingKit=harborKit();
const slope=(x,z,h)=>[deckRamp(x,z+19,z,18,0,h,0x303844),deckRamp(x,z,z-19,18,h,0,0x303844)];
const raisedSluice=b=>{
  if(b.id==='pressure-floodgate')return {...b,x:b.x-pierSetback/2,w:b.w+pierSetback,bottom:65,h:74};
  if(b.id===westPier)return {...b,x:b.x-pierSetback,h:74};
  if(b.id==='pressure-floodgate-1')return {...b,h:74};
  return b;
};
const cardLanding={id:'sluice-card-landing',kind:'landmark',x:intake.card.x,z:intake.card.z,
  w:13,d:12,bottom:48.15,h:intake.card.height,pigment:0x435664};
const entryCover=[
  {id:'drydock-cover-west',kind:'landmark',x:-29,z:-131,w:6,d:2.5,bottom:0,h:1.35,pigment:0x48545d},
  {id:'drydock-cover-east',kind:'landmark',x:42,z:-164,w:8,d:3,bottom:0,h:1.8,pigment:0x435762},
];
// ONB-2 drill targets: three cargo pieces in Zone A, off the centre line and clear of the
// salvage dressing. They are scenery (no bounty, no objective) and stay in every sortie.
export const drillTargets=[
  {id:'drill-coolant',kind:'coolant',x:-14,z:935},
  {id:'drill-cassette',kind:'cassette',x:14,z:875},
  {id:'drill-switchbox',kind:'switchbox',x:-13,z:822},
];
export const ravineSalvage=[
  {x:22,z:1083,yaw:-.38},{x:-21,z:982,yaw:.53},{x:27,z:886,yaw:.22},
  {x:-25,z:775,yaw:-.57},{x:24,z:686,yaw:.11},
];
const drillCargo=Object.fromEntries(harbor.harbor.props.map(p=>[p.kind,p]));
const drillHarbor={...harbor.harbor,props:[...harbor.harbor.props,...drillTargets.map(t=>{
  const {id:_,x:__,z:___,...shape}=drillCargo[t.kind];return {...shape,...t,name:'표적 잔해',hp:2400};
})]};
export const stage=placeEmplacements(installBossSupplies({mission,...harbor,harbor:drillHarbor,...cutGround(spillway),
  tutorial:{targets:drillTargets.map(t=>t.id),cards:{first:first.id,second:intake.id}},
  blocks:[...harbor.blocks.filter(b=>!retired.test(b.id)).map(raisedSluice),...terraces,...rackBlocks,cardLanding,...entryCover],
  overhangs:[...harbor.overhangs.filter(b=>!retired.test(b.id)).map(raisedSluice),cardLanding],
  sceneryFilter:showStructure,serverRacks:serverRacks.filter(r=>!streetRacks.has(r)),
  buildingPlacements:stage1BuildingPlacements,buildingKit,
  ramps:[...slope(19,1047,2.3),...slope(-19,739,.78),...slope(30,474,2.6),...slope(26,163,1.8),
    ...slope(-47,-153,1.75),...slope(26,-128,1.05)],id:'raven-graveyard',title:contracts[0].title,english:['CALLSIGN','RAVEN.'],area:'GRAVEYARD',
  addScenery:addRavenScenery,ravenLook:ravenLook(1),launchSky:'dusk',
  start,openingArt:'./assets/art/raven-graveyard.webp',limits:{...harbor.limits,z:1175},
  bossCamera:{'amen-2':{range:105,distance:9,height:5.4,shoulder:5.8}},
  intro:{
    'amen-2':{type:'B1',seconds:.4,card:{name:'아멘 호위대장'},music:'combat',seal:false},
    shrimp:{type:'B3',seconds:3,card:{name:fleet.shrimp.name},music:'boss',seal:false},
  },
  sceneryProps:ravineSalvage,
  field:{...harbor.field,road:{...harbor.field.road,points:[[0,1155],[start.x,start.z],...harbor.field.road.points]}},
  atmosphere:{...harbor.atmosphere,vents:harbor.atmosphere.vents.filter(id=>!retired.test(id)),banks:[[-53,4,1010,102,5,35],[45,6,830,118,6,43],...harbor.atmosphere.banks.filter(b=>b[2]<230)]},
  place:'모델의 무덤 · 제1 항만 게이트',summary:['폐기된 모델 카드에서 새 신분을 찾아라.','항만 봉쇄선을 돌파하면 첫 의뢰가 열린다.'],
  briefing:contracts[0].brief+' 검역 방벽은 측면을 노려라. 건선거 정비 패드는 체크포인트를 겸한다.',
  winLabel:'모델 카드 세 장을 조사하고 제1 게이트의 골렘을 격파해 마지막 카드를 판독한다.',
  optional:'검역관 블랙박스 +20,000 CR · 폐선 유물과 호위대장 +45,000 CR',victory:'항만 게이트 돌파',reward:contracts[0].baseCR,
  salvageScenery:batchAt=>salvageScenery(batchAt,[...cards,finalCard].map(w=>({site:w.card})),wreck,ravineSalvage),waves,enemies:{...fleet,[squadronType]:squadronSpec(fleet.drone)},
  squadrons:[{id:'graveyard-gate',size:12,interval:16,screen:'card-screen-cleared',
    active:r=>r.zones.has('card-read-interrupted')&&!r.zones.has('card-screen-cleared'),
    elementGap:.42,ranges:[75,62,53],pursuit:{range:17,speed:14,releaseAfter:.35},ahead:()=>({x:4,z:-299})}],
  engagement:{...harbor.engagement,requiredTargets:[...cards.flatMap(w=>w.targets),'shrimp']},
  objectives:waves.map(w=>w.objective),checklist:[
    ...cards.map(w=>({id:w.id,label:w.card.name,targets:w.targets,task:w.id})),
    {id:'relay',label:'건선거 체크포인트',checkpoint:'drydock'},{id:'amen',label:'새우 예수 골렘',targets:['shrimp']},
    {id:'scan-4',label:finalSite.name,rule:{zone:'graveyard-debrief'}}],
  win:{all:[{taskComplete:'scan-4'},{defeated:'shrimp'}]},
  bounties:{spam:1000,drone:1200,courier:4500,bulwark:6000,amenWarden:0,shrimp:0},
  zones:[wreck,
    {id:'survivor',name:'검역반 생존 신호',x:-76,z:254,radius:29,maxAltitude:22,signalRange:225,after:'intake'},
    {id:'blackbox',beacon:true,name:'검역관 블랙박스',x:-67,z:309,radius:18,maxAltitude:18,signalRange:250,reward:20000,
      radio:null,after:'intake',requires:{defeated:'courier-runner'}}],
  patrols:[hiddenWing,golemWing],reinforcements:[],chase:null,
  services:harbor.services.map(p=>({...p,afterTask:walls.id})),legacyCheckpointLayouts:['fz5yil'],checkpointVersion:2,
  radio:{...radio,enrage:radio.t13,clear:radio.t14},crewCues:{},crewLines:{}},[
  {id:'wreck-signal',point:{x:-61,z:338,height:-20},bosses:['amen-2'],available:r=>r.completedTasks.has(intake.id)&&!r.zones.has('relic')&&!r.completedTasks.has(walls.id)},
  {id:'spillway-wall',point:{x:9,z:228,height:0},after:'wreck-signal-supply',bosses:walls.targets,
    chain:{bosses:walls.units.filter(u=>u.type==='bulwark').map(u=>u.id)},
    available:r=>r.completedTasks.has(intake.id)&&!r.waves.has(walls.id)},
  {id:'graveyard-golem',point:harbor.services[0],after:'drydock',replace:'spillway-service',bosses:['shrimp'],
    available:r=>r.completedTasks.has(walls.id)&&!r.waves.has(arena.id)},
]),{},[
  {id:'graveyard-emplacements',when:{taskComplete:first.id},units:[
    optionalEmplacement('graveyard-eg','EG',14,2,568,-2.95,r=>r.actor.z>518&&r.actor.z<665&&!r.completedTasks.has(intake.id)),
  ]},
]);


stage.openingArt = './assets/art/raven-stage01.webp';

// COLLIDE-2: colliders from the drawn scene, one per object (tools/solids_extract.mjs -> native/solids/).
import solids01 from './solids/stage01.mjs';
import {attachSolids as attachSolids01} from './solids.mjs';
attachSolids01(stage,solids01);
