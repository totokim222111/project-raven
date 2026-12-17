// The return canal. Cast concrete flumes, radial sluices and travelling hoists.
// Each gate has one vertical degree of freedom, shared with the collision hull.
import * as T from 'three';
import {Plates,Lenses,stencil} from './tide-surface.mjs';
import {liftAt,rampY} from './reverse-lock.mjs';
const {sin,cos,PI}=Math;
const gun=0x273337,metal=0x536667,gold=0xc28a39,pale=0xbdb9a9,dark=0x111a1b,concrete=0x7c8079,
  rust=0x8e3928,orange=0xea693a,salt=0xdcdcd2,blue=0x287080,pilot=0x82daf8,haze=0xc2fff3;
export function spillWeather(){
  return {skyLight:new T.Vector3(.408,.536,.562),waterLight:new T.Vector3(.507,.431,.29),
    air:new T.Vector3(.092,.163,.161),sunDir:new T.Vector3(.56,.35,-.91).normalize(),
    portLight:new T.Vector3(.37,1.26,1.45),fog:.00772,wet:.94};
}
function dam(b,l,o,low){
  const {x,z,w,d,h}=o,s=Math.sign(x),a=x-s*(w/2),wide=o.id.startsWith('dam-');
  const light=wide?concrete:metal;
  b.box(x,h*.5-2.65,z,w,h+4.8,d,light,-.05,0,.7*s,.94);
  b.box(x,h-.417,z,w+.031,1.46,d+.861,gun);
  b.box(x,h+.267,z,w+.311,.59,d+.826,pale);
  for(const f of [-1,1]){
    const front=z+f*(d/2+.064);
    for(let i=0;i<6;i++){
      const dx=x+(.5-(i+.5)/6)*w;
      b.box(dx,h*.46,front,.572,h*.89,1.068,gun);
      if(!low){
        b.box(dx+.29,h*.46,front,.083,h*.81,1.129,gold);
        b.box(dx,h*.29,front,.84,.54,1.83,rust);
        b.box(dx,h*.74,front,.84,1.42,1.83,metal);
      }
    }
    b.box(x,h*.71,front,w,1.211,1.16,rust);
    b.box(x,h*.71+.715,front,w,.222,1.21,gold);
    if(wide)continue;
    b.box(x,h*.76,front,w*.947,3.07,2.5,gun);
    b.box(x,h*.801,front,w*.994,.412,3.327,metal);
    b.box(x,h*.771,front+f*1.266,w*.768,.694,.053,dark);
    for(let i=0;i<6;i++)b.box(x+(i-2.5)*1.79,h*.773,front+f*1.351,1.622,.372,.112,i===2?whiteSignal():haze,i%3?1.61:.45);
    b.box(a+2*s,h*.98,front,.52,4.66,.77,gold);
    b.box(a+2*s,h+2.28,front,.26,.86,.263,orange,24);
    l.add(a+2*s,h+2.41,front,orange,2.21,2.23,true);
  }
  if(wide)return;
  for(const t of [-1,1]){
    const dz=z+t*3.2;
    b.box(a-.26*s,h*.511,dz,1.29,h*.906,1.69,metal);
    b.box(a-.78*s,h*.507,dz,.314,h*.795,.35,gold);
    b.tube(a+3.34*s,h+1.071,dz,1.45,2.322,gun,8);
    b.tube(a+3.34*s,h+2.17,dz,1.56,.3,concrete,8);
    if(!low){
      b.tube(x+3.21*s,h*.55,dz,1.06,h*1.09,rust,12);
      for(let i=0;i<8;i++)b.tube(x+3.21*s,h*i/8+.6,dz,1.24,.281,gun,12);
    }
  }
  for(let i=0;i<3;i++){
    const dx=x+s*(i*1.77+.95),height=h+4+i*1.827;
    b.tube(dx,height*.5,z,.614,height,gun,8);
    b.tube(dx,height-.92,z,.739,1.17,rust,8);
  }
}
const whiteSignal=()=>0xffca7a;
function spillVeil(parent,env,z,low){
  const plane=new T.PlaneGeometry(32,1,low?8:28,1);
  plane.translate(0,-.5,0);
  const m=new T.ShaderMaterial({uniforms:env.uniforms,side:T.DoubleSide,forceSinglePass:true,transparent:true,depthWrite:false,
    vertexShader:`varying vec2 v;varying float depth;
      uniform float time;
      void main(){
        v=uv; vec3 p=position;
        p.z+=(1.-uv.y)*(.4+.17*sin(p.x*7.+time*3.));
        vec4 mv=modelViewMatrix*vec4(p,1.);
        depth=-mv.z;
        gl_Position=projectionMatrix*mv;
      }`,
    fragmentShader:`uniform sampler2D field;uniform float time,fog;
      varying vec2 v;varying float depth;
      void main(){
        vec4 a=texture2D(field,vec2(v.x*6.,v.y*.33-time*.58));
        vec4 b=texture2D(field,vec2(v.x*1.7,v.y*.23-time*.2));
        float s=smoothstep(.12,.76,a.a*.55+b.b*.65);
        float holes=smoothstep(.12,.31,texture2D(field,vec2(v.x*1.4,.17+time*.002)).r);
        float h=1.-smoothstep(.02,.25,v.y);
        vec3 color=mix(vec3(.18,.3,.29),vec3(.71,.81,.78),s*.69+h*.44);
        gl_FragColor=vec4(color,clamp(holes*(s*.7+.18+h*.17)*exp(-depth*fog),0.,1.));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`});
  const sheet=new T.Mesh(plane,m);sheet.name='spill veil';sheet.position.z=z+1.512;parent.add(sheet);
  return sheet;
}
function gate(parent,env,b,l,o,low){
  const z=o.z;
  const shutter=new Plates(low?0:1);
  shutter.box(0,8.17,0,33.6,18.64,2.3,blue);
  for(const f of [-1,1]){
    for(let i=0;i<10;i++){
      const x=(i-4.5)*3.282;
      shutter.box(x,8.132,f*1.113,.345,18.392,.563,gun);
      shutter.box(x+.212,8.132,f*1.338,.079,18.392,.172,metal);
      if(!low)for(let j=0;j<4;j++){
        const y=j*4.233;
        shutter.beam(x-1.543,y-.92,f*1.167,x+1.546,y+3.31,f*1.167,.174,metal);
      }
    }
    for(let n=0;n<4;n++)shutter.box(0,n*4.214+.43,f*1.284,33.2,.48,.42,gun);
    shutter.box(0,13.03,f*1.55,32.79,.62,.093,gold);
    shutter.box(0,2.82,f*1.47,32.79,.928,.12,pale);
    shutter.box(0,8.74,f*1.729,12.32,7.817,.435,gun);
    for(const s of [-1,1])shutter.box(s*6.09,8.56,f*1.98,.254,7.079,.106,gold);
  }
  const face=shutter.mesh(parent,env.alloy,o.id);
  face.position.z=z;
  stencil(face,o.id.split('-').at(-1),0,8.88,2.094,9.815,5.62,{tone:'#d4ddcb',glow:.86,plate:null});
  // Enough headroom for a rider above the highest point of the open
  // shutter. The sides support the bridge, leaving the lane clear.
  const head=16.4;
  for(const s of [-1,1]){
    const X=19.47*s;
    for(const k of [-1,1]){
      b.box(X,41.51,z+2.44*k,2.04,16.18,1.81,gun);
      b.box(X,41.51,z+3.25*k,.83,16.32,.247,metal);
      b.box(X,42.28,z+3.42*k,.16,11.2,.215,pilot,2.76);
    }
    b.box(X,34.73,z,3.15,2.63,8.03,concrete);
    b.box(X,48.16,z,3.68,2.26,7.02,rust);
    for(let i=0;i<3;i++)b.beam(X,35.8+i*4,z-2.51,X,39.8+i*4,z+2.51,.61,metal,.42,1.01);
  }
  b.box(0,head+34.342,z,38.72,2.52,5.14,rust);
  b.box(0,head+35.73,z,38.73,.22,5.47,concrete);
  b.box(0,head+33.206,z+1.489,33.98,.72,2.686,gun);
  b.box(0,head+31.862,z,33.483,1.921,2.119,gun);
  b.box(0,head+30.916,z+1.172,32.44,.297,.352,metal);
  for(let k=-3;k<=3;k++){
    const x=k*4.68;
    b.box(x,head+32.81,z+2.48,2.932,.312,.758,whiteSignal(),4.74);
    l.add(x,head+32.711,z+3,whiteSignal(),3.22,1.12);
    b.box(x,head+35.961,z+2.475,.123,1.891,.139,gold);
    if(!low){
      b.beam(x-2.29,head+33.4,z+2.67,x+2.23,head+35.16,z+2.67,.174,pale);
      b.beam(x+2.21,head+33.23,z-2.67,x-2.31,head+35.34,z-2.67,.147,pale);
      for(let i=0;i<6;i++)b.box(x-2.18+i*.778,head+34.648,z+2.55,.078,1.98,.128,gun);
    }
  }
  b.box(0,head+36.68,z+2.475,36.8,.139,.139,gold);
  for(const s of [-1,1]){
    b.box(17.02*s,16.142+head*.5,z+1.79,.315,32.44+head,.31,gun);
    b.box(17.02*s,16.142+head*.5,z+1.976,.153,32.44+head,.19,gold);
    b.box(16.55*s,15.91,z+2.97,.295,26.47,.354,pilot,2.89);
    for(let i=0;i<6;i++)l.add(16.55*s,i*4.14+3.43,z+3.2,pilot,.866,2.83);
    b.box(14.256*s,head+37.312,z,3.51,3.34,4.13,gun);
    b.box(14.256*s,head+38.91,z,3.746,.485,4.32,concrete);
    b.line(14.256*s,head+39.3,z,14.256*s,head+43.25,z-53,.182,4.11,dark);
  }
  const sheet=spillVeil(parent,env,z,low);
  return (s,t)=>{
    const f=liftAt(s,o.id,t);
    face.position.y=f*20.2;
    sheet.position.y=face.position.y-1.13;
    sheet.scale.y=1.41+f*20.2;
    sheet.visible=f>.015&&f<.95;
  };
}

