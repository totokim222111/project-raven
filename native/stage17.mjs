// S17 chapter 17 · 고립된 연구소 구출 작전 (OP-17: RESCUE SONNET) · 3막. A wave defence round Sonnet's glass sanctuary on a
// coastal cliff (원안 2.1: 웨이브 3 instead of zones).
// The drop (T-01 Sonnet, T-02 Silverhand) -> Wave 1 over the north cliff (18 purge drones, 3 forced-shutdown bombers) -> a
// short maintenance gap -> Wave 2 from the east and west flanks (24 drones, 4 killswitch elites; T-03 Sonnet joins and
// covers the pilot's back) -> the supply gap (F-53 boss supply) -> Wave 3: METR PURGE-07 comes straight down (T-04, the B2
// card, 'boss-ace-a') with 10 escorts; its deletion beam charges at the dome; the pilot stands on the line (T-05), the
// beam breaks and the enforcer overheats (T-06) -> its fall (T-07) -> Claude's reply (T-08) -> the C-02 alert (T-09).
// Decisions: brief S17 (the dome's durability and its failure, Sonnet's withdrawal and the lost bonus, the body block and
// the EMP data slot, the 5 / 4 s cycle, wave starts as checkpoints, 'boss-ace-a', lengths 40~50 % of 원안).
import {installBossSupplies} from './boss-supply.mjs';
import {placeEmplacements} from './chapter-emplacements.mjs';
import {stageList} from '../content/stages.mjs';
import {squadronSpec,squadronType} from '../engine/enemy-flight.mjs';
import {center,clamp,horizontal} from '../engine/space.mjs';
import {chapterReport} from './profile.mjs';
import {radio} from './stage.mjs';
import {flyWingmen,joinWingmen,wingDamage,wingState} from './wingmen.mjs';
import {advanceDome,advancePurge,advanceSummons,alive,bomberPilot,contact,domeRules,dronePilot,elitePilot,purgeBusy,purgeDamage,purgeId,
  purgePilot,purgePhase,rescueBounties,rescueEnemies,say,sonnetId,sonnetPick,sonnetRules,sonnetShare,wingmen} from './rescue-combat.mjs';
import {approaches,blocks,cap,checkpointsAt,dome,groundEntry,groundHeight,limits,overhangs,sonnetPost,start,stations} from './rescue-layout.mjs';
import {purgeRules} from './purge-kit.mjs';

const base=stageList.find(s=>s.setting?.style==='tidal');
const R=purgeRules;
// Lengths (P-06, brief S17 8): Wave 1 + Wave 2 = 40~50 % of 원안 5:30 (132~165 s); the gaps are short.
export const waveRules={w1Groups:[0,15,30],w2Groups:[0,12,24,36],gap:12,supplyGap:24,supplyLead:1.5,t04Fallback:16,firstCharge:1.5};
const at=(x,z,y,id,type,extra={})=>({id,type,x,z,y,altitude:y,home:{x,y:Math.max(30,y-50),z},dropped:true,...extra});
const flight=(id,name,site,when,units)=>({id,site:{x:site.x,z:site.z,name},objective:name,when,units});
// Wave 1 · 북측 절벽 상공: three groups of six drones and a bomber each, out of the storm clouds over the north cliff.
function w1Group(k){
  const units=Array.from({length:6},(_,i)=>{const n=6*k+i+1,x=-170+i*68+(k%2?20:0),z=approaches.north.z+(i%2)*40;
    return at(x,z,118+(i%3)*14,'rescue-w1-d'+n,'drone',{groupIndex:i,rescueRole:i%2?'pilot':'dome'});});
  units.push(at(k===1?150:k===2?-150:0,approaches.north.z-60,92,'rescue-w1-b'+(k+1),'bomber',{groupIndex:6}));
  return units;
}
// Wave 2 · 동·서 양면 포위: four groups of six drones from alternating flanks, four elites.
function w2Group(k){
  const side=k%2?-1:1,from=side>0?approaches.east:approaches.west,units=[];
  for(let i=0;i<6;i++){const n=6*k+i+1;units.push(at(from.x+side*(i%2)*30,from.z-110+i*44,96+(i%3)*12,'rescue-w2-d'+n,'drone',{groupIndex:i,rescueRole:i%2?'dome':'pilot'}));}
  if(k===0)for(let i=0;i<2;i++)units.push(at(approaches.west.x,approaches.west.z-30+i*60,70,'rescue-w2-e'+(i+1),'elite',{groupIndex:6+i}));
  if(k===2)for(let i=0;i<2;i++)units.push(at(approaches.east.x,approaches.east.z-30+i*60,70,'rescue-w2-e'+(i+3),'elite',{groupIndex:6+i}));
  return units;
}
const allyUnits=wingmen.map(d=>({id:d.id,type:d.type,x:d.post.x,z:d.post.z,y:d.post.height,altitude:d.post.height,faction:'ally',
  home:{x:d.post.x,y:d.post.height,z:d.post.z},wingman:d.id}));
