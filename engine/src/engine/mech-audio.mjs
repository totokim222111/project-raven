// A single local atlas keeps the audio unlock path and the number of decoded buffers small.
// Offsets are seconds in the original PCM timeline, so they survive device-rate decoding.
const bankUrl=new URL('../../assets/audio/mech-bank.mp3',import.meta.url);
const indexUrl=new URL('../../assets/audio/mech-bank.json',import.meta.url);
// Adopted MiniMax H3 effects live in a second atlas. They replace individual clips only, so cue levels,
// takes, rate jitter, priority, voice stealing and spatialisation stay those of the replaced clip.
// SFX-H3-2: the H3 atlas now covers every cue. The original atlas is fetched and decoded only with ?sfx=classic
// or when the H3 atlas fails to load (Quest 2 memory: one decoded bank, not two).
const h3BankUrl=new URL('../../assets/audio/h3-bank.mp3',import.meta.url);
const h3IndexUrl=new URL('../../assets/audio/h3-bank.json',import.meta.url);
const clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));
const define=(takes,level,priority,gap,range)=>({takes,level,priority,gap,range});
const cues={
  rotary:define(4,.74,4,.047,158),rifle:define(4,.86,5,.048,200),dart:define(3,.77,4,.065,150),
  heavyGun:define(3,.99,7,.14,284),bazooka:define(3,.96,7,.14,263),pulse:define(3,.73,4,.064,158),laser:define(3,.77,5,.076,183),
  ventMissile:define(3,.83,6,.12,185),bitMissile:define(3,.72,5,.13,163),
  rocketMotor:define(3,.88,5,.12,171),bitMotor:define(3,.71,4,.13,139),
  brace:define(2,.65,6,.055,120),coilBrace:define(2,.67,6,.055,120),recoil:define(3,.64,6,.075,124),
  wave:define(2,.95,7,.15,253),beam:define(2,.94,7,.14,245),rail:define(3,.98,7,.14,290),
  servo:define(2,.56,5,.065,85),blade:define(3,.89,7,.07,126),lash:define(3,.84,7,.07,133),fist:define(3,.84,7,.07,121),
  plate:define(3,.92,7,.072,141),shield:define(3,.96,7,.084,153),fistHit:define(3,.97,7,.075,157),
  ping:define(3,.61,3,.058,123),arcHit:define(3,.68,5,.07,137),hull:define(3,.84,7,.10,120),
  expose:define(2,.96,8,.12,167),stagger:define(2,.99,9,.19,185),
  lightBreak:define(2,.86,7,.13,215),lineBreak:define(2,.98,8,.14,274),
  heavyBreak:define(2,1.01,9,.22,315),bossBreak:define(2,1.06,10,.26,395),
  blast:define(3,.93,7,.14,269),glass:define(2,.69,4,.14,110),
  wreck:define(3,.72,5,.18,139),shieldDrop:define(2,.79,6,.20,154),
  acquire:define(1,.34,4,.39,55),
  qb:define(1,.87,7,.15,136),intake:define(1,.78,7,.14,100),bypass:define(1,.49,5,.15,85),
  ignite:define(1,.99,8,.18,175),shutdown:define(1,.61,5,.22,92),
  lockTick:define(1,.30,3,.45,40),lockFull:define(1,.46,4,.2,40),dryClick:define(1,.42,3,.12,40),
};
const guns={rapid:'rotary',burst:'rifle',dart:'dart',pulse:'pulse',laser:'laser',seeker:'ventMissile',funnel:'bitMissile',nova:'heavyGun',rail:'rail',beam:'beam',wave:'wave'};
const energyMarks=new Set(['pulse','laser','beam','rail','wave']);
const cuts={blade:'blade',lash:'lash',smash:'fist'};
const localInput=new Set(['weaponBrace','meleeStart','fire','slash','weaponRecoil','boost','boostToggle','jumpBoost','sightConfirm','salvoLock','salvoFull','salvoDry']);
// WEAPON-CLASS: the guided-pod charge reuses bank clips (no new patch): each new lock is a short, quiet lock-confirm
// tick, the full charge one lower lock-confirm, and a release with no lock a single servo click.
const aliases={lockTick:'acquire',lockFull:'acquire',dryClick:'servo0'};
// ?sfx=classic keeps every original clip (side-by-side comparison and rollback).
export function classicSfx(search=globalThis.location?.search){
  try{return new URLSearchParams(search??'').get('sfx')==='classic';}catch{return false;}
}
const shieldClass=e=>e.impactClass==='barrier'||e.impactClass==='warden';
// SFX-H3-2: H3 clip families (h3-bank.json) and their take counts. A cue plays family+(take % count), with the
// cue's own take counter, so each cue rotates its H3 takes like the original ones.
export const h3Families=Object.freeze({h3Destroy:2,h3Blast:3,h3BossBreak:2,h3Rifle:4,h3Bazooka:3,h3Laser:3,h3Blade:3,h3Ignite:2,h3Qb:2,
  h3Hull:3,h3Slash:3,h3Shield:2,h3VentMissile:2,h3RocketMotor:3,h3HangarDoor:2,h3Land:2,h3Rotary:4,h3Dart:3,h3HeavyGun:3,h3Pulse:3,
  h3BitMissile:3,h3BitMotor:3,h3Brace:2,h3CoilBrace:2,h3Recoil:3,h3Wave:2,h3Beam:2,h3Rail:3,h3Servo:2,h3Lash:3,h3Fist:3,h3Plate:3,
  h3FistHit:3,h3Ping:3,h3ArcHit:3,h3Expose:2,h3Stagger:2,h3LineBreak:2,h3HeavyBreak:2,h3Glass:2,h3Wreck:3,h3ShieldDrop:2,h3Acquire:2,
  h3Intake:1,h3Bypass:2,h3Shutdown:2,h3Turbine:1,h3LockTick:2,h3LockFull:1,h3DryClick:2,
  h3GlideStart:2,h3GlideLoop:1,h3GlideStop:2,h3JumpBoost:2});
