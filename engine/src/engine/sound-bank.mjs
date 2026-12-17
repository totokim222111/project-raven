// Relative time, waveform, opening/closing frequency, decay and level.
const tone = (wave, from, to, length, level, at=0) => ({wave,from,to,length,level,at});
const relay = (at=0, level=.12) => tone('noise',2100,1050,.025,level,at);
const chime = (frequency, at, length=.12, level=.23) => tone('sine',frequency,frequency*.995,length,level,at);

export const interfaceSounds = {
  move:    [relay(0,.085), tone('triangle',680,565,.048,.14)],
  step:    [relay(), chime(466,0,.075,.21), chime(623,.036,.075,.15)],
  select:  [relay(0,.19), tone('triangle',164,83,.13,.29), chime(622,.024), chime(932,.092,.19,.19)],
  open:    [tone('noise',650,1740,.085,.09), chime(392,0,.087), chime(587,.048,.15)],
  hangarBack: [tone('sine',485,283,.108,.24)],
  tabSwitch: [relay(0,.13),tone('triangle',223,117,.12,.23)],
  shopBuy: [relay(0,.18),relay(.039,.12),chime(440,.055),chime(660,.109),chime(880,.168,.18),tone('noise',3100,1620,.064,.12,.17)],
  equip: [tone('triangle',87,222,.19,.14),tone('noise',370,1320,.15,.10),tone('noise',2100,510,.06,.22,.13)],
  unequip: [tone('triangle',222,87,.19,.16),tone('noise',1320,370,.15,.13),relay(.015,.15)],
  overload: [tone('square',83,65,.115,.13),tone('square',78,60,.14,.14,.16)],
  hangarDenied: [tone('triangle',116,83,.112,.26),tone('noise',460,210,.078,.08)],
  hangarLaunch: [tone('sine',75,48,.22,.34),relay(.013,.14),chime(392,.035,.14,.21)],
  launchAlarm: [chime(611,0,.16,.21),chime(457,.22,.21,.18)],
  launchDoor: [tone('triangle',68,54,.58,.24),tone('noise',370,525,.58,.21),relay(.03,.09)],
  launchHydraulic: [tone('noise',1220,390,.55,.25),tone('sine',93,58,.46,.20)],
  launchLatch: [relay(0,.24),relay(.09,.18),tone('triangle',156,64,.38,.27),tone('noise',1580,340,.25,.21)],
  launchIgnition: [tone('triangle',52,151,.59,.34),tone('noise',290,1520,.58,.32)],
  launchRail: [tone('triangle',148,186,.59,.27),tone('noise',860,1520,.59,.30),tone('sine',69,97,.53,.32)],
  hangarChime: [chime(523,0,.15,.16),chime(698,.12,.22,.12)],
  hangarTool: [tone('noise',3100,1100,.13,.08),chime(1280,.027,.07,.045),relay(.18,.06)],
  back:    [relay(0,.11), chime(554,0,.085,.18), chime(370,.049,.12,.18)],
  confirm: [relay(0,.15), chime(659,.01,.105), chime(830,.058,.15,.18)],
  upgrade: [tone('noise',1380,420,.18,.22), tone('triangle',108,62,.17,.28), chime(466,.09), chime(698,.15), chime(932,.23,.25)],
  pause:   [tone('noise',1050,380,.07,.13), chime(392,0,.10,.21), chime(294,.055,.13,.16)],
  resume:  [chime(294,0,.075,.17),chime(440,.045,.105,.22)],
  launch:  [tone('noise',270,2500,.41,.26), tone('sine',53,113,.42,.43), relay(.11,.21), chime(466,.21,.12), chime(698,.31,.24,.26)],
  dock:    [tone('noise',940,280,.16,.16), tone('triangle',126,63,.22,.32), chime(466,.09,.14,.21), chime(311,.19,.22,.16)],
  won:     [tone('triangle',130,98,.30,.23),chime(392,0,.22),chime(494,.105,.24),chime(587,.22,.24),chime(784,.35,.48)],
  lost:    [tone('noise',890,240,.28,.16),chime(349,0,.22),chime(294,.17,.25),chime(196,.35,.44)],
  intercept:[relay(0,.15),chime(1038,.009,.073,.34),chime(736,.113,.081,.39),tone('triangle',369,364,.049,.13,.119)],
  radio:   [relay(0,.12),chime(1264,.007,.059,.34),chime(1687,.100,.073,.36),chime(843,.107,.048,.10)],
};
const battleSounds = {
  actuator:[tone('triangle',87,222,.19,.14),tone('noise',370,1320,.15,.10),tone('sine',173,285,.14,.086,.025)],
  shot:[tone('noise',3100,550,.059,.37),tone('triangle',157,49,.092,.39)],
  dart:[tone('triangle',443,95,.092,.33),tone('noise',2180,610,.064,.23)],
  launchers:[tone('noise',820,3250,.22,.31),tone('triangle',170,73,.145,.31)],
  blade:[tone('noise',480,2690,.17,.35),tone('triangle',260,746,.12,.22),tone('sine',158,59,.14,.25,.04)],
  lash:[tone('noise',650,3170,.20,.25),tone('sine',316,987,.15,.15),tone('noise',2610,860,.055,.21,.12)],
  smash:[tone('noise',320,1760,.091,.20),tone('triangle',195,92,.13,.23),tone('sine',92,54,.15,.19,.04)],
  plasmaBite:[tone('noise',3190,680,.088,.29),tone('triangle',714,183,.086,.19),tone('sine',129,64,.16,.20)],
  pistonBite:[tone('noise',2280,370,.112,.30),tone('sine',153,42,.22,.32),tone('triangle',612,142,.074,.14)],
  shieldBite:[tone('noise',2890,940,.112,.20),tone('triangle',655,407,.11,.20),chime(882,.025,.16,.15)],
  coreBite:[tone('noise',2810,740,.092,.22),tone('sine',216,55,.20,.24),chime(1090,.032,.12,.16)],
  pulse:[tone('triangle',790,310,.075,.19),tone('sine',360,130,.066,.26)],
  laser:[tone('sine',1260,414,.13,.27),tone('noise',1870,690,.068,.15)],
  wave:[tone('triangle',240,695,.19,.27),tone('noise',1450,270,.24,.29)],
  optical:[tone('triangle',1020,269,.21,.25),tone('sine',402,79,.20,.35),tone('noise',2300,990,.11,.18)],
  cannon:[tone('noise',3520,310,.22,.40),tone('sine',139,34,.30,.51),tone('triangle',618,88,.19,.29)],
  qb:[tone('noise',1730,325,.19,.36),tone('sine',164,54,.145,.42)],
  boostCharge:[tone('noise',450,1930,.29,.13),tone('triangle',62,158,.29,.17)],
  ab:[tone('noise',490,2350,.32,.36),tone('triangle',68,150,.32,.33),tone('sine',119,52,.23,.32,.12)],
  destroy:[tone('noise',1560,180,.45,.46),tone('sine',118,29,.42,.51),tone('noise',2360,420,.18,.23,.095)],
  blast:[tone('noise',1800,230,.33,.40),tone('sine',105,34,.35,.45)],
  counterAim:[chime(890,0,.07,.19),chime(1130,.105,.08,.19)],
  warning:[chime(740,0,.12,.33),chime(740,.145,.13,.27)],
  laserCharge:[tone('triangle',465,1260,.28,.24),chime(1318,.26,.10,.25)],
  fuseWarning:[chime(344,0,.12,.28),chime(517,.118,.10,.25),relay(.220,.13)],
  bossReveal:[relay(0,.15),chime(494,.02,.19,.22),chime(740,.09,.23,.16)],
  bossDescent:[tone('sine',78,32,.40,.44),tone('noise',290,85,.32,.23)],
  threatRear:[chime(530,0,.07,.29),chime(389,.09,.085,.28)],
  threatLock:[chime(875,0,.06,.27),chime(1168,.074,.09,.32)],
  threatHit:[tone('triangle',327,122,.115,.36),chime(546,0,.067,.29)],
  bossDash:[tone('noise',390,1970,.21,.25),tone('triangle',164,60,.26,.26)],
  bossBeam:[tone('triangle',1080,307,.13,.24),tone('noise',2110,760,.09,.17)],
  bossMissile:[tone('noise',580,1790,.13,.18),tone('sine',121,57,.15,.19)],
  bossPhase:[tone('triangle',112,88,.19,.22),chime(554,.07,.11,.17),chime(740,.17,.17,.19)],
  service:[relay(0,.13),chime(463,.035,.10,.15),chime(695,.13,.17,.17)],
  shellFall:[tone('noise',1870,190,.29,.38),tone('triangle',182,44,.32,.29),tone('noise',1510,330,.18,.16,.16)],
  insulatorCrack:[tone('noise',4980,1300,.13,.33),chime(1890,.055,.13,.13),chime(1320,.10,.18,.12),tone('sine',104,52,.16,.17)],
  checkpoint:[chime(523,0,.10,.14),chime(659,.08,.16,.16)],
  hit:[tone('triangle',630,196,.067,.21)], direct:[tone('noise',2110,990,.075,.31),chime(1050,.012,.085,.18)],
  deflect:[tone('noise',3550,1900,.05,.13),chime(1397,.008,.095,.16)],
  heavyHit:[tone('noise',1740,430,.12,.29),tone('sine',126,47,.17,.43),tone('triangle',816,285,.08,.17,.012)],
  hurt:[tone('triangle',178,55,.20,.38),tone('noise',1190,240,.15,.30)],
  stagger:[tone('noise',2510,410,.23,.28),tone('triangle',520,74,.29,.31),chime(1120,.055,.13,.17)],
  repair:[chime(392,0,.15),chime(523,.075,.16),chime(698,.16,.22)],
  fieldReady:[chime(532,0,.10,.14),chime(798,.11,.13,.17)],
  fieldDone:[chime(610,0,.11,.17),chime(813,.09,.14,.17),chime(1084,.2,.20,.20)],
  armLock:[relay(0,.12),tone('triangle',465,475,.051,.13)],
  lock:[chime(783,0,.065,.21),chime(1046,.045,.1,.20)], unlock:[chime(652,0,.08,.18),chime(440,.046,.09,.17)],
};
const fireSounds={rapid:'shot',burst:'shot',dart:'dart',pulse:'pulse',laser:'laser',wave:'wave',seeker:'launchers',funnel:'launchers',lash:'lash',blade:'blade',smash:'smash',beam:'optical',rail:'cannon',nova:'cannon'};
export function battlePatch(event){
  if(event.type==='warning'&&event.arsenal){
    if(event.kind==='laser')return 'laserCharge';
    if(event.kind==='proximity')return 'fuseWarning';
  }
  if(event.type==='runwayBeam'||event.type==='borderWallBreach')return 'optical';
  if(event.type==='weaponBrace'||event.type==='meleeStart')return 'actuator';
  if(event.type==='weaponRecoil')return 'heavyHit';
  if(event.type==='propBreak')return event.kind==='switchbox'?'insulatorCrack':'shellFall';
  if(event.type==='fire')return event.winding?'actuator':fireSounds[event.action];
  if(event.type==='slash'&&event.timed)return fireSounds[event.action];
  if(event.type==='boost')return event.kind;
  if(event.type==='boostCharge'&&event.quickCharge)return 'boostCharge';
  if(event.type==='squadronAim')return 'counterAim';
  if(event.type==='bossOpening'&&event.kind!=='acs')return 'stagger';
  if(event.type==='bossFeint')return 'actuator';
  if(event.type==='hurt'&&event.feedback)return event.feedback.grade==='light'?'threatHit':event.feedback.grade==='melee'?'pistonBite':'hurt';
  if(event.type==='hit'&&event.feedback?.grade==='weak')return 'coreBite';
  if(event.type==='sightConfirm')return 'lock';
  if(event.type==='lock')return event.hard?(event.acquired?null:'armLock'):'unlock';
  if(event.type==='hit'&&(event.melee||['blade','lash','smash'].includes(event.action))){
    if(event.guarded)return event.impactClass==='barrier'||event.impactClass==='warden'?'shieldBite':'deflect';
    if(event.direct&&event.impactClass==='warden')return 'coreBite';
    return event.action==='smash'?'pistonBite':'plasmaBite';
  }
  if(event.type==='hit'&&event.guarded)return 'deflect';
  if(event.type==='hit'&&event.direct)return 'direct';
  if(event.type==='hit'&&(event.breaker||event.feedback?.grade==='heavy'))return 'heavyHit';
  if(event.type==='interrupt')return 'stagger';
  if(event.type==='checkpointResume')return 'checkpoint';
  if(event.type==='zone')return 'repair';
  return Object.hasOwn(battleSounds,event.type)?event.type:null;
}

