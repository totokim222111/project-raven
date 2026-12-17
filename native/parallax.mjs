import * as T from 'three';
import {orient,turn,translateRail} from './vessel-support.mjs';
import {barrier,flight,hull,station,wave,delay,control,plate,release,clamp} from './routing.mjs';
import {carrier,carrierSave,reserveTender} from './carrier.mjs';
import {wallEntry} from '../engine/space.mjs';
import {enemies} from '../content/stages.mjs';
import {rivalSpec,trackPilot} from './rival-flight.mjs';

// The shutters are independent. After inspection the programme alternates the
// two inspectors. The pilot can break the rhythm by taking either one out.
const survey={x:6,z:-42,width:58,depth:48,orbit:.84,height:17,amplitude:6,rate:.65,intro:1.7};
const skid={x:-6,z:-42,width:61,depth:44,orbit:1.13,height:.12,amplitude:2.96,rate:.83,intro:1.36};
const finalClimb={...survey,height:10,rate:1.13,orbit:1.12};
const finalSlide={...skid,orbit:1.23,height:2.11,rate:1.15};
export const slipPivot=[-62.81,3.881,-8.41,.927];
export const lensKeys=['west','east'];
export const inspectorIds=['sd','midjourney'];

export function duty(s,t){
  if(!s||s.log.departed)return -1;
  if(s.remains!=null)return s.remains;
  return s.dual==null?-1:(Math.max(0,Math.floor((t-s.dual)/5.48))+(s.firstLens??0))%2;
}
const UP=new T.Vector3(0,1,0),focus=new T.Vector3(),basis=new T.Matrix4();
const blade=new T.Vector3(),hinge=new T.Quaternion(),Y=new T.Vector3(0,1,0);
export const shutterRadius=6.694,shutterZ=1.677;
export function jointAngle(sign,stop){return -sign*Math.PI*.5*(1-stop);}
function eased(t){const x=Math.min(1,Math.max(0,t));return x*x*(3-2*x);}
export function classifier(s,r,t,k,pose){
  const side=k?1:-1;
  pose??={aim:new T.Vector3(),position:new T.Vector3(side*48,21.3,30),q:new T.Quaternion()};
  const when=s?.used?.[lensKeys[k]],close=when==null?0:eased((t-when)/1.034);
  const crossed=s?.step?.site?.id==='overlap'||s?.paired!=null;
  const reopen=crossed?eased((t-(s.revealAt??s.since))/1.67):0;
  const active=duty(s,t)===k;
  const target=s?.dual!=null&&active?r.units?.find(u=>u.id===inspectorIds[k]):null;
  if(target)focus.set(target.x,target.y+4,target.z);
  else if(crossed)focus.set(0,3,-18.3);
  else focus.set(side*18+Math.sin(t*.29+side*.54)*10,2.48,76+Math.cos(t*.37)*12);
  if(pose.last==null||pose.last>t)pose.aim.copy(focus);
  else pose.aim.lerp(focus,1-Math.exp(-2.84*Math.min(.12,t-pose.last)));
  pose.last=t;pose.stop=close*(1-reopen);pose.active=active;
  pose.q.setFromRotationMatrix(basis.lookAt(pose.aim,pose.position,UP));
  return pose;
}
// Two physical negatives leave the same optical bench. The order chosen
// at the two shutters decides which carriage takes the first pass.
export const lanes=[-29,29],trayY=17.55,originZ=55.2,gateZ=-46.2;
const transit=13.4;
export function sampleTray(s,k,t){
  const key='cargo-'+k,car=s?.loads?.[k];
  const f=s?.used?.[key]!=null?1:car?.departure!=null?clamp((t-car.departure)/transit):0;
  return {x:lanes[k],y:trayY,z:originZ+(gateZ-originZ)*eased(f),arrived:f>=1};
}
function manifest(run,s,parts){
  if(!s.loads)s.loads=lanes.map((x,k)=>({x,y:trayY,z:originZ,id:'cargo-'+k,passive:true,
    name:k?'동측 화차':'서측 화차',short:k?'동측 화차':'서측 화차'}));
  for(const k of [0,1]){
    const car=s.loads[k];
    Object.assign(car,sampleTray(s,k,run.time));
    translateRail(parts[car.id],run,car.x,car.y,car.z);
  }
}
export const slitZ=4.52;
function scanGate(r,s,car){
  const a=r.actor,dist=car.z-slitZ;
  if(car.departure==null||car.passed)return;
  s.aperture=dist<26&&dist>1.67;
  s.hop=s.aperture&&a.grounded&&a.z-slitZ<10.7&&a.z-slitZ>1.67;
  if(dist< -8.144){car.passed=true;return;}
  if(dist>=26||car.hit||Math.abs(a.x-car.x)>5.93||Math.abs(a.z-slitZ)>a.radius*.56||
    a.y>trayY+2.45||a.y+2*a.center<trayY+2.31)return;
  const p={x:car.x-6.18,y:trayY+2.36,z:slitZ},q={...p,x:a.x};
  if(wallEntry(p,q,r.stage)<1)return;
  car.hit=true;s.aperture=false;
  r.hit(a,335,97,'enemy',q,1,'beam',p,null,'optical-gate');
}
function board(pass,line){
  const marker=s=>s.loads[(s.firstLens+pass)%2];
  return {kind:'stamp',marker,choices:s=>[marker(s)],label:pass?'빈 화차로 감별대까지 이동':'차광한 쪽 화차로 이동',line,
    test(r,s,dt){
      const car=marker(s),a=r.actor;
      const standing=a.grounded&&Math.abs(a.x-car.x)<5.2&&Math.abs(a.z-car.z)<6.64&&Math.abs(a.y-car.y)<.337;
      s.siteAge=standing?s.siteAge+dt:0;
      if(car.departure==null&&s.siteAge>.45){
        car.departure=r.time;r.emit('machine',{action:'knock',id:car.id});
      }
      scanGate(r,s,car);
      if(!car.arrived||s.siteAge<.46)return false;
      s.used[car.id]=r.time;r.zones.add(car.id);
      r.emit('machine',{action:'shutter',id:car.id});
      return true;
    }};
}

