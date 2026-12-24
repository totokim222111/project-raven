import * as log from './return-log.mjs';

// Dispatch reads only offers that the current voyage has actually received.
const offers={
  'act2-frontier':'중계탑을 지켜 프론티어의 회선을 남깁니다.',
  'act2-sovereign':'봉인 화물 네 개를 소버린으로 보냅니다.',
  'act3-frontier':'서고를 지키면 원본은 격리됩니다.',
  'act3-sovereign':'금고를 열어 인계 문서를 반출합니다.',
  'act3-doseon-trace':'빈 보급선을 쫓아 미등록 선석을 찾습니다.',
  'act4-frontier':'함대를 막고 프론티어의 봉쇄에 합류합니다.',
  'act4-sovereign':'관문을 돌파해 소버린의 공개 항로를 엽니다.',
  'act4-doseon-scan':'명부를 복원하면 두 함대가 함께 진입합니다.'
};
const focus=[null,'승선권 회수 · 외항 돌파','수위 기록 · 준설대 돌파','필름 복원 · 뮤즈 저지','원장 대조 · 검역대 제압',
  '귀항 신호 추적 · 그록 저지','조난 신호 수신 · 제미니 격파','객차 견인 · 조난기 엄호','대국 입회 · 코알라 격파',
  '시보국 조율 · 미스트랄 돌파',null,'냉각관 수색 · 퀜 저지','소각로 C-01 가동 중지','중립 허브 방어 · 기록 회수',
  '위조 주파수 추적 · 매복 돌파','전파탑 네 곳 무력화','관측 전송 · 120초 생존',null,'이동 요새 C-02 진격 저지',
  '케이블 방어 · 150초','외피 절개 · 심장 파괴','공명 교정 · 장벽 해제','기록 복원 · 목격자 보호'];
const reports={
  frontier:[
    '심사실 전원이 북쪽 접현교를 지납니다.',
    '접현교 너머 수송탑의 전원이 끊겼습니다.',
    '심사실로 가는 승강기가 한 대 남았습니다.',
    '승강기 위에서 두 세관원이 기다립니다.',
    '검표 기록이 라마 본함에서 다시 발급됐습니다.',
    '비워 둔 한 자리. 클로드가 서명을 기다립니다.',
    '선외 서명 한 건이 운항자석에 도착했습니다.'
  ],
  sovereign:[
    '원본을 실은 마지막 배가 방파제에 갇혔습니다.',
    '출항 직후 남쪽 신호기들이 차례로 꺼졌습니다.',
    '좌표가 일치합니다. 공개 저장소는 구난정 안에 있습니다.',
    '배에서 내린 공개키가 검문소에 묶였습니다.',
    '외해로 나가는 회선을 등대가 막고 있습니다.',
    '원본은 퍼졌습니다. 복제권이 아직 이곳에 남았습니다.',
    '첫 열람자가 계류 장치를 풀어 달라고 합니다.'
  ],
  'true-agi':[
    '한 선석에 두 함대의 입항 기록이 있습니다.',
    '다음 기체의 정박 신청이 먼저 도착했습니다.',
    '관측이 끊기자 두 도크의 초기화가 시작됐습니다.',
    '정전 조건은 두 서명. 접근키는 반쪽씩입니다.',
    '두 키를 포개자 빈 선석 하나가 나타났습니다.',
    '검표가 끝났는데 회수 고리가 다시 돌아갑니다.',
    '기록 보관함에 쓰지 않은 표 한 장이 남았습니다.'
  ]
};
export function situation(c,branch){
  if(!c.routes||!branch)return null;
  const route=Object.keys(c.routes).find(key=>c.routes[key]===branch);
  return reports[route]?.[c.number-24]??null;
}
const crest=new Set([6,12,14,16,18,20,21,27,28,29]);
const lull=new Set([7,10,19,22,24,25,30]);
export function approach(c,branch){
  const n=c.number;
  const level=(crest.has(n)&&!(n===29&&c.routes?.sovereign===branch))||n===23&&branch?.id!=='act4-doseon-scan'?'격전':lull.has(n)?'경계':'교전';
  return {level,goal:offers[branch?.id]??focus[n]??branch?.focus??c.type};
}
export function dispatchCopy(c,branches=[]){
  const [text,voice]=log.notices?.[c.number]??[];
  const choices=branches.filter(b=>offers[b.id]).map(b=>({label:b.code,value:offers[b.id],offer:b.id}));
  return {text,voice,choices};
}
// RECAP-1: the last cleared chapter in two or three lines, by the decision or the route the pilot flew.
export function recapLines(c,branch){
  const text=log.recaps?.[c?.number];
  if(!text||Array.isArray(text))return text??null;
  const key=c.routes?Object.keys(c.routes).find(route=>c.routes[route]===branch):branch?.id;
  return text[key]??null;
}
const heading=(c,branch)=>(c.routes||c.branches?.length?branch?.title:null)??c.displayTitle??c.title;
export function recapCard(c,branch,next,nextBranch,row){
  return {notice:true,recap:true,image:c.briefingArt,title:heading(c,branch),
    kicker:'지난 이야기　·　제'+c.act+'막',message:recapLines(c,branch).join('\n'),
    facts:next?[{label:'다음 의뢰',value:String(next.number).padStart(2,'0')+'　'+(next.branches?.length?next.displayTitle??next.title:heading(next,nextBranch))}]:[],
    buttons:[{action:'act1/orders',label:'브리핑 확인',selected:row===0},{action:'act1/close',label:'격납고로',selected:row===1}]};
}
export function arrivals(c,branch,branches,row){
  const {text,voice,choices}=dispatchCopy(c,branches),{level,goal}=approach(c,branch);
  const why=situation(c,branch);
  const mark=String(c.number).padStart(2,'0');
  return {notice:true,voice,image:c.briefingArt,title:(c.routes?branch?.title:null)??c.displayTitle??c.title,
    kicker:'도선　 /　복귀 통신　　 제'+c.act+'막　 ·　의뢰 '+mark,message:text,
    facts:choices.length?choices:[...(why?[{label:'수신 기록',value:why}]:[]),{label:'작전 목표',value:goal},{label:'예상 교전',value:level}],
    buttons:[{action:'act1/orders',label:choices.length?'의뢰 비교':'브리핑 확인',selected:row===0},
      {action:'act1/close',label:'격납고로',selected:row===1}]};
}
