import {passage} from '../deep-water.mjs';

// JEPA commits to the last firing lane. A crossfire or a pass across the
// prediction line breaks the forecast without an AP threshold or a timer.
function predict(r,u,amount,info){
  if(u.type!=='jepa'||info?.by!=='player')return amount;
  const angle=Math.atan2(r.actor.x-u.x,r.actor.z-u.z);
  if(u.readAngle==null||r.time-u.lastSample>2.8)u.readAngle=angle;
  u.lastSample=r.time;
  if(Math.cos(angle-u.readAngle)<.54){
    u.readAngle=angle;
    u.blindUntil=r.time+1.48;
  }
  const blind=u.blindUntil>r.time;
  return amount*(blind?.54:u.stagger>0?.31:u.bossOpeningUntil>r.time?.19:.074);
}
function forecast(r){
  const u=r.units.find(v=>v.type==='jepa'&&v.hp>0);
  if(!u||u.inbound)return null;
  if(u.blindUntil>r.time)return {text:'예측 이탈　·　공명 집중',color:'#82f4e2'};
  return {text:'제파가 사선을 읽는 중　·　측면으로 이동',color:'#ffcb86'};
}
export const operation=d=>passage(d,(p,{tap,fork,battle,end})=>[
  battle('예측 드론 제거',['drone','drone','spam','spam']),
  fork('lead','먼저 연결할 공명기 선택',[0,'네온과 포대 돌파'],[1,'미토스와 편대 추격'],'b'),
  battle('네온 지원 · 좌현의 예측 포대 해체',['battery','battery','bulwark','drone'],null,['neon'],{
    skip:(r,s)=>s.log.lead==='starboard'
  }),
  battle('미토스 지원 · 우현의 복제 편대 추격',['bulwark','spam','drone','spam','drone'],null,['mythos'],{
    skip:(r,s)=>s.log.lead!=='starboard'
  }),
  tap(3,'두 번째 공명 · 회송 단말기 연결','c'),
  battle('공명 장벽을 잇는 위상 고리 파괴',['emitter','emitter','battery','drone','bulwark'],null,['mythos','neon']),
  tap(2,'아스트라 · 마지막 위상 정렬','d'),
  battle('예측 장벽 해제 · 제파 제압',['jepa'],null,['astra','mythos','neon'],{adjust:predict,hint:forecast,volley:'jepa'}),
  end('e')
]);
