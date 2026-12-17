// Keep the same mixer, media elements and story cursor through iOS app switches.
// A WebKit interruption may leave a pending resume promise from a previous visit.
export function installMobileWake(sound,win=window,doc=document){
  sound.score.mobile=true;
  let epoch=0,deadline=0,probe=0,needsTouch=false,hidden=doc.hidden,attempt=0,switched=false;
  const visible=()=>!hidden&&!doc.hidden;
  const clear=()=>{clearTimeout(deadline);clearTimeout(probe);deadline=probe=0;};
  const score=()=>{
    if(!visible()||sound.muted)return;
    sound.score.visibility(false);
    sound.score.ensure(true);
  };
  const recover=(gesture=false)=>{
    const ctx=sound.ctx;
    if(!ctx||!visible()||sound.muted||ctx.state==='closed')return;
    if(ctx.state==='running'){needsTouch=false;score();return;}
    if(deadline&&!gesture)return;
    clearTimeout(deadline);
    const turn=++epoch;
    needsTouch=true;
    const retry=()=>{
      if(turn!==epoch||!visible())return;
      deadline=0;
      if(ctx.state==='running'){needsTouch=false;score();return;}
      if(++attempt<3)recover();
    };
    deadline=setTimeout(retry,gesture?450:300);
    // A real gesture must get its own synchronous resume, even if the
    // previous promise is still pending behind the operating system.
    try{
      Promise.resolve(ctx.resume()).then(()=>{
        if(turn!==epoch||!visible()||ctx.state!=='running')return;
        clearTimeout(deadline);deadline=0;needsTouch=false;score();
      },()=>{});
    }catch{}
  };
  const leave=()=>{
    if(hidden&&switched)return;
    hidden=true;switched=true;needsTouch=true;epoch++;clear();
    sound.score.visibility(true);
  };
  const enter=()=>{
    if(doc.hidden||!switched&&!hidden)return;
    hidden=false;switched=false;attempt=0;epoch++;clear();
    sound.score.visibility(false);
    const ctx=sound.ctx;
    if(!ctx||sound.muted)return;
    const before=ctx.currentTime;
    recover();
    // Some WebKit returns keep reporting running while the device clock is
    // frozen. Attempt one suspend/resume cycle per foreground transition.
    probe=setTimeout(()=>{
      probe=0;
      if(!visible()||ctx!==sound.ctx||sound.muted||ctx.state!=='running'||ctx.currentTime>before+.005)return;
      const turn=++epoch;needsTouch=true;
      const next=()=>{if(turn===epoch&&visible())recover(true);};
      try{Promise.resolve(ctx.suspend()).then(next,next);}catch{next();}
    },480);
  };
  const touch=()=>{
    if(!visible()||sound.muted||!sound.ctx)return;
    if(needsTouch||sound.ctx.state!=='running'){attempt=0;recover(true);}
    else if(sound.score.key&&!sound.score.paused&&!sound.score.audible)score();
  };
  const change=()=>doc.hidden?leave():enter();
  const listeners=[[doc,'visibilitychange',change],[win,'pagehide',leave],[win,'pageshow',enter],
    [win,'focus',enter],[win,'touchend',touch],[win,'pointerup',touch],[win,'keydown',touch]];
  for(const [el,event,fn] of listeners)el.addEventListener(event,fn,{capture:true,passive:true});
  const observe=()=>{
    if(sound.ctx&&!observe.bound){
      observe.bound=sound.ctx;
      sound.ctx.addEventListener('statechange',()=>{
        if(!visible()||sound.muted)return;
        if(sound.ctx.state==='running'){needsTouch=false;score();}
        else if(sound.ctx.state==='interrupted'||sound.ctx.state==='suspended'){needsTouch=true;recover();}
      });
    }
    recover(true);
  };
  sound.wakeMobile=observe;
}