function aimLenses(r,s,parts){
  manifest(r,s,parts);
  const slip=parts['pickup-sample'];
  if(slip){
    const [x,y,z,ry]=slipPivot;
    turn(slip,x,y,z,0,ry);
    slip.body.enabled=slip.fine.enabled=!s.log.receipt;
  }
  const poses=s.optics??=[];
  for(let k=0;k<2;k++){
    const {q,position:p,stop}=poses[k]=classifier(s,r,r.time,k,poses[k]);
    orient(parts[lensKeys[k]],p.x,p.y,p.z,q);
    for(const side of [-1,1]){
      blade.set(side*shutterRadius,0,shutterZ).applyQuaternion(q).add(p);
      hinge.setFromAxisAngle(Y,jointAngle(side,stop)).premultiply(q);
      orient(parts[lensKeys[k]+side],blade.x,blade.y,blade.z,hinge);
    }
  }
}
function flightPair(r,u,dt){
  const k=inspectorIds.indexOf(u.id);
  if(k<0)return false;
  const s=r.route,alone=s.remains!=null;
  const t=trackPilot(r,u,dt,k===1?alone?finalClimb:survey:alone?finalSlide:skid);
  const inspector=duty(s,r.time);
  u.sortieReady=t>=1.4&&(k===inspector||!!u.duelCombat?.attack);
  if(u.wasInspecting&&!u.sortieReady){
    u.bossOpeningUntil=r.time+1.4;
    u.flight.side*=-1;
    r.emit('machine',{action:'shutter',id:'change'});
  }
  u.wasInspecting=u.sortieReady;
  return true;
}
function transfer(r,u,before){
  const k=inspectorIds.indexOf(u.id);
  if(k<0||u.hp>0||before<=0)return;
  const s=r.route;
  if(s.remains!=null){s.log.departed=true;return;}
  s.remains=1-k;
  s.turned=r.time;
  r.emit('machine',{action:'frame',id:'loss'});
}
function shutters(devices,second){
  return {
    kind:'use',label:second?'반대편 차광판 닫기':'양쪽 중 한 곳 차광',line:second?'d':null,
    choices:s=>devices.filter(o=>s.used[o.id]==null),
    perform(r,s,o){
      if(!second){
        s.firstLens=lensKeys.indexOf(o.id);
        r.zones.add('shaded-'+o.id);
      }
      r.emit('machine',{action:'shutter',id:o.id});
    }
  };
}
const lens=(x,z,k)=>({...station(lensKeys[k],k?'동측 감별기':'서측 감별기','차광판 닫기',x,z,2.1,k?-.376:.376),
  seconds:.55,legend:k?'동측':'서측',readout:'봉인',kind:'wheel'});
