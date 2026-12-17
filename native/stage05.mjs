import {squadronSpec,squadronType} from '../engine/enemy-flight.mjs';
import {installBossSupplies} from './boss-supply.mjs';
import {arenaStage as buildDuel} from './arena-venue.mjs';
import {enemies,stageList} from '../content/stages.mjs';
import {ravenFrames as frames} from '../content/frames.mjs';
import {bearing,center,clamp,displaySpeedKmh,distance,ease,horizontal,moveBody,touchSolids,unit} from '../engine/space.mjs';
import {flyEnemy,updateVolley} from '../engine/enemy-flight.mjs';
import {cutAssault,enemySpeed,movementScale} from '../engine/assault-drive.mjs';
import {highwayReport} from './profile.mjs';
import {radio} from './stage.mjs';
import {boostRings,highwayCover,highwayInk,highwayLength,highwayPoint,highwayStation,highwaySurface,highwayZones,
  onTrain,railMetres,railOffset,railStation,siriGate,trainCars,trainCruiseRatio,trainHeight,trainInitialStation,trainLocal,
  trainBrakingSeconds,trainTerminalSeconds,trainWorld} from './highway-layout.mjs';

const tidal=stageList.find(s=>s.setting?.style==='tidal');
const [a,b,c,d]=highwayZones;
const boss={patterns:{},phases:[{at:1,rotation:[]}]};
export const trainCruiseSpeed=frames.commander.assaultSpeed*trainCruiseRatio;
export const terminalSeconds=trainTerminalSeconds;
const terminalMetres=railMetres(d.s),routeEnd=railMetres(highwayLength);
const terminalSpeed=(routeEnd-terminalMetres-trainCruiseSpeed*trainBrakingSeconds/2)/(terminalSeconds-trainBrakingSeconds/2);
const brakeRate=(trainCruiseSpeed-terminalSpeed)/trainBrakingSeconds;
const brakingDistance=(trainCruiseSpeed+terminalSpeed)*trainBrakingSeconds/2;
export const grokRushSpeed=145*movementScale;
function brakingTime(nose){
  const distance=Math.max(0,railMetres(nose)-terminalMetres);
  if(distance>=brakingDistance)return trainBrakingSeconds+(distance-brakingDistance)/terminalSpeed;
  return 2*distance/(trainCruiseSpeed+Math.sqrt(trainCruiseSpeed**2-2*brakeRate*distance));
}
const trainSpeed=age=>Math.max(terminalSpeed,trainCruiseSpeed-age*brakeRate);
const fallLine=-20;
function addHighwayScenery(root,stage){
  const data=root.userData,dispose=data.dispose,update=data.updateFieldObjects;
  let closed=false;
  const ready=import('./highway-field.mjs').then(({attachHighway})=>{
    if(!closed)attachHighway(root,stage);
  });
  data.prepareEquipment=async (compact,renderer)=>{
    await ready;
    if(!closed)await data.prepareHighway(compact,renderer);
  };
  data.updateFieldObjects=run=>{
    update?.(run);
    data.updateHighway?.(run);
  };
  data.dispose=()=>{
    closed=true;
    dispose();
  };
}
const volley=(damage,impact,count,interval,reach,speed,windup)=>({damage,impact,count,interval,reach,speed,windup});
const trainCasts=enemies.bulwark.boss.patterns;
const engineBoss={engageRange:152,patterns:{
  cannon:{...trainCasts.cannon,name:'기관부 쌍열포',damage:425},
  cross:{...trainCasts.cross,name:'기관부 교차 레이저',damage:510,windup:1.48},
},phases:[{at:1,rotation:['cannon'],recovery:1.20,opening:1.45},
  {at:.55,rotation:['cross','cannon'],recovery:1.03,opening:1.65}]};
