import {optionalEmplacement,placeEmplacements} from './chapter-emplacements.mjs';
import {squadronSpec,squadronType} from '../engine/enemy-flight.mjs';
import {installBossSupplies} from './boss-supply.mjs';
import {arenaStage as buildDuel} from './arena-venue.mjs';
import {cutAssault,enemySpeed,movementScale,propulsionDistance} from '../engine/assault-drive.mjs';
import {stageList,enemies} from '../content/stages.mjs';
import {center,bearing,distance,horizontal,moveBody,terrainHeight,unit} from '../engine/space.mjs';
import {flyEnemy,updateVolley} from '../engine/enemy-flight.mjs';
import {dockReport} from './profile.mjs';
import {contracts} from './script.mjs';
import {radio} from './stage.mjs';
import {addRavenScenery,ravenLook} from './map-look.mjs';

import {containerMaze,cutGround,deckRamp,drydock} from './field-terrain.mjs';

const port=stageList[4];
const site=(id,name,x,z,radius,order,height=0)=>({id,name,x,z,radius,order,height,via:[]});
const approach=site('cranes','A · 외곽 크레인 진입로',0,1830,38,'고가 포탑 3기와 경비 봇 6기 격파');
const maze=site('maze','B · 컨테이너 미로',0,1395,46,'매복 소탕 · 시안 서버 4기 파괴 시 추가 보수');
const junction=site('junction','C · 부두 공방 갈림길',0,805,48,'우측 공방 구조 또는 드라이독으로 직행');
const shop=site('workshop','부두 코딩 공방',96,750,34,'공방을 포위한 적기 5기를 제거하라',15);
const dock=site('sisters','D · 제3 드라이독',0,108,37,'파생 라마 3자매 격파');
const unitAt=(id,type,x,z,altitude=0)=>({id,type,x,z,altitude});
const group=(key,type,points)=>points.map(([x,z,y],i)=>unitAt(key+'-'+(i+1),type,x,z,y));
const cranes=[[-38,1805],[46,1720],[-40,1580],[48,1540]];
const gate=[...group('turret','turret',cranes.slice(0,3).map(([x,z])=>[x,z-7,30.6])),
  ...group('guard','spam',[[-9,1820],[8,1810],[16,1800],[-16,1660],[12,1640],[-3,1630]])];
const servers=group('server','server',[[-34,1370],[37,1280],[-38,1100],[37,950]]);
const ambush=[...group('scrap','scraper',[[-18,1370],[16,1340],[2,1300],[-20,1200],[4,1160],[7,1110]]),
  ...group('llama','llama',[[-18,1250,16],[17,1080,18]])];
const siege=[...group('siege-guard','spam',[[70,767,15],[118,740,15],[100,718,15]]),...group('siege-scrap','scraper',[[85,728],[116,765]]).map(u=>({...u,altitude:15}))];
const towers=[[-85,-6],[86,-28]];
const sisters=[unitAt('alpaca','alpaca',-17,60,19),unitAt('vicuna','vicuna',40,-68,30),unitAt('koala','koala',10,-13,27)];
const ids=units=>units.map(u=>u.id);
const defeated=units=>({all:units.map(u=>({defeated:u.id}))});
const wave=(point,when,units,targets=units,line)=>({id:point.id,site:point,approach:point,when,units,targets:ids(targets),objective:point.order,radio:line});
const waves=[wave(approach,{start:true},gate,gate,'s02-t02'),wave(maze,defeated(gate),[...ambush,...servers],ambush),
  wave(junction,defeated(ambush),[]),wave(dock,{after:junction.id},sisters)];
