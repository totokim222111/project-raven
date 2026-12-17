// S15-D · OS-INT 직관 회피 프로토콜 (design/stage_15 4 · 원안 "위험탄 직전(0.25초 내) QB 성공 시 EN +350 회복 & 1.5초 피해 +20%").
// A "위험탄" is a warned danger that will reach the pilot where it is now: an incoming round the HUD warns about (the
// incoming-threat list: damage 500+, blast or fuse rounds), the chapter 7 sniper's announced shot, a boss hazard about to
// fire on the pilot's spot (blast column, beam line, expanding ring) and chapter 15's warned strikes (JEPA's predicted
// impact ring, the lattice walls; the chapter files are read, not changed). A quick boost started while one of them is at
// most 0.25 s away arms a check; when the danger has passed without a hit of its weight the dodge succeeds: EN +350 (up
// to the generator's capacity, never while depleted, the SHU-01 rule) and 1.5 s of +20% weapon damage. No slow-motion
// (the original has none; chapter 15's own slow stays the chapter's, P-09 (a)), no count or cooldown (the original
// names none) and no HUD element: the EN gauge shows the refill.
import {center,horizontal,sphereEntry} from '../engine/space.mjs';
import {incomingThreats} from './incoming.mjs';
import {jepaRules} from './jepa-kit.mjs';
import {onLine} from './prophet-combat.mjs';

// Seconds the check waits after the danger was due (a round a frame late still counts as the danger).
export const intuitionGrace=.12;
// A hit at least this share of the danger's damage means the danger (or one as heavy) connected.
export const intuitionHitShare=.5;

// The soonest warned danger that reaches the pilot, {eta, damage, kind}, or null.
export function dangerAhead(run){
  const a=run.actor,point=center(a),t=run.time;
  let first=null;
  const consider=(eta,damage,kind)=>{if(eta>=0&&(!first||eta<first.eta))first={eta,damage,kind};};
  for(const s of incomingThreats(run))if(s.eta!=null)consider(s.eta,s.damage,'round');
  const sniper=run.shotAnnouncements?.get?.('archive-sniper');
  if(sniper?.origin&&sniper.fire>=t)consider(sniper.fire-t,sniper.damage??0,'sniper');
  for(const h of run.hazards??[]){
    if(h.foeId||h.hit?.has?.(a.id))continue;
    if(h.kind==='blast'&&h.age<0&&horizontal(a,h.pos)<h.radius+a.radius*.4&&a.y+a.center>=h.pos.y&&a.y<h.high)
      consider(-h.age,h.damage,'blast');
    else if(h.kind==='laser'&&h.age<0&&h.end&&Number.isFinite(sphereEntry(h.pos,h.end,point,a.radius+h.radius)))
      consider(-h.age,h.damage,'laser');
    else if(h.kind==='ring'&&a.y<h.high&&a.y+a.center>=h.pos.y){
      const reach=horizontal(a,h.pos)-h.width-a.radius*.5,at=reach/h.reach*h.life;
      if(reach>=0&&at>=Math.max(0,h.age))consider(at-h.age,h.damage,'ring');
    }
  }
  const s=run.prophet;
  if(s){
    const strike=jepaRules.predict,wall=jepaRules.lattice;
    for(const k of s.strikes??[])
      if(!k.fired&&k.fire>t&&horizontal(k.point,a)<=strike.radius+(a.radius??2)*.5&&a.y-k.point.y<strike.height)
        consider(k.fire-t,strike.damage,'strike');
    const L=s.lattice;
    if(L&&!L.fired&&L.fire>t&&onLine(L,a,wall.half+(a.radius??2)*.4))consider(L.fire-t,wall.damage,'lattice');
  }
  return first;
}

// OS-INT on a run: `dangerAhead` is read before the move that may start a quick boost (the pilot's course before the
// boost), `noteQuickBoost` arms the check when one started, `noteHit` sees every hit on the pilot (raw damage), `advance`
// runs every step; `damageScale` is the weapon damage multiplier now.
export function noteQuickBoost(run,danger){
  const spec=run.frame.intuition;
  if(!spec||run.intuitionCheck||run.actor.hp<=0)return null;
  if(!danger||danger.eta>spec.window+1e-9)return null;
  run.intuitionCheck={at:run.time,until:run.time+danger.eta+intuitionGrace,damage:danger.damage,kind:danger.kind,failed:false};
  return run.intuitionCheck;
}
export function noteHit(run,damage){
  const c=run.intuitionCheck;
  if(c&&!c.failed&&damage>=Math.max(1,c.damage*intuitionHitShare))c.failed=true;
}
export function advance(run){
  const c=run.intuitionCheck,spec=run.frame.intuition;
  if(!c||run.time<c.until)return;
  run.intuitionCheck=null;
  if(c.failed||run.actor.hp<=0)return;
  const a=run.actor;
  if(!a.enDepleted)a.en=Math.min(a.maxEn,a.en+spec.en);
  run.intuitionUntil=run.time+spec.seconds;
  run.intuitionDodges=(run.intuitionDodges??0)+1;
  run.emit('intuitionDodge',{kind:c.kind,en:spec.en,until:run.intuitionUntil,pos:center(a)});
}
export const damageScale=run=>run.frame.intuition&&run.time<(run.intuitionUntil??-Infinity)?run.frame.intuition.damage:1;
