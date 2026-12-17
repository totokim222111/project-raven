import {frames as authoredFrames,ravenFrames as frames} from '../engine/src/content/frames.mjs';
import {secondaryLockTimes} from '../engine/src/engine/armament.mjs';
import {assaultDrive,boostSpeed,movementScale} from '../engine/src/engine/assault-drive.mjs';
import {displayMeters,displaySpeedKmh,worldMeters} from '../engine/src/engine/space.mjs';
import {launchLabel} from '../engine/src/content/weapon-launch.mjs';
export const slots = [
  {id:'ra',name:'오른손',type:'arm'}, {id:'la',name:'왼손',type:'arm'},
  {id:'rs',name:'오른어깨',type:'back'}, {id:'ls',name:'왼어깨',type:'back'},
  {id:'booster',name:'부스터'}, {id:'generator',name:'제너레이터'},
  {id:'head',name:'머리'}, {id:'fcs',name:'FCS'}, {id:'legs',name:'다리'}, {id:'core',name:'코어'}, {id:'arms',name:'팔'}, {id:'os',name:'OS 모듈'}
];
// HANGAR-SHOP: melee weapons fit either hand. The left hand stays first so the shop rack and
// the starter loadout keep their left-hand presentation.
const arms=['ra','la'], backs=['rs','ls'], melee=['la','ra'];
export const baseFcs={id:'base-fcs',name:'기본 FCS',aim:{near:58,mid:54,far:48},handling:58,missileLock:1.5};
export const basePartIds={head:'base-head',core:'base-core',arms:'base-arms',legs:'base-legs',
  booster:'base-booster',fcs:baseFcs.id,generator:'base-generator'};
const minimumAim=Math.min(...Object.values(baseFcs.aim));
export const fcsSpecs=p=>Object.entries(p.aim).map(([band,correction])=>({
  band,correction,...secondaryLockTimes(correction,minimumAim)
}));
export const ammoSpecs=p=>p.capacity?{loaded:p.allowed.includes('ra')?p.mag:0,reserve:p.capacity-(p.allowed.includes('ra')?p.mag:0)}:null;
// Weapon and shield notes are written from the part's own numbers (ACTION-3d), so a balance change
// never leaves a stale figure in the shop, hangar or comparison text.
const n=v=>Math.round(v).toLocaleString('en-US'),pc=v=>Math.round(v*100)+'%';
// DISPLAY-SCALE: notes print cockpit units (engine/space.mjs) from the judged fields.
const kmh=v=>n(displaySpeedKmh(v))+'km/h',metres=v=>n(displayMeters(v))+'m';
const fitted=(slot,id)=>frameStats({[slot]:id});
// Effective range and maximum travel, in cockpit metres. Melee measures reach
// from the start of the stroke, including its ordinary forward drive.
const weaponRanges={
  'tk-01':[250,355], 'tk-04':[255,365], 'mg-04':[270,395],
  'smg-02':[225,315], 'fl-02':[240,330], 'gs-01':[245,335], 'gt-01':[250,345], 'mg-06':[255,350],
  'cot-01':[145,220], 'sg-03':[135,205],
  'bz-05':[305,400], 'grn-04':[315,415], 'gl-01':[320,425], 'grn-02':[335,445], 'tr-03':[350,470],
  'pl-01':[280,375], 'pl-03':[330,435],
  'cp-01':[235,325], 'lz-02':[260,390], 'rl-04':[270,405], 'ln-01':[295,465],
  'nd-01':[365,490], 'rf-05':[400,540],
  'lr-01':[330,465], 'lr-05':[370,520], 'lr-03':[410,590],
  'plm-03':[325,485], 'api-4':[350,530], 'api-8':[350,530], 'msl-10':[365,550], 'api-6':[375,570], 'api-12':[390,600],
  'jb-03':[63,63], 'jb-04':[68,68], 'jb-02':[72,72], 'jb-06':[78,78], 'jb-01':[80,80], 'jb-05':[80,80], 'jb-08':[80,80],
  'jb-07':[195,300], 'fm-01':[720,720], 'agt-01':[840,840], 'fm-02':[840,840],
  // S9-D: the ninth tier. The original sheet gives no ranges, so these are display (cockpit) values like the rest.
  'bz-08':[290,385], 'rg-01':[400,580], 'msl-16':[380,580], 'jb-09':[66,66],
  // S10-D: the tenth tier. The original sheet gives no ranges, so these are display (cockpit) values like the rest.
  'rf-08':[320,460], 'sg-05':[140,215], 'msl-12':[380,580],
  // S11/12-D: the eleventh and twelfth tiers. SN-02's 950 m is the original's (display); the rest are display values like above.
  'sn-02':[700,950], 'pl-05':[260,375], 'ecm-j1':[300,420], 'msl-08':[380,580],
  'sn-04':[430,620], 'hyb-01':[330,450], 'jb-10':[96,96], 'msl-14':[390,600],
  // S13-D: the thirteenth tier. The original sheet gives no ranges, so these are display (cockpit) values like the rest.
  'shu-01':[280,390], 'knt-09':[265,385], 'bz-10':[340,460],
  // S14-D: the fourteenth tier (display values like the rest; PL-07 between PL-01 and PL-03).
  'pl-07':[310,420],
  // S15-D: the fifteenth tier (display values like the rest; RL-07 a little past RG-01, JB-11 JB-08's reach).
  'rl-07':[410,600], 'mg-08':[255,360], 'jb-11':[80,80], 'msl-18':[380,560],
  // S16-D: the sixteenth tier (display values like the rest; EMP-01 between LZ-02 and RL-04, BZ-12 BZ-05's reach).
  'emp-01':[280,400], 'flk-04':[300,420], 'bz-12':[300,400],
  // S17-D: the seventeenth tier (display values like the rest; PL-09 PL-07's band, RL-09 a heavy pile short of the rails).
  'pl-09':[320,430], 'rl-09':[330,460], 'msl-20':[380,580], 'jb-12':[80,80],
  // S18/19-D: the eighteenth and nineteenth tiers (display values like the rest; SN-06's 1,400 m is the original's, RG-03
  // RG-01's rail band on a shoulder, SG-07 SG-05's point-blank band, JB-13 JB-12's reach before its 55 m dash).
  'wh-01':[300,430], 'rg-03':[420,620], 'sg-07':[140,215], 'jb-13':[80,80],
  'sn-06':[1000,1400], 'nd-04':[380,520],
  // S20-D: the twentieth tier (display values like the rest; RS-01 RF-08's pulse band, JB-14 JB-12's reach before its
  // charged dash, FM-03 the Dodge pods' acquisition / flight reach).
  'rs-01':[330,470], 'jb-14':[80,80], 'fm-03':[600,900],
};
// Launch gap, guidance tracking distance (cockpit m), standard FCS lock time, cumulative max turn angle (°), seeker half-FOV (°).
const missileTuning={
  'api-4':[.10,380,.40,72,90], 'api-6':[.10,420,.55,90,95], 'api-8':[.09,390,.50,80,92],
  'plm-03':[.12,340,.45,62,88], 'msl-10':[.09,410,.55,86,94], 'api-12':[.08,445,.65,94,96],
  'msl-16':[.06,430,.70,92,95],
  'msl-12':[.07,435,.60,98,96],
  'msl-08':[.05,415,.70,78,92], 'msl-14':[.06,460,.65,96,96],
  'msl-18':[.05,440,.65,98,96],
  'msl-20':[.05,435,.65,92,95],
};
const doubledAmmo=new Set(['scatter','blast','dualGrenade','plasma','missile','vertical','linear','needle']);
// WEAPON-CLASS: the ballistic class of every weapon. `kind` gives the default; `blast` is set per weapon
// (TR-03 and BZ-05 are sight-line bazookas, GRN-04 and GL-01 lob grenades).
export const trajectories=Object.freeze([
  {id:'direct',label:'직사',note:'조준선 방향으로 곧게 · 락은 편차 보정만'},
  {id:'guided',label:'유도',note:'락온하면 자동 충전 · 짧게 눌러 발사 · 길게 눌러 다중 조준'},
  {id:'arc',label:'곡사',note:'포물선 · 락이 걸리면 발사각 자동 계산'},
  {id:'melee',label:'근접',note:'근접 공격'},
  {id:'auto',label:'자율',note:'자율 비트·드론·방패'},
]);
const trajectoryByKind={carbine:'direct',rapid:'direct',scatter:'direct',linear:'direct',laser:'direct',pulseLaser:'direct',
  plasma:'direct',needle:'direct',missile:'guided',vertical:'guided',dualGrenade:'arc',
  blade:'melee',pile:'melee',lash:'melee',lance:'melee',wave:'melee',orbit:'auto',familiar:'auto',shield:'auto'};
export const trajectoryLabel=part=>trajectories.find(t=>t.id===part?.trajectory)?.label??'';
// Arc rounds: the speed and gravity follow from the maximum reach (unchanged). Fired at 45 degrees from level
// ground the round lands at `maxRange`; a 300 m (display) target takes `arcSecondsAt300` on the low arc.
export const arcSecondsAt300=1.2;
export function arcBallistics(maxRange,seconds=arcSecondsAt300){
  const d=worldMeters(300),pitch=Math.asin(Math.min(1,d/maxRange))/2;
  const velocity=d/(seconds*Math.cos(pitch));
  return {velocity,gravity:velocity*velocity/maxRange};
}
// The low-arc launch toward `target` at fixed speed; null when out of reach.
export function arcLaunch(origin,target,speed,gravity){
  const dx=target.x-origin.x,dz=target.z-origin.z,dy=target.y-origin.y,span=Math.hypot(dx,dz),v2=speed*speed;
  const discriminant=v2*v2-gravity*(gravity*span*span+2*dy*v2);
  if(span<1e-6||gravity<=0||discriminant<0)return null;
  const pitch=Math.atan2(v2-Math.sqrt(discriminant),gravity*span),flat=Math.cos(pitch);
  return {pitch,direction:{x:dx/span*flat,y:Math.sin(pitch),z:dz/span*flat},seconds:span/(speed*flat)};
}
// Without a lock an arc round leaves this far above the sight line: from level ground with a level sight it
// lands at the weapon's effective range.
export const arcLoft=part=>Math.asin(Math.min(1,part.effectiveRange/part.maxRange))/2;
// WEAPON-CLASS (addendum B): a guided pod charges its salvo while the trigger is held, 0.25 s a round,
// 1 to 3 s in all, scaled by the FCS missile lock and kept inside 1 to 3 s.
export const salvoSecondsPerRound=.25;
export const salvoChargeSeconds=(part,stats={missileLock:baseFcs.missileLock})=>
  Math.min(3,Math.max(1,salvoSecondsPerRound*part.burst*(stats.missileLock??baseFcs.missileLock)/baseFcs.missileLock));
function weapon(id,name,allowed,price,kind,damage,impact,direct,capacity,mag,cycle,other={}){
  const reserveUpgrade=allowed.includes('ra')&&capacity>0?{previousCapacity:capacity,capacity:2*capacity-mag}:{};
  const part={id,name,allowed,price,kind,damage,impact,direct,capacity,mag,cycle,...reserveUpgrade,load:0,burst:1,
    size:3.55,model:id, ...other};
  part.trajectory??=trajectoryByKind[kind];
  if(!trajectories.some(t=>t.id===part.trajectory))throw new Error('No trajectory class for '+id);
  const [effectiveRange,maxRange]=(weaponRanges[id]??[0,0]).map(worldMeters);
  Object.assign(part,{effectiveRange,maxRange,range:maxRange});
  if(doubledAmmo.has(kind)){
    part.previousCapacity??=part.capacity;
    part.capacity*=2;
  }
  if(missileTuning[id]){
    const [launchInterval,trackingDistance,lockTime,maxTurnAngle,seekerFov]=missileTuning[id];
    Object.assign(part,{launchInterval,trackingRange:worldMeters(trackingDistance),lockTime,maxLocks:part.targets??1,
      maxTurnAngle:part.maxTurnAngle??maxTurnAngle,seekerFov:part.seekerFov??seekerFov,splash:part.splash??0});
  }
  if(part.trajectory==='arc')part.arc=arcBallistics(part.maxRange);
  if(id==='lr-05'){
    part.chargedEffectiveRange=worldMeters(490);
    part.chargedRange=worldMeters(690);
  }
  if(part.chargedDrive)part.chargedRange=part.chargedDrive+17;
  return part;
}

export const weaponBlastRadiusMeters=part=>displayMeters(part.splash??0);
export const missileLockSeconds=(part,stats={missileLock:baseFcs.missileLock,multiLockSpeed:1})=>
  part.lockTime*stats.missileLock/baseFcs.missileLock/(part.maxLocks>1?stats.multiLockSpeed??1:1);

