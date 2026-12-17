import {recordedRadio,radioBankIndex} from '../content/campaign/radio-audio.mjs';
import {RadioPlayback} from './radio-playback.mjs';
import {battlePatch,interfaceSounds,noiseBuffer,playPatch} from './sound-bank.mjs';
import {MechAudio} from './mech-audio.mjs';
import {connectReflections,scoreAccent} from './combat-mix.mjs';
import {missionScore,hearScoreEvent} from './mission-score.mjs';
import {ScorePlayer} from './score-player.mjs';
export {missionScore};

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
    this.combat=ctx.createGain();this.combat.gain.value=.78;this.combat.connect(this.bus);
    this.room=connectReflections(ctx,this.combat,this.bus);
    const radioDuck=ctx.createGain();radioDuck.connect(this.bus);
    this.radio=new RadioPlayback(ctx,this.bus,recordedRadio,radioBankIndex,active=>{
      radioDuck.gain.setTargetAtTime(active ? .69 : 1,ctx.currentTime,active ? .035 : .22);
    });
    this.musicFocus=ctx.createGain();this.musicFocus.connect(radioDuck);
    this.musicBus=ctx.createGain();this.musicBus.gain.value=.43;this.musicBus.connect(this.musicFocus);
    this.score.attach(ctx,this.musicBus);
    this.noise=noiseBuffer(ctx);this.mech=new MechAudio(ctx,this.combat,coarse);
  }
  unlock(){
    try{
      if(!this.ctx)this.attach(new (window.AudioContext||window.webkitAudioContext)(),!!window.matchMedia?.('(pointer: coarse)').matches);
      if(!this.muted)this.mech.load();
      this.score.unlock();
      if(this.ctx.state!=='running'&&!this.waking){
        this.waking=this.ctx.resume().then(()=>this.score.ensure(true)).catch(()=>{}).finally(()=>{this.waking=null;});
      }
    }catch{}
  }
  sortieReady(){
    this.score.prepare('patrol');
    if(this.muted||!this.mech||this.mech.buffer)return;
    const loading=this.mech.load();if(!loading)return;
    // Decode alongside the first scene, with a bounded wait on slow connections.
    return new Promise(resolve=>{
      const timer=setTimeout(resolve,2300);
      const ready=()=>{clearTimeout(timer);resolve();};loading.then(ready,ready);
    });
  }
  mute(value){
    this.muted=value;
    if(value){this.mech?.silence();this.stopVoice();}else this.mech?.load();
    if(this.bus)ramp(this.bus.gain,value?0:.78,this.ctx.currentTime,.025);
    this.score.mute(value);
  }
  cue(name,direction=0){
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
    playPatch(ctx,Object.hasOwn(interfaceSounds,name)?this.interface:this.combat,this.noise,name,start,direction);
    if(radio||name==='warning'){
      ramp(this.musicBus.gain,.31,now,.045);
      this.musicBus.gain.setValueAtTime(.31,start+.23);
      this.musicBus.gain.linearRampToValueAtTime(.43,start+.50);
    }
  }
  listener(run,matrix=null){
    this.listenRun=run;this.mech?.listener(run,matrix);this.room?.(run);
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
    if(this.mech&&!this.mech.buffer&&!this.mech.pending)this.mech.load();
    const depth=scoreAccent(event,(run??this.listenRun)?.actor);
    if(depth)this.accent(depth);
    if(this.mech?.event(event))return;
    this.cue(battlePatch(event));
  }
  assault(actor,cruiseSpeed){
    if(this.ctx)this.mech.assault(actor,cruiseSpeed,this.muted||this.ctx.state!=='running');
  }
  music(key,restart=false){this.score.select(key,restart);}
  updateScore(run){
    const key=missionScore(run);
    if(key!==this.key)this.music(key);else this.score.ensure();
  }
  voice(id,channel='ally',onStart){
    if(!this.muted)return this.radio?.play(id,channel,onStart);
  }
  stopVoice(channel){this.radio?.stop(channel);}
  recover(){this.mech?.silence(true);this.score.stop();}
  stop(){this.stopVoice();this.recover();}
  pause(){this.stopVoice();this.mech?.silence();this.score.pause();}
}
