import {recordedRadio,radioBankIndex} from '../content/campaign/radio-audio.mjs';
import {RadioPlayback} from './radio-playback.mjs';
import {battlePatch,interfaceSounds,launchClipId,launchTake,noiseBuffer,playPatch,renderLaunchSamples,renderSortieAudio} from './sound-bank.mjs';
import {machinery} from './machinery-audio.mjs';
import {acousticPosition,classicSfx,MechAudio} from './mech-audio.mjs';
import {connectReflections,scoreAccent} from './combat-mix.mjs';
import {missionScore as fieldScore,hearScoreEvent} from './mission-score.mjs';
import {ScorePlayer} from './score-player.mjs';
export const missionScore=(run,eventUntil)=>run.introMusic??fieldScore(run,eventUntil);
const launchClips=new Map();
// SORTIE-SKY-SHOP: the launch's own H3 bank (A and B takes per cue, the deck door take, the cockpit bed, the sky wind).
const launchBankUrl=new URL('../../assets/audio/h3-launch.mp3',import.meta.url);
const launchIndexUrl=new URL('../../assets/audio/h3-launch.json',import.meta.url);
let launchBank=null;
// TURRET-VISUAL: the five cockpit warning cues are MiniMax H3 clips (assets/audio/h3-warning.mp3); the synthetic
// patches of sound-bank.mjs remain only as the fallback until the atlas is decoded (or with ?sfx=classic).
const warningBankUrl=new URL('../../assets/audio/h3-warning.mp3',import.meta.url);
const warningIndexUrl=new URL('../../assets/audio/h3-warning.json',import.meta.url);
export const warningClips={counterAim:'h3WarnAim',threatLock:'h3WarnLock',warning:'h3WarnApproach',laserCharge:'h3WarnLaser',fuseWarning:'h3WarnFuse'};
// Plays by source: `h3` clips and synthetic `patch` fallbacks per cue (QA reads this to prove the patches are silent).
export const warningPlays={h3:{},patch:{}};
// SFX-H3-2: the interface and system sounds that were synthetic patches are MiniMax H3 clips (assets/audio/h3-ui.mp3):
// patch name -> clip family ui<Name> with 1-2 takes. The radio chirps (radio, intercept), the five warning cues above and
// the launch cues keep their own paths; a patch with no ui clip (or ?sfx=classic, or before the atlas decodes) stays synthetic.
const uiBankUrl=new URL('../../assets/audio/h3-ui.mp3',import.meta.url);
const uiIndexUrl=new URL('../../assets/audio/h3-ui.json',import.meta.url);
const machineryBankUrl=new URL('../../assets/audio/h3-machinery.mp3',import.meta.url);
const machineryIndexUrl=new URL('../../assets/audio/h3-machinery.json',import.meta.url);
export const uiFamily=name=>'ui'+name[0].toUpperCase()+name.slice(1);
export const uiUnchanged=Object.freeze(['radio','intercept','counterAim','threatLock','warning','laserCharge','fuseWarning',
  'launchAlarm','launchDoor','launchHydraulic','launchLatch','launchIgnition','launchRail']);
