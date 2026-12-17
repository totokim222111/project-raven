import {clamp} from '../engine/space.mjs';

export const highwayLength=4800, roadHalfWidth=32, railOffset=-42;
export const highwayInk={night:0x0b0e14,cyan:0x06b6d4,orange:0xff6b00,blue:0x3b82f6};
const pitch=[
  [0,60],[700,60],[2150,110],[2200,110],[2480,80],[3170,160],[3800,127],[4800,121],
];
function heightAt(s){
  const i=pitch.findIndex(([end])=>end>s);
  if(i<1)return i===0?pitch[0][1]:pitch.at(-1)[1];
  const [a,y]=pitch[i-1],[b,h]=pitch[i];
  const t=(s-a)/(b-a);
  return y+(h-y)*t*t*(3-2*t);
}
const curve=s=>s>2200&&s<3800?.61*Math.sin((s-2200)*Math.PI/800)*Math.sin((s-2200)*Math.PI/1600):0;
const stride=10, start=-180, end=5000;
const spine=[{x:0,z:2580}];
for(let s=start;s<end;s+=stride){
  const p=spine.at(-1),yaw=curve(s+stride/2);
  spine.push({x:p.x+stride*Math.sin(yaw),z:p.z-stride*Math.cos(yaw)});
}
const spurWidth=s=>s>=260&&s<=470?Math.min(30,(s-260)*1.25,(470-s)*1.25):0;
export function highwayPoint(s,side=0){
  const t=(clamp(s,start,end-.001)-start)/stride,i=Math.floor(t),f=t-i;
  const a=spine[i],b=spine[i+1],yaw=curve(s);
  return {x:a.x+(b.x-a.x)*f+side*Math.cos(yaw),z:a.z+(b.z-a.z)*f+side*Math.sin(yaw),
    height:heightAt(s)+(side>32&&spurWidth(s)>0?Math.min(2,(side-32)*.12):0),yaw,s,side};
}
export function highwayStation(x,z){
  let lo=start,hi=end;
  // Project onto the moving road frame. The curve is shallow enough that
  // projection remains monotone throughout the playable width.
  for(let i=0;i<13;i++){
    const mid=(lo+hi)/2,p=highwayPoint(mid);
    if((x-p.x)*Math.sin(p.yaw)-(z-p.z)*Math.cos(p.yaw)>0)lo=mid;
    else hi=mid;
  }
  const p=highwayPoint((lo+hi)/2);
  p.side=(x-p.x)*Math.cos(p.yaw)+(z-p.z)*Math.sin(p.yaw);
  return p;
}
export function highwaySurface(x,z,y){
  const {s,side,height}=highwayStation(x,z);
  if(s<-145||s>4920)return null;
  const right=roadHalfWidth+spurWidth(s);
  const top=height+(side>32&&side<=right?Math.min(2,(side-32)*.12):0);
  if(side>=-roadHalfWidth&&side<=right&&y>=top-1.4)return top;
  if(Math.abs(side-railOffset)<4.2&&y>=height+.25)return height+1.1;
  if(s>=910&&s<=4370&&side>=34&&side<=49&&y>=height-20)return height-18;
  return null;
}
export const boostRings=[1000,1430,1860,2480,3030,3560,4150].map(s=>highwayPoint(s));
export const siriGate={start:306,bar:360,end:412,left:37,right:60,jump:2.25};
export const highwayCover=[
  [389,58,5,7,8],[1145,27,5,6,13],[1670,-27,4.4,7,14],
  [2746,26,5.4,6.2,9],[3380,-28,4.8,6.4,11],
  [3980,27,5.5,7.2,13],[4470,27,5.5,7.2,13],
].map(([s,side,w,h,d])=>{
  const p=highwayPoint(s,side);
  return {id:'highway-service/'+s,...p,bottom:p.height,h:p.height+h,w,d};
});
export const highwayZones=[
  {id:'highway-a',name:'제1 톨게이트',s:0},
  {id:'highway-b',name:'하이웨이 가속 직선로',s:800},
  {id:'highway-c',name:'3번 교각 루프',s:2200},
  {id:'highway-d',name:'최종 교량',s:3800},
].map(zone=>({...highwayPoint(zone.s),...zone}));
export const trainInitialStation=890;
const railChainage=[0];
for(let s=start;s<end;s+=stride){
  const a=highwayPoint(s,railOffset),b=highwayPoint(s+stride,railOffset);
  railChainage.push(railChainage.at(-1)+Math.hypot(b.x-a.x,b.height-a.height,b.z-a.z));
}
export function railMetres(station){
  const sample=(clamp(station,start,end-.001)-start)/stride,i=Math.floor(sample);
  return railChainage[i]+(railChainage[i+1]-railChainage[i])*(sample-i);
}
export function railStation(metres){
  let lo=0,hi=railChainage.length-1;
  while(hi-lo>1){
    const mid=(lo+hi)>>1;
    if(railChainage[mid]<=metres)lo=mid;else hi=mid;
  }
  return start+stride*(lo+clamp((metres-railChainage[lo])/(railChainage[hi]-railChainage[lo]),0,1));
}
export const trainTerminalStation=highwayZones.at(-1).s,trainTerminalSeconds=180;
export const trainBrakingSeconds=5;

