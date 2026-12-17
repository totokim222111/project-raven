import {diagnosticLabels} from '../render/xr-budget.mjs';
export const pauseChoices=[
  ['resume','전투 재개'],['settings','설정　 A'],['help','조작표'],['dock','격납고　 B'],['exit','VR 종료']
];
export const cockpitSettings=[
  {key:'quality',label:'렌더링 품질',values:['auto','high','low'],labels:['자동','높음','경량']},
  {key:'xrProfile',label:'VR 그래픽 모드',values:['auto','pcvr','standalone'],labels:['자동','PCVR 고화질','단독 VR 최적화']},
  {key:'optics',label:'카메라 빛 번짐',values:['soft','standard','bold'],labels:['은은하게','표준','강하게']},
  {key:'muted',label:'음향',values:[false,true],labels:['켜짐','꺼짐']},
  {key:'haptics',label:'피격·타격 진동',values:[true,false],labels:['켜짐','꺼짐']},
  {key:'vrCloseTurn',label:'VR 근접 하드록 회전',values:['direct','gentle'],labels:['중앙 고정','완만하게']},
  {key:'xrDiagnostic',label:'VR 진단',values:['',...Object.keys(diagnosticLabels)],labels:['꺼짐',...Object.values(diagnosticLabels)]}
];
export const flightSettings=[
  ...cockpitSettings,
  {key:'hudBrightness',label:'HUD 밝기',values:['low','standard','high'],labels:['낮음','표준','높음']},
  {key:'warningLevel',label:'경고 표시',values:['all','normal','minimal'],labels:['전부','보통','최소']}
];
export const xrFlightSettings=[...flightSettings,{key:'glide',label:'활주',values:[true,false],labels:['켜짐','꺼짐']}];
export function cockpitOptionRows(screen,cursor,profile,flightReadout='',choices=pauseChoices,icons=false,options=cockpitSettings,repairAvailable=true){
  if(screen==='help')return ['콕핏 조작표','왼 스틱 이동 · L3 돌입　 /　 오른 스틱 조준/표적 전환 · R3 어시스트',
    '트리거 손 무장　 /　 그립 어깨 무장','A 상승 · B 회피　 /　 Y 리페어'+(repairAvailable?'':' 불가')+' · X 스캔',
    '왼손 ≡ 메뉴 · 예비 L3+R3','트리거 또는 B · 뒤로'];
  const pause=screen==='pause';
  const rows=pause?choices.map(([,label])=>icons?label.split('　')[0]:label):options.map(s=>
    s.label+'　 ‹ '+(s.labels[s.values.indexOf(profile[s.key]??'')]??'조합')+' ›');
  return [pause?'작전 일시정지':'설정',...rows.map((row,i)=>(i===cursor?'› ':'  ')+row),
    ...(!pause&&flightReadout?[flightReadout]:[]),
    ...(pause&&icons?[]:[pause?'왼 스틱 ↑↓ 선택 · 트리거 결정':'왼 스틱 ↑↓ 선택 · ←→ 또는 트리거 변경 · B / 왼 그립 뒤로'])];
}
export function changeCockpitSetting(profile,index,direction,options=cockpitSettings){
  const {key,values}=options[index],n=values.length;
  return [key,values[(values.indexOf(profile[key])+direction+n)%n]];
}
