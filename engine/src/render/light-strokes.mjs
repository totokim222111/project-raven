import * as T from 'three';
import {Instances,uploadActive} from './instances.mjs';
import {xrDiagnostics} from './xr-budget.mjs';
import {fires} from './fire-light.mjs';

const profiles={beam:0,tracer:1,muzzle:2,exhaust:3,edge:4,warning:5,needle:6,corona:7,motor:8};
const viewport=new T.Vector4();
// Fire has few colours. Every shot, beam and flame is brought to the nearest of them, so a stage that asks for
// candy pink or mint gets violet plasma or pale blue instead. Guide lines and warnings keep the colour they ask for.
const inks=new Map(),hsl={},swatch=new T.Color();
export function fireInk(color){
  if(typeof color!=='number')return color;
  if(!inks.has(color)){
    swatch.setHex(color).getHSL(hsl,T.SRGBColorSpace);const h=hsl.h*360;
    inks.set(color,hsl.s<.35||h>=12&&h<48||h>=206&&h<272?color:h<12||h>=345?0xff6a34:h<75?0xffc477:h<206?0x8fc0ff:0xa06cff);
  }
  return inks.get(color);
}

// Each eye expands the two actual endpoints into a conservative screen footprint.
// The fragment shader reconstructs the distance to the luminous volume. The quad has no visible surface.
const vertex=/* glsl */`
attribute vec3 lightProfile;
uniform float pixelAngle;
varying vec3 beginEye,endEye,eyePoint,ink,profile;
varying float radius;
varying vec2 depthFactors;
void main(){
  mat4 frame=modelViewMatrix*instanceMatrix;
  beginEye=frame[3].xyz-frame[1].xyz*.5;
  endEye=frame[3].xyz+frame[1].xyz*.5;
  radius=max(.005,length(frame[0].xyz)*.5);
  profile=lightProfile;
  ink=vec3(1.);
  #ifdef USE_INSTANCING_COLOR
    ink=instanceColor;
  #endif
  depthFactors=vec2(projectionMatrix[2][2],projectionMatrix[3][2]);
  float nearZ=-max(.025,depthFactors.y/(depthFactors.x-1.));
  if(beginEye.z>=nearZ&&endEye.z>=nearZ){gl_Position=vec4(2.,2.,2.,1.);return;}
  if(beginEye.z>nearZ)beginEye=mix(beginEye,endEye,(nearZ-beginEye.z)/(endEye.z-beginEye.z));
  if(endEye.z>nearZ)endEye=mix(endEye,beginEye,(nearZ-endEye.z)/(beginEye.z-endEye.z));
  vec2 a=beginEye.xy/-beginEye.z,b=endEye.xy/-endEye.z;
  vec2 delta=b-a;
  float lengthOnGlass=length(delta);
  vec2 along=lengthOnGlass>1e-5?delta/lengthOnGlass:vec2(1.,0.);
  vec2 across=vec2(along.y,-along.x);
  // A beam and a tracer end close to their own width. Only guide lines carry a wide glow.
  float reach=lightProfile.x<.5||lightProfile.x>5.5?2.5:3.8;
  float ar=max(pixelAngle*1.8,min(.48,reach*radius*(1.+length(a))/-beginEye.z));
  float br=max(pixelAngle*1.8,min(.48,reach*radius*(1.+length(b))/-endEye.z));
  float t=position.y*.5+.5;
  // When a segment points at the eye its closer end supplies the apparent circular footprint.
  float capA=max(ar,br-lengthOnGlass),capB=max(br,ar-lengthOnGlass);
  float margin=mix(capA,capB,t);
  vec2 plane=mix(a,b,t)+along*(position.y*margin)+across*position.x*max(ar,br);
  float depth=-mix(beginEye.z,endEye.z,t);
  eyePoint=vec3(plane*depth,-depth);
  gl_Position=projectionMatrix*vec4(eyePoint,1.);
}`;

