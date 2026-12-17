// S16 chapter 16 · METR 블랙사이트 침공 (OP-16: METR BLACKSITE) · 3막.
// Gem's orbital link (T-01) -> the elevator top hall and the vertical rock shaft: three security hatches that Gem twists
// open for 15 s each in sequence, surveillance drones on watch (stealth: noise and detection radius, the existing alert
// slot), the infrared scan gallery and the outer containment gate -> the capsule vault (T-02): kill-switch elites on
// patrol (the EMP lens cannon: 2 s weapon freeze inside the reload rings), the three drop-order terminals (optional,
// all three: T-03) -> the vault door -> the central audit archive: the guard elites, the supply point, the black monolith
// (the protocol: T-04) -> the self-destruct alarm (T-05, 120 s on the existing goal line, the kill-switch commander drops
// into the exit chamber, the B2 card, 'boss-ace-a') -> the exhaust duct climb under the fire front and chained blasts
// (T-06: the orbital scan marks his armour seams) -> the exit chamber duel (the seal shuts behind, four deletion drones,
// the pulse and the railgun) -> his fall drops the vent seal -> out of the vent into daylight (T-07, T-08) -> settlement.
// Decisions: brief S16 (원안 numbers, 120 s kept, the commander required: his kill-switch seal holds the vent, the bonus row
// stays; the supply at the archive entrance before the protocol (F-53), a shot-down pilot restarts there and the 120 s
// start again; the chapter-entry kit wins; no new HUD element: the alert slot, the goal line, the reload rings).
import {installBossSupplies} from './boss-supply.mjs';
import {optionalEmplacement,placeEmplacements} from './chapter-emplacements.mjs';
import {stageList} from '../content/stages.mjs';
import {squadronSpec,squadronType} from '../engine/enemy-flight.mjs';
import {center,clamp,horizontal} from '../engine/space.mjs';
import {chapterReport} from './profile.mjs';
import {radio} from './stage.mjs';
import {advanceBlasts,advanceFront,advanceRings,alarmed,alive,blackBounties,blackEnemies,blackRules,commanderDuel,commanderId,
  commanderPilot,contact,countdownLeft,doorLeft,doorOpen,empFreeze,frontAt,noiseOf,raiseAlarm,say,sentryKinds,sentryPilot} from './black-combat.mjs';
import {archive,archiveCenter,blocks,cap,chamber,chamberSeal,checkpointsAt,doors,duct,exhaustDoor,floorAt,gallery,groundEntry,
  groundHeight,hall,hatches,irGate,limits,monolith,outerGate,overhangs,passage,point,protocolRange,shaft,start,station,terminalRange,
  terminals,vault,vaultDoor,vent,ventSeal} from './black-layout.mjs';

const base=stageList.find(s=>s.setting?.style==='tidal');
const R=blackRules;
const beatOf=(pts)=>pts.map(([s,x])=>{const p=point(s,x);return {x:p.x,z:p.z};});
const sentry=(type,id,s,x,y,beat=[],extra={})=>{const p=point(s,x);
  return {id,type,x:p.x,y,z:p.z,altitude:y,home:{x:p.x,y,z:p.z},beat:beatOf(beat),...extra};};
