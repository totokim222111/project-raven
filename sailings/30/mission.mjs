import {passage} from '../deep-water.mjs';

export const operation=d=>passage(d,(p,{tap,breathe,end})=>p==='t'?[tap(6,'마지막 표 꺼내기'),breathe('b',4),tap(5,'계류삭 해제'),
  tap(4,'열린 램프 끝에서 기다리기','c'),end('d')]:p==='s'?[tap(6,'계류 장치 풀기'),tap(4,'출항등 켜기','b'),end('c')]:[
  tap(5,'운항자석 확인'),tap(4,'승계표 발권','b'),end('c')]);
