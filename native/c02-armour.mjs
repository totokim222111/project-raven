// C-02 in the field: one leg drawn four times and one trunk, two draw calls and a veil of lamp light. The shape and how
// open every corner of it lies are baked (tools/bake_c02.py); its paint is weathered, frosted and lit here by the
// chapter's own light (render/place-light.mjs). c02-rig.mjs moves its bones, camel-layout.mjs its legs.
import * as T from 'three';
import {placeShader,placeUniforms} from '../render/place-light.mjs';
import {fetchArmour} from './c01-armour.mjs';
import {lightVeil} from './socket-radiance.mjs';
import {limbBones,trunkBones,limbPose,trunkPose,size,thigh,deck,domes,coreZ,headAt,mountAt,gunAt} from './c02-rig.mjs';

const {PI,sin,cos,exp,atan2,hypot,min,max}=Math;
const {clamp,smoothstep}=T.MathUtils;
const legs=4,cold=new T.Color(.10,.72,1);

const vertex=/*glsl*/`
attribute vec4 lean,kind;attribute vec2 ink;
uniform float unit;
uniform vec4 joints[JOINTS];
#ifdef LIMB
uniform vec4 legs[4];
flat varying vec4 leg;
#endif
varying vec3 at,facing,seat,seatN,hold,holdN;varying vec2 st,dec;varying float open;
flat varying vec3 part;
void main(){
  vec4 p=vec4(position*unit,1.);float code=kind.z;int row=int(kind.x+.5)*3;
  #ifdef LIMB
    leg=legs[gl_InstanceID];row+=gl_InstanceID*BONES*3;float own=float(gl_InstanceID)*10.+kind.x;
  #else
    float own=kind.x;
  #endif
  vec4 a=joints[row],b=joints[row+1],c=joints[row+2];
  hold=vec3(dot(a,p),dot(b,p),dot(c,p));holdN=vec3(dot(a.xyz,lean.xyz),dot(b.xyz,lean.xyz),dot(c.xyz,lean.xyz));
  vec4 w=modelMatrix*vec4(hold,1.);
  seat=p.xyz;seatN=lean.xyz;at=w.xyz;facing=mat3(modelMatrix)*holdN;
  st=uv;dec=ink/4096.;open=max(0.,lean.w);part=vec3(own,kind.y,code>254.5?-1.:code);
  gl_Position=projectionMatrix*viewMatrix*w;
  #ifdef LIMB
    // The plates a broken leg has thrown off.
    if(kind.w>.5&&leg.w>0.)gl_Position=vec4(0.,0.,2.,1.);
  #endif
}`;

