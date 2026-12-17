// S10-A chapter 10 · 가비지 소각로 강습 저지 (OP-10: INCINERATOR RAID).
// A burning data avenue (0~650) -> the broken Apex defence crossing where Gem and Sonnet join (650~1,050) ->
// the cooling-fountain plaza raid on C-01 (four joints, the furnace core, three phases) -> the wreck scan (METR).
// Decisions: brief S10-A (P-11 first-come phase 2, P-06 length, spec-type giant, wingman and part systems as data).
import {installBossSupplies} from './boss-supply.mjs';
import {placeEmplacements} from './chapter-emplacements.mjs';
import {stageList} from '../content/stages.mjs';
import {squadronSpec,squadronType} from '../engine/enemy-flight.mjs';
import {center,clamp,horizontal} from '../engine/space.mjs';
import {chapterReport} from './profile.mjs';
import {radio} from './stage.mjs';
import {radioEventBudget} from './radio.mjs';
import {bossArmorFor,openBoss} from './boss-combat.mjs';
import {giantAfterHit,giantDamage,hurtBody,isPart,placeParts} from './giant-parts.mjs';
import {flyWingmen,joinWingmen,wingDamage,wingState,wingSurvived} from './wingmen.mjs';
import {barricades,batteries,blocks,bodyTop,c01Body,c01Start,cap,checkpointsAt,gemPost,joinPoint,limits,onBack,plaza,plazaRange,
  point,scanRadius,scanSeconds,sonnetPost,start,station} from './plaza-layout.mjs';
import {advancePhase,alive,bodyImpact,c01Giant,c01Id,c01Pilot,contact,dronePilot,fitTurret,gemId,partNames,plazaEnemies,raid,
  say,sonnetId,stormImpact,townGoal,townStart,turretSpecs,wingPick,wingmen} from './plaza-combat.mjs';
import {wingAlive} from './wingmen.mjs';
import {freshPose,hullContact,hullWalls,poseHull,solvePose} from './c01-hull.mjs';

const base=stageList.find(s=>s.setting?.style==='tidal');
const spawn=(type,id,s,x,height,extra={})=>{const p=point(s,x,height);return {id,type,x:p.x,y:height,z:p.z,altitude:height,home:{x:p.x,y:height,z:p.z},...extra};};
const flight=(id,name,s,when,units)=>({id,site:{...point(s,0,0),name},objective:name,when,units});
// Zone A: twelve drones along the avenue (원안 '소각 드론 12기'), each waking as the pilot comes within 210 m.
const aDrones=[[96,-14,18],[128,16,24],[176,-22,30],[238,8,22],[286,-26,36],[340,20,26],[392,-10,40],[430,26,32],
  [488,-20,24],[532,12,44],[584,-6,30],[626,22,36]].map(([s,x,h],i)=>spawn('drone','plaza-a-drone-'+(i+1),s,x,h,{groupIndex:i}));
// Zone B: eight drones press the pod line (원안 '적 드론 8기 제거 시 합류').
const bDrones=[[742,-20,20],[768,22,28],[796,-8,34],[826,28,22],[856,-28,30],[874,8,40],[952,-24,26],[988,16,34]]
  .map(([s,x,h],i)=>spawn('drone','plaza-b-drone-'+(i+1),s,x,h,{groupIndex:i,wakeRange:260}));
const allyUnits=wingmen.map(d=>({id:d.id,type:d.type,x:d.post.x,z:d.post.z,y:d.post.height,altitude:d.post.height,faction:'ally',
  home:{x:d.post.x,y:d.post.height,z:d.post.z},wingman:d.id}));
