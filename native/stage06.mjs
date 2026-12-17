import {optionalEmplacement,placeEmplacements} from './chapter-emplacements.mjs';
import {arenaStage as buildDuel} from './arena-venue.mjs';
import {installBossSupplies} from './boss-supply.mjs';
import {enemies,stageList} from '../content/stages.mjs';
import {at,bearing,center,clamp,distance,horizontal,moveBody,touchSolids,unit,wrap} from '../engine/space.mjs';
import {cutAssault,enemySpeed} from '../engine/assault-drive.mjs';
import {flyEnemy,updateVolley} from '../engine/enemy-flight.mjs';
import {cancelCommitments} from '../engine/firing-stance.mjs';
import {collectThreats} from '../engine/threats.mjs';
import {borderEdgeAlert} from './border-hud.mjs';
import {borderReport} from './profile.mjs';
import {radio} from './stage.mjs';
import {advanceCollapse,bannerHeight,bannerStations,bannerTerminal,bannerWidth,borderCover,borderHeight,borderPoint,chunkIndex,closedGate,
  collapseStations,collapseWarning,exitHalfWidth,exitLine,fallDepth,ground,groundEntry,incineratorMotion,observation,plaza,rearGate,ridgeHeight,rockBottom,
  runwayCount,runwayIndex,runwayPitch,runwayStart,station,zoneStart} from './border-layout.mjs';

const tidal=stageList.find(s=>s.setting?.style==='tidal');
const boss={patterns:{},phases:[{at:1,rotation:[]}]};
export const borderRules={
  shield:{frontCos:.5,damage:.15,retreatAP:6320,interferenceSeconds:.6},
  escape:{seconds:41.4,pace:32.5,checkpointSeconds:29.4,chaseSpeed:50,firstBeam:.45,warning:2.15,sweep:.82,damage:2600,impact:540,
    beamCycle:5.8,beamWidth:6.5,beamDepth:17,beamHeight:4.8,driveShock:8.2,
    dropSeconds:2.8,filmSeconds:4.05,dropRange:278,closeRange:137},
};
const {shield,escape}=borderRules;
const duoCutSeconds=1.45,escapeObjective='탈출 · 활주로 출구';
const types={
  cookie:{...enemies.drone,model:'field-9',name:'쿠키 동의 배너 드론',hp:820,stability:240,speed:22,range:48,
    cycle:3.1,volley:{damage:40,impact:35,count:1,reach:123,speed:64,windup:.58}},
  spell:{...enemies.spam,model:'field-10',emplacementKind:'EL',name:'맞춤법 검사기',hp:2100,stability:680,speed:0,range:58,
    cycle:4.3,volley:{damage:195,impact:142,count:1,reach:156,speed:210,windup:1.05,ray:true}},
  terminal:{...enemies.spam,model:'observatory-relay',name:'쿠키 검문 단말',hp:1500,stability:1e8,speed:0,center:2.0,radius:2.2},
  mistral:{...enemies.spam,model:'rival-mistral',name:'미스트랄 · 르 프티 시로코',boss,hp:11200,stability:1580,
    center:3.8,radius:4.4,speed:39,range:25,manualPaint:0x3b82f6,markerColor:0x82cbf0,staggerDuration:2.55},
  hyperclova:{...enemies.spam,model:'rival-hyperclova',name:'하이퍼클로바 · 그린 소버린',boss,hp:15800,stability:2250,
    center:4.55,radius:5.6,speed:25,range:60,manualPaint:0x10b981,markerColor:0x8de1c0,retreatAP:shield.retreatAP,staggerDuration:2.75},
  incinerator:{...enemies.spam,model:'c01',fieldModel:true,name:'C-01 가비지 소각로 스파이더',boss,
    hp:99999,stability:1e8,center:36,radius:37,speed:22,range:275,rearWarning:true,untargetable:true,elite:false},
};
const terminalIds=bannerStations.map((_,i)=>'cookie-terminal-'+(i+1));
const pod=borderPoint(observation.s,observation.x);
const exitFlare=borderPoint(exitLine+24,7.5,2);
const runwayFlare=borderPoint(runwayStart+32,7.5,2);
const guards=['pod-spell-1','pod-spell-2'];
const position=(id,type,s,x=0,lift=0)=>{const p=borderPoint(s,x,lift);return {id,type,x,z:p.z,altitude:p.height,home:{x,y:p.height,z:p.z}};};
const wave=(id,name,s,units,when={zone:id},trigger)=>({id,objective:name,site:{...borderPoint(s),id,name},units,when,radio:trigger});
const customs=wave('border-a','국경 검문 대기열',0,[
  ...bannerStations.flatMap((s,i)=>[-1,1].map((side,j)=>position('cookie-'+(2*i+j+1),'cookie',s+28,side*17,7+i))),
  ...[244,361,521,574].map((s,i)=>position('spell-'+(i+1),'spell',s,(i%2?1:-1)*19)),
  ...bannerStations.map((_,i)=>{const p=bannerTerminal(i);return position(terminalIds[i],'terminal',p.s,p.x);}),
],{start:true});
// COLLIDE-4: the first pod spawned 1.2 m from a service shell that is solid now; it starts 4 m further in (x 45 -> 41).
const neutral=wave('border-b','무인 중립 관측 구역',zoneStart.B,guards.map((id,i)=>position(id,'spell',784+i*75,i?83:41)));
const court=wave('border-c','합동 심사장 진입',zoneStart.C,[]);
const duo=wave('border-duo','국경 심사관 제압',plaza.entrance,[
  position('mistral','mistral',1270,6),position('hyperclova','hyperclova',1261,30),
]);
const spider=wave('border-incinerator','미확인 거대 병기',1555,[position('c01','incinerator',1555,0,255)],{zone:'border-drop'});
const runway=wave('border-d','비상 활주로 탈출',zoneStart.D,[]);
const get=(r,id)=>r.units.find(u=>u.id===id);
const down=(r,id)=>r.priorDefeats.has(id)||get(r,id)?.hp===0;
const line=(r,id)=>r.radio('s06-t'+id);
const checkpoint=(site,s,name)=>({id:site.id+'-checkpoint',...borderPoint(s),name,beforeWave:site.id});
const active=u=>u?.hp>0&&!u.departed&&!u.departing;
export const bannerPowered=(r,i)=>!down(r,terminalIds[i]);
const terminalPower=r=>terminalIds.some((_,i)=>bannerPowered(r,i));
const label=(text,color='#f5a35b')=>({text,color});