const st0=stations[0];
// 원안 '상공 직하 강습': it comes straight down over the dome (the pilot holds the dome front), then glides to its first station.
const purgeSpawn={id:purgeId,type:'purge',x:dome.x,z:dome.z+20,y:R.descent.from,altitude:R.descent.from,home:{x:dome.x,y:R.descent.from,z:dome.z+20}};
const escorts=Array.from({length:10},(_,i)=>{const a=i/10*Math.PI*2;return at(dome.x+Math.sin(a)*70,dome.z+Math.cos(a)*70,150+(i%3)*12,'rescue-w3-d'+(i+1),'drone',{groupIndex:i,rescueRole:i%2?'dome':'pilot'});});
const allyWave=flight('rescue-allies','연구소 돔 전면',sonnetPost,{start:true},allyUnits);
const w1Wave=flight('rescue-w1','Wave 1 · 북측 절벽 상공',approaches.north,{start:true},w1Group(0));
const w2Wave=flight('rescue-w2','Wave 2 · 동·서 양면 포위',{x:0,z:0},{zone:'rescue-w2-open'},w2Group(0));
const w3Wave=flight('rescue-w3','Wave 3 · 상공 직하 강습',{x:dome.x,z:dome.z},{zone:'rescue-w3-open'},[purgeSpawn,...escorts]);
const waves=[allyWave,w1Wave,w2Wave,w3Wave];
const w1Ids=[0,1,2].flatMap(k=>w1Group(k).map(u=>u.id)),w2Ids=[0,1,2,3].flatMap(k=>w2Group(k).map(u=>u.id)),w3Ids=escorts.map(u=>u.id);
const callIds=Array.from({length:40},(_,i)=>'rescue-call-'+(i+1));
const bosses=[purgeId];

