import {clamp,wrap} from './space.mjs';
import {proximityRound} from './incoming-threats.mjs';

export const warningsEnabled=run=>run.status==='active'&&!run.arrival&&!run.combatComplete;
export const hostileContact=u=>u.hp>0&&!u.departed&&!u.departing&&(!u.faction||u.faction==='enemy');
const strongCasts=new Set(['charge','laser','laserTrain','sweep','ring','nova','mortar','judgment','storm','crown','barrage','missile','pulse','blast']);
const guided=(run,p)=>p.owner==='enemy'&&p.target===run.actor.id&&p.life>0&&p.weapon?.turnRate>0;
const offensiveCast=p=>Boolean(p&&p.kind!=='heal'&&(strongCasts.has(p.kind)||p.damage>0));

export function activelyAiming(run,u){
  return Boolean(!u.rivalId&&u.aim&&(!u.aim.targetId||u.aim.targetId===run.actor.id));
}

export function contactAttacking(run,u){
  return warningsEnabled(run)&&hostileContact(u)&&(activelyAiming(run,u)||
    !u.rivalId&&Boolean(offensiveCast(u.pattern)||u.bossMotion)||u.pilotAttackUntil>run.time);
}

export function threatBearing(vector,yaw,pitch=0){
  const {x,y,z}=vector,forward=x*Math.sin(yaw)-z*Math.cos(yaw),right=x*Math.cos(yaw)+z*Math.sin(yaw);
  const up=y*Math.cos(pitch)-forward*Math.sin(pitch),ahead=forward*Math.cos(pitch)+y*Math.sin(pitch);
  const rear=forward<0&&Math.abs(right)<=-forward*Math.sqrt(3);
  const angle=rear?Math.PI/2-clamp(Math.atan2(right,-forward),-Math.PI/3,Math.PI/3)*.56:
    Math.hypot(right,up)<Math.abs(ahead)*.06?(ahead<0?Math.PI/2:-Math.PI/2):Math.atan2(-up,right);
  const side=right/Math.max(.01,Math.hypot(right,forward,y));
  const edge=rear?'bottom':Math.abs(Math.cos(angle))>=.707?side<0?'left':'right':angle<0?'top':'bottom';
  return {angle:angle||0,rear,side,edge,sector:rear?(side<-.22?'leftRear':side>.22?'rightRear':'rear'):
    ahead>=0&&Math.abs(side)<.28?'main':side<0?'left':'right'};
}

function vectorTo(a,p){return {x:p.x-a.x,y:p.y+(p.center??0)-a.y-a.center,z:p.z-a.z};}
const distanceTo=v=>Math.hypot(v.x,v.y,v.z);

export function collectThreats(run){
  if(!warningsEnabled(run))return null;
  const a=run.actor,missiles=run.projectiles.filter(p=>guided(run,p)),arrows=[],locks=[];
  const launchers=new Set(missiles.map(p=>p.ownerId));
  const telegraphs=new Set((run.hazards??[]).filter(h=>h.ownerId&&!h.foeId&&h.age<0&&
    (h.orbital||h.kind==='sweep'&&h.impact>=190||h.damage>=500)).map(h=>h.ownerId));
  for(const u of run.units){
    if(!hostileContact(u))continue;
    const vector=vectorTo(a,u),distance=distanceTo(vector),aim=u.aim?.volley;
    const telegraph=telegraphs.has(u.id)||u.attackWarningUntil>run.time;
    const attacking=contactAttacking(run,u)||launchers.has(u.id)||telegraph||Boolean(u.dangerLamp);
    arrows.push({id:u.id,point:u,vector,distance,attacking,boss:Boolean(u.spec.boss)});
    if(activelyAiming(run,u)&&(aim?.ray||aim?.windup>=.65&&(aim.damage??u.spec.damage)>=500)||
       !u.rivalId&&u.pattern&&(strongCasts.has(u.pattern.kind)||u.pattern.damage>=500)||telegraph){
      const attack=u.duelCombat?.attack;
      const kind=attack?.read?'read':attack?.weapon?.kind??u.pattern?.kind??
        (aim?.ray?'laser':null)??run.shotAnnouncements?.get('boss:'+u.id)?.attackKind;
      locks.push({id:u.id,vector,distance,kind});
    }
  }
  for(const p of missiles){
    const vector=vectorTo(a,p);
    locks.push({id:'missile-'+p.id,vector,distance:distanceTo(vector),kind:'missile'});
  }
  const fuseContacts=new Map();
  for(const p of run.projectiles){
    if(!proximityRound(p)||p.life<=0)continue;
    const vector=vectorTo(a,p),distance=distanceTo(vector),prior=fuseContacts.get(p.ownerId);
    const closing=vector.x*p.vx+vector.y*p.vy+vector.z*p.vz<0;
    if(distance<70&&closing&&(!prior||distance<prior.distance))
      fuseContacts.set(p.ownerId,{id:'proximity-'+p.ownerId,vector,distance});
  }
  locks.push(...fuseContacts.values());
  arrows.sort((a,b)=>Number(b.attacking)-Number(a.attacking)||a.distance-b.distance||Number(b.boss)-Number(a.boss));
  locks.sort((a,b)=>a.distance-b.distance);
  return {arrows,locks};
}

