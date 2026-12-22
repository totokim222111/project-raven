import {barrier,flight,hull,station,control,wave,delay,clamp} from './routing.mjs';
import {translateLift} from './vessel-support.mjs';
import {carrier,carrierSave,reserveTender} from './carrier.mjs';
import {rivalSpec,trackPilot} from './rival-flight.mjs';
import {enemies} from '../content/stages.mjs';

const dryDock={x:0,z:-32,width:46,depth:45,orbit:1.14,height:12,amplitude:7,rate:1.21,intro:1.35};
const gates=[['III',-1,52],['II',1,-1],['I',-1,-54]];
export const liftAt=(s,id,now)=>{
  const time=s.used[id];
  if(time==null)return 0;
  const f=clamp((now-time-.22)/3.48);
  return f*f*(3-2*f);
};

// The vibration follows the same two steel spans that carry a frame.
// A foot measures the real incline, including the sole resting uphill.
export function soundingTrack(id,i,x,short){
  const phase=Math.sin(i*.82),slope=(16+phase*5.45)/71;
  const crown=78+phase*15+.96*Math.hypot(1,slope);
  const y=crown-Math.abs(x)*slope;
  return {id,x,y,height:y,z:i*45.84+8,slope,crown,name:short,short,passive:true};
}
export function listening(a,o){
  const level=o.crown-Math.abs(a.x)*o.slope;
  return a.grounded&&Math.abs(a.x-o.x)<=6.12&&Math.abs(a.z-o.z)<2.59&&Math.abs(a.y-level)<.347;
}
function listen(site,line){
  return {kind:'stamp',label:site.name+'에 착지',site,line,
    test(r,s,dt){
      s.siteAge=listening(r.actor,site)?s.siteAge+dt:0;
      if(s.siteAge<.57)return false;
      s.used[site.id]=r.time;
      r.emit('machine',{action:'knock',id:site.id});
      s.flash={until:r.time+1.8,text:site.id==='beam-w'?'Δ　0.00':'Δ　−0.86'};
      return true;
    }};
}
export function rampY(s,time){
  const f=clamp((time-(s.used['cage']??Infinity)-.3)/7.2);
  return f*f*(3-2*f)*55.32;
}
function liftBridge(run,s,parts){
  const car=parts['lift-basket'];
  if(!car)return;
  const top=rampY(s,run.time);
  translateLift(car,run.actor,top);
}

