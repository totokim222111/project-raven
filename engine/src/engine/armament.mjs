import {bearing,center,clamp,distance,displayMeters,ease,horizontal,worldMeters,wrap} from './space.mjs';
import {targetable} from './campaign-events.mjs';
import {flightLook} from './bindings.mjs';
import {meleeRecovery} from '../content/weapons.mjs';

// Evaluate the touch assist only after processing this tick's look and lock.
const linkedActions=new Set(['burst','rapid','pulse','beam']);
export function assistedTarget(run,i){
  const a=run?.actor,t=run?.target,f=run?.fireControl;
  if(!a||!t||!targetable(t)||run.story?.flags?.harmless||run.status!=='active'||run.arrival||run.cinematic||run.arenaCountdown||run.combatComplete||
     a.ab||a.abPhase==='charge'||a.stagger>0||a.hp<=0||i.ab||i.qb||i.interactHeld||i.scan||i.lock||i.cycle||
     t.inbound||t.departing||t.spec?.friendly||
     t.faction==='delivery'||
     f?.phase!=='ready'||f.id!==t.id||f.missing||run.occluded)return null;
  return t;
}
export function linkedFire(run,i){
  if(!assistedTarget(run,i)||run.emptyHands)return 0;
  let mask=0;
  for(let n=0;n<2;n++){
    const w=run.frame.weapons[n],m=run.mounts[n];
    if(!w||!m||!linkedActions.has(w.action)||w.part?.charged||w.salvoSeconds||
      m.remaining===0||m.mode==='empty'||m.mode==='vent'||m.mode==='reload'||m.charge>0||!(run.targetDistance<=Math.min(w.range,w.effectiveRange||w.range)))continue;
    i.fire[n]=true;mask|=1<<n;
  }
  return mask;
}

