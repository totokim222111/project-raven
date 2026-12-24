// Shared fabrication details for the open-water locks. All solid members
// join the same Plates batch sampled by tools/dock_structures.mjs.
import * as T from 'three';
import {base,raiseShores,tones} from './far-shores.mjs';
import {dressBlocks,dressed} from './block-works.mjs';
const dark=0x18232c,gun=0x31404a,cap=0x899499,paint=0xc2b48c,rust=0xa75529;
const cold=0x8ddaff,amber=0xffa246;
const stripe=(b,x,y,z,w,d,t,light=0)=>b.face(x,y,z,w,0,0,0,0,-d,t,light);
// A person-sized reference on the inbound side of the near machinery.
// Attached on the existing service side, away from the interaction lanes.
function serviceLanding(b,l,x,y,z,low){
  const edge=x-2.04;
  b.box(x,y+1.28,z,.46,2.63,1.79,dark);
  b.box(x-.27,y+1.18,z,.13,2.31,1.44,rust);
  b.box(x-.36,y+1.62,z,.08,.61,.66,dark);
  b.box(x-.41,y+1.62,z,.04,.43,.51,amber,1.49);
  b.box(x-.37,y+2.71,z,.88,.22,2.3,gun);
  b.box(x-.64,y+2.58,z,.22,.09,1.25,0xffdb98,3.1);
  l.add(x-.72,y+2.57,z,0xffbe72,2.47,1.63);
  b.box(x-1,y-.18,z,2.1,.36,6.36,gun);
  b.box(edge,y-.19,z,.15,.23,6.41,paint);
  for(const side of [-1,1]){
    const q=z+side*3.11;
    b.beam(edge+.13,y-.33,q,x,y-2.06,q,.18,gun);
    b.box(edge,y+.54,q,.104,1.13,.104,paint);
    b.box(x-.4,y+.54,q,.104,1.13,.104,paint);
    b.box(x-1.21,y+1.08,q,1.74,.115,.12,rust);
    for(const dz of [1,2])b.box(edge,y+.54,z+side*dz,.093,1.12,.093,paint);
    for(const dy of [.56,1.08])b.box(edge,y+dy,z+side*1.84,.106,.12,2.6,dy>1?rust:paint);
    b.box(edge-.12,y*.5+.43,z+side*.51,.13,y+1.13,.128,rust);
  }
  const steps=Math.ceil(y/.31);
  for(let j=0;j<steps;j++)b.box(edge-.12,y*j/steps,z,.112,.091,1.09,cap);
  if(!low){
    for(let k=0;k<9;k++)b.box(edge+.28+.18*k,y+.012,z+1.98,.094,.031,1.28,dark);
    b.box(x-.37,y+1.02,z+.56,.17,.09,.32,paint);
  }
}

