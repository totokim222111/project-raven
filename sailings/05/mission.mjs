import {turn,translateRail} from '../vessel-support.mjs';
export function bellAngle(o,k,s,t){
  const played=s?.used?.[o.id],q=played==null?0:Math.max(0,t-played);
  return .034*Math.sin(t*1.7+k)+(q<5?.62*Math.sin(5.7*q)*Math.exp(-q*1.34):0);
}
export function latchAngle(s,t){
  const q=Math.min(1,Math.max(0,(t-(s?.used?.key??Infinity)-.32)/1.98));
  return q*q*(3-2*q)*Math.PI*.486;
}
import {barrier,flight,hull,station,wave,delay,control,gap} from '../routing.mjs';
import {enemies} from '../../content/stages.mjs';
import {carrier,carrierSave,reserveTender} from '../carrier.mjs';
import {rivalSpec,trackPilot} from '../rival-flight.mjs';
import {center,displayMeters} from '../../engine/space.mjs';

// A relation is a displacement. Never store a second set of coordinates for
// the fourth marker, the rendering of the wake and the trigger use this one.
export function translateBetween(a,b,c){return {x:c.x+b.x-a.x,z:c.z+b.z-a.z};}
export const skipperTime=4.94;
const wide={x:13,z:-68,width:72,depth:54,orbit:1.26,height:2.76,amplitude:3.23,rate:1.22,intro:1.73};
const narrow={...wide,orbit:.91,height:10,amplitude:9.9,rate:1.8};
function racer(r,u,dt){
  if(u.id!=='grok')return false;
  const s=r.route;
  if(!s.finishAt){
    const a=s.plan.sites.find(o=>o.id==='man'),b=s.plan.sites.find(o=>o.id==='home');
    const tau=(r.time-s.raceAt)/skipperTime;
    const f=Math.min(1,Math.max(0,tau)),k=Math.max(0,tau-1);
    const fromX=u.x,fromY=u.y,fromZ=u.z;
    const slide=f*f*(3-2*f);
    u.x=a.x+(b.x-a.x)*slide+6.8+Math.sin(f*Math.PI*2)*6.45+Math.sin(k*1.43)*4.8;
    u.z=a.z+(b.z-a.z)*slide+3.7+Math.sin(f*Math.PI*2)*5.4+3.6*Math.sin(k*2.4);
    u.y=2.18+10.4*Math.sin(Math.PI*f)**2+Math.sin(k*4.3);
    u.vx=(u.x-fromX)/dt;u.vz=(u.z-fromZ)/dt;u.vy=(u.y-fromY)/dt;
    u.yaw=f>.923?Math.atan2(r.actor.x-u.x,u.z-r.actor.z):Math.atan2(u.vx,-u.vz);
    u.grounded=false;u.sortieReady=false;
    if(!s.launch||f>.49&&s.launch===1){
      r.emit('enemyBoost',{id:u.id,pos:center(u),dx:.71,dz:-.71});s.launch=(s.launch??0)+1;
    }
    return true;
  }
  const t=trackPilot(r,u,dt,r.route.spotted?narrow:wide);
  if(t>=(u.bendAt??2.2)&&u.stagger<=0&&u.recoil<=0&&(u.bossOpeningUntil??0)<=r.time&&!u.duelCombat?.attack){
    u.bendAt=t+(r.route.spotted?3.24:4.69);
    u.flight.side*=-1;
    const dx=Math.cos(u.yaw)*u.flight.side,dz=Math.sin(u.yaw)*u.flight.side;
    u.vx=dx*52;u.vz=dz*52;
    r.emit('enemyBoost',{id:u.id,pos:center(u),dx,dz});
  }
  if(!u.sawFlag){
    u.sawFlag=true;
    // The race is optional. Beating the pilot gives an opening, never a lockout.
    if(r.route.log.first)u.bossOpeningUntil=r.time+3.94;
  }
  return true;
}
function flinch(r,u,before){
  if(u.id!=='grok')return;
  if(u.hp<=u.maxHp*.48&&before>u.maxHp*.48&&!r.route.spotted){
    r.radio('s05-g');r.route.spotted=r.time;
    u.flight.side*=-1;
  }
}
function bell(id,name,x,z,yaw){
  return {...station(id,name+' 부표',name+' 종 울리기',x,z,2.35,yaw),kind:'wheel',legend:name,readout:'회신',seconds:.38};
}