export function freshMount(w){
  return {remaining:w.capacity,loaded:w.magazine?Math.min(w.magazine,w.capacity):null,
    cool:0,duration:0,mode:'ready',heat:0,queued:0,...(w.chainMax&&{chainLeft:w.chainMax,chainGrace:0}),
    ...(w.previousCapacity!=null&&{stockCapacity:w.capacity})};
}
export function finishMelee(w,m,interrupted=false){
  if(!w.chainMax)return;
  if(interrupted)m.chainBuffered=false;
  if(m.chainLeft===w.chainMax||m.mode==='chainReset')return;
  if(m.chainLeft>0&&!interrupted){m.chainGrace=w.action==='smash'?.80:.63;return;}
  m.chainBuffered=false;m.chainGrace=0;m.mode='chainReset';m.cool=m.duration=meleeRecovery(w,w.chainMax-m.chainLeft);
}
export function restoreMount(w,saved){
  const m={...freshMount(w),...saved,queued:0};
  if(w.previousCapacity!=null){
    resupplyMount(w,m,w.capacity-(saved.stockCapacity??w.previousCapacity));
    m.stockCapacity=w.capacity;
  }
  if(w.chainMax){
    m.chainLeft=clamp(Number.isInteger(saved.chainLeft)?saved.chainLeft:w.chainMax,0,w.chainMax);
    m.chainHeld=false;m.chainBuffered=false;
    if(m.mode==='chainReset'){
      const duration=meleeRecovery(w,w.chainMax-m.chainLeft);
      if(duration!==m.duration){
        const remaining=m.duration>0?clamp(m.cool/m.duration,0,1):1;
        m.duration=duration;m.cool=duration*remaining;
      }
      if(m.cool<=0){m.chainLeft=w.chainMax;m.mode='ready';m.cool=m.duration=m.chainGrace=0;}
    }else if(m.chainLeft<w.chainMax&&!m.chainGrace)finishMelee(w,m);
  }
  return m;
}
export function advanceMount(w,m,dt){
  if(w.chainMax&&m.chainGrace>0){
    const elapsed=Math.min(dt,m.chainGrace);m.chainGrace-=elapsed;
    if(m.chainGrace<=1e-8){finishMelee(w,m,true);dt-=elapsed;}
  }
  if(w.heatPerShot&&m.mode!=='vent')m.heat=Math.max(0,m.heat-w.dissipation*dt);
  if(m.cool<=0)return;
  m.cool=Math.max(0,m.cool-dt);
  if(m.mode==='chainReset'&&m.cool<1e-8)m.cool=0;
  if(m.mode==='vent')m.heat=m.cool/m.duration;
  if(m.cool>0)return;
  if(m.mode==='chainReset'){m.chainLeft=w.chainMax;m.chainGrace=0;}
  if(m.mode==='reload')m.loaded=Math.min(w.magazine,m.remaining);
  m.mode=m.remaining===0?'empty':'ready';
}
export function resupplyMount(w,m,amount){
  if(w.capacity==null||amount<=0)return 0;
  const added=Math.min(w.capacity-m.remaining,amount);m.remaining+=added;
  if(added&&m.mode==='empty'){
    m.mode=w.magazine?'reload':'ready';m.cool=m.duration=w.magazine?w.reload:0;
  }
  return added;
}
export function availableRounds(w,m){
  if(m.cool>0||m.mode==='empty'||w.chainMax&&m.chainLeft===0)return 0;
  return Math.min(w.projectiles,m.remaining??Infinity,m.loaded??Infinity);
}
// Called only after the trigger, stagger, ammunition and EN checks succeed.
export function discharge(w,m,count){
  if(w.chainMax){
    m.chainLeft=Math.max(0,(m.chainLeft??w.chainMax)-1);m.chainGrace=0;
    m.mode='cycle';m.cool=m.duration=Math.min(w.cycle,w.action==='smash'?.28:.18);return;
  }
  if(m.remaining!==null)m.remaining-=count;
  if(m.loaded!==null)m.loaded-=count;
  if(w.heatPerShot)m.heat=Math.min(1,m.heat+w.heatPerShot);
  m.queued=w.burst?(m.queued>0?m.queued-1:w.burst-1):0;
  let mode='cycle',duration=m.queued?w.burstGap:w.cycle;
  if(m.remaining===0){mode='empty';duration=0;}
  else if(m.loaded===0){mode='reload';duration=w.reload;}
  else if(m.heat>=1){mode='vent';duration=w.vent;}
  if(mode!=='cycle')m.queued=0;
  m.mode=mode;m.cool=m.duration=duration;
}
export function mountReadout(w,m,run){
  if(run?.emptyHands&&(m===run.mounts[0]||m===run.mounts[1])){
    const strike=run.swings[0]??run.swings[1];
    return {ammo:'주먹',status:'',detail:'주먹',compact:'주먹',bare:true,chain:null,
      ready:strike?clamp(strike.age/strike.duration,0,1):1};
  }
  if(w.action==='empty')return {ammo:'—',status:'',detail:'미장착',compact:'—',ready:0,chain:null};
  if(w.chainMax){
    const left=m.chainLeft??w.chainMax,resetting=m.mode==='chainReset',resetIn=resetting?m.cool:0;
    const slot=run?.mounts?.indexOf(m),step=run?.swings?.[slot]?.chainStep??w.chainMax-left;
    const used=w.chainMax-left,duration=meleeRecovery(w,used);
    const chain={left,max:w.chainMax,step,used,duration,resetting,resetIn},ammo=left+'/'+w.chainMax,status=resetting?'연격 복구':'';
    const detail='연격 '+ammo+(resetting?' · 복구 '+(Math.ceil(resetIn*10)/10).toFixed(1)+'초':'');
    return {ammo,status,detail,compact:detail,chain,ready:resetting?clamp(1-m.cool/m.duration,0,1):left/w.chainMax};
  }
  const ammo=m.remaining===null?'∞':m.loaded===null?String(m.remaining):m.loaded+'/'+(m.remaining-m.loaded);
  const time=(Math.ceil(m.cool*10)/10).toFixed(1)+'초';
  const status=m.mode==='empty'?'소진':m.mode==='reload'?'재장전':m.mode==='vent'?'과열':'';
  const countdown=m.cool>0&&(status||w.finisher);
  const heat=w.heatPerShot&&m.heat>.06&&!status?'열 '+Math.round(m.heat*100)+'%':'';
  const tracking=w.lockTime&&m.mode==='ready'&&run?.target&&run.targetDistance<=(w.trackingRange??w.range)?(run.canGuide(w)?'유도':'포착 중'):'';
  const detail=[ammo,status||heat||tracking,countdown?time:''].filter(Boolean).join(' · ');
  const compact=status?(countdown?status+' '+time:status):[ammo,countdown?time:tracking].filter(Boolean).join(' · ');
  const ready=m.mode==='empty'?0:m.cool>0?clamp(1-m.cool/m.duration,0,1):1;
  return {ammo,status,detail,compact,ready,chain:null};
}

