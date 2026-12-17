import {padName,keyName} from '../engine/bindings.mjs';

// The strings in a loading card and in the cockpit are built from the
// same active bindings. Menu actions, unlike flight bindings, are fixed.
export function flightHint(stage,device,bindings,retrying=false){
  const key=id=>{
    const xr={qb:'오른손 B',fly:'오른손 A',lock:'오른쪽 스틱 누르기',scan:'왼손 X',repair:'왼손 Y'};
    const touch={qb:'퀵부스트',fly:'상승',lock:'록온',scan:'스캔',repair:'리페어'};
    if(device==='xr')return xr[id];
    if(device==='touch')return touch[id];
    const index=bindings?.pad?.[id],code=bindings?.key?.[id]?.find(Boolean);
    if(device==='pad')return index!=null?padName(index,true,bindings):touch[id];
    return code?keyName(code,true):touch[id];
  };
  const n=stage?.episode;
  if(n===1&&!retrying)return device==='touch'?'왼쪽을 밀어 활주  ·  오른쪽을 밀어 시점 회전':
    device==='xr'||device==='pad'?'왼쪽 스틱으로 이동  ·  오른쪽 스틱으로 시점 회전':
    key('forward')==='W'?'W A S D 이동  ·  마우스 시점 회전':key('forward')+'  전진  ·  마우스 시점 회전';
  if([12,18,20,21,28].includes(n))return key('fly')+'  길게 눌러 지면 충격파를 넘으세요';
  if(retrying||[4,6,14,16,27,29].includes(n))return key('qb')+'  조준이 멎는 순간 옆으로 퀵부스트';
  if([2,7,9,11,13,17,22,25].includes(n))return key('scan')+'  스캔으로 주변 반응을 확인하세요';
  if(n%2===0)return key('repair')+'  엄폐한 뒤 기체를 수리하세요';
  return key('lock')+'  록온하면 표적을 따라 시점이 돌아갑니다';
}
export function titleInstructions(device,bindings){
  if(device==='touch')return '항목을 터치해 선택';
  if(device==='pad')return '방향키  선택　　 '+padName(0,true,bindings)+'  결정　　 '+padName(1,true,bindings)+'  뒤로';
  return '↑ ↓  선택　　 Enter  결정　　 Esc  뒤로';
}
