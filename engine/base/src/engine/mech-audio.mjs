// A single local atlas keeps the audio unlock path and the number of decoded buffers small.
// Offsets are seconds in the original PCM timeline, so they survive device-rate decoding.
const bankUrl=new URL('../../assets/audio/mech-bank.mp3',import.meta.url);
const indexUrl=new URL('../../assets/audio/mech-bank.json',import.meta.url);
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
};
const guns={rapid:'rotary',burst:'rifle',dart:'dart',pulse:'pulse',laser:'laser',seeker:'ventMissile',funnel:'bitMissile',nova:'heavyGun',rail:'rail',beam:'beam',wave:'wave'};
const energyMarks=new Set(['pulse','laser','beam','rail','wave']);
const cuts={blade:'blade',lash:'lash',smash:'fist'};
const localInput=new Set(['weaponBrace','meleeStart','fire','slash','weaponRecoil','boost','sightConfirm']);

export function mechCue(event){
  switch(event.type){
    case 'sightConfirm':return 'acquire';
    case 'weaponBrace':return event.action==='nova'?'brace':'coilBrace';
    case 'weaponRecoil':return 'recoil';
    case 'meleeStart':return 'servo';
    case 'fire':return event.winding?'servo':event.propulsion==='rocket'?'bazooka':guns[event.action];
    case 'slash':return event.timed?cuts[event.action]:undefined;
    case 'boost':return event.kind==='ab'?'ignite':'qb';
    case 'enemyBoost':return 'qb';
    case 'enemyFire':return guns[event.action];
    case 'bossMissile':return event.style==='barrage'?'bitMissile':'ventMissile';
    case 'bossBeam':return 'beam';
    case 'bossDash':return 'ignite';
    case 'bossFire':return ({sweep:'beam',ring:'wave',heal:'coilBrace',mortar:'heavyGun',rain:'ventMissile'})[event.kind];
    case 'blast':return 'blast';
    case 'hurt':return event.action==='charge'?'fistHit':'hull';
    case 'hit':
      if(event.guarded)return event.melee?'shield':'ping';
      if(event.direct&&event.impactClass==='warden')return 'expose';
      if(event.melee||cuts[event.action])return event.action==='smash'?'fistHit':'plate';
      if(energyMarks.has(event.action))return 'arcHit';
      return event.breaker||event.direct?'plate':'ping';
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
  constructor(ctx,bus,coarse=false){
    this.ctx=ctx;this.bus=bus;this.coarse=coarse;this.limit=coarse?12:21;this.voices=new Set();
    this.previous=new Map();this.takes=new Map();this.preparing=new Map();this.releasing=new Set();this.retryAt=0;this.tick=0;
    this.pose={x:0,y:3,z:0,rx:1,ry:0,rz:0,ux:0,uy:1,uz:0,fx:0,fy:0,fz:-1};
  }
  load(){
    if(this.buffer||this.pending||Date.now()<this.retryAt)return this.pending;
    const get=async url=>{const r=await fetch(url);if(!r.ok)throw Error('Audio asset '+r.status);return r;};
    this.pending=Promise.all([get(indexUrl).then(r=>r.json()),get(bankUrl).then(r=>r.arrayBuffer())])
      .then(async([index,bytes])=>{
        const decoded=await this.ctx.decodeAudioData(bytes);
        const required=['turbine'];
        for(const [key,p] of Object.entries(cues))for(let i=0;i<p.takes;i++)required.push(p.takes===1?key:key+i);
        if(index.version!==2||required.some(key=>{const cut=index.clips[key];return !cut||!(cut.duration>0&&cut.start>=0&&cut.start+cut.duration<=decoded.duration+.025);}))
          throw Error('Incomplete sound bank');
        this.clips=index.clips;this.buffer=decoded;return true;
      }).catch(()=>{this.retryAt=Date.now()+12000;return false;}).finally(()=>{this.pending=null;});
    return this.pending;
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
    const profile=cues[key];if(!profile||!this.buffer)return;
    const now=this.ctx.currentTime,remote=local?null:event.pos,range=profile.range;
    const relative=remote?acousticPosition(remote,this.pose,range):null;
    if(relative&&relative.level<.048)return;
    // Repeated enemy projectiles are keyed per emitter. Nearby and distant sources
    // do not suppress one another or use up the player's trigger cadence.
    const roomBreak=key.endsWith('Break'),owner=local?'local/'+(event.slot??'drive'):(event.id??event.ownerId??'ground');
    const bucket=key+'/'+owner,prior=this.previous.get(bucket);
    if(prior!==undefined&&now-prior<profile.gap)return;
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
    const clip=this.clips[profile.takes===1?key:key+(take%profile.takes)];
    if(!clip)return;
    this.previous.set(bucket,now);
    if(this.previous.size>160)for(const [id,t] of this.previous)if(now-t>2)this.previous.delete(id);
    const c=this.ctx,source=c.createBufferSource(),gain=c.createGain();
    source.buffer=this.buffer;
    let rate=(roomBreak||profile.takes===1)?1:[1,.991,1.012,1.005,.988][take%5];
    const preparing=event.type==='weaponBrace'||event.type==='meleeStart';
    if(preparing&&event.windup>0)rate=clamp(clip.duration/event.windup,.53,1.75);
    source.playbackRate.value=rate;source.connect(gain);
    const rocketWash=event.type==='rocketWash';
    const localScale=rocketWash?.76:event.type==='enemyFire'?.81:event.type==='enemyBoost'?.52:event.type==='propHit'?.56:event.type==='projectileImpact'?.39:event.type==='bossMissile'?.75:1;
    gain.gain.value=profile.level*localScale;
    const v={source,gain,key,priority:profile.priority,point:remote&&{...remote},range,at:now,audibility:1};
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
      if(!this.buffer)return false;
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
    const key=mechCue(event);if(!key)return false;
    if(['weaponBrace','meleeStart','fire','slash'].includes(event.type))this.cancel(event.slot);
    if(!this.buffer)return false;
    const voice=this.play(key,event,localInput.has(event.type)||event.type==='hurt'||event.id==='player');
    if(voice&&(event.type==='fire'||event.type==='bossMissile'))this.motor(event);
    return true;
  }
  assault(actor,speed,silent=false){
    const c=this.ctx,t=c.currentTime;
    if(!silent&&this.buffer&&actor?.abPhase==='charge'&&!this.spooled){
      this.spool=this.play('intake',{progress:actor.abCharge});this.spooled=true;
    }
    if(!actor?.ab||silent||!this.buffer){
      if(this.jet){fadeOut(this.jet,t,.11);this.jet=null;if(!silent)this.play('shutdown');}
      return;
    }
    if(!this.jet){
      const clip=this.clips.turbine,source=c.createBufferSource(),gain=c.createGain(),filter=c.createBiquadFilter();
      source.buffer=this.buffer;source.loop=true;source.loopStart=clip.start;source.loopEnd=clip.start+clip.duration;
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
