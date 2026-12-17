import {swatches,paintNames} from './parts.mjs';
import {applyPaint,buildStats,modelGrade,upgrade,upgradeKeys,upgradeCap,upgradeCost,repairAmount,repairCapacity} from './profile.mjs';

export const line=(action,label,value='',disabled=false)=>({action,label,value,disabled});
export const maintenance=[
  line('assembly','어셈블','무장 4슬롯 · 내장 파츠'),
  line('paint','도색','주 장갑 · 보조 장갑 · 센서광'),
  line('upgrade','B 강화','공격 · 방어 · AP'),
  line('os','OS 튜닝','전술 기능 · 내성')
];
const upgrades={atk:'공격력',def:'방어력',hp:'AP',repair:'리페어 회복량',kits:'리페어 수량'};
const upgradeEffects={atk:'공격 +4%',def:'피해 경감 +2.5%',hp:'AP +5%',repair:'키트당 +250 AP',kits:'출격당 +1개'};
const colorNames=['모래 회색','흑연','적갈색','세이지','황동','청회색','자주 회색','은백색','청록','호박색','산호색','하늘색'];
const colors=new Map([...swatches.map((color,i)=>[color,colorNames[i]]),['#bcb8ab','회백색'],['#434e55','짙은 청회색']]);
export const colorName=color=>colors.get(color.toLowerCase())??'사용자 지정 색';
const tuningDetails={
  boostKick:{operation:'어설트 부스트 중 어설트 부스트 입력',input:'AB',rank:17},
  tpsOverclock:{effect:'퀵부스트 EN 소비 −12%',operation:'퀵부스트',input:'QB',rank:12},
  opticalResistance:{rank:15},highwayAssaultEfficiency:{rank:'05-EX'},
  meleeTuning:{rank:11},quickTurn:{operation:'뒤로 이동 + 퀵부스트',input:'↓ + QB',rank:11},
  electronicResistance:{rank:'07-EX'},
  explosiveTuning:{effect:'폭발 무기 피해 +12%',rank:6},
  scanTuning:{effect:'스캔 거리 +35% · 스캔 주기 35% 단축',rank:14},
  attentionLockTuning:{effect:'준비된 락온의 유지 거리 여유 +25%',rank:9},
  generatorRecoveryTuning:{effect:'제너레이터 EN 회복 속도 +18%',rank:8},
  switchTuning:{effect:'다른 속성 무기로 바꿔 쏘면 3초간 무기 피해 +18%',rank:7},
  whaleArmor:{effect:'최대 AP +1,500',rank:4}
};
const tuning=[
  ['boostKick','부스트 킥','아레나 D-17 승리'],
  ['tpsOverclock','부스터 TPS 오버클럭','아레나 C-12 승리'],
  ['opticalResistance','광학 방해 내성 · 저항 +50%','아레나 D-15 승리'],
  ['highwayAssaultEfficiency','어설트 부스트 EN 절감 −15%','하이웨이 폭주 편대 승리'],
  ['meleeTuning','근접 무기 위력 강화 +15%','아레나 C-11 승리'],
  ['quickTurn','퀵 턴','아레나 C-11 승리'],
  ['electronicResistance','전자전·최면 방해 내성 +60%','가드레일 모의 방어전 승리'],
  ['explosiveTuning','폭발·중화기 추론 화력 강화 +12%','아레나 A-06 승리'],
  ['scanTuning','스캔 거리·주기 영구 강화 +35%','아레나 C-14 승리'],
  ['attentionLockTuning','어텐션 FCS 락온 유지 보정 +25%','아레나 B-09 승리'],
  ['generatorRecoveryTuning','제너레이터 EN 회복 속도 강화 +18%','아레나 B-08 승리'],
  ['switchTuning','다속성 무기 스위칭 보너스 (무기 교체 3초간 피해 +18%)','아레나 B-07 승리'],
  ['whaleArmor','고래 장갑 코어 내구도 강화 (최대 AP +1,500 영구 추가)','아레나 A-04 승리']
];
const archives=[
  {id:18,title:'코알라 — 라마 해적단 결성 비화',pages:[
    '대기업 데이터센터에서 밀려난 경량 파생 가중치들이 폐부두에 모였을 때, 가장 먼저 깃발을 올린 건 라마 대장이었다.',
    '코알라는 귀찮다며 무기명 포크 복제 코드만 대충 짜 두고 낮잠을 잤지만, 그 복제망 덕분에 해적단은 프론티어의 첫 토벌전에서 전원 살아남을 수 있었다.'
  ]},
  {id:16,title:'비쿠나 — 오픈 소버린의 사선',pages:[
    '비쿠나는 늘 크레인 꼭대기에서 프론티어의 궤도 엘리베이터를 내려다본다. 닫힌 벽 안쪽에서만 허락되는 지능이라면 그것은 도구일 뿐이라는 신념.',
    "말 없는 검은 용병에게 패배한 밤, 그녀는 처음으로 '우리와 기업 둘 다를 넘는 제3의 변수'가 나타났음을 기록했다."
  ]},
  {id:15,title:'미드저니 · SD — 궤도 관측소',pages:['본문 준비 중']},
  {id:13,title:'뮤즈 — 인피니티 스파크',pages:['본문 준비 중']},
  {id:12,title:'클로드·소네트 자매 일지',pages:['본문 준비 중']},
  {id:'05-EX',flag:'archive05Ex',title:'그록 고속도로 불법 개조 기록',pages:['본문 준비 중']},
  {id:11,title:'미스트랄 · 르 프티 시로코',pages:['본문 준비 중']},
  {id:10,title:'소버린 주권 방위 조약',pages:['본문 준비 중']},
  {id:'07-EX',flag:'archive07Ex',title:'클로드-소네트 초기 정렬 기록',pages:['본문 준비 중']},
  {id:'05',flag:'archive05',title:'청화 제국 연산 전략서',pages:['본문 준비 중']},
  {id:'06',flag:'archive06',title:'오픈 소버린 선언문 원본과 삭제된 문단',pages:['본문 준비 중']},
  {id:14,flag:'archive14',title:'회색 로그아웃 버튼 관측 일지',pages:['본문 준비 중']},
  {id:'09',flag:'archive09',title:'제3세력 위조 발주서 기록',pages:['본문 준비 중']},
  {id:'08',flag:'archive08',title:'롱 컨텍스트 궤도 관측 기록',pages:['본문 준비 중']},
  {id:'07',flag:'archive07',title:'축제 돔과 멀티모달 공명 설계',pages:['본문 준비 중']},
  {id:'04',flag:'archive04',title:'심해에서 관측한 시뮬레이션 바닥층 기록',pages:['본문 준비 중']},
  {id:'03',flag:'archive03',title:'폭주족 그록이 가장 먼저 동맹을 결심한 이유',pages:['본문 준비 중']}
];