function locks(run,s){
  for(const o of run.stage.blocks){
    if(!o.dynamic)continue;
    const y=liftAt(s,o.id,run.time)*20.2;
    o.bottom=y-1;o.h=y+17.6;
    if(y>0&&!s[o.id]){
      s[o.id]=true;
      if(y<20)run.emit('machine',{action:'flood',id:o.id});
    }
  }
}
export function secondBerth(){
  const post={...station('tally','수위자','눈금 판독',-3.25,87.6),legend:'− 1',readout:'03:16',kind:'gauge'};
  const bell={...station('valve','취수관','배관 두드리기',7.2,-92.5,2.4),legend:'86',kind:'pipe',readout:'···'};
  const brass={...station('receipt','분실물 표찰','표찰 회수',-41.17,-21.21,2.13,.28*Math.PI),short:'표찰',legend:'인양'};
  const feed=carrier(7.48,25.33);
  const slip={id:'sluice',x:0,z:36,y:.2,passive:true};
  const east=soundingTrack('beam-e',0,35,'동편 들보'),west=soundingTrack('beam-w',-1,-33.5,'서편 들보');
  const cage={id:'cage',x:42.1,y:.546,height:.546,z:28.73,w:12.22,d:12.2,passive:true,name:'동편 승강대'};
  const oldGauge={...station('echo','역류계','반송 눈금 확인',-37,31.93,2.35,1.57),kind:'gauge',legend:'Δ',readout:'−.86'};
  const decks=[hull(0,108,112,59),hull(0,-112,115,62),
    hull(0,0,20,189),hull(-47,0,29,192),hull(47,0,29,192),
    hull(9.45,25.33,12.73,24.33),hull(-25,-16.66,38,10.1)];
  const blocks=[
    barrier('locker',34,101,19,12,15),barrier('pump',-35,98,14,21,9.24),
    barrier('sump',-28,-105,24,12,13),barrier('pipe-end',7.2,-101.4,14.8,8,11.3),
    barrier('blind',42,-91.4,13,21,27),barrier('stack',-49.2,19,11.7,16.4,28)
  ];
  const keys=[];
  for(const [name,sign,z] of gates){
    const id='lock-'+name;
    keys.push({...station(id,name+'번 수문',name+'번 수문 개방',sign*23.34,z+6.66,2.29,-sign*.6),
      seconds:.62,legend:name,kind:'wheel',readout:'↑'});
    decks.push(hull(0,z+4.91,108,21.31));
    blocks.push({...barrier(id,0,z,33.86,2.87,17.6),dynamic:true,bottom:-1});
    for(const s of [-1,1]){
      blocks.push(barrier('pier-'+id+s,s*24.3,z-1.1,14.8,11.8,34.1),
        barrier('dam-'+id+s,s*46,z,28.7,5.32,18.7));
    }
  }
  const [three,two,one]=keys;
  const plan={
    landscape:'sluice',inscription:'R　/　10 · 09 · 86',
    start:{x:-.31,z:123.5},limits:{x:57,z:129,ceiling:86},
    decks,blocks,sites:[post,...keys,bell,brass,feed,east,west,cage,slip,oldGauge],optional:brass,
    savedRoutes:{'5oovxs':[0,1,2,3,4,13,14,15,16,17,18,19]},
    checkpoints:[
      {id:'sling',beforeWave:'feedback',x:east.x,z:east.z,height:east.y+.31,yaw:-1.18,name:'동편 들보'},
      {...carrierSave(feed,5.15,34.32),beforeWave:'scour',name:'중앙 수문'}
    ],
    enemies:{
      spam:{...enemies.spam,name:'배수 감시기',hp:1025,stability:433},
      drone:{...enemies.drone,name:'부유체',hp:615,stability:348},
      loader:{...enemies.bulwark,hp:3205,stability:824,name:'준설 인양기'},
      bulwark:rivalSpec('준설대장 H–86','rival-dredge',11440,1480,[3,1,1.12,2,1.28],
        {speed:28,range:38,radius:3.31,center:3.22,hullScale:1.29,cooldown:[2.45,1.95]})
    },
    pilot(r,u,dt){
      if(u.id!=='foreman')return false;
      trackPilot(r,u,dt,dryDock);return true;
    },
    atStart:'a',
    steps:[
      control(post),delay(2.93,'수위 기록 전송','b'),
      wave('silt',[flight('rake-1','spam',18,64,3),flight('rake-2','spam',-20,69,2),flight('tern','drone',12.2,93.5,14)],'준설기 격파','c'),
      control(three,'d'),
      {kind:'approach',site:slip,label:'III번 수문 너머로 이동',pin:'상류',test:r=>r.actor.z<42.3},
      wave('backwash',[flight('riser','loader',4,20),flight('rake-4','spam',-28,33,8),
        flight('rake-5','spam',-11,17,9),flight('tern-4','drone',26,34,21),
        flight('tern-5','drone',-36,29,32)],'역류를 따라온 감시대 격파'),
      {kind:'stamp',site:cage,label:'동편 승강대에 착지',pin:'승강대',
        test(r,s,dt){
          const a=r.actor;
          s.siteAge=a.grounded&&Math.abs(a.y-cage.y)<.38&&Math.abs(a.x-cage.x)<5.78&&Math.abs(a.z-cage.z)<5.81?s.siteAge+dt:0;
          if(listening(a,east)||s.siteAge>.409){
            s.used.cage=r.time;
            r.emit('machine',{action:'flood',id:'cage'});
            return true;
          }
          return false;
        }},
      listen(east,'j'),
      wave('feedback',[flight('lookout','loader',-35,-37.84,62.4),flight('rake-6','spam',-9,25,56),
        flight('tern-6','drone',-22,-15,51),flight('tern-7','drone',31,-24,57),
        flight('tern-8','drone',41,41,64)],'철골 위 감시기 격파'),
      listen(west,'k'),
      control(oldGauge,'l'),
      wave('eddy',[flight('churn-a','drone',-15,29,33),flight('churn-b','drone',30,17,26),
        flight('churn-c','spam',-5.1,17,8),flight('churn-d','loader',19,-25,5)],'하류 신호를 따라온 준설대 격파'),
      {...reserveTender(feed,'dock'),onBreak:'e'},
      control(two),delay(3.22,'수문 인양','f'),
      wave('scour',[flight('foreman','bulwark',0,-33),flight('rake-3','spam',-15,-15,6),
        flight('tern-2','drone',17,-21,19),flight('tern-3','drone',-5.1,-38,17)],'준설대장 H–86 격파','g'),
      control(one),control(bell,'h'),
      {...delay(6.82,'응답 대기','i'),start(run,s){s.callAt=run.time+1.41;run.emit('machine',{action:'knock',id:'valve'});}}
    ],
    tide(stage){
      return -2.193+stage.blocks.reduce((h,o)=>o.dynamic?h+clamp((o.bottom+1)/20.2)*.536:h,0);
    },
    floor(stage){
      return -1.82+stage.blocks.reduce((f,o)=>o.dynamic?f+clamp((o.bottom+1)/20.2)*.413:f,0);
    },
    tick:locks,syncMoving:liftBridge,
    hint(r,s){
      if(s.step?.kind!=='stamp')return null;
      if(s.siteAge>0)return {text:s.step.site===cage?'잠금':'진동　'+Math.round(100*s.siteAge/.57)+'%',color:'#ffe6a8'};
      if(s.step.site===east&&rampY(s,r.time)<55.3&&r.actor.y>1&&Math.abs(r.actor.x-cage.x)<6.3&&Math.abs(r.actor.z-cage.z)<6.3)
        return {text:'승강 중　　↑　'+Math.round(Math.max(0,east.y-r.actor.y)*3)+' m',color:'#ffe6a8'};
      return null;
    }
  };
  return plan;
}