export function noiseBuffer(ctx){
  const buffer=ctx.createBuffer(1,Math.ceil(ctx.sampleRate*.6),ctx.sampleRate),data=buffer.getChannelData(0);
  let seed=1729;for(let i=0;i<data.length;i++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;data[i]=seed/2147483648-1;}
  return buffer;
}

// SORTIE-SKY-SHOP: every synthetic patch that sounds is counted here (name, page clock). The launch measurement
// reads it to show that no synthetic patch plays during a sortie launch (only `?sfx=classic` keeps the old sounds).
export const patchLog={count:0,recent:[]};
export function playPatch(ctx, destination, noise, name, at=ctx.currentTime, direction=0, pitchScale=1){
  const layers=interfaceSounds[name]??battleSounds[name];
  if(!layers)return;
  patchLog.count++;patchLog.recent.push([name,globalThis.performance?.now()??0]);
  if(patchLog.recent.length>400)patchLog.recent.shift();
  const pitch=(name==='step'&&direction<0?.89:1)*pitchScale;
  for(const layer of layers){
    const start=at+layer.at, end=start+layer.length, gain=ctx.createGain();
    let node,filter;
    if(layer.wave==='noise'){
      node=ctx.createBufferSource();node.buffer=noise;filter=ctx.createBiquadFilter();filter.type='bandpass';filter.Q.value=.75;
      filter.frequency.setValueAtTime(layer.from,start);filter.frequency.exponentialRampToValueAtTime(layer.to,end);
      node.connect(filter);filter.connect(gain);
    }else{
      node=ctx.createOscillator();node.type=layer.wave;
      node.frequency.setValueAtTime(layer.from*pitch,start);node.frequency.exponentialRampToValueAtTime(layer.to*pitch,end);node.connect(gain);
    }
    gain.gain.setValueAtTime(.0001,start);
    gain.gain.exponentialRampToValueAtTime(layer.level,start+Math.min(.012,layer.length*.14));
    gain.gain.exponentialRampToValueAtTime(.0001,end);
    gain.connect(destination);node.start(start);node.stop(end+.006);
    node.onended=()=>{node.disconnect();filter?.disconnect();gain.disconnect();};
  }
}

