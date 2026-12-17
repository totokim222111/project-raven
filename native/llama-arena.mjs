// S9-D · arena A-06 Llama (라마 본함 커스텀). A 1:1 duel in the ALL-BENCH simulation venue that reuses the
// chapter 9 Llama: the same hull and coat (ark-combat arkEnemies.llama), the same unique attacks (open-weight
// pellet bazooka with its 1.6 s reload window, the 12-cell pirate carpet, the free volley) and the shared T5 arsenal.
// The bridge gun support of the original (pattern 3) is a boss-skill summon here (S-5 a): two simulation auxiliary
// turrets rise in phase 2 and cut to phase 3 when both fall. No other craft enters (C-25).
import {stageList} from '../content/stages.mjs';
import {bearing,center,clamp,horizontal,moveBody,terrainHeight,unit,wrap} from '../engine/space.mjs';
import {emplacements} from '../content/emplacements.mjs';
import {advancePhase,alive,arkEnemies,contact,fitTurret,llamaBazooka,llamaSalvo,llamaVolley,resolveUnique,startUnique,
  supportName} from './ark-combat.mjs';
import {arenaStage,buildArena} from './arena-venue.mjs';
import {prepareLlamaGear} from './llama-kit.mjs';

const source=stageList.find(stage=>stage.setting?.style==='tidal');
// The arena key of this opponent: its own armour, style and counter rows, apart from chapter 9's `llama`.
export const arenaLlamaId='arena-llama';
const boostCap=43.4;
// A rank (T5): the uniques come round sooner than on the bridge, and the soft enrage starts earlier.
export const arenaLlama={uniqueGap:.82,firstUnique:3.4,enrageSeconds:135,supportOpen:.8};
// ark-combat advancePhase reads these ids for the phase 3 cut, so the summons keep them.
const supportMounts=[{id:'ark-aux-1',x:-46,z:-74,side:-1},{id:'ark-aux-2',x:46,z:-74,side:1}];
export const supportZone='arena-llama-support';

function chooseUnique(r,u){
  const s=r.ark;
  if(s.queued){const kind=s.queued;s.queued=null;return kind;}
  if(u.bossPhase>=2&&!s.firstVolley){s.firstVolley=true;return 'volley';}
  const turn=s.uniqueTurn=(s.uniqueTurn??0)+1;
  if(u.bossPhase>=3)return turn%2?'volley':'vls';
  if(u.bossPhase===2)return ['bazooka','vls','volley'][turn%3];
  return turn%2?'bazooka':'vls';
}

function pilot(r,u,dt){
  const s=r.ark,t=r.time,a=r.actor;
  if(s.duelAt==null){
    s.duelAt=t;s.nextUnique=t+arenaLlama.firstUnique;u.en=u.maxEn=100;
    r.emit('arkDuel',{id:u.id,pos:center(u)});
  }
  if(!s.enraged&&t-s.duelAt>=arenaLlama.enrageSeconds){
    s.enraged=t;u.bossBalance.arsenal=Math.max(u.bossBalance.arsenal??1,1.8);r.emit('arkEnrage',{id:u.id,pos:center(u)});
  }
  if(u.stagger>0||u.recoil>0){u.arkAttack=null;return true;}
  if(u.arkAttack){
    const before=s.uniques??0;
    u.yaw=wrap(u.yaw+clamp(wrap(bearing(u,a)-u.yaw),-2.4*dt,2.4*dt));
    resolveUnique(r,u);
    // A rank: the bridge spacing between uniques, shortened (a chained follow-up keeps its own timing).
    if((s.uniques??0)>before&&!s.queued)s.nextUnique=t+(s.nextUnique-t)*arenaLlama.uniqueGap;
    return true;
  }
  const brain=u.duelCombat;
  if(!brain?.attack&&t>=s.nextUnique&&u.bossOpeningUntil<=t&&r.visible(u,a)&&t>=(u.attackWarningUntil??0)){
    startUnique(r,u,chooseUnique(r,u));
    return true;
  }
  // Heavy brawler: hold the near-mid band (25~45 m) and follow the pilot's altitude when the shared AI rests.
  const range=horizontal(u,a),yaw=bearing(u,a),side=Math.sin(t*.47+u.seed)>0?1:-1;
  const pull=clamp((range-35)*.6,-14,16),strafe=10*side;
  const goal={x:u.x+Math.sin(yaw)*pull+Math.cos(yaw)*strafe,z:u.z-Math.cos(yaw)*pull+Math.sin(yaw)*strafe};
  const speed=Math.min(u.spec.speed,Math.hypot(goal.x-u.x,goal.z-u.z)*1.4),d=unit(goal.x-u.x,0,goal.z-u.z);
  moveBody(u,d.x*speed,d.z*speed,dt,r.stage);
  const floor=terrainHeight(u,r.stage),height=clamp(a.y+6+Math.sin(t*.6+u.seed)*5,floor+2,floor+44);
  u.y=clamp(u.y+clamp(height-u.y,-9*dt,9*dt),floor,r.stage.limits.ceiling-12);
  u.yaw=wrap(u.yaw+clamp(wrap(yaw-u.yaw),-2*dt,2*dt));
  return true;
}

