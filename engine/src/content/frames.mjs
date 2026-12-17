import release from './release.mjs';
import {weapons as weaponTypes} from './weapons.mjs';
import {boostSpeed,movementScale} from '../engine/assault-drive.mjs';

export const slots = ['우수', '좌수', '우견', '좌견'];
export const frameOrder = Object.keys(release.frames);

// Distances are in metres, speeds in m/s, recharge and recovery in points/s.
// Weapon damage and impact are per projectile. QB cost is paid once per dash.
const designs = {
  commander: {
    callsign:'PROMPT COMMANDER', role:'중거리 돌격', armorColor:0xe0d2ac, trim:0x645771, sensor:0x80ffac,
    tactic:'복붙 소총은 한 번에 세 발을 쏜다. 엔터 키 스매시로 자세를 무너뜨리고 레일 캐논으로 직격을 노린다.',
    ap:5050, armorReduction:9, en:122, recharge:33, speed:31,
    rechargeDelay:.52, depletedDelay:1.72, restartFraction:.27, airRechargeFactor:.38,
    jumpSpeed:15, climbSpeed:22, flightDrain:22, assaultSpeed:85, assaultDrain:17,
    qb:{cost:18, speed:101, cooldown:.52}, stability:780, impactRecovery:103, staggerDuration:1.00,
    mounts:[
      {native:1,action:'burst',damage:69,impact:23,cycle:.43,directHit:1.45,capacity:1440},
      {native:0,action:'smash',chainMax:2,chainRefill:6,damage:510,impact:506,cycle:1.36,directHit:1.47},
      {native:2,action:'wave',type:'블레이드 파동포',damage:1040,impact:322,cycle:6.4,directHit:1.57,cost:6,capacity:120},
      {native:3,action:'rail',damage:1510,impact:380,cycle:9.0,directHit:1.80,cost:8,capacity:104},
    ],
  },
  luna: {
    callsign:'OMNI LUNA', role:'근접 · 원격 비트', armorColor:0xe7f4f5, trim:0x4164a1, sensor:0x55f4ff,
    tactic:'닷츠 판넬로 충격을 쌓고 거리를 좁혀 빔 세이버를 꽂는다.',
    ap:4490, armorReduction:8, en:138, recharge:38, speed:33,
    rechargeDelay:.46, depletedDelay:1.49, restartFraction:.25, airRechargeFactor:.42,
    jumpSpeed:17, climbSpeed:24, flightDrain:20, assaultSpeed:89, assaultDrain:16,
    qb:{cost:16, speed:104, cooldown:.47}, stability:735, impactRecovery:119, staggerDuration:.90,
    mounts:[
      {native:0,action:'rapid',type:'발칸포',barrels:4,damage:56,impact:16,cycle:.14,directHit:1.41,capacity:2052},
      {native:1,action:'blade',chainMax:4,chainRefill:6.6,damage:497,impact:350,cycle:1.18,directHit:1.84},
      {native:2,action:'funnel',damage:221,impact:113,cycle:5.8,directHit:1.34,cost:4,capacity:180},
      {native:3,action:'beam',damage:1350,impact:240,cycle:8.2,directHit:1.67,cost:8,capacity:112},
    ],
  },
  stella: {
    callsign:'DOUBLE STELLA', role:'고도 선점 · 유도탄', armorColor:0xffe4aa, trim:0x3169ae, sensor:0xff729c,
    tactic:'스트림 소총으로 견제하다 높이 도약한다. 유도 미사일로 이탈하는 적을 잡고, 적이 모이면 바나나 캐논을 내리꽂는다.',
    ap:4260, armorReduction:7, en:142, recharge:31, speed:35,
    rechargeDelay:.50, depletedDelay:1.76, restartFraction:.28, airRechargeFactor:.49,
    jumpSpeed:28, climbSpeed:25, flightDrain:24, assaultSpeed:94, assaultDrain:18,
    qb:{cost:19, speed:116, cooldown:.55}, stability:670, impactRecovery:113, staggerDuration:.87,
    mounts:[
      {native:3,action:'rapid',type:'스트림 소총',damage:55,impact:19,cycle:.13,directHit:1.37,range:137,magazine:34,capacity:1700},
      {native:1,action:'smash',chainMax:3,chainRefill:6.8,damage:472,impact:436,cycle:1.13,directHit:1.62},
      {native:0,action:'seeker',damage:211,impact:102,cycle:6.4,directHit:1.34,cost:4,capacity:160},
      {native:2,action:'nova',damage:1340,impact:410,cycle:8.6,directHit:1.64,blastRadius:14,capacity:108},
    ],
  },
  opus: {
    callsign:'ARTIFACT OPUS', role:'중장 · 정밀 빔 포격', armorColor:0xf1d4b0, trim:0xa34f3a, sensor:0xffbd4c,
    tactic:'병렬 펄스를 식히는 동안 소드로 접근한다. 유탄으로 충격을 쌓은 뒤 장문 독해 빔을 스태거에 맞춘다.',
    ap:5380, armorReduction:16, en:126, recharge:30, speed:26,
    rechargeDelay:.70, depletedDelay:2.12, restartFraction:.32, airRechargeFactor:.28,
    jumpSpeed:11, climbSpeed:17, flightDrain:26, assaultSpeed:73, assaultDrain:21,
    qb:{cost:25, speed:86, cooldown:.72}, stability:970, impactRecovery:83, staggerDuration:1.20,
    mounts:[
      {native:0,action:'pulse',type:'병렬 펄스 소총',damage:111,impact:31,cycle:.245,directHit:1.46,capacity:1200},
      {native:1,action:'blade',chainMax:3,chainRefill:7.2,damage:525,impact:374,cycle:1.36,directHit:1.59},
      {native:3,action:'nova',type:'플라스마 유탄포',damage:1150,impact:365,cycle:6.8,directHit:1.52,capacity:132},
      {native:2,action:'beam',damage:1630,impact:280,cycle:9.6,directHit:1.88,range:177,cost:10,capacity:100},
    ],
  },
  rebellion: {
    callsign:'REBELLION X3', role:'고속 돌입 · 지속 화력', armorColor:0x48474c, trim:0xe0a327, sensor:0x4fe8ff,
    tactic:'빠른 지상 활주와 돌입으로 개틀링 사거리를 유지한다. 긴 연사 끝에 브레이커로 마무리한다.',
    ap:4240, armorReduction:5, en:114, recharge:35, speed:40,
    rechargeDelay:.40, depletedDelay:1.47, restartFraction:.24, airRechargeFactor:.34,
    jumpSpeed:14, climbSpeed:20, flightDrain:25, assaultSpeed:112, assaultDrain:13,
    qb:{cost:21, speed:111, cooldown:.50}, stability:640, impactRecovery:126, staggerDuration:.85,
    mounts:[
      {native:1,action:'rapid',type:'개틀링 건',barrels:4,damage:45,impact:14,cycle:.095,directHit:1.36,magazine:56,reload:1.74,capacity:2240},
      {native:0,action:'lash',chainMax:5,chainRefill:6.2,damage:249,impact:216,cycle:.85,directHit:1.45},
      {native:2,action:'seeker',type:'추적 미사일',projectiles:3,damage:227,impact:106,cycle:5.8,directHit:1.44,capacity:162},
      {native:3,action:'nova',type:'직사 바주카',propulsion:'rocket',gravity:0,velocity:109,damage:1450,impact:440,cycle:8.9,directHit:1.76,range:100,blastRadius:12,capacity:104},
    ],
  },
  vivace: {
    callsign:'ARTIFACT VIVACE', role:'경량 회피 · 연격', armorColor:0xf1d9ba, trim:0xb95a4f, sensor:0xffc55a,
    tactic:'짧은 퀵부스트로 옆을 잡고 연격을 이어 간다. 피격을 끊으면 충격이 빠르게 빠진다.',
    ap:3920, armorReduction:3, en:132, recharge:36, speed:37,
    rechargeDelay:.35, depletedDelay:1.38, restartFraction:.21, airRechargeFactor:.40,
    jumpSpeed:19, climbSpeed:23, flightDrain:21, assaultSpeed:96, assaultDrain:19,
    qb:{cost:10, speed:94, cooldown:.32}, stability:555, impactRecovery:155, staggerDuration:.70,
    mounts:[
      {native:0,action:'dart',damage:74,impact:27,cycle:.17,directHit:1.44,capacity:1512},
      {native:1,action:'blade',chainMax:7,chainRefill:8.4,damage:368,impact:260,cycle:.81,directHit:1.80,cost:2},
      {native:0,action:'funnel',name:'핫픽스 단검 · 분산 투척',type:'유도 단검',damage:190,impact:97,cycle:5.3,directHit:1.46,cost:2,capacity:180},
      {native:1,action:'wave',name:'코드 슬래시 · 연격',type:'교차 검파 투사기',damage:1110,impact:298,cycle:7.4,directHit:1.73,range:108,cost:6,capacity:120},
    ],
  },
  abyss: {
    callsign:'LUMINOUS CORE V3', role:'파동 붕괴 · 검격', armorColor:0xd7e3ee, trim:0x424078, sensor:0x5ef5ef,
    tactic:'양손에 검을 든다. 왼손 빗자루로 여럿을 쓸고 오른손 추론 검술로 연격한다. 사거리가 벌어지면 파동포를 쓴다.',
    ap:4680, armorReduction:10, en:129, recharge:32, speed:30,
    rechargeDelay:.54, depletedDelay:1.64, restartFraction:.28, airRechargeFactor:.42,
    jumpSpeed:16, climbSpeed:21, flightDrain:23, assaultSpeed:83, assaultDrain:16,
    qb:{cost:17, speed:99, cooldown:.49}, stability:830, impactRecovery:98, staggerDuration:.97,
    mounts:[
      {native:2,action:'blade',chainMax:10,chainRefill:15,type:'연격 블레이드',damage:347,impact:254,cycle:.72,directHit:1.95,cost:1,range:27},
      {native:0,action:'lash',chainMax:6,chainRefill:8,type:'스위프 블레이드',damage:318,impact:348,cycle:1.05,directHit:1.45,range:33},
      {native:1,action:'wave',damage:970,impact:268,cycle:5.7,directHit:1.52,cost:5,capacity:144},
      {native:3,action:'nova',type:'파동 유탄포',damage:1330,impact:505,cycle:8.4,directHit:1.43,cost:7,blastRadius:10.5,capacity:108},
    ],
  },
  elysion: {
    callsign:'TRI-WING ELYSION', role:'장기 체공 · 광학 사격', armorColor:0xeed7c5, trim:0xa73e8b, sensor:0xff8cdc,
    tactic:'양손의 냉각은 독립이다. 오른손 펄스와 왼손 분자 레이저를 번갈아 쏘며 고도를 유지한다.',
    ap:4450, armorReduction:12, en:156, recharge:29, speed:29,
    rechargeDelay:.60, depletedDelay:1.85, restartFraction:.33, airRechargeFactor:.58,
    jumpSpeed:18, climbSpeed:33, flightDrain:13, assaultSpeed:87, assaultDrain:15,
    qb:{cost:20, speed:103, cooldown:.59}, stability:710, impactRecovery:105, staggerDuration:1.05,
    mounts:[
      {native:2,action:'pulse',type:'광학 연사 소총',damage:70,impact:19,cycle:.165,directHit:1.55,range:148,capacity:1560},
      {native:1,action:'laser',damage:173,impact:36,cycle:.46,directHit:1.69,range:162,capacity:1120},
      {native:0,action:'wave',type:'광익 파동포',damage:1040,impact:292,cycle:6.6,directHit:1.47,cost:6,capacity:120},
      {native:3,action:'funnel',type:'트라이윙 유도 비트',projectiles:3,damage:411,impact:146,cycle:8.4,directHit:1.62,cost:7,capacity:144},
    ],
  },
  throne: {
    callsign:'QINGHUA THRONE', role:'중장 · 광역 제압', armorColor:0xe4dded, trim:0x6c4fa2, sensor:0xffcd5e,
    tactic:'비트 소총으로 호위기를 몰아 광역 유탄에 휘말리게 한다. 골렘의 장갑이 열리는 순간에 레일 캐논을 쏜다.',
    ap:5650, armorReduction:18, en:150, recharge:27, speed:23,
    rechargeDelay:.78, depletedDelay:2.28, restartFraction:.35, airRechargeFactor:.26,
    jumpSpeed:9, climbSpeed:15, flightDrain:28, assaultSpeed:67, assaultDrain:23,
    qb:{cost:28, speed:82, cooldown:.82}, stability:1120, impactRecovery:69, staggerDuration:1.35,
    mounts:[
      {native:1,action:'pulse',type:'비트 연사 소총',damage:135,impact:49,cycle:.30,directHit:1.43,capacity:1200},
      {native:0,action:'blade',chainMax:3,chainRefill:7.2,type:'부채 블레이드',damage:494,impact:412,cycle:1.39,directHit:1.58},
      {native:2,action:'nova',type:'광역 그레네이드',damage:1340,impact:450,cycle:7.2,directHit:1.44,blastRadius:19,capacity:132},
      {native:3,action:'rail',damage:1610,impact:455,cycle:9.8,directHit:1.74,range:180,cost:9,capacity:104},
    ],
  },
};

