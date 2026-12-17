import {catalog,slots,isFieldCasing,frameStats,baseFcs,fcsSpecs,ammoSpecs,partTypes,basePartIds,missileLockSeconds,salvoChargeSeconds,trajectoryLabel,weaponSpecRows} from './parts.mjs';
import {displayMeters,displaySpeedKmh} from '../engine/space.mjs';
import {canOwnMore,displacedSlot,equip,partForSale,purchase,repairCapacity,partRefund,sellPart,unitPrice,unitsFitted,unitsOwned,unitsSpare} from './profile.mjs';
import {outfit} from './sortie.mjs';

const order=['ra','la','rs','ls','head','core','arms','legs','booster','fcs','generator','os'];
const families=['무장','프레임','내장','확장'];
const inventory=Object.values(catalog);
const groups=order.map(id=>({...slots.find(s=>s.id===id),family:families[id==='os'?3:Math.floor(order.indexOf(id)/4)],
  parts:inventory.filter(part=>part.allowed.includes(id)).sort((a,b)=>a.price-b.price||a.id.localeCompare(b.id))}));
const internal=group=>!group.type;
const replaceWithBase=group=>Boolean(basePartIds[group.id]);
const baseName=group=>replaceWithBase(group)?'기본 '+group.name:'미장착';
const numbers=[new Intl.NumberFormat('ko-KR',{maximumFractionDigits:0}),
  new Intl.NumberFormat('ko-KR',{maximumFractionDigits:1}),
  new Intl.NumberFormat('ko-KR',{maximumFractionDigits:2})];
export const partArtId=(id,slot)=>id==='-'||id==null?basePartIds[slot]:id;
export const xrSpecPages=['summary','part','frame'];
// HANGAR-SHOP: the detail board lost its action row, so the spec table takes one more line.
export const xrStatRows=15;
export const xrStatPageSize=count=>count>xrStatRows&&count%xrStatRows===1?
  Math.ceil(count/Math.ceil(count/xrStatRows)):xrStatRows;
export const creditsInThousands=price=>Number(price.replace(/[^0-9]/g,''))/1000+'k';
export function cardStatus(row){
  if(/. 장착 중|^보유 중/u.test(row.status??''))return row.status; // equipped in another slot, or owned in the shop
  return ['CR 부족','잠김','장착 중','보유'].includes(row.status)?row.status:row.equipped?'장착 중':row.fresh?'NEW':'';
}
export const displayChange=row=>row.unit==='text'&&row.delta==='변경'?'변경':row.tone==='neutral'&&row.delta&&row.delta!=='—'?'추가':row.delta;
export const format=n=>numbers[Math.abs(n)>=100?0:Math.abs(n)>=10?1:2].format(n);
const low=true;
const entry=(key,label,value,unit='',lower=false)=>({key,label,value,unit,lower});
const none='-';
const pageOf=(rows,index,size)=>rows.slice(Math.floor(index/size)*size,(Math.floor(index/size)+1)*size);

const unlockGates={
  highwayAssaultEfficiency:'하이웨이 폭주 편대 승리 후 개방',opticalResistance:'D-15 승리 후 개방',familiarPod:'C-13 승리 후 개방',
  greenAegis:'B-10 승리 후 개방',terminalArmor:'누적 500 B 달성 후 개방',stage07Shop:'7장 완료 후 개방',
  stage08Shop:'8장 완료 후 개방',baoBits:'아레나 A-05 승리 후 개방',dogeMecha:'아레나 A-03 승리 후 개방'
};
// HANGAR-SHOP: a weapon can be bought again until every hardpoint it fits has its own unit.
function sale(part,p){
  const owned=unitsOwned(p,part.id),price=unitPrice(p,part.id);
  if(owned&&(!canOwnMore(p,part.id)||!price))return {status:'보유',owned:true,more:false,reason:'',price:0};
  const tier=part.tier??1;
  const chapter=tier===7||tier===8||(tier<=2?!!p.contracts[tier]?.clears:p.clearedStages.includes(tier));
  const gate=owned?'':!chapter?tier+'장 완료 후 개방':!partForSale(p,part)?unlockGates[part.unlock]??'C-13 승리 후 개방':'';
  const short=price-p.credits;
  const status=gate||part.pending?'잠김':short>0?'CR 부족':'구매 가능';
  return {status,gate,owned:owned>0,more:owned>0,price,short:Math.max(0,short),
    reason:gate||(part.pending?'판매 준비 중':short>0?format(short)+' CR 부족':'')};
}
// '보유 2 · 장착 1' (nothing when none is owned).
export const stockLabel=(p,id)=>{
  const owned=id&&id!=='-'?unitsOwned(p,id):0,fitted=owned?unitsFitted(p,id):0;
  return owned?'보유 '+owned+(fitted?' · 장착 '+fitted:''):'';
};

export function shopOffers(p){
  if(!p.contracts[1]?.clears)return [];
  return inventory.filter(part=>part.price>0&&!part.pending&&!p.inventory.includes(part.id)&&partForSale(p,part));
}

// The complete catalogue (including unlock reasons) remains available to the campaign.
const inStock=(p,part)=>!!p.contracts[1]?.clears&&!part.pending&&partForSale(p,part)&&(part.price>0||p.inventory.includes(part.id));
export function displayParts(p,mode,slot){
  const rows=partList(p,mode,slot);
  if(mode!=='shop')return rows;
  return rows.filter(row=>!row.gate&&row.status!=='잠김'&&inStock(p,catalog[row.id]));
}
export function partSlots(p,mode){
  return groups.map(group=>({action:'slot/'+group.id,id:group.id,label:group.name,
    equippedId:p.assembly[group.id],
    value:catalog[p.assembly[group.id]]?.name??baseName(group),
    count:group.parts.filter(part=>mode==='shop'?inStock(p,part):p.inventory.includes(part.id)).length,
    disabled:!group.parts.some(part=>mode==='shop'||p.inventory.includes(part.id))&&p.assembly[group.id]==null}));
}
export const equipmentSlots=(p,state)=>partSlots(p,state.screen)
  .filter(slot=>!state.internalGroup||['generator','fcs','os'].includes(slot.id))
  .map(slot=>state.direct?{...slot,disabled:false}:slot);

export function partList(p,mode,slot){
  const group=groups.find(group=>group.id===slot);
  if(!group)return [];
  const ownedOnly=mode==='assembly'||mode==='sell';
  const rows=group.parts.filter(part=>p.inventory.includes(part.id)||!ownedOnly&&part.price>0&&
    (mode!=='direct'||p.contracts[1]?.clears&&!part.pending&&partForSale(p,part))).map(part=>{
    const equipped=p.assembly[slot]===part.id;
    const info=ownedOnly?{status:equipped?'장착 중':'보유'}:sale(part,p);
    // Every fitted hardpoint uses one unit: name the hardpoint that would give up its unit.
    const elsewhere=!equipped&&slotNameOf(displacedSlot(p,slot,part.id));
    if(ownedOnly||info.owned&&!info.more)info.status=equipped?'장착 중':elsewhere?elsewhere+' 장착 중':'보유';
    if(equipped)info.status='장착 중';
    const refund=mode==='sell'?partRefund(p,part.id):null;
    const price=refund?(refund.price?format(refund.price)+' CR':''):ownedOnly||!info.price?'':format(info.price)+' CR';
    return {...info,id:part.id,action:'part/'+part.id,label:part.name,
      value:info.gate?'잠김 · '+info.gate:info.status,stock:stockLabel(p,part.id),price,
      refund,equipped,placeholder:part.modelStatus==='placeholder',tier:part.tier??1};
  });
  return mode==='assembly'||mode==='direct'?[{id:none,action:'part/-',label:baseName(group),
    value:p.assembly[slot]==null?'장착 중':'',equipped:p.assembly[slot]==null},...rows]:rows;
}