function update(r){
  const u=contact(r,arenaLlamaId);
  for(const v of r.units)fitTurret(r,v);
  if(!alive(u))return;
  advancePhase(r,u);
  // Summoned turrets take no lock or damage until their covers are up.
  for(const m of supportMounts){
    const v=contact(r,m.id);
    if(v)v.untargetable=v.hp>0&&(v.emplacement?.coverOpen??0)<1;
  }
}

function event(r,type,e){
  const s=r.ark;
  if(!s)return;
  if(type==='spawn'){const v=contact(r,e.id);if(v)fitTurret(r,v);}
  if(type==='bossPhase'&&e.id===arenaLlamaId&&e.phase===2&&!s.phase2At){
    // Phase 2 opens like the bridge: a 0.45 s hit-stop on the boss (no invulnerability), then the support summon.
    const u=contact(r,arenaLlamaId);
    if(u){u.recoil=Math.max(u.recoil??0,.45);u.arkAttack=null;r.emit('arkHitStop',{id:u.id,seconds:.45,pos:center(u)});}
    s.phase2At=r.time;s.nextUnique=Math.min(s.nextUnique??Infinity,r.time+1.2);
    if(!r.zones.has(supportZone)){
      r.zones.add(supportZone);
      r.emit('zone',{id:supportZone,pos:u?center(u):center(r.actor)});
      r.emit('bossSignature',{id:arenaLlamaId,name:supportName,pos:u?center(u):center(r.actor)});
    }
  }
}

function warning(r){
  const u=contact(r,arenaLlamaId),attack=u?.arkAttack;
  if(attack)return {volley:llamaVolley.name,vls:llamaSalvo.name,bazooka:llamaBazooka.name}[attack.kind];
  return '';
}

const supportTurret=(m,i)=>({id:m.id,type:'EM',x:m.x,z:m.z,altitude:0,
  emplacement:{yaw:0,activeWhen:r=>alive(contact(r,arenaLlamaId)),arkRole:'aux',optionalReward:0,
    cover:{openWhen:{phase:2,boss:arenaLlamaId},seconds:arenaLlama.supportOpen},group:{id:'ark-aux',team:i?'B':'A'}}});

export function llamaArena(entry,reward){
  const spec={...arkEnemies.llama,hp:entry.ap,stability:entry.acs,weapons:[{name:llamaBazooka.name}]};
  const stage=arenaStage(entry,{id:'arena-llama',grade:'A',episode:9,source,reward,spec,
    opponent:{id:arenaLlamaId,type:arenaLlamaId,altitude:6},
    extras:{EM:emplacements.EM},
    mission:{pilot,update,event,warning,
      // The summoned batteries hold fire while the free volley is announced (no stacked tells).
      emplacementCeasefire:r=>contact(r,arenaLlamaId)?.arkAttack?.kind==='volley',
      init(r){
        r.ark={radioDone:10,buff:0,podsClear:true};
        r.actor.staggerDuration=Math.min(r.actor.staggerDuration,1.2);
      }}});
  // Llama's coat weapons (BZ-08, twin pods: llama-kit) load under the loading cover like chapter 9's ark field, so the
  // traffic template that dresses her hull already has them.
  const buildVenue=s=>{
    const root=buildArena(s),board=root.userData.prepareEquipment;
    root.userData.prepareEquipment=async (...args)=>{await Promise.all([board?.(...args),prepareLlamaGear()]);};
    return root;
  };
  return {...stage,buildVenue,bossSpeedCap:boostCap,emplacementGroups:{'ark-aux':{order:['A','B'],interval:4}},
    emplacementDeployments:[{id:supportZone,when:{zone:supportZone},units:supportMounts.map(supportTurret)}]};
}
