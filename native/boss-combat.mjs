import {enemySpeed} from '../engine/assault-drive.mjs';
import {damageAttribute} from './parts.mjs';
import {arenaRoster,chapterRegistry} from './script.mjs';
import {bearing,center,clamp,distance,flightCeiling,horizontal,moveBody,terrainHeight,wallEntry,wrap} from '../engine/space.mjs';

// ACTION-3. Each entry gives tier (0 = spec), length, firepower, phase count and an optional
// arsenal pressure (default 1) that shortens the fast-laser interval and the fuse rotation.
// Length scales the damageable AP budget, including bosses with a retreat line.
// COMMON-0: the campaign rows live in the chapter registry (chapters.json `bossBalance`, keyed by chapter) and
// the arena rows in arena.json (`balance`, keyed by rank). Same numbers as before; tools may still adjust them here.
export const bossBalance={
  length:1,firepower:1,
  training:{'tr-03':{battery:[0,1,1,1]},'tr-05':{kinetic:[0,1,1,1],explosive:[0,1,1,1],acs:[0,1,1,1]}},
  campaign:Object.fromEntries(chapterRegistry.chapters.filter(c=>c.bossBalance).map(c=>[c.number,c.bossBalance])),
  arena:Object.fromEntries(arenaRoster.filter(e=>e.balance).map(e=>[e.rank,e.balance])),
};
export const bossTiers=[
  {tell:.8,fireGap:5.10,lanes:9,evade:Infinity,reposition:Infinity,chain:1},
  {tell:.8,fireGap:5.30,lanes:6,evade:11,reposition:Infinity,chain:1},
  {tell:.7,fireGap:4.95,lanes:7,evade:4.2,reposition:10.5,chain:2,punish:11},
  {tell:.6,fireGap:4.30,lanes:7,evade:4.8,reposition:8.4,chain:2,punish:8},
  {tell:.5,fireGap:3.65,lanes:8,evade:3.8,reposition:6.3,chain:3,punish:5.7},
  {tell:.45,fireGap:3.05,lanes:9,evade:2.65,reposition:4.8,chain:3,punish:3.65},
];
// Incoming kinetic, explosive, energy and ACS multipliers, including existing faction armor.
// ACTION-3c: at most 40% of these bosses are weak (>=1.10) to one attribute; see bossTraits.
export const bossArmor={
  bulwark:[.82,1.18,.96,.86],amenWarden:[1,.90,1.12,1.08],shrimp:[.96,1,.90,1.12],
  alpaca:[1.04,.92,1,1.15],koala:[1,1.15,.88,1],vicuna:[.88,1,1.15,.98],
  muse:[.88,1,1.15,1.05],sonnet:[.84,.96,.78,1.20],
  sd:[1.04,.82,.88,1.15],midjourney:[1.15,.86,.80,1],gem:[.80,1.02,1.20,.92],
  grok:[.80,1.04,.98,1.18],engine:[.93,1.17,1,.91],prototype:[.80,.96,1.15,.90],
  mistral:[1.15,.92,1.04,1.15],hyperclova:[.93,1.12,1.08,.84],
  claude:[.80,1.27,.83,.93],deepseek:[.80,1,1.20,.83],qwen:[.88,1.26,.69,1.04],
  'abyss-qwen':[.95,1.17,.82,.98],
  'guardrail-core':[1.06,1.20,.88,.85],
  // S9-A: ballistic and blast resistant pirate armour, weak to impact (stagger) - v2 8.2.
  llama:[.88,.88,1,1.18],
  // S10-A: C-01 furnace plate - heat (energy) and ACS resistant, no weakness (its weak points are its joints and core).
  spider:[.94,1,.86,.88],
  // S9-D: arena A-06 Llama (its own key; same pirate armour, a little less open to impact at A rank).
  'arena-llama':[.88,.88,1,1.15],
  // S11-A: Gpi (원안 '약점이 없는 정석 최강자'): no resistance, no weakness, a little steadier against impact.
  gpi:[.95,.95,.95,.92],
  // S12-A: Exaone's light sniper frame - e-war shielded (energy resistant), thin plating (kinetic weak).
  exaone:[1.12,1,.86,1],
  // S13-A: GLM's mirror plating turns beams (energy resistant) but cracks under blast; Kimi's light hover frame
  // drinks energy (resistant) and is thin against rounds (kinetic weak).
  glm:[.94,1.12,.84,1],kimi:[1.12,.94,.86,1],
  // S11/12-D: arena C-14 Exaone (its own key; the same e-war shielded light frame).
  'arena-exaone':[1.12,1,.86,1],
  // S14: MiniMax's patchwork armour starts even; in the fight it adapts (u.liveArmor, patch-combat.mjs learn()).
  minimax:[1,1,1,1],
  // S15: JEPA's absolute prediction barrier (chapter 15, survival: every round is read; the trait card shows all three
  // attributes resisted). It is not a balanced boss (no bossBalance row), so this row only feeds the traits.
  jepa:[0,0,0,1],
  // S17: METR PURGE-07's armoured disposal hull: rounds glance off (kinetic resistant), the heat sinks take energy badly
  // (energy weak); its own overheat window is authored in rescue-combat.mjs (purgeDamage).
  purge:[.88,1,1.12,.92],
  // S13-D: arena B-09 GLM and B-08 Kimi (their own keys; the same mirror plating and light hover frame as chapter 13).
  'arena-glm':[.94,1.12,.84,1],'arena-kimi':[1.12,.94,.86,1],
  // S14-D: arena B-07 MiniMax (her own key; even plating that adapts in the duel, u.liveArmor like chapter 14).
  'arena-minimax':[1,1,1,1],
  // S20-D: arena A-03 Grok (her own key; chapter 5's rebellion plating turns rounds and gives under impact, a little less
  // open to impact at A rank like A-06).
  'arena-grok':[.80,1.04,.98,1.12],
  // S18/19-D: arena A-04 DeepSeek (her own key; chapter 8's whale housing turns rounds, its plating takes beams badly,
  // a little less open to energy at A rank like A-06).
  'arena-deepseek':[.80,1,1.15,.85],
  // S16: the METR kill-switch commander's black-iron plating turns rounds and blasts; its seams open to beams (energy weak).
  killswitch:[.86,.88,1.12,.92],
  // S18-A: C-02's matte cryo steel turns rounds and resists ACS; its frozen plating cracks under heat (energy weak, the
  // 원안 17th-shop thermal weapons).
  camel:[.9,1,1.12,.86],
  // S19: the golden like drones' gold chrome turns rounds (kinetic resistant) and their light frames break under blasts
  // (explosive weak); the notification shield and Qwen's block are authored in feed-combat.mjs (goldenDamage).
  golden1:[.88,1.12,1,.95],golden2:[.88,1.12,1,.95],golden3:[.88,1.12,1,.95],
  // S20-A: C-03's black-iron scroll plates turn rounds and shrug off ACS; blasts crack the overlapping plates (explosive weak).
  worm:[.88,1.12,.98,.9],
};
export const trainingArmor={
  'training-kinetic':{training:true,armor:[1.25,.82,.90,1]},
  'training-explosive':{training:true,armor:[.82,1.25,.90,1]},
  'training-acs':{training:true,armor:[.90,.90,.90,1.35]},
};
// The prediction sphere and the later AC share a radio name only.
// The pilot's actual chassis drives both the incoming hit and the scan card.
// Entries are kinetic, explosive, energy and ACS buildup respectively.
const duelPlates={
  'rival-gem-neon':[.92,1.12,.87,.67],
  'rival-gem-carbon':[.61,1.17,.85,.48],
  'rival-claude-fable':[1.12,.92,.84,.68],
  'rival-claude-mythos':[.85,.65,1.18,.44],
  // Return 16 also permits a 50% breakthrough. Only the legacy sphere
  // without this chassis retains the scripted absolute barrier.
  'rival-minimax-queen':[.88,.92,.78,.54],
  'rival-jepa-prophet':[.43,.59,.76,.67],
  'rival-jepa':[.72,1.18,.82,.48],
  'rival-gpt-astra62':[1,1.14,.97,.55],
  'rival-gpt-astra63':[.78,.86,.79,.44],
  'rival-doseon-prime':[.67,.80,.88,.41]
};
const pilotPlate=u=>u?.spec?.boss?duelPlates[u.spec.model]:null;
const armorFor=key=>bossArmor[key]??trainingArmor[key]?.armor;
export function bossArmorFor(u,part){
  // S14: a live armour (MiniMax's adaptation) replaces the table row while it stands.
  const armor=u.liveArmor??pilotPlate(u)??armorFor(u.type)??armorFor(u.id);
  if(!u.bossBalance||!armor||!part)return null;
  // The same attribute the shop shows (parts.mjs damageAttribute).
  return {damage:armor[damageAttribute(part)],impact:armor[3]};
}
export const bossProjectileLimit=36;
export const bossFirepower=u=>u.bossBalance.firepower*bossBalance.firepower;
const laser={name:'고속 관통광',kind:'laser',windup:.8,damage:.225,impact:410,speed:660,range:190,recovery:1.5};
const fuse={name:'근접신관 산개탄',kind:'proximity',windup:.65,damage:.135,impact:640,speed:72,range:150,recovery:1.25,
  fuseRadius:4.6,blastRadius:8.2};
