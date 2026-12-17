import {idleInput} from '../engine/combat.mjs';
import {measureEyes} from './xr-eye-samples.mjs';

export const trialKey='project-raven.xr.self-test.v1';
// IDs stay stable when the session-dependent cases are moved to the end.
export const cases=[
  [0,'현재 기본'],[1,'깊이 제출 끔','nodepth'],[4,'고정 포비에이션 끔','nofov'],
  [5,'전투 HUD·표식 숨김','nohud'],[6,'투명 효과 숨김','nofx'],[7,'안개·대기 끔','nofog'],
  [8,'지형만 표시','terrain'],[9,'지형 배치 끔','nobatch'],[11,'프러스텀 컬링 끔','nocull'],
  [12,'동적 버퍼 사전 업로드','prebuffer'],[13,'화면 공간 효과 끔','noscreen'],
  [2,'기본 XR 레이어','nolayers'],[3,'MSAA 끔','nomsaa'],[10,'눈 해상도 0.8배'],[14,'깊이 제출 켬','depth']
].map(([id,name,flag])=>({id,name,flag,scale:id===10?.8:null}));
export const sessionKey=(flags,scale)=>[flags.has('depth')&&!flags.has('nodepth'),flags.has('nolayers'),flags.has('nomsaa'),scale??'auto'].join('/');
export function trialSettings(c,base){
  const flags=new Set(base?.flags);
  if(c.flag==='depth')flags.delete('nodepth');
  if(c.flag==='nodepth')flags.delete('depth');
  if(c.flag)flags.add(c.flag);
  return {flags,scale:c.scale??base?.scale??null};
}
export function newTrial(flags=[],scale=null){
  return {version:1,started:new Date().toISOString(),status:'running',index:0,rows:[],base:{flags:[...flags],scale}};
}
export function readTrial(storage){
  try{const r=JSON.parse(storage?.getItem(trialKey));
    return r?.version===1&&Array.isArray(r.rows)&&Number.isInteger(r.index)&&r.index>=0&&r.index<=cases.length?r:null;
  }catch{return null;}
}
export function storeTrial(storage,report){try{storage.setItem(trialKey,JSON.stringify(report));return true;}catch{return false;}}
const timing=()=>({n:0,total:0,max:0,missed:0});
export function newRow(c){
  return {id:c.id,name:c.name,answer:null,elapsed:0,frames:0,renders:0,maxRenders:0,midGL:0,gl:{},calls:{},
    observed:timing(),measured:timing(),captures:0,pairs:0,sum:[0,0],square:[0,0],edge:[0,0],
    variance:[null,null],ratio:null,session:null,complete:false};
}
export function frameStats(row,submission,dt,measured){
  row.frames++;row.renders+=submission.renders;row.maxRenders=Math.max(row.maxRenders,submission.renders);
  for(const [pass,calls] of Object.entries(submission.calls)){
    const dest=row.calls[pass]??={};
    for(const [name,n] of Object.entries(calls))dest[name]=(dest[name]??0)+n;
    if(!pass.endsWith('/prep'))row.midGL+=(calls.bufferData??0)+(calls.bufferSubData??0);
  }
  row.midGL+=submission.events.length-(submission.post?.length??0);
  for(const e of submission.events){
    const key=[e.pass,submission.post?.includes(e)?'post':e.eye,e.call].join('/');row.gl[key]=(row.gl[key]??0)+1;
  }
  if(dt>0){
    const t=measured?row.measured:row.observed;
    t.n++;t.total+=dt;t.max=Math.max(t.max,dt);
    t.missed+=Math.max(0,Math.round(dt*(row.session?.rate||72)/1000)-1);
  }
}
export function addCapture(row,rgba,prev,size){
  const eyes=measureEyes(rgba,prev,size);
  row.captures++;
  if(prev)row.pairs++;
  for(let i=0;i<2;i++){
    row.edge[i]+=(eyes[i].edge-row.edge[i])/row.captures;
    if(prev){
      row.sum[i]+=eyes[i].mean;row.square[i]+=eyes[i].square;
      row.variance[i]=Math.max(0,row.square[i]/row.pairs-(row.sum[i]/row.pairs)**2);
    }
  }
  if(prev){
    row.ratio=row.variance[1]>0?row.variance[0]/row.variance[1]:null;
    row.leftOnly=row.variance[1]===0&&row.variance[0]>0;
  }
  return eyes.map(e=>e.luma);
}
export function verdict(r){
  if(r.pairs<3||!r.edge.some(e=>e>.1))return '화면 표본 부족';
  if((r.leftOnly||r.ratio>1.35)&&r.variance[0]>4)return '앱 렌더 쪽 단서';
  if(r.answer==='있음'&&(r.ratio>=.8&&r.ratio<=1.25||r.variance.every(v=>v<1)))return '컴포지터·재투영 쪽 단서';
  return r.answer==='없음'?'떨림 미관찰':'추가 비교 필요';
}