const slotNameOf=key=>key?groups.find(group=>group.id===key)?.name:'';
// Right-shoulder lists say up front that the four shields only fit the left shoulder.
export const listHeadNote=slot=>slot==='rs'?'방패는 왼어깨 전용':'';
export const moveNote=name=>name?name+'에서 이동 · 그쪽은 비게 됩니다':'';
export const installNote=(slot,moved)=>moved?slotNameOf(slot)+'에 장착 · '+slotNameOf(moved)+' 비어 있음':'장착 완료';
// buy: the change adds a newly bought unit, so no other hardpoint gives one up.
export function fitting(p,slot,id,buy=false){
  const assembly={...p.assembly};
  const moved=buy?null:displacedSlot(p,slot,id);
  if(moved)assembly[moved]=null;
  assembly[slot]=id;
  const before=frameStats(p.assembly,p.up),after=frameStats(assembly,p.up);
  return {assembly,moved,before,after,excess:Math.max(0,after.mass-after.payload)};
}

function weaponSpecs(part,p,slot){
  if(!part)return [];
  const fitted=outfit({...p,assembly:{...p.assembly,[slot]:part.id}}),w=fitted.weapons[order.indexOf(slot)],stats=fitted.stats;
  const mass=frameStats({[slot]:part.id}).mass-frameStats({}).mass;
  const a=ammoSpecs(part);
  const weapon=(key,label,unit='',lower=false)=>entry(key,label,part[key],unit,lower);
  const common=[entry('mass','중량',mass,'',low),weapon('load','EN 부하','',low)];
  if(part.guard?.energyDamage!=null)return [entry('energy-guard','에너지 피해 경감',(1-part.guard.energyDamage)*100,'%'),
    entry('guard','방어 지속 시간',part.guard.seconds,'초'),weapon('cycle','재사용 간격','초',low),...common];
  if(part.guard?.allDamage!=null)return [
    // S10-D: SH-05 lists its just guard (first `initial` seconds) ahead of the rest of the guard.
    ...(part.guard.justDamage!=null?[entry('just-guard','저스트 가드 피해 경감',(1-part.guard.justDamage)*100,'%'),
      entry('just-window','저스트 가드 시간',part.guard.initial,'초'),entry('just-energy','저스트 가드 EN 회복',part.guard.justEnergy,'')]:[]),
    entry('reduction','전방위 피해 경감',(1-part.guard.allDamage)*100,'%'),
    // S16-D: SH-07 has no initial impact cut; its guard covers allied wingmen inside the radius.
    ...(part.guard.initialImpact!=null?[entry('impact-guard','초기 충격 경감',(1-part.guard.initialImpact)*100,'%')]:[]),
    ...(part.guard.radius?[entry('barrier-radius','아군 보호 반경',displayMeters(part.guard.radius),'m')]:[]),
    entry('guard','방어 지속 시간',part.guard.seconds,'초'),weapon('cycle','재사용 간격','초',low),...common];
  // S20-D: SH-08 lists its rounds / beams share, the explosive share (as it is) and the EN recovery it keeps.
  if(part.guard?.attributeDamage)return [entry('kinetic-guard','실탄 피해 경감',(1-part.guard.attributeDamage[0])*100,'%'),
    entry('energy-guard','에너지 피해 경감',(1-part.guard.attributeDamage[2])*100,'%'),entry('explosive-guard','폭발 피해 경감',(1-part.guard.attributeDamage[1])*100,'%'),
    entry('gravity-guard','중력파 피해 경감',(1-part.guard.gravityWave)*100,'%'),entry('en-recovery','전개 중 EN 자연 회복',1,'bool'),
    entry('guard','방어 지속 시간',part.guard.seconds,'초'),weapon('cycle','재사용 간격','초',low),...common];
  // S13-D: ECM-D2 deploys its hologram decoy (data) instead of a guard; it lists the decoy time, not a reduction.
  if(part.guard?.decoy)return [entry('decoy','분신 지속 시간',part.decoy.seconds,'초'),weapon('cycle','재사용 간격','초',low),...common];
  // S14-D: SH-06 lists the reduction it learns up to and where it starts; ECM-S3 its blackout time (data).
  if(part.guard?.adaptive)return [entry('reduction','연속 피격 최대 경감',(1-part.guard.adaptive.max)*100,'%'),
    entry('adaptive-start','첫 피격 경감',(1-part.guard.adaptive.start)*100,'%'),
    entry('guard','방어 지속 시간',part.guard.seconds,'초'),weapon('cycle','재사용 간격','초',low),...common];
  if(part.guard?.screen)return [entry('screen','시야 차단 시간',part.screen.seconds,'초'),weapon('cycle','재사용 간격','초',low),...common];
  if(part.kind==='shield')return [entry('reduction','초기 피해·충격 경감',78,'%'),
    entry('guard','방어 지속 시간',.84,'초'),weapon('cycle','재사용 간격','초',low),...common];
  const ranged=['carbine','rapid','linear','scatter'].includes(part.kind);
  // A comparison uses one trigger pull. Scatter damage already includes all
  // pellets, and a manual melee chain needs a separate input for each swing.
  const hits=Math.max(1,w.projectiles,w.burst??0,w.slashes??0);
  const chargedHits=part.chargedProjectiles??part.chargedSlashes??w.slashes??1;
  const attack=(key,label,count)=>({...entry(key,label,part[key]==null?undefined:part[key]*count),hits:count});
  // DISPLAY-SCALE: ranges, blast radius, missile salvo and total rounds come straight from the part
  // model's spec rows (weaponSpecRows, cockpit metres); the lock time is the fitted FCS value.
  const model=weaponSpecRows(part),spec=(key,as=key,label,lower=false)=>{
    const row=model.find(r=>r.key===key);
    return row&&typeof row.value==='number'?entry(as,label??row.label,row.value,row.unit,lower):entry(as,label??key,undefined);
  };
  const missile=Boolean(part.launchInterval);
  const blast=spec('blastRadius');
  const deployed=part.kind==='orbit'||part.kind==='familiar';
  const damage=deployed?entry('drone-damage','드론 발당 공격력',part.damage):attack('damage','공격력',hits);
  const impact=deployed?entry('drone-impact','드론 발당 충격력',part.impact):attack('impact','충격력',hits);
  return [
    // WEAPON-CLASS: the ballistic class leads the weapon rows (text row, compared by name).
    entry('trajectory','탄도',trajectoryLabel(part),'text'),
    damage,impact,entry('direct','직격 보정',part.direct*100,'%'),
    spec('effectiveRange'),spec('maxRange'),entry('loaded','탄창',a?.loaded||undefined,'발'),
    entry('reserve','예비 탄수',a?.loaded?a.reserve:undefined,'발'),spec('capacity'),
    ...(ranged?[entry('rate','연사 빈도',1/(w.cycle+Math.max(0,(w.burst??0)-1)*(w.burstGap??0)),'회/초')]:
      [entry('cycle','재사용 간격',w.cycle,'초',low)]),
    weapon('reload','재장전','초',low),entry('velocity','탄속',w.velocity?displaySpeedKmh(w.velocity):undefined,'km/h'),
    entry('fireCost','EN 소모',w.cost||undefined,'EN',low),
    blast.value>0?blast:entry('blastRadius','폭발 반경',undefined),
    ...(missile?[spec('salvo'),spec('launchInterval','launchInterval',undefined,low),spec('trackingRange'),
      entry('lockTime','전탄 락 시간',salvoChargeSeconds(part,stats),'초',low),spec('maxLocks','targets')]:[]),
    ...common,weapon('turnRate','유도 선회율','°/초'),weapon('maxTurnAngle','최대 선회각','°'),
    weapon('ignition','유도 점화 지연','초',low),attack('charged','차지 공격력',chargedHits),
    attack('chargedImpact','차지 충격력',chargedHits),spec('chargedEffectiveRange'),spec('chargedRange'),
    entry('chargedVelocity','차지 탄속',part.chargedVelocity?displaySpeedKmh(part.chargedVelocity):undefined,'km/h'),
    entry('chargedDrive','차지 돌진 거리',part.chargedDrive?displayMeters(part.chargedDrive):undefined,'m'),
    entry('charged-penetration','차지 방어 관통',part.chargedPenetration==null?undefined:part.chargedPenetration*100,'%'),
    weapon('windup','발사 전 경직','초',low),entry('burst','연격·연발 수',part.burst>1&&!missile?part.burst:undefined),
    ...(w.family==='melee'&&part.burst<=1?[entry('burst','연격 수',w.chainMax)]:[]),
    weapon('chainRefill','연격 복구','초',low),weapon('pellets','산탄 수'),...(missile?[]:[weapon('targets','동시 표적')]),
    weapon('interference','실드 간섭'),weapon('slashes','베기 횟수'),weapon('count','드론 수'),
    weapon('duration','가동 시간','초'),weapon('heatPerShot','발사당 발열','',low),
    weapon('dissipation','방열률'),weapon('vent','과열 복구','초',low),weapon('fee','탄약 단가','CR',low),
    entry('field-duration','플라즈마 잔류 시간',part.plasmaField?.duration,'초'),
    entry('field-damage','플라즈마 피해',part.plasmaField?.damage),
    entry('field-impact','플라즈마 충격',part.plasmaField?.impact),
    // S15-D: JB-11's shorter windup and chase into the cut, MG-08's quieter shots (data).
    entry('melee-windup','베기 선딜 단축',part.windupScale==null?undefined:(1-part.windupScale)*100,'%'),
    entry('chase','고속 추격 거리',w.chaseDistance>0?displayMeters(w.chaseDistance):undefined,'m'),
    entry('noise','소음·경보 반경 감소',part.silenced?(1-part.silenced.noise)*100:undefined,'%'),
    // S16-D: EMP-01's jam on METR craft, FLK-04's proximity fuse.
    entry('jam','METR 행동 정지',part.jam?.seconds,'초'),entry('jam-defense','정지 중 방어력 감소',part.jam?part.jam.defense*100:undefined,'%'),
    entry('fuse','근접 신관 반경',part.flak?displayMeters(part.flak.fuse):undefined,'m'),
    // S17-D: PL-09's bonus on frozen armour (data), RL-09's joint breaker.
    entry('cold-armor','극지 동결 장갑 추가 피해',part.coldArmor?(part.coldArmor.damage-1)*100:undefined,'%'),
    entry('joint-breaker','거대 관절 장갑 무시',part.jointBreaker?1:undefined,'bool'),
    // S18/19-D: WH-01's beam EN share (data), RG-03's giant hull piercing (data).
    entry('beam-en','EN 소비량 (일반 빔 대비)',part.beamEnUse?part.beamEnUse*100:undefined,'%',low),
    entry('hull-pierce','초거대 외피 관통',part.hullPierce?1:undefined,'bool'),
    // S20-D: FM-03's ramming pods (contact radius = drawn radius), RS-01's prediction barrier piercing (data), JB-14's dash.
    entry('ram-radius','포드 접촉 반경',part.ram?displayMeters(part.ram.radius):undefined,'m'),
    entry('prediction-pierce','예측 장벽 관통',part.predictionPierce?1:undefined,'bool'),
    entry('charged-dash','차지 화염 회전 돌진',part.chargedChase?1:undefined,'bool')
  ].filter(row=>row.value!=null);
}

