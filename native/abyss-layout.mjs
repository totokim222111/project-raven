export const zones={A:[0,600],B:[600,1250],C:[1250,1750],D:[1750,2400]};
export const ink={blue:0x0284c7,aqua:0x38bdf8,cobalt:0x467aff,orange:0xf97316,gold:0xfacc15,amber:0xfbbf24};
export const cap=43.4;
export const station=z=>1200-z;
export const floor=s=>15-135*Math.max(0,Math.min(1,(s-600)/650));
export const point=(s,x=0,height=floor(s))=>({s,x,z:1200-s,height});
export const dome={...point(2100),radius:150};
export const stall={...point(562,37),id:'abyss-stall',name:'더우바오 만두 포장마차',radius:16};
export const valves=[[768,-12],[921,10],[1104,-10]].map(([s,x],i)=>({
  ...point(s,x),id:'abyss-valve-'+(i+1),name:'냉각수 밸브 '+(i+1),radius:14,
}));
export const platforms=Array.from({length:8},(_,i)=>{
  const angle=(i+.5)*Math.PI/4;
  return {...point(dome.s+104*Math.cos(angle),104*Math.sin(angle),-119+(i%3)*4),radius:21,angle};
});
export const deckVolumes=platforms.map(p=>({platform:p,x:p.x,z:p.z,w:42,d:36.4,h:p.height,bottom:p.height-4.25}));
export const volume=(id,s,x,w,d,bottom,h)=>({id,x,z:point(s).z,w,d,bottom,h});
export const covers=[volume('abyss-core',2100,0,22,22,-120,-80),
  ...[2029,2090,2165].flatMap((s,i)=>[-1,1].map(side=>
    volume('abyss-baffle-'+i+'-'+side,s,side*[40,74,46][i],12,12,-120,-95+i*3)))];
const corridor=[
  [287,49,584,-8,82],[593,49,28,-28,82],
  [921,42,646,-131,57],[1500,44,502,-141,-36],
  [1852,47,207,-142,-28],
];
export const walls=corridor.flatMap(([s,x,d,bottom,h],i)=>[-1,1].map(side=>
  volume('abyss-wall-'+i+'-'+side,s,x*side,6,d,bottom,h)));
export const roof=[volume('abyss-corridor-roof',1500,0,91,501,-73,-69),
  volume('abyss-dome-approach-roof',1852,0,96,207,-76,-72)];
export const gate=volume('abyss-breakwater-gate',598,0,92,6,-6,82);
export const blocks=[...walls,...roof,...covers,volume('abyss-stall-back',564,44,5,16,15,23)];
export const props=Object.entries(zones).flatMap(([zone,[start,end]])=>
  Array.from({length:Math.ceil((end-start)/100)*3},(_,i)=>({
    ...point(Math.min(end-6,start+13+31*i)),zone,side:i%2?-1:1,kind:i%3,
  })));
export const motion={
  A:['wave crests','harbor beacons','vent steam'],
  B:['turbine rotors','valve lamps','bubble drift'],
  C:['whale silhouette','bubble drift','battle sparks'],
  D:['coolant wavefronts','core rings','imperial bits'],
};
export const underwater=p=>station(p.z)>=600;
export const boatFloor=(x,z)=>floor(station(z));
export function support(p){
  const s=station(p.z);
  let top=floor(s);
  for(const deck of platforms){
    if(p.y<deck.height-.35||Math.abs(p.z-deck.z)>deck.radius||Math.abs(p.x-deck.x)>deck.radius)continue;
    const x=Math.abs(p.x-deck.x),z=Math.abs(p.z-deck.z),r=deck.radius;
    if(z<=r*Math.sqrt(3)/2&&x+z/Math.sqrt(3)<=r)top=Math.max(top,deck.height);
  }
  return top;
}
export function groundEntry(a,b){
  const u=a.y-boatFloor(a.x,a.z),v=b.y-boatFloor(b.x,b.z);
  return u>0&&v<=0?u/(u-v):Infinity;
}
