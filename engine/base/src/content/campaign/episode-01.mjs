import release from '../release.mjs';
import {makeLoginField} from './login-field.mjs';

export const gridToWorld=(col,row)=>({x:(5-row)*14,z:(7.5-col)*14});
const start=[0,585];
const fix=(name,x,z,height,radio)=>({name,at:[x,z],height,radius:30,vertical:27,...(radio&&{radio})});
const offset=([x,z],dx,dz)=>[x+dx,z+dz];
const tactics={
  spam:['스팸 봇','낮은 엄폐물 바깥으로 나와 측면에서 3점사를 나눈다.'],
  drone:['클릭베이트 드론','한 쌍이 서로 다른 고도로 진입해 착지점을 엇갈려 겨눈다.'],
  courier:['위조 로그인 운반기','검역소에서 빠져나와 협곡을 잘라 날며 건선거에 위조 신호를 보낸다.'],
  bulwark:['응축기 방벽기','수문 중앙을 방패로 닫고 쌍열포와 충각 돌진을 교대한다. 뜨거운 방열판이 열린 뒤를 노린다.'],
  amenWarden:['아멘 호위대장','집하장 후미를 맡는다. 폐선의 송신기가 켜지면 살아 있는 대장이 건선거로 직접 이동한다.'],
  shrimp:['새우 예수 골렘','방향을 바꿔 추격한 뒤 광선, 포격, 갑각 돌진을 교대한다.'],
};
function site(id,name,at,height,radius,via,objective,task,wing,targets,space,radio){
  const groups=wing.map(([enemy,type,x,z,alt])=>({unit:tactics[type][0],type,ids:[enemy],count:1,at:offset(at,x,z),alt,behavior:tactics[type][1]}));
  const instructions={
    intrusion:'블랙박스를 건지고 검역 소대의 사수·지휘 드론을 격파한다.',
    intake:'공중 관측기와 수문 사수를 격파한다. 남은 호위는 따돌릴 수 있다.',
    spillway:'위조 송신을 차단하고 응축기 방벽기를 격파하면 건선거 정비 선창이 열린다.',
    relay:'정비 선창의 진입선을 지나면 체크포인트가 기록된다. 패드에 잠깐 머무르면 한 번 보급한다.',
    amen:'건선거 입구로 들어가면 골렘이 기동한다.',
  };
  return {id,name,at,height,radius,objective,groups,targets,space,radio,approach:{via,width:34,flight:space},
    ...(id!=='amen'&&id!=='intrusion'&&{flyThrough:true}),trigger:instructions[id],...(task&&{task})};
}
const sites=[
  site('intrusion','남단 검역로',[0,510],0,42,[],'검역 소대 차단',
    {kind:'recover',name:'검역관의 블랙박스',at:[-6,519],height:0,radius:22,vertical:14,seconds:.65,done:'검역관의 실제 음성과 일치해. 뒤에서 날아간 운반기가 죽은 사람의 목소리를 쓰고 있어.'},
    [['spam-1','spam',-23,-10,0],['drone-1','drone',21,-22,18],['quarantine-tail','spam',42,-33,1]],
    ['spam-1','drone-1'],'검사 차선 양쪽에 근접 사수와 지휘 드론이 있다. 왼쪽 블랙박스 위를 선회하면 두 표적을 한 번에 시야에 넣을 수 있다.',
    '닮은 목소리가 두 개야. 블랙박스를 건지고 정면의 사수와 지휘 드론을 잡아 줘.'),
  site('intake','취수 협곡 차단선',[-55,334],4,59,[fix('갈라진 검역 고가',-32,440,24,'underpass'),fix('사이펀 하부',-61,389,14)],'취수 소대 돌파',null,
    [['intake-west','spam',-26,-20,0],['intake-kite','drone',16,-23,30],['intake-east','spam',41,-5,1],['intake-roof','drone',-47,14,46]],
    ['intake-west','intake-kite'],'수문 서측 사수가 착지점을 조준하고 공중 관측기가 고가 너머로 시야를 잇는다. 두 핵심기를 격파하면 다음 신호가 열린다.',
    '수문 아래 사수 한 기, 주황 등 달린 관측기 한 기. 둘을 끊으면 여수로로 빠질 수 있어.'),
  site('spillway','방수 계단 여수로',[0,112],2,69,[fix('범람한 월류턱',-76,254,31,'survivor'),fix('정비 제방 하강선',-29,176,17)],'응축기 방벽기 격파',
    {kind:'scan',name:'여수로 차단 송신기',at:[8,124],height:2,radius:29,vertical:18,seconds:1.15,cutSeconds:.42,done:'수문이 멈췄어. 들렸지? 배 밑에 있던 사람들 살아 있어.'},
    [['condensate-screen','bulwark',8,-38,0],['drain-bank','spam',-32,-19,0],['drain-scout','drone',32,11,35]],
    ['condensate-screen'],'두 연장포가 수면을 가르며 교차하고 방패가 낮아지면 제방을 따라 돌진한다. 옆으로 비켜나 상단 방열판에 집중 사격한다.',
    '여수로 입구에 중장기! 송신기를 끊고 방벽기 등 뒤의 응축기를 쳐. 정비 선창은 그 바로 뒤야.'),
  site('relay','건선거 정비 선창',[12,-50],0,34,[fix('중계선 인양 레일',-13,21,12,'manifest')],'건선거 정비 패드 통과',null,[],[],
    '선창 중앙의 녹색 패드에서 AP와 탄약을 한 번 보급할 수 있다. 상공으로 통과해도 같은 위치에 재시도 기록이 남는다.',
    '여기가 마지막 정비 선창이야. 기록 확보. 녹색 패드에서 한 번 보급하거나 바로 북쪽 건선거로 넘어가.'),
  site('amen','제1 게이트 건선거',[4,-134],0,77,[],'새우 예수 골렘 격파',null,
    [['shrimp','shrimp',0,-66,0]],['shrimp'],'정비 선창에서 열린 갑판으로 바로 들어간다. 동쪽의 폐선에서는 호위대장이 유물 송신기를 지킨다.',
    '갑문 열렸어. 넓은 갑판에서 좌우로 벌려. 폐선 송신기를 켰다면 우현도 확인해.'),
];
const field=makeLoginField(start,sites);
const colliders=field.cover.flatMap(b=>b.volumes||[b]);
const occupied=([x,z],alt)=>colliders.some(c=>Math.abs(x-c.at[0])<c.size[0]/2+4&&Math.abs(z-c.at[1])<c.size[1]/2+4&&alt<c.size[2]+2&&alt+5>(c.bottom??0));
function patrol(id,leg,name,at,layout,behavior){
  const units=layout.map(([key,type,dx,dz,alt])=>{
    for(const [shift,depth] of [[0,0],[12,0],[-13,0],[0,15],[0,-16],[25,9],[-27,-10],[41,-15],[-41,16],[12,35]]){
      const p=offset(at,dx+shift,dz+depth);
      if(!occupied(p,alt))return {id:key,type,x:p[0],z:p[1],altitude:alt};
    }
    throw new Error('Occupied patrol '+key);
  });
  return {id,leg,name,at,radius:117,behavior,units};
}
const patrols=[
  patrol('sluice-watch','intake','위조 신호 후송조',[-27,462],[['courier-runner','courier',11,16,27],['patrol-sluice','drone',34,-27,40]],
    '운반기는 검역관의 음성을 싣고 달아난다. 곁의 드론 한 기가 후미를 엄호한다.'),
  patrol('cargo-pickets','relay','폐선 송신 감시조',[142,-81],[['amen-2','amenWarden',20,-22,0],['patrol-lift','spam',30,19,0]],
    '우현 폐선의 호위대장은 송신기에 접근하는 기체를 공격한다. 건선거로 곧장 가면 피해 갈 수 있다.'),
];
patrols[1].radius=59;patrols[1].branch='폐선 유물 회수로';
const arm=release.bossWeapons;
const chase={unit:'courier-runner',work:'spillway',dock:'amen',speed:33,
  path:[[-33,438,28],[-61,389,24],[-49,334,25],[-72,249,36],[-35,187,26],[6,123,21],[-13,21,28],[12,-49,26],[26,-136,25]]};