const fragment='#define PLACE_FLEET\n#define PLACE_RUNS .22\n'+placeShader+/*glsl*/`
uniform sampler2D trim,marks;
uniform float clock,charge,struck,hurt,alive,ports,lift,frost;
uniform vec3 muzzle;
varying vec3 at,facing,seat,seatN,hold,holdN;varying vec2 st,dec;varying float open;
flat varying vec3 part;
#ifdef LIMB
flat varying vec4 leg;
#endif
const vec3 cold=vec3(.10,.72,1.);
float waver(vec3 p){return .5+.5*sin(p.x*1.7+clock*2.3)*sin(p.y*2.1-clock*3.1+p.z*.9);}
#ifdef LIMB
// Lumps without a pattern, for coals. Products of sines read as a tartan.
float lump(vec3 p){
  vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  vec4 k=vec4(0.,1.,57.,58.)+dot(i,vec3(1.,57.,113.)),a=fract(sin(mod(k,289.)*12.9898)*4375.85),b=fract(sin(mod(k+113.,289.)*12.9898)*4375.85);
  vec4 m=mix(a,b,f.z);vec2 n=mix(m.xz,m.yw,f.x);return mix(n.x,n.y,f.y);
}
#endif
// The cold bands of the two tanks are rings of light once their collars are up.
vec3 bands(vec3 p,vec3 n){
  float sum=0.;
  for(int i=0;i<2;i++){
    vec2 q=p.xz-vec2(0.,i==0?DOME_F:DOME_R);float r=length(q);
    vec3 L=vec3(q/max(r,.01)*4.72,DECK+2.4).xzy+vec3(0.,0.,i==0?DOME_F:DOME_R)-p;
    float d=dot(L,L);sum+=pSat(dot(n,L*inversesqrt(d+.01))*.75+.25)/(1.+d*.42);
  }
  return cold*sum*lift*alive;
}
void main(){
  vec3 toward=cameraPosition-at;float depth=length(toward);
  vec3 V=toward/max(depth,.01),g=normalize(facing),N=g,own=normalize(holdN);
  vec3 sheet=texture2D(trim,vec2(st.x,st.y*.5)).rgb;
  float id=part.y,shade=sheet.r,wear=sheet.b,metal=.04,rough=.60,paint=0.,flare=0.,glass=0.;
  #ifndef PLACE_LITE
  if(id<17.5||id>18.5){
    vec3 relief=texture2D(trim,vec2(st.x,st.y*.5+.5)).rgb*2.-1.;
    vec2 sx=dFdx(st),sy=dFdy(st);
    vec3 a=cross(dFdy(at),N),b=cross(N,dFdx(at)),tx=a*sx.x+b*sy.x,ty=a*sx.y+b*sy.y;
    float k=max(dot(tx,tx),dot(ty,ty));
    if(k>0.)N=normalize(N*max(.35,relief.z)+(tx*relief.x-ty*relief.y)*inversesqrt(k)*1.3);
  }
  #endif
  vec3 base;
  if(id<2.5){base=vec3(.034,.038,.044);metal=.55;rough=.50;}
  else if(id<3.5){base=vec3(.150,.154,.158);metal=.74;rough=.41;}
  else if(id<4.5){base=vec3(.335,.340,.330);paint=1.;rough=.52;}
  else if(id<5.5){base=vec3(.050,.062,.076);paint=1.;rough=.53;}
  else if(id<6.5){
    base=cold;
    #ifdef LIMB
    vec2 q=vec2(seat.y,seat.z-THIGH);
    if(abs(seat.x)>3.3&&dot(q,q)<1.4){
      // The glass at the end of a knee's axle: what a pilot shoots at.
      float r=length(q)/.96,ring=.60+.40*cos(r*17.);
      base=mix(cold,vec3(.75,.95,1.),leg.y*.75);
      flare=leg.x*(.32+2.7*exp(-r*r*2.6)*ring+1.9*leg.y*ring)*(.84+.16*sin(clock*2.1+part.x));
    }else flare=leg.x*(1.15+.25*sin(clock*1.9-seat.z*.9+part.x*.4));
    if(leg.x<.02){base=vec3(.016,.022,.028);rough=.2;flare=0.;}
    #else
    flare=alive*(1.25+.18*sin(clock*1.3+part.z*.13)+charge*1.1)+.02;
    #endif
  }
  else if(id<8.5){base=vec3(.014,.0145,.015);metal=.1;rough=.88;}
  else if(id<9.5){base=mix(cold,vec3(.8,.95,1.),.35);flare=.05+6.*alive*pow(.5+.5*sin(clock*2.4+part.z*.0314),14.);}
  else if(id<10.5){base=vec3(.440,.440,.430);metal=.93;rough=.27;}
  else if(id<11.5){
    // Coolant boiling behind glass: bright where it turns, never white all over.
    float swirl=waver(seat*vec3(.9,1.3,.9))*.6+waver(seat.zxy*2.3+3.)*.4;
    base=mix(vec3(.03,.42,.95),vec3(.30,.90,1.),swirl);
    #ifdef LIMB
    flare=.4*leg.x;
    #else
    flare=.04+alive*(part.x>17.5?.12+3.4*charge:part.x>15.5?.2+2.6*lift:.10+1.75*lift)*(.45+.8*swirl);
    #endif
  }
  else if(id<12.5){base=vec3(.285,.150,.040);paint=1.;}
  else if(id<13.5){base=vec3(.235,.120,.066);metal=.88;rough=.42;}
  else if(id<14.5){base=vec3(.017,.017,.018);rough=.86;}
  else if(id<15.5){base=vec3(.600,.605,.610);metal=1.;rough=.15;}
  #ifndef LIMB
  else if(id<16.5){
    // Lenses: black glass, a bright iris deep inside. The heart wears one on top.
    float r=part.x>15.5?length(seat.xz)/1.3:min(min(length(seat.xy-vec2(-.55,.25))/.57,length(seat.xy-vec2(.86,.56))/.24),length(seat.xy-vec2(.86,-.03))/.18);
    float iris=1.6*exp(-r*r*14.)+.75*smoothstep(.10,.0,abs(r-.62))+.10*(.5+.5*cos(r*40.));
    base=mix(cold,vec3(.8,.96,1.),exp(-r*r*20.));flare=alive*iris*(part.x>15.5?.4+2.6*lift:1.5+1.6*charge)+.004;glass=1.;
  }
  #endif
  else if(id<17.5){
    base=vec3(.018,.019,.021);rough=.8;
    if(part.z>-.5&&part.z<ports){base=mix(cold,vec3(.7,.95,1.),.4);flare=2.9*pSat(ports-part.z);}
  }
  else if(id<18.5){
    // Ice: clear where it is thin, white where it is thick, and always wet with the sky.
    base=mix(vec3(.33,.47,.56),vec3(.62,.70,.76),pSat(shade*.8+.2*sin(seat.y*9.+seat.z*5.)));rough=.13;metal=0.;
  }
  else if(id<19.5){
    // Somebody left the lights on.
    float lit=step(.38,fract(part.z*.0373+.31));
    base=vec3(1.,.70,.38);flare=(.012+alive*lit*.62*(.75+.25*shade))*(hurt>.6?step(.3,fract(clock*3.7+part.z*.13)):1.);glass=1.;
  }
  else{
    // The badge: lines of light in black ice.
    vec2 q=dec;float line=(q.x>0.&&q.x<1.&&q.y>0.&&q.y<1.)?texture2D(marks,q*vec2(.25,.5)).a:0.;
    base=cold;flare=.010+alive*(line*(2.1+.5*sin(clock*1.6))+.035)*(hurt>.75?.55+.45*step(.4,fract(clock*2.9)):1.);glass=1.;
  }
  vec3 rgb;
  if(flare>0.&&glass<.5)rgb=base*flare;
  else if(glass>.5){
    // Behind glass: the light itself and the sky in the pane.
    rgb=base*flare+placeRadiance(at,g,g,V,vec3(.012,.016,.020),0.,.10,open)*.9;
  }
  else{
    if(part.z>-.5&&paint>0.&&dec.x>0.&&dec.x<1.&&dec.y>0.&&dec.y<1.){
      float cell=part.z;
      #ifdef LIMB
      if(cell>.5&&cell<1.5)cell=4.+floor(part.x*.1+.01);
      #endif
      vec2 slot=vec2(mod(cell,4.),floor(cell*.25));
      float ink=texture2D(marks,(slot+dec)*vec2(.25,.5)).a*(1.-smoothstep(.10,.34,wear));
      base=mix(base,id<4.5?vec3(.030,.036,.044):vec3(.40,.41,.40),ink*.88);
    }
    base*=mix(1.,shade*shade,.95);
    float bloom=smoothstep(.04,.40,wear)*mix(.30,.80,paint),flake=smoothstep(.50,.66,wear)*mix(.3,.8,paint);
    base=mix(base,vec3(.135,.060,.027)*(.6+.7*shade),bloom);rough=mix(rough,.82,bloom);metal*=1.-.6*bloom;
    base=mix(base,vec3(.17,.172,.175),flake);metal=mix(metal,.78,flake);rough=mix(rough,.40,flake);
    float lie=smoothstep(.12,.78,own.y);
    #ifndef PLACE_LITE
    if(placeOn>.5&&id<17.5){
      float edge=placeEdge(facing,at);
      // Rain runs down a wall. On a leg that is along the bone.
      #ifdef LIMB
        placeWeather(seat.xzy*vec3(.31,-.31,.31)+part.x*3.1,normalize(seatN).xzy,open-.22,edge,mix(.6,1.,paint),base,metal,rough);
      #else
        placeWeather(seat*.31+part.x*3.1,normalize(seatN),open-.22,edge,mix(.6,1.,paint),base,metal,rough);
      #endif
    }
    #endif
    #ifndef LIMB
    // Smoke of every shot blackens the gun, its ball and the belly round them. The vents aft do the same to their lips.
    float soot=.8*exp(-length(hold-muzzle)*.55);
    if(part.x<.5){
      soot=max(soot,.55*exp(-max(0.,length(seat.xz)-3.2)*.55)*smoothstep(23.5,20.4,seat.y));
      soot=max(soot,.75*smoothstep(2.4,.2,length(vec2(abs(seat.x)-3.6,(seat.z+21.4))*vec2(.7,1.)))*smoothstep(DECK+1.4,DECK+3.2,seat.y));
    }
    base=mix(base,vec3(.013,.0135,.014),soot*mix(.45,.85,paint));rough=mix(rough,.9,soot*.8);metal*=1.-.7*soot;
    #endif
    #ifdef LIMB
      base=mix(base,vec3(.011,.011,.012),leg.w*.66*smoothstep(1.,.2,open));
    #endif
    // Rime. It lies on every ledge, creeps out of every corner and is thickest round whatever is cold.
    {
      float near=0.;
      #ifndef LIMB
      if(part.x<.5){
        near=.85*exp(-max(0.,abs(length(vec2(abs(seat.x)-5.15,seat.y-21.05))-1.12))*2.6);
        vec2 a=seat.xz-vec2(0.,DOME_F),b=seat.xz-vec2(0.,DOME_R);
        near=max(near,.55*exp(-max(0.,min(length(a),length(b))-6.4)*.8)*smoothstep(DECK+2.6,DECK,seat.y)*step(DECK-.6,seat.y));
      }
      else if(part.x>9.5&&part.x<13.5)near=.5*smoothstep(2.0,.9,seat.y);
      else if(part.x>8.5&&part.x<9.5)near=.55;
      #endif
      #ifdef PLACE_LITE
      float rime=pSat(lie*(.50+.42*frost)*(.55+.55*shade)+near*.62+frost*.25*(1.-open)-.16);
      #else
      vec4 grain=texture2D(placeGrain,seat.zx*.083+part.x*.37),fine=texture2D(placeGrain,(seat.xy+seat.zz)*.23+.4);
      float cover=lie*(.55+.35*open)+near*.85+(1.-open)*.16+frost*.30-.26*bloom;
      float rime=smoothstep(.62,1.02,cover*.80+grain.b*.42+fine.g*.24-.10);
      // Feathers of it reach over the plate before the snow does.
      rime=max(rime,.45*smoothstep(.50,.80,cover+fine.r*.35-.12)*smoothstep(.52,.78,fine.a*.55+grain.r*.5));
      rime*=smoothstep(.0,.35,cover+.05);
      N=normalize(mix(N,g,rime*.7));
      #endif
      if(id>17.5)rime*=.35;
      base=mix(base,vec3(.56,.64,.71)*(.82+.2*shade),rime);rough=mix(rough,.72,rime);metal*=1.-rime;
    }
    rgb=placeRadiance(at,g,N,V,base,metal,rough,open*mix(.62,1.,shade));
    if(id>17.5){float through=pow(1.-abs(dot(g,V)),2.);rgb+=vec3(.05,.10,.13)*through*open;}
    #ifndef LIMB
      rgb+=bands(hold,own)*(base*1.6+.012)*mix(.35,1.,open)*5.5;
      vec3 L=muzzle-hold;float far2=dot(L,L);
      rgb+=cold*(base*1.4+.012)*alive*charge*6.*pSat(dot(own,L*inversesqrt(far2+.01))*.7+.3)*9./(3.+far2)*mix(.4,1.,open);
      #ifndef PLACE_LITE
      if(part.x<.5&&seat.y>25.85&&seat.y<28.36){
        // Tubes under the shields light the walk along the flank, one to a frame.
        float x=abs(seat.x),along=max(0.,abs(fract((seat.z+23.2)/5.6)-.5)*5.6-1.2);
        if(x>6.35&&x<8.75){vec3 l=vec3((7.55-x)*sign(seat.x),28.3-seat.y,0.);float d=dot(l,l)+along*along;rgb+=cold*(base*1.5+.008)*alive*1.15*pSat(dot(own,l*inversesqrt(d+.02))*.7+.3)/(.35+d);}
      }
      #endif
    #endif
    float rim=pow(1.-pSat(dot(g,V)),2.5);
    #ifdef LIMB
      // The lens lights the fork it sits in.
      vec3 K=vec3(sign(seat.x)*4.2,0.,THIGH)-seat;float k2=dot(K,K);
      if(part.x-floor(part.x*.1+.01)*10.<.5)rgb+=cold*(base*1.4+.01)*leg.x*1.5*pSat(dot(normalize(seatN),K*inversesqrt(k2+.01))*.6+.4)/(1.+k2*1.3);
      rgb+=leg.z*(cold*(.04+.10*open)+vec3(.86,.96,1.)*rim*.8);
      // What is left inside a broken leg still glows for a while: in patches, deep in the seams, hottest round the knee.
      if(leg.w>0.&&id<3.5){
        float coal=lump(seat*1.15+part.x*3.7)*.6+lump(seat.zxy*3.1-clock*.35)*.4,near=exp(-length(seat-vec3(seat.x,0.,THIGH))*.27);
        float ember=leg.w*pSat((1.-open)*.95-1.20+coal*1.18+near*.66);
        rgb+=vec3(1.25,.19,.022)*ember*ember+vec3(1.3,.70,.22)*ember*ember*ember*ember*near;
      }
    #else
      rgb+=struck*(cold*(.02+.07*open)+vec3(.86,.96,1.)*rim*.7);
      if(hurt>.4)rgb+=alive*cold*smoothstep(.55,.2,shade)*smoothstep(.4,.9,hurt)*(.34+.18*sin(clock*5.+seat.y*1.3))*paint;
    #endif
  }
  rgb=placeHaze(rgb,at,depth,g.y*.5+.5,flare>0.?.72:1.);
  gl_FragColor=vec4(rgb,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// ---- stencils: a snow crystal in a broken ring, the omega of its name; its number; what every valve on it has to say ----
function stencils(){
  const c=document.createElement('canvas');c.width=1024;c.height=512;
  const g=c.getContext('2d'),cell=(i,draw)=>{g.save();g.translate((i%4)*256+128,(i>>2)*256+128);g.strokeStyle=g.fillStyle='#fff';draw();g.restore();};
  const font=(px,weight=800)=>{g.font=weight+' '+px+'px "Raven KR","Malgun Gothic",sans-serif';g.textAlign='center';g.textBaseline='middle';};
  const line=(...p)=>{g.beginPath();for(let i=0;i<p.length;i+=2)i?g.lineTo(p[i],p[i+1]):g.moveTo(p[i],p[i+1]);g.stroke();};
  cell(0,()=>{
    g.lineWidth=11;g.beginPath();g.arc(0,-4,92,PI*.68,PI*2.32);g.stroke();
    const x=92*cos(PI*.68),y=-4+92*sin(PI*.68);for(const s of [-1,1])line(s*x,y,s*x,y+20,s*(-x+42),y+20);
    g.lineWidth=8;g.lineCap='round';
    for(let k=0;k<6;k++){g.save();g.translate(0,-4);g.rotate(k*PI/3);line(0,-9,0,-62);line(-15,-56,0,-41,15,-56);line(-11,-36,0,-25,11,-36);g.restore();}
  });
  cell(1,()=>{font(94);g.fillText('C-02',0,-34);g.fillRect(-106,24,212,9);font(34,700);g.fillText('다큰낙타-Ω',0,62);});
  cell(2,()=>{g.lineWidth=12;g.lineJoin='miter';g.beginPath();g.moveTo(0,-88);g.lineTo(92,70);g.lineTo(-92,70);g.closePath();g.stroke();
    g.lineWidth=7;for(let k=0;k<3;k++){g.save();g.translate(0,20);g.rotate(k*PI/3);line(0,-34,0,34);line(-9,-28,0,-19,9,-28);line(-9,28,0,19,9,28);g.restore();}});
  cell(3,()=>{font(48);g.fillText('극저온 주의',0,-36);font(40,700);g.fillText('−196℃',0,18);for(let k=0;k<7;k++){g.beginPath();g.moveTo(-98+k*28,54);g.lineTo(-84+k*28,54);g.lineTo(-98+k*28,88);g.lineTo(-112+k*28,88);g.closePath();g.fill();}});
  for(let k=0;k<4;k++)cell(4+k,()=>{font(150);g.fillText('0'+(k+1),0,-6);g.fillRect(-88,78,176,12);});
  const t=new T.CanvasTexture(c);t.colorSpace=T.NoColorSpace;t.flipY=false;t.anisotropy=4;return t;
}

/** The armour of chapter 18's boss. low: the headset and the light tiers. */
export async function loadFortress(low=false){
  const {unit,parts:geometries,trim}=await fetchArmour('c02',low,legs);
  const marks=stencils(),fill=n=>Array.from({length:n},()=>new T.Matrix4());
  const limbs=Array.from({length:legs},()=>fill(limbBones.length)),trunk=fill(trunkBones.length);
  const packed=n=>new Float32Array(12*n),limbRows=packed(legs*limbBones.length),trunkRows=packed(trunkBones.length);
  const state=Array.from({length:legs},()=>new T.Vector4());
  const own={unit:{value:unit},clock:{value:0},charge:{value:0},struck:{value:0},hurt:{value:0},alive:{value:1},ports:{value:0},lift:{value:0},
    frost:{value:.18},muzzle:{value:new T.Vector3()},trim:{value:trim},marks:{value:marks}};
  const dot=v=>v.toFixed(4),lite={DECK:dot(deck),DOME_F:dot(domes[0]),DOME_R:dot(domes[1]),THIGH:dot(thigh),...low?{PLACE_LITE:1}:{}};
  // The name lets the moving-shadow pass pick them up.
  const paint=[['sortie-rigid-c02-leg',{LIMB:1,BONES:limbBones.length,JOINTS:legs*limbBones.length*3,...lite},{joints:{value:limbRows},legs:{value:state}}],
    ['sortie-rigid-c02',{JOINTS:trunkBones.length*3,...lite},{joints:{value:trunkRows}}]].map(([name,defines,extra])=>
    new T.ShaderMaterial({name,vertexShader:vertex,fragmentShader:fragment,defines,uniforms:{...placeUniforms,...own,...extra}}));
  const group=new T.Group();group.name='C-02 · armour';
  paint.forEach((m,i)=>{const x=new T.Mesh(geometries[i],m);x.name=m.name;group.add(x);});

  // Halos: both glasses of every knee, the badge, the long lens, and the bands when they are bare.
  const worn=fill(legs),head={matrixWorld:new T.Matrix4()},lamps=[];
  for(let i=0;i<legs;i++)for(const s of [-1,1])lamps.push({bone:{matrixWorld:worn[i]},point:new T.Vector3(s*4.0,0,thigh),w:4.6,h:3.2,color:cold,brightness:0});
  const badge={bone:group,point:new T.Vector3(0,23.1,25.9),w:5.4,h:4.2,color:cold,brightness:0},lens={bone:head,point:new T.Vector3(-.55,.2,4.2),w:2.6,h:1.6,color:cold,brightness:0};
  lamps.push(badge,lens);
  const veil=lightVeil(group,lamps);

  const row=(out,m,i)=>{const e=m.elements,j=12*i;for(let k=0;k<3;k++){out[j+4*k]=e[k];out[j+4*k+1]=e[4+k];out[j+4*k+2]=e[8+k];out[j+4*k+3]=e[12+k];}};
  const p=new T.Vector3(),lower=new T.Matrix4(),home=new T.Matrix4();
  const seen={last:null,struck:0,hp:null,lift:0,ports:0,charge:0,frost:.18,look:[0,0],aim:[0,0],legs:Array.from({length:legs},()=>({hp:null,struck:0,pick:0,down:null}))};
  const near=(from,to,rate,dt)=>from+(to-from)*(1-exp(-rate*dt)),turn=(from,to,rate,dt)=>from+Math.atan2(sin(to-from),cos(to-from))*(1-exp(-rate*dt));
  /** f, limbsOf: camel-layout's state and its four legs. o: {broken: keys of dead legs, picked, attack, target, collapse, dead, crews: the four leg units} */
  function update(f,limbsOf,t,u,o){
    const dt=clamp(t-(seen.last??t),0,.1);seen.last=t;
    const live=!o.dead,fall=o.collapse??0,drop=(f.crouch??0)*size,a=live?o.attack:null;
    group.position.set(f.x,0,f.z);group.rotation.y=PI-f.yaw;group.updateMatrixWorld(true);home.copy(group.matrixWorld).invert();
    // Where the pilot is, as the machine sees it.
    const wind=a?clamp(1-(a.at-t)/1.05,0,1):0;
    if(live&&o.target){
      p.copy(o.target).applyMatrix4(home);
      const x=p.x,y=p.y+drop,z=p.z,flat=hypot(x,z-headAt[2]);
      seen.look[0]=near(seen.look[0],clamp(atan2(x,max(4,z-headAt[2]+8)),-.62,.62),2.4,dt);
      seen.look[1]=near(seen.look[1],clamp(atan2(y-headAt[1],max(6,flat)),-.62,.34),2.4,dt);
      const q=a?.point&&t<=a.at?p.copy(a.point).applyMatrix4(home):p,gx=q.x,gy=q.y+drop-(mountAt[1]+gunAt[1]),gz=q.z;
      const slow=a&&t>a.tracksUntil?0:a?5:1.5;
      if(slow){seen.aim[0]=turn(seen.aim[0],atan2(gx,gz),slow,dt);seen.aim[1]=near(seen.aim[1],clamp(atan2(gy,hypot(gx,gz)),-.62,.30),slow,dt);}
    }else if(!live){seen.look[0]=near(seen.look[0],.22,.9,dt);seen.look[1]=near(seen.look[1],-.72,1.1,dt);seen.aim[1]=near(seen.aim[1],-.34,1.2,dt);}
    const bare=f.coreOpen?1:a?.key==='blizzard'?.42*smoothstep(wind,.1,.9):!live?.30:0;
    seen.lift+=clamp(bare-seen.lift,-dt*.55,dt*(a?.key==='blizzard'?.9:.62));
    const lift=smoothstep(seen.lift,0,1),stride=(f.gait??0)*2*PI;
    trunkPose(trunk,{open:lift,core:smoothstep(seen.lift,.45,1),clock:live?t:o.stoppedAt??t,look:seen.look,aim:seen.aim,
      nod:-.035*sin(stride*2)+.62*fall,sway:.03*sin(stride)+.10*fall,wag:live?.05:.02,wave:t*1.1,sag:fall*1.7});
    lower.makeTranslation(0,-drop+(f.heave??0)*size,0);
    for(let i=0;i<trunk.length;i++){trunk[i].premultiply(lower);row(trunkRows,trunk[i],i);}
    limbsOf.forEach((leg,i)=>{
      const set=limbPose(limbs[i],leg);
      for(let k=0;k<set.length;k++)row(limbRows,set[k],i*limbBones.length+k);
      worn[i].multiplyMatrices(group.matrixWorld,set[0]);
    });
    head.matrixWorld.multiplyMatrices(group.matrixWorld,trunk[trunkBones.indexOf('head')]);
    own.muzzle.value.set(0,0,6.9).applyMatrix4(trunk[trunkBones.indexOf('gun')]);

    if(live&&u&&seen.hp!=null&&u.hp<seen.hp)seen.struck=1;seen.hp=u?.hp??null;seen.struck*=exp(-dt*9);
    // It dies the way a building loses its power: not all at once.
    const gone=live?0:t-(o.stoppedAt??t),off=live?1:exp(-gone*1.1)*(gone<1.8?.55+.45*Math.sign(sin(gone*31)*sin(gone*13)+.25):1);
    seen.charge=near(seen.charge,a?.key==='frostBeam'?wind:a?.key==='cryoSalvo'?.25*wind:0,a?9:5,dt);
    seen.ports=a?.key==='cryoSalvo'?12*smoothstep(wind,.05,.85):max(0,seen.ports-dt*40);
    seen.frost=near(seen.frost,!live?.95:a?.key==='blizzard'?.85:f.coreOpen?.34:.18,live?1.6:.35,dt);
    own.clock.value=t%3600;own.charge.value=seen.charge;own.struck.value=seen.struck;own.alive.value=max(0,off);own.lift.value=lift;
    own.ports.value=seen.ports;own.frost.value=seen.frost;own.hurt.value=live&&u?.maxHp?1-u.hp/u.maxHp:0;
    limbsOf.forEach((leg,i)=>{
      const r=seen.legs[i],crew=o.crews?.[i],down=o.broken?.has(leg.id);
      if(crew){if(r.hp!=null&&crew.hp<r.hp)r.struck=1;r.hp=crew.hp;}
      r.struck*=exp(-dt*9);if(down&&r.down==null)r.down=t;if(!down)r.down=null;
      r.pick=near(r.pick,o.picked===leg.id?1:0,14,dt);
      const lamp=down?0:own.alive.value;
      state[i].set(lamp,r.pick,r.struck,down?live||t-(o.stoppedAt??t)>.0?.22+.78*exp(-(t-r.down)*.28):0:0);
      lamps[2*i].brightness=lamps[2*i+1].brightness=lamp*(.26+.34*r.pick);
    });
    badge.brightness=.22*own.alive.value;lens.brightness=own.alive.value*(.16+.3*seen.charge);
    veil.update();
  }
  return {group,update,low,triangles:geometries.map((g,i)=>g.index.count/3*(i?1:legs)),get alive(){return own.alive.value;},
    prepare(renderer){renderer?.initTexture(trim);renderer?.initTexture(marks);},
    dispose(){veil.dispose();group.removeFromParent();for(const x of [...geometries,...paint,trim,marks])x.dispose();}};
}