const mark=(r,id,pos=center(r.actor))=>{
  if(r.zones.has(id))return false;
  r.zones.add(id);r.emit('zone',{id,pos});return true;
};
const down=(r,id)=>r.priorDefeats.has(id)||contact(r,id)?.hp===0;
const allDown=(r,ids)=>ids.every(id=>down(r,id));
const heard=(r,n)=>r.rescue?.heard?.has(n);
const asked=(r,n)=>r.rescue.asked.has(n);
const ask=(r,n)=>{if(asked(r,n))return;r.rescue.asked.add(n);r.emit('rescueLine',{n});say(r,n);};
function spawnGroup(r,key,units){
  const s=r.rescue;
  if(s.spawned.has(key))return;
  s.spawned.add(key);
  const live=units.filter(u=>!r.priorDefeats.has(u.id)&&!r.units.some(v=>v.id===u.id));
  if(live.length)r.spawnFlight({id:'rescue-'+key,units:live});
}
function summon(r,n){
  const s=r.rescue,u=contact(r,purgeId);
  if(!u)return;
  const units=[];
  for(let i=0;i<n;i++){
    const id=callIds[s.calls=(s.calls??0)];if(!id)break;s.calls++;
    const a=u.yaw+(i-(n-1)/2)*.8;
    units.push({id,type:'drone',x:u.x+Math.sin(a)*26,z:u.z-Math.cos(a)*26,y:u.y,altitude:u.y,home:{x:u.x,y:u.y-20,z:u.z},dropped:true,groupIndex:i,rescueRole:i%2?'dome':'pilot'});
  }
  if(!units.length)return;
  r.spawnFlight({id:'rescue-calls',units});
  r.emit('purgeSummon',{id:u.id,count:units.length,pos:center(u)});
}
function guide(r){
  const a=r.actor,s=r.rescue,z=r.zones;
  if(!s||r.combatComplete)return null;
  // The supply gap: the pad in front of the entrance hall.
  if(z.has('rescue-w2-clear')&&!z.has('rescue-w3-open')&&!s.supplied){
    const p=checkpointsAt.supply;return {...p,height:p.height,name:'보급 지점',radius:14};
  }
  const foe=r.units.filter(u=>alive(u)&&u.faction!=='ally'&&!u.untargetable&&u.id!==purgeId&&(u.type==='bomber'||u.type==='elite'))
    .sort((l,q)=>horizontal(l,a)-horizontal(q,a))[0];
  if(foe)return {...foe,height:foe.y,name:foe.spec.name,radius:12,id:foe.id};
  return null;
}
function openW3(r){
  const s=r.rescue,t=r.time;
  if(!r.zones.has('rescue-w2-clear')||r.zones.has('rescue-w3-open'))return;
  if(s.supplied&&s.suppliedAt==null)s.suppliedAt=t;
  if(s.suppliedAt!=null&&t>=s.suppliedAt+waveRules.supplyLead||t>=s.w2ClearAt+waveRules.supplyGap)mark(r,'rescue-w3-open');
}
function update(r,dt){
  const s=r.rescue,t=r.time,z=r.zones;
  flyWingmen(r,wingmen,dt,{pick:sonnetPick});
  advanceDome(r);
  if(r.claimedServices?.has?.('rescue-purge-service'))s.supplied=true;
  // Wave 1: three groups 15 s apart; the wave is clear when its 21 craft are down.
  if(s.w1At==null&&r.waves.has(w1Wave.id))s.w1At=t;
  if(s.w1At!=null&&!z.has('rescue-w1-clear'))waveRules.w1Groups.forEach((d,k)=>{if(k&&t>=s.w1At+d)spawnGroup(r,'w1-g'+k,w1Group(k));});
  if(s.w1At!=null&&s.spawned.has('w1-g2')&&allDown(r,w1Ids)&&mark(r,'rescue-w1-clear')){s.gapUntil=t+waveRules.gap;r.emit('rescueWaveClear',{n:1,pos:center(r.actor)});}
  if(z.has('rescue-w1-clear')&&s.gapUntil!=null&&t>=s.gapUntil)mark(r,'rescue-w2-open');
  // Wave 2: T-03, Sonnet leaves the dome front and covers the pilot's back.
  if(s.w2At==null&&r.waves.has(w2Wave.id)){s.w2At=t;s.guarding=false;s.cover=true;ask(r,3);r.emit('rescueWave',{n:2,pos:center(r.actor)});}
  if(s.w2At!=null&&!z.has('rescue-w2-clear'))waveRules.w2Groups.forEach((d,k)=>{if(k&&t>=s.w2At+d)spawnGroup(r,'w2-g'+k,w2Group(k));});
  if(s.w2At!=null&&s.spawned.has('w2-g3')&&allDown(r,w2Ids)&&mark(r,'rescue-w2-clear')){s.w2ClearAt=t;r.emit('rescueWaveClear',{n:2,pos:center(r.actor)});}
  openW3(r);
  // Wave 3: PURGE-07 comes down with its escorts (T-04); the duel opens once it hovers and its card is done.
  const u=contact(r,purgeId);
  if(s.w3At==null&&r.waves.has(w3Wave.id)){s.w3At=t;mark(r,'rescue-w3');r.emit('rescueWave',{n:3,pos:center(r.actor)});if(!s.resumedFight)ask(r,4);}
  if(u&&alive(u)&&s.w3At!=null){
    // S17-POLISH: the card waits for the arrival (it showed a speck 300 m up); the duel still opens on the arrival.
    if(u.intro?.held&&u.purge&&u.purge.state!=='descend')r.releaseIntro(u);
    if(s.duelAt==null&&u.purge?.state==='idle'&&(!u.intro||u.intro.ended||u.intro.held))s.duelAt=t;
    if(s.duelAt!=null){
      // The first charge waits for T-04 (its line ends '고출력 소거 빔 충전 개시'); a held radio never blocks it long.
      s.allowCharge||=heard(r,4)||t>=s.w3At+waveRules.t04Fallback||s.resumedFight;
      advancePurge(r,u,dt);
      advanceSummons(r,u,n=>summon(r,n));
    }
    u.untargetable=u.purge?.state==='descend'&&u.y>R.hover.high+60;
  }
  // T-05 on the first step into the line (or the first block), T-06 on the first overheat.
  if((s.stepped!=null||s.blocks>0)&&!asked(r,5))ask(r,5);
  if(s.overheats>0&&!asked(r,6)){if(!asked(r,5))ask(r,5);ask(r,6);}
  // The dome's durability: 0 fails the chapter (it restarts at this wave's checkpoint).
  if(s.dome<=0&&!z.has('rescue-purge-down'))mark(r,'rescue-failed');
  r.progress();
}
function judge(r){
  const s=r.rescue;
  s.domeAtEnd=s.dome;s.sonnetAtEnd=sonnetShare(r);
  if(s.dome>=domeRules.keep)mark(r,'rescue-dome-held');
  if(sonnetShare(r)>=sonnetRules.keep)mark(r,'rescue-sonnet-held');
}
const pulseKinds={purgeCharge:'charge',purgeFire:'fire',purgeBlocked:'block',purgeDomeBurn:'burn',purgeOverheat:'overheat',purgePulse:'pulse',
  purgePulseTell:'pulseTell',purgeArrive:'arrive',purgeSummon:'summon',rescueDomeHit:'domeHit',rescueBomb:'bomb',rescueBombDrop:'drop',
  wingRepair:'repair',rescueWave:'wave',rescueWaveClear:'clear'};