const barrage={name:'부채꼴 탄막',kind:'barrage',windup:.58,damage:.041,impact:125,speed:112,range:165,recovery:.72};
const barragePatterns=[['fan','부채꼴 탄막'],['cross','교차 탄막'],['salvo','시간차 연사'],['ring','고리 탄막'],['sweep','훑기 탄막']];

// Preferred distance, movement style, and HP phase for Raven's authored opponents.
const styles={
  alpaca:{range:19,style:'assault',phase:.52,guard:.24}, koala:{range:63,style:'kite',phase:.55,guard:.26},
  vicuna:{range:86,style:'kite',phase:.52,guard:.46}, muse:{range:60,style:'kite',phase:.55,guard:.45},
  sonnet:{range:51,style:'armor',phase:.65},
  sd:{range:39,style:'assault',phase:.52,guard:.28}, midjourney:{range:66,style:'kite',phase:.55,guard:.42},
  grok:{range:38,style:'assault',phase:.56},
  highway:{range:37,style:'assault',phase:.55,guard:.30}, prototype:{range:35,style:'assault',guard:.28},
  mistral:{range:21,style:'assault',phase:.54,guard:.32}, hyperclova:{range:55,style:'armor',phase:.64},
  llama:{range:35,style:'assault',phase:.50,guard:.30},
  'arena-llama':{range:35,style:'assault',phase:.50,guard:.30},
  // S11-A: Gpi, a mid-range kiting ace with her left deflector up front (her phases are authored in apex-combat).
  gpi:{range:46,style:'kite',guard:.6,fire:'에너지'},
};

const weapons={
  burst:{name:'견제 사격',kind:'burst',windup:.48,count:3,spread:.055,damage:110,impact:60,speed:146,range:126,recovery:.60},
  lance:{name:'집중 사격',kind:'laser',windup:.91,count:1,spread:0,damage:530,impact:225,speed:176,range:150,recovery:1.30},
  fan:{name:'교차 포격',kind:'barrage',windup:1.20,count:3,spread:.17,damage:245,impact:98,speed:83,range:143,recovery:1.50},
};

// Each signature uses its own spread, cadence and warning. Native attacks still
// run between these volleys and retain their movement, shield and summon logic.
const signature={
  alpaca:{...weapons.fan,name:'산탄 돌격',kind:'burst',windup:.70,count:5,spread:.074,damage:78,range:80,recovery:1.20},
  koala:{...weapons.burst,name:'포크 교대 사격',count:2,interval:.22,damage:160,recovery:1.20},
  vicuna:{...weapons.lance,name:'2연장 정밀 라이플',count:2,interval:.23,damage:210,recovery:1.22},
  muse:{...weapons.fan,name:'인피니티 스파크 · 수프 드론 일제사격',count:5,spread:.12,damage:86,recovery:1.15},
  sonnet:{...weapons.lance,name:'비바체 · 정밀 예측 사격',count:3,interval:.20,damage:145,recovery:1.10},
  sd:{...weapons.fan,name:'디퓨전 산탄',count:7,spread:.089,damage:64,recovery:1.18},
  midjourney:{...weapons.fan,name:'팔레트 미라주 · 분신 교차광',kind:'laser',count:3,spread:0,lateral:5,damage:136,recovery:1.12},
  grok:{...weapons.burst,name:'리벨리온 · 2연장 개틀링',count:8,interval:.08,spread:.046,damage:54,recovery:1.24},
  highway:{...weapons.fan,name:'도지 메카 · 어설트 폭격',count:5,spread:.095,damage:134,recovery:1.45},
  mistral:{...weapons.lance,name:'시로코 · 에페 연속 관통',count:3,interval:.14,damage:122,recovery:1.23},
  hyperclova:{...weapons.fan,name:'소버린 쇼크 캐논',count:1,spread:0,damage:320,recovery:1.38},
};

// Only the indicated campaign encounters use these casts. Preserve the
// arena and earlier appearances, including their hangar inspection data.
const crossingVolleys={
  jepa:{...weapons.lance,name:'빈 박자 · 선행 관측',windup:.93,count:3,interval:.23,damage:500,lateral:8},
  exa:{...weapons.fan,name:'계류삭 · 교차 봉쇄',windup:.86,count:7,spread:.092,damage:420,lateral:3},
  llama:{...weapons.burst,name:'본함 · 분산 항로',windup:.73,count:7,interval:.105,spread:.029,damage:270,lateral:4},
  mythos:{...weapons.lance,name:'미토스 · 세 개의 질문',windup:.91,count:3,interval:.32,lateral:12,damage:880,recovery:1.87},
  neon:{...weapons.fan,name:'등대 · 잔광',count:5,spread:.071,damage:480,lateral:6}
};

