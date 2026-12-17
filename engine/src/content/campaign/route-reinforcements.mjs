// Original detachment callsigns and hull IDs also identify saved kills and recorded radio takes.
// A battlefield below brings several detachments onto the same physical firing line.
const formation=(perLeg,stations,action)=>({perLeg,stations,action});
export const reserveOrders={
  2:formation([8,8,8,9],['채광정 운반대','회랑 안료궤도','복원실 리프트'],'천창 쪽 운반함이 열리고 하층 분사기 뒤에서 다음 기체가 떨어진다.'),
  3:formation([15,15,13],['외부 반납선','서가 사이 화차','옥상 색인 레일'],'옆 선로에서 열람 통로로 합류한다. 구조 신호가 울린 서가 앞은 비운다.'),
  4:formation([6,6,6,7,7,6,7,6,7],['역방향 진입로','상층 추월선','정비 갓길'],'낮은 램프의 역주행조를 통과하면 상층 진입로에서 다음 차단조가 합류한다.'),
  5:formation([3,4,4,3,3,3],['마스트 인양줄','예인선 현측','잠수 바지선'],'계류줄에서 갑판 바깥으로 내려와 크레인 그림자를 따라 선회한다.'),
  6:formation([7,8,7,8,7,8,7,8],['외항 경계부표','방조제 배수턱','도크의 배수갑문'],'수면 바로 위의 편대와 상층 엄호기가 다른 부표에서 역방향으로 출발한다. 두 세력의 본대는 본래 교신에서 만난다.'),
  7:formation([4,4,4,4,3,3],['뒷골목 냉장고','옥외 간판선','시장 배차장'],'배송 노선 바깥에서 경호 봇이 교대한다. 배달 드론은 원래 네 기가 정해진 시간표대로 움직인다.'),
  8:formation([7,8,7,7],['세관 봉인차선','검표소 철교','격리 화물선'],'차단기 바깥으로 나와 경사로를 가로막는다. 푸른 연구 포드 안에는 들어가지 않는다.'),
  9:formation([4,4,4,4,4,4],['무광 판독암','외곽 백업 띠','광학 헤드 도크'],'흉부 식별등이 켜진 실물이 송신기 쪽에서 선회한다. 거울 복제상은 고유 기체를 추가하지 않는다.'),
  10:formation([8,7,8,8],['객석 서비스로','점검용 캣워크','무대차 반입구'],'꺼진 조명 뒤에서 한 열씩 들어와 높이를 바꾼다. 다음 열은 앞 열과 다른 쪽으로 퇴장한다.'),
  11:formation([9,9,9,9],['빙벽 풍하측','사면 관측기','결빙 수로턱'],'각 한파가 시작된 뒤 기체들이 바람 그늘에서 나와 고개 측면을 지난다. 180초 철수 신호에 잔존기는 접촉을 끊는다.'),
  12:formation([4,4,3,3,4,4,3],['수로 감시턱','쌍봉 설릉','해빙탑 배수구'],'낮은 배수구와 윗사면을 번갈아 방어한다. 아군 관측탑의 접속면을 비운다.'),
  13:formation([2,2,2,2,2,2,2],['바깥 피트월','계측차 정비로','하층 칸막이'],'실물 계측 큐브가 피트 쪽에서 합류한다. 친선 라이벌과 피코의 지정 드론은 별도로 식별한다.'),
  14:formation([10,11,10,11,10,11,10],['북측 중계잔교','뒤집힌 공급선','붕괴 탑 사면'],'낙하물이 지나간 쪽의 하층 호위와 반대편 상층 호위가 시차를 두고 진입한다. 남쪽 아군 수신대는 비운다.'),
  15:formation([12,12,12,12,12,12],['극장 회수벨트','박수 무대 뒷문','헌법교 외측'],'회수함 밑의 사수 뒤에서 다음 열이 윗조명선을 따라 들어온다. 심연을 넘어 코어로 가는 마지막 길은 고요하다.'),
};