const fragment=/* glsl */`
uniform float clock,pixelAngle;
varying vec3 beginEye,endEye,eyePoint,ink,profile;
varying float radius;
varying vec2 depthFactors;
float grain(float n){return fract(sin(n*12.9898)*43758.5453);}
float flow(float s){float i=floor(s),f=fract(s);f=f*f*(3.-2.*f);return mix(grain(i),grain(i+1.),f);}
void main(){
  vec3 viewRay=normalize(eyePoint),axis=endEye-beginEye;
  vec3 lateral=axis-viewRay*dot(viewRay,axis);
  float separation=dot(lateral,lateral);
  float t=separation>1e-7?clamp(-dot(lateral,beginEye)/separation,0.,1.):step(beginEye.z,endEye.z);
  vec3 emitter=mix(beginEye,endEye,t);
  float distanceToRay=length(emitter-viewRay*dot(viewRay,emitter));
  // A constant passed as a smooth varying can drift across a profile boundary.
  float kind=floor(profile.x+.5);
  float taper=kind==2.?mix(1.,.36,t):kind==3.?mix(.85,1.25,t):1.;
  bool ordnance=kind>=6.;
  if(ordnance)taper=kind==7.?(.25+.75*sqrt(max(0.,1.-t))):kind==8.?mix(.72,1.05,t):mix(1.,.24,t);
  float r=radius*taper;
  float pixel=-emitter.z*pixelAngle;
  float filtered=sqrt(r*r+.27*pixel*pixel);
  float x=distanceToRay/filtered;
  float base=exp2(-x*x*2.60);
  float shoulder=exp2(-x*x*.53);
  float air=exp2(-x*x*.26)*(1.-smoothstep(2.9,3.8,x));
  float filamentRadius=sqrt(r*r*.020+.27*pixel*pixel);
  float core=exp2(-distanceToRay*distanceToRay/(filamentRadius*filamentRadius))*(r*.1414/filamentRadius);
  float twinkle=(kind==5.?1.:.96+.04*sin(t*13.+profile.z-clock*5.));
  float falloff=kind==2.?mix(1.,.35,t):kind==3.?mix(1.,.13,t):1.;
  float strength=(kind==5.?.72:kind==4.?.80:kind==1.?.95:1.)*profile.y;
  float energy=(base*.35+(shoulder*.21+air*.17)*(kind==1.||kind==2.?.50:1.)+core*(kind==5.?.21:.65))*twinkle*falloff*strength;
  float head=0.,absorb=.8,span=length(axis),s=t*span+profile.z*7.;
  vec3 color=mix(ink,vec3(1.,.98,.90),core*(kind==5.?.14:.94));
  if(kind==0.){
    // Laser: a hard white wire in torn coloured gas. The gas ends at the width that hits.
    // The ends are cut, not rounded, so the muzzle and the burn point stay sharp.
    vec3 across=cross(axis,viewRay);
    float v=dot(across/max(1e-4,length(across)),viewRay*dot(viewRay,emitter)-emitter)/filtered;
    float raw=separation>1e-7?-dot(lateral,beginEye)/separation:.5;
    float past=max(-raw,raw-1.)*span*smoothstep(.0004,.02,separation/max(1e-4,dot(axis,axis)));
    float cut=1.-smoothstep(0.,.35*radius+pixel,past);
    float tear=flow(s*.55-clock*8.),fine=flow(s*3.1-clock*19.+v*1.7);
    float rag=.74+.26*flow(s*1.3-clock*11.+sign(v)*37.);
    float wire=exp2(-pow(x/(.13+.05*fine),2.)),sheath=exp2(-pow(x/.34,2.));
    float gas=pow(max(0.,1.-x/rag),1.35)*(.30+.55*tear*(.45+.55*fine));
    float wisp=exp2(-pow((v-.62*(flow(s*.9-clock*9.)*2.-1.))/.055,2.))*(1.-smoothstep(.62,.98,x));
    energy=(wire*2.1+sheath*.42+gas+wisp*.24*fine)*cut*strength;
    color=mix(ink,vec3(1.08,1.04,.97),clamp(wire*1.35+sheath*.22,0.,1.));
    absorb=mix(.66,.30,wire);
  }
  if(ordnance){
    // The first point is always the leading end. Hold the white core at
    // the front even when the trajectory projects to just a few pixels.
    float u=t*smoothstep(.01,.24,separation),left=1.-u;
    vec3 ember=ink*ink*vec3(.92,.50,.42),hot=vec3(1.08,1.00,.84);
    head=exp2(-u*u*(kind==8.?14.:60.));absorb=.34;
    float wire=exp2(-x*x*5.2),halo=exp2(-x*x*.95);
    if(kind==6.){
      // Burning tracer base: it cools from white through its own colour to dull red.
      energy=(wire*1.15*left*sqrt(left)+halo*.13*left+head*exp2(-x*x*1.9)*.85)*strength;
      color=mix(mix(hot,ink,smoothstep(.0,.20,u)),ember,smoothstep(.22,.92,u));
    }else if(kind==8.){
      // Rocket flame: pressure cells at the nozzle, ragged orange after them.
      float lick=.45+.75*flow(s*2.2+clock*31.),cells=pow(.5+.5*cos(u*31.),3.)*(1.-smoothstep(.10,.55,u));
      energy=(exp2(-x*x*2.3)*pow(left,1.7)*lick+cells*exp2(-x*x*8.)*.55+head*wire*.9)*strength;
      color=mix(mix(hot,ink,smoothstep(.02,.26,u)),ember,smoothstep(.35,.95,u));
    }else{
      // Gas dragged off a plasma round, in torn shreds.
      float shred=flow(s*1.7+clock*5.);
      energy=(halo*.60*(.10+shred*shred)+wire*.34)*pow(left,1.5)*strength;
      color=mix(ink,ember,smoothstep(.1,.8,u));absorb=.5;
    }
  }
  energy*=r/filtered*smoothstep(.20,max(1.2,radius*(kind==0.?5.5:2.3)),-emitter.z);
  if(energy<.0025)discard;
  gl_FragDepth=clamp(.5+.5*(depthFactors.x*emitter.z+depthFactors.y)/-emitter.z,0.,1.);
  float emission=.81*(1.-exp(-1.68*energy));
  gl_FragColor=vec4(color,emission*absorb);
  #include <colorspace_fragment>
  gl_FragColor.rgb*=emission;
}`;