const rad=Math.PI/180;
export const directKinds=new Set(['carbine','rapid','scatter','blast','plasma','laser','linear','pulseLaser','dualGrenade','needle']);
// WEAPON-CLASS: a part that carries a trajectory class previews the lead ring only when it fires straight.
export const sightWeapon=w=>w?.part?.trajectory?w.part.trajectory==='direct':directKinds.has(w?.part?.kind);
export const captureAngle=scale=>.30*scale;
export const ravenLockRange=worldMeters(350);
export const ravenLockReleaseRange=worldMeters(365);
export const fcsBands=Object.freeze({near:120,mid:260});
export function fcsDistanceBand(distance){
  const meters=displayMeters(distance);
  return meters<fcsBands.near?'near':meters<fcsBands.mid?'mid':'far';
}
export function aimCorrection({near,mid,far},distance){
  const blend=(from,to,edge)=>{
    const t=clamp((displayMeters(distance)-edge+20)/40,0,1);
    return from+(to-from)*t*t*(3-2*t);
  };
  return displayMeters(distance)<(fcsBands.near+fcsBands.mid)/2?
    blend(near,mid,fcsBands.near):blend(mid,far,fcsBands.mid);
}
export function secondaryLockTimes(c,c0){
  const gain=(c-c0)/(100-c0);
  return {hard:clamp(2-1.5*gain,.5,2.4),soft:clamp(.35-.25*gain,.1,.45)};
}
export const ravenHardLockTime=seconds=>Math.min(.33,seconds*.16);
export const lockLostSeconds=.40;
const hardCoverGrace=.82;
export const freshLock=()=>({id:null,phase:'idle',primaryTime:0,missing:0,elapsed:0,progress:0,
  engaged:false,hold:0,turn:0,heading:null,los:null,ring:null,lagYaw:0,lagPitch:0});

export function angles(from,to){
  return {yaw:bearing(from,to),pitch:Math.atan2(to.y-from.y,horizontal(from,to))};
}
export function separation(a,b){
  const half=Math.sin((a.pitch-b.pitch)/2)**2+Math.cos(a.pitch)*Math.cos(b.pitch)*Math.sin((a.yaw-b.yaw)/2)**2;
  return 2*Math.asin(Math.sqrt(clamp(half,0,1)));
}

export function inView(view,los,[width,height]){
  const cy=Math.cos(los.yaw-view.yaw),cp=Math.cos(los.pitch),sp=Math.sin(los.pitch);
  const forward=cy*cp*Math.cos(view.pitch)+sp*Math.sin(view.pitch);
  return forward>0&&Math.abs(cp*Math.sin(los.yaw-view.yaw))<=width*forward&&
    Math.abs(sp*Math.cos(view.pitch)-cy*cp*Math.sin(view.pitch))<=height*forward;
}

export const defaultFov=[Math.tan(31*rad)*16/9,Math.tan(31*rad)];
const trackingResponse=.08;
const eyeOf=({actor:a,frame:f})=>({x:a.x,y:a.y+(f.sightHeight??a.center),z:a.z});

// Use displacement from completed game ticks, including scripted dashes and jumps.
export function intercept(origin,body,weapon,turn){
  const p=center(body),v=body.travelVelocity;
  if(!weapon?.velocity||!v)return p;
  const horizon=Math.min(2,weapon.range/weapon.velocity);
  let time=distance(origin,p)/weapon.velocity,point=p;
  for(let i=0;i<5;i++){
    const t=Math.min(time,horizon),angle=turn*t;
    const along=Math.abs(turn)<.001?t:Math.sin(angle)/turn;
    const across=Math.abs(turn)<.001?0:(1-Math.cos(angle))/turn;
    point={x:p.x+v.x*along-v.z*across,y:p.y+v.y*t+.5*(weapon.gravity||0)*t*t,z:p.z+v.z*along+v.x*across};
    time=distance(origin,point)/weapon.velocity;
  }
  return point;
}

const mouseWindow=.12,mouseThreshold=32*flightLook.mouse,stickRepeat=.40;

