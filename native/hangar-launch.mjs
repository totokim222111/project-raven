import {departure} from './benchmark.mjs';
const seenKey='project-raven.hangar-launch.v1';
// SORTIE-SKY-SHOP: the launch is two clocks.
// 1) The cockpit clock: fold (menu closes, black cut at seatTime) -> seated in the closed cockpit -> briefing
//    (the chapter's recorded briefing line, or its text) -> hold (only when the next field is still being prepared).
//    The next field is prepared during this part, frame by frame, behind the closed launch door.
// 2) The film clock, unchanged from G-04 for the door and the rail: it starts at `filmStart` (the unlock hiss and
//    the latches come first; the picture holds the closed cockpit until the door moves) once the field is ready
//    and the briefing has (nearly) ended: unlock and latches, door .85 -> 3.60, release 3.40 -> 4.02,
//    rail 4.10 -> 6.35, then the open sky (2.4 s) and the fade into the field.
export const seatTime=.30,railStart=4.10,railEnd=6.35,skySeconds=2.4,fadeSeconds=.35;
export const filmStart=.25,doorTime=.85;
export const launchSeconds=railEnd+skySeconds+fadeSeconds;
export const podSeconds=3.45,podFilmStart=.30;
// The door may start opening this long before the briefing line ends (its last words run over the latches).
export const doorLead=1.5;
// A line shorter than this, or a text-only briefing, still holds the cockpit this long.
export const briefMin=3.8,briefMax=14;
export const launchClearance=(x,z)=>Math.hypot(x,z-Math.max(-22.52,Math.min(-6.55,z)));
const clamp=n=>Math.max(0,Math.min(1,n));
const smooth=n=>{const t=clamp(n);return t*t*(3-2*t);};
import {flowBit,flow} from './flow-log.mjs';
import {radioLines} from './script.mjs';
import {radioTakeSeconds} from '../content/campaign/radio-audio.mjs';
import {launchSampleCues} from '../engine/sound-bank.mjs';

const zEnd=-6.55-26,exitSpeed=26*2.1/(railEnd-railStart);
// Film-clock pose of the deck launch. Below `filmStart` it is the closed cockpit (used by the cockpit clock).
export function launchPose(seconds){
  const door=smooth((seconds-doorTime)/2.75);
  const release=smooth((seconds-3.4)/.62);
  const travel=clamp((seconds-railStart)/(railEnd-railStart));
  const flight=Math.max(0,seconds-railEnd);
  const z=seconds<railEnd?-6.55-26*travel**2.1:zEnd-exitSpeed*flight-2*flight*flight;
  const y=1.6*flight*flight;
  const skyEnd=railEnd+skySeconds;
  const stage=seconds<seatTime?'fold':seconds<doorTime?'briefing':seconds<railStart?'door':seconds>=railEnd?'sky':z>-17.8?'rail':'exit';
  return {door,release,z,y,seated:seconds>=seatTime,briefing:seconds>=seatTime&&seconds<railStart,
    fold:1-smooth(seconds/(seatTime*.62)),stage,outside:z<-17.8,sky:clamp(flight/skySeconds),
    fade:Math.max(seconds<seatTime?smooth(seconds/seatTime):1-smooth((seconds-seatTime)/.24),smooth((seconds-skyEnd)/fadeSeconds)),
    vignette:.30*smooth((seconds-railStart)/.36)*(1-smooth((seconds-skyEnd)/fadeSeconds)),
    lamp:seconds>=seatTime?.27+.73*Math.max(0,Math.cos(seconds*12)):0};
}
export function podPose(seconds){
  const travel=clamp((seconds-1.73)/1.44),exit=smooth((seconds-3.17)/.28);
  return {door:smooth((seconds-.44)/1.27),release:smooth((seconds-.30)/.56),y:0,
    z:-6.55-26*travel**2,seated:seconds>=seatTime,briefing:false,outside:seconds>2.6,sky:0,
    fold:1-smooth(seconds/(seatTime*.62)),stage:seconds<seatTime?'fold':seconds<1.73?'door':'pod',
    fade:Math.max(seconds<seatTime?smooth(seconds/seatTime):1-smooth((seconds-seatTime)/.24),exit),
    vignette:seconds>=1.73?.34*(1-exit):0,lamp:.58};
}

