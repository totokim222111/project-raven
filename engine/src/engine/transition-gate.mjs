// XR-TRANSITION: one shutter for every scene change in the headset.
// fade out (0.35 s) -> shutter (navy; a sortie load shows the still loading tunnel and the card, coming up from the
// navy over 0.2 s) -> heavy preparation -> settle (12 consecutive frames within 1.5x the usual interval)
// -> the tunnel goes back to navy (0.2 s) -> fade in (0.5 s).
// While the shutter covers the eyes, the world, the launch sequence and the result bay are not drawn.
export const fadeOutSeconds=.35,fadeInSeconds=.5,shutterFadeSeconds=.2,settleFrames=12,settleRatio=1.5,holdFrames=2,gateTimeoutSeconds=30;

export class TransitionGate{
  // `activity()` returns the time of the last preparation step; the 30 s limit counts time without progress.
  constructor({now=()=>performance.now(),timeout=gateTimeoutSeconds,activity=()=>0}={}){
    this.now=now;this.timeout=timeout*1000;this.activity=activity;
    // `space`: the shutter shows the loading tunnel this frame (set by the presenter); `serial` counts shutters.
    this.space=false;this.serial=0;
    this.phase='idle';this.amount=0;this.veilAmount=1;this.intervals=[];this.last=null;this.waiters=[];this.log=[];
  }
  // Navy veil over the shutter's own scene (1 navy, 0 tunnel and card fully shown).
  get veil(){return this.veilAmount;}
  // The scene shown during 'out' and 'in' carries this shade (0 clear, 1 covered).
  get shade(){return this.amount;}
  // Shutter phases: draw the shutter only ('dim' is the veil closing before the destination fades in).
  get covering(){return this.phase==='shut'||this.phase==='settle'||this.phase==='dim';}
  get active(){return this.phase!=='idle';}
  // Usual frame interval: median of recent intervals outside transitions, floored at the target rate.
  period(rate=72){
    const floor=1000/(rate||72),list=this.intervals.slice().sort((a,b)=>a-b);
    return Math.max(floor,list.length>=8?list[list.length>>1]:floor);
  }
  enter(phase){
    this.phase=phase;this.log.push([phase,this.now()]);
    if(this.log.length>40)this.log.shift();
  }
  wait(kind){
    return new Promise((resolve,reject)=>this.waiters.push({kind,resolve,reject}));
  }
  settleWaiters(kind,value){
    const keep=[];
    for(const w of this.waiters)if(w.kind===kind)w.resolve(value);else keep.push(w);
    this.waiters=keep;
  }
  // Begin a transition. `immediate` (flat screens, a session that starts in the shutter) skips the fade.
  close({immediate=false}={}){
    // A transition asked for while the veil closes stays behind the shutter: the earlier opening is released.
    if(this.phase==='dim'){this.settleWaiters('open');this.enterShut(this.veilAmount);return Promise.resolve();}
    if(this.covering)return Promise.resolve();
    this.serial++;this.space=false;
    // A new transition interrupting a fade-in releases whoever waited for that opening.
    if(this.phase==='in')this.settleWaiters('open');
    this.since=this.now();this.deadline=true;this.failure=null;
    if(immediate){this.amount=1;this.enterShut(1);return Promise.resolve();}
    if(this.phase!=='out'){this.startAmount=this.phase==='in'?this.amount:0;this.started=this.now();this.enter('out');}
    return this.wait('shut');
  }
  // Resolve once the shutter has shown `settleFrames` consecutive frames within the usual interval.
  settle(rate=72){
    if(!this.covering)return Promise.resolve();
    // Without idle samples of this display (a session that opened straight into the shutter) the
    // usual interval is taken from the shutter's own frames once a dozen have been seen.
    this.enter('settle');this.streak=0;this.seen=[];this.rate=rate;
    this.settleLimit=this.intervals.length>=8?settleRatio*this.period(rate):null;
    return this.wait('settled');
  }
  // A new display (session start or end) has its own rate.
  resetBaseline(){this.intervals.length=0;this.last=null;}
  // The shutter starts at full veil (navy) and clears; `from` continues a veil that was already part-way.
  enterShut(from=1){
    this.enter('shut');this.veilAmount=from;this.shutStart=this.now()-(1-from)*shutterFadeSeconds*1000;
  }
  // Open the shutter: close the veil back to navy, hold the destination covered for two frames (its first draws),
  // then fade in.
  reveal(){
    if(this.covering&&this.veilAmount<1){
      this.enter('dim');this.dimFrom=this.veilAmount;this.dimStart=this.now();
      return this.wait('open');
    }
    if(this.phase==='idle'){this.amount=1;}
    this.openIn();
    return this.wait('open');
  }
  openIn(){this.veilAmount=1;this.held=0;this.enter('in');this.amount=1;this.inStart=null;}
  // Leave immediately (errors, a session that ended). Pending waits reject.
  abort(error=new Error('Transition aborted')){
    const pending=this.waiters;this.waiters=[];
    this.amount=0;this.enter('idle');this.deadline=null;
    for(const w of pending)w.reject(error);
  }
  // Called once per presented frame (or animation frame on flat screens).
  frame(stamp=this.now()){
    const interval=this.last==null?null:stamp-this.last;this.last=stamp;
    if(this.phase==='idle'){
      if(interval!=null&&interval>0&&interval<250){this.intervals.push(interval);if(this.intervals.length>90)this.intervals.shift();}
      return;
    }
    const t=this.now();
    if(this.deadline&&this.phase!=='in'&&t-Math.max(this.since,this.activity()||0)>this.timeout){
      const error=new Error('Transition timed out after '+this.timeout/1000+' s');
      this.failure=error;this.abort(error);return;
    }
    if(this.phase==='out'){
      const k=Math.min(1,(t-this.started)/(fadeOutSeconds*1000));
      this.amount=this.startAmount+(1-this.startAmount)*k;
      if(k>=1){this.amount=1;this.enterShut(1);this.settleWaiters('shut');}
    }else if(this.phase==='dim'){
      const k=Math.min(1,(t-this.dimStart)/(shutterFadeSeconds*1000));
      this.veilAmount=this.dimFrom+(1-this.dimFrom)*k;
      if(k>=1)this.openIn();
      return;
    }
    // The veil clears from the frame the tunnel first shows; a shutter without it stays navy.
    if(this.phase==='shut'||this.phase==='settle'){
      if(!this.space){this.veilAmount=1;this.shutStart=t;}
      else this.veilAmount=Math.max(0,1-(t-this.shutStart)/(shutterFadeSeconds*1000));
    }
    if(this.phase==='settle'){
      if(interval==null)return;
      if(this.settleLimit==null){
        this.seen.push(interval);
        if(this.seen.length<settleFrames)return;
        const sorted=this.seen.slice().sort((a,b)=>a-b);
        this.settleLimit=settleRatio*Math.max(1000/(this.rate||72),sorted[sorted.length>>1]);
        this.streak=0;
        for(const value of this.seen)this.streak=value<=this.settleLimit?this.streak+1:0;
      }else if(interval<=this.settleLimit)this.streak++;else this.streak=0;
      if(this.streak>=settleFrames)this.settleWaiters('settled');
    }else if(this.phase==='in'){
      if(this.held<holdFrames){this.held++;this.amount=1;return;}
      this.inStart??=t;
      const k=Math.min(1,(t-this.inStart)/(fadeInSeconds*1000));
      this.amount=1-k;
      if(k>=1){this.amount=0;this.deadline=null;this.enter('idle');this.settleWaiters('open');}
    }
  }
}