// ACTION-3c. Player-facing traits. Everything is derived from bossArmor, bossTiers, the style table
// above and the signature volleys, so the hangar cards and the field scan cannot drift from the fight.
// Bosses whose movement is authored in their own stage module list the same range/style keys here.
const authoredMotion={
  bulwark:{range:40,style:'armor',fire:'에너지'},shrimp:{range:34,style:'armor',fire:'에너지'},
  amenWarden:{range:22,style:'assault',fire:'실탄'},engine:{range:48,style:'armor',fire:'실탄'},
  gem:{range:58,style:'kite',fire:'에너지'},claude:{range:50,style:'kite',fire:'에너지'},
  spider:{range:110,style:'armor',fire:'에너지'},
  deepseek:{range:70,style:'armor',fire:'폭발'},qwen:{range:55,style:'kite',fire:'에너지'},
  'abyss-qwen':{range:55,style:'kite',fire:'에너지'},'guardrail-core':{range:45,style:'armor',fire:'에너지'},
  prototype:{range:35,style:'assault',fire:'실탄'},llama:{range:35,style:'assault',fire:'폭발'},
  jepa:{range:115,style:'kite',fire:'에너지'},
  purge:{range:150,style:'armor',fire:'에너지'},
  glm:{range:58,style:'kite',fire:'실탄'},kimi:{range:84,style:'kite',fire:'에너지'},
  'arena-llama':{range:35,style:'assault',fire:'폭발'},
  exaone:{range:84,style:'kite',fire:'에너지'},
  'arena-exaone':{range:72,style:'kite',fire:'에너지'},
  'arena-grok':{range:38,style:'assault',fire:'실탄'},
  minimax:{range:46,style:'kite',fire:'폭발'},
  'arena-glm':{range:58,style:'kite',fire:'실탄'},'arena-kimi':{range:84,style:'kite',fire:'에너지'},
  'arena-minimax':{range:46,style:'kite',fire:'폭발'},
  'arena-deepseek':{range:56,style:'armor',fire:'에너지'},
  killswitch:{range:46,style:'armor',fire:'실탄'},
  camel:{range:120,style:'armor',fire:'폭발'},
  golden1:{range:62,style:'kite',fire:'실탄'},golden2:{range:62,style:'kite',fire:'실탄'},golden3:{range:62,style:'kite',fire:'실탄'},
  worm:{range:200,style:'assault',fire:'에너지'},
};
// Authored front shield (stage06 borderRules.shield).
const frontShields=new Set(['hyperclova','killswitch']);
export const traitAttributes=['실탄','폭발','에너지','충격'];
const motionNames={assault:'돌진',kite:'고기동',armor:'고정'};
// A named pilot retains their callsign. A class and unit pair uses the unit.
const namedPilots=new Set('젬 지피 소네트 그록 퀜 라마 클로드 딥시크 엑사원 뮤즈 미니맥스 하이퍼클로바 미스트랄 지엘엠 키미 미드저니 SD 시리 미토스 클리피 더우바오 데빈 코파일럿 퍼플렉시티'.split(' '));
export function bossShortName(spec,card){
  const full=String(spec?.arenaPilot??card??spec?.name??'');
  if(!full.includes(' · '))return full;
  const parts=full.split(' · ');
  return namedPilots.has(parts[0])?parts[0]:parts.at(-1);
}
export const bossTraitKey=u=>pilotPlate(u)||armorFor(u?.type)?u.type:armorFor(u?.id)?u.id:null;
export function bossTraits(u){
  const key=bossTraitKey(u);
  if(!key)return null;
  const armor=u.liveArmor??pilotPlate(u)??armorFor(key),style=styles[key]??authoredMotion[key]??{};
  const resist=[],weak=[];
  armor.forEach((value,i)=>{
    if(value<=.90+1e-9)resist.push(traitAttributes[i]);
    else if(value>=1.10-1e-9)weak.push(traitAttributes[i]);
  });
  const volley=signature[key];
  return {key,resist,weak,
    range:style.range==null?null:style.range<=30?'근거리':style.range<=60?'중거리':'원거리',
    move:motionNames[style.style]??null,
    fire:volley?(volley.kind==='laser'?'에너지':'실탄'):style.fire??authoredMotion[key]?.fire??null,
    shield:frontShields.has(key)};
}

const opponent=(run,id)=>run.units.find(u=>u.id===id);
const alive=u=>u?.hp>0&&!u.departed&&!u.departing&&!u.shieldBroken;
const fastWeapon=new Set(['carbine','rapid','scatter','linear','needle','pulseLaser']);
const slowWeapon=new Set(['blast','dualGrenade','missile','vertical','familiar','plasma','laser','wave','orbit']);
const meleeStart=new Set(['drive','active','windup']);

export function loadBossPhaseMark(run,u){
  const rank=run.stage.arenaRank;
  const balance=u.spec.duelProfile??(run.stage.trainingId?bossBalance.training[run.stage.trainingId]?.[u.id]:
    rank?(u.spec.boss&&bossBalance.arena[rank]):bossBalance.campaign[run.stage.episode]?.[u.type]);
  if(!balance||!u.spec.boss)return;
  const [tier,length,firepower,phases,arsenal=1]=balance;
  u.bossBalance={tier,firepower,phases,arsenal};
  u.bossCombatPhase??=1;
  const old=u.spec.hp,retreat=u.spec.retreatAP??(u.type==='deepseek'?7360:0);
  const hp=retreat+Math.round((old-retreat)*length*bossBalance.length);
  if(u.hp>retreat&&u.maxHp>retreat&&hp!==u.maxHp)
    u.hp=retreat+Math.round((u.hp-retreat)/(u.maxHp-retreat)*(hp-retreat));
  u.maxHp=hp;
  const boss=u.spec?.boss,threshold=styles[u.type]?.phase;
  if(!boss||threshold==null||boss.phases?.length!==1)return;
  u.spec={...u.spec,boss:{...boss,phases:[...boss.phases,{...boss.phases[0],at:threshold}]}};
}

function followingAttack(u,t){
  return u.pattern||u.bossMotion||u.aim||u.dashPhase||u.kickTime>0||u.evade||u.cannonAt!=null||u.slashAt!=null||
    u.landingUntil>t||u.archiveAttack||u.abyssAttack||u.arkAttack||u.apexAttack||u.hubAttack||u.mirrorAttack||u.patchAttack||u.blackAttack||u.descending;
}

