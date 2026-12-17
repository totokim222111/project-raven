import {at,clamp} from '../engine/space.mjs';

const origin=1150;
export const station=z=>origin-z;
export const zoneStart={A:0,B:620,C:1100,D:1650};
export const plaza={entrance:1210,center:1350,exit:1490,halfWidth:140};
export const exitLine=2300;
export const exitHalfWidth=49;
export const runwayPitch=40;
export const runwayStart=1650;
export const runwayCount=16;
export const runwayEnd=runwayStart+runwayCount*runwayPitch;
export const runwayWidth=30;
export const observation={x:69,s:820,radius:19,seconds:1.6};
export const bannerStations=[180,321,476];
export const bannerTerminal=i=>borderPoint(bannerStations[i]-15,i%2?-21:21);
export const bannerWidth=57;
export const bannerHeight=12;
export const fallDepth=18;
export const collapseWarning=1.5;
export const advanceCollapse={trigger:1682,row:3,piece:4,x:7.5};
export const rockBottom=-125;
export const incineratorRidge={inner:-61,outer:-151,start:1500};
export const incineratorMotion={
  scale:1.7,stride:14,stance:.60,lift:4.6,beamSocket:'socket-beam',beamAxis:[0,0,1],
  rotations:{coxa:{Y:[-25,25],X:[-12,18]},femur:{X:[-38,34]},tibia:{X:[-48,37]},tarsus:{X:[-30,36]}},
};
const gradient=[[-120,0],[0,4],[182,12],[330,18],[485,32],[620,28],[820,37],[1020,68],
  [1210,30],[1490,30],[1650,30],[1890,8],[2090,-20],[2290,-40],[2500,-40]];
export function borderHeight(s){
  for(let i=1;i<gradient.length;i++){
    const [right,b]=gradient[i];
    if(s>right)continue;
    const [left,a]=gradient[i-1];
    return a+(b-a)*clamp((s-left)/(right-left),0,1);
  }
  return gradient.at(-1)[1];
}
export const borderPoint=(s,x=0,lift=0)=>({s,x,z:origin-s,height:borderHeight(s)+lift});
// The shelf broadens out of the courtyard bank and overlooks the broken deck.
export const ridgeHeight=s=>borderHeight(s)+clamp((s-incineratorRidge.start)/(runwayStart-incineratorRidge.start),0,1)*
  (9+3*Math.sin(s*.017));
export const runwayIndex=s=>Math.floor((s-runwayStart)/runwayPitch);
export const runwayPosition=i=>runwayStart+(i+.5)*runwayPitch;
export const collapseStations=i=>Array.from({length:6},(_,n)=>runwayPosition(i)+(1-Math.floor(n/2))*runwayPitch/3);
export const chunkIndex=(s,x)=>Math.min(2,Math.floor(((runwayIndex(s)+1)*runwayPitch+runwayStart-s)/(runwayPitch/3)))*2+Number(x>0);
export function roadWidth(s){
  if(s>=plaza.entrance&&s<=plaza.exit)return Math.min(140,65+Math.min(s-plaza.entrance,plaza.exit-s)*1.15);
  return s>=620&&s<1080?95:s>=runwayEnd?52:42;
}
export function ground(x,z){
  const s=station(z);
  if(s>=runwayStart&&s<=2460&&x<=incineratorRidge.inner&&x>=incineratorRidge.outer)return ridgeHeight(s);
  if(s>=runwayStart&&s<runwayEnd&&Math.abs(x)>runwayWidth/2||s>=runwayEnd&&Math.abs(x)>52||s>2430)return rockBottom;
  const bank=s<runwayStart?Math.min(15,Math.max(0,Math.abs(x)-roadWidth(s))*.20):0;
  return borderHeight(s)-bank;
}
export const towerSites=[[-103,1260],[103,1260],[-133,1410],[103,1440]];
export function groundEntry(a,b){
  const steps=Math.max(1,Math.ceil(Math.hypot(a.x-b.x,a.z-b.z)/5));
  let previous=0;
  for(let i=1;i<=steps;i++){
    const t=i/steps,p=at(a,b,t);
    const f=ground(p.x,p.z);
    if(p.y<=f&&a.y>ground(a.x,a.z)){
      const q=at(a,b,previous),gap=q.y-ground(q.x,q.z),sink=f-p.y;
      return previous+(t-previous)*gap/Math.max(.001,gap+sink);
    }
    previous=t;
  }
  return Infinity;
}
export function block(id,s,x,w,d,height,lift=0){
  const p=borderPoint(s,x,lift);
  return {id,x,z:p.z,w,d,bottom:p.height,h:p.height+height};
}
// COLLIDE-4: the two blast-door seals join stage.blocks only while closed (stage06 gate()), after attachSolids has
// flagged the boundaries, so they carry the course-boundary flag themselves (collider-boundary.mjs lists both ids).
// Their bottom stood at the road height while the ground banks up to 15 m lower beside the road: a frame slipped under
// a seal at the side and stayed wedged there. The seal now reaches the banked ground; the hatch keeps its drawn height
// (drawnBottom, border-field blastDoors).
const seal=(id,s,w,d,height)=>{const b=block(id,s,0,w,d,height);return {...b,drawnBottom:b.bottom,bottom:b.bottom-15.5,boundary:true};};
export const closedGate=seal('duo-entry',plaza.entrance-8,286,5,106);
export const rearGate=seal('runway-entry',plaza.exit+8,290,6,110);
export const observationCover=Array.from({length:10},(_,i)=>{
  const s=650+Math.floor(i/2)*94+(i%2)*34,x=(i%2?1:-1)*(21+i%3*6);
  return block('observation-service-'+i,s,x,8+i%3*2,8+i%2*4,3+i%3*2);
});
export const borderServiceGroups=Object.entries(zoneStart).flatMap(([zone,start],i)=>{
  const end=Object.values(zoneStart)[i+1]??exitLine;
  return Array.from({length:Math.ceil((end-start)/100)},(_,n)=>{
    const cellStart=start+n*100,span=Math.min(100,end-cellStart);
    return [-1,1].map(side=>{
      const s=cellStart+span*(side<0?.31:.71);
      const courtyard=s>=plaza.entrance&&s<=plaza.exit;
      const x=side*({A:34,B:47,C:courtyard?77:36,D:48}[zone]+2*(n%2));
      return {...borderPoint(s,x),zone,side};
    });
  }).flat();
});
export const borderCover=[
  ...observationCover,
  ...[214,346,497].flatMap(s=>[-1,1].map(side=>block('arch-column-'+side+'/'+s,s,side*34,10,15,31))),
  ...[-1,1].flatMap(side=>[162,308,462,568,675,750,868,956,1071].map((s,i)=>
    block('service-cover-'+side+'/'+i,s,side*(s>=620?i%2?99:105:i%2?40:34),8+i%3*3,11,3.2+i%3*2))),
  block('sovereign-server-core',plaza.center,0,19,19,28),
  ...towerSites.map(([x,s])=>block('tower-'+Math.sign(x)+'/'+s,s,x,13,13,34)),
  ...[-1,1].flatMap(side=>[1233,1309,1391,1467].map((s,i)=>
    block('plaza-edge-'+side+'/'+i,s,side*(i===0||i===3?116:141),12,76,45))),
];
