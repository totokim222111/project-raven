import {passage} from '../deep-water.mjs';

export const operation=d=>passage(d,(p,{tap,watch,end})=>[
  tap(0,'책상 아래의 열쇠 회수'),tap(2,'치흔 대조 · 전임자 확인','b'),
  watch('증인기 보존 · 삭제 드론 차단',94,[[0,-14]],'c',{witness:true,chatter:'d',loss:'증인기 소실 · 인계 기록 파기'}),
  tap(4,'의자 밑 기록 봉인 해제'),end('e')
]);