export function finishDocks(root,b,l,plan,n,low,seed,env=null){
  const warm=[10,12,15,19,23,25,27].includes(n);
  const signal=warm?amber:cold, trim=warm?rust:0x386987;
  const {x:X,z:Z}=plan.limits;
  const detail=!low;
  for(const o of plan.decks){
    const {x,y,z,w,d}=o;
    if(w<15||d<18)continue;
    // Flush drain channels, guide vanes and painted distances at crossing points.
    for(const side of [-1,1]){
      const lane=x+side*Math.min(13,w*.31);
      stripe(b,lane,y+.026,z,.86,d-.6,dark);
      stripe(b,lane+side*.66,y+.035,z,.12,d-.65,paint);
      for(let a=4;a<d-2;a+=8){
        const dz=z+d/2-a;
        stripe(b,lane,y+.038,dz,.58,4.8,gun);
        stripe(b,lane,y+.043,dz,.21,2.15,signal,1.45);
        stripe(b,lane-side*1.06,y+.049,dz,.94,.32,paint);
        if(detail)for(let k=0;k<5;k++)stripe(b,lane-side*(1+k*.33),y+.05,dz-1.2,.16,.85,rust);
      }
      for(let a=6;a<w-2;a+=12)stripe(b,x-w/2+a,y+.028,z+side*(d/2-1.1),7,.21,paint);
    }
    if(w>65)for(const e of [-1,1])for(let j=-1;j<2;j++){
      const px=x+e*w*.335,pz=z+j*d*.31;
      stripe(b,px,y+.028,pz,11.6,4.4,dark);
      for(let a=-4;a<=4;a++)stripe(b,px+a*1.19,y+.04,pz,.84,4.08,gun);
      stripe(b,px,y+.05,pz-1.88,10,.16,trim);
    }
  }
  if(n===14)serviceLanding(b,l,59.39,5.16,-12,low);
  if(n===18)serviceLanding(b,l,51.84,4.26,12,low);
  dressBlocks(b,l,plan.blocks,n,low,seed,{...base,...tones[n]},signal);
  // Machinery without a building of its own (rail heads, sluice doors, tuning towers) keeps the common service frame.
  for(const o of plan.blocks){
    if(n===14||n===18||dressed(n,o))continue; // Separate mirror and cryogenic structures.
    if(o.dynamic||o.h<7||o.d<5||o.w<5)continue;
    const {x,z,w,d,h}=o;
    const levels=Math.min(5,Math.ceil(h/8));
    for(const side of [-1,1]){
      const front=z+side*(d*.5+.22);
      for(const e of [-1,1]){
        const bx=x+e*(w*.5-.62);
        b.box(bx,h*.48,front,.91,h*.96,1.14,gun);
        b.box(bx,h*.8,front+side*.62,.52,h*.27,.18,trim);
        b.box(bx,1.6,front,1.6,3.2,2,cap,0,0,0,.65);
      }
      for(let j=0;j<levels;j++){
        const y=(j+.38)*h/levels;
        b.box(x,y,front,w-.6,1.16,.43,dark);
        const bays=Math.min(12,Math.max(2,Math.floor(w/2.9)));
        for(let k=0;k<bays;k++){
          const bx=x+(k-(bays-1)*.5)*(w-3)/bays;
          b.box(bx,y,front+side*.24,(w-3)/bays*.76,.45,.16,
            (j+k+n)%4===0?gun:j%2===0?signal:0xffddad,(j+k+n)%4===0?0:1.88);
        }
        if(detail)b.box(x,y+.89,front,w+.55,.22,1.35,cap);
      }
      for(const e of [-1,1]){
        const xx=x+side*(w/2+.17);
        b.beam(xx,1,z+e*(d/2-.48),xx,h*.76,z-e*(d/2-.48),.57,gun);
      }
    }
    b.box(x,h*.93,z,w+.42,.64,d+.42,dark);
    if(detail){
      b.box(x,h+.91,z,w*.63,1.82,d*.68,gun);
      for(const e of [-1,1])b.tube(x+e*w*.18,h+2.1,z,1.13,1.6,cap,10);
    }
    for(const e of [-1,1])b.box(x+e*(w/2-.63),h+1.05,z+d*.39,.28,1.7,.28,amber,3);
  }
  const shore=raiseShores(root,env,b,l,plan,n,low,seed);
  // Transit lights are air traffic only. One point batch for the entire port. A handful: under a closed ceiling more of them read as stars.
  const pts=new Float32Array((low?4:7)*3);
  for(let i=0;i<pts.length;i+=3){
    pts[i]=(seed()*2-1)*(X+95);pts[i+1]=37+seed()*54;pts[i+2]=-Z-6-seed()*53;
  }
  const geom=new T.BufferGeometry();geom.setAttribute('position',new T.BufferAttribute(pts,3));
  const lights=new T.Points(geom,new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,uniforms:{hue:{value:new T.Color(signal)},beat:{value:0}},
    vertexShader:`uniform float beat;varying float on;void main(){vec4 v=modelViewMatrix*vec4(position,1.);
      on=.18+.82*smoothstep(.72,.96,sin(beat*2.1+position.x*1.7));
      gl_Position=projectionMatrix*v;gl_PointSize=clamp(560./max(1.,-v.z),1.,5.);}`,
    fragmentShader:`uniform vec3 hue;varying float on;void main(){
      vec2 uv=gl_PointCoord*2.-1.;float d=dot(uv,uv);
      gl_FragColor=vec4(hue*1.6*on,.8*exp(-5.*d)*(1.-smoothstep(.62,1.,d)));
      #include <colorspace_fragment>
    }`
  }));
  lights.name='outer channel navigation lights';root.add(lights);
  return t=>{lights.material.uniforms.beat.value=t%3600;lights.position.x=26*Math.sin(t*.13);lights.position.y=1.8*Math.cos(t*.58);shore?.(t);};
}