const bearingOf=(run,vector)=>threatBearing(vector,run.actor.yaw,run.view.pitch);
// TURRET-VISUAL: announced shots (AC6-style aim warnings). The damage grade sets only the strength.
export const shotPower=grade=>grade==='critical'?1:grade==='heavy'?.82:.62;
// A locked shot blinks at 6 Hz (`blink`); the off phase keeps a faint trace so the bearing never disappears.
export const shotLight=shot=>shot.power*(shot.blink?1:.2);
export function announcedWarnings(run,visible=()=>false,limit=3){
  const a=run.actor,out=[];
  for(const s of run.announcedShots??[]){
    if(!s.directionWarning||s.kind==='boss'||!s.origin)continue;
    const vector={x:s.origin.x-a.x,y:s.origin.y-a.y-a.center,z:s.origin.z-a.z};
    const bearing=bearingOf(run,vector);
    const onScreen=!bearing.rear&&visible({x:s.origin.x,y:s.origin.y,z:s.origin.z,center:0});
    out.push({id:s.id,sourceId:s.sourceId,kind:s.kind,vector,...bearing,onScreen,distance:s.distance,remaining:s.remaining,
      locked:s.locked,blink:s.blink,grade:s.grade,power:shotPower(s.grade)});
  }
  return out.sort((x,y)=>x.remaining-y.remaining).slice(0,limit);
}

export function threatDisplay(run,level='all',visible=()=>false){
  if(!run.threats||!warningsEnabled(run))return null;
  const arrows=[],hits=[],locks=[],lamps=new Set(),edges=new Set(),distinct=new Set();
  const shots=announcedWarnings(run,visible),shotLamps=new Map(),shotEdges=new Map();
  for(const shot of shots){
    const light=shotLight(shot);
    distinct.add(shot.id);
    if(shot.onScreen)continue;
    // Off the glass: the canopy sector (six zones in the headset) and the flat screen edge blink with the shot.
    for(const sector of shot.rear?[shot.sector,'rear']:[shot.sector])if(sector!=='main')shotLamps.set(sector,Math.max(shotLamps.get(sector)??0,light));
    shotEdges.set(shot.edge,Math.max(shotEdges.get(shot.edge)??0,light));
  }
  const showAll=level==='all',normal=level==='normal';
  const {actor:a,time,threats,incoming}=run;
  for(const contact of threats.arrows){
    const bearing=bearingOf(run,contact.vector);
    if(contact.point.dangerLamp&&bearing.sector!=='main'){
      lamps.add(bearing.sector);edges.add(bearing.edge);
      if(bearing.rear)lamps.add('rear');
    }
    if(!bearing.rear&&!contact.point.dangerLamp&&visible(contact.point))continue;
    if(level==='minimal'||normal&&!contact.attacking&&contact.distance>140)continue;
    if(arrows.length<(showAll?5:3))arrows.push({...contact,...bearing,label:arrows.length<2});
    if(contact.attacking||bearing.rear){
      if(bearing.sector!=='main')lamps.add(bearing.sector);
      distinct.add(contact.id);
      if(bearing.rear)lamps.add('rear');
    }
  }
  for(const lock of threats.locks){
    const bearing=bearingOf(run,lock.vector);
    if(locks.length<(showAll?2:1))locks.push({...lock,...bearing});
    if(bearing.sector!=='main')lamps.add(bearing.sector);
    distinct.add(lock.id);
    if(bearing.rear)lamps.add('rear');
  }
  for(const hit of run.directionalHits??[]){
    const age=time-hit.time;if(age>=.50)continue;
    const bearing=bearingOf(run,hit.vector);
    hits.push({...hit,...bearing,age});
    if(bearing.sector!=='main')lamps.add(bearing.sector);
    edges.add(bearing.edge);
    distinct.add('hit');
    if(bearing.rear)lamps.add('rear');
  }
  let bullet=null;
  const others=[];
  if(incoming){
    bullet={...incoming,...bearingOf(run,vectorTo(a,incoming))};
    if(bullet.sector!=='main')lamps.add(bullet.sector);
    edges.add(bullet.edge);
    distinct.add('bullet');
    if(bullet.rear)lamps.add('rear');
    // Other started rounds closing in (EM, ER heavy): thinner arcs in the same ink, never the bullet itself.
    for(const t of run.incomingThreats??[]){
      if(!t.started||others.length>=2||Math.hypot(t.x-incoming.x,t.y-incoming.y,t.z-incoming.z)<.5)continue;
      others.push({id:t.id,period:t.period,...bearingOf(run,vectorTo(a,t))});
    }
  }
  if(a.hp<=a.maxHp*.30||distinct.size>=2)lamps.add('main');
  if(a.hp<=a.maxHp*.30)edges.add('top');
  return {arrows,locks,hits,bullet,lamps,edges,shots,shotLamps,shotEdges,others};
}

export class ThreatFeedback{
  constructor(){this.reset(null);}
  reset(run){this.run=run;this.lastHit=null;this.next={};}
  update(run,events,level,notify){
    if(run!==this.run)this.reset(run);
    if(!run.threats||!warningsEnabled(run))return;
    const now=run.time;
    const cue=(kind,vector,interval)=>{
      if(!vector||now<(this.next[kind]??0))return;
      this.next[kind]=now+interval;
      notify(kind,vector,bearingOf(run,vector));
    };
    const hit=run.directionalHits?.at(-1);
    if(hit&&this.lastHit!==hit){this.lastHit=hit;cue('hit',hit.vector,.26);}
    cue('lock',run.threats.locks[0]?.vector,1.05);
    if(events.some(e=>e.type==='incomingPing')&&run.incoming)cue('incoming',vectorTo(run.actor,run.incoming),.105);
    if(level==='minimal')return;
    const rear=run.threats.arrows.find(c=>c.distance<(level==='normal'?90:155)&&bearingOf(run,c.vector).rear);
    cue('rear',rear?.vector,1.35);
  }
}
