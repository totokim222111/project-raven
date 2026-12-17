import {Sortie,idleInput} from '../engine/src/engine/combat.mjs';
import {frames} from '../engine/src/content/frames.mjs';
import {weapons} from '../engine/src/content/weapons.mjs';
import {freshMount,restoreMount} from '../engine/src/engine/armament.mjs';
import {center,freshTravel,unit} from '../engine/src/engine/space.mjs';
import {parts} from './parts.mjs';
import {harborStage,terrainHeight,unitTypes} from './field.mjs';

const base=frames.commander;
const enUnits=2400/base.en;
const actions={carbine:'burst',rapid:'rapid',scatter:'rapid',blade:'blade',blast:'nova',laser:'beam',missile:'seeker',vertical:'funnel',shield:'shield',orbit:'orbit'};
const pilotHeight=5.2;
function fitWeapon(part,stats){
  if(!part)return {action:'empty',projectiles:0,capacity:0};
  const action=actions[part.kind],type=weapons[action];
  const w={...type,action,part,damage:part.damage,impact:part.impact,directHit:part.direct,range:part.range,
    projectiles:1,capacity:part.capacity||null,cycle:part.cycle,cost:0,magazine:0,reload:0,velocity:type?.velocity??0};
  if(part.kind==='carbine'||part.kind==='rapid'){
    // This carbine is fully automatic. The Gulf rifle supplies the muzzle speed.
    Object.assign(w,{magazine:part.mag,reload:part.reload,burst:0});
  }else if(part.kind==='missile'||part.kind==='vertical'){
    Object.assign(w,{projectiles:part.burst,lockTime:stats.missileLock,spread:0,ignition:part.kind==='vertical'?.48:type.ignition});
  }else if(part.kind==='blade'){
    const template=frames.luna.weapons[1],light=part.id==='jb-02';
    Object.assign(w,{cycle:light?.78:template.cycle,chainMax:part.burst,chainRefill:part.chainRefill,
      cost:type.cost*enUnits,driveDistance:stats.qb*.255,edgeReach:light?21:25,
      chaseSpeed:stats.assaultSpeed*1.28,chaseDistance:stats.assaultSpeed*1.28*(light?.50:.73)});
    w.engageRange=w.driveDistance+w.edgeReach+w.chaseDistance;
  }else if(part.kind==='blast'){
    Object.assign(w,{gravity:0,velocity:109,blastRadius:part.splash,propulsion:'rocket'});
  }else if(part.kind==='scatter'){
    w.damage/=part.pellets;w.impact/=part.pellets;
  }else if(part.kind==='orbit')w.cycle=part.duration+part.cycle;
  return w;
}

class Contact{
  get stun(){return this.stagger;}
  get acs(){return this.impact;}
}
export function harborUnit(id,kind,group,x,z,alt){
  const t=unitTypes[kind],y=terrainHeight(x,z)+(alt||t.size*.60);
  return Object.assign(new Contact(),{id,kind,group,x,y,z,center:0,radius:t.size*.85,hp:t.ap,maxHp:t.ap,
    spec:{model:kind,name:t.name,boss:kind==='boss',elite:['ace','wall'].includes(kind),impactClass:kind==='wall'?'barrier':null},
    impact:0,stability:t.acs,stagger:0,staggerDuration:kind==='boss'?5:3,impactRecovery:22,
    vx:0,vy:0,vz:0,recoil:0,recoilGrace:0,flash:0,hurt:0,...freshTravel(x,y,z),
    cooldown:1.8+id%4*.48,anchorX:x,anchorZ:z,alt:alt||0,yaw:Math.PI,pattern:0,wind:0,dodge:0,dodgeWait:0});
}