function internalSpecs(slot,part,p){
  const id=part?.id??null;
  const f=outfit({...p,assembly:{[slot]:id}}),s=f.stats,base=frameStats({},p.up);
  const field=(key,label,unit='',lower=false)=>entry(key,label,s[key],unit,lower);
  const kmh=(key,label)=>entry(key,label,displaySpeedKmh(s[key]),'km/h');
  const ap=()=>entry('ap','AP 증가량',s.ap-base.ap);
  switch(slot){
    case 'head':return [ap(),entry('scanRange','스캔 거리',displayMeters(s.scanRange),'m'),field('scanCycle','스캔 주기','초',low),field('systemRecovery','시스템 복원력'),
      // S14-D: HD-06's earlier incoming-fire warning.
      ...(s.warningLead?[entry('warning-lead','발사 예고 경고 연장',s.warningLead,'초')]:[]),
      // S15-D: HD-07's shorter enemy sensor detection range.
      ...(s.detectionScale?[entry('detection','적 센서 탐지 거리',s.detectionScale*100,'%',low)]:[])];
    case 'core':return [ap(),entry('boost-efficiency','부스터 효율',100/s.boostCost,'%'),entry('output','제너레이터 출력 보정',s.output*100,'%'),
      field('stability','ACS 안정성'),entry('kinetic','실탄·폭발 피해 경감',s.kineticMitigation*100,'%'),
      entry('assault-turn','AB 선회 보정',s.flight.yawRate/base.flight.yawRate*100,'%'),
      entry('supply','EN 공급 보정',s.efficiency/base.efficiency*100,'%'),
      ...(part?.energyDamage?[entry('energyDamage','에너지 무기 적성',part.energyDamage*100)]:[]),
      ...(s.statusResistance?[entry('status-resistance','상태이상 저항',s.statusResistance*100,'%')]:[]),
      // S14-D: CR-12's energy share.
      ...(s.energyMitigation?[entry('energy-mitigation','에너지 피해 경감',s.energyMitigation*100,'%')]:[]),
      // S16-D: CR-14's EMP and kill-switch immunity.
      ...(s.empImmune?[entry('emp-immune','EMP·킬스위치 면역',1,'bool')]:[]),
      // S17-D: CR-15's cold EN drain immunity (data).
      ...(part?.environment?.coldDrainResistance===1?[entry('cold-drain','한파 EN 감소 무효',1,'bool')]:[]),
      // S18/19-D: CR-17's tracking share.
      ...(part?.trackingScale?[entry('tracking-scale','사격 적성 보정',part.trackingScale*100,'%')]:[]),
      // S20-D: CR-18's booster output (thrust response; the speed ceiling stays).
      ...(part?.boostOutput?[entry('boost-output','부스터 출력 보정',part.boostOutput*100,'%')]:[])];
    case 'legs':return [ap(),field('stability','ACS 안정성'),field('payload','적재 한도'),
      entry('jump','점프 거리·고도',s.jumpScale*100,'%'),entry('qb','QB 속도 보정',s.qb/base.qb*100,'%'),
      entry('rise','QB 상승 보정',(s.qbRise??0)*100,'%'),entry('speed','부스트 속도 보정',displaySpeedKmh(s.speed-base.speed),'km/h'),
      field('qbCooldown','QB 재사용 지연','초',low),entry('hover','호버 EN 소비',s.hoverDrain*100,'%',low),
      entry('recoil','중화기 반동 무시',Number(s.noHeavyRecoil),'bool'),
      // S17-D: LG-11's polar freeze resistance (data).
      ...(part?.environment?.freezeResistance===1?[entry('freeze-resistance','극지 동결 저항',100,'%')]:[]),
      // S18/19-D: LG-12's glide share.
      ...(part?.glideScale?[entry('glide','활공 가속 보정',part.glideScale*100,'%')]:[]),
      // S20-D: LG-13's zero-gravity 360-degree handling (data).
      ...(part?.environment?.zeroGravity?[entry('zero-gravity','고고도·무중력 360도 기동 보정',1,'bool')]:[])];
    case 'booster':return [kmh('speed','부스트 속도'),kmh('assaultSpeed','AB 속도'),
      kmh('qb','QB 속도'),entry('assaultCost','AB 발진 EN',f.assaultStartCost,'EN',low),
      entry('assaultDrain','AB EN 소비',f.assaultDrain,'EN/초',low),entry('qbCost','QB EN 소비',f.qb.cost,'EN',low),
      field('qbCooldown','QB 재사용 지연','초',low),
      entry('flightDrain','상승 EN 소비',f.flightDrain,'EN/초',low),
      // S17-D: TPS-20's headwind (data).
      ...(part?.environment?.headwind===0?[entry('headwind','역풍 감속 패널티',0,'%',low)]:[]),
      // S20-D: TPS-24's even thrust (data) and its hover EN.
      ...(part?.omniThrust?[entry('omni-thrust','전 방향 추력 균등',1,'bool'),entry('hover-scale','호버 EN 소비',part.hoverDrainScale*100,'%',low)]:[])];
    case 'generator':return [field('en','EN 용량'),field('efficiency','EN 공급 효율'),entry('enOutput','EN 출력',enOutput(s)),
      entry('recharge','EN 회복',f.recharge,'EN/초'),field('rechargeDelay','EN 복원 지연','초',low),
      entry('energyDamage','에너지 무기 피해',s.energyDamage*100,'%'),
      // S18/19-D: CTX-16K's EN cost share on every boost and melee stroke.
      ...(s.enCostScale?[entry('en-cost','부스트·무기 EN 소비',s.enCostScale*100,'%',low)]:[])];
    case 'fcs':{
      const bands={near:'근거리',mid:'중거리',far:'원거리'};
      return [...fcsSpecs(part??baseFcs).flatMap(({band,correction,hard,soft})=>[
        entry(band,bands[band]+' 조준 보정',correction),
        entry(band+'-hard',bands[band]+' 하드 2차 락',hard,'초',low),
        entry(band+'-soft',bands[band]+' 소프트 2차 락',soft,'초',low)]),
      field('tracking','추적 성능'),field('missileLock','미사일 락','초',low),
      ...(part?.multiLockSpeed?[entry('multi-lock-speed','멀티 락온 속도',part.multiLockSpeed*100,'%'),
        entry('multi-lock-time','멀티 락온 시간',s.missileLock/part.multiLockSpeed,'초',low)]:[])];
    }
    case 'arms':return [ap(),entry('tracking','사격 적성',part?.tracking??100),
      // S18/19-D: AR-10's long-range sway (data).
      ...(part?.longRangeSway===0?[entry('sway','초장거리 흔들림',0,'%',low)]:[]),
      entry('recoilControl','반동 제어',part?.recoilControl??0),entry('melee','근접 적성',s.meleeAptitude),entry('meleeDamage','근접 피해',s.meleeDamage*100,'%')];
    // S15-D: OS-INT lists its dodge window and what a successful dodge gives.
    // S16-D: OS-DEF lists its resonance radius and what it gives the pilot and the ally.
    // S17-D: OS-THM lists its unlimited EN time, the wave radius and its one use.
    // S18/19-D: OS-OVL's direct-hit bonus, OS-CRIT's staggered / exposed-core bonus. S20-D: OS-SYN lists what an
    // allied support action gives.
    case 'os':return part?.directBonus?[entry('direct-bonus','무기 직격 보정 증가',(part.directBonus-1)*100,'%')]:
      part?.critBonus?[entry('crit-bonus','노출 코어·스태거 직격 최종 피해 증가',(part.critBonus-1)*100,'%')]:
      part?.synergy?[entry('synergy-reload','동맹 지원 시 전 무기 재장전',1,'bool'),
      entry('synergy-attack','공명 중 공격력 증가',(part.synergy.attack-1)*100,'%'),entry('synergy-seconds','공명 지속',part.synergy.seconds,'초')]:
      part?.thermal?[entry('thermal-seconds','EN 무한 지속',part.thermal.seconds,'초'),
      entry('thermal-radius','고열 파동 반경',displayMeters(part.thermal.radius),'m'),entry('uses','임무당 사용 횟수',part.uses??1)]:
      part?.escort?[entry('escort-radius','아군 윙맨 공명 반경',displayMeters(part.escort.radius),'m'),
      entry('escort-attack','공명 중 공격력 증가',(part.escort.attack-1)*100,'%'),entry('escort-guard','공명 중 피해 경감',(1-part.escort.guard)*100,'%')]:
      part?.intuition?[entry('intuition-window','위험탄 직전 QB 판정',part.intuition.window,'초'),
      entry('intuition-en','회피 성공 EN 회복',part.intuition.en,'EN'),entry('intuition-damage','회피 성공 피해 증가',(part.intuition.damage-1)*100,'%'),
      entry('intuition-seconds','피해 증가 지속',part.intuition.seconds,'초')]:
      part?.repairBonus?[entry('repair-capacity','리페어 최대 보유 수',3+(p?.up?.kits??0)+part.repairBonus,'개')]:
      part?.terminalSeconds?[entry('terminal-guard','무적 지속 시간',part.terminalSeconds,'초'),entry('uses','임무당 사용 횟수',1)]:
      part?.shield?[entry('shield','보호막',part.shield),entry('acs','ACS 초기화',1,'bool'),entry('uses','임무당 사용 횟수',part.uses??1)]:[entry('damage','공격력',part?.damage??0),entry('impact','충격력',part?.impact??0),
      entry('radius','반경',displayMeters(part?.radius??0),'m'),entry('uses','임무당 사용 횟수',part?1:0)];
  }
}

