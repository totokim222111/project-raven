import * as T from 'three';
import {Instances,uploadActive} from './instances.mjs';
import {xrDiagnostics} from './xr-budget.mjs';

const profiles={beam:0,tracer:1,muzzle:2,exhaust:3,edge:4,warning:5,needle:6,corona:7,motor:8};
const viewport=new T.Vector4();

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
  float ar=max(pixelAngle*1.8,min(.48,3.8*radius*(1.+length(a))/-beginEye.z));
  float br=max(pixelAngle*1.8,min(.48,3.8*radius*(1.+length(b))/-endEye.z));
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
  if(ordnance)taper=kind==7.?(.25+.75*sqrt(max(0.,1.-t))):kind==8.?mix(.81,1.64,t):mix(1.,.18,t);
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
  float energy=(base*.35+shoulder*.21+air*.17+core*(kind==5.?.21:.65))*twinkle*falloff*strength;
  float head=0.;
  if(ordnance){
    // The first point is always the leading end. Hold the white core at
    // the front even when the trajectory projects to just a few pixels.
    float u=t*smoothstep(.01,.24,separation);
    float fade=1.-smoothstep(.02,1.,u);
    head=exp2(-u*u*(kind==8.?8.:37.));
    float knot=exp2(-x*x*1.8);
    float band=kind==7.?exp2(-21.*(x-1.13)*(x-1.13))*.69*head:0.;
    float plume=kind==8.?(.82+.18*cos(28.*sqrt(u+.01)+profile.z)):1.;
    energy=(head*(1.54*knot+.34*air)+band+plume*(.68*base+.21*shoulder+core))*
      strength*fade*(kind==6.?.82:1.);
  }
  energy*=r/filtered*smoothstep(.20,max(1.2,radius*2.3),-emitter.z);
  if(energy<.0025)discard;
  vec3 color=mix(ink,vec3(1.,.98,.90),core*(kind==5.?.14:.94));
  if(ordnance)color=mix(ink,vec3(1.,.976,.891),min(1.,.48*core+head*base*1.13));
  gl_FragDepth=clamp(.5+.5*(depthFactors.x*emitter.z+depthFactors.y)/-emitter.z,0.,1.);
  float emission=.81*(1.-exp(-1.68*energy));
  gl_FragColor=vec4(color,emission);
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
      // Screen the emitted light into the current exposure. Bright harbor backgrounds retain their pattern through the core.
      blending:T.CustomBlending,blendEquation:T.AddEquation,blendSrc:T.OneMinusDstColorFactor,blendDst:T.OneFactor,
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
    const i=this.n;
    super.line(a,b,diameter*(this.radiusScale??1),color);
    if(this.n!==i)this.settings.setXYZ(i,profiles[mode]??profiles.beam,strength,phase);
  }
  end(){
    uploadActive(this.settings,this.n);
    super.end();
  }
}