const bossSpawn=spawn('spider',c01Id,c01Start.s,c01Start.x,0);
const partSpawns=c01Giant.parts.map(p=>({id:p.id,type:p.id,x:bossSpawn.x,z:bossSpawn.z,y:0,altitude:0,home:{...bossSpawn.home},giantPart:p.id}));
const aWave=flight('plaza-a','화염 시가지 접근로',0,{start:true},aDrones);
const allyWave=flight('plaza-allies','외곽 방어선 합류 지점',905,{start:true},allyUnits);
// The crossing wakes once the avenue is swept (원안 A '소탕' → B): the pilot cannot fly past A's craft and batteries.
const bWave=flight('plaza-b','외곽 방어선 합류 지점',650,{zone:'plaza-b-open'},bDrones);
const bossWave=flight('plaza-c01','중앙 냉각 광장',1325,{zone:'plaza-duel'},[bossSpawn,...partSpawns]);
const waves=[aWave,allyWave,bWave,bossWave];
const dropUnits=Array.from({length:8},(_,i)=>({id:'plaza-drop-'+(i+1),type:'drone'}));
// 원안 '호위 소각 드론' (수당 최대 +50,000, 소네트가 어그로를 끈다): C-01 launches three escorts every 45 s while
// fewer than four fly. Ids repeat per sortie (plaza-escort-N), so a resume clears them from the defeat ledger.
const escort={every:45,count:3,cap:4,first:20};
const escortIds=Array.from({length:40},(_,i)=>'plaza-escort-'+(i+1));
const aIds=aDrones.map(u=>u.id),bIds=bDrones.map(u=>u.id);
const aBatteries=batteries.filter(b=>station(b.z)<650).map(b=>b.id),bBatteries=batteries.filter(b=>station(b.z)>=650).map(b=>b.id);
const partIds=c01Giant.parts.map(p=>p.id);

const mark=(r,id,pos=center(r.actor))=>{
  if(r.zones.has(id))return false;
  r.zones.add(id);r.emit('zone',{id,pos});return true;
};
const deadCount=(r,ids)=>ids.filter(id=>r.priorDefeats.has(id)||contact(r,id)?.hp===0).length;
// P-06 avenue length: three six-craft drone squadrons press the avenue (engine squadron rule, 8·9장 같은 규격).
const aWaves=3;
const squadronsSpent=(r,id,waves)=>{const st=r.squadrons?.get(id);return Boolean(st&&st.serial>=waves&&!st.pending&&
  !r.units.some(u=>u.squadron===id&&u.hp>0&&!u.departed));};
