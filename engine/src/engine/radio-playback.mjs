const root='./assets/audio/radio/';

export async function readRadioClip(index,id,request=fetch,wholeBanks){
  const row=index.takes[id];
  if(!row)return null;
  const [bank,start,length]=row,end=start+length-1,file=index.banks[bank];
  const cached=wholeBanks?.get(file.file);
  if(cached){
    wholeBanks.delete(file.file);wholeBanks.set(file.file,cached);
    return cached.slice(start,end+1);
  }
  const response=await request(root+file.file,{headers:{Range:`bytes=${start}-${end}`}});
  if(!response.ok)throw Error('Radio reception '+response.status);
  const bytes=await response.arrayBuffer();
  if(response.status===206){
    if(response.headers.get('Content-Range')!==`bytes ${start}-${end}/${file.bytes}`||bytes.byteLength!==length)throw Error('Incomplete radio range');
    return bytes;
  }
  // Local static servers and cold CDN responses can return the entire bank.
  if(response.status!==200||bytes.byteLength!==file.bytes||end>=bytes.byteLength)throw Error('Incomplete radio bank');
  if(wholeBanks){
    wholeBanks.set(file.file,bytes);
    if(wholeBanks.size>4)wholeBanks.delete(wholeBanks.keys().next().value);
  }
  return bytes.slice(start,end+1);
}

// The field operator is heard through the cabin's small midrange speaker.
// A gentle input shelf keeps some chest resonance. Roll off the harmonics
// after the soft limiter so consonants do not hiss against the engine bed.
let cone;
function intercom(ctx,source,output){
  const eq=(type,hz,q,db=0)=>{
    const b=ctx.createBiquadFilter();b.type=type;
    b.frequency.value=hz;b.Q.value=q;b.gain.value=db;return b;
  };
  if(!cone)cone=Float32Array.from({length:1025},(_,i)=>Math.tanh((i/512-1)*1.85)/1.65);
  const driver=ctx.createWaveShaper();driver.curve=cone;
  const circuit=[eq('lowshelf',380,0,-10),eq('peaking',1360,1.32,4.8),driver,eq('lowpass',3520,-1)];
  let last=source;
  for(const node of circuit){last.connect(node);last=node;}
  last.connect(output);
  return circuit;
}

const returnTake=id=>/^sounding-(?:s\d\d|gdn|net|rx|pier|class|bench|tune|dock)-[a-z0-9][a-z0-9-]*$/.test(id);
export class RadioPlayback{
  constructor(ctx,bus,singles,indexFile,onAir){
    this.ctx=ctx;this.bus=bus;this.singles=singles;this.indexFile=indexFile;
    this.clips=new Map();this.wholeBanks=new Map();this.receivers=new Map();this.onAir=onAir;this.active=false;
  }
  async read(id){
    if(returnTake(id)){
      const r=await fetch('./assets/sounding/radio/'+id.slice(9)+'.ogg');
      if(!r.ok)throw Error('Return radio '+r.status);
      return r.arrayBuffer();
    }
    if(this.indexFile){
      this.index??=fetch(root+this.indexFile,{cache:'no-cache'}).then(r=>{
        if(!r.ok)throw Error('Radio index '+r.status);return r.json();
      }).catch(err=>{this.index=null;throw err;});
      return readRadioClip(await this.index,id,fetch,this.wholeBanks);
    }
    if(!this.singles.has(id))return null;
    const r=await fetch(root+id+'.ogg');if(!r.ok)throw Error('Radio clip '+r.status);
    return r.arrayBuffer();
  }
  buffer(id){
    let value=this.clips.get(id);
    if(value)this.clips.delete(id);
    else value=this.read(id).then(b=>b?this.ctx.decodeAudioData(b):null).catch(()=>{
      if(this.clips.get(id)===value)this.clips.delete(id);
      return null;
    });
    this.clips.set(id,value);
    if(this.clips.size>8)this.clips.delete(this.clips.keys().next().value);
    return value;
  }
  async play(id,channel,onStart,onEnd,lane=channel,speaker){
    this.stop(channel);
    if(!id||!this.indexFile&&!returnTake(id)&&!this.singles.has(id))return false;
    const take={onStart,onEnd,lane,speaker,offset:0,intercept:id.startsWith('sounding-net-')&&lane==='enemy'};this.receivers.set(channel,take);
    const clip=await this.buffer(id);
    if(this.receivers.get(channel)!==take)return false;
    if(!clip){this.receivers.delete(channel);return false;}
    take.clip=clip;
    if(!take.paused)this.start(channel,take);
    return true;
  }
  start(channel,take){
    const ctx=this.ctx,source=ctx.createBufferSource(),gain=ctx.createGain(),pan=ctx.createStereoPanner();
    take.source=source;take.gain=gain;take.startedAt=ctx.currentTime;source.buffer=take.clip;
    pan.pan.value=take.lane==='enemy'?-.30:take.lane==='ally'?.18:0;
    const circuit=take.speaker==='실버핸드'||take.intercept?intercom(ctx,source,gain):null;
    if(!circuit)source.connect(gain);
    gain.connect(pan);pan.connect(this.bus);
    source.onended=()=>{
      source.disconnect();gain.disconnect();pan.disconnect();
      if(circuit)for(const node of circuit)node.disconnect();
      if(this.receivers.get(channel)===take&&take.source===source){
        this.receivers.delete(channel);this.balance();take.onEnd?.();
      }
    };
    gain.gain.value=.0001;this.balance();
    source.start(0,take.offset);take.onStart?.(take.clip.duration);take.onStart=null;
  }
  pause(channel){
    const take=this.receivers.get(channel);
    if(!take||take.paused)return;
    take.paused=true;
    if(!take.source)return;
    const source=take.source;
    take.offset=Math.min(take.clip.duration,take.offset+Math.max(0,this.ctx.currentTime-take.startedAt));
    take.source=take.gain=null;
    source.stop();this.balance();
  }
  resume(channel){
    const take=this.receivers.get(channel);
    if(!take?.paused)return;
    take.paused=false;
    if(!take.clip)return;
    if(take.offset<take.clip.duration)this.start(channel,take);
    else {this.receivers.delete(channel);take.onEnd?.();}
  }
  balance(){
    const now=this.ctx.currentTime,busy=this.receivers.get('ally')?.source;
    let active=false;
    for(const [channel,take] of this.receivers){
      if(take.gain){
        active=true;
        take.gain.gain.setTargetAtTime(channel==='enemy'?(busy ? .43 : .84):1,now,.017);
      }
    }
    if(this.active!==active){this.active=active;this.onAir?.(active);}
  }
  stop(channel,keepStory=false){
    if(!channel){
      for(const key of [...this.receivers.keys()])if(!keepStory||key!=='story')this.stop(key);
      return;
    }
    const old=this.receivers.get(channel);if(!old)return;
    this.receivers.delete(channel);
    if(old.source){
      const now=this.ctx.currentTime;old.gain.gain.cancelScheduledValues(now);
      old.gain.gain.setTargetAtTime(.0001,now,.006);old.source.stop(now+.03);
    }
    this.balance();
  }
}
