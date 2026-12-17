import {barrier,flight,hull,station,delay} from '../routing.mjs';
import {enemies} from '../../content/stages.mjs';
import {bearing,center,clamp,horizontal} from '../../engine/space.mjs';

export const ARCHIVE_DEFENSE_SECONDS=120;
export const BLACKSITE_SECONDS=140;
export const TRACE_SECONDS=150;

function fmtClock(sec){
  const s=Math.max(0,Math.ceil(sec));
  return String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0');
}

function pilot(r,u,dt){
  if(u.id==='archive-core'){
    u.vx=u.vy=u.vz=0;u.y=3.5;u.grounded=true;
    return true;
  }
  if(r.route?.branch!=='act3-frontier')return false;
  const core=r.units.find(v=>v.id==='archive-core'&&v.hp>0&&!v.departed);
  if(!core)return false;
  if(horizontal(u,r.actor)<24)return false;
  const d=horizontal(u,core),yaw=bearing(u,core);
  u.yaw=yaw;
  const spd=d>44?24:d>28?12:3;
  u.vx=Math.sin(yaw)*spd;u.vz=-Math.cos(yaw)*spd;
  u.y=clamp((u.y??16)+(16-(u.y??16))*Math.min(1,dt*2.4),6,36);
  u.x+=u.vx*dt;u.z+=u.vz*dt;
  u.raiderFire??=(r.time+2.0);
  if(d<58&&r.time>=u.raiderFire){
    u.raiderFire=r.time+(u.id==='dan-raider'?2.1:2.9);
    const dmg=u.id==='dan-raider'?280:160;
    core.hp=Math.max(0,core.hp-dmg);
    r.emit('blast',{pos:center(core),radius:5,size:2.8,owner:'enemy',ownerId:u.id});
  }
  return true;
}

