import {launchLines,booth} from '../content/campaign/transmissions.mjs';
const cues=[.25,5.25,9.75],length=14.6;
export function beginArrival(run){
 const a=run.actor;run.arrival={age:0,index:-1,original:run.comms.current,saved:{x:a.x,y:a.y,z:a.z,yaw:a.yaw,grounded:a.grounded}};
 run.comms.current=null;sampleArrival(run,0);
}
export function sampleArrival(run,dt){
 const f=run.arrival;if(!f)return;
 const a=run.actor;f.age=Math.min(length,f.age+dt);const t=f.age/length,remain=1-t;
 a.x=f.saved.x-20*remain*remain;a.y=f.saved.y+27*remain*remain*(1+2*t);a.z=f.saved.z+119*remain;
 a.grounded=false;a.yaw=0;a.vz=-119/length;a.vx=40*remain/length;a.vy=-162*t*remain/length;
 Object.assign(a.travelVelocity,{x:a.vx,y:a.vy,z:a.vz});a.speedMps=Math.hypot(a.vx,a.vy,a.vz);
 const times=run.stage?.arrivalCues??cues;
 if(f.index+1<times.length&&f.age>=times[f.index+1]){
   const line=(run.stage?.arrivalLines??launchLines)[++f.index],[speaker,face]=line.cast??booth[line.speaker];
   run.comms.display({key:'arrival/'+line.id,priority:5,speaker,face,text:line.text,takeId:line.takeId??line.id},0);
 }
 return f.age>=length;
}
export function finishArrival(run){
 const f=run.arrival;if(!f)return;Object.assign(run.actor,f.saved,{vx:0,vy:0,vz:0,speedMps:0});
 Object.assign(run.actor.travelVelocity,{x:0,y:0,z:0});
 const delivered=run.stage?.arrivalLines?.[f.index]?.takeId;
 run.comms.current=delivered&&delivered===f.original?.takeId?null:f.original;run.arrival=null;
}