// Reposition the authored Gulf gantry and half-submerged freighter, including their colliders.
function landmark(template,x,z,scaleY=1,base=0){
  const [ax,az]=template.anchor,dx=x-ax,dz=z-az;
  const shift=([px,py,pz])=>[px+dx,base+py*scaleY,pz+dz];
  return {...template,anchor:[x,z],parts:template.parts.map(([kind,...p])=>{
    if(kind==='beam')return [kind,shift(p[0]),shift(p[1]),...p.slice(2)];
    return [kind,...shift(p),p[3],p[4]*scaleY,...p.slice(5)];
  }),blocks:template.blocks.map(b=>({...b,id:b.id+'/'+x+'/'+z,x:b.x+dx,z:b.z+dz,h:base+b.h*scaleY,bottom:base+(b.bottom??0)*scaleY}))};
}
const venues=[...cranes.map(([x,z])=>landmark(port.venues[0],x,z,.75)),...towers.map(([x,z])=>landmark(port.venues[0],x,z,.93,-8)),{...landmark(port.venues[1],-164,-25,1.8,-8),parts:[]}];
const fittings={anchor:[0,20],parts:[],blocks:[]};
function box(id,x,y,z,w,h,d,color,glow=0,collide=true){
  fittings.parts.push(['box',x,y,z,w,h,d,color,0,0,0,glow]);
  if(collide)fittings.blocks.push({id,kind:'landmark',x,z,w,d,h:y+h/2,bottom:y-h/2,pigment:color});
}
function container(id,x,z,level){
  const y=-8+level*5+2.5,ink=[0x6e4c51,0x365864,0x685c55][level];
  box(id,x,y,z,14,5,25,ink);
  box(id+'/stripe',x,y+1.5,z+12.55,10,.18,.12,level===1?0xa9c543:0x22d3ee,.7,false);
}
for(const [i,[x,z]] of [[-54,15],[-42,-68],[54,36],[42,-62],[-105,66],[111,70]].entries())container('cover-'+i,x,z,0);
const lightPools=[...cranes,...towers].map(([x,z])=>[x,z-5,15,15,0xf59e0b,z<100?-8:0]);
const floodlights=[...cranes,...towers].map(([x,z])=>({x,z:z-5,top:z<100?26.25:29.25,bottom:z<100?-7.8:.24}));
// The outer caisson carries service galleries and lit recesses behind the drydock.
for(let i=-5;i<=5;i++){
  const x=i*28,z=-126,ink=i%3===0?0xf59e0b:0x22d3ee;
  box('caisson',x,12,z,27,40,12,0x283b48,0,false);
  box('caisson-gallery',x,26,z+6,26,10,2.4,0x152a35,0,false);
  box('caisson-window',x,27.5,z+7.3,20,7.7,.35,ink,1,false);
  for(const side of [-1,1])box('caisson-jamb',x+side*11.2,17,z+7.3,1.6,29,3.5,0x50616b,0,false);
  // Leave the lit ends inside the two jamb faces.
  box('caisson-lip',x,16,z+7.32,23.6,.58,.55,ink,.92,false);
}
for(const side of [-1,1]){
  for(let z=222;z<=1530;z+=74){
    const x=side*(z>900?25:20),ink=side<0?0xf59e0b:0x22d3ee;
    box('quay-service-pedestal',x,1.3,z,2.2,2.6,6,0x354752,0,false);
    box('quay-service-lens',x,2.6,z,2.4,.55,5.8,ink,1,false);
    box('quay-service-panel',x,1.55,z+3.03,1.86,1.21,.12,ink,.94,false);
  }
}
for(const [x,z] of [...cranes,...towers])box('lamp',x,z<100?27:30,z-5,3,1.3,3,0xf59e0b,1,false);
for(const [x,z] of [[-19,1907],[21,1804],[-24,1687],[20,1575],
  [-17,1292],[17,1212],[-18,1055],[21,920],[37,835],[58,806],
  [48,558],[33,522],[18,476],[-12,434]]){
  const y=z>895&&z<1450?7.3:10.8;
  box('route-light-pole',x,y/2,z,.35,y,.42,0x3a4449,0,false);
  box('route-light-housing',x,y,z,2.4,.65,1.35,0x544738,0,false);
  box('route-light-glass',x,y-.33,z,1.90,.15,.98,0xffa326,1,false);
  if(z!==522&&z!==434)floodlights.push({x,z,top:y-.4,bottom:.26,
    radius:z===558?5:z>895&&z<1450?6:9,offset:z===476?4:-3});
  lightPools.push([x,z-3,11,15,0xffa01b,.10]);
}
for(const [x,z] of [[-13,1940],[14,1865],[-16,1770]]){
  const head=x-Math.sign(x)*3;
  box('sodium-post',x,5.4,z,.46,10.8,.46,0x485761,0,false);
  box('sodium-arm',(x+head)/2,10.6,z,3.4,.32,.34,0x485761,0,false);
  box('sodium-lantern',head,10.45,z,1.35,.43,1.8,0x604c32,0,false);
  box('sodium-glass',head,10.18,z,1.16,.16,1.58,0xffae40,1,false);
  lightPools.push([head,z,12,14,0xffa638]);
}
// Low-detail dock silhouettes sit beyond the route. They share the opaque sector batches
// and leave the piloting corridor and the existing pool/reflection layout free.
for(const [z,x,shipX,shipZ] of [[1345,-64,101,1288],[385,-61,74,346]]){
  const site={anchor:[x,z],parts:[],blocks:[],lightPools:false};
  const part=(shape,px,py,pz,w,h,d,color,yaw=0,emission=0)=>
    site.parts.push([shape,px,py,pz,w,h,d,color,0,yaw,0,emission]);
  const beam=(a,b,w,color)=>site.parts.push(['beam',a,b,w,color,w]);
  const frame=0x404953,trim=0x7a624d,iron=0x262f3b,steel=0x3d4a55;
  const top=z>1000?34:44;
  for(const side of [-1,1]){
    const base=[x+side*10,0,z+side*6],tip=[x+side*6,top,z+side*6];
    beam(base,tip,2.9,frame);
    beam([base[0]-3,0,base[2]-13],tip,1.75,frame);
    beam([base[0]-3,4,base[2]-13],[base[0],7,base[2]],1.15,iron);
  }
  const end=x+(z>1000?30:34);
  beam([x-23,top,z],[end,top+3,z],2.55,trim);
  beam([x-14,top+1,z],[x-5,top+14,z],2.3,frame);
  beam([x-5,top+14,z],[end,top+3,z],.93,steel);
  beam([end-1,top+3,z],[end-1,11,z],.24,trim);
  part('box',end-1,10.9,z,2.1,.68,1.1,iron);
  part('plate',x-11,top+2,z+.7,7,4.4,6,steel);
  part('box',x-3,top-.32,z,1.9,.72,1.7,0xffa627,0,1);
  floodlights.push({x:x-3,z,top:top-.75,bottom:.23,radius:9,offset:-3});

  for(const [i,[dx,dz,n]] of [[-32,-12,4],[-17,-36,3],[10,-42,3],[20,-17,4]].entries()){
    for(let level=0;level<n;level++){
      const tint=[0x665047,0x3f5362,0x50564f,0x715440][(level+i)%4];
      part('box',x+dx+level%2*.35,1.46+level*2.95,z+dz,8.2,2.82,15,tint,i%2?.12:-.07);
      part('box',x+dx,1.15+level*2.95,z+dz+7.48,7.8,.19,.18,steel,i%2?.12:-.07);
    }
  }
  part('plate',shipX,3,shipZ,27,9.3,94,iron,.14);
  part('plate',shipX,8.2,shipZ-7,25.2,2.3,73,0x57463f,.14);
  part('plate',shipX+4.9,13,shipZ+27,14.5,10,16.5,steel,.14);
  part('box',shipX+6.5,18.5,shipZ+26,13,1.7,16,iron,.14);
  part('box',shipX+6,15.4,shipZ+35,10.4,.58,.20,0xd5a96d,.14,.54);
  beam([shipX+5,19,shipZ+25],[shipX+5,28,shipZ+25],.53,steel);
  for(const dz of [-23,-12,0])part('box',shipX,10.8,shipZ+dz,15,3,8,0x434954,.14);
  const quayX=shipX-16,quayZ=shipZ+51;
  part('box',quayX,3.8,quayZ,47,7.6,6.8,0x303945);
  part('box',quayX,7.6,quayZ,49,.6,7.6,steel);
  for(let j=0;j<10;j++){
    const px=quayX+(j-4.5)*4.5;
    part('box',px,4.6,quayZ+3.45,2.1,.64,.14,j%4===1?0x8092a2:0xe6ad69,0,j%4===1?.3:.79);
  }
  venues.push(site);
}
for(const [x,y,z,w,h,d,yaw] of [[31,1.6,527,6.9,3.2,3.4,.24],[36,2.0,519,4.8,4,3.4,-.06],[-9,1.4,438,7.9,2.8,5.4,-.20]]){
  fittings.parts.push(['plate',x,y,z,w,h,d,0x414d53,0,yaw]);
  fittings.parts.push(['box',x,y+h*.24,z+d*.49,w*.62,.16,.16,0xbb955d,0,yaw,0,.36]);
}
for(const {x,z} of servers){
  lightPools.push([x,z+2,11,14,0x22d3ee]);
  for(const side of [-1,1]){
    const rack=x+side*2.15;
    box('server-rack',rack,1.82,z,1.42,3.3,2.25,0x223945,0,false);
    for(let row=0;row<4;row++)
      box('server-led',rack,.84+.58*row,z+1.15,1.06,.15,.11,0x43e9ff,1,false);
    box('server-edge',rack+side*.73,1.82,z,.09,2.85,1.64,0x1ec4ec,.8,false);
  }
}
box('shop-platform',shop.x,7.5,shop.z,68,15,62,0x435d60);
for(const side of [-1,1]){
  const x=shop.x+side*13,z=shop.z-27,ink=side<0?0xf59e0b:0x22d3ee;
  box('workshop-service-bench',x,16.8,z,8.5,3.6,2.8,0x263943,0,false);
  box('workshop-service-fascia',x,17.1,z+1.48,7.8,2.4,.24,ink,.92,false);
  box('workshop-service-lip',x,18.66,z,8.9,.32,3.2,0x61727a,0,false);
}
const decks=[[0,1740,150,520],[0,1150,134,700],[0,485,76,630]].map(([x,z,w,d],i)=>({id:'dock-deck-'+i,kind:'landing',x,z,w,d,h:.18}));
venues.push(fittings);
const volley=(damage,reach,speed,impact,count=1,interval=.13)=>({damage,reach,speed,impact,count,interval,windup:.74});
const hull=(name,model,hp,stability,speed,damage,extra={})=>({...enemies.spam,name,model,hp,stability,speed,damage,...extra});
const koala=hull('파생 라마 · 코알라','rival-hyperclova',6200,1150,10,140,{radius:3.1,center:2.4,range:63,cycle:3.8,volley:volley(140,240,42,65)});
const fleet={...enemies,spam:{...enemies.spam,hp:750,stability:280,damage:65},koala,
  // TURRET-VISUAL: drawn with the TA twin-barrel turret (render only; `model` and the volley are unchanged).
  turret:hull('해적 크레인 포탑','observatory-relay',1100,400,0,65,{cycle:2.8,volley:volley(65,450,110,32,3),turretModel:'TA',emplacementKind:'EG'}),
  scraper:hull('스크래퍼 봇',port.enemies['스크래퍼 봇'].model,1250,420,21,110,{range:7}),
  llama:hull('파생 라마 양산형',port.enemies['파생 라마'].model,3600,980,15,190,{cycle:3.4,range:38}),
  server:hull('불법 가중치 서버','observatory-relay',900,340,0,0,{radius:3.4,hullScale:2.2}),
  fork:{...koala,hp:450,stability:150,damage:28,volley:volley(28,165,66,14),cycle:4.5},
  alpaca:hull('알파카','rival-grok',7400,1300,24,260,{radius:3.1,range:14,cycle:3}),
  vicuna:hull('비쿠나','rival-vicuna',6800,1250,23,180,{radius:3.1,cycle:5.8})};
