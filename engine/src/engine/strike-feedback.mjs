const handFor=slot=>slot%2?'left':'right';
const heavyActions=new Set(['blast','missile','ring','nova','rail','beam','sweep','seeker','funnel','wave']);
const ladder={
  ricochet:{stop:0,flash:.045,mark:'ricochet',markSeconds:.24,pitch:1.72},
  light:{stop:.025,flash:.105,mark:'hit',markSeconds:.080},
  heavy:{stop:.070,flash:.175,mark:'heavy',markSeconds:.120,mm:3,seconds:.115,power:.47,ms:70},
  melee:{stop:.125,flash:.210,mark:'heavy',markSeconds:.145,mm:4.5,seconds:.150,power:.91,ms:140},
  kill:{desktopM:.03,desktopSeconds:.09,stop:0,mark:'kill',markSeconds:.34,power:.25,ms:30},
  elite:{stop:.095,mark:'kill',markSeconds:.45,mm:4,seconds:.150,power:.66,ms:100},
  boss:{stop:.140,mark:'kill',markSeconds:.52,mm:6,seconds:.220,power:.85,ms:160,both:true},
  stagger:{desktopM:.08,desktopSeconds:.25,stop:.140,mark:'stagger',markSeconds:.30,mm:4,seconds:.150,power:.85,ms:120,both:true,echo:{power:.5,ms:80,after:200}},
  weak:{desktopM:.12,desktopSeconds:.35,stop:.090,flash:.18,mark:'weak',markSeconds:.120,mm:6,seconds:.220,hz:18,power:1,ms:200,both:true},
};
export function hitFeedback({action,melee,ricochet,charged,heavy,lethal,first=true,hurt,damage=0,maxHp=1,weak}){
  if(ricochet&&!hurt&&!lethal)return {...ladder.ricochet,grade:'ricochet'};
  const grade=melee?'melee':charged||heavy||heavyActions.has(action)||hurt&&damage>=maxHp*.055?'heavy':'light';
  if(hurt){
    return {...ladder[grade],grade,stop:0,mark:null,power:grade==='melee'?1:grade==='heavy'?.75:.31,
      ms:grade==='melee'?195:grade==='heavy'?135:55,both:true};
  }
  if(weak&&!lethal)return {...ladder.weak,grade:'weak'};
  if(lethal)return {grade,flash:ladder[grade].flash,stop:melee&&first?.05:0};
  return {...ladder[grade],grade,stop:melee&&!first?0:ladder[grade].stop};
}
export function defeatFeedback(victim,chain,melee,hold){
  const grade=victim.spec.boss?'boss':victim.spec.elite?'elite':'kill';
  const row=ladder[grade],burst=grade==='kill'&&chain>=3;
  return {...row,grade,chain,stop:grade==='kill'&&melee?hold:row.stop,
    mm:burst?2:row.mm,seconds:burst?.060:row.seconds,
    power:grade==='kill'?Math.min(.5,row.power+.05*(chain-1)):row.power,
    pitch:(1+Math.sin(chain*2.4)*.08)*2**(Math.min(6,chain-1)/12)};
}
export const staggerFeedback={...ladder.stagger,grade:'stagger'};
export function contactPulse(event){
  if(event.type==='hurt'&&event.guarded)return {power:.27,duration:38,both:true,echo:{power:.15,ms:24,after:61}};
  if(event.type==='stagger'&&event.id==='player')return {power:.92,duration:117,both:true,echo:{power:.46,ms:82,after:169}};
  if(event.feedback){
    if(!event.feedback.power)return null;
    const {power,ms,both,echo}=event.feedback;
    const rebound=event.type==='hurt'&&power>.6?{power:power*.34,ms:46,after:ms+28}:null;
    return {power,duration:ms,both,hand:handFor(event.slot??0),echo:echo??rebound};
  }
  if(event.type==='boostCharge'&&event.kind==='ab'&&event.quickCharge)return {power:.20,duration:95,both:true};
  if(event.type==='boost')return event.kind==='ab'?{power:.63,duration:110,both:true}:{power:.43,duration:52,both:true};
  if(event.type==='weaponRecoil')return {power:.39+.48*event.strength,duration:Math.round(66+61*event.strength),both:false,hand:event.slot%2?'left':'right'};
  if(event.type==='hurt'){
    if(event.melee)return {power:1,duration:195,both:true};
    if(['blast','missile','ring','nova'].includes(event.action))return {power:.75,duration:135,both:true};
    return {power:.31,duration:55,both:true};
  }
  if(event.type==='hit'&&!event.melee){
    if(!event.breaker||event.slot==null)return null;
    return {power:event.guarded?.27:.44,duration:65,both:false,hand:event.slot%2?'left':'right'};
  }
  if(event.type!=='hit'||!event.melee||event.swingHold===0)return null;
  const power=event.guarded?.77:event.direct||event.action==='smash'||event.finisher?1:event.action==='lash'?.88:.95;
  const duration=(event.impactClass==='barrier'&&event.guarded?170:event.action==='smash'?195:event.action==='lash'?120:155)+(event.finisher?20:0);
  return {power,duration,both:false,hand:event.slot%2?'left':'right'};
}

