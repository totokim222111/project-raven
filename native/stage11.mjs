// S11-A chapter 11 · 아펙스 중앙 코어 침투 (OP-11: APEX CENTRAL).
// A the white ceramic security lobby (four Frontier guards, six security turrets) -> B the 160 m optical-fibre shaft,
// climbed from +35 m to the dome floor (Omni drones, three security terminals, cargo lifts) -> C the Omni celestial
// chamber: Gpi (옴니 루나 · 닷츠 판넬), an AI-pilot ace (T4), who stops at AP 40% (or once her forced conclusion is
// survived), hands over the METR log and leaves. Decisions: brief S11-A (P-10, retreat line, T4, panels, shaft).
import {installBossSupplies} from './boss-supply.mjs';
import {placeEmplacements} from './chapter-emplacements.mjs';
import {stageList} from '../content/stages.mjs';
import {center,clamp,distance,horizontal,touchSolids} from '../engine/space.mjs';
import {chapterReport} from './profile.mjs';
import {radio} from './stage.mjs';
import {radioEventBudget} from './radio.mjs';
import {isPanel,livePanels,panelBroken,panelDamage,panelSpawns,panelState,stepPanels} from './dots-panels.mjs';
import {prepareLunaKit} from './luna-kit.mjs';
import {advancePhase,alive,apexEnemies,band,contact,fitTurret,gpiId,gpiPanels,gpiRules,guardRules,phaseChange,pilot,say,
  stopDuel,turretSpecs,vent} from './apex-combat.mjs';
import {balconies,blocks,cap,checkpointsAt,climbOrder,dome,domeRange,domeRoof,duel,gateShutter,gpiHover,gpiStart,hackSeconds,hatchLeaves,hatchSeconds,
  ledges,lifts,liftHeight,limits,lobby,point,shaft,shaftRange,start,station,terminals,turrets,ground} from './apex-layout.mjs';

const base=stageList.find(s=>s.setting?.style==='tidal');
const spawn=(type,id,s,x,height,extra={})=>{const p=point(s,x,height);return {id,type,x:p.x,y:height,z:p.z,altitude:height,home:{x:p.x,y:height,z:p.z},...extra};};
const flight=(id,name,s,height,when,units)=>({id,site:{...point(s,0,height),name},objective:name,when,units});
// Zone A: two pairs of Frontier guards (원안 '프론티어 근위기 4기'), the second pair on the ramp below the terrace.
const guards=[[206,-26,4],[206,26,4],[392,-30,16],[392,30,16]].map(([s,x,h],i)=>spawn('guard','apex-guard-'+(i+1),s,x,h,{groupIndex:i}));
// Zone B: twelve Omni drones in three bands up the shaft (원안 '옴니 근위 드론 요격').
const drones=[[80,0],[92,90],[104,180],[116,270],[160,45],[172,135],[184,225],[196,315],[238,20],[250,110],[262,200],[274,290]].map(([h,deg],i)=>{
  const a=deg*Math.PI/180,r=48;
  return {id:'apex-drone-'+(i+1),type:'drone',x:shaft.x+Math.sin(a)*r,y:h,z:shaft.z-Math.cos(a)*r,altitude:h,home:{x:shaft.x+Math.sin(a)*r,y:h,z:shaft.z-Math.cos(a)*r},groupIndex:i};
});
const gpiSpawn={id:gpiId,type:'gpi',x:gpiStart.x,y:gpiStart.height,z:gpiStart.z,altitude:gpiStart.height,home:{x:gpiStart.x,y:gpiStart.height,z:gpiStart.z}};
const aWave=flight('apex-a','순백 세라믹 보안 로비',0,0,{start:true},guards);
const bWave=flight('apex-b','중앙 광섬유 엘리베이터 아트리움',600,shaft.floor,{zone:'apex-shaft'},drones);
const bossWave=flight('apex-gpi','최상층 옴니 천구실',640,dome.floor,{zone:'apex-dome'},[gpiSpawn,...panelSpawns(gpiPanels,gpiSpawn)]);
const waves=[aWave,bWave,bossWave];
const guardIds=guards.map(u=>u.id),droneIds=drones.map(u=>u.id),turretIds=turrets.map(t=>t.id);
const panelIds=[...gpiPanels.ids,...gpiPanels.spares];