// Key is an authored site or detour number. Distance is measured along its curved approach.
// Screen, pincer and column set the disposition. Armor is a platoon of individually staggerable
// heavy hulls. Escorts arrive with their particular boss. A winter minute belongs to the clock.
const front=(site,along,count,shape='screen')=>({site,along,count,shape});
const flank=(branch,along,count)=>({branch,along,count,shape:'pincer'});
const escort=(site,count)=>front(site,1,count,'escort');
const winter=(site,seconds,count)=>({...front(site,.5,count,'column'),seconds});
export const battlefields={
  2:[front('2',.38,10,'column'),front('3-c1',.45,9),flank(1,.40,12),front('4',.36,8,'pincer')],
  3:[front('2',.33,14,'column'),flank(1,.53,12),front('3',.52,16,'pincer'),escort('4',5)],
  4:[front('2-c1',.48,14,'column'),front('2',.56,16,'pincer'),front('3-c1',.54,5,'armor'),front('3-c2',.67,14,'column'),front('4-c2',.45,15),escort('4',6)],
  5:[front('2-c1',.57,9,'pincer'),front('3-c1',.44,4,'armor'),front('4-c1',.39,9,'column'),escort('4',6)],
  6:[front('2-c1',.45,15,'pincer'),front('2',.61,16),front('3-c1',.36,6,'armor'),flank(2,.61,14),front('4-c1',.52,14,'column'),escort('4',6)],
  7:[front('2-c1',.43,9,'column'),front('3-c1',.51,13,'pincer'),flank(2,.50,8)],
  8:[front('2-c1',.36,14),flank(1,.43,10),front('3',.63,5,'armor'),escort('4',6)],
  9:[front('2-c1',.45,12,'pincer'),flank(1,.67,5),front('3-c1',.66,12,'column'),front('4-c1',.47,3,'armor')],
  10:[front('2',.56,14,'pincer'),flank(2,.42,5),front('3-c1',.51,12,'column'),escort('4',6)],
  11:[winter('2',16,12),winter('3',62,12),winter('4',108,12),winter('5',151,6)],
  12:[front('2-c1',.53,12,'column'),flank(1,.46,6),front('3-c1',.39,4,'armor'),front('5-c1',.58,13,'pincer')],
  13:[front('2-c1',.40,8,'column'),flank(1,.59,6),front('3-c1',.66,10,'pincer')],
  14:[front('2-c1',.46,16,'column'),front('2',.53,16,'pincer'),front('3-c1',.39,15),flank(1,.74,12),front('4-c1',.52,13,'column'),front('4',.62,5,'armor'),escort('5',6)],
  15:[front('2-c1',.44,16,'pincer'),front('2',.52,14,'column'),flank(1,.62,16),front('3-c1',.47,15),escort('3',5),front('4-c1',.64,9,'pincer'),escort('4',5)],
};

export const rosterLabels={ally:'아군',neutral:'비전투',projection:'투영 잔상',delivery:'배송 표적',hazard:'무적 방해기',continuation:'동일 기체의 다음 형태'};
export const activeCombatant=g=>!g.rosterRole&&g.faction!=='ally'&&g.faction!=='neutral';
export function forceRoster(plan){
  const sections=[plan.sites,plan.detours.flatMap(d=>d.activities||[])];
  const excluded={},armed=sections.map(sites=>sites.flatMap(s=>s.groups).reduce((n,g)=>{
    if(activeCombatant(g))return n+g.count;
    const role=g.rosterRole||g.faction;
    excluded[role]=(excluded[role]||0)+g.count;
    return n;
  },0));
  const patrols=plan.patrols||[],roaming=patrols.reduce((n,p)=>n+p.units.length,0);
  const third=sections.flat().flatMap(s=>s.groups).filter(g=>g.faction==='third'&&activeCombatant(g)).reduce((n,g)=>n+g.count,0);
  return {sites:armed[0],branches:armed[1],roaming,patrols:patrols.length,total:armed[0]+armed[1]+roaming,third,excluded};
}
