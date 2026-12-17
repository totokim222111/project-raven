import {barrier,flight,hull,station,wave,delay,control,gap,clamp} from '../routing.mjs';
import {carrier,carrierSave,rendezvous} from '../carrier.mjs';
import {rivalSpec,trackPilot} from '../rival-flight.mjs';
import {enemies} from '../../content/stages.mjs';
import {bearing,center,unit} from '../../engine/space.mjs';

// The original consist follows the through line, without a stop or rewrite.
// Only the recovered car at the rear passes through the junction.
export const sleeperCount=152,merge=16.5;
const service={x:-1,z:-81,width:58,depth:53,orbit:.845,height:12.34,amplitude:6.87,rate:.842,intro:1.31};
const blind={...service,height:4.15,rate:1.15,amplitude:4.106,orbit:1.141};
const ease=a=>{const u=clamp(a);return u*u*(3-2*u);};
export const turnout=z=>merge+16.7*ease((z+28)/69);
export function carAt(z){
  return {x:turnout(z),z,y:-7.14+3.21*(1-ease((z+53)/74)),angle:Math.atan((turnout(z+6)-turnout(z-6))/12)};
}
export const consistZ=t=>57-152*ease(t/14.7);
export const carHeight=7.326;
export function carriage(t,n){
  const delta=1-ease((t-7.32)/7.38);
  const z=consistZ(t)-n*25.11-(n?13.8*delta:0);
  const p=carAt(z);
  if(n){p.x=merge;p.angle=0;}
  return p;
}
// One collider per rigid car, owned by this sortie. A pilot on the roof
// shares only its translation. Leave heading, head tracking and lift alone.
function rollTrain(r,s){
  const a=r.actor;s.rider=null;
  for(let n=0;n<3;n++){
    const car=r.stage.blocks[n],p=carriage(s.trail,n);
    const on=a.grounded&&Math.abs(a.y-car.h)<.31&&Math.abs(a.x-car.x)<3.071&&Math.abs(a.z-car.z)<11.693;
    if(on){
      s.rider=n;
      a.x+=p.x-car.x;a.z+=p.z-car.z;a.y+=p.y+carHeight-car.h;
    }
    car.x=p.x;car.z=p.z;car.bottom=p.y+.35;car.h=p.y+carHeight;
  }
}
// Only the two outriders count towards this wave and its bounty.
function rescue(r,s){
  r.spawnFlight({id:'rescue',units:[{...flight('lost-62','lostAstra',-6,-84),faction:'ally'}]},null,false);
  const a=s.astra=r.units.find(u=>u.id==='lost-62');
  a.hp=4800;a.yaw=bearing(a,r.actor);
}
function liftOff(r,s){
  if(s.astra.hp<=0)return;
  s.astra.departing=true;s.lift=r.time;
  r.zones.add('saved-62');r.radio('s07-h');
  r.emit('enemyBoost',{id:s.astra.id,pos:center(s.astra),dx:0,dz:-1});
}
function pilot(r,u,dt){
  const s=r.route,a=s.astra;
  if(u===a){
    if(u.departing){
      const t=r.time-s.lift;
      u.vy=16;u.vz=-Math.min(t*12,36);u.y+=dt*u.vy;u.z+=dt*u.vz;u.yaw=0;
      if(t>=3.5)u.departed=true;
    }
    return true;
  }
  if((u.id==='sweep-a'||u.id==='sweep-b')&&a?.hp>0&&!a.departing){
    u.yaw=bearing(u,a);
    if(u.stagger<=0&&s.elapsed>=(u.salvoAt??(u.id==='sweep-a'?2:3))){
      u.salvoAt=s.elapsed+4;
      const p=center(u),q=center(a),dir=unit(q.x-p.x,q.y-p.y,q.z-p.z);
      const shot=r.shot('enemy',p,dir,60,210,12,60,'pulse',null,0,0,{name:'정찰기 점사'});
      shot.ownerId=u.id;shot.abyssTarget=a;
    }
    return true;
  }
  if(u.id!=='vicuna')return false;
  const t=trackPilot(r,u,dt,u.hp<u.maxHp*.57?blind:service);
  if(u.stagger>0||u.recoil>0||u.duelCombat?.attack)return true;
  if(t>=(u.change??1.88)){
    u.change=t+5.29;
    u.flight.side*=-1;
    const dx=u.x<0?1:-1;
    u.vx=dx*36;u.vz=-6;u.flight.climbUntil=r.time+.54;
    r.emit('enemyBoost',{id:u.id,pos:center(u),dx,dz:-.14});
  }
  return true;
}
import {patrol,watchFrames} from '../channel-watch.mjs';
export function operation(){
  const points={...station('points','분기기','선로 전환',5.7,56,2.44,-.41),legend:'전환',readout:'차상',kind:'wheel',seconds:.519};
  const arrival={...station('signal','종점 신호기','',7.97,-84,6.11),passive:true,nonsolid:true};
  const guard={...station('bell','후미 출입문','차표 받기',9.13,-94.195,2.157,-1.04),legend:'승차',readout:'열림'};
  const lost={...station('clip','검표실','가위 회수',-37,24,2.409,.91),legend:'분실물',readout:'보관',short:'검표 가위'};
  const relay={...station('west-switch','서편 신호실','침목 번호 대조',-22,45,2.31,.35),legend:'신호',readout:'152',kind:'wheel'};
  const jack=carrier(-23.1,-67.67);
  const blocks=[barrier('cabin',-43,16,10,22,11.68),barrier('crate',-22,88,12,31,9),
    barrier('tower-a',-29,-38,11,9,41.3),barrier('tower-b',45,-49,12,8,41.3),
    barrier('tower-c',-29,33,11,9,41.3),barrier('tower-d',45,31,12,8,41.3),
    barrier('pier-a',-51,-98,16,46,21),barrier('pier-b',37,-103,11,36,12),
    barrier('shed',-9,-131,36,11,18),barrier('store',-12,3,7,18,4.5)];
  for(const z of [32,-43.5])blocks.push({...barrier('portal-'+z,8,z,74,5.227,41.4),bottom:38.31});
  for(let n=2;n>=0;n--){
    const p=carriage(0,n);
    blocks.unshift({...barrier('car-'+n,p.x,p.z,6.3,23.64,p.y+carHeight),dynamic:true,bottom:p.y+.35});
  }
  return {
    landscape:'branch',ranges:[null,null],carriage,atStart:'a',inscription:'검표　／　한 번',
    limits:{x:66,z:148,ceiling:75},start:{x:-5,z:133},floor:()=>-12.1,tide:()=>-14.036,
    blocks,sites:[points,arrival,guard,lost,jack,relay],optional:lost,
    decks:[hull(-3,0,27,296),hull(-22,52,11,164),hull(-37,23,19,36),
      hull(-32,-95,31,83),hull(48,29,16,26),hull(30,-98,18,68),hull(15,104,9,43),
      hull(-12,-52,31,17),hull(-32,-38,18,14)],
    look:{direction:[-.62,.44,.65],key:0xf2dfc5,ground:0x202831,fog:0x879696},
    savedRoutes:{'6detnh':[0,1,2,5,6,8,9,10,11,12]},
    checkpoints:[carrierSave(jack)],bounties:{vicuna:34400},
    canFail:true,failMessage:'조난기 신호 소실',wingmen:true,
    damage(r,u,value,{by}){return by==='player'&&u.id==='lost-62'?0:value;},
    enemies:{...watchFrames,lostAstra:{...enemies.drone,name:'GPT · 아스트라 6.2',model:'rival-gpt-astra62',hullScale:1.34,
      hp:24200,stability:1960,radius:3.3,center:3.8,speed:0,boss:null},
      vicuna:rivalSpec('비쿠나 · 국경 열차','rival-vicuna',17600,1640,[3,1,1.15,2,1.30],{frontGuard:.46,speed:32.2,range:46.92,cooldown:[1.68,1.29]})},
    steps:[
      {...delay(4.26,'철교 진입'),observe:true},
      wave('gatewatch',[flight('line-a','drone',-9,79,21),flight('line-b','drone',18,57,12),
        flight('line-c','drone',-14,31,13),flight('line-d','drone',22,97,16),
        flight('agent','spam',1,60)],'철교 경비대 격파','b'),
      control(relay),
      patrol('turnout','분기기 봉쇄 해제 · 선로 차단반 격파',[
        ['keeper',2,63],['marshal',1,25],['cutter',24,37,19],['cutter',-11,6,24]]),
      control(points,'c'),
      {kind:'escort',label:'후미 객차와 나란히 전진',pin:'종점 신호기',site:arrival,
        start(r,s){s.trail=0;s.joined=false;r.emit('machine',{action:'whistle',id:'line'});},
        test(r,s){return s.joined&&gap(r.actor,arrival)<34;}
      },
      {...wave('outriders',[flight('sweep-a','drone',-7,-66,14),flight('sweep-b','drone',5,-107,15)],
        '아스트라 6.2 엄호 · 정찰기 격파','g'),start:rescue,leave:liftOff},
      patrol('tailguard','아스트라 이탈로 확보 · 추격 편대 격파',[
        ['cutter',30,-113,29],['keeper',-29,-92],['keeper',1,-114],['cutter',-20,-52,18]]),
      rendezvous(jack,'dock'),
      wave('interceptor',[flight('vicuna','vicuna',32,-119,19)],'비쿠나 격파','d'),
      control(guard,'e'),{...delay(5.1,'객차 확인','f'),radioWait:true,observe:true}
    ],
    init(r,s,record){if(record){
      const gone=r.units.find(u=>u.id==='lost-62');
      if(gone)gone.departed=true;
      s.trail=14.7;s.joined=true;s.coupled=r.time-36;rollTrain(r,s);}},
    tick(r,s,dt){
      if(s.astra?.hp<=0)s.fail('조난기 신호 소실');
      if(s.step?.kind!=='escort')return;
      const a=r.actor,z=consistZ(s.trail),lag=a.z-z;
      const dtBoat=dt*clamp((38-lag)/16);
      const p=s.trail;s.trail=Math.min(14.7,p+dtBoat);
      rollTrain(r,s);
      if(p<6.24&&s.trail>=6.24)r.emit('machine',{action:'points',id:'switch'});
      if(!s.joined&&s.trail>=14.7){
        s.joined=true;s.coupled=r.time;
        r.emit('machine',{action:'join',id:'tail'});
      }
    },
    pilot,
    hint(r,s){
      if(s.step?.site===relay)return {text:'본선 151　/　회송 152',color:'#f9d799'};
      if(s.step?.id==='outriders'&&s.astra)return {text:'아스트라 6.2　·　AP '+Math.max(0,Math.ceil(s.astra.hp)),color:s.astra.hp<1600?'#ffce7b':'#8be1d6'};
      if(s.step?.kind!=='escort')return;
      const lag=r.actor.z-consistZ(s.trail);
      if(s.rider!=null)return {text:'객차 지붕　·　편승 중',color:'#8be1d6'};
      if(r.actor.y<-4.91)return {text:'상승　·　교량 복귀',color:'#ffce7b'};
      if(lag>30)return {text:'객차 대기　·　다리를 따라 전진',color:'#ffce7b'};
      if(s.joined)return {text:'객차 연결　·　종점으로 이동',color:'#bae4de'};
      return {text:Math.floor(57-consistZ(s.trail))+'　/　152',color:'#c3e5de'};
    }
  };
}