const mark=(r,id,pos=center(r.actor))=>{
  if(r.zones.has(id))return false;
  r.zones.add(id);r.emit('zone',{id,pos});return true;
};
const deadCount=(r,ids)=>ids.filter(id=>r.priorDefeats.has(id)||contact(r,id)?.hp===0).length;
const W=lobby.wall;
function openGate(r){
  const list=r.stage.blocks,i=list.findIndex(b=>b.id===gateShutter.id);
  if(i>=0){list.splice(i,1);touchSolids(r.stage);}
}
function closeHatch(r){
  const s=r.apex;
  if(s.hatchFrom!=null)return;
  s.hatchFrom=r.time;
  s.leaves=hatchLeaves.map(l=>({...l}));
  r.stage.blocks.push(...s.leaves);touchSolids(r.stage);
  r.emit('apexHatch',{pos:{x:dome.x,y:dome.floor,z:dome.z}});
}
function moveHatch(r){
  const s=r.apex;
  if(!s.leaves)return;
  const k=clamp((r.time-s.hatchFrom)/hatchSeconds,0,1),e=1-(1-k)**2;
  for(const l of s.leaves)l.x=dome.x+l.side*dome.hatch*(1.5-e);
}
function moveLifts(r){
  for(const l of r.apex.lifts){const h=liftHeight(l,r.time);l.h=h;l.bottom=h-2;}
}
const terminalNear=r=>terminals.filter(t=>!r.zones.has(t.id)&&distance(r.actor,{x:t.x,y:t.height,z:t.z})<=t.radius)
  .sort((p,q)=>distance(r.actor,{x:p.x,y:p.height,z:p.z})-distance(r.actor,{x:q.x,y:q.height,z:q.z}))[0];
