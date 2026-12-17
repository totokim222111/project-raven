import {optionalEmplacement,placeEmplacements} from './chapter-emplacements.mjs';
import {squadronSpec,squadronType} from '../engine/enemy-flight.mjs';
import {installBossSupplies} from './boss-supply.mjs';
import {enemies,stageList} from '../content/stages.mjs';
import {bearing,boxEntry,center,clamp,distance,horizontal,wallEntry} from '../engine/space.mjs';
import {cutAssault} from '../engine/assault-drive.mjs';
import {abyssReport} from './profile.mjs';
import {radio} from './stage.mjs';
import {blocks,boatFloor,cap,deckVolumes,dome,floor,gate,groundEntry,ink,point,roof,stall,station,support,underwater,valves} from './abyss-layout.mjs';
import {advanceStoryBits,alive,contact,coolantVolley,damage,deepId,deployBits,pilot,qwenId,readPlayer,retreatAP,say} from './abyss-combat.mjs';
import {drawAbyssGlass} from './abyss-hud.mjs';
import {captureCheckpoint} from '../engine/checkpoints.mjs';
import {radioEventBudget} from './radio.mjs';

const base=stageList.find(s=>s.setting?.style==='tidal');
const emptyBoss={patterns:{},phases:[{at:1,rotation:[]},{at:.5,rotation:[]}]};
const frame=(source,name,model,hp,stability,rest)=>({...enemies[source],boss:null,guard:null,fieldBoss:false,
  name,model,hp,stability,...rest});
const boss={boss:emptyBoss,speed:cap,staggerDuration:1.2,directMultiplier:1.8,impactRecovery:178};
export const abyssEnemies={
  distill:frame('drone','증류 미니','field-11',950,260,{center:1.8,radius:2.4,speed:15,cycle:3.9}),
  expert:frame('drone','MoE 익스퍼트 드론','field-15',1650,520,{center:2,radius:2.85,speed:18,cycle:4.25}),
  // TURRET-VISUAL: the coolant turret is drawn as the TB launcher with a cold muzzle (render hint only).
  coolant:frame('turret','심해 냉각 포탑','turret',1900,600,{center:2.05,radius:2.65,speed:0,cycle:4.8,
    turretModel:'TB',turretMuzzle:0x9fe8ff,emplacementKind:'EG',volley:coolantVolley}),
  condenser:frame('bulwark','응축기 방벽기','bulwark',3800,1120,{center:3.05,radius:3.4,speed:9,cycle:4.9,
    guard:{frontCos:.53,upperSlope:.40,damage:.51,impact:.48}}),
  deepseek:frame('spam','딥시크 · 청해 루미너스 고래 하우징','rival-deepseek',18400,2300,
    {...boss,center:6.3,radius:7.6,hullScale:1.51,markerColor:ink.aqua}),
  qwen:frame('spam','퀜 · 청화 제국 Qwen3','rival-qwen',15200,1980,
    {...boss,center:5.1,radius:5.7,hullScale:2.19,markerColor:ink.gold}),
};
const spawn=(type,index,s,x,lift=0,id='abyss-'+type+'-'+index)=>{
  const {z,height:y}=point(s,x,floor(s)+lift);
  return {id,type,x,y,z,altitude:y,home:{x,y,z},groupIndex:index};
};
function flight(id,name,s,units){
  return {id:'abyss-'+id,site:{...point(s),name},objective:name,when:id==='a'?{start:true}:{zone:'abyss-'+id},units};
}
const outer=flight('a','해상 방파제',0,[121,144,167,296,318,341,510,548]
  .map((s,i)=>spawn('distill',i,s,[-23,19,3][i%3],6+i%3*4)));
