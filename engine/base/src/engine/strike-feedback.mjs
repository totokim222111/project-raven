function contactPulse(event){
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
  play(events,controls,session,device,now){
    if(!session&&controls.device==='key')return;
    const pulses={};
    for(const event of events){
      const pulse=contactPulse(event);
      if(!pulse)continue;
      const hands=pulse.both?['left','right']:[pulse.hand];
      for(const hand of hands){
        if(!pulses[hand]||pulse.power>pulses[hand].power)pulses[hand]=pulse;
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
        if(source.gamepad&&pulse&&allowed(source.handedness,pulse))void rumble(source.gamepad,pulse);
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
