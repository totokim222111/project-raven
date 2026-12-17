import {updateVolley} from './enemy-flight.mjs';
import {bearing,center,clamp,distance,horizontal,unit} from './space.mjs';
import {advanceFormations} from './formation-action.mjs';

export const friendly=u=>u.faction==='ally'||u.faction==='neutral';
export const targetable=u=>u.hp>0&&!u.departed&&!friendly(u);
export const freshStory=()=>({flags:{},waveTimes:{},dispatched:{},approached:{},grace:{},ending:null});
function flag(run,key){return !!run.story.flags[key];}
function set(run,key){
 if(flag(run,key))return false;
 run.story.flags[key]=true;run.emit('storyBeat',{key});return true;
}
function turn(run,key){if(set(run,key))run.radio('turn');}
function site(run,k){return run.stage.waves.find(w=>w.storyIndex===k);}
function first(run,k){return run.units.find(u=>u.id===site(run,k)?.allUnits[0]?.id);}
const dead=(r,id)=>r.priorDefeats.has(id)||r.units.some(u=>u.id===id&&u.hp<=0);
export function quotaReached(run,rule){return rule.ids.reduce((n,id)=>n+Number(dead(run,id)),0)>=rule.count;}
function scheduled(run,t){
 if(t.seconds!=null)return run.time>=t.seconds;
 if(t.wave)return run.time>=(run.story.waveTimes[t.wave]??Infinity)+(t.delay||0);
 if(t.defeated)return dead(run,t.defeated);
 if(t.quota)return quotaReached(run,t.quota);
 if(t.half){const u=run.units.find(u=>u.id===t.half);return u&&u.hp<=u.maxHp*.5;}
 return flag(run,t.story);
}
function supportBeam(run,from,target,name){
 const a=center(from),b=center(target);
 run.emit('enemyRay',{pos:a,end:b,diameter:1.9});run.emit('blast',{pos:b,size:5,radius:10,owner:'ally'});
 run.emit('supportShot',{name,pos:b});target.barrier=null;target.recovery=3.8;target.cool=3;
}
function station(run,n,dt,key,seconds=.7,range=8){
 const u=first(run,n);
 if(!u||u.hp<=0)return false;
 const near=distance(run.actor,u)<=range;
 run.story.grace[key]=near?(run.story.grace[key]||0)+dt:0;
 return run.story.grace[key]>=seconds;
}
function disperse(run,units){for(const u of units)if(u.hp>0){u.departed=true;u.aim=null;if(u.spec.boss)run.cancelPattern(u);}}
function quietField(run){
 disperse(run,run.units.filter(targetable));run.projectiles.length=0;run.hazards.length=0;run.targetId=null;run.hard=false;
}
function arrive(run,batch){
 run.story.dispatched[batch.id]=true;
 if(run.stage.episode===11&&batch.id.startsWith('winter-')){
  const p=run.actor,lim=run.stage.limits;
  // A pilot may defend any stretch of the withdrawal road. Distant waves intercept on the bearing of their authored approach.
  const entrants=batch.units.map((u,j)=>{
   if(Math.hypot(p.x-u.x,p.z-u.z)<180)return u;
   const heading=bearing(p,u)+(j%3-1)*.22,escort=u.faction==='ally',r=escort?15:105+j*9;
   for(const offset of [0,.48,-.48,.98,-.98,Math.PI]){
    const x=clamp(p.x+Math.sin(heading+offset)*r,-lim.x+9,lim.x-9),z=clamp(p.z-Math.cos(heading+offset)*r,-lim.z+9,lim.z-9);
    if(!run.stage.blocks.some(b=>Math.abs(x-b.x)<b.w/2+6&&Math.abs(z-b.z)<b.d/2+6))return {...u,x,z,altitude:Math.min(lim.ceiling-6,Math.max(escort?6:12,u.altitude??0,p.y+4))};
   }
   return u;
  });
  run.spawnFlight({...batch,units:entrants});return;
 }
 run.spawnFlight(batch);
}
export function campaignStep(run,dt){
 const n=run.stage.episode,st=run.story,current=run.sector,k=current?.storyIndex;
 for(const batch of run.stage.scheduled)if(!st.dispatched[batch.id]&&scheduled(run,batch.trigger)){
   arrive(run,batch);
   if(batch.id==='split'){turn(run,'ship-split');run.radio('boss');}
   if(batch.id==='reverse'){turn(run,'reverse');run.radio('boss');disperse(run,run.units.filter(u=>site(run,3).quota.ids.includes(u.id)));}

 }
 advanceFormations(run);
 if(n===3){
  if(run.time-(st.waveTimes[run.stage.waves[0].id]??Infinity)>=380)st.failure='색인탑 봉쇄 · 구조 제한시간 초과';
  if(run.zones.has('branch-0-0')&&set(run,'claude-link'))run.radio('turn');
  if(run.units.find(u=>u.id==='claude')?.hp===0)st.failure='클로드 기체 신호 소실';
 }else if(n===4){
  const rival=first(run,3);
  if(rival?.hp===0)set(run,'toll-resolved');
  if(rival?.hp>0&&k===3&&horizontal(run.actor,current.site)<17&&set(run,'grok-joined')){rival.faction='ally';rival.station=null;set(run,'toll-resolved');run.cancelPattern(rival);run.radio('turn');}
 }else if(n===6){
  const queen=first(run,3);
  if(queen?.hp===0&&['player','ally'].includes(queen.lastHit)&&!dead(run,site(run,4).allUnits[0].id))set(run,'qwen-joined');
 }else if(n===7){
  if(run.units.find(u=>u.id==='sonnet')?.hp===0)st.failure='연구소 방어 실패 · 소네트 격파';
  const sister=run.units.find(u=>u.id==='sister-relay'),sonnet=run.units.find(u=>u.id==='sonnet');
  if(sonnet?.hp>0&&run.zones.has('branch-0-0')){
   if(run.frame.id==='opus'||sister?.hp>0&&distance(sister,sonnet)<=7){if(set(run,'sonnet-link'))run.radio('turn');}
   else if(sister?.hp>0&&!sister.track&&!flag(run,'sonnet-link')){
    sister.track={speed:17,points:[[sister.x,sister.z,sister.y],[sonnet.x-3,sonnet.z+1,sonnet.y]]};
   }
  }
 }else if(n===8){
  const pod=first(run,2);
  if(station(run,2,dt,'pod-choice',1.4,6)&&set(run,'pod-consent')){pod.departed=true;run.radio('turn');}
 }else if(n===11){
  const winter=Math.min(5,1+Math.floor(run.time/36));
  if(winter>1&&set(run,'winter-'+winter)){
    run.radio(winter===5?'boss':winter===2?'turn':'winter'+winter);
    if(winter>=4){
      const a=run.actor,mark={x:a.x+a.vx*.45,y:a.y,z:a.z+a.vz*.45};
      run.emit('counterAim',{id:'ice-sighting',pos:{x:mark.x,y:run.stage.limits.ceiling,z:mark.z}});
      run.hazards.push({id:++run.serial,ownerId:'ice-sighting',kind:'laser',pos:{...mark,y:run.stage.limits.ceiling},end:{...mark,y:0},age:-2.2,life:.38,radius:3.6,impact:220,damage:780,hit:new Set()});
    }
    const p=run.actor,shelter=run.stage.blocks.some(b=>Math.abs(b.x-p.x)<b.w/2+19&&Math.abs(b.z-p.z)<b.d/2+19);
    if(!shelter){run.hit(p,440,140,'weather',center(p));}
  }
  if(run.units.find(u=>u.id==='escort')?.hp===0)st.failure='견인 편대 신호 소실';
 }else if(n===12){
  if(station(run,2,dt,'gpi',.45,6))turn(run,'resonance-gpi');
  if(flag(run,'resonance-gpi')&&station(run,4,dt,'claude',.45,6))turn(run,'resonance-claude');
  if(first(run,2)?.hp===0)st.failure='지피 관측기 격파';
 }else if(n===14){
  if(k===4&&horizontal(run.actor,current.site)<=18&&set(run,'symphony')){
   const boss=first(run,5),ally=first(run,3);
   if(boss){supportBeam(run,ally??run.actor,boss,'아키텍처 심포니');run.radio('boss');}
   run.radio('turn');
  }
 }else if(n===15){
  const mask=first(run,3),abyss=first(run,4),core=first(run,5);
  if(mask?.hp===0&&set(run,'honesty'))run.radio('turn');
  if(abyss?.hp===0&&set(run,'harmless')){quietField(run);run.radio('silence');}
  if(core&&distance(run.actor,core)<=6&&run.storyInput&&set(run,'contact')){st.contactAt=run.time;run.radio('returnSignal');}
  if(st.contactAt!=null&&run.time-st.contactAt>=3.2)set(run,'home-channel');
 }
 if(n!==11&&n!==12&&n!==14&&n!==15&&k===2&&n!==4&&n!==5&&n!==13&&set(run,'mid-call'))run.radio('turn');
}
export function onStoryArrival(run,wave){
 run.story.waveTimes[wave.id]=run.time;
 advanceFormations(run);
 const n=run.stage.episode;
 if(n===15&&wave.storyIndex===3||n===14&&wave.storyIndex===1)run.radio('boss');
 if(n===8&&wave.storyIndex===2)run.radio('choice');
 if(n===12&&[2,4].includes(wave.storyIndex))run.radio('sync'+wave.storyIndex);
 if(n===15&&[3,4,5].includes(wave.storyIndex)&&wave.allUnits[0])run.story.picoId='pico'; // one story identity across three physical hulls
}
export function campaignDamage(run,u,by,damage){
 if(u.departed||u.spec?.relay)return 0;
 if(u.barrier){
   if(u.barrier==='horizon'&&by==='player'&&flag(run,'resonance-claude')){
     if(set(run,'horizon')){supportBeam(run,first(run,4)??run.actor,u,'컨텍스트 호라이즌');run.radio('turn');}
   }
   return 0;
 }
 if(u.faction==='neutral'&&u.spec?.model==='rival-core')return 0;
 u.lastHit=by;return damage;
}
function along(run,u,dt){
 const tr=u.track,points=tr.points,index=u.trackIndex??1,to=points[index];
 if(!to)return false;
 const dx=to[0]-u.x,dy=to[2]-u.y,dz=to[1]-u.z,d=Math.hypot(dx,dy,dz);
 const speed=Math.min(tr.speed,d/Math.max(dt,.00001)),v=unit(dx,dy,dz);
 u.vx=v.x*speed;u.vy=v.y*speed;u.vz=v.z*speed;u.x+=u.vx*dt;u.y+=u.vy*dt;u.z+=u.vz*dt;
 u.yaw=bearing(u,{x:to[0],z:to[1]});
 if(d<=Math.max(1,tr.speed*dt+.01)){
  if(index<points.length-1)u.trackIndex=index+1;
  else if(tr.loop)u.trackIndex=1;
  else if(u.faction==='delivery')run.story.failure='배달 드론이 연구소에 도착했다';
  else u.track=null;
 }
 return true;
}
function supportFire(run,u,target,dt,owner){
 u.supportCool=(u.supportCool??1.5)-dt;
 if(!target||u.supportCool>0||!run.visible(u,target))return;
 const origin=center(u),at=center(target),v=unit(at.x-origin.x,at.y-origin.y,at.z-origin.z);
 const ally=owner==='ally',shot=run.shot(owner,origin,v,85,ally?156:185,55,146,'enemy',target.id,0);
 shot.ownerId=u.id;u.supportCool=ally?2.2:2.9;u.yaw=bearing(u,target);u.flash=.13;
 run.emit('enemyFire',{id:u.id,pos:origin,dir:v,action:'rapid'});
}
export function campaignPilot(run,u,dt){
 if(u.forkUntil&&run.time>=u.forkUntil){u.departed=true;u.aim=null;}
 if(u.departed)return true;
 if(u.track&&u.faction!=='third'){
  if(u.track.loop&&u.faction==='enemy'){
   if(u.spec.boss){
    if(u.stagger>0||u.recoil>0){u.vx=u.vy=u.vz=0;return true;}
    run.updateBoss(u,dt);
    if(u.pattern){u.yaw=u.castYaw;u.vx=u.vy=u.vz=0;return true;}
   }else if(u.stagger<=0)updateVolley(run,u,dt);
  }
  return along(run,u,dt);
 }
 if(u.faction==='third'){
  const whale=first(run,4);
  const committed=u.pattern||u.bossMotion;
  if(u.track&&!committed&&(!whale||distance(u,whale)>135))return along(run,u,dt);
  if(whale&&whale.hp>0&&(distance(u,whale)<170||committed)){
   if(!u.spec.boss)supportFire(run,u,whale,dt,'third');
   else if(u.stagger<=0&&u.recoil<=0){
    u.rivalId=whale.id;u.yaw=bearing(u,whale);u.vx=u.vy=u.vz=0;run.updateBoss(u,dt);
   }
   return true;
  }
  if(!u.track)return true;
 }
 if(!friendly(u))return false;
 if(u.spec.relay)return true;
 if(u.escort){
  const p=run.actor,dir=unit(p.x+12-u.x,p.y+9-u.y,p.z+11-u.z);
  const speed=Math.min(101,distance(p,u)*1.3);
  u.vx=dir.x*speed;u.vy=dir.y*speed;u.vz=dir.z*speed;u.x+=u.vx*dt;u.y+=u.vy*dt;u.z+=u.vz*dt;
 }
 if(u.faction==='ally'){
  if(u.id==='claude'&&(!flag(run,'claude-link')||(u.supportCount??0)>=6))return true;
  const foe=run.units.find(e=>targetable(e)&&distance(e,u)<108);
  const before=u.supportCool;supportFire(run,u,foe,dt,'ally');
  if(u.supportCool>0&&u.supportCool>before&&u.id==='claude'&&(u.supportCount=(u.supportCount??0)+1)>=6)u.departed=true;
 }
 return true;
}
export function campaignObjective(run){
 const n=run.stage.episode,k=run.sector?.storyIndex,s=run.story;
 if(!s)return '';
 if(n===11)return '철수까지 '+Math.max(0,Math.ceil(180-run.time))+'초 · 견인 편대 보호';
 if(n===3&&s.waveTimes[run.stage.waves[0].id]!=null)return '구조 제한 '+Math.max(0,Math.ceil(380-run.time+s.waveTimes[run.stage.waves[0].id]))+'초';
 if(n===4&&k===3&&!s.flags['toll-resolved'])return '그록 생존 중 톨게이트 통과 · 또는 결투';
 if(n===8&&k===2&&!s.flags['pod-consent'])return '포드 6m 내에서 1.4초 대기 · 오히려 좋아! / 동쪽 통관로로 우회';
 if(n===12&&(k===2||k===4)&&!s.flags[k===2?'resonance-gpi':'resonance-claude'])return (k===2?'지피':'클로드')+' 관측기 곁에 접근해 주파수 동기화';
 if(n===12&&k===5&&!s.flags.horizon)return '장벽을 사격해 컨텍스트 호라이즌 유도';
 if(n===13&&k===3&&!s.flags.reverse)return '라이벌 네 기 중 두 기 격파';
 if(n===15&&s.flags.contact)return '회선 연결 · 귀환 신호 수신';
 if(n===15&&s.flags.harmless)return '코어 6m 안에서 주 무장 입력 · 마지막 교신';
 return '';
}