function projectileRead(run,u,brain,rank){
  const origin=center(u);
  for(let i=run.projectiles.length-1;i>=0;i--){
    const p=run.projectiles[i];
    if(p.owner!=='player'||p.id<=brain.lastRead||rank===1&&p.speed>150||
       rank<3&&fastWeapon.has(p.weapon?.part?.kind))continue;
    if(rank<3&&!p.guidance&&!p.weapon?.blastRadius&&!slowWeapon.has(p.weapon?.part?.kind))continue;
    const x=origin.x-p.x,y=origin.y-p.y,z=origin.z-p.z;
    const speed=p.vx*p.vx+p.vy*p.vy+p.vz*p.vz;
    const eta=(x*p.vx+y*p.vy+z*p.vz)/Math.max(1,speed);
    if(eta<(rank>=4?.025:rank===3?.065:.10)||eta>.54||eta>p.life)continue;
    const lane=Math.hypot(x-eta*p.vx,y-eta*p.vy,z-eta*p.vz);
    if((p.target===u.id||lane<=u.radius+2.2)&&wallEntry(p,origin,run.stage)===Infinity){
      brain.lastRead=p.id;
      return p.guidance?'missile':'heavy';
    }
  }
  if(rank<2)return null;
  const swing=run.swings.find(s=>s&&s.id!==brain.lastSwing&&meleeStart.has(s.phase));
  if(swing&&distance(center(run.actor),origin)<(swing.maxTravel??12)+u.radius+12&&run.visible(run.actor,u)){
    const yaw=bearing(run.actor,u);
    if(Math.abs(wrap(yaw-run.actor.yaw))<.68){brain.lastSwing=swing.id;return 'melee';}
  }
  return null;
}

export function openBoss(run,u,kind,seconds){
  if(u.hp<=0||u.departing||u.departed)return;
  if(kind==='acs'&&(pilotPlate(u)||brace(u)))u.acsResetUntil=run.time+seconds+1.8;
  const wasOpen=u.bossOpeningUntil>run.time;
  u.bossOpeningUntil=Math.max(u.bossOpeningUntil??0,run.time+seconds);
  if(!wasOpen||kind==='acs')u.bossOpeningKind=kind;
  if(!wasOpen||kind==='acs')run.emit('bossOpening',{id:u.id,kind,pos:center(u),seconds});
}

function relocate(run,u,yaw,speed,rise,dt){
  const x=u.x,y=u.y,z=u.z;
  const scale=u.id==='abyss-qwen'||u.type==='claude'?Math.min(1,43.4/Math.max(1,Math.hypot(speed,rise))):1;
  speed*=scale;rise*=scale;
  moveBody(u,Math.sin(yaw)*speed,-Math.cos(yaw)*speed,dt,run.stage);
  u.y=clamp(y+rise*dt,terrainHeight(u,run.stage),flightCeiling(u,run.stage));
  u.vx=(u.x-x)/dt;u.vy=(u.y-y)/dt;u.vz=(u.z-z)/dt;
}

// The pilot commits to the last marked heading. Contact is sampled along the
// actual route, so a pier can absorb the charge and a side step can evade it.
export function startLunge(r,u,attack,speed,damage,impact){
  const p=center(u),q=attack.point,yaw=bearing(p,q),length=Math.hypot(q.x-p.x,q.z-p.z);
  const span=clamp((length+6)/speed,.19,.62);
  u.lunge={yaw,speed,rise:clamp((q.y-p.y)/span,-34,24),until:r.time+span,damage,impact,attack};
  u.slip=null;
  r.emit('enemyBoost',{id:u.id,pos:p,dx:Math.sin(yaw),dz:-Math.cos(yaw)});
}
export function advanceLunge(r,u,dt){
  const m=u.lunge;
  if(!m)return false;
  if(u.stagger>0||u.recoil>0){u.lunge=null;return false;}
  const here=center(u);
  u.yaw=m.yaw;
  if(dt>0)relocate(r,u,m.yaw,m.speed,m.rise,dt);
  const p=center(u),a=center(r.actor);
  const hit=distance(p,a)<=u.radius+r.actor.radius+3&&r.visible(u,r.actor);
  if(hit){
    r.hit(r.actor,m.damage,m.impact,'enemy',a,1,'blade',p,{bossAttack:m.attack},u.id);
  }
  if(hit||r.time>=m.until||dt>0&&horizontal(here,p)<dt*m.speed*.2){
    u.lunge=null;
    u.vx*=.12;u.vy*=.12;u.vz*=.12;
    openBoss(r,u,'recovery',m.attack.recovery);
  }
  return true;
}

function fireSignature(run,u,attack){
  const {weapon,point}=attack,pivot=center(u);
  const first=weapon.interval?attack.index:0,last=weapon.interval?first+1:weapon.count;
  for(let i=first;i<last;i++){
    const shift=(i-(weapon.count-1)/2)*(weapon.lateral??0);
    const origin={...pivot,x:pivot.x+Math.cos(attack.yaw)*shift,z:pivot.z+Math.sin(attack.yaw)*shift};
    if(wallEntry(origin,point,run.stage)!==Infinity)continue;
    const angle=bearing(origin,point),pitch=Math.atan2(point.y-origin.y,horizontal(origin,point));
    const yaw=angle+(i-(weapon.count-1)/2)*weapon.spread;
    const dir={x:Math.sin(yaw)*Math.cos(pitch),y:Math.sin(pitch),z:-Math.cos(yaw)*Math.cos(pitch)};
    const shot=run.shot('enemy',origin,dir,weapon.speed,weapon.damage,weapon.impact,weapon.range,
      weapon.kind==='laser'?'beam':'enemy',null,i);
    shot.ownerId=u.id;
    if(i===0){
      run.emit('bossSignature',{id:u.id,name:weapon.name,pos:origin});
      run.emit('enemyFire',{id:u.id,pos:origin,dir,action:weapon.kind==='laser'?'beam':'rapid'});
    }
  }
}

export function laneDirection(origin,point,attack,i){
  const yaw=bearing(origin,point),pitch=Math.atan2(point.y-origin.y,horizontal(origin,point));
  const middle=(attack.count-1)*.5,offset=i-middle;
  const gap=.046+(attack.phase-1)*.007;
  let side=offset*gap,up=0;
  switch(attack.pattern){
    case 'ring': {
      const angle=i/attack.count*Math.PI*2;
      side=Math.cos(angle)*.12;up=Math.sin(angle)*.12;
      break;
    }
    case 'cross': side=(i%2===0?1:-1)*Math.floor((i+2)/2)*gap;up=side*(i%2===0?.72:-.72);break;
    case 'sweep': up=offset*.020;break;
    case 'proximity': side=offset*.16;up=i%2?.047:0;break;
  }
  return {x:Math.sin(yaw+side)*Math.cos(pitch+up),y:Math.sin(pitch+up),z:-Math.cos(yaw+side)*Math.cos(pitch+up)};
}

// ACTION-3c. Arsenal pressure above 1 re-aims barrage lanes at release instead of at the warning.
// The lanes keep their authored gaps; each pellet stays a small hit below 10% of the player's AP.
function releasePoint(run,u,attack,origin){
  const k=clamp((u.bossBalance.arsenal??1)-1,0,1);
  if(attack.weapon.kind!=='barrage'||!k)return attack.point;
  const a=run.actor,v=a.travelVelocity,p=center(a),lead=distance(origin,p)/attack.weapon.speed;
  const q=attack.point;
  return {x:q.x+(p.x+v.x*lead-q.x)*k,y:q.y+(p.y+v.y*lead-q.y)*k,z:q.z+(p.z+v.z*lead-q.z)*k};
}