export const uiPlays={h3:{},patch:{}};
export const machineryPlays={h3:{},patch:{}};
const machineryUiMap={
  radio:['mRadio',.78],
  intercept:['mIntercept',.86],
  portHorn:['mPortHorn',.88],
  portBell:['mPortBell',.76],
  hangarChime:['mHangarChime',.65],
  hangarLaunch:['mDoorLatch',.85,'power'],
  launchDoor:['mDoorOpen',.88,'door'],
  launchLatch:['mDoorLatch',.84,'latches'],
  launchHydraulic:['mClamp',.82,'unlock'],
  launchAlarm:['mPortHorn',.72,'alarm'],
  launchIgnition:['mDepart',.86,'ignition'],
  launchRail:['mJoin',.84,'railCatch'],
};
// Decoded without a running AudioContext (an offline context decodes), so the stems can be rendered at hangar entry.
export function loadLaunchBank(Offline=globalThis.OfflineAudioContext??globalThis.webkitOfflineAudioContext,get=globalThis.fetch){
  if(launchBank)return launchBank;
  launchBank=Promise.all([get(launchIndexUrl).then(r=>{if(!r.ok)throw new Error('h3-launch.json '+r.status);return r.json();}),
    get(launchBankUrl).then(r=>{if(!r.ok)throw new Error('h3-launch.mp3 '+r.status);return r.arrayBuffer();})])
    .then(([index,data])=>new Offline(1,1,index.rate).decodeAudioData(data).then(buffer=>({clips:index.clips,buffer,rate:index.rate})));
  launchBank.catch(()=>{launchBank=null;});
  return launchBank;
}
// Reserve the same output headroom when the dry and HRTF paths sum in the headset.
const launchCeiling=Float32Array.from({length:513},(_,i)=>{
  const sample=i/256-1,level=Math.abs(sample),knee=.43;
  return Math.sign(sample)*(level<=knee?level:knee+.22*Math.tanh((level-knee)/.22));
});

function ramp(param,to,time,duration){
  if(param.cancelAndHoldAtTime)param.cancelAndHoldAtTime(time);
  else {const value=param.value;param.cancelScheduledValues(time);param.setValueAtTime(value,time);}
  param.linearRampToValueAtTime(to,time+duration);
}