export function weaponSpecRows(part){
  if(part?.damage==null||!part.maxRange)return [];
  const row=(key,label,value,unit='')=>({key,label,value,unit,text:typeof value==='number'
    ?value.toLocaleString('ko-KR',{maximumFractionDigits:2})+unit:value});
  const attack=(base,charged)=>charged==null?base:`${n(base)} / ${n(charged)} (차지)`;
  const rounds=part.kind==='missile'||part.kind==='vertical'||part.kind==='dualGrenade'?part.burst:part.mag;
  const rows=[
    // MISSILE-2: a guided weapon's line also names its launch ("유도 · 수직", "유도 · 정면").
    row('trajectory','탄도',[trajectoryLabel(part),launchLabel(part)].filter(Boolean).join(' · ')),
    row('attack','공격',attack(part.damage,part.charged)),
    row('impact','충격',attack(part.impact,part.chargedImpact)),
    row('capacity','총탄수',part.capacity||'∞','발'),
    row('magazine','장탄',rounds||'—','발'),
    row('reload','재장전',part.reload??part.chainRefill??part.cycle,'초'),
    row('effectiveRange','유효 사거리',displayMeters(part.effectiveRange),'m'),
    row('maxRange','최대 도달',displayMeters(part.maxRange),'m'),
  ];
  if(part.chargedRange)rows.push(row('chargedRange','차지 최대 도달',displayMeters(part.chargedRange),'m'));
  if(part.chargedEffectiveRange)rows.push(row('chargedEffectiveRange','차지 유효 사거리',displayMeters(part.chargedEffectiveRange),'m'));
  if(part.splash!==undefined)rows.push(row('blastRadius','폭발 반경',weaponBlastRadiusMeters(part),'m'));
  // S9-D: the ninth-tier abilities read from the part (pellet blast, armour penetration, continuous cut).
  if(part.pellets&&part.kind==='blast')rows.push(row('pellets','산탄 수',part.pellets,'발'));
  if(part.armorPenetration)rows.push(row('penetration','장갑 관통',Math.round(part.armorPenetration*100),'%'));
  if(part.saw)rows.push(row('saw','차지 연속 절삭',part.saw.seconds,'초'));
  // S10-D: MSL-12 splits its vertical salvo to both sides of the line to the target.
  if(part.crossLean)rows.push(row('cross','분기','좌우 교차 협공'));
  // S11/12-D: HYB-01 changes attribute with the shot, ECM-J1 lays an e-war cloud, MSL-14 reads only the real heat source.
  if(part.phaseShift)rows.push(row('phase','속성 전환','짧은 사격 실탄 · 차지 에너지'));
  if(part.jamField)rows.push(row('jam','전자 연막 반경',displayMeters(part.jamField.radius),'m'));
  if(part.trueHeat)rows.push(row('trueHeat','표적 판별','가짜 분신 무시'));
  // S13-D: SHU-01 takes EN back on a hit (its boomerang path is data).
  if(part.enOnHit)rows.push(row('enOnHit','명중 시 EN 회수',part.enOnHit,''));
  // S15-D: MG-08's quieter shots (data), JB-11's short windup and chase into the cut.
  if(part.silenced)rows.push(row('noise','소음·경보 반경','−'+pc(1-part.silenced.noise)));
  if(part.windupScale)rows.push(row('meleeWindup','베기 선딜','−'+pc(1-part.windupScale)));
  if(part.chase&&!part.chase.distance)rows.push(row('chase','고속 추격','베기 전 표적까지 추격'));
  // S16-D: EMP-01's jam on METR craft, FLK-04's proximity fuse and drone sweep.
  if(part.jam)rows.push(row('jam','METR 행동 정지',part.jam.seconds,'초'),row('jamDefense','정지 중 방어력','−'+pc(part.jam.defense)));
  if(part.flak)rows.push(row('fuse','근접 신관 반경',displayMeters(part.flak.fuse),'m'),row('droneSweep','폭발 반경 내 드론','일괄 파괴'));
  // S17-D: PL-09's bonus on frozen armour and JB-12's thaw (data), RL-09's joint breaker, MSL-20's ice-field clearing (data).
  if(part.coldArmor)rows.push(row('coldArmor','극지 동결 장갑 추가 피해','+'+pc(part.coldArmor.damage-1)));
  if(part.jointBreaker)rows.push(row('jointBreaker','관절 파괴탄','거대 병기 관절 장갑 무시'));
  if(part.thawField)rows.push(row('thawField','빙결 장판','제거'));
  if(part.thaw)rows.push(row('thaw','동결','즉시 해제'));
  // S18/19-D: WH-01's beam EN share (data), RG-03's giant hull piercing (data), JB-13's dash before the thrusts.
  if(part.beamEnUse)rows.push(row('beamEnUse','EN 소비량','일반 빔의 '+pc(part.beamEnUse)));
  if(part.hullPierce)rows.push(row('hullPierce','초거대 외피','관통'));
  if(part.chase?.distance)rows.push(row('dash','돌진 거리',displayMeters(part.chase.distance),'m'));
  // S20-D: FM-03's launched ramming pods (the pod body is the fuse: drawn radius = contact radius), RS-01's prediction
  // barrier piercing (data), JB-14's charged dash.
  if(part.ram)rows.push(row('launch','발사 방식','사출 · 고속 추적 돌격 자폭'),row('ramCount','파밀리어',part.count,'기'),
    row('ramRadius','기체 반경 (접촉 판정)',displayMeters(part.ram.radius),'m'));
  if(part.predictionPierce)rows.push(row('predictionPierce','예측 장벽','관통 (비선형 탄도 굴절)'));
  if(part.chargedChase)rows.push(row('chargedDash','차지','초고속 화염 회전 돌진'));
  if(part.launchInterval)rows.push(
    row('salvo','발사 수',part.burst,'발'),
    row('launchInterval','발 간격',part.launchInterval,'초'),
    row('trackingRange','추적 거리',displayMeters(part.trackingRange),'m'),
    ...(part.maxTurnAngle!=null?[row('maxTurnAngle','최대 선회각',part.maxTurnAngle,'°')]:[]),
    row('lockTime','기본 FCS 전탄 락',salvoChargeSeconds(part),'초'),
    row('maxLocks','최대 락 수',part.maxLocks,'기'),
  );
  return rows;
}
const partsList=[
  weapon('tk-01','TK-01 토큰 카빈', arms,0,'carbine',92,48,1.75,360,28,.14,{reload:1.55,load:120,fee:26}),
  weapon('jb-01','JB-01 펄스 블레이드',melee,0,'blade',840,420,2.1,0,0,4.2,{burst:2,chainRefill:6,load:165,size:3.1}),
  weapon('api-4','API-4 마이크로 미사일',backs,0,'missile',110,55,1.45,120,4,4.8,{burst:4,fee:85,load:145,size:1.6,velocity:83,turnRate:96,ignition:.17}),
  weapon('fl-02','FL-02 플래시 머신건',arms,52000,'rapid',54,32,1.8,540,45,.081,{reload:1.55,load:110,fee:18,size:2.8}),
  weapon('cot-01','COT-01 리즈닝 샷건',arms,78000,'scatter',480,460,1.9,36,0,1.35,{pellets:6,load:145,fee:140}),
  weapon('tr-03','TR-03 프롬프트 바주카',arms,70000,'blast',980,680,1.65,24,0,2.8,{trajectory:'direct',windup:.46,splash:26,load:180,fee:290,size:4.4}),
  weapon('jb-02','JB-02 트윈 레이저 대거',melee,68000,'blade',520,260,2,0,0,2.4,{burst:3,chainRefill:4.4,load:210,size:2.6}),
  weapon('api-6','API-6 수직 플라즈마 미사일',backs,64000,'vertical',135,50,1.4,144,6,5.5,{burst:6,load:190,fee:105,size:2.75,velocity:103,turnRate:112,ignition:.48}),
  weapon('gr-01','GR-01 펄스 버클러 실드',['ls'],58000,'shield',0,0,1,0,0,1.45,{load:220,size:2.9}),
  weapon('lr-01','LR-01 숄더 레이저 캐논',backs,88000,'laser',760,310,1.6,48,1,2.9,{charged:1200,windup:.29,load:320,fee:185,size:4.5}),
  weapon('agt-01','AGT-01 정찰 오비트 비트',backs,52000,'orbit',68,35,1.55,0,0,8,{duration:12,load:240,size:2.15,velocity:180,turnRate:105,maxTurnAngle:115,seekerFov:110,ignition:0}),
  {id:'tps-02',name:'TPS-02 터보 부스터',allowed:['booster'],price:62000,glideAcceleration:17,acceleration:8,yawRate:.51,note:p=>`이동 ${kmh(fitted('booster',p.id).speed)} · 가속 0.14초 · AB 선회 29.2°/초`},
  {id:'ctx-32k',name:'CTX-32K 코어 제너레이터',allowed:['generator'],price:76000,note:'EN 2,850 · 공급 효율 2,600'},
  {id:'att-c1',name:'ATT-C1 근접 어텐션 FCS',allowed:['fcs'],price:48000,aim:{near:82,mid:64,far:52},handling:82,missileLock:1.1},
  {id:'kv-01',name:'KV-01 중량 이각 프레임',allowed:['legs'],price:84000,note:'AP +1,400 · ACS +220 · 적재량 +12,000'}
];
// COMMON-0 C-9: one table of shop tiers. `chapter` is the chapter that opens the tier; `gate` says how the
// hangar decides a part is for sale (partForSale in profile.mjs): `contract` = that contract has a clear,
// `cleared` = the chapter is cleared (and a part's own `unlock` flag, when it has one), `unlock` = the part's
// unlock flag (the tier default `unlock` fills parts that name none). `placeholderModels` marks parts that
// borrow another model as placeholders. Tiers 9-24 are listed with their chapter and no parts yet: a part
// added to `parts` of a tier enters the shop, the assembly and the release audit with nothing else to edit.
export const shopTiers=[
  {tier:2,chapter:2,gate:'contract',parts:[]},
  {tier:3,chapter:3,gate:'cleared',parts:[]},{tier:4,chapter:4,gate:'cleared',parts:[]},
  {tier:5,chapter:5,gate:'cleared',parts:[]},{tier:6,chapter:6,gate:'cleared',parts:[]},
  {tier:7,chapter:7,gate:'unlock',unlock:'stage07Shop',placeholderModels:true,parts:[]},
  {tier:8,chapter:8,gate:'unlock',unlock:'stage08Shop',placeholderModels:true,parts:[]},
  ...Array.from({length:16},(_,i)=>({tier:9+i,chapter:9+i,gate:'cleared',parts:[]})),
];
const tierOf=n=>shopTiers.find(t=>t.tier===n);
function shopTier(n,list){
  const t=tierOf(n);
  t.parts=list.map(p=>({...p,tier:n,...(t.unlock&&{unlock:p.unlock??t.unlock}),...(t.placeholderModels&&p.model&&{modelStatus:p.modelStatus??'placeholder'})}));
  return t.parts;
}
export const secondShop=shopTier(2,[
  weapon('tk-04','TK-04 듀얼 버스트 라이플',arms,96000,'carbine',118,62,1.85,360,30,.48,{load:185,burst:3,reload:1.55,fee:32,model:'tk-01',modelStatus:'placeholder'}),
  weapon('pl-01','PL-01 플라즈마 라이플',arms,118000,'plasma',420,190,1.65,84,0,1.5,{charged:890,splash:12,load:310,fee:130,model:'lr-01',modelStatus:'placeholder'}),
  weapon('gs-01','GS-01 펄스 건',arms,88000,'rapid',64,24,1.55,480,40,.11,{load:175,interference:520,reload:1.4,fee:21,model:'fl-02',modelStatus:'placeholder'}),
  weapon('jb-03','JB-03 파일 벙커',melee,135000,'pile',950,1400,2.1,0,0,2.8,{load:220,charged:3400,model:'jb-01',modelStatus:'placeholder'}),
  weapon('api-8','API-8 멀티 락온 미사일',backs,85000,'missile',95,45,1.45,160,8,5.2,{load:215,burst:8,targets:8,fee:85,size:2.1,model:'api-6',modelStatus:'placeholder',velocity:83,turnRate:106,ignition:.17}),
  {id:'ecm-01',name:'ECM-01 스캔 강화 헤드',allowed:['head'],price:78000,note:p=>`AP +920 · 스캔 ${metres(fitted('head',p.id).scanRange)} / ${fitted('head',p.id).scanCycle}초`},
  {id:'rj-01',ap:3100,jumpScale:1.65,qbDurationScale:1.2,qbRise:.48,name:'RJ-01 경량 역관절 다리',allowed:['legs'],price:124000,
    note:'AP +3,100 · 점프 거리/고도 +65% · QB 지속 +20% · QB 도약 강화 (전용 외형 추후 적용)'},
  {id:'tps-04',name:'TPS-04 어설트 부스터',allowed:['booster'],price:112000,windup:.47,acceleration:8.5,assaultDrainScale:.78,note:'AB 차지 0.47초 · 90% 가속 0.27초 · AB EN 소비 −22%'},
  {id:'ctx-64k',name:'CTX-64K 고속 회복 제너레이터',allowed:['generator'],price:128000,note:'EN 2,600 · 공급 효율 3,400 · 복원 0.9초'},
  {id:'att-m2',name:'ATT-M2 중거리 어텐션 FCS',allowed:['fcs'],price:82000,aim:{near:68,mid:84,far:62},handling:84,missileLock:.85}
]);
export const thirdShop=shopTier(3,[
  weapon('ln-01','LN-01 리니어 라이플',arms,132000,'linear',165,105,1.7,144,12,.52,
    {load:220,charged:560,chargedImpact:420,velocity:560,chargedVelocity:780,reload:1.6,fee:85,model:'tk-01',modelStatus:'placeholder'}),
  weapon('lz-02','LZ-02 펄스 레이저 라이플',arms,148000,'pulseLaser',310,130,1.65,72,0,.62,
    {charged:740,load:340,velocity:290,fee:140,energy:true,model:'lr-01',modelStatus:'placeholder'}),
  weapon('smg-02','SMG-02 스파크 기관단총',arms,115000,'rapid',46,38,1.7,672,56,1/14,
    {load:200,exactCycle:true,reload:1.45,fee:15,note:p=>`공격 ${n(p.damage)} · 충격 ${n(p.impact)} · 초당 ${Math.round(1/p.cycle)}발`,model:'fl-02',modelStatus:'placeholder'}),
  weapon('jb-04','JB-04 플라즈마 스로워',melee,140000,'lash',980,480,1.8,0,0,1.05,
    {load:225,burst:2,chainRefill:2.6,energy:true,note:p=>`전방 부채꼴 · 공격 ${n(p.damage)} × ${p.burst} · 충격 ${n(p.impact)} × ${p.burst}`,model:'jb-02',modelStatus:'placeholder'}),
  weapon('grn-02','GRN-02 듀얼 그레네이드 캐논',backs,168000,'dualGrenade',690,520,1.65,36,0,4.8,
    {load:290,burst:2,splash:18,fee:220,note:p=>`쌍열 · 공격 ${n(p.damage)} × ${p.burst} · 충격 ${n(p.impact)} × ${p.burst} · 반경 ${weaponBlastRadiusMeters(p)}m`,model:'tr-03',modelStatus:'placeholder'}),
  weapon('fm-01','FM-01 릴스 요정 드론 포드',backs,140000,'familiar',55,36,1.5,0,0,12,
    {load:350,count:4,duration:15,velocity:220,turnRate:125,maxTurnAngle:115,seekerFov:110,ignition:0,energy:true,unlock:'familiarPod',note:p=>`추적 레이저 ${p.count}기 · 공격 ${n(p.damage)} · 지속 ${p.duration}초`,model:'agt-01',modelStatus:'placeholder'}),
  {id:'qd-01',tetrapod:true,name:'QD-01 호버링 4각 다리',allowed:['legs'],price:186000,ap:4200,hoverDrain:.45,
    note:'AP +4,200 · 호버 EN 소비 −55% · 중화기 반동 무시 (전용 외형 추후 적용)'},
  {id:'cr-02',name:'CR-02 비바체 경량 코어',allowed:['core'],price:158000,ap:2600,boostEfficiency:112,generatorOutput:108,assaultTurn:1.13,
    note:'AP +2,600 · 부스터 효율 112 · 제너레이터 출력 108 · AB 선회 +13% (전용 외형 추후 적용)'},
  {id:'ctx-128k',name:'CTX-128K 에너지 특화 제너레이터',allowed:['generator'],price:172000,en:3200,energyDamage:1.14,
    note:'EN 3,200 · 에너지 무기 적성 128 · 피해 +14%'},
  {id:'att-l1',name:'ATT-L1 장거리 저격 FCS',allowed:['fcs'],price:118000,aim:{near:56,mid:72,far:88},handling:58,missileTracking:115}
]);
export const fourthShop=shopTier(4,[
  weapon('gt-01','GT-01 하이퍼 개틀링 건',arms,150000,'rapid',46,30,1.55,1300,0,.05,
    {load:235,exactCycle:true,heatPerShot:.037,dissipation:.33,vent:2.25,fee:13,model:'fl-02',modelStatus:'placeholder',
      note:p=>`공격 ${n(p.damage)} · 충격 ${n(p.impact)} · 초당 ${Math.round(1/p.cycle)}발 · 과열식`}),
  weapon('nd-01','ND-01 스턴 니들 런처 (입문형)',backs,198000,'needle',1120,840,2.15,36,0,3.3,
    {load:315,velocity:735,fee:240,model:'lr-01',modelStatus:'placeholder',note:p=>`공격 ${n(p.damage)} · 충격 ${n(p.impact)} · 직격 ${pc(p.direct)}`}),
  weapon('jb-05','JB-05 더블 스텔라 레이저 소드',melee,184000,'blade',920,420,1.85,0,0,1.12,
    {load:235,charged:1650,chargedImpact:650,slashes:2,energy:true,model:'jb-02',modelStatus:'placeholder',
      note:p=>`일반 ${n(p.damage)} × ${p.slashes} · 차지 ${n(p.charged)} × ${p.slashes} / 360도 회전 베기`}),
  weapon('plm-03','PLM-03 3연장 플라즈마 미사일',backs,110000,'missile',210,92,1.45,108,0,3.8,
    {load:310,burst:3,splash:15,plasmaField:{duration:2,damage:35,impact:12},velocity:109,turnRate:82,ignition:.18,fee:125,model:'api-6',modelStatus:'placeholder',
      note:p=>`공격 ${n(p.damage)} × ${p.burst} · 반경 ${weaponBlastRadiusMeters(p)}m · 플라즈마 잔류 · 재충전 ${p.cycle}초`}),
  weapon('sg-03','SG-03 헤비 어설트 샷건',arms,150000,'scatter',640,610,1.95,48,1,1.5,
    {load:250,pellets:8,reload:1.5,fee:190,model:'cot-01',modelStatus:'placeholder',
      note:p=>`공격 ${n(p.damage)} · 충격 ${n(p.impact)} · 직격 ${pc(p.direct)} · 재장전 ${p.reload}초`}),
  {id:'ar-02',name:'AR-02 스텔라 경량 팔',allowed:['arms'],price:145000,tracking:136,recoilControl:98,meleeAptitude:112,
    note:'사격 적성 136 · 반동 제어 98 · 근접 적성 112 (전용 외형 추후 적용)'},
  {id:'lg-03',name:'LG-03 고속 경량 이각 다리',allowed:['legs'],price:168000,ap:3300,speedBonus:2.5,qbCooldown:.82,glideScale:1.2,
    note:p=>`AP +3,300 · 기본 이동 +${kmh(fitted('legs',p.id).speed-frameStats({}).speed)} · QB 재사용 지연 −18% (전용 외형 추후 적용)`},
  {id:'tps-06',name:'TPS-06 오버부스트 스러스터',allowed:['booster'],price:182000,speed:37.5,windup:.78,acceleration:10,yawRate:.40,assaultDrainScale:1.12,
    note:p=>`기본 이동 ${kmh(fitted('booster',p.id).speed)} · AB ${kmh(fitted('booster',p.id).assaultSpeed)} · AB 90% 가속 0.23초 · AB 차지 0.78초`},
  {id:'ctx-256k',name:'CTX-256K 대용량 제너레이터',allowed:['generator'],price:210000,en:3900,efficiency:2950,
    note:'EN 3,900 · 공급 효율 2,950'},
  {id:'os-aa',name:'OS-AA 어설트 아머 모듈',allowed:['os'],price:150000,unlock:'opticalResistance',damage:2100,impact:1800,radius:45,
    note:p=>`피해 2,100 · 충격 1,800 · 반경 ${metres(p.radius)} · 임무당 1회. 교전 중 스캔 버튼 길게`}
]);
export const fifthShop=shopTier(5,[
  weapon('cp-01','CP-01 펄스 실드 브레이커 라이플',arms,195000,'pulseLaser',185,110,1.55,280,0,.26,
    {load:370,velocity:325,interference:780,energy:true,fee:69,mass:4400,model:'lr-01',modelStatus:'placeholder',
      note:p=>`공격 ${n(p.damage)} · 충격 ${n(p.impact)} · 실드 간섭 ${n(p.interference)} (전용 외형 추후 적용)`}),
  weapon('rf-05','RF-05 파일 스나이퍼 캐논',arms,215000,'needle',1200,620,1.92,40,0,1.9,
    {load:300,previousCapacity:40,capacity:40,velocity:1050,fee:300,mass:9500,model:'lr-01',modelStatus:'placeholder',
      note:p=>`공격 ${n(p.damage)} · 충격 ${n(p.impact)} · 탄속 ${kmh(p.velocity)} · 총 ${n(p.capacity)}발 (전용 외형 추후 적용)`}),
  weapon('jb-06','JB-06 레이저 랜스',melee,178000,'lance',690,420,1.92,0,0,1.45,
    {load:240,charged:2400,chargedImpact:1350,chargedDrive:45,energy:true,mass:4600,model:'jb-02',modelStatus:'placeholder',
      note:p=>`차지 돌진 ${metres(p.chargedDrive)} · 공격 ${n(p.charged)} · 충격 ${n(p.chargedImpact)} (전용 외형 추후 적용)`}),
  weapon('msl-10','MSL-10 10연장 호밍 미사일',backs,150000,'missile',110,44,1.58,140,10,5.6,
    {load:275,burst:10,velocity:113,turnRate:118,ignition:.22,fee:75,mass:5700,model:'api-6',modelStatus:'placeholder',
      note:p=>`공격 ${n(p.damage)} × ${p.burst} · 충격 ${n(p.impact)} × ${p.burst} · 고기동 유도 (전용 외형 추후 적용)`}),
  weapon('grn-04','GRN-04 블래스트 대형 그레네이드',backs,235000,'blast',1520,1180,1.86,24,0,4.2,
    {trajectory:'arc',load:350,splash:32,fee:415,mass:11600,model:'gr-01',modelStatus:'placeholder',
      note:p=>`공격 ${n(p.damage)} · 충격 ${n(p.impact)} · 폭발 반경 ${weaponBlastRadiusMeters(p)}m (전용 외형 추후 적용)`}),
  {id:'cr-04',name:'CR-04 소버린 중장 코어',allowed:['core'],price:210000,ap:3800,stability:118,kineticMitigation:.17,
    note:'AP +3,800 · 안정성 +118 · 실탄·폭발 피해 −17% (전용 외형 추후 적용)'},
  {id:'ar-04',name:'AR-04 근접 특화 팔',allowed:['arms'],price:172000,meleeAptitude:148,meleeDamage:1.24,
    note:'근접 적성 148 · 근접 피해 +24% (전용 외형 추후 적용)'},
  {id:'hd-03',name:'HD-03 중장 내성 헤드',allowed:['head'],price:165000,ap:1450,systemRecovery:142,
    note:'AP +1,450 · 시스템 복원력 142 (전용 외형 추후 적용)'},
  {id:'tps-08',name:'TPS-08 횡기동 특화 부스터',allowed:['booster'],price:192000,qbDuration:.36,qbCooldown:.38,qbCost:.58,yawRate:.62,
    note:'QB 지속 0.36초 · 재사용 0.38초 · EN 소비 −42% (전용 외형 추후 적용)'},
  {id:'os-pa',name:'OS-PA 펄스 아머 모듈',allowed:['os'],price:180000,unlock:'highwayAssaultEfficiency',shield:3500,
    note:'보호막 3,500 · ACS 초기화 · 임무당 1회. 스캔 버튼 길게'},
]);
export const sixthShop=shopTier(6,[
  weapon('rl-04','RL-04 트윈 헤비 리니어 라이플',arms,245000,'linear',240,180,1.8,120,10,.28,
    {load:330,charged:820,chargedImpact:580,chargedVelocity:920,velocity:415,reload:2.9,fee:135,mass:6300,model:'tk-01',modelStatus:'placeholder',
      note:p=>`일반 ${n(p.damage)} / 차지 ${n(p.charged)} · 충격 ${n(p.impact)} / ${n(p.chargedImpact)} (전용 외형 추후 적용)`}),
  weapon('bz-05','BZ-05 연사식 바주카포',arms,240000,'blast',1180,860,1.75,30,3,.6,
    {trajectory:'direct',load:325,reload:3.2,splash:18,fee:350,mass:8800,model:'tr-03',modelStatus:'placeholder',
      note:p=>`공격 ${n(p.damage)} · 충격 ${n(p.impact)} · 탄창 ${p.mag}발 (전용 외형 추후 적용)`}),
  weapon('jb-07','JB-07 루나 웨이브 블레이드 (파동검)',melee,218000,'wave',960,360,1.7,0,0,2.1,
    {load:245,charged:1720,chargedImpact:720,normalProjectiles:2,chargedProjectiles:1,velocity:225,energy:true,mass:3600,
      model:'jb-02',modelStatus:'placeholder',note:p=>`원거리 검기 ${n(p.damage)} × ${p.normalProjectiles} / 차지 ${n(p.charged)} (전용 외형 추후 적용)`}),
  weapon('gr-04','GR-04 그린 이지스 대형 방패',['ls'],205000,'shield',0,0,1,0,0,1.2,
    {load:355,unlock:'greenAegis',guard:{seconds:1,initial:.24,initialDamage:.08,damage:.25,frontCos:.5},mass:7400,model:'gr-01',modelStatus:'placeholder',
      note:p=>`전면 피해 ${pc(1-p.guard.damage)} 경감 · 초기 가드 ${pc(1-p.guard.initialDamage)} 경감 (전용 외형 추후 적용)`}),
  weapon('lr-03','LR-03 트윈 숄더 레이저 캐논',backs,270000,'laser',980,510,1.72,36,0,6,
    {load:510,charged:1210,chargedImpact:600,normalProjectiles:2,chargedProjectiles:2,fee:420,mass:10600,model:'lr-01',modelStatus:'placeholder',
      note:p=>`일반 ${n(p.damage)} × ${p.normalProjectiles} / 차지 ${n(p.charged)} × ${p.chargedProjectiles} · 사거리 ${metres(p.effectiveRange)} (전용 외형 추후 적용)`}),
  {id:'cr-05',name:'CR-05 프론티어 차세대 코어',allowed:['core'],price:230000,ap:3400,generatorOutput:120,supplyEfficiency:1.14,
    note:'AP +3,400 · EN 출력 보정 120 · 공급 효율 +14% (전용 외형 추후 적용)'},
  {id:'ar-05',name:'AR-05 균형형 엘리트 팔',allowed:['arms'],price:198000,tracking:134,meleeAptitude:132,recoilControl:115,
    note:'사격 적성 134 · 근접 적성 132 · 반동 제어 115 (전용 외형 추후 적용)'},
  {id:'qd-02',tetrapod:true,name:'QD-02 중장갑 4각 다리',allowed:['legs'],price:265000,ap:5800,payload:72000,stability:1150,hoverDrain:.7,
    note:'AP +5,800 · 적재량 72,000 · 다리 안정성 1,150 · 공중 중화기 반동 억제 (전용 외형 추후 적용)'},
  {id:'ctx-512k',name:'CTX-512K 리액티브 과충전 제너레이터',allowed:['generator'],price:248000,en:4400,efficiency:3200,restartFraction:.65,
    note:'EN 4,400 · EN 고갈 복구 시 65% 즉시 회복'},
  {id:'os-tc',name:'OS-TC 터미널 아머',allowed:['os'],price:220000,unlock:'terminalArmor',terminalSeconds:5,
    note:'치명타에 AP 1 유지 · 5초 무적 · 임무당 1회'},
]);
// The authored showroom rating is 395 m/s. Ship the normal and boosted
// speeds on the same simulation scale as the other boosters.
const tps10Speed=Math.min(395*movementScale,frames.commander.speed)/movementScale;
export const seventhShop=shopTier(7,[
  weapon('pl-03','PL-03 해비 플라즈마 캐논',arms,245000,'plasma',780,420,1.8,72,0,2.5,
    {charged:1540,splash:15,velocity:185,load:410,fee:185,mass:5400,model:'lr-01',modelTint:0x9e87c3,size:4.05,environment:{waterDamage:1,humidityDamage:1},
      note:p=>`공격 ${n(p.damage)} / 차지 ${n(p.charged)} · 충격 ${n(p.impact)} · 수중·고습도 감쇠 없음`}),
  weapon('mg-04','MG-04 듀얼 어설트 라이플 (고속탄)',arms,215000,'carbine',135,74,1.75,360,36,.21,
    {burst:2,reload:1.7,velocity:820,load:215,fee:43,mass:4300,model:'tk-01',modelTint:0x9cab89,size:3.85,
      note:p=>`공격 ${n(p.damage)} · 충격 ${n(p.impact)} · 고속탄 ${kmh(p.velocity)} · ${p.burst}점사`}),
  weapon('jb-08','JB-08 오버클럭 플라즈마 블레이드',melee,260000,'blade',1250,520,1.8,0,0,2.4,
    {charged:2400,slashes:2,chargedSlashes:1,chargedPenetration:.30,energy:true,load:255,mass:4400,model:'jb-02',modelTint:0xba9679,size:3.65,
      note:p=>`일반 ${n(p.damage)} × ${p.slashes} / 차지 ${n(p.charged)} · 차지 방어 관통 ${pc(p.chargedPenetration)}`}),
  weapon('api-12','API-12 수직 12연장 미사일',backs,230000,'vertical',145,65,1.45,180,0,6.5,
    {burst:12,targets:12,coverLaunch:true,velocity:106,turnRate:116,ignition:.38,load:345,fee:106,mass:6200,model:'api-6',modelTint:0x9daebd,size:2.55,
      note:p=>`공격 ${n(p.damage)} × ${p.burst} · 충격 ${n(p.impact)} × ${p.burst} · 엄폐 전 포착한 표적을 수직 타격`}),
  weapon('sh-02','SH-02 아티팩트 리플렉터 실드',['ls'],240000,'shield',0,0,1,0,0,2.15,
    {guard:{seconds:1.35,energyDamage:.15},load:310,mass:4900,model:'gr-01',modelTint:0xd8cbb7,size:3.4,
      note:p=>`전개 중 에너지 피해 ${pc(1-p.guard.energyDamage)} 경감`}),
  {id:'lg-05',name:'LG-05 심해·고압 특화 중장 이각',allowed:['legs'],price:250000,ap:5200,stability:1150,payload:68500,
    environment:{waterMobility:1,highPressure:true},note:'AP +5,200 · 수중 기동 속도 유지 · ACS 안정성 +1,150'},
  {id:'cr-06',name:'CR-06 오퍼스 안전 코어',allowed:['core'],price:265000,ap:4100,statusResistance:.40,
    note:'AP +4,100 · 상태이상 저항 +40%'},
  {id:'tps-10',name:'TPS-10 수중 호환 고출력 부스터',allowed:['booster'],price:225000,speed:tps10Speed,speedCap:frames.commander.speed,windup:.52,acceleration:10,
    glideAcceleration:17,yawRate:.55,environment:{waterBoostEfficiency:1},note:p=>`AB 최대 ${kmh(fitted('booster',p.id).assaultSpeed)} · 수중 부스트 효율 100%`},
  {id:'ctx-1024k',name:'CTX-1024K 고밀도 제너레이터',allowed:['generator'],price:275000,en:5100,efficiency:3350,
    note:'EN 용량 5,100 · EN 공급 효율 3,350'},
  {id:'att-h3',name:'ATT-H3 전방위 에이스 FCS',allowed:['fcs'],price:205000,aim:{near:85,mid:85,far:85},handling:85,
    missileLock:.85,multiLockSpeed:1.30,note:'근·중·장거리 조준 보정 85 · 멀티 락온 속도 +30%'}
]);
export const eighthShop=shopTier(8,[
  weapon('fm-02','FM-02 바오 비트 올레인지',backs,270000,'familiar',78,52,1.5,0,0,8,
    {unlock:'baoBits',count:6,duration:4.8,velocity:330,turnRate:135,maxTurnAngle:120,seekerFov:110,ignition:0,load:440,mass:5100,energy:true,
      model:'stage08-shop',modelNode:'FM02_Pod',modelStatus:'ready',note:p=>`바오 비트 ${p.count}기 · 공격 ${n(p.damage)} × ${p.count} · 전방위 추적 빔`}),
  weapon('gl-01','GL-01 스턴 그레네이드 런처 (고폭)',arms,225000,'blast',1380,1050,1.75,24,0,2.4,
    {trajectory:'arc',splash:22,fee:390,load:380,mass:9800,model:'tr-03',modelTint:0x96785d,size:4.4,
      note:p=>`공격 ${n(p.damage)} · 충격 ${n(p.impact)} · 폭발 반경 ${weaponBlastRadiusMeters(p)}m`}),
  weapon('mg-06','MG-06 트윈 중기관총 (A랭크 사양)',arms,245000,'rapid',58,42,1.7,880,160,1/18,
    {exactCycle:true,reload:2.4,fee:20,load:345,mass:7300,
      model:'fl-02',modelTint:0x809c91,size:4,note:p=>`공격 ${n(p.damage)} · 충격 ${n(p.impact)} · 초당 ${Math.round(1/p.cycle)}발 · 총 ${n(p.capacity)}발`}),
  weapon('sh-04','SH-04 크라이오 월 펄스 실드',['ls'],260000,'shield',0,0,1,0,0,2.6,
    {guard:{seconds:1.6,initial:.28,allDamage:.18,initialImpact:.10},load:480,mass:6300,
      model:'gr-01',modelTint:0x78c6e4,size:3.85,note:p=>`전개 중 모든 피해 ${pc(1-p.guard.allDamage)} 경감 · 초기 충격 ${pc(1-p.guard.initialImpact)} 경감`}),
  weapon('lr-05','LR-05 어스셰이커 대형 레이저 캐논',backs,295000,'laser',1180,560,1.8,32,0,4.6,
    {charged:2600,chargedImpact:1200,energy:true,load:605,fee:475,mass:12800,
      model:'lr-01',modelTint:0xcd9b52,size:5.15,note:p=>`차지 공격 ${n(p.charged)} · 충격 ${n(p.chargedImpact)} · 차지 사거리 ${metres(p.chargedRange)}`}),
  {id:'tk-07',name:'TK-07 중량 탱크 캐터필러',allowed:['legs'],price:285000,ap:8200,stability:1340,payload:84000,
    speedScale:.64,glideScale:.70,jumpScale:.70,qbCooldown:1.35,treads:true,model:'stage08-shop',modelNode:'TK07_Chassis',modelStatus:'ready',
    note:'AP +8,200 · 적재 84,000 · 중화기 4문 무반동 · 이동 속도 −36%'},
  {id:'cr-07',name:'CR-07 청화 제국 에이스 코어',allowed:['core'],price:275000,ap:3900,generatorOutput:124,energyDamage:1.24,
    note:'AP +3,900 · 에너지 무기 적성 124 · EN 출력 보정 124'},
  {id:'ar-06',name:'AR-06 중장갑 사격 팔',allowed:['arms'],price:235000,ap:2200,tracking:140,recoilControl:132,
    note:'AP +2,200 · 사격 적성 140 · 반동 제어 132'},
  {id:'hd-04',name:'HD-04 딥시크 심해 관측 헤드',allowed:['head'],price:220000,ap:1350,scanRange:720,
    environment:{underwaterScan:true,thermalScan:true},note:p=>`AP +1,350 · 스캔 거리 ${metres(p.scanRange)} · 수중·열원 탐지 특화`},
  {id:'os-exp',name:'OS-EXP 익스팬션 리페어 +1',allowed:['os'],price:245000,repairBonus:1,
    note:'구매 시 리페어 키트 최대 보유 수 3개 → 4개로 영구 증가'}
]);
// S9-D: the ninth tier (design/stage_09 5). Names, slots, prices and the headline numbers are the original's;
// cadence, ammunition, EN load, mass and fees are defaults on the ACTION-3d price trend (see the S9-D report).
export const ninthShop=shopTier(9,[
  weapon('bz-08','BZ-08 라마 브로드사이드 산탄포',arms,285000,'blast',1480,1120,1.75,24,0,2.9,
    {trajectory:'direct',pellets:6,spread:.07,windup:.5,splash:16,load:400,fee:430,mass:11400,
      model:'stage09-shop',modelNode:'BZ08_Weapon',modelStatus:'ready',size:3.3,
      note:p=>`공격 ${n(p.damage)} · 충격 ${n(p.impact)} · 광역 산탄 ${p.pellets}발 · 폭발 반경 ${weaponBlastRadiusMeters(p)}m`}),
  // Armour penetration 45%: a boss resistance below 1 and a frontal guard each give back 45% of what they take.
  weapon('rg-01','RG-01 궤도 레일건 (초기형)',arms,310000,'linear',1620,880,1.9,40,0,2.4,
    {charged:2450,chargedImpact:1300,velocity:980,chargedVelocity:1350,armorPenetration:.45,load:420,fee:320,mass:10200,
      model:'stage09-shop',modelNode:'RG01_Weapon',modelStatus:'ready',size:2.9,
      note:p=>`공격 ${n(p.damage)} / 차지 ${n(p.charged)} · 장갑 관통 ${pc(p.armorPenetration)} · 탄속 ${kmh(p.velocity)}`}),
  weapon('msl-16','MSL-16 수직 집중 16연장 포드',backs,265000,'vertical',155,62,1.45,160,0,7.2,
    {burst:16,launch:'vertical',cells:16,velocity:104,turnRate:112,ignition:.42,load:360,fee:105,mass:6900,
      model:'stage09-shop',modelNode:'MSL16_Pod',modelStatus:'ready',size:1.82,
      note:p=>`공격 ${n(p.damage)} × ${p.burst} · 충격 ${n(p.impact)} × ${p.burst} · 대형 표적 집중 낙하`}),
  // Charged: a 3.0 s continuous cut (12 ticks, 4,200 in all) that tracks the target at 39 m/s inside 17.5 m.
  weapon('jb-09','JB-09 열선 전기톱 (지속 근접)',['la'],270000,'blade',720,380,1.8,0,0,2.2,
    {burst:2,chainRefill:4.6,charged:4200,chargedImpact:3000,saw:{seconds:3,tick:.25,reach:7.5,drive:39,engage:17.5},
      load:260,mass:4800,model:'stage09-shop',modelNode:'JB09_Weapon',modelStatus:'ready',size:2.9,
      note:p=>`일반 ${n(p.damage)} × ${p.burst} · 차지 ${p.saw.seconds}초 연속 절삭 총 ${n(p.charged)} · 충격 ${n(p.chargedImpact)}`}),
  {id:'lg-06',name:'LG-06 대거대병기 중장 역관절',allowed:['legs'],price:295000,ap:6400,jumpScale:1.5,stability:980,payload:70000,
    shockwaveEvasion:true,model:'stage09-shop',modelNode:'LG06_Legs',modelStatus:'ready',size:3.5,note:'AP +6,400 · 고도 점프 +50% · 대지 충격파 회피 특화'},
  {id:'cr-08',name:'CR-08 아크 중장갑 코어',allowed:['core'],price:305000,ap:4800,explosiveMitigation:.15,heatResistance:'top',
    note:'AP +4,800 · 열·폭발 방어력 최상급 · 보스 폭발 공격 피해 −15%'},
  {id:'tps-12',name:'TPS-12 대추력 수직 부스터',allowed:['booster'],price:260000,climbScale:1.4,riseDrain:.72,
    note:p=>`상승 속도 ${kmh(fitted('booster',p.id).climb)} · 수직 EN 소비 −28%`},
  {id:'os-res',name:'OS-RES 리페어 출력 강화 II',allowed:['os'],price:240000,repairAP:4800,
    note:'구매 시 리페어 키트 1회 회복량 3,500 → 4,800으로 영구 증가'},
]);
// S10-D: the tenth tier (design/stage_10 4). Names, slots, prices and the headline numbers are the original's;
// cadence, ammunition, EN load, mass and fees are defaults on the ACTION-3d price trend (see the S10-D report).
// The weapons wear tinted, resized variants of shipped models (no tenth-tier model exists yet), marked placeholder
// like the seventh and eighth tiers so the shop shows 임시 외형.
// TPS-14's showroom ratings (boost 415 / QB 620 / AB 590 m/s) sit above the speed ceiling like TPS-10's 395:
// the normal speed is capped at the frame speed, so boost, QB and AB stay at 43.40 m/s.
const tps14Speed=Math.min(415*movementScale,frames.commander.speed)/movementScale;
export const tenthShop=shopTier(10,[
  weapon('rf-08','RF-08 스텔라 트윈 펄스 라이플',arms,295000,'carbine',210,125,1.8,240,24,.34,
    {burst:2,reload:1.7,velocity:1000,energy:true,load:300,fee:62,mass:5200,model:'tk-01',modelStatus:'placeholder',modelTint:0x8fa6cf,size:4.0,
      note:p=>`공격 ${n(p.damage)} × ${p.burst} · 충격 ${n(p.impact)} × ${p.burst} · 초고속 탄속 ${kmh(p.velocity)}`}),
  // Point-blank stagger: the pellets' combined impact (740 a pellet group) is the original's; `pointBlank` is data.
  weapon('sg-05','SG-05 컨텍스트 브레이커 샷건',arms,278000,'scatter',780,740,1.95,40,1,1.25,
    {pellets:8,reload:1.25,pointBlank:true,load:300,fee:230,mass:6800,model:'cot-01',modelStatus:'placeholder',modelTint:0xc8a26a,size:4.15,
      note:p=>`공격 ${n(p.damage)} · 충격 ${n(p.impact)} · 근접 일격 스태거`}),
  // Twelve rounds launch vertically (MISSILE-2) and lean alternately left and right of the line to the target.
  weapon('msl-12','MSL-12 크로스 호밍 미사일',backs,285000,'missile',125,50,1.5,144,0,5,
    {burst:12,targets:12,crossLean:.55,velocity:110,turnRate:122,ignition:.30,load:330,fee:95,mass:6400,
      model:'api-6',modelStatus:'placeholder',modelTint:0x86a9b8,size:2.6,note:p=>`공격 ${n(p.damage)} × ${p.burst} · 좌우로 갈라져 협공하는 유도탄`}),
  // Omni guard: inside the first `initial` seconds (just guard) every hit takes 95% less and the guard returns
  // 400 EN once; after that, the rest of the guard takes `allDamage`.
  weapon('sh-05','SH-05 옴니 디플렉터 실드',['ls'],290000,'shield',0,0,1,0,0,2.4,
    {guard:{seconds:.9,initial:.3,justDamage:.05,allDamage:.40,initialImpact:.05,justEnergy:400},load:420,mass:5600,
      model:'gr-01',modelStatus:'placeholder',modelTint:0xa8d2e8,size:3.3,
      note:p=>`360도 구체 방어 · 저스트 가드 피해 ${pc(1-p.guard.justDamage)} 경감 + EN +${n(p.guard.justEnergy)} 회복`}),
  {id:'cr-09',name:'CR-09 스텔라 카본 프로토 코어',allowed:['core'],price:320000,ap:4300,boostEfficiency:122,generatorOutput:122,
    note:'AP +4,300 · 부스터 효율 122 · EN 출력 보정 122'},
  {id:'ar-07',name:'AR-07 궤도 동기화 정밀 팔',allowed:['arms'],price:275000,tracking:152,
    note:'사격 무기 적성 152 · 전 무기 조준 추적 속도 최상급'},
  {id:'tps-14',name:'TPS-14 에이스 전방위 부스터',allowed:['booster'],price:290000,speed:tps14Speed,speedCap:frames.commander.speed,
    windup:.50,acceleration:10,glideAcceleration:17,yawRate:.58,qbCooldown:.45,rating:{boost:415,qb:620,ab:590},
    note:p=>`부스트·QB·AB 균형 최상 · AB 최대 ${kmh(fitted('booster',p.id).assaultSpeed)} · QB 재사용 ${p.qbCooldown}초`},
  {id:'att-s1',name:'ATT-S1 슈퍼 어텐션 FCS',allowed:['fcs'],price:265000,aim:{near:88,mid:88,far:88},handling:92,
    missileLock:.80,lockRetention:'top',note:'근·중·장거리 조준 보정 88 · 락온 유지력 최상'},
]);
// S11/12-D: the eleventh tier (design/stage_11 4) and the twelfth tier (design/stage_12 5). Names, slots, prices and the
// headline numbers are the original's; cadence, ammunition, EN load, mass and fees are defaults on the ACTION-3d price
// trend (see the S11/12-D report). The weapons wear tinted, resized variants of shipped models (임시 외형), like tier 10.
// Speed ratings above the ceiling follow TPS-10/14: TPS-16's 435 m/s caps at the frame speed, and LG-07's +35 m/s
// converts on TPS-10's scale (395 m/s = the starter's 31) to +2.75, inside the 35% base-speed band like LG-03.
const tps16Speed=Math.min(435*movementScale,frames.commander.speed)/movementScale;
const showroomSpeed=metresPerSecond=>Math.round(metresPerSecond*authoredFrames.commander.speed/395*100)/100;
export const eleventhShop=shopTier(11,[
  // "탄속 즉시 착탄급": the fastest round in the catalog (1,500 m/s world); the 950 m reach is the original's (display).
  weapon('sn-02','SN-02 옴니 광학 저격 라이플',arms,315000,'needle',1180,560,1.92,36,0,2.0,
    {velocity:1500,energy:true,load:360,fee:330,mass:9800,model:'lr-01',modelStatus:'placeholder',modelTint:0xd9eef2,size:4.7,
      note:p=>`공격 ${n(p.damage)} · 사거리 ${metres(p.maxRange)} · 탄속 즉시 착탄급 ${kmh(p.velocity)}`}),
  weapon('pl-05','PL-05 루나 펄스 머신건',arms,285000,'rapid',72,48,1.7,800,100,1/16,
    {exactCycle:true,reload:2.0,energy:true,load:330,fee:22,mass:6200,model:'fl-02',modelStatus:'placeholder',modelTint:0xe8d9a8,size:3.9,
      note:p=>`공격 ${n(p.damage)} · 충격 ${n(p.impact)} · 초당 ${Math.round(1/p.cycle)}발 · EN 탄환`}),
  // The 60 m e-war cloud that strips enemy long-range locks has no engine system yet: `jamField` is data (report).
  weapon('ecm-j1','ECM-J1 전파 교란 재머 런처',backs,260000,'blast',80,150,1.5,12,0,6,
    {trajectory:'arc',splash:worldMeters(60),jamField:{radius:worldMeters(60),seconds:8},load:300,fee:260,mass:6400,
      model:'tr-03',modelStatus:'placeholder',modelTint:0xb3a6d9,size:3.6,
      note:p=>`반경 ${metres(p.jamField.radius)} 전자 연막 전개 · 적 장거리 락온 강제 해제`}),
  // Twenty-four rounds climb vertically (MISSILE-2) and fan out; the mid-air split is data (`submunitions`).
  weapon('msl-08','MSL-08 궤도 분산 미사일',backs,295000,'missile',75,30,1.45,240,0,6.5,
    {burst:24,targets:24,submunitions:24,velocity:105,turnRate:100,ignition:.40,load:360,fee:60,mass:6600,
      model:'api-6',modelStatus:'placeholder',modelTint:0xd9a27a,size:2.7,note:p=>`공중에서 자탄 ${p.burst}발로 분산 · 공격 ${n(p.damage)} × ${p.burst}`}),
  // The jamming and e-war immunity reads frame.jamImmune (hub-combat jamLock); scans use the existing world-unit family.
  {id:'hd-05',name:'HD-05 옴니 항재밍 센싱 헤드',allowed:['head'],price:270000,ap:1650,jamImmune:true,scanRange:820,
    note:p=>`AP +1,650 · 전자전·재밍 저항 100% · 스캔 거리 ${metres(p.scanRange)}`},
  {id:'lg-07',name:'LG-07 고속 카본 경량 이각',allowed:['legs'],price:310000,ap:4600,speedBonus:showroomSpeed(35),stability:1080,
    rating:{boost:35},note:p=>`AP +4,600 · 기본 이동 +${kmh(fitted('legs',p.id).speed-frameStats({}).speed)} · 안정성 1,080`},
  {id:'ctx-2048k',name:'CTX-2048K 옴니 코어 제너레이터',allowed:['generator'],price:335000,en:5900,efficiency:3850,
    note:'EN 용량 5,900 · EN 공급 효율 3,850'},
  // 180° quick turn while fitted (the C-11 OS tuning's input); QB invulnerability frames have no engine system (data).
  {id:'os-qt',name:'OS-QT 퀵 턴 & 회피 보정 II',allowed:['os'],price:250000,quickTurn:true,qbInvulnerability:'wider',
    note:'180도 즉시 선회(↓ + QB) · QB 무적 판정 소폭 확대'},
]);
export const twelfthShop=shopTier(12,[
  weapon('sn-04','SN-04 엘리시온 레일 스나이퍼',arms,340000,'needle',1420,780,1.95,32,0,2.3,
    {velocity:1500,load:380,fee:360,mass:10400,model:'lr-01',modelStatus:'placeholder',modelTint:0xe4d5e6,size:5.0,
      note:p=>`공격 ${n(p.damage)} · 충격 ${n(p.impact)} · 즉착 탄속 ${kmh(p.velocity)}`}),
  // Short shots hit as kinetic, charged shots as energy (sortie.mjs phasePart): one coefficient-free switch.
  weapon('hyb-01','HYB-01 듀얼 페이즈 라이플 (실탄/에너지 전환)',arms,325000,'linear',260,160,1.75,120,12,.5,
    {charged:760,chargedImpact:460,velocity:520,chargedVelocity:700,reload:1.8,phaseShift:true,load:340,fee:90,mass:5600,
      model:'tk-01',modelStatus:'placeholder',modelTint:0xc9a3c9,size:4.1,
      note:p=>`짧은 사격 실탄 ${n(p.damage)} / 차지 에너지 ${n(p.charged)} · 속성 즉시 전환`}),
  // "전방 돌진 거리 최상": the longest blade reach in the catalog (96 m display; the other blades reach 63-80 m).
  weapon('jb-10','JB-10 엘리시온 트윈 윙 블레이드',['la'],310000,'blade',1150,480,1.85,0,0,2.6,
    {slashes:3,lunge:'top',load:270,mass:4300,model:'jb-02',modelStatus:'placeholder',modelTint:0xe08fc4,size:3.5,
      note:p=>`고속 ${p.slashes}연격 ${n(p.damage)} × ${p.slashes} · 전방 돌진 거리 최상 ${metres(p.maxRange)}`}),
  // Decoys (role 'projection') are ignored by a true heat lock: `trueHeat` is data until the lock picker reads it (report).
  weapon('msl-14','MSL-14 전자 추적 미사일',backs,305000,'missile',140,56,1.5,168,0,6,
    {burst:14,targets:14,trueHeat:true,velocity:108,turnRate:124,ignition:.36,load:350,fee:100,mass:6500,
      model:'api-6',modelStatus:'placeholder',modelTint:0xd9a3bf,size:2.65,note:p=>`공격 ${n(p.damage)} × ${p.burst} · 가짜 분신 무시 · 진짜 열원만 자동 락온`}),
  {id:'cr-10',name:'CR-10 엘리시온 중립 코어',allowed:['core'],price:345000,ap:4500,scanCycleScale:.6,generatorOutput:126,
    note:'AP +4,500 · 스캔 쿨타임 -40% · EN 공급 보정 126'},
  // Snow and ice friction has no engine system (data `environment`).
  {id:'lg-08',name:'LG-08 극지 고속 역관절',allowed:['legs'],price:330000,ap:5400,jumpScale:1.75,stability:1000,
    environment:{iceFriction:0},note:'AP +5,400 · 설원·빙판 마찰 패널티 0% · 수직 점프 +75%'},
  {id:'tps-16',name:'TPS-16 극지 제트 부스터',allowed:['booster'],price:315000,speed:tps16Speed,speedCap:frames.commander.speed,
    windup:.52,acceleration:10,glideAcceleration:17,yawRate:.56,rating:{boost:435},environment:{coldDrainResistance:.70},
    note:p=>`AB 최대 ${kmh(fitted('booster',p.id).assaultSpeed)} · 한파·냉각 EN 저하 저항 +70%`},
  // Once while staggered, QB breaks out (45 s cooldown): sortie.mjs movePlayer.
  {id:'os-eva',name:'OS-EVA 긴급 회피 스러스터',allowed:['os'],price:280000,emergencyEscape:{cooldown:45},
    note:'스태거 상태에서도 1회 강제 퀵부스트 탈출 · 쿨타임 45초'},
]);
// S13-D: the thirteenth tier (design/stage_13 4). Names, slots, prices and the headline numbers are the original's;
// cadence, ammunition, EN load, mass and fees are defaults on the ACTION-3d price trend (see the S13-D report). The
// weapons wear tinted, resized variants of shipped models (임시 외형), like tiers 10-12.
// Engine abilities: SHU-01 EN back on a hit (sortie.mjs hit), BZ-10 armour penetration (RG-01's rule), CR-11 hover EN
// (frameStats hoverDrain), CTX-4096K airborne recharge delay (combat.mjs spend: frame.airRechargeDelay). Abilities with no
// engine system stay data: SHU-01 `boomerang`, ECM-D2 `decoy` (no enemy lock system to redirect), AR-08 `weaponSwap` and
// OS-SW `weaponBay` (there is no weapon swap).
export const thirteenthShop=shopTier(13,[
  weapon('shu-01','SHU-01 문라이트 초승달 런처',arms,355000,'carbine',480,190,1.75,96,8,.8,
    {burst:2,reload:1.9,energy:true,velocity:240,enOnHit:120,boomerang:true,load:340,fee:120,mass:5800,
      model:'tk-01',modelStatus:'placeholder',modelTint:0xd9d2f2,size:4.0,
      note:p=>`부메랑 궤도 에너지 수리검 ${n(p.damage)} × ${p.burst} · 명중 시 EN +${p.enOnHit} 회수`}),
  weapon('knt-09','KNT-09 트윈 키네틱 오토캐논',arms,340000,'rapid',110,78,1.7,600,60,.13,
    {burst:2,reload:2,load:320,fee:24,mass:7000,model:'fl-02',modelStatus:'placeholder',modelTint:0x9aa4ae,size:4.2,
      note:p=>`공격 ${n(p.damage)} × ${p.burst} · 충격 ${n(p.impact)} × ${p.burst} · 순수 실탄 고연사`}),
  // "방어 관통 스플래시": RG-01's armour penetration rule at 30% (the original gives no share).
  weapon('bz-10','BZ-10 미러 트윈 박격포',backs,365000,'dualGrenade',1320,980,1.85,24,0,6.2,
    {burst:2,splash:20,armorPenetration:.30,load:420,fee:520,mass:12400,model:'tr-03',modelStatus:'placeholder',modelTint:0x5fb3a3,size:3.8,
      note:p=>`폭발 고폭탄 ${n(p.damage)} × ${p.burst} · 방어 관통 ${pc(p.armorPenetration)} 스플래시 · 반경 ${weaponBlastRadiusMeters(p)}m`}),
  // Left shoulder only, deployed like a shield (18 s cycle); the hologram that takes enemy locks for 6 s is data.
  weapon('ecm-d2','ECM-D2 미러 디코이 포드',['ls'],310000,'shield',0,0,1,0,0,18,
    {guard:{seconds:6,decoy:true},decoy:{seconds:6,cooldown:18},load:300,mass:4200,model:'gr-01',modelStatus:'placeholder',modelTint:0x9fe0d4,size:3.0,
      note:p=>`${p.decoy.seconds}초간 적 락온을 대신 맞는 홀로그램 분신 사출 · 쿨타임 ${p.decoy.cooldown}초`}),
  {id:'cr-11',name:'CR-11 문라이트 경량 고출력 코어',allowed:['core'],price:360000,ap:4600,hoverDrainScale:.70,
    note:'AP +4,600 · 공중 체공 EN 소비 −30%'},
  {id:'ar-08',name:'AR-08 퀵스위치 복합 팔',allowed:['arms'],price:315000,tracking:142,meleeAptitude:140,weaponSwap:1.5,
    note:'무기 교체 속도 +50% · 사격/근접 적성 142 / 140'},
  {id:'ctx-4096k',name:'CTX-4096K 문라이트 제너레이터',allowed:['generator'],price:380000,en:6800,efficiency:4000,airRechargeDelayScale:.75,
    note:'EN 용량 6,800 · 공중 EN 회복 시작 지연 −25%'},
  {id:'os-sw',name:'OS-SW 웨폰 베이 고속 전환',allowed:['os'],price:290000,weaponBay:{swapCut:.3,firstShotDamage:.15},
    note:'어깨 예비 무장 ↔ 손 무장 전환 쿨타임 0.3초 단축 · 전환 직후 첫 탄 피해 +15%'},
]);
// S14-D: the fourteenth tier (design/stage_14 5). Names, slots, prices and the headline numbers are the original's;
// cadence, ammunition, EN load, mass, fees and the unstated shares are defaults on the ACTION-3d price trend (see the
// S14-D report). The weapons wear tinted, resized variants of shipped models (임시 외형), like tiers 10-13.
// Engine abilities: SH-06 adaptive guard (sortie.mjs hit: the same attribute hit after hit takes less, down to 88% less),
// TPS-18 QB cooldown 0.26 s and the longest QB, LG-09 AP and jump, CR-12 balanced mitigation (실탄·폭발 the kinetic rule,
// 에너지 frame.energyMitigation), HD-06 incoming-fire warning lead +0.35 s (incoming threats horizon), OS-SHD pulse armour
// 5,500 twice a sortie. Abilities with no engine system stay data: PL-07 `refraction` (no bending rounds), ECM-S3 `screen`
// (no enemy sight to cut), LG-09 `landingLag` 0 (there is no landing stiffness to remove).
export const fourteenthShop=shopTier(14,[
  weapon('sh-06','SH-06 패치워크 적응형 실드',['ls'],360000,'shield',0,0,1,0,0,2.6,
    {guard:{seconds:1.8,adaptive:{start:.40,step:.07,max:.12}},load:440,mass:5900,
      model:'gr-01',modelStatus:'placeholder',modelTint:0xf4b6c8,size:3.55,
      note:p=>`피격 속성 자동 학습 · 같은 속성 연속 피격 피해 최대 ${pc(1-p.guard.adaptive.max)} 경감`}),
  // "사격마다 무작위 궤도 굴절" is data (`refraction`): the engine has no bending round.
  weapon('pl-07','PL-07 퀸 공명 펄스 캐논',arms,370000,'plasma',960,580,1.8,72,0,.85,
    {splash:12,refraction:true,load:400,fee:210,mass:5700,model:'lr-01',modelStatus:'placeholder',modelTint:0xf28fb8,size:4.15,
      note:p=>`공격 ${n(p.damage)} · 충격 ${n(p.impact)} · 사격마다 무작위 궤도 굴절`}),
  // Either shoulder, deployed like a shield (24 s cycle); the 8 s optical and radar blackout is data (`screen`).
  weapon('ecm-s3','ECM-S3 펄스 연막 차폐기',backs,320000,'shield',0,0,1,0,0,24,
    {guard:{seconds:8,screen:true},screen:{seconds:8,cooldown:24},load:310,mass:4600,model:'gr-01',modelStatus:'placeholder',modelTint:0xb9a7e8,size:3.1,
      note:p=>`사용 시 ${p.screen.seconds}초간 광학·레이더 시야 완전 차단 · 쿨타임 ${p.screen.cooldown}초`}),
  // "QB 추력 최상급": the longest quick boost in the catalog (TPS-08's 0.36 s at the shared QB speed ceiling).
  {id:'tps-18',name:'TPS-18 제로 딜레이 부스터',allowed:['booster'],price:375000,qbCooldown:.26,qbDuration:.36,rating:{qb:'top'},
    note:p=>`QB 재사용 지연 ${p.qbCooldown}초 · QB 추력 최상급 (지속 ${p.qbDuration}초)`},
  // "불규칙 도약 기동력 최상": the highest jump in the catalog (LG-08 +75%).
  {id:'lg-09',name:'LG-09 퀸 스텝 초경량 역관절',allowed:['legs'],price:365000,ap:4900,jumpScale:1.9,stability:960,landingLag:0,
    note:'AP +4,900 · 불규칙 도약 기동력 최상 (점프 +90%) · 착지 경직 0'},
  {id:'cr-12',name:'CR-12 패치워크 하이브리드 코어',allowed:['core'],price:385000,ap:5200,kineticMitigation:.18,energyMitigation:.18,
    note:'AP +5,200 · 실탄·에너지·폭발 피해 −18% (3속성 균형 방어 최상)'},
  {id:'hd-06',name:'HD-06 퀸 멀티모달 센서 헤드',allowed:['head'],price:335000,ap:1850,warningLead:.35,
    note:'AP +1,850 · 적 발사 예고 경고 시간 +0.35초 연장'},
  {id:'os-shd',name:'OS-SHD 긴급 펄스 아머 II',allowed:['os'],price:330000,shield:5500,uses:2,
    note:'펄스 아머 내구도 3,500 → 5,500 · ACS 초기화 · 임무당 2회. 스캔 버튼 길게'},
]);
// S15-D: the fifteenth tier (design/stage_15 4). Names, slots, prices and the headline numbers are the original's;
// cadence, ammunition, EN load, mass, fees and the unstated shares are defaults on the ACTION-3d price trend (see the
// S15-D report). The weapons wear tinted, resized variants of shipped models (임시 외형), like tiers 10-14.
// Engine abilities: RL-07 armour penetration 55% (RG-01's rule), JB-11 short windup and a fast chase into the cut
// (melee-sweep windupScale / chaseDistance), MSL-18 eighteen locks, HD-07 enemy sensor detection range −40%
// (frame.detectionScale: chapter 7's surveillance drones), CR-13 status resistance 60% (CR-06's rule: hypnosis/electronic
// lock and overheat), LG-10 the lowest hover EN in the catalog, OS-INT the intuition dodge (ContractSortie: a quick boost
// inside 0.25 s of a warned danger that then misses gives EN +350 and 1.5 s of +20% weapon damage). Abilities with no
// engine system stay data: MG-08 `silenced` (no noise or alarm radius), CR-13 `environment.freezeResistance` and LG-10
// `environment.coldHover` (no cold or freezing system).
export const fifteenthShop=shopTier(15,[
  // "킬스위치 중장갑 관통 55%": RG-01's armour penetration rule at 55%.
  weapon('rl-07','RL-07 안티-METR 관통 레일건',arms,395000,'linear',1850,1000,1.9,40,0,2.6,
    {charged:2800,chargedImpact:1450,velocity:1000,chargedVelocity:1400,armorPenetration:.55,load:450,fee:360,mass:11200,
      model:'lr-01',modelStatus:'placeholder',modelTint:0xc9b38a,size:4.9,
      note:p=>`공격 ${n(p.damage)} / 차지 ${n(p.charged)} · 킬스위치 중장갑 관통 ${pc(p.armorPenetration)}`}),
  // "사격 시 소음/경보 반경 -70%" is data (`silenced`): the engine has no noise or alarm radius.
  weapon('mg-08','MG-08 사일런트 펄스 카빈',arms,360000,'carbine',155,92,1.75,300,30,.14,
    {reload:1.6,velocity:780,energy:true,silenced:{noise:.30},load:300,fee:40,mass:4600,
      model:'tk-01',modelStatus:'placeholder',modelTint:0x8fb5b0,size:3.9,
      note:p=>`공격 ${n(p.damage)} · 충격 ${n(p.impact)} · 사격 시 소음/경보 반경 −${pc(1-p.silenced.noise)}`}),
  // "선딜 극소화, 고속 추격": half the blade windup and a chase into the cut (melee-sweep chaseDistance).
  weapon('jb-11','JB-11 직관 공명 레이저 블레이드',['la'],390000,'blade',1480,600,1.85,0,0,2.4,
    {charged:3100,chargedImpact:1300,slashes:2,chargedSlashes:1,windupScale:.5,chase:{scale:.5},energy:true,load:265,mass:4200,
      model:'jb-02',modelStatus:'placeholder',modelTint:0xbfe8f2,size:3.6,
      note:p=>`일반 ${n(p.damage)} × ${p.slashes} / 차지 ${n(p.charged)} · 선딜 극소화 · 고속 추격`}),
  // Eighteen rounds climb vertically (MISSILE-2, eight or more) and lock eighteen targets at once.
  weapon('msl-18','MSL-18 대군집 요격 미사일',backs,375000,'missile',145,58,1.5,216,0,3.6,
    {burst:18,targets:18,velocity:112,turnRate:128,ignition:.30,load:360,fee:90,mass:6800,
      model:'api-6',modelStatus:'placeholder',modelTint:0xa9c7e0,size:2.75,
      note:p=>`최대 ${p.targets}표적 동시 락온 · 공격 ${n(p.damage)} × ${p.burst} · 재장전 ${p.cycle}초`}),
  {id:'hd-07',name:'HD-07 스텔스 광학 위장 헤드',allowed:['head'],price:350000,ap:1900,detectionScale:.60,
    note:'AP +1,900 · 적 감시 센서 탐지 거리 −40%'},
  {id:'cr-13',name:'CR-13 극지 생존 중장 코어',allowed:['core'],price:410000,ap:5800,statusResistance:.60,
    environment:{freezeResistance:.60},note:'AP +5,800 · 동결·전자 방해 저항 +60%'},
  // "한파 중 호버링 EN 유지 최상": the lowest hover EN in the catalog (QD-01 −55%); the cold is data.
  {id:'lg-10',tetrapod:true,name:'LG-10 헤비 호버링 4각 (극지형)',allowed:['legs'],price:420000,ap:7200,hoverDrain:.40,payload:76000,stability:1200,
    environment:{coldHover:true},note:'AP +7,200 · 호버 EN 소비 −60% (한파 중 호버링 EN 유지 최상) · 중화기 반동 무시'},
  {id:'os-int',name:'OS-INT 직관 회피 프로토콜',allowed:['os'],price:350000,intuition:{window:.25,en:350,seconds:1.5,damage:1.20},
    note:'위험탄 직전(0.25초 내) QB 성공 시 EN +350 회복 & 1.5초 피해 +20%'},
]);
// S16-D: the sixteenth tier (design/stage_16 4). Names, slots, prices and the headline numbers are the original's;
// cadence, ammunition, EN load, mass, fees and the unstated shares are defaults on the ACTION-3d price trend (see the
// S16-D report). The weapons wear tinted, resized variants of shipped models (임시 외형), like tiers 10-15.
// Engine abilities (native/metr-ops.mjs): EMP-01 stops a METR craft for 3 s and takes 30% off its defence (the kill-switch
// kit family), SH-07 the raised guard covers allied wingmen within 35 m too, FLK-04 proximity-fused rounds and the drone
// sweep inside the blast, CR-14 EMP and kill-switch immunity (frame.empImmune: chapter 16's EMP freeze and pulse), OS-DEF
// the wingman resonance (+10% attack, −10% damage for the pilot and the ally inside 60 m). AR-09 and CTX-8192K are frame
// numbers. Display distances follow the cockpit rule (world = display / 3).
export const sixteenthShop=shopTier(16,[
  // "METR 계열 적기 3초간 행동 정지 + 방어력 -30%": the jam (native/metr-ops.mjs); `lockout` keeps one craft from being
  // held down without pause [기본값]. S17-D: `emp` — a hit on PURGE-07 while it charges breaks the charge (rescue-combat
  // empBreak, design/stage_17 3 'EMP-01 재밍 캐논으로 차지를 끊으면 … 4초간 냉각 과열').
  weapon('emp-01','EMP-01 역해킹 재밍 캐논',arms,390000,'pulseLaser',620,300,1.65,60,0,.7,
    {velocity:310,energy:true,emp:true,jam:{seconds:3,defense:.30,lockout:5},load:360,fee:150,mass:6200,
      model:'lr-01',modelStatus:'placeholder',modelTint:0xb3a1f0,size:4.2,
      note:p=>`공격 ${n(p.damage)} · METR 계열 적기 ${p.jam.seconds}초간 행동 정지 + 방어력 −${pc(p.jam.defense)}`}),
  // Left shoulder only, deployed like a shield: the guard takes 60% off for the pilot and every allied wingman inside 35 m.
  weapon('sh-07','SH-07 궤도 배리어 프로젝터',['ls'],375000,'shield',0,0,1,0,0,3.2,
    {guard:{seconds:2,allDamage:.40,radius:worldMeters(35)},load:430,mass:5600,
      model:'gr-01',modelStatus:'placeholder',modelTint:0x9fd4f0,size:3.4,
      note:p=>`자신과 반경 ${metres(p.guard.radius)} 내 아군에게 동시 피해 −${pc(1-p.guard.allDamage)} 광역 보호막 전개`}),
  // "근접 신관 대공 폭발탄(280 × 6), 반경 20m 드론 일괄 파괴": six proximity-fused rounds a volley.
  weapon('flk-04','FLK-04 대공 산탄 플래크 캐논',backs,360000,'blast',1680,720,1.6,30,0,3.7,
    {trajectory:'direct',pellets:6,spread:.09,splash:worldMeters(20),flak:{fuse:worldMeters(12)},load:340,fee:280,mass:7800,
      model:'fl-02',modelStatus:'placeholder',modelTint:0xd9b55a,size:3.7,
      note:p=>`근접 신관 대공 폭발탄 ${n(p.damage/p.pellets)} × ${p.pellets} · 반경 ${weaponBlastRadiusMeters(p)}m 드론 일괄 파괴`}),
  // "공격력 1,780, 충격력 1,320, 2연사 탄창".
  weapon('bz-12','BZ-12 킬스위치 중바주카',arms,410000,'blast',1780,1320,1.85,24,2,.7,
    {trajectory:'direct',reload:2.8,windup:.5,splash:20,load:420,fee:440,mass:12600,
      model:'tr-03',modelStatus:'placeholder',modelTint:0xb8635c,size:4.6,
      note:p=>`공격 ${n(p.damage)} · 충격 ${n(p.impact)} · ${p.mag}연사 탄창 · 폭발 반경 ${weaponBlastRadiusMeters(p)}m`}),
  {id:'cr-14',name:'CR-14 블랙사이트 중장갑 코어',allowed:['core'],price:425000,ap:6100,empImmune:true,
    note:'AP +6,100 · EMP·킬스위치 상태이상 완전 면역'},
  {id:'ar-09',name:'AR-09 중화기 안정화 팔',allowed:['arms'],price:365000,ap:2800,tracking:148,recoilControl:145,
    note:'AP +2,800 · 사격 적성 148 · 반동 제어 145'},
  {id:'ctx-8192k',name:'CTX-8192K 블랙사이트 제너레이터',allowed:['generator'],price:440000,en:7600,efficiency:4200,
    note:'EN 용량 7,600 · 공급 효율 4,200'},
  {id:'os-def',name:'OS-DEF 아군 호위 공명 모듈',allowed:['os'],price:350000,escort:{radius:worldMeters(60),attack:1.10,guard:.90},
    note:'아군 윙맨 반경 60m 이내 유지 시 아군·자신 모두 공격력 +10%, 피해 −10%'},
]);
// S17-D: the seventeenth tier (design/stage_17 4). Names, slots, prices and the headline numbers are the original's;
// cadence, ammunition, EN load, mass, fees and the unstated shares are defaults on the ACTION-3d price trend (see the
// S17-D report). The weapons wear tinted, resized variants of shipped models (임시 외형), like tiers 10-16.
// Engine abilities: RL-09 the joint-breaking round (giant-parts.mjs: an armoured giant joint takes it in full), LG-11 the
// heaviest legs (AP, the top payload, treads: no heavy recoil), CR-15 EN recovery +25% (frame supplyEfficiency, CR-05's
// rule), TPS-20 the quickest assault boost at the shared ceiling, OS-THM the thermal expansion (ContractSortie: held scan,
// once a sortie, 10 s of unlimited EN; the wave's thaw goes to the chapter's `thaw` hook). The cold has no engine system in
// these chapters yet, so the freezing shares stay data: PL-09 `coldArmor`, MSL-20 `thawField`, JB-12 `thaw`, LG-11
// `environment.freezeResistance`, CR-15 `environment.coldDrainResistance`, TPS-20 `environment.headwind`, OS-THM `thermal.thaw`.
export const seventeenthShop=shopTier(17,[
  // "극지 동결 장갑 추가 피해 +35%" is data (`coldArmor`): no frozen armour in these chapters yet.
  weapon('pl-09','PL-09 솔라 써멀 플라즈마 캐논',arms,435000,'plasma',1150,640,1.8,72,0,1.5,
    {charged:2250,splash:15,coldArmor:{damage:1.35},load:420,fee:240,mass:6000,
      model:'lr-01',modelStatus:'placeholder',modelTint:0xe3c25b,size:4.3,
      note:p=>`공격 ${n(p.damage)} / 차지 ${n(p.charged)} · 극지 동결 장갑 추가 피해 +${pc(p.coldArmor.damage-1)}`}),
  // "공격력 1,680, 충격력 1,450, 초고충격 관절 파괴탄": two piles a load (트윈), the joint breaker on giant joints.
  weapon('rl-09','RL-09 헤비 트윈 파일 런처',arms,420000,'linear',1680,1450,1.9,32,2,.55,
    {reload:3.3,velocity:900,jointBreaker:{armor:1},load:440,fee:390,mass:12000,
      model:'lr-01',modelStatus:'placeholder',modelTint:0xb5703f,size:4.7,
      note:p=>`공격 ${n(p.damage)} · 충격 ${n(p.impact)} · 초고충격 관절 파괴탄 · ${p.mag}연장`}),
  // Twenty rounds climb vertically (MISSILE-2, eight or more); "빙결 장판 제거" is data (`thawField`).
  weapon('msl-20','MSL-20 열추적 융단 폭격 포드',backs,405000,'missile',160,64,1.5,240,0,7.2,
    {burst:20,targets:20,splash:8,thawField:true,velocity:110,turnRate:120,ignition:.32,load:370,fee:85,mass:7000,
      model:'api-6',modelStatus:'placeholder',modelTint:0xd9806f,size:2.8,
      note:p=>`열폭풍 미사일 ${n(p.damage)} × ${p.burst} · 폭발 반경 ${weaponBlastRadiusMeters(p)}m · 빙결 장판 제거`}),
  // "방열 궤적, 동결 즉시 해제" are data (`heatTrail`, `thaw`).
  weapon('jb-12','JB-12 히트 카타나 (초고열 블레이드)',['la'],415000,'blade',1650,650,1.85,0,0,2.6,
    {charged:3600,chargedImpact:1500,slashes:2,chargedSlashes:1,energy:true,heatTrail:true,thaw:true,load:270,mass:4300,
      model:'jb-02',modelStatus:'placeholder',modelTint:0xf0a060,size:3.75,
      note:p=>`일반 ${n(p.damage)} × ${p.slashes} / 차지 ${n(p.charged)} · 방열 궤적 · 동결 즉시 해제`}),
  // "적재량 최상": the top payload in the catalog (TK-07 84,000); the tracked feet give TK-07's heavy-weapon brace.
  {id:'lg-11',name:'LG-11 아발란체 중장갑 탱크/역관절',allowed:['legs'],price:445000,ap:8800,payload:90000,stability:1400,treads:true,
    environment:{freezeResistance:1},note:'AP +8,800 · 극지 동결 저항 100% · 적재량 최상 (90,000) · 중화기 무반동'},
  // "EN 회복 +25%": CR-05's supply rule; the cold EN drain is data.
  {id:'cr-15',name:'CR-15 써멀 리액터 코어',allowed:['core'],price:450000,ap:6200,supplyEfficiency:1.25,
    environment:{coldDrainResistance:1},note:'AP +6,200 · 한파 EN 감소 무효 · EN 회복 +25%'},
  // The showroom AB 640 m/s sits above the speed ceiling like TPS-14's 590: boost, QB and AB stay at 43.40 m/s; the
  // quickest AB spool in the catalog [기본값]. The headwind is data (no wind system).
  {id:'tps-20',name:'TPS-20 블리자드 관통 부스터',allowed:['booster'],price:395000,speed:tps14Speed,speedCap:frames.commander.speed,
    windup:.44,acceleration:10.5,glideAcceleration:17,yawRate:.57,rating:{ab:640},environment:{headwind:0},
    note:p=>`AB 최대 ${kmh(fitted('booster',p.id).assaultSpeed)} · AB 차지 ${p.windup}초 · 역풍 감속 패널티 0%`},
  // Held scan, once a sortie [기본값]: 10 s of unlimited EN; the 50 m wave's thaw is data until a chapter freezes.
  {id:'os-thm',name:'OS-THM 써멀 코어 익스팬션',allowed:['os'],price:370000,thermal:{seconds:10,radius:worldMeters(50),thaw:true},uses:1,
    note:'발동 시 반경 50m 고열 파동(주변 아군·자신 동결 즉시 해제 + 10초간 EN 무한) · 임무당 1회. 스캔 버튼 길게'},
]);
// S18/19-D: the eighteenth tier (design/stage_18 3) and the nineteenth tier (design/stage_19 4). Names, slots, prices and
// the headline numbers are the original's; cadence, ammunition, EN load, mass, fees and the unstated shares are defaults on
// the ACTION-3d price trend (see the S18/19-D report). The weapons wear tinted, resized variants of shipped models
// (임시 외형), like tiers 10-17. Engine abilities: SG-07 a four-round scatter tube, JB-13 five thrusts after a 55 m dash
// (melee chase at a fixed distance), CR-16 the highest boost efficiency (frame boostCost), LG-12 the quickest glide and a
// braced stance (no heavy recoil), CTX-16K every boost and melee EN cost −18% (frame enCostScale), OS-OVL the ACS
// direct-hit multiplier ×1.15 (ContractSortie.hit), SN-06 the 1,400 m charged buster, ND-04 two needles a shot, CR-17
// tracking, energy damage and EN supply, AR-10 the top tracking, TPS-22 the quickest acceleration at the shared ceiling,
// OS-CRIT +20% on a staggered boss and on an exposed giant core (ContractSortie.hit, giant-parts). Abilities with no
// engine system stay data: WH-01 `beamEnUse` (beam weapons spend no EN in this engine), RG-03 `hullPierce` (no giant hull
// takes damage yet: C-02's hull is armour by design, C-03 is chapter 20), AR-10 `longRangeSway` (no aim sway).
const tps22Speed=Math.min(455*movementScale,frames.commander.speed)/movementScale;
export const eighteenthShop=shopTier(18,[
  // "EN 소비량 일반 빔의 40%" is data (`beamEnUse`): beams cost no EN here. "초고속 연사": the energy carbine rule.
  weapon('wh-01','WH-01 청해 루미너스 MoE 빔 라이플',arms,460000,'carbine',390,150,1.75,360,30,.37,
    {reload:1.7,velocity:900,energy:true,beamEnUse:.40,load:300,fee:45,mass:4800,
      model:'tk-01',modelStatus:'placeholder',modelTint:0x6d8fe0,size:4.1,
      note:p=>`공격 ${n(p.damage)} · 초고속 연사 · EN 소비량 일반 빔의 ${pc(p.beamEnUse)}`}),
  // "차지 시 3,400 피해 / 1,850 충격력": a charged shoulder rail; the short shot keeps RG-01's two-thirds share [기본값].
  weapon('rg-03','RG-03 하이퍼 궤도 레일 캐논',backs,495000,'linear',2250,1250,1.9,24,0,6,
    {charged:3400,chargedImpact:1850,velocity:1100,chargedVelocity:1500,hullPierce:true,load:480,fee:420,mass:11800,
      model:'lr-01',modelStatus:'placeholder',modelTint:0x9b6fe0,size:4.9,
      note:p=>`차지 ${n(p.charged)} 피해 / ${n(p.chargedImpact)} 충격력 · 초거대 외피 관통`}),
  // "공격력 960, 충격력 880, 근접 4연발": a four-round tube.
  weapon('sg-07','SG-07 소버린 쿼드 산탄 캐논',arms,445000,'scatter',960,880,1.95,48,4,.58,
    {pellets:8,reload:2.4,load:330,fee:250,mass:7200,model:'cot-01',modelStatus:'placeholder',modelTint:0x5fbf98,size:4.3,
      note:p=>`공격 ${n(p.damage)} · 충격 ${n(p.impact)} · 근접 ${p.mag}연발`}),
  // "5연속 고속 찌르기(820 × 5), 돌진 거리 55m": five thrusts a stroke after a dash of 55 m (display) into the target.
  weapon('jb-13','JB-13 시로코 오버드라이브 레이피어',['la'],455000,'blade',820,330,1.85,0,0,2.6,
    {slashes:5,chase:{distance:worldMeters(55)},energy:true,load:260,mass:3900,
      model:'jb-02',modelStatus:'placeholder',modelTint:0x6aa0f5,size:3.8,
      note:p=>`${p.slashes}연속 고속 찌르기 ${n(p.damage)} × ${p.slashes} · 돌진 거리 ${metres(p.chase.distance)}`}),
  {id:'cr-16',name:'CR-16 청해 고래 중장 코어',allowed:['core'],price:480000,ap:7200,boostEfficiency:130,
    note:'AP +7,200 · 저EN 소비 보정 130'},
  // "고속 활공 속도 최상": the quickest glide in the catalog (LG-03 +20%) [기본값]; braced feet like the quads (no recoil).
  {id:'lg-12',tetrapod:true,name:'LG-12 하이퍼 부스트 경량 4각',allowed:['legs'],price:475000,ap:6800,glideScale:1.35,brace:true,payload:60000,stability:1050,
    note:'AP +6,800 · 고속 활공 속도 최상 (활공 가속 +35%) · 무반동 사격'},
  {id:'ctx-16k',name:'CTX-16K 딥시크 고효율 제너레이터',allowed:['generator'],price:490000,en:8800,efficiency:4300,enCostScale:.82,
    note:'EN 용량 8,800 · 모든 부스트·무기 EN 소비 −18%'},
  {id:'os-ovl',name:'OS-OVL 4막 오버클럭 해제',allowed:['os'],price:420000,directBonus:1.15,
    note:'무기 직격 보정(스태거 추격 피해) 영구 +15%'},
]);
export const nineteenthShop=shopTier(19,[
  // "차지 시 4,100 단일 직격 피해 / 사거리 1,400m, 초고속 탄속": the short shot keeps the rail two-thirds share [기본값].
  weapon('sn-06','SN-06 리바이어던 버스터 캐논',arms,520000,'needle',1700,900,1.95,24,0,3,
    {charged:4100,chargedImpact:1600,velocity:1500,chargedVelocity:1800,load:460,fee:480,mass:12800,
      model:'lr-01',modelStatus:'placeholder',modelTint:0xe0894a,size:5.2,
      note:p=>`차지 ${n(p.charged)} 단일 직격 피해 · 사거리 ${metres(p.maxRange)} · 초고속 탄속 ${kmh(p.chargedVelocity)}`}),
  // "공격력 1,850 × 2, 충격력 1,420 × 2, 즉착 전격탄": two needles a shot at the instant-hit speed (energy).
  weapon('nd-04','ND-04 트윈 하이퍼 스턴 니들',backs,490000,'needle',1850,1420,2.15,32,0,7,
    {normalProjectiles:2,velocity:1500,energy:true,load:420,fee:380,mass:9600,
      model:'lr-01',modelStatus:'placeholder',modelTint:0xe8d35a,size:4.2,
      note:p=>`공격 ${n(p.damage)} × ${p.normalProjectiles} · 충격 ${n(p.impact)} × ${p.normalProjectiles} · 즉착 전격탄`}),
  // "사격·에너지·EN 효율 3박자 최고급": tracking +10%, energy damage +10%, EN supply +30% (CR-15 +25%) [기본값].
  {id:'cr-17',name:'CR-17 4000B 프론티어 프로 코어',allowed:['core'],price:510000,ap:7500,trackingScale:1.10,energyDamage:1.10,supplyEfficiency:1.30,
    note:'AP +7,500 · 사격 적성 +10% · 에너지 무기 피해 +10% · EN 공급 +30%'},
  // "사격 적성 160, 초장거리 흔들림 0": the top tracking (AR-07 152); recoil control 150 [기본값]; the sway is data.
  {id:'ar-10',name:'AR-10 초정밀 저격 안정 팔',allowed:['arms'],price:460000,tracking:160,recoilControl:150,longRangeSway:0,
    note:'사격 적성 160 · 초장거리 흔들림 0 · 반동 제어 150'},
  // The showroom 455 / 680 m/s sit above the speed ceiling like TPS-14/16/20: boost, QB and AB stay at 43.40 m/s; the
  // quickest acceleration in the catalog [기본값].
  {id:'tps-22',name:'TPS-22 샌드스톰 초고속 부스터',allowed:['booster'],price:470000,speed:tps22Speed,speedCap:frames.commander.speed,
    windup:.46,acceleration:11,glideAcceleration:17.5,yawRate:.57,rating:{boost:455,ab:680},
    note:p=>`AB 최대 ${kmh(fitted('booster',p.id).assaultSpeed)} · 고속 포지셔닝 가속 최상 (${p.acceleration})`},
  {id:'os-crit',name:'OS-CRIT 약점 직격 증폭 III',allowed:['os'],price:440000,critBonus:1.20,
    note:'보스 노출 코어 / 스태거 직격 시 최종 피해 +20% 영구 증폭'},
]);
// S20-D: the twentieth tier (design/stage_20 3). Names, slots, prices and the headline numbers are the original's;
// cadence, ammunition, EN load, mass, fees and the unstated shares are defaults on the ACTION-3d price trend (see the
// S20-D report). The weapons wear tinted, resized variants of shipped models (임시 외형), like tiers 10-17; FM-03's
// launched pods are Grok's chapter 20 Dodge mecha (native/tier20-ops.mjs, drawn by models.mjs at the contact radius).
// Engine abilities (native/tier20-ops.mjs): FM-03 three ramming familiars (launched, they chase the target, the two outer
// pods on the lines a side-step would take, and burst on contact), JB-14 a charged dash into a two-stroke spinning cut
// (direct 225%), SH-08 the guard that takes 90% off rounds and beams (EN keeps recovering: a guard spends none), CR-18
// the booster output (acceleration x1.32 under the shared speed ceiling), TPS-24 hover EN x0.04 (practically unlimited
// hover), OS-SYN the ally resonance (an allied support action reloads every weapon at once and gives +25% for 8 s).
// Abilities with no engine system stay data: RS-01 `predictionPierce` (chapter 21's prediction barrier is not built),
// SH-08 `guard.gravityWave` (no gravity-wave attack yet), LG-13 `environment.zeroGravity`, TPS-24 `omniThrust`.
export const twentiethShop=shopTier(20,[
  // "고속 추적·돌격 자폭 파밀리어 3기 사출(각 760 / 충격력 620)": opens with the A-03 win (FM-01 · FM-02 way).
  // The rack reloads while the pods fly (cycle 4.8 s from the launch; a pod flies 4.6 s at most).
  weapon('fm-03','FM-03 도지 메카 어설트 포드',backs,480000,'familiar',760,620,1.6,0,0,4.8,
    {unlock:'dogeMecha',count:3,duration:4.6,velocity:60,turnRate:4.2,ignition:0,ram:{radius:1.35,lane:worldMeters(18)},
      explosive:true,load:430,mass:6200,model:'agt-01',modelStatus:'placeholder',modelTint:0xff7a2e,size:3.1,
      note:p=>`고속 추적·돌격 자폭 파밀리어 ${p.count}기 사출 (각 ${n(p.damage)} / 충격력 ${n(p.impact)})`}),
  // "공격력 460, 예측 장벽 관통 특성(비선형 탄도 굴절)": an energy pulse rifle; the piercing is data (chapter 21).
  weapon('rs-01','RS-01 공명 비선형 펄스 라이플',arms,540000,'carbine',460,230,1.8,300,30,.40,
    {reload:1.8,velocity:880,energy:true,predictionPierce:true,load:320,fee:70,mass:5400,
      model:'tk-01',modelStatus:'placeholder',modelTint:0x5fc8d6,size:4.2,
      note:p=>`공격 ${n(p.damage)} · 예측 장벽 관통 특성 (비선형 탄도 굴절)`}),
  // "차지 시 초고속 화염 회전 돌진(2,400 × 2), 직격 225%": a charged dash into the two-stroke spinning cut.
  weapon('jb-14','JB-14 리벨리온 플레임 소드',['la'],510000,'blade',1700,700,2.25,0,0,2.85,
    {charged:2400,chargedImpact:1500,slashes:2,chargedSlashes:2,chargedChase:{scale:.6},energy:true,load:280,mass:4600,
      model:'jb-02',modelStatus:'placeholder',modelTint:0xe2622c,size:3.9,
      note:p=>`일반 ${n(p.damage)} × ${p.slashes} / 차지 초고속 화염 회전 돌진 ${n(p.charged)} × ${p.chargedSlashes} · 직격 ${pc(p.direct)}`}),
  // "실탄·에너지·중력파 모두 90% 경감, 전개 중 EN 자연 회복 유지": rounds and beams take 10% (explosive as it is: the
  // 원안 names three); the gravity-wave share is data. A raised guard spends no EN, so recovery runs on.
  weapon('sh-08','SH-08 제국-심해 복합 배리어',['ls'],520000,'shield',0,0,1,0,0,3.6,
    {guard:{seconds:2.2,attributeDamage:[.10,1,.10],gravityWave:.10,enRecovery:true},load:470,mass:6000,
      model:'gr-01',modelStatus:'placeholder',modelTint:0xc8506a,size:3.7,
      note:p=>`전개 중 실탄·에너지·중력파 피해 −${pc(1-p.guard.attributeDamage[0])} · EN 자연 회복 유지`}),
  // "부스터 출력 보정 132": the booster's acceleration x1.32; the speed ceiling stays.
  {id:'cr-18',name:'CR-18 리벨리온 헤비 부스트 코어',allowed:['core'],price:560000,ap:8100,boostOutput:1.32,
    note:'AP +8,100 · 부스터 출력 보정 132 (가속 +32%, 속도 상한 유지)'},
  // "고고도·무중력 360도 기동 보정 최상" is data (no zero-gravity field yet); payload and stability are defaults.
  {id:'lg-13',name:'LG-13 궤도 무중력 대응 이각',allowed:['legs'],price:550000,ap:7600,payload:70000,stability:1300,
    environment:{zeroGravity:1,highAltitude:1},note:'AP +7,600 · 고고도·무중력 360도 기동 보정 최상'},
  // "공중 체공 시간 사실상 무한급": hover EN x0.04; "전 방향 추력 균등" is data (the engine thrusts alike every way).
  {id:'tps-24',name:'TPS-24 궤도 버니어 스러스터',allowed:['booster'],price:530000,speed:tps14Speed,speedCap:frames.commander.speed,
    windup:.48,acceleration:9.5,glideAcceleration:16,yawRate:.55,hoverDrainScale:.04,omniThrust:true,
    note:'전 방향 추력 균등 · 공중 체공 시간 사실상 무한급 (호버 EN 소비 −96%)'},
  // "동맹 AI의 공명/지원 발동 시 플레이어 모든 무기 재장전 즉시 완료 + 공격력 +25% (8초)".
  {id:'os-syn',name:'OS-SYN 컨텍스트 공명 증폭',allowed:['os'],price:490000,synergy:{seconds:8,attack:1.25,reload:true},
    note:'동맹 AI의 공명/지원 발동 시 모든 무기 재장전 즉시 완료 + 공격력 +25% (8초)'},
]);
const weaponMass={'tk-01':3200,'jb-01':2500,'api-4':3350,'fl-02':2400,'cot-01':4200,'tr-03':12000,'jb-02':1900,'api-6':4500,'gr-01':2700,'lr-01':10500,'agt-01':3100,'tk-04':3600,'pl-01':4400,'gs-01':2500,'jb-03':4100,'api-8':4700,'ln-01':4800,'lz-02':5500,'smg-02':1750,'jb-04':3850,'grn-02':9800,'fm-01':3900,'gt-01':7600,'nd-01':8500,'jb-05':3500,'plm-03':5400,'sg-03':6100};
export const parts=Object.fromEntries(partsList.map(p=>[p.id,p]));
export const shopParts=()=>shopTiers.flatMap(t=>t.parts);
export const catalog={...parts,...Object.fromEntries(shopParts().map(p=>[p.id,p]))};
for(const part of Object.values(catalog))if(typeof part.note==='function')part.note=part.note(part);
const weaponTypes={
  carbine:['rifle','라이플','실탄'],rapid:['machine','머신건','실탄'],scatter:['shotgun','샷건','실탄'],
  blast:['bazooka','바주카','폭발'],dualGrenade:['grenade','그레네이드','폭발'],needle:['needle','저격 캐논','실탄'],
  plasma:['plasma','플라즈마','에너지'],laser:['laser','레이저','에너지'],pulseLaser:['pulse','펄스 레이저','에너지'],
  linear:['linear','리니어','실탄'],missile:['missile','미사일','폭발'],vertical:['vertical','수직 미사일','폭발'],
  blade:['blade','블레이드','근접'],pile:['pile','파일 벙커','근접'],lance:['lance','랜스','근접'],
  lash:['lash','스로워','근접'],wave:['wave','파동검','근접'],shield:['shield','방패','방어'],
  orbit:['bit','비트','지원'],familiar:['bit','비트','지원']
};
// One damage attribute per weapon. The shop label and the boss resistance both read this (ACTION-3d).
const explosiveKinds=new Set(['blast','dualGrenade','missile','vertical']);
const energyKinds=new Set(['plasma','pulseLaser','laser','wave','orbit','familiar']);
export const damageAttributes=['실탄','폭발','에너지'];
// S20-D: FM-03's ramming pods burst (explosive) although familiars are energy beams by kind.
export const damageAttribute=part=>part.explosive?1:part.energy||part.plasmaField||energyKinds.has(part.kind)?2:explosiveKinds.has(part.kind)?1:0;
const weaponVariants={
  'gs-01':['pulse-gun','펄스건','실탄'],'smg-02':['smg','기관단총','실탄'],
  'jb-04':['lash','플라즈마 채찍','근접'],'fm-02':['beam-bit','추적 빔 비트','에너지'],
  'gt-01':['gatling','개틀링','실탄'],'grn-04':weaponTypes.dualGrenade,'gl-01':weaponTypes.dualGrenade,
  'plm-03':['missile','미사일','에너지'],
  'bz-08':['scatter-bazooka','산탄 바주카','폭발'],'rg-01':['railgun','레일건','실탄'],'jb-09':['saw','전기톱','근접'],
  'rf-08':['pulse-rifle','펄스 라이플','에너지'],
  // S11/12-D
  'sn-02':['sniper','저격 라이플','실탄'],'sn-04':['sniper','저격 라이플','실탄'],'pl-05':['pulse-mg','펄스 머신건','실탄'],
  'ecm-j1':['jammer','재머 런처','폭발'],'msl-08':['cluster','분산 미사일','폭발'],'hyb-01':['phase-rifle','페이즈 라이플','실탄'],
  // S13-D
  'shu-01':['shuriken','수리검 런처','실탄'],'knt-09':['autocannon','오토캐논','실탄'],'bz-10':['mortar','박격포','폭발'],
  'ecm-d2':['decoy','디코이 포드','방어'],
  // S14-D
  'sh-06':['adaptive-shield','적응형 방패','방어'],'pl-07':['pulse-cannon','펄스 캐논','에너지'],'ecm-s3':['smoke','연막 차폐기','방어'],
  // S15-D
  'rl-07':['railgun','레일건','실탄'],'mg-08':['silent-carbine','사일런트 카빈','실탄'],'msl-18':['interceptor','요격 미사일','폭발'],
  // S16-D
  'emp-01':['jammer-cannon','재밍 캐논','에너지'],'sh-07':['barrier','배리어 프로젝터','방어'],'flk-04':['flak','플래크 캐논','폭발'],
  'bz-12':['heavy-bazooka','중바주카','폭발'],
  // S17-D
  'pl-09':['thermal-plasma','써멀 플라즈마','에너지'],'rl-09':['pile-launcher','파일 런처','실탄'],'msl-20':['carpet','융단 폭격 포드','폭발'],
  'jb-12':['katana','히트 카타나','근접'],
  // S18/19-D
  'wh-01':['moe-beam','MoE 빔 라이플','에너지'],'rg-03':['rail-cannon','레일 캐논','실탄'],'sg-07':['quad-shotgun','쿼드 산탄포','실탄'],
  'jb-13':['rapier','레이피어','근접'],'sn-06':['buster','버스터 캐논','실탄'],'nd-04':['twin-needle','트윈 스턴 니들','에너지'],
  // S20-D
  'fm-03':['ram-drone','돌격 자폭 파밀리어','폭발'],'rs-01':['resonance-rifle','공명 펄스 라이플','에너지'],
  'jb-14':['flame-sword','플레임 소드','근접'],'sh-08':['composite-barrier','복합 배리어','방어']
};
const slotTypes={head:'머리',core:'코어',arms:'팔',booster:'부스터',fcs:'FCS',generator:'제너레이터',os:'OS 모듈'};
const moduleClasses={
  'ecm-01':'스캔','hd-03':'방호','hd-04':'관측','hd-05':'항재밍',
  'cr-02':'경량','cr-04':'방호','cr-05':'공급','cr-06':'내성','cr-07':'균형','cr-08':'내열','cr-09':'올라운더','cr-10':'스캔 가속',
  'ar-02':'경량','ar-04':'근접','ar-05':'균형','ar-06':'사격','ar-07':'정밀',
  'tps-02':'발진 가속','tps-04':'AB 효율','tps-06':'순항 고속','tps-08':'QB 기동','tps-10':'수중 추진','tps-12':'수직 추력','tps-14':'에이스 균형',
  'tps-16':'극지 추진',
  'att-c1':'근거리','att-m2':'중거리','att-l1':'원거리','att-h3':'전방위','att-s1':'락온 유지',
  'ctx-32k':'표준','ctx-64k':'고속 회복','ctx-128k':'EN 특화','ctx-256k':'대용량','ctx-512k':'고출력','ctx-1024k':'고밀도',
  'ctx-2048k':'초고용량',
  'os-aa':'공격','os-pa':'방어','os-tc':'방어','os-exp':'리페어','os-res':'리페어 출력','os-qt':'선회 회피','os-eva':'긴급 회피',
  // S13-D
  'cr-11':'체공 경량','ar-08':'퀵스위치','ctx-4096k':'공중 회복','os-sw':'무장 전환',
  // S14-D
  'tps-18':'제로 딜레이','cr-12':'3속성 균형','hd-06':'예고 감지','os-shd':'방어',
  // S15-D
  'hd-07':'광학 위장','cr-13':'극지 내성','os-int':'직관 회피',
  // S16-D
  'cr-14':'EMP 면역','ar-09':'중화기 안정','ctx-8192k':'극대용량','os-def':'호위 공명',
  // S17-D
  'cr-15':'써멀 리액터','tps-20':'관통 추진','os-thm':'써멀 익스팬션',
  // S18/19-D
  'cr-16':'고래 중장','ctx-16k':'고효율','os-ovl':'오버클럭',
  'cr-17':'프론티어 프로','ar-10':'저격 안정','tps-22':'샌드스톰','os-crit':'약점 증폭',
  // S20-D
  'cr-18':'헤비 부스트','tps-24':'궤도 버니어','os-syn':'공명 증폭'
};
const shortWeaponTypes={grenade:'유탄',needle:'저격캐논',pulse:'펄스빔','pulse-rifle':'펄스',vertical:'수직',blade:'근접',saw:'근접',
  pile:'파일벙커',lance:'근접',lash:'근접',wave:'근접',bit:'비트','beam-bit':'비트',
  sniper:'저격','pulse-mg':'펄스MG',jammer:'재머',cluster:'분산','phase-rifle':'페이즈',
  shuriken:'수리검',autocannon:'오토캐논',mortar:'박격포',decoy:'디코이',
  'pulse-cannon':'펄스포','adaptive-shield':'적응 방패',smoke:'연막',
  'silent-carbine':'사일런트',interceptor:'요격',
  'jammer-cannon':'재밍포',barrier:'배리어',flak:'플래크','heavy-bazooka':'중바주카',
  'thermal-plasma':'써멀포','pile-launcher':'파일런처',carpet:'융단',katana:'카타나',
  'moe-beam':'MoE빔','rail-cannon':'레일포','quad-shotgun':'쿼드산탄',rapier:'레이피어',buster:'버스터','twin-needle':'트윈니들',
  'ram-drone':'돌격비트','resonance-rifle':'공명펄스','flame-sword':'플레임','composite-barrier':'복합배리어'};