const own=key=>'h3'+key[0].toUpperCase()+key.slice(1);
// Cues whose family is not their own name, or depends on the event. Every other cue plays its own family (h3<Cue>).
export const h3Swaps={
  lightBreak:()=>'h3Destroy',
  // DISPLAY-SCALE: a player pod salvo (vertical pods included) fires the H3 missile launch clip per round.
  bitMissile:e=>e.type==='fire'&&e.salvoCount>1?'h3VentMissile':'h3BitMissile',
  beam:e=>e.type==='fire'?'h3Laser':'h3Beam',
  plate:e=>(e.melee||cuts[e.action])&&e.action!=='smash'?'h3Slash':'h3Plate',
  ping:e=>e.type==='hit'&&e.guarded&&!e.melee&&shieldClass(e)?'h3Shield':'h3Ping',
};
export const h3Family=(key,event={})=>{const f=h3Swaps[key]?.(event)??own(key);return Object.hasOwn(h3Families,f)?f:null;};
export const h3Swap=(key,event={},take=0)=>{const f=h3Family(key,event);return f?f+(take%h3Families[f]):null;};
// Every clip the H3 atlas must hold; a bank missing one counts as a failed load (the original atlas takes over).
export const h3Required=Object.entries(h3Families).flatMap(([f,n])=>Array.from({length:n},(_,i)=>f+i));
// Sounds without an original clip. They need the H3 atlas and are silent without it.
const h3Cues={
  land:{...define(1,.84,6,.5,140),clip:'h3Land'},
  bossLand:{...define(1,1.19,8,1,320),clip:'h3Land'},
  glideStart:{...define(2,.62,6,.28,110),clip:'h3GlideStart'},
  glideStop:{...define(2,.48,5,.36,95),clip:'h3GlideStop'},
  jumpBoost:{...define(2,.78,7,.24,130),clip:'h3JumpBoost'},
};
// SFX-H3-2: events that only had a synthetic patch now play an H3 cue (not with ?sfx=classic, which keeps the patch).
export function h3EventCue(event){
  switch(event.type){
    case 'bossOpening':return event.kind!=='acs'?'stagger':undefined;
    case 'bossFeint':return 'servo';
    case 'runwayBeam':case 'borderWallBreach':return 'beam';
  }
}
// DISPLAY-SCALE: pod salvos leave one round every 0.08-0.12 s. Each round gets its own launch clip ("ta-da-da-dang"):
// the cue gap shrinks below the launch gap, at most three rounds of one pod ring together (the oldest fades),
// and every round shifts pitch and level a little so the train does not smear into one tone.
export const salvoVoice=Object.freeze({gap:.045,overlap:3,pitch:[1,1.035,.975,1.05,.96,1.02,.99,1.045,.97,1.025,.955,1.04],
  level:[1,.86,.94,.82,.9,.85,.92,.8,.88,.84,.9,.83]});
