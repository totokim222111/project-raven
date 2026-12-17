import {optionalEmplacement,placeEmplacements} from './chapter-emplacements.mjs';
import {squadronSpec,squadronType} from '../engine/enemy-flight.mjs';
import {installBossSupplies} from './boss-supply.mjs';
import {arenaStage as buildDuel} from './arena-venue.mjs';
import {enemySpeed,limitMotion,movementScale} from '../engine/assault-drive.mjs';
import {stageList,enemies} from '../content/stages.mjs';
import {bearing,center,clamp,distance,ease,flightCeiling,horizontal,moveBody,terrainHeight,unit,wrap} from '../engine/space.mjs';
import {updateVolley} from '../engine/enemy-flight.mjs';
import {lockLostSeconds} from '../engine/armament.mjs';
import {observatoryReport} from './profile.mjs';
import {radio} from './stage.mjs';
import {entry,ink,library,observatoryField,point,projectorPoints} from './observatory-field.mjs';
import {addRavenScenery,ravenLook} from './map-look.mjs';

const [walkway,gallery,dome,deck]=entry;
const tidal=stageList.find(s=>s.setting?.style==='tidal');
const museum=stageList.find(s=>s.setting?.style==='museum')??tidal;
const boss={patterns:{},phases:[{at:1,rotation:[]}]};
const volley=(damage,impact,count,interval,reach,speed,windup,style)=>({damage,impact,count,interval,reach,speed,windup,style});
const types={
  blob:{...enemies.drone,name:'노이즈 블롭',model:'field-8',hp:1150,stability:320,center:1.65,radius:2.65,speed:21,range:31,cycle:4.6,
    volley:{...volley(75,52,1,0,91,95,.5,'rapid'),pellets:3}},
  optical:{...enemies.spam,name:'광학 캔버스 포탑',model:'observatory-relay',turretModel:'TC',emplacementKind:'EL',
    hp:1400,stability:450,center:3,radius:3.1,speed:0,cycle:8.5,
    volley:{...volley(130,70,1,0,500,0,1.5,'beam'),ray:true}},
  wall:{...enemies.bulwark,name:'응축기 방벽기',boss:undefined,hp:4200,stability:1100,speed:9,range:36,cycle:6.8,
    volley:volley(170,145,1,0,105,76,1,'rail')},
  projector:{...enemies.spam,name:'환각 프로젝터',model:'observatory-relay',hp:1800,stability:99999,center:3.1,radius:3.55,speed:0},
  midjourney:{...enemies.drone,name:'미드저니 · 팔레트 미라주',model:'rival-midjourney',hp:7600,stability:1280,boss,center:4.1,radius:4.8,speed:18,range:53},
  sd:{...enemies.spam,name:'SD · 디퓨전 스파크',model:'rival-sd',hp:6900,stability:1180,boss,center:4.2,radius:4.7,speed:21,range:26,cycle:4,
    volley:{...volley(40,35,1,0,88,116,.67,'rapid'),pellets:6}},
  gem:{...enemies.spam,name:'젬 · 더블 스텔라',model:'stella',hp:13800,stability:1950,retreatAP:1,boss,center:4.2,radius:5.1,speed:23,range:48,cycle:3.8,
    volley:{...volley(160,100,2,.12,165,175,.61,'beam'),ray:true,name:'듀얼 스텔라 레이저',color:ink.sapphire}},
  librarian:{...enemies.drone,name:'퍼플렉시티',model:'elysion',hp:1,stability:1,speed:0,radius:2.6,center:3.8}
};
const at=(id,type,p,altitude=p.height,extra={})=>({id,type,x:p.x,z:p.z,altitude,home:{x:p.x,y:altitude,z:p.z},...extra});
const blobs=(prefix,n,start,interval,height,x)=>Array.from({length:n},(_,i)=>{
  const d=start+i*interval;
  return at(prefix+'-'+i,'blob',point('','',d,height(d)+8+i%3*2,(i%2?1:-1)*(x+i%3*4)));
});
const projectorUnits=projectorPoints.map(p=>at(p.id,'projector',p));
const aUnits=[
  ...blobs('walk-blob',8,122,43,d=>d/16,12),
  ...[135,237,338,445].map((d,i)=>at('turret-'+i,'optical',point('','',d,d/16,i%2?25:-25)))
];
const bUnits=[
  ...blobs('hall-blob',10,521,57,d=>d<1015?30:30+(d-1015)*18/85,10),
  at('wall-1','wall',point('','',681,30,-22)),at('wall-2','wall',point('','',968,30,20)),...projectorUnits
];
const mj=at('midjourney','midjourney',point('','',1280,77,-28));
const sd=at('sd','sd',point('','',1265,50,29));
const gem=at('gem','gem',point('','',1750,93));
const wave=(p,units,line,when={zone:p.id},targets=units.map(u=>u.id))=>({id:p.id,site:p,units,targets,when,radio:line,objective:p.name});
const waves=[
  wave(walkway,aUnits,null,{start:true},[]),
  wave(gallery,bUnits,'s04-t02',undefined,projectorUnits.map(u=>u.id)),
  wave(dome,[mj,sd],'s04-t04'),
  wave(deck,[gem],'s04-t08')
];
const get=(r,id)=>r.units.find(u=>u.id===id);
const down=(r,id)=>r.priorDefeats.has(id)||get(r,id)?.hp===0;
const duoDown=r=>down(r,'midjourney')&&down(r,'sd');
const projectors=r=>projectorUnits.filter(u=>down(r,u.id)).length;
const emitLine=(r,n)=>{if(!r.stage.arenaRank)r.radio('s04-t'+String(n).padStart(2,'0'));};
const scanned=r=>r.scanUntil>r.time;
const near=(a,p,v=12)=>horizontal(a,p)<p.radius&&Math.abs(a.y-p.height)<v;

