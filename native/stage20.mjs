// S20-A chapter 20 · 작전명 리바이어던: 무한 스크롤 웜 (OP-20: LEVIATHAN) · 4막.
// The desert basin launch with Grok, Deepseek, Qwen and Gpi (T-01~T-04 chained) and the like drones over the burrow
// holes -> the raid: C-03 rises out of the hole in front of the pilot (the held B3 card at full height, 'boss-giant', T-05)
// -> cycle 1: Grok draws it, Deepseek and Qwen break the first barrier (the pilot clears drones, dodges the warned claw
// strikes, helps on the barrier) (T-06) -> Gpi's orbital cut opens the core for 5 s (T-07) -> a direct hit takes 30 % ->
// it dives; cycle 2: warned breaches at the pilot, the rim run with Grok cut off by a drone ring, the rise higher at hole B,
// the second barrier, the cut, a direct hit takes 35 % (T-08 '절반 밑') -> cycle 3: a breach, the leap out of the dopamine
// vortex into an arch with the core near 250 m (T-09), Grok's footholds, the vortex charging its pull and burst, the third
// barrier under all four, the cut, one direct hit ends it (T-10) -> T-11, T-12 -> settlement.
// Decisions: brief S20-A (AP 120,000 / ACS 6,000 recommended; P-06 length; P-11 the charge and the phase fall together;
// P-16 (a) spec giant; P-18 (b) Gpi on the chapter 11 kit; P-19 (a) kit composite with a node contract; F-53 a checkpoint
// per cycle; the rail mounts as the sniper alternative; no new HUD element: the alert slot, the scan label, the warning).
import {installBossSupplies} from './boss-supply.mjs';
import {stageList} from '../content/stages.mjs';
import {center,clamp,horizontal} from '../engine/space.mjs';
import {chapterReport} from './profile.mjs';
import {radio} from './stage.mjs';
import {bossArmorFor,openBoss} from './boss-combat.mjs';
import {hurtBody} from './giant-parts.mjs';
import {flyWingmen,joinWingmen,wingDamage,wingState,wingSurvived} from './wingmen.mjs';
import {advanceWorm,alive,barrierIds,barrierOf,beginRise,contact,coreId,coreLeft,deepId,directHit,droneIds,dronePilot,fitParts,
  floorOf,freshWorm,gpiId,grokId,launchDrones,mountUnder,partIds,partNames,phaseOf,placeWorm,qwenId,raidOn,railInput,refresh,restartCycle,say,startCut,
  trapOpen,vortexPull,windowOpen,wingPick,wingmen,wormAp,wormBounties,wormEnemies,wormId,wormRules} from './worm-combat.mjs';
import {blocks,cameraWallsOf,cap,checkpointsAt,firstRise,groundEntry,groundHeight,holes,hullEntry,hullPush,limits,mesas,mounts,
  socketWorld,start,supply,vortex,worm} from './worm-layout.mjs';

const base=stageList.find(s=>s.setting?.style==='tidal');
const R=wormRules;
const spawn=(type,id,x,z,height,extra={})=>({id,type,x,z,y:height,altitude:height,home:{x,y:height,z},...extra});
const flight=(id,name,p,when,units)=>({id,site:{x:p.x,z:p.z,height:0,name},objective:name,when,units});
// The opening: like drones over the burrow holes and the basin (원안 '쏟아지는 좋아요 드론'), each waking within 300 m.
const aDrones=[[-120,250,26],[110,230,34],[-260,90,30],[250,30,24],[-60,60,40],[60,-60,30],[-200,-160,36],[200,-180,28],
  [-30,380,22],[40,330,30],[-330,-60,32],[330,-150,26]]
  .map(([x,z,h],i)=>spawn('drone','worm-a-drone-'+(i+1),x,z,h,{groupIndex:i}));
