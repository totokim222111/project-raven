// S11-A chapter 11 combat: roster, security turrets, the Frontier guards and Omni drones, Gpi's duel (an AI-pilot ace,
// T4) with her eight dots panels, the phases, the 40% retreat line and the 30% overwhelm judgement (P-10).
import {emplacements} from '../content/emplacements.mjs';
import {enemies} from '../content/stages.mjs';
import {flyEnemy,updateVolley} from '../engine/enemy-flight.mjs';
import {bearing,center,clamp,distance,horizontal,moveBody,unit,wallEntry,worldMeters,wrap} from '../engine/space.mjs';
import {openBoss} from './boss-combat.mjs';
import {definePanels,livePanels,panelState,recall,startConverge,startEncircle} from './dots-panels.mjs';
import {droneModel,dotsModel,gpiModel,guardModel} from './luna-kit.mjs';
import {cap,dome,domeRange,domeRoof,duel,ink,shaft,shaftRange} from './apex-layout.mjs';

export const gpiId='apex-gpi';
export const alive=u=>u?.hp>0&&!u.departed;
export const contact=(r,id)=>r.units.find(u=>u.id===id);
export const say=(r,n)=>r.radio('s11-t'+String(n).padStart(2,'0'));

const frame=(source,name,model,hp,stability,rest)=>({...enemies[source],boss:null,guard:null,fieldBoss:false,name,model,hp,stability,...rest});
const shot=(damage,speed,reach,impact,rest={})=>({windup:.6,count:1,interval:.15,damage,speed,reach:worldMeters(reach),impact,...rest});
// 원안 3.1: 프론티어 근위기 '정밀 빔 라이플(180)', 옴니 근위 드론 '3방향 빔 링 사격(95 × 3)'.
export const guardRifle=shot(180,210,420,72,{windup:.55,count:2,interval:.2});
export const droneRing={damage:95,impact:34,speed:150,reach:worldMeters(330),spread:.13,windup:.6,cycle:3.2};
const marker={unarmed:true,speed:0,altitude:0,volley:null,flightRole:'fixed'};
const emptyBoss={patterns:{},phases:[{at:1,rotation:[]},{at:.65,rotation:[]},{at:.30,rotation:[]}]};
// AP rows are 원안 3.1·3.2. Gpi's retreat line (AP 40% = 10,400) and the 30% overwhelm line (7,800) stay in 원안 AP
// units: the registry length scales only the AP above the retreat line (boss-combat loadBossPhaseMark).
export const apexEnemies={
  guard:frame('spam','프론티어 근위기',guardModel,6200,1480,{center:3.0,radius:3.1,speed:22,range:52,cycle:2.8,flightRole:'skirmisher',
    volley:guardRifle,damage:180,markerColor:0xbfe9ff}),
  drone:frame('drone','옴니 근위 드론',droneModel,1400,360,{center:1.2,radius:2.0,speed:30,range:44,cycle:droneRing.cycle,damage:95,unarmed:true}),
  gpi:frame('spam','지피 · 옴니 루나',gpiModel,26000,2950,{boss:emptyBoss,retreatAP:10400,speed:40,staggerDuration:1.3,
    directMultiplier:1.8,impactRecovery:190,center:4.6,radius:4.4,hullScale:1.5,markerColor:ink.moon}),
  dots:frame('drone','닷츠 판넬',dotsModel,1100,99999,{...marker,center:0,radius:1.3,hullScale:1.15,speed:43}),
};
export const gpiRules={
  retreat:10400,overwhelm:7800,phase2:.65,phase3:.525,
  // ① 루나 멀티 발칸 & 정밀 빔 라이플(195 × 2)
  rifle:{name:'루나 멀티 발칸 · 정밀 빔 라이플',tell:.5,damage:195,count:2,interval:.16,speed:290,reach:190,impact:95,
    vulcan:{count:8,interval:.05,damage:30,impact:12,speed:170,spread:.04}},
  // ② 루나 빔 세이버 3연격(680 × 3, 고속 돌진)
  saber:{name:'루나 빔 세이버 3연격',tell:.62,damage:680,impact:430,count:3,dash:.34,gap:.2,reach:10.5,cos:.42,recover:1.3,close:.7,commit:17},
  // ③ 닷츠 판넬 구형 포위(140 × 8) · ④ 2페이즈 '강제 결론' 수렴 빔(1,450)
  encircleEvery:[18,15,12.5],convergeEvery:[0,22,17],firstEncircle:2.2,firstConverge:3.5,uniqueGap:[5.4,4.8,4.2],
  // 원안 '압도적 2페이즈 공세를 끝까지 버텨내면': the forced conclusion's beams survived from phase 2 on.
  endure:7,
  range:46,hitStop:.45,ventImpact:.55,
};
export const gpiPanels=definePanels({owner:gpiId,type:'dots',
  ids:Array.from({length:8},(_,i)=>'apex-dots-'+(i+1)),spares:Array.from({length:48},(_,i)=>'apex-dots-r'+(i+1)),
  names:{encircle:'닷츠 판넬 · 구형 포위 일제 사격',converge:'닷츠 판넬 수렴 · 강제 결론'}});

