import {missionChecklist} from '../engine/mission-checklist.mjs';

export const creditNumber=n=>Math.round(n).toLocaleString('ko-KR');
export const missionTime=s=>String(Math.floor(s/60)).padStart(2,'0')+':'+String(Math.floor(s%60)).padStart(2,'0');
export const stationLine=(label,value)=>({label,value:String(value)});
const credits=n=>creditNumber(n)+' C';
const escape=text=>String(text).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

export function sortieReport(run,priorBest,ending){
  const stage=run.stage,won=run.status==='won',elapsed=run.time+run.retryTime;
  const steps=missionChecklist(run),tasks=stage.waves.filter(w=>w.task).length;
  const packet=won?run.comms?.current:null;
  const talk=packet&&(packet.key==='clear'||packet.key==='clear-story')?[packet.speaker,packet.text]:won?stage.radio.clear:null;
  const message=talk?talk[0]+'　'+talk[1]:run.reason;
  const best=won?Math.min(priorBest??elapsed,elapsed):priorBest;
  const summary=[
    stationLine('작전 시간',missionTime(elapsed)),
    stationLine('작전 목표',steps.filter(s=>s.state==='done').length+' / '+steps.length),
    stationLine('적 격파',run.kills+'기 · 초계 '+run.patrolKills+'기'),
    stationLine('귀환 AP',creditNumber(run.completedAP??run.actor.hp)+' / '+creditNumber(run.actor.maxHp)),
    stationLine('획득 크레딧',credits(won?run.reward:0))
  ];
  if(!won)summary[3].label='종료 AP';
  const details=[
    ...(tasks?[stationLine('조사·회수',run.completedTasks.size+' / '+tasks)]:[]),
    stationLine('가한 피해 · 스태거',creditNumber(run.stats.damage)+' · '+run.stats.stagger+'회'),
    ...(won?[stationLine('기본 보수',credits(run.payout.base)),stationLine('격파 보수',credits(run.payout.bounty)),stationLine('선택 목표 보수',credits(run.payout.relic))]:[]),
    stationLine('작전 최단 기록',best==null?'기록 없음':missionTime(best)+(won&&priorBest!=null&&elapsed<priorBest?' · 갱신':''))
  ];
  return {id:run.runId,episode:stage.episode,stageTitle:stage.title,frameId:run.frame.id,won,
    title:ending?.title??(won?stage.victory:'작전 실패'),message,image:ending?'./assets/campaign/'+ending.art+'.webp':'./assets/stage-test/'+String(stage.episode).padStart(2,'0')+'.webp',
    summary,details,steps};
}

export function settlementFrame(settlement,seconds){
  if(!settlement?.reveal)return settlement;
  const {payout,review,combat,grade,banners}=settlement;
  const position=Math.min(1,Math.max(0,(seconds-.55)/2.45));
  const final=seconds>=5.4;
  const roll=(row,index)=>{
    if(final)return row;
    const phase=Math.min(1,Math.max(0,(position-index*.075)/.55));
    return {...row,value:row.value.replace(/\d[\d,]*/g,n=>creditNumber(Number(n.replaceAll(',',''))*(1-(1-phase)**2)))};
  };
  return {...settlement,combat,review,payout:payout.map(roll),grade:seconds>=3?grade:null,
    stamp:Math.min(1,Math.max(0,(seconds-3)/.4)),banners:banners.slice(0,seconds>=3.4?1+Math.floor((seconds-3.4)/.5):0),final};
}

export function reportMarkup(report){
  const rows=lines=>lines.map(({label,value})=>'<div class="result-row'+(label==='획득 크레딧'?' report-earned':'')+
    (label.includes('비')&&value.includes('−')?' report-debit':'')+'"><span>'+escape(label)+'</span><b>'+escape(value)+'</b></div>').join('');
  const picture='<div class="report-picture"><img src="'+escape(report.image)+'" alt=""><span>'+escape(report.stageTitle)+'</span></div>';
  const steps=report.steps.map(step=>stationLine(step.label,step.state==='done'?'완료':'미완료'));
  if(report.settlement){
    const {payout,review,combat,grade,banners,ratings,reveal}=report.settlement;
    if(reveal)return picture+'<div class="report-columns raven-settlement report-detail"><section class="report-ledger"><h3>작전 기록</h3>'+
      (grade?'<div class="report-stamp" aria-label="등급">'+escape(grade)+'</div>':'')+
      rows(review.filter(row=>row.label!=='평가'&&row.label!=='해금'))+
      '<div class="report-ratings">'+(ratings??[]).map(({label,value})=>'<label>'+escape(label)+'<meter min="0" max="1" value="'+
        (Number.isFinite(value)?value:0)+'"></meter></label>').join('')+'</div>'+
      (combat.length||steps.length?'<details><summary>전투 기록</summary>'+rows([...combat,...steps])+'</details>':'')+'</section>'+
      '<section class="report-payout"><h3>보수 내역</h3><div class="report-roll">'+rows(payout)+'</div>'+
      '<div class="report-banners">'+banners.map(value=>'<div>'+escape(value)+'</div>').join('')+'</div></section></div>'+
      (report.message?'<p class="report-channel">'+escape(report.message)+'</p>':'');
    const trace=report.settlement.trace,peak=trace?Math.max(1,...trace.bins.map(bin=>bin.loss)):1;
    const history=trace?'<div class="loss-strip" aria-label="피격 전 6초간 초당 AP 손실">'+
      trace.bins.map((bin,i)=>'<span title="'+(6-i)+'초 전"><i style="height:'+Math.round(36*bin.loss/peak)+'px"></i>'+
      (bin.loss?Math.round(bin.loss).toLocaleString('ko-KR'):'·')+'</span>').join('')+
      '</div><div class="loss-time"><span>6초 전</span><span>임무 종료</span></div>':'';
    return picture+'<div class="report-columns"><section class="report-detail"><h3>'+(trace?'피격 기록':'보수 내역')+'</h3>'+rows(payout)+history+
      '<details><summary>전투 기록</summary>'+rows([...combat,...steps])+'</details></section>'+
      '<section class="report-ledger"><h3>작전 기록</h3>'+rows(review)+'</section></div>'+
      '<p class="report-channel">'+escape(report.message)+'</p>';
  }
  return picture+
    '<div class="report-ledger">'+rows(report.summary)+'</div>'+
    '<p class="report-channel">'+escape(report.message)+'</p><details class="report-detail"><summary>전투·보수 상세</summary>'+
    rows(report.details)+rows(steps)+'</details>';
}