export class Sound{
  constructor(muted){this.muted=muted;this.last=new Map();this.score=new ScorePlayer(muted);}
  get musicTracks(){return this.score.tracks;}
  get key(){return this.score.key;}
  attach(ctx,coarse=false){
    this.ctx=ctx;
    this.bus=ctx.createGain();this.bus.gain.value=this.muted?0:.78;
    const limiter=ctx.createDynamicsCompressor();
    limiter.threshold.value=-8;limiter.knee.value=4;limiter.ratio.value=9;limiter.attack.value=.002;limiter.release.value=.105;
    this.output=ctx.createGain();this.output.gain.value=.85;
    this.bus.connect(limiter);limiter.connect(this.output);this.output.connect(ctx.destination);
    this.interface=ctx.createGain();this.interface.gain.value=.57;this.interface.connect(this.bus);
    const radioDuck=ctx.createGain();radioDuck.connect(this.bus);
    this.combat=ctx.createGain();this.combat.gain.value=.78;this.combat.connect(radioDuck);
    this.room=connectReflections(ctx,this.combat,radioDuck);
    this.radio=new RadioPlayback(ctx,this.bus,recordedRadio,radioBankIndex,active=>{
      radioDuck.gain.setTargetAtTime(active ? .501 : 1,ctx.currentTime,active ? .065 : .21);
    });
    this.launchDuck=ctx.createGain();this.launchDuck.connect(radioDuck);
    this.musicFocus=ctx.createGain();this.musicFocus.connect(this.launchDuck);
    this.musicBus=ctx.createGain();this.musicBus.gain.value=.43;this.musicBus.connect(this.musicFocus);
    this.score.attach(ctx,this.musicBus);
    this.noise=noiseBuffer(ctx);this.mech=new MechAudio(ctx,this.combat,coarse);
    this.loadWarnings();this.loadUi();this.loadMachinery();
    if(!classicSfx())loadLaunchBank().then(bank=>{this.launchBankReady=bank;}).catch(()=>{});
  }
  loadMachinery(get=globalThis.fetch){
    if(!this.ctx||this.machineryBank||this.machineryPending||classicSfx())return this.machineryPending;
    const ctx=this.ctx;
    this.machineryPending=Promise.all([get(machineryIndexUrl).then(r=>{if(!r.ok)throw new Error('h3-machinery.json '+r.status);return r.json();}),
      get(machineryBankUrl).then(r=>{if(!r.ok)throw new Error('h3-machinery.mp3 '+r.status);return r.arrayBuffer();})])
      .then(([index,data])=>ctx.decodeAudioData(data).then(buffer=>{
        const takes={};
        for(const name of Object.keys(index.clips)){const family=name.replace(/\d+$/,'');takes[family]=(takes[family]??0)+1;}
        this.machineryBank={clips:index.clips,buffer,takes,turn:{}};return true;}))
      .catch(()=>false).finally(()=>{this.machineryPending=null;});
    return this.machineryPending;
  }
  playMachinery(family,destination,at=this.ctx?.currentTime,{rate=1,gain=1,loop=false,onEnd}={}){
    const ctx=this.ctx,bank=this.machineryBank;
    if(!ctx||this.muted||!bank)return null;
    const count=bank.takes[family];
    const clip=count?bank.clips[family+((bank.turn[family]??0)%count)]:bank.clips[family];
    if(!clip)return null;
    if(count)bank.turn[family]=(bank.turn[family]??0)+1;
    machineryPlays.h3[family]=(machineryPlays.h3[family]??0)+1;
    const source=ctx.createBufferSource(),v=ctx.createGain();
    source.buffer=bank.buffer;source.playbackRate.value=rate;v.gain.value=gain;
    source.connect(v).connect(destination);
    if(loop){
      source.loop=true;
      source.loopStart=clip.start+(clip.loopStart??0);
      source.loopEnd=clip.start+(clip.loopEnd??clip.duration);
      source.start(at,source.loopStart);
    }else{
      source.start(at,clip.start,clip.duration);
    }
    source.onended=()=>{source.disconnect();v.disconnect();onEnd?.();};
    return {source,gain:v};
  }
  loadUi(get=globalThis.fetch){
    if(!this.ctx||this.uiBank||this.uiPending||classicSfx())return this.uiPending;
    const ctx=this.ctx;
    this.uiPending=Promise.all([get(uiIndexUrl).then(r=>{if(!r.ok)throw new Error('h3-ui.json '+r.status);return r.json();}),
      get(uiBankUrl).then(r=>{if(!r.ok)throw new Error('h3-ui.mp3 '+r.status);return r.arrayBuffer();})])
      .then(([index,data])=>ctx.decodeAudioData(data).then(buffer=>{
        const takes={};
        for(const name of Object.keys(index.clips)){const family=name.replace(/\d+$/,'');takes[family]=(takes[family]??0)+1;}
        this.uiBank={clips:index.clips,buffer,takes,turn:{}};return true;}))
      .catch(()=>false).finally(()=>{this.uiPending=null;});
    return this.uiPending;
  }
  // One interface or system sound into `destination`: its H3 clip (takes in turn) or, with ?sfx=classic, the synthetic patch.
  patch(destination,name,at=this.ctx.currentTime,direction=0,pitch=1){
    if(!classicSfx()&&Object.hasOwn(machineryUiMap,name)){
      const [family,level,launchKey]=machineryUiMap[name];
      if(launchKey&&this.launchClip(launchKey,at,{destination})){
        uiPlays.h3[name]=(uiPlays.h3[name]??0)+1;return;
      }
      if(this.playMachinery(family,destination,at,{rate:pitch,gain:level})){
        uiPlays.h3[name]=(uiPlays.h3[name]??0)+1;return;
      }
      this.loadMachinery();
      return;
    }
    const bank=uiUnchanged.includes(name)?null:this.uiBank,family=uiFamily(name),count=bank?.takes[family];
    if(!count){
      if(!classicSfx()){this.loadUi();return;}
      uiPlays.patch[name]=(uiPlays.patch[name]??0)+1;
      playPatch(this.ctx,destination,this.noise,name,at,direction,pitch);return;
    }
    const turn=bank.turn[family]??0;bank.turn[family]=turn+1;
    const clip=bank.clips[family+(turn%count)];
    uiPlays.h3[name]=(uiPlays.h3[name]??0)+1;
    const source=this.ctx.createBufferSource();source.buffer=bank.buffer;
    source.playbackRate.value=(name==='step'&&direction<0?.89:1)*pitch;source.connect(destination);
    source.start(at,clip.start,clip.duration);
    source.onended=()=>source.disconnect();
  }
  loadWarnings(get=globalThis.fetch){
    if(!this.ctx||this.warningBank||this.warningPending||classicSfx())return this.warningPending;
    const ctx=this.ctx;
    this.warningPending=Promise.all([get(warningIndexUrl).then(r=>{if(!r.ok)throw new Error('h3-warning.json '+r.status);return r.json();}),
      get(warningBankUrl).then(r=>{if(!r.ok)throw new Error('h3-warning.mp3 '+r.status);return r.arrayBuffer();})])
      .then(([index,data])=>ctx.decodeAudioData(data).then(buffer=>{this.warningBank={clips:index.clips,buffer};return true;}))
      .catch(()=>false).finally(()=>{this.warningPending=null;});
    return this.warningPending;
  }
  // A warning cue through `destination` (the directional panner or the combat bus). The approach tick restarts
  // rather than stacking, so its quickening rate stays audible.
  warningCue(destination,name,at,pitch=1){
    const clip=this.warningBank?.clips[warningClips[name]];
    if(!clip){
      warningPlays.patch[name]=(warningPlays.patch[name]??0)+1;
      playPatch(this.ctx,destination,this.noise,name,at,0,pitch);return;
    }
    warningPlays.h3[name]=(warningPlays.h3[name]??0)+1;
    const ctx=this.ctx,source=ctx.createBufferSource();source.buffer=this.warningBank.buffer;
    source.playbackRate.value=pitch;source.connect(destination);
    if(name==='warning'){try{this.approachTick?.stop(at);}catch{}this.approachTick=source;}
    source.start(at,clip.start,clip.duration/pitch);
    source.onended=()=>{source.disconnect();if(this.approachTick===source)this.approachTick=null;};
  }
  unlock(){
    try{
      const mobileVoice=Boolean(window.matchMedia?.('(pointer: coarse)').matches||navigator.userAgentData?.mobile||/\b(?:Quest|OculusBrowser|Wolvic|PicoBrowser|Android)\b/i.test(navigator.userAgent??''));
      if(!this.ctx)this.attach(new (window.AudioContext||window.webkitAudioContext)(),mobileVoice);
      if(!this.muted){this.mech.load();this.loadWarnings();this.loadUi();this.loadMachinery();}
      this.score.unlock();
      if(this.ctx.state!=='running'&&!this.waking){
        this.waking=this.ctx.resume().then(()=>this.score.ensure(true)).catch(()=>{}).finally(()=>{this.waking=null;});
      }
    }catch{}
  }
  sortieReady(){
    this.score.prepare('patrol');
    if(this.muted||!this.mech)return;
    const jobs=[this.mech.ready?null:this.mech.load(),this.loadUi(),this.loadWarnings(),this.loadMachinery()].filter(Boolean);
    if(!jobs.length)return;
    // Decode alongside the first scene, with a bounded wait on slow connections.
    return new Promise(resolve=>{
      const timer=setTimeout(resolve,2300);
      const ready=()=>{clearTimeout(timer);resolve();};Promise.allSettled(jobs).then(ready,ready);
    });
  }
  mute(value){
    this.muted=value;
    if(value){this.mech?.silence();this.radio?.stop(undefined,true);}
    else this.mech?.load();
    if(this.bus)ramp(this.bus.gain,value?0:.78,this.ctx.currentTime,.025);
    this.score.mute(value);
  }
  static prepareLaunch(){
    if(!(globalThis.OfflineAudioContext??globalThis.webkitOfflineAudioContext))return;
    const classic=classicSfx(),take=launchTake();
    for(const pod of [false,true]){
      if(launchClips.has(pod))continue;
      const entry={};
      // SORTIE-SKY-SHOP: H3 clips in the three stems. `?sfx=classic` keeps the old synthetic stems for comparison.
      entry.pending=classic?renderSortieAudio(pod,undefined,!pod).then(clip=>entry.clip=clip):
        loadLaunchBank().then(bank=>renderLaunchSamples(pod,bank,undefined,take).then(clip=>entry.clip={...clip,bank,take}));
      entry.pending.catch(()=>{launchClips.delete(pod);});
      launchClips.set(pod,entry);
    }
    return launchClips;
  }
  // One H3 launch clip by cue (the cockpit bed, the power-on clank, or a fallback cue when the stems are not ready).
  launchClip(cue,when=this.ctx?.currentTime,{loop=false,destination}={}){
    const ctx=this.ctx;
    if(!ctx||this.muted||!launchBank||!this.launchBankReady)return null;
    const bank=this.launchBankReady,clip=bank.clips[launchClipId(cue,launchTake())];
    if(!clip)return null;
    const source=ctx.createBufferSource(),gain=ctx.createGain();source.buffer=bank.buffer;
    source.connect(gain).connect(destination??this.launchOut());
    if(loop){source.loop=true;source.loopStart=clip.start+(clip.loopStart??0);source.loopEnd=clip.start+(clip.loopEnd??clip.duration);
      source.start(when,clip.start+(clip.loopStart??0));}
    else source.start(when,clip.start,clip.duration);
    source.onended=()=>{source.disconnect();gain.disconnect();};
    return {source,gain};
  }
  launchOut(){
    if(this.launchFallback)return this.launchFallback;
    const ctx=this.ctx,mix=ctx.createGain(),ceiling=ctx.createWaveShaper();
    mix.gain.value=1.65;ceiling.curve=launchCeiling;mix.connect(ceiling).connect(this.bus);
    return this.launchFallback=mix;
  }
  // SORTIE-SKY-SHOP: the launch has two clocks. At the start: the cockpit bed (power-on clank at the seat cut, then
  // the looping cockpit hum through the briefing and any wait). `go(film)`: the stems from that film-clock time
  // (unlock, latches, door, rail, sky), the bed fading out at the ignition as the old hum did.
  playLaunch(pod,startedAt,xr){
    if(this.muted)return {stop(){},go(){}};
    const entry=this.ctx&&Sound.prepareLaunch()?.get(pod);
    if(!entry)return null;
    const ctx=this.ctx,sources=[],positions=[],nodes=[],classic=classicSfx();
    const mix=ctx.createGain();
    // Compensate the level lost when the door and booster go through HRTF.
    mix.gain.value=xr?2.75:1.65;
    const ceiling=ctx.createWaveShaper();ceiling.curve=launchCeiling;
    mix.connect(ceiling).connect(this.bus);nodes.push(ceiling);
    let active=0;
    const finish=source=>{
      source.disconnect();
      if(--active===0&&playback.stopped){mix.disconnect();for(const node of nodes)node.disconnect();}
    };
    const own=source=>{active++;sources.push(source);source.onended=()=>finish(source);};
    const playback={positions,stopped:false,mix,stop:(early=false)=>{
      if(playback.stopped)return;
      playback.stopped=true;
      if(this.launchPlayback!==playback)return;
      this.launchPlayback=null;
      const now=ctx.currentTime;
      ramp(this.launchDuck.gain,1,now,early?.2:.65);
      ramp(mix.gain,0,now,early?.045:.4);
      for(const source of sources){try{source.stop(now+(early?.055:.45));}catch{}}
      if(!active){mix.disconnect();for(const node of nodes)node.disconnect();}
    },go:film=>{playback.film=film;if(entry.clip)start(entry.clip);else playback.goPending=true;}};
    this.launchPlayback?.stop(true);
    this.launchPlayback=playback;
    ramp(this.launchDuck.gain,.34,ctx.currentTime,.12);
    const at=performanceTime=>{
      const clock=ctx.getOutputTimestamp?.(),now=performance.now();
      const lag=clock?.performanceTime?now-clock.performanceTime-(ctx.currentTime-clock.contextTime)*1000:((ctx.baseLatency??0)+(ctx.outputLatency??0))*1000;
      return ctx.currentTime+Math.max(0,(performanceTime-now-lag)/1000);
    };
    // The bed: power-on at the seat cut (.30 s after the press), then the hum loop.
    const bed=ctx.createGain();bed.gain.value=0;bed.connect(mix);nodes.push(bed);
    const startBed=bank=>{
      if(playback.stopped||classic)return;
      const seat=at(startedAt+300),power=bank.clips[launchClipId('power',entry.clip?.take??'a')],hum=bank.clips[launchClipId('hum',entry.clip?.take??'a')];
      if(power){const s=ctx.createBufferSource();s.buffer=bank.buffer;s.connect(mix);own(s);s.start(seat,power.start,power.duration);}
      if(hum){
        const s=ctx.createBufferSource();s.buffer=bank.buffer;s.loop=true;
        s.loopStart=hum.start+(hum.loopStart??0);s.loopEnd=hum.start+(hum.loopEnd??hum.duration);
        s.connect(bed);own(s);s.start(seat,hum.start);
        bed.gain.setValueAtTime(0,seat);bed.gain.linearRampToValueAtTime(1,seat+.6);
      }
    };
    const route=(node,ch,point)=>{
      const pan=ctx.createPanner(),gain=ctx.createGain();
      pan.panningModel='HRTF';pan.rolloffFactor=0;
      pan.positionX.value=point[0];pan.positionY.value=point[1];pan.positionZ.value=point[2];
      gain.gain.value=.65;
      node.connect(pan,ch);pan.connect(gain).connect(mix);
      nodes.push(pan,gain);positions.push({pan,point});
    };
    const start=({timeline,stems})=>{
      if(playback.stopped||this.muted||playback.started||playback.film==null)return;
      playback.started=true;
      const offset=playback.film,when=ctx.currentTime+.009;
      if(offset>=timeline.end)return;
      // The cockpit hum fades out at the ignition, as the synthetic hum did.
      const hush=when+Math.max(0,timeline.ignition+.2-offset);
      bed.gain.cancelScheduledValues(when);bed.gain.setValueAtTime(bed.gain.value,when);
      bed.gain.setValueAtTime(1,Math.max(when,hush-.5));bed.gain.linearRampToValueAtTime(0,hush);
      for(const {name,buffer} of stems){
        const source=ctx.createBufferSource();source.buffer=buffer;own(source);
        if(xr&&name==='door'){
          const split=ctx.createChannelSplitter(2);source.connect(split);nodes.push(split);
          route(split,0,[-2,.1,-4]);route(split,1,[2,.1,-4]);
          const room=ctx.createGain();room.gain.value=.32;source.connect(room).connect(mix);nodes.push(room);
        }else if(xr&&name==='booster')route(source,0,[0,-.8,1.6]);
        else source.connect(mix);
        source.start(when,offset);
      }
    };
    const ready=clip=>{
      if(clip.bank){this.launchBankReady=clip.bank;startBed(clip.bank);}
      if(playback.goPending)start(clip);
    };
    if(entry.clip)ready(entry.clip);
    else entry.pending.then(()=>ready(entry.clip),()=>{playback.failed=true;playback.stop(true);});
    return playback;
  }
  launchListener(camera){
    const launch=this.launchPlayback,ctx=this.ctx,m=camera?.matrixWorldInverse.elements;
    if(!launch?.positions.length||!m||ctx.currentTime-(launch.lastPose??-1)<.025)return;
    launch.lastPose=ctx.currentTime;
    for(const {pan,point:[x,y,z]} of launch.positions){
      pan.positionX.setTargetAtTime(m[0]*x+m[4]*y+m[8]*z,ctx.currentTime,.024);
      pan.positionY.setTargetAtTime(m[1]*x+m[5]*y+m[9]*z,ctx.currentTime,.024);
      pan.positionZ.setTargetAtTime(m[2]*x+m[6]*y+m[10]*z,ctx.currentTime,.024);
    }
  }
  cue(name,direction=0,pitch=1){
    const ctx=this.ctx;if(!ctx||this.muted||!name)return;
    // A confirmed first action can be scheduled while the context resumes inside its trusted gesture.
    if(ctx.state!=='running'&&(!this.waking||name==='move'))return;
    const radio=name==='radio'||name==='intercept',now=ctx.currentTime;
    const interval=radio?0:name==='move'?.095:name==='step'?.045:name==='bossMissile'?.18:.055;
    if(now-(this.last.get(name)??-5)<interval)return;
    this.last.set(name,now);
    // Keep simultaneous calls audible as two distinct doublets on the same receiver.
    const start=radio?Math.max(now,this.receiverFree??0):now;
    if(radio)this.receiverFree=start+.21;
    if(Object.hasOwn(warningClips,name))this.warningCue(this.combat,name,start,pitch);
    else this.patch(Object.hasOwn(interfaceSounds,name)?this.interface:this.combat,name,start,direction,pitch);
    if(radio||name==='warning'){
      ramp(this.musicBus.gain,.31,now,.045);
      this.musicBus.gain.setValueAtTime(.31,start+.23);
      this.musicBus.gain.linearRampToValueAtTime(.43,start+.50);
    }
  }
  listener(run,matrix=null){
    this.listenRun=run;this.mech?.listener(run,matrix);this.room?.(run);
  }
  warning(kind,vector){
    const ctx=this.ctx,pose=this.mech?.pose,actor=this.listenRun?.actor;
    if(!actor||!pose||this.muted||ctx.state!=='running')return;
    const point={x:actor.x+vector.x,y:actor.y+actor.center+vector.y,z:actor.z+vector.z};
    const {right,up,front}=acousticPosition(point,pose,1e6);
    const channels=this.warnings??(this.warnings=new Map());
    if(!channels.has(kind)){
      const pan=ctx.createPanner();
      pan.panningModel='HRTF';pan.rolloffFactor=0;pan.connect(this.combat);
      channels.set(kind,pan);
    }
    const pan=channels.get(kind),now=ctx.currentTime;
    pan.positionX.setValueAtTime(right,now);pan.positionY.setValueAtTime(up,now);pan.positionZ.setValueAtTime(-front,now);
    const patch=({incoming:'warning',rear:'threatRear',lock:'threatLock',hit:'threatHit',
      arrival:'bossReveal',intrusion:'warning',descent:'bossDescent',aimStart:'counterAim',aimLock:'threatLock',
      laserCharge:'laserCharge',fuseWarning:'fuseWarning'})[kind];
    if(Object.hasOwn(warningClips,patch))this.warningCue(pan,patch,now);
    else this.patch(pan,patch,now);
  }
  accent(depth){
    const now=this.ctx.currentTime;
    if(depth<.08||(now<this.accentHold&&depth<this.accentDepth+.03))return;
    const gain=this.musicFocus.gain,hold=.055+depth*.12;
    const floor=Math.min(1-depth,gain.value);
    ramp(gain,floor,now,.012);
    this.accentDepth=depth;this.accentHold=now+.012+hold;
    gain.setValueAtTime(floor,this.accentHold);
    gain.linearRampToValueAtTime(1,this.accentHold+.17+depth*.17);
  }
  event(event,run){
    if(run)hearScoreEvent(run,event);
    if(!this.ctx||this.muted)return;
    if(run&&run!==this.listenRun)this.listener(run);
    if(event.type==='station'||event.type==='carrier'||event.type==='machine')return machinery(this,event,run);
    // Route the existing laser, proximity and missile cues to the actual
    // attacker. The later freeze tick keeps its own channel and timing.
    if(event.pos&&run&&event.type==='warning'&&this.mech?.pose&&this.listenRun?.actor){
      const cue=event.kind==='laser'?'laserCharge':event.kind==='proximity'?'fuseWarning':
        event.kind==='missile'||event.kind==='barrage'?'incoming':null;
      if(cue){
        const a=run.actor;
        this.warning(cue,{x:event.pos.x-a.x,y:event.pos.y-a.y-a.center,z:event.pos.z-a.z});
        if(event.kind==='laser')this.accent(.21);
        return;
      }
    }
    if(event.pos&&run&&(event.type==='aimWarning'||event.type==='fuseWarning')){
      const {x,y,z,center}=run.actor;
      const kind=event.type==='fuseWarning'?'fuseWarning':event.phase==='lock'?'aimLock':event.kind==='laser'?'laserCharge':'aimStart';
      this.warning(kind,{x:event.pos.x-x,y:event.pos.y-y-center,z:event.pos.z-z});
      return;
    }
    if(event.pos&&run&&(event.type==='bossIntro'||event.type==='bossIntrusion')){
      const {x,y,z,center}=run.actor;
      const kind=event.type==='bossIntrusion'?'intrusion':event.kind==='B3'?'descent':'arrival';
      this.warning(kind,{x:event.pos.x-x,y:event.pos.y-y-center,z:event.pos.z-z});
      return;
    }
    if(this.mech&&!this.mech.ready&&!this.mech.pending)this.mech.load();
    const depth=scoreAccent(event,(run??this.listenRun)?.actor);
    if(depth)this.accent(depth);
    if(this.mech?.event(event))return;
    this.cue(battlePatch(event),0,event.feedback?.pitch??1);
  }
  assault(actor,cruiseSpeed,glideSpeed){
    if(this.ctx)this.mech.assault(actor,cruiseSpeed,this.muted||this.ctx.state!=='running',glideSpeed);
  }
  music(key,restart=false){this.score.select(key,restart);}
  updateScore(run){
    // MUSIC-2: a run that knows its chapter or boss turns the generic keys into its own tracks.
    const resolve=key=>run.scoreTrack?.(key)??key;
    if(run.stage.intro&&this.introScoreRun!==run){
      this.introScoreRun=run;
      this.score.prepare(resolve('boss'));
    }
    if(run.stage.mission?.bossTracks&&this.bossScoreRun!==run){
      this.bossScoreRun=run;
      for(const track of run.stage.mission.bossTracks(run))this.score.prepare(track);
    }
    this.duckDeck(run.stage.mission?.deckLevel?.(run)??1);
    const key=resolve(missionScore(run));
    if(key==='silent'){
      if(this.key)this.score.stop(.12);
      if(!this.scoreHeld){this.scoreHeld=true;this.score.prepare(resolve('boss'));}
      return;
    }
    if(this.scoreHeld){
      // A theme that follows silence starts on its first beat instead of fading in.
      this.scoreHeld=false;
      if(key.startsWith('boss'))this.score.attack=.03;
    }
    if(key!==this.key)this.music(key);else this.score.ensure();
  }
  duckDeck(level){
    if(!this.ctx||level===(this.deckLevel??1))return;
    ramp(this.combat.gain,.78*level,this.ctx.currentTime,level<1?.14:.05);
    this.deckLevel=level;
  }
  voice(id,channel='ally',onStart,speaker){
    if(!this.muted)return this.radio?.play(id,channel,onStart,null,channel,speaker);
  }
  playStory(call,start,finish,fallback){
    if(!this.radio||this.muted){fallback();return;}
    this.radio.play(call.takeId,'story',duration=>{
      start(duration);this.cue(call.team==='enemy'?'intercept':'radio');
    },finish,call.team,call.speaker).then(playing=>{if(!playing)fallback();},fallback);
  }
  resumeStory(){this.radio?.resume('story');}
  stopVoice(channel){this.radio?.stop(channel);}
  recover(){this.mech?.silence(true);this.score.stop();this.scoreHeld=false;this.duckDeck(1);}
  stop(){this.stopVoice();this.recover();}
  pause(preserveStory=false){
    this.radio?.stop(undefined,preserveStory);
    if(preserveStory)this.radio?.pause('story');
    this.mech?.silence();this.score.pause();
  }
}
