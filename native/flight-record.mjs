// The report is local to this attempt. Never serialize the cause of death into a checkpoint.
const names={
  enemy:'기체 사격',rapid:'연속 사격',burst:'점사',rail:'전자포',beam:'광선',laser:'레이저',
  blast:'폭발',missile:'미사일',ring:'충격파',nova:'방전',smash:'충돌',blade:'근접 베기',
  barrage:'집중 포화',sweep:'휩쓸기',proximity:'근접 폭발',plasma:'플라즈마',acid:'산성탄',
  cannon:'포격',rocket:'로켓',sniper:'저격',melee:'근접 공격',pulse:'펄스'
};
const stamp=t=>Math.round(t*60);
const width=360;
const number=n=>Math.round(n).toLocaleString('ko-KR');
const ap=n=>number(n)+' AP';
const line=(label,value)=>({label,value});
const alive=u=>u.hp>0&&!u.departed&&!u.removed;
const display=s=>typeof s==='string'&&/[가-힣]/.test(s)?s.trim():'';

// Record actual AP deltas after armour, shields and terminal armour, including simultaneous impacts.
// Six seconds at the fixed simulation rate, allocated only on the first damaging impact.
export function recordLoss(run,amount,source,style,direct,origin){
  if(!(amount>0)||run.combatComplete)return;
  const tick=stamp(run.time),slot=tick%width;
  const tape=run.lossTape??={at:new Int32Array(width).fill(-1),ap:new Float32Array(width),
    stagger:new Float32Array(width),total:0};
  const pilot=display(source?.spec?.name)||display(source?.name);
  const type=names[style]||display(style)||'피격';
  const attack=pilot&&pilot!==type?(style==='enemy'||type==='피격'?pilot:pilot+' · '+type):type;
  if(tape.at[slot]!==tick){
    tape.at[slot]=tick;tape.ap[slot]=0;tape.stagger[slot]=0;
  }
  tape.ap[slot]+=amount;
  if(direct)tape.stagger[slot]+=amount;
  tape.total+=amount;tape.last=attack;
  // Retain the largest recent hit, not the last stray bullet. The
  // direction is relative to the view at impact, not the death camera.
  if(run.stage?.episode===1&&origin&&Number.isFinite(origin.x)&&Number.isFinite(origin.z)&&
      (!tape.impact||run.time-tape.impact.at>=6||amount>=tape.impact.loss)){
    const a=run.actor,x=origin.x-a.x,z=a.z-origin.z;
    if(x*x+z*z>1){
      const yaw=Math.atan2(x,z)-(run.view?.yaw??a.yaw);
      const bearing=['정면','우측','후방','좌측'][(Math.round(yaw*2/Math.PI)+4)%4];
      if(bearing&&Number.isFinite(a.en))tape.impact={at:run.time,loss:amount,bearing,en:Math.round(a.en)};
    }
  }
  const attacks=run.receivedAttacks??=new Map();
  attacks.set(attack,(attacks.get(attack)??0)+amount);
}

export function lossWindow(run){
  const tape=run.lossTape;
  if(!tape)return null;
  const now=stamp(run.time),bins=Array.from({length:6},()=>({loss:0,stagger:0}));
  let loss=0,stagger=0;
  for(let frame=0;frame<width&&frame<=now;frame++){
    const slot=(now-frame)%width;
    if(tape.at[slot]!==now-frame)continue;
    const bin=bins[5-Math.floor(frame/60)];
    loss+=tape.ap[slot];bin.loss+=tape.ap[slot];
    stagger+=tape.stagger[slot];bin.stagger+=tape.stagger[slot];
  }
  return {bins,loss,stagger,last:tape.last,total:tape.total};
}

export function failureReview(run,report,diagnosis,lesson){
  const trace=lossWindow(run),killed=run.actor?.hp<=0;
  const boss=run.boss;
  const keyThreat=boss&&alive(boss)&&boss.maxHp>0&&boss.faction!=='ally'?boss:null;
  const rows=[report.summary[0]];
  if(keyThreat)rows.push(line('적기 잔여 AP',Math.ceil(100*boss.hp/boss.maxHp)+'%'));
  if(trace&&killed)rows.push(line('최종 피격',trace.last));
  if(!killed&&report.summary[3])rows.push(report.summary[3]);
  const attacks=[...(run.receivedAttacks??[])].sort((a,b)=>b[1]-a[1])
    .map(([key,loss])=>line(names[key]||display(key)||'피격',ap(loss)));
  const facts=[];
  if(trace)facts.push(line('누적 AP 손실',ap(trace.total)));
  if(trace?.stagger>0)facts.push(line('직전 6초 · 자세 붕괴 중',ap(trace.stagger)));
  if(run.stats?.ricochets)facts.push(line('도탄',run.stats.ricochets+'회'));
  const links=run.units?.filter(u=>alive(u)&&u.id?.startsWith?.('recall-')).length??0;
  const connected=links&&run.units.some(u=>u.id==='doseon-prime'&&alive(u));
  // Do not blame a pilot's loadout for a timed objective or a lost escort.
  let note='';
  if(killed){
    const impact=run.lossTape?.impact,predicted=run.lossTape?.forecast;
    if(predicted&&run.time-predicted.at<6)
      note=(predicted.type==='boost'?'같은 쪽 QB':'연속 횡이동')+' 예측 피격 · 반대로 회피';
    else if(impact&&run.time-impact.at<6)
      note='최대 피격 '+impact.bearing+' · 당시 EN '+number(impact.en);
    else if(connected)note='대행기 '+links+'기 연결 · 도선 피해 65% 감소';
    else if(trace?.stagger>0&&trace.stagger>=trace.loss*.5)note='자세 붕괴 중 '+ap(trace.stagger)+' 손실';
    else if(diagnosis)note=diagnosis;
    else if(run.actor.repair>0)note='리페어 키트 '+run.actor.repair+'개 미사용';
    else if(trace?.loss)note='직전 6초 동안 '+ap(trace.loss)+' 손실';
    if(note)rows.push(line('전투 분석',note));
    if(lesson&&!connected)rows.push(line('추천 훈련',lesson));
  }
  const combat=[...report.details.slice(0,-1),...attacks,...facts,report.details.at(-1)].filter(Boolean);
  const payout=[line('보수','0 CR')];
  // Keep both board columns short. Desktop expands the same facts into a time strip.
  if(trace){
    payout.unshift(line('직전 6초 손실',ap(trace.loss)));
    if(attacks[0])payout.unshift(line('최다 피해 · '+attacks[0].label,attacks[0].value));
  }
  return {trace,review:rows.filter(Boolean),combat,payout};
}