const types={
  check:{...enemies.drone,name:'블루체크 드론',hp:620,stability:200,cycle:2.7,speed:31,range:48,
    volley:{...volley(45,36,3,.16,132,145,.39),ray:true,bolt:true}},
  bot:{...enemies.spam,name:'그록 봇',hp:1650,stability:520,cycle:2.4,speed:28,range:36,
    volley:volley(38,37,6,.085,128,157,.43)},
  // TURRET-VISUAL: drawn with the TA twin-barrel turret on the train sockets (render only).
  turret:{...enemies.spam,model:'observatory-relay',turretModel:'TA',emplacementKind:'EG',
    name:'열차 대공 포탑',hp:1050,stability:380,center:1.15,radius:1.55,cycle:3.65,speed:0,
    volley:volley(72,60,3,.17,132,165,.52)},
  cargo:{...enemies.spam,model:'observatory-relay',name:'화물 데이터 코어',hp:2600,stability:99999,center:1.85,radius:2.2,speed:0},
  engine:{...enemies.spam,model:'observatory-relay',name:'HYPER-TRAIN-09 기관부 코어',hp:8500,stability:1600,center:2.2,radius:3,
    boss:engineBoss,staggerDuration:3.2,directMultiplier:2,cycle:4.4,speed:0,volley:{...volley(220,290,1,0,165,200,.78),ray:true}},
  grok:{...enemies.spam,model:'rebellion',name:'그록 · 리벨리온 X 3',hp:14600,retreatAP:3650,stability:1850,
    boss,center:4.2,radius:5.1,cycle:1.65,speed:37,range:39,volley:volley(44,34,12,.072,170,195,.36)},
  doge:{...enemies.drone,name:'도지 메카',model:'drone',hp:420,stability:145,radius:1.35,center:1.25,speed:72},
  siri:{...enemies.spam,name:'시리',model:'elysion',hp:1,stability:1,radius:2,center:3.5,speed:0},
};
const at=(id,type,p,offset=0,extra={})=>({id,type,x:p.x,z:p.z,altitude:p.height+offset,
  home:{x:p.x,y:p.height+offset,z:p.z},...extra});
const group=(prefix,type,n,s,delta,alt=0)=>Array.from({length:n},(_,i)=>
  at(prefix+'-'+(i+1),type,highwayPoint(s+i*delta,(i%2?-1:1)*(10+i%3*7)),alt+i%3));
const get=(r,id)=>r.units.find(u=>u.id===id);
const down=(r,id)=>r.priorDefeats.has(id)||get(r,id)?.hp===0;
const cargoIds=['socket-core-2','socket-core-3','socket-core-4'];
const engineId='socket-engine-core';
const siri=at('siri','siri',highwayPoint(333,53),0,{faction:'neutral'});
const onRail=(pose,id,type)=>at(id,type,pose,8.1,{trainSocket:id});
const trainUnits=[
  ...Array.from({length:6},(_,i)=>onRail(highwayPoint(trainInitialStation-i*18,railOffset),
    'socket-turret-'+(1+Math.floor(i/2))+'-'+(1+i%2),'turret')),
  ...cargoIds.map((id,i)=>onRail(highwayPoint(trainInitialStation-34-i*28,railOffset),id,'cargo')),
];
const line=(r,id)=>r.radio('s05-t'+id);
const wave=(site,units,radio=null,when={zone:site.id},objective=site.name)=>({id:site.id,site,units,radio,when,objective});
const waves=[
  wave(a,[siri],null,{start:true},'톨게이트 돌파'),
  wave(b,[...trainUnits,...group('escort','check',6,940,55,9)],'s05-t05',undefined,'광대역 수송열차 추격'),
  wave(c,[at('grok','grok',highwayPoint(2244,23),55)],'s05-t06',undefined,'그록 난입'),
  wave(d,[onRail(highwayPoint(3796,railOffset),engineId,'engine')],'s05-t10',undefined,'터널 진입 전 기관부 파괴'),
];
const gates=wave({id:'toll-guards'},[...group('toll-check','check',8,215,49,7),...group('toll-bot','bot',4,254,117)]);

