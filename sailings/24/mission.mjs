import {passage} from '../deep-water.mjs';

export const operation=d=>passage(d,(p,{tap,battle,watch,escort,end})=>p==='s'?[escort('b'),tap(4,'남측 방파제 개방'),end('c')]:p==='t'?[
  tap(0,'좌현 접현교 접속'),tap(1,'우현 접현교 접속'),
  watch('두 척 동시 접안 유지',110,[[-35,-30],[35,-30]],'b',{allies:['neon','llama']}),tap(4,'합동 입항 승인'),end('c')
]:[battle('잔류 편대 격퇴',['spam','bulwark','drone','drone']),
   watch('북측 교두보 방어',105,[[0,-41]],'b'),end('c')]);