function mark(run,id,pos=center(run.actor)){
  if(run.zones.has(id))return false;
  run.zones.add(id);
  run.emit('zone',{id,pos});
  return true;
}
function gate(run,door,closed){
  const blocks=run.stage.blocks,index=blocks.indexOf(door);
  if(closed&&index<0)blocks.push(door);
  if(!closed&&index>=0)blocks.splice(index,1);
  if(closed===(index<0))touchSolids(run.stage);
}
export function bannerIntersection(run,a,b){
  if(!terminalPower(run)||Math.abs(a.z-b.z)<1e-8)return Infinity;
  let first=Infinity;
  for(const [i,s] of bannerStations.entries()){
    if(!bannerPowered(run,i))continue;
    const p=borderPoint(s),t=(p.z-a.z)/(b.z-a.z);
    if(t<0||t>=first||t>1)continue;
    const q=at(a,b,t);
    if(Math.abs(q.x)<=bannerWidth/2&&q.y>=p.height&&q.y<=p.height+bannerHeight)first=t;
  }
  return first;
}
export function shieldActive(run,u){
  return u?.type==='hyperclova'&&u.hp>0&&!u.departing&&!u.departed&&!u.shieldBroken&&!(u.interferenceUntil>run.time);
}
function shieldFacing(u,source){
  const dx=source.x-u.x,dz=source.z-u.z;
  const forward=dx*Math.sin(u.yaw)-dz*Math.cos(u.yaw);
  return forward>0&&forward>=Math.hypot(dx,dz)*shield.frontCos-1e-8;
}
function damage(run,u,amount,{by,action,source,swing}){
  if(u.type==='incinerator')return 0;
  if(by!=='player')return amount;
  const launch=source??center(run.actor);
  const bypass=['nova','blade','lash','smash','missile','seeker','funnel'].includes(action);
  if(bypass)return amount;
  if(shieldActive(run,u)&&shieldFacing(u,launch)){
    const part=run.frame.weapons[swing?.slot]?.part;
    if(part?.interference){
      u.interferenceUntil=run.time+shield.interferenceSeconds;
      u.impact+=part.interference;
      run.emit('shieldBreak',{id:u.id,pos:center(u),temporary:true});
      return amount;
    }
    const forward={x:Math.sin(u.yaw),z:-Math.cos(u.yaw)},p=center(u);
    const depth=(launch.x-u.x)*forward.x+(launch.z-u.z)*forward.z;
    const t=clamp(4.9/Math.max(4.9,depth),0,1);
    const contact=at(p,launch,t);
    const flank=clamp((contact.x-p.x)*(-forward.z)+(contact.z-p.z)*forward.x,-5.5,5.5);
    u.shieldFlash={at:run.time,x:p.x+forward.x*5.1-forward.z*flank,y:clamp(contact.y,u.y+1,u.y+9),
      z:p.z+forward.z*5.1+forward.x*flank,yaw:u.yaw};
    run.emit('shieldRicochet',{id:u.id,pos:u.shieldFlash});
    const exposed=u.bossOpeningUntil>run.time&&u.bossOpeningKind==='recovery';
    return amount*(exposed?.42:shield.damage);
  }
  if(u.type==='mistral'&&u.coverUntil>run.time&&shieldActive(run,get(run,'hyperclova')))return amount*.65;
  return amount;
}
function drive(run,u,dt,yaw,speed,height){
  // COLLIDE-4: the plaza's service shells, booths and arches are solid now. A body held against one for 0.8 s
  // side-steps (alternating sides) and climbs for 1.2 s, as the chapter 3 and 4 flights do (only with new solids).
  const detour=run.stage.solids?.length&&run.time<(u.detourUntil??0);
  if(detour){yaw+=u.detourSide*Math.PI/2;height=Math.max(height,u.y+10);}
  const rise=(height-u.y)*3.3,forward=enemySpeed(u,speed);
  const cap=enemySpeed(u,2*u.spec.speed),factor=Math.min(1,cap/Math.max(.001,Math.hypot(forward,rise)));
  const x0=u.x,z0=u.z;
  moveBody(u,Math.sin(yaw)*forward*factor,-Math.cos(yaw)*forward*factor,dt,run.stage);
  if(run.stage.solids?.length&&!detour){
    const asked=forward*factor*dt,got=Math.hypot(u.x-x0,u.z-z0);
    u.heldFor=asked>.05&&got<asked*.3?(u.heldFor??0)+dt:0;
    if(u.heldFor>.8){u.heldFor=0;u.detourSide=-(u.detourSide??-1);u.detourUntil=run.time+1.2;}
  }
  u.y+=rise*factor*dt;
}
function mistralPilot(run,u,dt){
  const a=run.actor,t=run.time,range=horizontal(u,a),face=bearing(u,a);
  u.nextEpee??=t+1.8;
  u.nextEvade??=t+5.2;
  if(u.evade){
    const evade=u.evade,age=t-evade.start,beat=Math.floor(age/.28);
    if(beat>=3){u.evade=null;u.nextEvade=t+7.6;}
    else{
      const yaw=face+(beat===1?-evade.side:evade.side)*Math.PI/2;
      if(beat!==evade.beat){
        evade.beat=beat;
        run.emit('enemyBoost',{id:u.id,pos:center(u),dx:Math.sin(yaw),dz:-Math.cos(yaw)});
      }
      if(age%.28<.17)drive(run,u,dt,yaw,u.spec.speed*2,a.y);
      return;
    }
  }
  if(u.dashPhase==='warning'){
    if(t<u.attackAt)return;
    u.dashPhase='thrust';u.attackAt=t+.54;u.dashYaw=face;u.dashHit=false;
    run.emit('enemyBoost',{id:u.id,pos:center(u),dx:Math.sin(face),dz:-Math.cos(face)});
  }
  if(u.dashPhase==='thrust'){
    const p=center(u);
    drive(run,u,dt,u.dashYaw,u.spec.speed*2,a.y);
    if(!u.dashHit&&distance(center(u),center(a))<u.radius+a.radius+3){
      u.dashHit=true;
      run.hit(a,320,240,'enemy',center(a),1,'blade',p);
    }
    if(t>=u.attackAt){
      u.dashPhase=null;
      u.epeeLeft--;
      u.nextEpee=t+(u.epeeLeft>0?.28:3.9);
    }
    return;
  }
  u.yaw=face;
  if(u.slashAt!=null){
    if(t<u.slashAt)return;
    u.slashAt=null;
    const q=unit(a.x-u.x,0,a.z-u.z);
    if(distance(center(u),center(a))<24&&q.x*Math.sin(u.slashYaw)-q.z*Math.cos(u.slashYaw)>.45)
      run.hit(a,540,420,'enemy',center(a),1,'blade',center(u));
    run.emit('slash',{id:u.id,action:'blade',pos:center(u),timed:true});
    return;
  }
  if(range<112&&t>=u.nextEpee&&run.visible(u,a)){
    if(!u.epeeLeft)u.epeeLeft=3;
    u.dashPhase='warning';u.attackAt=t+(u.epeeLeft===3?.87:.53);
    if(!run.stage.arenaRank&&!run.borderEpeeCall&&!run.comms.storyPending&&run.comms.nextAt<=run.comms.time+.05){
      run.borderEpeeCall=true;
      run.emit('borderEpeeWarning',{id:u.id,pos:center(u),windup:u.attackAt-t});
      line(run,'07');
    }
    u.attackWarningUntil=u.attackAt;
    run.emit('warning',{id:u.id,kind:'charge',name:'레이피어 연속 돌진',pos:center(u),windup:u.attackAt-t});
    run.emit('counterAim',{id:u.id,pos:center(u)});run.emit('incomingPing');
    return;
  }
  const partner=get(run,'hyperclova'),linked=shieldActive(run,partner)&&u.epeeLeft!==2&&range>32&&t>u.nextEpee-2.5;
  if(linked){
    const dx=Math.sin(partner.yaw),dz=-Math.cos(partner.yaw),target={x:partner.x-dx*13+dz*5,z:partner.z-dz*13-dx*5};
    if(horizontal(u,target)>3)drive(run,u,dt,bearing(u,target),u.spec.speed,partner.y);
    return;
  }
  if(range<19&&t>u.nextEpee-2.4&&t>(u.nextSlash??0)){
    u.nextSlash=t+4.1;u.slashAt=t+.66;u.slashYaw=face;
    u.attackWarningUntil=u.slashAt;
    run.emit('warning',{id:u.id,kind:'blade',name:'측면 베기',pos:center(u),windup:.66});
    run.emit('counterAim',{id:u.id,pos:center(u)});
    return;
  }
  if(range>22&&range<85&&t>u.nextEvade&&t<u.nextEpee-.85){
    u.evade={start:t,beat:-1,side:u.seed>Math.PI?1:-1};
    return;
  }
  if(range>12)drive(run,u,dt,face,u.spec.speed*clamp((range-10)/22,0,1),a.y);
}
function hyperclovaPilot(run,u,dt){
  const a=run.actor,t=run.time,p=center(u),range=horizontal(u,a);
  if(u.cannonAt!=null){
    if(t<u.cannonAt)return;
    const target=u.cannonTarget,rangeToPoint=distance(p,target),d=unit(target.x-p.x,target.y-p.y,target.z-p.z);
    const shell={damage:680,impact:520,directHit:1,blastRadius:22,propulsion:'rocket'};
    const shot=run.shot('enemy',p,d,103,shell.damage,shell.impact,rangeToPoint,'nova',null,0,0,shell);
    shot.ownerId=u.id;u.cannonAt=null;u.nextCannon=t+4.15;u.cannonLandingAt=t+shot.life;
    run.emit('enemyFire',{id:u.id,pos:p,dir:d,action:'nova'});
    return;
  }
  u.yaw=wrap(u.yaw+clamp(wrap(bearing(u,a)-u.yaw),-dt*1.1,dt*1.1));
  const ally=get(run,'mistral');
  if(active(ally)&&shieldActive(run,u)&&horizontal(ally,u)<36&&t>=(u.nextPulse??t+1)){
    u.nextPulse=t+6.8;ally.coverUntil=t+1.8;
    run.emit('assist',{id:u.id,pos:p,gain:0});
  }
  u.nextPulse??=t+2.5;
  u.nextCannon??=t+2.8;
  if(range<170&&t>=u.nextCannon&&run.visible(u,a)){
    u.cannonAt=t+1.15;
    u.attackWarningUntil=u.cannonAt;
    u.cannonTarget={x:a.x+a.vx*.27,y:a.y+1.35,z:a.z+a.vz*.27};
    run.emit('warning',{id:u.id,kind:'nova',name:'공성포',pos:p,windup:1.15});
    run.emit('counterAim',{id:u.id,pos:p});run.emit('incomingPing');
    return;
  }
  if(range>34)drive(run,u,dt,u.yaw,u.spec.speed*.76,borderHeight(station(u.z)));
}
function pilot(run,u,dt){
  if(u.type==='incinerator'||u.type==='terminal'||u.departing)return true;
  if(u.type==='hyperclova'&&u.shieldBroken&&!run.stage.arenaRank)return true;
  if(u.stagger>0||u.recoil>0){
    if(u.type==='mistral'){u.dashPhase=null;u.slashAt=null;u.epeeLeft=0;u.evade=null;}
    if(u.type==='hyperclova')u.cannonAt=null;
    return true;
  }
  if(u.type==='mistral')mistralPilot(run,u,dt);
  else if(u.type==='hyperclova')hyperclovaPilot(run,u,dt);
  else if(horizontal(u,run.actor)<165&&Math.abs(u.z-u.home.z)<90){
    if(u.type==='cookie')flyEnemy(run,u,dt);
    updateVolley(run,u,dt);
  }
  return true;
}

