import {barrier,flight,hull,station,delay,gap} from '../routing.mjs';
import {enemies} from '../../content/stages.mjs';
import {bearing,center,clamp,horizontal} from '../../engine/space.mjs';

export const DEFENSE_SECONDS=120;
export const SALVAGE_SECONDS=150;
export const relayAnchors=[
  {id:'relay-w',name:'서쪽 중계 안테나',x:-42,z:-24},
  {id:'relay-c',name:'중앙 중계 안테나',x:0,z:-44},
  {id:'relay-e',name:'동쪽 중계 안테나',x:42,z:-24},
];

function fmtClock(sec){
  const s=Math.max(0,Math.ceil(sec));
  return String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0');
}

function liveRelays(r){
  return r.units.filter(u=>u.id.startsWith('relay-')&&u.hp>0&&!u.departed);
}

// Enemy raiders in 10A actively pressure the nearest surviving relay antenna.
function pilot(r,u,dt){
  if(u.id.startsWith('relay-')){
    u.vx=u.vy=u.vz=0;u.y=5.2;u.grounded=true;
    return true;
  }
  if(r.route?.branch!=='act2-frontier')return false;
  const relays=liveRelays(r);
  if(!relays.length)return false;
  // Pick closest relay; switch to player only if player closes within 28 m.
  let target=relays[0],best=horizontal(u,target);
  for(let i=1;i<relays.length;i++){
    const d=horizontal(u,relays[i]);
    if(d<best){best=d;target=relays[i];}
  }
  if(horizontal(u,r.actor)<26)return false;
  const yaw=bearing(u,target);
  u.yaw=yaw;
  const desired=best>42?22:best>28?10:2;
  u.vx=Math.sin(yaw)*desired;
  u.vz=-Math.cos(yaw)*desired;
  u.y=clamp((u.y??16)+(16-(u.y??16))*Math.min(1,dt*2.4),6,36);
  u.x+=u.vx*dt;u.z+=u.vz*dt;
  u.raiderFire=(u.raiderFire??(r.time+1.8));
  if(best<56&&r.time>=u.raiderFire){
    u.raiderFire=r.time+(u.spec.model==='spam'?2.6:3.2);
    const dmg=u.spec.model==='spam'?220:145;
    target.hp=Math.max(0,target.hp-dmg);
    r.emit('blast',{pos:center(target),radius:4,size:2.4,owner:'enemy',ownerId:u.id});
  }
  return true;
}