// Part AP follows the body's AP budget (registry bossBalance length): 7,500 x length per joint.
function fitParts(r){
  const u=contact(r,c01Id);
  if(!u)return;
  const k=u.maxHp/plazaEnemies.spider.hp;
  for(const p of c01Giant.parts){
    const v=contact(r,p.id);
    if(!v||v.giantScale===k||p.kind!=='joint')continue;
    const max=Math.round(p.hp*k),ratio=v.maxHp>0?v.hp/v.maxHp:1;
    v.maxHp=max;v.hp=v.hp>0?Math.max(1,Math.round(ratio*max)):0;v.giantScale=k;
  }
}
function beginDuel(r,u){
  const s=r.plaza;
  s.duelAt=r.time;u.raidNext=r.time+3.2;u.raidPhase=u.bossPhase=1;
  r.emit('raidDuel',{id:u.id,pos:center(u)});
}
function phaseChange(r,u,{phase,cause}){
  const s=r.plaza;
  if(phase>=2&&s.phase2At==null){
    // Hit-stop on the body only (no invulnerability), the crouch, the hatch, and the drop (원안 드론 8기 투하).
    s.phase2At=r.time;s.phase2Cause=cause;u.recoil=Math.max(u.recoil??0,raid.hitStop);u.raidAttack=null;u.raidStorm=null;
    u.crouchFrom=r.time;u.raidNext=r.time+raid.crouchSeconds+1.6;
    const a=r.actor;
    r.spawnFlight({id:'plaza-drop',units:dropUnits.map((d,i)=>{
      const yaw=i/8*Math.PI*2,p={x:clamp(a.x+Math.sin(yaw)*48,-limits.x+10,limits.x-10),z:a.z-Math.cos(yaw)*48};
      return {...d,x:p.x,z:p.z,altitude:72,y:72,home:{x:p.x,y:34,z:p.z},dropped:true,groupIndex:i};
    })});
    r.emit('raidDrop',{count:8,pos:center(a)});
    say(r,6);
  }
  if(phase>=3&&s.phase3At==null){
    s.phase3At=r.time;s.stormAt=r.time+1.0;u.raidNext=Math.min(u.raidNext??Infinity,r.time+1.0);
    say(r,8);
  }
}
function launchEscorts(r,u){
  const s=r.plaza;
  s.escortAt??=s.duelAt+escort.first;
  if(r.time<s.escortAt||u.stagger>0)return;
  s.escortAt=r.time+escort.every;
  const live=r.units.filter(v=>v.id.startsWith('plaza-escort-')&&alive(v)).length;
  const n=Math.min(escort.count,escort.cap-live);
  if(n<=0)return;
  const units=[];
  for(let i=0;i<n;i++){
    const id=escortIds[s.escorts=(s.escorts??0)]??null;if(!id)break;s.escorts++;
    const yaw=u.yaw+(i-(n-1)/2)*.9,p={x:u.x+Math.sin(yaw)*24,z:u.z-Math.cos(yaw)*24};
    units.push({id,type:'drone',x:p.x,z:p.z,altitude:46,y:46,home:{x:p.x,y:30,z:p.z},dropped:true,groupIndex:i});
  }
  if(!units.length)return;
  r.spawnFlight({id:'plaza-escorts',units});
  r.emit('raidEscorts',{id:u.id,count:units.length,pos:center(u)});
}
function jointBroken(r,u,p){
  r.emit('raidJointBroken',{id:p.id,boss:u.id,pos:center(contact(r,p.id)??u)});
  u.raidAttack=null;u.raidStorm=null;u.impact=0;
  u.stagger=Math.max(u.stagger,raid.breakStagger);
  openBoss(r,u,'acs',raid.breakStagger);
  r.emit('stagger',{id:u.id,pos:center(u),part:p.id});
}
function guide(r){
  const a=r.actor,st=station(a.z),z=r.zones;
  if(!z.has('plaza-allies')){
    // Avenue first (drones and batteries), then the crossing's eight.
    const pool=z.has('plaza-a-clear')?bIds:[...aIds,...aBatteries];
    const foe=r.units.filter(u=>(pool.includes(u.id)||!z.has('plaza-a-clear')&&u.squadron==='plaza-a')&&alive(u)).sort((l,q)=>horizontal(l,a)-horizontal(q,a))[0];
    if(foe&&(!z.has('plaza-a-clear')||horizontal(foe,a)<260))return {...foe,height:foe.y+(foe.emplacement?2:0),name:foe.spec.name,radius:12,id:foe.id};
    // Avenue squadrons still to come: hold on the avenue where the pilot is (they fly in ahead).
    if(!z.has('plaza-a-clear'))return {...point(clamp(st,90,640),0,16),height:16,name:'화염 시가지 접근로',radius:30};
    return {...joinPoint,height:0,name:'외곽 방어선 합류 지점',radius:24};
  }
  if(!z.has('plaza-duel'))return {...point(plaza.entry+24,0,0),height:0,name:'중앙 냉각 광장',radius:30};
  if(!z.has('plaza-c01-down'))return null;
  const w=r.plaza.wreck;
  if(w&&!z.has('plaza-scanned'))return {...w,height:w.y,name:'C-01 잔해',radius:scanRadius};
  return null;
}
function update(r,dt){
  const s=r.plaza,a=r.actor,st=station(a.z),z=r.zones;
  for(const u of r.units)fitTurret(r,u);
  fitParts(r);
  flyWingmen(r,wingmen,dt,{pick:wingPick});
  placeParts(r,c01Giant);
  if(st>=520)mark(r,'plaza-b-approach');
  if(st>=650)mark(r,'plaza-b');
  if(r.waves.has(aWave.id)&&deadCount(r,aIds)===aIds.length&&deadCount(r,aBatteries)===aBatteries.length&&squadronsSpent(r,'plaza-a',aWaves))mark(r,'plaza-a-clear');
  if(z.has('plaza-a-clear')&&z.has('plaza-b'))mark(r,'plaza-b-open');
  // Zone B: the eighth drone down brings Gem and Sonnet over (T-02, T-03 chained) and opens the supply.
  if(r.waves.has(bWave.id)&&deadCount(r,bIds)===bIds.length&&mark(r,'plaza-allies')){
    joinWingmen(r,wingmen);s.joinAt=r.time;say(r,2);
  }
  // The raid opens at the plaza once the joining exchange (T-02, T-03) is over, so T-04 lands on the entry (R-12).
  if(z.has('plaza-allies')&&!z.has('plaza-duel')&&(s.radioDone??0)>=3&&st>=plaza.entry&&plazaRange(a)<plaza.duel&&mark(r,'plaza-duel'))say(r,4);
  const u=contact(r,c01Id);
  // The body's standable back reads the live boss through the stage (supportHeight runs with the stage as `this`).
  r.stage.c01Body=u??null;
  for(const [zone,held] of [['plaza-town-held',s.town>=townGoal],['plaza-allies-held',wingState(r).joined&&wingSurvived(r,wingmen)]])
    if(held)z.add(zone);else z.delete(zone);
  if(u&&alive(u)){
    if(s.duelAt==null&&(!u.intro||u.intro.ended))beginDuel(r,u);
    if(s.duelAt!=null){
      launchEscorts(r,u);
      const change=advancePhase(r,u);
      if(change)phaseChange(r,u,change);
      // 원안 T-08: Gem's orbital laser tears the shell during the charge (her share of the core ACS).
      if(u.raidStorm&&wingAlive(contact(r,gemId))){u.raidStorm.gemLaser=true;stormImpact(r,u,raid.storm.gem*u.maxHp*dt);}
    }
  }
  trackHull(r,u);
  // The wreck scan (T-10): hold inside the scan radius at the burnt armour.
  if(z.has('plaza-c01-down')&&!z.has('plaza-scanned')&&s.wreck){
    // The scan reads once Sonnet's cheer (T-09) is over, so T-10 lands on the scan (R-12).
    const near=horizontal(a,s.wreck)<scanRadius&&a.y<s.wreck.y+40&&(s.radioDone??0)>=9;
    s.scan=near?(s.scan??0)+dt:Math.max(0,(s.scan??0)-dt*2);
    if(s.scan>=scanSeconds&&mark(r,'plaza-scanned',s.wreck)){r.emit('raidScan',{pos:s.wreck});mark(r,'plaza-clear',s.wreck);}
  }
  r.progress();
}
// S10-POLISH: the drawn pose of C-01 (live body, then the collapsed wreck) as the renderer builds it: same foot targets,
// same leg solver (c01-hull.mjs), so the legs and the body hull are solid where they are drawn.
function trackHull(r,u){
  const s=r.plaza,a=r.actor;
  const live=u&&alive(u);
  s.pose??=freshPose();
  const broken=new Set(c01Giant.parts.filter(q=>q.leg&&(contact(r,q.id)?.giantBroken||!live)).map(q=>q.leg));
  const front=['L1','R1'].filter(l=>broken.has(l)).length+(live?0:2);
  let body;
  if(live){
    body={x:u.x,y:u.y,z:u.z,yaw:u.yaw,gait:u.gait??0,crouch:u.crouch??0,pitch:front*.07};
    solvePose(s.pose,body,{walking:s.poseGait!=null&&Math.abs((u.gait??0)-s.poseGait)>1e-4,limp:broken});
    s.poseGait=u.gait??0;
  }else if(s.wreck){
    const collapse=Math.min(1,(r.time-(s.downAt??r.time))/2.2);
    body={x:s.wreck.x,y:0,z:s.wreck.z,yaw:s.wreck.yaw??0,gait:s.poseGait??0,crouch:13+9*collapse,pitch:front*.07+collapse*.16};
    solvePose(s.pose,body,{walking:false,limp:broken});
  }else{
    // Before the raid the renderer draws C-01 asleep at the fountain (plaza-field `dormant`): solid there as well.
    body={x:c01Start.x,y:0,z:c01Start.z,yaw:0,gait:0,crouch:0,pitch:0};
    if(!s.dormantSolved){for(let i=0;i<4;i++)solvePose(s.pose,body);s.dormantSolved=true;}
  }
  s.hull=poseHull(s.pose,body);
  // The chase camera's walls (render reads r.stage.cameraWalls): the arm roots are the frame's head and the raised root.
  const pivots=[{x:a.x,y:a.y+Math.max(a.center,3.15),z:a.z},{x:a.x,y:a.y+Math.max(2*a.center,4.9)+.9,z:a.z}];
  r.stage.cameraWalls=hullWalls(s.hull,a,pivots,s.walls??=[]);
}
// The body is solid to the pilot (thorax and abdomen); the back is a standable top (원안 '등 위 탑승').
// S10-POLISH: the legs and the drawn body boxes (head, furnace flanks, stacks) push the pilot out too, live and wrecked.
function restoreDrive(r){
  const a=r.actor,u=contact(r,c01Id);
  if(u&&alive(u)){
    const top=bodyTop(u),bottom=top-14;
    if(a.y<top-.35&&a.y+2*a.center>bottom&&onBack(a,u)){
      const dx=a.x-u.x,dz=a.z-u.z,d=Math.hypot(dx,dz)||1;
      const out=Math.max(c01Body.back.length,c01Body.back.width)+a.radius*.64;
      a.x=u.x+dx/d*out;a.z=u.z+dz/d*out;
    }
  }
  const hull=r.plaza.hull;
  // ACT2-FINAL (A-03): the shove counts as the pilot's travel. The tick origin no longer moves with it, so the pilot
  // speed cap (combat.mjs, 43.40 m/s) holds the whole tick. The shove goes first: the pilot's own motion of the tick
  // gives way to it (a leg faster than the cap spreads its shove over the next ticks).
  const o=a.tickOrigin,own=o&&{x:a.x-o.x,y:a.y-o.y,z:a.z-o.z},shove={x:0,y:0,z:0};
  if(hull)for(let pass=0;pass<3;pass++){
    // The plaza floor is flat at 0 (groundHeight): a push down never takes the feet below it.
    const hit=hullContact(hull,a.x,a.z,a.y+.4,a.y+2*a.center,hullPad(a),{floor:.4});
    if(!hit)break;
    const dy=hit.push[1]?Math.max(0,a.y+hit.push[1])-a.y:0;
    a.x+=hit.push[0];a.z+=hit.push[2];a.y+=dy;
    shove.x+=hit.push[0];shove.y+=dy;shove.z+=hit.push[2];
    if(dy>0&&a.vy<0||dy<0&&a.vy>0)a.vy=0;
  }
  const limit=r.stage.pilotSpeedCap*r.lockStep;
  if(own&&limit>0&&(shove.x||shove.y||shove.z)){
    const total=Math.hypot(own.x+shove.x,own.y+shove.y,own.z+shove.z);
    if(total>limit){
      // Largest k in [0,1] with |k·own + shove| <= limit; k 0 when the shove alone is over.
      const aa=own.x*own.x+own.y*own.y+own.z*own.z,bb=2*(own.x*shove.x+own.y*shove.y+own.z*shove.z);
      const cc=shove.x*shove.x+shove.y*shove.y+shove.z*shove.z-limit*limit,disc=bb*bb-4*aa*cc;
      const k=cc>=0||aa<1e-12?0:Math.max(0,Math.min(1,(-bb+Math.sqrt(Math.max(0,disc)))/(2*aa)));
      a.x=o.x+k*own.x+shove.x;a.y=Math.max(0,o.y+k*own.y+shove.y);a.z=o.z+k*own.z+shove.z;
      // The pilot gave up part of its own motion: resolve the hull again from where it now stands.
      for(let pass=0;pass<3;pass++){
        const hit=hullContact(hull,a.x,a.z,a.y+.4,a.y+2*a.center,hullPad(a),{floor:.4});
        if(!hit)break;
        a.x+=hit.push[0];a.z+=hit.push[2];a.y=Math.max(0,a.y+hit.push[1]);
      }
      // A limb faster than the cap still keeps the cockpit out of the hull; the measurement sees that tick as it is.
      const d=Math.hypot(a.x-o.x,a.y-o.y,a.z-o.z);
      if(d>limit){const f=1-limit/d;o.x+=(a.x-o.x)*f;o.y+=(a.y-o.y)*f;o.z+=(a.z-o.z)*f;}
    }
  }
  if(!u||!alive(u))return;
  if(r.plaza.duelAt!=null&&!r.combatComplete){
    const d=plazaRange(a),max=plaza.duel+12;
    if(d>max){a.x=plaza.x+(a.x-plaza.x)*max/d;a.z=plaza.z+(a.z-plaza.z)*max/d;}
  }
}
// The pilot's hull margin against C-01: the frame's own radius (the cockpit stays outside the drawn legs).
export const hullPad=a=>Math.max(1.6,a.radius*.8);
function fieldEvent(r,type,e){
  const s=r.plaza;
  if(!s)return;
  if(type==='spawn'){
    const u=contact(r,e.id);
    if(u)fitTurret(r,u);
  }
  if(type==='destroy'){
    const u=contact(r,e.id);
    if(!u)return;
    if(u.id===c01Id){
      s.downAt=r.time;s.wreck={x:u.x,z:u.z,y:10,yaw:u.yaw};
      for(const v of r.units)if(v.hp>0&&!v.departed&&v.faction!=='ally'&&!partIds.includes(v.id))v.departed=true;
      r.emit('raidDown',{id:u.id,pos:center(u)});
      mark(r,'plaza-c01-down',center(u));
      say(r,9);
    }
  }
}
const raidState=['radioDone','town','turn','joinAt','duelAt','phase2At','phase2Cause','phase3At','stormAt','escortAt','escorts',
  'marks','marked','casts','downAt','wreck','stormsBroken','t01At'];
