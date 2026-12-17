export const pauseChoices=[
  ['resume','전투 재개'],['settings','설정　 A'],['help','조작표　 X'],['dock','격납고　 B'],['exit','VR 종료　 Y']
];
export const cockpitSettings=[
  {key:'quality',label:'렌더링 품질',values:['auto','high','low'],labels:['자동','높음','경량']},
  {key:'optics',label:'카메라 빛 번짐',values:['soft','standard','bold'],labels:['은은하게','표준','강하게']},
  {key:'muted',label:'음향',values:[false,true],labels:['켜짐','꺼짐']},
  {key:'haptics',label:'피격·타격 진동',values:[true,false],labels:['켜짐','꺼짐']},
  {key:'vrCloseTurn',label:'VR 근접 하드록 회전',values:['direct','gentle'],labels:['중앙 고정','완만하게']}
];
export function cockpitOptionRows(screen,cursor,profile,flightReadout=''){
  if(screen==='help')return ['콕핏 조작표','왼 스틱 이동 · L3 돌입　 /　 오른 스틱 조준 · R3 록',
    '트리거 손 무장　 /　 그립 어깨 무장','A 상승 · B 회피　 /　 X 수리 · Y 짧게 활주',
    '왼손 ≡ 메뉴 · Y 0.6초 또는 양 스틱 함께 누르기','트리거 또는 B · 뒤로'];
  const pause=screen==='pause';
  const rows=pause?pauseChoices.map(([,label])=>label):cockpitSettings.map(s=>
    s.label+'　 ‹ '+s.labels[s.values.indexOf(profile[s.key])]+' ›');
  return [pause?'작전 일시정지':'설정',...rows.map((row,i)=>(i===cursor?'› ':'  ')+row),
    ...(!pause&&flightReadout?[flightReadout]:[]),
    pause?'왼 스틱 ↑↓ 선택 · 트리거 결정':'왼 스틱 ↑↓ 선택 · ←→ 또는 트리거 변경 · B / 왼 그립 뒤로'];
}
export function changeCockpitSetting(profile,index,direction){
  const {key,values}=cockpitSettings[index],n=values.length;
  return [key,values[(values.indexOf(profile[key])+direction+n)%n]];
}