export const objectives=['모델 카드 3장 조사 · 제1 게이트 골렘 격파','해적 부두 소탕','중계탑 강습','궤도 관측소 점거','열차 기관부 코어 파괴','탈출선 도달'];
export const threats=['제1 게이트 골렘','라마 해적단 · 복제기','소네트','젬','수송열차 호위 편대','국경 차단 병력'];
const readTime=text=>Math.max(2.5,1.2+Array.from(text??'').length*.085);
// The chapter's briefing radio line: the existing line whose trigger is the briefing (s0N-t01), with its recording.
export function briefingLine(episode){
  const line=radioLines.find(row=>row.trigger?.startsWith('브리핑')&&Number(row.id.match(/^s0?(\d+)-/)?.[1])===episode);
  if(!line)return null;
  const takeId='raven-'+line.id,seconds=radioTakeSeconds[takeId]??null;
  return {id:line.id,takeId,speaker:line.speaker,text:line.text,face:line.face,voice:seconds!=null,seconds:seconds??readTime(line.text)};
}
export function launchBriefing(stage){
  const look={launchSky:stage.launchSky,ravenLook:stage.ravenLook,...(stage.sounding?{voyageEpisode:stage.episode}:{})};
  return {...briefingCopy(stage),look};
}
function briefingCopy(stage){
  if(stage.sounding){
    const d=stage.sounding,voice=departure(stage.episode);
    return {title:d.title,objective:'목표 · '+d.focus,threat:'현장 · '+d.cast,
      caption:{speaker:voice.speaker,text:voice.text,face:null},
      voice:voice.takeId?voice:null,orbit:true,seconds:Math.max(8,voice.seconds+1.4),lineId:null};
  }
  if(stage.trainingId){
    // The instructor starts with the interactive lesson, after the checks.
    return {pod:true,check:true,title:stage.title??stage.arena?.name??'훈련',objective:'계기 점검',threat:'AP · EN · FCS',
      voice:null,caption:null,seconds:1.6};
  }
  if(stage.emplacementTest)return {pod:true,check:true,title:stage.title,objective:'포대 '+(stage.turretRangeKey==='all'||!stage.turretRangeKey?'6종':stage.turretRangeKey),
    threat:'예고 · 조준 경고 · 착탄',voice:null,caption:null,seconds:1.6};
  if(stage.arena)return {pod:true,title:stage.arena.name,objective:'상대 · '+stage.arena.name,threat:'규칙 · 1:1 · 리페어 0',
    voice:null,caption:null,seconds:1.6};
  const i=stage.episode-1,line=briefingLine(stage.episode);
  // Chapter 1 has no briefing line: its briefing text is shown as the caption only.
  const caption=line?{speaker:line.speaker,text:line.text,face:line.face}:stage.briefing?{speaker:'',text:stage.briefing}:null;
  const seconds=line?.voice?Math.min(briefMax,Math.max(briefMin,.5+line.seconds+.45)):
    Math.min(briefMax,Math.max(briefMin,caption?readTime(caption.text):0));
  return {title:stage.title,objective:'목표 · '+(objectives[i]??stage.winLabel??stage.title),threat:'위협 · '+(threats[i]??stage.type??'적 방어 병력'),
    voice:line?.voice?line:null,caption,seconds,lineId:line?.id??null};
}

// Kept for the earlier tests: resolves after the sequence with whether the preparation had finished first.
export async function preparationAtCut(sequence,preparation){
  let ready=false;
  preparation.then(()=>{ready=true;},()=>{});
  await sequence;
  return ready;
}

