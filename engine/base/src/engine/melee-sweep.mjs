import {at,bearing,boxEntry,center,clamp,distance,flightCeiling,moveBody,sphereEntry,terrainHeight,unit,wallEntry,wrap} from './space.mjs';
import {finishMelee} from './armament.mjs';
import {strikeTerrain} from './harbor-props.mjs';

const forms={
  blade:{windup:.32,active:.27,recover:.27,link:.54,stop:.105,arc:1.42,tilt:.40,reach:17.5,edge:.85},
  lash:{windup:.27,active:.35,recover:.25,link:.63,stop:.086,arc:1.48,tilt:.15,reach:23.5,edge:.80},
  smash:{windup:.39,active:.21,recover:.35,link:.72,stop:.126,arc:.31,tilt:.18,reach:16.6,edge:1.55},
};
const smooth=t=>t*t*(3-2*t);
export const sweepRadius=s=>forms[s.action].edge;

const shift=(a,b,len)=>({x:a.x+b.x*len,y:a.y+b.y*len,z:a.z+b.z*len});

export function beginSwing(run,w,slot,dir,impact){
  const a=run.actor,f=forms[w.action],hullHeight=a.center*2,hand=slot%2?-1:1;
  const fast=w.cycle<.84,scale=fast?.84:1;
  const reach=Math.max(hullHeight*3.35,w.edgeReach??f.reach),target=run.target,mount=run.mounts[slot];
  const chainMax=w.chainMax??1,chainStep=chainMax-(mount.chainLeft??chainMax)+1;
  const finisher=chainMax>1&&chainStep===chainMax,follow=chainStep>1&&!finisher;
  const aim=target&&distance(center(a),center(target))<=(w.engageRange??w.range)+target.radius&&run.visible(a,target)?target:null;
  const axis=aim?unit(aim.x-a.x,aim.y+aim.center-a.y-a.center,aim.z-a.z):dir;
  const cutDrive=w.driveDistance??w.lunge;
  const gap=aim?distance(center(a),center(aim))-aim.radius:0;
  const chase=gap>cutDrive+reach?clamp(gap-cutDrive-reach*.48,0,w.chaseDistance??0):0;
  const approach=chase>1?chase/w.chaseSpeed:0;
  const s={slot,id:++run.swingSequence,action:w.action,frame:run.frame.id,hand,reach,impact:impact*(finisher?1.20:1),
    chainStep,chainMax,finisher,strokeSign:chainStep%2?1:-1,stopLength:f.stop+(finisher?.018:0),
    windup:f.windup*scale*(follow?f.link:1),active:f.active*scale*(follow?.88:1),recover:f.recover*scale*(follow?.75:finisher?1.14:1),age:0,phase:'windup',phaseT:0,
    yaw:Math.atan2(axis.x,-axis.z),pitch:Math.asin(clamp(axis.y,-.94,.94)),target:aim?.id??null,
    travel:0,cutDrive,approach,chase:approach?chase:0,closing:0,maxTravel:cutDrive+(approach?chase:0),
    arc:f.arc*(finisher?1.10:1),tilt:f.tilt*(chainStep%3===2?-.85:chainStep%3===0?1.28:1),
    struck:new Set(),history:[],current:null,released:false,stop:0,contactFelt:false};
  mount.chainGrace=0;s.duration=s.windup+s.approach+s.active+s.recover;
  s.current=filament(run,s,0,true);run.swings[slot]=s;
  run.emit('meleeStart',{swingId:s.id,slot,side:hand>0?'right':'left',action:w.action,frameId:s.frame,chainStep,chainMax,finisher,driveDistance:s.maxTravel,windup:s.windup,active:s.active,recover:s.recover,pos:s.current[0]});
}