const hacked=r=>terminals.filter(t=>r.zones.has(t.id)).length;
function beginDuel(r,u){
  const s=r.apex,t=r.time;
  if(s.duelAt!=null)return;
  s.duelAt=t;u.untargetable=false;u.bossPhase=1;
  s.nextUnique=t+3.2;s.nextConverge=Infinity;
  // The first encirclement waits for T-05 to end so T-06 lands on it (R-12): radioFinished sets the clock.
  s.nextEncircle=Infinity;
  r.emit('apexDuel',{id:u.id,pos:center(u)});
}
function guide(r){
  const a=r.actor,z=r.zones;
  if(!z.has('apex-a-clear')){
    const foe=r.units.filter(u=>(guardIds.includes(u.id)||turretIds.includes(u.id))&&alive(u)).sort((l,q)=>horizontal(l,a)-horizontal(q,a))[0];
    if(foe)return {...foe,height:foe.y+(foe.emplacement?2:0),name:foe.spec.name,radius:12,id:foe.id};
    return {...point(470,0,lobby.terrace),height:lobby.terrace,name:'중앙 아트리움 게이트',radius:24};
  }
  if(!z.has('apex-shaft'))return {...point(560,0,lobby.terrace+6),height:lobby.terrace+6,name:'중앙 광섬유 아트리움',radius:22};
  if(!z.has('apex-dome'))return {x:dome.x,z:dome.z,height:dome.floor+8,name:'최상층 옴니 천구실',radius:30};
  return null;
}
function update(r,dt){
  const s=r.apex,a=r.actor,z=r.zones,t=r.time;
  for(const u of r.units)fitTurret(r,u);
  moveLifts(r);moveHatch(r);
  // Zone A gate (원안 '근위기 4기와 보안 터릿 6기 돌파'): the shutter opens once every guard and turret is down.
  if(r.waves.has(aWave.id)&&deadCount(r,guardIds)===guardIds.length&&deadCount(r,turretIds)===turretIds.length&&mark(r,'apex-a-clear')){
    openGate(r);r.emit('apexGateOpen',{pos:{x:0,y:lobby.terrace,z:point(lobby.s1).z}});
  }
  if(z.has('apex-a-clear')&&!z.has('apex-shaft')&&shaftRange(a)<shaft.r-3&&station(a.z)>lobby.s1+W&&a.y>=shaft.floor-1&&mark(r,'apex-shaft'))say(r,2);
  if(terminals.every(q=>z.has(q.id)))mark(r,'apex-terminals');
  // Zone C: up through the hatch; the leaves close under the pilot once they are clear of it.
  if(z.has('apex-shaft')&&!z.has('apex-dome')&&a.y>=dome.floor+1&&domeRange(a)<dome.r-4&&mark(r,'apex-dome')){
    if(s.resumed)say(r,5);else say(r,3);
  }
  if(z.has('apex-dome')&&s.hatchFrom==null&&(a.y>dome.floor+3||Math.max(Math.abs(a.x-dome.x),Math.abs(a.z-dome.z))>dome.hatch+6))closeHatch(r);
  const u=contact(r,gpiId);
  if(u){
    if(s.duelAt==null&&!s.hoverAt)s.hoverAt={x:gpiHover.x,y:gpiHover.height,z:gpiHover.z};
    u.untargetable=s.duelAt==null||s.stopAt!=null||u.departing;
    const hostile=s.duelAt!=null&&s.stopAt==null;
    stepPanels(r,gpiPanels,u,dt,{hostile,bounds:p=>{
      const d=domeRange(p),max=duel.radius;
      if(d>max){p.x=dome.x+(p.x-dome.x)*max/d;p.z=dome.z+(p.z-dome.z)*max/d;}
      p.y=clamp(p.y,dome.floor+1.5,domeRoof(domeRange(p))-6);
    }});
    if(alive(u)&&hostile){
      const phase=advancePhase(r,u);
      if(phase)phaseChange(r,u,phase);
      const ps=panelState(r,gpiPanels);
      if(ps.ventUntil>t&&s.ventFor!==ps.ventUntil){s.ventFor=ps.ventUntil;vent(r,u);}
      // 원안 '압도적 2페이즈 공세를 끝까지 버텨내면': survive the forced conclusion's beams from phase 2 on.
      if(s.phase2At!=null&&ps.converges>=gpiRules.endure&&ps.mode==='dock'&&stopDuel(r,u,'endure'))mark(r,'apex-stop',center(u));
    }
  }
  r.progress();
}
function afterMove(r){
  const a=r.actor,s=r.apex;
  // Ride a rising lift (its top carries the feet).
  for(const l of s.lifts){
    if(Math.abs(a.x-l.x)<l.w/2&&Math.abs(a.z-l.z)<l.d/2&&a.y<l.h&&a.y>l.h-1.6){a.y=l.h;a.grounded=true;}
  }
  // The duel stays in the chamber (the hatch is shut; the shell and the slab hold the rest).
  if(s.duelAt!=null&&!r.combatComplete&&a.y<dome.floor-.2&&s.leaves&&r.time-s.hatchFrom>hatchSeconds)a.y=dome.floor;
}
function fieldEvent(r,type,e){
  const s=r.apex;
  if(!s)return;
  if(type==='spawn'){const u=contact(r,e.id);if(u)fitTurret(r,u);}
  if(type==='destroy'&&String(e.id).startsWith('apex-dots'))panelBroken(r,gpiPanels,e.id);
  if(type==='gpiDeparted')mark(r,'apex-clear',e.pos);
  if(type==='hit'&&e.id===gpiId){
    const u=contact(r,gpiId);
    if(u&&s.duelAt!=null&&s.stopAt==null&&u.hp<=gpiRules.retreat){
      if(stopDuel(r,u,'ap',e.overkill??0)){mark(r,'apex-stop',center(u));if(s.overwhelm)mark(r,'apex-overwhelm',center(u));}
    }
  }
}
function startLeave(r){
  const s=r.apex,u=contact(r,gpiId);
  if(s.leaveAt!=null||!u)return;
  s.leaveAt=r.time;u.departing=r.time+3.2;
  r.emit('gpiRetreat',{id:u.id,cause:s.stopCause,pos:center(u)});
  say(r,10);
}
const duelState=['radioDone','duelAt','nextUnique','nextConverge','nextEncircle','phase2At','phase3At','uniques','lastUnique',
  'uniqueTurn','panelsShown','overwhelm','ventFor','hoverAt','t01At','resumed','hatchFrom'];