const mission={
  scanner:true,liveLaunch:true,fieldRadio:false,pagedRadio:true,liveRadioDuration:true,radioGap:.62,immediateRadioClear:true,
  chainOf:{'s10-t03':'raven-s10-t02','s10-t11':'raven-s10-t10','s10-t12':'raven-s10-t11'},
  closingRadio:['s10-t10'],endingRadio:['s10-t11','s10-t12'],
  pilot(r,u,dt){
    if(u.faction==='ally'||isPart(c01Giant,u)){u.vx=u.vy=u.vz=0;return true;}
    if(u.type==='spider')return c01Pilot(r,u,dt);
    if(u.type==='drone'){dronePilot(r,u,dt,wingmen);return true;}
    return false;
  },
  update,guide,contact:guide,event:fieldEvent,afterMove:restoreDrive,
  damage(r,v,damage,ctx){
    const w=wingDamage(r,wingmen,v,damage,ctx.by);
    if(w!=null)return w;
    if(v.id!==c01Id&&!isPart(c01Giant,v))return damage;
    let d=giantDamage(r,c01Giant,v,damage,ctx);
    // C-01's attribute armour (bossArmor row) on part hits too; the body gets it in the shared boss hit path.
    if(ctx.by==='player'&&v.id!==c01Id&&!r.giantPassThrough){
      const body=contact(r,c01Id),armor=body&&bossArmorFor(body,r.frame.weapons[ctx.swing?.slot]?.part);
      if(armor)d*=armor.damage;
    }
    return d;
  },
  afterHit(r,v,before,ctx){
    if(v.id===c01Id){stormImpact(r,v,before-v.hp);return;}
    if(!isPart(c01Giant,v))return;
    const core=v.id==='raid-c01-core';
    giantAfterHit(r,c01Giant,v,before,{
      bodyDamage:(u,lost)=>{hurtBody(r,u,lost,ctx.source);stormImpact(r,u,lost);bodyImpact(r,u,lost*(core?.15:.08));},
      broken:(u,p)=>jointBroken(r,u,p),
    });
  },
  clearPresentationReady:r=>(r.plaza.radioDone??0)>=12,
  radioStarted(r,call){
    switch(call.key){
      case 's10-t01':r.plaza.t01At=r.time;break;
      case 's10-t02':say(r,3);break;
      case 's10-t10':say(r,11);break;
      case 's10-t11':say(r,12);break;
    }
  },
  radioFinished(r,call){
    if(!call.key.startsWith('s10-t'))return;
    r.plaza.radioDone=Math.max(r.plaza.radioDone??0,Number(call.key.slice(-2)));
  },
  // ACT2-FINAL (F-53): the raid state carried by the phase-2, phase-3 and C-01-down anchors (boss-supply `steps`).
  checkpointState:r=>({plaza:Object.fromEntries(raidState.filter(k=>r.plaza[k]!=null).map(k=>[k,r.plaza[k]])),
    wing:{abilities:wingState(r).abilities,retreated:[...wingState(r).retreated]}}),
  resumeState(r,state){
    Object.assign(r.plaza,state.plaza);
    const w=wingState(r);Object.assign(w.abilities,state.wing?.abilities);for(const id of state.wing?.retreated??[])w.retreated.add(id);
    // Takes already offered do not play again, so the gates that wait on them read them as heard.
    for(const key of r.comms.scheduled){const m=/s10-t(\d\d)$/.exec(key);if(m)r.plaza.radioDone=Math.max(r.plaza.radioDone??0,Number(m[1]));}
  },
  init(r,record){
    const id=record?.anchor.id;
    const later={'plaza-b-checkpoint':['plaza-allies','plaza-duel','plaza-c01-down','plaza-scanned','plaza-clear'],
      'plaza-c01-supply':['plaza-duel','plaza-c01-down','plaza-scanned','plaza-clear']};
    for(const zone of later[id]??[])r.zones.delete(zone);
    // A resume rebuilds the raid whole: broken joints and the dropped drones come back with the boss.
    if(record)for(const pid of [...partIds,c01Id,...dropUnits.map(d=>d.id),...escortIds])r.priorDefeats.delete(pid);
    r.stage={...r.stage,blocks:[...r.stage.blocks]};
    r.plaza={radioDone:0,town:townStart,turn:0};
    const w=wingState(r);
    for(const def of wingmen){const v=contact(r,def.id);if(v&&(v.departing||v.departed))w.retreated.add(def.id);}
    // A resume past the join already heard T-01~T-03 (the raid gate reads radioDone).
    if(r.zones.has('plaza-allies')){joinWingmen(r,wingmen);r.plaza.joinAt=r.time;r.plaza.radioDone=3;}
    else if(record)r.plaza.radioDone=1;
    if(!record)say(r,1);
  },
  interaction:()=>null,
  // Allies carry the existing world marker (ring + flare) in the allied teal; no new HUD element.
  marker:u=>u.faction==='ally'&&!u.departing?{color:0x5eead4}:null,
  quietWorldCue:e=>e.type==='zone',
  warning(r){
    const attack=contact(r,c01Id)?.raidAttack;
    return attack?raid[attack.kind].name:'';
  },
  scanLabel(r){
    const s=r.plaza;
    if(r.combatComplete||!r.zones.has('plaza-c01-down')||r.zones.has('plaza-scanned')||!(s?.scan>0))return null;
    return {text:'C-01 잔해 스캔',color:'#7fe3d4',meter:s.scan/scanSeconds};
  },
  hudChecklist(r,rows){
    const z=r.zones;
    const pick=!z.has('plaza-allies')?(station(r.actor.z)<650?'a':'b'):!z.has('plaza-c01-down')?'c01':'scan';
    return rows.filter(row=>row.id===pick||row.id==='town'&&r.plaza?.duelAt!=null||row.id==='allies'&&z.has('plaza-allies'));
  },
  flags(r){
    return {town:(r.plaza?.town??townStart)>=townGoal,allies:wingState(r).joined&&wingSurvived(r,wingmen)};
  },
  earnings:run=>chapterReport(10,run),
  bonusDetail:r=>['데이터 타운 방어율 70% · 젬·소네트 생존',r.town,r.allies],
  bossGlass:true,
};
function addScenery(root,stage){
  const data=root.userData,previous=data.updateFieldObjects,dispose=data.dispose;
  data.hideOperationSectors=true;
  let field,closed=false;
  const ready=import('./plaza-field.mjs').then(({attachPlaza})=>{
    if(closed)return;
    field=attachPlaza(root,stage);
  });
  data.prepareEquipment=async (_compact,renderer)=>{await ready;await field?.prepare(renderer);};
  data.updateFieldObjects=run=>{previous?.(run);field?.update(run);};
  data.dispose=()=>{closed=true;field?.dispose();dispose();};
}
const turret=(m,activeWhen)=>({id:m.id,type:m.kind,x:m.x,z:m.z,altitude:m.top,
  emplacement:{yaw:Math.PI,activeWhen,plazaRole:m.kind,optionalReward:0}});