function lookGesture(run,input,dt){
  const state=run.lockLook??={stickHeld:false,repeat:0,mouseHeld:false,mouseIdle:mouseWindow,mouseTime:0,x:0};
  // lookX is integrated camera motion. Only physical look samples request a switch.
  const x=input.lookStick?.[0]??0,tilt=Math.abs(x);
  if(tilt<=.28)state.stickHeld=false;
  if(state.stickHeld&&tilt>=.5)state.repeat-=dt;
  const stickFlick=tilt>=.5&&(!state.stickHeld||state.repeat<=1e-9);
  if(stickFlick){state.stickHeld=true;state.repeat=stickRepeat;}

  const [mx,my]=input.lookMouse??[0,0];
  state.mouseIdle=mx||my?0:state.mouseIdle+dt;
  state.mouseTime+=dt;
  if(state.mouseIdle>=mouseWindow)state.mouseHeld=false;
  if(state.mouseTime>=mouseWindow||state.mouseIdle>=mouseWindow){state.x=state.mouseTime=0;}
  state.x+=mx;
  const mouseFlick=!state.mouseHeld&&Math.abs(state.x)>=mouseThreshold;
  if(mouseFlick)state.mouseHeld=true;
  return stickFlick?Math.sign(x):mouseFlick?Math.sign(state.x):0;
}

function directionalContact(contacts,anchor,view,direction,onScreen){
  let nearest=null,preferred=null;
  for(const contact of contacts){
    if(contact===anchor||!contact.visible||!contact.inRange||!onScreen(contact.body))continue;
    if(!nearest||contact.offset<nearest.offset)nearest=contact;
    const horizontal=Math.sin(contact.los.yaw-view.yaw);
    if(horizontal*direction>1e-8&&(!preferred||contact.offset<preferred.offset))preferred=contact;
  }
  return preferred??nearest;
}

function advanceLock(run,contact,weapon,dt,elapsed){
  const previous=run.fireControl,hard=run.hard;
  const same=contact?.body.id===run.targetId&&previous.id===run.targetId;
  const hold=same||!contact?Math.max(0,previous.hold-elapsed):0;
  if(!contact){
    const lost=hold||(run.targetId?lockLostSeconds:0);
    return {...freshLock(),hold:lost,phase:lost?'lost':'idle'};
  }
  const old=same?previous:freshLock();
  const {body,los,distance:range,visible,inRange}=contact;
  const missing=visible&&inRange?0:old.missing+elapsed;
  const primaryTime=old.primaryTime+(missing?0:dt);
  const next={...old,id:body.id,los,missing,engaged:hard,hold,primaryTime};
  if((run.lockBlockedUntil??0)>run.time||!inRange||!contact.secondaryInRange)
    return {...next,phase:hold>0?'lost':'primary',elapsed:0,progress:0,ring:null,lagYaw:0,lagPitch:0};
  if(missing)return next;
  const v=body.travelVelocity,heading=v&&Math.hypot(v.x,v.z)>1?Math.atan2(v.z,v.x):null;
  const measured=heading==null||old.heading==null||!elapsed?0:clamp(wrap(heading-old.heading)/elapsed,-2,2);
  const turn=old.turn+(measured-old.turn)*ease(10,elapsed);
  const restart=!old.ring||hard!==old.engaged;
  const fcs=run.frame.fcs,times=fcs?secondaryLockTimes(aimCorrection(fcs.aim,range),fcs.minimum):{hard:2,soft:.35};
  const duration=hard?(run.quickEntry?ravenHardLockTime(times.hard):times.hard):times.soft;
  const progress=clamp((restart?0:old.progress)+dt/duration+1e-12,0,1);
  const phase=progress===1?'ready':hold>0?'lost':restart?'primary':'tracking';
  // A fast line-of-sight change displaces only the glass marker. Its transient
  // follows a critically damped response, while the FCS clock runs as before.
  const fast=hard&&old.los&&elapsed>0&&separation(old.los,los)>75*rad*elapsed;
  const age=fast?0:(old.lagAge??0)+elapsed;
  const lagYaw=fast?clamp(wrap(old.los.yaw-los.yaw)*6,-.46,.46):hard&&!restart?old.lagYaw:0;
  const lagPitch=fast?clamp((old.los.pitch-los.pitch)*6,-.46,.46):hard&&!restart?old.lagPitch:0;
  const result={...next,heading,turn,elapsed:(restart?0:old.elapsed)+dt,progress,phase,lagYaw,lagPitch,lagAge:age,slot:run.sightSlot};
  result.ring=ringAngles(eyeOf(run),body,weapon,result);
  return result;
}