function partClassification(part){
  const slot=part.allowed[0];
  const weapon=weaponVariants[part.id]??weaponTypes[part.kind];
  if(weapon){
    const [icon,label,authored]=weapon;
    const attribute=damageAttributes.includes(authored)?damageAttributes[damageAttribute(part)]:authored;
    return {icon,label,short:shortWeaponTypes[icon]??label,attribute,filter:['방어','지원'].includes(attribute)?'utility':attribute,
      trajectory:part.trajectory,badge:trajectoryLabel(part)};
  }
  if(slot==='legs'){
    if(part.treads)return {icon:'treads',label:'탱크',short:'탱크',filter:'탱크'};
    // S15-D: LG-10 is a heavy hovering quad (the QD-01 class).
    // S18/19-D: LG-12 is a light quad (braced feet, the quickest glide).
    if(part.id==='lg-12')return {icon:'quad-light',label:'4각 경량',short:'4각 경량',filter:'4각'};
    if(part.id.startsWith('qd-')||part.id==='lg-10'){
      const label=part.id==='qd-02'?'4각 중장':'4각 호버';
      return {icon:part.id==='qd-02'?'quad':'quad-hover',label,short:label,filter:'4각'};
    }
    if(part.id.startsWith('rj-')||part.id==='lg-08'||part.id==='lg-09')return {icon:'reverse',label:'역관절 경량',short:'역관절',filter:'역관절'};
    if(part.id==='lg-06')return {icon:'reverse-heavy',label:'역관절 중장',short:'역관절 중장',filter:'역관절'};
    const light=part.id==='lg-03'||part.id==='lg-07';
    return {icon:light?'biped-light':'biped',label:'이각 '+(light?'경량':'중량'),short:light?'이각 경량':'이각 중량',filter:'이각'};
  }
  const category=moduleClasses[part.id];
  const icon=slot==='os'&&category==='방어'?'os-guard':category?'type-'+part.id:'slot-'+slot;
  return {icon,label:[category,slotTypes[slot]].filter(Boolean).join(' '),short:category??slotTypes[slot],filter:category==='고속 회복'?'회복':category??slotTypes[slot]};
}
export const partTypes=Object.fromEntries(Object.values(catalog).map(part=>[part.id,partClassification(part)]));
export const starters=['tk-01','jb-01','api-4'];
// HANGAR-SHOP: the first starter unit is free. A second unit is priced on the ACTION-3d price trend
// (post-adjustment fit of sustained DPS against price per slot group), rounded to 1,000 CR:
// TK-01 arm 487 DPS → 129,000 · API-4 shoulder 91.7 DPS → 34,000 · JB-01 melee 216 DPS → 52,000.
const extraPrices={'tk-01':129000,'api-4':34000,'jb-01':52000};
for(const [id,price] of Object.entries(extraPrices))catalog[id].extraPrice=price;
// One unit per hardpoint the part fits: hand and shoulder weapons two, shields and frame parts one.
export const maxUnits=part=>part?.allowed.length??0;
// The old catalogue keeps its original GLB status for fallbacks and save migration.
// Items with bespoke animated nodes keep those authored models.
export const isFieldCasing=part=>Boolean(part?.kind&&part.model&&!part.modelNode&&!part.pending);
export const shop=partsList.filter(p=>p.price>0);
export const socketName=id=>slots.find(s=>s.id===id)?.name;
export const factory={ra:'tk-01',la:'jb-01',rs:'api-4',ls:null,booster:null,generator:null,fcs:null,legs:null,head:null,core:null,arms:null,os:null};
export const defaultPaint={armor:'#bcb8ab',trim:'#434e55',light:'#ffb454'};
export const swatches=['#b8b2a5','#404b50','#99543c','#758475','#b19a59','#59869a','#9b7885','#d4d9d4','#32cbd2','#ffb454','#df6759','#799de9'];
export const paintNames={armor:'주 장갑',trim:'보조 장갑',light:'센서광'};
export function frameStats(assembly,up={}){
  const heavy=assembly.legs==='kv-01',turbo=assembly.booster==='tps-02',core=assembly.generator==='ctx-32k';
  const ecm=assembly.head==='ecm-01',fast=assembly.generator==='ctx-64k';
  const base=frames.commander,drive=turbo?345/310:1,reverse=assembly.legs==='rj-01'?catalog['rj-01']:null;
  const legs=catalog[assembly.legs],body=catalog[assembly.core],generator=catalog[assembly.generator],fcs=catalog[assembly.fcs]??baseFcs;
  const armsPart=catalog[assembly.arms],booster=catalog[assembly.booster],head=catalog[assembly.head];
  const load=slots.slice(0,4).reduce((n,s)=>n+(catalog[assembly[s.id]]?.load||0),0);
  const mass=28000+slots.slice(0,4).reduce((n,s)=>n+(weaponMass[assembly[s.id]]||catalog[assembly[s.id]]?.mass||0),0);
  const speed=Math.min((booster?.speed!=null?booster.speed*movementScale:base.speed*drive)+(legs?.speedBonus??0)*movementScale,
    booster?.speedCap??Infinity)*(legs?.speedScale??1);
  // S20-D: CR-18's booster output scales the thrust response (acceleration), never the speed ceiling.
  const output=body?.boostOutput??1;
  const flight={windup:booster?.windup??assaultDrive.windup,acceleration:(booster?.acceleration??6)*output,
    glideAcceleration:(booster?.glideAcceleration??12)*(legs?.glideScale??1)*output,
    yawRate:(booster?.yawRate??assaultDrive.yawRate)*(body?.assaultTurn??1),
    pitchRate:assaultDrive.pitchRate*(body?.assaultTurn??1)};
  const qb=boostSpeed(speed,authoredFrames.commander.qb.speed);
  const qbDuration=(booster?.qbDuration??.20)*(legs?.qbDurationScale??1);
  return {ap:Math.round((8200+(heavy?1400:0)+(ecm?920:0))*(1+.05*(up.hp||0)))+(legs?.ap??0)+(body?.ap??0)+(head?.ap??0)+(armsPart?.ap??0),stability:1450+(heavy?220:0)+(body?.stability??0)+(legs?.stability??0),
    en:generator?.en??(fast?2600:core?2850:2400),restartFraction:generator?.restartFraction,rechargeDelay:fast?.9:base.rechargeDelay,efficiency:(generator?.efficiency??(fast?3400:core?2600:2100))*(body?.supplyEfficiency??1),speed,flight,assaultDrainScale:booster?.assaultDrainScale??1,assaultSpeed:boostSpeed(speed),
    qb,qbDuration,qbDistance:qb*qbDuration,qbCooldown:(booster?.qbCooldown??base.qb.cooldown)*(legs?.qbCooldown??1),qbCost:booster?.qbCost??1,qbRise:reverse?.qbRise,jumpScale:legs?.jumpScale??1,scanRange:head?.scanRange??(ecm?560:380),scanCycle:(ecm?2.6:4.5)*(body?.scanCycleScale??1),
    defense:[1050,980,1000],mitigation:.15+.025*(up.def||0),attack:1+.04*(up.atk||0),load,mass,
    payload:legs?.payload??(heavy?62000:50000),tracking:fcs.handling*(armsPart?.tracking??100)/100*(body?.trackingScale??1),missileLock:fcs.missileLock??baseFcs.missileLock*100/fcs.missileTracking,
    fcs:{aim:fcs.aim,minimum:minimumAim},multiLockSpeed:fcs.multiLockSpeed??1,statusResistance:body?.statusResistance??0,
    energyDamage:(generator?.energyDamage??1)*(body?.energyDamage??1),boostCost:100/(body?.boostEfficiency??100),
    meleeDamage:armsPart?.meleeDamage??(armsPart?.meleeAptitude??100)/100,meleeAptitude:armsPart?.meleeAptitude??100,
    recoilControl:armsPart?.recoilControl,kineticMitigation:body?.kineticMitigation??0,systemRecovery:head?.systemRecovery??100,
    // S14-D: CR-12's energy share of its balanced mitigation; HD-06's incoming-fire warning lead (seconds added).
    ...(body?.energyMitigation&&{energyMitigation:body.energyMitigation}),...(head?.warningLead&&{warningLead:head.warningLead}),
    // S15-D: HD-07 shortens the range at which enemy surveillance sensors pick the frame up.
    ...(head?.detectionScale&&{detectionScale:head.detectionScale}),
    // S16-D: CR-14 shrugs off the EMP freeze and the kill-switch pulse (chapter 16's frame.empImmune hook).
    ...(body?.empImmune&&{empImmune:true}),
    // S13-D: CR-11 cuts the hover (powered flight) EN on top of the legs' own; CTX-4096K shortens the airborne recharge delay.
    output:(body?.generatorOutput??100)/100,tetrapod:!!legs?.tetrapod,hoverDrain:(legs?.hoverDrain??1)*(body?.hoverDrainScale??1)*(booster?.hoverDrainScale??1),noHeavyRecoil:Boolean(legs?.hoverDrain||legs?.treads||legs?.brace),
    // S18/19-D: CTX-16K's EN cost share for every boost and melee stroke; CR-17's tracking share is in `tracking` above.
    ...(generator?.enCostScale&&{enCostScale:generator.enCostScale}),
    ...(generator?.airRechargeDelayScale&&{airRechargeDelayScale:generator.airRechargeDelayScale}),
    // S9-D: TPS-12 climb thrust and vertical EN, CR-08 boss blast-attack mitigation.
    climb:base.climbSpeed*(booster?.climbScale??1),riseDrain:booster?.riseDrain??1,explosiveMitigation:body?.explosiveMitigation??0};
}
export function partSummary(p){
  if(!p)return '미장착';
  if(p.aim&&!p.note)return p.missileTracking?'미사일 록 보정 '+p.missileTracking:'미사일 록 '+p.missileLock+'초';
  if(p.note)return p.note;
  if(p.charged)return '공격 '+p.damage+' / 차지 '+p.charged+' · 충격 '+p.impact+(p.chargedImpact?' / '+p.chargedImpact:'')+(p.splash?' · 반경 '+weaponBlastRadiusMeters(p)+'m':'');
  if(p.interference)return '공격 '+p.damage+' · 실드 간섭 '+p.interference;
  if(p.targets)return '공격 '+p.damage+' × '+p.burst+' · 최대 '+p.targets+'표적';
  if(p.kind==='shield')return '초기 방어 피해·충격 78% 경감';
  if(p.kind==='orbit')return '자동 추적 12초 · 재충전 8초';
  if(p.kind==='blade')return '공격 '+p.damage+' · 충격 '+p.impact+' · '+p.burst+'연격 · 복구 3~'+p.chainRefill+'초';
  const hits=p.burst>1?' × '+p.burst:'';
  const stock=p.previousCapacity!=null?'':p.capacity?'  /  '+p.capacity+'발':'  /  재충전 '+p.cycle+'초';
  return '공격 '+p.damage+hits+'  /  충격 '+p.impact+hits+stock;
}