async function rumble(pad,pulse){
  const motor=pad.vibrationActuator;
  const actuator=Array.from(pad.hapticActuators??[]).find(a=>typeof a?.pulse==='function')??
    (typeof motor?.pulse==='function'?motor:null);
  if(actuator){
    try{if(await actuator.pulse(pulse.power,pulse.duration)!==false)return;}catch{}
  }
  if(!motor?.playEffect)return;
  try{
    await motor.playEffect('dual-rumble',{startDelay:0,duration:pulse.duration,
      strongMagnitude:pulse.power,weakMagnitude:pulse.power*.72});
  }catch{}
}

export class StrikeFeedback{
  constructor(){this.channels=new Map();}
  warn(kind,bearing,session,now){
    if(!session)return;
    const hand=bearing.side<-.08?'left':bearing.side>.08?'right':null;
    const power=kind==='hit'?.61:kind==='lock'?.42:.28,duration=kind==='hit'?95:kind==='lock'?75:42;
    for(const source of session.inputSources){
      if(!source.gamepad||!['left','right'].includes(source.handedness)||hand&&source.handedness!==hand)continue;
      const channel='warning-'+source.handedness;
      if(now<(this.channels.get(channel)?.until??0)||now<(this.channels.get(source.handedness)?.until??0))continue;
      this.channels.set(channel,{until:now+Math.max(180,duration),power});
      void rumble(source.gamepad,{power,duration});
    }
  }
  play(events,controls,session,device,now){
    if(!session&&controls.device==='key')return;
    const pulses={};
    for(const event of events){
      const pulse=contactPulse(event);
      if(!pulse)continue;
      const hands=pulse.both?['left','right']:[pulse.hand];
      for(const hand of hands){
        const far=pulse.both&&Math.abs(event.side)>.34&&((event.side>0)!==(hand==='right'));
        const response=far?{...pulse,power:pulse.power*(1-.59*Math.min(1,Math.abs(event.side))),echo:null}:pulse;
        if(!pulses[hand]||response.power>pulses[hand].power)pulses[hand]=response;
      }
    }
    const {left,right}=pulses;
    if(!left&&!right)return;
    const allowed=(channel,pulse)=>{
      const last=this.channels.get(channel);
      if(last&&now<last.until&&pulse.power<=last.power)return false;
      this.channels.set(channel,{until:now+pulse.duration,power:pulse.power});
      return true;
    };
    if(session){
      for(const source of session.inputSources){
        const pulse=pulses[source.handedness];
        if(!source.gamepad||!pulse||!allowed(source.handedness,pulse))continue;
        void rumble(source.gamepad,pulse);
        const first=this.channels.get(source.handedness);
        if(pulse.echo)setTimeout(()=>{
          if(this.channels.get(source.handedness)!==first||!Array.from(session.inputSources).includes(source))return;
          void rumble(source.gamepad,{power:pulse.echo.power,duration:pulse.echo.ms});
        },pulse.echo.after);
      }
      return;
    }
    const pulse=!right||left?.power>=right.power?left:right;
    if(!allowed(controls.device,pulse))return;
    if(controls.device==='touch'){
      try{device.vibrate?.(pulse.duration);}catch{}
    }else if(controls.device==='pad'){
      try{
        const pad=device.getGamepads?.()[controls.pad.index];
        if(pad&&pad.connected!==false)void rumble(pad,pulse);
      }catch{}
    }
  }
}
