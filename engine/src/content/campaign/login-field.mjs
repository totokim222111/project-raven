import {shapePortStructures} from '../login-harbor.mjs';

const offset=([x,z],dx,dz)=>[x+dx,z+dz];
function along(a,b,t,side=0){
  const dx=b[0]-a[0],dz=b[1]-a[1],n=Math.hypot(dx,dz);
  return [a[0]+dx*t-side*dz/n,a[1]+dz*t+side*dx/n];
}
function lineDistance(p,a,b){
  const dx=b[0]-a[0],dz=b[1]-a[1];
  const t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dz)/(dx*dx+dz*dz)));
  return Math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dz);
}
function cover(id,kind,name,at,size){
  const [x,z]=at,[w,d,h]=size;
  const part=(part,x,z,w,d,h)=>({part,at:[x,z],size:[w,d,h]});
  let volumes;
  if(kind==='pipeline'){
    volumes=[part('base',x,z,w,d,h*.45),...[-1,1].map((s,i)=>part('pipe-'+i,x+s*w*.24,z,w*.44,d*.96,h))];
  }else if(kind==='freight'){
    volumes=[part('base',x,z,w,d,h*.51),...[-1,1].map((s,i)=>part('hold-'+i,x+s*w*.25,z+s*d*.075,w*.43,d*.72,h))];
  }else if(kind==='cooler'){
    const stack=Math.min(w*.65,d*.39);
    volumes=[part('base',x,z,w,d,h*.47),...[-1,1].map((side,i)=>part('stack-'+i,x,z+side*d*.235,stack,stack,h))];
  }else if(kind==='relay'){
    volumes=[part('base',x,z,w,d,h*.28),part('equipment',x,z,w*.76,d*.66,h*.51),part('array',x,z,w*.50,d*.38,h)];
  }else if(kind==='control'){
    volumes=[part('base',x,z,w,d,h*.64),part('cabin',x+w*.07,z+d*.06,w*.71,d*.70,h)];
  }
  return {id,kind,name,at,size,...(volumes&&{volumes})};
}
function shore(points,width,phase){
  const samples=[points[0]];
  for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i],n=Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/53);
    for(let j=1;j<=n;j++)samples.push(along(a,b,j/n));
  }
  const edge=side=>samples.map((p,i)=>{
    const a=samples[Math.max(0,i-1)],b=samples[Math.min(samples.length-1,i+1)],dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz)||1;
    const widthHere=width*(.90+.21*Math.sin(i*.56+phase+side)+.14*Math.sin(i*1.41+phase))*.5;
    const shift=side*widthHere+14*Math.sin(i*.41+phase);
    return [p[0]-dz*shift/l,p[1]+dx*shift/l];
  });
  return [...edge(1),...edge(-1).reverse()];
}
function rectangle([x,z],w,d){
  return [[x-w/2,z-d/2],[x+w/2,z-d/2],[x+w/2,z+d/2],[x-w/2,z+d/2]];
}
function ribbon(points,width){
  const normals=points.slice(1).map(([x,z],i)=>{
    const dx=x-points[i][0],dz=z-points[i][1],d=Math.hypot(dx,dz);
    return [-dz/d,dx/d];
  });
  const edge=side=>points.map(([x,z],i)=>{
    const a=normals[Math.max(0,i-1)],b=normals[Math.min(normals.length-1,i)];
    const m=side*width/(2*(1+a[0]*b[0]+a[1]*b[1]));
    return [x+(a[0]+b[0])*m,z+(a[1]+b[1])*m];
  });
  return [...edge(1),...edge(-1).reverse()];
}

