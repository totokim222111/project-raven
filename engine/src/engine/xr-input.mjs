import {stickVector} from './bindings.mjs';

// Index 7 is profile-specific. Button 6 on Touch is the thumb rest.
const leftMenuProfiles=new Set(['oculus-touch-v3','meta-quest-touch-plus','oculus-touch-v2','oculus-touch','valve-index','htc-vive']);
const fresh=()=>({fire:[false,false,false,false],x:0,z:0,aimX:0,aimY:0,fly:false,menu:[],actions:[]});
const down=(hand,index)=>!!(hand&&(hand.buttons&(1<<index)));
const pressed=(hand,index)=>down(hand,index)&&!(hand.previous&(1<<index));

// SteamVR OpenXR attaches synthetic XRHand skeletons (`source.hand`) to physical Touch/Index
// controllers whenever hand-tracking is active. Real controllers always expose >=2 axes or >=2 buttons,
// whereas bare-hand tracking has no gamepad or only a single pinch select button with 0 axes.
export function isControllerSource(source){
  const g=source?.gamepad;
  if(!g)return false;
  if(!source.hand)return true;
  return (g.axes?.length??0)>=2||(g.buttons?.length??0)>=2;
}

function readStick(axes){
  const len=axes?.length??0;
  if(len>=4){
    const [tx,ty]=stickVector(axes[2],axes[3],.14);
    if(tx||ty)return [tx,ty];
    return stickVector(axes[0],axes[1],.14);
  }
  if(len>=2)return stickVector(axes[0],axes[1],.14);
  return [0,0];
}

function readHand(source,last,nativeBits=0){
  if(!source)return null;
  const g=source.gamepad;
  const [x,y]=readStick(g?.axes);
  let raw=nativeBits;
  const buttons=g?.buttons??[];
  for(let i=0;i<Math.min(buttons.length,8);i++){
    const b=buttons[i];
    if(b?.pressed||(i<=1&&(b?.value??0)>=.55))raw|=1<<i;
  }
  // A held button or tilted stick when a hand connects, the menu closes or focus
  // returns belongs to the previous context. Arm each input on its own release.
  const state=last?.source===source?last:{source,blocked:raw,blockAxis:true,buttons:0};
  state.blocked&=raw;
  if(Math.hypot(x,y)<.22)state.blockAxis=false;
  state.previous=state.buttons;
  state.buttons=raw&~state.blocked;
  state.x=state.blockAxis?0:x;state.y=state.blockAxis?0:y;
  return state;
}