const partTypes=Object.fromEntries(c01Giant.parts.map(p=>[p.id,{...plazaEnemies[p.kind],name:partNames[p.id],radius:p.radius}]));
export const stage10=placeEmplacements(installBossSupplies({
  bossSpeedCap:cap,
  ...base,id:'raven-incinerator-raid',episode:10,checkpointVersion:1,seed:10477,title:'가비지 소각로 강습 저지',
  english:['INCINERATOR','RAID.'],area:'APEX OUTER DATA TOWN',place:'아펙스 외곽 · 알파-7 데이터 타운',
  summary:['C-01의 행방을 추적해 합류 지점으로 이동하라.','젬·소네트와 공동 토벌에 대비하라.'],
  briefing:'국경을 습격한 C-01의 행방이 확인됐다. 합류 지점으로 이동해 공동 토벌에 대비하라.',
  optional:'데이터 타운 방어율 70% +45,000 CR · 젬·소네트 전원 생존 +35,000 CR',
  steadyFlightCamera:true,sceneryHullLOD:true,start,launchAltitude:0,wingmen:true,
  // Allied frames wear a teal/blue rim (red stays for danger; the vivace rim would turn crimson).
  rimColors:{stella:0x7cc8ff,vivace:0x86f0c8},
  limits,pilotSpeedCap:cap,reward:520000,
  winLabel:'C-01 잔해 스캔',victory:'C-01 격파 · METR 각인 확인',
  launchSky:'dusk',ravenLook:{zenith:0x161012,horizon:0x5a271a,key:0xd8a285,ground:0x120e0d,direction:[-.42,.34,.84],fog:0x2e1e1a,fade:.0017},
  setting:{...base.setting,nightFog:0x2e1e1a,skyGain:.4,lightPools:[],light:{key:0xd8a285,shade:0x3a2a26,sunDisc:0xffa25c}},
  atmosphere:{...base.atmosphere,density:.18,cloudDensity:0,banks:[],cloudInk:0x3a2622,xrEffectVolumes:2},
  addScenery,field:{road:{points:[],width:9},serviceRoads:[]},
  groundHeight:()=>0,cameraFloor:()=>0,
  supportHeight(body){
    const u=this.c01Body;
    return u&&u.hp>0&&!u.departed&&body!==u&&onBack(body,u)&&body.y>=bodyTop(u)-.6?bodyTop(u):0;
  },
  blocks,overhangs:[],ramps:[],structures:[],relief:[],features:[],venues:[],disks:[],
  fragile:{props:[]},gallery:[],holograms:[],scheduled:false,plan:null,patrols:[],encounters:[],musicEvents:[],
  crewCues:{},reinforcements:[],zones:[],services:[],renderReserves:[{id:'plaza-drop',units:[...dropUnits,...escortIds.slice(0,6).map(id=>({id,type:'drone'}))].map(d=>({...d,x:0,z:0,altitude:0}))}],
  emplacementRestZones:[{...checkpointsAt.supply,radius:24,verticalRange:20}],
  checkpoints:[{...checkpointsAt.b,name:'외곽 방어선 합류 지점',beforeWave:bWave.id}],
  intro:{[c01Id]:{type:'B3',seconds:3,card:{name:plazaEnemies.spider.name},music:'boss',seal:false}},
  bounties:{drone:2200,spider:0,gem:0,sonnet:0,...Object.fromEntries(partIds.map(id=>[id,0]))},engagement:{requiredTargets:[]},
  checklist:[
    {id:'a',label:'미확인 소각 드론 · 자동 폐기 포대 소탕',rule:{zone:'plaza-a-clear'}},
    {id:'b',label:'소각 드론 8기 격파 · 젬·소네트 합류',rule:{zone:'plaza-allies'}},
    {id:'c01',label:'C-01 가비지 소각로 스파이더 격파',rule:{zone:'plaza-c01-down'}},
    {id:'scan',label:'C-01 잔해 스캔',rule:{zone:'plaza-scanned'}},
    {id:'town',label:'데이터 타운 방어율 70% 이상 · 선택',rule:{zone:'plaza-town-held'}},
    {id:'allies',label:'젬·소네트 전원 생존 · 선택',rule:{zone:'plaza-allies-held'}},
  ],
  objectives:waves.map(w=>w.objective),
  enemies:{...plazaEnemies,...partTypes,[squadronType]:squadronSpec(plazaEnemies.drone)},
  squadrons:[
    {id:'plaza-a',size:6,interval:16,waves:aWaves,
      // Until the avenue is swept the squadrons keep coming, also past 650 m (a pilot who rushes ahead meets them there).
      active:r=>station(r.actor.z)>=90&&!r.zones.has('plaza-a-clear')&&(r.plaza?.radioDone??0)>=1,
      ahead:r=>point(clamp(station(r.actor.z)+80,120,1000),r.actor.x*.5,Math.max(16,r.actor.y))},
  ],
  waves,mission,signal:r=>guide(r)?.name??'',
  win:{zone:'plaza-clear'},radio:{...radio,clear:radio['s10-t10']},
},[
  {id:'plaza-c01',point:checkpointsAt.supply,after:'plaza-b-checkpoint',bosses:[c01Id],
    available:r=>r.zones.has('plaza-allies')&&!r.zones.has('plaza-c01-down'),
    // ACT2-FINAL (F-53): the raid runs 6~7 minutes (원안 10분), so phases 2 and 3 and C-01's fall leave checkpoints too.
    // They resume at the plaza entry (inside the duel ring; the supply lies 381 m out, past the ring's 258 m).
    steps:{phases:[2,3],down:true,resume:{...point(1110,0,0),yaw:0}}},
]),{},[
  {id:'plaza-batteries-a',when:{start:true},units:batteries.filter(b=>aBatteries.includes(b.id)).map(m=>turret(m,r=>station(r.actor.z)<700))},
  {id:'plaza-batteries-b',when:{zone:'plaza-b-approach'},units:batteries.filter(b=>bBatteries.includes(b.id)).map(m=>turret(m,r=>!r.zones.has('plaza-duel')))},
]);
export const plazaMarks={aIds,bIds,partIds,radioEventBudget,turretSpecs,gemPost,sonnetPost,barricades};

// COLLIDE-2: colliders from the drawn scene, one per object (tools/solids_extract.mjs -> native/solids/).
import solids10 from './solids/stage10.mjs';
import {attachSolids as attachSolids10} from './solids.mjs';
attachSolids10(stage10,solids10);