export function makeLoginField(start,sites){
  const [quarantine,intake,spillway,relay,gate]=sites.map(s=>s.at);
  const golem=offset(gate,0,-66),relic={at:offset(gate,126,25),radius:14,maxAltitude:16,signalRange:340,reward:300};
  const limits={x:560,z:670,ceiling:104},bossArena={center:golem,size:[304,208]};
  const paths=sites.map((s,i)=>[i?sites[i-1].at:start,...s.approach.via.map(f=>f.at),s.at]);
  const road={width:34,points:[offset(start,0,82),start,...paths.flatMap(path=>path.slice(1)),golem,offset(gate,0,-174)]};
  const detours=[
    {name:'취수문 우안 보행 제방',from:1,to:2,via:[[27,468],[-34,409],[-35,369]],purpose:'동편 제방에서 EN을 회복한 뒤 두 번째 소대의 지상 사수 곁으로 내려온다.'},
    {name:'폐선 유물 회수로',from:4,to:5,via:[[75,-50],[130,-68],relic.at,[68,-145]],
      events:[{name:'클리피 유물 · 300C',at:relic.at}],purpose:'남쪽 접근등에서 화물선 우현으로 갈라져 낮은 갑판에 선다. 폐선의 송신기를 회수하면 살아 있는 호위대장이 그 신호를 듣는다.'},
  ];
  const stops=[start,...sites.map(s=>s.at)],allPaths=[...paths,...detours.map(d=>[stops[d.from],...d.via,stops[d.to]])];
  const nearest=p=>Math.min(...allPaths.flatMap(path=>path.slice(1).map((b,i)=>lineDistance(p,path[i],b))));
  const actors=sites.flatMap(s=>[s.at,...(s.task?[s.task.at]:[]),...s.groups.map(g=>g.at)]);
  const buildings=[];
  function place(id,kind,name,at,w,d,h){
    const item=cover(id,kind,name,at,[w,d,h]);buildings.push(item);return item;
  }
  // Move peripheral structures away from both the main flight line and the ground recovery route.
  function beside(id,kind,name,anchor,dx,dz,w,d,h){
    const side=Math.sign(dx)||1;
    for(let extra=0;extra<=240;extra+=12){
      const p=offset(anchor,dx+side*extra,dz),r=Math.hypot(w,d)/2;
      if(nearest(p)<r+8||actors.some(q=>Math.abs(q[0]-p[0])<w/2+8&&Math.abs(q[1]-p[1])<d/2+8))continue;
      if(buildings.some(b=>Math.abs(b.at[0]-p[0])<(b.size[0]+w)/2+2&&Math.abs(b.at[1]-p[1])<(b.size[1]+d)/2+2))continue;
      return place(id,kind,name,p,w,d,h);
    }
  }
  const rooms=[
    ['quarantine-bay','rack','검역 도크',quarantine,-40,68,19,35,15],['launch-control','control','출격 관제실',quarantine,59,44,36,55,41],
    ['scan-bank','rack','서버 검사열',quarantine,-70,-20,25,49,26],['inspection','rack','화물 검사대',quarantine,45,-58,23,38,15],
    ['cooling-north','cooler','취수장 응축탑',intake,-79,26,42,59,51],['intake-lock','pipeline','취수관 토출실',intake,-92,-83,33,52,30],
    ['pump-bank','vent','취수문 펌프동',intake,75,15,30,44,24],['cooling-west','cooler','상류 냉각탑',intake,83,-100,36,51,45],
    ['spillway-office','control','부표 관리소',spillway,90,-28,30,42,27],['spillway-bank','vent','준설 펌프실',spillway,-80,-29,32,62,24],
    ['relay-cache','rack','화차 응답기 적재창',relay,-84,35,26,40,24],['relay-west','relay','화물선 주 안테나',relay,-98,-36,31,50,79],
    ['relay-east','relay','교란 광섬유 반사판',relay,89,-28,32,52,66],['relay-dock','freight','기관 제어 선실',relay,84,45,40,59,36],
    ['freight-shed','freight','선루 위 컨테이너',relay,-65,-87,28,45,21],['lift-winch','pylon','낡은 인양 크레인',relay,70,-133,16,23,82],
    ['compressor','cooler','건선거 압력 조정탑',gate,-104,107,37,50,45],['east-ruin','ruin','폐선 침수 화물칸',gate,168,91,29,46,27],
    ['signal-wall','ruin','회수실 차폐벽',gate,84,67,19,28,13],['west-drywall','control','서쪽 건선거 격벽',gate,-156,-32,27,75,38],
    ['east-drywall','control','동쪽 건선거 격벽',gate,159,-68,26,69,40],['boss-west','rack','수문 제어함',gate,-97,-75,28,34,15],
    ['boss-east','vent','배수 펌프',gate,100,-62,25,30,12],
  ];
  for(const r of rooms)beside(...r);
  place('gate-west','gate','제1 게이트 서쪽 탑문',offset(gate,-86,-143),19,32,120);
  place('gate-east','gate','제1 게이트 동쪽 탑문',offset(gate,86,-143),19,32,120);
  place('gate-terminal','bulkhead','게이트 전산 격벽',offset(gate,0,-185),114,23,80);
  const bridges=[];
  function crossing(id,name,x,z,w,d,bottom,top){
    const slab=place(id,'viaduct',name,[x,z],w,d,top);slab.bottom=bottom;bridges.push(id);
    for(const side of [-1,1])place(id+'-'+side,'abutment',name+' 교각',[x+side*(w/2-6),z],8,d+5,top);
  }
  crossing('pressure-floodgate','사이펀 수문',-61,389,106,16,40,49);
  crossing('freight-overpass','상갑판 모노레일',-13,21,114,17,51,60);
  const spans=[];
  const geology=[['basalt','취수 수로 침식턱'],['levee','월류턱 계단제방'],['shale','화차 절개지'],['slag','자철광 적치 둑']];
  for(const [i,[kind,name]] of geology.entries()){
    const path=paths[i+1];
    for(let k=0;k<Math.min(3,path.length-1);k++){
      const seg=k;
      const a=path[seg],b=path[seg+1],side=(i+k)%2?1:-1;
      const p=along(a,b,.56,side*(86+k*11));
      const bank=beside('cut-'+i+'-'+k,kind,name,p,side*9,0,55+6*k,68+5*k,18+4*k);
      if(!bank)continue;
      const ridge=place('crest-'+i+'-'+k,kind,name+' 바위 능선',bank.at,bank.size[0]*.60,bank.size[1]*.66,k===2?119:47+i*5+k*7);
      if(k===2)ridge.volumes=[{part:'crown',at:ridge.at,size:ridge.size,crownBase:84}];
    }
  }
  const utilityTrunks=paths.slice(1).map((p,i)=>({name:sites[i+1].name+' 인입선',kind:['pipe','pipe','fiber','rail'][i],width:8,points:[along(p[0],p[1],.12,-42),along(p[0],p[1],.88,-42)]}));
  const platforms=[[intake,'취수문 하부 갑판',109,72],[spillway,'여수로 정비 주기장',111,77],[relay,'중계 화물선 선창',124,81],[golem,'게이트 건선거',...bossArena.size]];
  const features=[
    {name:'검역 화물 간선',kind:'road',polygon:ribbon(road.points,road.width),effect:'검역 도크에서 취수문 아래로 들어가 여수로와 중계 화물선을 거쳐 건선거로 이어진다.'},
    ...platforms.map(([p,name,w,d])=>({name,kind:'platform',polygon:rectangle(p,w,d),effect:'낮은 갑판에서 EN을 충전하고 다음 교전 각도를 고른다.'})),
    ...utilityTrunks.map(t=>({name:t.name,kind:'deck',polygon:ribbon(t.points,t.width),effect:'화물과 동력 인입선이 다음 굽이의 방향을 가리킨다.'})),
    ...[[1,'water','협곡의 취수 물길'],[2,'water','월류턱의 급류'],[3,'scree','중계기 절개면'],[4,'silt','건선거 퇴적층']].map(([i,kind,name])=>({name,kind,polygon:shore(paths[i],i===2?102:83,i),effect:'굽이를 따라 수면과 암석이 교차한다.'})),
    {name:'클리피 수신권',kind:'zone',polygon:Array.from({length:24},(_,i)=>offset(relic.at,relic.radius*Math.cos(i*Math.PI/12),relic.radius*Math.sin(i*Math.PI/12))),effect:'폐선 갑판의 14m 수신권에서 고도 16m 아래로 내려가 송신기를 회수한다.'},
  ];
  shapePortStructures(buildings);
  return {cover:buildings,features,detours,layout:{limits,road,bossArena,spans,bridges,utilityTrunks,gate:{posts:['gate-west','gate-east'],sign:'GATE  01'},relic}};
}
