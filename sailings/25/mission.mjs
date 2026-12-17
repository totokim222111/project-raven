import {passage} from '../deep-water.mjs';
import {gap} from '../routing.mjs';
import {center,displayMeters} from '../../engine/space.mjs';

const amber={color:0xffb04c,height:16},open={color:0x71fbe5,height:11};
const live=u=>u&&u.hp>0&&!u.departed;
const active=(r,type)=>r.units.filter(u=>u.type===type&&live(u));
const count=t=>Math.max(0,Math.ceil(t))+'초';

// The keys travel with the two inspectors. Carrying the rail current
// opens one chassis and shields the other. The last survivor stays open.
function keys(r,s){
  const pair=active(r,'inspector');
  if(pair.length<2)return pair[0];
  return pair[(Math.floor(s.elapsed/9)+(r.zones.has('feeder-starboard')?1:0))%2];
}
const inspectors={
  mark(r,s,u){if(u.type==='inspector')return u===keys(r,s)?open:amber;},
  adjust(r,u,value,info){
    if(u.type!=='inspector'||info.by!=='player')return value;
    return value*(u===keys(r,r.route)?1.45:.23);
  },
  hint(r,s){
    const n=active(r,'inspector').length;
    if(!n)return null;
    return {text:n===1?'열쇠 1 / 2　·　남은 검표원 노출':'청록 검표원 노출　·　전력 교대 '+count(9-s.elapsed%9),color:'#91f8de'};
  }
};

// The distress signal can be isolated by entering each transmitter's near field.
const rescue={
  mark(r,s,u){if(u.type==='emitter')return gap(r.actor,u)<=32?open:amber;},
  adjust(r,u,value,info){
    if(u.type!=='emitter'||info.by!=='player')return value;
    return value*(gap(r.actor,u)<=32?1.6:.16);
  },
  hint(r){
    const left=active(r,'emitter');
    if(!left.length)return null;
    const d=Math.min(...left.map(u=>gap(r.actor,u)));
    return {text:'방해기 '+left.length+'기　·　'+(d>32?displayMeters(32)+' m 안으로 접근':'근접 신호 분리 · 방해기 노출'),color:d>32?'#ffbd6a':'#91f8de'};
  }
};

// The observer commits to an extrapolated point. A change of direction
// after the forecast opens its casing. No live input is read after lock.
const forecast={
  update(r,s){
    const u=active(r,'observer')[0];
    if(!u||u.inbound||u.untargetable||r.time<(s.nextRead??0))return;
    const a=r.actor,p=center(a);
    if(!s.forecast){
      if(!r.visible(u,a))return;
      const v=a.travelVelocity??{x:a.vx,z:a.vz};
      s.forecast={x:p.x+v.x*.9,y:p.y,z:p.z+v.z*.9,at:r.time+1.35};
      return;
    }
    const q=s.forecast;
    if(r.time<q.at)return;
    const origin=center(u),length=Math.max(.01,Math.hypot(q.x-origin.x,q.y-origin.y,q.z-origin.z));
    const dir={x:(q.x-origin.x)/length,y:(q.y-origin.y)/length,z:(q.z-origin.z)/length};
    const h=r.trace(origin,q,[a],1.6,'enemy');
    r.emit('enemyRay',{id:u.id,pos:origin,end:h.pos,hit:!!h.body,dir,diameter:1.8});
    if(h.body)r.hit(a,1150,340,'enemy',h.pos,1,'beam',origin,null,u.id);
    else if(gap(q,p)>6||Math.abs(q.y-p.y)>6)s.outlierUntil=r.time+5.4;
    s.forecast=null;s.nextRead=r.time+6.1;
  },
  adjust(r,u,value,info){
    return u.type==='observer'&&info.by==='player'?value*(r.route.outlierUntil>r.time?1.75:.24):value;
  },
  mark(r,s,u){if(u.type==='observer')return s.outlierUntil>r.time?open:amber;},
  hint(r,s){
    if(!active(r,'observer').length)return null;
    if(s.outlierUntil>r.time)return {text:'미등록 항적　·　관측기 노출 '+count(s.outlierUntil-r.time),color:'#91f8de'};
    if(s.forecast)return {text:'항적 예측 완료　·　진로 변경',color:'#ff9058'};
    return {text:'관측기 추적 중',color:'#ffd194'};
  }
};

export const operation=d=>passage(d,(p,{tap,fork,battle,chase,end})=>p==='s'?[
  tap(0,'점멸 신호 수집',null,75),tap(2,'두 번째 신호 포착','b'),tap(4,'구난 좌표 대조'),
  battle('불법 수색대 저지',['keeper','cutter','marshal','cutter']),
  tap(1,'조난 신호에서 수색대 호출부호 제거'),
  battle('응답을 가로채는 편대 요격',['keeper','cutter','marshal','keeper']),
  battle('조난 주파수 분리',['emitter','emitter','emitter','bulwark','spam'],null,[],rescue),
  tap(3,'구난 좌표 송신'),end('c')]:p==='t'?[
  tap(1,'첫 관측 중지'),tap(2,'두 번째 관측 중지','b'),chase(),
  tap(0,'회송 관제정의 항적 복원'),
  battle('먼저 도착한 정박 요청 방어',['marshal','keeper','keeper','cutter']),
  tap(3,'정박 요청에 붙은 예측 시각 추출'),
  battle('관측기의 예측에서 이탈',['observer','spam','drone','drone'],null,[],forecast),
  tap(4,'미등록 승객 조회'),end('c')]:[
  tap(6,'시동 접점 연결'),battle('레일 위의 방해기 요격',['keeper','cutter','keeper']),
  fork('feeder','먼저 전력을 끊을 레일 선택',[0,'좌현 검표원 노출'],[1,'우현 검표원 노출'],'b'),
  battle('주축 전력선 확보',['keeper','marshal','cutter','keeper']),
  tap(2,'비상 분전반으로 전력 우회'),
  battle('차단 편대 격퇴',['bulwark','bulwark','keeper','cutter','cutter']),
  tap(3,'가속 레일의 보조 차단기 해제'),
  battle('검표원의 열쇠 두 개 회수',['inspector','inspector','cutter','cutter'],null,[],inspectors),
  tap(4,'승강기 가속'),end('c')]);