function delta(before,after,lower,unit){
  if(unit==='text')return {tone:'neutral',delta:after==null||after===before?'—':before==null||before===''?'+'+after:'변경'};
  if(after==null)return {tone:'neutral',delta:'—'};
  if(before==null)return {tone:'neutral',delta:(after>0?'+':'')+format(after)};
  if(unit==='bool'&&Boolean(before)!==Boolean(after))return after?{tone:'gain',delta:'추가'}:{tone:'loss',delta:'제거'};
  const difference=after-before;
  if(!difference||format(Math.abs(difference))==='0')return {tone:'neutral',delta:'—'};
  const better=lower?difference<0:difference>0;
  return {tone:better?'gain':'loss',delta:(better?'▲ ':'▼ ')+(difference<0?'−':'+')+format(Math.abs(difference))};
}
function value(n,unit){
  if(unit==='text')return n==null||n===''?'—':String(n);
  return n==null?'—':unit==='bool'?(n?'있음':'없음'):format(n)+(['%','°/초','m','km/h'].includes(unit)?'':' ')+unit;
}

const specHelp={
  trajectory:'직사는 조준선으로 곧게, 유도는 락온하면 자동으로 차고 짧게 눌러 발사(길게 누르면 다중 조준), 곡사는 포물선으로 떨어집니다. 유도의 수직은 위로 솟았다 내리꽂고, 정면은 바로 추적합니다.',
  ap:'피격을 견디는 장갑 내구도입니다.',damage:'한 번의 입력으로 나가는 기본 피해 합계입니다.',
  impact:'한 번의 입력으로 상대 ACS에 주는 충격 합계입니다.',direct:'경직된 상대에게 주는 피해 배율입니다.',
  'drone-damage':'가동 중 드론의 탄 한 발이 주는 기본 피해입니다.',
  'drone-impact':'가동 중 드론의 탄 한 발이 주는 기본 충격입니다.',
  rate:'재장전 전, 초당 공격을 시작할 수 있는 횟수입니다.',cycle:'다음 사용까지 걸리는 시간입니다.',range:'탄 또는 공격이 도달하는 거리입니다.',
  effectiveRange:'피해와 충격이 줄지 않고 들어가는 거리입니다.',maxRange:'탄 또는 공격이 닿는 가장 먼 거리입니다. 유효 사거리 밖에서는 피해가 줄어듭니다.',
  blastRadius:'착탄점에서 폭발 피해가 미치는 반경입니다.',salvo:'한 번 발사할 때 순차로 나가는 미사일 수입니다.',
  launchInterval:'한 발과 다음 발 사이의 간격입니다.',trackingRange:'발사 지점에서 이 거리까지 표적을 추적합니다.',
  turnRate:'유도 중 초당 선회할 수 있는 각속도입니다.',
  maxTurnAngle:'유도 중 누적 선회할 수 있는 최대 각도 한계입니다. 한계를 넘거나 표적이 시커 시야를 벗어나면 직진합니다.',
  lockTime:'지금 FCS로 표적 하나를 락하는 데 걸리는 시간입니다.',targets:'한 번에 락할 수 있는 표적 수입니다.',
  capacity:'출격할 때 가지고 나가는 전체 탄수입니다.',
  mass:'기체 적재 한도를 차지하는 중량입니다.',load:'제너레이터 출력을 차지하는 EN입니다.',
  payload:'이 다리가 감당할 수 있는 기체 총중량입니다.',stability:'경직되기 전까지 누적할 수 있는 충격입니다.',
  efficiency:'제너레이터가 공급하는 EN입니다.',output:'코어가 제너레이터 출력에 적용하는 배율입니다.',
  tracking:'움직이는 대상을 따라가는 조준 성능입니다.',qbCooldown:'퀵부스트를 다시 쓰기까지의 시간입니다.'
};
function specOrder(slot,part){
  if(part?.kind==='shield'||part?.guard)return ['reduction','energy-guard','impact-guard','guard','cycle','mass','load'];
  if(slot==='rs'||slot==='ls')return ['trajectory','damage','impact','drone-damage','drone-impact','cycle','effectiveRange','maxRange','blastRadius',
    'salvo','launchInterval','trackingRange','lockTime','targets','capacity','reserve','chargedEffectiveRange','chargedRange','mass','load','turnRate','maxTurnAngle','ignition'];
  if(slot==='ra'||slot==='la')return ['blade','lash','lance','pile'].includes(part?.kind)?
    ['trajectory','damage','impact','burst','chainRefill','charged','effectiveRange','maxRange','chargedRange','chargedDrive','mass','load']:
    ['trajectory','damage','impact','rate','cycle','effectiveRange','maxRange','blastRadius','loaded','reserve','capacity','direct','reload','velocity',
      'charged','chargedImpact','chargedEffectiveRange','chargedRange','chargedVelocity','chargedDrive','charged-penetration','mass','load','fee'];
  if(slot==='legs')return ['ap','payload','stability','speed','jump','qb','qbCooldown','hover','rise','recoil'];
  if(slot==='fcs')return ['near','mid','far','near-hard','mid-hard','far-hard','near-soft','mid-soft','far-soft','tracking','missileLock'];
  return [];
}
const maxima=new WeakMap();
function specMaxima(p,group,spec){
  const revision=(p.up?.hp??0)+'/'+(p.unlocks?.meleeTuning&&p.osTuning?.meleeTuning!==false);
  let cached=maxima.get(group);
  if(cached?.revision===revision)return cached.values;
  const values={};
  for(const part of [null,...group.parts])for(const row of spec(part)){
    if(Number.isFinite(row.value))values[row.key]=Math.max(values[row.key]??0,row.value);
  }
  maxima.set(group,{revision,values});
  return values;
}
const enOutput=stats=>stats.efficiency*stats.output;
export function launchCheck(p,lastSlot,assembly=p.assembly){
  const stats=frameStats(assembly,p.up);
  const weight=stats.mass>stats.payload,energy=stats.load>enOutput(stats);
  const reasons=[weight?'적재 한도 '+format(stats.mass-stats.payload)+' 초과':'',
    energy?'EN 출력 '+format(stats.load-enOutput(stats))+' 초과':''].filter(Boolean);
  const changed=lastSlot&&Object.hasOwn(assembly,lastSlot);
  const restored=changed?frameStats({...assembly,[lastSlot]:null},p.up):stats;
  const slot=changed&&(weight&&(lastSlot==='legs'||restored.mass<stats.mass)||energy&&
    (lastSlot==='core'||lastSlot==='generator'||restored.load<stats.load))?lastSlot:weight?'legs':'generator';
  const arms=catalog[assembly.arms],armMass=frameStats({ra:assembly.ra,la:assembly.la}).mass-frameStats({}).mass;
  const caution=arms?.armLoadLimit!=null&&armMass>arms.armLoadLimit?'주의 · 팔 하중 초과':'';
  return {weight,energy,reason:reasons.join(' · '),slot,caution};
}
export function buildTotals(before,after=before){
  const measure=(label,a,b,lower)=>({label,before:a,after:b,...delta(a,b,lower)});
  return [measure('AP',before.ap,after.ap,false),
    {...measure('하중',before.mass,after.mass,low),limit:[before.payload,after.payload]},
    {...measure('EN 부하',before.load,after.load,low),limit:[enOutput(before),enOutput(after)]},
    {...measure('속도',displaySpeedKmh(before.speed),displaySpeedKmh(after.speed),false),unit:'km/h',ab:[displaySpeedKmh(before.assaultSpeed),displaySpeedKmh(after.assaultSpeed)]}];
}

