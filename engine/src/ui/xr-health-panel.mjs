import {diagnosticHelp,sessionDiagnosticKeys} from '../render/xr-budget.mjs';

const storageKey='gulf-sortie.xr.health.v1';
export function loadHealth(){
  try{return JSON.parse(localStorage.getItem(storageKey));}catch{return null;}
}
export function saveHealth(summary){
  if(summary?.frames)try{localStorage.setItem(storageKey,JSON.stringify(summary));}catch{}
}
export function healthCaption(summary){
  return summary?summary.code+' · '+summary.seconds+'초 / '+summary.frames+'프레임':'측정 기록 없음';
}
export function healthLines(s){
  if(!s)return [];
  return [
    '간격 최대 '+s.intervalMs.toFixed(1)+' ms · 지연 '+s.delayed+'회 · 추적 손실 '+s.trackingGaps+'회',
    'IPD '+(s.ipdMm?.toFixed(1)??'–')+' mm / 변화 '+s.ipdChangeMm.toFixed(1)+' mm · 회전차 '+(s.angleDeg?.toFixed(2)??'–')+'°',
    '이전 포즈 의심 좌 '+s.staleLeft+' / 우 '+s.staleRight+' · 현재 포즈 불일치 '+s.poseMismatch+'회',
    '렌더 '+s.renderCalls+'회 / 제출 최대 '+s.renders+' · 드로 차이 '+s.unequalDraws+'프레임',
    '눈 전용 물체 최대 좌 '+s.leftOnly+' / 우 '+s.rightOnly+' · 컴파일·링크 '+s.compile+' / 텍스처 '+s.upload,
  ];
}
export function diagnosticOption(key,active,pending){
  const restart=sessionDiagnosticKeys.has(key),waiting=active.has(key)!==pending.has(key);
  return (pending.has(key)?'켜짐':'꺼짐')+(restart?waiting?' · 재입장 대기':' · 재입장':'');
}
export function diagnosticRows({keys,row,pageSize,active,pending,summary}){
  const cursor=Math.floor(row/pageSize)*pageSize;
  return ['VR 진단 · '+healthCaption(summary),...keys.slice(cursor,cursor+pageSize).map((key,i)=>
    (cursor+i===row?'› ':'  ')+(key==='clear'?'진단 모두 끄기':key==='reenter'?'VR 재입장':key+'　'+diagnosticOption(key,active,pending))),
    diagnosticHelp[keys[row]]??'선택을 적용하려면 트리거를 당기세요.',
    '왼 스틱 ↑↓ 선택 · ←→ 페이지 · 트리거 변경 · B 뒤로'];
}
export function addHealthReport(parent,summary){
  if(!summary)return;
  const report=document.createElement('section'),title=document.createElement('h3'),body=document.createElement('p');
  title.textContent=healthCaption(summary);
  body.textContent=healthLines(summary).join('\n');body.style.whiteSpace='pre-line';
  const copy=document.createElement('button');copy.type='button';copy.className='sub-button';copy.textContent='60초 요약 복사';
  copy.onclick=async()=>{
    const value=[title.textContent,...healthLines(summary),JSON.stringify(summary,null,2)].join('\n');
    try{await navigator.clipboard.writeText(value);copy.textContent='복사됨';}
    catch{
      const text=document.createElement('textarea');text.value=value;text.readOnly=true;
      text.setAttribute('aria-label','VR 진단 요약');report.append(text);text.select();
    }
  };
  report.append(title,body,copy);parent.append(report);
}
