// XR-TRANSITION: cooperative preparation behind the shutter.
// Work calls `pace()` between units. Within one presented frame the units share a budget
// (4 ms target); when it is spent the work resumes after the next frame submission.
// A single unit that cannot be divided runs whole and is recorded in `workLog`.
const clock=()=>globalThis.performance?.now()??Date.now();
export const workBudget={ms:4,epoch:0,lastActivity:0,starved:false};
export const workLog=[];
// While the departing scene fades out, its canvas boards keep their last painting (no repaint, no upload):
// the press that starts a transition must not cost a texture upload on a frame the eyes still see.
export const surfaceHold={active:false};
let sliceEpoch=-1,sliceStart=0;
const waiters=new Set();

// The presenting loop calls this after each frame is submitted (stereo render or flat frame).
export function frameSubmitted(){
  workBudget.epoch++;workBudget.starved=false;
  if(!waiters.size)return;
  const list=[...waiters];waiters.clear();
  for(const resume of list)setTimeout(resume,0);
}
// Resolve after the next frame submission. A missing frame (hidden tab, ended session) cannot hold the work.
export function nextSlot(limit=150){
  return new Promise(resolve=>{
    let settled=false;
    const fire=()=>{if(settled)return;settled=true;waiters.delete(fire);resolve();};
    waiters.add(fire);setTimeout(()=>{if(!settled){workBudget.starved=true;fire();}},limit);
  });
}
// Hand the thread back once. Timers are clamped to several milliseconds each; a message is not.
function breathe(){
  if(typeof MessageChannel!=='function')return new Promise(resolve=>setTimeout(resolve,0));
  return new Promise(resolve=>{
    const {port1,port2}=new MessageChannel();
    port1.onmessage=()=>{port1.close();resolve();};port2.postMessage(0);
  });
}
export async function pace(ms=workBudget.ms){
  const t=clock();workBudget.lastActivity=t;
  if(sliceEpoch!==workBudget.epoch){sliceEpoch=workBudget.epoch;sliceStart=t;return;}
  if(t-sliceStart<ms)return;
  // XR-WAIT: while a headset session starts, the page can lose its frames for good. Pay for one missing frame,
  // then only yield to the browser until frames come back. Otherwise every unit of work costs the full limit.
  if(workBudget.starved){if(t-sliceStart<ms*3)return;await breathe();}
  else await nextSlot();
  sliceEpoch=workBudget.epoch;sliceStart=clock();
}
// Run one unit and record it when it overruns the frame budget by itself.
// Only the synchronous part of `fn` is timed (an async unit records the slice before its first await).
export async function unit(name,fn){
  await pace();
  const t=clock();
  const result=fn();
  const ms=clock()-t;
  if(ms>workBudget.ms*2){workLog.push({name,ms:Math.round(ms*10)/10,at:Math.round(t)});if(workLog.length>200)workLog.shift();}
  return await result;
}
// Iterate a list, pacing between items.
export async function paced(items,fn,ms=workBudget.ms){
  for(const item of items){await pace(ms);fn(item);}
}