function ringAngles(eye,body,weapon,lock){
  const point=weapon?intercept(eye,body,weapon,lock.turn):center(body);
  const aim=angles(eye,point),t=2*lock.lagAge/trackingResponse,response=(1+t)*Math.exp(-t);
  return {yaw:wrap(aim.yaw+lock.lagYaw*response),pitch:clamp(aim.pitch+lock.lagPitch*response,-Math.PI/2,Math.PI/2),
    displaced:Math.hypot(lock.lagYaw,lock.lagPitch)*response>.015};
}

export function updateFireControl(run,input,dt,elapsed=dt){
  const previous=run.fireControl,view=run.view,a=run.actor,wasHard=run.hard,old=run.target;
  const manual=run.xrHardTracking==='off';
  const limited=manual||run.xrHardTracking==='weak';
  if(input.lock)run.hard=!wasHard;
  const tracking=wasHard&&run.hard&&old;
  const lost=wasHard&&run.hard&&run.targetId!=null&&!old;
  const flyingFree=!tracking||manual;
  const steering=Boolean(input.lookX||input.lookY);
  if(flyingFree){
    if(input.lookX)view.yaw=wrap(view.yaw+(a.ab?clamp(input.lookX*.47,-1.14*elapsed,1.14*elapsed):input.lookX));
    if(input.lookY)view.pitch=clamp(view.pitch+(a.ab?clamp(input.lookY*.54,-.79*elapsed,.79*elapsed):input.lookY),-1.46,1.46);
  }
  const touch=input.touchPilot&&!input.xrInput;
  const flick=elapsed>0?lookGesture(run,input,elapsed):null;
  const direction=tracking&&flick;
  const eye=eyeOf(run),range=run.frame.captureRange??186,contacts=[];
  const cone=captureAngle(run.frame.softLockScale??1),fov=run.lockFov??defaultFov;
  const secondaryRange=range*(run.stage.mission?.secondaryRange?.(run)??1);
  const releaseRange=run.frame.captureReleaseRange;
  const retaining=releaseRange!=null&&previous.phase==='ready'&&run.hard===wasHard;
  const missileContacts=[];
  // Toggling with a soft contact preserves it if it is still in the capture cone.
  // When touch LOCK is armed, approaching a target can bring it into the
  // sight without requiring a second thumb to nudge the view.
  const search=touch&&run.hard&&!tracking;
  const request=search&&(input.lock||input.cycle);
  const acquiring=search||!run.hard||!lost&&(steering||input.lock&&(old||run.quickEntry));
  for(const body of acquiring||tracking?run.units:[]){
    if(!targetable(body))continue;
    const p=center(body),d=distance(eye,p);
    const limit=retaining&&body===old?releaseRange:range;
    const inRange=d<=limit;
    if(!inRange&&releaseRange!=null&&d>(body===old&&run.hard===wasHard?releaseRange:range))continue;
    if(!inRange&&body!==old)continue;
    const los=angles(eye,p),offset=separation(view,los);
    const inScreen=inView(view,los,fov);
    const inCone=inScreen&&(offset<=cone||request&&offset<1.05);
    if(d<=range&&inScreen&&run.frame.missileMultiLock)missileContacts.push({body,offset,d});
    if(body!==old&&(tracking?!direction&&!input.cycle:!inCone))continue;
    const visible=run.visible(a,body)&&(!limited||body!==tracking||inScreen);
    contacts.push({body,los,offset,inRange,distance:d,secondaryInRange:d<=secondaryRange+limit-range,visible,inScreen,valid:inCone&&inRange&&visible});
  }
  const anchor=contacts.find(c=>c.body===old);
  let contact=null;
  if(tracking&&anchor){
    const screen=run.hardAimVisible??(body=>contacts.find(c=>c.body===body)?.inScreen);
    contact=direction&&directionalContact(contacts,anchor,view,direction,screen)||anchor;
    if(!direction&&input.cycle){
      const sign=Math.sign(input.cycle),axis=input.cycleAxis==='pitch'?'pitch':'yaw';
      const score=c=>(wrap(c.los[axis]-anchor.los[axis])*sign+2*Math.PI)%(2*Math.PI);
      contact=contacts.filter(c=>c!==anchor&&c.inScreen&&c.visible&&c.inRange&&
        (axis==='yaw'||(c.los.pitch-anchor.los.pitch)*sign>.025)).sort((l,r)=>score(l)-score(r))[0]??anchor;
    }
    if(contact===anchor&&(!anchor.visible||!anchor.inRange)&&previous.missing+elapsed>=hardCoverGrace)contact=null;
  }else if(acquiring){
    const closest=contacts.reduce((best,c)=>c.valid&&(!best||c.offset<best.offset)?c:best,null);
    contact=anchor?.valid&&(!closest||closest.offset>=.90*anchor.offset)?anchor:closest;
  }

  // The selection is committed ahead of every launch, including queued bursts.
  // The glass previews the most recently used direct mount at its own speed.
  const guns=run.frame.weapons;
  const selected=guns.findIndex((w,i)=>sightWeapon(w)&&(input.fire[i]||run.mounts[i].charge||run.braces[i]));
  if(selected>=0)run.sightSlot=selected;
  run.sightSlot??=guns.findIndex(w=>sightWeapon(w));
  const next=advanceLock(run,contact,guns[run.sightSlot],dt,elapsed);
  run.targetId=contact?.body.id??null;
  run.targetDistance=contact?.distance??0;
  run.aimTime=next.primaryTime;run.occluded=next.missing;
  run.fireControl=next;
  if(run.frame.missileMultiLock)advanceMissileLocks(run,missileContacts,dt);
  next.dt=dt;
  next.steering=flyingFree&&steering;
  if(run.hard&&contact&&!manual&&(!limited||!next.missing)){
    if(run.xrHardTracking==='weak'){
      view.yaw=wrap(view.yaw+clamp(wrap(contact.los.yaw-view.yaw),-15*rad*elapsed,15*rad*elapsed));
      view.pitch+=clamp(contact.los.pitch-view.pitch,-11*rad*elapsed,11*rad*elapsed);
    }else Object.assign(view,contact.los);
    if(!a.ab&&a.abPhase!=='charge')a.yaw=view.yaw;
  }
  if(touch&&run.hard&&!contact&&!input.lookY){
    if(lost||old)run.levelAfterLoss=true;
    if(run.levelAfterLoss)view.pitch*=Math.exp(-6*elapsed);
  }else run.levelAfterLoss=false;
  if(input.lock)run.emit('lock',{hard:run.hard,acquired:next.engaged});
  if(next.phase==='ready'&&(previous.phase!=='ready'||previous.id!==next.id))run.emit('sightConfirm',{id:next.id});
}