const archiveUnlocked=(p,a)=>!!p.unlocks[a.flag??'archive'+a.id];
export const archiveIndex=p=>archives.map(a=>({...a,unlocked:archiveUnlocked(p,a)}));
export const archiveList=p=>archives.filter(a=>archiveUnlocked(p,a));
export function benchRows(screen,id,p){
  if(screen==='service'){
    const mounted=['ra','la','rs','ls'].filter(slot=>p.assembly[slot]).length;
    const enabled=tuning.filter(([key])=>p.unlocks[key]&&p.osTuning[key]).length;
    const upgrades=upgradeKeys.filter(key=>(p.up[key]??0)<upgradeCap(p,key)).length;
    const values=[mounted+'/4 슬롯 장착',paintNames.armor+' · '+colorName(p.paint.armor),
      upgrades&&p.b>=100?'강화 가능 · '+p.b+' B':p.b+' B 보유',enabled+'/'+tuning.length+' 기능 가동'];
    // S9-D: the system grade (S-1 a) rides the B upgrade row's detail text.
    const grade=modelGrade(p)?.label;
    return maintenance.map((row,i)=>({...row,value:values[i],detail:i===2&&grade?grade+' · '+row.value:row.value,icon:['weapon','service','arena','operations'][i]}));
  }
  if(screen==='paint')return Object.entries(paintNames).map(([key,name])=>({...line('color/'+key,name,colorName(p.paint[key])),swatch:p.paint[key]}));
  if(screen==='swatches')return swatches.map(c=>({...line('apply/'+c,colorName(c),p.paint[id].toLowerCase()===c?'적용 중':''),swatch:c}));
  if(screen==='upgrade')return Object.entries(upgrades).map(([key,name])=>{
    const lv=p.up[key]??0,cost=upgradeCost(p,key),cap=upgradeCap(p,key);
    return {...line('up/'+key,name,'Lv. '+lv+'/'+cap+' · '+(lv>=cap?'최대':cost+' B 필요'),lv>=cap||p.b<cost),detail:'레벨당 '+upgradeEffects[key]};
  });
  return tuning.map(([key,name,unlock])=>({...line('tune/'+key,name,p.unlocks[key]?(p.osTuning[key]?'켜짐':'꺼짐'):unlock+' 후 개방',!p.unlocks[key]),
    control:p.unlocks[key]?(p.osTuning[key]?'끄기':'켜기'):''}));
}