function surface(run,p){
  const s=station(p.z),i=runwayIndex(s);
  if(!run.escape||i<0||i>=runwayCount||Math.abs(p.x)>15)return ground(p.x,p.z);
  return run.escape.chunks[i][chunkIndex(s,p.x)]>run.time?borderHeight(s):rockBottom;
}
function startEscape(run,seconds=escape.seconds+(plaza.center-station(run.actor.z))/escape.pace){
  const a=run.actor,c=get(run,'c01');
  run.escape={start:run.time,seconds,startRange:horizontal(a,c),nextBeam:escape.firstBeam,pursuitSpeed:0,
    beam:null,burns:[],chunks:Array.from({length:runwayCount},()=>Array(6).fill(Infinity))};
  run.borderFilm=null;
  c.attackWarningUntil=0;
  gate(run,closedGate,false);
  gate(run,rearGate,false);
  for(const u of run.units)if(u.id!=='c01'&&u.hp>0)u.departed=true;
  run.projectiles.length=0;
  const entrance=borderPoint(runwayStart,7.5);
  mark(run,'border-runway-open',{x:entrance.x,y:entrance.height,z:entrance.z});
  run.emit('borderEscape',{pos:center(a),range:run.escape.startRange,seconds});
  line(run,'12');
}
function landingPoint(a){
  const x=-94,z=a.z-Math.sqrt(escape.dropRange**2-(x-a.x)**2);
  return {x,y:ground(x,z),z};
}
function beginFilm(run){
  const a=run.actor,landing=landingPoint(a);
  const approach={
    x:landing.x-14,z:landing.z-30,y:landing.y+112,
  };
  run.borderFilm={start:run.time,approach,landing,armed:false,
    duration:run.shortIntro?1.35:escape.filmSeconds,dropSeconds:run.shortIntro?1.05:escape.dropSeconds};
  cutAssault(run,'cinematic');
  cancelCommitments(run,'cinematic');
  Object.assign(a,{vx:0,vy:0,vz:0,qb:0,speedMps:0});
  Object.assign(a.travelVelocity,{x:0,y:0,z:0});
  run.clearTarget();run.incoming=run.threats=null;run.projectiles.length=0;
  mark(run,'border-drop',approach);run.progress();
  const c=get(run,'c01');
  Object.assign(c,{...approach,yaw:bearing(approach,a),drop:1});
  run.dropAt=run.time;
  run.emit('borderDescent',{id:c.id,pos:approach});
  line(run,'09');
  line(run,'10');
  line(run,'11');
}
function land(run,c,point,silent=false){
  Object.assign(c,{...point,yaw:bearing(point,run.actor),drop:0});
  if(mark(run,'border-landed',point)&&!silent)run.emit('borderLanding',{id:c.id,pos:point});
}
const smooth=n=>n*n*(3-2*n);
function filmAge(run){return run.time-run.borderFilm.start;}
function cinematic(run){
  const film=run.borderFilm;
  return film??duoCut(run);
}
const duoCut=run=>run.duoCut&&!run.duoCut.skipped&&run.time-run.duoDefeatedAt<duoCutSeconds?run.duoCut:null;
const skipRequested=(cut,input)=>{
  if(!input.fire[0])cut.armed=true;
  return input.skipCinematic||cut.armed&&input.fire[0];
};
function filmCamera(run){
  const cut=duoCut(run);
  if(cut){
    const h=get(run,'hyperclova'),age=run.time-run.duoDefeatedAt;
    const side=8.5*cut.side,back=16+age*1.8;
    const x=h.x+Math.sin(cut.yaw)*back+Math.cos(cut.yaw)*side;
    const z=h.z-Math.cos(cut.yaw)*back+Math.sin(cut.yaw)*side;
    const y=Math.max(ground(x,z)+5.2,h.y+5.15-age*.42);
    return {x,y,z,aim:{x:h.x,y:h.y+4.15-h.defeatKneel*1.2,z:h.z},fov:45};
  }
  if(!run.borderFilm)return null;
  const a=run.actor,c=get(run,'c01'),age=filmAge(run),blend=smooth(clamp(age/run.borderFilm.duration,0,1));
  const flank=run.borderFilm.landing.x<0?1:-1;
  const yaw=bearing(a,c),side=flank*(43-18*blend),back=156-55*blend;
  const x=c.x-Math.sin(yaw)*back+Math.cos(yaw)*side,z=c.z+Math.cos(yaw)*back+Math.sin(yaw)*side;
  return {x,y:Math.max(ground(x,z)+65,c.y+27+39*blend),z,aim:center(c),fov:54+7*blend};
}
function stepFilm(run,input,dt){
  const cut=duoCut(run);
  if(cut){
    cut.skipped=skipRequested(cut,input);
    run.cinematicSkipped=cut.skipped;
    run.time+=dt;
    stepRetreat(run,get(run,'hyperclova'),dt);
    if(!duoCut(run))beginFilm(run);
    return true;
  }
  const film=run.borderFilm;
  if(!film)return false;
  run.time+=dt;
  stepRetreat(run,get(run,'hyperclova'),dt);
  const c=get(run,'c01'),a=run.actor,age=filmAge(run);
  const skip=skipRequested(film,input);
  run.cinematicSkipped=skip;
  if(skip){
    if(c.drop>0)land(run,c,film.landing,true);
  }else if(age>=0&&c.drop>0){
    const fall=clamp(age/film.dropSeconds,0,1),p=at(film.approach,film.landing,smooth(fall));
    if(fall>=1)land(run,c,film.landing);
    else Object.assign(c,{...p,yaw:bearing(p,a),drop:1-fall});
  }
  c.threat=clamp((age-film.dropSeconds-.15)/1,0,1);
  c.pilotAttackUntil=run.time+.1;
  if(skip||age>=film.duration){
    c.threat=0;
    startEscape(run);
  }
  run.threats=collectThreats(run);
  return true;
}
function collapse(run,c01Distance,sPlayer){
  const early=run.escape.chunks[advanceCollapse.row];
  if(sPlayer>=advanceCollapse.trigger&&early[advanceCollapse.piece]===Infinity){
    for(const piece of [0,2,4])early[piece]=run.time+collapseWarning;
    const p=borderPoint(collapseStations(advanceCollapse.row)[advanceCollapse.piece],-7.5);
    run.emit('runwayCrack',{pos:{x:p.x,y:p.height,z:p.z},ahead:true});
  }
  for(let i=0;i<runwayCount;i++){
    const row=run.escape.chunks[i];
    if(row.every(Number.isFinite))continue;
    for(const [n,s] of collapseStations(i).entries()){
      if(c01Distance+36>=s&&row[n]===Infinity){
        row[n]=run.time+collapseWarning+(n%2)*.26;
        if(n===0)run.emit('runwayCrack',{pos:{...borderPoint(s),y:borderHeight(s)}});
      }
    }
  }
}
export const beamX=(beam,t)=>beam.x+beam.side*1.4*(2*clamp((t-beam.fire)/escape.sweep,0,1)-1);
function pursue(e,a,c,dt,s,age){
  const forward=clamp(-a.travelVelocity.z,0,43.4);
  e.pursuitSpeed+=(forward-e.pursuitSpeed)*(1-Math.exp(-1.9*dt));
  const pace=e.pursuitSpeed;
  const shoulder=1-clamp((pace-12)/28,0,1);
  const phase=(age-escape.firstBeam+escape.beamCycle)%escape.beamCycle;
  const opening=clamp(1-phase/3.6,0,1);
  const x=-96+17*shoulder+4*Math.sin(age*.94);
  // A stalled pilot lets the C-01 flank farther down the ridge during recovery.
  e.slowTime=pace<15?(e.slowTime??0)+dt:0;
  if(age>8&&!e.beam&&horizontal(a,c)<157&&e.slowTime>1.7&&age>=(e.nextFlank??0)&&a.recoil<=0&&
    (e.driveShockUntil??0)<=e.start+age){
    e.flankUntil=age+5.5;e.nextFlank=age+14;
  }
  const flanking=age<(e.flankUntil??0);
  const lead=flanking?-65:76+pace*.97+Math.max(0,pace-15)*.55+opening*16;
  const target=borderPoint(Math.min(s+lead,exitLine+129),x);
  const vx=clamp((target.x-c.x)*1.18,-10,10),vz=clamp((target.z-c.z)*1.25,-escape.chaseSpeed,flanking?35:25);
  c.chaseX=(c.chaseX??0)+clamp(vx-(c.chaseX??0),-15*dt,15*dt);
  c.chaseZ=(c.chaseZ??0)+clamp(vz-(c.chaseZ??0),-38*dt,38*dt);
  c.x+=c.chaseX*dt;c.z+=c.chaseZ*dt;
  const footing=station(c.z);
  c.y=footing>=runwayStart?ridgeHeight(footing):ground(c.x,c.z);
  const yaw=bearing(c,a);
  c.yaw=wrap(c.yaw+clamp(wrap(yaw-c.yaw),-2.2*dt,2.2*dt));
  c.gait=(c.gait??0)+Math.hypot(c.chaseX,c.chaseZ)*dt/(incineratorMotion.stride*incineratorMotion.scale);
}
function advanceEscape(run,dt){
  const e=run.escape,a=run.actor,c=get(run,'c01'),age=run.time-e.start,s=station(a.z);
  if(a.y<borderHeight(s)-fallDepth){run.borderFailure='활주로 아래로 추락했습니다';mark(run,'border-failed');}
  else if(s>=exitLine&&Math.abs(a.x)<=exitHalfWidth){
    e.beam=null;e.driveShockUntil=0;
    // The post-clear flight remains over the terminal apron before the result.
    run.stage={...run.stage,limits:{...run.stage.limits,x:51,z:1250}};
    Object.assign(c,{dangerLamp:false,attackWarningUntil:0,pilotAttackUntil:0,threat:0});
    mark(run,'border-clear',{x:exitFlare.x,y:exitFlare.height,z:exitFlare.z});
  }
  else if(age>=e.seconds){run.borderFailure='탈출 제한 시간이 끝났습니다';mark(run,'border-failed');}
  if(run.zones.has('border-clear')||run.zones.has('border-failed'))return;
  pursue(e,a,c,dt,s,age);
  const range=horizontal(a,c);
  c.dangerLamp=range<escape.closeRange;
  collapse(run,Math.min(station(c.z),s-50),s);
  if(age+1e-8>=e.nextBeam&&s<exitLine-20&&age>=(e.flankUntil??0)&&
    (!e.flankUntil||station(c.z)-s>=64)){
    const sign=e.burns.length%2?-1:1,lead=clamp(-a.travelVelocity.z*escape.warning,0,93);
    e.nextBeam=age+escape.beamCycle;
    const aim=clamp(s+lead,plaza.entrance,exitLine-12);
    const fracture=runwayStart+advanceCollapse.row*runwayPitch;
    const x=aim>fracture-escape.beamDepth&&aim<fracture+runwayPitch+escape.beamDepth?-8:
      clamp(a.x+a.travelVelocity.x*escape.warning,-8,8);
    e.beam={x,s:aim,fire:run.time+escape.warning,side:sign,ignited:false};
    c.attackWarningUntil=e.beam.fire;
    run.emit('borderBeamWarning',{id:c.id,pos:center(c),station:e.beam.s,fire:e.beam.fire});
    run.emit('incomingPing');
  }
  const beam=e.beam;
  c.threat=beam?clamp(1-(beam.fire-run.time)/escape.warning,0,1):0;
  if(!beam||run.time+1e-8<beam.fire)return;
  if(!beam.ignited){
    beam.ignited=true;e.burns.push({s:beam.s,x:beam.x});
    run.emit('runwayBeam',{pos:center(c),station:beam.s});
  }
  if(!beam.hit&&Math.abs(a.x-beam.x)<escape.beamWidth&&Math.abs(s-beam.s)<escape.beamDepth&&
    a.y<borderHeight(s)+escape.beamHeight){
    beam.hit=true;
    run.hit(a,escape.damage,escape.impact,'enemy',center(a),1,'beam',center(c));
    a.recoil=Math.max(a.recoil,1.25);
    cancelCommitments(run,'interrupted');
    e.driveShockUntil=run.time+escape.driveShock;
    run.emit('borderBeamHit',{id:c.id,pos:center(a),range});
  }
  if(run.time>=beam.fire+escape.sweep)e.beam=null;
}
function observationUpdate(run,dt){
  if(run.zones.has('border-observed')||!guards.every(id=>down(run,id)))return;
  const a=run.actor,inside=horizontal(a,pod)<observation.radius&&Math.abs(a.y-pod.height)<14;
  run.observationElapsed=inside?(run.observationElapsed??0)+dt:0;
  if(run.observationElapsed>=observation.seconds){
    mark(run,'border-observed');
    line(run,'03');
  }
}
function frameKneel(run,h){
  const a=run.actor,yaw=run.borderViewYaw;
  if(yaw==null||Math.abs(wrap(bearing(a,h)-yaw))<Math.PI/3&&run.visible(a,h))return;
  // A boss already outside the headset's view can enter the shot on clear deck.
  for(const side of [0,-.27,.27,-.46,.46]){
    const heading=yaw+side,x=a.x+Math.sin(heading)*27,z=a.z-Math.cos(heading)*27;
    if(Math.abs(x)>plaza.halfWidth-9||station(z)<plaza.entrance||station(z)>plaza.exit)continue;
    const y=ground(x,z),spot={x,y,z,center:h.center};
    if(!run.visible(a,spot))continue;
    if(run.stage.blocks.some(b=>Math.abs(x-b.x)<b.w/2+h.radius&&Math.abs(z-b.z)<b.d/2+h.radius&&y<b.h))continue;
    Object.assign(h,{x,y,z,yaw:bearing(spot,a)});
    return;
  }
}
function stepRetreat(run,h,dt){
  if(h?.defeatAt==null||h.departed)return;
  const age=run.time-h.defeatAt;
  h.defeatKneel=smooth(clamp(age/.43,0,1))*(1-smooth(clamp((age-.78)/.33,0,1)));
  if(age<.96){
    const a=run.actor,yaw=bearing(h,a),range=horizontal(h,a);
    const approach=16*(1-smooth(clamp((age-.32)/.34,0,1)))*clamp((range-21)/8,0,1);
    if(approach>0)drive(run,h,dt,yaw,approach,borderHeight(station(h.z)));
    h.yaw=wrap(h.yaw+clamp(wrap(yaw-h.yaw),-3.8*dt,3.8*dt));
    return;
  }
  const direction=h.x>0?1:-1;
  if(!h.retreatBoost){
    h.retreatBoost=true;
    run.emit('enemyBoost',{id:h.id,pos:center(h),dx:direction,dz:.32});
  }
  const power=smooth(clamp((age-.96)/.62,0,1));
  h.x+=direction*enemySpeed(h,36)*power*dt;
  h.z+=enemySpeed(h,14)*power*dt;h.y+=enemySpeed(h,27)*power*dt;
  h.yaw=wrap(h.yaw+clamp(wrap(direction*1.88-h.yaw),-2.8*dt,2.8*dt));
  if(run.time>=h.departing)h.departed=true;
}
function update(run,dt){
  const a=run.actor,s=station(a.z),h=get(run,'hyperclova');
  if(s>=bannerStations.at(-1)&&mark(run,'border-banner'))line(run,'02');
  if(!terminalPower(run))mark(run,'border-terminal-bonus');
  if(s>=zoneStart.B)mark(run,neutral.id);
  if(s>=observation.s&&mark(run,'border-observation-signal'))line(run,'03');
  observationUpdate(run,dt);
  if(s>=zoneStart.C)mark(run,court.id);
  if(s>=observation.s+16&&!run.escape&&!run.borderHailed){
    run.borderHailed=true;
    line(run,'04');line(run,'05');line(run,'06');
  }
  if(s>=plaza.entrance&&Math.abs(a.x)<132&&mark(run,duo.id)){
    gate(run,closedGate,true);
  }
  if(down(run,'mistral')&&h?.shieldBroken&&!run.zones.has('border-duo-complete')){
    frameKneel(run,h);
    mark(run,'border-duo-complete',{x:h.x,y:h.y+h.center+12,z:h.z});
    Object.assign(h,{aim:null,cannonAt:null,cannonImpact:null,cannonLandingAt:0,vx:0,vz:0,
      untargetable:true,departing:run.time+3.5,defeatAt:run.time,defeatKneel:0});
    run.duoDefeatedAt=run.time;
    run.duoCut={yaw:bearing(h,a),side:h.x>0?1:-1,armed:false,skipped:false};
    run.clearTarget();
    cutAssault(run,'cinematic');cancelCommitments(run,'cinematic');
    Object.assign(a,{vx:0,vy:0,vz:0,qb:0,speedMps:0});
    Object.assign(a.travelVelocity,{x:0,y:0,z:0});
    for(const u of run.units)if(u!==h&&u.hp>0)u.departed=true;
    run.projectiles.length=0;
    for(const id of ['08','09','10','11','12'])run.comms.prefetch?.('raven-s06-t'+id);
  }
  stepRetreat(run,h,dt);
  if(run.escape&&s>=zoneStart.D)mark(run,runway.id,{x:runwayFlare.x,y:runwayFlare.height,z:runwayFlare.z});
  if(run.escape)advanceEscape(run,dt);
  run.progress();
  if(run.borderFailure&&run.status==='lost')run.reason=run.borderFailure;
}
function event(run,type,e){
  if(type==='blast'&&!e.proximity&&e.ownerId==='hyperclova'){
    const u=get(run,e.ownerId);
    u.cannonImpact={...e.pos,at:run.time,radius:e.radius};
    u.cannonLandingAt=run.time;
  }
  if(type==='hit'&&e.id==='hyperclova'){
    const u=get(run,e.id),threshold=run.stage.arenaRank?u.maxHp*.4:shield.retreatAP;
    if(u.hp<=threshold&&!u.shieldBroken){
      u.shieldBroken=true;
      if(!run.stage.arenaRank){
        u.untargetable=true;
        u.aim=null;u.cannonAt=null;u.attackWarningUntil=0;
      }
      run.emit('shieldBreak',{id:u.id,pos:center(u)});
    }
  }
  if(type==='destroy'&&e.id==='mistral'&&!run.stage.arenaRank){
    // Keep the defeat and descent together once the shield commander has spoken.
    // An early kill can still be followed by the full encounter exchange in order.
    run.borderCutRadioReady=run.borderShieldBriefed&&run.borderEpeeCall;
    if(!run.borderEpeeCall){run.borderEpeeCall=true;line(run,'07');}
    line(run,'08');
  }
}
const mission={
  liveLaunch:true,fieldRadio:false,closingRadio:['s06-t13'],endingRadio:['s06-t12'],pagedRadio:true,pilot,damage,event,update,
  cutRadio:(run,key)=>run.borderCutRadioReady&&(key==='s06-t08'||key==='s06-t09'),
  chainOf:{'s06-t05':'raven-s06-t04','s06-t06':'raven-s06-t05','s06-t10':'raven-s06-t09','s06-t11':'raven-s06-t10','s06-t12':'raven-s06-t11'},
  cinematic,filmCamera,stepCinematic:stepFilm,
  clearPresentationReady:run=>!run.zones.has('border-clear')||Boolean(run.escapeCallFinished),
  edgeAlert:(run,alerts)=>run.escape&&borderEdgeAlert(run,alerts,escape.closeRange),
  hideBore:run=>Boolean(duoCut(run)),
  hudChecklist(run,rows){
    if(!run.escape)return rows;
    if(run.combatComplete&&!run.clearPresentationReady)return [];
    const exit=rows.find(row=>row.id==='exit');
    return [{...exit,state:run.zones.has('border-clear')?'done':'active'}];
  },
  projectileBlock:bannerIntersection,
  init(run,saved){
    run.stage={...run.stage,blocks:[...run.stage.blocks],supportHeight:p=>surface(run,p)};
    gate(run,rearGate,true);
    if(!saved){line(run,'01');return;}
    const atD=[runway.id+'-checkpoint','border-runway-supply'].includes(saved.anchor.id);
    if(atD){
      const c=get(run,'c01'),p=landingPoint(run.actor);
      Object.assign(c,{...p,yaw:bearing(p,run.actor),drop:0,gait:0,aim:null,departed:false,
        chaseX:0,chaseZ:0,dangerLamp:false,pilotAttackUntil:0,threat:0});
      startEscape(run,escape.checkpointSeconds);
    }else{
      for(const key of [duo.id,'border-duo-complete','border-drop','border-landed','border-runway-open',runway.id])run.zones.delete(key);
      for(const w of [neutral,court])if(!run.waves.has(w.id))run.zones.delete(w.id);
    }
    for(const key of ['border-failed','border-clear'])run.zones.delete(key);
  },
  radioStarted(run,call){
    if(call.key==='s06-t05')run.borderShieldBriefed=true;
  },
  // FLOW-FIX: an examiner-down checkpoint keeps which exchanges were already spoken.
  checkpointState:run=>({borderHailed:Boolean(run.borderHailed),borderShieldBriefed:Boolean(run.borderShieldBriefed),
    borderEpeeCall:Boolean(run.borderEpeeCall),borderCutRadioReady:Boolean(run.borderCutRadioReady)}),
  resumeState(run,state){Object.assign(run,state);},
  radioFinished(run,call){
    const spider=get(run,'c01');
    if(call.key==='s06-t09'&&spider){
      run.emit('borderUnknownHeat',{id:spider.id,pos:center(spider)});
    }
    if(call.key==='s06-t10'&&spider){
      run.emit('borderIncineratorWarning',{id:spider.id,pos:center(spider)});
    }
    if(call.key==='s06-t12')run.escapeCallFinished=true;
  },
  radioGap:.62,
  flags:r=>({terminals:r.zones.has('border-terminal-bonus'),observation:r.zones.has('border-observed')}),
  earnings:borderReport,
  bonusDetail:r=>['검문 단말 · 관측 로그',r.terminals,r.observation],
  guide(run){
    if(!run.escape)return null;
    const s=station(run.actor.z);
    if(s<1390)return {...borderPoint(1400,24),id:'border-c-egress',name:'활주로 진입',radius:9};
    if(s<runwayStart-30)return {...borderPoint(runwayStart-22,7.5),id:'border-d-entry',name:'활주로 진입',radius:9};
    return {...borderPoint(exitLine,7.5),id:'border-exit',name:'탈출선',radius:16};
  },
  order:run=>run.escape?escapeObjective:run.zones.has('border-duo-complete')?'미확인 열원 접근 중':null,
  contact(run){
    const s=station(run.actor.z);
    if(s<zoneStart.B)return {...borderPoint(zoneStart.B),id:neutral.id,name:neutral.site.name};
    if(!run.waves.has(duo.id))return duo.site;
    if(run.escape)return run.guide;
    return null;
  },
  cardMarker:run=>run.waves.has(neutral.id)&&!run.waves.has(duo.id)&&!run.zones.has('border-observed')?
    {...pod,name:'중립 관측 포드'}:null,
  marker:u=>u.type==='terminal'?{color:0x6ddaff,height:27}:u.id==='c01'&&u.drop===0?{color:0x9ececf}:null,
  warning(run){
    if(run.escape?.driveShockUntil>run.time)return '소각 빔 피격';
    if(run.escape?.beam)return run.escape.beam.ignited?'소각 빔':'소각 빔 예고 · 좌우 회피';
    return '';
  },
  // HUD-DECLUTTER 2: the escape beam is a hazard notice, not a boss tactic: it stays on the glass (alert slot).
  hudAlert(run){
    if(run.escape?.driveShockUntil>run.time)return {text:'소각 빔 피격',danger:false};
    if(run.escape?.beam)return {text:run.escape.beam.ignited?'소각 빔':'소각 빔 예고 · 좌우 회피',danger:true};
    return null;
  },
  scanLabel(run){
    if(run.combatComplete)return null;
    if(run.escape){
      const seconds=Math.max(0,Math.ceil(run.escape.seconds-run.time+run.escape.start));
      const time=Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
      return label('탈출 '+time);
    }
    if(run.observationElapsed>0&&!run.zones.has('border-observed'))return {...label('관측 로그 회수 중'),meter:run.observationElapsed/observation.seconds};
    return null;
  },
};
function addScenery(root,stage){
  const data=root.userData,previous=data.updateFieldObjects,dispose=data.dispose;
  let scenery,closed=false;
  const ready=import('./border-field.mjs').then(({attachBorder})=>{if(!closed)scenery=attachBorder(root,stage);});
  data.prepareEquipment=async (compact,renderer)=>{await ready;await scenery?.prepare(renderer);};
  data.updateFieldObjects=run=>{previous?.(run);scenery?.update(run);};
  data.dispose=()=>{closed=true;scenery?.dispose();dispose();};
}
const start=borderPoint(0);
export const stage6=placeEmplacements(installBossSupplies({
  ...tidal,id:'raven-sovereign-border',episode:6,seed:66048,title:'소버린 국경 장벽 돌파',
  english:['SOVEREIGN','BORDER.'],area:'SOVEREIGN BORDER',place:'소버린 국경 검문소',
  summary:['국경 검문소 서버 로그를 확보하라.','합동 심사장의 검과 방패에 대비하라.'],
  briefing:'국경 검문소의 서버 로그를 확보하라. 하이퍼클로바의 방패와 미스트랄의 레이피어에 대비하라.',
  optional:'검문 단말 +24,000 CR · 중립 관측 로그 +30,000 CR',
  flightArt:tidal.flightArt,steadyFlightCamera:true,sceneryHullLOD:true,
  winLabel:'탈출선 도달',victory:'국경 탈출 완료',reward:340000,
  start,launchAltitude:start.height,limits:{x:149,z:1370,ceiling:112},
  launchSky:'day',ravenLook:{zenith:0x7b93b2,horizon:0xd5dce3,key:0xe3edff,ground:0x4e5664,direction:[-.48,.36,.80],
    fog:0xabb6c6,fade:.00071},
  setting:{...tidal.setting,nightFog:0x8993a0,skyGain:.8,lightPools:[],light:{key:0xe3edff,shade:0x68758b,sunDisc:0xcad5e3}},
  atmosphere:{...tidal.atmosphere,density:.10,cloudDensity:0,banks:[],cloudInk:0xb0b9c4,xrEffectVolumes:2},
  field:{road:{points:[],width:55},serviceRoads:[]},addScenery,
  cameraFloor:(x,z)=>ground(x,z),
  groundHeight:ground,groundEntry,blocks:borderCover,ramps:[],overhangs:[],
  structures:[],relief:[],features:[],venues:[],fragile:{props:[]},gallery:[],holograms:[],
  scheduled:false,plan:null,patrols:[],encounters:[],musicEvents:[],crewCues:{},reinforcements:[],zones:[],services:[],
  bounties:{cookie:1800,spell:3200,mistral:20000},
  emplacementRestZones:[{...borderPoint(plaza.center),radius:145,verticalRange:95}],
  checkpoints:[checkpoint(neutral,620,'중립 관측 구역 진입'),checkpoint(court,1100,'합동 심사장 입구'),checkpoint(runway,1650,'비상 활주로')],
  intro:{
    mistral:{type:'B2',seconds:1.8,card:{name:'미스트랄',frame:'르 프티 시로코'},music:'boss',seal:true,gateId:'duo-entry'},
    hyperclova:{type:'B2',seconds:1.8,card:{name:'하이퍼클로바',frame:'그린 소버린'},music:'boss',seal:true,gateId:'duo-entry'},
    c01:{type:'B3',seconds:3,card:{name:types.incinerator.name},music:'boss',seal:false},
  },
  engagement:{requiredTargets:['mistral']},
  checklist:[
    {id:'terminals',label:'검문 단말 · 선택',targets:terminalIds},
    {id:'observation',label:'중립 관측 로그 · 선택',rule:{zone:'border-observed'}},
    {id:'duo',label:'검과 방패 제압',rule:{zone:'border-duo-complete'}},
    {id:'exit',label:escapeObjective,rule:{zone:'border-clear'}},
  ],
  objectives:[customs,neutral,duo,runway].map(w=>w.objective),
  enemies:types,waves:[customs,neutral,court,duo,spider,runway],mission,
  signal:r=>mission.scanLabel(r)?.text??'',
  win:{zone:'border-clear'},fail:{zone:'border-failed'},failMessage:'비상 활주로 탈출 실패',
  radio:{...radio,clear:radio['s06-t13']},
},[
  // FLOW-FIX: the shield commander is down when the shield breaks (she then retreats, never destroyed).
  {id:'border-examiners',point:borderPoint(plaza.entrance-46,-15),after:court.id+'-checkpoint',bosses:['mistral','hyperclova'],
    chain:{down:(run,u)=>u.type==='hyperclova'&&Boolean(u.shieldBroken)},
    available:r=>r.waves.has(neutral.id)&&!r.waves.has(duo.id)},
  {id:'border-runway',point:borderPoint(runwayStart-50,16),after:runway.id+'-checkpoint',bosses:['c01'],
    available:r=>Boolean(r.escape)&&!r.waves.has(runway.id)},
]),{[neutral.id]:[
  optionalEmplacement('border-er','ER',-101,borderPoint(1010,-101).height+1.5,borderPoint(1010).z,Math.PI,
    (r,u)=>station(r.actor.z)>=669&&station(r.actor.z)<1040&&
      r.actor.x<=(u.emplacement.firstFiredAt==null?-116:55)&&!r.waves.has(court.id),{ammo:'heavy'}),
]});
export function borderArena(entry,reward){
  const {id,rank,grade}=entry;
  const spec={...types[id],hp:entry.ap,stability:entry.acs};
  delete spec.markerColor;
  delete spec.retreatAP;
  return buildDuel(entry,{id:'arena-'+grade.toLowerCase()+'-'+rank,grade,episode:6,source:stage6,
    opponent:{id,type:id,altitude:2},spec,reward,mission:{pilot,damage,event}});
}

stage6.openingArt = './assets/art/raven-stage06.webp';

// COLLIDE-2: colliders from the drawn scene, one per object (tools/solids_extract.mjs -> native/solids/).
import solids06 from './solids/stage06.mjs';
import {attachSolids as attachSolids06} from './solids.mjs';
attachSolids06(stage6,solids06);