export const salvoTone=index=>({pitch:salvoVoice.pitch[index%salvoVoice.pitch.length],level:salvoVoice.level[index%salvoVoice.level.length]});

export function mechCue(event){
  switch(event.type){
    case 'sightConfirm':return 'acquire';
    case 'salvoLock':return 'lockTick';
    case 'salvoFull':return 'lockFull';
    case 'salvoDry':return 'dryClick';
    case 'weaponBrace':return event.action==='nova'?'brace':'coilBrace';
    case 'weaponRecoil':return 'recoil';
    case 'meleeStart':return 'servo';
    case 'fire':return event.winding?'servo':event.propulsion==='rocket'?'bazooka':guns[event.action];
    case 'slash':return event.timed?cuts[event.action]:undefined;
    case 'boost':return event.kind==='ab'?'ignite':'qb';
    case 'boostToggle':return event.on?'glideStart':'glideStop';
    case 'jumpBoost':return 'jumpBoost';
    case 'enemyBoost':return 'qb';
    case 'enemyFire':return guns[event.action];
    case 'bossMissile':return event.style==='barrage'?'bitMissile':'ventMissile';
    case 'bossBeam':return 'beam';
    case 'bossDash':return 'ignite';
    case 'bossFire':return ({sweep:'beam',ring:'wave',heal:'coilBrace',mortar:'heavyGun',rain:'ventMissile'})[event.kind];
    case 'blast':return 'blast';
    case 'hurt':return event.feedback?.grade==='light'?'ping':event.feedback?.grade==='melee'||event.action==='charge'?'fistHit':'hull';
    case 'squadronAim':return 'coilBrace';
    case 'hit':
      if(event.ricochet)return 'ping';
      if(event.feedback?.grade==='weak')return 'expose';
      if(event.guarded)return event.melee?'shield':'ping';
      if(event.direct&&event.impactClass==='warden')return 'expose';
      if(event.melee||cuts[event.action])return event.action==='smash'?'fistHit':'plate';
      if(energyMarks.has(event.action))return 'arcHit';
      return event.feedback?.grade==='heavy'||event.breaker||event.direct?'plate':'ping';
    case 'stagger':case 'interrupt':return 'stagger';
    case 'shellShed':return 'shieldDrop';
    case 'destroy':
      if(event.impactClass==='barrier'||event.impactClass==='warden'||event.model==='bulwark')return 'heavyBreak';
      if(event.boss||event.id==='player')return 'bossBreak';
      return event.heavy||event.model==='spam'?'lineBreak':'lightBreak';
    case 'projectileImpact':return event.propId?undefined:energyMarks.has(event.action)?'arcHit':'ping';
    case 'wreckGround':return event.shield?'shieldDrop':'wreck';
    case 'propHit':return event.kind==='switchbox'?'ping':'plate';
    case 'propBreak':return event.kind==='switchbox'?'glass':event.kind==='coolant'?'ventMissile':'plate';
    case 'borderLanding':return 'bossLand';
  }
}

export function acousticPosition(pos,listener,range){
  const x=pos.x-listener.x,y=pos.y-listener.y,z=pos.z-listener.z,d=Math.hypot(x,y,z);
  const unit=1/Math.max(.001,d),right=(x*listener.rx+y*listener.ry+z*listener.rz)*unit;
  const up=(x*listener.ux+y*listener.uy+z*listener.uz)*unit,front=(x*listener.fx+y*listener.fy+z*listener.fz)*unit;
  const cutoff=clamp((range-d)/(range*.27),0,1),level=cutoff/(1+Math.max(0,d-7)/38);
  const hz=clamp(16600/(1+d/72)*(1-.25*Math.max(0,-front)),1250,16600);
  return {level,hz,right,up,front,d};
}
function setAt(param,value,t){if(param)param.setTargetAtTime(value,t,.035);}
function fadeOut(voice,now,seconds){
  if(!voice||voice.ending)return;
  voice.ending=true;
  const p=voice.gain.gain;
  if(p.cancelAndHoldAtTime)p.cancelAndHoldAtTime(now);
  else{const value=p.value;p.cancelScheduledValues(now);p.setValueAtTime(value,now);}
  p.linearRampToValueAtTime(.0001,now+seconds);
  try{voice.source.stop(now+seconds+.006);}catch{}
}