// Positions are floor pivots. Angles use the game heading (+Z models turn by PI).
export const highwayLandmarks={
  'tollgate-arch':[{...highwayPoint(200),width:70,modelHeight:35}],
  'rest-area-deck':[{...highwayPoint(360,53),width:40,depth:60}],
  'bay-bridge-pylon':[2570,3290].map(s=>({...highwayPoint(s),height:0,width:132,modelHeight:160})),
  'terminal-tunnel-portal':[{...highwayPoint(4800,-11),width:90,modelHeight:50}],
  'highway-sign-gantry':[420,755,1225,1740,2125,3710,4220,4550].map(s=>highwayPoint(s)),
  'highway-light-pole':Array.from({length:126},(_,i)=>[-30,30].map(x=>highwayPoint(-110+i*40,x))).flat(),
};

// Every socket is local to its own car's bottom pivot (+Z is forward).
export const trainLayout=[
  {name:'train-loco',length:32,sockets:{
    'socket-turret-1-1':[-1.55,7,7],'socket-turret-1-2':[1.55,7,-8],
    'socket-engine-core':[0,6,12],
  }},
  {name:'train-car-2',length:26,sockets:{
    'socket-turret-2-1':[-1.55,7,8],'socket-turret-2-2':[1.55,7,-8],'socket-core-2':[0,7,0],
  }},
  {name:'train-car-3',length:26,sockets:{
    'socket-turret-3-1':[-1.55,7,8],'socket-turret-3-2':[1.55,7,-8],'socket-core-3':[0,7,0],
  }},
  {name:'train-car-4',length:26,sockets:{'socket-core-4':[0,7,0]}},
  {name:'train-car-5',length:26,sockets:{}},
];
export const trainWidth=6,trainHeight=7,carGap=2,trainCruiseRatio=.825;
let cursor=0;
for(const car of trainLayout){
  car.offset=cursor+car.length/2;
  cursor+=car.length+carGap;
}
export function trainCars(nose){
  return trainLayout.map(car=>{
    const p=highwayPoint(railStation(railMetres(nose)-car.offset),railOffset);
    return {...p,height:p.height+1.1,car};
  });
}
export function trainLocal(p,car){
  const dx=p.x-car.x,dz=p.z-car.z,c=Math.cos(car.yaw),s=Math.sin(car.yaw);
  return {x:-dx*c-dz*s,z:dx*s-dz*c};
}
export function trainWorld(car,x,y,z){
  const c=Math.cos(car.yaw),s=Math.sin(car.yaw);
  return {x:car.x-x*c+z*s,y:car.height+y,z:car.z-x*s-z*c};
}
export function onTrain(p,car,pad=0){
  const local=trainLocal(p,car);
  return Math.abs(local.x)<=trainWidth/2+pad&&Math.abs(local.z)<=car.car.length/2+pad;
}
