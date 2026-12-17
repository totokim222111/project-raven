// S10-A · wingman (allied sortie) system (C-3). Reused by chapters 17·18·19·20·21·23·24·29: a wingman is data.
// An allied frame (an existing boss frame, faction 'ally') holds its post until it joins, then flies a formation
// slot beside the pilot, fires support shots at nearby hostiles and draws part of their fire (aggro share).
// Abilities are chapter data on timers or conditions (`every`/`first` seconds, or `when`); the chapter does the effect.
// Wingmen never die: at 1 AP they withdraw (원안 '격추 시 긴급 퇴각'); the chapter reads `retreated` for its bonus.
// No new HUD: allies show on the existing radar (teal) and speak on the ally radio lane (right).
//
// def = {id, type, post:{x,z,height}, slot:{side, up, back}, damageTaken, fire:{damage, impact, speed, reach, cycle, ink},
//        aggro:{range, share}, abilities:[{id, first, every, when(r,w), act(r,w,u)}]}
import {bearing,center,clamp,distance,horizontal,moveBody,terrainHeight,unit} from '../engine/space.mjs';

export function defineWingman(def){
  for(const key of ['id','type','post','slot'])if(!def[key])throw new Error('wingman needs '+key+': post, slot, type and id');
  return Object.freeze({...def,abilities:Object.freeze([...(def.abilities??[])])});
}
export const wingAlive=u=>Boolean(u&&u.hp>0&&!u.departed&&!u.departing);
export const wingUnit=(r,def)=>r.units.find(u=>u.id===def.id);
// Spawn records (one flight). The units carry faction 'ally' (never locked, never hit by the pilot's rounds).
export function wingSpawn(defs){
  return defs.map(def=>({id:def.id,type:def.type,x:def.post.x,z:def.post.z,altitude:def.post.height,faction:'ally',
    home:{x:def.post.x,y:def.post.height,z:def.post.z},wingman:def.id}));
}
export function wingState(r){return r.wing??={joined:false,joinedAt:null,retreated:new Set(),abilities:{},log:[]};}
export function joinWingmen(r,defs){
  const w=wingState(r);
  if(w.joined)return false;
  w.joined=true;w.joinedAt=r.time;
  for(const def of defs){
    for(const a of def.abilities??[])if(a.first!=null)w.abilities[def.id+':'+a.id]={next:r.time+a.first,uses:0};
  }
  r.emit('wingJoin',{ids:defs.map(d=>d.id),pos:center(r.actor)});
  return true;
}
// Formation slot in the pilot's heading frame (side + = right of the pilot).
function slotPoint(r,def){
  const a=r.actor,yaw=r.view?.yaw??a.yaw,fx=Math.sin(yaw),fz=-Math.cos(yaw);
  const {side,up,back}=def.slot;
  return {x:a.x+fz*-side+fx*-back,y:a.y+up,z:a.z-fx*-side+fz*-back};
}
function fly(r,u,goal,speed,dt){
  const before={x:u.x,z:u.z},dx=goal.x-u.x,dz=goal.z-u.z,d=Math.hypot(dx,dz);
  const pace=Math.min(speed,d*1.6);
  if(d>.05)moveBody(u,dx/d*pace,dz/d*pace,dt,r.stage);
  const blocked=d>.5&&Math.hypot(u.x-before.x,u.z-before.z)<pace*dt*.35;
  const floor=terrainHeight(u,r.stage);
  // Held by a wall: climb over it (allies never stall behind a block).
  const want=Math.max(goal.y+(blocked?14:0),floor+2.5);
  u.y=clamp(u.y+clamp(want-u.y,-22*dt,22*dt),floor,r.stage.limits.ceiling-4);
  u.vx=(u.x-before.x)/Math.max(dt,1e-6);u.vz=(u.z-before.z)/Math.max(dt,1e-6);u.vy=0;
  u.travelVelocity={x:u.vx,y:0,z:u.vz};
}
const hostile=u=>u.hp>0&&!u.departed&&!u.departing&&u.faction!=='ally'&&u.faction!=='neutral'&&!u.untargetable;
export function supportShot(r,u,target,fire){
  const origin=center(u),aim=center(target),dir=unit(aim.x-origin.x,aim.y-origin.y,aim.z-origin.z);
  const p=r.shot('third',origin,dir,fire.speed,fire.damage,fire.impact,fire.reach,fire.style??'pulse',target.id,0);
  Object.assign(p,{ownerId:u.id,abyssTarget:target,ink:fire.ink,wingShot:true});
  u.yaw=bearing(u,target);u.flash=.12;
  r.emit('enemyFire',{id:u.id,pos:origin,dir,action:fire.style??'pulse',color:fire.ink,ally:true});
  return p;
}
// One tick for every wingman: post or formation, support fire, ability timers, withdrawal.
export function flyWingmen(r,defs,dt,{pick}={}){
  const w=wingState(r);
  for(const def of defs){
    const u=wingUnit(r,def);
    if(!u||u.departed)continue;
    if(u.departing){
      // Withdrawal: climb out of the fight and leave after six seconds.
      u.y=Math.min(r.stage.limits.ceiling-2,u.y+18*dt);
      const away=unit(u.x-r.actor.x,0,u.z-r.actor.z);moveBody(u,away.x*30,away.z*30,dt,r.stage);
      if(r.time-u.departing>6)u.departed=true;
      continue;
    }
    const goal=w.joined?slotPoint(r,def):{x:def.post.x,y:def.post.height,z:def.post.z};
    if(w.joined&&def.hold)Object.assign(goal,def.hold(r,u)??{});
    fly(r,u,goal,w.joined?(def.speed??48):18,dt);
    if(!w.joined)u.yaw=bearing(u,r.actor);
    // Support fire at the nearest visible hostile in reach (the chapter may pick: marks, drones first).
    const f=def.fire;
    u.wingCool=(u.wingCool??f.cycle*.5)-dt;
    if(f&&u.wingCool<=0){
      const target=pick?.(r,def,u)??r.units.filter(v=>hostile(v)&&distance(center(v),center(u))<f.reach&&r.visible(u,v))
        .sort((a,b)=>distance(a,u)-distance(b,u))[0];
      if(target){supportShot(r,u,target,f);u.wingCool=f.cycle;}
      else u.wingCool=.4;
    }
    if(!w.joined)continue;
    for(const a of def.abilities??[]){
      const key=def.id+':'+a.id,st=w.abilities[key]??={next:a.first!=null?r.time+a.first:r.time,uses:0};
      if(a.limit!=null&&st.uses>=a.limit)continue;
      if(a.every!=null||a.first!=null){if(r.time<st.next)continue;}
      if(a.when&&!a.when(r,u))continue;
      if(a.act(r,u,def)===false)continue;
      st.uses++;st.last=r.time;if(a.every!=null)st.next=r.time+a.every;
      w.log.push({id:key,time:r.time});
      r.emit('wingAbility',{id:u.id,ability:a.id,pos:center(u)});
    }
  }
}
// Damage an ally takes (mission.damage): scaled, never lethal; at 1 AP it withdraws.
export function wingDamage(r,defs,u,damage,by){
  const def=defs.find(d=>d.id===u.id);
  if(!def)return null;
  if(by==='player'||u.departing||u.departed)return 0;
  const taken=Math.min(u.hp-1,damage*(def.damageTaken??1));
  if(u.hp-taken<=1+1e-6){
    u.departing=r.time;wingState(r).retreated.add(u.id);
    r.emit('wingRetreat',{id:u.id,pos:center(u)});
  }
  return Math.max(0,taken);
}
// Aggro share: which wingman (if any) a hostile craft fights instead of the pilot.
export function aggroTarget(r,defs,v){
  if(!wingState(r).joined)return null;
  for(const def of defs){
    const u=wingUnit(r,def);
    if(!wingAlive(u)||!def.aggro)continue;
    // FNV-1a of the craft id (stable per craft, spread across consecutive ids).
    let hash=2166136261;for(const c of v.id+def.id)hash=Math.imul(hash^c.charCodeAt(0),16777619);
    if((hash>>>0)%100<def.aggro.share*100&&horizontal(u,v)<def.aggro.range)return u;
  }
  return null;
}
export const wingSurvived=(r,defs)=>defs.every(def=>!wingState(r).retreated.has(def.id));
