import {optionalEmplacement,placeEmplacements} from './chapter-emplacements.mjs';
import {squadronSpec,squadronType} from '../engine/enemy-flight.mjs';
import {installBossSupplies} from './boss-supply.mjs';
import {arenaStage as buildDuel} from './arena-venue.mjs';
import {enemySpeed,limitMotion,movementScale} from '../engine/assault-drive.mjs';
import {stageList,enemies} from '../content/stages.mjs';
import {bearing,center,clamp,distance,ease,flightCeiling,horizontal,moveBody,terrainHeight,unit,wrap} from '../engine/space.mjs';
import {updateVolley} from '../engine/enemy-flight.mjs';
import {lockLostSeconds} from '../engine/armament.mjs';
import {cutAssault} from '../engine/assault-drive.mjs';
import {relayReport} from './profile.mjs';
import {radio} from './stage.mjs';
import {familiarBurst,familiarPositions} from './relay-combat.mjs';
import {deckRamp} from './field-terrain.mjs';
import {addRavenScenery,ravenLook} from './map-look.mjs';

const port=stageList[4],tidal=stageList.find(s=>s.setting?.style==='tidal');
const night=0x161d29,pink=0xf43f5e,peach=0xfb923c,amber=0xf59e0b,cyan=0x38bdf8;
const steel=0x46566b,edge=0x8998a7,deck=0x4e5968;
const point=(id,name,x,height,z,radius=10)=>({id,name,x,z,height,radius});
const polar=(id,name,angle,height,r=120)=>point(id,name,r*Math.sin(angle),height,r*Math.cos(angle));
const start=point('start','광케이블 현수교',0,0,566);
const ambush=point('bridge','광케이블 현수교',0,150*40/450,416,30);
const rampStart=point('wall','외벽 정비 램프',0,40,116,24);
const landing=[polar('lower','외벽 하층',.47,60),polar('middle','외벽 중층',1.84,100),polar('upper','외벽 상층',3.17,140)];
const entryC=polar('muse-deck','상층 송신 플랫폼',4.18,160,88);
const entryD=point('sonnet-deck','최상층 첨탑 데크',-69,220,7,18);
const platformC=point('upper-ring','상층 송신 플랫폼',0,160,0,100);
const platformD=point('spire-ring','최상층 첨탑 데크',0,220,0,90);
const catapults=[
  {...polar('lift-1','하층 캐터펄트',.22,47),top:75,next:landing[0]},
  {...polar('lift-2','중층 캐터펄트',1.59,87),top:115,next:landing[1]},
  {...polar('lift-3','상층 캐터펄트',2.92,127),top:155,next:landing[2]},
  {...point('lift-spire','최상층 캐터펄트',-106,160,7),top:237,next:entryD},
];
const antennaPoints=[
  point('antenna-1','불법 수프 중계 안테나',69,60,115),
  point('antenna-2','불법 수프 중계 안테나',126,100,-50),
  point('antenna-3','불법 수프 중계 안테나',-20,140,-136),
];