export class HangarLaunch{
  constructor(storage,now=()=>performance.now()){
    this.storage=storage;this.now=now;
  }
  start(xr,cue,briefing){
    if(this.active)return this.active.done;
    let skip=false;
    try{skip=this.storage?.getItem(seenKey)==='1';}catch{}
    const pod=Boolean(briefing?.pod),poseAt=pod?podPose:launchPose;
    const cues=launchSampleCues(pod).sort((a,b)=>a[1]-b[1]);
    const active={xr,skip,cue,briefing,pod,cues,poseAt,film:pod?podFilmStart:filmStart,filmEnd:pod?podSeconds:launchSeconds,
      seconds:pod?podSeconds:launchSeconds,at:this.now(),phase:'fold',pose:poseAt(0),nextCue:0,
      briefEnd:seatTime+(briefing?.seconds??briefMin),ready:false,readyAt:null,goAt:null,waited:0};
    active.done=new Promise(resolve=>{active.resolve=resolve;});
    active.seated=new Promise(resolve=>{active.seatResolve=resolve;});
    this.active=active;
    flow('launch_start',{stage:'launch',lock:'L2',skip:skip?'S1':'S0',skippable:skip,objective:briefing&&{title:briefing.title,
      objective:briefing.objective,threat:briefing.threat,line:briefing.lineId??null,voice:!!briefing.voice}});
    flowBit('launch_phase','fold',{stage:'launch',lock:'L2',skip:skip?'S1':'S0'});
    return active.done;
  }
  // The real briefing length once the recording reports its duration.
  setBriefing(seconds){
    const active=this.active;
    if(!active||active.goAt!==null||active.dismissed)return;
    active.briefEnd=seatTime+Math.min(briefMax,Math.max(active.briefing?.orbit?8:briefMin,seconds));
  }
  // The next field is prepared (and the cockpit frames are steady): the door may open.
  release(){
    const active=this.active;
    if(!active||active.ready)return;
    active.ready=true;active.readyAt=(this.now()-active.at)/1000;
    flow('launch_ready',{stage:'launch',lock:'L2',readyS:active.readyAt});
    if(active.skipping)this.finish(true);
  }
  // Seconds on the cockpit clock.
  elapsed(){return this.active?(this.now()-this.active.at)/1000:0;}
  tick(){
    const active=this.active;
    if(!active||active.finished)return;
    const seconds=(this.now()-active.at)/1000;
    if(seconds>=seatTime+.02&&!active.seatedAt){active.seatedAt=seconds;active.seatResolve();}
    if(active.goAt===null&&active.ready&&seconds>=active.briefEnd-(active.briefing?.voice&&!active.briefing.orbit&&!active.dismissed?doorLead:0)){
      active.goAt=seconds;active.waited=Math.max(0,seconds-active.briefEnd);
      flow('launch_go',{stage:'launch',lock:'L2',goS:seconds,briefS:active.briefEnd-seatTime,waitS:active.waited});
    }
    let pose;
    if(active.goAt===null){
      // Closed cockpit: the film clock waits at `filmStart`; the fade-in after the black cut keeps its own clock.
      if(seconds<seatTime)pose=active.poseAt(seconds);
      else{
        pose={...active.poseAt(active.pod?.44:.56)};
        pose.fade=1-smooth((seconds-seatTime)/.24);
        const briefing=seconds<active.briefEnd&&!active.dismissed;
        pose.stage=briefing?'briefing':'hold';pose.briefing=!active.dismissed;
        pose.wait=!briefing&&!active.ready;pose.door=0;pose.release=0;
        if(active.briefing?.orbit&&!active.dismissed){
          const phase=clamp((seconds-seatTime)/(active.briefEnd-seatTime));
          pose.orbit=phase;
          pose.turn=phase-Math.sin(2*Math.PI*phase)*.58/(2*Math.PI);
          if(active.ready)pose.fade=Math.max(pose.fade,smooth((seconds-active.briefEnd+.24)/.24));
        }
      }
    }else{
      const film=active.film+seconds-active.goAt;
      // Before the door moves the picture stays the closed cockpit (the film clock's own early range is the fold).
      const shown=Math.max(film,active.pod?.44:.56);
      pose=active.poseAt(shown);
      if(shown<.56)pose.fade=0;
      // The unlock and latches before the door moves belong to the door phase.
      if(pose.stage==='briefing')pose.stage='door';
      pose.filmSeconds=film;
      if(active.briefing?.orbit){
        pose.briefing=false;pose.fade=Math.max(pose.fade,1-smooth((seconds-active.goAt)/.29));
      }
      if(active.dismissed)pose.briefing=false;
      for(;active.nextCue<active.cues.length&&film>=active.cues[active.nextCue][1];active.nextCue++){
        const [name,at]=active.cues[active.nextCue];
        if(film-at<.25)active.cue(name,film-at);
      }
      if(film>=active.filmEnd){active.pose=pose;active.phase=pose.stage;this.finish();return;}
    }
    active.pose=pose;active.phase=pose.stage;
    flowBit('launch_phase',active.phase,{stage:'launch',lock:'L2',skip:active.skip?'S1':'S0'});
  }
  // S2 (second launch of a stage onwards): cut to the field as soon as it is ready.
  skip(){
    const active=this.active,accepted=!!active?.skip&&!active.finished;
    if(active)flow('launch_skip',{stage:'launch',lock:'L2',skip:active.skip?'S1':'S0',accepted,skipped:accepted});
    if(!accepted)return false;
    active.skipping=true;active.dismissed=true;active.pose.briefing=false;
    if(active.ready)this.finish(true);
    return true;
  }
  // Any pilot may end the briefing early (and hide its text); the door then opens when the field is ready.
  skipBriefing(){
    const active=this.active;
    if(!active||!active.pose.briefing||active.finished)return false;
    active.dismissed=true;active.pose.briefing=false;
    if(active.goAt===null)active.briefEnd=Math.min(active.briefEnd,(this.now()-active.at)/1000);
    flow('launch_skipBriefing',{stage:'launch',lock:'L2',skip:'S1',accepted:true,skipped:true});
    return true;
  }
  finish(skipped=false){
    const active=this.active;
    if(!active||active.finished)return;
    active.finished=true;active.seatResolve();
    flowBit('launch_phase',null,{skipped});
    flow('launch_finish',{stage:'launch',lock:'L2',skip:active.skip?'S1':'S0',skipped,waitS:active.waited});
    try{this.storage?.setItem(seenKey,'1');}catch{}
    active.resolve();
  }
  clear(){
    const active=this.active;
    this.active=null;active?.seatResolve();active?.resolve();
    flowBit('launch_phase',null);
  }
}
