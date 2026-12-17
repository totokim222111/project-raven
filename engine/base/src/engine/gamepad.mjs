import {stickVector} from './bindings.mjs';

export class StandardPad{
  constructor(){this.reset();}
  reset(){
    this.index=null;this.prev=[];this.blocked=new Set();this.menuAxis='';this.switchReady=true;
    this.move=[0,0];this.look=[0,0];this.held=new Set();this.axisBlock=[false,false];
  }
  suppress(){
    this.prev.forEach((down,i)=>{if(down)this.blocked.add(i);});
    this.held.clear();this.switchReady=false;
    this.axisBlock=[Math.hypot(...this.move)>.25,Math.hypot(...this.look)>.25];
  }
  poll(pads,bindings,active,hard){
    const result={edges:[],menu:[],newButtons:[],used:false,disconnected:false};
    const standard=Array.from(pads||[]).filter(p=>p?.connected!==false&&p?.mapping==='standard');
    const pad=standard.find(p=>p.index===this.index)||standard[0];
    if(!pad){result.disconnected=this.index!==null;if(result.disconnected)this.reset();return result;}
    if(this.index!==pad.index){this.reset();this.index=pad.index;}
    const pressed=Array.from(pad.buttons,b=>b?.pressed===true||b?.value>.5);
    const down=[];
    pressed.forEach((v,i)=>{
      if(!v)this.blocked.delete(i);
      if(v&&!this.prev[i]&&!this.blocked.has(i))down.push(i);
    });
    this.prev=pressed;
    this.move=stickVector(pad.axes[0],pad.axes[1]);this.look=stickVector(pad.axes[2],pad.axes[3]);
    for(const [i,vector] of [this.move,this.look].entries()){
      if(Math.hypot(...vector)<.23)this.axisBlock[i]=false;
      if(this.axisBlock[i])vector.fill(0);
    }
    const [x,y]=this.move,[rx,ry]=this.look;
    result.used=!!(down.length||Math.hypot(x,y)>.20||Math.hypot(rx,ry)>.20);
    result.newButtons=down;this.held.clear();
    if(active){
      for(const [name,button] of Object.entries(bindings)){
        if(button===null||this.blocked.has(button))continue;
        if(pressed[button])this.held.add(name);
        if(down.includes(button))result.edges.push([name,1]);
      }
      const tilt=Math.max(Math.abs(rx),Math.abs(ry));
      if(tilt<.28)this.switchReady=true;
      if(hard&&this.switchReady&&tilt>.71){
        result.edges.push(Math.abs(rx)>=Math.abs(ry)?['cycle',Math.sign(rx)]:['cyclePitch',-Math.sign(ry)]);this.switchReady=false;
      }
    }else{
      const buttons={0:'confirm',1:'back',9:'menu',12:'up',13:'down',14:'left',15:'right'};
      for(const i of down)if(buttons[i])result.menu.push(buttons[i]);
      const axis=Math.max(Math.abs(x),Math.abs(y))>.65?(Math.abs(x)>Math.abs(y)?(x>0?'right':'left'):(y>0?'down':'up')):'';
      if(axis&&!this.menuAxis)result.menu.push(axis);
      if(axis||Math.max(Math.abs(x),Math.abs(y))<.27)this.menuAxis=axis;
    }
    return result;
  }
}
