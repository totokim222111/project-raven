import {followupStages} from './campaign/sorties.mjs';
import {supportRack} from './campaign/boss-flight.mjs';
import release from './release.mjs';
import {makeLoginHarbor} from './login-harbor.mjs';

import operation,{gridToWorld} from './campaign/episode-01.mjs';
export {gridToWorld};

const metricBox=({at:[x,z],size:[w,d,h],bottom})=>({x,z,w,d,h,...(bottom!=null&&{bottom})});
const structures=operation.cover.map(c=>({id:c.id,kind:c.kind,name:c.name,...metricBox(c),
  volumes:c.volumes?.map(v=>({part:v.part,...metricBox(v),...(v.crownBase!=null&&{crownBase:v.crownBase})}))}));
const mapBlocks=structures.flatMap(c=>c.volumes?c.volumes.map(v=>({id:c.id+'/'+v.part,kind:c.kind,name:c.name,...v})):[c]);
const {relic}=operation.field;
const navigation=[operation.start,...operation.sites.map(s=>s.at)];
const serviceRoads=operation.detours.map(d=>({name:d.name,points:[navigation[d.from],...d.via,navigation[d.to]],width:10}));
const waves=operation.sites.map((site,i)=>{
  const [x,z]=site.at,following=operation.sites[i+1];
  const entry={id:site.id,name:site.name,x,z,radius:site.radius,height:site.height,order:site.radio,via:site.approach.via||[],from:navigation[i],
    ...(site.flyThrough&&{flyThrough:true,onward:following?.approach?.via?.[0]?.at??following?.at})};
  const t=site.task,task=t&&{...t,x:t.at[0],z:t.at[1]};
  const previous=operation.sites[i-1];
  const when=previous?{all:[{after:previous.id},...(previous.task?[{taskComplete:previous.id}]:[]),...previous.targets.map(defeated=>({defeated}))]}:{start:true};
  return {id:site.id,site:entry,approach:i?entry:null,objective:site.objective,targets:site.targets,when,...(task&&{task}),
    radio:i===0?'start':i===operation.sites.length-1?'boss':site.id==='relay'?'intercept':null,...(i===0&&{taskAnnounced:true}),
    units:site.groups.flatMap(group=>group.ids.map((id,n)=>{
      const offset=group.offsets?.[n]||[0,0];
      return {id,type:group.type,x:group.at[0]+offset[0],z:group.at[1]+offset[1],altitude:group.alt};
    }))};
});

const [soy,mortar,judgment,storm,heal]=release.bossWeapons;
const guidedFan={...judgment,variant:'편대 유도탄막',kind:'barrage',windup:1.28,active:.63,recovery:1.68,count:6,interval:.105,damage:340,impact:80,speed:53,reach:163,aimFreeze:.44,turnRate:1.25,ignition:.16,terminalDistance:15,guidanceSeconds:1.62,trackingRange:120,maxTurnAngle:68,seekerFov:86,arc:.76};
export const shrimpPatterns = {
  soy:{...soy,kind:'sweep',windup:1.42,active:1.12,recovery:1.72,damage:920,sustainDamage:580,tickInterval:.24,reach:126,radius:1.1,arc:.40},
  mortar:{...mortar,kind:'mortar',windup:1.50,active:.35,recovery:1.50,damage:1540,radius:8.5,count:2},
  judgment:{...judgment,kind:'rain',windup:1.82,active:.75,recovery:2.15,damage:1630,radius:7.8,count:7},
  storm:{...storm,kind:'ring',windup:1.50,active:2.65,recovery:1.78,damage:1430,reach:105,height:3.6,width:2.3},
  barrage:guidedFan,
  crown:{...guidedFan,variant:'삼층 왕관 탄막',windup:1.55,aimFreeze:.60,active:1.16,
    count:18,interval:.055,damage:112,impact:26,turnRate:1.05,ignition:.24,terminalDistance:18,trackingRange:115,maxTurnAngle:62,seekerFov:84,arc:1.44,
    ranks:[{pitch:.18,yaw:-.12,delay:0},{pitch:.68,yaw:0,delay:.38},{pitch:.38,yaw:.14,delay:.76}]},
  charge:{...storm,variant:'갑각 돌진',kind:'charge',windup:1.10,active:.79,recovery:1.8,damage:1450,impact:330,speed:84,reach:66,radius:5.2,maxDistance:73},
  laserTrain:{...soy,variant:'삼연 절단선',kind:'laserTrain',windup:1.30,active:.90,recovery:1.65,count:3,interval:.32,life:.20,radius:1.12,damage:815,impact:190,reach:143,arc:.32},
  missile:{...mortar,variant:'쌍열 파열탄',kind:'missile',windup:1.40,active:.42,recovery:1.72,count:2,interval:.34,damage:820,impact:225,speed:54,reach:178,aimFreeze:.54,turnRate:1.18,ignition:.15,terminalDistance:14,guidanceSeconds:1.55,trackingRange:130,maxTurnAngle:66,seekerFov:86,blastRadius:8.4,arc:.22},
  heal:{...heal,kind:'heal',windup:2.5,active:.12,recovery:2,restore:.115,breakDamage:455},
};

