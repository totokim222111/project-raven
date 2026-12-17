import {stickVector} from './bindings.mjs';

// Index 7 is profile-specific. Button 6 on Touch is the thumb rest.
const leftMenuProfiles=new Set(['oculus-touch-v3','meta-quest-touch-plus']);
export const xrMenuHoldMs=600;
const fresh=()=>({fire:[false,false,false,false],x:0,z:0,aimX:0,aimY:0,fly:false,menu:[],actions:[]});
const down=(hand,index)=>!!(hand&&(hand.buttons&(1<<index)));
const pressed=(hand,index)=>down(hand,index)&&!(hand.previous&(1<<index));

function readHand(source,last){
  if(!source)return null;
  const g=source.gamepad,axis=g.axes.length>=4?2:0;
  const [x,y]=stickVector(g.axes[axis],g.axes[axis+1],.14);
  let raw=0;
  for(let i=0;i<Math.min(g.buttons.length,8);i++)if(g.buttons[i]?.pressed)raw|=1<<i;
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
  constructor(){this.reset();}
  reset(){
    this.left=this.right=null;this.yAt=null;this.single=null;this.chord=false;
    this.menuAxisReady=this.switchReady=true;
  }
  poll(session,active,hard,now){
    const frame=fresh();
    if(session.visibilityState&&session.visibilityState!=='visible'){this.reset();return frame;}
    let l=null,r=null;
    for(const source of session.inputSources){
      if(!source.gamepad||source.hand)continue;
      if(source.handedness==='left')l=source;
      if(source.handedness==='right')r=source;
    }
    if(this.left?.source!==l)this.yAt=null;
    if(this.single&&this[this.single.hand]?.source!==(this.single.hand==='left'?l:r))this.single=null;
    const left=this.left=readHand(l,this.left),right=this.right=readHand(r,this.right);
    const lx=left?.x??0,ly=left?.y??0,rx=right?.x??0,ry=right?.y??0;
    const nativeMenu=pressed(left,7)&&l.gamepad.mapping==='xr-standard'&&leftMenuProfiles.has(l.profiles?.[0]);
    if(pressed(left,5))this.yAt=now;
    const longY=this.yAt!==null&&now-this.yAt>=xrMenuHoldMs;
    const shortY=this.yAt!==null&&!longY&&!down(left,5);
    if(longY||shortY)this.yAt=null;
    const both=down(left,3)&&down(right,3),newChord=both&&!this.chord;
    if(both)this.chord=true;
    if(!down(left,3)&&!down(right,3))this.chord=false;
    if(nativeMenu||longY||newChord){
      this.yAt=null;this.single=null;frame.menu.push('pause');return frame;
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
      if(pressed(left,4))frame.actions.push(['repair',1]);
      if(shortY)frame.actions.push(['boost',1]);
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
    if(shortY)frame.menu.push('next');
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