function surface(x,z,y){return highwaySurface(x,z,y)??-60;}
const support=p=>surface(p.x,p.z,p.y+(p.grounded?2.7:0));
function deckEntry(a,b){
  const count=Math.max(1,Math.ceil(distance(a,b)/14));
  for(let i=1;i<=count;i++){
    const t=i/count,x=a.x+(b.x-a.x)*t,y=a.y+(b.y-a.y)*t,z=a.z+(b.z-a.z)*t;
    const floor=highwaySurface(x,z,y+3.5);
    if(floor!=null&&y<=floor-.08&&y>floor-4)return t;
  }
  return Infinity;
}
const bridgeCover=[2570,3290].flatMap(s=>[-58,62].map(side=>{
  const p=highwayPoint(s,side);
  return {id:'pylon-'+s+'/'+side,x:p.x,z:p.z,w:10,d:14,bottom:0,h:160};
}));
const tollBlocks=[-24,-8,8,24].map(x=>{
  const p=highwayPoint(205,x);
  return {id:'toll-bar/'+x,x:p.x,z:p.z,w:12.2,d:.4,bottom:p.height+1.37,h:p.height+1.72};
});
const checkpoint=(site,name)=>({...highwayPoint(site.s-16),id:site.id+'-checkpoint',name,beforeWave:site.id});
const zone=(r,id,pos)=>{
  if(r.zones.has(id))return false;
  r.zones.add(id);
  const station=highwayStation(pos.x,pos.z);
  const signal=highwayPoint(station.s+12,clamp(station.side,-20,20));
  r.emit('zone',{id,pos,xrPosition:{x:signal.x,y:signal.height+.6,z:signal.z}});
  return true;
};
function trainSupport(run,p){
  if(!run.train||run.train.broken)return -60;
  for(const car of run.train.cars){
    const roof=car.height+trainHeight;
    if(p.y>=roof-.72&&onTrain(p,car,p.radius*.22))return roof;
  }
  return -60;
}
function syncTrain(run){
  for(const car of run.train.cars)for(const [id,local] of Object.entries(car.car.sockets)){
    const u=get(run,id);
    if(!u)continue;
    Object.assign(u,trainWorld(car,...local),{yaw:car.yaw});
  }
}
function beforeMove(run,input,dt){
  const train=run.train;
  if(!train||train.broken||run.combatComplete)return;
  const actor=run.actor,oldCars=train.cars,index=oldCars.findIndex(car=>
    Math.abs(actor.y-car.height-trainHeight)<.12&&actor.vy<=.5&&onTrain(actor,car,actor.radius*.22));
  const travelled=railMetres(train.nose);
  const cruise=Math.min(dt,Math.max(0,(terminalMetres-travelled)/trainCruiseSpeed));
  train.brakingAge=Math.min(terminalSeconds,train.brakingAge+(dt-cruise));
  const ramp=Math.min(train.brakingAge,trainBrakingSeconds);
  const distance=(trainCruiseSpeed-.5*brakeRate*ramp)*ramp+terminalSpeed*(train.brakingAge-ramp);
  const metres=train.nose>=d.s||cruise<dt?terminalMetres+distance:travelled+trainCruiseSpeed*cruise;
  train.nose=train.brakingAge>=terminalSeconds-1e-8?highwayLength:railStation(metres);
  train.speed=trainSpeed(train.brakingAge);
  train.cars=trainCars(train.nose);
  if(index!==-1){
    const local=trainLocal(actor,oldCars[index]);
    Object.assign(actor,trainWorld(train.cars[index],local.x,trainHeight,local.z));
  }
  syncTrain(run);
}
function afterMove(run){
  const actor=run.actor,p=highwayStation(actor.x,actor.z);
  const previous=run.highwayProgress??p;
  run.highwayProgress=p;
  if(actor.y<fallLine){
    const safe=highwayPoint(clamp(p.s,0,highwayLength-25),clamp(p.side,-26,26));
    Object.assign(actor,{x:safe.x,y:safe.height,z:safe.z,vx:0,vy:0,vz:0,grounded:true});
    cutAssault(run,'roadRecovery');
    const damage=Math.min(350,Math.max(0,actor.hp-1));
    actor.hp-=damage;
    run.stats.received+=damage;
    run.emit('roadRecovery',{pos:center(actor),damage});
    return;
  }
  const inLane=side=>side>=siriGate.left&&side<=siriGate.right;
  const inSpur=p.s>=siriGate.start&&p.s<siriGate.end&&inLane(p.side);
  if(inSpur&&Math.abs(actor.y-p.height)<15&&zone(run,'siri-visited',center(actor)))line(run,'03');
  if(previous.s<siriGate.bar&&p.s>=siriGate.bar&&run.zones.has('siri-visited')&&!run.zones.has('siri-crossed')){
    const t=(siriGate.bar-previous.s)/(p.s-previous.s);
    const side=previous.side+(p.side-previous.side)*t;
    if(inLane(side)){
      const y=(run.previousFoot??actor.y)*(1-t)+actor.y*t;
      zone(run,'siri-crossed',center(actor));
      if(y>=highwayPoint(siriGate.bar,side).height+siriGate.jump){
        zone(run,'siri-chip',center(actor));line(run,'04');
      }else zone(run,'siri-toll',center(actor));
    }
  }
  run.previousFoot=actor.y;
  for(const ring of boostRings){
    const id='ring-'+ring.s;
    if(previous.s>ring.s||p.s<ring.s||p.s===previous.s||run.zones.has(id))continue;
    const t=(ring.s-previous.s)/(p.s-previous.s);
    const side=previous.side+(p.side-previous.side)*t;
    const altitude=actor.y-ring.height+actor.center;
    if((side/20)**2+((altitude-9)/13)**2>1)continue;
    zone(run,id,center(actor));
    Object.assign(actor,{en:actor.maxEn,enDepleted:false,awaitFlyRelease:false});
    run.ringFlash={s:ring.s,until:run.time+.55};
    run.emit('repair',{id:'en-ring',pos:center(actor)});
  }
}

