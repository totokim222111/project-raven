// The hangar's own light on a flat screen.
// The lamps modelled in the hall are the lamps that light it: two long strips under the roof, the floods over the
// cradle, the service frames behind it. The machine, its weapons, the walls and the floor read one description of that
// light, so they stand in one room. The headset and the lowest tier light the same room once, in hall-headset.mjs.
import * as T from 'three';
import {projectFilm} from '../render/desktop-film.mjs';
import {borrowPlace,placeUniforms,placeShader} from '../render/place-light.mjs';
import {plateSheet,plateShader} from '../render/field-surface.mjs';
import {fieldMap} from './tide-surface.mjs';
import {movingShadows} from './quay-skin.mjs';
import {classifyHardware,desktopBudget} from '../render/perf-governor.mjs';

const v=(x,y,z)=>new T.Vector3(x,y,z);
// How far each group of lamps is turned up, screen by screen: roof strips, aisle behind the machine, sconces and
// cradle panels, floods over the cradle. Paint is judged in a bright bay, an opponent in a dark one.
const moods={
  dock:[.30,1,.85,1],operations:[.22,1,.75,1],assembly:[.34,.95,.95,1.06],shop:[.34,.95,.95,1.06],upgrade:[.32,.95,.9,1.02],
  management:[.34,1,.9,1],paint:[.80,1,1,1.1],arena:[.09,.55,.35,.92],roam:[.46,1,1,.9],turn:[.26,1,.9,1.06],launch:[.14,.95,.6,.7]
};