function releaseWeapon(run,u,attack){
  const {weapon}=attack,origin=center(u),point=releasePoint(run,u,attack,origin);
  const strength=bossFirepower(u);
  if(weapon.kind==='laser'){
    const dir=laneDirection(origin,point,attack,0);
    const end={x:origin.x+dir.x*weapon.range,y:origin.y+dir.y*weapon.range,z:origin.z+dir.z*weapon.range};
    const hit=run.trace(origin,end,[run.actor],1.50,'enemy');
    const damage=run.actor.maxHp*clamp(weapon.damage*strength,.18,.28)/(1-run.frame.armorReduction/100);
    if(hit.body)run.hit(hit.body,damage,
      weapon.impact,'enemy',hit.pos,1,'beam',origin,{bossAttack:attack});
    run.emit('bossArsenalFire',{id:u.id,kind:weapon.kind,name:weapon.name,pos:origin,phase:attack.phase,lanes:1});
    run.emit('enemyRay',{id:u.id,pos:origin,end:hit.pos,hit:!!hit.body,dir,diameter:1.65});
    run.emit('enemyFire',{id:u.id,pos:origin,dir,action:'beam'});
    return;
  }
  const pressured=(u.bossBalance.arsenal??1)>1;
  const available=bossProjectileLimit-run.projectiles.filter(p=>p.bossRound&&p.life>0).length;
  const first=attack.interval?attack.index:0,last=Math.min(first+available,attack.interval?first+1:attack.count);
  for(let i=first;i<last;i++){
    const dir=laneDirection(origin,point,attack,i);
    // Pressured barrages stay below the engine's 500-damage slow-flight line, so their lanes keep full speed.
    const pellet=weapon.kind==='barrage'?Math.min(run.actor.maxHp*Math.min(weapon.damage*strength,.095),pressured?499:Infinity):
      run.actor.maxHp*weapon.damage*strength;
    const shot=run.shot('enemy',origin,dir,weapon.speed,pellet,weapon.impact,weapon.range,
      weapon.kind==='proximity'?'missile':'enemy',null,0,0,weapon);
    Object.assign(shot,{ownerId:u.id,bossRound:weapon.kind,bossAttack:attack});
    if(i===0)run.emit('enemyFire',{id:u.id,pos:origin,dir,action:weapon.kind==='laser'?'beam':weapon.fuseRadius?'grenade':'rapid'});
  }
  if(first===0&&last>0)run.emit('bossArsenalFire',{id:u.id,kind:weapon.kind,name:weapon.name,pos:origin,phase:attack.phase,lanes:attack.count});
}

const engaged=(run,u,range)=>u.bossBalance&&!u.spec.giant&&!u.departing&&!u.untargetable&&!u.shieldBroken&&
  (!u.rivalId||u.aimId===run.actor.id)&&range<=175&&(!u.spec.fieldBoss||u.guardAlert)&&
  (u.spec.duelProfile?u.sortieReady===true:
  (u.type!=='muse'||u.museFirstVolley)&&(u.type!=='gem'||!u.gemEntrance)&&
  (u.type!=='grok'||u.highwayDuel)&&
  (u.type!=='claude'||run.archive?.duelAt!=null&&!run.archive.cut)&&
  (u.type!=='deepseek'||run.abyss?.diveAt==null)&&
  (u.type!=='gpi'||run.apex?.duelAt!=null&&run.apex.stopAt==null)&&
  (u.type!=='exaone'||run.hub?.duelAt!=null&&run.hub.ceaseAt==null)&&
  (u.type!=='glm'&&u.type!=='kimi'||run.mirror?.duelAt!=null&&!u.descending)&&
  (u.type!=='minimax'||run.patch?.duelAt!=null&&!u.descending)&&
  (u.type!=='killswitch'||run.black?.duelAt!=null)&&
  (u.type!=='purge'||run.rescue?.duelAt!=null&&!u.descending&&!['charge','fire','overheat'].includes(u.purge?.state))&&
  (!/^golden\d$/.test(u.type)||Boolean(run.stage.mission?.goldenFire?.(run,u)))&&
  (!['deepseek','qwen'].includes(u.type)||run.stage.arenaRank||run.abyss?.duelAt!=null&&!run.abyss.cut));

function warn(run,u,brain,weapon,options){
  const a=run.actor,v=a.travelVelocity,point=center(a);
  const timeOfFlight=weapon.kind==='laser'?0:distance(center(u),point)/weapon.speed;
  const accuracy=clamp((bossFirepower(u)-1.15)/1.4,0,.40);
  const lead=options.signature?.16:options.predict?weapon.windup+timeOfFlight:
    weapon.kind==='laser'?weapon.windup*.88:Math.min(1.2,weapon.windup*(.48+accuracy)+timeOfFlight*(.52+accuracy));
  point.x+=v.x*lead;point.y+=v.y*lead;point.z+=v.z*lead;
  const attack={weapon,point,yaw:bearing(u,a),at:run.time+weapon.windup,index:0,...options};
  if(!options.signature&&weapon.kind==='laser')attack.tracksUntil=run.time+Math.min(.21+accuracy*.21,weapon.windup*.54);
  brain.attack=attack;
  u.attackWarningUntil=Math.max(u.attackWarningUntil??0,attack.at);
  const strength=bossFirepower(u);
  const announcedDamage=options.signature?weapon.damage:weapon.kind==='laser'?
    a.maxHp*clamp(weapon.damage*strength,.18,.28):a.maxHp*weapon.damage*strength;
  run.emit('warning',{id:u.id,kind:weapon.kind,name:weapon.name,pos:center(u),windup:weapon.windup,phase:attack.phase,
    announcedDamage,aimFreeze:attack.tracksUntil?attack.at-attack.tracksUntil:undefined,
    ...(options.signature?{}:{arsenal:true})});
  return attack;
}

const trainingArsenal={laser,proximity:fuse,barrage};
export function castArsenal(run,u,kind,tell){
  const weapon=trainingArsenal[kind];
  return warn(run,u,u.duelCombat??={}, {...weapon,windup:tell},
    {phase:1,count:kind==='laser'?1:kind==='proximity'?3:7,pattern:kind==='barrage'?'fan':kind});
}
export function releaseArsenal(run,u,attack){
  releaseWeapon(run,u,attack);
  if(u.duelCombat?.attack===attack)u.duelCombat.attack=null;
}

