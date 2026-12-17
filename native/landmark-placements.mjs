import {borderPoint,bannerStations,runwayCount,runwayPosition,towerSites} from './border-layout.mjs';

/** World-space bottom pivot, yaw and desired size along the model's dominant axis. */
export const landmarks=[
  {
    'A__server-rack-ravine':[
      {position:[-33,0,890],yaw:.21,size:59},{position:[36,0,943],yaw:-.31,size:51},
      {position:[-36,0,1019],yaw:.46,size:54},{position:[39,0,809],yaw:-.30,size:63},
    ],
    'B__spillway-wreck':[{position:[-76,1.5,425],yaw:-1.43,pitch:.13,roll:-.10,size:116}],
    'C__quarantine-crown':[{position:[-88,5.2,155],yaw:.35,size:141,scale:[1,1.42,1]}],
    'D__crimson-sea-gate':[{position:[4,0,-343],yaw:0,size:136}],
  },
  {
    'A__sodium-gantry':[{position:[0,0,1800],yaw:0,size:108}],
    'B__weight-server-vault':[
      {position:[-34,0,1335],yaw:.13,size:39},{position:[37,0,1128],yaw:-.21,size:34},
    ],
    'C__workshop-slip':[{position:[91,15,754],yaw:-.21,size:68}],
    'D__pirate-flagship':[{position:[-151,-12,2],yaw:1.28,pitch:.11,roll:-.13,size:301,scale:[1,1.33,1]}],
  },
  {
    'A__suspension-pylons':[{position:[0,9.65,347],yaw:0,pitch:Math.atan(40/450),size:126}],
    'B__broadcast-spire':[{position:[0,0,-18],yaw:0,size:280}],
    'C__transmission-array':[
      {position:[-63,160,-57],yaw:.16,size:37},{position:[42,160,-43],yaw:-.64,size:37},
      {position:[-55,160,46],yaw:.70,size:36},{position:[51,160,37],yaw:-.28,size:36},
    ],
    'D__spire-crown':[{position:[0,220,-18],yaw:-.1,size:64}],
  },
  {
    'A__frame-colonnade':[{position:[0,12.75,771],yaw:0,size:79}],
    'B__rendering-gallery':[{position:[-52,30,259],yaw:.24,size:105}],
    'C__stained-glass-dome':[{position:[0,48,-325],yaw:0,size:220}],
    'C__armillary-sphere':[{position:[0,52,-325],yaw:.22,size:110}],
    'D__orbital-telescope-pair':[
      {position:[-70,68,-768],yaw:.32,size:46},{position:[65,68,-796],yaw:-.38,size:46},
    ],
  },
];

const place=(s,x=0,lift=0,yaw=0,extra={})=>{
  const p=borderPoint(s,x,lift);
  return {position:[p.x,p.height,p.z],yaw,s,...extra};
};
const walls=[214,1552].flatMap(s=>[-1,1].flatMap(side=>Array.from({length:20},(_,i)=>{
  const p=i%4===3,group=Math.floor(i/4),piece=i%4;
  return {key:p?'pylon':'wall',row:place(s,side*(60+group*136+(p?108:piece*40)))};
}))).filter(({row})=>!(row.s===1552&&row.position[0]<0&&row.position[0]>-140));
export const borderLandmarks={
  'A__customs-arch-gate':[place(214),place(346),place(497)],
  'A__border-wall-segment':walls.filter(e=>e.key==='wall'&&e.row.s<1000).map(e=>e.row),
  'A__wall-pylon':walls.filter(e=>e.key==='pylon'&&e.row.s<1000).map(e=>e.row),
  'A__checkpoint-booth':bannerStations.flatMap(s=>[-25,-15,-5,5,15,25].map(x=>place(s+19,x))),
  'B__observation-pod':[place(820,69)],
  'C__sovereign-server-core':[place(1350)],
  'C__border-watchtower':towerSites.map(([x,s])=>place(s,x,0,x>0?-.18:.18)),
  'D__border-wall-segment':walls.filter(e=>e.key==='wall'&&e.row.s>1000).map(e=>e.row),
  'D__wall-pylon':walls.filter(e=>e.key==='pylon'&&e.row.s>1000).map(e=>e.row),
  'D__runway-segment':Array.from({length:runwayCount},(_,i)=>{
    const s=runwayPosition(i),rise=borderPoint(s-20).height-borderPoint(s+20).height;
    return place(s,0,-14,0,{index:i,pitch:-Math.atan2(rise,40)});
  }),
};