const departure=patrols[0].units.find(u=>u.id===chase.unit);
const traffic=[{name:'위조 로그인 운반기',site:2,patrol:patrols[0].id,unit:chase.unit,faction:'enemy',speed:chase.speed,
  points:[[departure.x,departure.z,departure.altitude],...chase.path],order:'검역로 상공에서 출발하고 여수로와 화물선 사이를 지나 건선거에 송신한다. 실제 잠금·격추가 가능한 기체다.'}];
export default {
  episode:1,start,minutes:[1,4],intent:'사망한 검역관의 목소리로 로그인 게이트가 열렸다. 위조 신호를 실은 기체의 배기선을 쫓아 범람을 멈추고 건선거의 발신자를 끊는다.',
  engagement:{optionalGuards:true,guardRadius:96,requiredTargets:sites.flatMap(s=>s.targets)},
  bounties:{spam:60,drone:80,courier:180,bulwark:300,amenWarden:420,shrimp:600},
  checklist:[
    {id:'intrusion',label:'검역 소대',wave:'intrusion',targets:sites[0].targets,task:'intrusion'},
    {id:'intake',label:'취수 소대',wave:'intake',targets:sites[1].targets},
    {id:'spillway',label:'응축기 방벽기',wave:'spillway',targets:sites[2].targets,task:'spillway'},
    {id:'relay',label:'건선거 정비 패드',checkpoint:'drydock'},
    {id:'amen',label:'새우 예수 골렘',wave:'amen',targets:sites[4].targets,reinforcements:true},
  ],
  checkpoints:[{id:'drydock',name:'건선거 정비 선창',beforeWave:'relay',x:12,z:-50,height:0,yaw:-.09}],
  services:[{id:'spillway-service',name:'건선거 정비 패드',afterTask:'spillway',afterCheckpoint:'drydock',x:12,z:-50,height:0,radius:16,vertical:8,seconds:1.4,dockSpeed:4,repair:.75,hands:.65,shoulders:.5,kits:1}],
  reinforcements:[{unit:'amen-2',wave:'amen',when:{all:[{after:'amen'},{zone:'relic'}]},x:76,z:-188,height:37,radio:'wardenArrival'}],
  chase,traffic,sites,patrols,field:field.layout,cover:field.cover,features:field.features,detours:field.detours,
  finale:{arrival:'중간보스를 쓰러뜨리면 건선거 입구의 정비 패드가 열리고, 접근하면 그 자리에서 재시도를 기록한다. 송신 전 운반기를 격추하면 골렘은 기동이 늦어진다. 동쪽 유물을 회수했고 호위대장이 살아 있다면 동일 기체가 건선거로 합류한다.',
    arena:'304 × 208m의 개방 갑판. 골렘 앞에는 쌍 갑문, 좌우에는 펌프와 제어함이 있어 포격 사이에 엄폐하고 다시 높은 각도를 잡을 수 있다.',
    beats:[
      {weapon:arm[0].name,tell:'정면에 밝은 부채꼴 선이 뜬다.',counter:'옆으로 벗어난 뒤 어깨를 향해 반격한다.'},
      {weapon:arm[1].name,tell:'발밑에 원 두 개가 고정된다.',counter:'표식이 멈춘 뒤 옆으로 퀵부스트한다.'},
      {weapon:arm[2].name,tell:'구운 새우포가 일곱 탄착점을 밝힌다.',counter:'원들이 겹치기 전에 안쪽 틈을 빠져나가고 고도를 바꾼다.'},
      {weapon:arm[3].name,tell:'골렘 발밑에 충격파가 차오른다.',counter:'올라오는 원을 도약으로 넘고 등 쪽으로 사격한다.'},
      {weapon:arm[4].name,tell:'녹색 회복장이 2.5초 동안 모인다.',counter:'집중 사격으로 회복 채널을 끊는다.'},
      {weapon:arm[2].name+' · 편대 유도탄막',tell:'날개처럼 펼쳐진 여섯 탄두가 마지막 접근에서 궤적을 고정한다. AP 35% 이하에서는 고도가 다른 세 줄에서 여섯 발씩 시차를 두고 출발한다.',counter:'첫 줄의 사선을 옆으로 끌어낸 뒤 뒤의 두 줄이 유도를 놓을 때 고도를 바꾼다. 갑판 기둥으로 남은 탄을 끊을 수 있다.'},
      {weapon:arm[3].name+' · 갑각 돌진',tell:'갑각이 낮아지고 기체 앞에 돌진 경로가 고정된다.',counter:'경로 옆이나 위로 빠져나가 멈춘 골렘의 측면을 잡는다.'},
      {weapon:arm[0].name+' · 삼연 절단선',tell:'서로 다른 세 직선에 에너지가 순서대로 모인다.',counter:'첫 조준선 밖으로 이동하고 다음 선을 다시 가로지르는 타이밍을 잡는다.'},
      {weapon:arm[1].name+' · 쌍열 파열탄',tell:'두 탄두가 시차를 두고 접근한다. 폭발은 벽과 지면에서 시작한다.',counter:'착탄점과 8.4m 이상 거리를 벌리고 기둥으로 폭압을 차폐한다.'},
    ],clear:'검역·취수 소대의 핵심기 네 기를 격파하고 블랙박스와 여수로 송신기를 확보한다. 응축기 방벽기, 건선거의 골렘과 합류한 보스를 격파한다. 기본 보수 1,800C와 기체별 현상금을 정산한다.',
    failure:'기체 AP가 소진되면 정비 선창 통과 후에는 같은 패드에서 재개한다. 한 번 받은 보급 내역과 격파 보수는 출격 기록에 남는다.'},
  optional:'위조 운반기는 180C. 송신 전에 격추하면 여수로 차단 시간이 0.42초로 줄고 골렘의 경계가 늦어진다. 동쪽 폐선 유물은 300C이며 호위대장이 생존했다면 건선거에서 둘을 상대한다.',
};
