// ACID-309. R4 opens with Last Boat In. Levels match the old tracks' effective
// loudness (tracks.json suggestedLevel); loop points are bar-exact (the file plays to its end, then rewinds).
// `combat` and `boss` stay as generic keys; a run that knows its chapter or boss resolves them (run.scoreTrack).
const acidTracks={
  title:{file:'music/title',level:.539,loopStart:12.631579},
  hangar:{file:'music/hangar',level:.269,loopStart:11.428571},
  patrol:{file:'music/patrol',level:.299,loopStart:8},
  event:{file:'music/event',level:.631,loopStart:2.926829},
  // Settlement and return: the calm lo-fi re-take (user 12-09, candidate A).
  result:{file:'music/result',level:.495,loopStart:12.631579},
  'boss-ace-a':{file:'music/boss-ace-a',level:.603,loopStart:11.034483},
  'boss-ace-b':{file:'music/boss-ace-b',level:.603,loopStart:6.315789},
  'boss-giant':{file:'music/boss-giant',level:.589,loopStart:11.428571},
  arena:{file:'music/arena',level:.582,loopStart:15},
  stage01:{file:'music/stage01',level:.638,loopStart:7.272727},
  stage02:{file:'music/stage02',level:.661,loopStart:6.956522},
  stage03:{file:'music/stage03',level:.638,loopStart:6.857143},
  stage04:{file:'music/stage04',level:.661,loopStart:7.741935},
  stage05:{file:'music/stage05',level:.631,loopStart:6},
  stage06:{file:'music/stage06',level:.610,loopStart:6.486486},
  stage07:{file:'music/stage07',level:.646,loopStart:8.135593},
  stage08:{file:'music/stage08',level:.631,loopStart:15.238095},
  stage09:{file:'music/stage09',level:.617,loopStart:6.153846},
  stage10:{file:'music/stage10',level:.603,loopStart:6.666667},
  stage11:{file:'music/stage11',level:.638,loopStart:7.058824},
  stage12:{file:'music/stage12',level:.631,loopStart:7.619048},
  // Act 3 (MUSIC-3): the Raven motif inverted upward, E minor finale.
  stage13:{file:'music/stage13',level:.646,loopStart:7.619048},
  stage14:{file:'music/stage14',level:.610,loopStart:7.741935},
  stage15:{file:'music/stage15',level:.631,loopStart:6.4},
  stage16:{file:'music/stage16',level:.638,loopStart:7.164179},
  stage17:{file:'music/stage17',level:.638,loopStart:11.294118},
  stage18:{file:'music/stage18',level:.610,loopStart:6.857143},
  // Act 4 (MUSIC-4)
  stage19:{file:'music/stage19',level:.638,loopStart:5.714286},
  stage20:{file:'music/stage20',level:.646,loopStart:9.230769},
  stage21:{file:'music/stage21',level:.676,loopStart:13.913043},
  stage22:{file:'music/stage22',level:.646,loopStart:9.411765},
  stage23:{file:'music/stage23',level:.638,loopStart:7.272727},
  stage24:{file:'music/stage24',level:.638,loopStart:6.4},
};
acidTracks.combat=acidTracks.stage01;acidTracks.boss=acidTracks['boss-ace-a'];
// ?music=classic keeps the original four tracks under every key (comparison and rollback).
const classic={
  patrol:{file:'harbor',level:1.60},
  combat:{file:'battle',level:.36,loopStart:1.623945578},
  event:{file:'alert',level:.43},
  boss:{file:'boss',level:.94,loopStart:39.72414966},
};
export function classicMusic(search=globalThis.location?.search){
  try{return new URLSearchParams(search??'').get('music')==='classic';}catch{return false;}
}
const classicFor=key=>key==='event'?classic.event:key==='combat'||key==='arena'||/^stage\d\d$/.test(key)?classic.combat:
  key==='boss'||key.startsWith('boss-')?classic.boss:classic.patrol;
export const scoreTracks=classicMusic()?Object.fromEntries(Object.keys(acidTracks).map(k=>[k,classicFor(k)])):acidTracks;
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
      t.gain.gain.value=0;t.audio.volume=1;
      t.filter=this.ctx.createBiquadFilter();t.filter.type='lowpass';t.filter.frequency.value=this.cutoff??22000;
      t.source.connect(t.filter);t.filter.connect(t.gain);t.gain.connect(this.bus);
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
    this.primed.delete(key);audio.pause();audio.playsInline=true;
    // Prime the boss decoder on the compressed Blob while the pilot is still in flight.
    // The media element keeps the opening frames ready without retaining the full PCM score.
    audio.preload=key==='boss'?'auto':'metadata';
    audio.loop=!spec.loopStart;audio.muted=this.muted;
    t={audio,key,file:spec.file+'.mp3',level:spec.level,gain:null,source:null,mediaURL:'',loading:null,
      token:0,pending:false,stopping:false,timer:0,retryAt:0,delay:450};
    this.tracks.set(key,t);this.connect(t);
    if(this.observe)for(const event of ['playing','pause'])audio.addEventListener(event,()=>
      this.observe('bgm_'+event,{id:key,bgm:event==='playing'?key:null,boundary:event==='playing'?'start':'end'}));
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
    if(!t.audio.paused&&!t.stopping)this.observe?.('bgm_fade_out',{id:t.key,requestedMs:seconds*1000,
      fadeMs:t.gain?seconds*1000:0,rewind});
    const token=++t.token;t.pending=false;t.stopping=true;clearTimeout(t.timer);
    const stop=()=>{
      if(t.token!==token)return;
      t.stopping=false;t.audio.pause();if(rewind&&t.audio.currentTime>0)t.audio.currentTime=0;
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
      const level=t.level*(this.shadeLevel??1),now=this.ctx?.currentTime??0,struck=!previous&&this.attack;
      if(t.gain)fade(t.gain.gain,struck?level*1.35:level,now,previous&&previous!==t.key?.94:struck||(this.shadeFade??.42));
      // Struck out of silence: the first bar leans in, then settles to the mixed level.
      if(t.gain&&struck)t.gain.gain.linearRampToValueAtTime(level,now+1.6);
      this.attack=null;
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
  shade(level,cutoff=22000,seconds=.42){
    this.shadeLevel=level;this.cutoff=cutoff;this.shadeFade=seconds;
    if(!this.ctx)return;
    for(const t of this.tracks.values()){
      if(t.filter)fade(t.filter.frequency,cutoff,this.ctx.currentTime,seconds);
      if(t.gain&&t.key===this.audible&&!t.stopping)fade(t.gain.gain,t.level*level,this.ctx.currentTime,seconds);
    }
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