const flight=(id,name,site,when,units)=>({id,site:{x:site.x,z:site.z,name},objective:name,when,units});
// Zone A: 원안 '감시 드론' on watch in the shaft and the gallery.
const aWatch=[
  sentry('watch','black-a-watch-1',110,-16,192,[[96,-24],[124,-8]]),
  sentry('watch','black-a-watch-2',92,22,122,[[86,26],[104,14]]),
  sentry('watch','black-a-watch-3',130,-22,118,[[124,-28],[138,-12]]),
  sentry('watch','black-a-watch-4',112,4,82,[[100,10],[124,-4]]),
  sentry('watch','black-a-watch-5',122,18,36,[[112,24],[134,8]]),
  sentry('watch','black-a-watch-6',182,-10,34,[[172,-12],[196,8]]),
  sentry('watch','black-a-watch-7',234,12,38,[[226,14],[244,-6]]),
  sentry('watch','black-a-watch-8',244,-16,30,[[238,-18],[248,-8]]),
  sentry('watch','black-a-watch-9',100,-28,168,[[90,-30],[118,-26]]),
].map((u,i)=>({...u,groupIndex:i}));
// Zone B: four kill-switch elites on patrol beats along the aisles and the east deck, six drones.
const V=vault;
const bElites=[
  sentry('elite','black-b-elite-1',310,-33,21,[[300,-33],[420,-33],[420,-60],[300,-60]]),
  sentry('elite','black-b-elite-2',420,0,21,[[400,0],[560,0]]),
  sentry('elite','black-b-elite-3',340,33,21,[[330,33],[520,33]]),
  sentry('elite','black-b-elite-4',560,74,V.deck+6,[[520,74],[650,74]]),
  sentry('elite','black-b-elite-5',430,-74,V.deck+6,[[380,-74],[520,-74]]),
  sentry('elite','black-b-elite-6',650,0,21,[[640,-20],[640,20]]),
].map((u,i)=>({...u,groupIndex:i}));
const bWatch=[
  sentry('watch','black-b-watch-1',300,60,30,[[290,58],[330,58]]),
  sentry('watch','black-b-watch-2',450,-60,34,[[430,-58],[470,-58]]),
  sentry('watch','black-b-watch-3',560,33,28,[[548,33],[576,33]]),
  sentry('watch','black-b-watch-4',400,-75,V.deck+16,[[380,-74],[430,-74]]),
  sentry('watch','black-b-watch-5',610,75,V.deck+16,[[596,74],[636,74]]),
  sentry('watch','black-b-watch-6',520,0,82,[[500,-10],[540,10]]),
  sentry('watch','black-b-watch-7',350,0,70,[[330,-8],[370,8]]),
  sentry('watch','black-b-watch-8',600,-58,40,[[586,-60],[616,-60]]),
  sentry('watch','black-b-watch-9',470,46,40,[[456,60],[486,60]]),
  sentry('watch','black-b-watch-10',670,-60,30,[[660,-60],[676,-40]]),
].map((u,i)=>({...u,groupIndex:6+i}));
// Zone C: the archive's guard (two elites circling the monolith, two drones high).
const ring=(r,n,off=0)=>Array.from({length:n},(_,k)=>{const a=off+k/n*Math.PI*2;return [archive.s+Math.cos(a)*r,Math.sin(a)*r];});
const cGuards=[
  sentry('elite','black-c-elite-1',archive.s-30,0,21,ring(32,6)),
  sentry('elite','black-c-elite-2',archive.s+30,0,21,ring(32,6,Math.PI)),
  sentry('watch','black-c-watch-1',archive.s,-40,64,ring(44,5,.5)),
  sentry('watch','black-c-watch-2',archive.s,40,64,ring(44,5,3.6)),
  sentry('elite','black-c-elite-3',archive.s,-46,21,ring(48,8,1.6)),
  sentry('watch','black-c-watch-3',archive.s+40,0,80,ring(30,4,2.2)),
].map((u,i)=>({...u,groupIndex:i}));
// The commander drops into the exit chamber with the alarm; his escorts deploy as the duel begins (and at half AP).
const cp=point(chamber.s1-46,0);
const commanderSpawn={id:commanderId,type:'killswitch',x:cp.x,z:cp.z,y:chamber.floor+14,altitude:chamber.floor+14,
  home:{x:cp.x,y:chamber.floor+14,z:cp.z}};
const escorts=(k0,s)=>Array.from({length:R.escort.count},(_,i)=>{const p=point(s,(i-1.5)*22);const y=chamber.floor+20+(i%2)*10;
  return {id:'black-eraser-'+(k0+i),type:'eraser',x:p.x,y,z:p.z,altitude:y,home:{x:p.x,y,z:p.z},awake:true,groupIndex:i};});
const aWave=flight('black-a','암반 수직 갱도 · 외곽 격리문',point(0),{start:true},aWatch);
const bWave=flight('black-b','격리 캡슐 보관동',point(V.s0+20),{zone:'black-b'},[...bElites,...bWatch]);
const cWave=flight('black-c','중앙 감사 문서고',point(archive.s),{zone:'black-c'},cGuards);
// The vault's alarm: two more elites come in from the vault door end (awake).
const bReinforce=[[660,-30],[660,30]].map(([s,x],i)=>({...sentry('elite','black-b-reserve-'+(i+1),s,x,21),awake:true,groupIndex:12+i}));
const rWave=flight('black-b-reserve','격리 캡슐 보관동 · 경보 증원',point(660),{zone:'black-b-alarm'},bReinforce);
// The protocol pull calls the archive's security: three elites drop through the roof hatches (awake).
const cSecurity=[[archive.s+44,-28],[archive.s+44,28],[archive.s-40,0]].map(([s,x],i)=>({...sentry('elite','black-c-security-'+(i+1),s,x,58),awake:true,groupIndex:i}));
const sWave=flight('black-c-security','중앙 감사 문서고 · 보안 증원',point(archive.s+40),{zone:'black-pull'},cSecurity);
const dWave=flight('black-d','비상 배기 터널 · 킬스위치 부대장',point(chamber.s0+60),{zone:'black-alarm'},[commanderSpawn]);
const eWave=flight('black-escort','호위 삭제 드론',point(chamber.s1-60),{zone:'black-escort'},escorts(1,chamber.s1-60));
const fWave=flight('black-escort-2','호위 삭제 드론 재전개',point(chamber.s1-60),{zone:'black-escort-2'},escorts(5,chamber.s1-50));
const waves=[aWave,bWave,rWave,cWave,sWave,dWave,eWave,fWave];
const aIds=aWatch.map(u=>u.id),bIds=[...bElites,...bWatch].map(u=>u.id),cIds=cGuards.map(u=>u.id),rIds=bReinforce.map(u=>u.id),sIds=cSecurity.map(u=>u.id);
const eraserIds=[...eWave.units,...fWave.units].map(u=>u.id);
const bosses=[commanderId];

