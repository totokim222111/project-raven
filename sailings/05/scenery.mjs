import * as T from 'three';
import {Plates,Lenses,stencil} from '../tide-surface.mjs';
import {farWharf} from '../tide-terminal.mjs';
import {mount} from '../vessel-support.mjs';
import {skipperTime,bellAngle,latchAngle,castOff,soundingWeight} from './mission.mjs';

const {PI,sin,cos}=Math;
const pitch=0x161e22,gum=0x283337,steel=0x424c52,data=0x677e86,ivory=0xc9bea8,copper=0xa96533,
  brick=0xa13d28,salt=0x7f7d6f,red=0xf3542c,beacon=0xffd597,teal=0x58e8ec;
const clamp=x=>Math.min(1,Math.max(0,x));
const ease=x=>{x=clamp(x);return x*x*(3-2*x);};
export function tideLight(){
  return {skyLight:new T.Vector3(.634,.392,.362),waterLight:new T.Vector3(.888,.354,.114),
    air:new T.Vector3(.187,.133,.109),sunDir:new T.Vector3(.431,.181,-.847).normalize(),fog:.00374,
    wet:.72,spot:new T.Vector3(14,9,-63),lantern:new T.Vector3(-13,8,-17),portLight:new T.Vector3(1.48,.637,.28)};
}
function bell(root,env,b,lights,low,o,k){
  const x=o.x,z=o.z-4,n=low?14:32,tint=[brick,0x2a6866,0xa47933][k];
  // Mooring socket, float, tapered daymark and a swinging bronze bell.
  b.tube(x,-.21,z,3.73,2.78,gum,n,0,3.39);
  b.tube(x,1.22,z,3.61,.68,steel,n);
  b.tube(x,2.037,z,3.28,1.51,tint,n,0,2.33);
  b.tube(x,2.81,z,2.38,.162,ivory,n);
  b.tube(x,3.06,z,2.06,.418,gum,n);
  for(let j=0;j<4;j++){
    const a=PI*.25+j*PI*.5,u=sin(a),v=cos(a);
    const dx=2.41*u,dz=2.41*v;
    b.beam(x+dx,2.68,z+dz,x+dx*.38,10.3,z+dz*.38,.335,tint);
    b.beam(x+dx*.83,4.44,z+dz*.83,x+dx*.34,10.48,z+dz*.34,.116,ivory);
    const hitchX=x+6.4*u,hitchZ=z+6.26*v;
    b.line(x+3.3*u,.77,z+3.3*v,hitchX,v<0?-3.67:.58,hitchZ,.088,.779,pitch,low?4:9);
    if(v>0){
      b.tube(hitchX,.34,hitchZ,.267,.71,steel,8);
      b.tube(hitchX,.672,hitchZ,.318,.128,copper,8);
    }
    if(!low)for(let m=0;m<5;m++)b.box(x+dx*(.954-.109*m),3.38+m*1.334,z+dz*(.954-.109*m),.4,.189,.4,salt);
  }
  b.tube(x,8.23,z,1.82,.47,tint,n);
  b.tube(x,9.3,z,1.28,1.82,ivory,n,0,.947);
  b.tube(x,10.34,z,1.164,.306,pitch,n);
  b.tube(x,10.95,z,.677,1.086,beacon,n,5.54);
  b.tube(x,11.56,z,.787,.285,steel,n,0,.311);
  lights.add(x,10.95,z+.69,beacon,4.43,3.6,true);
  // A three-piece daymark is readable from behind as well. Only the
  // hand control carries a word. The chain passes through to the clapper.
  b.box(x,4.256,z+1.74,3.431,1.104,.218,gum);
  for(let m=0;m<=k;m++)b.box(x+(m-.5*k)*.758,4.26,z+1.86,.422,.89,.058,ivory);
  b.line(x+.24,3.42,z+.48,x+.316,2.62,z+3.745,.047,.214,gum,low?3:11);
  for(const a of [-1,1]){
    b.beam(x+a*1.633,1.251,z+1.717,x+a*1.322,1.5,o.z,.168,steel);
    b.box(x+a*1.688,1.365,z+2.88,.161,.218,1.427,tint);
    if(!low){
      for(let m=0;m<4;m++){
        const y=3.39+1.068*m,d=(1.76-m*.131);
        b.beam(x+a*d,y,z+d,x+a*(d-.142),y+1.069,z-d+.16,.067,data);
      }
      b.line(x+a*1.231,8.362,z+1.19,x+a*1.849,3.012,z+1.92,.051,.731,pitch,8);
    }
  }
  for(let j=0;j<(low?8:21);j++){
    const a=j*PI*2/(low?8:21);
    b.tube(x+2.17*cos(a),2.964,z+2.17*sin(a),.083,.232,steel,5);
  }
  const p=new Plates();
  p.tube(0,-.439,0,.159,.889,pitch,8);
  p.tube(0,-.927,0,.722,.526,copper,n,0,.377);
  p.tube(0,-1.553,0,.814,.754,0xad8041,n,0,.719);
  p.tube(0,-2.145,0,1.172,.469,copper,n,0,.814);
  p.tube(0,-2.412,0,1.219,.152,0xb9945f,n);
  p.tube(0,-2.71,0,.208,.481,gum,8);
  const swing=p.mesh(root,env.alloy,'swinging bell');
  mount(swing,'buoy-'+o.id).position.set(x,8,z);
  return (s,t)=>{
    swing.rotation.z=bellAngle(o,k,s,t);
  };
}
function barge(b,l,o,low){
  const {x,z,w,d,h}=o;
  const span=w*.426;
  b.box(x,.674,z,w*.83,5.62,d*.932,0x643d2c,0,0,0,1.15);
  b.box(x,4.12,z,w*.979,3.15,d*.969,steel);
  b.box(x,5.78,z,w,.62,d,ivory);
  b.box(x,7,z-d*.263,w*.858,3.51,d*.378,0x72553f);
  b.box(x,h-.95,z-d*.263,w*.964,3.77,d*.284,salt);
  b.box(x,h-.446,z-d*.263,w*.99,1.22,d*.291,pitch);
  b.box(x,h+1.12,z-d*.263,w,.626,d*.31,steel);
  b.tube(x,h+4,z-d*.28,.337,8.88,gum,8);
  b.box(x,h+5,z-d*.28,6.79,.291,.329,data);
  b.tube(x,h+8.48,z-d*.28,.216,.477,red,8,7);
  l.add(x,h+8.79,z-d*.28,red,2.62,2.62,true);
  for(const sign of [-1,1]){
    const side=x+sign*span;
    b.line(x,h+7.91,z-d*.28,side,7.18,z+d*.453,.066,1.6,pitch,low?5:13);
    b.tube(x+sign*w*.277,7.54,z+d*.157,w*.174,3.648,data,low?9:26);
    b.tube(x+sign*w*.277,9.45,z+d*.157,w*.182,.341,steel,low?9:26);
    b.tube(x+sign*w*.277,9.8,z+d*.157,w*.111,.348,gum,low?9:26);
    b.box(side+sign*.064*w,4.61,z,.53,.46,d,gum);
    for(let k=-5;k<=5;k++){
      const pz=z+d*k/11.7;
      b.box(side,6.75,pz,.134,1.43,.131,steel);
      b.box(side+sign*.072*w,3.74,pz,.663,3.41,.99,gum);
      if(!low)b.box(x+k*w*.08,h-.46,z-d*.115,.931,.968,.153,k%4?0x31404a:beacon,k%4?0:2.48);
    }
    b.box(side,7.34,z,.135,.145,d*.88,ivory);
    b.box(side,6.66,z+d*.468,.34,.40,.34,beacon,5.4);l.add(side,6.66,z+d*.474,beacon,2.846);
  }
}