// Spatial samples also drive the ribbon mesh in both eyes. A sweep is a solid segment or a
// segmented flexible cable. A fist projects a short, wide shock front as it leaves the wrist.
function filament(run,s,u,folded=false,a=run.actor){
  const cs=Math.cos(s.pitch),sn=Math.sin(s.pitch),sy=Math.sin(s.yaw),cy=Math.cos(s.yaw);
  const forward={x:sy*cs,y:sn,z:-cy*cs},right={x:cy,y:0,z:sy};
  const up={x:-sy*sn,y:cs,z:cy*sn},hand=s.hand;
  const ease=smooth(u),isFist=s.action==='smash',lash=s.action==='lash';
  const height=a.y+2.05+(isFist?.18:.22)+.18*Math.sin(ease*Math.PI);
  const origin={x:a.x+right.x*hand*1.13,y:height,z:a.z+right.z*hand*1.13};
  const wind=folded?(s.phase==='drive'?1:smooth(s.phaseT)):1;
  const travel=folded?(.025+wind*.12):isFist?smooth(Math.min(1,u/.57))*.84+.16:lash?.75+.25*Math.sin(ease*Math.PI):1;
  const length=s.reach*travel;
  const segments=lash?8:isFist?3:2,points=[origin];
  for(let n=1;n<=segments;n++){
    const t=n/segments,delay=lash?.34*(1-t)*Math.sin(Math.PI*u):0;
    const angle=hand*s.strokeSign*s.arc*(1-2*smooth(clamp(u+delay,0,1)))+(isFist?hand*.03:0);
    const distance=length*t;
    let side=distance*Math.sin(angle),vertical=side*s.tilt;
    if(lash)vertical+=Math.sin(t*Math.PI)*Math.sin(u*4.2+t*5.2)*1.75;
    else if(!isFist&&!folded)vertical+=Math.sin(u*2*Math.PI)*t*2.7;
    if(isFist)vertical+=Math.sin(t*Math.PI)*.7;
    let p=shift(origin,forward,distance*Math.cos(angle));
    p=shift(shift(p,right,side),up,vertical);
    // Low cuts skim the surface; hard geometry clips the connected weapon from the impact onward.
    p.y=Math.max(.20,p.y);
    const last=points.at(-1),cut=Math.min(1,wallEntry(last,p,run.stage));
    if(cut<1){const end=at(last,p,cut);end.blocked=true;points.push(end);break;}
    points.push(p);
  }
  return points;
}

