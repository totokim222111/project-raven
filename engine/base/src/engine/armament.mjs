import {clamp} from './space.mjs';
import {meleeRecovery} from '../content/weapons.mjs';

export function freshMount(w){
  return {remaining:w.capacity,loaded:w.magazine?Math.min(w.magazine,w.capacity):null,
    cool:0,duration:0,mode:'ready',heat:0,queued:0,...(w.chainMax&&{chainLeft:w.chainMax,chainGrace:0})};
}
export function finishMelee(w,m,interrupted=false){
  if(!w.chainMax)return;
  if(interrupted)m.chainBuffered=false;
  if(m.chainLeft===w.chainMax||m.mode==='chainReset')return;
  if(m.chainLeft>0&&!interrupted){m.chainGrace=w.action==='smash'?.80:.63;return;}
  m.chainBuffered=false;m.chainGrace=0;m.mode='chainReset';m.cool=m.duration=meleeRecovery(w,w.chainMax-m.chainLeft);
}
export function restoreMount(w,saved){
  const m={...freshMount(w),...saved,queued:0};
  if(w.chainMax){
    m.chainLeft=clamp(Number.isInteger(saved.chainLeft)?saved.chainLeft:w.chainMax,0,w.chainMax);
    m.chainHeld=false;m.chainBuffered=false;
    if(m.mode==='chainReset'){
      const duration=meleeRecovery(w,w.chainMax-m.chainLeft);
      if(duration!==m.duration){
        const remaining=m.duration>0?clamp(m.cool/m.duration,0,1):1;
        m.duration=duration;m.cool=duration*remaining;
      }
      if(m.cool<=0){m.chainLeft=w.chainMax;m.mode='ready';m.cool=m.duration=m.chainGrace=0;}
    }else if(m.chainLeft<w.chainMax&&!m.chainGrace)finishMelee(w,m);
  }
  return m;
}
export function advanceMount(w,m,dt){
  if(w.chainMax&&m.chainGrace>0){
    const elapsed=Math.min(dt,m.chainGrace);m.chainGrace-=elapsed;
    if(m.chainGrace<=1e-8){finishMelee(w,m,true);dt-=elapsed;}
  }
  if(w.heatPerShot&&m.mode!=='vent')m.heat=Math.max(0,m.heat-w.dissipation*dt);
  if(m.cool<=0)return;
  m.cool=Math.max(0,m.cool-dt);
  if(m.mode==='chainReset'&&m.cool<1e-8)m.cool=0;
  if(m.mode==='vent')m.heat=m.cool/m.duration;
  if(m.cool>0)return;
  if(m.mode==='chainReset'){m.chainLeft=w.chainMax;m.chainGrace=0;}
  if(m.mode==='reload')m.loaded=Math.min(w.magazine,m.remaining);
  m.mode=m.remaining===0?'empty':'ready';
}
export function resupplyMount(w,m,amount){
  if(w.capacity==null||amount<=0)return 0;
  const added=Math.min(w.capacity-m.remaining,amount);m.remaining+=added;
  if(added&&m.mode==='empty'){
    m.mode=w.magazine?'reload':'ready';m.cool=m.duration=w.magazine?w.reload:0;
  }
  return added;
}
export function availableRounds(w,m){
  if(m.cool>0||m.mode==='empty'||w.chainMax&&m.chainLeft===0)return 0;
  return Math.min(w.projectiles,m.remaining??Infinity,m.loaded??Infinity);
}
// Called only after the trigger, stagger, ammunition and EN checks succeed.
export function discharge(w,m,count){
  if(w.chainMax){
    m.chainLeft=Math.max(0,(m.chainLeft??w.chainMax)-1);m.chainGrace=0;
    m.mode='cycle';m.cool=m.duration=Math.min(w.cycle,w.action==='smash'?.28:.18);return;
  }
  if(m.remaining!==null)m.remaining-=count;
  if(m.loaded!==null)m.loaded-=count;
  if(w.heatPerShot)m.heat=Math.min(1,m.heat+w.heatPerShot);
  m.queued=w.burst?(m.queued>0?m.queued-1:w.burst-1):0;
  let mode='cycle',duration=m.queued?w.burstGap:w.cycle;
  if(m.remaining===0){mode='empty';duration=0;}
  else if(m.loaded===0){mode='reload';duration=w.reload;}
  else if(m.heat>=1){mode='vent';duration=w.vent;}
  if(mode!=='cycle')m.queued=0;
  m.mode=mode;m.cool=m.duration=duration;
}
export function mountReadout(w,m,run){
  if(w.chainMax){
    const left=m.chainLeft??w.chainMax,resetting=m.mode==='chainReset',resetIn=resetting?m.cool:0;
    const slot=run?.mounts?.indexOf(m),step=run?.swings?.[slot]?.chainStep??w.chainMax-left;
    const used=w.chainMax-left,duration=meleeRecovery(w,used);
    const chain={left,max:w.chainMax,step,used,duration,resetting,resetIn},ammo=left+'/'+w.chainMax,status=resetting?'연격 복구':'';
    const detail='연격 '+ammo+(resetting?' · 복구 '+(Math.ceil(resetIn*10)/10).toFixed(1)+'초':'');
    return {ammo,status,detail,compact:detail,chain,ready:resetting?clamp(1-m.cool/m.duration,0,1):left/w.chainMax};
  }
  const ammo=m.remaining===null?'∞':m.loaded===null?String(m.remaining):m.loaded+'/'+(m.remaining-m.loaded);
  const time=(Math.ceil(m.cool*10)/10).toFixed(1)+'초';
  const status=m.mode==='empty'?'소진':m.mode==='reload'?'재장전':m.mode==='vent'?'과열':'';
  const countdown=m.cool>0&&(status||w.finisher);
  const heat=w.heatPerShot&&m.heat>.06&&!status?'열 '+Math.round(m.heat*100)+'%':'';
  const tracking=w.lockTime&&m.mode==='ready'&&run?.target&&run.targetDistance<=w.range?(run.canGuide(w)?'유도':'포착 중'):'';
  const detail=[ammo,status||heat||tracking,countdown?time:''].filter(Boolean).join(' · ');
  const compact=status?(countdown?status+' '+time:status):[ammo,countdown?time:tracking].filter(Boolean).join(' · ');
  const ready=m.mode==='empty'?0:m.cool>0?clamp(1-m.cool/m.duration,0,1):1;
  return {ammo,status,detail,compact,ready,chain:null};
}