const fittings={anchor:[0,0],parts:[],blocks:[]};
const ramps=[],disks=[],routes=[],pigmentPanels=[];
function block(id,x,top,z,w,h,d,color,visual=true){
  if(visual)fittings.parts.push(['box',x,top-h/2,z,w,h,d,color]);
  fittings.blocks.push({id,kind:'landmark',x,z,w,d,h:top,bottom:top-h,pigment:color});
}
function beam(a,b,w,color,depth=w,emission=0){fittings.parts.push(['beam',a,b,w,color,depth,emission]);}
function slab(a,b,width,color=deck){
  const dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz),depth=2.4;
  ramps.push({a,b,width,depth,color,relayPanels:a!==start,length:len,dx:dx/len,dz:dz/len,grade:(b.height-a.height)/len,
    bottom:Math.min(a.height,b.height)-depth,top:Math.max(a.height,b.height),local:{x:0,z:0,w:width,d:len,h:0,bottom:-depth}});
  const sx=dz/len*(width/2-.5),sz=-dx/len*(width/2-.5);
  for(const side of [-1,1]){
    const rail=p=>[p.x+sx*side,p.height+.65,p.z+sz*side];
    beam(rail(a),rail(b),.46,edge);
    const seam=p=>[p.x+sx*side,p.height-1.22,p.z+sz*side];
    beam(seam(a),seam(b),.30,peach,.30,.82);
    const mark=(distance,offset)=>[
      a.x+dx/len*distance+side*dz/len*offset,
      a.height+(b.height-a.height)*distance/len+.085,
      a.z+dz/len*distance-side*dx/len*offset,
    ];
    const lane=width*.31,laneEdge=a===start?.68:.15;
    for(let s=2;s+4<len;s+=8){
      const ends=[s,s+.64,s+3.36,s+4],weight=[0,1,1,0];
      for(let i=0;i<3;i++)pigmentPanels.push({ink:peach,
        corners:[mark(ends[i],lane-laneEdge),mark(ends[i],lane+laneEdge),
          mark(ends[i+1],lane+laneEdge),mark(ends[i+1],lane-laneEdge)],
        fade:[weight[i],weight[i],weight[i+1],weight[i+1]]});
    }
    if(a===start)for(let s=6;s+8<len;s+=14){
      const e=width*.44;
      pigmentPanels.push({ink:peach,corners:[mark(s,e-.82),mark(s,e+.82),
        mark(s+8,e+.82),mark(s+8,e-.82)]});
    }
    const count=Math.floor(len/11);
    for(let i=1;i<count;i++){
      const f=i/count,x=a.x+dx*f,z=a.z+dz*f,y=a.height+(b.height-a.height)*f;
      beam([x+sx*side,y+.035,z+sz*side],[x+sx*side*.10,y+.035,z+sz*side*.10],.14,night,.14);
      const railX=x+sx*side,railZ=z+sz*side;
      beam([railX,y-.15,railZ],[railX,y+1.5,railZ],.32,edge);
      beam([railX,y-2.26,railZ],[railX-dz/len*side*.28,y-.25,railZ+dx/len*side*.28],.42,0x273541);
    }
    const guard=p=>[p.x+sx*side,p.height+1.46,p.z+sz*side];
    beam(guard(a),guard(b),.24,0x586f80);
  }
}
function helix(a,b,segments){
  const radius=120,first=Math.atan2(a.x,a.z),last=Math.atan2(b.x,b.z);
  const angle=last<first?last+2*Math.PI:last;
  const route=[];let from=a;
  for(let i=1;i<=segments;i++){
    const f=i/segments;
    const to=i===segments?b:polar(a.id+'-bend-'+i,'외벽 정비 램프',first+(angle-first)*f,a.height+(b.height-a.height)*f,radius);
    slab(from,to,28);
    beam([from.x,from.height-1,from.z],[from.x*.25,from.height-39,from.z*.25],1.2,steel);
    from=to;route.push(to);
  }
  return route;
}
slab(start,rampStart,44);
for(const z of [476,335,197]){
  const y=(start.z-z)*40/450;
  for(const x of [-24,24]){
    block('bridge-mast/'+x+'/'+z,x,y+40,z,3,54,4,steel,z!==335);
    if(z!==335)for(const dz of [-68,68])beam([x,y+37,z],[x*.89,y-dz*40/450+1,z+dz],.44,edge);
  }
  if(z!==335)beam([-24,y+40,z],[24,y+40,z],1.45,steel);
}
routes.push(helix(rampStart,catapults[0],2));
for(let i=0;i<3;i++){
  const lift=catapults[i],p=landing[i],antenna=antennaPoints[i];
  block(lift.id,lift.x,lift.height,lift.z,19,3,19,steel);
  block(p.id,p.x,p.height,p.z,23,3,23,deck);
  block(antenna.id,antenna.x,antenna.height,antenna.z,15,4,15,steel,false);
  // Recess the antenna finish under the adjacent landing surface.
  fittings.parts.push(['box',antenna.x,antenna.height-2.06,antenna.z,15,3.88,15,steel]);
  slab(p,antenna,13,steel);
  const end=i<2?catapults[i+1]:polar('relay-bridge','송신 플랫폼 접근로',4.18,160);
  const route=helix(p,end,6);
  if(i===2){slab(end,entryC,24);route.push(entryC);}
  routes.push(route);
}
block('spire-launch',-103,160,7,19,4,20,steel);
for(const [p,color,trim] of [[platformC,deck,pink],[platformD,0x626b74,0x678b9a]]){
  disks.push({...p,depth:4,color,deckInk:p===platformD?0x586574:null});
  for(let i=0;i<24;i++){
    const a=i*Math.PI/12,r=p.radius-3;
    fittings.parts.push(['box',Math.sin(a)*r,p.height+.1,Math.cos(a)*r,9,.18,.75,trim,0,a,0,i%3===0?.7:.2]);
    const rim=(angle,y)=>[Math.sin(angle)*(p.radius+.04),y,Math.cos(angle)*(p.radius+.04)];
    beam(rim(a,p.height-3.5),rim(a+Math.PI/12,p.height-3.5),.42,steel);
    if(i%2===0)beam(rim(a,p.height-3.72),rim(a+.12,p.height-.48),.69,edge);
  }
}
// Equipment aprons on the upper decks use the same solid geometry as the flight ramp.
for(const ramp of [deckRamp(-59,-20,-36,14,160,162.1,0x4e5968),deckRamp(-59,-36,-48,14,162.1,160,0x4e5968)])
  ramps.push({...ramp,relayPanels:true});