export function fourthBerth(){
  const sensors=[lens(-39,39,0),lens(39,39,1)];
  const pad={id:'overlap',passive:true,name:'중앙 저울',x:0,z:-18.3,y:.12,w:17,d:15,height:.12};
  const out={...station('match','판독대','대조표 인출',0,-69.27,2.1),legend:'대조',readout:'0'};
  const boat={...station('sample','유실물 투입구','종이배 회수',-62,-8,2.1,.88),legend:'미분류',readout:'표본',short:'종이배'};
  const desk={...station('ink','지문 대조기','상층 기록실에서 지문 대조',0,61.18,22.1),legend:'지문',readout:'01',yaw:Math.PI};
  const jack=carrier(0,18.8);
  const blocks=[
    barrier('shed',0,-78,24,13,10.6),barrier('receipt',-68,-13,9,22,8),
    barrier('bridge',0,61.1,9.8,22.7,4.56)];
  for(const side of [-1,1]){
    blocks.push(barrier('optic'+side,side*48,30,20,14,31.4),barrier('gantry'+side,side*59,-63,15,21,27),
      barrier('fridge'+side,side*51,77,39.5,17.3,10.76),barrier('tracks'+side,side*27,-5,7.96,16.6,7.95),
      barrier('outlet'+side,side*38.9,-86,35,18.5,11));
  }
  return {
    landscape:'parallax',inscription:'분류　／　1,001',atStart:'b',
    limits:{x:75,z:102,ceiling:76},start:{x:0,z:92},
    decks:[hull(0,0,158,209)],floor:()=>0,blocks,sites:[...sensors,pad,out,boat,jack,desk],optional:boat,
    savedRoutes:{'d4oty1':[0,1,2,5,10,11,12,13,14,15,16,17]},
    checkpoints:[
      {id:'brass',beforeWave:'seizure',name:'압류 창고',x:0,z:-44.8,yaw:Math.PI},
      {id:'fingerprint',beforeWave:'watch',name:'지문 대조기',x:0,z:54.15,height:20.22,yaw:0},
      {...carrierSave(jack,0,25.4),beforeWave:'pair',name:'중앙 검역대'}
    ],
    enemies:{
      spam:{...enemies.spam,name:'서기',hp:1310,stability:490},
      drone:{...enemies.drone,name:'번견',hp:854,stability:370},
      porter:{...enemies.bulwark,name:'압류관',hp:4116,stability:1202},
      sd:rivalSpec('SD · 암부','rival-sd',11300,1315,[3,1,1.10,2,1.26],{range:24,speed:29}),
      midjourney:rivalSpec('미드저니 · 명부','rival-midjourney',13700,1520,[3,1,1.14,2,1.28],{range:44,speed:28.3})
    },
    bounties:{sd:18200,midjourney:19500,drone:2100,spam:3700,porter:6700},
    look:{direction:[-.535,.532,-.78],key:0xfff4d4,ground:0x302c2a,fog:0x6b7978},
    steps:[
      shutters(sensors,false),
      wave('profile',[flight('finder01','drone',-19,18,8),flight('finder02','drone',28,19,16),flight('finder03','spam',3,31),
        flight('porter01','porter',-3,8,4)],'검역 드론 격파','c'),
      board(0,'j'),
      wave('seizure',[flight('porter02','porter',0,-31,16),flight('finder04','drone',24,-22,32),
        flight('finder05','drone',-23,-26,33),flight('clerk01','spam',-11,-61,5)],'압류반 저지'),
      shutters(sensors,true),delay(3.42,'분류표 수신','e'),
      control(desk,'k'),
      wave('watch',[flight('porter03','porter',13,7,25),flight('clerk02','spam',-24,16,20),
        flight('clerk03','spam',-10,65,14),flight('finder06','drone',22,56,29),
        flight('finder07','drone',-22,-26,37)],'지문 대조반 격파'),
      board(1,'l'),
      wave('cancel',[flight('porter04','porter',-41,-34,3),flight('porter05','porter',41,-29,5),
        flight('finder08','drone',7,-61,26),flight('finder09','drone',-6,-34,25)],'반출을 막는 검역대 격파'),
      reserveTender(jack,'dock'),
      {...plate(pad,'중앙 저울에 착지','f'),start(r,s){s.revealAt=r.time;}},
      release(pad,'저울 비우기','g'),
      {...delay(2.46,'두 시야 일치'),start(r,s){s.paired=r.time;r.emit('machine',{action:'frame',id:'registration'});}},
      {...wave('pair',[flight('sd','sd',-26,-52,0),flight('midjourney','midjourney',31,-48,21)],'검역대 저지','h'),
        start(r,s){s.dual=r.time;}},
      control(out),{...delay(4.46,'대조표 회수','i'),radioWait:true}
    ],
    syncMoving:aimLenses,pilot:flightPair,afterHit:transfer,
    init(r,s,record){
      if(!record)return;
      s.firstLens=r.zones.has('shaded-east')?1:0;
      for(let k=0;k<2;k++){
        if(k===s.firstLens||r.zones.has('leg-4'))s.used[lensKeys[k]]=r.time-36;
        if(r.zones.has('cargo-'+k)||r.zones.has('leg-8'))s.used['cargo-'+k]=r.time-36;
      }
    },
    hint(r,s){
      if(s?.step?.kind==='stamp'){
        const car=s.step.marker(s);
        if(s.aperture)return {text:'검사광 접근',color:'#ff9567'};
        if(car?.departure!=null&&!car.arrived)return {text:s.siteAge>0?'통관　'+Math.floor(100*clamp((r.time-car.departure)/transit))+'%':'화차에 다시 착지',color:'#fce5c5'};
      }
      if(s?.step?.kind==='release')return {text:'저울 밖으로 이동',color:'#a4dfd8'};
      if(s?.paired!=null&&s.dual==null)return {text:'중첩　'+Math.round(100*clamp((r.time-s.paired)/2.25))+'%',color:'#fce5c5'};
      return null;
    }
  };
}