// The pilot view reads the same actor as the old combat engine. World y here is the
// cockpit datum used by the Raven mesh, stage triggers and HUD. The engine uses feet.
function pilotView(engine){
  const a=engine.actor,v=engine.view,p={};
  const field=(key,object,source,offset=0)=>Object.defineProperty(p,key,{enumerable:true,
    get:()=>object[source]+offset,set:value=>{object[source]=value-offset;}});
  for(const [key,source] of Object.entries({x:'x',z:'z',vx:'vx',vy:'vy',vz:'vz',ap:'hp',en:'en',acs:'impact',
    stun:'stagger',kits:'repair',hit:'hurt',guard:'guard',qb:'qb',speed:'speedMps',bodyYaw:'yaw'}))field(key,a,source);
  field('y',a,'y',pilotHeight);field('yaw',v,'yaw');field('pitch',v,'pitch');
  Object.defineProperties(p,{ab:{enumerable:true,get:()=>Number(a.ab)},charging:{enumerable:true,get:()=>a.abPhase==='charge'?.70-a.abElapsed:0}});
  return p;
}
function rack(w,saved){
  const m=saved?restoreMount(w,saved):freshMount(w);
  Object.assign(m,{id:w.part?.id??null,charge:0,charged:false,orb:saved?.orb??0,auto:saved?.auto??0});
  Object.defineProperty(m,'ammo',{get:()=>m.remaining??0});
  return m;
}
export class RavenSortie extends Sortie{
  constructor(mission){
    super('commander',{},harborStage);
    this.mission=mission;
    const s=mission.stats;
    this.frame={...base,ravenFlight:true,drive:s.flight,jumpScale:s.jumpScale,id:'legacy-dump',ap:s.ap,en:s.en,speed:s.speed,assaultSpeed:s.assaultSpeed,
      qb:{...base.qb,speed:s.qb,duration:s.qbDuration,cooldown:s.qbCooldown,rise:s.qbRise,cost:base.qb.cost*enUnits*s.qbCost*s.boostCost},flightDrain:base.flightDrain*enUnits,
      assaultStartCost:base.assaultStartCost*enUnits,assaultDrain:base.assaultDrain*enUnits,
      recharge:base.recharge*enUnits*s.efficiency/2100,armorReduction:s.mitigation*100,
      softLockScale:s.tracking/58,sightFire:true,sightHeight:pilotHeight+1,mountScale:4.42/2.45,
      weapons:['ra','la','rs','ls'].map(slot=>fitWeapon(parts[mission.assembly[slot]],s))};
    Object.assign(this.actor,{y:terrainHeight(0,0),center:4.42,radius:2.95,maxHp:s.ap,hp:s.ap,maxEn:s.en,en:s.en,
      stability:s.stability,staggerDuration:1.5,impactRecovery:140,repair:3,guard:0,speedMps:0});
    this.mounts=this.frame.weapons.map(w=>rack(w));
    this.pilot=pilotView(this);
  }
  // The harbor owns encounters, transmissions, special rewards and objective gates.
  progress(){this.mission?.progression();}
  radio(){}
  assistPower(){}
  cancelPattern(u){u.wind=0;u.rush=null;u.volley=null;}
  enemy(u,dt){if(!u.stagger&&!u.recoil)this.mission.flyContact(u,dt);}
  movePlayer(input,dt){
    this.actor.guard=Math.max(0,this.actor.guard-dt);
    super.movePlayer(input,dt);
  }
  emit(type,data={}){
    const m=this.mission;if(!m)return;
    const kind=data.slot==null?data.action:this.frame.weapons[data.slot].part?.kind;
    m.emit(type,{...data,kind:kind??data.kind});
  }
  hit(foe,damage,impact,by,pos,direct=1,action='',source=null,swing=null){
    if(this.status!=='active'||foe.hp<=0)return;
    const staggered=foe.stagger>0;
    if(foe===this.actor){
      const guard=foe.guard>.60?.22:foe.guard>0?.55:1;
      damage*=guard;impact*=guard;
    }else{
      damage*=this.mission.stats.attack;
      if(foe.kind==='wall'&&!foe.stagger&&source){
        const dx=source.x-foe.x,dz=source.z-foe.z,len=Math.hypot(dx,dz);
        if(len>.01&&(dx*Math.sin(foe.yaw)-dz*Math.cos(foe.yaw))>.56*len&&source.y-foe.y<22){
          if(action==='blade')impact*=1.5;else damage*=.25;
        }
      }
    }
    super.hit(foe,damage,impact,by,pos,direct,action,source,swing);
    if(foe===this.actor){
      if(foe.hp<=0){this.status='lost';this.mission.emit('lost');}
    }else{
      if(!staggered&&foe.stagger){this.cancelPattern(foe);foe.dodge=0;foe.cooldown=Math.max(foe.cooldown,.65);}
      this.mission.afterHit(foe);
    }
  }
  commitRound(slot){
    const n=super.commitRound(slot);
    this.mission.ammoCost+=n*(this.frame.weapons[slot].part?.fee??0);
    return n;
  }
  releaseRound(slot){
    const w=this.frame.weapons[slot],part=w.part,mount=this.mounts[slot];
    if(part?.kind==='shield'||part?.kind==='orbit'){
      if(!this.commitRound(slot))return null;
      if(part.kind==='shield')this.actor.guard=.84;
      else{mount.orb=part.duration;mount.auto=0;}
      this.mission.emit(part.kind==='shield'?'guard':'orbit');
      return {origin:center(this.actor),dir:{x:0,y:0,z:-1}};
    }
    if(part?.kind==='laser')w.damage=mount.charged?part.charged:part.damage;
    return super.releaseRound(slot);
  }
  shot(owner,from,dir,speed,damage,impact,range,style,target,slot,spread=0,w=null){
    const part=w?.part;
    if(owner==='player'&&part?.kind==='scatter'){
      let p;
      for(let i=0;i<part.pellets;i++){
        const a=i*2.39996,r=.052*Math.sqrt(i/(part.pellets-1));
        const d=unit(dir.x+Math.cos(this.view.yaw)*Math.cos(a)*r,dir.y+Math.sin(a)*r,dir.z+Math.sin(this.view.yaw)*Math.cos(a)*r);
        p=super.shot(owner,from,d,speed,damage,impact,range,style,null,slot,0,w);
      }
      return p;
    }
    if(owner==='player'&&w?.lockTime){
      // Separate physical launcher tubes. All point along the sightline at ignition.
      const tube=this.salvoTube++%w.projectiles,offset=(tube-(w.projectiles-1)/2)*.44;
      from={x:from.x+Math.cos(this.view.yaw)*offset,y:from.y,z:from.z+Math.sin(this.view.yaw)*offset};
      if(target&&this.salvoTargets?.length)target=this.salvoTargets[tube%this.salvoTargets.length].id;
    }
    return super.shot(owner,from,dir,speed,damage,impact,range,style,target,slot,spread,w);
  }
  useWeapon(slot){
    const w=this.frame.weapons[slot];
    if(w.lockTime&&!this.mounts[slot].cool){
      this.salvoTube=0;this.salvoTargets=this.canGuide(w)?this.mission.salvoTargets(this.target,w.range):null;
    }
    return super.useWeapon(slot);
  }
  flyShots(dt){
    // The vertical rack climbs only after leaving its tube and only when a lock was paid for.
    for(const s of this.projectiles){
      if(!s.target||s.weapon?.part?.kind!=='vertical'||s.age<.09||s.age>=s.weapon.ignition)continue;
      const up=unit(s.vx,s.vy+s.speed*dt*2.3,s.vz);
      s.vx=up.x*s.speed;s.vy=up.y*s.speed;s.vz=up.z*s.speed;
    }
    super.flyShots(dt);
  }
  tickHazards(dt){
    this.mission.advanceRings(dt);
    for(const [slot,m] of this.mounts.entries()){
      if(m.orb<=0)continue;m.orb=Math.max(0,m.orb-dt);m.auto-=dt;
      if(m.auto>0)continue;
      const w=this.frame.weapons[slot],near=this.units.filter(u=>u.hp>0&&Math.hypot(u.x-this.actor.x,u.z-this.actor.z)<w.range&&this.visible(this.actor,u))
        .sort((a,b)=>Math.hypot(a.x-this.actor.x,a.z-this.actor.z)-Math.hypot(b.x-this.actor.x,b.z-this.actor.z))[0];
      if(!near)continue;m.auto=.40;
      const origin={x:this.actor.x+5*Math.cos(this.time*3),y:this.pilot.y+7,z:this.actor.z+5*Math.sin(this.time*3)};
      this.shot('player',origin,unit(near.x-origin.x,near.y-origin.y,near.z-origin.z),180,w.damage,w.impact,w.range,'orbit',null,slot,0,w);
    }
  }
  tick(dt,c){
    this.fireSight=c.sight;
    const i=idleInput();
    Object.assign(i,{x:c.moveX||0,z:c.moveY||0,lookX:c.turn||0,lookY:c.tilt||0,fly:!!c.fly,ab:!!c.ab,qb:!!c.qb,
      repair:!!c.repair,lock:!!c.lock,cycle:c.cycle||0,cycleAxis:c.cycleAxis});
    for(const [slot,w] of this.frame.weapons.entries()){
      const held=!!c.shoot?.[slot],m=this.mounts[slot];
      if(w.part?.kind==='laser'){
        if(m.cool||this.braces[slot]||this.actor.stagger||this.actor.recoil){m.charge=0;continue;}
        if(held){m.charge=Math.min(1.1,m.charge+dt);continue;}
        i.fire[slot]=m.charge>0||!!c.press?.[slot];m.charged=m.charge>=.7;m.charge=0;
      }else i.fire[slot]=held||!!c.press?.[slot];
    }
    super.step(i,dt);
  }
  restore(saved){
    const a=this.actor;
    Object.assign(a,{...saved.position,hp:a.maxHp,en:a.maxEn,repair:saved.repair});
    Object.assign(this.view,saved.view);this.time=saved.time;
    this.mounts=this.frame.weapons.map((w,i)=>rack(w,saved.mounts[i]));
    this.units=saved.units.map(s=>Object.assign(new Contact(),s));
    this.kills=saved.kills;this.serial=saved.serial;
  }
  snapshot(){
    const {x,y,z,yaw,repair}=this.actor;
    return structuredClone({position:{x,y,z,yaw},repair,view:this.view,time:this.time,
      mounts:this.mounts,units:this.units,kills:this.kills,serial:this.serial});
  }
}
