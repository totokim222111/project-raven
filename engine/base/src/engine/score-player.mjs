export const scoreTracks={
  patrol:{file:'harbor',level:1.60},
  combat:{file:'battle',level:.36,loopStart:1.623945578},
  event:{file:'alert',level:.43},
  boss:{file:'boss',level:.94,loopStart:39.72414966},
};
// One silent PCM sample unlocks the four reusable media elements inside the tap.
// Only selected MP3s are fetched. The browser decodes the compressed copies as it plays.
const silence='data:audio/wav;base64,UklGRiYAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQIAAAAAAA==';

function fade(param,value,time,seconds){
  if(param.cancelAndHoldAtTime)param.cancelAndHoldAtTime(time);
  else{const current=param.value;param.cancelScheduledValues(time);param.setValueAtTime(current,time);}
  param.linearRampToValueAtTime(value,time+seconds);
}

export class ScorePlayer{
  constructor(muted){
    this.muted=muted;this.tracks=new Map();this.primed=new Map();
    this.key='';this.audible='';this.paused=false;this.hidden=false;
  }
  attach(ctx,bus){
    this.ctx=ctx;this.bus=bus;
    for(const t of this.tracks.values())this.connect(t);
  }
  connect(t){
    if(t.source||!this.bus)return;
    try{
      t.source=this.ctx.createMediaElementSource(t.audio);t.gain=this.ctx.createGain();
      t.gain.gain.value=0;t.audio.volume=1;t.source.connect(t.gain);t.gain.connect(this.bus);
    }catch{t.audio.volume=Math.min(1,.26*t.level);}
  }
  unlock(){
    if(this.muted||typeof Audio==='undefined'||!this.ctx&&!globalThis.navigator?.userActivation?.isActive)return;
    for(const key of Object.keys(scoreTracks)){
      if(this.tracks.has(key)||this.primed.has(key))continue;
      const audio=new Audio();audio.preload='none';audio.playsInline=true;audio.src=silence;
      this.primed.set(key,audio);
      // Leave the element available to retry with an actual trusted controller/touch gesture.
      audio.play().catch(()=>{if(this.primed.get(key)===audio)this.primed.delete(key);});
    }
    this.ensure(true);
  }
  track(key){
    let t=this.tracks.get(key);if(t)return t;
    const spec=scoreTracks[key],audio=this.primed.get(key)??new Audio();
    this.primed.delete(key);audio.pause();audio.playsInline=true;audio.preload='metadata';
    audio.loop=!spec.loopStart;audio.muted=this.muted;
    t={audio,key,file:spec.file+'.mp3',level:spec.level,gain:null,source:null,mediaURL:'',loading:null,
      token:0,pending:false,stopping:false,timer:0,retryAt:0,delay:450};
    this.tracks.set(key,t);this.connect(t);
    if(!t.gain)audio.volume=Math.min(1,.26*t.level);
    audio.addEventListener('ended',()=>{
      if(this.key!==key||this.paused||this.hidden||this.muted||!spec.loopStart)return;
      audio.currentTime=spec.loopStart;this.ensure(true);
    });
    return t;
  }
  loadMedia(t){
    if(t.mediaURL)return Promise.resolve();
    if(!t.loading){
      // Pages can ignore Range and still return a valid 200 MP3 with no seekable range.
      // A complete, compressed Blob supports the authored musical loop points on that origin.
      t.loading=fetch('./assets/audio/'+t.file).then(response=>{
        if(!response.ok)throw new Error('Music response '+response.status);
        return response.blob();
      }).then(blob=>{
        if(!blob.size)throw new Error('Empty music response');
        t.mediaURL=URL.createObjectURL(blob.type==='audio/mpeg'?blob:blob.slice(0,blob.size,'audio/mpeg'));
        t.audio.src=t.mediaURL;
      }).finally(()=>{t.loading=null;});
    }
    return t.loading;
  }
  stopTrack(t,seconds,rewind){
    const token=++t.token;t.pending=false;t.stopping=true;clearTimeout(t.timer);
    const stop=()=>{
      if(t.token!==token)return;
      t.stopping=false;t.audio.pause();if(rewind&&t.audio.readyState)t.audio.currentTime=0;
      if(t.gain){t.gain.gain.cancelScheduledValues(this.ctx.currentTime);t.gain.gain.setValueAtTime(0,this.ctx.currentTime);}
      if(this.audible===t.key)this.audible='';
    };
    if(!t.gain||!seconds||t.audio.paused){stop();return;}
    fade(t.gain.gain,0,this.ctx.currentTime,seconds);
    t.timer=setTimeout(stop,seconds*1000+15);
  }
  prepare(key){
    if(!this.muted&&typeof Audio!=='undefined')this.loadMedia(this.track(key)).catch(()=>{});
  }
  ensure(gesture=false){
    if(!this.key||this.paused||this.hidden||this.muted||this.ctx&&this.ctx.state!=='running')return;
    const t=this.track(this.key);
    if(t.pending||this.audible===t.key&&!t.audio.paused&&!t.stopping||!gesture&&performance.now()<t.retryAt)return;
    clearTimeout(t.timer);t.stopping=false;t.pending=true;const token=++t.token;
    const previous=this.audible;
    // A pending download can cross a pause, restart or new encounter. Only its
    // current token may start playback, including when the next track is cached.
    const play=()=>{
      if(t.token!==token||this.key!==t.key||this.paused||this.hidden||this.muted)return;
      if(t.audio.error)t.audio.load();
      return t.audio.play();
    };
    Promise.resolve(t.mediaURL?play():this.loadMedia(t).then(play)).then(()=>{
      if(t.token!==token||this.key!==t.key||this.paused||this.hidden||this.muted)return;
      t.pending=false;t.retryAt=0;t.delay=450;
      for(const other of this.tracks.values())if(other!==t){
        this.stopTrack(other,other.key===previous?.82:0,true);
      }
      if(t.gain)fade(t.gain.gain,t.level,this.ctx.currentTime,previous&&previous!==t.key?.94:.42);
      this.audible=t.key;
    }).catch(()=>{
      if(t.token!==token)return;
      t.pending=false;t.retryAt=performance.now()+t.delay;t.delay=Math.min(6000,t.delay*2);
    });
  }
  select(key,restart=false){
    if(!scoreTracks[key])return;
    if(restart){
      for(const t of this.tracks.values())this.stopTrack(t,0,true);
      this.audible='';
    }else if(key!==this.key){
      const old=this.tracks.get(this.key);
      if(old?.pending&&old.key!==this.audible)this.stopTrack(old,0,true);
    }
    this.key=key;this.paused=false;this.ensure();
  }
  mute(value){
    this.muted=value;
    for(const t of this.tracks.values()){
      t.audio.muted=value;
      if(value)this.stopTrack(t,0,t.key!==this.key);
    }
    if(!value)this.unlock();
  }
  visibility(hidden){
    if(this.hidden===hidden)return;this.hidden=hidden;
    if(hidden){for(const t of this.tracks.values())this.stopTrack(t,0,t.key!==this.key);}
    else this.ensure(true);
  }
  pause(){
    this.paused=true;
    for(const t of this.tracks.values())this.stopTrack(t,.12,t.key!==this.key);
  }
  stop(){
    this.key='';this.paused=true;
    for(const t of this.tracks.values())this.stopTrack(t,.23,true);
  }
}
