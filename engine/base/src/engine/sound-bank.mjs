// Relative time, waveform, opening/closing frequency, decay and level.
const tone = (wave, from, to, length, level, at=0) => ({wave,from,to,length,level,at});
const relay = (at=0, level=.12) => tone('noise',2100,1050,.025,level,at);
const chime = (frequency, at, length=.12, level=.23) => tone('sine',frequency,frequency*.995,length,level,at);

export const interfaceSounds = {
  move:    [relay(0,.085), tone('triangle',680,565,.048,.14)],
  step:    [relay(), chime(466,0,.075,.21), chime(623,.036,.075,.15)],
  select:  [relay(0,.19), tone('triangle',164,83,.13,.29), chime(622,.024), chime(932,.092,.19,.19)],
  open:    [tone('noise',650,1740,.085,.09), chime(392,0,.087), chime(587,.048,.15)],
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
  ab:[tone('noise',490,2350,.32,.36),tone('triangle',68,150,.32,.33),tone('sine',119,52,.23,.32,.12)],
  destroy:[tone('noise',1560,180,.45,.46),tone('sine',118,29,.42,.51),tone('noise',2360,420,.18,.23,.095)],
  blast:[tone('noise',1800,230,.33,.40),tone('sine',105,34,.35,.45)],
  counterAim:[chime(890,0,.07,.19),chime(1130,.105,.08,.19)],
  warning:[chime(740,0,.12,.33),chime(740,.145,.13,.27)],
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
  if(event.type==='weaponBrace'||event.type==='meleeStart')return 'actuator';
  if(event.type==='weaponRecoil')return 'heavyHit';
  if(event.type==='propBreak')return event.kind==='switchbox'?'insulatorCrack':'shellFall';
  if(event.type==='fire')return event.winding?'actuator':fireSounds[event.action];
  if(event.type==='slash'&&event.timed)return fireSounds[event.action];
  if(event.type==='boost')return event.kind;
  if(event.type==='sightConfirm')return 'lock';
  if(event.type==='lock')return event.hard?(event.acquired?null:'armLock'):'unlock';
  if(event.type==='hit'&&(event.melee||['blade','lash','smash'].includes(event.action))){
    if(event.guarded)return event.impactClass==='barrier'||event.impactClass==='warden'?'shieldBite':'deflect';
    if(event.direct&&event.impactClass==='warden')return 'coreBite';
    return event.action==='smash'?'pistonBite':'plasmaBite';
  }
  if(event.type==='hit'&&event.guarded)return 'deflect';
  if(event.type==='hit'&&event.direct)return 'direct';
  if(event.type==='hit'&&event.breaker)return 'heavyHit';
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

export function playPatch(ctx, destination, noise, name, at=ctx.currentTime, direction=0){
  const layers=interfaceSounds[name]??battleSounds[name];
  if(!layers)return;
  const pitch=name==='step'&&direction<0?.89:1;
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