// The deck and arena pod share these stems. Only their cue clocks differ.
// SORTIE-SKY-SHOP: this is the launch film clock. The deck film now runs on into the open sky (rail end 6.35 s,
// 2.4 s of sky, 0.35 s fade: end 9.10 s); the cockpit briefing before it has its own clock and a looping bed.
export function sortieAudioTimeline(pod=false){
  const door=pod?.44:.85,stop=pod?1.71:3.60,ignition=pod?1.73:4.10;
  const travel=pod?1.44:2.25,exit=ignition+travel*(11.25/26)**(pod?.5:1/2.1);
  return {
    end:pod?3.45:9.10,tail:3.05,
    power:.30,unlock:door-.062,latches:[door-.055,door+.032],door,stop,
    alarm:pod?1.10:3.665,charge:ignition-(pod?.40:.44),ignition,
    release:ignition+.047,exit,railCatch:pod?null:3.44,sky:pod?null:6.0
  };
}

// SORTIE-SKY-SHOP: the launch sounds are MiniMax H3 clips (assets/audio/h3-launch.mp3). Cue -> clip ID; the bank
// carries an A and a B take of each (`<ID>-a`, `<ID>-b`) with its onset offset (`align`). A is the default;
// `?launchsfx=b` plays every B take for comparison. Change a row here to pick another take for one cue.
export const launchSampleMap={
  power:'L2',unlock:'L3',latches:'L2',door:'M3',podDoor:'L7',railCatch:'L6',stop:'L6',alarm:'L1',
  ignition:'L4',release:'L5',sky:'S2',hum:'S1'
};
export function launchTake(search=globalThis.location?.search){
  try{return new URLSearchParams(search??'').get('launchsfx')==='b'?'b':'a';}catch{return 'a';}
}
export const launchClipId=(cue,take='a')=>{const id=launchSampleMap[cue];return id==='M3'?'M3':id+'-'+take;};
// [cue, film-clock time, stem, earliest start]. The clip's onset (`align`) lands on the time.
export function launchSampleCues(pod=false){
  const t=sortieAudioTimeline(pod);
  return [
    ['unlock',t.unlock,'door'],['latches',t.latches[0],'door'],[pod?'podDoor':'door',t.door,'door'],
    ...(t.railCatch?[['railCatch',t.railCatch,'cabin']]:[]),['stop',t.stop,'door'],['alarm',t.alarm,'cabin'],
    ['ignition',t.ignition,'booster',t.charge],['release',t.release,'booster'],...(t.sky?[['sky',t.sky,'cabin']]:[])
  ];
}
export const launchSamplePlan=(pod,clips,take='a')=>launchSampleCues(pod).map(([cue,at,stem,floor])=>{
  const id=launchClipId(cue,take),clip=clips[id];
  return clip&&{cue,id,stem,at,start:Math.max(floor??-Infinity,at-(clip.align??0)),clip};
}).filter(Boolean);

