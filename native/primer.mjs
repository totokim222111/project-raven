// First voyages. Each line belongs to a real encounter. The guide cannot
// change control state, grant a hit, hold a wave or delay mission progress.
import {keyName,padFamily,padName} from '../engine/bindings.mjs';
import {touchButtons} from '../ui/control-terms.mjs';

const handKeys={
  fly:['right','A','A'],qb:['right','B','B'],ab:['left','stick','L3'],lock:['right','stick','R3'],
  scan:['left','X','X'],repair:['left','Y','Y'],w0:['right','trigger','오른손 트리거'],
  w1:['left','trigger','왼손 트리거'],w2:['right','grip','오른손 그립'],w3:['left','grip','왼손 그립']
};
function control(id,device,b){
  if(device==='xr'){
    const [hand,control,name]=handKeys[id];
    return {name,icon:{device,hand,control,click:control==='stick'},hand:{hand,control,click:control==='stick'}};
  }
  if(device==='touch')return {name:touchButtons[id],act:[id]};
  if(device==='pad'){
    const index=b.pad?.[id],cap=padName(index,true,b);
    return {name:index===10||index===11?cap+' 누르기':cap,
      icon:index==null?null:{device,control:index,click:index===10||index===11,family:padFamily(b)}};
  }
  const code=b.key?.[id]?.find(Boolean),mouse=code?.startsWith('Mouse');
  return {name:mouse?(Number(code.at(-1))===0?'좌클릭':Number(code.at(-1))===2?'우클릭':keyName(code)):keyName(code,true),
    icon:code?(mouse?{device:'mouse',control:Number(code.at(-1))}:{device:'key',control:keyName(code,true)}):null};
}
function inRange(r,o){return Math.hypot(r.actor.x-o.x,r.actor.z-o.z)<o.reach+2;}
function fitted(r,i){const w=r.frame.weapons[i];return w?.part&&w.action!=='empty';}
export class FirstActGuide{
  constructor(run){
    this.r=run;this.active=true;this.completed=[];this.seen=new Map();this.boosted=new Set();
    this.collapsed=false;this.manualIndex=null;this.lastAutoStep=null;
    this.shownModals=new Set();this.activeModalId=null;
  }
  stop(){this.active=false;this.stopped=true;this.activeModalId=null;}
  pending(){return false;}
  observe(type,data){
    if(type==='boost')this.boosted.add(data.kind);
    if(type==='stagger'&&data.id!=='player')this.staggeredAt=this.r.time;
  }
  tick(){
    const r=this.r;
    if(!this.active||!r.route||r.arrival||r.cinematic)return;
    this.since??=r.time;
    if(r.hard)this.locked=true;
    if(r.combatComplete){this.active=false;this.activeModalId=null;return;}
    this.syncModal();
  }
  syncModal(){
    const r=this.r;
    if(!this.active||r.stage.episode!==1||r.arrival||r.cinematic||r.combatComplete)return null;
    if(this.activeModalId)return this.activeModalId;
    const s=r.route?.step;
    const hasBoss=s?.id==='boarding'||r.units.some(u=>u.id==='chief'&&u.hp>0&&!u.departed);
    if(hasBoss&&!this.shownModals.has('boss-repair')){
      this.activeModalId='boss-repair';
      return this.activeModalId;
    }
    const hasEnemy=s?.kind==='flight'&&s.id!=='boarding'&&r.units.some(u=>u.hp>0&&!u.departed&&!u.inbound);
    if(hasEnemy&&!this.shownModals.has('combat-basics')){
      this.activeModalId='combat-basics';
      return this.activeModalId;
    }
    return null;
  }
  dismissModal(){
    if(!this.activeModalId)return false;
    this.shownModals.add(this.activeModalId);
    this.activeModalId=null;
    this.collapsed=true;
    return true;
  }
  modal(device,b,xrMode='pcvr'){
    const id=this.syncModal();
    if(!id)return null;
    const k=key=>control(key,device,b).name||'—';
    const family=device==='pad'?padFamily(b):'';
    const deviceLabel=device==='xr'?(xrMode==='standalone-vr'?'단독 VR 컨트롤러':'PCVR 컨트롤러'):
      device==='pad'?(family==='ps'?'PlayStation 컨트롤러':family==='switch'?'Switch 컨트롤러':'게임패드 · 조이스틱'):
      device==='touch'?'터치 조작':'키보드 · 마우스';
    const backKey=device==='key'?keyName(b.key.back?.find(Boolean),true):'좌 스틱 ↓';
    const confirmHint=device==='xr'?'오른손 트리거 / A':device==='pad'?(family==='ps'?'× 버튼':family==='switch'?'B / 확인':'A 버튼'):device==='touch'?'확인 터치':'확인 클릭 / Enter';
    if(id==='combat-basics'){
      const sections=[
        {
          heading:'1. 무기 발사 4종',
          rows:[
            [k('w0'),'오른손 카빈 — 250m 이내 유효 사거리 사격 (원거리 도탄 주의)'],
            [k('w1'),'왼손 펄스 블레이드 — 근접 베기 2연격 · 스태거 직격 폭딜'],
            [k('w2'),'오른어깨 미사일 — 길게 락온 후 놓아 다중 발사'],
            [k('w3'),'왼어깨 무장 — 장착 시 보조 화기 발사'],
            [k('lock'),'하드 락 전환 — 공중·측면 적 자동 추적'],
          ],
        },
        {
          heading:'2. 퀵 부스트(QB) 회피',
          rows:[
            [k('qb')+' + 방향','붉은 경보·레이저에 맞춰 단발 회피 (연타 시 EN 고갈)'],
          ],
        },
        {
          heading:'3. 점프 및 공중 비행',
          rows:[
            [k('fly'),'짧게 점프 · 길게 공중 비행 · 착지 시 EN 급속 회복'],
          ],
        },
        {
          heading:'4. 어설트 부스트(AB) 사용',
          rows:[
            [k('ab'),'고속 돌진으로 도탄 거리 돌파 ('+backKey+' 입력으로 해제)'],
          ],
        },
      ];
      if(device==='touch'){
        sections[0].heading='1. 조준과 사격';
        sections[0].rows=[
          ['빈 화면','왼쪽을 밀어 활주 · 오른쪽을 밀어 조준'],
          ['무장 버튼','누른 채 밀어 이동하거나 조준'],
          ['자동','조준 완료 시 발사 · 근접과 고정 사격은 수동'],
          [k('w1')+' / '+k('w2'),'근접 베기 / 길게 눌러 조준 후 놓기'],
          [k('lock'),'적 추적 · 표적 › 로 변경'],
        ];
        sections[1].rows=[['오른쪽 QB','왼쪽으로 방향을 잡고 눌러 회피']];
        sections[2].rows=[['상승','짧게 점프 · 길게 비행 · 놓으면 하강']];
        sections[3].rows=[[k('ab'),'고속 돌진 · 뒤로 밀어 해제']];
      }
      return {
        id,device,deviceLabel,
        kicker:'전투 조작 안내 · '+deviceLabel,
        title:'적 기체 조우 — 기본 전투 조작',
        subtitle:'확인 버튼을 누르면 전투가 재개됩니다.',
        confirmLabel:'확인 — 전투 시작',
        confirmHint,
        sections,
        xrRows:[
          '적 기체 조우 — 기본 전투 조작 ('+deviceLabel+')',
          '1. 무기 4종  : '+k('w0')+'(우수) / '+k('w1')+'(좌수 블레이드)',
          '               '+k('w2')+'(우견 미사일) / '+k('w3')+'(좌견)',
          '2. 퀵 부스트 : '+k('qb')+' + 이동 방향 (경보 단발 회피)',
          '3. 점프·비행 : '+k('fly')+' 짧게 점프 · 길게 비행 (착지 시 EN 회복)',
          '4. 어설트(AB): '+k('ab')+' 고속 돌진 · '+k('lock')+' 하드 락 전환',
          '› [ 확인 — 전투 시작 ]  ('+confirmHint+')',
        ],
      };
    }
    const kits=this.r.frame?.repairKits??3,amount=(this.r.frame?.repairAP??3500).toLocaleString('ko-KR');
    const apWhere=device==='xr'?'콕핏 좌측 AP 계기':'화면 하단 좌측 AP';
    const sections=[
      {
        heading:'1. 체력(AP) 확인',
        rows:[
          [apWhere,'기체 현재 체력 · 0이 되면 작전 실패 (하단 중앙은 EN 연료)'],
        ],
      },
      {
        heading:'2. 리페어 키트 사용 ('+kits+'회)',
        rows:[
          [k('repair'),'키트 1개로 최대 '+amount+' AP 회복'],
        ],
      },
      {
        heading:'방파제 수호자 교전 핵심',
        rows:[
          [k('lock')+' · '+k('ab'),'하드 락으로 공중 부양·우회를 추적하고 AB로 파고들어 스태거 직격!'],
        ],
      },
    ];
    return {
      id,device,deviceLabel,
      kicker:'긴급 생존 안내 · '+deviceLabel,
      title:'방파제 수호자 출현 — 체력 확인 & 리페어',
      subtitle:'강력한 공중 보스입니다. AP와 리페어 사용법을 확인한 뒤 교전하세요.',
      confirmLabel:'확인 — 교전 개시',
      confirmHint,
      sections,
      xrRows:[
        '방파제 수호자 출현 — 체력 & 리페어 ('+deviceLabel+')',
        '1. 체력 확인 : '+apWhere+' (0이 되면 대파)',
        '2. 리페어    : '+k('repair')+' 긴급 수복 ('+kits+'회 · '+amount+' AP)',
        '3. 공략 핵심 : '+k('lock')+' 하드 락으로 공중 추적 · '+k('ab')+' 돌파',
        '               능동 회피 후딜을 노려 스태거 시 '+k('w1')+' 2연격!',
        '› [ 확인 — 교전 개시 ]  ('+confirmHint+')',
      ],
    };
  }
  // Grace periods are measured in simulation time so a pause, lost
  // controller or frozen XR frame never spends the pilot's reading time.
  offer(id,seconds,text,scheme){
    const t=this.r.time;
    if(!this.seen.has(id))this.seen.set(id,t);
    if(t-this.seen.get(id)>=seconds)return null;
    return {id:'port-'+id,text,icon:scheme?.icon,hand:scheme?.hand,act:scheme?.act,stick:scheme?.stick};
  }
  toggleCollapse(){this.collapsed=!this.collapsed;}
  shiftCard(delta){
    const total=5;
    const base=this.manualIndex??this.autoCardIndex();
    this.manualIndex=(base+delta+total)%total;
    this.collapsed=false;
  }
  autoCardIndex(){
    const s=this.r.route?.step;
    if(!s)return 0;
    if(s.id==='boarding'||s.label?.includes('수호자'))return 4;
    if(s.id==='horizon'||s.site?.id==='hoist'||s.kind==='weigh'||s.kind==='release')return 3;
    if(s.id==='ballast')return 2;
    if(s.id==='quarantine')return 1;
    return 0;
  }
  popup(device,b){
    const r=this.r,n=r.stage.episode;
    if(!this.active||n!==1||r.arrival||r.cinematic||r.combatComplete)return null;
    if(['q','j','k'].includes(r.route?.step?.line)&&this.manualIndex==null)return null;
    const autoIdx=this.autoCardIndex();
    if(this.lastAutoStep!==autoIdx){
      this.lastAutoStep=autoIdx;
      this.manualIndex=null;
    }
    const index=this.manualIndex??autoIdx;
    const k=id=>control(id,device,b).name||'—';
    const moveKeys=device==='key'?['forward','left','back','right'].map(id=>keyName(b.key[id]?.find(Boolean),true)).join(''):'좌 스틱';
    const lookKeys=device==='key'?'마우스':'우 스틱';
    const backKey=device==='key'?keyName(b.key.back?.find(Boolean),true):'좌 스틱 ↓';
    const cards=[
      {
        id:'basics',tag:'1 / 5 · 기동 · AP · EN',title:'이동과 회복',
        rows:[
          [moveKeys+' · '+lookKeys,'이동 · 시점 조작'],
          [k('fly'),'짧게 눌러 점프 · 길게 눌러 공중 비행'],
          [k('repair'),'AP 회복 · 리페어 키트 '+(r.frame?.repairKits??3)+'개'],
          ['EN','착지하면 부스터 에너지 회복'],
        ],
      },
      {
        id:'lock-fire',tag:'2 / 5 · 락온 · 무장',title:'표적 추적과 사격',
        rows:[
          ['소프트 락','조준원 안에서 자동 보정'],
          [k('lock'),'하드 락 · 시점을 좌우로 튕겨 표적 변경'],
          [k('w0')+' / '+k('w2'),'오른손 / 오른쪽 어깨 무장'],
          [k('w1')+' / '+k('w3'),'왼손 / 왼쪽 어깨 무장'],
        ],
      },
      {
        id:'range-acs',tag:'3 / 5 · 도탄 · ACS 스태거',title:'장갑 돌파',
        rows:[
          ['유효 사거리','도탄 표시가 뜨면 더 가까이 접근'],
          ['주황 ACS 게이지','공격을 이어 가며 충격 누적'],
          ['스태거 직격','표적이 멈추면 화력을 집중'],
        ],
      },
      {
        id:'boost-tech',tag:'4 / 5 · 퀵 부스트 · AB',title:'회피와 돌진',
        rows:[
          [k('qb')+' + 방향','퀵 부스트 · 경보에 맞춰 회피'],
          [k('fly'),'길게 상승 · 놓아서 착지'],
          [k('ab'),'어설트 부스트 · '+backKey+' 해제'],
        ],
      },
      {
        id:'boss-chief',tag:'5 / 5 · 외항 방파제',title:'방파제 수호자',
        rows:[
          [k('lock')+' 하드 락','머리 위로 넘어가도 계속 추적'],
          ['회피 직후','방향을 바꾸는 순간을 노려 사격'],
          [k('ab'),'거리를 좁혀 스태거 유도'],
        ],
      },
    ];
    if(device==='touch'){
      cards[0].title='두 엄지로 조종하기';
      cards[0].rows=[
        ['왼쪽 밀기','자동 활주 · AB로 돌진'],
        ['오른쪽 밀기','시점 회전 · QB로 회피'],
        ['활주 버튼','누르면 전진 · 밀어서 조향'],
      ];
      cards[1].rows=[
        ['좌수 · 좌견','누른 채 밀어 이동 방향 조절'],
        ['우수 · 우견','밀어 조준 · 미사일은 놓아 발사'],
        [k('lock'),'추적 전환 · 표적 › 로 대상 변경'],
      ];
      cards[3].rows[0]=['오른쪽 QB','왼쪽으로 방향을 잡고 오른쪽으로 회피'];
    }
    return {...cards[index],index,total:cards.length,collapsed:this.collapsed};
  }
  hint(device,b){
    const r=this.r,s=r.route,a=r.actor,step=s?.step,t=r.time,n=r.stage.episode;
    if(!this.active||!step||this.since==null||r.arrival||r.cinematic||r.combatComplete||t-this.since<.68||
      (r.checkpointCue&&t-r.checkpointCue.at<1.5)||s.read>0||s.siteAge>0&&!s.aperture)return null;
    const play=(id,key,text,seconds=4.6)=>{
      const icon=control(key,device,b);
      if(!icon.name||icon.name==='—')return null;
      const label=icon.icon?.device==='key'?text:icon.name+'   '+text;
      return this.offer(id,seconds,label,icon);
    };
    const age=t-s.since;
    if(step.kind==='service'||r.interaction?.physical)return null;
    if(n===1&&step.site?.id==='ticket'){
      if(inRange(r,step.site)){
        return this.offer('face',9,device==='xr'?'단말을 바라보거나 손으로 가리키세요':'조준점을 발매기에 맞추세요',
          null);
      }
      const key=device==='key',vr=device==='xr';
      const keys=key?['forward','left','back','right'].map(id=>keyName(b.key[id]?.find(Boolean),true)).join(' '):'';
      const text=key?keys+'   이동     ·     마우스   시점':vr?'왼쪽 스틱   이동    ·    오른쪽 스틱   기체 방향':device==='touch'?'왼쪽 이동 · 오른쪽 시점':'왼쪽 스틱   이동    ·    오른쪽 스틱   시점';
      return this.offer('steer',10,text,vr?{hand:{hand:'left',control:'stick',assist:{hand:'right',control:'stick'}}}:
        device==='touch'?{stick:['move','aim']}:null);
    }
    if(step.kind==='flight'){
      if(n===1&&step.id==='quarantine'){
        if(age<.45)return null;
        if(!this.locked&&age<4.32)return play('lock','lock','시야 안의 적을 고정');
        const slot=[0,1,2,3].find(i=>fitted(r,i));
        if(slot!=null&&r.shots[slot]===0&&age<10.2){
          const w=r.frame.weapons[slot];
          return play('fire','w'+slot,w.part.charged?'길게 눌렀다 놓아 차지 공격':w.salvoSeconds?'길게 조준한 뒤 놓아 발사':'조준선 안의 적을 공격',6);
        }
        if(!this.boosted.has('qb'))return play('dodge','qb','이동 방향으로 퀵 부스트');
      }
      if(n===1&&step.id==='ballast'&&age>.7){
        const slot=[2,3].find(i=>fitted(r,i)&&!r.shots[i]);
        if(slot!=null&&age<6)return play('back','w'+slot,r.frame.weapons[slot].salvoSeconds?'길게 조준한 뒤 놓아 일제 사격':'어깨 무장 사용');
      }
      if(n===1&&step.id==='horizon'&&!this.boosted.has('ab')&&age>.8)return play('chase','ab','어설트 부스트   ·   뒤로 당겨 해제');
      if(n===1&&step.id==='boarding'&&age>1.0&&age<7.0)return this.offer('ch1-boss',5.5,'LOCK 추적 · AB로 접근');
      if(n===4&&step.id==='pair'&&r.hard&&age>1.8)return this.offer('target',4.5,
        device==='key'?'마우스를 좌우로 튕겨 표적 전환':device==='touch'?'오른쪽을 좌우로 밀어 표적 전환':'오른쪽 스틱을 튕겨 표적 전환');
      if(n<=6&&(r.stats.ricochets??0)>=4)return this.offer('ricochet',4.8,'도탄 발생 — 유효 사거리 안으로 접근하거나 어설트 부스트를 쓰세요');
      if(n<=6&&((r.stats.qbRedlines??0)>=1||(r.redlines??0)>=2))return this.offer('en-redline',4.8,'EN 고갈 · 착지해 회복');
      if(n<=6&&this.staggeredAt!=null&&t-this.staggeredAt<3.5)return this.offer('stagger-punish',3.5,'스태거 · 고화력 직격');
      if(n===2&&step.id==='scour'&&age>12&&!(r.bossStaggers>0))return this.offer('ch2-acs',4.8,'충격을 쌓아 스태거를 내면 직격 피해가 급증합니다');
      if(n===6&&r.units.some(u=>u.id==='gem'&&u.barrier>0))return this.offer('gem-barrier',4.6,'스텔라 펄스 장벽 — 근접·에너지 무장으로 파쇄하세요');
      if(n===6&&r.bossScanReady&&age>1.3)return play('scan','scan','스캔으로 상대의 특성 확인');
      return null;
    }
    if(n===1&&step.kind==='weigh'){
      if(step.site.y>a.y+5)return play('up','fly','길게 눌러 상승   ·   놓아서 착지',7.8);
      if(!a.grounded||age>2.2)return this.offer('feet',4.8,'저울 위에서 상승을 멈춰 착지하세요');
    }
    if(n===1&&step.kind==='stamp'&&age>.6)return play('board','fly','갑판 위에서 놓아 착지');
    if(n===2&&step.kind==='stamp'&&age>.6)return this.offer('girder',5.6,'착지하면 EN이 회복됩니다');
    if(n===4&&s.hop&&step.kind==='stamp')return play('aperture'+s.index,'fly','지금 점프',1.35);
    if(n===3&&step.kind==='still')return this.offer('stop',3.1,'이동 입력을 놓고 정지');
    if(n===5&&step.site?.id==='yoke'&&age>2.06){
      const slot=[0,1,2,3].find(i=>fitted(r,i)&&r.frame.weapons[i].family!=='melee'&&r.frame.weapons[i].capacity>0&&r.mounts[i].remaining>0);
      if(slot!=null)return play('line','w'+slot,'붉은 걸쇠를 쏴서 풀 수도 있습니다',5.2);
    }
    if(n===5&&step.kind==='cross')return play('rush','ab','어설트 부스트로 추월');
    return null;
  }
}