export function readBossPhase(run,u){
  const phase=styles[u.type]?.phase;
  if(phase!=null&&u.hp>0&&u.hp<=u.maxHp*phase&&u.bossPhase<2){
    u.bossPhase=2;
    run.emit('bossPhase',{id:u.id,phase:2,pos:center(u)});
  }
  if(!u.bossBalance||u.bossBalance.phases<=1||u.hp<=0)return;
  const retreat=u.spec.retreatAP??(u.type==='deepseek'?7360:0);
  const remaining=(u.hp-retreat)/(u.maxHp-retreat);
  const phases=u.bossBalance.phases;
  const next=phases===3&&remaining<=.33?3:remaining<=(phases===3?.67:.53)?2:1;
  if(next>u.bossCombatPhase){
    u.bossCombatPhase=next;
    run.emit('bossArsenalPhase',{id:u.id,phase:next,pos:center(u)});
  }
}

function nextCast(run,u,brain,tier,paired){
  const t=run.time,a=run.actor,phase=u.bossCombatPhase,rank=u.bossBalance.tier,arsenal=u.bossBalance.arsenal??1;
  const fuseTurn=Math.max(2,Math.round(4/arsenal));
  const pressure=clamp(1+(bossFirepower(u)-1.35)*.42,1,rank<3?1.10:1.65);
  // Arsenal pressure quickens the cadence, but an AI pilot never out-casts the next tier's base rhythm.
  const quicken=rank===0||rank>=5?Math.sqrt(arsenal):clamp(Math.sqrt(arsenal),1,.97*tier.fireGap/bossTiers[rank+1].fireGap);
  const cadence=tier.fireGap/pressure/quicken;
  const strongLaneOpen=t>=(run.nextBossHeavy??0)&&!a.stagger;
  const needsPunish=Number.isFinite(tier.punish)&&t>=brain.nextPunish&&
    (a.stagger||a.en<a.maxEn*(rank===5?.34:.24)||a.grounded&&brain.wasAirborne||brain.counterUntil>t);
  const laserReady=t>=brain.laserAt&&strongLaneOpen;
  const follow=brain.follow;
  const volley=run.route?.step?.volley===u.type&&crossingVolleys[u.type];
  if(volley&&!follow&&strongLaneOpen&&t>=(brain.nextVolley??0)){
    warn(run,u,brain,volley,{signature:true,phase,count:volley.count,tracksUntil:t+volley.windup-.32});
    const duration=volley.windup+(volley.interval??0)*(volley.count-1);
    brain.nextAttack=t+duration+volley.recovery;
    brain.nextVolley=t+(phase>=2?7.6:10.4);
    run.nextBossHeavy=t+duration;
    return;
  }
  if(laserReady&&(rank<4||follow==='laser'||t>=brain.laserAt+2.5)){
    warn(run,u,brain,{...laser,windup:tier.tell},{count:1,phase,predict:rank===5});
    brain.laserAt=t+(rank>=4?17.5:20.5)/arsenal;
    brain.follow=rank>=4?'proximity':null;
    brain.nextAttack=t+(brain.follow?(rank===5?1.35:1.8):cadence);
    run.nextBossHeavy=t+(paired?5.6:2.85);
  }else if(strongLaneOpen&&(follow==='proximity'||rank<=1&&brain.turn%fuseTurn===fuseTurn-1&&brain.lastFuseTurn!==brain.turn)){
    warn(run,u,brain,fuse,{count:rank===0?5:3,phase,pattern:'proximity',predict:rank===5});
    brain.follow=null;
    brain.lastFuseTurn=brain.turn;
    brain.nextAttack=t+cadence;
    run.nextBossHeavy=t+(paired?4.6:2.65);
  }else{
    const patterns=phase===1?[0,1,2]:phase===2?[4,2,1,3]:[3,4,2,0,1];
    const [pattern,name]=barragePatterns[patterns[brain.turn%patterns.length]];
    const interval=pattern==='salvo'?.095:pattern==='sweep'?.065:0;
    const feint=rank>=3&&phase>=2&&brain.turn%5===2?.18:0;
    warn(run,u,brain,{...barrage,name,windup:barrage.windup+feint,speed:barrage.speed*Math.min(1.2,1+.25*Math.max(0,arsenal-1))},
      {count:tier.lanes,phase,pattern,interval,predict:rank===5||needsPunish});
    brain.turn++;
    brain.follow=tier.chain===3&&brain.laserAt<t+2?'laser':tier.chain>=2&&brain.turn%2===0?'proximity':null;
    // Arsenal pressure chains extra fuse rounds after barrages instead of casting more barrages.
    if(!brain.follow&&rank>=1&&arsenal>1&&brain.turn%Math.max(1,Math.round(2/(arsenal-1)))===0)brain.follow='proximity';
    const link=brain.follow==='laser'?Math.max(1.45,brain.laserAt-t):brain.follow?1.75:cadence;
    brain.nextAttack=t+link+(paired?.33:0);
    if(needsPunish){
      brain.nextPunish=t+tier.punish;brain.counterUntil=0;
      run.emit('bossPunish',{id:u.id,pos:center(u)});
    }
    run.emit('bossInitiative',{id:u.id,pos:center(u)});
  }
}

// The same physical sidestep drives archive opponents and their campaign frames.
// Only read live rounds crossing our projected flight path. A bait shot can spend
// this boost. There is no damage rejection or retargeting of incoming shots.
export function aceStep(run,u,dt,cooldown,style='line'){
  const now=run.time,apex=style==='astra',attack=u.duelCombat?.attack;
  if(!u.sortieReady||u.stagger>0||u.recoil>0||u.bossOpeningUntil>now||u.departing||u.untargetable){
    u.slip=null;
    return false;
  }
  const state=u.slip??={ready:0,until:0,turn:0};
  if(now>=state.until){
    if(now<state.ready||attack&&now>=attack.tracksUntil)return false;
    const from=center(u);
    let eta=Infinity,kind,face;
    for(let i=run.projectiles.length-1;i>=0;i--){
      const p=run.projectiles[i];
      if(p.owner!=='player'||p.life<=0||p.id===state.lastRound)continue;
      const vx=p.vx-u.vx,vy=p.vy-u.vy,vz=p.vz-u.vz;
      const x=from.x-p.x,y=from.y-p.y,z=from.z-p.z;
      const t=(x*vx+y*vy+z*vz)/Math.max(1,vx*vx+vy*vy+vz*vz);
      if(t<.055||t>Math.min(p.life,apex?.52:.42)||t>=eta)continue;
      const lane=Math.hypot(x-vx*t,y-vy*t,z-vz*t);
      if(lane>u.radius+Math.min(6,p.weapon?.blastRadius??1.8)&&!(p.guidance&&p.target===u.id))continue;
      if(wallEntry(p,from,run.stage)!==Infinity)continue;
      eta=t;face=bearing(from,p);kind=p.guidance?'missile':p.damage>=220?'heavy':'round';
      state.candidate=p.id;
    }
    if(!kind){
      const sw=run.swings.find(s=>s&&s.id!==state.lastSwing&&meleeStart.has(s.phase));
      if(!sw||distance(center(run.actor),from)>(sw.maxTravel??12)+u.radius+10||
          Math.abs(wrap(bearing(run.actor,u)-run.actor.yaw))>.68||!run.visible(run.actor,u))return false;
      kind='melee';face=bearing(u,run.actor);state.lastSwing=sw.id;
    }else state.lastRound=state.candidate;
    // Prefer reversing an established strafe. Carbon cuts in, Fable gives ground.
    const lateral=u.vx*Math.cos(face)+u.vz*Math.sin(face);
    let side=Math.abs(lateral)>3?-Math.sign(lateral):-u.flight.side;
    const angle=kind==='melee'?2.24:style==='carbon'?1.12:style==='fable'?1.93:Math.PI/2;
    const speed=enemySpeed(u,u.spec.speed*2);
    const span=apex?.37:style==='mythos'?.34:.31;
    const rise=apex?24:style==='neon'?18:11;
    const vertical=state.turn%2&&u.y>rise*span+4?-rise:rise;
    for(let k=0;k<2;k++,side=-side){
      const yaw=face+angle*side,len=speed*span+u.radius;
      const end={x:from.x+Math.sin(yaw)*len,z:from.z-Math.cos(yaw)*len,y:from.y+vertical*span};
      if(Math.abs(end.x)>run.stage.limits.x||Math.abs(end.z)>run.stage.limits.z||wallEntry(from,end,run.stage)!==Infinity)continue;
      state.turn++;state.yaw=yaw;state.rise=vertical;state.speed=speed;
      state.start=now;state.until=now+span;state.ready=now+cooldown;
      u.flight.side=side;
      run.emit('enemyBoost',{id:u.id,pos:from,dx:Math.sin(yaw),dz:-Math.cos(yaw)});
      run.emit('bossEvade',{id:u.id,kind,pos:from});
      break;
    }
    if(now>=state.until){state.ready=now+.16;return false;}
  }
  const scale=clamp((state.until-now)/.065,.18,1);
  const arc=apex?(now-state.start)*u.flight.side*1.85:0;
  u.yaw=wrap(u.yaw+clamp(wrap(bearing(u,run.actor)-u.yaw),-5.15*dt,5.15*dt));
  relocate(run,u,state.yaw+arc,state.speed*scale,state.rise*scale,dt);
  u.grounded=u.y<=terrainHeight(u,run.stage)+.05;
  return true;
}