export class MechAudio{
  constructor(ctx,bus,coarse=false,classic=classicSfx()){
    this.classic=classic;this.h3=null;this.h3Failed=false;
    this.ctx=ctx;this.bus=bus;this.coarse=coarse;this.limit=coarse?12:21;this.voices=new Set();
    this.previous=new Map();this.takes=new Map();this.preparing=new Map();this.releasing=new Set();this.retryAt=0;this.tick=0;
    this.pose={x:0,y:3,z:0,rx:1,ry:0,rz:0,ux:0,uy:1,uz:0,fx:0,fy:0,fz:-1};
  }
  // A decoded bank plays: the H3 atlas normally, the original atlas with ?sfx=classic or after the H3 atlas failed.
  get ready(){return this.classic?!!this.buffer:!!(this.h3||this.buffer);}
  load(bank=bankUrl,index=indexUrl){
    if(this.classic||this.h3Failed)return this.loadMech(bank,index);
    if(this.h3||this.pending)return this.pending;
    this.pending=this.loadH3().then(ok=>ok||(this.h3Failed=true,this.loadMech(bank,index)))
      .finally(()=>{if(this.pending===pending)this.pending=null;});
    const pending=this.pending;
    return pending;
  }
  loadMech(bank=bankUrl,index=indexUrl){
    if(this.buffer||this.mechPending||Date.now()<this.retryAt)return this.mechPending??null;
    const get=async url=>{const r=await fetch(url);if(!r.ok)throw Error('Audio asset '+r.status);return r;};
    this.mechPending=Promise.all([get(index).then(r=>r.json()),get(bank).then(r=>r.arrayBuffer())])
      .then(async([index,bytes])=>{
        const decoded=await this.ctx.decodeAudioData(bytes);
        const required=['turbine'];
        // SFX-H3-2: the lock cues reuse original clips (aliases); before, their own names were required and no original
        // atlas ever passed this check.
        for(const [key,p] of Object.entries(cues))for(let i=0;i<p.takes;i++)required.push(aliases[key]??(p.takes===1?key:key+i));
        if(index.version!==2||required.some(key=>{const cut=index.clips[key];return !cut||!(cut.duration>0&&cut.start>=0&&cut.start+cut.duration<=decoded.duration+.025);}))
          throw Error('Incomplete sound bank');
        this.clips=index.clips;this.buffer=decoded;return true;
      }).catch(()=>{this.retryAt=Date.now()+12000;return false;}).finally(()=>{this.mechPending=null;});
    return this.mechPending;
  }
  // Decoded beside the original atlas, at the same moment and just as asynchronously.
  loadH3(bank=h3BankUrl,index=h3IndexUrl){
    if(this.classic)return Promise.resolve(false);
    if(this.h3)return Promise.resolve(true);
    if(this.h3Pending)return this.h3Pending;
    const get=async url=>{const r=await fetch(url);if(!r.ok)throw Error('Audio asset '+r.status);return r;};
    this.h3Pending=Promise.all([get(index).then(r=>r.json()),get(bank).then(r=>r.arrayBuffer())])
      .then(async([index,bytes])=>{
        const decoded=await this.ctx.decodeAudioData(bytes);
        const cutsOk=Object.values(index.clips??{}).every(cut=>cut.duration>0&&cut.start>=0&&cut.start+cut.duration<=decoded.duration+.025);
        if(index.version!==2||!cutsOk||h3Required.some(name=>!index.clips[name]))throw Error('Invalid H3 sound bank');
        this.h3={clips:index.clips,buffer:decoded};return true;
      }).catch(()=>false).finally(()=>{this.h3Pending=null;});
    return this.h3Pending;
  }
  listener(run,matrix){
    if(!run)return;
    this.run=run;
    const a=run.actor,p=this.pose;
    this.xr=!!matrix;
    if(matrix?.length===16){
      p.x=matrix[12];p.y=matrix[13];p.z=matrix[14];p.rx=matrix[0];p.ry=matrix[1];p.rz=matrix[2];
      p.ux=matrix[4];p.uy=matrix[5];p.uz=matrix[6];p.fx=-matrix[8];p.fy=-matrix[9];p.fz=-matrix[10];
    }else{
      const yaw=run.view?.yaw??a.yaw??0,pitch=run.view?.pitch??0,s=Math.sin(yaw),c=Math.cos(yaw),sp=Math.sin(pitch),cp=Math.cos(pitch);
      Object.assign(p,{x:a.x,y:a.y+(a.center??2.5),z:a.z,rx:c,ry:0,rz:s,ux:-s*sp,uy:cp,uz:c*sp,fx:s*cp,fy:sp,fz:-c*cp});
    }
    const t=this.ctx.currentTime;if(t<this.tick)return;this.tick=t+.075;
    for(const v of this.voices){
      if(!v.point||v.ending)continue;
      if(v.carrier&&!run.projectiles?.includes(v.carrier)){fadeOut(v,t,.045);continue;}
      this.aim(v,t,false);
    }
  }
  aim(v,now,initial){
    const at=acousticPosition(v.point,this.pose,v.range);
    const pan=v.pan;
    if(pan?.positionX){
      if(initial){pan.positionX.value=at.right;pan.positionY.value=at.up;pan.positionZ.value=-at.front||-.001;}
      else{setAt(pan.positionX,at.right,now);setAt(pan.positionY,at.up,now);setAt(pan.positionZ,-at.front||-.001,now);}
    }else if(pan?.setPosition)pan.setPosition(at.right,at.up,-at.front||-.001);
    if(initial){v.spatial.gain.value=at.level;v.filter.frequency.value=at.hz;}
    else{setAt(v.spatial.gain,at.level,now);setAt(v.filter.frequency,at.hz,now);}
    v.audibility=at.level;
  }
  cancel(slot){
    const prep=this.preparing.get(slot);if(!prep)return;
    this.preparing.delete(slot);fadeOut(prep,this.ctx.currentTime,.026);
  }
  play(key,event={},local=true){
    const h3Only=!cues[key]&&Object.hasOwn(h3Cues,key),profile=cues[key]??(h3Only?h3Cues[key]:null);
    const h3=this.classic?null:this.h3;
    if(!profile||!(h3Only?h3:h3||this.buffer))return;
    const now=this.ctx.currentTime,remote=local?null:event.pos,range=profile.range;
    const relative=remote?acousticPosition(remote,this.pose,range):null;
    if(relative&&relative.level<.048)return;
    // Repeated enemy projectiles are keyed per emitter. Nearby and distant sources
    // do not suppress one another or use up the player's trigger cadence.
    const roomBreak=key.endsWith('Break'),owner=local?'local/'+(event.slot??'drive'):(event.id??event.ownerId??'ground');
    const bucket=key+'/'+owner,prior=this.previous.get(bucket);
    const salvo=event.type==='fire'&&event.salvoCount>1&&event.salvoIndex!=null;
    // The first lock of a charge always ticks; later locks keep the cue gap (.45 s: every other lock at .25 s a lock).
    const firstLock=event.type==='salvoLock'&&event.count===1;
    if(prior!==undefined&&!firstLock&&now-prior<(salvo?Math.min(profile.gap,salvoVoice.gap):profile.gap))return;
    if(salvo){
      const ringing=[...this.voices].filter(v=>v.salvoSlot===event.slot&&!v.ending).sort((l,r)=>l.at-r.at);
      for(const old of ringing.slice(0,Math.max(0,ringing.length-salvoVoice.overlap+1)))fadeOut(old,now,.03);
    }
    if(this.voices.size>=this.limit){
      let weakest=null,score=Infinity;
      for(const v of this.voices){const rank=v.priority+v.audibility*2-.22*(now-v.at);if(rank<score){score=rank;weakest=v;}}
      if(!weakest||profile.priority+(relative?.level??1)*2<score+.12)return;
      // There are at most two 14-ms voice-stealing crossfades, even if several
      // high-priority arrivals share a simulation tick.
      if(this.releasing.size>=2){const oldest=this.releasing.values().next().value;oldest.gain.disconnect();this.releasing.delete(oldest);}
      fadeOut(weakest,now,.014);this.releasing.add(weakest);this.voices.delete(weakest);
    }
    const take=this.takes.get(key)??0;
    this.takes.set(key,take+1);
    const base=aliases[key]??(profile.takes===1?key:key+(take%profile.takes));
    const swap=!h3?null:h3Only?profile.clip+(take%h3Families[profile.clip]):h3Swap(key,event,take),alt=swap?h3.clips[swap]:null;
    const clip=alt??(h3Only||!this.buffer?null:this.clips[base]),buffer=alt?h3.buffer:this.buffer;
    if(!clip)return;
    this.previous.set(bucket,now);
    if(this.previous.size>160)for(const [id,t] of this.previous)if(now-t>2)this.previous.delete(id);
    const c=this.ctx,source=c.createBufferSource(),gain=c.createGain();
    source.buffer=buffer;
    let rate=(roomBreak||profile.takes===1)?1:[1,.991,1.012,1.005,.988][take%5];
    const preparing=event.type==='weaponBrace'||event.type==='meleeStart';
    if(preparing&&event.windup>0)rate=clamp(clip.duration/event.windup,.53,1.75);
    if(event.quickCharge)rate=clamp(clip.duration/event.windup,.75,2.6);
    rate*=event.feedback?.pitch??1;
    const tone=salvo?salvoTone(event.salvoIndex):null;
    if(tone)rate*=tone.pitch;
    source.playbackRate.value=rate;source.connect(gain);
    const rocketWash=event.type==='rocketWash';
    const localScale=rocketWash?.76:event.type==='enemyFire'?.81:event.type==='enemyBoost'?.52:event.type==='propHit'?.56:event.type==='projectileImpact'?.39:event.type==='bossMissile'?.75:1;
    gain.gain.value=profile.level*localScale*(event.sfxGain??1)*(tone?.level??1);
    const v={source,gain,key,clip:alt?swap:base,bank:alt?'h3':'mech',priority:profile.priority,point:remote&&{...remote},range,at:now,audibility:1};
    if(remote){
      v.filter=c.createBiquadFilter();v.filter.type='lowpass';v.filter.Q.value=.67;
      v.spatial=c.createGain();v.pan=c.createPanner();
      const binaural=this.xr&&profile.priority>=7&&[...this.voices].filter(o=>o.pan?.panningModel==='HRTF').length<4;
      v.pan.panningModel=binaural?'HRTF':'equalpower';v.pan.rolloffFactor=0;v.pan.refDistance=1;v.pan.maxDistance=500;
      gain.connect(v.filter);v.filter.connect(v.spatial);v.spatial.connect(v.pan);v.pan.connect(this.bus);this.aim(v,now,true);
    }else if(c.createStereoPanner&&event.slot!=null){
      v.pan=c.createStereoPanner();v.pan.pan.value=(event.slot%2?-1:1)*(event.slot<2?.16:.23);
      gain.connect(v.pan);v.pan.connect(this.bus);
    }else gain.connect(this.bus);
    if(salvo)v.salvoSlot=event.slot;
    this.voices.add(v);
    if(preparing)this.preparing.set(event.slot,v);
    source.onended=()=>{
      this.voices.delete(v);this.releasing.delete(v);if(this.preparing.get(event.slot)===v)this.preparing.delete(event.slot);
      for(const n of [source,gain,v.pan,v.spatial,v.filter])n?.disconnect();
    };
    const trim=key==='intake'?clip.duration*clamp(event.progress||0,0,.96):0;
    source.start(now+(rocketWash?(event.delay??.034):key==='recoil'?.030:0),clip.start+trim,clip.duration-trim);
    return v;
  }
  motor(event){
    const hostile=event.type==='bossMissile';
    const action=hostile?event.style:event.action;
    const pod=action==='seeker',bit=action==='funnel'||action==='barrage';
    if(!event.pos||!(pod||bit||action==='missile'||event.propulsion==='rocket'))return;
    // A volley gets one engine bed. Follow the center missile that still
    // exists in the simulation, including its real turns and early impact.
    let carrier=null;
    const projectiles=this.run?.projectiles;
    if(projectiles){
      const candidates=projectiles.filter(p=>p.style===action&&p.age<.23&&
        (hostile?p.ownerId===event.id:p.owner==='player'&&p.slot===event.slot));
      if(!candidates.length)return;
      const newest=candidates.at(-1).id;
      const group=candidates.filter(p=>newest-p.id<(hostile?1:Math.max(1,event.count||1)));
      carrier=group[Math.floor((group.length-1)/2)];
    }
    const delay=carrier?Math.max(0,(carrier.weapon?.ignition??.034)-carrier.age):pod?.17:bit?.085:.034;
    const voice=this.play(bit?'bitMotor':'rocketMotor',{...event,type:'rocketWash',pos:carrier??event.pos,
      id:(hostile?event.id:'tube/'+event.slot),delay},false);
    if(voice&&carrier){voice.carrier=carrier;voice.point=carrier;}
  }