ramps.push(deckRamp(56,52,35,15,220,222.3,0x626b74),deckRamp(56,35,15,15,222.3,220,0x626b74));
ramps.push(deckRamp(-39,56,43,13,220,221.15,deck),deckRamp(-39,43,26,13,221.15,220,deck));
for(const [i,[x,z]] of [[-47,39],[38,53],[52,-36],[-53,-31],[7,-68]].entries()){
  block('spire-cover/'+i,x,221.45,z,7,1.45,3.3,0x495a67);
  fittings.parts.push(['box',x,221.32,z+1.67,5.4,.18,.13,cyan,0,0,0,.72]);
  if(i%2===0)beam([x,221.4,z],[x,224.4,z],.48,steel);
}
block('mast-foundation',0,160,0,55,165,62,night,false);
block('relay-core',0,198,0,13,38,13,steel);
const coreMesh={anchor:[0,0],removeOn:'muse',parts:[fittings.parts.pop()],blocks:[fittings.blocks.pop()]};
fittings.parts.push(['round',0,161.25,0,15,2.5,15,steel]);
for(const x of [-5.5,5.5])for(const z of [-6.6,6.6])coreMesh.parts.push(['box',x,176,z,.64,29,.65,pink,0,0,0,1]);
for(const [x,z] of [[-63,-57],[42,-43],[-55,46],[51,37]]){
  block('dish-base/'+x,x,169,z,9,9,9,steel);
  fittings.blocks.push({id:'dish/'+x,kind:'landmark',x,z,w:16,d:9,bottom:167,h:177});
}
for(const [x,z] of [[0,-18],[27,12],[-26,12]])block('spire-antenna/'+x,x,265,z,3.6,45,3.6,edge,false);
for(const [w,d,low,high,step,ink] of [[13,13,162,191,7,pink]]){
  const parts=coreMesh.parts;
  for(const side of [-1,1])for(let y=low;y<high;y+=step){
    parts.push(['box',0,y,side*(d/2+.12),w,.32,.35,0x172433]);
    parts.push(['box',side*(w/2+.12),y,0,.35,.32,d,0x172433]);
  }
  for(const x of [-w/2,w/2])for(const z of [-d/2,d/2])parts.push(['box',x,(low+high)/2,z,.42,high-low,.42,ink,0,0,0,.92]);
}
for(const p of antennaPoints)for(const angle of [0,Math.PI/2])for(const sign of [-1,1]){
  const x=p.x+Math.sin(angle)*sign*7.2,z=p.z+Math.cos(angle)*sign*7.2;
  fittings.parts.push(['box',x,p.height+.12,z,14,.24,.48,cyan,0,angle,0,1]);
}

// Service masts outside the flight boundary frame the ascent to the upper ring.
for(const [x,z,top,w] of [[-224,84,459,34],[-237,8,466,25],[-231,218,388,39],[-281,142,502,46],[-315,38,539,31]]){
  const frame=0x405369,braces=0x34455d;
  for(const side of [-1,1]){
    const foot=[x+side*w*.65,95,z+side*w*.36];
    const crown=[x+side*w*.25,top-20,z+side*w*.28];
    beam(foot,crown,w*.12,frame);
    beam(foot,[x-side*w*.32,top-73,z-side*w*.22],w*.065,braces);
    beam(crown,[x+side*w*.40,top+12,z+side*w*.26],w*.08,frame);
  }
  for(const y of [top-114,top-72,top-23]){
    fittings.parts.push(['box',x,y,z,w*1.36,4.3,w*.88,braces]);
    fittings.parts.push(['box',x,y+.9,z-w*.46,w*.93,.83,.9,0xd07255,0,0,0,.53]);
  }
  fittings.parts.push(['box',x,top-16,z,w*.84,20,w*.59,frame]);
  beam([x-w*.62,top,z],[x+w*.62,top,z],3.5,braces);
  beam([x,top-18,z],[x,top+23,z],2.9,frame);
  beam([x,top+19,z],[x,top+23,z],2.8,peach,2.8,.85);
}
beam([-224,388,84],[-230,362,217],2.2,0x45566b);
beam([-224,389,84],[-230,367,217],.65,0xb06b4b,.65,.42);

