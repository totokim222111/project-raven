import * as T from 'three';
import {Plates,Lenses,stencil} from './tide-surface.mjs';
import {gantry,farWharf} from './tide-terminal.mjs';
import {mount} from './vessel-support.mjs';
import {lanes,slitZ,trayY,originZ,sampleTray,duty,inspectorIds,classifier,lensKeys,slipPivot,jointAngle,shutterRadius,shutterZ} from './parallax.mjs';

// Inspection yard. Each optical axis comes from the actual focus cage and
// intersects the moving machine on the scale. No separate HUD geometry.
const {sin,cos,PI}=Math;
const carbon=0x151e23,gasket=0x242e31,iron=0x394548,zinc=0x85918f,grey=0x606869,
  cement=0x696c67,umber=0x514337,oxide=0x9e4936,ochre=0xc8833b,ivory=0xd2c7ae,
  white=0xffedce,mirror=0x346c72,aquamarine=0x5debe2,amber=0xff9c42;
export function crossLight(){
  return {skyLight:new T.Vector3(.56,.743,.824),waterLight:new T.Vector3(.87,.666,.396),
    air:new T.Vector3(.112,.193,.238),sunDir:new T.Vector3(-.518,.4,-.75).normalize(),fog:.00455,wet:.526,
    spot:new T.Vector3(26,12,4),lantern:new T.Vector3(-44,22,34),portLight:new T.Vector3(.68,.96,1.34)};
}
function shaft(parent,compact,color){
  const geo=new T.CylinderGeometry(3.35,6.14,1,compact?12:28,1,true);
  geo.translate(0,.5,0);geo.rotateX(PI/2);
  const mat=new T.ShaderMaterial({
    uniforms:{colour:{value:new T.Color(color)},light:{value:1}},
    vertexShader:`varying vec2 v;void main(){
      v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,
    fragmentShader:`varying vec2 v;uniform vec3 colour;uniform float light;
    void main(){
      float fade=1.-smoothstep(.64,1.,v.y);
      float fluting=pow(.5+.5*cos(31.415926*v.x),14.);
      gl_FragColor=vec4(colour*(.65+.83*fluting),light*fade*(.129+.11*fluting));
      #include <colorspace_fragment>
    }`,transparent:true,blending:T.AdditiveBlending,depthWrite:false,toneMapped:false,side:T.DoubleSide
  });
  mat.forceSinglePass=true;
  const shaft=new T.Mesh(geo,mat);
  shaft.name='optical path';shaft.position.z=5.9;shaft.renderOrder=3;
  parent.add(shaft);
  return shaft;
}
function socket(parent,env,side,low){
  const tint=side<0?aquamarine:amber;
  const n=low?24:52;
  const head=new T.Group();head.name=side<0?'west classifier':'east classifier';
  const k=side>0?1:0;
  mount(head,lensKeys[k]).position.set(side*48,21.3,30);parent.add(head);
  const b=new Plates(low?0:1);
  // Primary mirror cell, black baffle, chromium rim, five optical channels.
  const drum=(r,y,h,col,d=0,end=r,cap=false)=>b.tube(0,y,0,r,h,col,n,d,end,cap);
  drum(5.15,-5.15,2.74,gasket,0,7.1,true);
  drum(7,-3.6,.646,ochre,0,7.18,true);
  drum(6.84,-2,2.58,zinc,0,7,true);
  drum(6.76,-.8,.82,carbon,0,6.74,true);
  drum(6.16,-.32,.38,mirror,1.21,6.07,true);
  for(const r of [2.31,4.48,5.53,6.16])drum(r,.03,.091,carbon,0,r-.11);
  drum(5.82,.04,.092,tint,3.69,5.56);
  drum(6.92,.04,.41,iron,0,7.13);
  drum(7.24,5.5,.41,zinc,0,6.78);
  drum(7.26,5.89,.394,carbon);
  drum(7.22,6.11,.11,ivory,0,6.67);
  drum(1.55,4.52,1.96,gasket,0,1.56,true);
  drum(1.19,5.55,.346,iron,0,1.2,true);
  drum(.932,5.74,.225,tint,4.16,.85,true);
  const pieces=low?10:20;
  for(let j=0;j<pieces;j++){
    const a=2*PI*j/pieces,q=a+2*PI/pieces;
    const x=7*sin(a),z=7*cos(a);
    b.beam(x,-3.48,z,x,5.47,z,.329,iron);
    b.beam(x,.36,z,7*sin(q),5.32,7*cos(q),.142,zinc);
    b.box(x,3.76,z,1.214,1.164,.557,j%2?iron:oxide,0,a);
    if(j%(pieces/5)===0){
      b.beam(x,5,z,x*.127,5,z*.127,.29,zinc);
      b.beam(x,.2,z,x*.15,4.76,z*.15,.116,carbon);
      b.beam(x*.374,.179,z*.374,x*.712,.179,z*.712,.23,tint,1.78);
    }
    if(!low)for(const h of [-2.36,-1.68,2.93])b.box(x,h,z,1.13,.214,.78,grey,0,a);
  }
  b.mesh(head,env.alloy,'inclined prime focus cage').rotation.x=PI/2;
  // The two rigid leaves fold back into the housing on outer hinges.
  const leftRight=[];
  for(const sign of [-1,1]){
    const blade=new Plates();
    for(let j=0;j<5;j++){
      const y=(j-2)*2.52,w=Math.sqrt(45-y*y);
      blade.box(sign*(w/2-.015),y,0,w,2.476,.296,j%2?iron:grey);
      blade.box(sign*w*.5,y+.976,.173,w-.166,.126,.094,zinc);
      blade.box(sign*.3,y,.194,.222,2.5,.16,ochre);
      if(!low)for(let i=1;i<=3;i++)blade.box(sign*w*i/4,y-.666,.22,.241,.46,.137,carbon);
    }
    blade.box(sign*.05,0,.03,.122,12.865,.437,carbon);
    const pivot=mount(new T.Group(),lensKeys[k]+sign);head.add(pivot);
    pivot.position.set(sign*shutterRadius,0,shutterZ);
    const wing=blade.mesh(pivot,env.alloy,'light trap');wing.position.x=-pivot.position.x;
    leftRight.push(pivot);
  }
  const path=shaft(head,low,tint);
  let preview;
  return (s,r,t)=>{
    const {aim,q,active,stop}=s?.optics?.[k]??(preview=classifier(s,r,t,k,preview));
    head.quaternion.copy(q);
    leftRight[0].rotation.y=jointAngle(-1,stop);
    leftRight[1].rotation.y=jointAngle(1,stop);
    path.visible=stop<.984&&(s?.dual==null||active);
    path.scale.z=Math.max(.25,aim.distanceTo(head.position)-5.9);
    path.material.uniforms.light.value=(1-stop)*(active?1.15:.84);
  };
}
// The elevation bearings sit on the taper of the side yokes. Build into the
// static yard batch, including the dark cut-outs between the two housings.
function trunnion(b,x,z,sign,low){
  const y=19.27,n=low?10:28;
  const edge=h=>x+sign*(1.325-.113*(h-16.94));
  const axis=edge(y);
  for(const k of [-1,1]){
    b.beam(edge(9.29),9.29,z+3.86*k,edge(22.86),22.86,z+3.86*k,.32,grey,0,.61);
    b.beam(edge(9.32),9.32,z+2.97*k,edge(17.71),17.71,z+1.06*k,.41,carbon);
    b.beam(edge(9.3)+sign*.24,9.3,z+2.78*k,edge(16.63)+sign*.36,16.63,z+1.25*k,.21,zinc);
    b.box(edge(10.98),10.98,z+3.33*k,1.03,2.45,1.11,gasket);
    b.box(edge(10.83)+sign*.1,10.83,z+3.31*k,1.12,.26,1.23,ochre);
  }
  const layers=[[3.12,-.51,3.12,.469,gasket],[3.12,.469,2.79,.704,grey],
    [2.79,.704,2.34,.704,iron],[2.34,.704,2.34,.817,zinc],[2.34,.817,2.12,.817,gasket],
    [2.12,.817,2.12,.74,carbon],[2.12,.74,.975,.74,0x243139],[.975,.74,.877,1.21,grey],[.877,1.21,.001,1.21,iron]];
  for(let i=0;i<n;i++){
    const a=(i+.5)*2*PI/n,si=sin(a),co=cos(a),h=2*sin(PI/n),d=cos(PI/n);
    for(const [r0,x0,r1,x1,c] of layers){
      const r=(r0+r1)*.5*d,j=(r1-r0)*d;
      b.face(axis+sign*.5*(x0+x1),y+co*r,z+si*r,0,-sign*h*r0*si,sign*h*r0*co,sign*(x1-x0),j*co,j*si,c,0,r1/r0);
    }
    if(!low&&i%2===0)b.box(axis+sign*.764,y+co*2.594,z+si*2.594,.162,.139,.14,zinc);
    if(!low&&i%4===0)b.beam(axis+.84*sign,y+1.03*co,z+1.03*si,axis+.84*sign,y+2.14*co,z+2.14*si,.114,iron);
  }
  b.box(edge(14.69),14.69,z,1.14,.23,8.49,grey);
  if(low)return;
  for(const k of [-1,1])b.box(edge(14.7)+.64*sign,14.7,z+k*3.7,.204,.188,.643,ivory);
  const a=edge(14.7)+.73*sign;
  for(let k=-3;k<=3;k++)b.box(a,15.14,z+k*1.33,.048,1.15,.048,ochre);
  b.box(a,15.73,z,.076,.076,8.08,ochre);
  for(let j=0;j<11;j++)b.box(edge(10.8+.321*j)+sign*.32,10.8+.321*j,z,.942,.147,2.439,j%2?iron:gasket);
  b.line(a,14.6,z+2.22,a+sign*.347,9.17,z+1.81,.106,1.05,carbon,7);
}
function base(root,b,l,d,low){
  const {x,z}=d;
  b.box(x,2.32,z,20.12,4.7,14.32,cement);
  b.box(x,6.1,z,17.42,3.33,14.12,carbon);
  b.box(x,7.77,z,19.2,.42,15,ivory);
  b.tube(x,8.5,z,8.34,1.21,gasket,low?16:32);
  b.tube(x,9.26,z,8.22,.58,zinc,low?16:32,0,7.63);
  b.tube(x,10.06,z,7.61,1.18,iron,low?16:32);
  b.box(x,11,z,18.17,1.36,8.1,grey);
  for(const sign of [-1,1]){
    const a=x+sign*8.83;
    b.box(a,16.94,z,3.17,15.94,8.63,iron,0,0,-sign*1.28,.67);
    b.box(a,15.08,z+4.26,2.915,11.15,.42,oxide,0,0,-sign*.94,.71);
    b.beam(a,21.43,z,a-sign*3.14,21.43,z,3.19,carbon);
    b.box(a-sign*.4,23.37,z,2.84,1.496,8.62,ochre);
    b.box(a-sign*.37,22.8,z+4.41,1.9,.218,.17,white,4.11);
    l.add(a-sign*.37,22.81,z+4.622,white,3.62,.95);
    for(const q of [-1,1]){
      b.beam(a-sign*.7,21.2,z+q*.72,a+sign*.23,10.14,z+q*5.7,.457,zinc);
      b.beam(a-sign*.49,18.4,z+q*1.82,a+sign*.31,10.11,z+q*5.72,.853,gasket);
      b.beam(a,8.31,z+q*6.22,a,5.5,z+q*6.22,.975,iron);
    }
    trunnion(b,a,z,sign,low);
    b.line(a,10,z+4.44,a+sign*3,.23,z+6.72,.176,1.73,carbon,7);
  }
  for(let i=-5;i<=5;i++){
    b.box(x+i*1.71,6.3,z+7.16,1.45,1.89,.28,i%4===0?0xc4dbde:gasket,i%4===0?1.91:0);
    b.box(x+i*1.72,5.16,z+7.54,1.79,.092,.962,iron);
    b.box(x+i*1.72,5.77,z+8.046,.065,1.28,.068,ochre);
    if(!low){
      for(let k=0;k<4;k++)b.box(x+i*1.71,5.87+k*.32,z+7.33,1.441,.06,.13,gasket);
      b.box(x+i*1.74,1.71,z+7.23,1.58,2.97,.144,i%3===0?grey:gasket);
    }
  }
  b.box(x,6.42,z+8.05,18.94,.086,.086,ivory);
  stencil(root,x<0?'12     /     W':'12     /     E',x,3.23,z+7.431,8.76,1.97,{plate:'#172932',tone:'#ffcf77',glow:1.44});
}
function containers(b,o,low,rng){
  const {x,z,w,h,d}=o;
  const palette=[0x764636,0x5c6764,0x40515d,0x844538,0x715841,0x284852];
  const stacks=Math.ceil(h/4.25),bays=Math.ceil(w/9.8);
  const sx=w/bays,sy=h/stacks;
  for(let j=0;j<stacks;j++)for(let i=0;i<bays;i++){
    const cx=x-w*.5+(i+.5)*sx,cy=sy*(j+.5),paint=palette[Math.floor(rng()*palette.length)];
    b.box(cx,cy,z,sx-.12,sy-.074,d-.17,paint);
    for(const side of [-1,1]){
      if(i!==(side>0?bays-1:0))continue;
      const edge=cx+side*(sx*.5-.041),count=low?10:Math.ceil(d*1.73);
      b.box(edge,cy+sy*.464,z,.137,.171,d,iron);
      b.box(edge,cy-sy*.473,z,.137,.113,d,gasket);
      // Corrugation exposed on the two outside walls only.
      for(let k=0;k<count;k++){
        const dz=z+d*((k+.5)/count-.5),step=d/count;
        b.face(edge+.051*side,cy,dz,0,0,-step*.6*side,0,sy*.89,0,paint);
        if(!low)for(const j of [-1,1]){
          b.face(edge+.013*side,cy,dz+j*step*.345,.084*j,0,-step*.109*side,0,sy*.89,0,j<0?gasket:paint);
        }
      }
    }
    for(const side of [-1,1]){
      const face=z+side*d*.5;
      b.box(cx-sx*.49,cy,face,.14,sy,.146,gasket);
      b.box(cx,cy-sy*.467,face,sx-.08,.15,.134,iron);
      b.box(cx+sx*.268,cy+sy*.302,face,sx*.216,sy*.178,.12,ivory);
      if(low)continue;
      for(let k=-6;k<=6;k++)b.box(cx+sx*k/15,cy,face,sx*.034,sy*.851,.098,k%2===0?paint:gasket);
      for(const s of [-1,1]){
        b.box(cx+s*sx*.426,cy,face+side*.052,.104,sy*.91,.168,zinc);
        b.box(cx+s*sx*.415,cy-sy*.14,face+side*.148,.493,.104,.137,ochre);
      }
    }
  }
}
function crane(root,b,l,o,low){
  const {x,z,w,h,d}=o;
  b.box(x,h*.143,z,w,h*.285,d,iron);
  const s=Math.sign(x);
  for(const p of [-1,1])for(const q of [-1,1]){
    const a=x+w*.421*p,e=z+q*d*.412;
    b.beam(a,4,e,x+w*.174*p,h-2,z+q*2.77,1.834,oxide);
    b.beam(a,7.23,e,x-w*.165*p,h-3,z+q*2.7,.46,grey);
    b.box(a,3.42,e,2.07,7.36,3.217,gasket);
  }
  b.box(x,h-3.18,z,12.91,2.98,9.684,gasket);
  b.box(x,h-1.74,z,13.11,.537,10.413,ochre);
  const cx=x+s*16;
  for(const k of [-1,1]){
    const place=z+k*3.821;
    for(const y of [h-1.24,h+2.28])b.box(cx,y,place,49,.562,.531,oxide);
    for(let j=0;j<14;j++)b.beam(cx-24.5+3.5*j,h+(j%2?2.24:-1.27),place,cx-21+3.5*j,h+(j%2?-1.27:2.24),place,.338,ochre);
  }
  b.box(x,h,z,7.27,5.13,7.68,grey);
  b.box(cx+s*16,h+.31,z,10.03,6.318,7.11,cement);
  b.box(x-s*3.81,h+.16,z+3.43,4.889,4.61,4.21,ivory);
  b.box(x-s*3.81,h+.42,z+5.65,4.36,2.74,.263,carbon);
  b.box(x,h+2.97,z,.35,.57,.35,0xff6738,5.87);
  l.add(x,h+3.13,z,0xff6931,3.42);
  if(!low)for(const sign of [-1,1]){
    b.line(cx+s*12,h+1.37,z+3.54*sign,x-s*6,h+2.103,z+2.64*sign,.127,2.56,carbon);
    b.line(cx+s*20,h-2.03,z+2.22*sign,cx+s*20,3,z+1.64*sign,.115,.68,carbon);
  }
}
function weighZone(root,b,l,o,low,env){
  const {x,z,w,d}=o;
  b.box(x,.038,z,w,.126,d,gasket);
  for(let j=-4;j<=4;j++){
    b.box(x+1.734*j,.109,z,1.68,.049,13.51,grey);
    b.box(x+1.734*j,.159,z,1.294,.036,4.1,cement);
    if(!low)for(let k=0;k<12;k++)b.box(x+1.734*j,.158,z-6.27+k*1.116,1.43,.024,.084,iron);
  }
  const indicator=new Plates();
  for(const sign of [-1,1]){
    const xx=x+sign*w*.494;
    b.box(xx,.062,z,.642,.194,d+.6,carbon);
    b.box(xx,.167,z,.424,.063,d,ochre);
    b.box(x,.089,z+sign*d*.49,w,.187,.531,zinc);
    for(let i=-2;i<=2;i++){
      const y=z+i*2.86;
      b.box(xx,.204,y,.43,.07,1.175,ivory,1.267);
      indicator.box(xx,.217,y,.45,.1,2.511,aquamarine,2.7);
    }
    for(const a of [-1,1]){
      b.beam(x+a*4.26,.223,z+sign*4.79,x+a*3.37,.223,z+sign*4.79,.247,ivory);
      b.beam(x+a*4.26,.223,z+sign*4.79,x+a*4.26,.223,z+sign*3.745,.247,ivory);
    }
  }
  const trap=indicator.mesh(root,env.alloy,'ten load cells');
  return s=>{trap.visible=!!s&&(s.siteAge>0||s.used.overlap!=null);};
}
function column(root,b,l,o,low){
  const {x,z,w,d,h}=o;
  b.box(x,1.67,z,w,3.32,d,cement);
  b.box(x,h*.54,z,w*.967,h*.824,d*.932,gasket);
  b.box(x,h-.71,z,w,1.462,d,grey);
  for(const sign of [-1,1]){
    const dz=z+sign*(d*.50-.136);
    b.box(x,h*.56,dz,w*.825,h*.54,.679,iron);
    b.box(x,h*.36,dz+.43*sign,w*.787,.187,.373,ochre);
    for(const k of [-1,1]){
      const p=x+k*(w*.5-.367);
      b.box(p,h*.5,dz,.849,h,.91,zinc);
      b.box(p,.79,dz,.943,1.59,1.15,carbon);
    }
    for(let j=-2;j<=2;j++){
      b.box(x+j*w*.151,h*.568,dz+sign*.38,w*.116,h*.217,.156,carbon);
      b.box(x+j*w*.151,h*.654,dz+sign*.49,w*.11,.144,.176,amber,2.166);
    }
  }
  if(o.id==='shed'){
    b.box(0,5.88,z+d*.5+.41,16.12,5.49,.75,carbon);
    stencil(root,'세   관',0,6.23,z+d*.5+.802,12.66,3.371,{plate:null,tone:'#dfc487',glow:1.61});
    for(const side of [-1,1]){
      b.line(side*11,h,z,side*59,21,-63,.124,5,gasket);
      b.line(side*11,h-.37,z,side*59,20.5,-63,.083,5.61,gasket);
    }
  }
}
function lostBoat(root,env){
  const paper=new Plates();
  for(const sign of [-1,1]){
    paper.face(0,.221,sign*.492,sign*4.108,0,0,0,1.198,sign*.401,sign>0?ivory:0x8b836e,0,1.531);
    paper.face(0,.614,sign*.347,-sign*4.21,0,0,0,2.118,-sign*.734,sign>0?0xd2c5a8:ivory,0,.001);
    paper.beam(sign*3.06,.816,.876,sign*3.06,.816,-.876,.101,ivory);
    paper.beam(sign*2.075,-.26,.315,sign*3.06,.81,.876,.143,ivory);
    paper.beam(sign*2.075,-.26,-.315,sign*3.06,.81,-.876,.143,ivory);
  }
  const folded=paper.mesh(root,env.alloy,'folded classification slip');
  mount(folded,'pickup-sample').position.set(...slipPivot.slice(0,3));folded.rotation.y=slipPivot[3];
  return s=>{folded.visible=!s?.log.receipt;};
}
// The paired rail decks are 101.4 units long. Five raised gates on a
// printing bed make a set. The unmarked bay on the return bed stays empty.
function customsCars(root,env,b,l,low){
  const cars=[],glyphs=[],bars=[];
  for(const [k,x] of lanes.entries()){
    const w=k?aquamarine:amber;
    for(const d of [-1,1]){
      const line=x+d*5.22;
      b.box(line,trayY-5.68,4.5,.717,1.48,120.51,iron);
      for(const up of [-1,1])b.box(line,trayY-5.68+up*.74,4.5,1.241,.18,120.56,up>0?zinc:gasket);
      b.box(line,trayY-4.81,4.5,.234,.208,120.56,ivory);
      for(let j=-1;j<=1;j++){
        const z=4.1+j*51.4;
        b.box(line,5.42,z,1.133,11.34,1.854,oxide);
        b.box(line,.483,z,1.873,1.17,2.69,gasket);
        for(const side of [-1,1])b.beam(line,4.113,z,line,11.07,z+side*7.11,.492,iron);
        b.box(line,9.52,z,1.192,.661,1.926,ochre);
      }
      for(let i=-5;i<=5;i++){
        const z=4.4+i*11.252;
        b.box(line+d*.39,trayY-5.671,z,.341,1.367,.624,oxide);
        b.box(line+d*.596,trayY-5.535,z,.09,.28,.288,w,1.871);
      }
    }
    for(const d of [-1,1]){
      const xx=x+d*6.964;
      b.box(xx,10.756,slitZ,.902,21.514,1.362,iron);
      b.box(xx,9.48,slitZ,1.39,4.66,2.17,oxide);
      b.box(xx,trayY+2.36,slitZ,1.29,2.518,1.512,gasket);
      b.box(xx-d*.516,trayY+2.36,slitZ,.292,1.926,1.12,ochre);
      b.box(xx-d*.677,trayY+2.36,slitZ,.112,.238,.62,0xff6741,3.8);
      l.add(xx-d*.719,trayY+2.37,slitZ,0xff603b,1.649,.86);
      b.box(xx,21.792,slitZ,.692,.862,.672,amber,2.49);
    }
    const slot=new T.Group(),strand=new T.CylinderGeometry(1,1,1,6),glow=new T.MeshBasicMaterial({
      color:0xff5828,transparent:true,depthWrite:false,blending:T.AdditiveBlending});
    for(let j=0;j<3;j++){
      const o=new T.Mesh(strand,j===0?new T.MeshBasicMaterial({color:0xffefc2,toneMapped:false}):glow);
      o.rotation.z=PI*.5;o.scale.set(j?.085:.061,12.462,j===2?.827:j===1?.29:.052);
      o.renderOrder=5;slot.add(o);
    }
    slot.position.set(x,trayY+2.36,slitZ);
    slot.visible=false;root.add(slot);bars.push({slot,glow});
    const freight=new Plates();
    freight.box(0,-2.34,0,10.19,3.81,13.55,k?mirror:oxide);
    freight.box(0,-4.09,0,11.65,.488,14.242,gasket);
    freight.box(0,-.329,0,11.78,.658,14.61,grey);
    freight.box(0,.023,0,9.688,.05,12.751,iron);
    for(const d of [-1,1]){
      freight.box(5.81*d,-.87,0,.556,1.61,14.66,gasket);
      freight.box(5.5*d,.041,0,.211,.121,13.77,ochre);
      freight.box(0,-2.27,6.86*d,9.316,2.772,.227,carbon);
      freight.box(0,-1.6,7.016*d,7.694,.23,.164,w,2.62);
      for(const j of [-1,1]){
        freight.box(5.196*d,-2.181,6.781*j,.657,3.95,.876,ochre);
        freight.box(5.214*d,-4.482,5.72*j,1.49,.584,2.722,carbon);
        freight.box(4.85*d,.102,6.225*j,.435,.236,1.206,w,2.22);
      }
      for(let i=-6;i<=6;i++)freight.box(5.183*d,-2.51,i*.93,.33,2.643,.226,zinc);
      if(!low)for(let i=-7;i<=7;i++)freight.box(.562*i,-2.893,7.069*d,.355,1.35,.095,gasket);
    }
    for(let i=0;i<5;i++){
      const dx=(i-2)*1.69;
      freight.box(dx,.077,-4.34,1.51,.071,3.015,carbon);
      if(i!==2)freight.box(dx,.131,-4.34,1.162,.053,2.612,i%2?ivory:w,1.4);
    }
    freight.box(0,.068,4.2,8.33,.04,.291,ochre);
    const car=mount(freight.mesh(root,env.alloy,'passport carrier'),'cargo-'+k);
    car.position.set(x,trayY,originZ);
    const mark=new Plates();
    mark.box(0,.14,-4.34,1.162,.053,2.61,w,2.1);
    const tac=mark.mesh(car,env.alloy,'indicator / signature');
    cars.push(car);glyphs.push(tac);
  }
  // The desk overlooks both rail lines, with a narrow open roof path.
  b.box(0,19.443,59.86,21.63,1.114,18.944,gasket);
  b.box(0,18.24,60.12,18.9,1.48,18.358,iron);
  for(const k of [-1,1]){
    const x=k*8.682;
    for(const z of [52.37,67.24]){
      b.box(x,8.78,z,1.68,17.655,1.92,cement);
      b.beam(x,5.1,z,k*4.94,17.894,z,.876,oxide);
      b.box(x,2.71,z,1.944,.737,2.22,ochre);
    }
    b.beam(x,5.12,52.37,x,17.92,67.24,.536,iron);
    b.box(x,20.12,59.51,.419,.31,17.72,ivory);
    b.box(x,19.45,50.31,2.16,.162,.29,amber,2.47);
    b.box(k*5.3,19.635,69.43,6.182,.117,.264,ivory,1.61);
  }
  return (s,t)=>{
    for(const [k,car] of cars.entries()){
      const p=s?.loads?.[k]??sampleTray(s,k,t);
      car.position.copy(p);
      bars[k].slot.visible=p.departure!=null&&p.z-slitZ<26&&p.z-slitZ>=-8.144;
      bars[k].glow.opacity=.31+.17*sin(t*7.1);
      glyphs[k].visible=s?.used?.ink==null||k===s.firstLens;
    }
  };
}
export function inspectionYard(root,env,plan,b,l,low,rng,kit=null){
  env.rain.visible=false;
  const rep=kit?new Plates(low?0:1):b;
  for(let k=0;k<(low?32:55);k++){
    const angle=k*.193+sin(k*7.193)*.143;
    const r=199+rng()*64+(k>31?91:0);
    farWharf(rep,l,cos(angle)*r,-5,sin(angle)*r,18+rng()*30,15+rng()**2*64,20+rng()*39,true,kit,root,k);
  }
  for(const side of [-1,1]){
    gantry(rep,l,side*131,-3,-37,-side,1.67,true,kit,root);
    gantry(rep,l,side*111,-3,93,-side,1.1,true,kit,root);
    for(const lane of [-1,1]){
      const x=29*side+lane*2.18;
      b.box(x,.051,0,.28,.146,202,carbon);
      b.box(x,.117,0,.16,.079,202,zinc);
      for(let j=-13;j<=13;j++){
        b.box(x+lane*.39,.039,j*7.66,.43,.073,3.17,j%2?ivory:ochre);
        if(!low)b.box(x,.07,j*7.66,.86,.098,.41,iron);
      }
    }
    for(let j=0;j<6;j++){
      const z=94-j*35;
      const x=73*side;
      b.box(x,11.42,z,.737,22.87,.716,iron);
      b.box(x,21.86,z,1.77,3.74,5.8,gasket);
      b.box(x-side*.956,21.87,z,.35,3.162,5.47,white,2.37);
      if(j)b.line(x,19.04,z,x,19.04,z+35,.158,3.87,gasket,low?4:11);
    }
  }
  for(const o of plan.blocks){
    if(o.id.startsWith('optic'))base(root,b,l,o,low);
    else if(o.id.startsWith('gantry'))crane(root,b,l,o,low);
    else if(/^(fridge|outlet)/.test(o.id))containers(b,o,low,rng);
    else column(root,b,l,o,low);
  }
  const carriers=customsCars(root,env,b,l,low);
  if(kit)kit.replace(rep.mesh(root,env.alloy,'customs-skyline-legacy'));
  const boat=lostBoat(root,env),cell=weighZone(root,b,l,plan.sites.find(o=>o.passive),low,env);
  const eyes=[socket(root,env,-1,low),socket(root,env,1,low)];
  return (r,t)=>{
    const s=r.route;
    carriers(s,t);cell(s);boat(s);
    for(const update of eyes)update(s,r,r.time??t);
    const x=duty(s,r.time??t);
    if(x>=0){
      const pilot=r.units.find(u=>u.id===inspectorIds[x]);
      if(pilot)env.uniforms.spot.value.set(pilot.x,pilot.y+4,pilot.z);
    }
  };
}
