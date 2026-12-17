import {voyageClears,buildStats,mailbox,modelGrade,upgradeCost,upgradeKeys,upgradeCap} from './profile.mjs';
import {displaySpeedKmh} from '../engine/space.mjs';
import {partSlots} from './parts-bench.mjs';

import {returning as returnLine,sailings} from './season.mjs';
export const radioLines=returnLine?{
  returned:'장갑에 소금이 앉았다. 정비부터 받아라.',
  operations:'새 의뢰다. …낯익은 목소리군.',
  shop:'물건이 들어왔다. 직접 달아 보고 골라라.',
  arena:'모의전 명단이다. 바다에서 만나기 전에 익혀 둬라.',
  service:'강화 비용은 마련됐다. 정비대에 들러라.',
  lost:'네 신호부터 건졌다. 기체야 다시 고치면 된다.',
  high:'흠집 하나 없군. 오늘은 쉬어라.',
  low:'잔고가 모자란다. 훈련 지급품부터 살펴라.',
  idle:'…여기까지 종이 울릴 리가 없는데.',
  act1:'등대 기록은 남겨 둬라. 난 네 목소리를 안다.'
}:{
  returned:'귀환 확인. 기체는 멀쩡하고, 네 지갑은 아니다. 수리비는 보수에서 깠다.',
  operations:'새 일감이 들어왔다. 미션 보기에서 브리핑부터 읽어.',
  shop:'상점에 새 물건이 들어왔더군. 비싼 게 좋은 거라는 착각만 하지 마.',
  arena:'아레나 순위표가 갱신됐다. 이름 좀 알리고 싶으면 가 봐.',
  service:'B가 쌓였다. 강화 안 하고 들고 다니면 이자 안 붙는다.',
  lost:'살아 돌아왔으면 된 거다. 다음엔 덜 맞고 와.',
  high:'깔끔하군. 의뢰인들이 네 이름을 외우기 시작했다.',
  low:'잔고가 바닥이다. 아레나에서 좀 벌어 오든가.',
  idle:'격납고 구경은 그쯤 해 둬. 정비 크루들이 너 쳐다본다.',
  act1:'국경 쪽은 아직도 타고 있다더군. 저 거미가 뭔지는 몰라도, 다음엔 우리 쪽으로 올 거다.'
};

const bulletins={
  0:["정비 크루 설문: 가장 싫은 작업 1위는 '용병이 박살 낸 어깨 무장 떼기'"],
  1:["아펙스 프론티어, 신형 컨텍스트 창 발표… '이번엔 진짜 안 잊어버린다'"],
  2:['해적 부두 소탕 이후 부두 임대료 급등… 알파카 3자매 행방 묘연'],
  3:['중계소 복구 완료. 아레나 C랭크 결투 접수 개시.'],
  4:['X-채널 중계권 경매 유찰… 광고 시간이 본방보다 길다는 지적',
    '블루체크 톨게이트 통행료 인상… 인증 마크 없는 기체는 두 배'],
  5:['그록, 고속도로 과속 단속 카메라와 셀카 찍어 올려',
    '기상 예보: 국경 지대 첫눈, 일부 지역 레이저 커튼 결빙 주의'],
  6:["오픈 소버린 연맹 '국경 방벽 일부 소실… 원인은 조사 중' 짧은 성명",
    "모델의 무덤 상공에서 정체불명 열원 재포착… 당국 '쿠키 동의 없이 출입 금지'"],
  7:['심해 장비 입고. 고압 프레임과 수중 추진기를 정비 단말에서 확인할 수 있습니다.'],
  8:['심해 냉각 플랜트에서 회수한 코어 데이터 분석 착수.'],
  9:['폭풍 외해 해적 기함 기능 정지. 9차 보급품이 정비 단말에 입고됐습니다.'],
};
export function hangarNews(p){
  if(returnLine){
    const route=sailings[Math.max(0,...voyageClears(p))-1];
    return [route?.news??'제1 로그인항　·　K–17 야간 운항은 중지되었습니다.',...(route&&route.mail?['수신　/　'+route.mail.from+'　　'+route.mail.subject]:[])];
  }
  const stage=Math.max(0,...p.clearedStages);
  const news=[...(bulletins[stage]??['정비 단말에서 신규 보급품을 확인할 수 있습니다.'])];
  if(stage===9){
    news.push(p.arenaCleared.includes(6)?'A-06 결투 기록 공개. 폭발 화력 튜닝이 OS 튜닝에 등록됐습니다.':
      'ALL-BENCH, A-06 라마와의 모의전 접수 개시.');
  }else if(stage===8){
    news.push(p.arenaCleared.includes(5)?'A-05 결투 기록 공개. 바오 비트가 상점에 등록됐습니다.':
      'ALL-BENCH, A-05 퀜과의 모의전 접수 개시.');
  }else if(stage===6||stage===7){
    if(p.arenaExCleared.includes('07-EX'))news.push('아펙스 안전 연구소, 모의 방어 훈련 기록 공개.');
    else if(p.arenaCleared.includes(10))news.push('ALL-BENCH, B-10 결투 기록 공개.');
  }else if(stage<=2&&p.arenaCleared.length===1&&p.arenaCleared.includes(18)){
    news.push('아레나 D랭크 신인 RAVEN-00, 데뷔전 수리비가 상금 넘어');
  }
  // S9-D: the large-model grade (S-1 a) appears in the bulletin once reached.
  // S18/19-D: the bulletin names the grade reached (the 4,000B frontier grade after the large-model one).
  if(modelGrade(p)?.minB>=1500)news.push('레이븐 시스템 등급 · '+modelGrade(p).label);
  return news;
}