// Straight lamps: both ends, colour times strength, half width. They follow the fittings in hangar-hall and dockyard.
const strips=[
  [[-6.2,7.12,6.7],[-6.2,7.12,-55.8],[1.00,.80,.56],96,.23],
  [[6.2,7.12,6.7],[6.2,7.12,-55.8],[1.00,.80,.56],58,.23],
  [[-3.03,3.5,-9.4],[-3.03,3.5,-16.2],[.66,.86,1.],8.5,.09],
  [[3.03,3.5,-9.4],[3.03,3.5,-16.2],[.66,.86,1.],8.5,.09],
  [[-1.5,4.93,-9.2],[-1.5,4.93,-16.6],[.72,.88,1.],10,.1],
  [[1.5,4.93,-9.2],[1.5,4.93,-16.6],[.72,.88,1.],10,.1]
];
const f=x=>Number(x).toFixed(3),vec=a=>'vec3('+a.map(f).join(',')+')';
const fragment=/*glsl*/`
varying vec2 ambient;
varying vec3 P,N,C,Q;
varying float E;
uniform float berthLit,contactAlpha,reflectance,gate;
uniform vec3 dawn,dawnSun,dawnDir,dawnTop;
uniform vec4 bayMix;
uniform vec4 cradlePose,frontPad,rearPad;
uniform sampler2D lake;
uniform mat4 mirrorVP;
`+placeShader+plateShader+/*glsl*/`
// A thin straight lamp: its light on a face, and the highlight from the part of it nearest to the mirror ray.
void lampStrip(vec3 a,vec3 b,vec3 tone,float wide,vec3 n,vec3 view,vec3 R,float a2,inout vec3 fall,inout vec3 shine){
  vec3 p=a-P,q=b-P,run=b-a;
  float dp=length(p),dq=length(q);
  fall+=tone*2.*pSat(dot(n,p)/(2.*dp)+dot(n,q)/(2.*dq))/(dp*dq+dot(p,q)+2.);
  float along=dot(R,run),t=pSat((dot(R,p)*along-dot(p,run))/max(.001,dot(run,run)-along*along));
  vec3 c=p+run*t,off=dot(c,R)*R-c;
  c+=off*pSat(wide/max(.001,length(off)));
  float d=length(c);vec3 l=c/d,h=normalize(l+view);
  float nh=pSat(dot(n,h)),den=nh*nh*(a2-1.)+1.,rough2=sqrt(a2);
  shine+=tone*pSat(dot(n,l)*3.)*min(30.,a2/(3.14159*den*den))*rough2/max(rough2,rough2+wide/(2.*d))/(d*(3.+d));
}
void main(){
  vec3 g=normalize(N),n=g,view=normalize(cameraPosition-P);
  float range=length(cameraPosition-P);
  vec3 an=abs(g);
  vec2 plane=an.y>max(an.x,an.z)?P.xz:an.x>an.z?vec2(P.z,P.y):P.xy;
  float tone=dot(C,vec3(.25,.60,.15)),warm=smoothstep(.02,.10,C.r-C.b);
  float deck=step(.72,g.y)*step(P.y,.004),print=step(.72,g.y)*step(.004,P.y)*step(P.y,.075);
  #ifdef BERTH
  deck=print=0.;
  #endif
  vec4 big=texture2D(placeGrain,plane*.041+.17),mid=texture2D(placeGrain,plane*.19+.53),fine=texture2D(placeGrain,plane*.83);
  vec3 base;float metal=0.,rough=.5,open=1.,lane=0.;
  // The floor: poured slabs under a clear coat, polished by traffic and dulled where oil and rubber lay.
  vec2 slab=vec2(3.5,5.5),cell=P.xz/slab+vec2(.5,.045),edge=abs(fract(cell)-.5);
  edge=(.5-edge)*slab;
  vec3 stone=mix(vec3(.040,.043,.047),vec3(.074,.077,.079),pSat(big.r*.75+mid.g*.45-.12));
  stone*=.90+.20*fract(sin(dot(floor(cell),vec2(12.99,78.23)))*43758.5);
  float seam=1.-smoothstep(.012,.028+range*.0012,min(edge.x,edge.y));
  float oil=smoothstep(.58,.80,mid.r*.6+big.b*.5)*exp(-.018*dot(P.xz-vec2(0.,-6.),P.xz-vec2(0.,-6.)));
  float tyres=exp(-9.*pow(abs(abs(P.x)-2.95-.16*(big.g-.5)),2.))*smoothstep(.36,.62,mid.b);
  float gloss=pSat(.55+.62*(big.g-.5)+.30*(fine.r-.5));
  stone=mix(stone,vec3(.018,.017,.016),.72*oil+.55*tyres);
  stone=mix(stone,vec3(.012),seam*.8);
  float wetRough=clamp(mix(.44,.17,gloss)+.22*tyres-.10*oil+.4*seam,.12,.8);
  if(deck>.5){
    base=stone;rough=wetRough;
    n=normalize(g+vec3(fine.g-.5,0.,fine.b-.5)*.020*(1.-smoothstep(6.,26.,range)));
  }else if(print>.5&&E<.1){
    // Lines and rails laid on the floor. The paint is scuffed through where wheels cross it.
    float worn=smoothstep(.46,.66,mid.r*.55+fine.g*.50);
    metal=mix(step(.30,tone)*(1.-warm)*.8,0.,worn);
    base=mix(mix(vec3(tone),C,.5+.5*warm)*mix(.62,.50,warm),stone,worn*.85);rough=mix(.42,wetRough,worn);
  }else{
    // Painted steel: quieter colours than the old teal, with orange and yellow kept for what must be seen.
    vec3 coat=mix(mix(C,vec3(tone),.70)*vec3(.94,1.,1.05),C*vec3(.86,.78,.66),warm);
    float bare=smoothstep(.34,.46,tone)*(1.-warm);
    metal=mix(.10,.86,bare);rough=mix(.52,.38,bare)+(big.g-.5)*.15+(fine.r-.5)*.13;
    base=coat*mix(.52,.78,bare)*mix(.87,1.11,big.r);
    vec2 sheet=plane*(tone<.03?.150:.235)+vec2(.07,.21),dh;vec4 marks;
    plateMarks(sheet,marks,dh);
    float broad=1.-smoothstep(.30,.46,tone);marks*=broad;
    base=mix(base,base*.78,marks.y);base=mix(base,vec3(.010,.010,.011),marks.x*.82);base=mix(base,vec3(.34,.19,.045),marks.z*.6);
    open-=.45*marks.x;rough+=.12*marks.x;
    n=slope(n,sheet,dh*broad*1.15);
    placeWeather(P*.62,g,open,0.,.46*(1.-.5*bare),base,metal,rough);
    base*=mix(.62,1.,smoothstep(0.,1.3,P.y));
    #ifdef CONCRETE
    base=vec3(.105,.103,.098)*tone*(.72+.56*big.r)*(.86+.28*fine.g);metal=0.;rough=.80-.18*big.b;n=normalize(g+vec3(fine.g-.5,0.,fine.b-.5)*.10);
    #endif
  }
  base=max(base,vec3(.008));
  vec3 bent=fwidth(n);
  rough=clamp(sqrt(rough*rough+min(.30,dot(bent,bent)*.5)),.11,1.);
  n=normalize(n-view*min(0.,dot(n,view)-.05)*1.01);
  float nv=pSat(dot(n,view))+.0001,a2=rough*rough*rough*rough;
  vec3 F0=mix(vec3(.045),base,metal),paint=base*(1.-metal);
  // A flat face seen edge-on is a hairline on screen. Left at full gloss it would flash white along every beam.
  float e=1.-nv,e2=e*e,lean=mix(smoothstep(.02,.16,dot(g,view)),1.,deck);vec3 sheen=F0+(max(vec3(1.-rough),F0)-F0)*e2*e2*e*lean;
  vec3 R=reflect(-view,n);
  // What the soles of the machine keep dark on the cradle.
  if(P.y>.14&&P.y<.248&&g.y>.65){
    vec2 d=P.xz-cradlePose.zw,local=mat2(cradlePose.x,cradlePose.y,-cradlePose.y,cradlePose.x)*d;
    local.x=abs(local.x);
    vec2 clipD=max(abs(local-frontPad.xy)-frontPad.zw,vec2(0.));
    float pad=dot(clipD,clipD);
    if(rearPad.z>0.){clipD=max(abs(local-rearPad.xy)-rearPad.zw,vec2(0.));pad=min(pad,dot(clipD,clipD));}
    open*=1.-contactAlpha*(.66*exp(-30.*pad)+.22*exp(-4.6*pad));
  }
  // The room's bounced light, then each lamp.
  vec3 rgb=(paint+base*metal*.4)*placeAmbient(n)*open*.72;
  vec3 fall=vec3(0.),shine=vec3(0.);
${strips.map(([a,b,c,k,w],i)=>`  lampStrip(${vec(a)},${vec(b)},${vec(c.map(x=>x*k))}*bayMix.${i<2?'x':'y'},${f(w)},n,view,R,a2,fall,shine);`).join('\n')}
  // Sconces repeat along both long walls.
  float side=sign(P.x),step5=5.5,row=floor((P.z-3.)/step5+.5)*step5+3.;
  vec3 to=vec3(side*13.35,5.86,row)-P;float dd=dot(to,to);
  fall+=vec3(.80,.94,1.)*5.4*bayMix.z*pSat(dot(n,to)*inversesqrt(dd)*.86+.14)/(.7+dd);
  // The two lamp panels on the front of the cradle throw their light forward, onto the floor and whoever stands there.
  for(int i=0;i<2;i++){
    vec3 q=vec3(i==0?-2.47:2.47,3.78,-6.52)-P;float qq=dot(q,q);
    fall+=vec3(.72,.88,1.)*4.6*bayMix.z*pSat(dot(n,q)*inversesqrt(qq))*smoothstep(-.4,1.2,P.z+6.5)/(.5+qq);
  }
  // Floods over the cradle: the key light. Only the machine stands in their way.
  float reach=1.-smoothstep(2.7,7.6,length((P.xz-vec2(0.,-5.9))*vec2(1.,.80)));
  reach*=smoothstep(5.5,4.7,P.y)*bayMix.w;
  float nl=pSat(dot(n,placeSun));
  if(reach>.001&&nl>0.){
    vec3 h=normalize(placeSun+view);
    float nh=pSat(dot(n,h)),den=nh*nh*(a2-1.)+1.;
    rgb+=placeKey*2.35*nl*reach*hullShade(P,g)*open*(paint+min(vec3(5.),F0*a2/max(.00001,3.14159*den*den)*.25));
  }
  rgb+=fall*(paint*1.02+base*metal*.22)*mix(.5,1.,open);
  // Amber markers along the launch lane light the floor beside them.
  float marker=exp(-6.5*abs(abs(P.x)-1.45))*smoothstep(-17.6,-16.,P.z)*smoothstep(-7.4,-8.2,P.z)*exp(-2.2*max(0.,P.y));
  rgb+=vec3(1.,.42,.10)*marker*.16*(paint+.02)*6.;
  vec3 seen=placeLook(R,.5+rough*4.6,P)*(1.-.5*step(P.y,.3)*step(R.y,0.));
  // The launch door: once it moves, the sky outside is the largest lamp in the hall, and its shape stands in the polish.
  float inside=smoothstep(-19.4,-17.86,P.z),wide=4.1*gate;
  if(gate>.001&&inside>0.){
    vec3 q=vec3(clamp(P.x,-wide,wide),clamp(P.y,.5,5.6),-17.92)-P;float qq=dot(q,q)+.01;vec3 l=q*inversesqrt(qq);
    rgb+=dawn*14.6*gate/(14.6+qq)*pSat(dot(n,l)*.85+.15)*pSat(-l.z+.12)*(paint+base*metal*.3)*inside*mix(.5,1.,open);
    if(R.z<-.01){
      vec3 hit=P+R*((-17.92-P.z)/R.z);float soft=.12+rough*(1.+.16*(P.z+18.));
      float face=smoothstep(wide+soft,wide-soft,abs(hit.x))*smoothstep(-soft,soft,hit.y)*smoothstep(5.9+soft,5.9-soft,hit.y);
      seen=mix(seen,dawn*1.05,face*inside);
    }
  }
  if(deck>.5&&reflectance>.5){
    vec4 q=mirrorVP*vec4(P.x,0.,P.z,1.);
    // A floor that is not quite smooth draws every lamp out towards the eye. The taps follow that, not a disc.
    vec2 uv=q.xy/q.w*.5+.5+n.xz*.030;
    float lod=rough*5.4,tall=.004+rough*.078,side=.0010+rough*.0052;
    vec3 m=textureLod(lake,uv,lod).rgb*.24;
    m+=.19*(textureLod(lake,uv+vec2(side,tall*.34),lod).rgb+textureLod(lake,uv-vec2(side,tall*.34),lod).rgb);
    m+=.12*(textureLod(lake,uv+vec2(-side,tall*.74),lod).rgb+textureLod(lake,uv-vec2(-side,tall*.74),lod).rgb);
    m+=.07*(textureLod(lake,uv+vec2(side*.6,tall*1.22),lod+.6).rgb+textureLod(lake,uv-vec2(side*.6,tall*1.22),lod+.6).rgb);
    vec2 rim=smoothstep(vec2(.5),vec2(.44),abs(uv-.5));
    seen=mix(seen,m,rim.x*rim.y);
    rgb+=seen*(sheen*1.25+.012)*open;
  }else{
    rgb+=seen*sheen*open*(1.08-.45*rough);
    rgb+=shine*F0*2.4*open;
  }
  if(gate>.001&&inside<1.){
    // Out on the apron: the chapter's own sun and sky.
    float day=pSat(dot(n,dawnDir));vec3 h=normalize(dawnDir+view);
    float nh=pSat(dot(n,h)),den=nh*nh*(a2-1.)+1.;
    // Amber lamps sunk in the deck beside the rails draw the way out to sea.
    float led=exp(-4.6*abs(abs(P.x)-1.73))*(.55+.45*cos(6.48*P.z+1.3))*(1.-smoothstep(0.,.61,P.y));
    vec3 out3=(paint+base*metal*.35)*(mix(dawn*.42,dawn*.46+dawnTop*.60,.5+.5*n.y)*mix(.55,1.,open)+vec3(1.,.42,.10)*led*2.6)+vec3(.23,.088,.014)*led;
    out3+=dawnSun*day*(paint+min(vec3(4.),F0*a2/max(.00001,3.14159*den*den)*.25));
    out3+=mix(dawn,dawnTop,pSat(R.y*1.4))*sheen*(1.-.55*rough);
    out3=mix(out3,dawn,1.-exp(-max(0.,range-14.)*.010));
    rgb=mix(out3,rgb,inside);
  }
  // Fittings that shine by themselves.
  vec3 lamp=mix(vec3(1.26,.56,.14),vec3(.86,1.06,1.22),step(.47,C.b));
  float dim=1.-.62*(1.-smoothstep(.1,.39,P.y));
  float roof=step(6.9,P.y)*step(C.b,.9),power=mix(1.,.30+.70*min(1.,bayMix.x*1.6),roof);
  #ifdef BERTH
  // Tubes and markers of the berth keep the colour they were built with. Seen edge-on they fade instead of breaking into dashes.
  float full=smoothstep(.01,.20,dot(g,view));
  rgb=mix(rgb,mix(lamp,C*1.35,.6)*(1.1+1.9*step(.60,C.b)*full),step(.5,E)*mix(.12,1.,full));
  #else
  rgb+=base*E*.8;
  rgb=mix(rgb,lamp*(1.05+2.5*E*step(.47,C.b)+1.0*E)*dim*power,smoothstep(.52,.93,E));
  #endif
  gl_FragColor=vec4(max(rgb,vec3(0.)),1.);
  #include <colorspace_fragment>
}`;

