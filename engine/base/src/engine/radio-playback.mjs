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

export class RadioPlayback{
  constructor(ctx,bus,singles,indexFile,onAir){
    this.ctx=ctx;this.bus=bus;this.singles=singles;this.indexFile=indexFile;
    this.clips=new Map();this.wholeBanks=new Map();this.receivers=new Map();this.onAir=onAir;this.active=false;
  }
  async read(id){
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
  async play(id,channel,onStart){
    this.stop(channel);
    if(!id||!this.indexFile&&!this.singles.has(id))return;
    const take={};this.receivers.set(channel,take);
    const clip=await this.buffer(id);
    if(this.receivers.get(channel)!==take)return;
    if(!clip){this.receivers.delete(channel);return;}
    const ctx=this.ctx,source=ctx.createBufferSource(),gain=ctx.createGain(),pan=ctx.createStereoPanner();
    take.source=source;take.gain=gain;source.buffer=clip;
    pan.pan.value=channel==='enemy'?-.30:channel==='ally'?.18:0;
    source.connect(gain);gain.connect(pan);pan.connect(this.bus);
    source.onended=()=>{
      source.disconnect();gain.disconnect();pan.disconnect();
      if(this.receivers.get(channel)===take){this.receivers.delete(channel);this.balance();}
    };
    gain.gain.value=.0001;this.balance();
    source.start();onStart?.(clip.duration);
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
  stop(channel){
    if(!channel){for(const key of [...this.receivers.keys()])this.stop(key);return;}
    const old=this.receivers.get(channel);if(!old)return;
    this.receivers.delete(channel);
    if(old.source){
      const now=this.ctx.currentTime;old.gain.gain.cancelScheduledValues(now);
      old.gain.gain.setTargetAtTime(.0001,now,.006);old.source.stop(now+.03);
    }
    this.balance();
  }
}