// The H3 stems: the same three stems (cabin, door with its room, booster) and the same XR placement as the
// synthetic launch, with no synthetic layer left. The clips are already matched to the levels of the layers they
// replace (SFX-H3 round 3), so the stems are not normalized again.
export async function renderLaunchSamples(pod,bank,Offline=globalThis.OfflineAudioContext??globalThis.webkitOfflineAudioContext,take='a'){
  const timeline=sortieAudioTimeline(pod),plan=launchSamplePlan(pod,bank.clips,take);
  const frames=Math.ceil((timeline.end+.8)*sortieSampleRate);
  const stems=await Promise.all(launchStems.map(async name=>{
    const ctx=new Offline(2,frames,sortieSampleRate),dry=ctx.createGain();dry.connect(ctx.destination);
    if(name==='door'){
      const echo=ctx.createConvolver(),returnGain=ctx.createGain();
      echo.buffer=seededNoise(ctx,timeline.tail,2,711,true);returnGain.gain.value=.49;
      dry.connect(echo).connect(returnGain).connect(ctx.destination);
    }
    for(const row of plan.filter(row=>row.stem===name)){
      const source=ctx.createBufferSource(),gain=ctx.createGain();source.buffer=bank.buffer;
      const skip=Math.max(0,-row.start),length=row.clip.duration-skip;
      if(length<=0)continue;
      source.connect(gain).connect(dry);
      if(row.cue==='sky'){
        // The wind runs to the end of the film and fades with the picture.
        const end=Math.min(timeline.end,row.start+length);
        gain.gain.setValueAtTime(1,Math.max(0,end-.45));gain.gain.linearRampToValueAtTime(0,end);
      }
      source.start(Math.max(0,row.start),row.clip.start+skip,length);
    }
    return {name,buffer:await ctx.startRendering()};
  }));
  return {timeline,stems,samples:true,plan:plan.map(({cue,id,stem,at,start})=>({cue,id,stem,at,start}))};
}