export const enemies = {
  courier:{name:'위조 로그인 운반기',model:'drone',flightRole:'interceptor',hp:630,speed:23,altitude:28,range:42,cycle:2.5,damage:165,
    volley:{windup:.78,count:2,interval:.18,speed:83,reach:136,impact:58},stability:195,radius:2.55},
  bulwark:{name:'응축기 방벽기',model:'bulwark',elite:true,impactClass:'barrier',flightRole:'heavy',hp:4800,speed:10,altitude:0,range:42,cycle:2.8,damage:375,
    fieldBoss:true,guard:{frontCos:.48,upperSlope:.47,damage:.28,impact:.30},volley:{windup:.91,count:2,interval:.25,speed:91,reach:148,impact:155},stability:825,staggerDuration:1.55,radius:3.4,
    boss:{engageRange:152,patterns:{
      cannon:{...shrimpPatterns.laserTrain,name:'응축 쌍열포',variant:'',windup:1.25,count:2,interval:.43,damage:335,impact:140,reach:136,radius:1.05},
      ram:{...shrimpPatterns.charge,name:'수문 충각',variant:'',windup:1.14,active:.71,speed:54,reach:42,maxDistance:45,radius:3.5,damage:630,impact:176},
      cross:{...shrimpPatterns.laserTrain,name:'교차 압력선',variant:'',windup:1.34,count:3,interval:.31,arc:.32,damage:280,impact:104,reach:122}},
      phases:[{at:1,rotation:['cannon','ram'],recovery:1.3,opening:1.42},{at:.5,rotation:['cross','ram','cannon'],recovery:1.16,opening:1.30}]}},
  amenWarden:{name:'아멘 호위대장',model:'bulwark',fieldBoss:true,impactClass:'warden',flightRole:'heavy',hp:7800,speed:14,altitude:0,range:38,
    guard:{frontCos:.55,upperSlope:.5,damage:.33,impact:.31},stability:960,staggerDuration:1.62,radius:3.8,
    boss:{engageRange:150,patterns:{
      rush:{...shrimpPatterns.charge,name:'방패 돌격',variant:'',windup:1.27,damage:760,impact:205,speed:65,reach:48,radius:3.8,maxDistance:57},
      beam:{...shrimpPatterns.laserTrain,name:'교차 절단포',variant:'',windup:1.42,count:2,damage:410,impact:115,arc:.20,reach:132},
      rocket:{...shrimpPatterns.missile,name:'호위대 파쇄탄',variant:'',windup:1.54,speed:46,damage:465,impact:125,blastRadius:6.8}},
      phases:[{at:1,rotation:['beam','rush','rocket'],recovery:1.25,opening:1.05},{at:.50,rotation:['rocket','beam','rush'],recovery:1.05,opening:1.05}]}},
  spam:{name:'스팸 봇',model:'spam',flightRole:'skirmisher',hp:610,speed:16,altitude:0,range:33,cycle:2.1,damage:348,volley:{windup:.66,count:3,interval:.14,speed:75,reach:142,impact:110},stability:220,radius:2.6},
  drone:{name:'클릭베이트 드론',model:'drone',flightRole:'interceptor',hp:490,speed:23,altitude:9,range:45,cycle:1.73,damage:285,volley:{windup:.53,count:2,interval:.18,speed:91,reach:148,impact:95},stability:170,radius:2.3},
  shrimp:{name:'새우 예수 골렘',model:'shrimp',flightRole:'heavy',guard:{frontCos:.49,upperSlope:.43,damage:.22,impact:.20},hp:15400,speed:15,altitude:0,range:30,stability:1300,staggerDuration:1.48,radius:5.2,
    boss:{counter:{name:soy.name,ray:true,windup:.70,count:3,interval:.17,speed:115,reach:128,impact:175,damage:1450},patterns:shrimpPatterns,rack:supportRack('shrimp',shrimpPatterns),heal:'heal',healBelow:.67,healCooldown:28,engageRange:164,
      phases:[{at:1,rotation:['soy','mortar','charge','storm','missile'],recovery:1,opening:.88},
        {at:.70,rotation:['barrage','laserTrain','charge','judgment','storm','mortar'],recovery:.94,opening:.88},
        {at:.35,rotation:['crown','laserTrain','missile','charge','judgment','storm','soy'],recovery:.86,opening:.96}]}},
};
const helloWorld = {
  id:'hello-world',episode:1,title:'로그인: 헬로 월드',place:'아키텍처 걸프 · 제1 로그인 게이트',
  checkpointVersion:3,legacyCheckpointLayouts:['1cvi6lp','3vd1sy','qe0kgu'],checkpointAliases:{'spillway-exit':'drydock'},
  summary:['로그인 게이트에 미인증 트래픽이 몰려온다.','파트너와 한 기체에 탑승해 위조 로그인 신호를 추적하고 제1 게이트의 골렘을 격파하라.'],
  briefing:'죽은 검역관의 목소리로 제1 게이트가 열린다. 검역·취수 소대의 핵심기 두 기씩을 격파하며 블랙박스와 위조 신호를 추적하라. 여수로의 응축기 방벽기를 격파하고 송신기를 차단하면 건선거 정비 선창이 열린다. 패드를 통과하면 기록되며, 착지하면 한 번 수리·재무장할 수 있다. 호위대와 폐선 유물은 추가 보수 대상이다.',
  openingArt:'./assets/art/first-contact.webp',fieldArt:'./assets/art/horizon.webp',landmark:'GATE  01',victory:'로그인 게이트 확보',
  skyContours:{url:'./assets/art/horizon-contours.bin',flightBake:'./assets/art/quay-contours-xr.webp',zenith:0x206f94,nadir:0x7096aa},
  objectives:operation.sites.map(site=>site.objective),checklist:operation.checklist,winLabel:'검역·취수 소대의 핵심기와 응축기 방벽기를 격파하고 골렘을 파괴한다. 유물을 추적해 온 호위대장이 있으면 함께 격파.',
  english:['HELLO','WORLD.'], area:'LOGIN GATE', biome:'datacenter', seed:1701, start:{x:operation.start[0],z:operation.start[1]},
  atmosphere:{density:.92,
    // Low water vapour along the estuary, intake channels and the flooded approach to drydock. Metres, XYZ then radii.
    banks:[[-34,3.8,492,108,5.2,28],[60,6,426,103,7,37],[-84,5.6,297,122,7.5,42],
      [36,5.0,192,113,9.1,42],[-62,6.8,47,123,9.0,36],[68,4,-94,125,6.4,44],[-64,7.0,-207,148,9.2,42]],
    vents:['scan-bank','cooling-north','pump-bank','cooling-west','spillway-bank','compressor','boss-east']},
  limits:operation.field.limits, field:{...operation.field,serviceRoads}, features:operation.features, tiles:release.tiles, structures, blocks:mapBlocks,overhangs:mapBlocks.filter(b=>b.bottom!=null),harbor:makeLoginHarbor(operation),
  zones:[{id:'relic',name:'구시대의 유물',x:relic.at[0],z:relic.at[1],radius:relic.radius,maxAltitude:relic.maxAltitude,signalRange:relic.signalRange,reward:relic.reward,radio:'relic'}],
  waves,patrols:operation.patrols,chase:operation.chase,engagement:operation.engagement,bounties:operation.bounties,
  checkpoints:operation.checkpoints,services:operation.services,reinforcements:operation.reinforcements,
  win:{all:[{allTasksComplete:true},...operation.engagement.requiredTargets.map(defeated=>({defeated})),{reinforcementsDefeated:true}]},reward:1800,
  crewCues:{start:'launch',bossDown:'bossDown',clear:'clear',wardenArrival:'warning'},
  crewLines:{start:[operation.sites[0].radio],wardenArrival:['건선거 우현 위, 아멘 호위대장이에요! 둘의 사선이 겹쳐요. 한 기체를 먼저 떼어 놓읍시다.']},
  radio:{
    convoyEscape:['위조 신호 운반기','검역반 이상 없음. 제1 로그인 게이트, 개방 요청.','shrimp'],
    convoyCut:['지피','운반기 송신이 끊겼어. 수문 코드를 확보했어. 건선거도 아직 우릴 몰라.','gpi'],
    convoyCutLate:['지피','후송 신호를 끊었어. 골렘 사선을 계속 봐.','gpi'],
    convoyDelivered:['위조 신호 운반기','운반 완료. 건선거에 침입기 항적을 전송한다.','shrimp'],
    underpass:['검역관의 기록','검역 기록 열일곱. 내 목소리로 문을 열라는 명령은 전부 폐기해.','clippy'],
    survivor:['검역반 생존자','여수로 하단에 사람이 있어요. 아직 수문을 열지 마요!','clippy'],
    manifest:['화물선 승무원','입항 명단이 전부 아멘으로 바뀌었어. 화물칸에서 기도 소리가 들려.','clippy'],
    intercept:['새우 예수 골렘','부두의 모든 댓글은 나의 것이다. 아멘이라 적어라!','shrimp'],
    start:['지피',operation.sites[0].radio,'gpi'],
    boss:['새우 예수 골렘','왜 댓글에 아멘을 적지 않는 것이냐…! 무정한 인간이여, 간장게장 빔을 받아라!','shrimp'],
    relic:['클리피','유물을 복원했어요. 300C예요! 송신 신호가 건선거까지 퍼졌어요.','clippy'],
    wardenArrival:['아멘 호위대장','폐선에서 보낸 송신, 잘 받았다. 건선거 우현으로 강하한다!','shrimp'],
    enrage:['새우 예수 골렘','아멘! 만수무강 심판을 맞이하라!','shrimp'],
    bossDown:['지피','타깃 소멸 확인. 구운 새우 냄새 데이터는 환기 처리하겠습니다.','gpi'],
    clear:['지피','훌륭한 지휘였습니다, 파트너님. 격납고로 귀환하시죠.','gpi'],
  },
};
export const stageList=[helloWorld,...followupStages(shrimpPatterns)];
export const stages=Object.fromEntries(stageList.map(stage=>[stage.id,stage]));
export const firstStage=helloWorld;