const boss={patterns:{},phases:[{at:1,rotation:[]}]};
const volley=(damage,impact,count,interval,reach,speed,windup)=>({damage,impact,count,interval,reach,speed,windup});
const types={
  soup:{...enemies.drone,name:'수프 배달 드론',model:'field-8',hp:480,stability:150,center:1.55,radius:2.35,speed:15,range:33,cycle:12},
  dm:{...enemies.spam,name:'메타 AI DM 봇',model:'field-7',hp:1350,stability:460,radius:3,center:2.2,speed:12,range:55,cycle:4.8,
    volley:volley(42,34,3,.15,125,94,.55)},
  wall:{...enemies.bulwark,name:'응축기 방벽기',boss:undefined,hp:4200,stability:1100,speed:8,range:36,cycle:6.5,
    volley:volley(170,145,1,0,105,76,1)},
  antenna:{...enemies.spam,name:'불법 수프 중계 안테나',model:'observatory-relay',hp:2200,stability:99999,radius:3.6,center:3.1,speed:0},
  muse:{...enemies.drone,name:'뮤즈 · 인피니티 스파크',model:'rival-muse',hp:9800,stability:1480,boss,radius:4.3,center:4.2,speed:19,range:51,cycle:3.6,
    volley:volley(48,40,5,.13,132,98,.45)},
  sonnet:{...enemies.spam,name:'소네트 · 아티팩트 비바체 4.5',model:'vivace',hp:10200,stability:1620,boss,radius:4.1,center:4.5,speed:24,range:53,cycle:2.6,
    retreatAP:3060,projectorDamage:1,guard:{frontCos:.60,upperSlope:.8,damage:.65,impact:.62},volley:volley(105,78,3,.20,150,118,.52)}
};
function unitAt(id,type,p,altitude=p.height,extra={}){return {id,type,x:p.x,z:p.z,altitude,home:{x:p.x,z:p.z,y:altitude},...extra};}
const bridgeUnits=[
  ...Array.from({length:6},(_,i)=>{
    const z=380-i*32;
    // COLLIDE-2: the bridge rails and pylon legs (x ±13.5) are solid now; the ambush spawns inside them.
    return unitAt('bridge-dm-'+i,'dm',{x:(i%2?1:-1)*8,z,height:(start.z-z)*40/450});
  }),
  ...Array.from({length:8},(_,i)=>{
    // COLLIDE-2: two of the ambush posts fell inside the pylon portals (z 298 and 408); they keep 12 m off them.
    const z=446-i*37+(i===1||i===4?12:0);
    return unitAt('bridge-soup-'+i,'soup',{x:(i%2?1:-1)*(6+i%3*2),z,height:(start.z-z)*40/450+15+i%3*3});
  })
];
const antennaUnits=antennaPoints.map(p=>unitAt(p.id,'antenna',p));
const wallUnits=landing.map((p,index)=>{
  const n=index+1;
  return [antennaUnits[index],
    // COLLIDE-2: the landing rail 9 m out is solid now; the two guards stand inside it.
    ...Array.from({length:2},(_,i)=>unitAt('wall-dm-'+n+'-'+i,'dm',{x:p.x+(i?6:-6),z:p.z+5,height:p.height})),
    ...Array.from({length:4},(_,i)=>{
      const angle=i*Math.PI/2;
      return unitAt('wall-soup-'+n+'-'+i,'soup',{x:p.x+13*Math.sin(angle),z:p.z+13*Math.cos(angle),height:p.height+15+i},
        p.height+15+i,{tier:n});
    }),
    ...(index===1?[unitAt('wall-condenser','wall',{x:p.x+6,z:p.z-8,height:p.height})]:[])];
}).flat();
const wave=(site,units,radioId,when={zone:site.id})=>({
  id:site.id,site,units,targets:units.map(u=>u.id),when,radio:radioId,objective:site.name
});
const muse=unitAt('muse','muse',{x:-31,z:-18,height:180});
const sonnet=unitAt('sonnet','sonnet',{x:16,z:-48,height:250});
const waves=[wave(ambush,bridgeUnits,'s03-t02'),wave(rampStart,wallUnits,'s03-t03'),
  wave(entryC,[muse],'s03-t05'),wave(entryD,[sonnet],'s03-t09')];
const get=(run,id)=>run.units.find(u=>u.id===id);
const down=(run,id)=>run.priorDefeats.has(id)||get(run,id)?.hp===0;
const antennasDown=run=>antennaUnits.filter(u=>down(run,u.id)).length;
const emitLine=(run,n)=>{if(!run.stage.arenaRank)run.radio('s03-t'+String(n).padStart(2,'0'));};
const missile={turnRate:1.15,ignition:.14,steering:3.2,trackingRange:115,maxTurnAngle:65,seekerFov:86};
const fairyLaser={damage:60,impact:36,range:118};
const bombDamage=165;

function soupCapsule(run,u,damage=bombDamage,spread=0,delay=1.12){
  const a=run.actor,angle=u.seed+spread;
  const p={x:a.x+Math.cos(angle)*spread+a.vx*.09,y:a.y,z:a.z+Math.sin(angle)*spread+a.vz*.09,radius:0};
  p.y=terrainHeight(p,run.stage);
  run.hazards.push({id:++run.serial,kind:'blast',soup:true,ownerId:u.id,pos:p,age:-delay,life:.34,high:p.y+4,
    radius:8,damage,impact:82,hit:new Set()});
  run.soupFields.push({pos:p,start:run.time+delay,end:run.time+delay+3,next:run.time+delay+.5});
}

function flight(run,u,dt,floor,rim,pace=1){
  const a=run.actor,dy=a.y-u.y,fromTower=Math.hypot(u.x,u.z);
  const yaw=bearing(u,a),radial=clamp((horizontal(u,a)-u.spec.range)/26,-1,1);
  const drift=u.flight.side*(u.aim?.26:.78),s=Math.sin(yaw),c=Math.cos(yaw);
  let x=(s*radial+c*drift)*u.spec.speed*pace,z=(-c*radial+s*drift)*u.spec.speed*pace;
  if(rim&&fromTower>rim-14){x-=u.x/fromTower*u.spec.speed;z-=u.z/fromTower*u.spec.speed;}
  if(u.flight.dash>0){
    u.flight.dash=Math.max(0,u.flight.dash-dt);
    x=u.flight.dashX*u.spec.speed*2;z=u.flight.dashZ*u.spec.speed*2;
  }
  u.flight.exposed=Math.max(0,u.flight.exposed-dt);
  u.yaw=wrap(u.yaw+clamp(wrap(yaw-u.yaw),-5*dt,5*dt));
  u.vx+=(x*movementScale-u.vx)*ease(u.flight.dash>0?16:7,dt);
  u.vz+=(z*movementScale-u.vz)*ease(u.flight.dash>0?16:7,dt);
  const lift=clamp(dy*.30,-8,6),goal=floor+lift;
  const base=terrainHeight(u,run.stage),ceiling=flightCeiling(u,run.stage);
  u.vy+=(clamp((goal-u.y)*3,-34*movementScale,27*movementScale)-u.vy)*ease(7,dt);
  limitMotion(u,enemySpeed(u,u.spec.speed*2));
  const fromX=u.x,fromZ=u.z;
  moveBody(u,u.vx,u.vz,dt,run.stage);
  // COLLIDE-2: the dishes and arrays on the ring deck are solid now. An orbit held against one for 0.8 s turns
  // the other way and climbs for 1.5 s instead of grinding into it.
  const asked=Math.hypot(u.vx,u.vz)*dt,got=Math.hypot(u.x-fromX,u.z-fromZ);
  u.flight.held=asked>.05&&got<asked*.3?(u.flight.held??0)+dt:0;
  if(u.flight.held>.8){u.flight.side*=-1;u.flight.held=0;u.flight.climbUntil=run.time+1.5;}
  if(run.time<(u.flight.climbUntil??0))u.vy=Math.max(u.vy,10*movementScale);
  u.y=clamp(u.y+u.vy*dt,base,ceiling);
}