// The launch berth and the base outside are their own meshes with their own attributes. They wear the same steel.
const berthVertex=/*glsl*/`
varying vec2 ambient;varying vec3 P,N,C,Q;varying float E;
void main(){
  vec4 w=modelMatrix*vec4(position,1.);P=w.xyz;Q=position;N=normalize(mat3(modelMatrix)*normal);
  C=color.rgb;ambient=vec2(1.);
  #ifdef CONCRETE
  E=0.;
  #else
  E=step(75.,uv.x);
  #endif
  gl_Position=projectionMatrix*viewMatrix*w;
}`;
// Glows in the haze round the lamps, eight numbers each (see Lenses.field in tide-surface).
function glows(){
  const list=[];
  const add=(x,y,z,c,k)=>list.push(x,y,z,...c,k,0);
  const cool=[.62,.80,1.],warm=[1.,.72,.42];
  for(const s of [-1,1]){
    add(s*2.47,3.78,-6.4,cool,.62);
    for(const z of [-8.27,-5.69,-3.81])add(s*1.667,4.98,z,cool,.72);
    for(let k=0;k<3;k++){add(s*3.12,3.47,-9.48-3.3*k,cool,.55);add(s*1.533,4.93,-9.71-3.3*k,cool,.6);}
    for(let k=0;k<6;k++)add(s*6.2,7.1,2-5.5*k,warm,1.);
  }
  return {data:new Float32Array(list),count:list.length/8};
}