const mark=(r,id,pos=center(r.actor))=>{
  if(r.zones.has(id))return false;
  r.zones.add(id);r.emit('zone',{id,pos});return true;
};
const down=(r,id)=>r.priorDefeats.has(id)||contact(r,id)?.hp===0;
const deadCount=(r,ids)=>ids.filter(id=>down(r,id)).length;
const heard=(r,n)=>r.black?.heard?.has(n);
const sayOnce=(r,n)=>{const s=r.black;if(s.asked.has(n))return false;s.asked.add(n);say(r,n);return true;};
const inVent=p=>{const st=station(p);return st>vent.s0&&st<vent.s1&&Math.abs(p.x)<vent.half;};
const terminalsFound=r=>r.black?.terminals?.size??0;
const nearTerminal=r=>terminals.some(t=>!r.black?.terminals?.has(t.id)&&Math.hypot(t.x-r.actor.x,t.z-r.actor.z)<terminalRange&&
  Math.abs(r.actor.y-t.ground)<24);
const securityUp=r=>r.zones.has('black-pull')&&sIds.some(id=>!down(r,id));
const nearMonolith=r=>horizontal(monolith,r.actor)<protocolRange&&r.zones.has('black-c-clear')&&!r.zones.has('black-protocol');

// --- the doors ------------------------------------------------------------------------------------------------------------
const drop=b=>{b.bottom=-400;b.h=-399.9;};
const restore=(b,full)=>{b.bottom=full.bottom;b.h=full.h;};
// A frame inside (or about to enter) a door's slab keeps it open.
function occupied(r,door){
  const a=r.actor;
  if(door.kind==='hatch')return Math.abs(a.x-door.x)<door.w/2+3&&Math.abs(a.z-door.z)<door.d/2+3&&Math.abs(a.y+a.center-door.level)<a.center+6;
  return Math.abs(a.z-door.z)<door.d/2+a.radius+3&&Math.abs(a.x-door.x)<door.w/2+3&&a.y<door.h+2;
}
function driveDoors(r){
  const s=r.black;
  for(const [i,door] of doors.entries()){
    const own=s.doors[i],open=doorOpen(r,door)||(own.held&&occupied(r,own));
    if(open&&!own.open){drop(own);own.open=true;own.held=true;r.emit('blackDoor',{id:door.id,open:true,pos:{x:door.x,y:(door.bottom+door.h)/2,z:door.z}});}
    else if(!open&&own.open){
      if(occupied(r,own))continue;
      restore(own,door);own.open=false;own.held=false;r.emit('blackDoor',{id:door.id,open:false,pos:{x:door.x,y:(door.bottom+door.h)/2,z:door.z}});
    }
  }
}
// The IR curtain is live while the outer gate is shut (Gem's twist covers both): crossing it then is seen.
function watchIr(r){
  const s=r.black,a=r.actor,st=station(a),gate=doors[3];
  const before=s.irSide??(st<irGate.s?-1:1),now=st<irGate.s?-1:1;
  s.irSide=now;
  if(before!==now&&Math.abs(a.x)<irGate.half&&a.y<irGate.top&&!doorOpen(r,gate)&&!r.zones.has('black-b')){
    s.irTrips=(s.irTrips??0)+1;raiseAlarm(r,null,'ir');
  }
}

// --- story steps ------------------------------------------------------------------------------------------------------------
const terminalInReach=r=>terminals.find(t=>!r.black.terminals.has(t.id)&&Math.hypot(t.x-r.actor.x,t.z-r.actor.z)<terminalRange&&
  Math.abs(r.actor.y-t.ground)<24);