function fieldEvent(r,type,e){
  const s=r.rescue;
  if(!s)return;
  if(pulseKinds[type]&&e.pos){
    s.effects=(s.effects??[]).filter(f=>r.time-f.at<3);
    s.effects.push({type:pulseKinds[type],pos:e.pos,from:e.from,end:e.end,target:e.target,at:r.time,id:e.id,cause:e.cause,amount:e.amount});
  }
  if(type==='purgeOverheat')s.overheats=(s.overheats??0)+1;
  // A wave-start checkpoint carries the dome as it stood (brief S17: a restart begins that wave again).
  if(type==='checkpoint'&&r.checkpointAnchor)r.checkpointAnchor.rescue={dome:s.dome};
  if(type==='destroy'&&e.id===purgeId){
    s.downAt=r.time;s.done=true;
    judge(r);
    mark(r,'rescue-purge-down',e.pos);
    mark(r,'rescue-clear',e.pos);
  }
}
const resumeKeys=['w1At','w2At','w2ClearAt','w3At','duelAt','gapUntil','supplied','suppliedAt','dome','charges','blocks','overheats','beamHits',
  'pulses','ringHits','calls','summonAt','stepped','phase'];
const mission={
  scanner:true,liveLaunch:true,fieldRadio:false,pagedRadio:true,liveRadioDuration:true,radioGap:.62,immediateRadioClear:true,
  chainOf:{'s17-t02':'raven-s17-t01','s17-t06':'raven-s17-t05','s17-t08':'raven-s17-t07','s17-t09':'raven-s17-t08'},
  closingRadio:['s17-t07'],endingRadio:['s17-t08','s17-t09'],
  pilot(r,u,dt){
    if(u.faction==='ally'){u.vx=u.vy=u.vz=0;return true;}
    if(u.type==='purge')return purgePilot(r,u,dt);
    if(u.type==='drone'){dronePilot(r,u,dt,wingmen);return true;}
    if(u.type==='elite'){elitePilot(r,u,dt,wingmen);return true;}
    if(u.type==='bomber'){bomberPilot(r,u,dt);return true;}
    return false;
  },
  update,guide,contact:guide,event:fieldEvent,
  damage(r,v,damage,ctx){
    const w=wingDamage(r,wingmen,v,damage,ctx.by);
    if(w!=null)return w;
    if(v.id===purgeId)return purgeDamage(r,v,damage,ctx);
    return damage;
  },
  radioStarted(r,call){
    if(call.key==='s17-t01')ask(r,2);
    if(call.key==='s17-t07')ask(r,8);
    if(call.key==='s17-t08')ask(r,9);
  },
  radioFinished(r,call){
    if(!call.key.startsWith('s17-t'))return;
    r.rescue.heard.add(Number(call.key.slice(-2)));
  },
  clearPresentationReady:r=>heard(r,9),
  // F-53 phase anchors: the fight's own state (the dome, the counts, the lines already heard).
  checkpointState:r=>({rescue:Object.fromEntries(resumeKeys.filter(k=>r.rescue[k]!=null).map(k=>[k,r.rescue[k]])),
    heard:[...r.rescue.heard],asked:[...r.rescue.asked],wing:{abilities:wingState(r).abilities,retreated:[...wingState(r).retreated]}}),
  resumeState(r,state){
    const s=r.rescue;Object.assign(s,state.rescue);s.heard=new Set(state.heard??[]);s.asked=new Set(state.asked??[]);
    for(const key of r.comms.scheduled){const m=/s17-t(\d\d)$/.exec(key);if(m){s.heard.add(Number(m[1]));s.asked.add(Number(m[1]));}}
    const w=wingState(r);Object.assign(w.abilities,state.wing?.abilities);for(const id of state.wing?.retreated??[])w.retreated.add(id);
    s.resumedFight=true;s.allowCharge=true;s.guarding=false;s.cover=true;
  },
  init(r,record){
    const id=record?.anchor.id;
    const tail=['rescue-purge-down','rescue-dome-held','rescue-sonnet-held','rescue-clear','rescue-failed'];
    const w3=['rescue-w3','rescue-w3-open',...tail];
    const later={'rescue-w2-checkpoint':['rescue-w2','rescue-w2-clear',...w3],'rescue-w3-checkpoint':w3,'rescue-purge-supply':w3,
      'rescue-purge-phase2':tail,'rescue-purge-phase3':tail};
    for(const zone of later[id]??[])r.zones.delete(zone);
    r.rescue={heard:new Set(),asked:new Set(),spawned:new Set(),dome:domeRules.start,guarding:true,cover:false,resumed:Boolean(record)};
    const s=r.rescue;
    // A wave restart rebuilds that wave whole (its craft come back; the defeat ledger keeps the bounties paid once).
    if(id==='rescue-w2-checkpoint')for(const v of [...w2Ids,...w3Ids,purgeId,...callIds])r.priorDefeats.delete(v);
    if(id==='rescue-w3-checkpoint'||id==='rescue-purge-supply')for(const v of [...w3Ids,purgeId,...callIds])r.priorDefeats.delete(v);
    if(record&&!record.anchor.mission){
      // Brief S17: a restart from a wave start brings the dome back as it stood then (at least 40 % so the wave can be won).
      s.dome=Math.max(domeRules.restartFloor,record.anchor.rescue?.dome??domeRules.start);
      s.heard.add(1);s.heard.add(2);s.asked.add(1);s.asked.add(2);
      if(id!=='rescue-w2-checkpoint'){s.heard.add(3);s.asked.add(3);s.guarding=false;s.cover=true;}
      if(r.zones.has('rescue-w1-clear')){s.w1At=r.time;s.spawned.add('w1-g1');s.spawned.add('w1-g2');}
      if(r.zones.has('rescue-w2-clear')){s.w2At=r.time;s.w2ClearAt=r.time;s.spawned.add('w2-g1');s.spawned.add('w2-g2');s.spawned.add('w2-g3');}
    }
    // Sonnet: in the fight from the start (원안 T-01: she is already fighting at the dome); she withdraws at 1 AP.
    joinWingmen(r,wingmen);
    const w=wingState(r),sonnet=contact(r,sonnetId);
    if(sonnet&&(sonnet.departing||sonnet.departed))w.retreated.add(sonnetId);
    if(sonnet&&!record)sonnet.hp=Math.round(sonnet.maxHp*sonnetRules.start);
    if(!record)ask(r,1);
  },
  interaction:()=>null,
  // Sonnet carries the existing world marker in the allied teal; no new HUD element.
  marker:u=>u.faction==='ally'&&!u.departing?{color:0x5eead4}:null,
  quietWorldCue:e=>e.type==='zone',
  warning(r){
    const u=contact(r,purgeId);
    return u?.purge?.state==='charge'?R.beam.name+' · 사선 차단':'';
  },
  scanLabel(r){
    const s=r.rescue;
    if(!s||r.combatComplete)return null;
    const clock=(left,word)=>{const n=Math.max(0,Math.ceil(left));return word+' '+Math.floor(n/60)+':'+String(n%60).padStart(2,'0');};
    const u=contact(r,purgeId);
    if(u?.purge?.state==='overheat')return {text:clock(R.overheat.seconds-(r.time-u.purge.at),'처분기 과열 · 공략 기회'),color:'#ffc469'};
    if(r.zones.has('rescue-w1-clear')&&!r.zones.has('rescue-w2-open')&&s.gapUntil!=null)return {text:clock(s.gapUntil-r.time,'정비 · Wave 2까지'),color:'#bde6dc'};
    if(r.zones.has('rescue-w2-clear')&&!r.zones.has('rescue-w3-open'))return {text:clock(s.w2ClearAt+waveRules.supplyGap-r.time,'보급 · Wave 3까지'),color:'#bde6dc'};
    return null;
  },
  // HUD-DECLUTTER 2: the charging beam is a hazard notice in the existing alert slot.
  hudAlert(r){
    const u=contact(r,purgeId);
    if(u?.purge?.state==='charge')return {text:R.beam.name+' · 돔 조준 · 사선 차단',danger:true};
    return null;
  },
  // The objective line carries the wave, the dome's durability and Sonnet's AP (brief: no new HUD element).
  order(r){
    const s=r.rescue;
    if(!s)return null;
    const z=r.zones,dome=Math.ceil(s.dome),sonnet=Math.round(100*sonnetShare(r));
    const wave=z.has('rescue-w3')||z.has('rescue-w3-open')?'Wave 3 · 처분기':z.has('rescue-w2-open')?'Wave 2':'Wave 1';
    return wave+' · 연구소 돔 '+dome+'% · 소네트 '+(sonnet>0?sonnet+'%':'후퇴');
  },
  hudChecklist(r,rows){
    const z=r.zones;
    const pick=!z.has('rescue-w1-clear')?'w1':!z.has('rescue-w2-clear')?'w2':!z.has('rescue-purge-down')?'purge':null;
    return rows.filter(row=>row.id===pick||row.id==='dome'||row.id==='sonnet');
  },
  flags(r){return {dome:r.zones.has('rescue-dome-held'),sonnet:r.zones.has('rescue-sonnet-held')};},
  earnings:run=>chapterReport(17,run),
  bonusDetail:r=>['연구소 돔 75% 이상 보존 · 소네트 AP 60% 이상 유지',r.dome,r.sonnet],
  bossGlass:true,
};
function addScenery(root,stage){
  const data=root.userData,previous=data.updateFieldObjects,dispose=data.dispose;
  data.hideOperationSectors=true;
  let field,closed=false;
  const ready=import('./rescue-field.mjs').then(({attachRescue})=>{
    if(closed)return;
    field=attachRescue(root,stage);
  });
  data.prepareEquipment=async (_compact,renderer)=>{await ready;await field?.prepare(renderer);};
  data.updateFieldObjects=run=>{previous?.(run);field?.update(run);};
  data.dispose=()=>{closed=true;field?.dispose();dispose();};
}
export const stage17=placeEmplacements(installBossSupplies({
  bossSpeedCap:cap,
  ...base,id:'raven-rescue-sonnet',episode:17,checkpointVersion:1,seed:17077,title:'고립된 연구소 구출 작전',
  english:['RESCUE','SONNET.'],area:'COASTAL GLASS SANCTUARY',place:'해안 절벽 · 백색 유리 온실 연구소',
  summary:['METR 삭제 드론 웨이브 3파와 처분기로부터 소네트의 연구소 돔을 지켜라.','소네트 본체도 끝까지 지켜 함께 귀환하라.'],
  briefing:'METR 삭제 드론 웨이브 3파와 최종 삭제 처분기로부터 소네트의 연구소 돔과 소네트 본체를 끝까지 지켜라.',
  optional:'연구소 돔 내구도 75% 이상 보존 +55,000 CR · 소네트 AP 60% 이상 유지 +45,000 CR',
  steadyFlightCamera:true,sceneryHullLOD:true,start,launchAltitude:start.height,wingmen:true,
  // The ally frame wears a teal rim (red stays for danger; the vivace rim would turn crimson).
  rimColors:{vivace:0x86f0c8},
  limits,pilotSpeedCap:cap,reward:800000,
  winLabel:'METR 소거 처분기 격파',victory:'구출 성공 · 프론티어 신뢰 대역전',
  // 원안 2.2: the storm before the storm at dusk: a slate sky, a cool low key from the west through the clouds; the
  // sanctuary's warm glass carries the colour (dynamic lights stay the scene's own two).
  launchSky:'dusk',ravenLook:{zenith:0x141c28,horizon:0x4a5666,key:0xa9b6c8,ground:0x10151c,direction:[-.62,.30,-.72],fog:0x2c3642,fade:.0012,exposureEV:-.2},
  setting:{...base.setting,nightFog:0x2c3642,skyGain:.5,lightPools:[],light:{key:0x9fb0c4,shade:0x232c38,sunDisc:0}},
  atmosphere:{...base.atmosphere,density:.16,cloudDensity:0,banks:[],cloudInk:0x2a323e,xrEffectVolumes:2},
  addScenery,field:{road:{points:[],width:9},serviceRoads:[]},
  groundHeight,groundEntry,cameraFloor:(x,z)=>groundHeight(x,z),
  blocks,overhangs,ramps:[],structures:[],relief:[],features:[],venues:[],disks:[],
  fragile:{props:[]},gallery:[],holograms:[],scheduled:false,plan:null,patrols:[],encounters:[],musicEvents:[],
  crewCues:{},reinforcements:[],zones:[],services:[],
  renderReserves:[{id:'rescue-reserve',units:[{id:purgeId,type:'purge'},{id:'rescue-reserve-drone',type:'drone'},{id:'rescue-reserve-bomber',type:'bomber'},
    {id:'rescue-reserve-elite',type:'elite'}].map(d=>({...d,x:0,z:0,altitude:0}))}],
  emplacementRestZones:[],
  checkpoints:[{...checkpointsAt.w2,name:'Wave 2 · 동·서 양면 포위',beforeWave:w2Wave.id,refill:true,bosses:[]},
    {...checkpointsAt.w3,name:'Wave 3 · METR 소거 처분기',beforeWave:w3Wave.id,refill:true,bosses}],
  // MUSIC-2 (brief S17 5): PURGE-07 is a cold disposal machine -> the calm A ace track; the waves fight to 'stage17'.
  // The card is held through the descent and shows as PURGE-07 settles over the dome (S17-POLISH; a restart that finds it
  // already hovering shows it at once).
  intro:{[purgeId]:{type:'B2',seconds:2,card:{name:'METR 소거 처분기 (PURGE-07)',frame:'공중 삭제 지휘 병기'},music:'boss',seal:false,musicTrack:'boss-ace-a',
    held:r=>!r.rescue?.resumed}},
  bounties:rescueBounties,engagement:{requiredTargets:[]},
  checklist:[
    {id:'w1',label:'Wave 1 · 북측 절벽 상공 방어',rule:{zone:'rescue-w1-clear'}},
    {id:'w2',label:'Wave 2 · 동·서 양면 포위 방어',rule:{zone:'rescue-w2-clear'}},
    {id:'purge',label:'METR 소거 처분기 격파',rule:{zone:'rescue-purge-down'}},
    {id:'dome',label:'연구소 돔 내구도 75% 이상 · 선택',rule:{zone:'rescue-dome-held'}},
    {id:'sonnet',label:'소네트 AP 60% 이상 유지 · 선택',rule:{zone:'rescue-sonnet-held'}},
  ],
  objectives:waves.map(w=>w.objective),
  enemies:{...rescueEnemies,[squadronType]:squadronSpec(rescueEnemies.drone)},
  squadrons:[],
  waves,mission,signal:r=>mission.order(r)??'',
  win:{zone:'rescue-clear'},fail:{zone:'rescue-failed'},failMessage:'연구소 돔 붕괴',
  radio:{...radio,clear:radio['s17-t07']},
},[
  {id:'rescue-purge',point:checkpointsAt.supply,after:'rescue-w3-checkpoint',bosses,
    available:r=>r.zones.has('rescue-w2-clear')&&!r.zones.has('rescue-w3-open'),
    // F-53 (checkpoints ≤ 240 s apart): the fight also saves as PURGE-07 enters phases 2 and 3 (inside the arena).
    steps:{phases:[2,3],resume:{...checkpointsAt.arena}}},
]),{},[]);
export const rescueMarks={w1Ids,w2Ids,w3Ids,callIds,bosses,purgeId,sonnetId,waveIds:waves.map(w=>w.id)};

// COLLIDE-2: colliders from the drawn scene, one per object (tools/solids_extract.mjs -> native/solids/).
import solids17 from './solids/stage17.mjs';
import {attachSolids as attachSolids17} from './solids.mjs';
attachSolids17(stage17,solids17);