export function operation(){
  // 10B sealed cargo pods (any-order scan extraction) & south extraction beacon
  const pod1={...station('cargo-1','1번 봉인 화물','화물 탈취',-44,-36,2.1,.4),legend:'화물 1',readout:'봉인',seconds:.52};
  const pod2={...station('cargo-2','2번 봉인 화물','화물 탈취',-18,-68,2.1,0),legend:'화물 2',readout:'봉인',seconds:.52};
  const pod3={...station('cargo-3','3번 봉인 화물','화물 탈취',22,-66,2.1,0),legend:'화물 3',readout:'봉인',seconds:.52};
  const pod4={...station('cargo-4','4번 봉인 화물','화물 탈취',44,-32,2.1,-.4),legend:'화물 4',readout:'봉인',seconds:.52};
  const pods=[pod1,pod2,pod3,pod4];
  const extractPad={...station('extract-pad','남쪽 탈출 부두','탈출 비콘 기동',0,72,2.2,0),legend:'탈출',readout:'이송',seconds:.45};

  // Optional bonuses (branch-specific)
  const bonus10A={...station('relay-core','북쪽 낙하 중계 코어','기밀 코어 회수',0,-76,2.2,0),legend:'기밀',readout:'릴레이',short:'기밀 릴레이 코어'};
  const bonus10B={...station('ledger-box','북쪽 크레인 보관함','항로 명부 회수',-52,-68,2.2,.5),legend:'기밀',readout:'명부',short:'암호화 항로 명부'};

  const blocks=[
    barrier('bunker-w',-54,-8,14,22,12),
    barrier('bunker-e',54,-8,14,22,12),
    barrier('crane-nw',-38,-78,12,12,24),
    barrier('crane-ne',38,-78,12,12,24),
    barrier('pier-shed-c',0,-12,16,10,8),
    barrier('wall-n',0,-94,76,8,18),
  ];

  const resolveBranch=(run)=>{
    if(run.branch==='act2-sovereign'||run.branch==='act2-frontier')return run.branch;
    const saved=run.campaignProfile?.altBranchesCleared??[];
    if(saved.includes('act2-sovereign')&&!saved.includes('act2-frontier'))return 'act2-sovereign';
    return 'act2-frontier';
  };

  const stepsFor=(run,branch)=>{
    if(branch==='act2-sovereign'){
      return [
        {...delay(2.8,'국경 보급 부두 강습'),observe:true},
        {
          kind:'use',id:'salvage-pods',label:'봉인 화물 4개 탈취 (150초)',
          choices:s=>pods.filter(p=>!s.takenPods?.has(p.id)),
          start(r,s){
            s.timer=SALVAGE_SECONDS;s.takenPods=new Set();s.pursuitSpawned=false;
            r.spawnFlight({id:'pier-guards',units:[
              flight('pg-1','drone',-36,-42,16),
              flight('pg-2','spam',-6,-62,8),
              flight('pg-3','drone',32,-48,18),
              flight('pg-4','spam',40,-20,8),
            ]});
          },
          perform(r,s,o){
            s.takenPods.add(o.id);
            s.flash={text:`봉인 화물 ${s.takenPods.size} / 4 확보`,until:r.time+2.2};
            if(s.takenPods.size>=2&&!s.pursuitSpawned){
              s.pursuitSpawned=true;
              if(r.stage.radio['s10-g'])r.radio('s10-g');
              r.spawnFlight({id:'pier-pursuit',units:[
                flight('pp-1','drone',-28,12,22),
                flight('pp-2','drone',28,14,22),
                flight('pp-3','spam',0,-28,10),
              ]});
            }
            return s.takenPods.size>=pods.length;
          }
        },
        {
          kind:'use',id:'extract',site:extractPad,label:'남쪽 탈출 부두 복귀',
          perform(r,s){
            s.timer=null;
            for(const u of r.units)if(u.faction!=='ally')u.departed=true;
            s.flash={text:'탈출 완료 · 화물 4건 이송',until:r.time+2.4};
            return true;
          }
        },
        {...delay(3.8,'화물 이송 확인','h'),radioWait:true,observe:true},
        {...delay(3.2,'국경 결단 기록 갱신','e'),radioWait:true,observe:true},
      ];
    }
    // Default: 10A Frontier Relay Defense (120s, zero boss)
    return [
      {...delay(2.8,'국경 중계 능선 배치'),observe:true},
      {
        kind:'defense',id:'defend-relays',label:'중계 안테나 3기 방어 (120초)',
        start(r,s){
          s.timer=DEFENSE_SECONDS;s.waveIdx=0;s.taunted=false;s.halfWarned=false;
          r.spawnFlight({id:'relay-towers',units:relayAnchors.map(a=>({
            id:a.id,type:'relayTower',x:a.x,z:a.z+4.8,y:5.2,altitude:5.2,faction:'ally'
          }))});
        },
        test(r,s){
          return s.timer<=0&&liveRelays(r).length>0;
        },
        leave(r){
          for(const u of r.units)if(u.faction!=='ally')u.departed=true;
        }
      },
      {...delay(3.8,'중계망 방어 확인','d'),radioWait:true,observe:true},
      {...delay(3.2,'국경 결단 기록 갱신','e'),radioWait:true,observe:true},
    ];
  };

  return {
    unbaked:true,canFail:true,failMessage:'임무 조건 미달',landscape:'border-decision',ranges:[null,null],
    atStartFor:branch=>branch==='act2-sovereign'?'f':'a',
    decisionFor:branch=>branch==='act2-sovereign'?'act2-sovereign':'act2-frontier',
    inscriptionFor:branch=>branch==='act2-sovereign'?'항로 명부　／　소버린':'릴레이 코어　／　프론티어',
    metaFor:branch=>branch==='act2-sovereign'
      ?{title:'[소버린] 국경 장벽 수송선 습격',winLabel:'시간내 회수 · 150초 (보스 없음)',victory:'10B 소버린 보급 화물 탈취 완료',optional:'암호화 항로 명부 회수'}
      :{title:'[프론티어] 중계탑 통신 방어',winLabel:'시설 방어 · 120초 (보스 없음)',victory:'10A 프론티어 중계탑 방어 완료',optional:'기밀 릴레이 코어 회수'},
    resolveBranch,stepsFor,
    optionalFor:branch=>branch==='act2-sovereign'?bonus10B:bonus10A,
    limits:{x:94,z:108,ceiling:72},start:{x:0,z:78},floor:()=>-3.8,tide:()=>-4.2,
    blocks,sites:[...pods,extractPad,bonus10A,bonus10B],optional:bonus10A,
    decks:[
      hull(0,68,42,36),
      hull(0,-28,124,132),
      hull(-46,-54,36,64),
      hull(46,-54,36,64),
    ],
    look:{direction:[-.56,.44,-.70],key:0xdce5ec,ground:0x1b242c,fog:0x60717e},
    checkpoints:[],
    bounties:{spam:6200,drone:3800},
    enemies:{
      relayTower:{...enemies.spam,name:'국경 중계 안테나',model:'bulwark',hp:4200,stability:9999,speed:0,range:0,radius:4.2,center:5.5,boss:null},
    },
    steps:stepsFor({},'act2-frontier'),
    init(r,s){
      s.timer=null;
    },
    tick(r,s,dt){
      if(s.branch==='act2-frontier'&&s.step?.id==='defend-relays'){
        s.timer=Math.max(0,(s.timer??DEFENSE_SECONDS)-dt);
        const relays=liveRelays(r);
        if(!relays.length){
          s.fail('중계 안테나 전멸 — 국경 통신망 붕괴');
          return;
        }
        const elapsed=DEFENSE_SECONDS-s.timer;
        const schedule=[
          {at:2,units:[flight('r1-1','drone',-48,-76,20),flight('r1-2','drone',0,-82,24),flight('r1-3','spam',46,-76,12)]},
          {at:26,units:[flight('r2-1','spam',-52,-62,12),flight('r2-2','drone',-12,-84,22),flight('r2-3','drone',42,-68,20),flight('r2-4','spam',18,-80,12)]},
          {at:60,units:[flight('r3-1','spam',-46,-78,12),flight('r3-2','drone',-24,-84,24),flight('r3-3','drone',24,-84,24),flight('r3-4','spam',48,-76,12)]},
          {at:90,units:[flight('r4-1','spam',-34,-82,12),flight('r4-2','drone',0,-86,26),flight('r4-3','spam',34,-82,12),flight('r4-4','drone',-54,-46,20),flight('r4-5','drone',54,-46,20)]},
        ];
        if(elapsed>=18&&!s.taunted){s.taunted=true;if(r.stage.radio['s10-b'])r.radio('s10-b');}
        if(elapsed>=60&&!s.halfWarned){s.halfWarned=true;if(r.stage.radio['s10-c'])r.radio('s10-c');}
        while(s.waveIdx<schedule.length&&elapsed>=schedule[s.waveIdx].at){
          r.spawnFlight({id:'raid-w'+(s.waveIdx+1),units:schedule[s.waveIdx].units});
          s.waveIdx++;
        }
      }else if(s.branch==='act2-sovereign'&&(s.step?.id==='salvage-pods'||s.step?.id==='extract')){
        s.timer=Math.max(0,(s.timer??SALVAGE_SECONDS)-dt);
        if(s.timer<=0){
          s.fail('제한 시간 초과 — 국경 봉쇄망 경보 발령');
        }
      }
    },
    pilot,
    hint(r,s){
      if(s.branch==='act2-frontier'&&s.step?.id==='defend-relays'){
        const relays=liveRelays(r);
        const minPct=relays.length?Math.round(Math.min(...relays.map(u=>u.hp/u.maxHp))*100):0;
        const color=relays.length<=1||minPct<35?'#ff8d70':'#9ef0dc';
        return {text:`중계탑 ${relays.length}/3 생존 · 남은 ${fmtClock(s.timer)} · 최저 ${minPct}%`,color};
      }
      if(s.branch==='act2-sovereign'&&s.step?.id==='salvage-pods'){
        const n=s.takenPods?.size??0;
        const color=(s.timer??99)<35?'#ff8d70':'#ffd88a';
        return {text:`봉인 화물 ${n}/4 확보 · 남은 ${fmtClock(s.timer)}`,color};
      }
      if(s.branch==='act2-sovereign'&&s.step?.id==='extract'){
        const color=(s.timer??99)<30?'#ff8d70':'#9ef0dc';
        return {text:`남쪽 탈출 부두 복귀 · 남은 ${fmtClock(s.timer)}`,color};
      }
      return null;
    }
  };
}