  event(event){
    if(event.type==='boostCharge'){
      if(!this.ready)return false;
      this.spool=this.play('intake',event);this.spooled=true;return true;
    }
    if(event.type==='boostEnd'||(event.type==='boost'&&event.kind==='ab')){
      if(this.spool)fadeOut(this.spool,this.ctx.currentTime,.023);this.spool=null;this.spooled=false;
      if(event.type==='boostEnd'){
        if(event.was==='charge'&&event.reason!=='missionEnd')this.play('bypass');
        return true;
      }
    }
    if(event.type==='weaponCancel'){this.cancel(event.slot);return true;}
    if(!this.ready&&!this.pending)this.load();
    // Ground-coupled bass reaches the pilot even when the airborne sound
    // is far away. Keep the transient spatial and the tail on the hull bus.
    if(this.ready&&event.type==='enemyBoost'&&event.approach){
      const brake=event.approach==='brake';
      const pass={...event,type:'flyby',sfxGain:event.heavy?.97:.58,feedback:{pitch:(event.heavy?.72:1.03)*(brake?.83:1.16)}};
      this.play(brake?'bypass':'ignite',pass,true);
      if(brake&&event.heavy)this.play('glideStop',{...pass,sfxGain:.46},false);
      return true;
    }
    if(this.ready&&event.type==='enemyBoost'&&event.id==='cast-lift'){
      this.play('ignite',{...event,type:'lift',sfxGain:.72,feedback:{pitch:.43}},true);
      this.play('heavyBreak',{...event,type:'lift',sfxGain:.79,feedback:{pitch:.64}},false);
      return true;
    }
    if(this.ready&&event.type==='borderLanding'&&event.feedback?.power!=null){
      const power=event.feedback.power,quake=event.id==='titan';
      const coupling=quake?.95:event.id==='wash'?.43:event.id==='stride'?.54:.21;
      this.play('blast',{...event,sfxGain:coupling*power,feedback:{pitch:quake?.46:.61}},true);
      if(quake)this.play('heavyBreak',{...event,sfxGain:.88,feedback:{pitch:.81}},false);
      if(!this.h3||this.classic){
        this.play('plate',event,false);
        return true;
      }
    }
    const key=mechCue(event)??(this.classic?undefined:h3EventCue(event));if(!key)return false;
    if(['weaponBrace','meleeStart','fire','slash'].includes(event.type))this.cancel(event.slot);
    if(!this.ready)return false;
    const incoming=event.type==='hurt'&&event.feedback&&event.source;
    const voice=this.play(key,incoming?{...event,pos:event.source}:event,!incoming&&
      (localInput.has(event.type)||event.type==='hurt'||event.id==='player'));
    // One engine bed per volley: a sequential salvo starts it with its first round only.
    if(voice&&(event.type==='fire'&&!(event.salvoIndex>0)||event.type==='bossMissile'))this.motor(event);
    return true;
  }
  // Air-to-ground transition of the player's frame: one H3 landing at 6 m/s or more,
  // -6 dB at 6 m/s rising to 0 dB at 20 m/s. The cue gap (.5 s) is the cooldown.
  touchdown(actor,silent=false){
    if(!actor){this.airborne=null;return;}
    const air=!actor.grounded;
    if(this.airborne&&!air&&this.fall>=6&&!silent){
      const db=-6+6*clamp((this.fall-6)/14,0,1);
      this.play('land',{type:'touchdown',sfxGain:10**(db/20)},true);
    }
    this.airborne=air;this.fall=air?Math.max(0,-(actor.vy??0)):0;
  }
  mobility(actor,glideSpeed,silent=false){
    const c=this.ctx,t=c.currentTime;
    const abActive=Boolean(actor?.ab||actor?.abPhase==='charge');
    const horiz=actor?Math.hypot(actor.vx??0,actor.vz??0):0;
    const glidingNow=Boolean(actor&&!silent&&this.ready&&(actor.hp??1)>0&&!actor.enDepleted&&!abActive&&(
      actor.poweredClimb||actor.hovering||(actor.glide&&horiz>(actor.grounded?2.2:1.2))
    ));
    if(glidingNow&&!this.gliding){
      this.gliding=true;
      this.glideStartedAt=t;
      if(!this.wasAb&&(t-(this.lastGlideStart??-9))>.32){
        this.lastGlideStart=t;
        this.play('glideStart',{type:'glideStart',sfxGain:actor.poweredClimb?.95:.86},true);
      }
    }else if(!glidingNow&&this.gliding){
      const held=t-(this.glideStartedAt??t);
      this.gliding=false;
      if(!silent&&!abActive&&held>=.24&&(t-(this.lastGlideStop??-9))>.38){
        this.lastGlideStop=t;
        this.play('glideStop',{type:'glideStop',sfxGain:.74},true);
      }
    }
    this.wasAb=abActive;
    if(!glidingNow){
      if(this.glideBed){fadeOut(this.glideBed,t,abActive?.06:.13);this.glideBed=null;}
      return;
    }
    if(!this.glideBed){
      const h3=this.classic?null:this.h3?.clips.h3GlideLoop0?this.h3:null;
      const clip=h3?h3.clips.h3GlideLoop0:this.clips?.turbine;
      if(!clip)return;
      const source=c.createBufferSource(),gain=c.createGain(),filter=c.createBiquadFilter();
      source.buffer=h3?h3.buffer:this.buffer;source.loop=true;
      source.loopStart=clip.start;source.loopEnd=clip.start+clip.duration;
      filter.type='lowpass';filter.Q.value=.55;gain.gain.value=.001;
      source.connect(filter);filter.connect(gain);gain.connect(this.bus);source.start(t,clip.start);
      source.onended=()=>{source.disconnect();filter.disconnect();gain.disconnect();};
      this.glideBed={source,gain,filter,next:0,classic:!h3};
    }
    if(t<this.glideBed.next)return;
    const bed=this.glideBed;bed.next=t+.065;
    const ref=Math.max(10,glideSpeed||20);
    const speedFrac=clamp(horiz/ref,0,1.35);
    const climbAdd=actor.poweredClimb?.36:actor.hovering?.22:0;
    const load=clamp(speedFrac*.72+climbAdd,.15,1.15);
    const gainScale=bed.classic?.65:1;
    setAt(bed.source.playbackRate,.84+.28*load,t);
    setAt(bed.gain.gain,(.14+.17*load)*gainScale,t);
    setAt(bed.filter.frequency,1150+3600*load,t);
  }
  assault(actor,speed,silent=false,glideSpeed=speed*.48){
    const c=this.ctx,t=c.currentTime;
    this.touchdown(actor,silent);
    this.mobility(actor,glideSpeed,silent);
    if(!silent&&this.ready&&actor?.abPhase==='charge'&&!this.spooled){
      this.spool=this.play('intake',{progress:actor.abCharge});this.spooled=true;
    }
    if(!actor?.ab||silent||!this.ready){
      if(this.jet){fadeOut(this.jet,t,.11);this.jet=null;if(!silent)this.play('shutdown');}
      return;
    }
    if(!this.jet){
      // SFX-H3-2: the H3 turbine bed is a seamless 3.32 s loop (same length as the original).
      const h3=this.classic?null:this.h3?.clips.h3Turbine0?this.h3:null;
      const clip=h3?h3.clips.h3Turbine0:this.clips.turbine,source=c.createBufferSource(),gain=c.createGain(),filter=c.createBiquadFilter();
      source.buffer=h3?h3.buffer:this.buffer;source.loop=true;source.loopStart=clip.start;source.loopEnd=clip.start+clip.duration;
      filter.type='lowpass';filter.Q.value=.61;gain.gain.value=.001;
      source.connect(filter);filter.connect(gain);gain.connect(this.bus);source.start(t,clip.start);
      source.onended=()=>{source.disconnect();filter.disconnect();gain.disconnect();};
      this.jet={source,gain,filter,next:0};
    }
    if(t<this.jet.next)return;
    const load=actor.abOutput??clamp(Math.hypot(actor.vx,actor.vy,actor.vz)/Math.max(1,speed),0,1),jet=this.jet;jet.next=t+.075;
    setAt(jet.source.playbackRate,.77+.32*load,t);setAt(jet.gain.gain,.25+.25*load,t);setAt(jet.filter.frequency,1150+5350*load,t);
  }
  silence(keepDestruction=false){
    const now=this.ctx.currentTime;
    for(const v of this.voices)if(!(keepDestruction&&v.key.endsWith('Break')))fadeOut(v,now,.038);
    this.preparing.clear();this.previous.clear();this.spool=null;this.spooled=false;this.assault(null,1,true);
  }
}
