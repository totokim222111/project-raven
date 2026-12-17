import {stageList} from '../content/stages.mjs';
import {bearing,center,clamp,distance,moveBody,sphereEntry,unit,wallEntry,wrap} from '../engine/space.mjs';
import {deployBits,qwenId,readPlayer} from './abyss-combat.mjs';
import {abyssEnemies} from './stage08.mjs';
import {arenaStage} from './arena-venue.mjs';

const source=stageList.find(stage=>stage.setting?.style==='tidal');
const boostCap=43.4,boostCost=21,bitCost=20;
const bitsName='바오 비트';

function boost(run,boss,yaw,kind,cue){
  if(run.time<(boss.qbAt??0)||boss.en<boostCost)return false;
  boss.en-=boostCost;
  const cooldown=1.28+run.random()*.72;
  boss.qbAt=run.time+cooldown;
  boss.qb={yaw,until:run.time+.34};
  run.emit('enemyBoost',{id:boss.id,pos:center(boss),dx:Math.sin(yaw),dz:-Math.cos(yaw)});
  run.emit('abyssEvade',{id:boss.id,kind,delay:cue&&run.time-cue.start,cooldown,en:boss.en});
  return true;
}

function move(run,boss,x,y,z,speed,dt){
  const d=unit(x,y,z),before={x:boss.x,y:boss.y,z:boss.z};
  boss.y=clamp(boss.y+d.y*speed*dt,0,run.stage.limits.ceiling-2*boss.center);
  moveBody(boss,d.x*speed,d.z*speed,dt,run.stage);
  boss.vx=(boss.x-before.x)/dt;boss.vy=(boss.y-before.y)/dt;boss.vz=(boss.z-before.z)/dt;
}

function aimRifle(run,boss,at){
  const a=run.actor,point=center(a),v=a.travelVelocity;
  const lead=at-run.time+distance(center(boss),point)/260*.55;
  boss.abyssAttack={kind:'rifle',at,index:0,point:{x:point.x+v.x*lead,y:point.y+v.y*lead,z:point.z+v.z*lead}};
  boss.attackWarningUntil=at;
  run.emit('counterAim',{id:boss.id,pos:center(boss)});
}

function fireRifle(run,boss,a,attack){
  const side=attack.index?2.6:-2.6,yaw=bearing(boss,a),from=center(boss),target=attack.point;
  from.x+=Math.cos(yaw)*side;from.z+=Math.sin(yaw)*side;
  const live=center(a),v=a.travelVelocity,lead=distance(from,live)/260*.68;
  const track=attack.index?.63:0;
  const d=unit(target.x+(live.x+v.x*lead-target.x)*track-from.x,
    target.y+(live.y+v.y*lead-target.y)*track-from.y,target.z+(live.z+v.z*lead-target.z)*track-from.z);
  const shot=run.shot('enemy',from,d,620,attack.index?393:476,290,195,'beam',a.id,0);
  shot.ownerId=boss.id;shot.color=0xffb357;
  run.emit('enemyFire',{id:boss.id,pos:from,dir:d,action:'beam'});
  if(++attack.index<2)attack.at+=.16;
  else boss.abyssAttack=null;
}

function fireBit(run,boss,a,attack){
  const from=attack.bits[attack.index],aim=attack.cross[attack.index];
  const hit=run.trace(from,aim,[],0);
  const contact=sphereEntry(from,aim,center(a),a.radius+.92)<Math.min(1,wallEntry(from,aim,run.stage));
  if(contact)run.hit(a,264,113,'enemy',center(a),1,'beam',from);
  run.emit('enemyRay',{id:boss.id,pos:from,end:hit.pos,diameter:.55,color:0xff9438,contact,action:'beam'});
  if(++attack.index<attack.bits.length)attack.at+=attack.kind==='allrange'?.09:.14;
  else boss.abyssAttack=null;
}

