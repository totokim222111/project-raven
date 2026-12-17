import {passage} from '../deep-water.mjs';

// An access key survives a sortie restart in the checkpoint ledger. The key
// breaks one half of the link. The other half depends on a living partner.
const unlocked=r=>r.zones.has('customs-starboard')?'qwen':'deep';
const pair=u=>u.type==='deep'||u.type==='qwen';
const active=u=>pair(u)&&u.hp>0&&!u.departed;
const exposed=(r,u)=>u.stagger>0||u.bossOpeningUntil>r.time;
const crossing={
  formation:['deep','qwen'],
  mark(r,s,u){
    if(!active(u))return;
    if(unlocked(r)===u.type||exposed(r,u)||!r.units.some(v=>v!==u&&active(v)&&!exposed(r,v)))
      return {color:0x76efde,height:13};
    return {color:0xf6a54e,height:14};
  },
  adjust(r,u,value,info){
    if(!active(u)||info.by!=='player'||exposed(r,u))return value;
    const partner=r.units.find(v=>v!==u&&active(v));
    if(!partner||exposed(r,partner))return value;
    if(unlocked(r)===u.type)return value;
    info.impact*=.58;
    return value*.32;
  },
  hint(r){
    const live=r.units.filter(active);
    if(live.length===1)return {text:'연동 해제　·　'+(live[0].type==='deep'?'딥시크':'퀜')+' 단독 기동',color:'#b5e0ef'};
    if(live.some(u=>exposed(r,u)))return {text:'연동 차단　·　두 기 모두 노출',color:'#76efde'};
    return {text:(unlocked(r)==='deep'?'딥시크':'퀜')+' 보호 회선 차단　·　청록 표식 우선',color:'#76efde'};
  }
};

// Commissioning tests: one opponent gates the firing line with a triple
// lance, the next crosses the last shot axis and leaves a fan behind it.
function exam(type){
  const neon=type==='neon';
  return {volley:type,
    update(r,s){
      const u=r.units.find(v=>v.type===type&&v.hp>0&&!v.inbound);
      if(!u)return;
      const cast=u.duelCombat?.attack;
      if(!u.crossed&&neon){
        u.crossed=true;
        const a=r.actor,side=a.x<0?-1:1;
        u.flight.side=side;u.vx=side*45;u.vz=16;u.vy=14;
        r.emit('enemyBoost',{id:u.id,pos:{x:u.x,y:u.y+u.center,z:u.z},dx:side,dz:.35});
      }
      if(!cast?.signature)return;
      if(neon)u.flight.side=r.actor.x>u.x?1:-1;
      if(r.time>=cast.tracksUntil&&(!neon?cast.index===2:true)){
        const dx=r.actor.x-cast.point.x,dz=r.actor.z-cast.point.z;
        if(Math.abs(dx*Math.cos(cast.yaw)+dz*Math.sin(cast.yaw))>6||neon&&Math.abs(r.actor.y+r.actor.center-cast.point.y)>5)u.replyUntil=r.time+1.74;
      }
    },
    adjust(r,u,value,hit){
      if(u.type!==type||hit?.by!=='player')return value;
      const open=exposed(r,u),reply=u.replyUntil>r.time;
      if(!open&&!reply)hit.impact*=neon?.53:.62;
      return value*(reply?.72:open?(neon?.37:.39):u.duelCombat?.attack?.signature?.05:neon?.087:.092);
    },
    hint(r){
      const u=r.units.find(v=>v.type===type&&v.hp>0&&!v.inbound);
      if(!u)return null;
      const cast=u.duelCombat?.attack;
      if(u.replyUntil>r.time)return {text:'사선 이탈　·　반격',color:'#82f4e2'};
      if(cast?.signature)return {text:neon?'잔광　·　화망 위로 상승':'관통광　'+(cast.index+1)+' / 3　·　측면 회피',color:'#ffbd84'};
      return null;
    }};
}
export const operation=d=>passage(d,(p,{tap,fork,battle,dock,end})=>p==='t'?[
  battle('미토스의 신뢰 시험',['mythos'],null,[],exam('mythos')),tap(2,'첫 접근키 인수'),
  battle('네온의 신뢰 시험',['neon'],'b',[],exam('neon')),tap(3,'두 번째 접근키 인수'),end('c')]:p==='s'?[
  battle('검문 포대 돌파',['battery','battery','keeper','cutter']),
  tap(0,'공개키 수송 열차의 선로 전환'),
  battle('선로 위의 수색 편대 격퇴',['marshal','keeper','cutter','cutter']),
  tap(3,'검표 기록을 빈 열차로 이전'),
  battle('북부 세관 분기기 확보',['battery','keeper','marshal','cutter']),
  tap(2,'북부 세관 인가'),dock(),
  battle('미토스의 검표 통과',['mythos'],'b'),end('c')]:[
  battle('회랑 돌파',['marshal','keeper','cutter','cutter']),
  fork('customs','봉쇄를 풀 회선 선택',[0,'딥시크 회선 차단'],[1,'퀜 회선 차단']),
  battle('세관 증원 편대 요격',['keeper','cutter','marshal','keeper','cutter']),
  tap(2,'세관의 봉인 기록 대조'),
  battle('심사실 앞 마지막 검문선 돌파',['marshal','marshal','keeper','cutter']),
  tap(3,'역위상 신호 송신'),dock(),
  battle('딥시크와 퀜 제압',['deep','qwen'],'b',[],crossing),end('c')]);

