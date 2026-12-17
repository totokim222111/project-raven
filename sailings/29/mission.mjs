import {passage} from '../deep-water.mjs';

// Keep the three beats readable. Evading across the final aim line earns
// the longer opening. Ordinary stagger and recovery still work independently.
const questions={
  reply:'fb',volley:'mythos',
  update(r,s){
    const u=r.units.find(v=>v.type==='mythos'&&v.hp>0);
    if(!u)return;
    const cast=u.duelCombat?.attack;
    if(cast?.signature&&cast.index===2&&r.actor.qb>0){
      const a=r.actor,dx=a.x-cast.point.x,dz=a.z-cast.point.z;
      if(Math.abs(dx*Math.cos(cast.yaw)+dz*Math.sin(cast.yaw))>6)u.outread=true;
    }
    if(!cast&&u.outread){
      u.outread=false;
      if(u.bossOpeningUntil>r.time)u.answerUntil=r.time+2.1;
    }
  },
  hint(r){
    const u=r.units.find(v=>v.type==='mythos'&&v.hp>0),cast=u?.duelCombat?.attack;
    if(u?.answerUntil>r.time)return {text:'사선 이탈　·　반격 '+(u.answerUntil-r.time).toFixed(1)+'초',color:'#82f4e2'};
    if(!cast?.signature)return null;
    return {text:'세 개의 질문　'+(cast.index+1)+' / 3　·　'+(cast.index===2?'측면 QB':'조준 중'),color:'#ffcb86'};
  },
  adjust(r,u,amount,hit){
    if(hit?.by!=='player'||u.type!=='mythos')return amount;
    const answer=u.answerUntil>r.time,open=u.stagger>0||u.bossOpeningUntil>r.time;
    if(!open&&!answer)hit.impact*=.52;
    return amount*(answer?.74:open?.30:u.duelCombat?.attack?.signature?.033:.069);
  }
};

export const operation=d=>passage(d,(p,{tap,battle,watch,dock,end})=>p==='t'?[battle('회수 고리 분리',['emitter','emitter','battery','drone','drone'],null,['jepa']),
  dock(),battle('도선 코어 정지',['prime'],'b',['astra'],{resonance:'tc'}),end('d')]:p==='s'?[
  battle('초기화 중계기 파괴',['battery','emitter','emitter','bulwark']),tap(5,'회색 단추 접속'),
  watch('회로 출력 유지',105,[[0,15]],'b'),tap(4,'외해 문 개방'),end('c')]:[
  battle('클로드 · 최종 신뢰 시험',['mythos'],null,[],questions),end('c')]);
