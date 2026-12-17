import {displayMeters} from '../../engine/space.mjs';
// Site numbers refer to the assembled flight plan, including authored field encounters.
const stops={
  2:[[3,'유리다리 안료 운반대'],[5,'조각정원 동문']],
  3:[[2,'도서관 반납 창구'],[4,'자동 색인탑 책등 승강장']],
  4:[[3,'폐차선 신호반'],[5,'순환로 차단봉 대피대'],[7,'톨게이트 정비 피트'],[9,'방음 터널 대피소'],[10,'급상승 분기점 갓길']],
  5:[[3,'적재선 예인 갑판'],[5,'컨테이너 줄 고정대'],[7,'알파카 우현 보급 데크']],
  6:[[3,'취수정 압력 완충대'],[5,'정산 함대 계류면'],[7,'케이슨 응급 선착장'],[9,'심해 도크 접현대']],
  7:[[3,'냉장차 공회전 칸'],[5,'납품장 하역 홈'],[7,'중계탑 승강기']],
  8:[[3,'연구 포드 검역대'],[4,'심사 직원 휴게 단'],[5,'국경선 검수 계류대']],
  9:[[3,'북측 복제 도크'],[5,'원판 백업 정렬면'],[7,'제0 원판 읽기 헤드']],
  10:[[3,'조명교 축전지 거치대'],[5,'런웨이 무대감독 통로']],
  11:[[3,'동쪽 고개 방풍턱'],[5,'철수선 견인 윈치']],
  12:[[3,'지피 관측소 밧줄 갑판'],[5,'쌍봉 수로 배수구'],[7,'해빙 관측탑 하단'],[8,'해빙 분지 가장자리']],
  13:[[2,'시드 회수 피트'],[4,'합류선 타임칩 피트'],[6,'네 팀 합류 피트'],[8,'결승선 역방향 피트']],
  14:[[3,'절단교 와이어 받침'],[5,'남쪽 수신대 후면'],[7,'심포니 조율 승강대'],[8,'쇼거스 외피 접근대']],
  15:[[3,'알림 회수 수로'],[5,'박수 무대 뒤편'],[7,'안전 헌법교 접안대']],
};
function location(plan,leg,site){
  const [x,z]=site.at,p=leg.points.at(-2),distance=Math.hypot(p[0]-x,p[1]-z)||1;
  const dx=(p[0]-x)/distance,dz=(p[1]-z)/distance;
  for(const ahead of [26,42,58,74])for(const side of [-13,13,0,-27,27]){
    const at=[Math.round(x+dx*ahead-dz*side),Math.round(z+dz*ahead+dx*side)];
    const blocked=plan.cover.some(c=>Math.abs(at[0]-c.at[0])<c.size[0]/2+9&&Math.abs(at[1]-c.at[1])<c.size[1]/2+9&&site.height<c.size[2]+3);
    if(!blocked)return at;
  }
  throw new Error('No protected service pad near '+site.id);
}
export function planFieldSupport(plan,legs){
  const checkpoints=[],services=[],features=[];
  let prior=0;
  for(const [index,name] of stops[plan.episode]){
    const site=plan.sites[index-1],leg=legs[index-1],at=location(plan,leg,site);
    const chainage=Math.round(legs.slice(0,index).reduce((n,l)=>n+l.metres,0)-Math.hypot(at[0]-site.at[0],at[1]-site.at[1]));
    const id=site.id+'-checkpoint';
    checkpoints.push({id,name,beforeWave:site.id,x:at[0],z:at[1],height:site.height,yaw:Math.atan2(site.at[0]-at[0],at[1]-site.at[1]),chainage,gap:chainage-prior});
    services.push({id:site.id+'-service',name,afterCheckpoint:id,x:at[0],z:at[1],height:site.height,radius:9,vertical:7,seconds:1.1,repair:.65,hands:.5,shoulders:.4,kits:1});
    features.push({kind:'deck',name,polygon:[[-11,-11],[11,-11],[11,11],[-11,11]].map(([x,z])=>[at[0]+x,at[1]+z]),effect:Math.round(displayMeters(site.height))+'m 높이의 긴급 정비 갑판. 체크포인트를 기록한 뒤 한 번 접안할 수 있다.'});
    prior=chainage;
  }
  return {...plan,checkpoints,services,features:[...plan.features,...features]};
}