const mission={
  scanner:true,liveLaunch:true,fieldRadio:false,pagedRadio:true,liveRadioDuration:true,radioGap:.62,immediateRadioClear:true,
  chainOf:{'s11-t04':'raven-s11-t03','s11-t05':'raven-s11-t04','s11-t09':'raven-s11-t08'},
  closingRadio:['s11-t10'],endingRadio:[],
  pilot,update,guide,contact:guide,event:fieldEvent,afterMove,
  damage(r,v,damage,ctx){
    const p=panelDamage(r,gpiPanels,v,damage);
    if(p!=null)return p;
    if(v.type==='guard'&&v.shieldUntil>r.time&&ctx.by==='player')return damage*guardRules.shieldDamage;
    if(v.id===gpiId&&(r.apex.duelAt==null||r.apex.stopAt!=null))return 0;
    return damage;
  },
  clearPresentationReady:r=>(r.apex.radioDone??0)>=10,
  radioStarted(r,call){
    const s=r.apex;
    switch(call.key){
      case 's11-t01':s.t01At=r.time;break;
      case 's11-t03':say(r,4);break;
      case 's11-t04':say(r,5);break;
      case 's11-t05':{const u=contact(r,gpiId);if(u)beginDuel(r,u);break;}
      case 's11-t08':say(r,9);break;
    }
  },
  radioFinished(r,call){
    if(!call.key.startsWith('s11-t'))return;
    const n=Number(call.key.slice(-2));
    r.apex.radioDone=Math.max(r.apex.radioDone??0,n);
    if(n===5&&r.apex.duelAt!=null&&!Number.isFinite(r.apex.nextEncircle))r.apex.nextEncircle=r.time+gpiRules.firstEncircle;
    if(n===9)startLeave(r);
  },
  // ACT2-FINAL (F-53): the duel state carried by the phase-2 and phase-3 anchors (boss-supply `steps`).
  checkpointState:r=>({apex:Object.fromEntries(duelState.filter(k=>r.apex[k]!=null).map(k=>[k,r.apex[k]])),
    panels:r.panelSystems??null}),
  resumeState(r,state){
    Object.assign(r.apex,state.apex);
    if(state.panels)r.panelSystems=state.panels;
    // The hatch was shut under the pilot: shut it again, already closed.
    if(state.apex.hatchFrom!=null){r.apex.hatchFrom=null;closeHatch(r);r.apex.hatchFrom=r.time-hatchSeconds;moveHatch(r);touchSolids(r.stage);}
    for(const key of r.comms.scheduled){const m=/s11-t(\d\d)$/.exec(key);if(m)r.apex.radioDone=Math.max(r.apex.radioDone??0,Number(m[1]));}
  },
  init(r,record){
    const id=record?.anchor.id;
    const later={'apex-shaft-checkpoint':['apex-shaft','apex-dome','apex-stop','apex-overwhelm','apex-clear'],
      'apex-gpi-supply':['apex-dome','apex-stop','apex-overwhelm','apex-clear']};
    for(const zone of later[id]??[])r.zones.delete(zone);
    // A resume rebuilds the duel whole: Gpi and every panel come back with her.
    if(record)for(const pid of [gpiId,...panelIds])r.priorDefeats.delete(pid);
    // The lobby is behind a resume past the gate; its batteries and guards stay down.
    if(['apex-shaft-checkpoint','apex-gpi-supply'].includes(id))r.zones.add('apex-a-clear');
    r.stage={...r.stage,blocks:[...r.stage.blocks]};
    r.apex={radioDone:0,resumed:id==='apex-gpi-supply'};
    r.apex.lifts=lifts.map(l=>({...l,bottom:l.low-2,h:l.low}));
    r.stage.blocks.push(...r.apex.lifts);
    if(r.zones.has('apex-a-clear'))openGate(r);
    touchSolids(r.stage);
    if(!record)say(r,1);
    else r.apex.radioDone=id==='apex-gpi-supply'?2:1;
  },
  interaction:r=>!r.combatComplete&&terminalNear(r)?'scan':null,
  input(r,i,input,dt){
    const q=terminalNear(r),s=r.apex;
    if(!q){s.hacking=null;return;}
    // 원안에 해킹 방식이 없어 기존 스캔(왼손 X 길게 / 평면 키)을 누르고 있는 동안 진행도가 찬다.
    i.scan=false;r.interactPressed=false;
    if(s.hacking?.id!==q.id)s.hacking={id:q.id,progress:0};
    s.hacking.progress=input.interactHeld?s.hacking.progress+dt:Math.max(0,s.hacking.progress-dt*.5);
    if(s.hacking.progress>=hackSeconds&&mark(r,q.id,{x:q.x,y:q.height,z:q.z})){
      r.emit('apexHack',{id:q.id,remaining:terminals.length-hacked(r),pos:{x:q.x,y:q.height,z:q.z}});
      s.hacking=null;
    }
  },
  quietWorldCue:e=>e.type==='zone',
  warning(r){
    const u=contact(r,gpiId),attack=u?.apexAttack,ps=r.apex&&u?panelState(r,gpiPanels):null;
    if(ps&&(ps.mode==='aim'||ps.mode==='out'))return gpiPanels.names.encircle;
    if(ps&&(ps.mode==='line'||ps.mode==='charge'))return gpiPanels.names.converge;
    if(attack)return gpiRules[attack.kind].name;
    return '';
  },
  scanLabel(r){
    if(r.combatComplete)return null;
    const q=terminalNear(r);
    if(q){const p=r.apex.hacking?.id===q.id?r.apex.hacking.progress:0;return {text:q.name+' 해킹 · 스캔 길게',color:'#7fe3d4',meter:p/hackSeconds};}
    return null;
  },
  hudChecklist(r,rows){
    const z=r.zones;
    const pick=!z.has('apex-a-clear')?'lobby':!z.has('apex-dome')?'shaft':!z.has('apex-stop')?'gpi':null;
    return rows.filter(row=>row.id===pick||row.id==='terminals'&&z.has('apex-shaft')&&!z.has('apex-dome')||row.id==='overwhelm'&&pick==='gpi'&&r.apex?.duelAt!=null);
  },
  flags:r=>({terminals:hacked(r),overwhelm:Boolean(r.apex?.overwhelm)}),
  earnings:run=>chapterReport(11,run),
  bonusDetail:r=>['보안 터미널 해킹 · 지피 AP 30% 미만 압도',r.terminals,r.overwhelm],
  bossGlass:true,
};
function addScenery(root,stage){
  const data=root.userData,previous=data.updateFieldObjects,dispose=data.dispose;
  data.hideOperationSectors=true;
  let field,closed=false;
  const ready=import('./apex-field.mjs').then(({attachApex})=>{
    if(closed)return;
    field=attachApex(root,stage);
  });
  data.prepareEquipment=async (_compact,renderer)=>{await prepareLunaKit();await ready;await field?.prepare(renderer);};
  data.updateFieldObjects=run=>{previous?.(run);field?.update(run);};
  data.dispose=()=>{closed=true;field?.dispose();dispose();};
}
const turret=(m,activeWhen)=>({id:m.id,type:m.kind,x:m.x,z:m.z,altitude:m.top,
  emplacement:{yaw:m.yaw,activeWhen,apexRole:m.kind,optionalReward:0}});
