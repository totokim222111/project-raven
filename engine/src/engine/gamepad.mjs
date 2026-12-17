import {stickVector} from './bindings.mjs';

// The rest of the game only sees standard physical positions. Never feed
// xr-standard hand controls, pedals or a lone virtual stick to this path.
const sony=/dual[\s-]?(shock|sense)|playstation|\bps[345]\b|\b054c\b|wireless controller(?!.*(?:xbox|switch))/i;
const vendor=/xbox|xinput|045e|x-box/i;
const nintendo=/nintendo|joy-con|switch pro|057e/i;
const menus={0:'confirm',1:'back',2:'detail',3:'option',4:'section-',5:'section+',6:'group-',7:'group+',8:'view',9:'menu',10:'previousControl',11:'nextControl',12:'up',13:'down',14:'left',15:'right'};
export function padLayout(p){
  if(!p||p.connected===false||p.mapping&&p.mapping!=='standard')return null;
  const id=p.id??'',a=p.axes?.length??0,b=p.buttons?.length??0;
  const family=vendor.test(id)?'xbox':nintendo.test(id)?'switch':sony.test(id)?'ps':'xbox';
  if(p.mapping==='standard')return {family,map:'standard'};
  if(a<4||b<10||/wheel|pedal|throttle|flight stick|steering|joystick|hotas/i.test(id))return null;
  // Windows raw HID reports use a separate hat and nonstandard right Y.
  if(family==='ps'&&a>=6&&b>=12&&(a>=10||b<16))return {family,map:'dual'};
  if(vendor.test(id)&&a>=5&&b===10)return {family,map:'combined'};
  if(b>=16)return {family,map:'standard'};
  if(a>=10&&b>=12)return {family,map:'direct'};
  if(b>=12)return {family,map:a>=6?'dualHat':'standard'};
  return null;
}
function button(b,held=false){
  const n=typeof b==='number'?b:b?.value;
  return b===true||b?.pressed===true||n>(held?.21:.39);
}
function axisDpad(keys,x,y){
  keys[12]=y<-.54;keys[13]=y>.54;keys[14]=x<-.54;keys[15]=x>.54;
}
function hat(keys,n){
  if(!Number.isFinite(n)||n< -1.02||n>1.02||Math.abs(n)<.065)return;
  const i=Math.round(3.5*(1+n));
  axisDpad(keys,Math.sin(i*Math.PI/4),-Math.cos(i*Math.PI/4));
}
function sample(p,prior){
  const layout=prior&&prior.padId===p.id&&prior.mapping===p.mapping?prior.layout:padLayout(p);
  if(!layout||p.connected===false)return;
  const {map}=layout,a=p.axes??[],b=p.buttons??[];
  const prev=prior?.layout===layout?prior.keys:[];
  const keys=new Array(16);
  for(let i=0;i<16;i++)keys[i]=button(b[i],prev[i]);
  let rx=a[2],ry=a[3];
  if(map!=='standard'){
    keys.fill(false,12);
    if(map==='combined'){
      rx=a[3];ry=a[4];
      keys[6]=a[2]>.38;keys[7]=a[2]<-.38;
      for(let i=8;i<=11;i++)keys[i]=button(b[i-2]);
    }else if(map==='dual'||map==='direct'){
      [keys[0],keys[1],keys[2]]=[keys[1],keys[2],keys[0]];
      ry=a[5];
      if(map==='dual'){
        // Digital contacts are also exposed by a number of USB adapters.
        keys[6]||=a[3]>(prev[6]?.04:.15);
        keys[7]||=a[4]>(prev[7]?.04:.15);
      }
    }
    if(a.length>=10)hat(keys,a[9]);
    else if(a.length>=8)axisDpad(keys,a[6],a[7]);
    else if(map==='dualHat')axisDpad(keys,a[4],a[5]);
  }
  const move=stickVector(a[0],a[1],.17),look=stickVector(rx,ry,.155);
  const tilt=Math.max(Math.hypot(...move),Math.hypot(...look));
  const down=keys.some((v,i)=>v&&!prev[i]);
  const score=down?3:tilt>.36&&!(prior?.tilt>.27)?2:0;
  return {padId:p.id,mapping:p.mapping,layout,index:p.index,keys,move,look,tilt,score,prev};
}

