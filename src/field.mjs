export const zones=[
  {start:0,end:480,name:'폐기 모델 협곡',code:'A'},
  {start:480,end:980,name:'침수 여수로',code:'B'},
  {start:980,end:1380,name:'항만 검역 방벽',code:'C'},
  {start:1380,end:1850,name:'제1 항만 게이트',code:'D'}
];
export const scanSites=[
  {x:24,z:-105,name:'오염된 모델 카드',tag:'격리 잔해 01'},
  {x:-46,z:-210,name:'롤백 체크포인트',tag:'격리 잔해 02'},
  {x:52,z:-318,name:'격리 코어',tag:'격리 잔해 03'},
  {x:4,z:-444,name:'RAVEN-00',tag:'미등록 카드'}
];
export const wreck={x:-112,y:-5,z:-734,name:'폐선 송신기'};
export const canalGate={x:28,z:-970},wallGate={x:6,z:-1370},arena={x:1,z:-1592,r:130};
export const unitTypes={
 spam:{name:'스팸 봇',ap:750,acs:280,size:4.1,reward:1000,attack:22,range:195,period:1.9},
 drone:{name:'클릭베이트 드론',ap:520,acs:200,size:3.1,reward:1200,attack:35,range:225,period:2.6},
 courier:{name:'위조 로그인 운반기',ap:2800,acs:850,size:6.4,reward:4500,attack:55,range:240,period:2.3},
 wall:{name:'응축기 방벽기',ap:4200,acs:1100,size:8.2,reward:6000,attack:140,range:165,period:3.0},
 ace:{name:'아멘 호위대장',ap:6800,acs:1350,size:5.6,reward:0,attack:85,range:230,period:1.35},
 boss:{name:'새우 예수 골렘',ap:16500,acs:2200,size:14.5,reward:0,attack:450,range:330,period:3.2}
};
export function terrainHeight(x,z){
  const d=-z;const interp=(a,b)=>Math.max(0,Math.min(1,(d-a)/(b-a)));
  const trench=Math.min(1,Math.max(0,(-x-30)/58));
  if(d<480)return 3+8*Math.sin(d*.012)*Math.min(1,d/80)*Math.min(1,(480-d)/100);
  if(d<980)return 3-21*trench*Math.min(interp(480,570),1-interp(882,980));
  if(d<1380)return 3+15*Math.sin(Math.PI*interp(980,1380));
  return 3;
}
export const groups={
 alarm:[['spam',-44,476],['spam',-19,493],['spam',33,485],['spam',56,510]],
 canal:[['spam',52,570],['spam',-5,615],['spam',76,635],['spam',24,714],['spam',60,760],['drone',-18,600,32],['drone',97,650,40],['drone',-34,718,33],['drone',45,775,39],['courier',46,804,11]],
 wreck:[['spam',-134,700],['spam',-97,764],['spam',-146,785],['ace',-110,826,40]],
 wall:[['wall',-22,1084],['wall',27,1246],['spam',45,1065],['spam',-43,1148],['spam',40,1214],['spam',-44,1270],['drone',-76,1110,38],['drone',61,1240,42]],
 boss:[['boss',1,1604]], reinforcements:[['drone',-68,1603,54],['drone',77,1633,59],['drone',15,1680,71]]
};
// Solid cover and step heights use the same metre coordinates in the renderer and simulation.
export const cover=[
  {x:-76,z:-163,w:20,d:56,h:27},{x:84,z:-271,w:20,d:64,h:30},
  {x:-111,z:-401,w:27,d:42,h:34},{x:60,z:-649,w:21,d:34,h:11},
  {x:-58,z:-815,w:19,d:42,h:19},{x:76,z:-868,w:35,d:20,h:13},
  {x:-84,z:-1045,w:26,d:47,h:24},{x:47,z:-1085,w:25,d:46,h:18},
  {x:0,z:-1153,w:27,d:42,h:13},{x:-59,z:-1221,w:31,d:24,h:23},
  {x:82,z:-1280,w:36,d:26,h:30},
  ...[[-98,1533],[101,1526],[-96,1672],[104,1661]].map(([x,d])=>({x,z:-d,w:9,d:10,h:53,crane:true}))
];
export function surface(x,z){
  let h=terrainHeight(x,z);
  for(const b of cover)if(Math.abs(x-b.x)<b.w/2&&Math.abs(z-b.z)<b.d/2)h=Math.max(h,terrainHeight(b.x,b.z)+b.h);
  return h;
}
export function obstruction(a,b){
  const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z;
  for(const box of cover){
    const base=terrainHeight(box.x,box.z);let enter=0,exit=1;
    for(const [origin,delta,min,max] of [[a.x,dx,box.x-box.w/2,box.x+box.w/2],[a.y,dy,base,base+box.h],[a.z,dz,box.z-box.d/2,box.z+box.d/2]]){
      if(Math.abs(delta)<.0001){if(origin<min||origin>max){exit=-1;break;}}
      else {const near=(min-origin)/delta,far=(max-origin)/delta;enter=Math.max(enter,Math.min(near,far));exit=Math.min(exit,Math.max(near,far));}
    }
    if(enter<=exit&&exit>.005&&enter<.995)return true;
  }
  return false;
}

export function standingSurface(x,z,feet){
 const d=-z,j=Math.round((d-500)/32);const deck=j>=0&&j<15&&j!==4&&j!==5&&Math.abs(d-(500+j*32))<=15.6&&x>=37.4&&x<=76.5;
 return Math.max(surface(x,z),deck&&feet>=11.65?13.5:-99);
}

// Used for native lock sightlines, moving projectiles and blade filaments.
// The tallest part of the roadbed is 18 m. Most airborne segments can skip sampling.
function groundEntry(a,b){
  if(Math.min(a.y,b.y)>18)return Infinity;
  const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z;
  const gap=t=>a.y+dy*t-terrainHeight(a.x+dx*t,a.z+dz*t);
  if(gap(0)<0)return 0;
  const steps=Math.max(1,Math.ceil(Math.hypot(dx,dz)/5));
  for(let i=1;i<=steps;i++){
    if(gap(i/steps)>0)continue;
    let lo=(i-1)/steps,hi=i/steps;
    for(let j=0;j<9;j++){const mid=(lo+hi)/2;if(gap(mid)>0)lo=mid;else hi=mid;}
    return hi;
  }
  return Infinity;
}
const decks=Array.from({length:15},(_,i)=>i).filter(i=>i!==4&&i!==5)
  .map(i=>({x:56.95,z:-500-i*32,w:39.1,d:31.2,bottom:10.5,h:13.5}));
export const harborStage={
  id:'raven-harbor-01',seed:301,start:{x:0,z:0},waves:[],zones:[],
  limits:{x:194,z:1850,ceiling:169.8},groundHeight:terrainHeight,groundEntry,
  blocks:[...cover.map(b=>({...b,bottom:terrainHeight(b.x,b.z),h:terrainHeight(b.x,b.z)+b.h})),...decks],
  overhangs:decks
};