function pylon(b,l,o,low){
  const {x,z,h}=o;
  b.box(x,2.18,z,8.24,8.69,13.8,gum);
  for(const i of [-1,1])for(const j of [-1,1]){
    b.beam(x+i*3,5.24,z+j*5.95,x+i*1.59,h+3,z+j*2.447,1.13,steel);
    b.beam(x+i*3,5.24,z+j*5.95,x-i*1.434,h-.54,z+j*2.447,.433,data);
    b.beam(x+i*3,5.24,z+j*5.95,x+i*1.434,h-.54,z-j*2.447,.423,gum);
    b.box(x+i*2.469,.486*h,z+5.42*j,.751,3.329,.751,brick);
  }
  for(let j=0;j<3;j++){
    b.box(x,h-7*j,z,7.91,.824,11.43,j===2?steel:copper);
    if(!low)b.box(x,h-7*j-.527,z,6.422,.343,10.96,ivory);
  }
  b.box(x,h+2,z,4.94,2.43,6.31,pitch);
  b.box(x,h+2.3,z,5.16,.348,6.62,beacon,3.42);
  b.box(x,h+4,z,.36,3.31,.36,steel);
  b.box(x,h+5.824,z,.429,.404,.427,red,7);
  l.add(x,h+6.07,z+.222,red,4.34,3.712,true);
  if(x<0)for(let k=-1;k<=1;k++){
    b.line(x,h-.079,z+2.3*k,-x,h-.078,z+2.3*k,.127,3.878+1.18*k,pitch,low?12:28);
  }
}
function tenement(b,l,x,z,w,h,d,low,rng){
  const step=3.692,n=Math.ceil((h+2)/step);
  b.box(x,(h-3)*.5,z,w,h+3,d,0x655f57);
  b.box(x,h+.094,z,w+.5,.304,d+.61,gum);
  b.box(x-w*.26,h+.821,z,3.03,2.83,d*.411,steel);
  b.tube(x+w*.23,h+.932,z,1.67,1.931,data,8);
  for(let j=0;j<n-1;j++){
    const y=j*step+1.83;
    b.box(x,y+1.76,z+d*.5,w+.31,.217,1.413,data);
    b.box(x,y,z+d*.5,w-.59,2.83,.46,gum);
    for(let i=0;i<Math.floor(w/3.5);i++){
      const dx=x-w*.5+2.39+i*3.51,lit=rng()>.879;
      b.box(dx,y,z+d*.5+.24,2.411,1.85,.16,lit?beacon:pitch,lit?1.97:0);
      if(!low)b.box(dx,y,z+d*.5+.343,.128,1.95,.148,steel);
    }
    if(!low)b.box(x,y-.483,z+d*.5+.753,w,.113,.117,salt);
  }
  for(const side of [-1,1])b.box(x+side*w*.463,h*.5,z+d*.5+.41,.306,h,1.11,data);
  l.add(x,h,z+d*.52,red,2.14,1.562,true);
}
function threshold(root,env,b,l,site,low){
  const x=site.x,z=site.z;
  b.box(x,-.096,z,17.5,.277,5.31,steel);
  b.box(x,7.88,z-2.91,17.07,1.749,3.788,0x8c8376);
  b.box(x,8.85,z-2.91,17.861,.264,4.61,steel);
  for(const side of [-1,1]){
    const dx=x+side*5.742;
    b.box(dx,3.5,z-2.91,5.57,7.27,3.42,0x716a5d);
    b.box(dx,1.03,z-2.91,6,2.11,3.736,0x43454a);
    b.box(dx,4.78,z-1.21,3.787,2.856,.175,gum);
    for(let i=0;i<3;i++){
      b.box(dx+(i-1)*1.14,4.78,z-1.094,1.033,2.534,.153,pitch);
      b.box(dx+(i-1)*1.14,5.572,z-.999,.959,.608,.141,salt);
    }
    b.box(x+side*2.881,3.64,z-1.24,.446,7.319,.55,pitch);
    b.box(x+side*2.68,3.52,z-1.17,.151,6.989,.464,ivory);
    b.box(x+side*2.866,5.68,z-.86,.246,1.17,.221,beacon,4.12);
    l.add(x+side*2.87,5.72,z-.64,beacon,2.46,3.84);
    // A child's pair, unlike the scale of the service hatch.
    const xx=x+1.422+side*.316,zz=z-1.963+side*.047,n=low?9:18,d=side*.108;
    b.tube(xx,.731,zz,.203,1.026,0xc83f27,n,0,.249);
    b.tube(xx,1.225,zz,.258,.132,red,n);
    b.tube(xx,1.296,zz,.194,.011,pitch,n);
    b.tube(xx,1.079,zz,.249,.064,beacon,n,.56);
    b.box(xx+.19*d,.386,zz+.219,.421,.281,.731,0xbc3923,0,d);
    b.tube(xx+.52*d,.388,zz+.504,.211,.243,0xc93f26,n,0,.192);
    b.box(xx+.19*d,.246,zz+.211,.452,.113,.783,pitch,0,d);
    b.tube(xx+.52*d,.239,zz+.501,.232,.102,pitch,n);
    b.tube(xx,.238,zz,.231,.107,pitch,n);
    b.box(xx,.679,zz+.218,.136,.082,.026,ivory,1.07,d);
  }
  b.box(x+1.448,.116,z-1.772,1.595,.154,1.491,gum);
  b.box(x+1.443,.19,z-1.051,1.468,.045,.063,copper);
  // The entire front wall was cut out of its original building. Leave
  // pipes, a broken rain gutter, saw cuts and ferrules on both sides.
  b.box(x,7.19,z-1.147,5.463,.385,.694,pitch);
  b.box(x,8.929,z-1.037,18.03,.213,.482,gum);
  b.box(x,7.157,z-.48,6.718,.183,1.941,steel);
  b.box(x,7.163,z+.49,6.739,.282,.134,copper);
  for(const side of [-1,1]){
    const xx=x+side*7.81;
    b.tube(xx,4.56,z-.816,.173,8.846,steel,low?6:12);
    b.box(xx,1.21,z-.748,.611,1.342,.592,gum);
    b.beam(x+side*3.066,6.181,z-.98,x+side*3.066,7.174,z+.491,.12,pitch);
    b.box(x+side*5.82,3.217,z-.864,4.291,.127,.642,steel);
    b.box(x+side*5.82,2.914,z-.916,4.078,.226,.264,0x58483a);
    b.box(x+side*5.82,2.16,z-1,4.762,.083,.224,ivory);
    for(let j=0;j<5;j++){
      b.tube(xx,2.043+1.456*j,z-.816,.21,.163,data,6);
      b.box(x+side*(3.949+j*.912),6.682,z-.91,.513,.293,.297,gum);
      b.box(x+side*(3.949+j*.912),6.69,z-.757,.437,.179,.059,pitch);
    }
    if(low)continue;
    for(let j=0;j<8;j++){
      b.box(x+side*(3.647+j*.53),4.742,z-.783,.047,2.859,.051,data);
      b.box(x+side*8.587,.376+j*.948,z-2.54,.344,.432,.104,steel);
      b.line(x+side*8.664,1.926+j*.814,z-3.922,x+side*(9.35+sin(j*4)*.682),2.217+j*.732,z-3.71,.037,.153,gum,3);
    }
  }
  b.box(x-5.99,1.39,z-.896,1.071,1.42,.379,data);
  b.box(x-5.99,1.46,z-.68,.767,.478,.097,pitch);
  for(let i=-2;i<=2;i++)b.box(x-5.99+.121*i,1.49,z-.603,.071,.14,.069,ivory);
  for(let i=0;i<3;i++)b.line(x-6.32+i*.166,2.17,z-.69,x-7.78,.336,z-.611,.067,.784,gum,7);
  b.tube(x-7.79,10.331,z-1.556,.073,4.11,pitch,7);
  for(let i=0;i<5;i++)b.box(x-7.79,11.348+.176*i,z-1.556,1.426-.236*i,.045,.044,data,0,.278);
  b.line(x-7.79,10.866,z-1.556,x+7.83,9.133,z-1.373,.041,1.854,pitch,low?8:25);
  stencil(root,'0 0',x,7.844,z-.979,3.581,.934,{plate:null,tone:'#2e2826'});
  const hinge=new T.Group();hinge.name='gate leaf';root.add(hinge);
  mount(hinge,'latch').position.set(x-2.653,.066,z-.93);
  const d=new Plates();
  d.box(2.645,3.482,0,5.284,6.934,.19,0x8d2923);
  for(let i=0;i<4;i++)d.box(2.64,i*1.521+1.153,.122,4.522,1.376,.165,brick);
  d.box(2.61,2,.254,1.288,.584,.288,gum);
  d.tube(2.61,2,.518,.242,.461,copper,14);
  d.box(2.61,2,.716,.128,.218,.043,beacon,4.6);
  d.box(2.24,2,.802,.933,.083,.111,copper);
  d.box(1.87,1.937,.802,.083,.197,.122,ivory);
  for(let k=0;k<3;k++)d.box(.13,.79+k*2.69,.192,.238,.73,.234,pitch);
  d.box(1.589,5.798,.241,1.285,.306,.068,gum);
  d.box(1.589,5.798,.279,1.105,.152,.054,ivory);
  d.mesh(hinge,env.alloy,'key cylinder');
  return (s,t)=>{
    hinge.rotation.y=latchAngle(s,t);
  };
}