for(const id of ['alpaca','koala','vicuna']){
  fleet[id]={...fleet[id],boss:{patterns:{},phases:[{at:1,rotation:[]}]}};
}
const sniper={name:'비쿠나 · 2연장 정밀 라이플',...volley(180,520,118,90,2,.23),ray:true,bolt:true,windup:1.2,color:0xff443c};
const pellets=(damage)=>({...volley(damage/5,115,96,35),pellets:5});
const shotgun={alpaca:pellets(260),llama:pellets(190)};
const find=(r,id)=>r.units.find(u=>u.id===id);
const dead=(r,id)=>r.priorDefeats.has(id)||find(r,id)?.hp===0;
const call=(r,key)=>{if(!r.stage.arenaRank)r.radio('s02-t'+String(key).padStart(2,'0'));};
function updateRage(r){
  const rage=1+.15*sisters.filter(s=>dead(r,s.id)).length;
  for(const {id} of sisters){
    const u=find(r,id);
    if(u?.hp>0)u.spec={...u.spec,speed:r.stage.enemies[id].speed*rage};
  }
}
function deploy(r,body){
  const arena=r.stage.arenaRank===18,cap=arena?4:6;
  const count=Math.min(arena?4:3,cap-r.units.filter(u=>u.type==='fork'&&(arena||u.hp>0)).length);
  if(arena&&count===0)return;
  const units=[];
  for(let i=0;i<count;i++){
    const angle=i*2*Math.PI/count+r.random()*.5;
    let id;do{id='fork-'+(++r.forkSerial);}while(r.priorDefeats.has(id));
    units.push(unitAt(id,'fork',body.x+15*Math.sin(angle),body.z+15*Math.cos(angle),body.y));
  }
  r.spawnFlight({id:'forks',units});
  if(!r.firstFork&&count){r.firstFork=true;call(r,9);}
  body.flight.dash=.7;body.flight.dashX=Math.cos(body.yaw);body.flight.dashZ=Math.sin(body.yaw);
  r.emit('enemyBoost',{id:body.id,pos:center(body),dx:body.flight.dashX,dz:body.flight.dashZ});
  if(arena)r.emit('smoke',{pos:center(body)});
  r.nextFork=r.time+20;
}
function patternCall(r,u,n){
  if(r.comms.busy||r.time<(u.nextCall??0))return;
  call(r,n);u.nextCall=r.time+32;
}
function jumpSniper(r,u,dt){
  if(r.stage.arena&&r.fireControl?.engaged&&r.target===u&&r.time>=(u.nextPerchBreak??0)){
    u.nextPerchBreak=r.time+5.8;
    u.perch=1-(u.perch??1);
    u.y=Math.min(56,u.y+7);
    r.lockBlockedUntil=r.time+.46;
    r.emit('enemyBoost',{id:u.id,pos:center(u),dx:u.perch?1:-1,dz:0});
  }
  const target=towers[u.perch??1],dx=target[0]-u.x,dz=target[1]-7-u.z,len=Math.hypot(dx,dz);
  if(len>1){
    u.y=Math.min(56,u.y+dt*enemySpeed(u,32));
    if(u.y>=43)moveBody(u,dx/len*enemySpeed(u,u.spec.speed*1.9),dz/len*enemySpeed(u,u.spec.speed*1.9),dt,r.stage);
  }else u.y=Math.max(40.7,u.y-enemySpeed(u,26)*dt);
  u.yaw=bearing(u,r.actor);
  const aiming=!!u.aim;
  updateVolley(r,u,dt,sniper);
  if(!aiming&&u.aim)patternCall(r,u,11);
  if(aiming&&!u.aim){
    u.perch=1-(u.perch??1);u.cool=r.stage.arenaRank?3.4:5.8;
  }
}
function assault(r,u,dt){
  const arena=!!r.stage.arenaRank,range=distance(center(u),center(r.actor));
  if(r.time>=(u.kickReady??0)&&range<(arena?74:54)){
    u.kickReady=r.time+(arena?3.3:7);u.kickTime=.8;u.kicked=false;u.kickYaw=bearing(u,r.actor);patternCall(r,u,10);
  }
  if(u.kickTime>0){
    const yaw=u.kickYaw;u.kickTime-=dt;
    const second=u.kickTime<=.35;
    if(!u.kickStarted||second&&!u.secondDash){
      r.emit('enemyBoost',{id:u.id,pos:center(u),dx:Math.sin(yaw),dz:-Math.cos(yaw)});
      u.kickStarted=true;u.secondDash=second;
      if(arena&&r.fireControl?.engaged&&r.target===u)r.lockBlockedUntil=r.time+.42;
    }
    if(second||u.kickTime>.49)moveBody(u,Math.sin(yaw)*u.spec.speed*3*movementScale,-Math.cos(yaw)*u.spec.speed*3*movementScale,dt,r.stage);
    if(!u.kicked&&range<11){r.hit(r.actor,420,780,'enemy',center(r.actor),1,'smash',center(u));u.kicked=true;}
    if(u.kickTime<=0){u.kickStarted=false;u.secondDash=false;}
    return;
  }
  flyEnemy(r,u,dt);updateVolley(r,u,dt,shotgun.alpaca);
}
const mission={
  chainOf:{'s02-t07':'raven-s02-t06','s02-t08':'raven-s02-t07'},
  earnings:dockReport,bonusDetail:r=>['가중치 서버 · 공방 방어',r.servers,r.workshop],fieldRadio:false,pagedRadio:true,scanner:true,scanPulse:true,
  idleRadio:['s02-t10','s02-t11'],
  radioSources:{'s02-t06':'alpaca','s02-t07':'vicuna','s02-t08':'koala','s02-t10':'alpaca','s02-t11':'vicuna',
    's02-t12':'koala','s02-t13':'alpaca','s02-t14':'vicuna'},
  defeatCalls:['s02-t12','s02-t13','s02-t14'],
  // FLOW-FIX: a sister-down checkpoint keeps the fight as it stood: met (no second descent call), the
  // fork clock and serial, the koala scan state; rage is recomputed from the sisters already down.
  checkpointState:r=>({met:Boolean(r.met),nextFork:r.nextFork??0,firstFork:Boolean(r.firstFork),forkSerial:r.forkSerial??0,
    forksScanned:Boolean(r.forksScanned),heatUntil:r.heatUntil??0,scanReady:r.scanReady??0}),
  resumeState(r,state){Object.assign(r,state);updateRage(r);},
  init(r,record){
    r.forkSerial=0;
    if(!record){call(r,1);return;}
    if(r.zones.has(shop.id)&&!r.units.some(u=>u.waveId==='siege'))r.spawnFlight({id:'siege',units:siege});
    if(siege.every(u=>dead(r,u.id)))r.completedTasks.add('rescue');
  },
  flags:r=>({servers:servers.every(s=>dead(r,s.id)),workshop:r.completedTasks.has('rescue')}),
  event(r,type,e){
    if(type==='zone'&&e.id==='workshop'){call(r,4);r.spawnFlight({id:'siege',units:siege});}
    if(type!=='destroy')return;
    if(e.id.startsWith('server-')&&servers.filter(s=>dead(r,s.id)).length===1)call(r,3);
    if(siege.some(s=>s.id===e.id)&&siege.every(s=>dead(r,s.id))){r.completedTasks.add('rescue');call(r,5);}
    const n={koala:12,alpaca:13,vicuna:14}[e.id];
    if(n){
      find(r,e.id).identified=false;call(r,n);
      updateRage(r);
    }
  },
  input(r,i){
    if(!i.scan||r.time<(r.scanReady??0))return;
    r.scanReady=r.time+r.frame.stats.scanCycle;
    if(r.forkSerial>0)r.forksScanned=true;
    const k=find(r,'koala');
    if(k?.hp>0&&distance(center(k),center(r.actor))<=r.frame.stats.scanRange){k.identified=true;r.heatUntil=r.time+4;}
  },
  marker:u=>u.type==='koala'&&u.identified?0xff413e:u.type==='server'?{color:0x22d3ee,height:18}:null,
  scanLabel:r=>find(r,'koala')?.identified?{text:'코알라 · 본체 열원',color:'#ff766a'}:null,
  interaction:r=>r.forkSerial>0&&!r.forksScanned&&find(r,'koala')?.hp>0&&r.time>=(r.scanReady??0)?'scan':null,
  pilot(r,u,dt){
    if(u.stagger>0||u.recoil>0)return true;
    if(u.type==='server')return true;
    if(u.type==='turret'){u.yaw=bearing(u,r.actor);updateVolley(r,u,dt);return true;}
    if(u.type==='scraper'){
      flyEnemy(r,u,dt);u.cool-=dt;
      if(u.cool<=0&&distance(center(u),center(r.actor))<10&&r.visible(u,r.actor)){
        r.hit(r.actor,110,65,'enemy',center(r.actor),1,'blade',center(u));r.actor.en=Math.max(0,r.actor.en-180);u.cool=2.7;
      }return true;
    }
    if(u.type==='llama'){
      flyEnemy(r,u,dt);u.y=Math.max(terrainHeight(u,r.stage),4+17*Math.max(0,Math.sin(r.time*1.16+u.seed)));
      updateVolley(r,u,dt,shotgun.llama);return true;
    }
    if(u.type==='vicuna'){jumpSniper(r,u,dt);return true;}
    if(u.type==='koala'){flyEnemy(r,u,dt);updateVolley(r,u,dt);return true;}
    if(u.type==='alpaca'){assault(r,u,dt);if(u.y>1)u.y=Math.max(terrainHeight(u,r.stage),u.y-15*dt);return true;}
    return false;
  },
  update(r,dt){
    const a=r.actor;
    if(!r.stage.arenaRank&&a.z>=1480&&a.z<=2005&&Math.abs(a.x)>75&&a.y<1&&!r.seaReturn){
      r.seaReturn=true;a.en=Math.max(0,a.en-r.frame.qb.cost);
      r.emit('assist',{gain:0,pos:center(a)});
    }
    if(r.seaReturn){
      cutAssault(r,'seaReturn');
      const axis=unit(-Math.sign(a.x),a.y<6?.35:0,0);
      const travel=propulsionDistance(r.frame.speed,a,a.tickOrigin,axis,dt);
      a.y=Math.min(6,a.y+axis.y*travel);
      moveBody(a,axis.x*travel,0,1,r.stage);
      if(Math.abs(a.x)<70)r.seaReturn=false;
    }
    if(!r.waves.has('sisters'))return;
    const k=find(r,'koala');
    if(!r.met){r.met=true;updateRage(r);for(const n of [6,7,8])call(r,n);r.nextFork=r.time+(r.stage.arenaRank?0:20);}
    if(k?.hp>0){if(r.time>=r.nextFork)deploy(r,k);if(r.time>=r.heatUntil)k.identified=false;}
  }
};
const dockRadio=Object.fromEntries(Object.entries(radio).filter(([id])=>id.startsWith('s02-')));