function frameComparison(p,assembly,before,after){
  const old=outfit(p),next=outfit({...p,assembly});
  const metrics=[
    ['ap','AP',before.ap,after.ap],['stability','ACS 안정',before.stability,after.stability],
    ['speed','기본 속도',displaySpeedKmh(before.speed),displaySpeedKmh(after.speed),'km/h'],['assaultSpeed','AB 속도',displaySpeedKmh(before.assaultSpeed),displaySpeedKmh(after.assaultSpeed),'km/h'],
    ['qbCooldown','QB 재사용',before.qbCooldown,after.qbCooldown,'초',low],
    ['turn','AB 선회',before.flight.yawRate*180/Math.PI,after.flight.yawRate*180/Math.PI,'°/초'],
    ['en','EN 용량',before.en,after.en],['mass','총중량',before.mass,after.mass,'',low],
    ['payload','적재 한도',before.payload,after.payload],
    ['payloadSpare','하중 여유',before.payload-before.mass,after.payload-after.mass],
    ['load','EN 부하',before.load,after.load,'',low],['enOutput','EN 출력',enOutput(before),enOutput(after)],
    ['enSpare','EN 여유',enOutput(before)-before.load,enOutput(after)-after.load],
    ['recharge','EN 회복',old.recharge,next.recharge,'EN/초'],['rechargeDelay','EN 복원 지연',before.rechargeDelay,after.rechargeDelay,'초',low],
    ['qb','QB 속도',displaySpeedKmh(before.qb),displaySpeedKmh(after.qb),'km/h'],['qbCost','QB EN',old.qb.cost,next.qb.cost,'EN',low],
    ['assaultDrain','AB EN',old.assaultDrain,next.assaultDrain,'EN/초',low],
    ['tracking','추적 성능',before.tracking,after.tracking],['missileLock','미사일 락',before.missileLock,after.missileLock,'초',low],
    ['systemRecovery','시스템 복원력',before.systemRecovery,after.systemRecovery],
    ['scanRange','스캔 거리',displayMeters(before.scanRange),displayMeters(after.scanRange),'m']
  ];
  return metrics.map(([key,label,a,b,unit='',lower=false])=>{
    const stat=entry(key,label,b,unit,lower),max=Math.max(Math.abs(a),Math.abs(b),1);
    return {...stat,before:a,after:b,...delta(a,b,lower),values:[comparisonValue(a,stat),comparisonValue(b,stat)],
      bars:[a,b].map(n=>Math.max(0,n)/max),help:specHelp[key]??label};
  });
}

const keyStats={
  head:['ap','scanRange','scanCycle','systemRecovery'],core:['ap','boost-efficiency','output','stability'],
  arms:['ap','tracking','recoilControl','melee'],legs:['ap','payload','stability','speed'],
  booster:['speed','assaultSpeed','qbCooldown','qbCost'],fcs:['near','mid','far','missileLock'],
  generator:['en','enOutput','recharge','rechargeDelay'],
  os:['damage','shield','terminal-guard','repair-capacity','uses']
};
const compactLabels={range:'사거리',effectiveRange:'유효 사거리',blastRadius:'폭발 반경',trackingRange:'추적 거리',ammo:'총 탄수',targets:'동시 락온',turnRate:'유도 선회율',burst:'연격 수',
  cycle:'재사용',qbCooldown:'QB 재사용',qbCost:'QB EN',rechargeDelay:'EN 복원 지연',fireCost:'EN 소모',
  near:'근거리 보정',mid:'중거리 보정',far:'원거리 보정','boost-efficiency':'부스터 효율',output:'출력 보정',
  kinetic:'실탄·폭발 경감','repair-capacity':'리페어 보유 수',uses:'임무당 횟수'};
function keyTiles(slot,part,current,stats,p){
  const stat=key=>stats.find(row=>row.key===key&&row.after!=null);
  const type=partTypes[part?.id]?.attribute;
  const missile=['missile','vertical'].includes(part?.kind);
  const support=['orbit','familiar'].includes(part?.kind),guard=type==='방어',melee=type==='근접';
  const slotKeys=slot==='legs'&&stat('speed')?.before===0&&stat('speed')?.after===0?
    ['ap','payload','stability','jump']:keyStats[slot];
  const keys=slotKeys??(missile?['damage',stat('targets')?.after>1?'targets':'trackingRange','ammo','effectiveRange']:
    melee?['damage','impact',stat('slashes')?'slashes':'burst','cycle']:
    guard?['reduction','energy-guard','impact-guard','guard','cycle']:
    support?['drone-damage','drone-impact','count','duration']:['damage','impact','ammo',stat('blastRadius')?'blastRadius':'effectiveRange']);
  const ammo=item=>{
    const w=outfit({...p,assembly:{...p.assembly,[slot]:item?.id}}).weapons[order.indexOf(slot)];
    if(!w.capacity)return {};
    const loaded=w.magazine||0,reserve=w.capacity-loaded;
    return {count:w.capacity,text:format(w.capacity)+(loaded?' ('+format(loaded)+'/'+format(reserve)+')':'')};
  };
  return [...keys,'load','mass'].flatMap(key=>{
    if(key==='ammo'){
      const a=ammo(current),b=ammo(part);
      return b.count?[{key,label:'총 탄수',before:a.count,after:b.count,current:a.text??'—',candidate:b.text,...delta(a.count,b.count)}]:[];
    }
    const row=stat(key);
    if(!row||row.before===0&&row.after===0)return [];
    const damageText=(item,index)=>{
      const attack=index?row.after:row.before;
      if(key!=='damage'||attack==null||!item?.pellets||row.values[index].number.includes('×'))return row.values[index].text;
      return format(attack/item.pellets)+'×'+item.pellets;
    };
    const tile={...row,label:compactLabels[key]??row.label,candidate:damageText(part,1),current:damageText(current,0)};
    const cost=stat('fireCost');
    if(key===keys.at(-1)&&cost)tile.extra={...cost,label:'EN 소모'};
    return [tile];
  });
}

