import {MechAudio} from 'gulf/engine/mech-audio.mjs';
const base=new URL('../assets/',import.meta.url);
const at=name=>new URL(name,base).href;
export class DeckAudio{
  constructor(){this.muted=false;this.voiceToken=0;this.song=null;this.theme='';this.mech=null;}
  async unlock(){
    if(!this.context){
      const AC=globalThis.AudioContext||globalThis.webkitAudioContext;if(!AC)return;
      this.context=new AC();this.master=this.context.createGain();this.master.gain.value=this.muted?0:.82;this.master.connect(this.context.destination);
      this.mech=new MechAudio(this.context,this.master,matchMedia('(pointer:coarse)').matches);
    }
    void this.mech.load(at('audio/mech-bank.mp3'),at('audio/mech-bank.json'));
    if(this.context.state==='suspended')await this.context.resume().catch(()=>{});
  }
  mute(v){this.muted=v;if(this.master)this.master.gain.value=v?0:.82;if(this.song)this.song.muted=v;if(this.current)this.current.muted=v;}
  tone(freq=610,duration=.08,volume=.055){
    if(!this.context||this.muted)return;
    const t=this.context.currentTime,o=this.context.createOscillator(),g=this.context.createGain();
    o.type='sine';o.frequency.setValueAtTime(freq,t);o.frequency.exponentialRampToValueAtTime(freq*.78,t+duration);
    g.gain.setValueAtTime(volume,t);g.gain.exponentialRampToValueAtTime(.001,t+duration);
    o.connect(g);g.connect(this.master);o.start(t);o.stop(t+duration);o.onended=()=>{g.disconnect();o.disconnect();};
  }
  listen(run,view){
    const xr=view.renderer.xr;
    this.mech?.listener(run,xr.isPresenting?xr.getCamera().matrixWorld.elements:null);
  }
  sound(type,kind,event={}){
    if(this.muted)return;
    if(type==='incoming'){this.tone(1020+230*(1-Math.min(1,event.eta/2.4)),.063,.13);return;}
    if(type==='fire'&&kind==='scatter'){if(this.mech?.ready)this.mech.play('heavyGun',event,true);return;}
    if(this.mech?.event(event))return;
    const cue=type==='guard'?'shield':type==='repair'?'servo':type==='tell'?'acquire':
      type==='slam'?'heavyBreak':type==='enemyDash'?'qb':type==='enemyFire'?({missile:'ventMissile',laser:'beam',carbine:'rifle'})[kind]:null;
    if(cue&&this.mech?.ready)this.mech.play(cue,event,type==='guard'||type==='repair');
    else if(type==='scan'||type==='repair'||type==='tell')this.tone(type==='tell'?255:780,.12);
  }
  music(theme){
    if(this.theme===theme)return;this.theme=theme;if(this.song){this.song.pause();this.song=null;}
    if(!theme)return;const el=new Audio(at('audio/'+theme+'.mp3'));el.loop=true;el.muted=this.muted;el.volume=theme==='boss'?.28:.16;this.song=el;el.play().catch(()=>{});
  }
  speak(row){
    if(!this.context)return null;
    this.stopVoice();const token=++this.voiceToken,el=new Audio(at('voice/'+row.id+'.ogg'));this.current=el;
    const ctx=this.context,src=ctx.createMediaElementSource(el),lo=ctx.createBiquadFilter(),hi=ctx.createBiquadFilter(),gain=ctx.createGain();
    const enemy=row.lane==='hostile',narr=row.lane==='narrator';
    lo.type='highpass';lo.frequency.value=narr?38:enemy?300:row.voice==='silverhand'?150:200;
    hi.type='lowpass';hi.frequency.value=enemy?3400:narr?16500:10400;
    gain.gain.value=enemy?1.12:1.05;src.connect(lo);lo.connect(hi);hi.connect(gain);gain.connect(this.master);
    if(!narr){this.tone(enemy?480:955,.055);if(this.song)this.song.volume=.095;}
    const end=()=>{src.disconnect();lo.disconnect();hi.disconnect();gain.disconnect();
      if(token===this.voiceToken&&this.song)this.song.volume=this.theme==='boss'?.28:.16;};
    el.addEventListener('ended',end,{once:true});el.addEventListener('error',end,{once:true});
    el.play().catch(()=>{});return el;
  }
  stopVoice(){if(this.current){this.current.pause();this.current.dispatchEvent(new Event('ended'));this.current=null;}}
}
