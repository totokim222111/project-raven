// Shared fabrication details for the open-water locks. All solid members
// join the same Plates batch sampled by tools/dock_structures.mjs.
import * as T from 'three';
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

export function finishDocks(root,b,l,plan,n,low,seed){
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
  for(const o of plan.blocks){
    if(n===14||n===18)continue; // Separate mirror and cryogenic structures.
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
  // Receding breakwaters and lattice cranes stay outside the combat envelope.
  for(const side of [-1,1]){
    for(let i=0;i<(detail?21:10);i++){
      const x=side*(X+28+seed()*69),z=(seed()*2-1)*(Z+30);
      const h=14+seed()*41,w=9+seed()*18;
      // Boiler house, offset exhaust, a cantilevered control room and an
      // insulated service riser. Keep the silhouette readable in haze.
      const front=x-side*w*.5,top=h-3,ex=x+side*w*.17,ez=z+(i%2?4:-3.8);
      b.box(x,h*.5-3,z,w,h,18,i%2?gun:0x48505a,0,0,0,.91);
      b.box(x+side*w*.16,top+.37,z-2,w*.58,3.1,11,gun,0,0,0,.68);
      b.box(x,top,z,w+.6,.71,18.61,cap);
      b.tube(ex,top+6.2,ez,2.06,12.6,dark,detail?18:9,0,1.38);
      b.tube(ex,top+11.2,ez,1.72,1.08,rust,12);
      b.tube(ex,top+12.7,ez,1.68,.53,cap,12);
      b.tube(ex,top+13.05,ez,1.33,.26,dark,12);
      b.box(ex-side*1.45,top+13.25,ez,.24,.48,.24,0xff5631,4.2);
      l.add(ex-side*1.57,top+13.4,ez,0xff4722,4.7,3.3);
      const room=top-Math.min(5,h*.22);
      b.box(front,room,z,3.8,3.6,14,dark,0,0,0,.87);
      b.box(front-side*.42,room+1.86,z,4.1,.52,15.04,cap);
      b.box(front-side*.18,room-1.74,z,4.28,.55,14.93,trim);
      for(let j=-3;j<=3;j++){
        if((i*11+j+31)%7<2)continue;
        const warm=(i*7+j+13)%4!==0;
        const col=warm?0xffbc74:0x93cbee;
        b.box(front-side*1.86,room+.34,z+j*1.78,.12,.86,1.45,col,52);
        if(j%2===0)l.add(front-side*2.06,room+.37,z+j*1.78,col,3.6,2.14);
      }
      if(detail)for(const dir of [-1,1]){
        b.beam(front-side*1.36,room-1.95,z+dir*5,front+side*1.03,room-5.25,z+dir*5,.47,cap);
        b.tube(front+side*.9,top*.47,z+dir*7.71,.58,top*.94,dir===1?trim:cap,8);
        b.box(x-side*w*.23,top*.47,z+dir*9.3,1.57,top*.96,1.33,dark,0,0,0,.63);
      }
    }
    for(let i=0;i<(detail?5:3);i++){
      const x=side*(X+10+i*3),z=Z*.46-i*Z*.42,h=32+((n+i*2)%5)*6;
      b.box(x,0,z,21,6,23,gun);
      for(const s of [-1,1]){
        b.beam(x,1,z+s*8,x,h,z+s*1.8,2.7,trim);
        b.beam(x,h,z,x-side*22,h+8,z+s*1.6,.93,cap);
        b.beam(x,h+12,z,x-side*22,h+8,z+s*1.6,.22,dark);
      }
      b.box(x,h,z,14,3.8,8,gun);
      b.box(x-side*5.91,h+.18,z,3.1,2.47,6.5,dark);
      b.box(x-side*6.34,h+1.55,z,3.53,.34,7.1,cap);
      for(const dz of [-2,-1,0,1,2])b.box(x-side*7.54,h+.62,z+dz,.16,1.06,.81,0xffcc8d,52);
      l.add(x-side*7.86,h+.62,z,0xffb169,6.5,3.4);
      if(detail)for(const dir of [-1,1]){
        for(let k=0;k<7;k++){
          const u=k/7,v=(k+1)/7;
          const ax=x-side*22*u,bx=x-side*22*v;
          b.beam(ax,h+u*8+2.43,z+dir*u*1.6,bx,h+v*8+2.43,z+dir*v*1.6,.28,trim);
          b.beam(ax,h+u*8+(k%2?2.43:0),z+dir*u*1.6,bx,h+v*8+(k%2?0:2.43),z+dir*v*1.6,.28,cap);
        }
        b.beam(x,2,z+dir*6,x,h*.6,z-dir*4,.62,gun);
      }
      b.box(x,h+6,z,1.7,13,1.7,cap);
      b.tube(x,h+12.66,z,.81,.47,dark,10,0,.66);
      b.tube(x,h+13.15,z,.39,.54,0xff5b31,10,3.2);
      b.tube(x,h+13.49,z,.54,.14,cap,10);
      if(detail)for(const e of [-1,1])b.box(x+e*.43,h+13.12,z,.076,.73,.16,dark);
      l.add(x,h+13.6,z,0xff4026,5.1,4);
      b.line(x,h+10,z,x,-1,z+24,.23,2.3,dark,8);
      if(detail){
        b.beam(x-side*21,h+7.8,z,x-side*21,h-2,z,.12,dark);
        b.box(x-side*21,h-2,z,1.23,.9,1.23,rust);
      }
    }
  }
  // Transit lights are air traffic only. One point batch for the entire port.
  const pts=new Float32Array((low?16:45)*3);
  for(let i=0;i<pts.length;i+=3){
    pts[i]=(seed()*2-1)*(X+95);pts[i+1]=37+seed()*54;pts[i+2]=-Z-6-seed()*53;
  }
  const geom=new T.BufferGeometry();geom.setAttribute('position',new T.BufferAttribute(pts,3));
  const lights=new T.Points(geom,new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,uniforms:{hue:{value:new T.Color(signal)}},
    vertexShader:`void main(){vec4 v=modelViewMatrix*vec4(position,1.);
      gl_Position=projectionMatrix*v;gl_PointSize=clamp(665./max(1.,-v.z),1.,6.);}`,
    fragmentShader:`uniform vec3 hue;void main(){
      vec2 uv=gl_PointCoord*2.-1.;float d=dot(uv,uv);
      gl_FragColor=vec4(hue*1.6,.8*exp(-5.*d)*(1.-smoothstep(.62,1.,d)));
      #include <colorspace_fragment>
    }`
  }));
  lights.name='outer channel navigation lights';root.add(lights);
  return t=>{lights.position.x=26*Math.sin(t*.13);lights.position.y=1.8*Math.cos(t*.58);};
}

