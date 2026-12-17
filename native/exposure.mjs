import * as T from 'three';
import {turn,orient} from './vessel-support.mjs';
export const reels97=[[-6.49,21.42,56.82,5.014,1.11],[6.135,19.81,56.84,4.41,-.693]];
export const hinge97=[0,3.7,-56.28];
export const reelTravel=(s,t)=>Math.max(0,Math.min(t,s?.darkAt??t)-(s?.used?.reel??Infinity));
export function foldSeat(s,t){
  const x=Math.min(1,Math.max(0,(t-(s?.used?.seat??Infinity)-.31)*1.105));
  return x*x*(3-2*x);
}
const front=new T.Vector3(0,0,1),look=new T.Vector3();
function focusLights(r,s,parts){
  const joints=s.lamps??=[new T.Quaternion(),new T.Quaternion()];
  for(let k=0;k<2;k++){
    const [x,y,z]=lamps97[k],beam=s.splice?.beams[k];
    const aim=beam?.q??{x:0,y:3.45,z:s.used[k?'west-light':'east-light']!=null?-15:12};
    const q=joints[k].setFromUnitVectors(front,look.set(aim.x-x,aim.y-y,aim.z-z).normalize());
    orient(parts['arc-'+k],x,y,z,q);
  }
  for(const b of s.splice?.beams??[]){
    const {p,q,end}=b,t=Math.min(1,wallEntry(p,q,r.stage));
    end.x=p.x+(q.x-p.x)*t;end.y=p.y+(q.y-p.y)*t;end.z=p.z+(q.z-p.z)*t;
  }
}
function machinery(r,s,parts){
  focusLights(r,s,parts);
  const t=r.time,u=reelTravel(s,t);
  for(let i=0;i<2;i++){
    const [x,y,z,,speed]=reels97[i];
    turn(parts['reel'+i],x,y,z,0,0,u*speed);
  }
  turn(parts['seat-00'],...hinge97,-foldSeat(s,t)*1.196);
}
import {barrier,flight,hull,station,control,wave,delay,clamp} from './routing.mjs';
import {carrier,carrierSave,reserveTender} from './carrier.mjs';
import {rivalSpec,trackPilot} from './rival-flight.mjs';
import {familiarPositions,familiarBurst} from './relay-combat.mjs';
import {enemies} from '../content/stages.mjs';
import {wallEntry,center,unit} from '../engine/space.mjs';

// A six-second shot. Keep the most recent pass with a quick boost instead
// of recording a stationary pilot operating the blackout switch.
export const frames97=60;
export const lamps97=[[43.25,33.7,-50.44],[-43.25,42.84,-50.44]];
function expose(r,s){
  if(s.used.reel==null||s.darkAt!=null||s.used.iris!=null)return;
  const a=r.actor;
  if(a.qb>0){
    s.keepUntil=r.time+2.7;
    const side=Math.cos(a.yaw)*a.qx+Math.sin(a.yaw)*a.qz;
    const forward=Math.sin(a.yaw)*a.qx-Math.cos(a.yaw)*a.qz;
    s.evade=[side,forward];
  }
  if(s.keepUntil!=null&&r.time>s.keepUntil||r.time<(s.frameDue??0))return;
  s.frameDue=r.time+.099;
  const roll=s.roll??=[];
  if(roll.length===frames97)roll.shift();
  roll.push({x:a.x,y:a.y,z:a.z,yaw:a.yaw,t:r.time});
}
function develop(r,s){
  // Only six seconds of quantised positions and the last swerve are saved.
  // No graphics object or joint matrix goes into checkpoint storage.
  const roll=s.roll;
  if(!roll?.length)return;
  const film=roll.map(a=>[Math.round(a.x*10),Math.round(a.y*10),Math.round(a.z*10),Math.round(a.yaw*100)]);
  const turn=(s.evade??[0,0]).map(v=>Math.round(v*100));
  r.zones.add('frame97/'+JSON.stringify([turn,film]));
}
function loadPrint(r,s){
  for(const v of r.zones){
    if(!v.startsWith('frame97/')||v.length>2200)continue;
    try{
      const [turn,film]=JSON.parse(v.slice(8));
      if(!Array.isArray(film)||film.length>frames97||!Array.isArray(turn)||turn.length!==2||
        !turn.every(n=>Number.isInteger(n)&&Math.abs(n)<=101)||
        !film.every(a=>Array.isArray(a)&&a.length===4&&a.every(n=>Number.isInteger(n)&&Math.abs(n)<2000)))continue;
      if(turn.some(n=>n))s.evade=turn.map(v=>v/100);
      s.roll=film.map(([x,y,z,yaw])=>({x:x*.1,y:y*.1,z:z*.1,yaw:yaw*.01}));
    }catch{} // Older snapshots can resume without the film strip.
  }
}
export function rewind(s,t){
  if(!s?.roll?.length)return;
  const n=s.roll.length;
  if(!s.log.exposed)return s.roll[n-1];
  const reverse=1+Math.floor(9*Math.max(0,t-s.exposedAt))%n;
  return s.roll[n-reverse];
}
function replay(r,s){
  const wave=s.step?.id,boss=wave==='close-up';
  if(!['retake','rushes','close-up'].includes(wave)||r.combatComplete||
    !r.units.some(u=>u.hp>0&&!u.departed)){s.splice=null;return;}
  const a=center(r.actor),now=r.time;
  if(!s.splice&&s.elapsed>2.5&&now>=(s.nextTake??0)){
    const yaw=r.actor.yaw,side=s.evade?.[0]??0,forward=s.evade?.[1]??0;
    const c=Math.cos(yaw),b=Math.sin(yaw);
    // Once the lamps focus the negative cannot track a second turn.
    const point={x:a.x+12.3*(side*c+forward*b),y:a.y,z:a.z+12.3*(side*b-forward*c)};
    const jump=boss&&s.jumpCut!=null;
    const last=jump?.94:boss?1.26:1.54;
    const from=lamps97.map(([x,y,z])=>({x,y,z}));
    const beams=from.map((p,k)=>{
      const q=k?point:a,n=unit(q.x-p.x,q.y-p.y,q.z-p.z);
      p.x+=n.x*.12;p.y+=n.y*.12;p.z+=n.z*.12;
      return {p,q,end:{...q}};
    });
    s.splice={at:now,wait:last,beams};
    s.nextTake=now+(jump?5.38:boss?6.64:8.7);
    r.emit('machine',{action:'shutter',id:'splice'});
  }
  const stamp=s.splice;
  if(!stamp||now<stamp.at+stamp.wait)return;
  for(const {p,q} of stamp.beams){
    const dir=unit(q.x-p.x,q.y-p.y,q.z-p.z);
    const bolt=r.shot('enemy',p,dir,133,boss?435:277,214,190,'pulse',null,0);
    if(bolt){bolt.ownerId='muse';bolt.color=0xff925b;}
  }
  r.emit('machine',{action:'frame',id:'splice'});
  s.splice=null;
}

