import {clamp} from './space.mjs';

// The reflection send follows the nearest broad faces of the live collision mesh.
// Small props contribute contact sounds individually, without turning open ground into a room.
export function enclosureAt(actor,blocks){
  const y=actor.y+(actor.center??2);
  let wall=0,roof=0,second=0;
  for(const b of blocks){
    if(Math.max(b.w,b.d)<9||b.h<3.5)continue;
    const dx=Math.max(0,Math.abs(actor.x-b.x)-b.w*.5),dz=Math.max(0,Math.abs(actor.z-b.z)-b.d*.5);
    if(dx>29||dz>29||y>b.h+4)continue;
    const bottom=b.bottom??0;
    if(y<bottom){
      if(dx+dz===0)roof=Math.max(roof,clamp(1-(bottom-y)/27,0,1));
      continue;
    }
    const near=clamp(1-Math.hypot(dx,dz)/29,0,1)*clamp((b.h+4-y)/6,0,1);
    if(near>wall){second=wall;wall=near;}else second=Math.max(second,near);
  }
  return clamp(.46*wall+.19*second+.74*roof,0,1);
}

function reflectedImpulse(ctx){
  const rate=ctx.sampleRate,seconds=.27;
  const buffer=ctx.createBuffer(2,Math.ceil(rate*seconds),rate);
  // First distinct steel/deck returns, followed by a band-limited diffuse decay.
  const taps=[[.019,.035,.052,.077,.103],[.025,.041,.064,.085,.118]];
  for(let ear=0;ear<2;ear++){
    const data=buffer.getChannelData(ear);let state=7279+ear*1669,smooth=0;
    for(let i=Math.floor(.035*rate);i<data.length;i++){
      state=(Math.imul(state,1664525)+1013904223)>>>0;
      smooth=.63*smooth+.37*(state/2147483648-1);
      const age=i/rate-.035;
      data[i]=smooth*.025*Math.sqrt(48000/rate)*Math.min(1,age/.022)*Math.exp(-age*25);
    }
    for(const [i,time] of taps[ear].entries())data[Math.round(time*rate)]+=[.40,.29,-.21,.15,-.09][i];
  }
  return buffer;
}

export function connectReflections(ctx,combat,master){
  const highpass=ctx.createBiquadFilter();highpass.type='highpass';highpass.frequency.value=240;
  const lowpass=ctx.createBiquadFilter();lowpass.type='lowpass';lowpass.frequency.value=3600;
  const chamber=ctx.createConvolver();chamber.normalize=false;chamber.buffer=reflectedImpulse(ctx);
  const send=ctx.createGain();send.gain.value=.075;
  combat.connect(highpass);highpass.connect(lowpass);lowpass.connect(chamber);chamber.connect(send);send.connect(master);
  let next=0,last=-1;
  return (run)=>{
    const t=ctx.currentTime;
    if(!run?.stage?.blocks||t<next)return;
    next=t+.19;
    const room=enclosureAt(run.actor,run.stage.blocks);
    if(Math.abs(last-room)<.025)return;
    last=room;
    send.gain.setTargetAtTime(.075+.38*room,t,.09);
    lowpass.frequency.setTargetAtTime(3100+3450*room,t,.12);
  };
}

const heavyFire=new Set(['nova','rail','beam','wave']);
// Music-side envelope. The dry shot, radio and directional cues keep their dynamics.
export function scoreAccent(event,actor){
  if(event.type==='fire')return !event.winding && heavyFire.has(event.action) ? .61 : 0;
  if(event.type==='boost'&&event.kind==='ab')return .35;
  let depth;
  if(event.type==='hit'&&event.melee)depth=event.guarded ? .39 : .52;
  else if(event.type==='stagger'||event.type==='interrupt')depth=.62;
  else if(event.type==='destroy')depth=(event.boss||event.id==='player') ? .73 : .43;
  else if(event.type==='blast')depth=.40;
  else return 0;
  if(!actor||!event.pos)return depth;
  const distance=Math.hypot(event.pos.x-actor.x,event.pos.y-actor.y-(actor.center??2),event.pos.z-actor.z);
  return depth*clamp((92-distance)/55,0,1);
}