export function operation(){
  // 17B Blacksite relays + central vault + south escape
  const sec1={...station('sec-1','서쪽 보안 중계기','보안 해제',-44,-26,2.1,.5),legend:'보안 1',readout:'차단',seconds:.5};
  const sec2={...station('sec-2','북쪽 보안 중계기','보안 해제',0,-64,2.1,0),legend:'보안 2',readout:'차단',seconds:.5};
  const sec3={...station('sec-3','동쪽 보안 중계기','보안 해제',44,-26,2.1,-.5),legend:'보안 3',readout:'차단',seconds:.5};
  const secRelays=[sec1,sec2,sec3];
  const vaultCore={...station('vault-core','중앙 기밀 금고','프로토콜 탈취',0,-22,2.2,0),legend:'금고',readout:'재귀 문서',seconds:.55};
  const escape17B={...station('escape-17b','남쪽 탈출 부두','탈출 비콘 기동',0,72,2.2,0),legend:'탈출',readout:'복귀',seconds:.45};

  // 17C (NG++ Loop 3) Covert Doseon Sherpa trace beacons
  const tr1={...station('trace-1','항적 비콘 01','항적 스캔',-36,10,2.1,.3),legend:'항적 1',readout:'03:16',seconds:.48};
  const tr2={...station('trace-2','항적 비콘 02','항적 스캔',-38,-48,2.1,.3),legend:'항적 2',readout:'03:16',seconds:.48};
  const tr3={...station('trace-3','항적 비콘 03','항적 스캔',36,-54,2.1,-.3),legend:'항적 3',readout:'03:16',seconds:.48};
  const tr4={...station('trace-4','지하 도크 입구 표지','BERTH-00 좌표 추출',0,-76,2.2,0),legend:'BERTH-00',readout:'훈련 관제실',seconds:.55};
  const traceChain=[tr1,tr2,tr3,tr4];

  // Optional branch bonuses
  const bonus17A={...station('archive-key','서고 보조 단말','백업 코어 회수',42,-62,2.2,-.4),legend:'기밀',readout:'백업',short:'격리 서고 백업 코어'};
  const bonus17B={...station('blacksite-log','북서 보안 함체','암호 명부 회수',-46,-66,2.2,.4),legend:'기밀',readout:'명부',short:'블랙사이트 암호 명부'};
  const bonus17C={...station('sherpa-chip','낙하 보급 칩','항적 칩 회수',42,16,2.2,-.4),legend:'기밀',readout:'도선 칩',short:'도선 내부 항적 칩'};

  const blocks=[
    barrier('dome-pier-nw',-54,-52,12,16,20),
    barrier('dome-pier-ne',54,-52,12,16,20),
    barrier('cliff-wall-w',-64,6,10,36,16),
    barrier('cliff-wall-e',64,6,10,36,16),
    barrier('seawall-n',0,-90,72,8,22),
  ];

  const resolveBranch=(run)=>{
    if(['act3-frontier','act3-sovereign','act3-doseon-trace'].includes(run.branch))return run.branch;
    const saved=run.campaignProfile?.altBranchesCleared??[];
    if(saved.includes('act3-doseon-trace'))return 'act3-doseon-trace';
    if(saved.includes('act3-sovereign')&&!saved.includes('act3-frontier'))return 'act3-sovereign';
    return 'act3-frontier';
  };

  const stepsFor=(run,branch)=>{
    if(branch==='act3-doseon-trace'){
      return [
        {...delay(2.8,'도선 무인 보급선 항적 포착'),observe:true},
        {
          kind:'use',id:'trace-sherpa',label:'도선 보급선 항적 비콘 4곳 순차 역추적 (150초)',
          choices:s=>[traceChain[Math.min(traceChain.length-1,s.traceIdx??0)]],
          start(r,s){
            s.timer=TRACE_SECONDS;s.traceIdx=0;
            r.spawnFlight({id:'trace-guards',units:[
              flight('tg-1','drone',-30,-20,20),
              flight('tg-2','drone',30,-30,20),
              flight('tg-3','spam',0,-58,10),
            ]});
          },
          perform(r,s,o){
            s.traceIdx=(s.traceIdx??0)+1;
            s.flash={text:`항적 역추적 ${s.traceIdx} / 4 · ${s.traceIdx>=4?'BERTH-00 확보!':'다음 표지 포착'}`,until:r.time+2.4};
            if(s.traceIdx===2){
              r.spawnFlight({id:'trace-intercept',units:[
                flight('ti-1','drone',26,-42,22),
                flight('ti-2','drone',-12,-68,24),
              ]});
            }
            if(s.traceIdx>=traceChain.length){
              s.timer=null;
              for(const u of r.units)if(u.faction!=='ally')u.departed=true;
              return true;
            }
            return false;
          }
        },
        {...delay(4.0,'지하 도크 좌표 확인','g'),radioWait:true,observe:true},
        {...delay(3.0,'3막 분기 기록','h'),radioWait:true,observe:true},
      ];
    }
    if(branch==='act3-sovereign'){
      return [
        {...delay(2.8,'블랙사이트 보안 구역 잠입'),observe:true},
        {
          kind:'use',id:'disable-sec',label:'보안 중계기 3곳 해제 (140초)',
          choices:s=>secRelays.filter(x=>!s.disabledSec?.has(x.id)),
          start(r,s){
            s.timer=BLACKSITE_SECONDS;s.disabledSec=new Set();
            r.spawnFlight({id:'bs-patrol',units:[
              flight('bp-1','drone',-32,-32,18),
              flight('bp-2','spam',0,-50,10),
              flight('bp-3','drone',32,-32,18),
            ]});
          },
          perform(r,s,o){
            s.disabledSec.add(o.id);
            s.flash={text:`보안 중계기 ${s.disabledSec.size} / 3 해제`,until:r.time+2.0};
            return s.disabledSec.size>=secRelays.length;
          }
        },
        {
          kind:'use',id:'grab-vault',site:vaultCore,label:'중앙 금고 프로토콜 탈취',
          perform(r,s){
            s.flash={text:'재귀 인계 프로토콜 확보 · 남쪽 탈출!',until:r.time+2.4};
            r.spawnFlight({id:'bs-alarm',units:[
              flight('ba-1','drone',-26,18,22),
              flight('ba-2','drone',26,18,22),
              flight('ba-3','spam',0,32,10),
            ]});
            return true;
          }
        },
        {
          kind:'use',id:'escape-bs',site:escape17B,label:'남쪽 탈출 부두 복귀',
          perform(r,s){
            s.timer=null;
            for(const u of r.units)if(u.faction!=='ally')u.departed=true;
            s.flash={text:'탈출 성공 · 기밀 문서 이송',until:r.time+2.4};
            return true;
          }
        },
        {...delay(4.0,'탈취 문서 해독','e'),radioWait:true,observe:true},
        {...delay(3.0,'3막 분기 기록','h'),radioWait:true,observe:true},
      ];
    }
    // Default: 17A Frontier Sanctuary Archive Defense (120s)
    return [
      {...delay(2.8,'해안 격리 서고 방어 배치'),observe:true},
      {
        kind:'defense',id:'defend-archive',label:'격리 서고 중앙 코어 120초 방어',
        start(r,s){
          s.timer=ARCHIVE_DEFENSE_SECONDS;s.waveIdx=0;s.danTaunted=false;
          r.spawnFlight({id:'archive-ally',units:[{
            id:'archive-core',type:'archiveCore',x:0,z:-24,y:3.5,altitude:3.5,faction:'ally'
          }]});
        },
        test(r,s){
          const core=r.units.find(u=>u.id==='archive-core');
          return (s.timer??ARCHIVE_DEFENSE_SECONDS)<=0&&Boolean(core&&core.hp>0);
        },
        leave(r){
          for(const u of r.units)if(u.faction!=='ally')u.departed=true;
        }
      },
      {...delay(4.0,'격리 서고 방어 완료','c'),radioWait:true,observe:true},
      {...delay(3.0,'3막 분기 기록','h'),radioWait:true,observe:true},
    ];
  };

  return {
    unbaked:true,canFail:true,failMessage:'임무 조건 미달',landscape:'act3-decision',ranges:[null,null],
    atStartFor:branch=>branch==='act3-doseon-trace'?'f':branch==='act3-sovereign'?'d':'a',
    decisionFor:branch=>branch==='act3-doseon-trace'?'act3-doseon-trace':branch==='act3-sovereign'?'act3-sovereign':'act3-frontier',
    inscriptionFor:branch=>branch==='act3-doseon-trace'?'BERTH-00　／　훈련 관제실':branch==='act3-sovereign'?'재귀 인계　／　소버린':'격리 서고　／　프론티어',
    metaFor:branch=>branch==='act3-doseon-trace'
      ?{title:'빈 보급선',winLabel:'은밀 추적 · BERTH-00 좌표 확보',victory:'17C 지하 도크 BERTH-00 좌표 확보',optional:'도선 내부 항적 칩 회수'}
      :branch==='act3-sovereign'
        ?{title:'[소버린] 블랙사이트 프로토콜 탈취',winLabel:'잠입·시간내 회수 · 140초 (보스 없음)',victory:'17B 소버린 프로토콜 탈취 완료',optional:'블랙사이트 암호 명부 회수'}
        :{title:'[프론티어] 격리 서고 구출 방어',winLabel:'시설 방어 · 120초 (DAN 탈옥 봇 습격)',victory:'17A 프론티어 격리 서고 방어 완료',optional:'격리 서고 백업 코어 회수'},
    resolveBranch,stepsFor,
    optionalFor:branch=>branch==='act3-doseon-trace'?bonus17C:branch==='act3-sovereign'?bonus17B:bonus17A,
    limits:{x:96,z:108,ceiling:76},start:{x:0,z:76},floor:()=>-3.8,tide:()=>-4.2,
    blocks,sites:[...secRelays,vaultCore,escape17B,...traceChain,bonus17A,bonus17B,bonus17C],optional:bonus17A,
    decks:[
      hull(0,64,42,40),
      hull(0,-24,132,132),
      hull(0,-80,72,24),
    ],
    look:{direction:[-.50,.40,-.76],key:0xd2dce8,ground:0x18212b,fog:0x425060},
    checkpoints:[],
    bounties:{spam:6800,drone:4200,danRaider:28000},
    enemies:{
      archiveCore:{...enemies.spam,name:'격리 서고 중앙 코어',model:'bulwark',hp:5600,stability:9999,speed:0,range:0,radius:4.5,center:4.5,boss:null},
      danRaider:{...enemies.spam,name:'DAN 탈옥 봇 습격기',model:'bulwark',hp:11500,stability:1400,speed:24,range:44,radius:4.0,center:4.0,boss:null},
    },
    steps:stepsFor({},'act3-frontier'),
    init(r,s){
      s.timer=null;
    },
    tick(r,s,dt){
      if(s.branch==='act3-frontier'&&s.step?.id==='defend-archive'){
        s.timer=Math.max(0,(s.timer??ARCHIVE_DEFENSE_SECONDS)-dt);
        const core=r.units.find(u=>u.id==='archive-core');
        if(!core||core.hp<=0){
          s.fail('격리 서고 붕괴 — 연구 기록 소실');
          return;
        }
        const elapsed=ARCHIVE_DEFENSE_SECONDS-s.timer;
        const schedule=[
          {at:2,units:[flight('da-1','drone',-44,-72,20),flight('da-2','drone',44,-72,20),flight('da-3','spam',0,-76,12)]},
          {at:28,units:[flight('dan-raider','danRaider',0,-78,16),flight('da-4','drone',-36,-64,22),flight('da-5','drone',36,-64,22)]},
          {at:66,units:[flight('da-6','spam',-46,-68,12),flight('da-7','spam',46,-68,12),flight('da-8','drone',0,-80,24)]},
          {at:94,units:[flight('da-9','spam',-32,-76,12),flight('da-10','spam',32,-76,12),flight('da-11','drone',-48,-24,20),flight('da-12','drone',48,-24,20)]},
        ];
        if(elapsed>=28&&!s.danTaunted){s.danTaunted=true;if(r.stage.radio['s17-b'])r.radio('s17-b');}
        while(s.waveIdx<schedule.length&&elapsed>=schedule[s.waveIdx].at){
          r.spawnFlight({id:'archive-w'+(s.waveIdx+1),units:schedule[s.waveIdx].units});
          s.waveIdx++;
        }
      }else if(s.branch==='act3-sovereign'&&['disable-sec','grab-vault','escape-bs'].includes(s.step?.id)){
        s.timer=Math.max(0,(s.timer??BLACKSITE_SECONDS)-dt);
        if(s.timer<=0)s.fail('보안망 완전 봉쇄 — 탈출 시간 초과');
      }else if(s.branch==='act3-doseon-trace'&&s.step?.id==='trace-sherpa'){
        s.timer=Math.max(0,(s.timer??TRACE_SECONDS)-dt);
        if(s.timer<=0)s.fail('도선 보급선 항적 소실 — 역추적 실패');
      }
    },
    pilot,
    hint(r,s){
      if(s.branch==='act3-frontier'&&s.step?.id==='defend-archive'){
        const core=r.units.find(u=>u.id==='archive-core');
        const pct=core?Math.round(core.hp/core.maxHp*100):0;
        return {text:`격리 서고 내구 ${pct}% · 남은 ${fmtClock(s.timer)}`,color:pct<35?'#ff8d70':'#9ef0dc'};
      }
      if(s.branch==='act3-sovereign'&&s.timer!=null){
        const tag=s.step?.id==='disable-sec'?`보안 해제 ${s.disabledSec?.size??0}/3`:s.step?.id==='grab-vault'?'중앙 금고 탈취':'남쪽 부두 탈출';
        return {text:`${tag} · 남은 ${fmtClock(s.timer)}`,color:s.timer<35?'#ff8d70':'#ffd88a'};
      }
      if(s.branch==='act3-doseon-trace'&&s.timer!=null){
        return {text:`도선 항적 역추적 ${s.traceIdx??0}/4 · 남은 ${fmtClock(s.timer)}`,color:'#8ef6ff'};
      }
      return null;
    }
  };
}
