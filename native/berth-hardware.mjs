// K-17 electromechanical equipment. The bright face is the interaction target
// in world space. A controller beam terminates on that face, also in stereo.
import * as T from 'three';
import {Plates,Lenses,stencil} from './tide-surface.mjs';
import {mount,leverAngle} from './vessel-support.mjs';
import {buildTender} from './deck-tender.mjs';
import {inspectAt} from './station-aim.mjs';
const {PI,sin,cos}=Math;
const iron=0x38444e,salt=0xb3b2a4,pitch=0x11191e,amber=0xf49337,ink=0x23303a,oxide=0x904b2b;
const white=0xd7dfdd,cyan=0x7be2fa,pass=0x79ffbb;
const ease=x=>{x=Math.min(1,Math.max(0,x));return x*x*(3-2*x);};
function machine(parent,env,o,compact,kit=null){
  const root=new T.Group();root.name='station/'+o.id;
  root.position.set(o.x,o.y-2,o.z);root.rotation.y=o.yaw??0;parent.add(root);
  const b=new Plates(),lens=new Lenses(),live=new Plates();
  b.box(0,.19,0,3.91,.44,2.46,pitch);
  b.box(0,.43,0,3.67,.18,2.29,oxide);
  b.box(0,.671,-.16,3.33,.44,1.838,iron);
  b.box(0,1.76,-.29,3.08,2.29,1.594,ink);
  b.box(0,2.28,.52,2.51,1.62,.44,pitch);
  b.box(0,2.21,.78,2.28,1.28,.13,0x0b1214);
  for(const side of [-1,1]){
    b.box(side*1.53,1.77,.64,.41,2.6,.522,salt);
    b.box(side*1.54,1.73,.937,.11,2.29,.099,iron);
    b.box(side*1.54,1.07,.991,.118,.44,.029,amber,1.76);
    b.box(side*1.53,2.63,1.041,.16,.29,.12,pitch);
    b.box(side*1.53,2.66,1.111,.073,.18,.06,cyan,2.97);
    b.box(side*1.59,1.8,-.611,.25,2.48,.517,iron);
    b.tube(side*1.21,1.12,.81,.089,1.3,pitch,6);
    b.box(side*1.29,3.42,.72,.42,.19,.47,iron);
    if(!compact)for(let i=0;i<9;i++){
      b.box(side*1.614,1.18+i*.127,-.06,.218,.067,.44,pitch);
      b.box(side*.882,.66+i*.074,.885,.47,.034,.047,ink);
    }
  }
  b.box(0,3.12,-.039,3.51,.283,2.26,salt);
  b.box(0,3.327,-.031,3.88,.19,2.493,iron);
  b.box(0,3.057,1.106,2.32,.11,.071,white,2.9);
  b.box(0,1.39,.903,2.07,.32,.524,iron);
  b.box(0,1.42,1.174,1.493,.13,.063,0x080d12);
  b.box(0,1.139,.954,1.83,.113,.27,pitch);
  for(let i=-3;i<=3;i++)b.box(i*.243,.853,.776,.087,.37,.158,pitch);
  b.box(0,1.67,-1.15,2.75,1.99,.4,salt);
  b.box(0,1.77,-1.39,1.867,1.42,.115,pitch);
  for(let i=0;i<7;i++)b.box(0,1.18+.18*i,-1.45,1.687,.062,.147,iron);
  b.tube(-1.41,3.72,-.65,.205,.64,pitch,8);
  b.tube(-1.41,4.02,-.65,.17,.35,amber,8,3.97);
  lens.add(-1.41,4.11,-.513,amber,1.65,1.28);
  if(o.kind==='wheel'){
    for(const side of [-1,1]){
      b.box(side*1.27,.66,-.81,.313,1.22,1.29,oxide);
      b.tube(side*1.72,1.26,-1.41,.268,2.4,iron,8);
      b.tube(side*1.72,2.01,-1.41,.334,.492,salt,8);
    }
  }
  if(o.id==='mooring'){
    for(const s of [-1,1]){
      b.tube(s*2.43,.21,-1.19,.92,.57,iron,10);
      b.tube(s*2.43,1.25,-1.19,.53,1.48,oxide,10);
      b.tube(s*2.43,2.03,-1.19,.76,.207,salt,10);
      for(let k=0;k<6;k++)b.tube(s*2.43,.73+k*.175,-1.19,.65,.131,pitch,10);
    }
  }
  const housing=b.mesh(root,env.alloy,'interlock housing');
  if(kit){
    kit.upgrade(root,housing,'kiosk_terminal',{name:'kiosk-terminal-kit',fixed:true});
    if(o.id==='mooring'){
      for(const s of [-1,1])kit.add('capstan_winch',s*2.43,0,-1.19,{parent:root});
    }
  }
  lens.mesh(root,env,true);
  const screen=stencil(root,o.id==='ticket'?'발권　1':o.id==='mooring'?'계류':o.legend??'인수',0,2.276,.86,2.078,.786,
    {tone:'#ffc45c',plate:'#080e12',glow:2.53});
  const ok=stencil(root,o.readout??(o.id==='ticket'?'03:16':'✓'),0,2.276,.865,2.078,.786,
    {tone:'#8ce6cb',plate:'#080e12',glow:2.39});
  ok.visible=false;
  for(const s of [-1,1]){
    live.box(s*1.12,2.293,.899,.044,1.139,.067,amber,3.87);
    live.box(s*.9,2.876,.899,.494,.053,.067,amber,3.87);
    live.box(s*.9,1.739,.899,.494,.053,.067,amber,3.87);
  }
  const edges=live.mesh(root,env.alloy,'active border');
  const arm=new Plates();
  arm.box(0,0,.32,.97,.021,.67,white);
  for(let i=0;i<9;i++)arm.box((i-4)*.071,.016,.49,.023+.01*(i%3),.01,.186,pitch);
  const paper=arm.mesh(root,env.alloy,'issued ticket');paper.position.set(0,1.421,1.237);paper.visible=false;
  const lever=new Plates();
  for(const s of [-1,1])lever.box(s*.381,.196,.0,.089,.483,.098,salt);
  lever.box(0,.497,0,1.064,.207,.227,oxide);
  if(o.kind==='wheel'){
    for(let i=0;i<18;i++){
      const angle=i*PI/9,next=angle+PI/9;
      lever.beam(cos(angle)*.697,sin(angle)*.697,.39,cos(next)*.697,sin(next)*.697,.39,.112,amber);
      if(i%6===0)lever.beam(0,0,.307,cos(angle)*.697,sin(angle)*.697,.395,.091,oxide);
    }
    lever.box(0,0,.244,.241,.241,.58,iron);
    lever.box(.682,0,.533,.095,.112,.364,ink);
  }
  const handle=lever.mesh(root,env.alloy,'clutch');handle.position.set(0,1.042,1.321);handle.visible=o.id!=='ticket'&&o.kind!=='gauge';
  if(handle.visible)mount(handle,'clutch-'+o.id);
  return (time,s,active)=>{
    const used=s.used[o.id]!=null,age=used?time-s.used[o.id]:0;
    edges.visible=active&&!used;ok.visible=used;screen.visible=!used;
    if(o.id==='ticket'){
      paper.visible=used&&age<3.27;
      paper.scale.z=ease(age*2.17);paper.rotation.x=.264*sin(age*1.2);
      paper.position.y=1.421+ease((age-2.59)*1.5)*.79;
    }else if(o.kind==='wheel')handle.rotation.z=leverAngle(o,s);
    else handle.rotation.x=leverAngle(o,s);
  };
}
function weighbridge(parent,env,o){
  const root=new T.Group();parent.add(root);root.position.set(o.x,o.y,o.z);root.name='weighbridge';
  const b=new Plates(),hot=new Lenses();
  b.box(0,-.114,0,o.w,.289,o.d,iron);
  for(const sign of [-1,1]){
    b.box(sign*(o.w*.5-.34),.057,0,.68,.05,o.d,0xd2832f);
    b.box(sign*2.14,.051,0,2.14,.057,o.d,ink);
    for(let i=0;i<26;i++){
      const z=(i-12.5)*o.d/26;
      b.box(sign*(o.w*.5-.34),.096,z,.685,.039,.28,pitch,0,.56);
      b.box(sign*2.14,.099,z,2.08,.073,.119,iron);
    }
    for(const z of [-o.d/2+.25,o.d/2-.25]){
      b.box(sign*(o.w*.5+.39),.888,z,.73,2.13,.8,oxide);
      b.box(sign*(o.w*.5+.39),2.03,z,.42,.23,.42,amber,4.2);
      hot.add(sign*(o.w*.5+.39),2.13,z,amber,2.1);
    }
  }
  const z=-o.d/2-1.35;
  for(const side of [-1,1]){
    b.box(side*2.07,2.97,z,.78,6.4,1.06,iron);
    b.box(side*2.07,1.08,z,1.39,2.57,1.47,oxide);
  }
  b.box(0,5.43,z,6.05,5.79,1.33,iron);
  b.box(0,5.43,z+.69,5.61,5.29,.106,pitch);
  b.box(0,8.46,z+.42,6.32,.26,2.13,salt);
  b.box(0,8.22,z+1.53,3.26,.15,.17,white,3.8);
  for(let k=0;k<=28;k++){
    const q=-1.14+k*2.28/28;
    const a=k%4?2.31:2.056,h=2.5;
    b.beam(a*sin(q),4.13+a*cos(q),z+.817,h*sin(q),4.13+h*cos(q),z+.817,k%4?.061:.135,k===28?0xff4220:salt,1.36);
  }
  for(const side of [-1,1]){
    const x=side*2.82;
    b.box(x,5.38,z+.79,.26,5.26,.47,ink);
    b.box(x,5.38,z+1.04,.12,4.64,.086,oxide);
    b.beam(x,7.17,z+.58,x,8.41,z+1.38,.22,iron);
    for(let j=0;j<4;j++)b.box(x,3.24+1.43*j,z+1.12,.19,.15,.11,salt);
  }
  b.box(0,3.23,z+.81,4.63,.16,.38,iron);
  b.box(0,4.13,z+.8,.511,.47,.25,salt);
  b.box(0,4.13,z+.975,.31,.31,.17,oxide);
  hot.add(0,8.09,z+1.57,white,2.57,1.2);
  b.mesh(root,env.alloy,'hopper scale');hot.mesh(root,env,true);
  stencil(root,o.scale?'P–59':'P–58',0,7.41,z+.8,3.13,.746,{glow:1.94,plate:null});
  stencil(root,'0　　　　1',0,3.88,z+.88,5,.698,{tone:'#e0eeea',glow:1.41,plate:null});
  const n=new Plates();
  n.box(0,1.04,0,.106,2.24,.146,0xff6030,3.72);
  const needle=n.mesh(root,env.alloy,'indicator');needle.position.set(0,4.13,z+.97);
  return (time,s)=>{
    const high=s.used[o.id]!=null,t=high?time-s.used[o.id]:0;
    const reading=high?1:s.step?.site===o?Math.min(1,s.siteAge/1.48):0;
    const force=o.scale?1-reading:reading;
    // P-58 retains its reading. The opposite instrument discharges.
    const settle=high?.093*Math.sin(t*19)*Math.exp(-t*3.76):0;
    needle.rotation.z=1.14-force*2.28+(o.scale?settle:-settle);
  };
}
export function stationSet(parent,env,plan,compact,kit=null){
  const slots=[];
  for(const o of plan.sites)if(!o.passive)slots.push([o,o.carrier?buildTender(parent,env,o,compact):o.id==='scale'||o.scale?weighbridge(parent,env,o):machine(parent,env,o,compact,kit)]);
  const pointer=inspectAt(parent,plan);
  return (run,view)=>{
    const s=run.route;
    if(!s)return;
    const targets=s.step?.choices?.(s);
    for(const [o,tick] of slots)tick(run.time,s,s.step?.site===o||targets?.includes(o)||o===plan.optional);
    pointer(run,view);
  };
}