function comparisonValue(n,row){
  const hits=row.hits??1;
  const burst=n!=null&&hits>1?'×'+hits:'';
  if(row.unit==='text'){const text=value(n,'text');return {number:text,unit:'',text,total:''};}
  const unit=n==null||row.unit==='bool'?'':row.unit;
  return {number:value(n==null?n:n/hits,row.unit==='bool'?'bool':'').trim()+burst,unit,
    text:value(n==null?n:n/hits,row.unit).trim()+burst,total:burst?format(n):''};
}
function comparisonNumbers(p,key,previous,candidate){
  if(key==='repair-capacity')return [repairCapacity(p),candidate?.value??repairCapacity(p)];
  return [previous?.value,candidate?.value];
}
export function partComparison(p,mode,slot,row){
  const group=groups.find(group=>group.id===slot);
  if(!group||!row)return null;
  const currentId=p.assembly[slot],id=row.id===none?null:row.id;
  const part=catalog[id],current=catalog[currentId];
  const spec=k=>internal(group)?internalSpecs(slot,k,p):weaponSpecs(k,p,slot);
  const old=slot==='os'&&!current?[]:spec(current),next=slot==='os'&&!part?[]:spec(part);
  const ordered=[...next,...old.filter(item=>!next.some(n=>n.key===item.key))];
  const priority=specOrder(slot,part??current);
  const index=key=>{const at=priority.indexOf(key);return at<0?priority.length:at;};
  ordered.sort((a,b)=>index(a.key)-index(b.key));
  const limits=specMaxima(p,group,spec);
  const stats=ordered.map(item=>{
    const previous=old.find(n=>n.key===item.key),candidate=next.find(n=>n.key===item.key);
    const [before,after]=comparisonNumbers(p,item.key,previous,candidate);
    const maximum=limits[item.key]||1;
    const a=comparisonValue(before,previous??item),b=comparisonValue(after,candidate??item);
    return {...item,...delta(before,after,item.lower,item.unit),before,after,maximum,
      bars:[before,after].map(n=>typeof n==='number'?Math.max(0,n)/maximum:0),
      help:specHelp[item.key]??(item.label+' · '+(item.lower?'낮을수록 유리합니다.':'높을수록 효과가 큽니다.')),
      current:a.text,candidate:b.text,values:[a,b]};
  });
  const supply=stats.find(row=>row.key==='efficiency'),output=stats.find(row=>row.key==='enOutput');
  const displayStats=supply&&output&&supply.before===output.before&&supply.after===output.after?
    stats.filter(row=>row!==supply):stats;
  const strip=partStrip(p,mode,slot,id);
  const {before,after,moved,assembly}=fitting(p,slot,id,strip?.buys);
  const movedName=slotNameOf(moved);
  const check=launchCheck(p,slot,assembly);
  const reason=check.reason;
  const totals=buildTotals(before,after);
  const offer=part&&sale(part,p),equipped=currentId===id;
  const refund=mode==='sell'?partRefund(p,id):null;
  const resale=part&&partRefund(p,part.id);
  const placeholder=Boolean(part&&(part.modelStatus==='placeholder'||internal(group)&&!part.modelNode&&!part.model));
  const info=[['장착 위치',group.name],['입고',part?.price>0?row.tier+'차':''],
    ['판매',offer?.owned?(resale.reason||'판매 가능'):'']]
    .filter(([,text])=>text);
  const actions=refund?[{action:'sell',label:'판매 '+format(refund.price)+' CR',disabled:!!refund.reason}]:
    mode==='direct'&&offer&&!offer.owned?[
      {action:'quote',label:'구매 후 장착',disabled:!!offer.reason}
    ]:mode==='shop'?(offer?.owned?[{action:'assembly-part',label:'장착하러 가기'}]:offer?[
      {action:'purchase',label:'구매 '+format(part.price)+' CR',disabled:!!offer.reason},
      {action:'purchase-install',label:'구매 후 장착',disabled:!!offer.reason}
    ]:[]):[
      ...(id?[{action:'install',label:slotNameOf(displacedSlot(p,slot,id))?slotNameOf(displacedSlot(p,slot,id))+'에서 옮겨 장착':'장착',disabled:equipped}]:[]),
      ...(currentId?[{action:'remove',label:replaceWithBase(group)?'기본으로 복원':'해제'}]:[])
    ];
  return {id,currentId,slot,slotLabel:group.name,label:row.label,current:current?.name??baseName(group),empty:!current&&!replaceWithBase(group),
    model:part?.modelTint||part?.modelNode?part.id:part?.model,modelScale:part?.size??(part?.treads?3.5:undefined),
    dedicatedModel:!!part?.modelNode,
    placeholder,fieldCasing:isFieldCasing(part)||Boolean(part&&['head','core','arms','legs','booster'].includes(slot)),stats,displayStats,totals,actions,reason,
    saleReason:refund?.reason??(offer&&mode!=='assembly'?offer.reason:''),
    balance:offer&&mode!=='assembly'&&mode!=='sell'&&!offer.owned&&part.price<=p.credits?format(p.credits-part.price)+' CR':'',
    refund,check,tier:row.tier,drawsFrom:currentId!==id?current?.name:'',mounts:part?.allowed??[],
    note:part?.tetrapod?'공중에서 점프를 짧게 눌러 호버링 전환 · '+part.note.replace(/\s*\(전용 외형 추후 적용\)/gu,'').trim():
      part?.note?.replace(/\s*\(전용 외형 추후 적용\)/gu,'').trim(),info,
    price:part?.price,
    moved:movedName,movedNote:moveNote(movedName),status:row.status??row.value,strip,stock:stockLabel(p,id),
    target:group.name+' '+(current?.id?.toUpperCase()??baseName(group))};
}

// HANGAR-SHOP: the action strip under the parts list. The chosen part's state decides one primary and
// one secondary action; the detail column only shows information.
//   not owned                      → 구매 후 장착 (price) / 구매
//   owned, a spare unit            → 장착 / 판매
//   fitted to this hardpoint       → 해제 / 판매 (a fitted unit is sold after removal)
//   every unit fitted elsewhere    → 구매 후 장착 (one more) / 옮겨 달기
//   short of CR                    → 'n CR 부족' (disabled)
//   sell tab                       → 판매 (+refund)
const stripButton=(action,label,extra={})=>({action,label,disabled:false,...extra});
export function partStrip(p,mode,slot,id){
  const group=groups.find(g=>g.id===slot);
  if(!group)return null;
  const part=catalog[id],base=replaceWithBase(group);
  const name=id?id.toUpperCase():baseName(group);
  const fitted=p.assembly[slot];
  const strip={id:id??'-',name,primary:null,secondary:null,amount:0,balance:p.credits,buys:false,credits:false};
  if(mode==='sell'){
    if(!part)return strip;
    const refund=partRefund(p,id);
    strip.primary=stripButton('sell','판매',{disabled:!!refund.reason,reason:refund.reason});
    Object.assign(strip,{amount:refund.price,balance:p.credits+refund.price,credits:true});
    return strip;
  }
  const removeLabel=base?'기본으로 복원':'해제';
  if(!part){
    if(fitted)strip.primary=stripButton('remove',removeLabel);
    return strip;
  }
  const owned=unitsOwned(p,id),spare=unitsSpare(p,id),offer=sale(part,p);
  const sell=()=>{
    const refund=partRefund(p,id);
    return refund.price?stripButton('sell','판매',{disabled:!!refund.reason,reason:refund.reason==='장착 중 · 해제 후 판매'?'해제 뒤 판매':refund.reason,refund:refund.price}):null;
  };
  const buy=()=>{
    const price=offer.price;
    Object.assign(strip,{amount:-price,balance:p.credits-price,credits:true});
    if(offer.reason)return stripButton('purchase-install',offer.short?format(offer.short)+' CR 부족':offer.reason,{disabled:true,shortage:!!offer.short});
    strip.buys=true;
    return stripButton('purchase-install','구매 후 장착',{price});
  };
  if(!owned){
    if(mode==='assembly')return strip;
    strip.primary=buy();
    strip.secondary=strip.primary.disabled?null:stripButton('purchase','구매',{price:offer.price});
  }else if(fitted===id){
    strip.primary=stripButton('remove',removeLabel);
    strip.secondary=sell();
  }else if(spare>0){
    strip.primary=stripButton('install','장착');
    strip.secondary=sell();
  }else{
    const moved=displacedSlot(p,slot,id);
    if(offer.more&&offer.price)strip.primary=buy();
    strip.secondary=moved?stripButton('move','옮겨 달기',{from:slotNameOf(moved)}):null;
    if(!strip.primary){strip.primary=strip.secondary;strip.secondary=null;}
  }
  return strip;
}