function advanceMissileLocks(run,contacts,dt){
  const current=run.targetId,old=run.missileLocks;
  const slots=old?.primary===current?old.slots:run.frame.weapons.map(()=>new Map());
  run.missileLocks={primary:current,slots};
  const visible=contacts.filter(({body})=>body.id!==current&&run.visible(run.actor,body))
    .sort((a,b)=>a.offset-b.offset);
  for(const [slot,w] of run.frame.weapons.entries()){
    if(!(w.maxLocks>1))continue;
    const locks=slots[slot];
    const eligible=current?visible.filter(c=>c.d<=w.trackingRange):[];
    for(const id of locks.keys())if(!eligible.some(c=>c.body.id===id))locks.delete(id);
    for(const {body} of eligible){
      if(!locks.has(body.id)&&locks.size>=w.maxLocks-1)continue;
      locks.set(body.id,Math.min(w.lockTime,(locks.get(body.id)??0)+dt));
    }
  }
}

// Movement completes after weapon input. Center on the contact at the new pose,
// and update the glass geometry without advancing acquisition a second time.
export function positionFireControl(run){
  const body=run.target,lock=run.fireControl;
  if(!body||!lock||lock.id!==body.id)return;
  const eye=eyeOf(run);
  run.targetDistance=distance(eye,center(body));
  if(lock.engaged&&run.xrHardTracking!=='weak'&&run.xrHardTracking!=='off')
    Object.assign(run.view,angles(eye,center(body)));
  if(lock.ring&&!lock.missing)lock.ring=ringAngles(eye,body,run.frame.weapons[lock.slot],lock);
}

export function fireControlAim(run,origin,weapon){
  const lock=run.fireControl,body=run.target;
  if(!body)return null;
  const point=center(body);
  const lead=lock.id===body.id&&lock.phase==='ready'&&!lock.missing&&!weapon.lockTime&&distance(origin,point)<=weapon.range;
  return lead?intercept(origin,body,weapon,lock.turn):point;
}
