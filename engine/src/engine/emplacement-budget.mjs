import {advanceAnnouncement,announceShot,endAnnouncement} from './announced-shots.mjs';
import {center,horizontal} from './space.mjs';

export const squadronVolley={damage:35,impact:18,count:1,windup:.68,reach:95,speed:64};
export const squadronShotSlots=4;
export const emplacementDpsCap=squadronShotSlots*squadronVolley.damage/squadronVolley.windup;
export const volleyDps=(u,v)=>v.damage*v.count/u.spec.cycle;
export const hasRayAim=u=>u.emplacement?.aim?.ray&&u.hp>0&&!u.departed&&
  (!u.spec.emplacementKind||u.emplacement.aim.locked);

export function availableEmplacementBudget(run){
  const load=run.units.reduce((sum,u)=>sum+(u.hp>0&&!u.departed&&u.emplacement?.budgetUntil>run.time+1e-8?
    u.emplacement.budgetDps:0),0);
  return (run.stage.emplacementDpsCap??emplacementDpsCap)-load;
}

const inRestArea=(actor,area)=>{
  const radius=area.safeRadius??area.radius??area.range??12;
  return horizontal(actor,area)<=radius&&
    Math.abs(actor.y-(area.height??area.y??0))<=(area.verticalRange??area.vertical??radius);
};

export function emplacementResting(run){
  return Boolean(run.arrival||run.combatComplete||run.cinematic||run.inputLocked||run.arenaCountdown||
    run.resumeHoldUntil>run.time||run.emplacementHoldUntil>run.time+1e-8||run.stage.mission?.emplacementCeasefire?.(run)||
    [run.stage.checkpoints,run.stage.services,run.stage.emplacementRestZones].some(areas=>areas?.some(z=>inRestArea(run.actor,z))));
}

export function startFixedVolley(run,u,volley,point,{keepStartCue=false}={}){
  const e=u.emplacement,cost=volleyDps(u,volley);
  if(cost>availableEmplacementBudget(run)+1e-8)return false;
  const fire=run.time+volley.windup;
  e.aim={started:run.time,point,ray:Boolean(volley.ray),fired:false};
  e.budgetDps=cost;
  e.budgetUntil=fire+(volley.count-1)*(volley.interval??0)+u.spec.cycle;
  announceShot(run,'emplacement:'+u.id,{sourceId:u.id,kind:volley.ray?'laser':'volley',origin:center(u),
    damage:volley.damage,target:point,fire,directionWarning:true,sound:true,legacyStartCue:keepStartCue});
  return true;
}

export function lockFixedVolley(run,u,dt){
  const aim=u.emplacement.aim;
  if(!aim||aim.locked||u.aim.left>.1+dt)return true;
  if(run.units.some(v=>v!==u&&hasRayAim(v)))return false;
  aim.locked=true;
  const warning=run.shotAnnouncements.get('emplacement:'+u.id);
  warning.lockAt=run.time;
  advanceAnnouncement(run,warning);
  return true;
}

export function fixedVolleyAttack(run,u){
  const aim=u.emplacement.aim;
  if(!aim)return null;
  aim.fired=true;
  endAnnouncement(run,'emplacement:'+u.id);
  return {kind:aim.ray?'laser':'volley',started:aim.started,launch:run.time,told:true,warningAt:aim.started};
}

export function finishFixedVolley(run,u,readyAt=run.time){
  const e=u.emplacement;
  if(e.aim)e.budgetUntil=e.aim.fired?readyAt:0;
  e.aim=null;
  endAnnouncement(run,'emplacement:'+u.id);
}

export function syncFixedVolley(run,u){
  const {aim}=u.emplacement;
  if(!aim)return;
  if(!u.aim&&!u.abyssAttack){finishFixedVolley(run,u);return;}
  const fire=u.abyssAttack?.at??run.time+u.aim.left;
  const shot=run.shotAnnouncements.get('emplacement:'+u.id);
  if(shot){shot.fire=fire;shot.origin=center(u);}
  const burst=u.aim?(u.aim.rounds-1)*(u.aim.volley.interval??0):0;
  u.emplacement.budgetUntil=fire+burst+u.spec.cycle;
}