function dash(run,u){
  const side=u.flight.side*=-1, yaw=bearing(u,run.actor),r=Math.hypot(u.x,u.z);
  const force=r>67?.88:.12;
  const d=unit(Math.cos(yaw)*side-u.x*force/Math.max(1,r),0,Math.sin(yaw)*side-u.z*force/Math.max(1,r));
  Object.assign(u.flight,{dash:.31,dashX:d.x,dashZ:d.z});
  run.emit('enemyBoost',{id:u.id,pos:center(u),dx:d.x,dz:d.z});
}
function musePilot(run,u,dt){
  const floor=run.stage.arena?0:160;
  flight(run,u,dt,floor+21+13*Math.sin(run.time*.51),84,.82);
  run.museFamiliars=familiarPositions(u,run.time,0,22);
  if(run.stage.arena)run.museFamiliars.length=2;
  if(run.time>=(u.nextFamiliar??run.time+1.25)){
    familiarBurst(run,run.museFamiliars,[run.actor],fairyLaser);
    u.nextFamiliar=run.time+2.15;
    u.museFirstVolley=true;
  }else u.nextFamiliar??=run.time+1.25;
  if(run.time>=(u.nextBomb??Infinity)&&distance(center(u),center(run.actor))<120){
    const count=run.stage.arena?3:5;
    for(let i=0;i<count;i++)soupCapsule(run,u,180,3+i*2,1.15+i*.19);
    u.nextBomb=run.time+11;
  }
  u.nextBomb??=run.time+4;
  if(run.time>=(u.nextWave??Infinity)&&!run.stage.arenaRank){
    run.spawnFlight({id:entryC.id,units:Array.from({length:4},(_,i)=>unitAt('muse-soup-'+i,'soup',
      {x:-20+i*13,z:-44,height:182},182,{tier:4}))});
    u.nextWave=Infinity;
  }
  u.nextWave??=run.time+9;
  updateVolley(run,u,dt);
}
function sonnetPilot(run,u,dt){
  if(u.departing){
    u.shieldUntil=0;
    const speed=enemySpeed(u,Math.hypot(46,37));
    const rate=speed/Math.hypot(46,37);
    u.y=Math.min(run.stage.limits.ceiling,u.y+37*rate*dt);
    moveBody(u,Math.sin(u.yaw)*46*rate,-Math.cos(u.yaw)*46*rate,dt,run.stage);
    if(run.time>=u.departing){
      u.departed=true;run.zones.add('sonnet-retreated');
      run.emit('sonnetDeparted',{id:u.id,pos:center(u)});
    }
    return;
  }
  const a=run.actor,floor=u.altitude-30,range=distance(center(u),center(a));
  const next=u.nextMissiles??=run.time+5.4;
  const landing=run.time>=next-.90&&run.time<next+.95;
  if(landing){
    u.flight.dash=0;
    u.flight.exposed=Math.max(.16,u.flight.exposed);
    u.shieldUntil=0;
  }else if(range<155&&!u.aim&&run.time>=(u.nextDash??1.4)&&u.flight.exposed<=0){
    dash(run,u);u.nextDash=run.time+(u.dashPair?.96:.47);u.dashPair=!u.dashPair;
    if(run.hard&&run.fireControl?.id===u.id&&range<105)loseLock(run,.46);
  }
  flight(run,u,dt,landing?floor-6:floor+17+9*Math.sin(run.time*.74),75,landing?.24:1.12);
  if(!landing&&u.flight.exposed<=0&&u.flight.dash===0)u.shieldUntil=run.time+.12;
  if(landing&&run.time>=next&&u.y<=floor+1.5&&range<170&&run.visible(u,a)){
    const p=center(u),q=center(a),angle=bearing(u,a);
    for(let i=0;i<6;i++){
      const spread=(i-2.5)*.19;
      const d=unit(q.x-p.x+Math.cos(angle)*spread*45,q.y-p.y+7+i*.8,q.z-p.z+Math.sin(angle)*spread*45);
      const shot=run.shot('enemy',p,d,66,85,66,200,'enemy',a.id,i,0,missile);
      shot.ownerId=u.id;
    }
    run.emit('enemyFire',{id:u.id,pos:p,dir:unit(q.x-p.x,q.y-p.y,q.z-p.z),action:'seeker'});
    u.nextMissiles=run.time+7;
    u.flight.exposed=.95;
    u.landingUntil=run.time+.95;
  }else if(landing&&run.time>=next+.85)u.nextMissiles=run.time+2.4;
  if(!landing)updateVolley(run,u,dt);
}
function loseLock(run,seconds){
  run.lockBlockedUntil=run.time+seconds;
  Object.assign(run.fireControl,{phase:'lost',elapsed:0,progress:0,ring:null,hold:lockLostSeconds});
}
function pilot(run,u,dt){
  if(u.departing){sonnetPilot(run,u,dt);return true;}
  if(u.type==='antenna')return true;
  if(u.stagger||u.recoil){u.vx=u.vy=u.vz=0;return true;}
  if(u.type==='muse'){musePilot(run,u,dt);return true;}
  if(u.type==='sonnet'){sonnetPilot(run,u,dt);return true;}
  const home=u.home,a=run.actor;
  if(horizontal(home,a)>155||Math.abs(a.y-home.y)>43)return true;
  if(u.type==='soup'){
    flight(run,u,dt,home.y,0,.72);
    if(run.time>=(u.nextSoup??0)&&distance(center(a),center(u))<67&&run.visible(u,a)){
      soupCapsule(run,u);u.nextSoup=run.time+u.spec.cycle+u.seed*.65;
    }
    return true;
  }
  if(u.type==='dm'&&run.time>=(u.nextDash??4+u.seed)&&horizontal(u,a)<85){
    dash(run,u);u.nextDash=run.time+5.5+u.seed*.4;
  }
  flight(run,u,dt,home.y-1,0,.65);
  updateVolley(run,u,dt);
  return true;
}
function reinforce(run){
  for(const ant of antennaUnits){
    const u=get(run,ant.id);
    if(!u?.hp)continue;
    u.nextWave??=run.time+15;
    if(run.time<u.nextWave)continue;
    const serial=u.reinforcements=(u.reinforcements??0)+1;
    u.nextWave+=15;
    run.spawnFlight({id:rampStart.id,units:Array.from({length:3},(_,i)=>{
      const angle=i*Math.PI*2/3+serial*.82;
      return unitAt(ant.id+'/soup-'+serial+'/'+i,'soup',{x:u.x+Math.sin(angle)*11,z:u.z+Math.cos(angle)*11,height:u.y+16+i*3});
    })});
    run.emit('reinforcement',{id:ant.id,name:u.spec.name,pos:center(u)});
  }
}
const on=(a,p,span=2)=>horizontal(a,p)<=p.radius&&Math.abs(a.y-p.height)<=span;
function objective(run){
  if(run.stage.arenaRank)return null;
  if(!run.waves.has(ambush.id))return ambush;
  if(!run.waves.has(rampStart.id))return rampStart;
  if(!run.waves.has(entryC.id)){
    const next=catapults.slice(0,3).findIndex(lift=>!run.zones.has(lift.next.id));
    const lift=catapults[next];
    if(lift&&run.zones.has(lift.id))return lift.next;
    const route=routes[next<0?3:next];
    return route.find(p=>!run.zones.has(p.id))??route.at(-1);
  }
  if(down(run,'muse')&&!run.waves.has(entryD.id)){
    const lift=catapults[3];
    return run.zones.has(lift.id)?lift.next:lift;
  }
  return null;
}
function beforeMove(run,i){
  const a=run.actor,ahead=run.lift;
  if(ahead){
    if(a.y>=ahead.top-.04){a.launchLift=0;run.lift=null;}
    else {a.launchLift=46;i.qb=i.ab=false;}
    return;
  }
  const pad=catapults.find((p,k)=>(k!==3||down(run,'muse'))&&on(a,{...p,radius:13},3.35)&&a.vy<=.5);
  if(!pad)return;
  if(run.lastLift===pad.id&&run.time<(run.liftReset??0))return;
  run.lift=pad;run.lastLift=pad.id;run.liftReset=run.time+2.4;
  a.launchLift=46;i.qb=i.ab=false;cutAssault(run,'catapult');a.qb=0;
  run.zones.add(pad.id);run.emit('catapult',{id:pad.id,top:pad.top,pos:center(a)});
}
function afterMove(run,dt){
  if(!run.waves.has(entryD.id))return;
  const a=run.actor,r=Math.hypot(a.x,a.z);
  if(a.y>=219.7&&r>124)
    moveBody(a,-a.x/r*(r-124),-a.z/r*(r-124),1,run.stage);
  if(a.y>=219.7&&r>90.2&&a.vy<0&&!run.spireFall){
    run.spireFall=true;a.en=Math.max(0,a.en-480);run.emit('spireFall',{pos:center(a)});
  }
  if(run.spireFall&&a.vy<0&&a.y<207&&a.y>161&&r>96)
    moveBody(a,-a.x/r*85,-a.z/r*85,dt,run.stage);
  if(a.y<=160.1||a.y>=220&&r<90)run.spireFall=false;
}
function update(run){
  const a=run.actor;
  if(a.z<=ambush.z+.1&&a.z>=306&&Math.abs(a.x)<75)run.zones.add(ambush.id);
  if(a.y>=38&&a.z<137&&a.z>85&&Math.abs(a.x)<55&&run.waves.has(ambush.id))run.zones.add(rampStart.id);
  for(const p of landing)if(on(a,p,3))run.zones.add(p.id);
  for(const path of routes)for(const p of path.slice(0,-1))if(on(a,p,4))run.zones.add(p.id);
  if(a.grounded&&a.y>=159.8&&a.y<165&&horizontal(a,platformC)<96&&run.waves.has(rampStart.id))run.zones.add(entryC.id);
  if(a.y>=219.9&&horizontal(a,platformD)<89&&down(run,'muse'))run.zones.add(entryD.id);
  reinforce(run);
  tickSoup(run);
}
function tickSoup(run){
  const a=run.actor;
  for(let i=run.soupFields.length-1;i>=0;i--){
    const field=run.soupFields[i];
    if(run.time>=field.end){run.soupFields.splice(i,1);continue;}
    if(run.time<field.next)continue;
    field.next+=.5;
    if(horizontal(a,field.pos)<8&&a.y<field.pos.y+3.1&&a.y>=field.pos.y-.5&&run.visible({ ...field.pos,center:.25},a))
      run.hit(a,30,8,'enemy',center(a),1,'soup',field.pos);
  }
}
function disableCore(run){
  const remains=box=>box.id!=='relay-core';
  run.harbor.permanent=run.harbor.permanent.filter(remains);
  run.stage.blocks=run.stage.blocks.filter(remains);
  run.stage.overhangs=run.stage.overhangs.filter(remains);
}
function event(run,type,e){
  const u=type==='hit'||type==='destroy'?get(run,e.id):null;

  if(type==='hit'&&e.id==='muse'&&u.hp<=u.maxHp*.50&&!u.flashUsed){
    u.flashUsed=true;
    loseLock(run,2.6);run.flashUntil=run.time+.65;
    run.echoes=familiarPositions(u,run.time,0,10).map(p=>({...p,y:u.y+u.center}));
    if(run.stage.arena)run.echoes.length=2;
    run.emit('relayFlash',{id:u.id,pos:center(u)});emitLine(run,6);
  }
  if(type==='hit'&&e.id==='sonnet'&&!run.stage.arenaRank){
    if(u.hp<=u.maxHp*.65&&!u.warned65){u.warned65=true;emitLine(run,11);}
    if(u.hp===u.spec.retreatAP&&!u.departing){
      u.departing=run.time+1.65;u.shieldUntil=0;u.aim=null;u.stagger=0;u.recoil=0;
      run.nonlethal=e.overkill<=u.maxHp*.10;
      for(const p of run.projectiles)if(p.ownerId===u.id)p.life=0;
      loseLock(run,.65);emitLine(run,12);run.emit('sonnetRetreat',{id:u.id,pos:center(u),overkill:e.overkill,nonlethal:run.nonlethal});
      run.emit('enemyBoost',{id:u.id,pos:center(u),dx:Math.sin(u.yaw),dz:-Math.cos(u.yaw)});
    }
  }
  if(type==='destroy'&&u?.type==='antenna'&&antennasDown(run)===3)emitLine(run,4);
  if(type==='destroy'&&e.id==='muse'){
    run.museFamiliars=[];
    if(!run.stage.arenaRank){
      disableCore(run);emitLine(run,7);
      run.emit('blast',{pos:{x:0,y:180,z:0},size:14,radius:15,owner:'enemy'});
      emitLine(run,8);
    }
  }
  if(type==='radio'&&e.key==='s03-t09')emitLine(run,10);
}
const mission={
  chainOf:{'s03-t08':'raven-s03-t07','s03-t10':'raven-s03-t09','s03-t13':'raven-s03-t12'},
  earnings:relayReport,
  flags:run=>({antennas:antennasDown(run),nonlethal:run.nonlethal}),
  bonusDetail:r=>['안테나 · 비살상 제압',r.antennas,r.nonlethal],
  fieldRadio:false,pagedRadio:true,liveLaunch:true,closingRadio:['s03-t13','clear'],
  init(run,record){
    run.soupFields=[];
    if(!record)emitLine(run,1);
    else if(down(run,'muse'))disableCore(run);
  },
  event,pilot,update,beforeMove,afterMove,contact:objective,
  scanLabel:r=>!r.combatComplete&&!objective(r)?({text:(
    get(r,'sonnet')?.landingUntil>r.time?'미사일 착지 · 스태거 기회':r.waves.has(entryD.id)?'소네트 · 비살상 제압':'뮤즈 격파'
  ),color:'#bde6dc'}):null,
  marker:u=>u.type==='antenna'?{color:cyan,height:14}:null
};
export const stage3=placeEmplacements(installBossSupplies({...port,id:'raven-relay-tower',episode:3,title:'중계탑 강습: 수프와 방패',english:['RELAY','TOWER.'],area:'RELAY TOWER',
  addScenery:addRavenScenery,ravenLook:ravenLook(3),launchSky:'dawn',
  place:'아펙스 외곽 통신 중계탑',summary:['현수교를 지나 외벽 캐터펄트로 등반하라.','뮤즈 격파 후 소네트의 기동을 제압하라.'],
  briefing:radio['s03-t01'][1],optional:'안테나 3기 +24,000 CR · 비살상 제압 +25,000 CR',
  winLabel:'소네트 긴급 이탈',victory:'중계탑 강습 완료',reward:210000,
  flightArt:tidal.flightArt,openingArt:tidal.openingArt,start:{x:start.x,z:start.z},limits:{x:210,z:630,ceiling:280},
  setting:{...tidal.setting,style:'tidal',skyGain:.24,nightFog:night,metal:steel,signal:peach,lightPools:[],
    light:{key:0x9caebf,shade:0x61758d,sunDisc:0},altitudeSky:{from:193,to:220,zenith:amber,nadir:cyan,skyZenith:0x446b98,skyNadir:0xf29b61}},
  atmosphere:{...tidal.atmosphere,density:.47,cloudInk:cyan,cloudDensity:2,
    banks:[]},
  radar:false,venues:[fittings,coreMesh],ramps,disks,pigmentPanels,structures:[],blocks:[...fittings.blocks,...coreMesh.blocks],relief:[],features:[],fragile:{props:[]},overhangs:[],
  field:{...tidal.field,road:{points:[[0,start.z],[0,rampStart.z]],width:44},serviceRoads:[]},
  scheduled:false,plan:null,patrols:[],encounters:[],musicEvents:[],crewCues:{},reinforcements:[],zones:[],services:[],mission,waves,enemies:{...types,[squadronType]:squadronSpec(types.soup)},catapults,
  squadrons:[
    {id:'relay-bridge',size:10,interval:16,active:r=>r.waves.has(ambush.id)&&!r.waves.has(rampStart.id),ahead:()=>rampStart},
    {id:'relay-wall',size:10,interval:16,active:r=>r.waves.has(rampStart.id)&&!r.waves.has(entryC.id)},
  ],
  checkpoints:[
    {...entryC,id:'relay-checkpoint',beforeWave:entryC.id,yaw:bearing(entryC,muse)},
    {...entryD,id:'spire-checkpoint',beforeWave:entryD.id,yaw:bearing(entryD,sonnet)}
  ],
  intro:{
    muse:{type:'B2',seconds:1.8,card:{name:'뮤즈',frame:'인피니티 스파크'},music:'boss',seal:true},
    sonnet:{type:'B4',seconds:1.8,card:{name:'소네트',frame:'아티팩트 비바체 4.5'},music:'boss',seal:false,afterRadio:true,
      warning:r=>down(r,'muse')&&r.actor.y>=172&&horizontal(r.actor,platformD)<125},
  },
  engagement:{requiredTargets:['muse']},bounties:{soup:1000,dm:2400,wall:3800},
  checklist:[{id:'bridge',label:'광케이블 현수교',rule:{zone:ambush.id}},{id:'antennas',label:'불법 중계 안테나 · 선택',targets:antennaUnits.map(u=>u.id)},
    {id:'muse',label:'뮤즈 격파',targets:['muse']},{id:'sonnet',label:'소네트 비살상 제압',rule:{zone:'sonnet-retreated'}}],
  objectives:waves.map(w=>w.objective),win:{zone:'sonnet-retreated'},radio:{...radio,clear:radio['s03-t14']},
  signal:r=>'안테나 '+antennasDown(r)+' / 3'
},[
  {id:'relay-muse',point:polar('','',4.18,160,99),resume:{...entryC,yaw:bearing(entryC,muse)},after:'relay-checkpoint',bosses:['muse'],
    available:r=>r.waves.has(rampStart.id)&&!r.waves.has(entryC.id)},
  {id:'relay-sonnet',point:point('','',-90,160,15),resume:{...entryD,yaw:bearing(entryD,sonnet)},after:'spire-checkpoint',bosses:['sonnet'],
    available:r=>down(r,'muse')&&!r.waves.has(entryD.id)},
]),{[ambush.id]:[
    optionalEmplacement('relay-el','EL',-25,35,140,Math.PI,r=>r.actor.z>119&&r.actor.z<285&&!r.waves.has(rampStart.id)),
]});
export function relayArena(entry,repeat=false){
  const {id,rank,ap,acs,credits}=entry;
  const spec={...types[id],hp:ap,stability:acs,retreatAP:undefined};
  return buildDuel(entry,{id:'arena-c-'+rank,grade:'C',episode:3,source:stage3,
    opponent:{id,type:id,altitude:id==='muse'?13:33},spec,reward:repeat?0:credits,
    mission:id==='muse'?{pilot,event,update:tickSoup,init(run){run.soupFields=[];}}:{pilot}});
}

stage3.openingArt = './assets/art/raven-stage03.webp';

// COLLIDE-2: colliders from the drawn scene, one per object (tools/solids_extract.mjs -> native/solids/).
import solids03 from './solids/stage03.mjs';
import {attachSolids as attachSolids03} from './solids.mjs';
attachSolids03(stage3,solids03);