// Both sheaves straddle the path to the cut-out doorway. Leave the top
// open. Players arriving above a sheave must be able to land in the sling.
function bollards(root,env,b,l,low,ring,lock){
  const {x,z,top}=castOff;
  for(const sign of [-1,1]){
    const px=sign*42;
    for(const side of [-1,1]){
      const xx=px+side*7.19;
      b.box(xx,16.13,z,1.21,37.47,2.77,gum);
      b.box(xx,32.08,z,1.42,6.24,3.21,copper);
      b.box(xx,35.28,z,1.36,.35,3.111,ivory);
      b.box(xx,35.704,z,.588,.55,2.27,beacon,4.34);
      l.add(xx,35.9,z+.89,beacon,2.86,2.19,true);
      b.beam(xx,.25,z,xx+side*3.3,26.28,z,.482,steel);
      b.beam(xx,27.58,z,sign*52,27.58,-43.17,.807,data);
      b.beam(xx,27.64,z,sign*52,34.4,-43.17,.572,steel);
      for(let i=1;i<=7;i++){
        b.box(xx-.31*side,3.7*i,z+1.376,.793,1.72,.163,i%2?ivory:brick);
        if(!low){
          const d=3.7*i;
          b.box(xx,d+.86,z,1.53,.133,3.11,data);
          b.beam(xx+side*.49,d-2.31,z+1.23,xx+side*.49,d+.57,z-1.23,.23,steel);
          b.box(xx+.42*side,d,z+1.357,.173,3.7,.216,pitch);
        }
      }
      b.box(xx,3.381,z,2.11,8.41,5.22,steel);
      b.box(xx,5.83,z,2.26,.662,5.44,brick);
      b.box(xx,6.38,z,2.18,.336,5.351,ivory);
      b.box(xx-.62*side,17.6,z-.32,.227,34.67,.36,steel);
      b.box(xx,34.06,z+.11,2.392,.694,3.274,pitch);
      if(sign<0){
        b.box(xx-1.17*side,15.95,z+.18,.288,36.54,.34,copper);
        b.box(xx-1.21*side,15.95,z-.62,.224,36.54,.24,pitch);
      }
      for(const dir of [-1,1]){
        b.beam(xx,2.3,z+.926*dir,xx,17.3,z+7.74*dir,.584,steel);
        b.beam(xx,17.3,z+7.74*dir,xx,29.4,z+.911*dir,.571,steel);
      }
    }
    b.box(px,1.13,z,14.11,.728,14.62,steel);
    b.box(px,-1.913,z,11.47,5.83,10.913,gum);
    b.box(px,1.142,z+7.38,12.13,.327,.331,copper);
  }
  // Open eastern service gantry. The orange cable visibly ends short
  // of the catch. Only the two ends intercept projectiles.
  const u=lock.x,q=lock.z;
  b.box(42,top-.418,z+2.3,13.27,.836,19.3,steel);
  b.box(42,top-1.137,z+2.3,12.41,.661,18.31,gum);
  b.box(42,top-.482,z+12.1,13.36,.463,.271,brick);
  b.box(42,top-2.253,z+2.3,8.12,1.749,14.84,gum);
  for(const side of [-1,1]){
    b.box(u+side*1.712,top+2.215,q-.392,.772,4.459,1.354,brick);
    b.box(u+side*1.718,top+2.19,q+.319,.584,3.049,.122,red,3.66);
    b.box(u+side*1.712,top+3.86,q+.33,.694,.32,.149,ivory);
    b.box(42+side*6.38,top-.013,z+2.28,.32,.106,19.38,ivory);
    b.beam(42+side*6.36,top-1.8,z+10.3,42+side*7.16,16.92,z+5.9,.743,data);
    for(let i=0;i<6;i++)b.box(42+side*6.39,top-.32,z+10.31-2.8*i,.861,.891,1.67,copper);
  }
  b.box(u,top+4.31,q-.579,3.938,.69,1.173,brick);
  b.box(u,top+4.393,q+.06,2.23,.311,.14,red,4.3);
  b.box(u,top+1.94,q-.775,3.637,3.686,.552,gum);
  b.line(ring.x+.8,10.63,ring.z-4,u-.36,top+2.92,q+5.87,.173,3.88,copper,low?9:23);
  b.beam(u-.36,top+2.92,q+5.87,u-.28,top+3.127,q+4.66,.517,pitch);
  b.beam(u-.28,top+3.127,q+4.66,u-.266,top+3.189,q+4.307,.49,red,4.27);
  b.beam(u-.067,top+4.284,q+.014,u-.113,top+3.872,q+1.42,.473,red,3.112);
  b.line(u-.11,top+4.184,q-.23,52,34.513,-43.37,.137,1.242,copper,9);
  b.line(-52,34.47,-43.32,x-6.5,34.83,z,.149,1.07,copper,8);
  b.line(-52,34.59,-43.54,x+6.5,34.83,z,.149,1.01,copper,8);
  const pad=new Plates(),glow=new Lenses();
  glow.add(u,top+4.624,q+.45,red,7.39,3.113,true);
  const signal=glow.mesh(root,env);
  // The lower face is slightly above the plinth at full travel.
  pad.box(0,-1.35,0,11.8,2.7,12.7,gum);
  pad.box(0,-.231,0,11.862,.462,12.86,0x7a7665);
  pad.box(0,-1.602,0,12.334,.432,13.06,brick);
  pad.box(0,-2.436,0,12.171,.36,12.996,steel);
  const lamps=new Lenses();
  for(const i of [-1,1]){
    pad.box(i*4.77,.015,0,.166,.04,11.357,ivory);
    pad.box(0,.015,i*5.48,9.64,.04,.155,ivory);
    pad.box(i*5.65,-.32,0,.677,1.854,2.416,data);
    for(const j of [-1,1]){
      pad.box(i*5.116,.108,j*5.712,.796,.391,.894,gum);
      pad.box(i*5.116,.32,j*5.712,.612,.162,.661,teal,3.64);
      lamps.add(i*5.116,.66,j*5.712,teal,3.916,2.127,true);
      pad.beam(i*2.06,.015,j*2.92,i*.044,.015,j*1.61,.242,beacon,.65);
      if(!low)for(let m=0;m<5;m++){
        pad.box(i*(.71+m*.957),-1.05,j*6.377,.473,.919,.244,steel);
        pad.box(i*(.71+m*.957),-.457,j*6.469,.773,.16,.108,copper);
      }
    }
  }
  const rig=mount(new T.Group(),'weight');root.add(rig);
  pad.mesh(rig,env.alloy,'counterweight');lamps.mesh(rig,env);
  rig.position.set(x,top,z);
  return s=>{
    signal.visible=s?.step?.site===lock;
    rig.position.y=soundingWeight(s);
  };
}
function lightsBetween(parent,env,a,b){
  const steps=10;
  const q=new Plates(),glow=new Lenses();
  const dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz);
  const f=dx/len,g=dz/len;
  for(let j=1;j<steps;j++){
    const x=a.x+dx*j/steps,z=a.z+dz*j/steps;
    for(const s of [-1,1]){
      const p=x-s*g*5.846,u=z+s*f*5.846;
      q.beam(p,.312,u,p+f*2.96,.312,u+g*2.96,.132,beacon,3.4);
      glow.add(p,.472,u,beacon,2.48,1.62);
    }
  }
  const path=new T.Group();parent.add(path);
  q.mesh(path,env.alloy,'signal strip');
  glow.mesh(path,env);
  return path;
}
export function landfall(root,env,plan,b,l,low,rng,kit=null){
  const hooks=[];
  const rep=kit?new Plates():b;
  env.rain.visible=false;
  const get=id=>plan.sites.find(o=>o.id===id);
  const v=get('vessel'),p=get('pier'),a=get('man'),end=get('home');
  for(let i=0;i<3;i++)hooks.push(bell(root,env,b,l,low,[v,p,a][i],i));
  const counter=bollards(root,env,b,l,low,p,get('yoke'));
  const out=threshold(root,env,b,l,get('key'),low);
  for(const o of plan.blocks){
    if(o.id==='wall'||o.id.startsWith('float'))continue;
    if(o.id==='ferry'||o.id==='packet')barge(b,l,o,low);
    else if(o.id.startsWith('pylons'))pylon(b,l,o,low);
    else tenement(b,l,o.x,o.z,o.w,o.h,o.d,low,rng);
  }
  // The last doorway faces an entire wall of apartments. The bottom
  // floors are submerged. Platforms end well before the navigation lane.
  for(let i=0;i<(low?24:49);i++){
    const angle=2.39996*i,rad=1+.53*rng();
    farWharf(rep,l,134*sin(angle)*rad,-11,179*cos(angle)*rad,12+21*rng(),34+94*rng(),19+21*rng(),true,kit,root,i);
  }
  if(kit)kit.replace(rep.mesh(root,env.alloy,'landfall-skyline-legacy'));
  for(let j=-4;j<=4;j++){
    tenement(b,l,24.24*j,-159-rng()*8,23.219,13.81+Math.floor(rng()*6)*3.692,14.344,true,rng);
  }
  for(let k=0;k<(low?4:9);k++){
    const x=(k%2?1:-1)*(111+9.38*k);
    b.box(x,23.6,-39,7,51.3,8.31,gum);
    b.box(x,48,-39,13.4,5.54,9.64,steel);
    b.box(x,51.03,-39,5.44,1.77,3.668,gum);
    b.beam(x,50,-39,x-37,82.23,-39,1.688,steel);
    b.line(x-37,82.23,-39,x-32,31.24,-39,.129,.64,pitch,2);
    b.box(x-32,30.28,-39,1.824,2.14,2.11,copper);
    b.box(x-37,82.7,-39,.52,.74,.52,red,6.2);l.add(x-37,82.7,-39,red,3.43,2.784,true);
  }
  const first=lightsBetween(root,env,v,p),second=lightsBetween(root,env,a,end);
  const dock=new Plates(),flame=new Lenses();
  for(const side of [-1,1]){
    const x=end.x+side*6.612;
    b.box(x,.18,end.z,.464,.267,7.19,gum);
    dock.box(x,.353,end.z,.251,.086,7.072,teal,3.91);
    flame.add(x,.457,end.z,teal,3.06,1.879);
  }
  const mark=dock.mesh(root,env.alloy,'active border'),blink=flame.mesh(root,env);
  return (r)=>{
    const s=r.route,t=r.time;
    for(const tick of hooks)tick(s,t);
    out(s,t);counter(s);
    first.visible=s?.used.vessel!=null&&s?.raceAt==null;
    // Same offset as the previous two buoys. Let pilots recognise it in
    // the first seconds. Relight the lane when a pilot loses the bearing.
    second.visible=s?.raceAt!=null&&!s?.finishAt&&t>s.raceAt+skipperTime;
    mark.visible=blink.visible=!!s?.raceAt&&s?.doorAt==null;
  };
}
export {tideLight as weather,landfall as build};
