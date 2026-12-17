// Diegetic port & machinery sounds. Uses MiniMax H3 clips (assets/audio/h3-machinery.mp3)
// with 3D spatial panning so zero synthetic oscillators play by default (?sfx=classic keeps legacy synth).
import {acousticPosition,classicSfx} from './mech-audio.mjs';

const actionClipMap={
  vessel:['mPortHorn',.92,.88],
  pier:['mPortBell',.94,.76],
  man:['mPortBell',1.0,.76],
  chime:['mPortBell',1.06,.72],
  points:['mPoints',1.0,.86],
  whistle:['mWhistle',1.0,.88],
  join:['mJoin',1.0,.86],
  key:['mKey',1.0,.82],
  ticket:['mTicket',1.0,.80],
  reel:['mReel',1.0,.82],
  shutter:['mShutter',1.0,.84],
  frame:['mFrame',1.0,.78],
  seat:['mSeat',1.0,.82],
  mooring:['mMooring',1.0,.88],
  approach:['mApproach',1.0,.90],
  depart:['mDepart',1.0,.90],
  clamp:['mClamp',1.0,.84],
  release:['mRelease',1.0,.82],
  flood:['mFlood',1.0,.92],
  knock:['mPortKnock',1.0,.88],
  valve:['mValve',1.0,.82],
  hoist:['mValve',.92,.86],
};

export function machineryClipFor(action){
  return actionClipMap[action]??['mDoorLatch',1.0,.78];
}