export const stage11=placeEmplacements(installBossSupplies({
  bossSpeedCap:cap,
  ...base,id:'raven-apex-central',episode:11,checkpointVersion:1,seed:11423,title:'아펙스 중앙 코어 침투',
  english:['APEX','CENTRAL.'],area:'APEX CENTRAL DATA CORE',place:'아펙스 프론티어 본사 · 중앙 데이터센터',
  summary:['아펙스 중앙 코어에 잠입해 내부 로그를 회수하라.','기동 방어대의 요격에 대비하라.'],
  briefing:'아펙스 중앙 코어에 잠입해 내부 로그를 회수하라. 기동 방어대의 요격에 대비하라.',
  optional:'보안 터미널 3기 해킹 +36,000 CR · 지피 AP 30% 미만 압도 +45,000 CR',
  steadyFlightCamera:true,sceneryHullLOD:true,start,launchAltitude:0,
  // Gpi and her panels wear a moon-cyan rim (red stays for danger warnings).
  rimColors:{'rival-gpi-luna':0x7fd6ff,'rival-gpi-dots':0x9be7ff},
  limits,pilotSpeedCap:cap,reward:560000,
  winLabel:'지피 퇴각',victory:'METR 좌표 로그 확보 · 지피 퇴각',
  launchSky:'day',ravenLook:{zenith:0xe8eef5,horizon:0xd6e2ee,key:0xf4f8fc,ground:0xc8d4e0,direction:[-.3,.86,.42],fog:0xdde6ef,fade:.0011},
  setting:{...base.setting,nightFog:0xdde6ef,skyGain:.9,lightPools:[],light:{key:0xf2f7fc,shade:0x9fb0c2,sunDisc:0xffffff}},
  atmosphere:{...base.atmosphere,density:.05,cloudDensity:0,banks:[],cloudInk:0xc8d4e0,xrEffectVolumes:2},
  addScenery,field:{road:{points:[],width:9},serviceRoads:[]},
  groundHeight:ground,cameraFloor:ground,supportHeight:body=>ground(body.x,body.z),
  groundEntry(a,b){
    const u=a.y-ground(a.x,a.z),v=b.y-ground(b.x,b.z);
    return u>0&&v<=0?u/(u-v):Infinity;
  },
  // Suspended slabs (the lobby ceiling, galleries, ledges, the dome floor) roof a body from below: overhangs left null.
  blocks,overhangs:null,ramps:[],structures:[],relief:[],features:[],venues:[],disks:[],
  fragile:{props:[]},gallery:[],holograms:[],scheduled:false,plan:null,patrols:[],encounters:[],musicEvents:[],
  crewCues:{},reinforcements:[],zones:[],services:[],
  renderReserves:[{id:'apex-dots-reserve',units:gpiPanels.spares.slice(0,8).map(id=>({id,type:'dots',x:0,z:0,altitude:0}))}],
  emplacementRestZones:[{...checkpointsAt.supply,radius:22,verticalRange:20}],
  checkpoints:[{...checkpointsAt.shaft,name:'중앙 광섬유 아트리움',beforeWave:bWave.id}],
  intro:{[gpiId]:{type:'B2',seconds:1.8,card:{name:'지피',frame:'옴니 루나'},music:'boss',seal:false}},
  bossCamera:{[gpiId]:{range:124,distance:8,height:4.1,shoulder:4.1,fov:51}},
  bounties:{guard:7500,drone:2800,gpi:0,dots:0},engagement:{requiredTargets:[]},
  checklist:[
    {id:'lobby',label:'프론티어 근위기 · 보안 터릿 돌파',rule:{zone:'apex-a-clear'}},
    {id:'shaft',label:'광섬유 아트리움 상승 · 옴니 천구실',rule:{zone:'apex-dome'}},
    {id:'terminals',label:'중앙 보안 터미널 3기 해킹 · 선택',rule:{zone:'apex-terminals'}},
    {id:'gpi',label:'지피 결투',rule:{zone:'apex-stop'}},
    {id:'overwhelm',label:'지피 AP 30% 미만 압도 · 선택',rule:{zone:'apex-overwhelm'}},
  ],
  objectives:waves.map(w=>w.objective),
  enemies:{...apexEnemies},
  waves,mission,signal:r=>guide(r)?.name??'',
  win:{zone:'apex-clear'},radio:{...radio,clear:radio['s11-t10']},
  // Layout numbers for pilots and capture tools that run without module imports (in-page sources).
  apexLayout:{dome,shaft,lobby,ledges,balconies,terminals,climbOrder},
},[
  {id:'apex-gpi',point:checkpointsAt.supply,after:'apex-shaft-checkpoint',bosses:[gpiId],
    available:r=>r.zones.has('apex-shaft')&&!r.zones.has('apex-dome'),
    // ACT2-FINAL (F-53): the duel runs about four minutes (원안 7분), so her phases 2 and 3 leave checkpoints too. They
    // resume on the chamber floor 60 m short of the centre (the shaft hatch below is shut once the duel is on).
    steps:{phases:[2,3],resume:{...point(540,0,dome.floor),height:dome.floor,yaw:0}}},
]),{},[
  {id:'apex-turrets',when:{start:true},units:turrets.map(m=>turret(m,r=>!r.zones.has('apex-shaft')))},
]);
export const apexMarks={guardIds,droneIds,turretIds,panelIds,turretSpecs,radioEventBudget,ledges};

// COLLIDE-2: colliders from the drawn scene, one per object (tools/solids_extract.mjs -> native/solids/).
import solids11 from './solids/stage11.mjs';
import {attachSolids as attachSolids11} from './solids.mjs';
attachSolids11(stage11,solids11);