function jam(run,seconds){
  if(!run.fireControl)return;
  const duration=seconds*(run.frame.opticalResistance??1);
  run.lockBlockedUntil=Math.max(run.lockBlockedUntil??0,run.time+duration);
  Object.assign(run.fireControl,{phase:'lost',elapsed:0,progress:0,ring:null,hold:lockLostSeconds*(run.frame.opticalResistance??1)});
}
function movement(run,u,dt,altitude,pace=1,rim=90){
  const a=run.actor,yaw=bearing(u,a),radial=clamp((horizontal(u,a)-u.spec.range)/26,-1,1);
  const tangent=u.flight.side*(u.aim?.20:.64),speed=u.spec.speed*pace;
  let x=(Math.sin(yaw)*radial+Math.cos(yaw)*tangent)*speed,z=(-Math.cos(yaw)*radial+Math.sin(yaw)*tangent)*speed;
  const range=horizontal(u,u.home);
  if(range>rim-13){
    x+=(u.home.x-u.x)/range*u.spec.speed;
    z+=(u.home.z-u.z)/range*u.spec.speed;
  }
  if(u.flight.dash>0){
    u.flight.dash=Math.max(0,u.flight.dash-dt);x=u.flight.dashX*u.spec.speed*2;z=u.flight.dashZ*u.spec.speed*2;
  }
  u.yaw=wrap(u.yaw+clamp(wrap(yaw-u.yaw),-5*dt,5*dt));
  u.vx+=(x*movementScale-u.vx)*ease(8,dt);u.vz+=(z*movementScale-u.vz)*ease(8,dt);
  const floor=terrainHeight(u,run.stage),top=flightCeiling(u,run.stage);
  u.vy+=(clamp((altitude-u.y)*3,-38*movementScale,33*movementScale)-u.vy)*ease(6,dt);
  limitMotion(u,enemySpeed(u,u.spec.speed*2));
  const fromX=u.x,fromZ=u.z;
  moveBody(u,u.vx,u.vz,dt,run.stage);
  // COLLIDE-3: the dome drum, the armillary sphere and the gallery walls are solid now (as COLLIDE-2 did for the
  // chapter 3 ring deck). A flight held against one for 0.8 s turns the other way and climbs for 1.5 s.
  // COLLIDE-4: judged over 0.8 s windows (a body sliding slowly along a rib never stayed "held" frame by frame), and
  // under a rib or the drum's rim (the ceiling within 4 m) it dives out instead of climbing into it.
  const w=u.flight.held??={t:0,ask:0,got:0};
  w.t+=dt;w.ask+=Math.hypot(u.vx,u.vz)*dt;w.got+=Math.hypot(u.x-fromX,u.z-fromZ);
  if(w.t>=.8){
    if(w.ask>.4&&w.got<w.ask*.35){u.flight.side*=-1;u.flight.climbUntil=run.time+1.5;u.flight.climbDir=top-u.y<4?-1:1;}
    w.t=w.ask=w.got=0;
  }
  if(run.time<(u.flight.climbUntil??0))u.vy=(u.flight.climbDir??1)>0?Math.max(u.vy,10*movementScale):Math.min(u.vy,-10*movementScale);
  u.y=clamp(u.y+u.vy*dt,floor,top);
}
function evade(run,u,seconds=.33){
  const x=Math.cos(u.yaw)*(u.flight.side*=-1),z=Math.sin(u.yaw)*u.flight.side;
  Object.assign(u.flight,{dash:seconds,dashX:x,dashZ:z});
  run.emit('enemyBoost',{id:u.id,pos:center(u),dx:x,dz:z});
}