// --- security turrets (보안 터릿 = EL·EG) ---------------------------------------------------------------------------------
const el=emplacements.EL,eg=emplacements.EG;
export const turretSpecs={EL:{...el,name:'아펙스 보안 터릿 · 레이저'},EG:{...eg,name:'아펙스 보안 터릿 · 기관포'}};
export const turretBounty=3000;
export function fitTurret(r,u){
  const kind=u.emplacement?.deployment?.apexRole;
  if(!kind)return;
  const spec=turretSpecs[kind];
  if(u.spec===spec)return;
  u.spec=spec;u.stability=spec.stability;u.bounty=turretBounty;
}

// --- Frontier guards: pairs that cross their fire, a pulse shield and a double quick boost ----------------------------
// 원안 '정밀 빔 라이플 + 전방위 펄스 실드 + 2연속 QB · 2기 1조로 교차 사격 · 실드 브레이커나 차지 레일건으로 각개격파'.
export const guardRules={shieldEvery:10,shieldSeconds:2.4,shieldDamage:.3,qbCooldown:5.2,qbSpeed:40,qbSeconds:.3,qbGap:.12,wake:150};
function guardPilot(r,u,dt){
  const t=r.time,a=r.actor;
  if(!u.awake){
    if(horizontal(u,a)>guardRules.wake&&!(u.hurt>0)){u.vx=u.vy=u.vz=0;u.yaw=bearing(u,a);return;}
    u.awake=t;u.shieldAt=t+3+(u.groupIndex??0)*2.2;u.qbReady=t+1.5;
  }
  if(t>=u.shieldAt){u.shieldUntil=t+guardRules.shieldSeconds;u.shieldAt=t+guardRules.shieldEvery;r.emit('apexShield',{id:u.id,pos:center(u),seconds:guardRules.shieldSeconds});}
  const q=u.apexQB;
  if(q){
    const k=t<q.until?1:t<q.until+guardRules.qbGap?0:t<q.until+guardRules.qbGap+guardRules.qbSeconds?1:-1;
    if(k<0){u.apexQB=null;}
    else{
      if(k>0)moveBody(u,Math.sin(q.yaw)*guardRules.qbSpeed*(t<q.until?1:-1),-Math.cos(q.yaw)*guardRules.qbSpeed*(t<q.until?1:-1),dt,r.stage);
      u.yaw=bearing(u,a);updateVolley(r,u,dt,guardRifle);return;
    }
  }
  // A hit (or a shot in flight at it) starts the double quick boost: sideways, then back across.
  if(u.hurt>1.9&&t>=u.qbReady&&!u.aim){
    const side=(u.groupIndex??0)%2?1:-1;
    u.apexQB={yaw:bearing(u,a)+side*Math.PI/2,until:t+guardRules.qbSeconds};u.qbReady=t+guardRules.qbCooldown;
    r.emit('enemyBoost',{id:u.id,pos:center(u),dx:Math.sin(u.apexQB.yaw),dz:-Math.cos(u.apexQB.yaw)});
    return;
  }
  // Pair crossfire: each guard of a pair keeps its own flank of the pilot.
  flyEnemy(r,u,dt);
  const side=(u.groupIndex??0)%2?1:-1,yaw=bearing(a,u)+side*.45;
  const goal={x:a.x+Math.sin(yaw)*48,z:a.z-Math.cos(yaw)*48};
  const d=horizontal(u,goal);
  if(d>6){const k=Math.min(u.spec.speed*.55,d)/d;moveBody(u,(goal.x-u.x)*k,(goal.z-u.z)*k,dt,r.stage);}
  updateVolley(r,u,dt,guardRifle);
}