const shaft=flight('b','해저 냉각 터빈 샤프트',600,[
  // COLLIDE-5: expert 2 (s 765) was placed inside the turbine shaft (drum x 24.5-41.5, pump housing x 20.5-26.3):
  // moved to x 18.
  ...[636,681,765,851,910,951,1045,1110,1171].map((s,i)=>spawn('expert',i,s,i===2?18:[-26,0,25][i%3],9+i%3*5)),
  ...[749,881,1039,1215].map((s,i)=>spawn('coolant',i,s,i%2?-30:30,.35)),
]);
const tunnel=flight('c','제1 심해 원자로 회랑',1250,[
  ...[1304,1325,1352,1515,1551,1670].map((s,i)=>spawn('distill',i+8,s,-22+(i%3)*8,8+i%3*5)),
  ...[1323,1352,1378,1517,1558,1690].map((s,i)=>spawn('expert',i+9,s,27-i%3*7,10+i%3*6)),
  spawn('condenser',0,1500,-11,.4),spawn('condenser',1,1844,11,.4),
]);
const finale=flight('d','중앙 심해 냉각 코어 돔',1950,[
  spawn('deepseek',0,1983,-7,8,deepId),spawn('qwen',0,1987,9,8,qwenId),
]);
function mark(r,id,pos=center(r.actor)){
  if(r.zones.has(id))return false;
  r.zones.add(id);r.emit('zone',{id,pos});return true;
}
const near=(r,p)=>horizontal(r.actor,p)<p.radius&&Math.abs(r.actor.y-p.height)<9;
const supply=r=>r.zones.has('abyss-safe')&&!r.zones.has(stall.id)&&near(r,stall);
const valveAt=r=>valves.find(p=>!r.zones.has(p.id)&&near(r,p));
const remainder=r=>valves.filter(p=>!r.zones.has(p.id));
const reserveAt=new Map([
  ...outer.units.slice(-2).map(u=>[u.id,431]),
  ...shaft.units.slice(3,6).map(u=>[u.id,808]),
  ...shaft.units.slice(6,9).map(u=>[u.id,997]),
  ...shaft.units.slice(11).map(u=>[u.id,955]),
  ...tunnel.units.filter(u=>station(u.z)>=1500).map(u=>[u.id,1430]),
  [tunnel.units.at(-1).id,1700],
]);
function formation(r,flight){
  const current=station(r.actor.z),pending=r.abyssReserves??=new Map();
  const units=flight.units.filter(u=>{
    const earliest=reserveAt.get(u.id)??0;
    if(current>=earliest)return true;
    pending.set(u.id,{flight,unit:u,earliest});
    return false;
  });
  return units.length===flight.units.length?flight:{...flight,units};
}
const activeWave=(r,wave)=>r.units.some(u=>u.waveId===wave.id&&alive(u))||
  [...r.abyssReserves.values()].some(item=>item.flight.id===wave.id);