const orbit={x:0,z:-16,width:57,depth:44,orbit:.98,height:14,amplitude:10,rate:.76,intro:1.72};
const closeUp={...orbit,orbit:1.32,rate:1.08,height:16,amplitude:12};
const cameraFlash={damage:98,impact:81,range:116};
function duet(r,u,dt){
  if(u.type!=='muse')return false;
  const alternate=u.hp<=u.maxHp*.55;
  const t=trackPilot(r,u,dt,alternate?closeUp:orbit);
  const fleet=familiarPositions(u,t*.55,alternate?1:0,11.5+2*Math.sin(t*1.72),alternate?4:3);
  r.museFamiliars=fleet;
  if(t>=(u.nextFlash??2.44)&&u.stagger<=0&&u.recoil<=0&&(u.bossOpeningUntil??0)<=r.time&&!u.duelCombat?.attack){
    const visible=fleet.filter(q=>wallEntry(q,center(r.actor),r.stage)===Infinity);
    if(visible.length)familiarBurst(r,visible,[r.actor],cameraFlash);
    u.nextFlash=t+(alternate?2.76:3.74);
  }
  return true;
}
function cut(r,v,before){
  if(v.id!=='muse')return;
  if(v.hp<=0)r.museFamiliars=[];
  if(v.hp>0&&v.hp<=v.maxHp*.55&&before>v.maxHp*.55){
    r.radio('s03-g');v.flight.side*=-1;
    r.route.jumpCut=r.time;
    r.emit('machine',{action:'frame',id:'jump'});
  }
}
const stillSeconds=2.68;
function negative(){
  return {kind:'still',label:'셔터가 열릴 때까지 정지',start(run,s){
    s.darkAt=run.time;s.still=0;
    run.emit('machine',{action:'shutter',id:'input'});
  },test(run,s,dt){
    const a=run.actor;
    const stable=a.grounded&&Math.hypot(a.vx,a.vz)<1.53&&!a.ab&&!a.qb;
    s.still=stable?Math.min(stillSeconds,s.still+dt):0;
    if(s.still<stillSeconds)return false;
    s.exposedAt=run.time;develop(run,s);run.emit('machine',{action:'frame',id:'output'});return true;
  }};
}
export function projection(s,t){
  if(!s)return 0;
  if(s.exposedAt!=null||s.log?.exposed)return 1;
  if(s.darkAt!=null)return 0;
  if(s.used?.reel==null)return 0;
  return clamp((t-s.used.reel)/1.2);
}
export function thirdBerth(){
  const reel={...station('reel','영사기','필름 걸기',-9.2,60.1,2.1),legend:'입력',readout:'1 / 1'};
  const iris={...station('iris','암막 제어기','셔터 닫기',-15,17.5,2.1),legend:'노출',readout:'저장',kind:'wheel'};
  const plate={...station('print','인화기','화상 인출',11.46,-4,2.1),legend:'출력',readout:'1 / 1'};
  const seat={...station('seat','좌석 00','관람석 확인',.11,-48.7,2.1),legend:'00',readout:'공석',kind:'gauge'};
  const clip={...station('negative','현상 탱크','네거티브 회수',-47,-47.8,2.1,.49),legend:'폐기',readout:'1',short:'네거티브'};
  const right={...station('east-light','오른쪽 조명탑','우측 조명탑 점등',52,-54.9,29.1),legend:'조명',readout:'R',kind:'wheel'};
  const left={...station('west-light','왼쪽 조명탑','좌측 조명탑 역회전',-52,-54.9,38.24),legend:'역전',readout:'L',kind:'wheel'};
  const returnSpool={...station('takeup','회수 릴','영사기 위에서 원본 회수',0,49.69,31.3),legend:'원본',readout:'97',yaw:Math.PI};
  const feed=carrier(29.1,15.4,2.62,.45);
  const blocks=[barrier('silver-screen',0,-78,96,3.4,56),barrier('shed',-.1,53.4,25.6,10.45,11.94),
    barrier('stands',0,-61.2,84,9.4,9.5),barrier('seat-back',0,-54.2,7.6,6.5,12.4),
    barrier('archive',-50,-58.4,21,15,14.2),barrier('turbine',49,64,27,17,7.4)];
  for(const x of [-1,1]){
    blocks.push(barrier('tower'+x,56.4*x,-73,13,18,63),barrier('stair'+x,58*x,5.4,17,33,7.2),
      barrier('speaker'+x,31.6*x,-38.78,6.51,7.11,14.5),barrier('fan'+x,30.3*x,38,9,15.48,5.85));
  }
  return {
    landscape:'exposure',inscription:'97　／　−1　　유효',
    start:{x:-10,z:93},limits:{x:68,z:99,ceiling:76},
    decks:[hull(0,0,141,202)],floor:()=>0,blocks,sites:[reel,iris,plate,seat,clip,feed,right,left,returnSpool],optional:clip,
    enemies:{
      drone:{...enemies.drone,name:'부유 촬영기',hp:934,stability:371},
      spam:{...enemies.spam,name:'노광기',hp:1517,stability:587},
      track:{...enemies.bulwark,name:'궤도 운반기',hp:4410,stability:985},
      muse:rivalSpec('뮤즈 · 인피니티 스파크','rival-muse',18660,1670,[3,1,1.21,3,1.36],{speed:29.3,range:36})},
    bounties:{muse:35800,track:6800,spam:3900,drone:2150},
    savedRoutes:{'1f6catb':[0,1,2,3,6,7,12,13,14,15,16,17]},
    checkpoints:[
      {id:'gate97',beforeWave:'flash',x:52,z:-47.9,height:27.32,yaw:-1.81,name:'오른쪽 조명탑'},
      {id:'negative97',beforeWave:'retake',x:-52,z:-47.9,height:36.46,yaw:1.78,name:'왼쪽 조명탑'},
      {...carrierSave(feed,22.6,23.4),beforeWave:'close-up',name:'인화기'}
    ],atStart:'a',
    look:{direction:[.35,.38,-.93],key:0xeff3ff,ground:0x171323,fog:0x52495b},
    steps:[
      control(reel),delay(3.2,'시사 필름 재생','b'),
      wave('crew',[flight('eye-1','drone',-26,11,12),flight('eye-2','drone',28,6,17),
        flight('eye-3','drone',0,-18,8),flight('dolly','track',24,21,3)],'촬영 드론 정지','c'),
      control(right,'j'),
      wave('flash',[flight('crane','track',-23,-26,28),flight('grip','spam',23,-9,24),
        flight('spot','drone',-17,-36,42),flight('spot-2','drone',16,26,37)],'오른쪽 탑의 조명 회수반 격파'),
      control(iris,'d'),negative(),control(left,'k'),
      wave('retake',[flight('copy','track',29,-14,29),flight('iris-1','spam',-12,-26,26),
        flight('iris-2','spam',28,18,13),flight('iris-3','drone',-33,11,35),flight('iris-4','drone',-18,2,13)],
        '잔상을 쫓는 재촬영반 격파','l'),
      control(returnSpool),
      wave('rushes',[flight('roller-a','track',26,-21,10),flight('roller-b','track',-22,-37,4),
        flight('sprocket-a','drone',14,15,19),flight('sprocket-b','drone',-22,-8,25)],'원본을 지키는 운반대 격파'),
      reserveTender(feed,'dock'),control(plate,'e'),
      wave('close-up',[flight('muse','muse',-12.48,-32.11,21)],'뮤즈의 촬영 중단','f'),
      delay(3.27,'마지막 프레임','h'),control(seat),{...delay(4.2,'공석 확인','i'),observe:true,radioWait:true}
    ],
    pilot:duet,afterHit:cut,
    tick(run,s){
      if(s.exposedAt!=null)s.log.exposed=true;
      expose(run,s);
      if(s.log.exposed)replay(run,s);
    },
    syncMoving:machinery,
    init(run,s,record){
      if(record&&s.used.iris!=null){s.exposedAt=-30;s.darkAt=-30;s.log.exposed=true;loadPrint(run,s);}
    },
    hint(run,s){
      if(s?.step?.kind==='still')return {text:'정지 노출　'+Math.floor(100*s.still/stillSeconds)+'%',color:'#f7ebcd'};
    }
  };
}