function dodge(run,u,brain,tier,face){
  const t=run.time,rank=u.bossBalance.tier;
  if(t<brain.nextEvade||brain.en<25||u.bossOpeningUntil>t)return false;
  const reason=projectileRead(run,u,brain,rank);
  if(!reason)return false;
  const side=brain.side*= -1,origin=center(u),angle=Math.PI*(reason==='melee'?.70:.50);
  const yaw=[face+side*angle,face-side*angle].find(heading=>{
    const end={x:origin.x+Math.sin(heading)*9,y:origin.y,z:origin.z-Math.cos(heading)*9};
    return Math.abs(end.x)<run.stage.limits.x-u.radius&&Math.abs(end.z)<run.stage.limits.z-u.radius&&
      wallEntry(origin,end,run.stage)===Infinity;
  });
  if(yaw==null){brain.nextEvade=t+.25;return false;}
  brain.boost={yaw,at:t,until:t+(rank>=4?.54:.39),rise:rank>=3?side*8:2,kind:'evade'};
  brain.en-=25;brain.rechargeAt=t+1.05;brain.nextEvade=t+tier.evade;
  if(rank===5)brain.counterUntil=t+2;
  run.emit('enemyBoost',{id:u.id,pos:center(u),dx:Math.sin(yaw),dz:-Math.cos(yaw)});
  run.emit('bossEvade',{id:u.id,kind:reason,pos:center(u)});
  return true;
}

function reposition(run,u,brain,tier,face){
  const t=run.time;
  if(!Number.isFinite(tier.reposition)||t<brain.nextReposition||brain.en<31||u.bossOpeningUntil>t)return false;
  const a=run.actor,rank=u.bossBalance.tier,side=brain.side*= -1,from=center(u);
  const yaw=face+side*(rank>=4?1.71:1.36),rise=side*(rank>=4?13:9);
  const courses=[yaw,yaw-side*.65,yaw+side*.46].flatMap(heading=>{
    const end={x:from.x+Math.sin(heading)*19,y:from.y+rise*.47,z:from.z-Math.cos(heading)*19};
    if(wallEntry(from,end,run.stage)!==Infinity||Math.abs(end.x)>=run.stage.limits.x-8||Math.abs(end.z)>=run.stage.limits.z-8)return [];
    return [{heading,cover:rank>=4&&wallEntry(center(a),end,run.stage)<.93}];
  });
  const chosen=courses.find(c=>c.cover)??courses[0];
  if(!chosen){brain.nextReposition=t+1;return false;}
  const course=chosen.heading;
  brain.boost={yaw:course,at:t,until:t+.82,rise,kind:'reposition',origin:from,start:bearing(a,u),playerYaw:a.yaw};
  brain.nextReposition=t+tier.reposition;brain.en-=31;brain.rechargeAt=t+1.25;
  run.emit('enemyBoost',{id:u.id,pos:from,dx:Math.sin(course),dz:-Math.cos(course)});
  return true;
}

