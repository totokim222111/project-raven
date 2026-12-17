import {portJoint,worldPoint} from './cast-rig.mjs';
// A punched cam drives alternating rows, with no tracking after the latch.
export const drumRows=[
  {part:'rib',x:16,y:98,z:26},
  {part:'flank',x:24,y:81,z:24},
  {part:'girdle',x:13,y:66,z:20},
  {part:'thigh',x:18,y:49,z:21},
  {part:'shin',x:20,y:30,z:23}
];
export const ports=drumRows.flatMap((row,i)=>[-1,1].map(side=>({...row,x:row.x*side,side,row:i})));
export const beat=.192;
export const scheduled=(cam,i)=>cam.at+beat*(cam.descending?i:drumRows.length-1-i);
export function valveOpen(cam,i,time){
  if(!cam)return 0;
  const dt=time-scheduled(cam,i);
  const smooth=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x);};
  return smooth((dt+.75)/.65)*(1-smooth((dt-.09)/.35));
}
export function outletAt(pose,port){
  return worldPoint(pose,portJoint(port),port.x,port.y,port.z);
}

