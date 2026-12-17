import {interception} from '../closed-loop.mjs';
import {passage} from '../deep-water.mjs';

function screen(type){
  return {volley:type,adjust(r,u,amount,hit){
    if(hit?.by!=='player'||u.type!==type)return amount;
    const open=u.stagger>0||u.bossOpeningUntil>r.time;
    if(!open)hit.impact*=.66;
    return amount*(open?.34:u.duelCombat?.attack?.signature?.044:.10);
  }};
}
const bridge={
  volley:'llama',formation:['flagship','llama'],
  hint(r,s){
    const hull=s.log.breach==='port';
    return {text:hull?'추진로 개방　·　함교 노출':'호위망 분리　·　라마 노출',color:'#b5e0ef'};
  },
  adjust(r,u,amount,hit){
    if(hit?.by!=='player'||!['llama','flagship'].includes(u.type))return amount;
    const exposed=(u.type==='flagship')===(r.route.log.breach==='port');
    const linked=r.units.some(v=>v.type===(u.type==='flagship'?'llama':'flagship')&&v.hp>0&&!v.departed);
    const open=u.stagger>0||u.bossOpeningUntil>r.time;
    return amount*(open?.44:linked&&!exposed?.043:exposed?.23:.125);
  }
};
export const operation=d=>passage(d,(p,{tap,fork,battle,chase,dock,end})=>p==='t'?[tap(0,'폐선의 항적 읽기'),tap(2,'전임자 유류품 대조','b'),chase(),tap(4,'지하 도크 강하 승인','c'),
  battle('공석 · 머리 또는 코어 파괴',['castCore','castHead'],null,[],{cast:true}),
  interception(),dock(),battle('아스트라 6.3 · 봉쇄 돌파',['astral']),end('g')]:p==='s'?[
  battle('제14 등대 포대 3기 파괴',['battery','battery','battery','spam','drone']),dock(),
  battle('네온과 그록 최종 저지',['neon','grok'],'b',[],screen('neon')),end('c')]:[
  battle('기함 호위 엑사원 격퇴',['exa','drone','spam'],null,[],screen('exa')),dock(),
  battle('본함의 추진기 두 기 파괴',['emitter','emitter','drone','drone'],'b'),
  fork('breach','본함 진입로 선택',[0,'함교 측면 개방'],[1,'라마 호위망 차단']),
  battle('라마 본함 함교 정지',['flagship','llama'],null,[],bridge),end('c')]);
