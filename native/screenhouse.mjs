// Outdoor negative workshop, above the night freight line.
import * as T from 'three';
import {Plates,Lenses,stencil} from './tide-surface.mjs';
import {retake} from './retake.mjs';
import {screenLight} from './projection.mjs';
import {mount} from './vessel-support.mjs';
import {projection,reels97,lamps97,hinge97,reelTravel,foldSeat} from './exposure.mjs';
const {sin,cos,PI}=Math;
const charcoal=0x171923,oxide=0x7b3030,slate=0x373a47,silver=0x99948f,ink=0x10151c,
  blush=0xff8867,fawn=0xe9c998,gold=0xd5a962,pearl=0xffecd2,concrete=0x766b60,claret=0x7f2633;
export function nightPrint(){
  return {skyLight:new T.Vector3(.235,.226,.399),waterLight:new T.Vector3(1.02,.356,.171),
    air:new T.Vector3(.115,.068,.105),sunDir:new T.Vector3(-.757,.12,-.65).normalize(),fog:.00546,wet:.62,
    spot:new T.Vector3(0,19,46),lantern:new T.Vector3(-8,6,58),portLight:new T.Vector3(1.63,.69,.29)};
}
function terraces(b,l,rng,low){
  const n=low?52:127;
  for(let i=0;i<n;i++){
    const angle=(i*.61803399+.08)*PI*2;
    const depth=147+rng()*267,w=12+rng()*32,high=16+Math.pow(rng(),2)*136;
    const x=cos(angle)*depth,z=sin(angle)*depth;
    b.box(x,(high-171)*.5,z,w,high+171,w*.8,i%3===0?0x37354a:0x4e4854,-1,angle);
    b.box(x,high+3,z,w*.79,6,w*.62,slate,-1,angle);
    if(i%3===0){
      b.tube(x,high+9,z,1.27,15,ink,5,0,.25);
      l.add(x,high+16,z,blush,2,2,true);
    }
    const floors=low?2:5;
    for(let k=0;k<floors;k++){
      const y=high-8-k*(4+rng()*4);
      const x1=x-cos(angle)*w*.5,z1=z-sin(angle)*w*.5;
      b.box(x1,y,z1,.3,.51,w*.68,k%4===0?blush:pearl,1.44,-angle);
    }
  }
  for(const s of [-1,1]){
    const x=s*75.3;
    b.box(x,-33.2,0,6,65,204,slate,-1);
    for(let n=-5;n<=5;n++){
      const z=n*19;
      b.box(x,.24,z,7.2,1.8,3.24,charcoal);
      b.box(x,1.1,z,3.1,.31,1.77,blush,3.4);
      l.add(x,1.51,z,blush,1.5,1.28,true);
    }
  }
  for(let j=0;j<4;j++){
    const z=133+j*16.22,y=32+j*5.487;
    b.line(-180,y,-z,12,y+6,-z,.112,20,ink);
    b.line(12,y+6,-z,188,y-2,-z,.112,17,ink);
  }
}
function flyLoft(root,b,l,low){
  b.box(0,27.96,-78,94,55,3.77,charcoal);
  for(const s of [-1,1]){
    const x=56.4*s;
    b.box(x,30.71,-73,12.1,64.1,16.9,concrete);
    b.box(x+6.4*s,31.16,-73,1.22,65,17.72,oxide);
    b.box(x,31,-64.05,10,59,1.34,slate,-1);
    b.box(x,63.66,-73,13.8,1.7,19,slate);
    b.box(x,66,-74,8.77,5.1,9.52,charcoal);
    b.tube(x,74,-72,.45,18,slate,7,0,.15);
    l.add(x,83,-72,blush,2.43,1.76,true);
    for(let j=-1;j<=1;j++){
      b.box(x+j*4.4,31,-62.99,.37,59,.36,ink);
      b.box(x+j*4.4+.21,31,-62.75,.18,59,.1,blush,j===0?1.7:0);
    }
    for(let i=0;i<9;i++){
      const y=3.9+i*6.39;
      b.box(x,y,-63.08,12.77,.54,2.26,slate);
      b.box(x,y+.14,-61.91,9.1,.171,.105,gold);
      if(i%2===0){
        b.box(x,y-.12,-61.84,6.9,.094,.092,pearl,2.9);
        l.add(x,y-.18,-61.67,pearl,3.1,.561);
      }
    }
    const near=s*46.2;
    for(const j of [-1,1]){
      b.box(near+1.98*j,31,-76,.382,55,.82,silver);
      b.box(near,29.94+j*24.19,-76,5.66,.74,.91,silver);
      b.box(0,29.07+24.27*j,-76.29,92,.33,.46,claret);
    }
    for(let n=0;n<16;n++){
      const y=5.55+3.23*n;
      b.beam(near-1.94,y,-75.93,near+1.94,y+3.21,-75.93,.29,slate);
      if(!low)b.beam(near+1.94,y,-75.91,near-1.94,y+3.21,-75.91,.21,slate);
    }
    b.tube(x+3,31,-68,.73,66,charcoal,7);
    b.line(x,66,-70,s*69,12,68,.107,24,ink,21);
  }
  for(let i=-8;i<=8;i++){
    b.box(i*5.45,2.55,-75.1,4.77,4.86,2.034,slate);
    b.box(i*5.45,2.9,-73.997,2.92,.089,.24,blush,i%2?2.6:.5);
    b.box(i*5.45,54.68,-75.1,4.87,1.81,2.17,slate);
    b.box(i*5.45,54.11,-73.92,3.8,.13,.24,pearl,2.1);
  }
  b.box(0,58.41,-76.31,21.44,5.88,.88,ink);
  for(const s of [-1,1]){
    b.box(s*10.72,57.11,-76.23,.61,8.99,.996,slate);
    b.box(0,58.41+s*3.09,-76.32,22.17,.291,1.167,silver);
    b.beam(s*10.72,60.91,-76.23,s*16.94,55.33,-77.11,.28,slate);
  }
  stencil(root,'1 9 9 7',0,58.45,-75.52,18.9,5.48,{tone:'#efb27b',plate:null,glow:1.73});
}
function kiosk(b,l,o,low){
  const {x,z,w,h,d}=o;
  const speaker=o.id.startsWith('speaker'),stair=o.id.startsWith('stair');
  b.box(x,(h-.8)*.5,z,w-.22,h+.6,d-.38,stair?concrete:slate);
  b.box(x,h-.2,z,w+.38,.51,d+.22,charcoal);
  for(const s of [-1,1]){
    b.box(x+w*s*.48,h*.5,z,.51,h,d,oxide);
    b.box(x,h*.54,z+s*d*.5,.86*w,.79*h,.36,ink);
    const n=speaker?4:low?5:11;
    for(let j=0;j<n;j++){
      const y=h*.187+h*.682*(j+.41)/n;
      b.box(x,y,z+s*(d*.5+.22),w*.81,.21,.331,j===n-1?fawn:slate,j===n-1?1.66:0);
    }
    if(speaker){
      for(const j of [-1,1]){
        b.tube(x+j*2.97,h*.51,z+s*3.55,.19,h,slate,6);
        b.box(x+j*2.97,7,z+s*3.7,.097,12,.14,gold);
      }
    }
  }
  b.box(x,h+.32,z,w*.6,.37,.75,slate);
  l.add(x,h+.77,z,blush,1.28,1.24,true);
}

