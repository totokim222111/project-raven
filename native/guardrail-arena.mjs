import {enemies,stageList} from '../content/stages.mjs';
import {flyEnemy,updateVolley} from '../engine/enemy-flight.mjs';
import {center,wallEntry} from '../engine/space.mjs';
import {arenaStage} from './arena-venue.mjs';

const source=stageList.find(stage=>stage.setting?.style==='tidal');
const coreId='guardrail-core',prototype='crabby-prototype';
const crab={...enemies.drone,name:'크랩비 프로토타입',model:'field-1',hp:1950,stability:380,
  center:1.65,radius:2.1,speed:26,range:31,cycle:4.2,volley:{damage:80,impact:42,count:1,windup:.72,reach:81,speed:68}};

function deploy(run,core){
  const origin=center(core);
  const units=[-1,1].map((side,i)=>{
    const point={x:core.x+Math.cos(core.yaw)*side*10,y:core.y+5,z:core.z+Math.sin(core.yaw)*side*10};
    const home=wallEntry(origin,point,run.stage)===Infinity?point:{...origin,y:origin.y+5+i*3};
    return {id:prototype+'-'+i,type:prototype,x:home.x,z:home.z,altitude:home.y,home};
  });
  run.spawnFlight({id:'guardrail-deploy',units});
}

function pilot(run,core,dt){
  if(core.id!==coreId)return false;
  if(core.stagger>0)return true;
  if(core.bossMotion){run.updateBoss(core,dt);return true;}
  if(core.deployAt==null&&run.time>=5&&core.hp<=core.maxHp*.78){
    run.cancelPattern(core);
    core.deployAt=run.time+.85;
    core.shieldUntil=core.deployAt;
    core.aim=null;
    run.emit('counterAim',{id:core.id,pos:center(core)});
  }
  if(core.deployAt>run.time)return true;
  if(core.deployAt!=null&&!core.deployed){
    core.deployed=true;
    deploy(run,core);
  }
  flyEnemy(run,core,dt);
  if(run.time<6.4||core.aim)updateVolley(run,core,dt);
  else run.updateBoss(core,dt);
  return true;
}

export function guardrailArena(entry,reward){
  const spec={...enemies.spam,model:'bulwark',hullScale:1.48,manualPaint:0xe3ccb0,markerColor:0xfcb64f,
    hp:entry.ap,stability:entry.acs,center:4.7,radius:5.1,speed:31,range:40,cycle:3.7,impactRecovery:185,
    boss:{...enemies.amenWarden.boss,phases:[
      {at:1,rotation:['beam','rush'],recovery:1.18,opening:1.42},
      {at:.58,rotation:['rocket','beam','rush'],recovery:1.04,opening:1.66},
    ]},
    volley:{name:'가드레일 광선',damage:210,impact:130,count:2,interval:.21,windup:.82,reach:118,speed:125,ray:true}};
  return arenaStage(entry,{id:'arena-guardrail',grade:'EX',episode:7,source,reward,spec,
    opponent:{id:coreId,type:coreId,altitude:2},extras:{[prototype]:crab},mission:{pilot,
      warning:run=>run.units[0]?.deployAt>run.time?'크랩비 전개 예고':'',
      // HUD-DECLUTTER 2: the crab deployment notice stays on the glass (alert slot, state ink).
      hudAlert:run=>run.units[0]?.deployAt>run.time?{text:'크랩비 전개 예고',danger:false}:null}});
}
