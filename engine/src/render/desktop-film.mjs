// The world is scene linear until the last full-screen pass. Reticles, type, and
// XR layers bypass this path. The pool belongs to a context, never to a map.
import * as T from 'three';
const pools=new WeakMap();
const vertexShader=/*glsl*/`varying vec2 pt;void main(){pt=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}`;
// Glare is a pyramid: six halvings, then back up through a small tent at each
// size. Bright points keep a tight core and a wide, faint skirt, as in a lens.
const LEVELS=6;
const gather=/*glsl*/`
varying vec2 pt;
uniform sampler2D image;
uniform vec2 pixel;
uniform float first;
// max before min: a broken texel then counts as black, not as the brightest light in the picture.
vec3 at(float x,float y){return min(max(texture2D(image,pt+vec2(x,y)*pixel).rgb,vec3(0.)),vec3(24.));}
float tame(vec3 c){return 1./(1.+max(c.r,max(c.g,c.b)));}
void main(){
  vec3 e=at(0.,0.),j=at(-1.,1.),k=at(1.,1.),l=at(-1.,-1.),m=at(1.,-1.);
  vec3 a=at(-2.,2.),b=at(0.,2.),c=at(2.,2.),d=at(-2.,0.),f=at(2.,0.),g=at(-2.,-2.),h=at(0.,-2.),i=at(2.,-2.);
  vec3 q0=(j+k+l+m)*.25,q1=(a+b+d+e)*.25,q2=(b+c+e+f)*.25,q3=(d+e+g+h)*.25,q4=(e+f+h+i)*.25;
  vec3 v;
  if(first>.5){
    // Average by brightness first. One hot texel in rain must not flash the whole screen.
    float w0=.5*tame(q0),w1=.125*tame(q1),w2=.125*tame(q2),w3=.125*tame(q3),w4=.125*tame(q4);
    v=(q0*w0+q1*w1+q2*w2+q3*w3+q4*w4)/(w0+w1+w2+w3+w4);
    float peak=max(v.r,max(v.g,v.b));
    v*=smoothstep(.42,1.55,peak);
  }else v=q0*.5+(q1+q2+q3+q4)*.125;
  gl_FragColor=vec4(max(v,vec3(0.)),1.);
}`;
const spread=/*glsl*/`
varying vec2 pt;
uniform sampler2D image,under;
uniform vec2 pixel;
uniform vec2 share;
vec3 at(float x,float y){return texture2D(image,pt+vec2(x,y)*pixel).rgb;}
void main(){
  vec3 v=at(0.,0.)*4.+2.*(at(1.,0.)+at(-1.,0.)+at(0.,1.)+at(0.,-1.))+at(1.,1.)+at(-1.,1.)+at(1.,-1.)+at(-1.,-1.);
  gl_FragColor=vec4(texture2D(under,pt).rgb*share.x+v*.0625*share.y,1.);
}`;
// Half-resolution horizon obscurance, projected back by eye-space depth.
// A second channel is a short shadow ray towards the sun: it seats boots,
// bolts and railings that the baked sun map is too coarse to see.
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
  float shadow=.0,contact=0.;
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
    float facing=dot(n,source);
    if(facing>.02&&eye<70.){
      // A floor seen at a low angle steps in depth from texel to texel. That step is not an occluder.
      float reach=.34+.012*eye,seen=1.,stair=.004+.0009*eye+1.6*(abs(x.z)+abs(y.z));
      vec3 from=at+n*(.006+.0011*eye);
      for(int j=0;j<9;j++){
        float f=(float(j)+random)/9.;
        vec3 q=from+source*reach*f*f;
        vec2 uv=q.xy/(-q.z*frustum.zw)*.5+.5;
        if(q.z>-.02||min(uv.x,uv.y)<0.||max(uv.x,uv.y)>1.)break;
        float gap=positionAt(uv).z-q.z;
        if(gap>stair&&gap<stair+.24+.01*eye)seen=min(seen,.12+.88*f*f);
      }
      contact=(1.-seen)*smoothstep(.02,.22,facing)*(1.-smoothstep(36.,70.,eye));
    }
  }
  gl_FragColor=vec4(shadow,contact,eye,1.);
}`;
// Three by three on one surface. The dither above repeats at that size, so this
// takes the grain out without softening an edge.
const settle=/*glsl*/`
varying vec2 pt;
uniform sampler2D image,ranges;
uniform vec2 pixel;
uniform float keep;
void main(){
  vec4 mid=texture2D(image,pt);
  float eye=texture2D(ranges,pt).z,total=1.;
  vec4 sum=mid;
  for(int i=0;i<9;i++){
    if(i==4)continue;
    vec2 uv=pt+vec2(float(i%3-1),float(i/3-1))*pixel;
    float w=1./(1.+abs(texture2D(ranges,uv).z-eye)*70./max(.8,eye));
    sum+=texture2D(image,uv)*w;total+=w;
  }
  sum/=total;
  gl_FragColor=keep>.5?vec4(sum.xy,eye,1.):sum;
}`;
// The air itself. Sea mist lies low and drifts; the baked sun map says which part
// of it is lit, so gaps between buildings throw real shafts. Lamps light the air
// round them by the closed form for a point source in even fog.
const LAMPS=14;
const vapour=/*glsl*/`
varying vec2 pt;
uniform sampler2D zMap,field,berthLight;
uniform vec4 frustum;
uniform mat4 eyeWorld;
uniform vec3 sunDir,waterLight,skyLight,air;
uniform vec2 berthSpan;
uniform float berthBlend,fog,time,strength,broken;
uniform vec4 lampAt[${LAMPS}];
uniform vec3 lampPower[${LAMPS}];
float litAt(vec3 p){
  vec2 span=vec2(320.,berthSpan.y);
  vec2 q=(p.xz+vec2(0.,berthSpan.x)-p.y*sunDir.xz/max(.06,sunDir.y))/span+.5;
  float height=dot(texture2D(berthLight,q).rg,vec2(127.5,.498046875));
  vec2 rim=smoothstep(vec2(.46),vec2(.5),abs(q-.5));
  return mix(1.,mix(1.-smoothstep(p.y,p.y+.9,height),1.,max(rim.x,rim.y)),berthBlend);
}
// Where the cloud deck is torn, the sun comes down in slanted beams. They are followed up to the deck along the sun.
float torn(vec3 p){
  vec2 q=p.xz+sunDir.xz/max(.16,sunDir.y)*(96.-p.y);
  float g=texture2D(field,q*.0047+time*.0006).r*.62+texture2D(field,q*.0143-time*.0009).r*.38;
  return mix(1.,.22+1.75*smoothstep(.44,.66,g),broken);
}
void main(){
  float s=texture2D(zMap,pt).r;
  float eye=frustum.x*frustum.y/max(.000001,frustum.y-s*(frustum.y-frustum.x));
  vec3 ray=vec3((pt*2.-1.)*frustum.zw,-1.);
  float len=length(ray),reach=min(eye*len,168.);
  vec3 lens=ray/len,dir=mat3(eyeWorld)*lens,from=eyeWorld[3].xyz;
  float random=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  float toward=max(0.,dot(dir,sunDir));
  float phase=.10+.34*pow(toward,5.)+.95*pow(toward,34.);
  float thick=fog*strength;
  vec3 glow=vec3(0.);
  float through=1.,last=0.;
  for(int i=0;i<STEPS;i++){
    float f=(float(i)+1.)/float(STEPS);
    float end=reach*f*f,span=end-last;
    vec3 p=from+dir*(last+span*random);
    last=end;
    float low=exp(-max(0.,p.y+.6)*.115);
    vec4 roll=texture2D(field,p.xz*.0061+vec2(time*.0009,-time*.0013)+p.y*.004);
    vec4 wisp=texture2D(field,p.xz*.021+vec2(-time*.0024,time*.0011)-p.y*.013);
    float bank=smoothstep(.36,.86,roll.r*.62+wisp.g*.46);
    float rho=thick*(.11+low*(.26+2.0*bank));
    float k=exp(-rho*span);
    vec3 light=air*(.62+.30*low)+skyLight*.035+waterLight*phase*litAt(p)*torn(p);
    glow+=through*(1.-k)*light;through*=k;
  }
  for(int i=0;i<${LAMPS};i++){
    vec3 power=lampPower[i];
    if(power.r+power.g+power.b<=0.)break;
    vec3 p=lampAt[i].xyz;
    float b=dot(p,lens),h=sqrt(max(0.,dot(p,p)-b*b)+lampAt[i].w);
    float sweep=atan((reach-b)/h)+atan(b/h);
    glow+=power*max(0.,sweep)/h;
  }
  gl_FragColor=vec4(glow,through);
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
uniform sampler2D corners,airborne;
uniform float mist;
uniform vec3 toe,shoulder;
uniform float pivot;
uniform float depthOfTone;
uniform float obscurance;
uniform vec2 silhouette;
uniform vec4 wave[3];
uniform vec3 waveFar;
uniform float aspect,opened;
// A wall the camera has opened is a screen of points, some there and some not. Taken over three by three of them it is
// simply half there. The points give themselves away by how the picture's alpha goes up and down from one to the next;
// smoke changes it steadily.
float screened=0.;
vec4 pictureAt(vec2 uv){
  vec4 mid=texture2D(image,uv);
  if(opened<.5)return mid;
  // Evenly weighted: the noise of the openings (cutaway.mjs) holds all its levels in any three by three.
  vec4 sum=mid;float lo=mid.a,rough=0.;
  for(int i=0;i<4;i++){
    vec2 step1=(i==0?vec2(1.,0.):i==1?vec2(0.,1.):i==2?vec2(1.,1.):vec2(1.,-1.))*pixel;
    vec4 p=texture2D(image,uv+step1),q=texture2D(image,uv-step1);
    sum+=p+q;lo=min(lo,min(p.a,q.a));rough=max(rough,abs(p.a+q.a-2.*mid.a));
  }
  screened=smoothstep(.003,.014,rough)*step(.42,lo);
  return mix(mid,sum/9.,screened);
}
void near(vec2 uv,float z,float share,inout vec3 layers,inout vec4 veil){
  vec3 p=texture2D(corners,uv).xyz;
  // Only use neighbours on this surface. This keeps antenna edges
  // and the negative space between frame parts clear.
  float w=share*(.0004+1./(1.+abs(z-p.z)*122./max(.8,z)));
  layers+=vec3(p.xy,1.)*w;
  if(mist>.5)veil+=texture2D(airborne,uv)*w;
}
// solid: how much of the solid world shows here. Smoke in front has no creases, and stands in less mist than what it hides.
vec3 recesses(vec3 rgb,float solid,float z){
  vec2 grid=vec2(textureSize(corners,0));
  vec2 p=pt*grid-.5,lo=(floor(p)+.5)/grid,stepUV=1./grid;
  vec2 r=fract(p);
  vec3 layers=vec3(0.);vec4 veil=vec4(0.);
  near(lo,z,(1.-r.x)*(1.-r.y),layers,veil);
  near(lo+vec2(stepUV.x,0.),z,r.x*(1.-r.y),layers,veil);
  near(lo+vec2(0.,stepUV.y),z,(1.-r.x)*r.y,layers,veil);
  near(lo+stepUV,z,r.x*r.y,layers,veil);
  vec2 exposure=layers.xy/layers.z;
  float peak=max(rgb.r,max(rgb.g,rgb.b));
  float dim=1.-smoothstep(.26,.95,peak);
  float occlusion=min(.74,exposure.x*1.24)*dim*solid;
  // Creases keep a little of their own colour; plain black reads as dirt.
  vec3 tone=rgb/max(.02,peak);
  vec3 shade=mix(vec3(1.),mix(vec3(0.),tone*.34,.55),occlusion);
  rgb*=mix(vec3(1.),shade,obscurance);
  rgb*=1.-obscurance*.46*min(1.,exposure.y)*(1.-smoothstep(.5,1.3,peak))*solid;
  if(mist>.5){veil/=layers.z;rgb=rgb*mix(1.,veil.a,solid)+veil.rgb*mix(.22,1.,solid);}
  return rgb;
}
float rangeAt(vec2 uv){
  float z=texture2D(rangeMap,uv).x;
  return lens.x*lens.y/max(.0001,lens.y-z*(lens.y-lens.x));
}
// The front of a big blast is a skin of dense air. What lies behind it slides outward, then back.
vec2 bent(vec2 p,out float rim){
  vec2 slide=vec2(0.);rim=0.;
  float z=rangeAt(p);
  for(int i=0;i<3;i++){
    vec4 w=wave[i];if(w.w<=0.)continue;
    vec2 v=(p-w.xy)*vec2(aspect,1.);
    float q=length(v),x=(q-w.z)/(.12*w.z+.005);if(abs(x)>2.6)continue;
    float behind=smoothstep(waveFar[i]*.70,waveFar[i]*.92,z);
    slide+=v/max(q,1e-4)*x*exp(-x*x)*w.w*2.3*behind;rim+=exp(-x*x*2.2)*w.w*behind;
  }
  return p+slide/vec2(aspect,1.);
}
// A negative opening softens only what lies behind the subject: a page held in front of it stays readable.
float blurAt(float dist){float k=1.-lens.z/max(dist,.0001);return abs(lens.w)*smoothstep(.15,.72,lens.w<0.?k:abs(k));}
void main(){
  vec2 d=pt-.5;
  float edge=dot(d,d);
  float rim=0.;
  vec4 raw=pictureAt(aspect>0.?bent(pt,rim):pt);
  vec3 col=max(raw.rgb,vec3(0.))*(1.+rim*9.);
  // The lens first, then the air in front of it: blurred things keep their haze.
  if(abs(lens.w)>.0){
    float dist=rangeAt(pt),bokeh=blurAt(dist);
    if(bokeh>.32){
      vec3 acc=col;
      float total=1.;
      vec2 dir=vec2(1.,.0);
      for(int i=0;i<30;i++){
        dir=mat2(-.7373689,.67549,-.67549,-.7373689)*dir;
        float reach=sqrt((float(i)+.5)/30.)*bokeh;
        vec2 coord=pt+dir*reach*pixel;
        vec3 sampleColor=texture2D(image,coord).rgb;
        float k=1.+min(.7,max(sampleColor.r,max(sampleColor.g,sampleColor.b)));
        // Something sharp in front does not bleed into the blur behind it.
        float front=rangeAt(coord);
        if(front<dist*.97)k*=clamp(blurAt(front)-reach+1.,0.,1.);
        acc+=sampleColor*k;total+=k;
      }
      col=acc/total;
    }
  }
  if(obscurance>.0){
    float z=rangeAt(pt),solid=clamp(raw.a,0.,1.);
    if(screened>.01){
      // The depth of an opened wall is a screen of points too: the air of the wall and the air of what lies behind it,
      // each by its share of the same three by three.
      float a=z,b=z,far=0.,q[9];
      for(int i=0;i<9;i++){q[i]=rangeAt(pt+vec2(float(i%3)-1.,float(i/3)-1.)*pixel);a=min(a,q[i]);b=max(b,q[i]);}
      for(int i=0;i<9;i++)far+=step(sqrt(a*b),q[i])/9.;
      col=b<a*1.02?recesses(col,solid,z):mix(recesses(col,solid,a),recesses(col,solid,b),far);
    }else col=recesses(col,solid,z);
  }
  if(silhouette.x>.0){
    // Lamps, eyes and drive flames keep their level.
    float dist=rangeAt(pt);
    float lit=smoothstep(1.05,1.9,max(col.r,max(col.g,col.b)));
    col*=1.-silhouette.x*.93*(1.-lit)*(1.-smoothstep(silhouette.y,silhouette.y*1.3,dist));
  }
  if(grade.y>.001){
    vec2 axis=grade.y*edge*(.061*d+impulse.xy*.024);
    vec3 streak=vec3(.0);
    // Between four points rather than on one, where a wall stands open.
    for(int i=1;i<=6;++i)streak+=texture2D(image,pt-float(i)*axis+opened*.5*pixel).rgb;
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
  if(depthOfTone>.0){
    // The chapter's own two lights, faintly, in the shadows and in the highlights.
    float y=dot(col,vec3(.2126,.7152,.0722));
    vec3 g=col*mix(toe,shoulder,smoothstep(.015,.55,y));
    float deep=clamp(pow(max(y,.00001)*pivot,.165),.60,1.42);
    col=mix(col,g*deep,depthOfTone);
  }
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
  const down=Array.from({length:LEVELS},()=>layer()),up=Array.from({length:LEVELS-1},()=>layer());
  const trough=layer(),hollow=layer(),steam=layer(),cloud=layer();
  const under=pass(canopy,{zMap:target.depthTexture,frustum:new T.Vector4(),pixel:new T.Vector2(),source:new T.Vector3()});
  const calm=pass(settle,{image:null,ranges:trough.texture,pixel:new T.Vector2(),keep:1});
  const air=pass(vapour,{zMap:target.depthTexture,field:null,berthLight:null,frustum:under.uniforms.frustum.value,eyeWorld:new T.Matrix4(),
    sunDir:null,waterLight:null,skyLight:null,air:null,berthSpan:null,berthBlend:0,fog:0,time:0,strength:1,broken:0,
    lampAt:Array.from({length:LAMPS},()=>new T.Vector4()),lampPower:Array.from({length:LAMPS},()=>new T.Vector3())});
  air.defines.STEPS=14;
  const screen=new T.BufferGeometry();
  screen.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3));
  const filter=pass(gather,{image:null,pixel:new T.Vector2(),first:0});
  const lift=pass(spread,{image:null,under:null,pixel:new T.Vector2(),share:new T.Vector2()});
  const resolve=pass(finish,{corners:hollow.texture,airborne:cloud.texture,mist:0,toe:new T.Vector3(1,1,1),shoulder:new T.Vector3(1,1,1),pivot:5.2,depthOfTone:0,obscurance:0,silhouette:new T.Vector2(),wave:[0,1,2].map(()=>new T.Vector4()),waveFar:new T.Vector3(),aspect:0,opened:0,rangeMap:target.depthTexture,lens:new T.Vector4(),image:target.texture,halo:up[0].texture,impulse:new T.Vector3(),pixel:new T.Vector2(),grade:new T.Vector4(),toneMappingExposure:1,shutter:1});
  const mesh=new T.Mesh(screen,resolve);mesh.frustumCulled=false;
  const value={supported,samples,target,down,up,under,calm,air,trough,hollow,steam,cloud,mesh,filter,lift,resolve,eye:new T.Camera(),picks:[],spot:new T.Vector3()};
  const dispose=()=>{
    for(const item of [value.target,...down,...up,under,calm,air,trough,hollow,steam,cloud,screen,filter,lift,resolve])item.dispose();
    r.xr.removeEventListener('sessionstart',dispose);
    r.domElement.removeEventListener('webglcontextlost',dispose);pools.delete(r);
  };
  r.xr.addEventListener('sessionstart',dispose);r.domElement.addEventListener('webglcontextlost',dispose);
  pools.set(r,value);return value;
}
// The brightest lamps for this eye. Their weight fades to nothing before they
// drop off the list, so no glow ever switches on or off.
function chooseLamps(p,camera,lamps,strength,signal){
  const at=p.air.uniforms.lampAt.value,power=p.air.uniforms.lampPower.value,picks=p.picks,v=p.spot;
  picks.length=0;
  const m=camera.matrixWorldInverse.elements,data=lamps?.data,n=lamps?.count??0;
  for(let i=0;i<n;i++){
    const o=i*8,x=data[o],y=data[o+1],z=data[o+2];
    const ez=-(m[2]*x+m[6]*y+m[10]*z+m[14]);
    if(ez<-6)continue;
    const ex=m[0]*x+m[4]*y+m[8]*z+m[12],ey=m[1]*x+m[5]*y+m[9]*z+m[13];
    const dd=ex*ex+ey*ey+ez*ez;
    if(dd>30000)continue;
    const off=Math.max(0,Math.hypot(ex,ey)-Math.max(0,ez)*1.5);
    picks.push({score:data[o+6]*(data[o+3]+data[o+4]+data[o+5])/((9+dd**.5)*(1+off*.3)),ex,ey,ez,o});
  }
  picks.sort((a,b)=>b.score-a.score);
  const floor=picks[LAMPS]?.score??0;
  for(let i=0;i<LAMPS;i++){
    const q=picks[i];
    if(!q){power[i].set(0,0,0);continue;}
    const fade=floor>0?Math.min(1,(q.score-floor)/(floor*.6)):1,{o}=q;
    at[i].set(q.ex,q.ey,-q.ez,.10+.02*data[o+6]);
    power[i].set(data[o+3],data[o+4],data[o+5]).multiplyScalar(data[o+6]*fade*strength*(data[o+7]?signal:1));
    if(fade<=0)power[i].set(1e-7,1e-7,1e-7);
  }
}
const luma=c=>Math.max(.0001,c.x*.2126+c.y*.7152+c.z*.0722);
export function projectFilm(r,scene,camera,{exposure=.97,bloom=.17,vignette=.32,streak=.2,rush=0,kickX=0,kickY=0,hit=0,shutter=1,width,height,focus=0,aperture=0,dockSun=null,samples=4,silhouette=null,lamps=null,waves=null,rich=true}={}){
  if(r.xr.isPresenting||r.getRenderTarget())return false;
  const p=pool(r);if(!p)return false;
  const wantSamples=pickSamples(p.supported,samples);
  if(wantSamples!==p.samples){
    p.target.dispose();
    p.target=makeTarget(wantSamples);
    p.samples=wantSamples;
    p.under.uniforms.zMap.value=p.target.depthTexture;
    p.air.uniforms.zMap.value=p.target.depthTexture;
    p.resolve.uniforms.rangeMap.value=p.target.depthTexture;
    p.resolve.uniforms.image.value=p.target.texture;
  }
  const {target,down,up,under,calm,air,trough,hollow,steam,cloud,mesh,filter,lift,resolve,eye}=p;
  const w=Math.max(2,Math.round(width||r.domElement.width)),h=Math.max(2,Math.round(height||r.domElement.height));
  const needsDepth=Boolean(dockSun||silhouette||aperture);
  target.resolveDepthBuffer=needsDepth;
  target.setSize(w,h);
  const doBloom=bloom>.001;
  if(doBloom){
    let bw=w,bh=h;
    for(let i=0;i<LEVELS;i++){bw=Math.max(2,Math.ceil(bw/2));bh=Math.max(2,Math.ceil(bh/2));down[i].setSize(bw,bh);up[i]?.setSize(bw,bh);}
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
      // Towards the sun in eye space, for the short shadow ray.
      s.source.value.copy(dockSun.sunDir.value).transformDirection(camera.matrixWorldInverse);
      const hw=Math.max(2,Math.ceil(w/2)),hh=Math.max(2,Math.ceil(h/2));
      for(const t of [trough,hollow,steam,cloud])t.setSize(hw,hh);
      mesh.material=under;r.setRenderTarget(trough);r.render(mesh,eye);
      const c=calm.uniforms;c.pixel.value.set(1/hw,1/hh);
      mesh.material=calm;c.image.value=trough.texture;c.keep.value=1;
      r.setRenderTarget(hollow);r.render(mesh,eye);
      const u=air.uniforms;
      for(const key of ['field','berthLight','sunDir','waterLight','skyLight','air','berthSpan','fog','time'])u[key].value=dockSun[key]?.value??u[key].value;
      u.berthBlend.value=dockSun.berthBlend?.value??0;
      u.eyeWorld.value.copy(camera.matrixWorld);
      u.strength.value=dockSun.mistiness?.value??1;
      // A closed deck lights the haze evenly; the more torn it is, the clearer the beams.
      u.broken.value=dockSun.skyMood?Math.min(1,.28+.9*dockSun.skyMood.value.w):0;
      chooseLamps(p,camera,lamps,dockSun.fog.value*1.7,dockSun.signal?.value??1);
      const steps=rich?14:8;
      if(air.defines.STEPS!==steps){air.defines.STEPS=steps;air.needsUpdate=true;}
      mesh.material=air;r.setRenderTarget(steam);r.render(mesh,eye);
      mesh.material=calm;c.image.value=steam.texture;c.keep.value=0;
      r.setRenderTarget(cloud);r.render(mesh,eye);
      const cool=dockSun.skyLight.value,warm=dockSun.waterLight.value,a=luma(cool),b=luma(warm);
      // Contrast turns about the chapter's own fog, so a night stays readable and a snowfield keeps its white.
      resolve.uniforms.pivot.value=1/Math.min(.30,Math.max(.030,luma(dockSun.air.value)*.62));
      resolve.uniforms.toe.value.set(1+.15*(cool.x/a-1),1+.15*(cool.y/a-1),1+.15*(cool.z/a-1));
      resolve.uniforms.shoulder.value.set(1+.07*(warm.x/b-1),1+.07*(warm.y/b-1),1+.07*(warm.z/b-1));
    }
    resolve.uniforms.mist.value=dockSun?1:0;
    resolve.uniforms.depthOfTone.value=dockSun?1:0;
    resolve.uniforms.obscurance.value=dockSun?1:0;
    if(doBloom){
      mesh.material=filter;
      const f=filter.uniforms;
      for(let i=0;i<LEVELS;i++){
        const from=i?down[i-1]:target;
        f.first.value=i?0:1;f.image.value=from.texture;f.pixel.value.set(1/from.width,1/from.height);
        r.setRenderTarget(down[i]);r.render(mesh,eye);
      }
      mesh.material=lift;
      const g=lift.uniforms;
      for(let i=LEVELS-2;i>=0;i--){
        const from=i===LEVELS-2?down[LEVELS-1]:up[i+1];
        g.image.value=from.texture;g.under.value=down[i].texture;
        g.pixel.value.set(1.15/from.width,1.15/from.height);
        g.share.value.set(i===LEVELS-2?.42:.46,i===LEVELS-2?.58:.60);
        r.setRenderTarget(up[i]);r.render(mesh,eye);
      }
    }
    mesh.material=resolve;
    const u=resolve.uniforms;
    u.impulse.value.set(kickX,kickY,hit);
    u.silhouette.value.set(silhouette?.amount??0,silhouette?.range??0);
    u.aspect.value=waves?.length?w/h:0;u.opened.value=(dockSun?.cutOn?.value??0)>.003?1:0;
    if(waves?.length)for(let i=0;i<3;i++){const q=waves[i];u.wave.value[i].set(q?.x??0,q?.y??0,q?.radius??0,q?.power??0);u.waveFar.value.setComponent(i,q?.far??0);}
    u.shutter.value=shutter;u.pixel.value.set(1/w,1/h);u.grade.value.set(doBloom?bloom:0,rush,streak,vignette);
    u.toneMappingExposure.value=exposure;
    u.lens.value.set(camera.near,camera.far,focus,aperture*h/900);
    r.setRenderTarget(null);r.render(mesh,eye);
    return true;
  }finally{r.setRenderTarget(null);r.info.autoReset=auto;}
}
