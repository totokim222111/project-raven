import {facingPlate} from './boss-combat.mjs';
import {checkpointSignature} from '../engine/checkpoints.mjs';
import {pressureAlert} from '../engine/enemy-projectiles.mjs';
// Return Line. Each station is a physical attachment on the rendered model.
// The same record supplies its collision, contact, gaze target and moving parts.
import {isWalkway,pressureDeck,contactTrack} from './footfall.mjs';
import {board,directStep,finishDirection,filmCamera,tickDirection,arrivalShot} from './crossing-film.mjs';
import {filmGlass} from './chart-glass.mjs';
import {bossTrack,bossTracks,deckLevel,entranceShade,holdsRadio,scoreCue} from './boss-hush.mjs';
import {approach,receiveFlight,listen} from './intercept-net.mjs';
import {enemies} from '../content/stages.mjs';
import {serial,contracts,intercom,pilotSignals} from './season.mjs';
import {chapterReport} from './profile.mjs';
import {crossingWorld} from './sounding-world.mjs';
import {attachments,sail,syncTraffic} from './vessel-support.mjs';
import {wallEntry,displayMeters,bearing} from '../engine/space.mjs';
import {inside,gap} from './routing.mjs';
import {secondBerth} from './reverse-lock.mjs';
import {dockTask,deliver,serviceStatus,serviceMessage} from './carrier.mjs';
import {ports} from './return-ports.mjs';
import {fourthBerth} from './parallax.mjs';
import {thirdBerth} from './exposure.mjs';
import {dockSurvey} from './dock-solids.mjs';
function readVolume(code,i){
  const [type,x,y,z,a,b,c,u=0,v=0,w=0]=code;
  const p={id:'steel-'+i,x:x*.001,z:z*.001,structure:true};
  if(type===3)return {...p,shape:'tilt',y:y*.001,sx:a*.001,sy:b*.001,sz:c*.001,rx:u*1e-6,ry:v*1e-6,rz:w*1e-6,
    profile:[code[10],code[11]*.001,code[12]*.001,code[13]*.001,code[14]*.001]};
  if(type===2)return {...p,shape:'tilt',y:y*.001,sx:a*.001,sy:b*.001,sz:c*.001,rx:u*1e-6,ry:v*1e-6,rz:w*1e-6};
  p.bottom=(y-b*.5)/1000;p.h=(y+b*.5)/1000;
  if(type===1)return {...p,shape:'cyl',r:a*.001};
  return {...p,shape:'box',w:a*.001,d:c*.001,yaw:u*1e-6};
}
function patchSurvey(full,delta){
  if(!delta)return full;
  const dropped=new Set(delta[0]);
  return [...full.filter((_,i)=>!dropped.has(i)),...delta[1]];
}
function hullSurvey(n,plan,low=false){
  const [body=[],lines=[],diffBody,diffLines,large,reduced]=dockSurvey[n]??[];
  const shell=low?patchSurvey(body,diffBody):body;
  const trim=low?patchSurvey(lines,diffLines):lines;
  const solids=shell.map(readVolume);
  for(const [i,o] of plan.decks.entries()){
    solids.push({id:'quay-'+i,shape:'box',x:o.x,z:o.z,h:o.y-(isWalkway(n,i)?1.32:0),bottom:o.y-3.625,w:o.w,d:o.d,structure:true});
  }
  // Thin electrical lines intercept a round. Their visual thickness does
  // not turn them into invisible walls that can carry a multi-tonne frame.
  const ships=low&&reduced?reduced:large;
  const groups={},fine=trim.map(readVolume);
  for(const [name,lists] of Object.entries(ships??{})){
    const housing=name.startsWith('@');
    const station=housing?name.slice(1):/^(clutch|pickup)-/.test(name)?name.slice(7):null;
    const pair=lists.map((rows,kind)=>rows.map((row,i)=>{
      const p=readVolume(row,i);
      p.id=housing?'station-'+station+(kind||i?'-'+kind+'-'+i:''):name+'-'+kind+'-'+i;
      if(station)p.station=station;
      return p;
    }));
    if(housing){solids.push(...pair[0]);fine.push(...pair[1]);}
    else groups[name]=pair;
  }
  return {solids,wire:{solids:fine},groups:Object.keys(groups).length?groups:null};
}
import {firstBerth} from './outer-harbor.mjs';
const plans=[firstBerth,secondBerth,thirdBerth,fourthBerth,...ports.map(p=>p.operation)];
const tickVolume=(a,b)=>Math.abs(a.y-b.y)<4.87;
function focus(run,o){
  const a=run.actor,h=gap(a,o);
  if(h>o.reach||!tickVolume(a,o)||a.stagger>0||a.ab)return null;
  const p={x:a.x,y:a.y+a.center,z:a.z};
  const dx=o.x-p.x,dz=o.z-p.z,dy=o.y-p.y;
  const hit=wallEntry(p,{x:o.x,y:o.y,z:o.z},run.stage.sightline??run.stage,o.id);
  if(hit<.965)return null;
  const d=Math.max(.001,Math.hypot(dx,dz,dy));
  const c=Math.cos(run.view.pitch);
  const aligned=(c*Math.sin(run.view.yaw)*dx-c*Math.cos(run.view.yaw)*dz+dy*Math.sin(run.view.pitch))/d;
  const xr=run.receiver;
  const byRay=xr?.id===o.id&&Math.abs(run.time-xr.stamp)<.19?xr.hand:null;
  const angle=aligned>Math.cos(Math.atan2(1.97,Math.max(1,d))+.215);
  return {id:o.id,site:o,d,hand:byRay,linked:Boolean(byRay||!run.trackedGaze&&angle)};
}
export function inspect(run){
  const state=run.route;if(!state||run.combatComplete)return null;
  const now=state.step;
  if(now?.kind==='service'&&serviceStatus(state)==='transfer')return null;
  if(now?.kind==='use'||now?.kind==='service'&&serviceStatus(state)==='ready'){
    if(now.choices){
      const opts=now.choices(state);
      let closest=null;
      for(const o of opts){
        const pin=focus(run,o);
        if(!pin)continue;
        if(pin.hand&&pin.hand!=='sight')return pin;
        if(!closest||pin.linked&&!closest.linked||pin.linked===closest.linked&&pin.d<closest.d)closest=pin;
      }
      if(closest)return closest;
    }else{
      const pin=focus(run,now.site);
      if(pin)return pin;
    }
  }
  const spare=state.optional??state.plan.optional;
  if(spare&&!state.log.receipt&&now?.kind!=='flight'&&now?.kind!=='wait')return focus(run,spare);
  return null;
}
function announce(run,key){
  if(!key)return;
  if(key==='dock'){
    if(run.stage.radio['gdn-dock'])return run.radio('gdn-dock');
    key=run.route.step.onBreak;
    if(!key)return;
  }
  const line='s'+serial(run.stage.episode)+'-'+key;
  if(run.stage.radio[line])run.radio(line);
}
function beginStep(run,index){
  const s=run.route,steps=s.steps??s.plan.steps;
  while(steps[index]?.skip?.(run,s))run.zones.add('leg-'+index++);
  s.index=index;s.step=steps[index]??null;s.since=run.time;s.read=0;s.link=null;s.hand=null;s.press=null;
  s.elapsed=0;s.siteAge=0;
  if(!s.step){run.zones.add('departed');run.progress(0);return;}
  const step=s.step;
  if(step.kind==='flight'){
    s.flash=null;
    run.zones.add('alarm-'+step.id);
  }
  if(step.line)s.callAt=run.time+(index===0?5.28:0);
  else s.callAt=null;
  step.start?.(run,s);
  directStep(run,s);
}
function advance(run,used){
  const s=run.route;
  if(!s.step||run.combatComplete)return;
  const prev=s.step;
  run.zones.add('leg-'+s.index);
  finishDirection(s);
  prev.leave?.(run,s);
  if(prev.kind==='use'||prev.kind==='service')s.used[(used??prev.site).id]=run.time;
  beginStep(run,s.index+1);
  if(prev.kind==='service')deliver(run,s);
}
function progress(run,dt){
  const s=run.route,step=s.step;
  if(!step||run.combatComplete||run.actor.hp<=0)return;
  const time=run.time-s.since;
  s.elapsed=time;
  if(!s.started&&run.time>.47){s.started=true;announce(run,s.plan.atStartFor?.(s.branch)??s.plan.atStart);}
  if(s.callAt!=null&&run.time>=s.callAt){
    announce(run,step.line);s.callAt=null;
  }
  if(s.flash&&s.flash.until<run.time)s.flash=null;
  s.plan.tick?.(run,s,dt);
  syncTraffic(run,s);
  if(step.kind==='service'){
    if(dockTask(run,s))advance(run);
    else if(s.haul.cut&&!s.haul.advised&&step.onBreak&&run.stage.radio['gdn-dock']){
      s.haul.advised=true;announce(run,step.onBreak);
    }
  }else if(step.kind==='flight'){
    if(run.waves.has(step.id)&&step.units.every(e=>run.priorDefeats.has(e.id)||run.units.some(u=>u.id===e.id&&(u.hp<=0||u.departed))))advance(run);
  }else if(step.kind==='wait'){
    const reserveChannel=step.beforeIntercept&&s.director&&!s.director.fast;
    if(time>=step.seconds&&(!(step.radioWait||reserveChannel)||!run.comms.storyPending))advance(run);
  }else if(step.kind==='weigh'){
    const onPlate=inside(run.actor,step.site)&&run.actor.grounded&&Math.abs(run.actor.y-step.site.y)<.344;
    s.siteAge=onPlate?Math.min(1.48,s.siteAge+dt):0;
    if(s.siteAge>=1.48){
      s.used[step.site.id]=run.time;
      s.flash={until:run.time+1.8,text:'1　/　1'};
      advance(run);
    }
  }else if(step.kind==='release'){
    if(!inside(run.actor,step.site,1.2)&&time>1.1)advance(run);
  }else if(step.test?.(run,s,dt))advance(run);
}
function trigger(run,i,raw,dt){
  const s=run.route;
  if(!s)return;
  const hit=inspect(run),o=hit?.site;
  if(serviceStatus(s)==='transfer'){
    i.fire.fill(false);i.scan=false;run.interactPressed=false;
    return;
  }
  const left=raw.xrInput&&hit?.hand==='left';
  const pressed=raw.accessHeld?'access':raw.interactHeld?'scan':left?(raw.fire[1]?'left':null):raw.fire[0]?'right':null;
  const held=pressed!==null;
  if(s.step?.cut||s.director?.film?.kind==='crossing'||s.director?.film?.kind==='manifest'){
    i.fire.fill(false);i.fly=i.boost=i.dash=i.scan=i.repair=false;i.x=i.z=0;
    run.interactPressed=false;return;
  }
  if(s.plan.inputLocked||s.plan.restrictFire?.(run,s))i.fire.fill(false);
  if(s.consumed){
    i.fire[0]=false;if(raw.xrInput||s.consumed==='left')i.fire[1]=false;
    i.scan=false;run.interactPressed=false;
    if(!raw.accessHeld&&!raw.interactHeld&&!raw.fire[0]&&!raw.fire[1])s.consumed=null;
    return;
  }
  if(!hit||!hit.linked||!held||s.link!==hit.id||s.press!==pressed){
    s.read=0;s.link=hit?.id??null;s.press=pressed;
  }
  if(!hit?.linked)return;
  if(raw.xrInput){
    // Keep a stray trigger press out of the weapon path while the control
    // is highlighted, but only the tracked hand can advance its latch.
    i.fire[0]=i.fire[1]=false;
  }
  if(held){
    i.fire[0]=false;
    s.read+=dt;
  }
  i.scan=false;run.interactPressed=false;
  if(s.read+1e-6<(o.seconds??.48))return;
  s.hand=hit.hand;s.consumed=pressed;s.read=0;
  s.lastLatch={id:o.id,ray:hit.hand,control:pressed};
  s.flash={text:o.verb,until:run.time+1.24};
  run.emit('station',{id:o.id,hand:hit.hand,control:pressed,action:o.verb});
  if(o===(s.optional??s.plan.optional)){
    s.log.receipt=true;run.zones.add('cargo');s.used[o.id]=run.time;
    s.flash={text:s.plan.inscriptionFor?.(s.branch)??s.plan.inscription??'K–17　／　1958',until:run.time+3};return;
  }
  if(o.id==='ticket')s.flash={text:'RAVEN–00　　03:16',until:run.time+3.2};
  if(s.step?.perform?.(run,s,o)!==false)advance(run,o);
}
function contact(run){
  const s=run.route;if(!s||run.combatComplete)return null;
  const step=s.step;
  if(!step||step.kind==='release'||serviceStatus(s)==='transfer')return null;
  let o=step.site;
  if(step.choices){
    const options=step.marker?[step.marker(s)]:step.choices(s);
    for(const target of options)if(!o||gap(run.actor,target)<gap(run.actor,o))o=target;
  }
  if(!o)return null;
  if(step.kind==='weigh'&&s.siteAge>0||step.kind==='stamp'&&s.siteAge>0)return null;
  if(serviceStatus(s)==='approach')return {...o,anchorY:o.y+6.5,name:'셰리파'};
  return {...o,anchorY:o.y+(o.verb?1.29:1.65),name:step.choiceName?.(o)??step.pin??step.label};
}
// Old records use consecutive leg numbers. Translate only that prefix,
// preserving the actual receipt, defeated hulls and earned salvage.
// The table lists the next goal for each original completion count.
function restoreRoute(run,record,plan){
  const map=record&&plan.savedRoutes?.[record.signature];
  if(!map)return;
  let done=0;
  while(run.zones.has('leg-'+done))done++;
  for(const key of run.zones)if(/^leg-\d+$/.test(key))run.zones.delete(key);
  const to=map[Math.min(map.length-1,done)];
  for(let n=0;n<to;n++)run.zones.add('leg-'+n);
  plan.restoreRecord?.(run,record,done);
}
function rules(d,plan){
  return {
    fieldRadio:false,liveLaunch:true,scanner:true,liveRadioDuration:true,closingRadio:[],
    callsign:()=> '레이븐',contact,marker:(u,r)=>r?.route?.director?.film?null:plan.marker?plan.marker(u,r):u.faction==='ally'&&!u.departing?{color:0x5eead4}:null,
    keepQueuedRadio(run,key){
      if(key!=='gdn-dock')return true;
      const state=serviceStatus(run.route);
      return state==='approach'||state==='ready';
    },
    init(run,record){
      restoreRoute(run,record,plan);
      const log={receipt:run.zones.has('cargo')};
      const branch=plan.resolveBranch?.(run,record)??run.branch??null;
      const steps=plan.stepsFor?plan.stepsFor(run,branch,record):plan.steps;
      if(record){
        // The economy ledger can advance after the saved wave. Reconstruct the
        // same tactical choice and leg without awarding the objective twice.
        for(const zone of run.zones){
          const side=/^(lead|rescue|feeder|customs|breach)-(port|starboard)$/.exec(zone);
          if(side)log[side[1]]=side[2];
        }
        const gate=run.stage.checkpoints.find(a=>a.id===record.anchor?.id&&a.id.startsWith('approach-'));
        if(gate){
          const next=steps.findIndex(st=>st.id===gate.beforeWave);
          if(next<0)throw new Error('Invalid return route '+gate.beforeWave);
          for(const [i,step] of steps.entries())if(i>=next){
            run.zones.delete('leg-'+i);
            if(step.kind==='flight')run.zones.delete('alarm-'+step.id);
          }
          run.zones.delete('departed');run.zones.delete('mission-failed');
        }
      }
      const optional=plan.optionalFor?plan.optionalFor(branch):plan.optional;
      const s=run.route={plan,branch,decision:plan.decisionFor?.(branch)??null,steps,optional,step:null,log,started:!!record,index:0,used:{},read:0,flash:null,
        fail:(reason='임무 조건 미달')=>{run.stage.failMessage=reason;run.zones.add('mission-failed');}};
      if(d.number===12||d.number===18||d.number===28)s.contacts=contactTrack();
      if(isWalkway(d.number,1))run.stage.pressure=pressureDeck(plan.decks[1]);
      if(plan.stepsFor){
        run.stage.checklist=steps.map(checklist);
        if(!plan.allSteps)run.stage.waves=steps.filter(st=>st.kind==='flight').map(st=>({id:st.id,when:{zone:'alarm-'+st.id},units:st.units,targets:st.units.map(u=>u.id)}));
        const meta=plan.metaFor?.(branch);
        if(meta)Object.assign(run.stage,meta);
      }
      if(record){
        for(const [n,step] of steps.entries()){
          if(!run.zones.has('leg-'+n))break;
          if(step.site)s.used[step.site.id]=run.time-36;
        }
        if(log.receipt&&optional)s.used[optional.id]=run.time-36;
        plan.tick?.(run,s,0);
      }
      const i=steps.findIndex((_,n)=>!run.zones.has('leg-'+n));
      beginStep(run,i<0?steps.length:i);
      plan.init?.(run,s,record);
      syncTraffic(run,s);
    },
    input:trigger,update:progress,pilot:plan.pilot,afterHit:plan.afterHit,
    event(r,type,data){listen(r,type,data);plan.event?.(r,type,data);},
    beginReel:board,stepCinematic:tickDirection,filmCamera,filmGlass,approach,
    cinematic:r=>r.route?.director?.film,
    receiveFlight(r,units){receiveFlight(r,units);arrivalShot(r,units);},
    musicCue:scoreCue,bossTrack,bossTracks,deckLevel,entranceShade,holdsRadio,
    ...(plan.damage&&{damage:plan.damage}),hudAlert(r){
      const main=plan.hudAlert?.(r);
      return main?.danger?main:pressureAlert(r)??main;
    },...(plan.warning&&{warning:plan.warning}),
    inspection:inspect,
    // The last unopposed observation leaves the caller and the cockpit
    // screen visible, and never steers or takes away the player's view.
    hudOff:r=>!!r.route?.director?.film||!!r.route?.step?.observe&&r.route.step.kind==='wait'&&!r.combatComplete,
    interaction:r=>inspect(r)?.linked?'scan':null,
    scanLabel(run){
      const s=run.route;
      if(s?.step?.kind==='service'&&run.actor.hovering&&serviceStatus(s)==='ready'&&
          gap(run.actor,s.step.site)<=s.step.site.reach&&run.actor.y>=s.step.site.y+4.87)
        return {text:'상승 짧게 눌러 호버 해제　·　셰리파까지 ↓ '+displayMeters(run.actor.y-s.step.site.y)+'m',color:'#ffcb86'};
      const status=serviceMessage(s,run.time);
      if(status)return status;
      if(s?.step?.kind==='use'||s?.step?.kind==='stamp'||s?.step?.kind==='weigh'){
        const o=contact(run),a=run.actor;
        if(o){
          const offset=a.y-o.y,d=gap(a,o);
          // Freight and weighing require an actual landing. A hover
          // just one metre above the car cannot start it.
          const landing=s.step.kind!=='use';
          if(a.hovering&&d<(landing?9:o.reach??11)&&offset>=(landing?-.2:4.87)){
            const noun=s.step.kind==='use'?'단말기':s.step.kind==='stamp'?'화차':'계량대';
            return {text:'상승 짧게 눌러 호버 해제　·　'+noun+'까지 ↓ '+Math.max(0,Math.round(displayMeters(offset)))+'m',color:'#ffcb86'};
          }
          if(run.stage?.episode===22&&a.y>52&&offset>26){
            const hatch={x:0,z:a.z< -60?-78:-42};
            if(Math.abs(a.x)<15&&Math.abs(a.z-hatch.z)<9)
              return {text:a.hovering?'정비구 ↓  상승을 짧게 눌러 하강':'정비구 ↓  아래층 진입',color:'#96ffea'};
            const angle=bearing(a,hatch)-(run.view?.yaw??a.yaw);
            const side=['↑','↗','→','↘','↓','↙','←','↖'][(Math.round(angle*4/Math.PI)%8+8)%8];
            return {text:'옥상 정비구  '+side+'  '+Math.round(displayMeters(gap(a,hatch)))+'m　·　하강',color:'#96ffea'};
          }
          if(s.elapsed>3&&d<(offset>26?46:23)&&offset>5&&a.grounded)
            return {text:'아래층 ↓ '+Math.round(displayMeters(offset))+'m　·　가장자리로 내려가세요',color:'#ffcb86'};
          if(s.elapsed>3&&d<14&&offset< -5&&a.grounded)
            return {text:'상층 ↑ '+Math.round(displayMeters(-offset))+'m　·　구조물 밖에서 상승',color:'#ffcb86'};
        }
      }
      const foe=run.target;
      if(!s?.linkFire&&!s?.step?.formation&&foe?.type!=='minimax'&&foe?.spec?.frontGuard&&foe.hp>0&&!foe.inbound&&foe.faction==='enemy'){
        if(foe.bossOpeningUntil>run.time||foe.stagger>0)return {text:'장갑 개방　·　반격 기회',color:'#91f8de'};
        if(!foe.duelCombat?.attack&&facingPlate(run,foe)<1)return {text:'정면 방어　·　측면으로 우회',color:'#ffc17d'};
      }
      const hint=plan.hint?.(run,s);
      if(hint)return hint;
      if(s?.flash)return {text:s.flash.text,color:'#f8d392'};
      if(s?.step?.kind==='weigh'&&s.siteAge>0)return {text:'계량　'+Math.min(100,Math.floor(s.siteAge*100/1.48))+'%',color:'#b5e0ef'};
      return null;
    },
    flags:r=>({...r.route?.log}),
    earnings:r=>chapterReport(d.number,r),
    bonusDetail:r=>[d.bonus,r.salvage??0]
  };
}
function checklist(step,i){
  return {id:'leg-'+i,label:step.label,rule:{zone:'leg-'+i},
    // The two sights of the effigy drain a shared core. Its single health
    // bar already shows progress, and the execution interrupts it at 8.5%.
    progress:r=>step.kind==='flight'&&!step.cast?{current:step.units.filter(sp=>r.priorDefeats.has(sp.id)||r.units.some(u=>u.id===sp.id&&u.hp<=0)).length,total:step.units.length}:null};
}
export function crossingStage(d){
  const make=plans[d.number-1];
  if(!make)throw Error('Unknown sailing '+d.number);
  const plan=make(d);
  // Layout dimensions remain available to scenery, navigation and scripts.
  // Only the rendered members determine which gaps are open to a hull or ray.
  for(const o of plan.blocks)if(!o.dynamic)o.physics=false;
  const limit=plan.limits,survey=hullSurvey(d.number,plan),steel=[...(plan.solids??[]),...survey.solids];
  let reduced;
  const roster={
    ...enemies,spam:{...enemies.spam,name:'부두 순찰기'},drone:{...enemies.drone,name:'갈매기'},
    ...plan.enemies};
  const waves=(plan.allSteps??plan.steps).filter(s=>s.kind==='flight').map(s=>({id:s.id,when:{zone:'alarm-'+s.id},units:s.units,targets:s.units.map(u=>u.id)}));
  const stage={
    // The mission picker and physics previews share the pristine surface.
    // Each live sortie gets a separate mutable grid in rules.init.
    pressure:isWalkway(d.number,1)?pressureDeck(plan.decks[1]):null,
    id:'return-'+serial(d.number),episode:d.number,tutorial:d.number<=6?{harbor:true}:null,title:d.title,sounding:d,berth:plan,buildWorld:crossingWorld,
    place:[d.origin,d.place].join(' · '),area:d.origin,seed:1958+d.number*19,start:plan.start,launchAltitude:plan.altitude??0,limits:limit,...(plan.far?{fieldDistance:plan.far}:{}),
    setting:{style:'tidal',nightFog:0x455662,light:{key:0xc5d4db,shade:0x707e8d,sunDisc:0}},
    ravenLook:plan.look??{direction:[-.52,.42,-.74],key:0xc9d3de,ground:0x1f272e,fog:0x687886},
    atmosphere:{density:0,cloudDensity:0,banks:[]},steadyFlightCamera:false,sceneryHullLOD:true,
    blocks:plan.blocks,checkpointVersion:plan.checkpointVersion??1,compatibleCheckpointLayouts:Object.keys(plan.savedRoutes??{}),
    wire:survey.wire,sightline:{blocks:plan.blocks,relief:[],solids:steel,wire:survey.wire},
    solids:steel,
    waves,enemies:roster,openingArt:d.illustration??'./assets/art/key-visual.webp',
    relief:[],structures:[],zones:[],checkpoints:plan.checkpoints??[],services:[],objectives:[],patrols:[],radio:{...intercom(d),...(!d.subtitlesOnly&&plan.steps.some(step=>step.kind==='service')?pilotSignals:{})},
    checklist:plan.steps.map(checklist),bounties:{spam:5400,drone:3400,bulwark:8500,...plan.bounties},win:{zone:'departed'},
    ...(plan.wingmen?{wingmen:true}:{}),
    ...(plan.canFail?{fail:{zone:'mission-failed'},failMessage:plan.failMessage??'임무 조건 미달'}:{}),
    marker:plan.marker??(u=>u.faction==='ally'&&!u.departing?{color:0x5eead4}:null),
    winLabel:d.focus,victory:d.fieldReport,briefing:d.brief,summary:[d.cast],reward:contracts[d.number-1].baseCR,
    optional:d.bonus,signal:()=>'',mission:rules(d,plan),
    selectDocks(run,compact){
      // Bind once to the actual field used by this sortie. Changes to frame
      // scale or output resolution must never move a platform during a hop.
      if(compact&&!reduced)reduced=hullSurvey(d.number,plan,true);
      const map=compact?reduced:survey;
      const hull=compact?[...(plan.solids??[]),...map.solids]:steel;
      const current=run.stage;
      if(current.compactDocks===compact)return;
      run.stage=attachments({...current,wire:map.wire,compactDocks:compact,
        solids:hull,
        sightline:{...current.sightline,solids:hull,wire:map.wire,blocks:current.blocks}},map.groups);
      if(run.route&&map.groups){sail(run,run.route);syncTraffic(run,run.route);}
    },
    // A support level can be above the water (a hover cushion). Bullets
    // pass under open spans right down to the actual tide, not y=0.
    groundHeight(x,z,feet){
      if(feet&&typeof feet==='object')feet=feet.y;
      // The sweep skims a quay only when the pilot is on its upper side.
      // Blast and bullet traces always start on their own side of the slab.
      if(feet!=null)for(const deck of plan.decks){
        if(Math.abs(x-deck.x)<=deck.w*.5&&Math.abs(z-deck.z)<=deck.d*.5){
          const top=deck.y+(this.pressure?.height(x,z)??0);
          if(feet>=top-.30)return top;
        }
      }
      return plan.tide?.(this)??-2.192;
    },
    groundEntry(a,b){
      const rock=plan.hullContact?Math.min(plan.hullContact(this.spine,a,b),this.rift?.entry(a,b)??Infinity):plan.ranges?.[this.compactDocks?1:0]?.entry(a,b)??Infinity;
      const relief=this.pressure?Math.min(rock,this.pressure.entry(a,b)):rock;
      if(a.y>0&&b.y>0)return relief;
      const water=this.groundHeight();
      return a.y<=water?0:b.y>water?relief:Math.min(relief,(a.y-water)/(a.y-b.y));
    },
    // Is this point over open water? A hull hovers there, but nothing can lie on it.
    afloat(a,floor){
      return floor<=(plan.floor?.(this,a)??-1.83)+.05&&!plan.decks.some(deck=>inside(a,deck));
    },
    supportHeight(a){
      for(const deck of plan.decks)if(inside(a,deck)){
        const top=deck.y+(this.pressure?.height(a.x,a.z)??0);
        if((a.y??Infinity)>=top-(this.pressure?1.6:.3))return top;
      }
      return plan.floor?.(this,a)??-1.83;
    }
  };
  // The transport remains the only way to replenish during a live sortie.
  // The colossus comes before the tender, the bridge comes after it.
  const engagements={
    21:[['4','제파 · 마지막 공명']],
    23:[['f3','함대 차단 · 라마와 퀜'],['s4','궤도 관문 · 제미니와 그록']],
    27:[['t1','두 번째 신뢰 시험 · 네온']],
    28:[['t1','지하 도크 · 공석'],['f2','기함 · 본함 함교']]
  }[d.number];
  if(engagements){
    const old=checkpointSignature({...stage});
    const anchors=engagements.map(([key,name])=>{
      const beforeWave='sea-'+d.number+'-'+key;
      const wave=stage.waves.find(w=>w.id===beforeWave);
      if(!wave)throw new Error('Missing approach '+beforeWave);
      return {id:'approach-'+beforeWave,beforeWave,name,x:0,z:58,height:0,
        refill:true,bosses:wave.units.map(u=>u.id)};
    });
    stage.compatibleCheckpointLayouts=[...stage.compatibleCheckpointLayouts,old];
    stage.checkpoints=d.number===28?[anchors[0],...stage.checkpoints,anchors[1]]:[...stage.checkpoints,...anchors];
  }
  if(isWalkway(d.number,1)||survey.groups||stage.blocks.some(b=>b.dynamic)||plan.stepsFor||plan.canFail){
    // Moving doors belong to one combat instance. A fresh run and a retry
    // never read the previous pilot's open colliders, including in tests.
    stage.instantiate=current=>{
      const blocks=current.blocks.map(b=>b.dynamic?{...b}:b);
      return attachments({...current,instantiate:null,blocks,sightline:{...current.sightline,blocks}},survey.groups);
    };
  }
  return stage;
}
