// The 2K PBR set and mobile diffuse map share the same UVs. A single hinge
// index, rather than interpolated weights, locks every metal plate to one joint.
import * as T from 'three';
const vertexShader=`
attribute float hinge;
attribute vec3 tint;
attribute float glow;
#ifndef COMPACT
attribute vec4 edgeGauge;
varying vec4 bevelEdge;
varying vec2 grainPlane;
#endif
#ifdef OPPOSITION
uniform mat4 joints[27];
#else
uniform mat4 joints[21];
#endif
varying vec3 N;
varying vec3 P;
varying vec2 coords;
varying vec4 painted;
varying vec3 localPoint;
void main(){
  mat4 world=modelMatrix*joints[int(hinge+0.5)];
  vec4 p=world*vec4(position,1.0);
  P=p.xyz; N=mat3(world)*normal;
  painted=vec4(tint,glow);
  coords=uv;localPoint=position;
#ifndef COMPACT
  vec3 axis=abs(normal);
  grainPlane=(axis.x>max(axis.y,axis.z)?position.zy:axis.z>axis.y?position.xy:position.xz)*.932;
  bevelEdge=edgeGauge;
#endif
  gl_Position=projectionMatrix*viewMatrix*p;
}`;
const fragmentShader=`
uniform sampler2D baseMap;
#ifndef COMPACT
uniform sampler2D surface;
uniform sampler2D detail;
uniform sampler2D finish;
uniform samplerCube gantry;
varying vec4 bevelEdge;
varying vec2 grainPlane;
vec3 sampleGrain(vec2 f){
  return textureGrad(finish,(fract(f)*510.+1.)/vec2(1024.,512.),dFdx(f)*vec2(.5,1.),dFdy(f)*vec2(.5,1.)).rgb;
}
#endif
uniform vec3 shell,trim,sensor;
uniform float selected;
#ifdef OPPOSITION
uniform float telegraph,rangeLight;
uniform vec3 trimLight;
#endif
varying vec3 P;
varying vec3 N;
varying vec2 coords;
varying vec4 painted;
varying vec3 localPoint;
float sq(float x){return x*x;}
#ifndef COMPACT
vec3 normalMapped(vec3 n){
  vec3 a=dFdx(P),b=dFdy(P);
  vec2 s=dFdx(coords),t=dFdy(coords);
  vec3 u=cross(b,n),v=cross(n,a);
  vec3 T=u*s.x+v*t.x,B=u*s.y+v*t.y;
  float f=inversesqrt(max(1.e-12,max(dot(T,T),dot(B,B))));
  vec3 h=texture2D(detail,coords).xyz*2.0-1.0;
  return normalize(n*max(.43,h.z)+.67*f*(h.x*T+h.y*B));
}
float spec(vec3 n,vec3 v,vec3 l,float a){
  float k=clamp(dot(n,normalize(v+l)),0.,1.);
  return .09*a/sq(max(.003,1.+k*k*(a-1.)));
}
#endif
void main(){
  bool kit=coords.x < -1.5;
  bool inset=coords.x < -.5 && !kit;
  vec3 n=normalize(N),v=normalize(cameraPosition-P);
  vec3 ink=texture2D(baseMap,coords).rgb;
  float Y=dot(ink,vec3(.2126,.7152,.0722));
  float lightMask=smoothstep(.055,.31,Y)*(1.-smoothstep(.19,.421,ink.r-ink.b));
  float amber=smoothstep(.194,.424,ink.r-ink.b)*smoothstep(.25,.59,ink.r);
  vec3 coat=mix(ink,vec3(Y)*trim*8.25,(1.-lightMask)*.52*(1.-amber));
  coat=mix(coat,vec3(Y)*shell*1.33,lightMask);
  coat=mix(coat,vec3(.48,.17,.027)*(Y+.55),amber*.48);
  float emit=0.;
#ifdef PRISM
  // Preserve the front prism and the brass champagne rim. Only the exposed
  // optics glow, so the navy finish stays dark when the pilot is backlit.
  float aperture=smoothstep(.042,.183,ink.g-ink.r)*smoothstep(.055,.145,ink.b-ink.r);
  coat=ink*vec3(.935,.996,1.161);
  emit=.817*aperture;
  lightMask=.27+.25*smoothstep(.12,.48,Y);
#endif
  if(inset){coat=vec3(.019,.022,.026);lightMask=.0;}
  if(kit){
    coat=painted.rgb;
    if(coat.r>.99&&coat.b>.99&&coat.g<.02)coat=shell;
    if(coat.g>.99&&coat.b<.02&&coat.r<.02)coat=trim;
    if(coat.r<.02&&coat.b>.99&&coat.g>.99)coat=sensor;
    lightMask=smoothstep(.2,.63,coat.r);
    emit=painted.a;
  }
#if defined(OPPOSITION) && !defined(PRISM)
  // Match the factory safety enamel to each livery. Keep the small lens
  // readable even though all the separate head and body materials are batched.
  if(!kit&&!inset){
    coat=mix(coat,trim*(.8+Y*1.1),amber*.926);
    if(localPoint.y>3.63&&localPoint.z<-.23)emit=max(emit,amber*.55);
  }
  #ifdef ASTRA
    if(kit&&emit<.08){
      float chalk=smoothstep(.235,.77,coat.r);
      float warning=smoothstep(.1,.37,coat.r-coat.b);
      coat=mix(coat,mix(trim*.78,shell*.68,chalk),warning*.96);
      coat=mix(coat,shell*.72,smoothstep(.51,.82,min(coat.r,coat.g))*.88);
    }
  #endif
#endif
#ifdef HEAD
  if(!kit&&!inset&&localPoint.z<-.15&&localPoint.y>3.5)
    emit=amber*.25;
#endif
  #ifdef OPPOSITION
  if(kit&&emit<.05){
    // Finish is evaluated in bind coordinates. Service seams and flaked
    // enamel follow the moving metal, including through a full waist turn.
    float across=abs(localPoint.x),h=localPoint.y;
    float shoulder=step(1.,across)*step(3.,h)*step(h,3.99);
    float greave=step(.28,across)*step(across,1.)*step(.45,h)*step(h,1.58);
    float seam=abs(fract((h+.17*across)*2.47+.19)-.5);
    float seam2=abs(fract((across-.24*h)*2.76+.26)-.5);
    float line=1.-smoothstep(.005,.017,min(seam,seam2));
    float exposed=smoothstep(.077,.5,max(coat.r,coat.b));
    coat*=1.-exposed*(.185*line+.12*shoulder);
    #ifdef ASTRA
      float primary=smoothstep(.175,.32,coat.r);
      float paint=shoulder*step(1.46,across-.29*(h-3.22));
      float bib=step(2.57,h)*step(h,3.46)*step(across,.91)*step(h-.45*across,2.81);
      float boot=greave*step(h+.38*across,1.34);
      float wings=step(.44,localPoint.z)*step(1.27,across)*step(3.04,h);
      float band=abs(h+.47*across-5.24);
      float id=step(band,.111)*wings;
      float stroke=max(shoulder*(1.-smoothstep(.021,.033,abs(across-.29*(h-3.22)-1.635))),
                       max(step(band,.039)*id,greave*(1.-smoothstep(.02,.029,abs(h+.38*across-1.19)))));
      coat=mix(coat,trim*.91,clamp(paint+bib+boot+id,0.,1.)*primary);
      coat=mix(coat,vec3(.49,.271,.088),stroke*primary);
      coat*=1.-.32*smoothstep(.5,.9,localPoint.z);
    #endif
  }
  #endif
  float metal=mix(.75,.22,lightMask),rough=mix(.46,.59,lightMask);
#ifndef COMPACT
  vec3 mapped=normalMapped(n);
  vec2 mr=texture2D(surface,coords).gb;
  if(!kit&&!inset){
    n=mapped;metal=clamp(mr.y*.84+.05,.12,.94);
    rough=clamp(mr.x*.85+.09,.28,.8);
  }
  vec3 wash=sampleGrain(grainPlane+vec2(.271,.369));
  vec3 grit=sampleGrain(grainPlane*vec2(2.34,3.65)+vec2(.019,.255));
  float variation=wash.r*.52+grit.g*.48;
  vec4 e=bevelEdge*512.;
  float lo=min(e.x,e.y),hi=min(e.z,e.w);
  float d=min(lo,hi),lip=1.-smoothstep(.06,1.23,d);
  vec4 border=lo<=hi?(e.x<e.y?vec4(1,0,0,0):vec4(0,1,0,0)):(e.z<e.w?vec4(0,0,1,0):vec4(0,0,0,1));
  vec3 grad=cross(dFdy(P),n)*dot(dFdx(e),border)+cross(n,dFdx(P))*dot(dFdy(e),border);
  vec3 inside=grad*inversesqrt(max(dot(grad,grad),.00000001));
  if(kit&&emit<.01){
    float wear=smoothstep(.477,.714,grit.r*.45+wash.g*.55)*(1.-smoothstep(.15,1.58,d));
    float groove=.52*(1.-smoothstep(.07,.52,abs(d-1.16)));
    float dirt=smoothstep(.65,.83,.58*grit.b+.42*wash.r);
    coat*=mix(.77,1.19,smoothstep(.33,.685,variation));
    coat=mix(coat,vec3(.072,.062,.047),.45*dirt);
    coat*=1.-groove;
    coat=mix(coat,vec3(.226,.245,.251),wear*.71);
    metal=mix(metal,.89,wear);
    rough=clamp(rough+(variation-.46)*.39+.14*dirt-wear*.22,.217,.78);
    n=normalize(n-inside*lip*.68);
  }else if(!inset)coat*=.91+.19*variation;
#endif
  #ifdef OPPOSITION
  #ifndef COMPACT
  if(emit<.08){
    float recess=1.-smoothstep(.05,.49,abs(localPoint.x));
    float under=smoothstep(.13,.75,-n.y);
    float washout=smoothstep(.43,.71,variation);
    float stain=smoothstep(.47,.73,grit.b*.53+wash.r*.47);
    float variation2=sampleGrain(grainPlane*vec2(8.19,6.78)).g;
    float flake=smoothstep(.54,.674,.47*grit.r+.31*wash.b+.22*variation2);
    float exposedLip=1.-smoothstep(.24,2.68,d);
    float scored=smoothstep(.59,.73,.39*variation2+.61*grit.g)*(.33+.67*exposedLip);
    coat*=1.-.31*under-.22*recess-.29*stain;
    coat=mix(coat,vec3(.047,.049,.047),flake*(.24+.64*exposedLip));
    coat=mix(coat,vec3(.42,.43,.42),scored*.81);
    coat*=.73+.37*variation2;
    coat=mix(coat,vec3(.31,.327,.337),.124*washout*washout);
    rough=clamp(rough+.11*stain-.133*washout,.25,.79);
    metal=max(metal,.345+.235*washout);
  }
  #endif
  #endif
  float nv=max(.001,dot(n,v));
  vec3 l=normalize(vec3(-.57,.966,.32));
  vec3 rib=normalize(vec3(.67,.5,-.92));
  float up=n.y*.5+.5;
  float key=max(.0,dot(n,l)),edge=max(.0,dot(n,rib));
  vec3 light=mix(vec3(.109,.101,.097),vec3(.471,.557,.65),up);
  light+=vec3(1.04,.94,.83)*key+vec3(.38,.49,.62)*edge;
  vec3 r=reflect(-v,n);
  float band=smoothstep(.42,.96,r.y);
  float rim=pow(1.-min(1.,nv),3.);
  vec3 reflection=vec3(.042,.053,.076)+vec3(.347,.431,.552)*band;
  reflection+=vec3(.35,.419,.49)*smoothstep(.63,.99,r.y-.09*r.x);
#ifndef COMPACT
  reflection=mix(reflection,textureLod(gantry,r,rough*4.77).rgb,.49);
#endif
  vec3 fs=mix(vec3(.047),clamp(coat*.86+vec3(.076),.058,.899),metal);
  vec3 color=coat*light*(1.-.32*metal)+reflection*mix(fs,vec3(1.),rim)*(.81-.32*rough);
#ifndef COMPACT
  float a=pow(rough,4.);
  color+=fs*(vec3(1.1,.98,.82)*key*spec(n,v,l,a)+vec3(.54,.76,1.)*edge*spec(n,v,rib,a));
  color+=vec3(.146,.218,.274)*rim*edge;
  if(kit)color+=vec3(.074,.092,.113)*lip*(.30+key*.32+edge*.34);
#else
  color+=fs*pow(max(.0,dot(n,normalize(v+l))),28.)*.54;
#endif
  color*=mix(.73,1.,smoothstep(.0,.89,localPoint.y));
  color+=mix(sensor,coat,kit?1.:.0)*emit*2.26;
  color+=vec3(.42,.86,.98)*selected*(.037+rim*.42);
#ifdef OPPOSITION
  float signal=clamp(emit,0.,1.);
  // Range-light is zero on friendlies and preview rigs. Retain the
  // original warning pulse and faction colours inside the silhouette.
  color+=rangeLight*(vec3(.86,.68,.36)*(.024+.86*smoothstep(.056,.58,rim))
        +trimLight*(signal*.26+edge*.095));
  color+=trimLight*(rim*(.115+.16*telegraph)+signal*telegraph*1.84);
  #ifndef PRISM
    color+=sensor*amber*.021;
  #endif
#endif
  gl_FragColor=vec4(max(vec3(.0),color),1.);
  #include <colorspace_fragment>
}`;
export function frameSurface(t,joints,tier,slot,spark=false){
  const compact=tier!=='hangar',defines=compact?{COMPACT:1}:{};
  if(spark)defines.PRISM=1;
  if(slot==='head')defines.HEAD=1;
  const mat=new T.ShaderMaterial({name:'sortie-rigid-'+slot+'-'+tier,vertexShader,fragmentShader,defines,
    uniforms:{joints:{value:joints},finish:{value:compact?null:t.finish},gantry:{value:compact?null:t.cube},baseMap:{value:compact?t.mobile:t.color},detail:{value:compact?null:t.normal},
      surface:{value:compact?null:t.surface},shell:{value:new T.Color()},trim:{value:new T.Color()},
      sensor:{value:new T.Color()},selected:{value:0}},toneMapped:false});
  return mat;
}
export function paintFrame(m,f){
  const u=m.uniforms,mask=f.armorColor===0xff00ff;
  u.shell.value.setHex(mask?0xbcb8ab:f.armorColor??0xbcb8ab);
  u.trim.value.setHex(mask?0x434e55:f.trim??0x434e55);
  u.sensor.value.setHex(mask?0xffb454:f.sensor??0xffb454);
}