// --- Omni guard drones: fast circles in the shaft, a three-way beam ring -----------------------------------------------
function dronePilot(r,u,dt){
  const t=r.time,a=r.actor;
  if(!u.awake){
    const near=Math.abs(a.y-u.y)<70&&shaftRange(a)<shaft.r&&a.y>shaft.floor-1||u.hurt>0;
    if(!near){u.vx=u.vy=u.vz=0;u.y=(u.home?.y??u.y)+Math.sin(t*1.3+u.seed)*.8;return;}
    u.awake=t;u.cool=1.2+(u.groupIndex??0)%4*.6;
  }
  // Circle the shaft axis at the pilot's band (radius 34~62 m), turning fast; never above the hatch slab.
  const dir=(u.groupIndex??0)%2?1:-1,ang=(u.orbit??=Math.atan2(u.x-shaft.x,shaft.z-u.z))+dir*.62*dt;u.orbit=ang;
  const rad=40+((u.groupIndex??0)%3)*10,band=clamp(a.y+8+Math.sin(t*.9+u.seed)*6,shaft.floor+6,shaft.top-10);
  const goal={x:shaft.x+Math.sin(ang)*rad,z:shaft.z-Math.cos(ang)*rad};
  const dx=goal.x-u.x,dz=goal.z-u.z,dd=Math.hypot(dx,dz),pace=Math.min(u.spec.speed,dd*3);
  if(dd>1e-3)moveBody(u,dx/dd*pace,dz/dd*pace,dt,r.stage);
  u.y=clamp(u.y+clamp(band-u.y,-12*dt,12*dt),shaft.floor+3,shaft.top-6);
  u.yaw=bearing(u,a);
  u.cool-=dt;
  const o=center(u),p=center(a);
  if(!u.ringAim&&u.cool<=0&&distance(o,p)<droneRing.reach&&r.visible(u,a)){
    u.ringAim={at:t+droneRing.windup,point:{x:p.x+a.vx*.2,y:p.y+a.vy*.2,z:p.z+a.vz*.2}};
    r.emit('counterAim',{id:u.id,pos:o});
  }
  if(u.ringAim&&t>=u.ringAim.at){
    const aim=u.ringAim.point,yaw=bearing(o,aim),pitch=Math.atan2(aim.y-o.y,horizontal(o,aim));
    if(wallEntry(o,aim,r.stage)===Infinity)for(const k of [-1,0,1]){
      const y=yaw+k*droneRing.spread,dirv={x:Math.sin(y)*Math.cos(pitch),y:Math.sin(pitch),z:-Math.cos(y)*Math.cos(pitch)};
      r.shot('enemy',o,dirv,droneRing.speed,droneRing.damage,droneRing.impact,droneRing.reach,'beam',null,k+1).ownerId=u.id;
    }
    r.emit('enemyFire',{id:u.id,pos:o,dir:unit(aim.x-o.x,aim.y-o.y,aim.z-o.z),action:'beam'});
    u.ringAim=null;u.cool=droneRing.cycle*(.9+.2*r.random());
  }
}

