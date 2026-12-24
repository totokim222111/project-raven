// Return Line · shared objectives for the final crossings.
// Stage objects are shared by previews. All mutable mission state belongs to the sortie.
import {barrier,flight,hull,station,wave,control,delay,gap} from './routing.mjs';
import {watchFrames} from './channel-watch.mjs';
import {carrier,carrierSave,rendezvous} from './carrier.mjs';
import {decisionOpen,resolveEndingRoute} from './profile.mjs';
import {clearWay,rivalSpec,trackPilot} from './rival-flight.mjs';
import {enemies} from '../content/stages.mjs';
import {bearing,center,clamp,distance,displayMeters} from '../engine/space.mjs';
import {harbormaster} from './hidden-arena.mjs';
import {duel,giantHp,placeCast,interceptPilot,titanTick,titanHit,titanDamage} from './closed-loop.mjs';
import {makeShelf} from './leviathan-bed.mjs';
import {wormAnchor,sounderPose,tension,hullContact,coreExposure} from './sounder.mjs';

const routes={frontier:'f',sovereign:'s','true-agi':'t','act4-frontier':'f','act4-sovereign':'s','act4-doseon-scan':'t'};
const alive=u=>u&&u.hp>0&&!u.departed;
const unit=(r,id)=>r.units.find(u=>u.id===id);
const ally=(id,type,x,z,h=18)=>({...flight(id,type,x,z,h),faction:'ally'});
const escortRange=47,interlock=18;
const stamp=t=>Math.max(0,Math.ceil(t))+'초';
const friendlyMark={color:0x5eead4};
const lockMark={color:0xffb055,height:10},dangerMark={color:0xff6a49,height:15};
const raidMark={color:0xff9651};
const clearRaid=r=>{for(const u of r.units)if(alive(u)&&u.faction!=='ally')u.departed=true;};
const cast={
  neon:['제미니 · 구글 네온','rival-gem-neon',21800,4],
  mythos:['클로드 · 미토스','rival-claude-mythos',31500,5],
  llama:['라마 · 오픈 소버린','rival-llama',21500,4],
  qwen:['퀜 · 청해','rival-qwen',15300,3],
  grok:['그록 · 국경선','rival-grok',17200,4],
  deep:['딥시크 · 청해 기원','rival-deepseek',21000,4],
  astra:['GPT · 아스트라 6.3','rival-gpt-astra63',28000,5],
  exa:['엑사원 · 방주','rival-exaone-elysion',18600,4],
  jepa:['제파 · C-04','rival-jepa',38300,5],
  prime:['도선 · DOSEON-PRIME','rival-doseon-prime',48500,5]
};
const aceSpecs=Object.fromEntries(Object.entries(cast).flatMap(([id,[name,model,hp,tier]])=>[
  [id,rivalSpec(name,model,hp,1700+tier*220,[tier,1,tier===5?1.52:1.35,2,tier===5?1.58:1.39],{
    range:id==='grok'?31:49,speed:id==='mythos'?34:id==='neon'?31:23+tier*2,
    ...(['mythos','jepa'].includes(id)?{staggerDuration:1.3,impactRecovery:330}:{}),
    style:id,cooldown:id==='mythos'?[1.12,.88]:id==='neon'?[1.18,.91]:[1.77,1.36]})],
  ['support-'+id,{...enemies.drone,name,model,hp:23000,center:4.3,radius:4,speed:25,boss:null}]
]));
const fixture=(name,hp,r=4.1)=>({...enemies.bulwark,model:'bulwark',name,hp,radius:r,center:r,stability:9999,speed:0,boss:null});
const prime=harbormaster();
const targets={
  prime:prime.spec,
  astral:duel.spec,
  castCore:{...fixture('공석 · 동력 코어',giantHp,11.5),guard:null,fieldModel:true,giant:true,boss:{patterns:{},phases:[{at:1,rotation:[]}]}},
  castAxle:{...fixture('공석 · 무릎 구동축',12800,7.5),guard:null,fieldModel:true},
  castHead:{...fixture('공석 · 두부 센서',giantHp,7.3),guard:null,fieldModel:true},
  inspector:{...enemies.spam,name:'수송탑 검표원',hp:15400,stability:1820},
  observer:fixture('도선 · 선행 관측기',18200,5.3),
  relay:fixture('회선 접속함',4800),witness:fixture('SSI · 증인기',8600),
  lifeboat:fixture('구난 수송정',8400),runner:{...enemies.courier,name:'회송 관제정',hp:6800,speed:0,radius:3.6},
  emitter:fixture('위상 고리',5600),battery:{...enemies.bulwark,name:'중계 포대',hp:7200},
  shell:{...fixture('C-03 · 외피 걸쇠',6900,11.2),fieldModel:true},
  heart:{...fixture('리바이어던 · 심장',31700,21.2),fieldModel:true,giant:true,boss:{patterns:{},phases:[{at:1,rotation:[]}]}},
  flagship:{...fixture('라마 본함 · 함교',22000,7),name:'오픈 소버린 · 함교'}
};
const lanePositions=[[-35,32],[35,32],[-35,-33],[35,-33]];
const spawnPoints=[[-69,-62],[69,-62],[-75,57],[75,57],[0,-85],[0,79]];
function support(r,id,i){
  const name='wing-'+id;
  if(!unit(r,name))r.spawnFlight({id:name,units:[ally(name,'support-'+id,i%2?32:-32,52-17*i,19+i*4)]});
}
function pulse(r,u,target,amount){
  const origin=center(u),to=center(target),d=Math.max(1,distance(origin,to));
  r.shot('player',origin,{x:(to.x-origin.x)/d,y:(to.y-origin.y)/d,z:(to.z-origin.z)/d},118,amount,95,220,'plasma',target.id,0,2.2,{kind:'plasma',name:'공명 지원'});
}
// Two piloting channels share a firing solution. The escort can jam the
// uplink. Breaking either contact or staggering the caller cancels the shot.
function formation(r,s,types){
  const [source,relay]=types.map(type=>r.units.find(u=>u.type===type&&alive(u)));
  if(!source||!relay||source.inbound||relay.inbound||source.stagger>0||relay.stagger>0||
     (s.log.rescue==='port'&&r.units.some(u=>u.type.startsWith('support-')&&alive(u)))){
    s.linkFire=null;return;
  }
  const t=r.time,a=r.actor;
  if(!s.linkFire){
    if(s.elapsed<3||t<(s.retryLink??0)||!r.visible(source,a))return;
    s.linkFire={id:source.id,at:t+1.45,point:center(a)};
    s.retryLink=t+6.8;
    r.emit('warning',{id:source.id,kind:'laser',name:'함대 연동광',pos:center(source),windup:1.45,
      announcedDamage:2700,aimFreeze:.38,arsenal:true});
  }
  const {at,point}=s.linkFire,lead=at-t;
  if(lead>.38){
    const v=a.travelVelocity;
    point.x=a.x+v.x*.30;point.y=a.y+a.center+v.y*.30;point.z=a.z+v.z*.30;
  }
  if(lead>0)return;
  s.linkFire=null;
  const origin=center(source),span=Math.max(.01,distance(origin,point));
  const dir={x:(point.x-origin.x)/span,y:(point.y-origin.y)/span,z:(point.z-origin.z)/span};
  const end={x:origin.x+dir.x*265,y:origin.y+dir.y*265,z:origin.z+dir.z*265};
  const hit=r.trace(origin,end,[a],1.93,'enemy');
  if(hit.body)r.hit(hit.body,2700,460,'enemy',hit.pos,1,'beam',origin,{},source.id);
  r.emit('bossArsenalFire',{id:source.id,kind:'laser',name:'함대 연동광',pos:origin,phase:1,lanes:1});
  r.emit('enemyRay',{id:source.id,pos:origin,end:hit.pos,hit:!!hit.body,dir,diameter:2.02});
  r.emit('enemyFire',{id:source.id,pos:origin,dir,action:'beam'});
}
function pilot(r,u,dt){
  const s=r.route,t=r.time;
  if(r.stage.episode===28&&interceptPilot(r,u,dt))return true;
  if(u.type==='shell'||u.type==='heart'){
    const core=u.type==='heart',exposure=core?coreExposure(t-s.since):1;
    if(core)u.untargetable=exposure<.66;
    const h=wormAnchor(t,core?0:Number(u.id.at(-1)),tension(s,t),exposure);
    u.yaw=Math.atan2(h.dir.x,-h.dir.z);
    u.x=h.x;u.y=h.y-u.center;u.z=h.z;u.vx=u.vy=u.vz=0;
    if(core&&t>=(u.nextPulse??0)){
      u.nextPulse=t+7;r.spawnFlight({id:'wake-'+s.wake,units:[flight('wake-'+s.wake++,'drone',u.x,8,20)]});
    }
    return true;
  }
  if(u.type.startsWith('support-')){
    const wing=u.type.slice(8);
    if(s.log.rescue==='starboard'&&(wing==='neon'||wing==='deep')){
      // Leave through the seaward boundary in view of the pilot.
      u.vx=24;u.vz=-17;u.vy=8;u.yaw=Math.atan2(u.vx,-u.vz);
      u.x+=u.vx*dt;u.y+=u.vy*dt;u.z+=u.vz*dt;
      if(u.x>124||u.y>91)u.departed=true;
      return true;
    }
    const target=r.units.filter(v=>alive(v)&&v.faction!=='ally'&&!v.untargetable&&v.type!=='witness'&&v.type!=='runner')
      .sort((a,b)=>gap(a,r.actor)-gap(b,r.actor))[0];
    const pivot=target??r.actor,theta=t*.39+['astra','neon','mythos','jepa','deep','grok','llama'].indexOf(wing)*2.4;
    u.vx=clamp((pivot.x+42*Math.cos(theta)-u.x)*1.55,-27,27);
    u.vz=clamp((pivot.z+42*Math.sin(theta)-u.z)*1.55,-27,27);
    const way=clearWay(r,u,27+Math.cos(theta)*6,{aside:false});u.vx*=way.hold;u.vz*=way.hold;
    u.x=clamp(u.x+dt*u.vx,-91,91);u.z=clamp(u.z+dt*u.vz,-103,103);
    u.y+=clamp((way.y-u.y)*3,-17,17)*dt;u.yaw=bearing(u,pivot);
    if(target&&t>=(u.nextSupport??0)&&gap(u,target)<100){
      u.nextSupport=t+3.25;pulse(r,u,target,wing==='astra'?450:240);
    }
    return true;
  }
  if(cast[u.type]){
    const fierce=u.hp<u.maxHp*.48,side=u.flight.side;
    if(u.type!=='prime')trackPilot(r,u,dt,{x:side*14,z:-15,width:126,depth:141,orbit:fierce?1.43:.94,
      height:u.type==='prime'?24:13,amplitude:fierce?10:6,rate:1.21,intro:.75});
    if(u.type==='prime'&&fierce&&!s.recalled){
      s.recalled=true;
      r.spawnFlight({id:'recall',units:[flight('recall-l','bulwark',-43,-57,12),flight('recall-r','bulwark',43,-57,12)]});
      s.flash={text:'도선 · 회수 대행기 2기 접속',until:t+3};
    }
    return u.type==='prime'?prime.pilot(r,u,dt):true;
  }
  if(['relay','witness','observer','emitter','flagship','lifeboat','runner'].includes(u.type)){
    u.vx=u.vz=u.vy=0;
    if(u.type==='runner'){
      u.z=56-s.elapsed*3.35;u.x=26*Math.sin(s.elapsed*.18);u.y=16+5*Math.sin(s.elapsed*.38);
    }else if(u.type==='lifeboat'){
      if(gap(r.actor,u)<escortRange)s.distance=Math.min(142,s.distance+dt*1.7);
      u.z=69-s.distance;u.x=16*Math.sin(s.distance*.065);u.y=8;
    }
    return true;
  }
  if(!u.id.startsWith('cut-'))return false;
  // The gunship engages the pilot while its cutters converge on the relay.
  if(u.type==='keeper'||u.type==='marshal')return false;
  const target=unit(r,u.guardId??(u.guardId=s.guards[Number(u.id.split('-').at(-1))%s.guards.length]));
  if(!alive(target)||gap(u,r.actor)<21){
    // Closing in draws the cutter off the cable before it fires.
    u.cutLock=null;return false;
  }
  const d=gap(u,target);u.yaw=bearing(u,target);
  const v=d>13?(s.step.express&&u.type==='spam'?17:10.5):0;
  u.vx=Math.sin(u.yaw)*v;u.vz=-Math.cos(u.yaw)*v;
  if(t>=(u.wayAt??0)){u.wayAt=t+.1;u.way=clearWay(r,u,Math.min(24,8+d*.18));}
  u.bend=(u.bend??0)+(u.way.bend-(u.bend??0))*Math.min(1,dt*5);
  u.hold=(u.hold??1)+(u.way.hold-(u.hold??1))*Math.min(1,dt*12);
  const heading=u.yaw+u.bend,pace=v*u.hold;u.vx=Math.sin(heading)*pace;u.vz=-Math.cos(heading)*pace;u.x+=u.vx*dt;u.z+=u.vz*dt;
  u.y+=clamp((u.way.y-u.y)*3,-16,16)*dt;
  if(d>=23||u.stagger>0||u.recoil>0){u.cutLock=null;return true;}
  if(t<(u.cutAt??0))return true;
  if(!u.cutLock){u.cutLock=t+.94;return true;}
  if(t<u.cutLock)return true;
  u.cutAt=t+1.76;u.cutLock=null;
  // Use the same swept collisions as ordinary enemy shots. A pilot, the
  // escort or a pier can take the hit before it gets to the marked relay.
  const from=center(u),to=center(target),length=Math.max(.001,distance(from,to));
  const dir={x:(to.x-from.x)/length,y:(to.y-from.y)/length,z:(to.z-from.z)/length};
  const pulseDamage=u.type==='drone'?118:225;
  const shot=r.shot('enemy',from,dir,52,s.step.express||r.stage.episode===24?Math.round(pulseDamage*.78):pulseDamage,48,45,'pulse',target.id,0,0,{name:'회선 절단 펄스',kind:'pulse'});
  shot.ownerId=u.id;shot.guardTarget=target.id;
  r.emit('enemyFire',{id:u.id,pos:from,dir,action:'pulse'});
  return true;
}
function defendTick(r,s,step){
  if(!s.guards?.length)return;
  const targets=s.guards.map(id=>unit(r,id));
  if(targets.some(v=>!alive(v))){s.fail(step.loss);return;}
  let focus=null;
  for(const source of r.units){
    if(!source.cutLock||!alive(source)||source.stagger>0||source.departing)continue;
    if(!focus||source.cutLock<focus.cutLock)focus=source;
  }
  s.threat=focus;
  // An intact relay advances the lift as soon as a lane is clear. There
  // are only as many raids as in the original crossing. Holding the relay
  // at close range saves more time, hunting down cutters changes the flank.
  const clock=s.elapsed+(s.savedTime??0);
  if(step.express&&s.batch&&s.elapsed>=s.checkRaid){
    s.checkRaid=s.elapsed+.15;
    const present=r.units.some(u=>u.id.startsWith('cut-')&&alive(u)&&!u.departing);
    if(!present&&s.resolved<s.batch){
      s.resolved=s.batch;
      const near=targets.some(v=>distance(center(v),center(r.actor))<24);
      const delay=near?1.25:2.8;
      const saved=Math.max(0,s.nextRaid-s.elapsed-delay);
      s.savedTime+=saved;s.nextRaid-=saved;
      s.flash={text:near?'직결 완료 · 다음 접안':'회선 확보 · 다음 편대 접근',until:r.time+1.15};
    }
  }
  if(s.elapsed>=s.nextRaid&&clock<step.duration-5){
    const batch=s.batch++,limit=targets.length===4?4:3,units=[];
    for(let i=0;i<limit;i++){
      const idx=batch*limit+i;
      const [x,z]=spawnPoints[(idx+batch+(step.express&&batch%2?1:0))%spawnPoints.length];
      const high=step.express&&i===1&&batch%2===1;
      const screen=i===0&&(step.express||step.escort&&(r.stage.episode===24||r.stage.episode===26));
      const type=screen?(batch%3===2?'marshal':'keeper'):high||i===2&&batch%2?'spam':'drone';
      units.push(flight('cut-'+s.index+'-'+idx,type,x,z,high?39:11+(idx%3)*6));
    }
    s.checkRaid=s.elapsed+.86;
    s.nextRaid=s.elapsed+(step.escort?(r.stage.episode===26||r.stage.episode===24?12:17):14);
    r.spawnFlight({id:'raid-'+s.index+'-'+batch,units});
  }
}
// The pulse travels across the deck at the same radius as the visible wave.
// Jump over the front or land on a raised structure. Each front hits at most once.
function tidalFront(r,s,step){
  const exposed=step.units?.some(unit=>unit.type==='heart');
  const active=exposed||step.units?.some(unit=>unit.type==='shell');
  if(!active){s.surge=null;return;}
  if(!s.surge||r.time>s.surge.at+(exposed?9:13)){
    const origin=wormAnchor(r.time,0);
    s.surge={x:origin.x,z:origin.z,y:.1,at:r.time+2,radius:0,crossed:false};
  }
  const wave=s.surge;
  if(r.time<wave.at)return;
  wave.radius=(r.time-wave.at)*34;
  if(wave.crossed||gap(wave,r.actor)>wave.radius+1.25)return;
  wave.crossed=true;
  if(r.actor.y>5.5||r.actor.qb>0)return;
  r.hit(r.actor,exposed?1130:780,390,'enemy',center(r.actor),1,'ring',wave,{},'c03-core');
}
export function passage(d,script){
  const n=d.number;
  const map=(branch)=>d.routes?.[branch]??d.branches?.find(b=>b.id===branch)??d;
  const resolveBranch=(r,record)=>{
    const approach=record?.anchor?.id;
    if(n===23&&approach==='approach-sea-23-f3')return 'act4-frontier';
    if(n===23&&approach==='approach-sea-23-s4')return 'act4-sovereign';
    const p=r.campaignProfile??{};
    if(n>=24)return resolveEndingRoute(p);
    if(n!==23)return null;
    const pick=r.branch??p.altBranchesCleared?.find(v=>v.startsWith('act4-'));
    return d.branches.some(b=>b.id===pick)&&decisionOpen(p,pick)?pick:'act4-frontier';
  };
  const sites=[],tender=carrier(n===29?-19:0,16),optional=station('relic','유실물','항해 기록 회수',-49,56);
  const berth=[[-34,36],[37,15],[-36,-35],[34,-54],[0,-78],[0,22],[0,61]];
  // The two live contactors sit on top of the raised service platforms.
  const platforms=n===25?[[2,13],[3,24]].map(([i,h])=>{
    const [x,z]=berth[i];
    return {...barrier('rail-'+i,x,z+2,18,19,h),index:i};
  }):[];
  const annotations=['좌현 송전반','우현 통신기','봉인 기록함','회송 단말기','출항 잠금쇠','중앙 분전반','승선 발판'];
  const consoles=berth.map(([x,z],i)=>station('tap-'+i,annotations[i],annotations[i]+' 접속',x,z));
  for(const p of platforms){
    const site=consoles[p.index];
    site.y=site.height=p.h+2.55;
  }
  const checkpoints=[];
  const register=o=>{if(!sites.includes(o))sites.push(o);return o;};
  const combos=d.routes?Object.keys(d.routes):d.branches?.map(v=>v.id)??['common'];
  const sets=new Map(),used=new Set();
  if(n===28){used.add('support-astra');used.add('castAxle');}
  for(const branch of combos){
    const prefix=routes[branch]??'';
    let seq=0;
    const radio=letter=>letter?prefix+letter:null;
    const label=map(branch);
    function tap(i,action,line,clock=0){
      const site=register(consoles[i]);
      return {...control(site,radio(line)),label:action,pin:action,
        ...(site.y>10?{hint:()=>({text:'상부 접점　·　갑판 위 '+displayMeters(site.y-2.55)+'m',color:'#b5e0ef'})}:{}),
        start(r,s){if(clock)s.deadline=r.time+clock;},
        perform(r,s){if(i===4)s.deadline=null;}};
    }
    // The two real stations use the same hit test and hand ray as a normal tap.
    // Keep the decision on the sortie. Stage definitions are shared by previews.
    function fork(key,title,left,right,line){
      const ports=[left,right].map(([i,verb])=>tap(i,verb).site);
      const names=[left[1],right[1]];
      return {...control(ports[0],radio(line)),label:title,choices:()=>ports,
        choiceName:o=>names[ports.indexOf(o)],
        hint:()=>({text:'좌현 · '+names[0]+'　/　우현 · '+names[1],color:'#b5e0ef'}),
        perform(r,s,o){
          const pick=ports.indexOf(o);
          if(pick<0)return false;
          s.log[key]=pick?'starboard':'port';
          r.zones.add(key+'-'+s.log[key]);
          s.flash={text:names[pick],until:r.time+3};
        }};
    }
    function battle(title,types,line,allies=[],special={}){
      const id='sea-'+n+'-'+prefix+seq++;
      for(const type of types)used.add(type);
      for(const v of allies)used.add('support-'+v);
      const units=types.map((type,i)=>{
        const [x,z]=[[-31,-32],[32,-52],[0,-67],[48,9],[-48,6],[0,50]][i%6];
        const u=flight(id+'-'+i,type,types.length===1?0:x,z,cast[type]?18:type==='battery'?0:12+(i%3)*4);
        if(n===25){
          // The first two approach lanes now cross live platforms.
          if(i<2)u.altitude=platforms[i].h+9;
          if(type==='emitter'||type==='observer')Object.assign(u,
            [{x:-42,z:-12,altitude:17},{x:34,z:-19,altitude:12},{x:2,z:-50,altitude:14}][i]);
        }
        if(n===25&&type==='inspector')Object.assign(u,{x:i?28:-28,z:i?-32:-8,altitude:i?36:19});
        if(n===28)placeCast(u);
        if(type==='prime')u.id='doseon-prime';
        if(type==='runner')Object.assign(u,{x:0,z:56,altitude:15});
        if(type==='heart'||type==='shell'){
          u.id=type==='heart'?'c03-core':'clasp-'+(i+1);
          const h=wormAnchor(0,type==='heart'?0:i+1);
          Object.assign(u,{x:h.x,z:h.z,altitude:h.y-targets[type].center});
        }
        if(type==='flagship')Object.assign(u,{x:0,z:-66,altitude:8});
        return u;
      });
      return {...wave(id,units,title,radio(line)),...special,
        start(r,s){allies.forEach((a,i)=>support(r,a,i));s.deadline=null;special.start?.(r,s);}};
    }
    function watch(title,duration,points,line,config={}){
      const id='guard-'+n+'-'+seq++,kind=config.escort?'lifeboat':config.witness?'witness':'relay';
      used.add(kind);
      if(n===24||n===26){used.add('keeper');used.add('marshal');}
      for(const v of config.allies??[])used.add('support-'+v);
      const units=points.map((point,i)=>ally(id+'-'+i,kind,...point,config.escort?8:0));
      return {kind:'guard',id,duration,express:!config.escort&&(n===24||n===26),label:title,line:radio(line),loss:config.loss??'중계 회선 소실',...config,
        start(r,s){
          s.deadline=null;s.guards=units.map(u=>u.id);s.distance=0;s.batch=0;s.nextRaid=1;s.savedTime=0;s.resolved=0;
          r.spawnFlight({id,units});config.allies?.forEach((v,i)=>support(r,v,i));
        },
        test(r,s){
          if(config.escort&&s.elapsed>=duration&&s.distance<142){s.fail('구난정 출항 시한 초과');return false;}
          return !r.zones.has('mission-failed')&&(config.escort?s.distance>=142:s.elapsed+s.savedTime>=duration);
        },
        leave(r,s){clearRaid(r);for(const id of s.guards)unit(r,id).departed=true;s.guards=[];s.threat=null;}
      };
    }
    const escort=(line)=>watch('구난정과 '+displayMeters(escortRange)+'m 이내 동행',154,[[0,69]],line,{escort:true,loss:'수송정 침몰'});
    const chase=line=>battle('경계선 도달 전 관제정 차단',['runner','drone','spam'],line,[],{chase:true});
    const breathe=(line,seconds=4)=>({...delay(seconds,label.focus,radio(line)),radioWait:true});
    const dock=()=>{
      if(!sites.includes(tender)){register(tender);checkpoints.push(carrierSave(tender));}
      return rendezvous(tender);
    };
    const end=(line)=>({...delay(5.8,label.fieldReport,radio(line)),radioWait:true,observe:true,start:clearRaid});
    const steps=script(prefix,{tap,fork,battle,watch,escort,chase,breathe,dock,end,lanePositions});
    sets.set(branch,steps);
  }
  if(n!==30)register(optional);
  const size=n===20?137:110,edge=n===20?124:118;
  const pier=(n%3)*6;
  const blocks=[-1,1].flatMap(side=>[
    barrier('break-'+side,side*(62+pier),-42,13,20,20+(n%5)*4),
    barrier('wall-'+side,side*63,35,15,19,12+(n%4)*5),
    barrier('stack-'+side,side*39,-87,12,10,25+(n%3)*6)
  ]);
  // Offset screens define two sightlines on the array. Keep the rescue
  // launch's centre channel clear at the fleet gate.
  blocks.push(...platforms);
  if(n===21)blocks.push(barrier('tuning-west',-24,7,11,23,18),
    barrier('tuning-east',24,-15,11,23,26));
  if(n===23)blocks.push(barrier('port-lock',-44,-9,16,21,13),
    barrier('starboard-lock',44,50,16,18,19));
  if(n===22||n===30)blocks.splice(0,blocks.length);
  if(n===20){
    for(const o of blocks)o.x=Math.sign(o.x)*(o.id.startsWith('stack-')?116:99);
  }
  const decks=n===30?[hull(0,50,72,100),hull(0,-50,29,100),hull(-65,0,40,200),hull(65,0,40,200)]:
    n===20?[hull(0,56,198,88),hull(0,-54,226,132)]:[hull(0,56,166,88),hull(0,-44,166,112)];
  const stepsFor=(r,b)=>sets.get(b??'common')??sets.values().next().value;
  return {atStartFor:b=>(routes[b]??'')+'a',atStart:'a',unbaked:true,landscape:'strait',episode:n,
    sites,optional:n===30?null:optional,blocks,decks,limits:{x:size,z:edge,ceiling:n===20?158:n===28?148:94},
    ...(n===20?{far:2080,hullContact}:{}),start:{x:0,z:90},
    floor:()=>-1.83,tide:()=>-2.192,checkpoints,canFail:true,steps:sets.values().next().value,stepsFor,allSteps:[...sets.values()].flat(),
    resolveBranch,decisionFor:b=>n===23?b:null,
    metaFor(b){const m=map(b);return {title:m.title,summary:[m.cast],winLabel:m.focus,briefing:m.brief,victory:m.fieldReport};},
    enemies:Object.fromEntries(Object.entries({...aceSpecs,...targets,...watchFrames,
      ...(n===27?{deep:{...aceSpecs.deep,frontGuard:.58},qwen:{...aceSpecs.qwen,frontGuard:.62}}:{})}).filter(([key])=>used.has(key))),bounties:{runner:12000,heart:62000,prime:90000},
    inscription:'승선 기록  ·  '+String(n).padStart(4,'0')+'  /  0099',
    pilot,
    marker(u,r){
      const s=r.route;
      if(s.linkFire?.id===u.id)return dangerMark;
      if(s.threat){
        if(u.id===s.threat.guardId)return dangerMark;
        if(u===s.threat)return raidMark;
      }
      if(u.id.startsWith('recall-')&&alive(u))return lockMark;
      if(s.step?.mark)return s.step.mark(r,s,u)??(u.faction==='ally'?friendlyMark:null);
      return u.faction==='ally'&&!u.departing?friendlyMark:null;
    },
    init(r,s){
      s.wake=0;s.recalled=false;
      if(n===20){
        r.stage.spine=sounderPose(r.time,tension(s,r.time));
        r.stage.rift=makeShelf();
        r.stage.rift.update(r.stage.spine,r.time);
      }
      if(s.branch)r.zones.add('crossing-'+s.branch);
    },
    inputLocked:n===30,
    restrictFire(r,s){return s.step?.cut||s.step?.witness&&gap(r.actor,unit(r,s.guards[0]))<interlock;},
    tick(r,s){
      const step=s.step;if(!step)return;
      if(n===28)titanTick(r,s);
      if(step.kind==='guard')defendTick(r,s,step);
      if(step.formation)formation(r,s,step.formation);
      step.update?.(r,s);
      if(n===20){
        sounderPose(r.time,tension(s,r.time),r.stage.spine);
        r.stage.rift.update(r.stage.spine,r.time);
        const hit=r.stage.rift.impact;
        if(hit&&s.lastBreach!==hit.at){
          s.lastBreach=hit.at;
          r.emit('breach',{pos:{x:hit.x,y:hit.y,z:hit.z},slot:hit.x<0?1:0,
            feedback:{power:hit.rise?.94:.84,ms:190,both:true,echo:{power:.48,ms:105,after:268},mm:5,seconds:.49,hz:16}});
        }
        tidalFront(r,s,step);
      }
      if(s.deadline&&r.time>=s.deadline)s.fail('관제 기록 폐기 · 회수 시간 초과');
      if(step.chase&&s.elapsed>46&&alive(unit(r,step.units[0].id)))s.fail('관제정이 방벽을 통과했습니다');
      if(n===30)r.actor.en=r.actor.maxEn??r.actor.en;
      if(step.reply&&!s.reply&&s.elapsed>=5.5){s.reply=true;r.radio('s'+n+'-'+step.reply);}
      if(step.resonance&&!s.resonance&&s.elapsed>=5.5){
        s.resonance=true;r.radio('s'+n+'-'+step.resonance);
        s.flash={text:'ASTRA 6.3　·　공명 187%',until:r.time+4};
      }
      if(step.chatter&&!s.reported&&s.elapsed+(s.savedTime??0)>step.duration*.48){
        s.reported=true;r.radio('s'+n+'-'+step.chatter);
      }
    },
    ...(n===28?{afterHit:titanHit,hudAlert:duel.hudAlert}:n===29?{afterHit:prime.afterHit,hudAlert:prime.hudAlert}:{}),
    damage(r,target,amount,info){
      if(r.route.step?.adjust)return r.route.step.adjust(r,target,amount,info);
      if(n===28)return titanDamage(r,target,amount,info);
      if(target.type==='prime'){
        const linked=r.units.some(u=>u.id.startsWith('recall-')&&alive(u));
        return prime.damage(r,target,linked?amount*.35:amount,info);
      }
      if(info?.by==='player'&&target.type==='neon'){
        const open=target.stagger>0||target.bossOpeningUntil>r.time;
        if(!open)info.impact*=.72;
        return amount*(open?.59:.17);
      }
      if(info?.by==='player'&&(target.type==='mythos'||target.type==='jepa')){
        const exposed=target.stagger>0||target.bossOpeningUntil>r.time;
        return target.type==='mythos'?amount*(exposed?.50:.185):amount*(exposed?.55:.23);
      }
      if(target.type==='heart'&&!r.route.resonance)return amount*.25;
      return amount;
    },
    hint(r,s){
      const st=s?.step;if(!st)return null;
      if(s.surge&&!s.surge.crossed&&r.time<s.surge.at+9)return {text:'수면 충격파 · 상승으로 회피　'+Math.ceil(Math.max(0,gap(s.surge,r.actor)-s.surge.radius)*3)+'m',color:'#ffb159'};
      if(s.linkFire)return {text:s.linkFire.at-r.time>.38?'함대 연동광　·　엄폐 또는 한 기 경직':'조준 고정　·　측면 QB',color:'#ff9c66'};
      if(st.hint)return st.hint(r,s);
      if(st.cast){
        if(s.castAim)return {text:s.castAim.descending?'상단 포격　·　착지 후 측면 QB':'하단 포격　·　상승 후 측면 QB',color:'#ff9c66'};
        if(s.failedDrive!=null)return {text:'구동축 파손　·　코어 개방',color:'#91f8de'};
        return {text:r.target?.type==='castAxle'?'무릎 파괴 시 코어 개방':'지상 · 무릎 파괴　/　공중 · 두부 직격',color:'#ffda92'};
      }
      if(s.recalled&&r.units.some(u=>u.id==='doseon-prime'&&alive(u))){
        const links=r.units.filter(u=>u.id.startsWith('recall-')&&alive(u)).length;
        if(links)return {text:'회수 대행기 '+links+'기 연결 중　·　도선 피해 65% 감소',color:'#ffb159'};
      }
      if(st.hauling)return {text:'전방 갑판으로 이동　·　인양까지 '+stamp(st.seconds-s.elapsed),color:'#ffdb95'};
      if(s.flash?.until>r.time)return {text:s.flash.text,color:'#ffda92'};
      if(st.kind==='guard'&&s.guards?.length){
        const a=s.guards.map(id=>unit(r,id)).filter(Boolean);
        const bar=a.map(v=>Math.ceil(100*v.hp/v.maxHp)+'%').join(' · ');
        if(st.witness&&gap(r.actor,a[0])<interlock)return {text:'증인기 '+displayMeters(interlock)+'m 이내 · 발사 제한　'+bar+'　'+stamp(st.duration-s.elapsed-(s.savedTime??0)),color:'#ffcb74'};
        if(s.threat&&!st.escort){
          const index=s.guards.indexOf(s.threat.guardId),relay=a[index];
          if(relay){
            const title=a.length===1?(n===26?'모터':relay.spec.name):(index+1)+'번 회선';
            const d=Math.round(displayMeters(gap(r.actor,relay)));
            const angle=bearing(r.actor,relay)-(r.view?.yaw??r.actor.yaw);
            const side=['↑','↗','→','↘','↓','↙','←','↖'][(Math.round(angle*4/Math.PI)%8+8)%8];
            return {text:title+' '+Math.ceil(100*relay.hp/relay.maxHp)+'%  '+(d>9?side+' '+d+'m':'근접')+'　·　절단기 접근',color:'#ffb264'};
          }
        }
        if(st.express){
          const linked=a.some(v=>distance(center(r.actor),center(v))<24);
          const advance=Math.min(100,Math.floor(100*(s.elapsed+s.savedTime)/st.duration));
          return {text:bar+'　·　'+(linked?'직결 중':'회선 '+displayMeters(24)+'m 안에서 가속')+'　'+advance+'%',color:linked?'#91f8de':'#ffcf8c'};
        }
        const follow=st.escort&&gap(r.actor,a[0])>=escortRange?'접근 필요 · ':st.escort?Math.floor(s.distance*100/142)+'% · ':'';
        return {text:follow+bar+'　'+stamp(st.duration-s.elapsed-(s.savedTime??0)),color:a.some(v=>v.hp<v.maxHp*.4)?'#ff875d':'#98f7dc'};
      }
      if(st.chase&&alive(unit(r,st.units[0].id)))return {text:'경계선까지 '+stamp(46-s.elapsed),color:'#ffcb74'};
      if(s.deadline)return {text:'폐기까지 '+stamp(s.deadline-r.time),color:'#ffd090'};
      if(s.recalled&&r.units.some(u=>alive(u)&&u.id.startsWith('recall-')))return {text:'회수 대행기 연결 · 도선 피해 감소',color:'#ffbc76'};
      return null;
    }
  };
}

