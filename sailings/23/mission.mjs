import {passage} from '../deep-water.mjs';

function fleet(p,{chase,tap,fork,battle,escort,end}){
  const frontier=p==='f',wing=frontier?'네온':'딥시크';
  const pair=frontier?['llama','qwen']:['neon','grok'];
  const alone=(r,s)=>s.log.rescue==='starboard';
  const aid=escort();
  const line=frontier?'선단의 항행키 차단':'방벽 안쪽의 수문 개방';
  const support=(r,s)=>alone(r,s)?wing+' · 구난정 호송 중　/　단독 진입':wing+' · 합류　/　구난정 통과';
  return [
    ...(frontier?[battle('함대 방공선 돌파',['bulwark','spam','spam','drone'],null,['neon'])]:
      [chase(),battle('궤도 차단기 해체',['battery','battery','drone'],null,['deep'])]),
    fork('rescue','구난정에 보낼 기체 선택',[0,'직접 호송'],[1,wing+' 파견'],'b'),
    {...aid,skip:alone},
    battle('함대의 추격조를 구난정에서 분리',['spam','bulwark','drone','battery','drone'],null,[],{
      skip:(r,s)=>!alone(r,s),hint:(r,s)=>({text:support(r,s),color:'#ffd195'})
    }),
    tap(frontier?3:2,line),
    battle(frontier?'라마와 퀜 저지':'제미니와 그록 돌파',pair,'c',[],{
      volley:pair[0],formation:[pair[1],pair[0]],
      hint(r,s){
        if(s.elapsed<4)return {text:support(r,s),color:'#b5e0ef'};
        const linked=r.units.filter(u=>pair.includes(u.type)&&u.hp>0&&!u.departed);
        if(linked.length===2)return {text:alone(r,s)?'상호 엄호　·　사격 직후 집중 공격':wing+' 엄호망 교란　·　한 기에 화력 집중',color:'#ffcb86'};
        return null;
      },
      adjust(r,u,amount,info){
        if(info?.by!=='player'||!pair.includes(u.type))return amount;
        const linked=r.units.some(v=>u!==v&&pair.includes(v.type)&&v.hp>0&&!v.departed);
        const open=u.bossOpeningUntil>r.time||u.stagger>0;
        // The pilot covering the lifeboat cannot also disrupt the fleet link.
        const jammed=r.units.some(v=>v.id===(frontier?'wing-neon':'wing-deep')&&v.hp>0&&!v.departed)&&!alone(r,r.route);
        if(!jammed&&!open)info.impact*=.58;
        if(!jammed)return amount*(linked?(open?.21:.046):(open?.32:.083));
        return amount*(linked?(open?.39:.115):(open?.57:.21));
      }
    }),
    end('d')
  ];
}

export const operation=d=>passage(d,(p,tools)=>{
  if(p!=='t')return fleet(p,tools);
  const {tap,battle,watch,end}=tools;
  return [
    tap(0,'관제 기록 추출 1/3',null,85),tap(3,'관제 기록 추출 2/3','b'),tap(4,'명부 0001–0099 추출'),
    battle('명부에 접속한 관측기 분리',['observer','bulwark','spam','drone','drone'],null,['jepa']),
    watch('도선 관제탑 방어',120,[[0,-52]],'c',{allies:['astra','jepa']}),end('d')
  ];
});