function guide(r){
  const a=r.actor,s=station(a.z);
  if(!r.zones.has('abyss-safe')){
    const foe=r.units.filter(u=>u.waveId===outer.id&&alive(u)).sort((aUnit,bUnit)=>horizontal(aUnit,a)-horizontal(bUnit,a))[0];
    if(foe)return {...foe,height:foe.y,name:'방파제 정찰대',radius:20};
  }
  if(s<583&&r.zones.has('abyss-safe')&&!r.zones.has(stall.id))return stall;
  const valve=remainder(r)[0];
  if(s>=597&&s<1250&&valve)return valve;
  if(s<1953)return {...point(s<600?623:s<1250?1280:s<1750?1770:1957),name:s<600?'냉각 터빈 샤프트':s<1250?'원자로 회랑':'냉각 코어 돔',radius:20};
  return null;
}
function beginCut(r,kind,seconds){
  r.abyss.cut={kind,start:r.time,seconds,viewOnly:true};
  r.emit('abyssCut',{kind});
}
function startDuel(r){
  mark(r,finale.id);r.progress();
  const a=r.actor;
  const heading=r.abyssViewYaw??r.view.yaw;
  for(const [id,side,radius] of [[deepId,-1,32],[qwenId,1,35]]){
    const u=contact(r,id);
    for(const offset of [side*.24,side*.30,side*.18]){
      const angle=heading+offset;
      const p={x:a.x+Math.sin(angle)*radius,y:clamp(a.y+(side<0?-3:2),-117,-82),
        z:a.z-Math.cos(angle)*radius,center:u.center};
      if(horizontal(p,dome)>140||!r.visible(a,p)||blocks.some(b=>boxEntry(center(p),center(p),b,u.radius)!==Infinity))continue;
      Object.assign(u,p);break;
    }
  }
  const u=contact(r,deepId),q=contact(r,qwenId);
  u.yaw=bearing(u,q);q.yaw=bearing(q,u);
  if(r.retryBosses.has(deepId))beginDuel(r,'arrival',true);
  else beginCut(r,'arrival',r.shortIntro?1.3:1.55);
}
function depart(r,u){
  r.abyss.diveAt=r.time;
  r.abyss.diveEnd=r.time+radioEventBudget('raven-s08-t08');
  u.abyssAttack=u.abyssBoost=null;
  u.attackWarningUntil=0;u.departing=r.abyss.diveEnd;u.untargetable=true;
  if(u.duelCombat)u.duelCombat.attack=u.duelCombat.boost=null;
  r.emit('abyssDive',{id:u.id,ap:u.hp,pos:center(u)});
}
function finishDive(r,u){
  const s=r.abyss;
  u.departed=true;s.left=s.solo=r.time;
  mark(r,'abyss-dive',center(u));
  r.emit('abyssLeft',{id:u.id,ap:u.hp,pos:center(u)});
  imperialPhase(r,contact(r,qwenId));
  r.emit('abyssRelease',{id:qwenId,pos:center(contact(r,qwenId))});
  captureCheckpoint(r,'before','solo');
  say(r,9);
}
function imperialPhase(r,q){
  if(q.hp<=0||q.bossPhase===2)return;
  q.en=0;q.bossPhase=2;q.imperialAt=r.time;q.abyssAttack=q.abyssCover=null;
  r.emit('bossPhase',{id:q.id,phase:2,pos:center(q)});
}
function clearQwen(r,e){
  const q=contact(r,qwenId);
  q.abyssDisabled=true;
  r.abyss.qwenDown=e;
  r.emit('abyssQwenDisabled',{id:q.id,pos:e.pos});
  if(r.abyss.allrangeOrdered)say(r,11);
}
function beginDuel(r,kind,skipped){
  const s=r.abyss;
  s.cut=null;
  s.duelAt=r.time;
  r.emit('abyssDuel',{id:finale.id});
  for(const u of r.bosses){u.en=u.maxEn=100;}
  r.emit('abyssCutEnd',{kind,skipped});
}
function stepCinematic(r,input,dt){
  const cut=r.abyss.cut;
  if(!cut)return false;
  const skip=input.skipCinematic&&r.abyssViewYaw==null;
  if(r.time-cut.start+1e-8>=cut.seconds||skip)beginDuel(r,cut.kind,skip);
  return false;
}
function filmCamera(r){
  const cut=r.abyss.cut;
  if(!cut)return null;
  const u=contact(r,deepId),q=contact(r,qwenId);
  const a=r.actor,p=center(u);
  const aim={x:p.x*.65+q.x*.35,y:p.y,z:p.z*.65+q.z*.35};
  const yaw=bearing(a,u);
  for(const [back,side,height] of [[30,-10,6],[29,10,8],[26,-12,12],[21,7,10],[18,5,6],[-17,8,15],[12,-20,17]]){
    const eye={x:aim.x-Math.sin(yaw)*back+Math.cos(yaw)*side,y:aim.y+height,
      z:aim.z+Math.cos(yaw)*back+Math.sin(yaw)*side,aim,fov:56};
    const clear=foe=>{
      const body=center(foe),width=foe.radius*.75;
      const outline=[body,...[-1,1].flatMap(n=>[
        {...body,x:body.x+n*Math.cos(yaw)*width,z:body.z+n*Math.sin(yaw)*width},
        {...body,y:body.y+n*foe.radius*.53},
      ])];
      return outline.every(point=>wallEntry(eye,point,r.stage)===Infinity&&
        deckVolumes.every(deck=>boxEntry(eye,point,deck)===Infinity));
    };
    if(clear(u)&&clear(q))return eye;
  }
  return null;
}
function cameraOffset(r,pivot,{distance:back,height,side,previous}){
  const u=r.target;
  if(!u?.spec.boss||!r.visible(r.actor,u))return null;
  const {x,y,z}=r.actor,a=r.view.yaw,p=r.view.pitch,aim=center(u);
  const silhouette=[aim,...[-1,1].flatMap(sign=>[
    {...aim,x:aim.x+sign*Math.cos(a)*u.radius*.69,z:aim.z+sign*Math.sin(a)*u.radius*.69},
    {...aim,y:aim.y+sign*u.radius*.4},
  ])];
  const clear=eye=>silhouette.every(p=>wallEntry(eye,p,r.stage)===Infinity&&
    deckVolumes.every(b=>boxEntry(eye,p,b)===Infinity))&&
    blocks.every(b=>boxEntry(pivot,eye,b,.75)===Infinity)&&deckVolumes.every(b=>boxEntry(pivot,eye,b,.55)===Infinity);
  for(const lift of [0,3,5])for(const depth of [back,back*.6,back*.25])for(const edge of [side,-side,0]){
    const eye={x:x+Math.cos(a)*edge-Math.sin(a)*depth*Math.cos(p),y:y+height+1.45-Math.sin(p)*depth+lift,
      z:z+Math.sin(a)*edge+Math.cos(a)*depth*Math.cos(p)};
    if(clear(eye))return {...eye,snap:Boolean(previous&&!clear(previous))};
  }
  return null;
}
function update(r,dt){
  const s=r.abyss,a=r.actor,d=station(a.z);
  advanceStoryBits(r);
  if(s.qwenDown){
    const q=contact(r,qwenId);
    q.y=Math.max(floor(station(q.z)),q.y-9.6*dt);
    q.yaw+=.84*dt;
  }
  for(const [id,{flight,unit,earliest}] of r.abyssReserves){
    if(d<earliest)continue;
    r.abyssReserves.delete(id);r.spawnFlight({...flight,units:[unit]});
  }
  if(!activeWave(r,outer)&&mark(r,'abyss-safe')){
    r.stage.blocks=r.stage.blocks.filter(p=>p!==gate);
    r.emit('abyssQuiet');
  }
  if(d>=600)mark(r,shaft.id);
  if(d>=865&&a.y<=-39&&mark(r,'abyss-pressure'))say(r,3);
  if(d>=1218&&mark(r,tunnel.id)){
    if(mark(r,'abyss-pressure'))say(r,3);
    say(r,4);
  }
  if(d>=1957&&Math.abs(a.x)<35&&mark(r,'abyss-dome-contact'))say(r,5);
  const deep=contact(r,deepId);
  if(s.duelAt!=null&&deep&&deep.hp<=deep.maxHp*.70&&mark(r,'abyss-dive-order')){
    s.diveOrdered=true;s.diveOrderAt=r.time;say(r,7);
  }
  if(deep?.hp<=retreatAP&&s.radioDone>=7&&r.time-s.diveOrderAt>=radioEventBudget('raven-s08-t07')&&!s.diveQueued){
    s.diveQueued=true;say(r,8);
  }
  if(s.solo!=null&&r.time-s.solo>=radioEventBudget('raven-s08-t08','raven-s08-t09')&&!s.allrangeOrdered){
    s.allrangeOrdered=true;
    say(r,10);
    if(s.qwenDown)say(r,11);
  }
  r.progress();
}
const ballistic=new Set(['carbine','rapid','scatter','linear','needle']);
const energy=new Set(['plasma','laser','pulseLaser','wave','orbit']);
function applyDrive(r){
  if(r.combatComplete)return;
  const a=r.actor,f=r.frame,s=r.abyss,wet=underwater(a);
  const legs=s.legs,booster=s.booster;
  s.previousMove={x:a.x,y:a.y,z:a.z};
  s.drive={speed:f.speed,assaultSpeed:f.assaultSpeed,qb:f.qb,climbSpeed:f.climbSpeed,jumpSpeed:f.jumpSpeed,
    recharge:f.recharge,assaultDrain:f.assaultDrain,assaultStartCost:f.assaultStartCost,flightDrain:f.flightDrain};
  const mobility=wet?(legs?.waterMobility??.92):1;
  const efficiency=wet?(booster?.waterBoostEfficiency??.84):1;
  f.qb={...f.qb,speed:f.qb.speed*mobility,cost:f.qb.cost/efficiency};
  f.speed*=mobility;f.assaultSpeed=Math.min(cap,f.assaultSpeed*mobility);
  f.climbSpeed*=mobility;f.jumpSpeed*=mobility;
  f.assaultDrain/=efficiency;f.assaultStartCost/=efficiency;f.flightDrain/=efficiency;
  const frost=s.frostUntil>r.time?.56:1;
  f.recharge*=frost*(wet&&!legs?.highPressure?.92:1);
}
function restoreDrive(r,dt){
  const a=r.actor,s=r.abyss;
  Object.assign(r.frame,s.drive);
  const p=s.previousMove,at=station(a.z),headroom=2*a.center;
  const ceiling=at>=1250&&at<=1750?-73-headroom:at>1750&&at<1957?-76-headroom:Infinity;
  if(a.y>ceiling&&a.y>p.y){
    a.y=Math.max(p.y,ceiling);a.vy=0;
  }
  if(r.waves.has(finale.id)){
    const radius=horizontal(a,dome),edge=dome.radius-a.radius;
    if(radius>edge){a.x*=edge/radius;a.z=dome.z+(a.z-dome.z)*edge/radius;}
  }
  const moved=distance(a,p),max=cap*dt;
  if(moved>max+1e-8){
    const fraction=max/moved;
    a.x=p.x+(a.x-p.x)*fraction;
    a.y=p.y+(a.y-p.y)*fraction;
    a.z=p.z+(a.z-p.z)*fraction;
  }
}
function fieldEffect(r,type,e){
  if(!r.abyss)return;
  readPlayer(r,type,e);
}
function afterHit(r,u,ap,{by,source,action,pos}){
  if(by==='player'&&u.spec.boss&&ap-u.hp>=750&&['beam','nova','rail'].includes(action))
    r.abyss.longRangeThreat=true;
  if(by==='third'&&u.spec.boss&&u.hp<ap){
    const id=u.id===deepId?qwenId:deepId;
    u.rivalDamage=(u.rivalDamage??0)+ap-u.hp;
    u.rivalFlash={at:r.time,pos,side:id===deepId?ink.cobalt:ink.orange};
    r.emit('abyssRivalHit',{id,target:u.id,damage:ap-u.hp,ap:u.hp,previousAP:ap,action,pos,source});
    if(source){
      const d=distance(source,pos);
      if(d>.01&&d<8){
        const k=8/d,tail={x:pos.x+(source.x-pos.x)*k,y:pos.y+(source.y-pos.y)*k,z:pos.z+(source.z-pos.z)*k};
        u.rivalFlash.start=tail;
      }
    }
  }
}
const mission={
  scanner:true,liveLaunch:true,fieldRadio:false,pagedRadio:true,liveRadioDuration:true,radioGap:.62,immediateRadioClear:true,
  chainOf:{'s08-t06':'raven-s08-t05','s08-t09':'raven-s08-t08','s08-t12':'raven-s08-t11'},
  hardTurn:{yaw:1.3,pitch:.90},
  cameraFov:r=>r.abyss.duelAt&&r.time-r.abyss.duelAt<1.09?39:r.abyss.bitLayout?.until>r.time?41:0,
  closingRadio:['s08-t12'],formation,pilot,damage,afterHit,event:fieldEffect,update,stepCinematic,filmCamera,cameraOffset,guide,contact:guide,
  deferDefeat(r,e){
    if(e.id!==qwenId||r.abyss.qwenDown)return false;
    clearQwen(r,e);
    return true;
  },
  beforeMove:r=>applyDrive(r),afterMove:restoreDrive,
  playerVelocity:(r,w)=>underwater(r.actor)&&ballistic.has(w.part?.kind)?w.part.environment?.waterVelocity??.85:1,
  playerDamage:(r,w)=>underwater(r.actor)&&energy.has(w.part?.kind)?
    Math.min(w.part.environment?.waterDamage??1,w.part.environment?.humidityDamage??1):1,
  cinematic:r=>r.abyss.cut,
  clearPresentationReady:r=>r.abyss.radioDone===12,
  radioStarted(r,call){
    const s=r.abyss,q=()=>contact(r,qwenId),deep=()=>contact(r,deepId);
    switch(call.key){
      case 's08-t04':s.whaleAt=r.time;r.emit('abyssWhaleReveal');break;
      case 's08-t05':startDuel(r);say(r,6);break;
      case 's08-t06':
        q().firstBits=true;
        deployBits(r,q(),alive(deep())?deep():r.actor,'bits',true);
        break;
      case 's08-t08':if(s.diveQueued)depart(r,deep());break;
      case 's08-t10':
        q().allrangeUsed=true;deployBits(r,q(),r.actor,'allrange',true);
        break;
      case 's08-t11':{
        const u=q(),pos=center(u);
        u.abyssDisabled=false;
        r.emit('destroy',{...s.qwenDown,pos,height:u.y,yaw:u.yaw});
        mark(r,'abyss-clear',pos);
        break;
      }
      case 's08-t12':r.emit('abyssDebrief',{id:'abyss-clear'});break;
    }
  },
  radioFinished(r,call){
    if(!call.key.startsWith('s08-t'))return;
    r.abyss.radioDone=Math.max(r.abyss.radioDone,Number(call.key.slice(-2)));
    if(call.key==='s08-t08'&&r.abyss.diveAt!=null)finishDive(r,contact(r,deepId));
  },
  init(r,record){
    if(record?.anchor.id==='abyss-shaft-checkpoint'){
      for(const id of [shaft.id,tunnel.id,finale.id,'abyss-pressure','abyss-dome-contact','abyss-dive-order','abyss-dive','abyss-clear'])r.zones.delete(id);
    }else if(record?.anchor.id==='abyss-reactor-checkpoint'){
      for(const id of [tunnel.id,finale.id,'abyss-dome-contact','abyss-dive-order','abyss-dive','abyss-clear'])r.zones.delete(id);
    }else if(['abyss-dome-checkpoint','abyss-three-way-supply'].includes(record?.anchor.id)){
      for(const id of [finale.id,'abyss-dome-contact','abyss-dive-order','abyss-dive','abyss-clear'])r.zones.delete(id);
    }else if(record)r.zones.delete('abyss-clear');
    r.stage={...r.stage,blocks:[...blocks,...(r.zones.has('abyss-safe')?[]:[gate])]};
    r.abyss={radioDone:0,legs:r.frame.waterLegs,booster:r.frame.waterBooster};
    r.abyssReserves??=new Map();
    if(record?.anchor.id==='abyss-reactor-checkpoint')r.abyss.radioDone=3;
    else if(['abyss-dome-checkpoint','abyss-three-way-supply'].includes(record?.anchor.id))r.abyss.radioDone=4;
    else if(['abyss-solo-checkpoint','abyss-qwen-supply'].includes(record?.anchor.id)){
      const q=contact(r,qwenId);
      Object.assign(r.abyss,{radioDone:8,duelAt:r.time-1,left:r.time,solo:r.time});
      if(q.hp<=0)clearQwen(r,{id:q.id,pos:center(q),model:q.spec.model,boss:true,radius:q.radius});
      r.introduce([q]);
      say(r,9);
    }else if(!record)say(r,1);
  },
  interaction:r=>supply(r)||valveAt(r)?'scan':null,
  input(r,i){
    if(!i.scan)return;
    if(supply(r)){
      i.scan=false;r.interactPressed=false;
      cutAssault(r,'supply');
      i.x=i.z=0;
      mark(r,stall.id,{x:stall.x,y:stall.height,z:stall.z});
      const a=r.actor,before=a.hp,kits=a.repair;
      a.hp=Math.min(a.maxHp,a.hp+3500);
      a.repair=Math.min(r.frame.repairKits,a.repair+1);
      r.emit('repair',{id:a.id,pos:center(a)});
      r.emit('abyssSupply',{ap:a.hp-before,kits:a.repair-kits,credits:25000});
      say(r,2);
      return;
    }
    const p=valveAt(r);
    if(!p)return;
    i.scan=false;r.interactPressed=false;
    mark(r,p.id,{x:p.x,y:p.height,z:p.z});
    r.emit('abyssValve',{id:p.id,remaining:remainder(r).length});
  },
  quietWorldCue:e=>e.type==='zone'||e.type==='repair',
  scanLabel(r){
    if(r.abyss.frostUntil>r.time)return {text:'냉각 피격 · EN 회복 저하',color:'#b2eaff'};
    if(supply(r))return {text:'스캔 길게 · 만두 보급',color:'#fbbf24'};
    if(valveAt(r))return {text:'스캔 길게 · 냉각수 밸브',color:'#89ddff'};
    if(underwater(r.actor)&&!r.bosses.length)return {text:'수중 · 실탄 탄속 −15%',color:'#89ddff'};
    return null;
  },
  warning(r){
    const vessel=r.bosses.find(u=>u.abyssAttack?.target===r.actor),attack=vessel?.abyssAttack;
    if(attack?.kind==='core'&&vessel.bossPhase===2)return '루미너스 교차 빔';
    return {torpedo:'고래 아가미 어뢰',core:'루미너스 코어 빔',allrange:'바오 비트 올레인지',feint:'총구 전환'}[attack?.kind]??'';
  },
  hudChecklist(r,rows){
    const s=station(r.actor.z);
    return rows.filter(row=>s<600?row.id===(r.zones.has(stall.id)?'shaft':r.zones.has('abyss-safe')?'supply':'scouts'):
      s<1250?row.id.startsWith('valve')&&remainder(r).length>0:s>=1950?
      (r.abyss.left?row.id==='qwen':row.id==='deepseek'):false);
  },
  flags:r=>({valves:remainder(r).length===0,supply:r.zones.has(stall.id)}),
  earnings:abyssReport,
  bonusDetail:r=>['냉각수 밸브 · 간식비',r.valves,r.supply],
  drawStatusGlass:drawAbyssGlass,bossGlass:true,
};
function addScenery(root,stage){
  const data=root.userData,previous=data.updateFieldObjects,dispose=data.dispose;
  data.hideOperationSectors=true;
  let field,closed=false;
  const ready=import('./abyss-field.mjs').then(({attachAbyss,prepareArchiveWorldEffects})=>{
    if(closed)return;
    field=attachAbyss(root,stage);
    data.prepareWorldEffects=prepareArchiveWorldEffects;
  });
  data.prepareEquipment=async (_compact,renderer)=>{await ready;await field?.prepare(renderer);};
  data.updateFieldObjects=run=>{previous?.(run);field?.update(run);};
  data.dispose=()=>{closed=true;field?.dispose();dispose();};
}
const start=point(0);
export const stage8=placeEmplacements(installBossSupplies({
  bossSpeedCap:cap,
  ...base,id:'raven-abyssal-coolant',episode:8,checkpointVersion:1,seed:83405,title:'심해 냉각 플랜트',
  english:['ABYSSAL','COOLANT.'],area:'ABYSSAL COOLANT',place:'심해 냉각 플랜트 · 소버린 연산 클러스터',
  summary:['딥시크와 퀜의 교전 구역에 침투하라.','심해 냉각 코어 데이터를 확보하라.'],
  briefing:'방파제를 지나 냉각 샤프트로 잠입한다. 양 진영과 잠항 기체를 돌파해 심해 냉각 코어 데이터를 확보하라.',
  optional:'냉각수 밸브 3기 +30,000 CR · 포장마차 보급 +25,000 CR',
  steadyFlightCamera:true,sceneryHullLOD:true,start,launchAltitude:start.height,
  limits:{x:152,z:1210,ceiling:79},pilotSpeedCap:cap,reward:420000,
  winLabel:'냉각 코어 데이터 확보',victory:'냉각 코어 데이터 확보 완료',
  launchSky:'night',ravenLook:{zenith:0x102338,horizon:0x163346,key:0xe2f4ff,ground:0x192a37,direction:[-.44,.70,.55],fog:0x183d53,fade:.0015},
  setting:{...base.setting,nightFog:0x122e48,skyGain:.13,lightPools:[],light:{key:0xc9e9ff,shade:0x6d9caa,sunDisc:0xb4d1e7}},
  atmosphere:{...base.atmosphere,density:.13,cloudDensity:0,banks:[],cloudInk:0x102135,xrEffectVolumes:2},
  addScenery,field:{road:{points:[],width:9},serviceRoads:[]},
  groundHeight:boatFloor,supportHeight:support,cameraFloor:boatFloor,groundEntry,
  blocks:[...blocks,gate],ramps:[],overhangs:roof,structures:[],relief:[],features:[],venues:[],disks:[],
  fragile:{props:[]},gallery:[],holograms:[],scheduled:false,plan:null,patrols:[],encounters:[],musicEvents:[],
  crewCues:{},reinforcements:[],zones:[],services:[],
  emplacementRestZones:[stall,{...dome,verticalRange:60}],
  checkpoints:[
    {...point(604,0,12),id:'abyss-shaft-checkpoint',name:shaft.objective,beforeWave:shaft.id},
    {...point(1220,0,-105),id:'abyss-reactor-checkpoint',name:tunnel.objective,beforeWave:tunnel.id},
    {...point(1960,0,-106),id:'abyss-dome-checkpoint',name:finale.objective,beforeWave:finale.id},
    {...point(1992,0,-113),id:'abyss-solo-checkpoint',name:abyssEnemies.qwen.name,before:'solo'},
  ],
  intro:{
    [deepId]:{type:'B3',seconds:3,card:{name:'딥시크',frame:'청해 루미너스 고래 하우징'},music:'boss',seal:false},
    [qwenId]:{type:'B2',seconds:1.8,card:{name:'퀜',frame:'청화 제국 Qwen3'},music:'boss',seal:true},
  },
  bossCamera:Object.fromEntries([deepId,qwenId].map(id=>[id,{range:124,distance:8,height:4.1,shoulder:4.1,fov:51}])),
  bounties:{distill:1800,expert:3000,coolant:2600},engagement:{requiredTargets:[]},
  checklist:[
    {id:'scouts',label:'방파제 정찰대 소탕',rule:{zone:'abyss-safe'}},
    {id:'shaft',label:'냉각 터빈 샤프트 진입',rule:{zone:'abyss-b'}},
    {id:'supply',label:'더우바오 보급',rule:{zone:stall.id}},
    ...valves.map(p=>({id:'valve-'+p.id.at(-1),label:p.name,rule:{zone:p.id}})),
    {id:'deepseek',label:'딥시크 교전',rule:{zone:'abyss-dive'}},
    {id:'qwen',label:'퀜 격파',rule:{zone:'abyss-clear'}},
  ],
  objectives:[outer,shaft,tunnel,finale].map(w=>w.objective),
  enemies:{...abyssEnemies,[squadronType]:squadronSpec(abyssEnemies.distill)},
  squadrons:[
    {id:'abyss-breakwater',size:8,interval:18,waves:2,active:r=>station(r.actor.z)>=42&&!r.zones.has('abyss-safe'),
      ahead:r=>point(station(r.actor.z)+68)},
    {id:'abyss-shaft',size:9,interval:18,waves:5,active:r=>r.waves.has(shaft.id)&&!r.waves.has(tunnel.id),
      ahead:r=>point(station(r.actor.z)+68)},
    {id:'abyss-reactor',size:9,interval:18,waves:6,active:r=>r.waves.has(tunnel.id)&&station(r.actor.z)<1890,
      ahead:r=>point(station(r.actor.z)+68)},
  ],
  waves:[outer,shaft,tunnel,finale],mission,signal:r=>guide(r)?.name??'',
  win:{zone:'abyss-clear'},radio:{...radio,clear:radio['s08-t12']},
},[
  {id:'abyss-three-way',point:point(1900),after:'abyss-dome-checkpoint',bosses:[deepId,qwenId],
    available:r=>r.waves.has(tunnel.id)&&!r.waves.has(finale.id)},
  {id:'abyss-qwen',point:point(1992),after:'abyss-solo-checkpoint',bosses:[qwenId],
    available:r=>r.abyss?.solo!=null&&!r.abyss.qwenDown},
]),{[tunnel.id]:[
  optionalEmplacement('abyss-es','ES',-18,-119,point(1544).z,Math.PI,
    (r,u)=>station(r.actor.z)>=1390&&station(r.actor.z)<1433&&r.actor.x<=1&&
      r.time<(u.emplacement.firstFiredAt??r.time)+1&&!r.waves.has(finale.id)),
  optionalEmplacement('abyss-ef-west','EF',-34,-119,point(1639).z,Math.PI,
    r=>station(r.actor.z)>=1510&&station(r.actor.z)<1605&&!r.waves.has(finale.id),{introRange:false}),
  optionalEmplacement('abyss-ef-east','EF',34,-119,point(1680).z,Math.PI,
    r=>station(r.actor.z)>=1550&&station(r.actor.z)<1646&&!r.waves.has(finale.id),{introRange:false}),
]});

stage8.openingArt = './assets/art/raven-stage08.webp';

stage8.abyssKit = true;

// COLLIDE-2: colliders from the drawn scene, one per object (tools/solids_extract.mjs -> native/solids/).
import solids08 from './solids/stage08.mjs';
import {attachSolids as attachSolids08} from './solids.mjs';
attachSolids08(stage8,solids08);