function swingContact(run,s,w,points){
  const f=forms[s.action];let pause=0;
  for(let n=1;n<points.length;n++){
    const from=points[n-1],to=points[n];
    // An extending fist deals damage at its leading piston. Its exhaust cone is decorative.
    const start=s.action==='smash'&&n===1?at(from,to,.4):from;
    strikeTerrain(run,{from:start,to,action:w.action,damage:w.damage,sourceId:'player',attackId:'swing-'+s.id,breadth:f.edge});
    for(const target of run.units){
      if(target.hp<=0||s.struck.has(target.id))continue;
      const c=center(target);
      const entry=sphereEntry(start,to,c,target.radius+f.edge);
      if(!Number.isFinite(entry)||wallEntry(points[0],c,run.stage)<1)continue;
      const inside=at(start,to,entry),normal=unit(inside.x-c.x,inside.y-c.y,inside.z-c.z);
      const contact=shift(c,normal,target.radius*.89);
      const previous=s.history.at(-2)?.points,prior=previous?.[Math.min(n,previous.length-1)]??start;
      const tangent=unit(to.x-prior.x,to.y-prior.y,to.z-prior.z);
      s.struck.add(target.id);
      let swingHold=0;
      if(!s.contactFelt){
        const other=run.swings.find(hand=>hand&&hand!==s&&hand.stop>0);
        swingHold=other?Math.min(s.stopLength,other.stop):s.stopLength;pause=swingHold;s.contactFelt=true;
      }
      run.hit(target,w.damage,s.impact,'player',contact,w.directHit,w.action,points[0],
        {slot:s.slot,swingId:s.id,tangent,hitStopSeconds:s.stopLength,swingHold,chainStep:s.chainStep,chainMax:s.chainMax,finisher:s.finisher});
    }
  }
  return pause;
}
// Sweep the chassis separately from the blade. A swing has its own propulsion even in empty air.
function driveBody(run,s,step,a=run.actor){
  if(step<=0)return 0;
  const origin=center(a),pitch=a.grounded&&s.pitch<.10?0:s.pitch,cos=Math.cos(pitch);
  const axis={x:Math.sin(s.yaw)*cos,y:Math.sin(pitch),z:-Math.cos(s.yaw)*cos},to=shift(origin,axis,step);
  const pad=a.radius*.64,loX=Math.min(origin.x,to.x)-pad,hiX=Math.max(origin.x,to.x)+pad;
  const loZ=Math.min(origin.z,to.z)-pad,hiZ=Math.max(origin.z,to.z)+pad;
  const foot=Math.min(origin.y,to.y)-a.center,head=Math.max(origin.y,to.y)+a.center;
  let first=1;
  for(const b of run.stage.blocks){
    if(b.x+b.w/2<loX||b.x-b.w/2>hiX||b.z+b.d/2<loZ||b.z-b.d/2>hiZ||foot>=b.h-.25||head<=(b.bottom??0)+.01)continue;
    first=Math.min(first,boxEntry(origin,to,{x:b.x,z:b.z,w:b.w+2*pad,d:b.d+2*pad,bottom:(b.bottom??0)-a.center+.01,h:b.h+a.center-.25}));
  }
  for(const u of run.units){
    if(u.hp<=0&&!s.struck.has(u.id))continue;
    const c=center(u),r=a.radius+u.radius+.24,dx=origin.x-c.x,dy=origin.y-c.y,dz=origin.z-c.z;
    // Bodies already touching can separate, including a return cut away from an opponent.
    if(dx*axis.x+dy*axis.y+dz*axis.z>=0)continue;
    first=Math.min(first,sphereEntry(origin,to,c,r));
  }
  const actual=step*(first<1?Math.max(0,first-.002):1);
  moveBody(a,axis.x*actual,axis.z*actual,1,run.stage);
  const floor=terrainHeight(a,run.stage);
  a.y=clamp(a.y+axis.y*actual,floor,flightCeiling(a,run.stage));
  if(a.y>floor+.01)a.grounded=false;
  return distance(origin,center(a));
}
// The booster gets the hull to its interception point before the blade crosses the sightline.
const driveCurve=t=>1-(1-t)**2.8;
const forecasts=new WeakMap();
// Windup guidance samples the same moving chassis, articulated weapon and obstruction queries as release.
// It runs on demand for a pilot who sees the guide. A preview cannot spend a charge or hit the scenery.
export function forecastSweep(run,s){
  const a=run.actor,cached=forecasts.get(s);
  if(cached&&Math.abs(s.age-cached.age)<.075&&Math.abs(wrap(s.yaw-cached.yaw))<.03&&
      Math.abs(s.pitch-cached.pitch)<.025&&distance(a,cached.origin)<.20)return cached.rows;
  const projected={x:a.x,y:a.y,z:a.z,grounded:a.grounded,radius:a.radius,center:a.center};
  if(s.chase>s.closing)driveBody(run,s,s.chase-s.closing,projected);
  const rows=[],count=12;
  for(let i=0;i<=count*2;i++){
    // Match the live sweep's maximum .043 attack-fraction substep at hard surfaces.
    const u=i/(count*2),prior=Math.max(0,i-1)/(count*2);
    driveBody(run,s,s.cutDrive*(driveCurve(u)-driveCurve(prior)),projected);
    if(i%2===0)rows.push({u,points:filament(run,s,u,false,projected)});
  }
  forecasts.set(s,{rows,age:s.age,yaw:s.yaw,pitch:s.pitch,origin:{x:a.x,y:a.y,z:a.z}});
  return rows;
}
export function advanceSwings(run,dt){
  let sharedDrive=0;
  for(const [slot,s] of run.swings.entries()){
    if(!s)continue;
    if(run.actor.stagger>0||run.actor.recoil>0){
      if(!s.released)run.emit('weaponCancel',{slot,action:s.action,reason:'interrupted'});
      finishMelee(run.frame.weapons[slot],run.mounts[slot],true);run.swings[slot]=null;continue;
    }
    let elapsed=dt;
    if(s.stop>0){const held=Math.min(s.stop,elapsed);s.stop-=held;elapsed-=held;if(elapsed<1e-9)continue;}
    const w=run.frame.weapons[slot],last=s.age;s.age=Math.min(s.duration,s.age+elapsed);
    const strikeAt=s.windup+s.approach;
    if(last<strikeAt){
      const t=run.units.find(v=>v.id===s.target&&v.hp>0);
      if(t&&run.visible(run.actor,t)){
        const wanted=bearing(run.actor,t),grip=center(run.actor),point=center(t);
        const turn=last<s.windup?3.5:1.28;
        s.yaw+=clamp(wrap(wanted-s.yaw),-turn*dt,turn*dt);
        const elevation=last<s.windup?2.1:.92;
        s.pitch+=clamp(Math.atan2(point.y-grip.y,Math.hypot(point.x-grip.x,point.z-grip.z))-s.pitch,-elevation*dt,elevation*dt);
      }
    }
    if(s.age<s.windup){
      s.phaseT=s.age/s.windup;
      s.current=filament(run,s,0,true);continue;
    }
    if(!s.released){
      if(!run.commitRound(slot)){run.emit('weaponCancel',{slot,action:s.action,reason:'unavailable'});finishMelee(w,run.mounts[slot],true);run.swings[slot]=null;continue;}
      s.released=true;
    }
    let offered=0;
    if(s.approach&&last<strikeAt){
      const fraction=clamp((s.age-s.windup)/s.approach,0,1);
      const wanted=s.chase*fraction*fraction*(2-fraction);
      offered=Math.max(0,wanted-s.closing);s.closing=wanted;
      s.travel+=driveBody(run,s,Math.max(0,offered-sharedDrive));
      if(s.age<strikeAt){
        s.phase='drive';s.phaseT=fraction;s.current=filament(run,s,0,true);
        sharedDrive=Math.max(sharedDrive,offered);continue;
      }
    }
    const start=clamp((last-strikeAt)/s.active,0,1);let end=clamp((s.age-strikeAt)/s.active,0,1);
    if(!s.history.length){
      const initial=filament(run,s,0),tip=initial.at(-1);
      s.history.push({u:0,points:initial});
      run.emit('slash',{slot,action:s.action,side:s.hand>0?'right':'left',frameId:s.frame,swingId:s.id,
        yaw:s.yaw,pos:initial[0],end:tip,range:s.reach,arc:s.arc,active:s.active,timed:true,chainStep:s.chainStep,chainMax:s.chainMax,finisher:s.finisher,driveDistance:s.maxTravel});
    }
    const slices=Math.ceil((end-start)/.043);
    for(let n=1;n<=slices;n++){
      const before=start+(end-start)*(n-1)/slices,u=start+(end-start)*n/slices;
      const previous=offered;offered+=s.cutDrive*(driveCurve(u)-driveCurve(before));
      // Two simultaneous arms share one chassis and one propulsion impulse.
      s.travel+=driveBody(run,s,Math.max(0,offered-sharedDrive)-Math.max(0,previous-sharedDrive));
      s.current=filament(run,s,u);s.history.push({u,points:s.current});
      if(s.history.length>34)s.history.shift();
      const pause=swingContact(run,s,w,s.current);
      if(pause>0){
        const sampleAge=strikeAt+u*s.active;
        s.stop=Math.max(0,pause-(s.age-sampleAge));s.age=sampleAge;end=u;break;
      }
    }
    sharedDrive=Math.max(sharedDrive,offered);
    s.phase=s.age<strikeAt+s.active?'active':'recover';
    s.phaseT=s.phase==='active'?end:clamp((s.age-strikeAt-s.active)/s.recover,0,1);
    if(s.age>=s.duration){finishMelee(w,run.mounts[slot]);run.swings[slot]=null;}
  }
}