function summon(run,u,n){
  if(run.stage.arenaRank)return;
  const units=[-1,1].map(side=>at('sd-blob-'+n+'/'+side,'blob',
    {x:u.x+side*12,z:u.z+11,height:u.y+7}));
  run.spawnFlight({id:dome.id,units});
}
function orbit(run,u){
  const origin=center(u),target=center(run.actor),yaw=bearing(u,run.actor);
  const pos={x:origin.x,y:Math.max(run.stage.arena?3:51,Math.min(origin.y,target.y)),z:origin.z};
  run.hazards.push({id:++run.serial,ownerId:u.id,kind:'sweep',pos,end:{...pos,z:pos.z-140},yaw,pitch:0,arc:1.5,
    age:-.88,life:1.18,reach:145,radius:1.45,damage:380,impact:230,hit:new Set(),color:ink.gold});
}
function orbitalThree(run,u){
  const a=run.actor;
  for(let i=0;i<3;i++){
    const lead=.18+i*.13,x=a.x+a.vx*lead+(i-1)*8,z=a.z+a.vz*lead+i*4;
    const y=terrainHeight({x,y:a.y,z,radius:a.radius},run.stage);
    run.hazards.push({id:++run.serial,ownerId:u.id,kind:'blast',pos:{x,y,z},age:-1.04-i*.34,life:.26,
      radius:8,high:y+7.5,damage:420,impact:260,hit:new Set(),orbital:true});
  }
  u.landingAt=run.time+1.72;u.landingUntil=u.landingAt+1.2;
  u.orbitalCast=true;
  u.nextOrbit=run.time+9;
  emitLine(run,10);
}
function stellarBits(run,u,fire){
  const p=center(u),a=center(run.actor),poses=run.stellarBits??=[];
  poses.length=0;
  for(let i=0;i<6;i++){
    const phase=run.time*1.25+i*Math.PI/3;
    const bit={x:p.x+Math.sin(phase)*12,y:p.y+4+Math.cos(phase*2)*3,z:p.z+Math.cos(phase)*12};
    poses.push(bit);
    if(!fire||distance(bit,a)>126)continue;
    const angle=unit(a.x-bit.x,a.y-bit.y,a.z-bit.z);
    const bolt=run.shot('enemy',bit,angle,141,55,32,130,'pulse',null,0);
    bolt.color=ink.sapphire;bolt.ownerId=u.id;
  }
}
function pilot(run,u,dt){
  if(u.departing){
    const speed=enemySpeed(u,Math.hypot(61,41));
    const rate=speed/Math.hypot(61,41);
    u.y=Math.min(run.stage.limits.ceiling,u.y+41*rate*dt);
    moveBody(u,Math.sin(u.yaw)*61*rate,-Math.cos(u.yaw)*61*rate,dt,run.stage);
    if(run.time>=u.departing){u.departed=true;run.zones.add('gem-retreated');run.emit('gemDeparted',{id:u.id,pos:center(u)});}
    return true;
  }
  if(u.type==='projector'||u.type==='librarian')return true;
  if(u.stagger||u.recoil){u.vx=u.vy=u.vz=0;if(u.type==='gem'&&u.bossPhase===2)stellarBits(run,u,false);return true;}
  const a=run.actor,range=horizontal(u,a);
  if(u.type==='optical'){if(range<=500)updateVolley(run,u,dt);return true;}
  if(u.type==='midjourney'){
    if(range<138&&run.time>=(u.nextBrush??0)){
      orbit(run,u);u.nextBrush=run.time+6.8;
      if(!scanned(run))jam(run,3);
      run.flashUntil=run.time+.85;
      run.echoes=(run.stage.arena?[-9,9]:[-17,-8,8,17]).map(x=>({x:u.x+x,y:u.y+u.center,z:u.z+x*.25}));
    }
    movement(run,u,dt,(run.stage.arena?14:70)+9*Math.sin(run.time*.73),.82,78);
    return true;
  }
  if(u.type==='sd'){
    if(range<98&&!u.aim&&run.time>=(u.nextDash??0)){evade(run,u,.25);u.nextDash=run.time+2.8;}
    movement(run,u,dt,51+3*Math.sin(run.time*2),.92,72);
    updateVolley(run,u,dt);return true;
  }
  if(u.type==='gem'){
    const next=u.nextOrbit??=run.time+2.8;
    const landed=run.time>=u.landingAt&&run.time<u.landingUntil;
    if(run.time>=next&&range<160)orbitalThree(run,u);
    if(landed){
      u.flight.dash=0;u.aim=null;
      movement(run,u,dt,68,.12,95);
    }else{
      const descending=u.landingUntil>run.time;
      movement(run,u,dt,descending?68:84+8*Math.sin(run.time*.71),descending?.28:1,93);
      if(!descending)updateVolley(run,u,dt);
    }
    if(u.bossPhase===2){
      const fire=!landed&&run.time>=(u.nextBits??0);
      if(fire)u.nextBits=run.time+2.75;
      stellarBits(run,u,fire);
    }
    return true;
  }
  if(horizontal(a,u.home)>106||Math.abs(a.y-u.home.y)>50)return true;
  if(u.type==='blob'){
    const incoming=run.projectiles.find(p=>p.owner==='player'&&Math.hypot(p.x-u.x,p.y-u.y-u.center,p.z-u.z)<10&&
      p.vx*(u.x-p.x)+p.vz*(u.z-p.z)+p.vy*(u.y+u.center-p.y)>0);
    if(incoming&&range<95&&run.time>=(u.nextWarp??0)&&run.random()<.32){
      moveBody(u,Math.cos(u.yaw)*u.flight.side*8,Math.sin(u.yaw)*u.flight.side*8,1,run.stage);
      u.flight.side*=-1;u.nextWarp=run.time+4.4;
      if(run.targetId===u.id)jam(run,.48);
      run.emit('enemyBoost',{id:u.id,pos:center(u),dx:Math.cos(u.yaw),dz:Math.sin(u.yaw)});
    }
  }
  movement(run,u,dt,u.home.y,u.type==='blob'?.78:.65,77);
  updateVolley(run,u,dt);return true;
}
function update(run,dt){
  const a=run.actor;
  if(!run.stage.arenaRank){
    if(a.z<=gallery.z&&a.z>=gallery.z-80&&Math.abs(a.x)<65&&a.y>27&&a.y<71)run.zones.add(gallery.id);
    if(run.waves.has(gallery.id)){
      if(!run.zones.has(library.id)&&near(a,library,8)){
        run.zones.add(library.id);run.spawnFlight({id:'library',units:[at('perplexity','librarian',{...library,z:library.z-12},50,{faction:'neutral'})]});
        run.emit('zone',{id:library.id,pos:{x:library.x,y:library.height,z:library.z}});
        emitLine(run,3);
      }
      if(a.z<=dome.z+7&&a.z>dome.z-60&&Math.abs(a.x)<45&&a.y>=46&&a.y<95)run.zones.add(dome.id);
    }
    if(duoDown(run)&&a.z<=deck.z+5&&a.z>deck.z-78&&Math.abs(a.x)<42&&a.y>55&&a.y<112)run.zones.add(deck.id);
    if(run.waves.has(deck.id))run.domeOpen=Math.min(1,(run.domeOpen??0)+dt/1.3);
  }
}
function event(run,type,e){
  if(type==='enemyRay'&&run.firingUnit?.id==='gem')e.color=ink.sapphire;
  if(type==='radio'&&e.key==='s04-t04'){
    const artist=get(run,'sd');
    if(artist?.hp>0)summon(run,artist,1);
    emitLine(run,5);
  }
  if(type==='radio'&&e.key==='s04-t08')emitLine(run,9);
  if(type==='destroy'){
    if(e.id==='sd')emitLine(run,6);
    if(e.id==='midjourney')emitLine(run,7);
  }
  if(type==='hit'&&e.id==='sd'){
    const u=get(run,'sd');
    if(u.hp>0&&u.hp<=u.maxHp*.5&&!u.reinforced){u.reinforced=true;summon(run,u,2);}
  }
  if(type!=='hit'||e.id!=='gem')return;
  const u=get(run,'gem');
  if(u.bossPhase===1&&u.hp<=u.maxHp/2){
    u.bossPhase=2;run.emit('bossPhase',{id:u.id,phase:2,pos:center(u)});
  }
  if(e.slot!==undefined){
    u.hitSlots=(u.hitSlots??0)|(1<<e.slot);
    if(u.bossPhase===2&&u.orbitalCast&&(u.hitSlots&(u.hitSlots-1)))emitLine(run,11);
  }
  if(u.hp!==u.spec.retreatAP||u.departing)return;
  u.departing=run.time+1.55;u.aim=null;u.stagger=0;u.recoil=0;
  for(const p of run.projectiles)if(p.ownerId===u.id)p.life=0;
  run.hazards=run.hazards.filter(h=>h.ownerId!==u.id);
  run.stellarBits=[];
  jam(run,.6);emitLine(run,12);
  run.emit('gemRetreat',{id:u.id,pos:center(u)});
  run.emit('enemyBoost',{id:u.id,pos:center(u),dx:Math.sin(u.yaw),dz:-Math.cos(u.yaw)});
}
function noteSlot(run,slot){
  const u=get(run,'gem');
  if(!u||u.departing)return;
  u.slotRepeat=u.lastSlot===slot?(u.slotRepeat??0)+1:1;
  u.lastSlot=slot;
  u.patternRead=u.slotRepeat>=3;
}
function damage(run,u,amount,{by,swing}){
  if(u.type==='librarian')return 0;
  if(u.type!=='gem'||by!=='player'||swing?.slot===undefined||u.stagger>0||run.time>=u.landingAt&&run.time<u.landingUntil)return amount;
  if(u.patternRead&&swing.slot===u.lastSlot&&run.time>=(u.nextPatternEvade??0)&&run.random()<.40){
    u.nextPatternEvade=run.time+.48;
    evade(run,u);
    if(run.targetId===u.id)jam(run,.62);
    return 0;
  }
  return amount;
}
function scanReady(run){
  const galleryScan=run.waves.has(gallery.id)&&!run.waves.has(dome.id)&&projectors(run)<4&&!run.zones.has('illusion-scanned');
  const fogScan=run.waves.has(dome.id)&&!duoDown(run)&&!scanned(run);
  return galleryScan||fogScan;
}
function contact(run){
  if(run.combatComplete||run.stage.arenaRank)return null;
  if(!run.waves.has(gallery.id))return gallery;
  if(!run.waves.has(dome.id))return dome;
  if(duoDown(run)&&!run.waves.has(deck.id))return deck;
  return null;
}
const mission={
  chainOf:{'s04-t05':'raven-s04-t04','s04-t09':'raven-s04-t08','s04-t10':'raven-s04-t09'},
  scanner:true,scanPulse:true,fieldRadio:false,pagedRadio:true,liveLaunch:true,closingRadio:['s04-t13'],
  earnings:observatoryReport,flags:r=>({projectors:projectors(r),library:r.zones.has(library.id)}),
  bonusDetail:r=>['프로젝터 · 서재',r.projectors,r.library],
  init(run,record){
    if(!record)emitLine(run,1);
    if(record&&run.zones.has(library.id)&&!get(run,'perplexity'))
      run.spawnFlight({id:'library',units:[at('perplexity','librarian',{...library,z:library.z-12},50,{faction:'neutral'})]});
  },
  event,pilot,update,contact,damage,noteSlot,
  secondaryRange:r=>r.waves.has(gallery.id)&&!r.waves.has(dome.id)&&projectors(r)<4?.70:1,
  input(run,i){
    if(i.scan&&scanReady(run)){
      i.scan=false;run.scanUntil=run.time+12;
      run.zones.add('illusion-scanned');
      run.lockBlockedUntil=run.time;
      run.emit('observatoryScan',{pos:center(run.actor)});
    }
  },
  interaction:r=>scanReady(r)?'scan':null,
  weatherMask:r=>(!r.stage.arenaRank&&projectors(r)<4?1:0)|2,
  skyAltitude:r=>56+(r.domeOpen??0)*12,
  scanLabel:r=>{
    if(r.combatComplete)return null;
    if(r.waves.has(deck.id)){
      const u=get(r,'gem');
      const opening=r.time>=u.landingAt&&r.time<u.landingUntil;
      if(u.departing)return {text:'젬 긴급 퇴각',color:'#f5a35b'};
      if(opening)return {text:'궤도 레이저 착지 · 집중 사격',color:'#f5a35b'};
      if(u.patternRead)return {text:'사격 패턴 노출 · 무장 교대',color:'#f5a35b'};
      return null;
    }
    if(r.waves.has(gallery.id)&&!r.waves.has(dome.id)&&projectors(r)<4){
      if(!r.zones.has('illusion-scanned'))return {text:'스캔 · 가짜 통로 식별',color:'#f5a35b'};
      if(scanned(r))return {text:'가짜 통로 표시',color:'#85d8d3'};
    }
    return null;
  },
  marker:(u,r)=>u.type==='projector'&&r.zones.has('illusion-scanned')?{color:ink.amber,height:13}:null,
  fixture(r,s){
    const revealed=r.zones.has('illusion-scanned'),remaining=projectors(r)<4;
    if(s.fixture==='illusion')return {visible:remaining&&!revealed};
    if(s.fixture==='passage')return {visible:revealed};
    if(s.fixture==='projector')return {visible:revealed&&!down(r,s.target)};
    if(s.fixture==='hatch')return {x:s.side*(r.domeOpen??0)*57};
    return {yaw:r.time*.35};
  }
};
export const stage4=placeEmplacements(installBossSupplies({...tidal,...observatoryField,id:'raven-orbital-observatory',episode:4,seed:44071,title:'환각의 궤도 관측소',
  addScenery:addRavenScenery,ravenLook:ravenLook(4),launchSky:'night',
  english:['ORBITAL','OBSERVATORY.'],area:'OBSERVATORY',place:'프론티어 궤도 관측소',
  summary:['스캔으로 환각 갤러리의 통로를 확인하라.','유리 돔을 지나 프론티어 에이스를 물리쳐라.'],
  briefing:radio['s04-t01'][1],optional:'프로젝터 4기 +24,000 CR · 숨은 서재 +35,000 CR',
  winLabel:'젬 긴급 퇴각',victory:'궤도 관측소 점거 완료',reward:260000,
  flightArt:museum.flightArt,openingArt:museum.openingArt,start:{x:walkway.x,z:walkway.z},
  limits:{x:183,z:1040,ceiling:153},
  bossCamera:{sd:{range:130,distance:10,height:6.5,shoulder:-6.5},
    midjourney:{range:130,distance:11,height:6,shoulder:4.5}},
  setting:{...tidal.setting,nightFog:ink.violet,skyGain:.22,metal:0x454158,signal:ink.gold,lightPools:[],
    light:{key:ink.ivory,shade:ink.pastel,sunDisc:0},altitudeSky:{from:56,to:68,zenith:ink.sapphire,nadir:ink.starlight,skyZenith:0x070d21,skyNadir:0x31446c,stars:true}},
  atmosphere:{...tidal.atmosphere,density:.25,cloudInk:ink.pastel,cloudDensity:.64,banks:[[0,70,-325,125,15,130]]},
  field:{...tidal.field,road:{points:[[0,975],[0,-970]],width:54},serviceRoads:[]},
  structures:[],relief:[],features:[],fragile:{props:[]},gallery:[],overhangs:[],holograms:[],
  scheduled:false,plan:null,patrols:[],encounters:[],musicEvents:[],crewCues:{},reinforcements:[],zones:[],services:[],
  engagement:{requiredTargets:['midjourney','sd']},bounties:{blob:2000,optical:2500,wall:3500},
  checkpoints:[
    {...point('observatory-dome','유리 돔 진입 전',1100,48),beforeWave:dome.id,yaw:0},
    {...point('observatory-deck','망원경 데크 진입 전',1550,58.17),beforeWave:deck.id,yaw:0}
  ],
  emplacementRestZones:[library,{...point('glass-dome-duel','',1280,55),radius:116,verticalRange:80},
    {...point('telescope-duel','',1750,93),radius:120,verticalRange:90}],
  intro:{
    midjourney:{type:'B2',seconds:1.8,card:{name:'미드저니',frame:'팔레트 미라주'},music:'boss',seal:true},
    sd:{type:'B2',seconds:1.8,card:{name:'SD',frame:'디퓨전 스파크'},music:'boss',seal:true},
    gem:{type:'B4',seconds:1.8,card:{name:'젬',frame:'더블 스텔라'},music:'boss',seal:false,afterRadio:true,
      warning:r=>duoDown(r)&&r.actor.z<deck.z+70&&Math.abs(r.actor.x)<52},
  },
  checklist:[
    {id:'gallery',label:gallery.name,rule:{zone:gallery.id}},
    {id:'projectors',label:'환각 프로젝터 · 선택',targets:projectorUnits.map(u=>u.id)},
    {id:'library',label:'2층 별관 · 선택',rule:{zone:library.id}},
    {id:'duo',label:'미드저니 · SD 격파',targets:['midjourney','sd']},
    {id:'gem',label:'젬 퇴각',rule:{zone:'gem-retreated'}}
  ],
  radar:false,objectives:waves.map(w=>w.objective),win:{zone:'gem-retreated'},waves,mission,enemies:{...types,[squadronType]:squadronSpec(types.blob)},
  squadrons:[
    {id:'observatory-walkway',size:10,interval:16,active:r=>!r.waves.has(gallery.id),ahead:()=>gallery},
    {id:'observatory-gallery',size:10,interval:16,active:r=>r.waves.has(gallery.id)&&!r.waves.has(dome.id),ahead:()=>dome},
  ],
  radio:{...radio,clear:radio['s04-t13']},signal:r=>'프로젝터 '+projectors(r)+' / 4'
},[
  {id:'observatory-duo',point:point('','',1058,40),after:'observatory-dome',bosses:['sd','midjourney'],chain:true,
    available:r=>r.waves.has(gallery.id)&&!r.waves.has(dome.id)},
  {id:'observatory-gem',point:point('','',1508,51.05),after:'observatory-deck',bosses:['gem'],
    available:r=>duoDown(r)&&!r.waves.has(deck.id)},
]),{[gallery.id]:[
  optionalEmplacement('observatory-ef','EF',-30,35,975-1027,-Math.PI+Math.PI/9,
    r=>975-r.actor.z>=948&&975-r.actor.z<1004&&r.actor.y>=49&&!r.waves.has(dome.id)),
]});
export function observatoryArena(entry,reward){
  const id='midjourney',opponent={id,type:id,altitude:14};
  const spec={...types[id],name:entry.frameName,hp:entry.ap,stability:entry.acs,
    cycle:types.sd.cycle,volley:types.sd.volley};
  return buildDuel(entry,{id:'arena-d-15',grade:'D',episode:4,source:stage4,opponent,spec,reward,
    mission:{scanner:true,scanPulse:true,
      pilot(run,u,dt){
        if(u.stagger||u.recoil){u.vx=u.vy=u.vz=0;return true;}
        if(u.hp>u.maxHp*entry.phase2AP/entry.ap){
          pilot(run,u,dt);
        }else{
          if(!u.diffusion){
            u.diffusion=true;u.bossPhase=2;
            run.emit('bossPhase',{id:u.id,phase:2,pos:center(u)});
          }
          if(run.time>=(u.nextDash??0)&&!u.aim){evade(run,u,.25);u.nextDash=run.time+2.8;}
          movement(run,u,dt,6+3*Math.sin(run.time*2),.92,72);
          updateVolley(run,u,dt);
        }
        return true;
      },
      input(run,i){if(i.scan){run.scanUntil=run.time+12;run.lockBlockedUntil=run.time;}},
      interaction:run=>run.lockBlockedUntil>run.time?'scan':null
    }});
}

stage4.openingArt = './assets/art/raven-stage04.webp';

// COLLIDE-2: colliders from the drawn scene, one per object (tools/solids_extract.mjs -> native/solids/).
import solids04 from './solids/stage04.mjs';
import {attachSolids as attachSolids04} from './solids.mjs';
attachSolids04(stage4,solids04);