const allyUnits=wingmen.map(d=>({id:d.id,type:d.type,x:d.post.x,z:d.post.z,y:d.post.height,altitude:d.post.height,faction:'ally',
  home:{x:d.post.x,y:d.post.height,z:d.post.z},wingman:d.id}));
// The boss units spawn underground when the raid opens; the worm brain seats them on the spine at once.
const bossSpawn=spawn('worm',wormId,0,0,worm.depth);
const partSpawns=partIds.map(id=>({id,type:id,x:0,z:0,y:worm.depth,altitude:worm.depth,home:{x:0,y:worm.depth,z:0},giantPart:id}));
const aWave=flight('worm-a','대역폭 사막 분지 · 좋아요 드론',{x:0,z:200},{start:true},aDrones);
const allyWave=flight('worm-allies','5기 합동 집결선',start,{start:true},allyUnits);
const bossWave=flight('worm-c03','C-03 무한 스크롤 리바이어던',vortex,{zone:'worm-raid'},[bossSpawn,...partSpawns]);
const waves=[aWave,allyWave,bossWave];
const aIds=aDrones.map(u=>u.id);
const bosses=[wormId];

const mark=(r,id,pos=center(r.actor))=>{
  if(r.zones.has(id))return false;
  r.zones.add(id);r.emit('zone',{id,pos});return true;
};
const down=(r,id)=>r.priorDefeats.has(id)||contact(r,id)?.hp===0;
const heard=(r,n)=>r.worm?.heard?.has(n);
function guide(r){
  const a=r.actor,z=r.zones,w=r.worm;
  if(!z.has('worm-raid')){
    const foe=r.units.filter(u=>aIds.includes(u.id)&&alive(u)).sort((l,q)=>horizontal(l,a)-horizontal(q,a))[0];
    if(foe)return {...foe,height:foe.y,name:foe.spec.name,radius:12,id:foe.id};
    if(!r.claimedServices?.has('worm-raid-service'))return {x:supply.x,z:supply.z,height:4,name:'합동 보급 패드',radius:20};
    return {x:vortex.x,z:vortex.z,height:10,name:'분지 중앙 · 도파민 소용돌이',radius:vortex.r};
  }
  if(z.has('worm-down')||!w)return null;
  if(windowOpen(r)){const c=socketWorld(w.frames,'core',w.coreTheta??0);return {x:c.x,z:c.z,height:c.y,name:'C-03 노출 코어',radius:12};}
  return null;
}
// --- the hull: solid to the pilot (capsules above the sand); the vortex drift folds into the same speed budget --------
export const hullPad=a=>Math.max(1.6,a.radius*.8);
function restoreDrive(r,dt){
  const a=r.actor,h=r.worm?.hull;
  if(!h)return;
  const o=a.tickOrigin,own=o&&{x:a.x-o.x,y:a.y-o.y,z:a.z-o.z},shove={x:0,y:0,z:0};
  const pull=vortexPull(r);
  if(pull&&dt>0){a.x+=pull.x*dt;a.z+=pull.z*dt;shove.x+=pull.x*dt;shove.z+=pull.z*dt;r.worm.pulled=(r.worm.pulled??0)+dt;}
  for(let pass=0;pass<5;pass++){
    const hit=hullPush(h,a.x,a.z,a.y+.4,a.y+2*a.center,hullPad(a));
    if(!hit)break;
    a.x+=hit.push[0];a.z+=hit.push[2];
    shove.x+=hit.push[0];shove.z+=hit.push[2];
  }
  a.x=clamp(a.x,-limits.x,limits.x);a.z=clamp(a.z,-limits.z,limits.z);
  // 10장 A-03 rule: the shove counts as the pilot's travel; the pilot's own motion of the tick gives way to it.
  const limit=r.stage.pilotSpeedCap*r.lockStep;
  if(own&&limit>0&&(shove.x||shove.y||shove.z)){
    const total=Math.hypot(own.x+shove.x,own.y+shove.y,own.z+shove.z);
    if(total>limit){
      const aa=own.x*own.x+own.y*own.y+own.z*own.z,bb=2*(own.x*shove.x+own.y*shove.y+own.z*shove.z);
      const cc=shove.x*shove.x+shove.y*shove.y+shove.z*shove.z-limit*limit,disc=bb*bb-4*aa*cc;
      const k=cc>=0||aa<1e-12?0:Math.max(0,Math.min(1,(-bb+Math.sqrt(Math.max(0,disc)))/(2*aa)));
      a.x=o.x+k*own.x+shove.x;a.y=Math.max(0,o.y+k*own.y+shove.y);a.z=o.z+k*own.z+shove.z;
      for(let pass=0;pass<5;pass++){
        const hit=hullPush(h,a.x,a.z,a.y+.4,a.y+2*a.center,hullPad(a));
        if(!hit)break;
        a.x+=hit.push[0];a.z+=hit.push[2];
      }
      const d=Math.hypot(a.x-o.x,a.y-o.y,a.z-o.z);
      if(d>limit){const f=1-limit/d;o.x+=(a.x-o.x)*f;o.y+=(a.y-o.y)*f;o.z+=(a.z-o.z)*f;}
    }
  }
}
function moveWorm(r,dt){
  const w=r.worm;
  if(!w||dt<=0)return;
  advanceWorm(r,dt);
  placeWorm(r);
  r.stage.wormHull=w.hull;r.stage.wormFrames=w.frames;
  r.stage.cameraWalls=cameraWallsOf(w.hull,w.walls??=[]);
  // MERGE-S20: Grok's footholds float in the air and the chase arm (camera-boom armClear) does not read stage.disks, so
  // standing on one with the sight raised put the camera in the pod's rim (its orange trim filled the view on the perch).
  // Each pod is a camera wall too (render only: nothing in the run reads cameraWalls).
  for(const d of r.stage.disks??[])if(d.dodge)
    w.walls.push({x:d.x,z:d.z,w:d.radius*2,d:d.radius*2,bottom:d.height-d.depth-.4,h:d.height+.4,yaw:0});
}
function openRaid(r){
  // The first rise where the pilot is looking (the 420 m body fills the held card): the burrow hole most nearly ahead
  // (inside 50 degrees, 120~360 m), else fresh sand 240 m ahead of the sight.
  const a=r.actor,yaw=r.view?.yaw??a.yaw;
  const off=h=>{const d=Math.hypot(h.x-a.x,h.z-a.z),g=Math.atan2(h.x-a.x,-(h.z-a.z))-yaw,ang=Math.abs(Math.atan2(Math.sin(g),Math.cos(g)));
    return d>=120&&d<=360&&ang<.9?ang:Infinity;};
  let site=holes.reduce((p,q)=>off(p)<=off(q)?p:q);
  if(off(site)===Infinity){
    let x=clamp(a.x+Math.sin(yaw)*firstRise.distance,-600,600),z=clamp(a.z-Math.cos(yaw)*firstRise.distance,-600,600);
    for(const m of mesas){const d=Math.hypot(x-m.x,z-m.z);if(d<m.r+70){x=m.x+(x-m.x)/Math.max(d,1)*(m.r+70);z=m.z+(z-m.z)/Math.max(d,1)*(m.r+70);}}
    const near=holes.reduce((p,q)=>Math.hypot(p.x-x,p.z-z)<=Math.hypot(q.x-x,q.z-z)?p:q);
    site={id:near.id,x,z,free:true};
  }
  r.worm.raidAt=r.time;
  beginRise(r,site,{first:true});
}
function bodyImpact(r,u,impact){
  if(u.hp<=0||impact<=0||u.stagger>0)return;
  u.impact+=impact;
  if(u.impact>=u.stability){
    u.impact=0;u.stagger=u.spec.staggerDuration;r.worm.attack=null;
    openBoss(r,u,'acs',u.spec.staggerDuration);
    r.emit('stagger',{id:u.id,pos:center(u)});
  }
}
function update(r,dt){
  const w=r.worm,z=r.zones,t=r.time;
  fitParts(r);
  flyWingmen(r,wingmen,dt,{pick:wingPick});
  // The raid opens once the joining exchange (T-01~T-04) is over and the opening drones are down (P-06: zone A first).
  if(r.waves.has(aWave.id)&&aIds.every(id=>down(r,id)))mark(r,'worm-a-clear');
  if(!z.has('worm-raid')&&z.has('worm-a-clear')&&(w.radioDone??0)>=4)mark(r,'worm-raid',{x:vortex.x,y:10,z:vortex.z});
  const u=contact(r,wormId);
  for(const [zone,held] of [['worm-allies-held',wingState(r).joined&&wingSurvived(r,wingmen)]])if(held)z.add(zone);else z.delete(zone);
  if(u&&alive(u)){
    // The duel (attacks, the drone flights) starts when the held card is done (or at once on a resumed fight).
    if(w.duelAt==null&&w.mode==='hold'&&(!u.intro||u.intro.ended))w.duelAt=t;
    launchDrones(r);
    for(let c=1;c<=3;c++)if(w.charged[c-1])mark(r,'worm-c'+c);
  }
  r.progress();
}
const fxKinds={wormTell:'tell',wormStrike:'strike',wormBarrierBroken:'barrier',wormCut:'cut',wormCore:'core',wormReseal:'reseal',
  wormChargeBroken:'charge',wormRear:'rear',wormHang:'hang',wormFootholds:'dodge',wormVortexBurst:'burst',wormRail:'rail',wormDown:'down',
  wormTrap:'trap',wormDrones:'drones'};
