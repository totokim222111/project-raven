import {verdict} from '../render/xr-trial.mjs';

const num=(n,places=1)=>Number.isFinite(n)?n.toFixed(places):'—';
const ms=t=>num(t.n?t.total/t.n:null)+'/'+num(t.n?t.max:null);
const ratio=r=>r.leftOnly?'∞':num(r.ratio,2);
const uploads=(r,side)=>Object.entries(r.calls).reduce((n,[p,c])=>n+(p.endsWith('/'+side)?(c.bufferData??0)+(c.bufferSubData??0):0),0);
export function summary(report){
  const rows=report.rows,good=rows.filter(r=>r.answer==='없음').map(r=>r.id);
  const hints=what=>rows.filter(r=>verdict(r).startsWith(what)).map(r=>r.id).join(', ')||'—';
  return [report.status==='done'?'진단 완료':'진단 진행 기록',rows.filter(r=>r.complete).length+' / 15개 구성 완료',
    '떨림 없음　'+(good.join(', ')||'—'),'앱 렌더 단서　'+hints('앱'),'컴포지터 단서　'+hints('컴포지터')].join('\n');
}
export function shortReport(report){
  const s=report.rows.find(r=>r.session)?.session,lines=[summary(report)];
  if(s)lines.push([s.gpu,s.rate?s.rate+' Hz':'Hz 미제공',s.layer,'IPD '+s.ipdMm+' mm',
    ...s.eyes.map(e=>e.eye+' '+e.viewport.slice(2).join('×')+' '+e.fov.join('/')+'°'),
    '버퍼 '+s.framebuffer.join('×'),'깊이 '+(s.depthFormat??'미제공')+' / 로컬 '+s.localDepthBits+' bit',
    'GL '+s.extensions.join(',')].join(' · '));
  lines.push('구성 응답 | 좌/우 분산비 | 관찰 평균/최대 ms · 누락 | 렌더 최대 · 중간GL · 버퍼 좌/우 | 레이어/깊이무시/표본/포비에이션');
  for(const r of report.rows){
    const s=r.session;
    lines.push(r.id+' '+(r.answer??'미응답')+' | '+ratio(r)+' | '+ms(r.observed)+' · '+r.observed.missed+
      ' | '+r.maxRenders+' · '+r.midGL+' · '+uploads(r,'L')+'/'+uploads(r,'R')+' | '+(s?[s.layer,s.ignoreDepthValues,s.samples,s.foveation??'—'].join('/'):'—'));
  }
  return lines.join('\n');
}
export function showTrialReport(parent,report,apply){
  if(!report?.rows.length)return;
  const el=(tag,content,owner=parent)=>{const node=document.createElement(tag);node.textContent=content;owner.append(node);return node;};
  const section=el('section','');section.className='xr-trial-report';
  el('pre',summary(report),section);
  const copy=el('button','결과 복사',section);copy.type='button';
  copy.onclick=async()=>{
    try{await navigator.clipboard.writeText(shortReport(report));copy.textContent='복사됨';}
    catch{let field=section.querySelector('textarea');if(!field){field=el('textarea','',section);field.readOnly=true;field.setAttribute('aria-label','복사할 진단 결과');}
      field.value=shortReport(report);field.focus();field.select();}
  };
  const winners=report.status==='done'?report.rows.filter(r=>r.answer==='없음'):[];
  if(winners.length)el('p','떨림이 없던 구성을 기본으로 적용할까요?',section);
  for(const r of winners){
    const b=el('button','구성 '+r.id+' 기본 적용',section);
    b.onclick=()=>{apply(r.id);b.textContent='구성 '+r.id+' 저장됨';};
  }
  const wrap=el('div','',section);wrap.className='xr-trial-table';
  const table=el('table','',wrap),head=table.createTHead().insertRow();
  for(const title of ['구성','떨림','좌/우 분산비','평균/최대 ms','누락','렌더 최대','중간 GL','판정'])el('th',title,head);
  for(const r of report.rows){
    const tr=table.insertRow();
    for(const value of [r.id+' '+r.name,r.answer??'미응답',ratio(r),ms(r.observed),r.observed.missed,r.maxRenders,r.midGL,verdict(r)])tr.insertCell().textContent=value;
  }
  const info=el('details','',section);el('summary','눈별 표본과 장치 계측',info);
  for(const r of report.rows){
    const row=el('details','',info);el('summary','구성 '+r.id+' · '+r.name,row);
    el('pre',[
      '표본 '+r.captures+'장 · 연속 '+r.pairs+'쌍',r.readError??'',
      '밝기 변화 분산　'+r.variance.map(v=>num(v)).join(' / '),'가장자리　'+r.edge.map(v=>num(v)).join(' / '),
      '계측 평균/최대　'+ms(r.measured)+' ms · 누락 '+r.measured.missed,
      '렌더 평균　'+num(r.frames?r.renders/r.frames:null,2),
      ...Object.entries(r.calls).map(([p,c])=>p+'　'+Object.entries(c).map(([k,v])=>k+' '+v).join(' · ')),
      JSON.stringify(r.session,null,2)
    ].filter(Boolean).join('\n'),row);
  }
}