// Private sortie only. The regular simulation supplies projectiles, hit effects,
// FCS, and enemy animation. Prescribe the repeatable flight track in metres.
export class TrialFlight{
  constructor(run){
    this.run=run;this.input=idleInput();this.t=0;
    const wave=run.stage.waves.find(w=>w.id==='intake')??run.stage.waves[0];
    if(!run.units.some(u=>u.waveId===wave.id)){run.waves.add(wave.id);run.spawnFlight(wave,null,false);}
    this.target=run.units.find(u=>u.waveId===wave.id);
    this.anchor={x:this.target.x,y:this.target.y,z:this.target.z};
    this.place(0);run.drain();
  }
  place(t){
    const {run,target,anchor}=this,a=run.actor;
    Object.assign(target,anchor);target.hp=target.maxHp;a.hp=a.maxHp;
    // Two long straights and two semicircles form a closed racetrack.
    const speed=run.frame.assaultSpeed,radius=2*speed/Math.PI;
    let x=0,z=3*speed,dx=0,dz=-speed;
    if(t<8)z-=speed*t;
    else if(t<10){const p=(t-8)*Math.PI/2;x=radius*(1-Math.cos(p));z=-5*speed-radius*Math.sin(p);dx=speed*Math.sin(p);dz=-speed*Math.cos(p);}
    else if(t<18){x=2*radius;z=-5*speed+speed*(t-10);dz=speed;}
    else{const p=(t-18)*Math.PI/2;x=radius*(1+Math.cos(p));z=3*speed+radius*Math.sin(p);dx=-speed*Math.sin(p);dz=speed*Math.cos(p);}
    Object.assign(a,{x:anchor.x+4+x,y:anchor.y+1,z:anchor.z+z,yaw:Math.atan2(dx,-dz),
      grounded:false,ab:true,abPhase:'burn',speedMps:speed});
    Object.assign(a.travelVelocity,{x:dx,y:0,z:dz});
    run.targetId=target.id;run.hard=t>=1.5&&t<7||t>13;
    if(run.hard)run.centerHardTarget(target);
    else{
      // On breaking lock, turn the vehicle back onto its track over time.
      const previous=this.heading??a.yaw,delta=a.yaw-previous,limit=2.8/60;
      run.view.yaw=previous+Math.max(-limit,Math.min(limit,Math.atan2(Math.sin(delta),Math.cos(delta))));
      run.view.pitch*=.9;
    }
    this.heading=run.view.yaw;
    run.targetDistance=Math.hypot(a.x-target.x,a.y-target.y,a.z-target.z);
  }
  step(dt){
    this.input.fire[0]=this.t%1.3<.42;this.input.fire[1]=this.t%2<.24;
    this.run.step(this.input,dt);this.t=(this.t+dt)%20;this.place(this.t);
  }
}
