import {passage} from '../deep-water.mjs';

export const operation=d=>passage(d,(p,{tap,watch,escort,end})=>p==='s'?[tap(6,'구명정 봉인 해제'),escort('b'),tap(4,'탑승 인원 확인'),end('c')]:p==='t'?[
  watch('합동 도크 방어',180,[[-26,-18],[26,-18]],null,{chatter:'tb',allies:['astra','llama','neon']}),
  tap(4,'정전 협정 전송'),end('c')]:[
  tap(5,'상행 운전 시작'),watch('승강기 모터 방어',150,[[0,-44]],null,{chatter:'fb',allies:['grok']}),end('c')]);