const sortieSampleRate=32000;
const amplitude=db=>10**(db/20);
const launchStems=['cabin','door','booster'];

function seededNoise(ctx,seconds,channels,seed,tail=false){
  const buffer=ctx.createBuffer(channels,Math.ceil(seconds*ctx.sampleRate),ctx.sampleRate);
  for(let ch=0;ch<channels;ch++){
    const samples=buffer.getChannelData(ch);
    for(let i=0;i<samples.length;i++){
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      const time=i/ctx.sampleRate;
      const decay=tail?(time<.017+ch*.005?0:Math.exp(-2.56*time)*.068):1;
      samples[i]=(seed/2147483648-1)*decay;
    }
  }
  return buffer;
}

// `doorBed` scales the door's hydraulic, rail and drive layers. Latches and the stop strike keep their level.
export const launchSynth={stems:0};
function sortiePatch(ctx,stem,t,doorBed=1){
  launchSynth.stems++;
  const dry=ctx.createGain(),noise=seededNoise(ctx,4,1,391),out=ctx.destination;
  dry.connect(out);
  if(stem==='door'){
    const echo=ctx.createConvolver(),returnGain=ctx.createGain();
    echo.buffer=seededNoise(ctx,t.tail,2,711,true);
    returnGain.gain.value=.49;
    dry.connect(echo).connect(returnGain).connect(out);
  }
  const saturate=ctx.createWaveShaper();
  saturate.curve=Float32Array.from({length:513},(_,i)=>Math.tanh((i/256-1)*1.65)/Math.tanh(1.65));
  saturate.connect(dry);
  function layer(node,at,len,level,{attack=.008,hold=0,pan=0,filter=[],flutter=0,out=dry}={}){
    const gain=ctx.createGain(),stereo=ctx.createStereoPanner(),end=at+len;
    const rise=at+Math.min(attack,len*.45);
    gain.gain.setValueAtTime(.00001,at);
    gain.gain.exponentialRampToValueAtTime(level,rise);
    gain.gain.setValueAtTime(level,rise+(end-rise)*hold);
    gain.gain.exponentialRampToValueAtTime(.00001,end);
    stereo.pan.setValueAtTime(Array.isArray(pan)?pan[0]:pan,at);
    if(Array.isArray(pan))stereo.pan.linearRampToValueAtTime(pan[1],end);
    let signal=node;
    for(const [type,from,to=from,q=.707] of filter){
      const shape=ctx.createBiquadFilter();shape.type=type;shape.Q.value=q;
      shape.frequency.setValueAtTime(from,at);shape.frequency.exponentialRampToValueAtTime(to,end);
      signal.connect(shape);signal=shape;
    }
    if(flutter){
      const am=ctx.createGain(),lfo=ctx.createOscillator(),depth=ctx.createGain();
      am.gain.value=.76;lfo.frequency.value=flutter;depth.gain.value=.24;
      lfo.connect(depth).connect(am.gain);signal.connect(am);signal=am;
      lfo.start(at);lfo.stop(end);
    }
    signal.connect(gain).connect(stereo).connect(out);
    node.start(at);node.stop(end);
  }
  const buzz=(wave,at,len,from,to,level,options)=>{
    const osc=ctx.createOscillator();osc.type=wave;
    osc.frequency.setValueAtTime(from,at);osc.frequency.exponentialRampToValueAtTime(to,at+len);
    layer(osc,at,len,level,options);
  };
  const grit=(at,len,level,options)=>{
    const source=ctx.createBufferSource();source.buffer=noise;source.loop=true;
    layer(source,at,len,level,options);
  };
  function strike(at,body,level,pan,steel=1){
    buzz('sine',at,.25,body*1.25,body,level,{attack:.002,pan});
    grit(at,.19,level*.95,{attack:.0015,pan,filter:[['highpass',148,90],['lowpass',5400,490]]});
    for(const [i,hz] of [357,569,857,1499].entries())
      buzz('sine',at,.20-i*.026,hz,hz*.965,level*steel*(.18-i*.029),{attack:.002,pan});
  }
  if(stem==='door'){
    grit(t.unlock,.49,.82*doorBed,{attack:.003,hold:.80,pan:[-.31,.28],filter:[['highpass',1150,770],['lowpass',8100,4700]]});
    grit(t.unlock+.31,.24,.39*doorBed,{attack:.027,hold:.48,pan:.25,filter:[['bandpass',3260,910,1.1]]});
    t.latches.forEach((at,i)=>strike(at,76-i*9,.18,i?.72:-.74,1.5));
    const movement=t.stop-t.door;
    for(const pan of [-.64,.64]){
      grit(t.door,movement+.07,.55*doorBed,{attack:.11,hold:.79,pan,flutter:4.5+pan,
        filter:[['highpass',30],['lowpass',117,89]]});
      buzz('sine',t.door,movement+.08,49+pan*3,65,.22*doorBed,{attack:.11,hold:.83,pan,flutter:5.1,out:saturate});
      // Short delayed copies of the scraping rail excite its comb resonances.
      const comb=ctx.createGain();comb.connect(dry);
      for(const delay of [.0037,.0071,.0126]){
        const tap=ctx.createDelay();tap.delayTime.value=delay;
        const level=ctx.createGain();level.gain.value=.26;
        comb.connect(tap).connect(level).connect(dry);
      }
      grit(t.door,movement,.44*doorBed,{attack:.075,hold:.85,pan,flutter:7.8,filter:[['bandpass',375,647,1.15]],out:comb});
      for(const [i,hz] of [223,418,673].entries()){
        buzz('triangle',t.door+.031*i,movement-.035*i,hz*(1+pan*.031),hz*1.21,.25/(i+1)*doorBed,
          {attack:.15,hold:.85,pan,flutter:3.6+1.8*i});
      }
    }
    // The loaded drive picks up speed as the gate travels. Each tooth has a second chain click.
    for(let offset=.14,i=0;offset<movement-.10;i++,offset+=Math.max(.13,.255-.10*offset/movement)){
      const at=t.door+offset,pan=i%2?.57:-.68;
      strike(at,72,.19*doorBed,pan,1.45);
      grit(at+.047,.08,.29*doorBed,{attack:.001,pan,filter:[['bandpass',1760,815,1.2]]});
    }
    strike(t.stop,54,.63,0,2.7);
    grit(t.stop,.35,.54,{attack:.002,pan:[-.38,.38],filter:[['lowpass',5100,525]]});
    return;
  }
  if(stem==='booster'){
    grit(t.ignition,.085,.90,{attack:.001,filter:[['highpass',1700,720]]});
    buzz('triangle',t.ignition,.23,163,49,.28,{attack:.003,out:saturate});
    buzz('sine',t.ignition,.86,59,39,.32,{attack:.039,flutter:16,hold:.42,out:saturate});
    grit(t.ignition,t.exit-t.ignition+.25,.42,{attack:.023,hold:.66,flutter:23,
      filter:[['highpass',33],['lowpass',2750,626]],out:saturate});
    buzz('sine',t.release,.69,102,36,1.03,{attack:.004,out:saturate});
    buzz('triangle',t.release,.12,510,218,.73,{attack:.008,hold:.20});
    buzz('sawtooth',t.release,.57,235,59,.38,{attack:.006,filter:[['lowpass',1460,290]]});
    grit(t.release,t.exit-t.release+.18,.89,{attack:.004,hold:.27,flutter:12,filter:[['lowpass',6600,440]],out:saturate});
    return;
  }
  buzz('sine',0,t.ignition+.2,42,55,.105,{attack:.29,hold:.81,flutter:2.6});
  buzz('triangle',.07,t.ignition+.1,81,109,.045,{attack:.27,hold:.73});
  strike(t.power,84,.14,-.18);
  if(t.railCatch)strike(t.railCatch,77,.25,.41);
  for(const [i,hz] of [462,612].entries()){
    const at=t.alarm+i*.155;
    buzz('triangle',at,.142,hz,hz*.996,.065,{attack:.010,hold:.53,pan:-.25});
    buzz('sine',at,.135,hz*1.999,hz*1.991,.026,{attack:.010,hold:.53,pan:-.25});
  }
  const charge=t.ignition-t.charge;
  buzz('triangle',t.charge,charge,200,1200,.47,{attack:charge*.34,hold:.91});
  buzz('sawtooth',t.charge,charge,100,600,.19,{attack:.075,hold:.83,flutter:59,filter:[['lowpass',1400,4800]]});
  for(const [i,part] of [.19,.39,.55,.69,.81,.92].entries()){
    const at=t.release+(t.exit-t.release)*part,pan=i%2?.87:-.87;
    strike(at,61+i*8,.14+i*.013,pan);
    grit(at,.14,.25,{attack:.002,pan:[pan,-pan*.9],filter:[['bandpass',2050+i*120,444,.96]]});
  }
  grit(t.exit-.11,t.end-t.exit+.40,.67,{attack:.20,hold:.60,pan:[-.27,.23],filter:[['highpass',120,178],['lowpass',1080,2600]]});
  grit(t.exit,t.end-t.exit+.42,.39,{attack:.15,hold:.56,pan:[.38,-.41],filter:[['bandpass',410,290,.8]]});
}