export class XRControls{
  constructor(){
    this.boundSession=null;
    this.nativeBits={left:0,right:0};
    this.onSelectStart=e=>this.setNativeBit(e.inputSource,1,true);
    this.onSelectEnd=e=>this.setNativeBit(e.inputSource,1,false);
    this.onSqueezeStart=e=>this.setNativeBit(e.inputSource,2,true);
    this.onSqueezeEnd=e=>this.setNativeBit(e.inputSource,2,false);
    this.reset();
  }
  setNativeBit(source,bit,on){
    const side=source?.handedness;
    if(side!=='left'&&side!=='right')return;
    if(on)this.nativeBits[side]|=bit;else this.nativeBits[side]&=~bit;
  }
  bindSession(session){
    if(this.boundSession===session)return;
    const events=[['selectstart',this.onSelectStart],['selectend',this.onSelectEnd],
      ['squeezestart',this.onSqueezeStart],['squeezeend',this.onSqueezeEnd]];
    if(this.boundSession?.removeEventListener){
      for(const [type,fn] of events)this.boundSession.removeEventListener(type,fn);
    }
    this.boundSession=session||null;
    this.nativeBits.left=this.nativeBits.right=0;
    if(session?.addEventListener){
      for(const [type,fn] of events)session.addEventListener(type,fn);
    }
  }
  reset(){
    this.left=this.right=null;this.single=null;this.chord=false;
    this.active=null;
    this.menuAxisReady=this.switchReady=true;
    if(this.nativeBits){this.nativeBits.left=this.nativeBits.right=0;}
  }
  buttonReadout(){
    const list=hand=>Array.from(hand?.source.gamepad.buttons??[])
      .flatMap((button,index)=>button?.pressed||(index<=1&&(button?.value??0)>=.55)?[index]:[]).join('·')||'—';
    return '입력 확인  L '+list(this.left)+'  R '+list(this.right);
  }
  controllerSummary(session){
    const sources=Array.from(session?.inputSources??[]);
    if(!sources.length)return '컨트롤러 미감지 (0)';
    const parts=[];
    for(const s of sources){
      const side=s.handedness==='left'?'L':s.handedness==='right'?'R':'?';
      const g=s.gamepad;
      parts.push(`${side}:${g?`${g.axes?.length??0}a/${g.buttons?.length??0}b`:'no-pad'}${s.hand?'+hand':''}`);
    }
    return `입력(${sources.length}) ${parts.join(' ')}`;
  }
  poll(session,active,hard,now,scanner=false,interaction=scanner){
    const frame=fresh();
    this.bindSession(session);
    if(session.visibilityState&&session.visibilityState!=='visible'){this.reset();return frame;}
    let l=null,r=null;
    for(const source of session.inputSources){
      if(!isControllerSource(source))continue;
      if(source.handedness==='left')l=source;
      if(source.handedness==='right')r=source;
    }
    if(this.active!==active){this.reset();this.active=active;}
    if(this.single&&this[this.single.hand]?.source!==(this.single.hand==='left'?l:r))this.single=null;
    const left=this.left=readHand(l,this.left,this.nativeBits.left),right=this.right=readHand(r,this.right,this.nativeBits.right);
    const lx=left?.x??0,ly=left?.y??0,rx=right?.x??0,ry=right?.y??0;
    const nativeMenu=pressed(left,7)&&l.gamepad.mapping==='xr-standard'&&l.profiles?.some(profile=>leftMenuProfiles.has(profile));
    const both=down(left,3)&&down(right,3),newChord=both&&!this.chord;
    if(both)this.chord=true;
    if(!down(left,3)&&!down(right,3))this.chord=false;
    if(nativeMenu||newChord){
      this.single=null;frame.menu.push('pause');return frame;
    }
    if(!this.chord){
      if(pressed(left,3))this.single={hand:'left',at:now,active};
      else if(pressed(right,3))this.single={hand:'right',at:now,active};
      const single=this.single;
      if(single&&(!down(this[single.hand],3)||(active&&now-single.at>=65))){
        const isLeft=single.hand==='left';
        if(single.active===active){
          if(active)frame.actions.push([isLeft?'ab':'lock',1]);
          else frame.menu.push(isLeft?'upgrade':'specs');
        }
        this.single=null;
      }
    }
    if(active){
      frame.x=lx;frame.z=-ly;frame.aimX=rx;frame.aimY=ry;frame.fly=down(right,4);
      frame.fire[0]=down(right,0);frame.fire[1]=down(left,0);
      frame.fire[2]=down(right,1);frame.fire[3]=down(left,1);
      frame.interactHeld=interaction&&down(left,4);
      if(scanner&&pressed(left,4))frame.actions.push(['scan',1]);
      if(pressed(left,5))frame.actions.push(['repair',1]);
      if(pressed(right,5))frame.actions.push(['qb',1]);
      const tilt=Math.max(Math.abs(rx),Math.abs(ry));
      if(tilt<.28)this.switchReady=true;
      if(hard&&this.switchReady&&tilt>.72){
        frame.actions.push(Math.abs(rx)>=Math.abs(ry)?['cycle',Math.sign(rx)]:['cyclePitch',-Math.sign(ry)]);
        this.switchReady=false;
      }
      return frame;
    }
    frame.x=lx;frame.z=-ly;frame.aimX=rx;frame.aimY=ry;
    if(pressed(left,4))frame.menu.push('prev');
    if(pressed(left,5))frame.menu.push('next');
    if(pressed(right,5))frame.menu.push('back');
    if(pressed(right,4))frame.menu.push('settings');
    if(pressed(left,1))frame.menu.push('cancel');
    if(pressed(right,0)||pressed(left,0)){frame.confirmHand=pressed(right,0)?'right':'left';frame.menu.push('confirm');}
    const tilt=Math.max(Math.abs(lx),Math.abs(ly));
    if(tilt<.28)this.menuAxisReady=true;
    if(this.menuAxisReady&&tilt>.64){
      frame.menu.push(Math.abs(lx)>Math.abs(ly)?(lx<0?'left':'right'):(ly<0?'up':'down'));
      this.menuAxisReady=false;
    }
    return frame;
  }
}