export function machinery(sound,e,run){
  const c=sound.ctx;
  if(!c||c.state!=='running'||sound.muted)return;
  const time=c.currentTime+.014,pose=sound.mech?.pose,source=e.pos??run?.route?.plan.sites.find(o=>o.id===e.id);
  const gain=c.createGain();gain.gain.value=.84;
  let out=gain;
  if(source&&pose){
    const p=acousticPosition(source,pose,100);
    const pan=c.createPanner();pan.panningModel='equalpower';pan.rolloffFactor=0;
    pan.positionX.value=p.right;pan.positionY.value=p.up;pan.positionZ.value=-p.front;
    gain.gain.value*=Math.min(1.15,24/Math.max(1,Math.hypot(source.x-run.actor.x,source.z-run.actor.z)));
    gain.connect(pan);out=pan;
  }
  out.connect(sound.combat);
  const action=e.type==='station'?e.id:e.action;
  if(!classicSfx()){
    const [family,rate,level]=machineryClipFor(action);
    const handle=sound.playMachinery?.(family,gain,time,{rate,gain:level,onEnd:()=>{gain.disconnect();out.disconnect();}});
    if(!handle){gain.disconnect();out.disconnect();sound.loadMachinery?.();}
    return;
  }
  // Legacy synthetic fallback (?sfx=classic only)
  let nodes=0;
  function strike(at,hz,end,len,level,type='sine',attack=.005){
    const t=time+at,noise=type==='air',o=noise?c.createBufferSource():c.createOscillator();
    const v=c.createGain();let pitch;
    if(noise){
      o.buffer=sound.noise;o.loop=true;
      const band=c.createBiquadFilter();band.type='bandpass';band.Q.value=1.17;
      pitch=band.frequency;o.connect(band);band.connect(v);
    }else{
      o.type=type;pitch=o.frequency;o.connect(v);
    }
    pitch.setValueAtTime(hz,t);pitch.exponentialRampToValueAtTime(end,t+len);
    v.gain.setValueAtTime(.0001,t);v.gain.exponentialRampToValueAtTime(level,t+attack);
    v.gain.exponentialRampToValueAtTime(.00007,t+len+.03);v.connect(gain);
    nodes++;
    o.onended=()=>{o.disconnect();v.disconnect();if(--nodes===0){gain.disconnect();out.disconnect();}};
    o.start(t);o.stop(t+len+.045);
  }
  function pin(t,v){
    strike(t,166,49,.416,.34*v,'triangle');
    strike(t,1506,220,.199,.53*v,'air');
    strike(t+.05,521,281,.277,.058*v);
    strike(t+.049,802,87,.11,.26*v,'air');
  }
  function toll(t,p,v){
    strike(t,4300,440,.193,.35*v,'air');
    for(const [f,l,d] of [[1,.23,1.61],[2.614,.073,1.1],[4.87,.052,.824],[6.79,.025,.622]]){
      strike(t,p*f*1.046,p*f,d,l*v);
      strike(t+.163,p*f*1.02,p*f,d*.81,l*v*.211);
    }
  }
  if(['vessel','pier','man','chime'].includes(action)){
    const pitch={vessel:246.942,pier:369.994,man:293.665,chime:440}[action];
    pin(.012,.28);toll(.143,pitch,.86);
    strike(.165,pitch*.5,pitch*.497,2.042,.049);
    strike(.391,pitch*1.011,pitch*.998,1.691,.036);
  }else if(action==='points'){
    pin(.01,.87);
    strike(.022,272,53,.389,.18,'triangle');
    strike(.13,990,242,.463,.138,'air');
    pin(.49,.87);pin(.57,.52);
  }else if(action==='whistle'){
    for(const f of [196,233.082,293.665]){
      strike(.429,f*.97,f,1.496,.081,'triangle',.168);
      strike(.487,f*2.008,f*1.993,1.296,.039,'sine',.089);
    }
    for(let k=0;k<4;k++){
      const t=1.044+k*.517;
      pin(t,.45);pin(t+.163,.28);strike(t,103,38,.244,.137,'triangle');
    }
  }else if(action==='join'){
    strike(0,87,28,.52,.23,'triangle');
    pin(.012,1);pin(.21,.84);pin(.391,.449);
    strike(.326,1743,241,1.427,.143,'air');
  }else if(action==='key'){
    pin(0,.24);pin(.22,.56);strike(.334,62,158,1.746,.143,'triangle');
    strike(.504,1210,439,.935,.077,'air');
  }else if(action==='ticket'){
    pin(.01,.43);strike(.09,236,486,.724,.066,'triangle');
    for(let i=0;i<7;i++)strike(.127+i*.049,3510,1295,.071,.122,'air');
    toll(.48,584,.31);
  }else if(action==='reel'){
    pin(.01,.43);
    strike(.09,55,168,2.47,.071,'triangle');
    for(let i=0;i<17;i++)strike(.19+.084*i+Math.log(1+i)*.184,1960,657,.061,.113,'air');
  }else if(action==='shutter'||action==='frame'){
    const light=action==='frame';
    pin(.021,light?.57:.93);pin(.136,.475);
    strike(.048,light?61:141,light?183:54,.874,.17,'triangle');
    strike(.38,1250,310,.783,.21,'air');
  }else if(action==='seat'){
    strike(.315,231,572,.658,.095,'triangle');
    pin(1.19,.77);toll(1.25,418,.138);
  }else if(action==='mooring'){
    pin(0,1);pin(.48,.77);strike(.481,290,1310,1.16,.28,'air');
    for(const hz of [74,110.6,148.2])strike(1.11,hz*.93,hz,3.43,.104,'triangle',.22);
  }else if(action==='approach'||action==='depart'){
    const land=action==='approach';
    const lo=land?128:64,hi=land?55:153;
    strike(0,land?423:130,land?163:660,3.34,.51,'air',.746);
    strike(0,lo,hi,3.51,.212,'triangle',.759);
    strike(.077,lo*2.1,hi*2.14,3.56,.071,'triangle',.853);
    if(land){strike(1.29,621,120,1.82,.07,'triangle');pin(2.62,.83);}
  }else if(action==='clamp'){
    strike(0,180,1028,1.54,.097,'triangle',.371);
    strike(.081,820,2443,1.95,.21,'air',.383);
    pin(.873,.95);pin(1.04,.74);
  }else if(action==='release')strike(0,913,314,.76,.355,'air');
  else if(action==='flood'){
    pin(0,1);pin(.23,.59);
    strike(.042,54,35,4.68,.279,'triangle',.736);
    strike(.28,255,929,3.98,.348,'air',1.677);
    for(let i=0;i<11;i++)strike(.42+i*.232,227,54,.21,.088,'triangle');
    pin(3.21,.94);
  }else if(action==='knock'){
    toll(0,146.8,1);toll(.49,146.8,.81);
    toll(1.64,103.81,.84);toll(2.32,103.81,.78);toll(3.56,98,.71);
  }else if(action==='valve')pin(.03,.55);
  else pin(0,.73);
}