const lights=new WeakMap();
export function bayLight(bay){
  if(!lights.has(bay))lights.set(bay,new BayLight(bay));
  return lights.get(bay);
}
export function dropBayLight(bay){lights.get(bay)?.dispose();}
export class BayLight{
  constructor(bay){
    this.bay=bay;this.room=null;this.ready=false;this.closed=false;this.frame=0;
    this.level=3;this.slow=0;this.last=0;this.twins=new Map();this.worn=[];
    this.mix=new T.Vector4(...moods.dock);this.aim=new T.Vector4(...moods.dock);
    this.surface=new T.Plane();this.plane=new T.Vector4();this.q=new T.Vector4();this.f=v(0,0,0);this.up=v(0,1,0);
  }
  build(){
    const room=this.bay.room;
    const values={skyLight:v(.20,.25,.32),waterLight:v(.60,.63,.66),air:v(.020,.026,.034),sunDir:v(-.36,.84,.42).normalize(),
      fog:0,wet:.14,flash:0,time:0,signal:.5,portLight:v(1.5,.62,.20),lantern:v(-5.6,1.3,-2.6),spot:v(3.7,5.4,-11.2),spotGain:1.25,
      berthLight:fieldMap(),berthBlend:0,berthSpan:new T.Vector2(0,320),harborView:fieldMap(),viewReady:0,
      lampChart:fieldMap(),lampGain:0,field:fieldMap()};
    this.place=Object.fromEntries(Object.entries(values).map(([k,value])=>[k,{value}]));
    // The haze has its own thickness; the machine does not fade in a room this small.
    this.air={...this.place,fog:{value:.0062},mistiness:{value:.55},sunDir:{value:values.sunDir},
      waterLight:{value:v(0,0,0)},skyLight:{value:v(.24,.29,.35)},air:{value:v(.026,.034,.043)}};
    this.lamps=glows();
    this.mirrorUniforms={lake:{value:null},mirrorVP:{value:new T.Matrix4()},reflectance:{value:0}};
    this.outdoors={gate:{value:0},dawn:{value:v(0,0,0)},dawnSun:{value:v(0,0,0)},dawnDir:{value:v(0,1,0)},dawnTop:{value:v(0,0,0)}};
    this.indoorAir={fog:this.air.fog.value,air:this.air.air.value.clone(),sky:this.air.skyLight.value.clone()};
    this.room=new T.ShaderMaterial({name:'hangar-steel',vertexShader:room.vertexShader,fragmentShader:fragment,toneMapped:false,
      uniforms:{...room.uniforms,...placeUniforms,...this.mirrorUniforms,...this.outdoors,plating:{value:plateSheet()},bayMix:{value:this.mix}}});
    Object.assign(this.room.defaultAttributeValues,room.defaultAttributeValues);
    this.shadows=movingShadows(this.place);
    this.probe=new T.TextureLoader(new T.LoadingManager()).load('./assets/flight/bay-radiance.webp',t=>{
      if(this.closed)return;
      this.place.harborView.value=t;this.place.viewReady.value=1;this.ready=true;
    },undefined,()=>{this.ready=true;});
    this.probe.flipY=false;this.probe.minFilter=T.LinearMipmapLinearFilter;
  }
  // A second program for the same paint, lit by this room. The first one stays what everybody else sees.
  twin(m){
    if(m===this.bay.room)return this.room;
    if(m.userData.glass){
      if(!this.twins.has(m)){
        const own=m.clone();own.blending=T.NormalBlending;own.opacity=.86;own.color.setRGB(1.5,1.5,1.5);this.twins.set(m,own);
      }
      return this.twins.get(m);
    }
    let own=this.twins.get(m);
    if(m.name==='berth-steel'||m.name==='launch-base'){
      if(!own){
        own=new T.ShaderMaterial({name:'hangar-'+m.name,vertexColors:true,vertexShader:berthVertex,fragmentShader:fragment,toneMapped:false,
          defines:m.name==='berth-steel'?{BERTH:1}:{BERTH:1,CONCRETE:1},uniforms:this.room.uniforms});
        this.twins.set(m,own);
      }
      return own;
    }
    if(!/^raven-(?:hull|weapon)-finish$/.test(m?.name??'')||!('S2' in m.defines))return null;
    if(!own){
      own=new T.ShaderMaterial({name:m.name,vertexShader:m.vertexShader,fragmentShader:m.fragmentShader,toneMapped:false,
        defines:{...m.defines,PLACE:1},uniforms:{...m.uniforms,...placeUniforms,plating:{value:plateSheet()}}});
      Object.assign(own.defaultAttributeValues,m.defaultAttributeValues);
      this.twins.set(m,own);
    }
    return own;
  }
  /** Hand the hall and the hull their flat-screen steel for one draw. undress() gives the old rig back. */
  dress(){
    this.bay.scene.traverseVisible(o=>{
      const m=o.material&&!Array.isArray(o.material)?this.twin(o.material):null;
      if(m){this.worn.push(o,o.material);o.material=m;}
    });
  }
  undress(){for(let i=0;i<this.worn.length;i+=2)this.worn[i].material=this.worn[i+1];this.worn.length=0;}
  park(){
    if(!this.reflection&&!this.lit)return;
    this.lit=false;this.shadows?.clear();
    this.reflection?.dispose();this.reflection=null;this.mirrorUniforms.reflectance.value=0;this.mirrorUniforms.lake.value=null;
  }
  budget(renderer){
    const {budget,quality='auto'}=this.bay;
    if(budget)return budget;
    this.hardware??=classifyHardware(renderer).tier;
    return desktopBudget(quality,this.hardware);
  }
  // The menu draws at half the screen's rate. If even that takes too long, give up the costliest steps first.
  sample(stamp,tier){
    const gap=stamp-this.last;this.last=stamp;
    if(gap>400||gap<=0){this.slow=0;return;}
    this.slow=Math.max(0,this.slow+(gap>62?gap-62:-8));
    if(this.slow>900&&this.level>0){this.level=Math.min(this.level,tier)-1;this.slow=0;}
  }
  // The door and what lies behind it. `sky` is the palette of the launch sky: the chapter's own light once it is ready.
  open(sortie){
    const u=this.outdoors,a=this.air,d=this.indoorAir,sky=sortie?.sky;
    u.gate.value=sky?sortie.door:0;
    const away=this.away=sky?Math.max(0,Math.min(1,(-this.bay.camera.position.z-14.8)/7)):0;
    if(sky){
      u.dawn.value.copy(sky.haze);u.dawnSun.value.copy(sky.sun);u.dawnDir.value.copy(sky.sunDir);u.dawnTop.value.copy(sky.zenith);
      a.waterLight.value.copy(sky.sun).multiplyScalar(.35*away);
    }else a.waterLight.value.set(0,0,0);
    a.sunDir.value=away>0?sky.sunDir:this.place.sunDir.value;
    a.fog.value=d.fog+(.0024-d.fog)*away;
    a.air.value.copy(d.air);a.skyLight.value.copy(d.sky);
    if(sky){a.air.value.lerp(sky.haze,away*.8+.12*(1-away)*sortie.door);a.skyLight.value.lerp(sky.haze,away);}
  }
  reflect(renderer,camera,scale){
    const w=Math.max(128,Math.min(900,Math.ceil(renderer.domElement.width*scale))),h=Math.max(72,Math.round(w/camera.aspect));
    if(!this.reflection){
      this.reflection=new T.WebGLRenderTarget(w,h,{type:T.HalfFloatType,colorSpace:T.LinearSRGBColorSpace,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter});
      this.mirror=new T.PerspectiveCamera();
    }
    const {reflection,mirror,surface,plane,q}=this,u=this.mirrorUniforms,floor=0;
    reflection.setSize(w,h);
    camera.updateWorldMatrix(true,false);camera.getWorldPosition(mirror.position);
    mirror.position.y=2*floor-mirror.position.y;
    camera.getWorldDirection(this.f);this.f.y*=-1;this.f.add(mirror.position);
    this.up.set(0,1,0).transformDirection(camera.matrixWorld);this.up.y*=-1;
    mirror.up.copy(this.up);mirror.lookAt(this.f);
    mirror.projectionMatrix.copy(camera.projectionMatrix);mirror.updateMatrixWorld();
    surface.normal.set(0,1,0);surface.constant=-(floor+.030);surface.applyMatrix4(mirror.matrixWorldInverse);
    plane.set(surface.normal.x,surface.normal.y,surface.normal.z,surface.constant);
    q.set(Math.sign(plane.x),Math.sign(plane.y),1,1).applyMatrix4(camera.projectionMatrixInverse);
    const dot=plane.dot(q);
    if(dot>.0001){
      plane.multiplyScalar(2/dot);
      const p=mirror.projectionMatrix.elements;
      p[2]=plane.x;p[6]=plane.y;p[10]=plane.z+1;p[14]=plane.w;
      mirror.projectionMatrixInverse.copy(mirror.projectionMatrix).invert();
    }
    u.mirrorVP.value.multiplyMatrices(mirror.projectionMatrix,mirror.matrixWorldInverse);
    u.lake.value=null;u.reflectance.value=0;
    const target=renderer.getRenderTarget();
    try{renderer.setRenderTarget(reflection);renderer.render(this.bay.scene,mirror);}
    finally{renderer.setRenderTarget(target);u.lake.value=reflection.texture;u.reflectance.value=1;}
  }
  /** Returns false when the plain draw should be used instead. */
  draw(renderer,{stamp,hull,screen='dock',focus=0,aperture=0,exposure=1.02,reduced=false,seated=false,sortie=null}){
    const bay=this.bay,budget=this.budget(renderer),tier=Math.min(budget.tier,this.level);
    if(this.closed||renderer.xr.isPresenting||budget.filmMode==='direct'||tier<1||!renderer.extensions.has('EXT_color_buffer_float')){this.park();return false;}
    if(!this.room)this.build();
    this.aim.set(...(moods[screen]??moods.dock));
    this.mix.lerp(this.aim,reduced||!this.lit?1:1-Math.exp(-Math.min(.1,(stamp-this.last)/1000)*5));
    this.place.waterLight.value.set(.60,.63,.66).multiplyScalar(this.mix.w);
    this.sample(stamp,budget.tier);
    this.open(sortie);
    this.lit=true;this.dress();
    const full=tier>1&&budget.hbao;
    this.place.time.value=reduced?0:stamp*.001;
    const at=hull.root.position,close=borrowPlace(this.place,bay.camera);
    try{
      this.shadows.update(renderer,bay.scene,{x:at.x,y:at.y,z:at.z,center:2.5,reach:1.32},full&&!seated,1e9);
      if(full&&!seated&&budget.reflectMode>0){
        if(tier>2||(this.frame&1)===0||!this.reflection)this.reflect(renderer,bay.camera,tier>2?.5:.36);
      }else this.mirrorUniforms.reflectance.value=0;
      this.frame++;
      const scale=budget.scale??1,w=Math.round(renderer.domElement.width*scale),h=Math.round(renderer.domElement.height*scale);
      return projectFilm(renderer,bay.scene,bay.camera,{width:w,height:h,samples:budget.filmSamples??4,dockSun:full?this.air:null,
        lamps:this.away>.5?null:this.lamps,rich:tier>2,exposure,bloom:budget.filmMode==='lite'?.09:.17,streak:.55,vignette:.38,
        focus,aperture:budget.bokeh===false||tier<3?0:aperture});
    }finally{close();this.undress();}
  }
  dispose(){
    this.closed=true;this.park();this.shadows?.clear();this.room?.dispose();this.probe?.dispose();this.reflection?.dispose();
    for(const m of this.twins.values())m.dispose();
    this.twins.clear();this.room=this.reflection=null;lights.delete(this.bay);
  }
}