export class LightStrokes extends Instances{
  constructor(parent,capacity,defaultMode='beam'){
    const geometry=new T.PlaneGeometry(2,2);
    const data=new T.InstancedBufferAttribute(new Float32Array(capacity*3),3).setUsage(T.DynamicDrawUsage);
    geometry.setAttribute('lightProfile',data);
    const uniforms={clock:{value:0},pixelAngle:{value:.0017}};
    const material=new T.ShaderMaterial({uniforms,vertexShader:vertex,fragmentShader:fragment,
      transparent:true,depthWrite:false,depthTest:true,toneMapped:false,
      // Light is added and the gas around it dims what is behind, so a beam keeps its colour against a pale sky.
      blending:T.CustomBlending,blendEquation:T.AddEquation,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor,
      blendSrcAlpha:T.OneFactor,blendDstAlpha:T.OneMinusSrcAlphaFactor});
    super(parent,geometry,material,capacity);
    this.settings=data;this.defaultMode=defaultMode;
    this.mesh.name=defaultMode==='beam'?'emissive-beams':'emissive-tracers';
    this.mesh.onBeforeRender=(renderer,scene,camera)=>{
      const height=camera.viewport?.w??renderer.getCurrentViewport(viewport).w;
      uniforms.pixelAngle.value=renderer.xr.isPresenting&&xrDiagnostics.flags.has('noscreen')
        ?0:2/(Math.max(1,height)*camera.projectionMatrix.elements[5]);
      material.uniformsNeedUpdate=true;
    };
  }
  line(a,b,diameter,color,mode=this.defaultMode,strength=1,phase=0){
    if(this.destination){this.destination.line(a,b,diameter,color,mode,strength,phase);return;}
    if(diameter<=0||strength<=0||this.n>=this.capacity)return;
    if(mode==='beam'&&diameter>.2)fires.line(a,b,fireInk(color),Math.min(5,1.4+diameter*1.5)*Math.min(1.2,strength),13+Math.min(14,diameter*6));
    const i=this.n;
    super.line(a,b,diameter*(this.radiusScale??1),mode==='edge'||mode==='warning'?color:fireInk(color));
    if(this.n!==i)this.settings.setXYZ(i,profiles[mode]??profiles.beam,strength,phase);
  }
  end(){
    uploadActive(this.settings,this.n);
    super.end();
  }
}