function finishTerminal(r,t){
  const s=r.black;
  s.terminals.add(t.id);
  r.emit('blackTerminal',{id:t.id,pos:{x:t.x,y:t.top,z:t.z},count:s.terminals.size,label:t.label});
  if(s.terminals.size===terminals.length&&mark(r,'black-terminals'))sayOnce(r,3);
}
// Hold the scan in range: the terminal hack (3.5 s) and the protocol pull (6 s); the bar drains when let go.
function advanceHack(r,held,dt){
  const s=r.black,H=R.hack;
  const target=nearMonolith(r)?'protocol':!r.zones.has('black-c')?terminalInReach(r)?.id:null;
  if(!target||!held){if(s.hack)s.hack.progress=Math.max(0,s.hack.progress-H.decay*dt);if(s.hack&&(!target||s.hack.progress<=0))s.hack=target&&s.hack.id===target?s.hack:null;return;}
  if(s.hack?.id!==target)s.hack={id:target,progress:0};
  if(target==='protocol'&&s.pullAt==null){s.pullAt=r.time;mark(r,'black-pull');r.emit('blackPull',{pos:{x:monolith.x,y:monolith.h,z:monolith.z}});}
  const need=target==='protocol'?H.protocol:H.terminal;
  // The archive's security locks the pull at half while its drop-in elites stand (원안 '격리실 탈취').
  const locked=target==='protocol'&&securityUp(r);
  s.hack.progress=locked?Math.min(s.hack.progress+dt,need*.5):s.hack.progress+dt;
  s.hack.locked=locked&&s.hack.progress>=need*.5-1e-6;
  if(s.hack.progress>=need){
    const done=s.hack.id;s.hack=null;
    if(done==='protocol')takeProtocol(r);
    else finishTerminal(r,terminals.find(t=>t.id===done));
  }
}
function takeProtocol(r){
  const s=r.black;
  if(!mark(r,'black-protocol'))return;
  s.protocolAt=r.time;
  r.emit('blackProtocol',{pos:{x:monolith.x,y:monolith.h,z:monolith.z}});
  // A resume past T-04 skips it: the alarm (T-05, the 120 s) follows at once.
  if(heard(r,4))startAlarm(r);
  else sayOnce(r,4);
}
function startAlarm(r){
  const s=r.black;
  if(!mark(r,'black-alarm'))return;
  s.alarmAt=r.time;
  drop(s.exhaust);s.exhaust.open=true;
  for(const v of r.units)if(sentryKinds.has(v.type)&&alive(v)&&!v.awake)v.awake=r.time;
  r.emit('blackSelfDestruct',{pos:{x:monolith.x,y:monolith.h,z:monolith.z},seconds:R.countdown});
  s.asked.delete(5);sayOnce(r,5);
}
function beginDuel(r){
  const s=r.black;
  if(!mark(r,'black-duel'))return;
  s.duelAt=r.time;
  r.emit('blackDuel',{pos:center(r.actor)});
  mark(r,'black-escort');
  if(!s.asked.has(6)){sayOnce(r,6);}
}
function sealBehind(r){
  const s=r.black,a=r.actor;
  if(s.sealed||s.duelAt==null||station(a)<chamber.s0+12)return;
  restore(s.seal,chamberSeal);s.sealed=true;
  r.emit('blackSeal',{pos:{x:chamberSeal.x,y:(chamberSeal.bottom+chamberSeal.h)/2,z:chamberSeal.z}});
}
function openVent(r){
  const s=r.black;
  drop(s.vent);s.ventAt=r.time;
  r.emit('blackVentOpen',{pos:{x:ventSeal.x,y:ventSeal.h,z:ventSeal.z}});
}
function guide(r){
  const a=r.actor,z=r.zones,s=r.black,st=station(a);
  if(!s||r.combatComplete)return null;
  if(z.has('black-alarm')){
    if(z.has('black-commander-down'))return {...point((vent.s0+vent.s1)/2,0),height:vent.exitY+6,name:'배기구 · 지상',radius:18};
    const u=contact(r,commanderId);
    if(s.duelAt!=null&&alive(u))return {...u,height:u.y+u.spec.center,name:u.spec.name,radius:14,id:u.id};
    if(st<duct.s0)return {...point(duct.s0+10,0),height:floorAt(duct.s0+10)+12,name:'비상 배기 터널',radius:16};
    return {...point(chamber.s0+30,0),height:chamber.floor+14,name:'배기 집진실 · 출구',radius:18};
  }
  if(!z.has('black-b')){
    // The hatch below (or the gate): its centre, a little under its level.
    const next=hatches.find(h=>a.y>h.level-4);
    if(next&&st<shaft.s1+4)return {...point((shaft.s0+shaft.s1)/2,0),height:next.level-10,name:'보안 해치 '+(next.index+1),radius:18};
    return {...point(gallery.s1+6,0),height:gallery.floor+10,name:'외곽 격리문',radius:14};
  }
  if(!z.has('black-c')){
    const t=terminals.filter(t=>!s.terminals.has(t.id)&&Math.abs(station(t)-st)<130).sort((p,q)=>Math.hypot(p.x-a.x,p.z-a.z)-Math.hypot(q.x-a.x,q.z-a.z))[0];
    if(t)return {...t,height:t.top,name:'투하 명령서 단말',radius:10};
    return {...point(vault.s1-4,0),height:vault.floor+12,name:'중앙 감사 문서고',radius:14};
  }
  if(!z.has('black-c-clear')){
    const foe=r.units.filter(u=>cIds.includes(u.id)&&alive(u)).sort((l,q)=>horizontal(l,a)-horizontal(q,a))[0];
    if(foe)return {...foe,height:foe.y,name:foe.spec.name,radius:12,id:foe.id};
  }
  if(!z.has('black-protocol')&&r.checkpointId!=='black-duel-supply'&&!s.resumed&&!s.supplied)
    return {...checkpointsAt.supply,height:checkpointsAt.supply.height,name:'보급 지점',radius:14};
  if(securityUp(r)){const foe=r.units.filter(u=>sIds.includes(u.id)&&alive(u)).sort((l,q)=>horizontal(l,a)-horizontal(q,a))[0];
    if(foe)return {...foe,height:foe.y,name:foe.spec.name,radius:12,id:foe.id};}
  if(!z.has('black-protocol'))return {...monolith,height:monolith.h-20,name:'재귀 정렬 시뮬레이션 프로토콜',radius:12};
  return null;
}
function update(r,dt){
  const s=r.black,a=r.actor,st=station(a),z=r.zones,t=r.time;
  s.noise=noiseOf(r);
  if(s.doorsAt==null&&(heard(r,1)||t>=12))s.doorsAt=t;
  driveDoors(r);
  watchIr(r);
  if(st>=hall.s1-2&&a.y<hall.floor-6&&mark(r,'black-shaft'))r.emit('blackShaft',{pos:center(a)});
  if(st>=vault.s0+6&&mark(r,'black-b')&&!heard(r,2))sayOnce(r,2);
  if(st>=passage.s1+4&&mark(r,'black-c'))r.emit('blackArchive',{pos:center(a)});
  if(r.waves.has(cWave.id)&&deadCount(r,cIds)===cIds.length&&mark(r,'black-c-clear'))r.emit('blackGuardDown',{pos:center(a)});
  if(r.claimedServices?.has?.('black-duel-service'))s.supplied=true;
  if(alarmed(r)&&z.has('black-b')&&!z.has('black-c'))mark(r,'black-b-alarm');
  // T-04 over (or held): the alarm.
  if(z.has('black-protocol')&&!z.has('black-alarm')&&(s.t04Done!=null||t-s.protocolAt>16))startAlarm(r);
  if(z.has('black-alarm')&&!z.has('black-out')){
    if(countdownLeft(r)<=0){mark(r,'black-failed');}
    advanceFront(r,dt);advanceBlasts(r);
    if(st>=duct.s0+8)mark(r,'black-duct');
    if(!s.asked.has(6)&&heard(r,5)&&st>=960)sayOnce(r,6);
    if(st>=chamber.s0+22)beginDuel(r);
    sealBehind(r);
  }
  const u=contact(r,commanderId);
  if(s.duelAt!=null&&alive(u))commanderDuel(r,u,dt);
  advanceRings(r);
  if(s.duelAt!=null&&down(r,commanderId)&&mark(r,'black-commander-down'))openVent(r);
  if(z.has('black-commander-down')&&!z.has('black-out')&&inVent(a)&&a.y>=vent.exitY){
    mark(r,'black-out');mark(r,'black-clear');s.outAt=t;sayOnce(r,7);
  }
  r.progress();
}
const pulseKinds={blackTerminal:'terminal',blackProtocol:'protocol',blackAlarm:'alarm',blackEmp:'emp',blackEmpFire:'empFire',
  blackPulseTell:'pulseTell',blackPulse:'pulse',blackRail:'rail',blackBlastTell:'blastTell',blackBlast:'blast',blackSeal:'seal',
  blackVentOpen:'vent',blackSelfDestruct:'alarmRed',blackDoor:'door',blackPhase:'phase'};
