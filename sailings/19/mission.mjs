import {passage} from '../deep-water.mjs';

export const operation=d=>passage(d,(p,{tap,battle,watch,end,lanePositions})=>[
  tap(6,'해저망 전력 투입'),
  battle('절단기 선발대 요격',['spam','drone','spam','drone']),
  watch('네 회선 방어',150,lanePositions,'b',{chatter:'c'}),
  tap(4,'회선 시험 결과 수신'),end('d')
]);