function fieldEvent(r,type,e){
  const w=r.worm;
  if(!w)return;
  if(fxKinds[type]){w.effects=(w.effects??[]).filter(f=>r.time-f.at<8);w.effects.push({type:fxKinds[type],pos:e.pos,id:e.id,at:r.time,radius:e.radius,
    end:e.end,kind:e.kind,cycle:e.cycle,hit:e.hit});}
  if(type==='zone'&&e.id==='worm-raid'&&w.raidAt==null)openRaid(r);
  if(type==='spawn'&&(e.id===wormId||partIds.includes(e.id))){
    placeWorm(r);
    for(const id of [wormId,...partIds]){const v=contact(r,id);if(v){v.tickOrigin={x:v.x,y:v.y,z:v.z};v.travelVelocity={x:0,y:0,z:0};}}
  }
  if(type==='destroy'&&e.id===wormId){
    const u=contact(r,wormId);
    w.downAt=r.time;w.legs=[];w.attack=null;w.strikes=[];w.mode='down';w.vortex=null;r.stage.disks=[];
    for(const v of r.units)if(v.hp>0&&!v.departed&&v.faction!=='ally'&&!partIds.includes(v.id))v.departed=true;
    const p=u?center(u):socketWorld(w.frames,'body');
    r.emit('wormDown',{id:wormId,pos:p});
    mark(r,'worm-down',p);
    say(r,10);
  }
}
const raidState=['radioDone','duelAt','raidAt','cycle','charged','misses','firstTry','casts','turn','drones','hole','cutOnce','windows','trap','directs','leapYaw'];
const mission={
  scanner:true,liveLaunch:true,fieldRadio:false,pagedRadio:true,liveRadioDuration:true,radioGap:.62,immediateRadioClear:true,
  chainOf:{'s20-t02':'raven-s20-t01','s20-t03':'raven-s20-t02','s20-t04':'raven-s20-t03','s20-t11':'raven-s20-t10','s20-t12':'raven-s20-t11'},
  closingRadio:['s20-t12'],
  pilot(r,u,dt){
    if(u.faction==='ally'||partIds.includes(u.id)||u.id===wormId){u.vx=u.vy=u.vz=0;return true;}
    if(u.type==='drone'){dronePilot(r,u,dt,wingmen);return true;}
    return false;
  },
  update,guide,contact:guide,event:fieldEvent,
  beforeMove:(r,i,dt)=>moveWorm(r,dt),
  afterMove:(r,dt)=>restoreDrive(r,dt),
  input:(r,i)=>railInput(r,i),
  // Player rounds stop on the drawn body (the core segment is open: its barrier and core spheres are the targets).
  projectileBlock:(r,a,b)=>{const h=r.worm?.hull;return h?.capsules.length?hullEntry(h,a,b):null;},
  damage(r,v,damage,ctx){
    const w=wingDamage(r,wingmen,v,damage,ctx.by);
    if(w!=null)return w;
    if(v.id!==wormId&&!partIds.includes(v.id))return damage;
    // The shell is armour to every source: only the barrier and the open core pass damage.
    if(v.id===wormId)return r.giantPassThrough?damage:0;
    const s=r.worm,body=contact(r,wormId);
    if(!raidOn(r)&&!s?.mode?.match(/hold|cut|window/)||s.downAt!=null||!body||body.hp<=0)return 0;
    if(barrierIds.includes(v.id)){
      if(v.untargetable||v.hp<=1)return 0;
      let d=damage;
      if(ctx.by==='third')d*=R.thirdShare.barrier;
      else if(ctx.by==='player'){
        if(ctx.swing?.rail)d=R.rail.damage;
        else{const armor=bossArmorFor(body,r.frame.weapons[ctx.swing?.slot]?.part);if(armor)d*=armor.damage;}
      }else return 0;
      // The barrier never 'dies' as a unit (the worm brain breaks it at 1 AP).
      return Math.max(0,Math.min(v.hp-1,d));
    }
    // The core: the pilot's hits inside the 5 s window, up to the cycle's charge; a direct hit takes the rest at once.
    if(v.id===coreId){
      if(ctx.by!=='player'||!windowOpen(r))return 0;
      const rest=body.hp-floorOf(body,s.cycle);
      if(rest<=0)return 0;
      const direct=directHit(r,ctx);
      let d=damage;
      if(!direct){const armor=ctx.swing?.rail?null:bossArmorFor(body,r.frame.weapons[ctx.swing?.slot]?.part);if(armor)d*=armor.damage;}
      s.lastCoreHit={direct,at:r.time,cycle:s.cycle};
      if(direct){s.rail.direct+=ctx.swing?.rail?1:0;(s.directs??=[]).push({cycle:s.cycle,at:r.time,rail:Boolean(ctx.swing?.rail)});}
      return Math.round(direct?rest:Math.min(rest,d));
    }
    return 0;
  },
  afterHit(r,v,before,ctx){
    if(!partIds.includes(v.id))return;
    const u=contact(r,wormId);
    if(!u||u.hp<=0)return;
    const lost=Math.max(0,before-v.hp);
    if(v.id===coreId){
      if(lost>0)hurtBody(r,u,lost,ctx.source);
      if(u.hp>0)v.hp=Math.max(1,u.hp+1);
      if(lost>0)bodyImpact(r,u,lost*.04);
      return;
    }
    if(lost>0)bodyImpact(r,u,lost*.03);
  },
  clearPresentationReady:r=>(r.worm?.radioDone??0)>=12,
  radioStarted(r,call){
    switch(call.key){
      case 's20-t01':r.worm.t01At=r.time;say(r,2);break;
      case 's20-t02':say(r,3);break;
      case 's20-t03':say(r,4);break;
      case 's20-t07':startCut(r);break;
      case 's20-t10':say(r,11);break;
    }
  },
  radioFinished(r,call){
    if(!call.key.startsWith('s20-t'))return;
    const n=Number(call.key.slice(-2)),s=r.worm;
    s.heard.add(n);s.radioDone=Math.max(s.radioDone??0,n);
    if(n===6&&r.worm.mode==='cut'&&r.worm.cutAt==null)say(r,7);
    if(n===11)mark(r,'worm-clear');
  },
  // F-53: the raid state at the cycle-2 and cycle-3 anchors (boss-supply `steps`).
  checkpointState:r=>({worm:Object.fromEntries(raidState.filter(k=>r.worm[k]!=null).map(k=>[k,r.worm[k] instanceof Set?[...r.worm[k]]:r.worm[k]])),
    heard:[...r.worm.heard],wing:{abilities:wingState(r).abilities,retreated:[...wingState(r).retreated]}}),
  resumeState(r,state){
    const s=r.worm;
    Object.assign(s,state.worm);s.heard=new Set(state.heard??[]);
    if(s.trap)s.trap={...s.trap,cleared:s.trap.cleared??r.time};
    const w=wingState(r);Object.assign(w.abilities,state.wing?.abilities);for(const id of state.wing?.retreated??[])w.retreated.add(id);
    for(const key of r.comms.scheduled){const m=/s20-t(\d\d)$/.exec(key);if(m){s.radioDone=Math.max(s.radioDone??0,Number(m[1]));s.heard.add(Number(m[1]));}}
    s.raidAt??=r.time;s.duelAt=r.time;s.resumed=true;
    restartCycle(r);
    // The pilot restarts on the south side of the basin, facing the centre.
    const a=r.actor;a.x=0;a.z=330;a.y=groundHeight(0,330)+18;a.vx=a.vy=a.vz=0;
  },
  init(r,record){
    const id=record?.anchor.id;
    const later={'worm-raid-supply':['worm-raid','worm-c1','worm-c2','worm-c3','worm-down','worm-clear']};
    for(const zone of later[id]??[])r.zones.delete(zone);
    // A supply resume rebuilds the raid whole (the worm asleep under the basin).
    if(record&&id==='worm-raid-supply')for(const pid of [wormId,...partIds])r.priorDefeats.delete(pid);
    r.stage={...r.stage,blocks:[...r.stage.blocks],disks:[]};
    r.worm=freshWorm();
    r.stage.wormHull=r.worm.hull;r.stage.wormFrames=r.worm.frames;
    r.stage.cameraWalls=cameraWallsOf(r.worm.hull,r.worm.walls=[]);
    const w=wingState(r);
    for(const def of wingmen){const v=contact(r,def.id);if(v&&(v.departing||v.departed))w.retreated.add(def.id);}
    // The four join at the launch line (원안 T-01~T-04 '사막 분지 5기 집결').
    joinWingmen(r,wingmen);
    if(record){r.worm.radioDone=Math.max(r.worm.radioDone,4);for(const n of [1,2,3,4])r.worm.heard.add(n);}
    if(!record)say(r,1);
  },
  interaction:()=>null,
  // Allies on the existing world marker (allied teal); the live barrier in the scroll pink. No new HUD element.
  marker:(u,r)=>u.faction==='ally'&&!u.departing?{color:0x5eead4}:barrierIds.includes(u.id)&&!u.untargetable?{color:0xec4899}:null,
  quietWorldCue:e=>e.type==='zone',
  warning(r){
    const a=r.worm?.attack;if(a)return R[a.kind]?.name??'';
    const s=r.worm?.strikes?.find(x=>!x.done);return s?R[s.kind].name:'';
  },
  // HUD-DECLUTTER 2: the vortex is a hazard notice in the existing alert slot (danger red).
  hudAlert(r){
    const v=r.worm?.vortex;
    if(v&&r.worm.downAt==null){const left=Math.max(0,v.at-r.time);
      return {text:'도파민 소용돌이 폭발 '+Math.ceil(left)+'초 · 도지 메카 발판 위 고공으로',danger:left<=R.vortex.warn+3};}
    return null;
  },
  // The core window and the rail mount on the existing scan label (no new HUD element).
  scanLabel(r){
    if(r.combatComplete||!r.worm)return null;
    const left=coreLeft(r);
    if(left!=null)return {text:'코어 노출 '+left.toFixed(1)+'초 · 정중앙 직격',color:'#ffd166'};
    if(r.worm.mode==='cut')return {text:'지피 궤도 레이저 절개 중',color:'#9be7f5'};
    const rail=r.worm.rail;
    if(rail.on){const wait=rail.readyAt-r.time;return {text:wait>0?'레일포 장전 '+wait.toFixed(1)+'초':'레일포 탑승 · 사격 가능',color:'#9be7f5'};}
    return null;
  },
  order:r=>!r.zones.has('worm-raid')?null:r.zones.has('worm-down')?null:windowOpen(r)?'C-03 노출 코어 직격':
    r.worm?.mode==='cut'?'지피 궤도 레이저 절개 · 코어 노출 대기':trapOpen(r)?'그록 포위 드론 격파':
    ['hold','hang'].includes(r.worm?.mode)?'C-03 오염 방벽 파쇄 지원':'지중 돌출 경고 회피',
  hudChecklist(r,rows){
    const z=r.zones;
    const pick=!z.has('worm-raid')?'a':!z.has('worm-c1')?'c1':!z.has('worm-c2')?'c2':!z.has('worm-c3')?'c3':null;
    return rows.filter(row=>row.id===pick||row.id==='direct'&&z.has('worm-raid')&&!z.has('worm-down')||row.id==='allies'&&z.has('worm-raid'));
  },
  flags(r){const s=r.worm;return {direct:Boolean(s?.charged?.every(Boolean)&&s.firstTry.every(Boolean)&&(s.directs??[]).length>=3),
    allies:wingState(r).joined&&wingSurvived(r,wingmen)};},
  earnings:run=>chapterReport(20,run),
  bonusDetail:r=>['3연속 코어 직격 · 동맹 4인 전원 생존',r.direct,r.allies],
  bossGlass:true,
  // The test pilots' map knowledge (they run as page source without imports).
  pilotKit:{mounts,holes,vortex,supply,socketWorld,groundHeight,rules:R,floorOf,worm},
};
function addScenery(root,stage){
  const data=root.userData,previous=data.updateFieldObjects,dispose=data.dispose;
  data.hideOperationSectors=true;
  let field,closed=false;
  const ready=import('./worm-field.mjs').then(({attachWorm})=>{
    if(closed)return;
    field=attachWorm(root,stage);
  });
  data.prepareEquipment=async (_compact,renderer)=>{await ready;await field?.prepare(renderer);};
  data.updateFieldObjects=run=>{previous?.(run);field?.update(run);};
  data.dispose=()=>{closed=true;field?.dispose();dispose();};
}
const partTypes=Object.fromEntries(partIds.map(id=>[id,{...wormEnemies[id===coreId?'core':'barrier'],name:partNames[id],
  hp:id===coreId?wormAp.body:wormAp.barrier[barrierIds.indexOf(id)]}]));