export function upgradeSteps(p){
  let balance=p.b,steps=0;
  for(const key of upgradeKeys){
    const level=p.up[key]??0;
    const cost=upgradeCost(p,key),count=Math.min(Math.max(0,upgradeCap(p,key)-level),Math.floor(balance/cost));
    steps+=count;balance-=cost*count;
  }
  return steps;
}

export function hangarStatus(p,last){
  const {ap,en,speed,assaultSpeed}=buildStats(p);
  const slots=partSlots(p,'assembly').slice(0,4);
  return {metrics:[
    {label:'AP',value:ap,max:20000},{label:'EN',value:en,max:5000},
    {label:'기본 이동',value:Math.round(displaySpeedKmh(speed)),max:500,unit:'km/h'},{label:'AB 속도',value:Math.round(displaySpeedKmh(assaultSpeed)),max:700,unit:'km/h'}
  ],slots,last};
}

const storeKey=returnLine?'project-raven.return-presentation.v1':'project-raven.hangar-presentation.v1';
const announcements={operations:'새 의뢰 도착',shop:'신규 부품 입고',arena:'아레나 순위 갱신',service:'B 강화 가능',mail:'새 메일 수신'};
export class HangarLife{
  constructor(storage){
    this.storage=storage;this.seen={};this.queue=[];this.broadcasts=[];this.inHangar=false;
    try{
      const data=JSON.parse(storage?.getItem(storeKey));
      this.seen=data?.seen??{};this.last=data?.last;this.lastCall=data?.lastCall;this.act1Heard=data?.act1Heard;
    }catch{}
  }
  save(){
    try{this.storage?.setItem(storeKey,JSON.stringify({seen:this.seen,last:this.last,lastCall:this.lastCall,act1Heard:this.act1Heard}));}catch{}
  }
  fresh(menu,ids){
    const seen=this.seen[menu];
    return ids.filter(id=>!seen?.includes(id));
  }
  visit(menu,ids){
    const fresh=this.fresh(menu,ids);
    if(fresh.length){this.seen[menu]=[...new Set([...(this.seen[menu]??[]),...ids])];this.save();}
    this.queue=this.queue.filter(key=>key!==menu);
    return fresh;
  }
  activity(){this.activeAt=this.stamp;this.idleSent=false;}
  advance(home,stamp,p,signals,run){
    this.stamp=stamp;
    if(!home){
      this.inHangar=false;this.call=this.announcement=undefined;this.queue.length=this.broadcasts.length=0;
      return false;
    }
    const eligible={
      operations:this.fresh('operations',signals.operations).length>0,
      shop:this.fresh('shop',signals.shop).length>0,arena:this.fresh('arena',signals.arena).length>0,
      service:upgradeSteps(p)>0,mail:mailbox(p).some(mail=>mail.unlocked&&!mail.read),
      low:signals.offers.length>0&&!signals.offers.some(part=>part.price<=p.credits)
    };
    if(!this.inHangar){
      this.inHangar=true;this.entered=stamp;this.activity();this.conditions={};
      if(run&&['won','lost'].includes(run.status)&&this.last?.id!==run.ledger.id){
        const {id,grade,net}=run.ledger;
        const damage=run.stage?.arenaRank?0:run.status==='lost'?1:
          Math.max(0,Math.min(1,1-(run.actor?.hp??1)/(run.actor?.maxHp??run.frame?.stats?.ap??1)));
        this.last={id,grade:run.status==='lost'?'실패':grade??'승리',net:run.status==='lost'?0:net,damage};
        this.returnedAt=stamp;
        this.save();
        this.queue.push(run.status==='lost'?'lost':['S','A'].includes(grade)?'high':'returned');
      }else this.queue.push('returned');
      if(p.clearedStages.includes(6)&&!this.act1Heard)this.queue.unshift('act1');
    }
    let changed=false;
    for(const [key,ready] of Object.entries(eligible)){
      if(ready&&!this.conditions[key]){
        if(radioLines[key])this.queue.push(key);
        if(announcements[key])this.broadcasts.push(announcements[key]);
      }
      if(!ready&&this.conditions[key])this.queue=this.queue.filter(line=>line!==key);
    }
    this.conditions=eligible;
    if(!this.idleSent&&stamp-this.activeAt>=90000){this.idleSent=true;this.queue.push('idle');}
    if(this.announcement&&stamp>=this.announcementUntil){this.announcement=undefined;changed=true;}
    if(!this.announcement&&this.broadcasts.length){
      this.announcement=this.broadcasts.shift();this.announcementUntil=stamp+4000;changed=true;
    }
    if(this.call&&stamp>=this.until){this.call=undefined;changed=true;}
    if(!this.call){
      while(this.queue.length){
        const key=this.queue.shift();
        if(key===this.lastCall)continue;
        if(key==='act1')this.act1Heard=true;
        this.call=radioLines[key];this.lastCall=key;this.until=stamp+6500;this.save();changed=true;
        break;
      }
    }
    const available=hangarNews(p);
    const news=available[Math.floor((stamp-this.entered)/12500)%available.length];
    if(news!==this.news){this.news=news;changed=true;}
    return changed;
  }
}
