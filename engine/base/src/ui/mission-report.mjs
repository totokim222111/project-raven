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
    stationLine('귀환 AP',creditNumber(run.actor.hp)+' / '+creditNumber(run.actor.maxHp)),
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

export function reportMarkup(report){
  const rows=lines=>lines.map(({label,value})=>'<div class="result-row"><span>'+escape(label)+'</span><b>'+escape(value)+'</b></div>').join('');
  return '<div class="report-picture"><img src="'+escape(report.image)+'" alt=""><span>'+escape(report.stageTitle)+'</span></div>'+
    '<div class="report-ledger">'+rows(report.summary)+'</div>'+
    '<p class="report-channel">'+escape(report.message)+'</p><details class="report-detail"><summary>전투·보수 상세</summary>'+
    rows(report.details)+report.steps.map(step=>'<div class="result-row"><span>'+escape(step.label)+'</span><b>'+(step.state==='done'?'완료':'미완료')+'</b></div>').join('')+'</details>';
}