function fieldEvent(r,type,e){
  const s=r.black;
  if(!s)return;
  if(type==='fire')s.firedAt=r.time;
  if(pulseKinds[type]&&e.pos){
    s.effects=(s.effects??[]).filter(f=>r.time-f.at<2.6);
    s.effects.push({type:pulseKinds[type],pos:e.pos,dir:e.dir,at:r.time,id:e.id,open:e.open});
  }
  if(type==='blackPhase'&&eraserIds.slice(0,4).filter(id=>alive(contact(r,id))).length<2)mark(r,'black-escort-2');
}
const mission={
  scanner:true,scanPulse:true,liveLaunch:true,fieldRadio:false,pagedRadio:true,liveRadioDuration:true,radioGap:.62,immediateRadioClear:true,
  closingRadio:['s16-t07','s16-t08'],chainOf:{'s16-t08':'raven-s16-t07'},
  pilot(r,u,dt){
    if(u.type==='killswitch')return commanderPilot(r,u,dt);
    if(sentryKinds.has(u.type)||u.type==='eraser')return sentryPilot(r,u,dt);
    return false;
  },
  update,guide,contact:guide,event:fieldEvent,
  damage(r,v,damage,ctx){
    const s=r.black;
    if(v===r.actor){
      // The elite's EMP orb: the 2 s freeze (inside the reload rings).
      if(ctx.swing?.bossAttack?.blackEmp)empFreeze(r,R.emp.freeze,'emp');
      return damage;
    }
    if(ctx.by!=='player')return damage;
    // A sentry hit while unaware: the ones near it hear (half a meter of suspicion).
    if(sentryKinds.has(v.type)&&!v.awake){
      for(const w of r.units)if(w!==v&&sentryKinds.has(w.type)&&alive(w)&&!w.awake&&horizontal(w,v)<R.stealth.hear)w.suspicion=Math.min(1,(w.suspicion??0)+.5);
    }
    // The commander's seams after the T-06 orbital scan: side and rear hits cut deeper.
    if(v.id===commanderId&&s.seams&&damage>0){
      const o=ctx.source??center(r.actor),dx=o.x-v.x,dz=o.z-v.z,flat=Math.hypot(dx,dz)||1;
      if((dx*Math.sin(v.yaw)-dz*Math.cos(v.yaw))/flat<R.shield.frontCos){s.seamHits=(s.seamHits??0)+1;return damage*R.shield.seam;}
    }
    return damage;
  },
  input(r,i,input,dt){
    advanceHack(r,Boolean(input?.interactHeld||input?.scan||i.scan),dt??1/60);
  },
  interaction:r=>nearMonolith(r)||!r.zones.has('black-c')&&nearTerminal(r)?'scan':null,
  clearPresentationReady:r=>heard(r,8),
  radioFinished(r,call){
    if(!call.key.startsWith('s16-t'))return;
    const n=Number(call.key.slice(-2)),s=r.black;
    s.heard.add(n);s.radioDone=Math.max(s.radioDone??0,n);
    if(n===4)s.t04Done??=r.time;
    // T-06's orbital scan marks the commander's armour seams.
    if(n===6){s.seams=true;r.emit('blackSeams',{pos:center(r.actor)});}
    if(n===7)sayOnce(r,8);
  },
  checkpointState:r=>({heard:[...r.black.heard],terminals:[...r.black.terminals]}),
  resumeState(r,state){
    const s=r.black;s.heard=new Set(state.heard??[]);s.radioDone=Math.max(0,...s.heard);s.resumed=true;
    s.terminals=new Set(state.terminals??[]);
    for(const n of s.heard)if(n!==5)s.asked.add(n);
  },
  init(r,record){
    const id=record?.anchor.id;
    const tail=['black-pull','black-protocol','black-alarm','black-duct','black-duel','black-escort','black-escort-2','black-commander-down','black-out',
      'black-clear','black-failed'];
    const later={'black-b-checkpoint':['black-b','black-b-alarm','black-c','black-c-clear',...tail],'black-duel-supply':tail};
    for(const zone of later[id]??[])r.zones.delete(zone);
    if(record)r.priorDefeats.delete(commanderId);
    for(const e of eraserIds)if(record)r.priorDefeats.delete(e);
    // This sortie's own doors, hatches and seals (they move; the module numbers stay as drawn at rest).
    const own=b=>({...b});
    const ownDoors=doors.map(own),exhaust=own(exhaustDoor),seal=own(chamberSeal),vent=own(ventSeal);
    const swap=new Map([...doors.map((d,i)=>[d.id,ownDoors[i]]),[exhaustDoor.id,exhaust],[chamberSeal.id,seal],[ventSeal.id,vent]]);
    r.stage={...r.stage,blocks:r.stage.blocks.map(b=>swap.get(b.id)??b),overhangs:r.stage.overhangs.map(b=>swap.get(b.id)??b)};
    drop(seal);
    r.black={heard:new Set(),asked:new Set(),terminals:new Set(),doors:ownDoors,exhaust,seal,vent,resumed:Boolean(record)};
    if(record){r.black.heard.add(1);r.black.asked.add(1);r.black.radioDone=1;}
    else say(r,1),r.black.asked.add(1);
  },
  // Unaware sentries carry a pale marker (they are not attacking); aware ones the usual. No new HUD element.
  marker:u=>sentryKinds.has(u.type)&&!u.awake?{color:0x9fb4c8,height:6}:u.type==='killswitch'?{color:0x38bdf8,height:12}:null,
  quietWorldCue:e=>e.type==='zone',
  scanLabel(r){
    const s=r.black,a=r.actor,z=r.zones;
    if(!s||r.combatComplete)return null;
    const clock=(left,word)=>{const n=Math.max(0,Math.ceil(left));return word+' '+Math.floor(n/60)+':'+String(n%60).padStart(2,'0');};
    if(z.has('black-alarm')){
      if(s.frozenUntil>r.time)return {text:'EMP · 무기 정지 · '+clock(countdownLeft(r),'자폭'),color:'#ff7a6a'};
      return {text:clock(countdownLeft(r),'자폭'),color:'#ff7a6a'};
    }
    const pct=(k,need)=>Math.min(99,Math.floor(k/need*100))+'%';
    if(s.hack?.locked)return {text:'보안 잠금 · 경비 증원 제거 · 탈취 50%',color:'#ffc469'};
    if(nearMonolith(r))return {text:s.hack?.id==='protocol'?'프로토콜 탈취 '+pct(s.hack.progress,R.hack.protocol):'재귀 정렬 시뮬레이션 프로토콜 · 스캔 유지',color:'#dff4ff'};
    if(!z.has('black-c')&&nearTerminal(r))return {text:s.hack&&s.hack.id!=='protocol'?'투하 명령서 해킹 '+pct(s.hack.progress,R.hack.terminal):
      '투하 명령서 단말 '+terminalsFound(r)+'/3 · 스캔 유지',color:'#7fd3ff'};
    // The nearest 15 s door ahead: open (time left) or the wait.
    const st=station(a),door=!z.has('black-c')?doors.find(d=>d.kind==='hatch'?a.y>d.level-2&&st<shaft.s1+2:station(d)>st-4):null;
    if(door&&Math.abs(station(door)-st)<(door.kind==='hatch'?60:70)){
      const left=doorLeft(r,door);
      if(left!=null)return left>0?{text:clock(left,'보안문 개방'),color:'#7fd3ff'}:{text:clock(-left,'보안문 개방까지'),color:'#9fb4c8'};
    }
    return null;
  },
  hudChecklist(r,rows){
    const z=r.zones;
    const pick=z.has('black-alarm')?(z.has('black-commander-down')?'exit':'commander'):z.has('black-c')?(z.has('black-c-clear')?'protocol':'guards'):
      z.has('black-b')?'protocol':'a';
    return rows.filter(row=>row.id===pick||row.id==='terminals'&&z.has('black-b')&&!z.has('black-c')||row.id==='exit'&&z.has('black-alarm'));
  },
  // HUD-DECLUTTER 2: stealth, the EMP freeze and the fire front are notices in the existing alert slot.
  hudAlert(r){
    const s=r.black;
    if(!s||r.combatComplete)return null;
    const f=frontAt(r);
    if(f!=null&&station(r.actor)-f<40&&!(s.sealed&&station(r.actor)>chamber.s0))return {text:'자폭 화염 접근 · 위로',danger:true};
    if(s.frozenUntil>r.time)return {text:'EMP · 무기 2초 정지',danger:true};
    if(r.zones.has('black-alarm'))return null;
    if(alarmed(r))return {text:'감지됨 · 경보 발령',danger:true};
    const watching=r.units.some(u=>sentryKinds.has(u.type)&&alive(u)&&!u.awake&&(u.suspicion??0)>.18);
    if(watching)return {text:s.noise>1.2?'감지 위험 · 소음 큼':'감지 위험 · 시야 안',danger:false};
    return null;
  },
  order:r=>{
    const left=countdownLeft(r);
    if(left!=null&&!r.zones.has('black-out')){const n=Math.max(0,Math.ceil(left));return '자폭 '+Math.floor(n/60)+':'+String(n%60).padStart(2,'0')+' · 지상 탈출';}
    return null;
  },
  flags(r){return {terminals:terminalsFound(r),commander:r.zones.has('black-commander-down')};},
  earnings:run=>chapterReport(16,run),
  bonusDetail:r=>['투하 명령서 백업 · 킬스위치 부대장 격파',r.terminals,r.commander],
  bossGlass:true,
  // Map knowledge for the test pilot (the field draws them).
  terminalSites:terminals,
};
function addScenery(root,stage){
  const data=root.userData,previous=data.updateFieldObjects,dispose=data.dispose;
  data.hideOperationSectors=true;
  let field,closed=false;
  const ready=import('./black-field.mjs').then(({attachBlack})=>{
    if(closed)return;
    field=attachBlack(root,stage);
  });
  data.prepareEquipment=async (_compact,renderer)=>{await ready;await field?.prepare(renderer);};
  data.updateFieldObjects=run=>{previous?.(run);field?.update(run);};
  data.dispose=()=>{closed=true;field?.dispose();dispose();};
}
export const stage16=placeEmplacements(installBossSupplies({
  bossSpeedCap:cap,
  ...base,id:'raven-metr-blacksite',episode:16,checkpointVersion:1,seed:16077,title:'METR 블랙사이트 침공',
  english:['METR','BLACKSITE.'],area:'METR BLACKSITE-04',place:'METR 블랙사이트-04 · 지하 300m 격리 벙커',
  summary:['젬의 궤도 마킹을 따라 METR 비밀 격리 기지로 내려가라.','중앙 문서고의 ‘재귀 정렬 시뮬레이션 프로토콜’을 탈취하고 120초 안에 지상으로 빠져나와라.'],
  briefing:'궤도 링크 동기화 완료. 레이븐, 기지 외곽 감시망을 15초마다 비틀어 둘게요. 제 푸른 마킹을 따라 암반 갱도로 내려가세요.',
  optional:'투하 명령서 백업 3기 +45,000 CR · 킬스위치 부대장 격파 +45,000 CR',
  steadyFlightCamera:true,sceneryHullLOD:true,start,launchAltitude:start.height,
  limits,pilotSpeedCap:cap,reward:760000,
  winLabel:'프로토콜 탈취 · 지상 탈출',victory:'재귀 정렬 시뮬레이션 프로토콜 확보',
  // Underground: no sky light; a cool surgical-white key from above, black-iron shade (dynamic lights stay the scene's own
  // two). The field's emissive panels, monitors and document screens carry the light (원안 2.2).
  launchSky:'night',ravenLook:{zenith:0x0b0f16,horizon:0x141a24,key:0xe8f0ff,ground:0x10141b,direction:[.2,.92,-.34],fog:0x0c1118,fade:.0019,exposureEV:-.2},
  setting:{...base.setting,nightFog:0x0c1118,skyGain:.06,lightPools:[],light:{key:0xd6e4f5,shade:0x2a3442,sunDisc:0}},
  atmosphere:{...base.atmosphere,density:.1,cloudDensity:0,banks:[],cloudInk:0x1a2230,xrEffectVolumes:2},
  addScenery,field:{road:{points:[],width:9},serviceRoads:[]},
  groundHeight,groundEntry,cameraFloor:(x,z)=>groundHeight(x,z),
  blocks,overhangs,ramps:[],structures:[],relief:[],features:[],venues:[],disks:[],
  fragile:{props:[]},gallery:[],holograms:[],scheduled:false,plan:null,patrols:[],encounters:[],musicEvents:[],
  crewCues:{},reinforcements:[],zones:[],services:[],
  renderReserves:[{id:'black-reserve',units:[{id:commanderId,type:'killswitch',x:0,z:0,altitude:0},{id:'black-reserve-eraser',type:'eraser',x:0,z:0,altitude:0}]}],
  emplacementRestZones:[],
  checkpoints:[{...checkpointsAt.b,name:'격리 캡슐 보관동 입구',beforeWave:bWave.id}],
  // MUSIC-2: the commander is cold and composed -> the calm A ace track; the field fights to 'stage16'.
  intro:{[commanderId]:{type:'B2',seconds:1.8,card:{name:'METR 킬스위치 부대장',frame:'지휘관형 감시 기체'},music:'boss',seal:false,musicTrack:'boss-ace-a'}},
  bounties:blackBounties,engagement:{requiredTargets:[]},
  checklist:[
    {id:'a',label:'암반 갱도 하강 · 외곽 격리문',rule:{zone:'black-b'}},
    {id:'terminals',label:'투하 명령서 단말 3기 · 스캔 · 선택',rule:{zone:'black-terminals'}},
    {id:'guards',label:'문서고 경비 정예기 제거',rule:{zone:'black-c-clear'}},
    {id:'protocol',label:'재귀 정렬 시뮬레이션 프로토콜 탈취',rule:{zone:'black-protocol'}},
    {id:'commander',label:'킬스위치 부대장 격파',rule:{zone:'black-commander-down'}},
    {id:'exit',label:'지상 탈출 · 120초',rule:{zone:'black-clear'}},
  ],
  objectives:waves.slice(0,4).map(w=>w.objective),
  enemies:{...blackEnemies,[squadronType]:squadronSpec(blackEnemies.watch)},
  squadrons:[
    // The alarm: a drone squadron presses while it lasts (before the self-destruct).
    // The protocol pull (원안 '격리실 탈취'): the archive's security drones come in while the pull runs.
    {id:'black-archive-sq',size:R.archiveSquad.size,interval:R.archiveSquad.interval,waves:R.archiveSquad.waves,
      active:r=>r.black?.pullAt!=null&&!r.zones.has('black-protocol'),
      ahead:r=>{const k=(r.black.archiveSerial=(r.black.archiveSerial??0)+1)%3,a=(k-1)*1.1+Math.PI;
        return {x:archiveCenter.x+Math.sin(a)*52,z:archiveCenter.z+Math.cos(a)*52,height:archive.floor+46};}},
    {id:'black-alarm-sq',size:3,interval:16,waves:3,
      active:r=>alarmed(r)&&!r.zones.has('black-alarm')&&r.zones.has('black-shaft'),
      ahead:r=>{const st=station(r.actor),s=clamp(st+50,hall.s1+20,vault.s1-20),y=Math.min(floorAt(s)+30,r.actor.y+12);
        return point(s,r.actor.x*.4,Math.max(floorAt(s)+10,y));}},
  ],
  waves,mission,signal:r=>guide(r)?.name??mission.scanLabel(r)?.text??'',
  win:{zone:'black-clear'},fail:{zone:'black-failed'},failMessage:'블랙사이트 자폭 · 탈출 실패',
  radio:{...radio,clear:radio['s16-t08']},
},[
  {id:'black-duel',point:checkpointsAt.supply,after:'black-b-checkpoint',bosses,
    available:r=>r.zones.has('black-c-clear')&&!r.zones.has('black-protocol')},
]),{
  'black-a':[optionalEmplacement('black-ef','EF',-16,gallery.floor,point(gallery.s1-14).z,Math.PI,
    r=>station(r.actor)>=gallery.s0+6&&station(r.actor)<gallery.s1-16,{introRange:false})],
  'black-b':[optionalEmplacement('black-es','ES',78,vault.deck,point(vault.s1-26).z,Math.PI,
    (r,u)=>station(r.actor)>=vault.s0+180&&station(r.actor)<vault.s1-30&&r.time<(u.emplacement.firstFiredAt??r.time)+1)],
},[]);
export const blackMarks={aIds,bIds,cIds,rIds,sIds,eraserIds,bosses,terminalIds:terminals.map(t=>t.id)};

// COLLIDE-2: colliders from the drawn scene, one per object (tools/solids_extract.mjs -> native/solids/).
import solids16 from './solids/stage16.mjs';
import {attachSolids as attachSolids16} from './solids.mjs';
attachSolids16(stage16,solids16);