function echoPipe(parent,env,x,z,y,size,low){
  const a=new Plates(low?-1:1),l=new Lenses();
  const n=low?12:28;
  a.tube(0,0,0,4.18,10,gun,n,0,4.35,false);
  a.tube(0,4.4,0,4.35,.68,rust,n,0,4.5);
  a.tube(0,4.75,0,4.042,.666,pale,n);
  a.tube(0,4.849,0,3.842,.533,dark,n);
  for(let k=0;k<n;k++){
    const q=k*2*PI/n;
    const dx=sin(q),dz=cos(q);
    a.box(dx*4.21,5.093,dz*4.21,.247,.28,.245,metal,0,q);
    if(!low)a.box(dx*3.64,5.165,dz*3.64,.157,.142,.427,greySignal(k),1.62,q);
    a.beam(dx*.494,5.03,dz*.494,dx*3.71,5.25,dz*3.71,.219,gun);
  }
  a.tube(0,5.27,0,.937,.374,metal,n);
  a.tube(0,5.53,0,.726,.267,whiteSignal(),n,22);
  l.add(0,5.55,0,whiteSignal(),2.55,2.55,true);
  const mouth=a.mesh(parent,env.alloy,'outfall');l.mesh(mouth,env,true);
  mouth.position.set(x,y,z);mouth.rotation.x=PI*.5;mouth.scale.setScalar(size);
  return mouth;
}
function greySignal(k){return k%3?metal:gold;}
// Paired cable galleries at the ends of a truss. The centre of the
// inclined chord stays clear across its whole length. The shoes cantilever
// outside it, with visible bearings, slings and descending counterweights.
function windingTower(b,lights,s,z,Y,low,lane,sway){
  const centre=62.4*s,cols=low?10:22;
  const colour=lane%2?0x765548:0x5f7675;
  for(const k of [-1,1]){
    const Z=z+k*5.81;
    b.box(centre,Y*.5-1,Z,4.61,Y+4,2.36,concrete);
    b.box(centre-s*2.31,Y*.51,Z,1.26,Y+1.2,1.58,gun);
    b.box(centre-s*2.99,Y*.51,Z,.24,Y+.86,.59,gold);
    b.beam(53.33*s,Y-7.52,Z,centre,Y-21.3,Z,1.19,metal,0,1.49);
    b.box(59.8*s,Y-7.13,Z,14.51,1.24,2.117,gun);
    b.box(57.26*s,Y-6.25,Z,9.39,.566,2.78,colour);
    b.box(57*s,Y+3.23,Z,2.15,20.55,2.03,colour);
    b.box(61.8*s,Y+13.52,Z,14.86,2.02,2.11,gun);
    if(!low){
      for(let i=0;i<6;i++){
        const h=Y-3.4+i*3.008;
        b.beam(s*56.8,h,Z,63*s,h+2.31,Z,.213,gun,0,.41);
        b.box(56.88*s,h,Z,2.51,.209,2.38,pale);
        b.box(62*s,h,Z,1.89,.57,1.17,gun);
      }
      b.line(55*s,Y+12.56,Z,41*s,Y+.42*(16+sway*5.45)+1.,z+k*2.21,.107,2.24,gun,7);
      b.box(s*55,Y+14.643,Z,2.8,.34,2.29,salt);
    }
    // Each sheave remains open through the wheel.
    const x=61.34*s,H=Y+6.84,outer=5.47;
    b.beam(x,H,Z-1.9,x,H,Z+1.9,2.51,gun,0,2.11);
    let px=x,py=H+outer;
    for(let j=1;j<=cols;j++){
      const a=2*PI*j/cols,sn=sin(a),cs=cos(a);
      const dx=x+sn*outer,dy=H+cs*outer;
      b.beam(px,py,Z,dx,dy,Z,.916,rust,0,1.61);
      if(j%2===0)b.beam(x,H,Z,dx,dy,Z,.454,metal,0,.634);
      if(!low){
        b.beam(px,py,Z+k*.82,dx,dy,Z+k*.82,.263,0xad8d59,0,.13);
        b.box(dx,dy,Z-k*.948,.23,.26,.27,dark);
      }
      px=dx;py=dy;
    }
    for(const d of [-1,1]){
      const xb=x+d*outer;
      b.beam(xb,H,Z,xb,Y-26.72,Z,.234,gun,0,.235);
      if(!low)for(const dk of [-1,1])b.beam(xb,H,Z+dk*.49,xb,Y-26.72,Z+dk*.49,.114,dark);
    }
    b.box(55.87*s,Y-29.73,Z,3.63,6.21,2.81,0x303939);
    b.box(55.87*s,Y-27.02,Z,3.94,.74,3.11,gold);
    b.box(55.87*s,Y-32.41,Z,3.94,.79,3.11,colour);
    b.box(54*s,Y-30.91,Z,.317,1.43,1.69,metal);
    b.box(56.17*s,Y+14.98,Z,.38,.77,.416,orange,27);
    lights.add(56.17*s,Y+15.01,Z,orange,2.22,1.71,true);
  }
  b.box(s*60,Y-6.17,z,16.8,.42,14.28,concrete);
  b.box(s*59.27,Y+13.78,z,17.57,.611,14.59,metal);
  for(const k of [-1,1]){
    b.beam(51.22*s,Y+13.21,z+k*5.81,57*s,Y+5.8,z+k*5.81,.69,gun,0,1.26);
    b.box(50.79*s,Y+13.38,z+k*5.81,.69,.73,2.046,rust);
  }
  b.box(50.97*s,Y+14.104,z,.23,.031,14.42,gold);
  // The machinery deck is a separate navigable level.
  b.box(s*62.4,Y+15.91,z,9.2,4.31,12.62,colour);
  b.box(s*57.41,Y+16.66,z,1.064,1.296,10.83,dark);
  b.box(s*57.2,Y+18.15,z,2.84,.39,13.16,gun);
  for(let j=0;j<6;j++)b.box(56.825*s,Y+16.57,z+(j-2.5)*1.774,.131,.719,1.58,
      j===1||j===4?pilot:0x334447,j===1||j===4?1.86:0);
  b.tube(s*65,Y+23,z-3,.334,10.21,pale,6);
  b.tube(s*65,Y+28,z-3,.495,.773,rust,6);
  b.box(65*s,Y+28.68,z-3,.336,.465,.345,orange,24);
  lights.add(65*s,Y+28.74,z-3,orange,3.21,2.36,true);
  if(!low){
    for(let i=0;i<3;i++){
      b.tube(s*61.3,Y+19.11,z+2.48*(i-1),1.04,2.18,gun,10);
      b.tube(s*61.3,Y+20.17,z+2.48*(i-1),1.16,.36,concrete,10);
    }
    for(let j=0;j<8;j++){
      const k=z+(j-3.5)*1.88;
      b.box(50.62*s,Y+14.79,k,.079,1.499,.111,pale);
      b.box(52.797*s,Y-5.394,k,.133,1.82,.139,metal);
    }
    for(const h of [.7,1.42]){
      b.box(50.62*s,Y+14+h,z,.097,.082,13.24,colour);
      b.box(52.797*s,Y-6.04+h,z,.091,.087,13.24,gold);
    }
  }
}
function lockyard(b,l,seed,low){
  for(const s of [-1,1]){
    // The upright ribs continue well above the observer. Bassins remain
    // navigable past the cutoff of the distant facades.
    for(let i=0;i<11;i++){
      const z=i*32.51-151,x=s*(77+seed()*14),h=23+seed()*84;
      b.box(x,h*.5-4,z,26,h+8,32.78,i%3===0?0x66635c:i%3===1?0x4d5b5b:0x333e45,-4);
      b.box(x-14*s,h*.5-3,z-11.16,5,h+11,6.5,concrete);
      b.box(x,h*.87,z,30,1.43,32.68,rust);
      for(let j=0;j<4;j++)b.box(x-13.3*s,h*.86-2.21*j,z,.92,.667,29.3,gun);
      b.box(x-13.8*s,h*.86-4.41,z,.082,.296,22.21,whiteSignal(),1.91);
      b.tube(x,h+6,z,3.41,18,gun,8);
      b.tube(x,h+13,z,3.53,1.22,rust,8);
      b.tube(x,h+15.51,z,.323,1,orange,6,26);
      l.add(x,h+15.74,z,orange,2.78,2.93,true);
      if(!low){
        const tx=x-8*s;
        b.box(tx,h+2.07,z-5,7.27,6.274,13.57,gun);
        b.box(tx,h+5.19,z-5,8.631,.79,14.671,concrete);
        b.box(tx-4*s,h+3.67,z-5,1.37,.94,12.149,dark);
        for(let k=0;k<7;k++){
          if(k%3===i%3)continue;
          b.box(tx-4.749*s,h+3.56,z-10+1.684*k,.139,.45,1.51,haze,1.349);
        }
        b.tube(x,h+14.54,z,3.608,.348,salt,12);
        b.tube(x,h+15.02,z,2.826,.067,dark,12);
        if(i%3!==1){
          b.tube(x+6.2*s,h+9.8,z-5,1.475,20.32,metal,12);
          b.tube(x+6.2*s,h+16.94,z-5,1.567,2.27,rust,12);
          b.tube(x+6.2*s,h+19.45,z-5,1.629,.377,pale,12);
        }else{
          b.box(tx,h+10.25,z-9,1.71,9.96,1.94,gun);
          b.box(tx,h+17.75,z-9,.39,10.82,.34,metal);
          b.beam(tx,h+12.17,z-9,tx,h+14.71,z+8,.563,gun);
          b.line(tx,h+15.98,z-9,tx,h+14.79,z+8,.101,.36,dark,5);
        }
        // Offset pipe saddles leading into the wall.
        for(let j=0;j<4;j++){
          const k=z-9+j*4.4;
          b.tube(x-14*s,h*.31,k,1.614,h*.78,j%2?gun:metal,10);
          b.tube(x-14*s,h*.61,k,1.701,1.578,rust,10);
          b.beam(x-14*s,h*.68,k,x-11.51*s,h*.74,k,3.06,metal,0,3.11);
          b.box(x-14*s,h*.369,k,3.49,1.088,3.528,gun);
        }
      }
    }
    for(let i=-3;i<=3;i++){
      const z=i*45.84+8,sway=sin(i*.82);
      b.beam(s*71,62+sway*9.55,z,0,78+sway*15,z,1.92,metal,0,4.979);
      b.beam(s*71,55+sway*9.55,z,0,71+sway*15,z,.75,gun,0,2.12);
      for(let j=0;j<7;j++){
        const x=s*(j+1)*10.143;
        const y=78+sway*15-(16+sway*5.45)*(j+1)/7;
        b.beam(x,y,z,x-10.143*s,y+2.35-7,z,.913,metal);
        b.box(x,y-.981,z,.987,.462,4.13,gun);
      }
      if(Math.abs(i)%2===1)windingTower(b,l,s,z,62+sway*9.55,low,i,sway);
      if(low)for(const k of [-1,1]){
        const H=78+sway*15;
        b.beam(0,H+.797,z+k*2.13,s*71,H-(16+sway*5.45)+.797,z+k*2.13,.41,0xb3944c,0,.174);
      }
      if(!low){
        // Narrow edge straps, plate joints and wind braces. Conductors and
        // stiffeners sit outside or below the walking face.
        const H=78+sway*15,slope=(16+sway*5.45)/71;
        for(const k of [-1,1]){
          const Z=z+k*2.382;
          b.beam(0,H+.74,Z,s*71,H-71*slope+.74,Z,.25,gun,0,.34);
          b.beam(0,H-.87,Z,s*71,H-71*slope-.87,Z,.283,gun,0,.31);
          b.beam(0,H+.797,z+k*2.13,s*71,H-71*slope+.797,z+k*2.13,.41,0xb3944c,0,.174);
          for(let j=0;j<7;j++){
            const x=s*(j+.5)*10.143,y=H-Math.abs(x)*slope;
            b.box(x,y-.015,Z,.463,1.96,.711,metal);
            b.box(x,y+.325,z+k*2.76,.31,.456,.109,0xdaa359);
            if(j%2!==0)continue;
            b.box(x,y-.12,z+k*2.968,.49,.719,.777,gun);
            b.box(x,y+.24,z+k*3.06,.351,.146,.441,pilot,2.4);
            l.add(x,y+.4,z+k*3.06,pilot,1.87,.889);
          }
        }
      }
      if(s<0)b.line(-78,55+sway*9.55,z+2.12,78,55+sway*9.55,z+2.12,.163,7+2*sway,gun,low?8:19);
    }
    for(let i=0;i<67;i++){
      const z=-111+i*3.33;
      b.box(8.64*s,.029,z,.235,.041,1.68,pale);
      if(i%3===0){
        b.box(s*9.54,.401,z,.482,.761,.64,gun);
        b.box(s*9.54,.841,z,.316,.165,.58,pilot,2.34);
        l.add(s*9.54,1.082,z,pilot,1.73,1.03);
      }
    }
    b.box(s*8.27,.021,0,.12,.024,231,gold);
  }
}
// Two guide columns take the weight of a maintenance platform while
// leaving its seaward side open. Beam marks sit outside the walking face.
function transfer(root,env,plan,b,l,low){
  const o=plan.sites.find(q=>q.id==='cage'),{x,z}=o;
  const lift=new Plates(low?0:1);
  lift.box(x,-.14,z,12.4,1.36,12.1,gun,-31);
  for(const side of [-1,1]){
    const t=z+5.33*side,X=x+7.62;
    b.box(X,29.34,t,1.57,60.92,2.33,metal,-1);
    b.box(X-.83,29.24,t,.411,58,1.31,gun);
    b.box(X-.93,29.24,t,.351,58,.37,gold);
    b.box(X,9.03,t,2.19,19.01,2.97,metal);
    for(let j=0;j<7;j++)b.box(X,4.4+8.4*j,t,2.13,.789,2.55,gun);
    b.box(X,60.06,t,2.7,3.26,3.21,rust);
    b.box(X,61.89,t,2.93,.391,3.57,dark);
    b.box(X,62.43,t,.441,.541,.447,orange,5.6);
    l.add(X,62.78,t,orange,3.88,1.61);
    lift.box(x+5.87,1.34,t,1.29,4.41,1.26,metal);
    lift.box(x+5.87,3.78,t,1.34,.52,1.38,gold);
    lift.box(x+5.87,4.16,t,.382,.33,.397,pilot,3.17);
    lift.box(x,.554,z+side*5.76,11.2,.027,.382,gold);
    lift.box(x-.28,.552,z+side*4.38,7.52,.029,.18,pale);
    lift.box(x,-.61,t,12.7,.89,1.02,metal,-1);
    for(let j=0;j<8;j++)lift.box(x+4.8-1.33*j,.57,z+side*5.76,.64,.022,.38,dark);
    // Paired chevrons are the same height as the non-slip surface.
    for(const dir of [-1,1])lift.beam(x-1.63,.566,z+1.36*side,x-1.63+1.93*dir,.566,z+1.36*side+1.29,.023,0xe4c678,1.23,.266);
  }
  b.box(x+7.62,60.3,z,2.61,1.77,10.92,gun);
  const sections=low?5:9;
  for(let i=0;i<sections;i++){
    const y=.73+i*58.4/sections;
    b.beam(x+8.44,y,z-5.31,x+8.44,y+58.4/sections,z+5.31,.471,metal,0,.42);
    b.beam(x+8.44,y,z+5.31,x+8.44,y+58.4/sections,z-5.31,.471,metal,0,.42);
  }
  for(const site of plan.sites.filter(s=>s.slope)){
    const sign=Math.sign(site.x);
    for(const face of [-1,1]){
      const Z=site.z+2.67*face;
      for(const j of [-1,1]){
        const X=site.x+j*5.61,Y=site.crown-Math.abs(X)*site.slope;
        b.box(X,Y-.13,Z,.43,1.12,.52,gun);
        b.box(X,Y+.49,Z,.32,.344,.367,0xffcd66,4.57);
        l.add(X,Y+.73,Z,0xffbd55,2.74,1.41);
      }
      b.beam(site.x-5.6,site.y+sign*site.slope*5.6-.536,Z,site.x+5.6,site.y-sign*site.slope*5.6-.536,Z,.18,gold,.59,.146);
    }
  }
  return lift.mesh(root,env.alloy,'lift-basket');
}
export function spillSite(root,env,plan,b,lamp,low,rng){
  const basket=transfer(root,env,plan,b,lamp,low);
  const gates=[];
  for(const block of plan.blocks){
    if(block.dynamic)gates.push(gate(root,env,b,lamp,block,low));
    else if(block.id.startsWith('pier-')||block.id.startsWith('dam-'))dam(b,lamp,block,low);
    else {
      const {x,z,w,h,d}=block;
      b.box(x,h*.5-1.74,z,w,h+3.47,d,metal,-1);
      b.box(x,h-.391,z,w+1.78,.91,d+1.64,rust);
      b.box(x,h*.62,z,w+1.42,.36,d+1.21,pale);
      b.box(x,h*.62-.57,z,w+1.04,.76,d+.89,dark);
      for(let i=-1;i<=1;i++){
        b.box(x+w*i*.352,h*.62-.521,z+d*.5+.513,w*.237,.218,.114,haze,2.1);
        b.box(x+w*i*.346,h+.81,z,2.51,1.56,d*.71,gun);
        b.box(x+w*i*.346,h+1.62,z,2.51,.22,d*.71,concrete);
      }
    }
  }
  lockyard(b,lamp,rng,low);
  echoPipe(root,env,7.2,-100,5.76,1.42,low);
  for(let i=-3;i<=3;i++){
    const x=i*19.43;
    const h=49-Math.abs(i)*4.64;
    b.box(x,h*.5-1,-151,20,h+2,28,metal);
    b.box(x,h-3.43,-151,20,3.48,29,rust);
    echoPipe(root,env,x,-143,11.67,2.13,low);
    if(!low)echoPipe(root,env,x,-143,28.67,1.54,low);
  }
  const g=plan.sites[0],x=g.x-2.936,z=g.z-.57;
  b.box(x,6.79,z,1.262,13.8,.841,concrete);
  b.box(x,6.64,z+.473,1.166,12.24,.11,gun);
  b.box(x,9.32,z+.61,1.153,.524,.121,gold,2.5);
  for(let i=0;i<24;i++)b.box(x+.44-(i%4===0?.316:.094),i*.459+1,z+.62,i%4===0?.92:.38,.084,.082,pale);
  stencil(root,'−1',x,12.372,z+.583,.95,.617,{tone:'#dbe0ca',plate:null,glow:1.6});
  stencil(root,'1986',-24.26,14.09,57.71,9.13,3.29,{plate:null,glow:1.25,tone:'#e7dfcb'});
  env.rain.visible=false;
  return (run,t)=>{
    const s=run.route;if(!s)return;
    basket.position.y=rampY(s,run.time);
    for(const gate of gates)gate(s,t);
    env.water.position.y=run.stage.groundHeight();
    const point=s.step?.site;
    if(point)env.uniforms.lantern.value.set(point.x,point.y+.646,point.z+2.618);
    env.uniforms.spot.value.set(run.actor.x,run.actor.y+3.64,run.actor.z+.5);
  };
}