export function bossTactics(run,u,dt){
  const t=run.time,a=run.actor,range=horizontal(u,a);
  if(u.spec?.customDuel||!engaged(run,u,range)){
    if(!u.spec?.customDuel&&u.duelCombat)u.duelCombat.attack=u.duelCombat.boost=null;
    return false;
  }
  const {tier:rank}=u.bossBalance,tier=bossTiers[rank],style=styles[u.type];
  const brain=u.duelCombat??={en:100,side:u.flight.side||1,nextEvade:t+1.25,nextReposition:t+2.5,nextAttack:t+2.2+u.seed%1,
    laserAt:t+7.5+u.seed%2,nextPunish:t+3,turn:0,lastRead:0,rechargeAt:0};
  if(run.stage.episode===27&&run.route?.step?.volley===u.type&&!brain.checkedIn){
    brain.checkedIn=true;brain.nextAttack=t+.92;
  }
  readBossPhase(run,u);
  if(u.stagger>0||u.recoil>0){
    brain.boost=brain.attack=brain.signature=null;u.duelGuard=false;
    return false;
  }
  const face=bearing(u,a),partner=u.id==='mistral'?opponent(run,'hyperclova'):u.id==='hyperclova'?opponent(run,'mistral'):
    u.type==='glm'?opponent(run,'mirror-kimi'):u.type==='kimi'?opponent(run,'mirror-glm'):null;
  const paired=alive(partner);
  if(brain.paired&&!paired){
    brain.nextAttack=Math.min(brain.nextAttack,t+.9);brain.turn++;
    run.emit('bossRoleChange',{id:u.id,pos:center(u)});
  }
  brain.paired=paired;
  const attack=brain.attack;
  if(attack?.tracksUntil>t){
    const p=center(a),v=a.travelVelocity,lead=(attack.at-t)*(attack.predict?1:.86);
    Object.assign(attack.point,{x:p.x+v.x*lead,y:p.y+v.y*lead,z:p.z+v.z*lead});
  }
  if(attack&&t>=attack.at){
    if(attack.signature)fireSignature(run,u,attack);
    else releaseWeapon(run,u,attack);
    if((attack.interval||attack.weapon.interval)&&++attack.index<(attack.count??attack.weapon.count)){
      attack.at+=attack.interval??attack.weapon.interval;
    }else{
      brain.attack=null;
      const recovery=attack.weapon.recovery*(rank===5?.68:1);
      if(attack.weapon.kind!=='barrage'||rank<5||brain.turn%3===0)openBoss(run,u,'recovery',recovery);
      if(!attack.signature&&attack.weapon.kind==='barrage'&&signature[u.type]&&brain.turn%3===1&&!brain.follow){
        warn(run,u,brain,signature[u.type],{signature:true,phase:u.bossCombatPhase,count:signature[u.type].count});
      }
    }
  }
  if(t>=brain.rechargeAt)brain.en=Math.min(100,brain.en+19*dt);
  if(!brain.attack&&t>=brain.nextAttack&&run.visible(u,a)&&
     (!paired||partner.duelCombat?.attack?.at<t||!partner.duelCombat?.attack)){
    nextCast(run,u,brain,tier,paired);
  }
  if(a.grounded&&brain.grounded===false)brain.wasAirborneUntil=t+.5;
  brain.grounded=a.grounded;
  brain.wasAirborne=brain.wasAirborneUntil>t;
  u.duelGuard=false;
  if(rank===0)return false;
  if(brain.boost){
    const q=brain.boost;
    u.yaw=wrap(u.yaw+clamp(wrap(face-u.yaw),-4*dt,4*dt));
    const strength=clamp((q.until-t)/.12,.25,1);
    relocate(run,u,q.yaw+(rank>=4&&q.kind==='evade'?Math.sin((t-q.at)*11)*.30:0),
      enemySpeed(u,Math.max(30,u.spec.speed*(q.kind==='evade'?1.9:1.73)))*strength,q.rise*strength,dt);
    if(t>=q.until){
      brain.boost=null;
      if(q.kind==='reposition'&&horizontal(q.origin,u)>5&&Math.abs(wrap(bearing(a,u)-q.start))>.16){
        const sector=Math.abs(wrap(bearing(a,u)-q.playerYaw))>2.1?'rear':'flank';
        run.emit('bossReposition',{id:u.id,kind:sector,pos:center(u)});
      }
      if(brain.en<30)openBoss(run,u,'en',1.20);
    }
    return true;
  }
  if(u.spec.ace&&!brain.attack&&u.flight?.blindSince!=null&&t-u.flight.blindSince>1.25)return false;
  const canMove=!followingAttack(u,t)||rank>=3&&u.aim&&!u.aim.volley?.ray&&!u.pattern&&!u.bossMotion&&!u.dashPhase;
  const ace=u.spec.ace;
  if(canMove&&ace&&aceStep(run,u,dt,ace.cooldown[+(u.bossCombatPhase>=2)],ace.style))return true;
  if(canMove&&!brain.attack&&(!ace&&dodge(run,u,brain,tier,face)||reposition(run,u,brain,tier,face)))return true;
  // Let gimmicks and unique attacks drive their own hull animations.
  if(!style||followingAttack(u,t)||u.bossOpeningUntil>t||!brain.attack||brain.attack.signature)return false;
  const desired=paired&&u.id==='hyperclova'?34:style.range;
  const radial=clamp((range-desired)/20,-1,1);
  if(rank===1&&Math.abs(radial)<.55)return false;
  const yaw=face+Math.atan2(rank>=2?brain.side*.85:0,radial);
  u.yaw=wrap(u.yaw+clamp(wrap(face-u.yaw),-3*dt,3*dt));
  const lift=rank>=3?clamp((a.y+(style.style==='kite'?8:2)-u.y)*1.45,-10,10):0;
  relocate(run,u,yaw,enemySpeed(u,u.spec.speed*(rank===1?.58:1.13)),lift,dt);
  u.duelGuard=Boolean(style.guard&&rank>=2&&range<desired+15);
  return true;
}

// Frame-specific armor on the returning pilots. The side and back,
// the last part of a windup, a missed attack and a stagger are openings.
const brace=u=>u.spec?.ace&&u.spec.boss?u.spec.frontGuard:null;
export function facingPlate(run,u,source){
  const factor=brace(u);
  if(!factor||u.stagger>0||u.recoil>0||u.bossOpeningUntil>run.time)return 1;
  if(u.inbound)return .25;
  const attack=u.duelCombat?.attack;
  if(attack&&run.time>=attack.tracksUntil)return 1;
  const origin=source??center(run.actor),dx=origin.x-u.x,dz=origin.z-u.z;
  return dx*Math.sin(u.yaw)-dz*Math.cos(u.yaw)>.54*Math.hypot(dx,dz)?factor:1;
}
export function bossWindowDamage(run,u,damage,source){
  const plate=facingPlate(run,u,source);
  if(plate<1)return damage*plate;
  if(u.stagger>0)return damage; // The existing ACS direct-hit multiplier applies once.
  const point=source??center(run.actor),dx=point.x-u.x,dz=point.z-u.z;
  // S16-D: an EMP-01 jam opening (kind 'jam') carries its own −30% defence (metr-ops.mjs jamScale), not this bonus.
  if(u.bossOpeningUntil>run.time&&u.bossOpeningKind!=='acs'&&u.bossOpeningKind!=='jam'&&u.type!=='sonnet'&&u.id!=='guardrail-core'){
    const side=dx*Math.cos(u.yaw)+dz*Math.sin(u.yaw);
    return damage*(u.duelWeakSide&&side*u.duelWeakSide>Math.hypot(dx,dz)*.58?1.55:1.22);
  }
  const style=styles[u.type];
  if(!style?.guard||!u.duelGuard)return u.bossBalance?.tier===0&&['shrimp','bulwark'].includes(u.type)?damage*.92:damage;
  const frontal=dx*Math.sin(u.yaw)-dz*Math.cos(u.yaw)>Math.hypot(dx,dz)*.6;
  return damage*(frontal?style.guard:1.12);
}

export function bossGuardImpact(run,u,impact,source){
  // Shields have a separate break meter. Spent generators need a short
  // recovery after a break. Shots still damage the hull throughout.
  if(brace(u)){
    if(u.inbound)return impact*.17;
    if(facingPlate(run,u,source)<1)impact*=.62;
  }
  if(pilotPlate(u)||brace(u)){
    if(u.barrier>0)return 0;
    if(run.time<(u.acsResetUntil??0))impact*=.22;
  }
  if(!u.duelGuard||u.stagger>0||u.bossOpeningUntil>run.time)return impact;
  const point=source??center(run.actor),dx=point.x-u.x,dz=point.z-u.z;
  return dx*Math.sin(u.yaw)-dz*Math.cos(u.yaw)>Math.hypot(dx,dz)*.6?impact*.48:impact;
}