function pilot(run,boss,dt){
  const a=run.actor,t=run.time,yaw=bearing(boss,a),range=distance(center(boss),center(a));
  const urgent=boss.hp<=boss.maxHp*.5,attack=boss.abyssAttack;
  if(urgent&&boss.bossPhase===1){
    boss.bossPhase=2;
    run.emit('bossPhase',{id:boss.id,phase:2,pos:center(boss)});
  }
  boss.en=Math.min(boss.maxEn,boss.en+(urgent?10:13)*dt);
  boss.yaw=wrap(boss.yaw+clamp(wrap(yaw-boss.yaw),-4*dt,4*dt));
  if(boss.stagger||boss.recoil){boss.abyssAttack=boss.qb=null;return true;}

  const cue=boss.evadeCue;
  if(cue&&t>=cue.at){
    if(t-cue.start<=.30)boost(run,boss,yaw+cue.side*Math.PI/2,cue.kind,cue);
    boss.evadeCue=null;
  }
  if(boss.qb?.until>t){
    move(run,boss,Math.sin(boss.qb.yaw),0,-Math.cos(boss.qb.yaw),boostCap,dt);
  }else{
    const outside=range<43||range>84;
    boss.outsideAt=outside?(boss.outsideAt??t):null;
    if(outside&&t-boss.outsideAt>=.62&&boost(run,boss,yaw+(range<43?Math.PI:0),'range'))boss.outsideAt=null;
    const pull=clamp((range-60)*1.9,-36,40),side=Math.sin(t*.72+boss.seed)>0?23:-23;
    const height=clamp(a.y+8+Math.sin(t*.67+boss.seed)*7-boss.y,-15,15);
    move(run,boss,Math.sin(yaw)*pull+Math.cos(yaw)*side,height,-Math.cos(yaw)*pull+Math.sin(yaw)*side,30,dt);
  }

  if(attack&&t>=attack.at){
    if(attack.bits)fireBit(run,boss,a,attack);
    else if(attack.kind==='feint'){
      const cancelled=boost(run,boss,yaw+Math.PI/2,'feint');
      if(cancelled)boss.abyssAttack=null;
      else aimRifle(run,boss,t+.34);
      run.emit('abyssFeint',{id:boss.id,cancelled,delay:cancelled?0:.34});
    }else if(run.visible(boss,a))fireRifle(run,boss,a,attack);
    else boss.abyssAttack=null;
    return true;
  }
  if(attack||t<(boss.nextShot??1.0)||range>144||!run.visible(boss,a))return true;
  const turn=boss.attackIndex??0;
  boss.attackIndex=turn+1;
  if((turn%4===1||urgent&&!boss.openedAllrange)&&range<87&&boss.en>=bitCost){
    boss.en-=bitCost;
    deployBits(run,boss,a,'allrange');
    if(urgent)boss.openedAllrange=true;
    boss.nextShot=t+2.95;
  }else{
    aimRifle(run,boss,t+(turn%5===3?.30:.46));
    if(turn%5===3)boss.abyssAttack.kind='feint';
    boss.nextShot=t+(urgent?2.30:2.65);
  }
  return true;
}

function warning(run){
  const boss=run.bosses[0];
  if(!boss)return '';
  const en='EN '+Math.floor(boss.en)+'%';
  if(boss.stagger)return '보스 스태거 · '+en;
  return boss.abyssAttack?.bits?bitsName+' 포위망 · '+en:en;
}

export function qwenArena(entry,reward){
  const spec={...abyssEnemies.qwen,hp:entry.ap,stability:entry.acs,speed:boostCap,impactRecovery:225,weapons:[{name:bitsName}],
    guard:{frontCos:.62,upperSlope:.55,damage:.78,impact:.69}};
  const stage=arenaStage(entry,{id:'arena-qwen',grade:'A',episode:8,source,reward,spec,opponent:{id:qwenId,type:qwenId,altitude:2},
    mission:{pilot,warning,event:readPlayer,init(run){
      run.abyss={};
      Object.assign(run.units[0],{en:100,maxEn:100});
      run.actor.staggerDuration=Math.min(run.actor.staggerDuration,1.2);
    }}});
  return {...stage,bossSpeedCap:boostCap};
}