// The weight closing the broken circuit hangs between the two bottom
// sheaves. Its flat crown is the actual landing surface on both renderers.
export const castOff={x:-42,z:-29,top:29.17,base:1.52,seconds:4.65};
export function soundingWeight(s){
  const {top,base}=castOff,q=s?.fall??(s?.used?.weight!=null?1:0);
  return top+(base-top)*q*q*(3-2*q);
}
function pressWeight(){
  const {x,z,seconds,top}=castOff;
  const deck={id:'weight',x,z,y:top,w:11.8,d:12.7,passive:true,name:'평형추'};
  return {kind:'stamp',site:deck,label:'서쪽 평형추에 착지',
    choices:s=>[s.weight??deck],marker:s=>s.weight??deck,
    start(r,s){s.weight={...deck};s.fall=0;},
    test(r,s,dt){
      const a=r.actor,o=s.weight;
      const loaded=a.grounded&&Math.abs(a.y-o.y)<.23&&Math.abs(a.x-x)<6.32&&Math.abs(a.z-z)<6.72;
      s.siteAge=loaded?s.siteAge+dt:0;
      if(!loaded||s.siteAge<.19)return false;
      if(s.fall===0)r.emit('machine',{action:'clamp',id:'weight',pos:center(a)});
      s.fall=Math.min(1,s.fall+dt/seconds);
      o.y=soundingWeight(s);
      if(s.fall<1)return false;
      s.used.weight=r.time;
      r.emit('machine',{action:'chime',id:'weight'});
      return true;
    }};
}
export function cutLine(r,type,e){
  const s=r.route,o=s?.step?.site;
  if(o?.id!=='yoke'||e?.owner!=='player'||!(type==='projectileImpact'||type==='blast')||!e.pos||s.linkShot)return;
  // Test the impact on the bright pad, never a ray through nearby steel.
  const {x,y,z}=e.pos;
  if(Math.abs(x-o.x)>2.16||Math.abs(y-o.y)>1.93||Math.abs(z-o.z)>1.22)return;
  s.linkShot=true;
  s.log.cut=true;
}
export function fifthBerth(){
  const vessel=bell('vessel','배',-32,98,.06),pier=bell('pier','항구',19,46,-.337);
  const walker=bell('man','사람',-37,-15,.34);
  const echo={...station('echo','녹음기','동쪽 바지선의 응답 재생',50,89,8.22),legend:'수신',readout:'02',seconds:.53};
  const yoke={...station('yoke','걸쇠','붉은 걸쇠 해제',44,-30,31.33),kind:'wheel',legend:'장력',readout:'100',seconds:.61};
  const end=translateBetween(vessel,pier,walker);
  const doorstep={id:'home',name:'문지방',passive:true,...end,y:0,height:.06,w:12,d:11};
  const door={...station('key','빨간 문','열쇠 회수',end.x,end.z-10,2.06),legend:'귀가',readout:'1',passive:true};
  const lead={...station('leash','묶어 둔 줄','목걸이 회수',62,22,2.15,-.57),legend:'보호소',short:'목걸이'};
  const jack=carrier(-7,17);
  const blocks=[barrier('wall',door.x,door.z-2.97,17,3.6,8.73),
    barrier('float-a',vessel.x,vessel.z-4,7,5,9),barrier('float-b',pier.x,pier.z-4,7,5,9),barrier('float-c',walker.x,walker.z-4,7,5,9),
    barrier('hound',68,17,8,14,7.32),barrier('packet',-34,51,21,43,12.9),barrier('ferry',50,78,27,57,14.1)];
  for(const s of [-1,1]){
    blocks.push(barrier('pylons'+s,s*52,-44,7,13,34.4),barrier('steps'+s,s*53,-101,22,34,16.3),
      barrier('reef'+s,s*65,103,12,26,9.4),barrier('fog'+s,s*62,-6,16,21,14.2));
  }
  return {
    landscape:'landfall',inscription:'견주　／　00',start:{x:-32,z:128},atStart:'a',limits:{x:79,z:138,ceiling:80},
    decks:[hull(-31,118,24,42),hull(23,78.5,25,67),hull(0,9,148,30),hull(-7,29,17,10),hull(-38,-11,23,10),hull(13,-84,39,57)],
    floor:()=>-1.86,blocks,sites:[vessel,pier,walker,doorstep,door,lead,jack,echo,yoke],optional:lead,
    savedRoutes:{'t7rocb':[0,1,2,5,10,11,12,13,14,15,16]},
    checkpoints:[
      {id:'reply',beforeWave:'answer',name:'녹음기',x:50,z:96,height:6.09,yaw:0},
      {id:'crossing',beforeWave:'splice',name:'도르래',x:44,z:-23,height:29.17,yaw:0},
      {id:'bell',beforeWave:'tug',name:'평형추',x:castOff.x,z:castOff.z,height:castOff.base,yaw:1.93},
      carrierSave(jack)
    ],
    enemies:{
      spam:{...enemies.spam,name:'예인선',hp:1540,stability:572},
      drone:{...enemies.drone,name:'감시 부표',hp:995,stability:366},
      cutter:{...enemies.bulwark,name:'쇄빙선',hp:4370,stability:1210},
      grok:rivalSpec('그록 · 리벨리온 X','rival-grok',20920,1720,[4,1,1.24,2,1.37],{speed:31.4,range:32})
    },
    bounties:{grok:44600,spam:3550,drone:2050,cutter:6640},
    look:{direction:[.79,.237,-.41],key:0xffe6bd,ground:0x26151a,fog:0x9b6551},
    steps:[
      control(vessel),
      wave('toll',[flight('runner','spam',16,59),flight('kite','drone',-1,48,18),
        flight('light','drone',-51,41,12),flight('tow','cutter',-8,71,12)],'수로 순찰기 저지','b'),
      control(echo,'i'),
      wave('answer',[flight('starboard','spam',23,84,13),flight('mark1','drone',15,31,20),
        flight('mark2','drone',39,37,26),flight('breaker1','cutter',11,47,1)],'신호 발신기 격파'),
      control(pier,'c'),
      {...control(yoke,'j'),test:(r,s)=>!!s.linkShot,leave(r,s){
        r.emit('machine',{action:'shutter',id:'yoke'});
        s.flash={text:s.linkShot?'걸쇠 파손':'장력 해제',until:r.time+1.87};
        if(s.linkShot)r.zones.add('cutwire');
      }},
      wave('splice',[flight('mark3','drone',9,-12,32),flight('mark4','drone',-29,-38,38),
        flight('mark5','drone',1,-61,24),flight('breaker2','cutter',18,8,18),flight('east','spam',47,8,24)],'상공 경비대 격파'),
      pressWeight(),
      wave('tug',[flight('breaker3','cutter',-12,-6,3),flight('breaker4','cutter',14,-53,7),
        flight('west','spam',3,-31,6),flight('mark6','drone',-37,8,17)],'견인대 돌파'),
      {...delay(3.52,'수로 개방','d'),start(r,s){s.sprint=r.time;}},
      reserveTender(jack,'dock'),control(walker,'e'),
      {kind:'cross',line:'k',site:doorstep,label:'같은 방향으로 질주',start(r,s){s.raceAt=r.time;r.zones.add('alarm-rebellion');},
       test(r,s){
         const t=r.time-s.raceAt;
         if(gap(r.actor,doorstep)>7.2||r.actor.y>12)return false;
         s.finishAt=r.time;s.log.first=t<=skipperTime;
         s.flash={text:(s.log.first?'선착':'귀착')+'　'+t.toFixed(2)+' s',until:r.time+2.33};
         r.emit('machine',{action:'chime',id:'home'});return true;
       }},
      {...wave('rebellion',[flight('grok','grok',walker.x+6.8,walker.z+3.7,2.18)],'그록을 저지','f'),leave(r,s){s.doorAt=r.time;r.radio('s05-l');}},
      control(door),{...delay(5.89,'현관 확인','h'),observe:true,radioWait:true}
    ],
    pilot:racer,afterHit:flinch,event:cutLine,
    init(r,s){if(r.zones.has('cutwire'))s.log.cut=true;},
    syncMoving(r,s,parts){
      for(let k=0;k<3;k++){
        const o=this.sites[k];
        turn(parts['buoy-'+o.id],o.x,8,o.z-4,0,0,bellAngle(o,k,s,r.time));
      }
      translateRail(parts.weight,r,castOff.x,soundingWeight(s),castOff.z);
      turn(parts.latch,door.x-2.653,.066,door.z-.93,0,latchAngle(s,r.time));
    },
    hint(r,s){
      if(s.step?.kind==='stamp'&&s.fall>0)return {text:(s.siteAge?'평형추 하강　':'평형추 재탑승　')+Math.floor(s.fall*100)+'%',color:s.siteAge?'#b8edf1':'#ffbc86'};
      if(s.step?.kind!=='cross')return null;
      const t=r.time-s.raceAt;
      return t<skipperTime?{text:'그록　−'+(skipperTime-t).toFixed(1)+' s',color:'#f8cf91'}:
        {text:'문지방까지　'+Math.round(displayMeters(gap(r.actor,doorstep)))+' m',color:'#a6dee0'};
    }
  };
}
export {fifthBerth as operation};