// quietDoor: a second door stem with the door bed 12 dB down, for the H3 door recording to sit on.
// It takes the same linked gain as the three stems, so the mix and the latch/stop levels match.
export async function renderSortieAudio(pod=false,Offline=globalThis.OfflineAudioContext??globalThis.webkitOfflineAudioContext,quietDoor=false){
  const timeline=sortieAudioTimeline(pod);
  const frames=Math.ceil(Math.max(timeline.end+.6,timeline.stop+timeline.tail+.35)*sortieSampleRate);
  const render=async(name,bed=1)=>{
    const ctx=new Offline(2,frames,sortieSampleRate);
    sortiePatch(ctx,name,timeline,bed);
    return {name,buffer:await ctx.startRendering()};
  };
  const stems=await Promise.all(launchStems.map(name=>render(name)));
  const quiet=quietDoor?(await render('door',amplitude(-12))).buffer:null;
  const channels=[0,1].map(ch=>stems.map(({buffer})=>buffer.getChannelData(ch)));
  const framePeaks=new Float32Array(frames);
  let peak=0;
  for(const [cabin,door,booster] of channels)for(let i=0;i<frames;i++){
    framePeaks[i]=Math.max(framePeaks[i],Math.abs(cabin[i]+door[i]+booster[i]));
    peak=Math.max(peak,framePeaks[i]);
  }
  // Link the stems and stereo channels through one soft knee so the quiet body survives
  // normalization and the same relative mix feeds the XR panners.
  const headroom=amplitude(-3.4)/Math.tanh(1.35),drive=1.35/Math.max(1e-6,peak);
  for(let i=0;i<frames;i++){
    const level=framePeaks[i],gain=headroom*(level>1e-6?Math.tanh(level*drive)/level:drive);
    for(const channel of channels)for(const samples of channel)samples[i]*=gain;
    if(quiet)for(let ch=0;ch<2;ch++)quiet.getChannelData(ch)[i]*=gain;
  }
  return quiet?{timeline,stems,quietDoor:quiet}:{timeline,stems};
}