// --- Gpi --------------------------------------------------------------------------------------------------------------------
const band=u=>(u.hp-gpiRules.retreat)/Math.max(1,u.maxHp-gpiRules.retreat);
// 원안 AP % on the playable band above the retreat line (40% = the end, 100% = full).
export const bandAt=pct=>(pct-.40)/.60;
function tell(r,u,kind,name,windup,announcedDamage){
  u.attackWarningUntil=Math.max(u.attackWarningUntil??0,r.time+windup);
  r.emit('warning',{id:u.id,kind,name,pos:center(u),windup,phase:u.bossPhase,announcedDamage});
  r.emit('incomingPing');
}
function holdShared(u,until){
  const brain=u.duelCombat;
  if(brain){brain.nextAttack=Math.max(brain.nextAttack??0,until);brain.laserAt=Math.max(brain.laserAt??0,until+1.5);if(brain.attack&&!brain.attack.signature)brain.attack=null;}
}
// Keep her in the chamber (no hiding above the moon ring or behind the shell).
export function containGpi(u){
  const d=domeRange(u),max=duel.radius-u.radius;
  if(d>max){u.x=dome.x+(u.x-dome.x)*max/d;u.z=dome.z+(u.z-dome.z)*max/d;}
  u.y=clamp(u.y,duel.floor,Math.min(duel.roof,domeRoof(domeRange(u))-14)-u.center);
}
function startUnique(r,u,kind){
  const t=r.time,a=r.actor,rule=gpiRules[kind];
  const at=t+rule.tell,warn=kind==='saber'?'charge':'laser';
  // The cast carries the warning's kind and fire time, so every hit of it reads as telegraphed (fairness receipts).
  u.apexAttack={kind,at,index:0,start:t,cast:{received:0,at,weapon:{kind:warn}},point:center(a),phase:'tell'};
  holdShared(u,at+(kind==='saber'?2.2:1.4));
  tell(r,u,warn,rule.name,rule.tell,rule.damage*rule.count);
  r.emit('counterAim',{id:u.id,pos:center(u)});
  r.emit('apexUnique',{id:u.id,kind,at,pos:center(u)});
}
function fireRifle(r,u,attack){
  const rule=gpiRules.rifle,o=center(u),a=r.actor,p=center(a),v=a.travelVelocity??{x:0,y:0,z:0};
  const lead=distance(o,p)/rule.speed*.85,aim={x:p.x+v.x*lead,y:p.y+v.y*lead,z:p.z+v.z*lead};
  const dir=unit(aim.x-o.x,aim.y-o.y,aim.z-o.z);
  const s=r.shot('enemy',o,dir,rule.speed,rule.damage,rule.impact,rule.reach,'beam',null,attack.index);
  Object.assign(s,{ownerId:u.id,bossRound:'rifle',bossAttack:attack.cast});
  if(attack.index===0){
    // The multi-vulcan spray around the rifle line (small rounds, a sideways step clears them).
    const w=rule.vulcan;
    for(let i=0;i<w.count;i++){
      const yaw=bearing(o,aim)+(i-(w.count-1)/2)*w.spread,pitch=Math.atan2(aim.y-o.y,horizontal(o,aim))+(i%2?.02:-.02);
      const d={x:Math.sin(yaw)*Math.cos(pitch),y:Math.sin(pitch),z:-Math.cos(yaw)*Math.cos(pitch)};
      const b=r.shot('enemy',o,d,w.speed,w.damage,w.impact,rule.reach,'enemy',null,i,i*w.interval);
      Object.assign(b,{ownerId:u.id,bossRound:'vulcan',bossAttack:attack.cast});
    }
    r.emit('bossSignature',{id:u.id,name:rule.name,pos:o});
  }
  r.emit('enemyFire',{id:u.id,pos:o,dir,action:'beam'});
}
function stepSaber(r,u,attack,dt){
  const rule=gpiRules.saber,a=r.actor,t=r.time,o=center(u),p=center(a);
  // Close in at the speed cap, then three committed slashes: each dash keeps the heading it started with (a sidestep
  // or a burst up clears it), then she recovers.
  const commit=()=>{attack.dir=unit(p.x-o.x,p.y-o.y,p.z-o.z);attack.until=t+rule.dash;attack.hit=false;attack.phase='slash';
    r.emit('apexSlash',{id:u.id,index:attack.index,pos:o});};
  if(attack.phase==='tell'){attack.phase='close';attack.until=t+rule.close;}
  if(attack.phase!=='slash'){const yaw=bearing(u,a);u.yaw=wrap(u.yaw+clamp(wrap(yaw-u.yaw),-5*dt,5*dt));}
  const drive=(d,speed)=>{moveBody(u,d.x*speed,d.z*speed,dt,r.stage);u.y+=clamp(d.y*speed*dt,-speed*dt,speed*dt);};
  if(attack.phase==='close'){
    if(distance(o,p)>rule.commit&&t<attack.until)drive(unit(p.x-o.x,p.y-o.y,p.z-o.z),cap);
    else commit();
    return;
  }
  if(attack.phase==='slash'){
    drive(attack.dir,cap);u.yaw=Math.atan2(attack.dir.x,-attack.dir.z);
    const ahead=(p.x-o.x)*Math.sin(u.yaw)-(p.z-o.z)*Math.cos(u.yaw);
    if(!attack.hit&&distance(o,p)<rule.reach&&ahead>distance(o,p)*rule.cos){
      attack.hit=true;r.hit(a,rule.damage,rule.impact,'enemy',p,1,'blade',o,{bossAttack:attack.cast},u.id);
    }
    if(t>=attack.until){
      attack.index++;
      if(attack.index>=rule.count){u.apexAttack=null;openBoss(r,u,'recovery',rule.recover);afterUnique(r,u,'saber');return;}
      attack.phase='gap';attack.until=t+rule.gap;
    }
    return;
  }
  if(attack.phase==='gap'&&t>=attack.until)commit();
}
function resolveUnique(r,u,dt){
  const attack=u.apexAttack,t=r.time;
  if(attack.kind==='saber'){if(t>=attack.at||attack.phase!=='tell')stepSaber(r,u,attack,dt);return;}
  if(t<attack.at){u.yaw=wrap(u.yaw+clamp(wrap(bearing(u,r.actor)-u.yaw),-3*dt,3*dt));return;}
  const rule=gpiRules.rifle;
  while(attack.index<rule.count&&t>=attack.at+attack.index*rule.interval){fireRifle(r,u,attack);attack.index++;}
  if(attack.index>=rule.count){u.apexAttack=null;openBoss(r,u,'recovery',.7);afterUnique(r,u,'rifle');}
}
function afterUnique(r,u,kind){
  const s=r.apex,phase=u.bossPhase??1;
  s.uniques=(s.uniques??0)+1;s.lastUnique=kind;
  s.nextUnique=r.time+gpiRules.uniqueGap[phase-1]*(kind==='saber'?1.15:1);
}
function chooseUnique(r,u){
  const s=r.apex,range=distance(center(u),center(r.actor));
  s.uniqueTurn=(s.uniqueTurn??0)+1;
  if(range<28||s.uniqueTurn%4===0&&range<70)return 'saber';
  return 'rifle';
}
// Panel attacks run on their own clock; Gpi holds her fire while the panels aim (one tell at a time on the glass).
function panelTurn(r,u){
  const s=r.apex,t=r.time,ps=panelState(r,gpiPanels),phase=u.bossPhase??1;
  if(ps.mode!=='dock'||u.apexAttack||u.stagger>0||u.recoil>0||!livePanels(r,gpiPanels).length)return false;
  if(phase>=2&&t>=s.nextConverge){
    if(startConverge(r,gpiPanels,u)){s.nextConverge=t+gpiRules.convergeEvery[phase-1];s.nextEncircle=Math.max(s.nextEncircle,t+8);holdShared(u,t+5);return true;}
  }
  if(t>=s.nextEncircle){
    if(startEncircle(r,gpiPanels,u)){
      s.nextEncircle=t+gpiRules.encircleEvery[phase-1];holdShared(u,t+gpiPanels.encircle.travel+gpiPanels.encircle.tell+.6);
      if(!s.panelsShown){s.panelsShown=true;say(r,6);}
      return true;
    }
  }
  return false;
}
function drift(r,u,dt){
  const t=r.time,a=r.actor,range=horizontal(u,a),yaw=bearing(u,a);
  const side=Math.sin(t*.41+u.seed)>0?1:-1;
  const pull=clamp((range-gpiRules.range)*.7,-18,20),strafe=14*side;
  const goal={x:u.x+Math.sin(yaw)*pull+Math.cos(yaw)*strafe,z:u.z-Math.cos(yaw)*pull+Math.sin(yaw)*strafe};
  const pace=Math.min(u.spec.speed,Math.hypot(goal.x-u.x,goal.z-u.z)*1.6),d=unit(goal.x-u.x,0,goal.z-u.z);
  moveBody(u,d.x*pace,d.z*pace,dt,r.stage);
  // A little above the pilot, pulled toward the chamber's middle band (no runaway climb to the moon ring).
  const height=clamp(a.y*.6+(dome.floor+24)*.4+5+Math.sin(t*.7+u.seed)*5,duel.floor+4,dome.floor+70);
  u.y+=clamp(height-u.y,-10*dt,10*dt);
  u.yaw=wrap(u.yaw+clamp(wrap(yaw-u.yaw),-2.6*dt,2.6*dt));
}
function gpiPilot(r,u,dt){
  const s=r.apex,t=r.time,a=r.actor;
  if(u.departing){
    // Retreat through the oculus above the moon ring.
    const up=Math.min(cap,30),d=unit(dome.x-u.x,0,dome.z-u.z),h=Math.max(.01,horizontal(u,dome));
    if(h>4)moveBody(u,d.x*Math.min(up,h*2),d.z*Math.min(up,h*2),dt,r.stage);
    u.y=Math.min(dome.apex+40,u.y+up*dt);u.vx=u.vy=u.vz=0;
    if(t>=u.departing)leave(r,u);
    return true;
  }
  if(s.stopAt!=null||s.duelAt==null){
    // Descent from the moon ring during T-03 and her stand-off until the duel opens.
    const goal=s.hoverAt??{x:u.x,y:u.y,z:u.z};
    const dx=goal.x-u.x,dz=goal.z-u.z,dd=Math.hypot(dx,dz);
    if(dd>.5)moveBody(u,dx/dd*Math.min(18,dd*1.5),dz/dd*Math.min(18,dd*1.5),dt,r.stage);
    u.y+=clamp(goal.y-u.y,-14*dt,14*dt);
    u.yaw=wrap(u.yaw+clamp(wrap(bearing(u,a)-u.yaw),-2*dt,2*dt));u.vx=u.vy=u.vz=0;
    return true;
  }
  containGpi(u);
  if(u.stagger>0||u.recoil>0){if(u.apexAttack&&u.apexAttack.kind!=='saber')u.apexAttack=null;else if(u.apexAttack?.phase!=='tell')u.apexAttack=null;return true;}
  if(u.apexAttack){resolveUnique(r,u,dt);containGpi(u);return true;}
  const ps=panelState(r,gpiPanels);
  if(panelTurn(r,u))return true;
  // While the panels line up and charge she holds her aim on the pilot (the converged beam comes from her line).
  if(ps.mode==='line'||ps.mode==='charge'||ps.mode==='beam'){u.vx=u.vy=u.vz=0;containGpi(u);return true;}
  const aiming=ps.mode==='aim'||ps.mode==='out'&&t>=ps.aimAt-.6;
  if(!aiming&&t>=(s.nextUnique??s.duelAt+3)&&(u.bossOpeningUntil??0)<=t&&r.visible(u,a)&&!(u.duelCombat?.attack)&&t>=(u.attackWarningUntil??0)){
    startUnique(r,u,chooseUnique(r,u));
    return true;
  }
  drift(r,u,dt);containGpi(u);
  return true;
}
export function pilot(r,u,dt){
  switch(u.type){
    case 'guard':if(u.stagger>0||u.recoil>0){u.apexQB=null;return true;}guardPilot(r,u,dt);return true;
    case 'drone':if(u.stagger>0||u.recoil>0)return true;dronePilot(r,u,dt);return true;
    case 'dots':u.vx=u.vy=u.vz=0;return true;
    case 'gpi':return gpiPilot(r,u,dt);
  }
  return false;
}
// Phases on the band above the retreat line: 2 at 원안 AP 65% (T-07), 3 at 52.5% (the forced conclusion presses).
export function advancePhase(r,u){
  if(!alive(u)||r.apex?.stopAt!=null)return null;
  const b=band(u),old=u.bossPhase??1;
  const phase=b<=bandAt(gpiRules.phase3)?3:b<=bandAt(gpiRules.phase2)?2:1;
  if(phase<=old)return null;
  u.bossPhase=phase;
  r.emit('bossPhase',{id:u.id,phase,pos:center(u)});
  return phase;
}
export function phaseChange(r,u,phase){
  const s=r.apex,t=r.time;
  if(phase>=2&&s.phase2At==null){
    // Hit-stop on her only (no invulnerability), then T-07 and the first forced conclusion.
    s.phase2At=t;u.recoil=Math.max(u.recoil??0,gpiRules.hitStop);u.apexAttack=null;
    s.nextConverge=t+gpiRules.firstConverge;
    r.emit('apexHitStop',{id:u.id,seconds:gpiRules.hitStop,pos:center(u)});
    say(r,7);
  }
  if(phase>=3&&s.phase3At==null){s.phase3At=t;s.nextConverge=Math.min(s.nextConverge,t+gpiRules.convergeEvery[2]*.5);}
}
// The duel ends: the retreat line (AP) or the forced conclusion survived (endure). P-10 judges the crossing hit.
export function stopDuel(r,u,cause,overkill=0){
  const s=r.apex;
  if(s.stopAt!=null)return false;
  s.stopAt=r.time;s.stopCause=cause;s.stopAp=u.hp;
  // P-10 (사용자 결정): a hit that crosses the 40% line is judged by its own value against the 30% line.
  s.crossing=cause==='ap'?{overkill:Math.round(overkill),wouldBe:Math.round(gpiRules.retreat-overkill)}:null;
  s.overwhelm=cause==='ap'&&gpiRules.retreat-overkill<gpiRules.overwhelm;
  Object.assign(u,{apexAttack:null,untargetable:true,attackWarningUntil:0,stagger:0,recoil:0});
  if(u.duelCombat)u.duelCombat.attack=u.duelCombat.boost=null;
  recall(r,gpiPanels);
  for(const p of r.projectiles)if(p.ownerId===u.id||String(p.ownerId).startsWith('apex-dots'))p.life=0;
  for(const v of r.units)if(v.hp>0&&!v.departed&&v.faction!=='ally'&&v.id!==u.id&&!v.panelOf)v.departed=true;
  s.hoverAt={x:u.x,y:clamp(u.y,duel.floor+4,duel.roof-10),z:u.z};
  r.emit('apexStop',{id:u.id,cause,overwhelm:s.overwhelm,crossing:s.crossing,pos:center(u)});
  say(r,8);
  return true;
}
export function leave(r,u){
  u.departed=true;
  for(const p of livePanels(r,gpiPanels))p.departed=true;
  r.emit('gpiDeparted',{id:u.id,pos:center(u)});
}
export function vent(r,u){
  // 원안 '수렴 빔을 횡 QB로 피한 직후 1.5초의 냉각 딜레이가 유일한 확실한 스태거 찬스'.
  openBoss(r,u,'recovery',gpiPanels.converge.vent);
  u.impact=Math.max(u.impact??0,u.stability*gpiRules.ventImpact);
  u.apexVentUntil=r.time+gpiPanels.converge.vent;
}
export {band};
