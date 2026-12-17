// S10-A · giant boss part-destruction system (C-4). Reused by later giant bosses (C-02~C-05): a giant is data.
// Each part is its own unit (its own AP, lock-on, hit sphere and HUD target box). The body unit carries the
// total AP and the boss bar. Damage a part takes is also taken off the body (a core part multiplies it).
// Parts ride on the body: their positions come from model-local anchors, the body yaw and its crouch.
//
// def = {boss:'unit id', scale, bodyArmor, joint:{armor, marked}, breakStagger, parts:[
//   {id, kind:'joint'|'core', name, at:[x,y,z] model metres (+X left, +Z forward), hp?, multiplier?, radius, drop?}
// ], phases:[{ap, parts:{kind, broken}}...]}
// A joint part is armoured (joint.armor) until a wingman marks it (joint.marked). A core part takes no damage
// until `exposed(r,boss,part)` and then passes damage times `multiplier` to the body.
import {center} from '../engine/space.mjs';

export function defineGiant(def){
  const ids=new Set(def.parts.map(p=>p.id));
  if(ids.size!==def.parts.length)throw new Error('giant parts need unique ids');
  for(const p of def.parts)if(p.kind==='joint'&&!(p.hp>0))throw new Error('joint '+p.id+' needs hp');
  return Object.freeze({...def,parts:Object.freeze(def.parts.map(p=>Object.freeze({...p})))});
}
const bodyOf=(r,def)=>r.units.find(u=>u.id===def.boss);
export const partOf=(def,id)=>def.parts.find(p=>p.id===id);
export const isPart=(def,u)=>Boolean(u&&def.parts.some(p=>p.id===u.id));

// Spawn records for the parts of one giant (at the body's position; placeParts moves them every tick).
export function partUnits(def,bodySpawn,types){
  return def.parts.map(p=>({id:p.id,type:types[p.kind]??p.kind,x:bodySpawn.x,y:bodySpawn.altitude??0,z:bodySpawn.z,
    altitude:bodySpawn.altitude??0,home:{x:bodySpawn.x,y:0,z:bodySpawn.z},giantPart:p.id}));
}
// Model-local metres -> world, with the six-chapter model frame (group.rotation.y = PI - yaw).
export function anchorWorld(def,u,at,drop=0){
  const k=def.scale??1,t=Math.PI-u.yaw,c=Math.cos(t),s=Math.sin(t);
  const x=at[0]*k,y=at[1]*k,z=at[2]*k;
  return {x:u.x+x*c+z*s,y:u.y+y-drop,z:u.z-x*s+z*c};
}
// Keep each live part on its anchor. Parts hang below their anchor by their sphere centre.
export function placeParts(r,def){
  const u=bodyOf(r,def);
  if(!u)return;
  const crouch=u.crouch??0;
  for(const p of def.parts){
    const v=r.units.find(w=>w.id===p.id);
    if(!v||v.departed)continue;
    if(u.hp<=0||u.departed){if(v.hp>0){v.hp=0;v.departed=true;}continue;}
    const pos=anchorWorld(def,u,p.at,crouch*(p.drop??(p.kind==='core'?1:.45)));
    v.x=pos.x;v.z=pos.z;v.y=pos.y-v.center;v.yaw=u.yaw;v.vx=v.vy=v.vz=0;
    v.travelVelocity??={x:0,y:0,z:0};
    if(p.kind==='core'){
      // The core mirrors the body AP (its target box reads the boss AP) and only takes hits while exposed.
      v.maxHp=u.maxHp+1;v.hp=u.hp+1;
      v.untargetable=!def.exposed(r,u,p);
    }
  }
}
// The share of a hit a part or the body lets through (multipliers; the engine applies the rest).
export function giantDamage(r,def,v,damage,{by,swing}={}){
  const u=bodyOf(r,def);
  if(!u||r.giantPassThrough)return damage;
  if(v===u)return by==='player'?damage*(def.bodyArmor??1):damage;
  const p=partOf(def,v.id);
  if(!p)return damage;
  if(by!=='player'&&by!=='third'&&by!=='ally')return 0;
  if(u.hp<=0)return 0;
  if(p.kind==='core'){
    if(!def.exposed(r,u,p))return 0;
    // A staggered body leaves the core open: the ACS direct-hit bonus applies to the core as well.
    // The mirror holds body AP + 1, so a hit never destroys the core unit itself; the body takes the loss.
    // S18/19-D · OS-CRIT '보스 노출 코어 … 최종 피해 +20%': the pilot's hits on an exposed core.
    const crit=by==='player'?r.frame?.critBonus??1:1;
    return Math.min(v.hp-1,damage*(p.multiplier??1)*(u.stagger>0?(def.openCore??1.5):1)*crit);
  }
  const marked=v.markedUntil>r.time;
  const armour=marked?def.joint.marked:def.armoured?.(r,u,p)===false?1:def.joint.armor;
  // S17-D · RL-09 '초고충격 관절 파괴탄': the pilot's joint-breaking round takes the joint armour off (never below a mark).
  const breaker=by==='player'&&r.frame?.weapons?.[swing?.slot]?.part?.jointBreaker;
  return damage*(breaker?Math.max(armour,breaker.armor):armour);
}
// After the engine applied a part hit: the AP it lost comes off the body; a broken joint staggers the body.
export function giantAfterHit(r,def,v,before,hooks={}){
  const u=bodyOf(r,def);
  const p=u&&partOf(def,v.id);
  if(!p||u.hp<=0)return;
  const lost=Math.max(0,before-v.hp);
  if(p.kind==='core'){
    // Core: the engine took `lost` off the mirror; put it on the body (already multiplied in giantDamage).
    if(lost>0)hooks.bodyDamage?.(u,lost,v);
    v.hp=Math.max(1,u.hp+1);
    return;
  }
  if(lost>0)hooks.bodyDamage?.(u,lost,v);
  if(v.hp<=0&&!v.giantBroken){
    v.giantBroken=r.time;
    hooks.broken?.(u,p,v);
  }
}
// Take AP off the body. The part hit already made its hit event and feedback; only a lethal remainder goes through
// the engine hit (pass-through: no armour, no multiplier) so the defeat path (destroy, bounty, boss down) is the engine's.
export function hurtBody(r,u,amount,source){
  if(u.hp<=0||amount<=0)return;
  amount=Math.round(amount);
  if(amount<u.hp){u.hp-=amount;u.hurt=2;return;}
  const pos=center(u);
  r.giantPassThrough=true;
  try{r.hit(u,u.hp,0,'player',pos,1,'beam',source??pos,null);}
  finally{r.giantPassThrough=false;}
}
export const brokenParts=(r,def,kind)=>def.parts.filter(p=>(!kind||p.kind===kind)&&r.units.some(v=>v.id===p.id&&v.giantBroken)).length;
export const liveParts=(r,def,kind)=>def.parts.filter(p=>(!kind||p.kind===kind)).map(p=>r.units.find(v=>v.id===p.id)).filter(v=>v&&v.hp>0&&!v.departed);
// Phase: the first rule reached wins (P-11: AP 65% or two joints broken, whichever comes first).
export function giantPhase(r,def,u){
  let phase=1;
  for(const [i,rule] of def.phases.entries()){
    const ap=rule.ap!=null&&u.hp<=u.maxHp*rule.ap;
    const parts=rule.parts&&brokenParts(r,def,rule.parts.kind)>=rule.parts.broken;
    if(ap||parts)phase=i+2;
  }
  return phase;
}