export const stage20=installBossSupplies({
  ...base,id:'raven-leviathan',episode:20,checkpointVersion:1,seed:20077,title:'작전명 리바이어던: 무한 스크롤 웜',
  english:['LEVIATHAN','SCROLL WORM.'],area:'BANDWIDTH DESERT BASIN',place:'남쪽 대역폭 사막 · 광케이블 분지',
  summary:['지중 병기 C-03 리바이어던을 다섯 기가 함께 토벌하라.','지피가 외피를 찢는 5초 안에 코어를 직격하라.'],
  briefing:'그록의 초대장이다. 남쪽 대역폭 사막 지하를 굴착하는 420m 지중 병기 C-03을 그록·딥시크·퀜·지피와 함께 끌어내 코어를 직격하라.',
  optional:'3연속 코어 직격 +80,000 CR · 동맹 4인 전원 생존 +60,000 CR',
  steadyFlightCamera:true,start,launchAltitude:0,wingmen:true,
  // Allied frames wear allied rims (red stays for danger).
  rimColors:{rebellion:0xf97316,'rival-deepseek':0x60a5fa,'rival-qwen':0xa855f7,'rival-gpi-luna':0xe0f2fe},
  limits,pilotSpeedCap:cap,reward:1000000,
  winLabel:'C-03 격파',victory:'C-03 리바이어던 붕괴 · 5기 합동 저격전 완수',
  // Crimson dusk over the cable desert (원안 2.2 terracotta / ochre): a low warm key from the west.
  launchSky:'dusk',ravenLook:{zenith:0x3b1d3a,horizon:0xd8774a,key:0xffc890,ground:0x7c3a1e,direction:[-.78,.22,-.58],fog:0xb86a4a,fade:.00085,exposureEV:-.15},
  setting:{...base.setting,nightFog:0xb86a4a,skyGain:.95,lightPools:[],light:{key:0xffcf9a,shade:0x6b3a3a,sunDisc:0xffd6a0}},
  atmosphere:{...base.atmosphere,density:.1,cloudDensity:0,banks:[],cloudInk:0x7a3b3b,xrEffectVolumes:2},
  addScenery,field:{road:{points:[],width:9},serviceRoads:[]},
  groundHeight,groundEntry,cameraFloor:(x,z)=>groundHeight(x,z),
  blocks,overhangs:[],ramps:[],structures:[],relief:[],features:[],venues:[],disks:[],
  fragile:{props:[]},gallery:[],holograms:[],scheduled:false,plan:null,patrols:[],encounters:[],musicEvents:[],
  crewCues:{},reinforcements:[],zones:[],services:[],
  renderReserves:[{id:'worm-drones',units:droneIds.slice(0,6).map(id=>({id,type:'drone',x:0,z:0,altitude:0}))}],
  emplacementRestZones:[{...checkpointsAt.supply,radius:24,verticalRange:20}],
  checkpoints:[],
  intro:{[wormId]:{type:'B3',seconds:3,card:{name:'C-03 무한 스크롤 리바이어던',frame:'초거대 지중 굴착 병기 · 420m'},music:'boss',seal:false,held:true}},
  bounties:wormBounties,engagement:{requiredTargets:[]},
  checklist:[
    {id:'a',label:'좋아요 드론 소탕 · 5기 집결',rule:{zone:'worm-raid'}},
    {id:'c1',label:'1사이클 · 노출 코어 직격 (−30%)',rule:{zone:'worm-c1'}},
    {id:'c2',label:'2사이클 · 공중 코어 직격 (−35%)',rule:{zone:'worm-c2'}},
    {id:'c3',label:'3사이클 · 최후의 결정타',rule:{zone:'worm-down'}},
    {id:'direct',label:'빗나감 없이 3연속 코어 직격 · 선택',rule:{zone:'worm-direct'}},
    {id:'allies',label:'그록·딥시크·퀜·지피 전원 생존 · 선택',rule:{zone:'worm-allies-held'}},
  ],
  objectives:waves.map(w=>w.objective),
  enemies:{...wormEnemies,...partTypes},
  squadrons:[],
  waves,mission,signal:r=>guide(r)?.name??'',
  win:{zone:'worm-clear'},
  radio:{...radio,clear:radio['s20-t12']},
},[
  {id:'worm-raid',point:{...checkpointsAt.supply,yaw:0},bosses,
    available:r=>!r.zones.has('worm-raid'),
    // F-53: the raid runs about 5 minutes in three cycles: cycles 2 and 3 leave checkpoints.
    steps:{phases:[2,3],resume:{x:0,z:330,height:18,yaw:0}}},
]);
export const wormMarks={aIds,partIds,barrierIds,coreId,mounts,holes,vortex,coreLeft,grokId,deepId,qwenId,gpiId,phaseOf,refresh};

// COLLIDE-2: colliders from the drawn scene, one per object (tools/solids_extract.mjs -> native/solids/).
import solids20 from './solids/stage20.mjs';
import {attachSolids as attachSolids20} from './solids.mjs';
attachSolids20(stage20,solids20);