export function changePart(p,action,slot,id,save){
  if(!['purchase','purchase-install','sell','install','move','remove'].includes(action))return false;
  const draft={...p,assembly:{...p.assembly},inventory:[...p.inventory],partPayments:{...p.partPayments}};
  if(action.startsWith('purchase')&&!purchase(draft,id))return false;
  if(action==='sell'&&!sellPart(draft,id))return false;
  if(['install','move','purchase-install','remove'].includes(action)&&!equip(draft,slot,action==='remove'?null:id))return false;
  const previous={assembly:p.assembly,inventory:p.inventory,credits:p.credits,partPayments:p.partPayments};
  Object.assign(p,{assembly:draft.assembly,inventory:draft.inventory,credits:draft.credits,partPayments:draft.partPayments});
  try{if(save())return true;}catch{}
  Object.assign(p,previous);
  return false;
}

const more='▼ 더 있음';
const paging=(prefix,index,count,size)=>[
  ...(index>=size?[{action:prefix+'/prev',label:'‹ 이전'}]:[]),
  ...(Math.floor(index/size)*size+size<count?[{action:prefix+'/next',label:more}]:[])
];
// SORTIE-SKY-SHOP: the scroll window of a card list: rows of `columns` cards, `parts / columns` rows shown.
export function listScrollWindow(count,layout,scroll=0){
  const columns=layout.columns??3,shown=Math.max(1,Math.round((layout.parts??layout.rows??12)/columns));
  const rows=Math.ceil(count/columns),max=Math.max(0,rows-shown);
  return {columns,shown,rows,max,scroll:Math.max(0,Math.min(max,Number.isFinite(scroll)?scroll:0))};
}
// The scroll that keeps card `index` fully in view (unchanged when it already is).
export function followScroll(index,count,layout,scroll=0){
  const w=listScrollWindow(count,layout,scroll),row=Math.floor(Math.max(0,index)/w.columns);
  let next=w.scroll;
  if(row<next)next=row;
  else if(row>next+w.shown-1)next=row-w.shown+1;
  return Math.max(0,Math.min(w.max,next));
}
export function listPageControls(e,list){
  const pages=e?e.pageCount:list.pageCount;
  if(pages<2||!pages)return null;
  const available=e?e.listPager:list.buttons;
  const step=(direction,label)=>{
    const action=(e?'parts/':'')+direction;
    return {action,label,disabled:!available.some(row=>row.action===action)};
  };
  return {page:(e?e.page:list.page)+1,count:pages,prev:step('prev','‹'),next:step('next','›')};
}
export function equipmentCard(p,state,layout){
  const {screen,column=0,slot=0,part=0,control=0,spec=0,direct,quote}=state;
  const {rows,parts=rows,stats:statsSize}=layout;
  const slots=equipmentSlots(p,state),slotId=slots[slot].id;
  const mode=direct?'direct':screen;
  const list=screen==='shop'&&!p.contracts[1]?.clears?partList(p,mode,slotId):displayParts(p,mode,slotId);
  const detail=column===2?partComparison(p,mode,slotId,list[part]):null;
  const back={action:'back',label:'뒤로'};
  if(detail){
    if(quote){
      detail.actions=[{action:'purchase-install',label:format(detail.price)+' CR 결제'},{action:'unquote',label:'취소'}];
    }
    detail.statRows=pageOf(detail.displayStats,spec,statsSize);
    detail.statPager=paging('stats',spec,detail.displayStats.length,statsSize);
    detail.browse=[{action:'browse/prev',label:'‹ 이전 파츠',disabled:part===0},
      {action:'browse/next',label:'다음 파츠 ›',disabled:part===list.length-1}];
    detail.controls=[...detail.actions,...detail.statPager,...detail.browse];
    if(detail.controls.length)detail.controls[Math.min(control,detail.controls.length-1)].selected=true;
  }
  const mark=(all,index,active,size)=>pageOf(all.map((row,i)=>({...row,active:i===index,selected:active&&i===index,
    fresh:screen==='shop'&&(row.action.startsWith('slot/')?
      groups.find(group=>group.id===row.id).parts.some(part=>!p.inventory.includes(part.id)&&state.news?.includes(part.id)):
      !p.inventory.includes(row.id)&&state.news?.includes(row.id))})),index,size);
  return {column,slot:slotId,slotLabel:slots[slot].label,slotRows:mark(slots,slot,column===0,rows),
    listRows:column?mark(list,part,column===1,parts):[],slotCount:slots.length,listCount:list.length,
    slotPager:paging('slots',slot,slots.length,rows),listPager:column?paging('parts',part,list.length,parts):[],
    detail,back,note:state.note};
}
export const shopSorts=['가격','대표 스펙','신착','유형'];
export const defaultShopSort=3;
const attributes=['실탄','폭발','에너지','근접','방어','지원'];
const weaponFilters=[['실탄','실탄'],['폭발','폭발'],['에너지','에너지']];
function availableTypeFilters(group,rows){
  const counts=new Map();
  for(const row of rows){
    const filter=partTypes[row.id]?.filter;
    if(!filter)continue;
    counts.set(filter,(counts.get(filter)??0)+1);
  }
  if([...counts.values()].filter(count=>count>=2).length<2)return [];
  const choices=group.type?[...weaponFilters,...(group.type==='arm'?[['근접','근접']]:[['utility','방어·지원']])]:
    [...counts.keys()].map(key=>[key,key]);
  return [['','전체'],...choices.filter(([key])=>counts.has(key))];
}
function typeFilter(state,slot){return state.typeFilters?.get(slot)??'';}
function eligibleCards(p,state,slot){
  const mode=state.direct?'direct':state.selling?'sell':state.screen;
  const rows=displayParts(p,mode,slot);
  return mode==='shop'&&state.affordable?rows.filter(row=>row.status==='구매 가능'):rows;
}
export function consoleParts(p,state,slot){
  const rows=eligibleCards(p,state,slot);
  const group=groups.find(group=>group.id===slot),sort=state.sort??defaultShopSort;
  const requested=typeFilter(state,slot);
  const filter=requested&&availableTypeFilters(group,rows).some(([key])=>key===requested)?requested:'';
  const spec=part=>slot==='os'&&!part?[]:internal(group)?internalSpecs(slot,part,p):weaponSpecs(part,p,slot);
  const current=spec(catalog[p.assembly[slot]]);
  const enriched=rows.map(row=>{
    const part=catalog[row.id],stats=spec(part);
    const numeric=stats.filter(stat=>stat.unit!=='text');
    const candidate=specOrder(slot,part).map(key=>numeric.find(stat=>stat.key===key)).find(Boolean)??numeric[0];
    const [before,value]=candidate?comparisonNumbers(p,candidate.key,current.find(s=>s.key===candidate.key),candidate):[];
    const representative=candidate&&{label:candidate.label,value,lower:candidate.lower,...delta(before,value,candidate.lower,candidate.unit)};
    return {...row,type:partTypes[row.id],representative,fresh:!row.owned&&!p.inventory.includes(row.id)&&state.news?.includes(row.id)};
  }).filter(row=>row.id===none||!filter||row.type.filter===filter);
  return enriched.sort((a,b)=>{
    if(a.id===none||b.id===none)return a.id===none?-1:1;
    if(sort===2)return b.tier-a.tier||Number(!!b.fresh)-Number(!!a.fresh);
    if(sort===1){
      const direction=a.representative?.lower&&a.representative?.label===b.representative?.label?1:-1;
      return direction*((a.representative?.value??0)-(b.representative?.value??0));
    }
    if(sort===defaultShopSort){
      const typeOrder=attributes.indexOf(a.type.attribute)-attributes.indexOf(b.type.attribute)||a.type.label.localeCompare(b.type.label,'ko');
      if(typeOrder)return typeOrder;
    }
    return (a.refund?.price??catalog[a.id].price)-(b.refund?.price??catalog[b.id].price);
  });
}
const stripKeys=['ap','stability','speed','assaultSpeed','qbCooldown','turn','en','recharge'];
export function frameStripRows(rows,changedFirst=false){
  const strip=stripKeys.map(key=>rows.find(row=>row.key===key));
  return changedFirst?strip.filter(row=>row.tone!=='neutral').concat(strip.filter(row=>row.tone==='neutral')):strip;
}
export function consoleEquipment(p,state,layout,hover,showCurrent){
  const index=state.slot??0;
  const {id:slot,name:slotLabel}=groups[index];
  const list=consoleParts(p,state,slot);
  const part=Math.max(0,list.findIndex(row=>row.id===state.partId));
  const selected=list[part];
  const visible=list.find(row=>row.id===hover)??selected;
  const activeSlotRows=partSlots(p,state.screen);
  const rewardNew=state.screen==='assembly'&&p.training?.grants?.['tr-01']==='unit'&&p.assembly.ls!=='api-4'&&unitsSpare(p,'api-4')>0;
  const slotRows=activeSlotRows.map((row,i)=>({...row,active:i===index,selected:i===index&&state.column===0,
    family:groups[i].family,icon:'slot-'+row.id,disabled:false,
    rewardNew:row.id==='ls'&&rewardNew,
    fresh:state.screen==='shop'?groups[i].parts.some(item=>state.news?.includes(item.id)):
      row.id==='ls'&&rewardNew}));
  const parts=layout.parts??layout.rows;
  const mode=state.direct?'direct':state.selling?'sell':state.screen;
  const detail=partComparison(p,mode,slot,visible);
  const previewing=!(showCurrent||mode==='sell'||!detail);
  const {before,after,assembly}=fitting(p,slot,previewing?detail.id:p.assembly[slot],previewing&&detail.strip?.buys);
  const frameRows=frameComparison(p,assembly,before,after);
  const filters=availableTypeFilters(groups[index],eligibleCards(p,state,slot))
    .map(([key,label])=>({action:'type/'+key,label,selected:key===typeFilter(state,slot)}));
  if(detail){
    detail.tiles=keyTiles(slot,catalog[detail.id],catalog[detail.currentId],detail.stats,p);
    detail.type=partTypes[detail.id];
    const base=Math.min(layout.stats,detail.displayStats.length);
    detail.statRows=state.expanded?detail.displayStats:detail.displayStats.slice(0,base);
    detail.extraCount=detail.displayStats.length-base;
    detail.statPager=detail.extraCount?[{action:'expand',label:state.expanded?'접기':'[F] 펼침 · '+detail.extraCount+'행'}]:[];
    // HANGAR-SHOP: the detail column is information only. Every part action lives in the list strip.
    detail.actions=[];detail.controls=[];detail.confirmation=null;
  }
  const strip=actionStrip(p,state,mode,slot,selected);
  // SORTIE-SKY-SHOP: one continuous list instead of pages. `listScroll` is the first shown card row (fractional while
  // scrolling); `listRowsShown` rows fit the headset board (the flat console scrolls its own list element).
  const scroll=listScrollWindow(list.length,layout,state.listScroll);
  return {column:state.column??1,slot,slotLabel,slotRows,slotCount:slotRows.length,slotPager:[],
    listRows:list.map((row,i)=>({...row,active:i===part,selected:i===part&&state.column===1})),
    listCount:list.length,page:0,pageCount:1,available:list.filter(row=>row.status==='구매 가능').length,
    listScroll:scroll.scroll,listRowsShown:scroll.shown,listRowCount:scroll.rows,listScrollMax:scroll.max,
    listPager:[],detail,previewPart:hover,selected:selected?.id,
    totals:buildTotals(before,after),frameStats:frameRows,filters,specView:state.specView??'part',xrSpecView:state.xrSpecView??'summary',columns:layout.columns??3,
    overload:!showCurrent&&mode!=='sell'&&detail?detail.reason:launchCheck(p).reason,
    caution:(showCurrent||mode==='sell'?launchCheck(p):detail?.check)?.caution,
    note:state.note,listNote:listHeadNote(slot),back:{action:'back',label:'뒤로'},selling:state.selling,sort:state.sort??defaultShopSort,
    affordable:!!state.affordable,expanded:state.expanded,
    empty:list.length?'':state.selling?'이 부위에 보유한 부품이 없습니다.':
      state.affordable?'구매할 수 있는 부품이 없습니다. 예산 필터를 끄면 전체 상품을 볼 수 있습니다.':'이 부위에 입고된 상품이 없습니다.',
    showCurrent,statPage:state.statPage,statCapacity:layout.stats,
    offerCount:displayParts(p,'shop',slot).filter(row=>!row.owned).length,strip};
}
const quoteLabels={'purchase-install':'구매 후 장착',purchase:'구매',sell:'판매'};
export const creditMoves=action=>Object.hasOwn(quoteLabels,action);
// The strip for the chosen card: two buttons, or the confirmation that replaces them in place.
export function actionStrip(p,state,mode,slot,selected){
  if(!selected)return null;
  const base=partStrip(p,mode,slot,selected.id==='-'?null:selected.id);
  if(!base)return null;
  const slotName=slotNameOf(slot);
  const stock=stockLabel(p,selected.id);
  const money=!base.credits?'':base.balance<0?format(Math.abs(base.amount))+' CR · 보유 '+format(p.credits):
    format(Math.abs(base.amount))+' CR → 잔액 '+format(base.balance);
  let controls=[base.primary,base.secondary].filter(Boolean).map((row,i)=>({...row,primary:i===0}));
  let confirm=null;
  const quoting=state.quote&&controls.find(row=>row.action===state.quote&&!row.disabled);
  if(quoting){
    const amount=quoting.action==='sell'?partRefund(p,selected.id).price:unitPrice(p,selected.id);
    const balance=quoting.action==='sell'?p.credits+amount:p.credits-amount;
    confirm={action:'settle/'+quoting.action,label:base.name+' '+quoteLabels[quoting.action],amount,balance,
      text:base.name+' '+quoteLabels[quoting.action]+' · '+format(amount)+' CR → 잔액 '+format(balance)};
    controls=[{action:confirm.action,label:'확정',primary:true,disabled:false},{action:'unquote',label:'취소',disabled:false}];
  }
  const place=base.primary?.action==='install'?slotName+'에 장착':base.primary?.action==='remove'?slotName+' 비움':
    base.primary?.action==='move'?base.primary.from+' → '+slotName:'';
  const line=confirm?confirm.text:[base.name,money||place].filter(Boolean).join(' · ');
  // Two short lines for the strip: what (part, and the action while confirming) and the money or the hardpoint.
  const title=confirm?confirm.label:[base.name,stock].filter(Boolean).join(' · ');
  const detail=confirm?format(confirm.amount)+' CR → 잔액 '+format(confirm.balance):money||place;
  controls=controls.map((row,i)=>({...row,selected:state.column===2&&i===Math.min(state.control??0,controls.length-1)}));
  return {...base,controls,confirm,line,title,detail,place,stock,slotName,credit:p.credits,
    reason:controls.find(row=>row.disabled&&row.reason)?.reason??''};
}
