// S16-D: the sixteenth shop tier's engine abilities (design/stage_16 4). Read by ContractSortie (sortie.mjs); no new HUD.
//   EMP-01 역해킹 재밍 캐논 — 'METR 계열 적기 3초간 행동 정지 + 방어력 -30%'. A damaging hit on a METR craft (the kill-switch
//     kit family: chapter 16's surveillance drones, kill-switch elites, deletion drones and commander; the later METR chapters
//     reuse the kit) jams it for `seconds`: ContractSortie.enemy skips its pilot (no move, no fire), a charging cast of the
//     kit is dropped (a fresh, warned cast follows the jam), a boss also opens (kind 'jam'), so chapter clocks that wait on an
//     opening hold too, and every hit meanwhile does 30% more. The same craft cannot be jammed again for `lockout` seconds
//     after a jam ends [기본값].
//   SH-07 궤도 배리어 프로젝터 — the raised guard (allDamage .40) covers allied wingmen inside its radius as well.
//   FLK-04 대공 산탄 플래크 캐논 — each of the six rounds bursts as it passes within the fuse of a hostile craft (or on
//     contact); every drone inside the blast is destroyed outright (no boss, field captain or emplacement).
//   OS-DEF 아군 호위 공명 모듈 — while an allied wingman (wingmen.mjs, faction 'ally') is inside 60 m (display): the pilot's
//     and that ally's attacks +10%, the damage both take −10%.
import {center,distance,sphereEntry,wallEntry} from '../engine/space.mjs';
import {openBoss} from './boss-combat.mjs';
import {commanderModel,eliteModel,eraserModel,watchModel} from './killswitch-kit.mjs';

// --- EMP-01 -------------------------------------------------------------------------------------------------------------
const metrModels=new Set([commanderModel,eliteModel,watchModel,eraserModel]);
export const metrCraft=u=>Boolean(u&&u.faction!=='ally'&&u.faction!=='neutral'&&!u.emplacement&&
  (u.spec?.metr||metrModels.has(u.spec?.model)||/^METR\s/.test(u.spec?.name??'')));
export const jammed=(r,u)=>Boolean(u&&u.jamUntil>r.time);
// Damage taken while jammed (방어력 −30%). A boss's jam opening carries no other opening bonus (boss-combat bossWindowDamage).
export const jamScale=(r,u)=>jammed(r,u)?1+(u.jamDefense??0):1;
// The kill-switch kit's charging casts (black-combat: the elite's EMP lens, the commander's pulse and railgun).
function dropCharge(u){
  for(const key of ['blackCast','blackAttack'])if(u[key]&&!u[key].fired)u[key]=null;
  u.blackCharge=false;u.blackAim=false;u.attackWarningUntil=0;
}
export function noteJam(r,u,part,before){
  const j=part?.jam,t=r.time;
  if(!j||!metrCraft(u)||u.hp<=0||!(u.hp<before)||u.jamUntil>t||u.jamReadyAt>t)return false;
  u.jamUntil=t+j.seconds;u.jamReadyAt=u.jamUntil+j.lockout;u.jamDefense=j.defense;
  u.vx=u.vy=u.vz=0;u.aim=null;if(u.flight)u.flight.dash=0;
  dropCharge(u);
  if(u.spec?.boss){if(u.pattern)r.cancelPattern(u);openBoss(r,u,'jam',j.seconds);}
  r.empJams=(r.empJams??0)+1;
  r.emit('empJam',{id:u.id,pos:center(u),seconds:j.seconds});
  return true;
}

// --- SH-07 ---------------------------------------------------------------------------------------------------------------
// The share of a hit an allied craft takes under the raised barrier (1 outside it).
export function barrierShare(r,u){
  const g=r.playerGuard;
  if(!(r.guardUntil>r.time)||!g?.radius||u?.faction!=='ally')return 1;
  return distance(center(u),center(r.actor))<=g.radius?g.allDamage:1;
}

// --- FLK-04 --------------------------------------------------------------------------------------------------------------
const hostile=u=>u.hp>0&&!u.departed&&!u.departing&&u.faction!=='ally'&&u.faction!=='neutral'&&!u.untargetable;
export const droneCraft=u=>Boolean(u&&!u.spec?.boss&&!u.spec?.fieldBoss&&!u.emplacement&&!u.spec?.emplacementKind&&
  (u.spec?.model==='drone'||u.type==='drone'||/드론/.test(u.spec?.name??'')));
// Before the rounds move: a flak round whose path this step passes within its fuse of a hostile craft bursts there.
export function flakFuses(r,dt){
  for(let j=r.projectiles.length-1;j>=0;j--){
    const p=r.projectiles[j],flak=p.owner==='player'&&p.weapon?.part?.flak;
    if(!flak)continue;
    const step=Math.min(dt,p.life),start={x:p.x,y:p.y,z:p.z},end={x:p.x+p.vx*step,y:p.y+p.vy*step,z:p.z+p.vz*step};
    let best=Infinity;
    for(const u of r.projectileTargets(p)){
      if(!hostile(u))continue;
      const entry=sphereEntry(start,end,center(u),flak.fuse+(u.radius??0)*.5);
      if(entry<best&&wallEntry(start,center(u),r.stage)===Infinity)best=entry;
    }
    if(best===Infinity)continue;
    const k=Math.max(0,Math.min(1,best)),pos={x:start.x+(end.x-start.x)*k,y:start.y+(end.y-start.y)*k,z:start.z+(end.z-start.z)*k};
    r.projectiles.splice(j,1);
    r.flakBursts=(r.flakBursts??0)+1;
    r.detonate(p,{pos});
  }
}
// After a flak burst: every drone inside the blast is destroyed (the pilot's kill, through the normal hit path).
export function flakSweep(r,p,pos){
  const radius=p.weapon.blastRadius;
  for(const u of [...r.units]){
    if(!hostile(u)||!droneCraft(u))continue;
    const c=center(u);
    if(distance(c,pos)>=radius+(u.radius??0)*.5||wallEntry(pos,c,r.stage)!==Infinity)continue;
    r.hit(u,u.hp*20+1e4,0,'player',c,1,'blast',pos,{slot:p.slot,heavy:true});
    if(u.hp<=0)r.flakDrones=(r.flakDrones??0)+1;
  }
}

// --- OS-DEF --------------------------------------------------------------------------------------------------------------
const wingNear=(r,u,radius)=>u.faction==='ally'&&u.wingman&&u.hp>0&&!u.departed&&!u.departing&&
  distance(center(u),center(r.actor))<=radius;
// Whether the resonance holds this step (one look per step).
export function resonance(r){
  const e=r.frame.escort;
  if(!e)return false;
  if(r.escortAt!==r.time){r.escortAt=r.time;r.escortOn=r.actor.hp>0&&r.units.some(u=>wingNear(r,u,e.radius));
    if(r.escortOn)r.escortSeconds=(r.escortSeconds??0)+(r.lastEscortStep!=null?r.time-r.lastEscortStep:0);r.lastEscortStep=r.time;}
  return r.escortOn;
}
export const escortAttack=r=>resonance(r)?r.frame.escort.attack:1;
export const escortGuard=r=>resonance(r)?r.frame.escort.guard:1;
// An allied wingman inside the resonance (its attacks and the hits it takes).
export const escortAlly=(r,u)=>Boolean(u&&resonance(r)&&wingNear(r,u,r.frame.escort.radius));
