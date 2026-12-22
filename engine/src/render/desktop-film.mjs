// The world is scene linear until the last full-screen pass. Reticles, type, and
// XR layers bypass this path. The pool belongs to a context, never to a map.
import * as T from 'three';
const pools=new WeakMap();
const vertexShader=/*glsl*/`varying vec2 pt;void main(){pt=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}`;
const bloom=/*glsl*/`
varying vec2 pt;
uniform sampler2D image;
uniform vec2 pixel;
uniform float pass;
vec3 pick(vec2 uv){
  vec3 value=texture2D(image,uv).rgb;
  float peak=max(value.r,max(value.g,value.b));
  return value*min(1.,8./max(peak,.001))*mix(smoothstep(.33,1.27,peak),1.,pass);
}
void main(){
  vec2 p=pixel;
  vec3 v=pick(pt)*.21;
  v+=.157*(pick(pt+p)+pick(pt-p));
  v+=.106*(pick(pt+2.4*p)+pick(pt-2.4*p));
  v+=.078*(pick(pt+4.35*p)+pick(pt-4.35*p));
  v+=.054*(pick(pt+6.8*p)+pick(pt-6.8*p));
  gl_FragColor=vec4(v,1.);
}`;
// Half-resolution horizon obscurance, projected back by eye-space depth.
// A second channel holds light scattered through apertures in the skyline.
// The head-mounted path never creates or compiles this framebuffer.
const canopy=/*glsl*/`
varying vec2 pt;
uniform sampler2D zMap;
uniform vec2 pixel;
uniform vec4 frustum;
uniform vec3 source;
vec3 positionAt(vec2 uv){
  float s=texture2D(zMap,uv).r;
  float eye=frustum.x*frustum.y/max(.000001,frustum.y-s*(frustum.y-frustum.x));
  return vec3((uv*2.-1.)*frustum.zw,-1.)*eye;
}
float altitude(vec3 delta,vec3 normal,float r){
  float dd=dot(delta,delta)+.00004;
  return max(0.,dot(delta,normal)*inversesqrt(dd)-.075)*max(0.,1.-dd*r);
}
void main(){
  vec3 at=positionAt(pt);
  float eye=-at.z;
  float random=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  float shadow=.0;
  if(eye<113.){
    vec2 col=vec2(pixel.x,0.),row=vec2(0.,pixel.y);
    vec3 right=positionAt(pt+col)-at,left=at-positionAt(pt-col);
    vec3 up=positionAt(pt+row)-at,down=at-positionAt(pt-row);
    vec3 x=abs(right.z)<abs(left.z)?right:left;
    vec3 y=abs(up.z)<abs(down.z)?up:down;
    vec3 n=normalize(cross(x,y));
    float turn=random*1.04719755;
    vec2 stepUV=vec2(cos(turn),sin(turn));
    float r=clamp(1.18+.029*eye,1.2,3.85);
    float limit=1./(r*r);
    vec2 radius=min(.114, .5*r/(eye*frustum.w))*vec2(frustum.w/frustum.z,1.);
    for(int i=0;i<6;i++){
      vec2 sampleUV=radius*stepUV;
      vec3 v=positionAt(pt+sampleUV*(.086+random*.035))-at;
      vec3 w=positionAt(pt+sampleUV*(.294+random*.115))-at;
      vec3 e=positionAt(pt+sampleUV*(.63+random*.16))-at;
      float nearMax=max(altitude(v,n,limit),altitude(w,n,limit));
      shadow+=max(nearMax,altitude(e,n,limit));
      stepUV=mat2(.5,.8660254,-.8660254,.5)*stepUV;
    }
    shadow*=.16667*(1.-smoothstep(44.,113.,eye));
  }
  float shafts=0.;
  if(source.z>0.&&eye>12.){
    vec2 ray=(source.xy-pt);
    float gap=dot(ray*frustum.zw,ray*frustum.zw);
    if(gap<.65){
      vec2 uv=pt+ray*random*.026;
      for(int j=0;j<13;j++){
        uv+=ray*.026;
        float sky=texture2D(zMap,uv).r;
        shafts+=smoothstep(.995,.999985,sky)*(.078-.004*float(j));
      }
      shafts*=source.z*smoothstep(12.,80.,eye)*exp(-gap*9.);
    }
  }
  gl_FragColor=vec4(shadow,shafts,eye,1.);
}`;
const finish=/*glsl*/`
#include <tonemapping_pars_fragment>
varying vec2 pt;
uniform sampler2D image,halo,rangeMap;
uniform vec4 lens;
uniform vec4 grade;
uniform vec3 impulse;
uniform vec2 pixel;
uniform float shutter;
uniform sampler2D corners;
uniform vec3 hazeTint;
uniform float obscurance;
uniform vec2 silhouette;
vec3 horizon(vec2 uv,float z){
  vec3 p=texture2D(corners,uv).xyz;
  // Only use neighbours on this surface. This keeps antenna edges
  // and the negative space between frame parts clear.
  float w=1./(1.+abs(z-p.z)*122./max(.8,z));
  return vec3(p.xy*w,w);
}
vec3 recesses(vec3 rgb){
  float v=texture2D(rangeMap,pt).r;
  float z=lens.x*lens.y/max(.00001,lens.y-v*(lens.y-lens.x));
  vec2 grid=vec2(textureSize(corners,0));
  vec2 p=pt*grid-.5,lo=(floor(p)+.5)/grid,stepUV=1./grid;
  vec2 r=fract(p);
  vec3 a=mix(horizon(lo,z),horizon(lo+vec2(stepUV.x,0.),z),r.x);
  vec3 b=mix(horizon(lo+vec2(0.,stepUV.y),z),horizon(lo+stepUV,z),r.x);
  vec3 layers=mix(a,b,r.y);
  vec2 exposure=layers.xy/max(.18,layers.z);
  float peak=max(rgb.r,max(rgb.g,rgb.b));
  float occlusion=min(.72,exposure.x*1.21)*(1.-smoothstep(.26,.95,peak));
  return rgb*(1.-obscurance*occlusion)+hazeTint*exposure.y*.32;
}
void main(){
  vec2 d=pt-.5;
  float edge=dot(d,d);
  vec3 col=texture2D(image,pt).rgb;
  if(obscurance>.0)col=recesses(col);
  if(silhouette.x>.0){
    // Lamps, eyes and drive flames keep their level.
    float z=texture2D(rangeMap,pt).x;
    float dist=lens.x*lens.y/max(.0001,lens.y-z*(lens.y-lens.x));
    float lit=smoothstep(1.05,1.9,max(col.r,max(col.g,col.b)));
    col*=1.-silhouette.x*.93*(1.-lit)*(1.-smoothstep(silhouette.y,silhouette.y*1.3,dist));
  }
  if(lens.w>.0){
    float z=texture2D(rangeMap,pt).x;
    float dist=lens.x*lens.y/max(.0001,lens.y-z*(lens.y-lens.x));
    float bokeh=lens.w*smoothstep(.15,.72,abs(1.-lens.z/max(dist,.0001)));
    if(bokeh>.32){
      vec3 acc=col;
      float total=1.;
      vec2 dir=vec2(1.,.0);
      for(int i=0;i<14;i++){
        dir=mat2(-.7373689,.67549,-.67549,-.7373689)*dir;
        vec2 coord=pt+dir*sqrt((float(i)+.5)/14.)*pixel*bokeh;
        vec3 sampleColor=texture2D(image,coord).rgb;
        float k=1.+min(.7,max(sampleColor.r,max(sampleColor.g,sampleColor.b)));
        acc+=sampleColor*k;total+=k;
      }
      col=acc/total;
    }
  }
  if(grade.y>.001){
    vec2 axis=grade.y*edge*(.061*d+impulse.xy*.024);
    vec3 streak=vec3(.0);
    for(int i=1;i<=6;++i)streak+=texture2D(image,pt-float(i)*axis).rgb;
    col=mix(col,streak/6.,smoothstep(.015,.179,edge)*min(1.,grade.y*3.6));
  }
  // Radiation at the edge of the lens only. Keep the target and UI sharp.
  if(impulse.z>.002){
    float flank=clamp(.46+dot(d,impulse.xy)*.94,.08,1.);
    col+=vec3(.39,.068,.012)*impulse.z*flank*smoothstep(.09,.42,edge);
  }
  if(grade.x>.001){
    vec3 glow=texture2D(halo,pt).rgb;
    if(grade.z>.01){
      vec2 q=vec2(15.*pixel.x,.0);
      vec3 longGlow=texture2D(halo,pt+q).rgb+texture2D(halo,pt-q).rgb;
      longGlow+=.5*(texture2D(halo,pt+q*2.7).rgb+texture2D(halo,pt-q*2.7).rgb);
      glow+=grade.z*.077*longGlow;
    }
    col=col+glow*grade.x;
  }
  col*=1.-grade.w*smoothstep(.032,.596,edge);
  col=ACESFilmicToneMapping(max(col,vec3(.0)));
  gl_FragColor=vec4(col*shutter,1.);
  #include <colorspace_fragment>
  float film=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  gl_FragColor.rgb+=.003*(film-.5)*shutter;
}`;
function layer(samples=0,depth=false){
  return new T.WebGLRenderTarget(2,2,{type:T.HalfFloatType,colorSpace:T.LinearSRGBColorSpace,
    samples,depthBuffer:depth,stencilBuffer:false,resolveDepthBuffer:false,generateMipmaps:false});
}
function pass(fragmentShader,uniforms){
  return new T.ShaderMaterial({vertexShader,fragmentShader,depthTest:false,depthWrite:false,toneMapped:false,
    uniforms:Object.fromEntries(Object.entries(uniforms).map(([key,value])=>[key,{value}]))});
}
function pickSamples(supported,requested){
  if(requested<=0)return 0;
  if(requested>=4&&supported.includes(4))return 4;
  if(requested>=2&&supported.includes(2))return 2;
  return 0;
}
function makeTarget(samples){
  const target=layer(samples,true);
  target.depthTexture=new T.DepthTexture(2,2,T.UnsignedIntType);
  target.resolveDepthBuffer=true;
  return target;
}
function pool(r){
  if(pools.has(r))return pools.get(r);
  const gl=r.getContext();
  if(!r.extensions.has('EXT_color_buffer_float')||!gl.getInternalformatParameter){pools.set(r,null);return null;}
  const supported=Array.from(gl.getInternalformatParameter(gl.RENDERBUFFER,gl.RGBA16F,gl.SAMPLES)??[]);
  const samples=pickSamples(supported,4);
  const target=makeTarget(samples);
  const smear=layer(),soft=layer(),trough=layer();
  const under=pass(canopy,{zMap:target.depthTexture,frustum:new T.Vector4(),pixel:new T.Vector2(),source:new T.Vector3()});
  const screen=new T.BufferGeometry();
  screen.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3));
  const filter=pass(bloom,{image:null,pixel:new T.Vector2(),pass:0});
  const resolve=pass(finish,{corners:trough.texture,hazeTint:new T.Vector3(),obscurance:0,silhouette:new T.Vector2(),rangeMap:target.depthTexture,lens:new T.Vector4(),image:target.texture,halo:soft.texture,impulse:new T.Vector3(),pixel:new T.Vector2(),grade:new T.Vector4(),toneMappingExposure:1,shutter:1});
  const mesh=new T.Mesh(screen,resolve);mesh.frustumCulled=false;
  const value={supported,samples,target,soft,smear,under,trough,mesh,filter,resolve,eye:new T.Camera()};
  const dispose=()=>{
    for(const item of [value.target,smear,soft,under,trough,screen,filter,resolve])item.dispose();
    r.xr.removeEventListener('sessionstart',dispose);
    r.domElement.removeEventListener('webglcontextlost',dispose);pools.delete(r);
  };
  r.xr.addEventListener('sessionstart',dispose);r.domElement.addEventListener('webglcontextlost',dispose);
  pools.set(r,value);return value;
}
export function projectFilm(r,scene,camera,{exposure=.97,bloom=.17,vignette=.32,streak=.2,rush=0,kickX=0,kickY=0,hit=0,shutter=1,width,height,focus=0,aperture=0,dockSun=null,samples=4,silhouette=null}={}){
  if(r.xr.isPresenting||r.getRenderTarget())return false;
  const p=pool(r);if(!p)return false;
  const wantSamples=pickSamples(p.supported,samples);
  if(wantSamples!==p.samples){
    p.target.dispose();
    p.target=makeTarget(wantSamples);
    p.samples=wantSamples;
    p.under.uniforms.zMap.value=p.target.depthTexture;
    p.resolve.uniforms.rangeMap.value=p.target.depthTexture;
    p.resolve.uniforms.image.value=p.target.texture;
  }
  const {target,soft,smear,under,trough,mesh,filter,resolve,eye}=p;
  const w=Math.max(2,Math.round(width||r.domElement.width)),h=Math.max(2,Math.round(height||r.domElement.height));
  const needsDepth=Boolean(dockSun||silhouette||aperture>0);
  target.resolveDepthBuffer=needsDepth;
  target.setSize(w,h);
  const doBloom=bloom>.001;
  if(doBloom){
    const sw=Math.max(2,Math.ceil(w/4)),sh=Math.max(2,Math.ceil(h/4));smear.setSize(sw,sh);soft.setSize(sw,sh);
  }
  const auto=r.info.autoReset;
  if(auto){r.info.reset();r.info.autoReset=false;}
  try{
    r.setRenderTarget(target);r.render(scene,camera);
    if(dockSun){
      const s=under.uniforms;
      const mat=camera.projectionMatrix.elements;
      s.frustum.value.set(camera.near,camera.far,1/mat[0],1/mat[5]);
      s.pixel.value.set(1/w,1/h);
      const light=s.source.value;
      light.copy(dockSun.sunDir.value).transformDirection(camera.matrixWorldInverse);
      const intensity=-light.z;
      if(intensity>.32){
        light.set(.5+.5*mat[0]*light.x/intensity,.5+.5*mat[5]*light.y/intensity,
          T.MathUtils.smoothstep(intensity,.32,.74));
      }else light.set(0,0,0);
      mesh.material=under;
      trough.setSize(Math.max(2,Math.ceil(w/2)),Math.max(2,Math.ceil(h/2)));
      r.setRenderTarget(trough);r.render(mesh,eye);
      resolve.uniforms.hazeTint.value.copy(dockSun.waterLight.value);
    }
    resolve.uniforms.obscurance.value=dockSun?1:0;
    if(doBloom){
      mesh.material=filter;
      const f=filter.uniforms;
      f.pass.value=0;f.pixel.value.set((1.97+streak*1.3)/w,0);f.image.value=target.texture;
      r.setRenderTarget(smear);r.render(mesh,eye);
      f.pass.value=1;f.pixel.value.set(0,1.52/h);f.image.value=smear.texture;
      r.setRenderTarget(soft);r.render(mesh,eye);
    }
    mesh.material=resolve;
    const u=resolve.uniforms;
    u.impulse.value.set(kickX,kickY,hit);
    u.silhouette.value.set(silhouette?.amount??0,silhouette?.range??0);
    u.shutter.value=shutter;u.pixel.value.set(1/w,1/h);u.grade.value.set(doBloom?bloom:0,rush,streak,vignette);
    u.toneMappingExposure.value=exposure;
    u.lens.value.set(camera.near,camera.far,focus,aperture*h/900);
    r.setRenderTarget(null);r.render(mesh,eye);
    return true;
  }finally{r.setRenderTarget(null);r.info.autoReset=auto;}
}