function spinningMagazine(parent,env,x,y,z,r,low){
  const c=new Plates(),n=low?18:32;
  c.box(0,0,0,r*.29,r*.29,.99,silver);
  for(let i=0;i<n;i++){
    const a=i*PI*2/n,a2=(i+1)*PI*2/n;
    for(const [scale,width,col,depth] of [[1,.19,silver,1.04],[.61,.46,charcoal,1.11],[.133,.35,oxide,1.69]]){
      c.beam(cos(a)*r*scale,sin(a)*r*scale,0,cos(a2)*r*scale,sin(a2)*r*scale,0,width,col,0,depth);
    }
    if(i%3===0)c.box(cos(a)*r*.986,sin(a)*r*.986,.56,.127,.127,.134,pearl);
  }
  for(let j=0;j<6;j++){
    const a=j*PI/3;
    c.beam(cos(a)*r*.12,sin(a)*r*.12,.51,cos(a)*r,sin(a)*r,.51,.41,slate,0,.223);
    c.beam(cos(a)*r*.5,sin(a)*r*.5,.633,cos(a)*r*.85,sin(a)*r*.85,.633,.12,j===0?gold:ink);
  }
  const roll=c.mesh(parent,env.alloy,'magazine');roll.position.set(x,y,z);return roll;
}
function lantern(root,env,b,l,low){
  kiosk(b,l,{id:'shed',x:0,z:53.4,w:25.6,h:11.9,d:10.45},low);
  b.box(0,5.85,59.03,11.4,10.63,1.1,ink);
  stencil(root,'97',.13,6.2,59.639,8.87,6.42,{plate:null,glow:1.43,tone:'#efd3a3'});
  for(const x of [-1,1]){
    b.box(x*11.08,6.22,59.31,.86,11.44,1.3,slate);
    b.box(x*11.08,6.22,60,.17,10.9,.12,pearl,4.35);
    b.box(x*7,10.17,59.88,2.5,.47,1,slate);
    b.box(x*7,10.02,60.421,2.17,.15,.07,fawn,6.84);
    l.add(x*7,10.02,60.591,fawn,2.39,1.11);
    b.beam(x*7.82,10.21,54.12,x*1.53,19.28,53.5,1.07,slate);
    b.beam(x*9.76,12.12,57.43,x*6.23,20.21,55.01,.46,silver);
    b.beam(x*6.61,20.42,55.12,x*2.2,16.01,51.1,.53,charcoal);
    b.line(x*7.43,21.8,53.77,x*22.3,2.47,46.21,.12,3.1,ink);
    for(let i=0;i<4;i++){
      const u=46.7+i*1.118;
      b.box(x*3.09,15.8,u,.416,4.82,.357,gold);
    }
  }
  b.box(0,16.32,52.23,5.93,8.71,11.64,slate);
  b.box(0,15.79,57.22,4.41,6.84,2.6,ink);
  b.box(0,20.95,52.35,6.63,.74,10.51,ink);
  for(let j=0;j<9;j++)b.box(0,13.66+j*.526,58.61,3.93,.26,.18,silver);
  const optic=new Plates();
  for(let j=0;j<8;j++){
    const r=j===7?1.56:2.1-j*.074;
    optic.tube(0,j*.655,0,r,.693,j===7?pearl:j%2?slate:charcoal,low?12:27,j===7?5.7:0);
    if(j<7)optic.tube(0,j*.655+.231,0,r+.133,.116,silver,low?12:26);
  }
  const lens=optic.mesh(root,env.alloy,'carbon arc');lens.rotation.x=-Math.PI*.5;lens.position.set(0,15.5,46.82);
  const light=new Lenses();light.add(0,15.5,41.76,pearl,7.29,5.11);const glow=light.mesh(root,env);
  const reels=reels97.map(([x,y,z,r],i)=>mount(spinningMagazine(root,env,x,y,z,r,low),'reel'+i));
  for(const reel of reels){
    const {x,y}=reel.position;
    b.beam(x,y,56.3,x,y,53.17,.84,ink);
    b.beam(x,y,56,Math.sign(x)*1.44,17,55.2,.093,claret,0,.84);
    b.box(x,y,57.92,.72,.72,.71,gold);
  }
  return (s,t)=>{
    const lamp=projection(s,t);
    glow.visible=lamp>.01&&s?.exposedAt==null;
    const travel=reelTravel(s,t);
    for(let i=0;i<2;i++)reels[i].rotation.z=travel*reels97[i][4];
  };
}
function auditorium(parent,env,b,l,low){
  for(const s of [-1,1]){
    for(let j=-4;j<=4;j++){
      const z=-6+j*12.3;
      b.box(s*39,.044,z,.14,.016,10.22,gold);
      b.box(s*38.78,.068,z,1.21,.085,.29,pearl,2.96);
      if(!low)l.add(s*38.78,.32,z,blush,1.42,.74);
    }
    for(let i=0;i<8;i++){
      const x=s*(3.71+i*5.142);
      b.box(x,1.65,-61.2,4.77,3.46,9.3,ink);
      b.box(x,3.57,-61.2,4.53,.311,9.43,slate);
      b.box(x,3.71,-56.41,3.68,.141,.16,blush,1.9);
      for(const k of [-1,1]){
        b.box(x+k*1.89,4.8,-61.2,.18,2.71,7.95,charcoal);
        b.box(x+k*1.89,6.21,-61.2,.23,.21,8.01,silver);
      }
      b.box(x,4.75,-63.02,3.34,1.68,2.66,slate);
      b.box(x,5.62,-63.02,3.11,1.28,2.39,claret);
      b.box(x,7.04,-64.59,3.25,5.82,.75,claret);
      b.box(x,8.41,-64.98,2.57,2.29,.51,oxide);
      b.box(x,9.81,-64.58,3.01,.68,.79,claret,0,0,0,.845);
      b.box(x,8.51,-64.09,2.783,1.88,.311,oxide,0,0,0,.92);
      b.box(x,6.92,-64.11,2.97,.041,.048,silver);
      b.box(x,2.89,-56.38,4.15,.27,.188,charcoal);
      b.box(x,3.65,-56.154,1.23,.083,.101,fawn,2.54);
      if(!low){
        for(let q=-3;q<=3;q++)b.box(x+q*.391,7.85,-63.963,.053,3.85,.059,oxide);
        for(const p of [-1,1]){
          b.box(x+p*1.44,6.96,-63.972,.21,4.41,.619,ink);
          b.box(x+p*1.44,7.36,-63.639,.06,3.88,.113,concrete);
          b.box(x+p*1.75,5.65,-58.33,.46,3.46,.68,charcoal);
          b.box(x+p*1.75,7.46,-60.57,.47,.241,5.57,oxide);
        }
      }
    }
    b.box(3.68*s,3.29,-54.52,.59,6.58,5.92,slate);
    b.box(3.68*s,6.68,-54.52,.61,.56,6.13,oxide);
    b.box(3.68*s,6.71,-51.41,.51,.34,.18,pearl,1.98);
    b.box(2.89*s,6.13,-57.95,.93,12.31,1.18,slate);
    b.box(2.89*s,10.11,-57.32,.21,4.14,.16,gold);
    b.beam(3.69*s,4,-53.4,3.69*s,6.4,-57.51,.66,concrete);
  }
  b.box(0,1.5,-54.99,5.89,3,4.83,ink);
  b.box(0,8.18,-57.56,5.7,9.11,1.66,oxide);
  b.box(0,8.79,-56.62,5.12,7.61,1.07,claret);
  b.box(0,11.35,-55.92,4.67,2.17,.72,0xa7382e);
  b.box(0,12.4,-56.4,5.2,.23,1.04,silver);
  for(const side of [-1,1]){
    b.box(2.9*side,8.16,-56.36,.371,7.311,.681,ink);
    b.box(2.9*side,8.35,-56.002,.158,6.695,.078,gold);
    b.box(3.86*side,3.45,-54.314,.789,6.46,1.003,charcoal);
    b.box(3.92*side,4.31,-53.779,.25,3.33,.12,concrete);
    b.box(3.633*side,7.013,-54.161,.72,.312,5.788,0xa1403c,0,0,0,.85);
    b.box(side*1.827,1.876,-52.371,.59,3.75,.49,slate);
    b.box(side*1.827,.32,-52.314,1.87,.556,2.43,ink);
    for(let k=0;k<5;k++){
      b.box(side*(.318+k*.522),7.326,-55.987,.15,4.557,.161,0x8e2b2e);
      b.box(side*(.318+k*.522),9.48,-55.912,.06,.09,.067,silver);
    }
    for(let j=0;j<4;j++){
      b.box(side*(5.22+j*1.331),.083,-52.055,.15,.116,8.22,slate);
      b.box(side*(5.33+j*1.331),.087,-51.67,.057,.136,7.7,gold);
    }
  }
  for(let j=-6;j<=6;j++){
    const w=9.02,z=12.73+3.179*j;
    b.box(-15,.067,z,w,.123,.114,ink);
    b.box(-16.38,.128,z-.11,5.2,.028,.059,concrete);
    b.box(11.36,.073,z,.171,.136,3.154,silver);
    b.box(11.685,.075,z,.184,.141,3.188,ink);
  }
  const fold=new Plates();
  fold.box(0,.0,2.45,6.43,.968,4.94,ink);
  fold.box(0,.615,2.46,5.81,.926,4.93,claret);
  fold.box(0,.366,4.909,5.66,.544,.322,oxide);
  fold.box(.839,1.168,3.278,.984,.038,.456,pearl,1.35,-.34);
  for(let j=0;j<9;j++)fold.box(.525+j*.068,1.19,3.311+j*.021,.023,.01,.166,ink,0,-.34);
  const seat=fold.mesh(parent,env.alloy,'seat 00');mount(seat,'seat-00').position.set(...hinge97);
  return (s,t)=>{
    const f=foldSeat(s,t);
    seat.rotation.x=-f*1.196;
    return f;
  };
}
// Two bridge cranes over the fly loft. Each lamp pivots about its own lens,
// so the light, projectile and hit surface meet at the same point.
function lights97(root,env,plan,b,l,low){
  const heads=[];
  for(const [i,[px,py,pz]] of lamps97.entries()){
    const side=i?-1:1,x=52*side,y=py-6.7;
    b.box(x,y-.384,-52.3,18.62,.768,21.7,slate);
    b.box(x,y-.98,-52.3,17.82,.78,21.26,ink);
    for(const edge of [-1,1]){
      const a=x+edge*7.62;
      b.box(a,y-1.23,-52.39,.641,1.94,22.3,oxide);
      b.beam(a,y-1.4,-42.91,a,y-16.3,-64,.857,ink);
      b.beam(a,y-1.4,-52.91,a,y-16.3,-64,.527,slate);
      b.beam(a,y-8.7,-53.21,a,y-1.41,-61,.47,silver);
      b.box(a,y+.15,-51.26,.214,.3,18.07,gold);
      b.box(a,y-1.07,-41.41,1.074,1.361,.4,charcoal);
      b.box(a,y-1.09,-41.14,.744,.251,.164,blush,3.4);
      l.add(a,y-.91,-41.06,blush,2.8,1.5);
    }
    b.box(x,y-.455,-41.36,14.15,.784,.181,oxide);
    b.box(x,y-.497,-41.235,5.61,.086,.134,pearl,1.7);
    for(let k=-6;k<=6;k++){
      b.box(x+k*1.153,y+.017,-42.16,.428,.044,1.372,gold,0,-.482);
      if(!low)b.box(x+k*1.273,y+.012,-53.803,.038,.027,16.64,ink);
    }
    b.tube(px,y+1.71,pz,1.08,4.353,ink,9,0,.716);
    b.tube(px,y+3.812,pz,1.261,.323,gold,10);
    b.tube(px,y+4.096,pz,1.104,.3,charcoal,10);
    b.beam(x+side*7.38,y-2.44,-49.8,px,y-1.56,pz,.644,slate);
    const head=mount(new T.Group(),'arc-'+i);
    head.position.set(px,py,pz);root.add(head);
    const lamp=new Plates(),facets=low?10:21;
    lamp.tube(0,-2.326,0,1.06,3.08,ink,facets,0,1.568);
    lamp.tube(0,-.941,0,1.73,1.05,slate,facets,0,1.88);
    for(let k=0;k<5;k++)lamp.tube(0,-1.783-.432*k,0,1.63-.065*k,.122,k?oxide:silver,facets);
    lamp.tube(0,-.318,0,1.985,.366,charcoal,facets);
    lamp.tube(0,-.114,0,1.733,.154,gold,facets);
    lamp.tube(0,-.028,0,1.52,.041,pearl,facets,1.33);
    for(let j=0;j<8;j++){
      const a=j*PI/4;
      lamp.box(1.8*cos(a),-.082,1.8*sin(a),.121,.143,.112,ink);
    }
    lamp.mesh(head,env.alloy,'Fresnel').rotation.x=PI*.5;
    heads.push(head);
  }
  // The original negative is threaded through the take-up deck on top of
  // the projector. Keep a lane between the two spinning reels.
  b.box(0,28.79,48.67,16.61,1.016,15.813,slate);
  b.box(0,27.935,48.67,14.39,.718,14.304,oxide);
  for(const d of [-1,1]){
    b.box(d*6.4,29.35,48.05,.17,.119,13.86,gold);
    b.beam(d*7.54,28.19,42,d*1.74,19.44,50,.624,charcoal);
    b.beam(d*6.94,28.16,47,d*1.64,19.64,49,.48,charcoal);
    b.beam(d*3.92,28.64,52,d*2.18,19.72,53,.54,oxide);
    b.box(d*6.29,28.64,40.66,.964,.348,.23,pearl,2);
  }
  return s=>{for(const [i,head] of heads.entries())if(s?.lamps?.[i])head.quaternion.copy(s.lamps[i]);};
}
export function screening(root,env,plan,b,l,low,rng){
  env.rain.visible=false;env.water.visible=false;
  terraces(b,l,rng,low);
  flyLoft(root,b,l,low);
  for(const o of plan.blocks)if(!o.id.startsWith('tower')&&!['silver-screen','shed','stands','seat-back'].includes(o.id))kiosk(b,l,o,low);
  const reel=lantern(root,env,b,l,low);
  const seat=auditorium(root,env,b,l,low);
  const lights=lights97(root,env,plan,b,l,low);
  const picture=screenLight(root,env),camera=retake(root);
  return (run,t,view)=>{
    const s=run.route;
    lights(s);reel(s,t);
    picture(s,t,seat(s,t));camera(run,t,view);
  };
}