function addDockScenery(root,stage){
  addRavenScenery(root,stage);
  const prepare=root.userData.prepareEquipment;
  root.userData.prepareEquipment=(...args)=>{
    const air=root.parent?.getObjectByName('harbor-air-volumes')?.material;
    if(air&&!air.uniforms.drydockSmokeGain){
      // Keep the weather bank and reduce the wreck and blast plumes over the launch basin.
      air.uniforms.drydockSmokeGain={value:.19};
      air.fragmentShader='uniform float drydockSmokeGain;\n'+air.fragmentShader.replace(
        'if(opacity<.006)discard;',`if(kind>=1.5)opacity*=mix(drydockSmokeGain,1.,smoothstep(163.,225.,centre.z));
  if(opacity<.006)discard;`);
      air.needsUpdate=true;
    }
    return prepare(...args);
  };
}
const cargo=containerMaze([...ambush,...servers]);
for(const [start,end,lateral] of [[1970,1500,34],[575,470,25]]){
  for(let z=start,i=0;z>=end;z-=37,i++)for(const side of [-1,1]){
    const x=side*(lateral+(i%3)*3),rowZ=z+(side>0?13:0);
    const ground=.18,height=2.9;
    for(let column=0;column<2;column++)for(let level=0;level<(column===i%2?2:1);level++){
      const bottom=ground+level*height;
      cargo.push({id:'yard-iso/'+z+'/'+side+'/'+column+'/'+level,kind:'container',
        x:x+column*side*2.8,z:rowZ+column*3,w:2.6,d:12.2,bottom,h:bottom+height,
        pigment:[0x574337,0x344754,0x605351][(i+level+column)%3]});
    }
  }
}
const ramps=[
  deckRamp(-24,1854,1833,8,.18,.98,0x40464b),deckRamp(-24,1833,1812,8,.98,.18,0x40464b),
  deckRamp(29,1955,1915,17,.18,2.5,0x41494e),deckRamp(29,1915,1884,17,2.5,.18,0x41494e),
  deckRamp(-48,1470,1427,11,.18,1.75,0x41494e),deckRamp(-48,1427,1394,11,1.75,.18,0x41494e),
  deckRamp(77,798,776,15,15,17.2,0x495155),deckRamp(77,776,756,15,17.2,15,0x495155),
  deckRamp(42,106,80,18,-8,-5.9,0x41494e),deckRamp(42,80,54,18,-5.9,-8,0x41494e),
];
export const stage2=placeEmplacements(installBossSupplies({...port,...cutGround(drydock),cargo,ramps,id:'raven-pirate-dock',episode:2,title:contracts[1].title,english:['PIRATE','DOCK.'],area:'PIRATE DOCK',
  floodlights,
  addScenery:addDockScenery,ravenLook:ravenLook(2),launchSky:'night',
  place:'제3부두 · 외곽 방파제',summary:['크레인 진입로를 지나 컨테이너 미로를 돌파하라.','제3 드라이독에서 해적단 3자매를 격파하라.'],
  briefing:radio['s02-t01'][1],winLabel:dock.order,optional:'서버 4기 +20,000 CR · 공방 방어 +15,000 CR',victory:'해적 부두 소탕 완료',reward:contracts[1].baseCR,
  flightArt:stageList.find(s=>s.setting?.style==='tidal').flightArt,start:{x:0,z:2000},limits:{...port.limits,ceiling:110},setting:{...port.setting,style:'tidal',skyGain:.23,metal:0x455a64,signal:0x22d3ee,nightFog:0x101820,lightPools,light:{key:0x87999f,shade:0x6a849b,sunDisc:0}},
  atmosphere:{...port.atmosphere,density:.50,banks:[...[approach,maze,shop].map(p=>[p.x,4,p.z,120,5,85]),
    [0,-6,54,108,2.1,73]]},
  venues,structures:[],blocks:[...decks,...cargo,...venues.flatMap(v=>v.blocks)],relief:[],features:[],fragile:{props:[]},overhangs:[],waves,mission,enemies:{...fleet,[squadronType]:squadronSpec(fleet.spam)},
  squadrons:[
    {id:'dock-cranes',size:12,interval:18,active:r=>r.waves.has(approach.id)&&!r.waves.has(maze.id)&&r.actor.z>1450,ahead:()=>maze},
    {id:'dock-maze',size:10,interval:16,active:r=>r.waves.has(maze.id)&&!r.waves.has(dock.id)&&r.actor.z>340,ahead:r=>r.actor.z>850?junction:dock},
  ],
  field:{...port.field,road:{points:[[0,2000],[0,1430],[0,805],[0,108],[0,-100]],width:32},serviceRoads:[{name:shop.name,points:[[0,805],[96,750],[0,640]],width:18}]},
  scheduled:false,plan:null,patrols:[],encounters:[],musicEvents:[],crewCues:{},
  zones:[{...shop,after:'maze',beacon:true,signalRange:310,maxAltitude:110,radio:null}],
  checkpoints:[{...dock,id:'dock-entry',beforeWave:'sisters'}],
  intro:Object.fromEntries(sisters.map(({id})=>[id,{type:'B2',seconds:1.8,card:{name:fleet[id].name},music:'boss',seal:true}])),
  services:[{...shop,afterTask:'rescue',vertical:10,seconds:.8,hands:.5,shoulders:.5,kits:1}],
  engagement:{requiredTargets:ids([...gate,...ambush,...sisters])},bounties:{spam:1000,turret:1800,scraper:2200,llama:5500,fork:500},
  checklist:[{id:'cranes',label:'크레인 경비대',targets:ids(gate)},{id:'maze',label:'컨테이너 매복',targets:ids(ambush)},
    {id:'servers',label:'가중치 서버 · 선택',targets:ids(servers)},{id:'rescue',label:'공방 방어 · 선택',task:'rescue'},{id:'sisters',label:'드라이독 3자매',targets:ids(sisters)}],
  objectives:waves.map(w=>w.objective),win:defeated(sisters),radio:{...dockRadio,clear:radio['s02-t15']},
  signal:r=>r.completedTasks.has('rescue')?'공방 보급 패드 개방':'부두 공방 · 선택 구조'},[
  {id:'dock-sisters',point:{x:0,z:179,height:.18},after:'dock-entry',bosses:ids(sisters),chain:true,
    available:r=>r.waves.has(junction.id)&&!r.waves.has(dock.id)},
]),{[junction.id]:[
  optionalEmplacement('dock-em','EM',26,3.2,610,Math.PI,r=>Math.abs(r.actor.x)<40&&r.actor.z>485&&r.actor.z<748&&!r.waves.has(dock.id)),
]});
export function arenaStage(entry,repeat=false){
  const {rank,id,ap,acs,credits}=entry;
  const spec={...fleet[id],hp:ap,stability:acs};
  if(id==='vicuna')spec.weapons=[sniper];
  return buildDuel(entry,{id:'arena-d-'+rank,grade:'D',episode:2,source:stage2,
    opponent:unitAt(id,id,0,0,id==='vicuna'?30:0),spec,
    extras:id==='koala'?{fork:fleet.fork}:{},reward:repeat?0:credits,
    mission:id==='koala'?{pilot:mission.pilot,scanner:true,scanPulse:true,input:mission.input,marker:mission.marker,
      scanLabel:mission.scanLabel,interaction:mission.interaction,
      init(r){r.forkSerial=0;r.nextFork=0;},
      update(r){
        const body=find(r,'koala');
        if(r.time>=r.nextFork&&body?.hp>0)deploy(r,body);
        if(r.time>=r.heatUntil)body.identified=false;
      }
    }:{pilot:mission.pilot}});
}


stage2.openingArt = './assets/art/raven-stage02.webp';

// COLLIDE-2: colliders from the drawn scene, one per object (tools/solids_extract.mjs -> native/solids/).
import solids02 from './solids/stage02.mjs';
import {attachSolids as attachSolids02} from './solids.mjs';
attachSolids02(stage2,solids02);