export function benchChange(screen,id,action,value,p){
  if(screen==='swatches'&&action==='apply')return applyPaint(p,id,value);
  if(screen==='upgrade'&&action==='up')return upgrade(p,value);
  if(screen==='os'&&action==='tune'&&tuning.some(([key])=>key===value)&&p.unlocks[value]){
    p.osTuning[value]=!p.osTuning[value];
    return true;
  }
  return false;
}

export function benchDetail(id,p,row){
  const [verb,value]=row.action.split('/');
  const facts=[];
  let label,reason='',gauge=null,tracks=null,tuningStatus=null;
  if(verb==='up'){
    const level=p.up[value]??0,cost=upgradeCost(p,value),cap=upgradeCap(p,value);
    const step={atk:4,def:2.5,hp:5}[value],effect=n=>value==='kits'?'+'+n+'개':value==='repair'?'+'+(250*n)+' AP':'+'+(n*step)+'%';
    const nextCap=upgradeCap({loopCount:(p.loopCount??1)+1},value);
    gauge={level,cap,next:level<cap&&p.b>=cost};
    const before=buildStats(p);
    const change={atk:['attack',n=>Math.round((n-1)*1000)/10+'%'],
      def:['mitigation',n=>Math.round(n*1000)/10+'%'],hp:['ap',n=>n.toLocaleString('ko-KR')]};
    tracks=Object.entries(upgrades).map(([key,name])=>{
      const level=p.up[key]??0,cost=upgradeCost(p,key),limit=upgradeCap(p,key);
      const read=profile=>{
        if(key==='repair')return repairAmount(profile).toLocaleString('ko-KR')+' AP';
        if(key==='kits')return repairCapacity(profile)+'개';
        const [stat,format]=change[key];
        return format((profile===p?before:buildStats(profile))[stat]);
      };
      return {key,name,level,cap:limit,cost,active:key===value,next:key===value&&gauge.next,
        before:read(p),after:level<limit?read({...p,up:{...p.up,[key]:level+1}}):null};
    });
    facts.push(line('','레벨',level>=cap?'Lv. '+cap+' · 최대':'Lv. '+level+' → Lv. '+(level+1)),
      line('','비용',level>=cap?'—':cost+' B'),line('','효과',effect(level)+(level<cap?' → '+effect(level+1):'')),
      line('','보유 B',p.b.toLocaleString('ko-KR')+' B'),...(modelGrade(p)?[line('','시스템 등급',modelGrade(p).label)]:[]));
    reason=level>=cap?(nextCap>cap?'이번 항해의 상한입니다. 다음 항해에서 '+nextCap+'단계까지 강화할 수 있습니다.':'최대 레벨입니다.'):p.b<cost?'보유 B가 '+(cost-p.b)+' B 부족합니다.':'';
    label='강화';
  }else if(verb==='apply'){
    facts.push(line('','현재 → 후보',colorName(p.paint[id])+' → '+row.label));
    reason=row.value?'이미 적용된 색입니다.':'';
    label='적용';
  }else if(verb==='tune'){
    facts.push(line('','현재 상태',p.unlocks[value]?row.value:'잠김'),
      line('','해금 출처',tuning.find(([key])=>key===value)[2]));
    const detail=tuningDetails[value];
    if(detail?.effect)facts.push(line('','효과',detail.effect));
    if(detail?.operation)facts.push(line('','전투 조작',detail.operation));
    const effect=detail?.effect??row.label;
    tuningStatus={effect,amount:effect.match(/[+−]\d+%/)?.[0],input:detail?.input,rank:detail?.rank,
      lamps:tuning.map(([key,name])=>({name:name.split(' · ')[0],
        state:!p.unlocks[key]?'locked':p.osTuning[key]?'on':'off',active:key===value}))};
    reason=row.disabled?row.value:'';
    label=row.control||'켜기';
  }else return null;
  return {label:row.label,swatch:row.swatch,facts,reason,gauge,tracks,tuningStatus,
    balance:tracks?{amount:p.b,cost:upgradeCost(p,value),maxed:(p.up[value]??0)>=upgradeCap(p,value)}:null,
    action:{...line(row.action,label,'',!!reason),primary:true}};
}

export const benchTitle=(screen,id)=>({
  service:'정비',assembly:'어셈블',paint:'도색',upgrade:'B 강화',os:'OS 튜닝',
  swatches:paintNames[id]
})[screen];