function chase(run,u,dt,speed,level,keep=0){
  const a=run.actor,angle=bearing(u,a),r=horizontal(u,a);
  const pace=clamp((r-keep)/12,-.7,1);
  u.yaw=angle;
  const vy=(level-u.y)*ease(4.4,dt)/dt;
  const flat=enemySpeed(u,speed)*pace;
  const scale=Math.min(1,enemySpeed(u,u.spec.speed*2)/Math.max(1e-8,Math.hypot(flat,vy)));
  moveBody(u,Math.sin(angle)*flat*scale,-Math.cos(angle)*flat*scale,dt,run.stage);
  u.y+=vy*scale*dt;
}
function launchDoge(run,u){
  const p={x:u.x,z:u.z,height:u.y};
  run.spawnFlight({id:'doge-launch',units:[-1,1].map((side,i)=>at('doge-'+(i+1),'doge',
    {...p,x:p.x+side*8,z:p.z+side*3},4))});
  line(run,'09');
}
function restoreGrok(run,u){
  if(u&&run.zones.has('grok-subdued')){
    Object.assign(u,{hp:u.spec.retreatAP,departing:null,departed:true,aim:null});
    return true;
  }
  return false;
}
function flee(run,u,route){
  if(u.departing||u.departed)return;
  zone(run,route,center(u));
  u.departing=run.time+1.25;
  u.aim=null;u.stagger=u.recoil=0;u.dashPhase=null;
  for(const shot of run.projectiles)if(shot.ownerId===u.id)shot.life=0;
  for(const other of run.units)if(other.type==='doge')other.departed=true;
  line(run,route==='grok-subdued'?'11b':'11a');
  run.emit('enemyBoost',{id:u.id,pos:center(u),dx:Math.sin(u.yaw),dz:-Math.cos(u.yaw)});
}
function grokPilot(run,u,dt){
  const a=run.actor,t=run.time,range=distance(center(u),center(a));
  if(u.departing){
    u.y=Math.min(run.stage.limits.ceiling+45,u.y+enemySpeed(u,66)*dt);
    if(t>=u.departing){
      u.departed=true;
      if(down(run,engineId))zone(run,'highway-clear',center(a));
    }
    return true;
  }
  const speed=a.ab?u.spec.speed*2:u.spec.speed;
  if(u.stagger>0){u.dashPhase=null;u.aim=null;return true;}
  const boost=run.stats.boosts-(u.lastBoostCount??0);
  u.lastBoostCount=run.stats.boosts;
  const recentlyFired=run.time-(run.lastPlayerShot??-10)<2.6;
  u.hype=clamp((u.hype??0)-dt*.13+(!recentlyFired?boost*.45+(a.ab?dt*.23:0):0),0,1);
  u.nextDash??=t+2;
  if(!u.dogeLaunched&&t>=(u.dogeAt??=t+4.1)&&range<230){
    u.dogeLaunched=true;launchDoge(run,u);
  }
  if(u.dashPhase==='charge'){
    if(t<u.dashUntil)return true;
    u.dashPhase='run';u.dashUntil=t+.68;u.dashHit=false;
    const p=center(u),q=center(a);
    u.dash=unit(q.x-p.x,q.y-p.y,q.z-p.z);
    run.emit('enemyBoost',{id:u.id,pos:p,dx:u.dash.x,dz:u.dash.z});
  }
  if(u.dashPhase==='run'){
    const p=center(u),dash=u.dash;
    const end={x:p.x+dash.x*grokRushSpeed*dt,y:p.y+dash.y*grokRushSpeed*dt,z:p.z+dash.z*grokRushSpeed*dt};
    const hit=run.trace(p,end,[a],u.radius*.75);
    if(hit.body&&!u.dashHit){
      u.dashHit=true;run.hit(a,680,950,'enemy',hit.pos,undefined,'smash',p);
    }
    if(!hit.body&&hit.pos!==end&&distance(hit.pos,end)>.01||t>=u.dashUntil){
      u.dashPhase='turn';u.dashUntil=t+.8;
    }
    moveBody(u,dash.x*grokRushSpeed,dash.z*grokRushSpeed,dt,run.stage);
    u.y=clamp(u.y+dash.y*grokRushSpeed*dt,60,run.stage.limits.ceiling-2);
    return true;
  }
  if(u.dashPhase==='turn'){
    if(t<u.dashUntil)return true;
    u.dashPhase=null;u.nextDash=t+3.7-u.hype*1.7;
  }
  if(range<112&&range>21&&t>=u.nextDash&&run.visible(u,a)){
    u.dashPhase='charge';u.dashUntil=t+.76;u.aim=null;
    u.attackWarningUntil=u.dashUntil;
    run.emit('counterAim',{id:u.id,pos:center(u)});
    run.emit('incomingPing');
    return true;
  }
  chase(run,u,dt,speed,a.y+(range>55?5:1),37);
  u.cool-=dt*u.hype*.55;
  updateVolley(run,u,dt);
  return true;
}
function pilot(run,u,dt){
  const a=run.actor,range=distance(center(u),center(a));
  if(u.type==='siri'||u.type==='cargo')return true;
  if(u.type==='grok')return grokPilot(run,u,dt);
  if(u.type==='turret'||u.type==='engine'){
    if(u.stagger<=0&&range<175){
      if(u.type==='engine'&&!u.escorts){
        u.escorts=true;
        const p=highwayStation(u.x,u.z);
        run.spawnFlight({id:'engine-escort',units:group('engine-escort','check',2,p.s-10,18,11)});
      }
      if(u.type==='engine'){
        u.duelWeakSide=u.bossPhase===1?-1:1;
        run.updateBoss(u,dt);
      }
      else updateVolley(run,u,dt);
    }
    return true;
  }
  if(u.type==='doge'){
    if(u.stagger>0)return true;
    if(range<5.3){
      const p=center(u);
      u.departed=true;
      run.emit('blast',{pos:p,radius:9,size:5,owner:'enemy'});
      run.hit(a,320,280,'enemy',center(a),undefined,'nova',p);
    }else chase(run,u,dt,u.spec.speed,a.y+1);
    return true;
  }
  if(range>165||u.home&&horizontal(a,u.home)>205&&!run.stage.arenaRank)return true;
  if(u.stagger>0)return true;
  if(u.type==='bot'||u.type==='custom'){
    const t=run.time;
    u.chargeAt??=t+2.2+u.seed;
    if(u.chargeUntil>t){
      moveBody(u,u.chargeX*enemySpeed(u,64),u.chargeZ*enemySpeed(u,64),dt,run.stage);
      if(range<5&&!u.chargeHit){u.chargeHit=true;run.hit(a,155,220,'enemy',center(a),undefined,'smash',center(u));}
      return true;
    }
    if(t>=u.chargeAt&&range>13&&range<52){
      const yaw=bearing(u,a);
      Object.assign(u,{chargeAt:t+5.9,chargeUntil:t+.54,chargeX:Math.sin(yaw),chargeZ:-Math.cos(yaw),chargeHit:false});
      run.emit('enemyBoost',{id:u.id,pos:center(u),dx:u.chargeX,dz:u.chargeZ});
      return true;
    }
  }
  flyEnemy(run,u,dt);
  updateVolley(run,u,dt);
  return true;
}
function beginTrain(run,nose=trainInitialStation){
  const brakingAge=brakingTime(nose);
  run.train={nose,cars:trainCars(nose),broken:false,brakingAge,speed:trainSpeed(brakingAge)};
  syncTrain(run);
}
function update(run){
  const a=run.actor,p=run.highwayProgress??highwayStation(a.x,a.z);
  if(p.s>=200&&!run.zones.has('toll-breached')){
    run.tollBreachTime=run.time;
    zone(run,'toll-breached',center(a));run.spawnFlight(gates);line(run,'02');
  }
  if(!run.tollClosed&&run.tollBreachTime!=null&&run.time>=run.tollBreachTime+.46){
    run.tollClosed=true;run.stage.blocks.push(...tollBlocks);touchSolids(run.stage);
  }
  if(p.s>=800&&zone(run,b.id,center(a)))beginTrain(run);
  if(p.s>=2200&&run.waves.has(b.id))zone(run,c.id,center(a));
  if(run.waves.has(c.id)&&(p.s>=3800||run.train?.nose>=3800))zone(run,d.id,center(a));
  run.progress();
  if(run.combatComplete||run.status!=='active')return;
  if(run.train)syncTrain(run);
  const grok=get(run,'grok');
  if(grok&&!run.grokIntroduced){
    run.grokIntroduced=true;
    if(!restoreGrok(run,grok)){line(run,'07');line(run,'08');}
  }
  if(down(run,engineId)){
    run.train.broken=true;
    for(const u of run.units)if(u.trainSocket&&u.hp>0)u.departed=true;
    if(grok&&!grok.departed&&!grok.departing)flee(run,grok,'train-first');
    else if(!grok||grok.departed)zone(run,'highway-clear',center(a));
  }else if(run.train?.nose>=highwayLength){
    zone(run,'train-escaped',center(a));run.progress();
  }
}
const campaignMission={
  chainOf:{'s05-t07':'raven-s05-t06','s05-t08':'raven-s05-t07','s05-t09':'raven-s05-t08'},
  liveLaunch:true,fieldRadio:false,pagedRadio:true,closingRadio:['s05-t12'],
  beforeMove,afterMove,update,pilot,fxInk:{zone:highwayInk.blue,repair:highwayInk.cyan,service:highwayInk.cyan},
  init(run,saved){
    run.stage={...run.stage,blocks:[...run.stage.blocks],supportHeight:p=>Math.max(support(p),trainSupport(run,p))};
    run.highwayProgress=highwayStation(run.actor.x,run.actor.z);
    if(!saved){line(run,'01');return;}
    // The anchor restores simulation position. Optional rewards remain in the sortie ledger.
    if(run.waves.has(b.id)&&saved.anchor.highwayTrain!=null)beginTrain(run,saved.anchor.highwayTrain);
    if(run.zones.has('toll-breached'))run.tollBreachTime=0;
    for(const site of [b,c,d])if(!run.waves.has(site.id))run.zones.delete(site.id);
    run.zones.delete('train-escaped');
    run.grokIntroduced=run.waves.has(c.id);
    restoreGrok(run,get(run,'grok'));
  },
  event(run,type,e){
    if(type==='checkpoint'&&run.train)run.checkpointAnchor.highwayTrain=run.train.nose;
    if(type==='hit'&&e.id==='grok'){
      const grok=get(run,'grok');
      // Pursuit fire continues during the train-first route. Returning fire challenges Grok to a duel.
      if(e.damage>0)grok.highwayDuel=true;
      if(grok.hp===3650&&!down(run,engineId))flee(run,grok,'grok-subdued');
    }
  },
  damage:(r,u,amount)=>u.type==='siri'?0:amount,
  noteSlot:r=>{r.lastPlayerShot=r.time;},
  contact(r){
    if(!r.zones.has('toll-breached'))return {...highwayPoint(200),id:'tollgate',name:'제1 톨게이트'};
    if(!r.waves.has(b.id))return b;
    if(!r.waves.has(c.id))return c;
    if(!r.waves.has(d.id))return d;
    return null;
  },
  marker:u=>u.id===engineId?{color:0xffe1bb,height:25}:
    u.type==='cargo'?{color:0xffc76e,height:9}:
      u.type==='doge'?{color:0xffb276,height:3}:null,
  scanLabel(r){
    const g=get(r,'grok');
    if(r.combatComplete)return null;
    if(g?.dashPhase==='charge')return {text:'풀 스로틀 돌진 · 옆으로 회피',color:'#ff634f'};
    if(g?.dashPhase==='turn')return {text:'그록 선회 중 · 반격',color:'#f5a35b'};
    if(r.waves.has(d.id)){
      const label=countdown(r);
      if(r.train)Object.assign(label,trainMeter(r.train));
      return label;
    }
    if(r.highwayProgress?.side>37&&r.highwayProgress.s>=306&&r.highwayProgress.s<360)
      return {text:'통행료 5,000 CR · 차단봉 점프 가능',color:'#f5a35b'};
    if(r.waves.has(b.id)&&!r.waves.has(c.id))return {text:'HYPER-TRAIN-09',color:'#ffd29a',...trainMeter(r.train)};
    return null;
  },
  earnings:highwayReport,
  flags:r=>({cargo:cargoIds.filter(id=>down(r,id)).length,chip:r.zones.has('siri-chip'),
    toll:r.zones.has('siri-toll'),grok:r.zones.has('grok-subdued')}),
  bonusDetail:r=>['화물 코어 · 데이터 칩 · 그록 제압 · 통행료',r.cargo,r.chip,r.grok,-r.toll],
};
function trainMeter(train){return {meter:train.speed/trainCruiseSpeed,value:trainKmh(train.speed)};}
// DISPLAY-SCALE: the train reads km/h on the cockpit scale; the meter keeps the world speed ratio.
const trainKmh=speed=>Math.round(displaySpeedKmh(speed))+' km/h';
function countdown(r){
  const seconds=Math.max(0,Math.ceil(terminalSeconds-(r.train?.brakingAge??0)-1e-8));
  const stamp=Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
  return {text:'터널 진입 '+stamp,color:seconds<=30?'#ff634f':'#f5a35b'};
}
function highwaySignal(r){
  if(r.combatComplete)return '';
  if(r.waves.has(d.id)){
    return countdown(r).text+' · '+trainKmh(r.train?.speed??trainCruiseSpeed);
  }
  if(r.train)return 'HYPER-TRAIN-09 · '+trainKmh(r.train.speed);
  return '';
}
export const stage5=installBossSupplies({
  ...tidal,id:'raven-bandwidth-highway',episode:5,seed:55409,title:'대역폭 하이웨이 강탈전',
  english:['BANDWIDTH','HIGHWAY.'],area:'BANDWIDTH HIGHWAY',place:'해상 광대역 하이웨이',
  summary:['광대역 수송열차를 추격하라.','종착 터널에 진입하기 전에 기관부 코어를 파괴하라.'],
  briefing:'HYPER-TRAIN-09를 추격하라. 종착 터널에 진입하기 전에 기관부 코어를 파괴하라.',
  optional:'화물 코어 +30,000 CR · 시리 데이터 칩 +30,000 CR · 그록 제압 +45,000 CR',
  openingArt:tidal.openingArt,flightArt:tidal.flightArt,
  steadyFlightCamera:true,sceneryHullLOD:true,renderReserves:[gates,{units:[siri,{id:'doge-1',type:'doge'},{id:'doge-2',type:'doge'}]}],
  winLabel:'열차 기관부 코어 파괴',victory:'광대역 수송열차 저지 완료',reward:300000,
  start:{x:a.x,z:a.z},launchAltitude:a.height,limits:{x:710,z:2580,ceiling:237},
  launchSky:'night',ravenLook:{zenith:highwayInk.night,horizon:0x344963,key:0xa5d6ff,ground:0x141d27,direction:[-.44,.30,-.82],
    fog:0x273a51,fade:.00079,nightClouds:true},
  setting:{...tidal.setting,nightFog:highwayInk.night,skyGain:.28,lightPools:[],light:{key:0xc7e3ff,shade:0x566986,sunDisc:0}},
  atmosphere:{...tidal.atmosphere,density:.18,cloudDensity:0,banks:[],cloudInk:0x324763},
  field:{road:{points:[],width:64},serviceRoads:[]},addScenery:addHighwayScenery,
  cameraFloor:(x,z,actor)=>highwaySurface(x,z,actor.y+4.5),
  groundHeight:(x,z)=>surface(x,z,Infinity),groundEntry:deckEntry,blocks:[...bridgeCover,...highwayCover],ramps:[],overhangs:[],
  structures:[],relief:[],features:[],venues:[],fragile:{props:[]},gallery:[],holograms:[],
  scheduled:false,plan:null,patrols:[],encounters:[],musicEvents:[],crewCues:{},reinforcements:[],zones:[],services:[],
  bounties:{check:1400,bot:2800,turret:2400},
  checkpoints:[checkpoint(b,'수송열차 포착 전'),checkpoint(c,'3번 교각 진입 전'),checkpoint(d,'최종 교량 진입 전')],
  intro:{
    grok:{type:'B4',seconds:1.8,card:{name:'그록',frame:'리벨리온 X 3'},music:'boss',seal:false,
      warning:r=>r.waves.has(b.id)&&r.highwayProgress?.s>=2125},
    [engineId]:{type:'B3',seconds:3,card:{name:types.engine.name},music:'boss',seal:false},
  },
  engagement:{requiredTargets:[engineId]},checklist:[
    {id:'toll',label:'톨게이트 돌파',rule:{zone:'toll-breached'}},
    {id:'cargo',label:'화물 데이터 코어 · 선택',targets:cargoIds},
    {id:'engine',label:'열차 기관부 코어 파괴',targets:[engineId]},
  ],
  objectives:waves.map(w=>w.objective),enemies:{...types,[squadronType]:squadronSpec(types.check)},waves,mission:campaignMission,
  squadronDistantGrid:.42,
  squadrons:[
    {id:'highway-toll',size:10,interval:16,
      active:r=>r.highwayProgress?.s>=42&&!r.waves.has(b.id),ahead:r=>highwayPoint((r.highwayProgress?.s??0)+80)},
    {id:'highway-pursuit',size:10,interval:16,
      active:r=>r.waves.has(b.id)&&!r.waves.has(c.id),ahead:r=>highwayPoint((r.highwayProgress?.s??0)+80)},
    {id:'highway-bridge',size:10,interval:16,
      active:r=>r.waves.has(c.id)&&!r.waves.has(d.id),ahead:r=>highwayPoint((r.highwayProgress?.s??0)+80)},
  ],signal:highwaySignal,
  win:{zone:'highway-clear'},fail:{zone:'train-escaped'},failMessage:'열차가 종착 터널에 진입했습니다',
  radio:{...radio,clear:radio['s05-t12']},
},[
  {id:'highway-grok',point:highwayPoint(c.s-120,-19),after:c.id+'-checkpoint',bosses:['grok'],
    available:r=>r.waves.has(b.id)&&!r.waves.has(c.id)},
  {id:'highway-core',point:highwayPoint(d.s-90,-19),after:d.id+'-checkpoint',bosses:[engineId],
    available:r=>r.waves.has(c.id)&&!r.waves.has(d.id)},
]);

export function highwayArena(entry,reward){
  const id='prototype';
  const spec={...types.bot,name:entry.frameName,boss,hp:entry.ap,stability:entry.acs};
  return buildDuel(entry,{id:'arena-highway-ex1',grade:'EX',episode:5,source:stage5,
    opponent:{id,type:'custom',altitude:2},spec,reward,
    mission:{pilot(run,u,dt){
      if(u.hp<=u.maxHp*.5&&u.bossPhase===1){
        u.bossPhase=2;u.spec={...u.spec,speed:38,volley:types.check.volley};
        run.emit('bossPhase',{id:u.id,phase:2,pos:center(u)});
      }
      return pilot(run,u,dt);
    }}});
}

stage5.openingArt = './assets/art/raven-stage05.webp';

// COLLIDE-2: colliders from the drawn scene, one per object (tools/solids_extract.mjs -> native/solids/).
import solids05 from './solids/stage05.mjs';
import {attachSolids as attachSolids05} from './solids.mjs';
attachSolids05(stage5,solids05);