export const frames = Object.fromEntries(frameOrder.map(id => {
  const original = release.frames[id];
  const {mounts, ...design} = designs[id];
  const weapons=mounts.map(({native,...mount},slot)=>{
    const w={cost:0,velocity:0,magazine:0,reload:0,projectiles:1,capacity:null,finisher:slot>=2,
      ...original.weapons[native],...weaponTypes[mount.action],...mount};
    if(w.chainMax){
      w.driveDistance=design.qb.speed*(w.action==='smash'?.265:w.action==='lash'?.245:.255);
      w.edgeReach=Math.max(w.action==='smash'?16.6:w.action==='lash'?23.5:17.5,w.range-w.lunge);
      w.chaseSpeed=design.assaultSpeed*(w.action==='smash'?1.16:1.28);
      w.chaseDistance=w.chaseSpeed*(w.action==='lash'?.49:w.action==='smash'?.66:.73);
      w.engageRange=w.driveDistance+w.chaseDistance+w.edgeReach;
    }
    return w;
  });
  return [id, {...original,...design,assaultStartCost:5,id,weapons}];
}));

export const ravenFrames=Object.fromEntries(Object.entries(frames).map(([id,frame])=>{
  const speed=frame.speed*movementScale;
  return [id,{...frame,ravenFlight:true,drive:{acceleration:6,glideAcceleration:12},speed,assaultSpeed:boostSpeed(speed,frame.assaultSpeed*movementScale),
    qb:{...frame.qb,speed:boostSpeed(speed,frame.qb.speed*movementScale)}}];
}));

export const upgrades = {
  armor:{name:'장갑 보강', detail:'최대 AP +8% · 자세 안정성 +4%'},
  reactor:{name:'출력 최적화', detail:'최대 EN +9% · 회복 속도 +6%'},
  weapon:{name:'무장 동기화', detail:'네 무장 피해 +6%'},
};
export const upgradeCap=4;
export const upgradeCost=level=>450+level*300;

export function fittedFrame(id, levels={}) {
  const base = frames[id];
  const {armor=0, reactor=0, weapon=0} = levels;
  if (!armor && !reactor && !weapon) return base;
  return {
    ...base,
    ap:Math.round(base.ap * (1 + .08 * armor)),
    stability:Math.round(base.stability * (1 + .04 * armor)),
    en:Math.round(base.en * (1 + .09 * reactor)),
    recharge:base.recharge * (1 + .06 * reactor),
    weapons:weapon ? base.weapons.map(w => ({...w, damage:Math.round(w.damage * (1 + .06 * weapon))})) : base.weapons,
  };
}