export class StandardPad{
  constructor(){this.devices=new Map();this.reset();}
  reset(){
    this.index=null;this.family=null;this.prev=[];this.blocked=new Set();this.menuAxis='';this.switchReady=true;
    this.move=[0,0];this.look=[0,0];this.held=new Set();this.axisBlock=[false,false];this.repeat=null;
  }
  suppress(){
    this.prev.forEach((down,i)=>{if(down)this.blocked.add(i);});
    this.held.clear();this.switchReady=false;this.repeat=null;
    this.axisBlock=[this.move,this.look].map((v,i)=>this.axisBlock[i]||Math.hypot(...v)>.25);
    this.move=[0,0];this.look=[0,0];
  }
  isDown(i){return !!this.prev[i]&&!this.blocked.has(i);}
  poll(pads,bindings,active,hard,now=performance.now()){
    const result={edges:[],menu:[],newButtons:[],used:false,disconnected:false,connected:false};
    // Poll every slot, including pads beyond a null first slot. A resting
    // controller never takes ownership from the last deliberate input.
    const devices=new Map();
    let pad,owner;
    for(const p of pads??[]){
      if(!p||p.connected===false)continue;
      const prior=this.devices.get(p.index),frame=sample(p,prior);
      if(!frame)continue;
      devices.set(p.index,frame);
      if(p.index===this.index&&prior?.layout===frame.layout)owner=frame;
      if(!pad||frame.score>pad.score||frame===owner&&frame.score===pad.score)pad=frame;
    }
    this.devices=devices;
    result.connected=devices.size>0;
    if(this.index!==null&&!owner){
      result.disconnected=true;this.reset();
      if(active)return result;
    }
    if(!pad)return result;
    if(owner&&(!pad.score||owner.score>=pad.score))pad=owner;
    if(this.index!==pad.index){
      this.reset();this.index=pad.index;this.family=pad.layout.family;
      this.prev=pad.prev;
      // A handover must not replay an already held trigger or confirm.
      this.prev.forEach((v,i)=>{if(v)this.blocked.add(i);});
    }
    const pressed=pad.keys;
    const down=[];
    pressed.forEach((v,i)=>{
      if(!v)this.blocked.delete(i);
      if(v&&!this.prev[i]&&!this.blocked.has(i))down.push(i);
    });
    this.prev=pressed;
    this.move=pad.move;this.look=pad.look;
    for(const [i,vector] of [this.move,this.look].entries()){
      if(Math.hypot(...vector)<.23)this.axisBlock[i]=false;
      if(this.axisBlock[i])vector.fill(0);
    }
    const [x,y]=this.move,[rx,ry]=this.look;
    result.used=!!(down.length||Math.hypot(x,y)>.2||Math.hypot(rx,ry)>.2);
    result.newButtons=down;this.held.clear();
    if(active){
      this.repeat=null;
      for(const [name,button] of Object.entries(bindings)){
        if(button==null||this.blocked.has(button))continue;
        if(pressed[button])this.held.add(name);
        if(down.includes(button))result.edges.push([name,1]);
      }
      const tilt=Math.max(Math.abs(rx),Math.abs(ry));
      if(tilt<.28)this.switchReady=true;
      if(hard&&this.switchReady&&tilt>.71){
        result.edges.push(Math.abs(rx)>=Math.abs(ry)?['cycle',Math.sign(rx)]:['cyclePitch',-Math.sign(ry)]);this.switchReady=false;
      }
    }else{
      for(const i of down)if(i<12&&menus[i])result.menu.push(menus[i]);
      const direct=[12,13,14,15].find(i=>this.isDown(i));
      const axis=direct!=null?menus[direct]:Math.max(Math.abs(x),Math.abs(y))>(this.menuAxis?.42:.64)?
        (Math.abs(x)>Math.abs(y)?(x>0?'right':'left'):(y>0?'down':'up')):'';
      if(axis&&!result.menu.length&&(axis!==this.menuAxis||now>=this.repeat)){
        result.menu.push(axis);
        this.repeat=now+(axis===this.menuAxis?123:412);
      }
      this.menuAxis=axis;
    }
    return result;
  }
}
