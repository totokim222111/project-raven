// The chapter's light for every machine that stands in it. The deck material owns the values (sky, sun, air, rain,
// the baked sun chart and the four baked probes); this file only hands them to the hulls, so a frame, its weapons
// and the floor under its feet are always lit by the same weather.
// Hangars, previews and the title keep their studio rig: the switch is open only while the battle scene is drawn.
import * as T from 'three';
import {lampShader} from './lamp-chart.mjs';
import {fireShaderBy,fireUniforms} from './fire-light.mjs';

const rest={skyLight:new T.Vector3(.432,.536,.667),waterLight:new T.Vector3(.459,.341,.229),air:new T.Vector3(.112,.151,.194),
  sunDir:new T.Vector3(-.412,.214,-1).normalize(),fog:.0043,sunMist:.68,wet:.5,flash:0,time:0,signal:0,
  portLight:new T.Vector3(),lantern:new T.Vector3(0,-999,0),spot:new T.Vector3(0,-999,0),spotGain:1,
  berthLight:null,berthBlend:0,berthSpan:new T.Vector2(0,320),harborView:null,viewReady:0,casterZ:null,casterVP:new T.Matrix4(),casterOn:0,
  lampChart:null,lampGain:0,field:null};
let deck=null;
// The deck's numbers change every frame (lightning, clock). Reading through keeps one owner.
const live=key=>({get value(){return deck?.[key]?.value??rest[key];},set value(v){}});
const bands=new Float32Array(27);
let share=1;
export const placeUniforms={
  placeOn:{value:0},placeSH:{value:bands},placeDusk:{value:0},
  placeSky:live('skyLight'),placeKey:live('waterLight'),placeAir:live('air'),placeSun:live('sunDir'),
  placeFog:live('fog'),placeMist:live('sunMist'),placeWet:live('wet'),placeFlash:live('flash'),placeClock:live('time'),placeSignal:live('signal'),
  placeLamp:live('portLight'),placeLantern:live('lantern'),placeSpot:live('spot'),placeSpotGain:live('spotGain'),
  placeExposure:live('berthLight'),placeBlend:live('berthBlend'),placeSpan:live('berthSpan'),
  placeView:live('harborView'),placeReady:live('viewReady'),
  placePools:live('lampChart'),placePoolGain:{get value(){return (deck?.lampGain?.value??0)*share;},set value(v){}},placeGrain:live('field'),
  fleetZ:live('casterZ'),fleetVP:live('casterVP'),fleetOn:live('casterOn'),
  hullZ:{value:null},hullVP:{value:new T.Matrix4()},hullOn:{value:0},
  ...fireUniforms
};

export function setPlace(field){
  const u=field?.getObjectByName?.('wet docks')?.material?.uniforms;
  deck=u?.skyLight?u:null;
  image=null;probes=null;
}
export const placeReady=()=>!!deck;

// ---- ambient: nine cosine-weighted bands from the baked surroundings ----
let image=null,probes=null;
const wave=(k,x,y,z)=>k===0?1:k===1?y:k===2?z:k===3?x:k===4?x*y:k===5?y*z:k===6?3*z*z-1:k===7?x*z:x*x-y*y;
// Squared norms of the nine basis functions over the sphere, and the cosine lobe of each band.
const norm=[4*Math.PI,4*Math.PI/3,4*Math.PI/3,4*Math.PI/3,4*Math.PI/15,4*Math.PI/15,16*Math.PI/5,4*Math.PI/15,16*Math.PI/15];
const lobe=[1,2/3,2/3,2/3,1/4,1/4,1/4,1/4,1/4];
/** Bands of the four probes in one 2x2 atlas of latitude maps holding sqrt(radiance)/2. */
export function probeBands(pixels,width,height){
  const w=width>>1,h=height>>1,out=Array.from({length:4},()=>new Float64Array(27));
  const basis=new Float64Array(9);
  for(let row=0;row<h;row++){
    const lat=((row+.5)/h-.5)*Math.PI,cl=Math.cos(lat),y=Math.sin(lat),area=cl*(Math.PI/h)*(2*Math.PI/w);
    for(let col=0;col<w;col++){
      const a=((col+.5)/w-.5)*2*Math.PI,x=cl*Math.sin(a),z=-cl*Math.cos(a);
      for(let k=0;k<9;k++)basis[k]=wave(k,x,y,z)*area;
      for(let p=0;p<4;p++){
        const i=4*((row+(p>>1)*h)*width+col+(p&1)*w),band=out[p];
        const r=pixels[i]/255,g=pixels[i+1]/255,b=pixels[i+2]/255,R=4*r*r,G=4*g*g,B=4*b*b;
        for(let k=0;k<9;k++){const s=basis[k];band[3*k]+=R*s;band[3*k+1]+=G*s;band[3*k+2]+=B*s;}
      }
    }
  }
  for(const band of out)for(let k=0;k<9;k++)for(let c=0;c<3;c++)band[3*k+c]*=lobe[k]/norm[k];
  return out;
}
function readProbes(){
  const source=deck.viewReady?.value?deck.harborView?.value?.image:null;
  if(!source||source===image)return;
  image=source;
  try{
    const c=document.createElement('canvas');c.width=source.width;c.height=source.height;
    const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(source,0,0);
    probes=probeBands(g.getImageData(0,0,c.width,c.height).data,c.width,c.height);
  }catch(error){probes=null;console.warn('주변광 읽기 실패, 기본 하늘빛 사용',error);}
}
const step=(a,b,x)=>{x=Math.min(1,Math.max(0,(x-a)/(b-a)));return x*x*(3-2*x);};
function mixBands(at){
  const s=deck.skyLight.value,k=deck.waterLight.value;
  if(!probes){
    bands.fill(0);
    ['x','y','z'].forEach((c,i)=>{
      const up=s[c]*.72+.03,down=([.105,.094,.086][i]*k[c]+s[c]*.055)*1.4;
      bands[i]=(up+down)*.5;bands[3+i]=(up-down)*.5;
    });
    return;
  }
  const bx=step(-48,48,at.x),bz=step(-65,35,at.z),w=[(1-bx)*(1-bz),bx*(1-bz),(1-bx)*bz,bx*bz];
  for(let i=0;i<27;i++)bands[i]=probes[0][i]*w[0]+probes[1][i]*w[1]+probes[2][i]*w[2]+probes[3][i]*w[3];
}
const eye=new T.Vector3();
/** Open the chapter's light for one battle draw. Returns a function that hands the studio rig back. */
export function openPlace(camera){
  if(!deck){placeUniforms.placeOn.value=0;return closePlace;}
  readProbes();mixBands(camera?camera.getWorldPosition(eye):eye.set(0,0,0));
  placeUniforms.placeOn.value=1;
  // How little light the place itself leaves on a hull: 0 by day, 1 in the unlit archive of chapter 22.
  placeUniforms.placeDusk.value=1-step(.06,.25,.30*bands[0]+.55*bands[1]+.15*bands[2]);
  return closePlace;
}
export function closePlace(){placeUniforms.placeOn.value=placeUniforms.placeDusk.value=0;}
// A body too large for one place in the light still stands in the chapter's air. For materials that carry their own
// light and need only the field's haze: `farHaze(rgb,vViewPosition)`.
export function joinHaze(shader){
  const {placeAir,placeKey,placeSun,placeFog,placeMist}=placeUniforms;
  Object.assign(shader.uniforms,{placeAir,placeKey,placeSun,placeFog,placeMist});
  return hazeShader;
}
const hazeShader=/*glsl*/`
#ifndef PLACE_HAZE
#define PLACE_HAZE
uniform vec3 placeAir,placeKey,placeSun;uniform float placeFog,placeMist;
vec3 farHaze(vec3 rgb,vec3 seen,float keep){
  float far=length(seen);vec3 ray=-normalize(seen)*mat3(viewMatrix);
  float low=exp(-.04*max(0.,cameraPosition.y+ray.y*far)),toward=max(0.,dot(ray,placeSun));toward*=toward*toward;toward*=toward*toward;
  float veil=1.-exp(-max(0.,far-7.)*placeFog*(.65+.81*low));
  return mix(rgb,placeAir*(.83+.34*low)+placeKey*toward*placeMist,veil*keep);
}
#endif
`;
// The title's wharf is not a chapter, but its machine should stand in its light the same way. It borrows the light for
// one draw and gives the battle's back. Its surroundings are read once.
const borrowed=new WeakMap();
export function borrowPlace(uniforms,camera,lamps=1){
  const kept=[deck,image,probes];
  deck=uniforms;share=lamps;[image,probes]=borrowed.get(uniforms)??[null,null];
  openPlace(camera);borrowed.set(uniforms,[image,probes]);
  placeUniforms.placeDusk.value=0;
  return ()=>{closePlace();share=1;[deck,image,probes]=kept;};
}

// ---- the frame's own shadow: one tight depth map that follows it. Flat play only. ----
const SIDE=1024,SPAN=5.4,DEEP=44;
export class HullShade{
  constructor(){this.target=null;this.camera=null;this.at=new T.Vector3();this.light=new T.Vector3();this.x=new T.Vector3();this.y=new T.Vector3();}
  frame(actor){
    // reach: the title shows the same machine enlarged.
    const u=placeUniforms,{at,light,x,y}=this,k=actor.reach??1;
    if(!this.target){
      this.camera=new T.OrthographicCamera(-SPAN,SPAN,SPAN,-SPAN,.1,DEEP);
      this.camera.layers.set(29);
      this.target=new T.WebGLRenderTarget(SIDE,SIDE,{generateMipmaps:false});
      const z=this.target.depthTexture=new T.DepthTexture(SIDE,SIDE,T.UnsignedIntType);
      z.compareFunction=T.LessEqualCompare;z.minFilter=z.magFilter=T.LinearFilter;
    }
    if(this.k!==k){
      const c=this.camera;this.k=k;
      c.left=c.bottom=-SPAN*k;c.right=c.top=SPAN*k;c.far=DEEP*k;c.updateProjectionMatrix();
    }
    at.set(actor.x,actor.y+(actor.center??2),actor.z);
    light.copy(u.placeSun.value).normalize();
    x.set(0,1,0).cross(light).normalize();y.crossVectors(light,x);
    const unit=2*SPAN*k/SIDE;
    for(const axis of [x,y]){const v=at.dot(axis);at.addScaledVector(axis,Math.round(v/unit)*unit-v);}
    this.camera.position.copy(at).addScaledVector(light,DEEP*.5*k);this.camera.lookAt(at);this.camera.updateMatrixWorld();
    u.hullVP.value.multiplyMatrices(this.camera.projectionMatrix,this.camera.matrixWorldInverse);
    return this.target;
  }
  show(on){placeUniforms.hullOn.value=on?1:0;placeUniforms.hullZ.value=on?this.target.depthTexture:null;}
  clear(){this.show(false);this.target?.depthTexture?.dispose();this.target?.dispose();this.target=null;this.k=0;}
}

export const placeShader=/*glsl*/`
uniform float placeOn,placeFog,placeWet,placeFlash,placeSignal,placeClock,placeSpotGain,placeDusk;
uniform vec3 placeSky,placeKey,placeSun,placeAir,placeLamp,placeLantern,placeSpot,placeSH[9];
float pSat(float x){return clamp(x,0.,1.);}
uniform vec2 placeSpan;
uniform sampler2D placePools;
uniform float placePoolGain;
`+fireShaderBy('PLACE_LITE')+lampShader+/*glsl*/`
// Light of the fixed harbour lamps on a machine that walks through it. A pool brightens towards its lamp, so the chart
// itself tells where the light hangs: plates turned to it catch it, the others keep their dark side.
vec3 placeLampLight(vec3 p,vec3 n,vec3 v,vec3 paint,vec3 F0,vec3 sheen,float rough){
  #ifdef PLACE_LITE
    return placeOn*placePoolGain*lampPool(placePools,placeSpan,p,n,2.4)*(paint*1.05+sheen*(.18+.5*(1.-rough)));
  #else
    vec2 q=(p.xz+vec2(0.,placeSpan.x))/vec2(320.,placeSpan.y)+.5,s=1.6/vec2(320.,placeSpan.y);
    vec4 c=texture2D(placePools,q);
    vec3 a=texture2D(placePools,q+vec2(s.x,0.)).rgb,b=texture2D(placePools,q-vec2(s.x,0.)).rgb,
      d=texture2D(placePools,q+vec2(0.,s.y)).rgb,e=texture2D(placePools,q-vec2(0.,s.y)).rgb,here=(c.rgb*c.rgb*2.+a*a+b*b+d*d+e*e)/6.;
    const vec3 weigh=vec3(.4,.5,.1);
    vec2 turn=vec2(dot(a*a-b*b,weigh),dot(d*d-e*e,weigh))/(3.2*max(dot(here,weigh),.0004));
    // Falloff under one shaded lamp: slope = 4d/(d2+h2). Solved for d, how far aside it hangs.
    float high=c.a*56.-8.,h=max(1.4,high-p.y),slope=length(turn),k=clamp(slope*h,.001,1.96);
    vec3 L=normalize(vec3(turn/max(slope,1e-4)*h*(2.-sqrt(4.-k*k))/k,h)).xzy;
    vec2 rim=smoothstep(vec2(.5),vec2(.47),abs(q-.5));
    float climb=1.+.9*smoothstep(0.,1.,p.y/max(1.,high)),above=smoothstep(-3.2,.5,high-p.y);
    float a2=rough*rough*rough*rough,nl=dot(n,L),nh=pSat(dot(n,normalize(L+v))),den=nh*nh*(a2-1.)+1.;
    float lit=pSat(nl*.86+.14)+.09*pSat(.3-n.y);
    return placeOn*placePoolGain*4.*here*climb*above*rim.x*rim.y*
      (paint*1.22*lit+pSat(nl*4.)*min(vec3(3.),F0*a2/max(.00001,3.14159*den*den)*.25)+sheen*.10*(1.-rough)*lit);
  #endif
}
vec3 placeAmbient(vec3 n){
  return max(vec3(.004),placeSH[0]+placeSH[1]*n.y+placeSH[2]*n.z+placeSH[3]*n.x+placeSH[4]*(n.x*n.y)+placeSH[5]*(n.y*n.z)
    +placeSH[6]*(3.*n.z*n.z-1.)+placeSH[7]*(n.x*n.z)+placeSH[8]*(n.x*n.x-n.y*n.y));
}
vec3 placeHaze(vec3 rgb,vec3 P,float depth,float up,float clear){
  float fog=1.-exp(-max(0.,depth-11.)*placeFog*(.58+.62*exp(-.04*max(P.y,0.))));
  return mix(rgb,placeAir*(.93+.28*up),min(.93,fog)*clear);
}
uniform float placeBlend;
uniform sampler2D placeExposure;
#ifdef PLACE_LITE
// The full question below, asked with two reads. Without it a light hull in a covered hall stands in open sky.
vec2 placeShelter(vec3 p,vec3 n){
  vec2 span=vec2(320.,placeSpan.y),xz=p.xz+vec2(0.,placeSpan.x),w=(xz+.31*n.xz)/span+.5,q=(xz-p.y*placeSun.xz/placeSun.y)/span+.5;
  float ao=mix(texture2D(placeExposure,w).b,1.,smoothstep(0.,4.9,p.y));
  float light=1.-smoothstep(p.y+.05,p.y+.95,dot(texture2D(placeExposure,q).rg,vec2(127.5,.498046875)));
  vec2 fade=smoothstep(vec2(.477),vec2(.5),abs(q-.5)),margin=smoothstep(vec2(.4),vec2(.48),abs(w-.5));
  light=mix(light,1.,max(fade.x,fade.y));
  return mix(vec2(1.),vec2(.34+.66*ao,light),placeBlend*(1.-max(margin.x,margin.y))*smoothstep(-.23,.02,p.y));
}
#else
uniform float placeReady,hullOn;
uniform sampler2D placeView;
uniform highp sampler2DShadow hullZ;
uniform mat4 hullVP;
vec3 placePanel(vec2 uv,float lod,vec2 blend){
  vec3 a=mix(mix(textureLod(placeView,uv,lod).rgb,textureLod(placeView,uv+vec2(.5,0.),lod).rgb,blend.x),
             mix(textureLod(placeView,uv+vec2(0.,.5),lod).rgb,textureLod(placeView,uv+vec2(.5),lod).rgb,blend.x),blend.y);
  return 4.*a*a;
}
// Baked surroundings toward r. The two ends of a latitude map meet behind the pilot, so they are crossfaded.
vec3 placeLook(vec3 r,float lod,vec3 at){
  vec2 panel=vec2(.5+atan(r.x,-r.z)*.159154943,.5+asin(clamp(r.y,-1.,1.))*.318309886);
  vec2 pad=min(vec2(.24),exp2(ceil(lod))*.55/vec2(256.,128.));
  vec2 blend=smoothstep(vec2(-48.,-65.),vec2(48.,35.),at.xz);
  vec3 a=placePanel(.5*clamp(panel,pad,1.-pad),lod,blend);
  float seam=.5*smoothstep(.5-3.2*pad.x,.5,abs(panel.x-.5));
  if(seam>.001){
    vec2 other=vec2(panel.x<.5?1.-pad.x:pad.x,clamp(panel.y,pad.y,1.-pad.y));
    a=mix(a,placePanel(.5*other,lod,blend),seam);
  }
  return a;
}
float placeGate(vec2 c,float y){return 1.-smoothstep(y,y+.34,dot(texture2D(placeExposure,c).rg,vec2(127.5,.498046875)));}
// x: sky left open by the buildings. y: whether the sun reaches this point over their roofs.
vec2 placeShelter(vec3 p,vec3 n){
  vec2 span=vec2(320.,placeSpan.y),xz=p.xz+vec2(0.,placeSpan.x);
  vec2 w=(xz+.31*n.xz)/span+.5;
  float ao=mix(texture2D(placeExposure,w).b,1.,smoothstep(0.,4.9,p.y));
  vec2 q=(xz-p.y*placeSun.xz/placeSun.y)/span+.5,d=vec2(1.9,.6)/2048.;
  float y=p.y+.24,light=placeGate(q,y)*.28;
  light+=.18*(placeGate(q+d,y)+placeGate(q-d,y)+placeGate(q+vec2(d.y,-d.x),y)+placeGate(q+vec2(-d.y,d.x),y));
  vec2 fade=smoothstep(vec2(.477),vec2(.5),abs(q-.5)),margin=smoothstep(vec2(.4),vec2(.48),abs(w-.5));
  light=mix(light,1.,max(fade.x,fade.y));
  return mix(vec2(1.),vec2(.34+.66*ao,light),placeBlend*(1.-max(margin.x,margin.y))*smoothstep(-.23,.02,p.y));
}
// Everything that is not the pilot's own frame reads the wide silhouette map the ground already uses.
uniform sampler2D fleetZ;
uniform mat4 fleetVP;
uniform float fleetOn;
float fleetShade(vec3 at,vec3 n){
  if(fleetOn<.5)return 1.;
  vec3 q=(fleetVP*vec4(at+n*(.13+.16*(1.-pSat(dot(n,placeSun))))+placeSun*.10,1.)).xyz*.5+.5;
  float edge=max(abs(q.x-.5),abs(q.y-.5));
  if(edge>.5||q.z<0.||q.z>1.)return 1.;
  vec2 px=1.15/vec2(textureSize(fleetZ,0)),a=vec2(.9,.4)*px,b=vec2(-.4,.9)*px;
  float z=q.z-.0002,s=step(z,texture2D(fleetZ,q.xy).r)*.2;
  s+=.12*(step(z,texture2D(fleetZ,q.xy+a).r)+step(z,texture2D(fleetZ,q.xy-a).r)+step(z,texture2D(fleetZ,q.xy+b).r)+step(z,texture2D(fleetZ,q.xy-b).r));
  s+=.08*(step(z,texture2D(fleetZ,q.xy+(a+b)*1.4).r)+step(z,texture2D(fleetZ,q.xy+(a-b)*1.4).r)+step(z,texture2D(fleetZ,q.xy-(a+b)*1.4).r)+step(z,texture2D(fleetZ,q.xy-(a-b)*1.4).r));
  return mix(s,1.,smoothstep(.43,.5,edge));
}
float hullShade(vec3 at,vec3 n){
  if(hullOn<.5)return 1.;
  float slope=1.-pSat(dot(n,placeSun));
  vec3 q=(hullVP*vec4(at+n*(.016+.040*slope),1.)).xyz*.5+.5;
  float edge=max(abs(q.x-.5),abs(q.y-.5));
  if(edge>.5||q.z>1.)return 1.;
  vec2 px=1.7/vec2(textureSize(hullZ,0)),a=vec2(.94,.34)*px,b=vec2(-.34,.94)*px;
  float z=q.z-.0007,s=texture(hullZ,vec3(q.xy,z))*.16;
  s+=.12*(texture(hullZ,vec3(q.xy+a,z))+texture(hullZ,vec3(q.xy-a,z))+texture(hullZ,vec3(q.xy+b,z))+texture(hullZ,vec3(q.xy-b,z)));
  s+=.09*(texture(hullZ,vec3(q.xy+a+b,z))+texture(hullZ,vec3(q.xy+a-b,z))+texture(hullZ,vec3(q.xy-a+b,z))+texture(hullZ,vec3(q.xy-a-b,z)));
  return mix(s,1.,smoothstep(.44,.5,edge));
}
#endif
#ifndef PLACE_LITE
uniform sampler2D placeGrain;
// How much of the rain's runs a hull shows. On plates the size of a wall they read as planks.
#ifndef PLACE_RUNS
#define PLACE_RUNS 1.
#endif
// How sharply a surface turns, from its interpolated normal: bevels and corners, whatever the mesh.
float placeEdge(vec3 g,vec3 p){return smoothstep(2.2,7.,length(fwidth(g))/max(1e-4,length(fwidth(p))));}
// Years outdoors: runs below the joints, rust where paint broke, bare steel on corners, dust where rain cannot reach.
// p and n are in the machine's own space, in metres of its hull.
void placeWeather(vec3 p,vec3 n,float open,float edge,float amount,inout vec3 base,inout float metal,inout float rough){
  if(placeOn<.5)return;
  vec3 a=abs(n);
  vec2 uv=a.y>.72?p.xz:(a.x>a.z?p.zy:p.xy);
  float wall=1.-smoothstep(.55,.85,a.y);
  vec4 big=texture2D(placeGrain,uv*.093),mid=texture2D(placeGrain,uv*.41+.31),run=texture2D(placeGrain,uv*vec2(.57,.037)+.13);
  base*=mix(1.,.66+.68*big.r,.85*amount);
  float streak=smoothstep(.55,.84,run.g*.70+mid.b*.30)*smoothstep(.34,.62,big.b)*wall*amount*PLACE_RUNS;
  base=mix(base,base*vec3(.42,.36,.31)+vec3(.010,.007,.004),streak*.66);rough=mix(rough,.78,streak*.4);
  float bite=smoothstep(.60,.80,mid.r*.52+big.g*.34+edge*.20+(1.-open)*.18)*amount;
  base=mix(base,vec3(.120,.053,.024)*(.55+.95*mid.a),bite*.78);metal*=1.-bite*.7;rough=mix(rough,.86,bite);
  float chip=edge*smoothstep(.44,.58,mid.g)*(1.-bite*.6)*amount;
  base=mix(base,vec3(.30,.31,.32),chip*.8);metal=mix(metal,.85,chip*.8);rough=mix(rough,.34,chip*.8);
  float lie=smoothstep(.35,.9,n.y)*smoothstep(.38,.70,big.b)*amount*.30;
  base=mix(base,vec3(.165,.155,.140),lie);rough=mix(rough,.9,lie);
}
#endif
// One physically scaled answer for painted steel in the open. g is the plate's own normal, n carries the detail.
// ao is the plate's baked opening, 0 inside a joint and 1 on an open panel.
vec3 placeRadiance(vec3 P,vec3 g,vec3 n,vec3 v,vec3 base,float metal,float rough,float ao){
  float film=placeWet*(.30+.70*max(0.,g.y))*(.35+.65*ao);
  // Dark enamel still scatters a little. Pure black plates would lose every panel line.
  base=max(base*(1.-.26*film*(1.-metal)),vec3(.020,.023,.027));
  rough=clamp(rough-.16*film,.13,1.);
  // Far off the plate decides, not its scratches: they fall between the pixels and only glitter.
  float away=smoothstep(18.,70.,distance(P,cameraPosition));n=normalize(mix(n,g,.65*away));
  // A highlight narrower than a pixel is widened instead of left to sparkle.
  vec3 bend=fwidth(n);
  rough=clamp(sqrt(rough*rough+min(.32,dot(bend,bend)*.5)),.12,1.);
  n=normalize(n-v*min(0.,dot(n,v)-.07)*1.01);
  float raw=dot(n,placeSun),nl=pSat(raw),nv=pSat(dot(n,v))+.0001;
  vec2 shelter=placeShelter(P,g);
  float open=shelter.x,sun=shelter.y;
  #ifndef PLACE_LITE
    #ifdef PLACE_FLEET
      sun*=fleetShade(P,g);
    #else
      sun*=hullShade(P,g);
    #endif
  #endif
  float sky=ao*open;
  vec3 h=normalize(placeSun+v);
  float nh=pSat(dot(n,h)),vh=pSat(dot(v,h)),r2=rough*rough,a2=r2*r2,den=nh*nh*(a2-1.)+1.,lobe=a2/max(.00001,3.14159*den*den);
  float kk=(rough+1.)*(rough+1.)*.125,mask=.25/(mix(nv,1.,kk)*mix(nl,1.,kk));
  vec3 F0=mix(vec3(.043),base,metal),paint=base*(1.-metal);
  float f=1.-vh,f2=f*f;vec3 F=F0+(1.-F0)*f2*f2*f;
  float e=1.-nv,e2=e*e;vec3 sheen=F0+(max(vec3(1.-rough),F0)-F0)*e2*e2*e;
  vec3 ambient=placeAmbient(n);
  vec3 rgb=(paint+base*metal*.40)*ambient*sky*1.24;
  rgb+=placeKey*2.35*nl*sun*(paint+min(vec3(6.),F*lobe*mask));
  // The open sky behind the camera. Without it a hull seen against the sun has no form at all.
  vec3 fill=normalize(vec3(-placeSun.x*.62,.86,-placeSun.z*.62));
  float fl=pSat(dot(n,fill)),fh=pSat(dot(n,normalize(fill+v))),fd=fh*fh*(a2-1.)+1.;
  vec3 cool=placeSky*.60*sky;
  rgb+=cool*fl*(paint+min(vec3(2.4),F0*a2/max(.00001,3.14159*fd*fd)*.25));
  vec3 R=reflect(-v,n);
  #ifndef PLACE_LITE
    vec3 seen=mix(placeSky*mix(.10,.62,smoothstep(-.16,.26,R.y)),placeLook(R,.6+rough*4.4,P),placeReady);
  #else
    vec3 seen=mix(placeSky*.07+placeAir*.2,placeSky*.60,smoothstep(-.16,.26,R.y));
  #endif
  seen+=placeKey*pow(pSat(dot(R,placeSun)),mix(38.,4.,rough))*.55*(1.-rough*.6)*sun;
  float cavity=pSat(sky*sky*1.5);
  rgb+=seen*sheen*cavity*(1.12-.45*rough);
  // The rain itself: a thin clear layer over the paint with its own, much sharper, reflection.
  if(film>.01){
    float cf=.028+.90*e2*e2*e,cr=.17+.30*(1.-film),ca=cr*cr*cr*cr,cd=nh*nh*(ca-1.)+1.;
    #ifndef PLACE_LITE
      vec3 glaze=mix(seen,placeLook(R,.5+cr*4.,P),placeReady);
    #else
      vec3 glaze=seen;
    #endif
    rgb+=film*cavity*(glaze*cf*1.35+placeKey*min(9.,ca/max(.00001,3.14159*cd*cd)*.25)*.040*nl*sun*2.35+cool*.030*pow(fh,90.)*9.);
  }
  // Light from behind wraps the outline. It is what lifts a machine off a dark harbour.
  float rim=smoothstep(.40,.96,e)*(.30+.70*pSat(1.-raw)),behind=pSat(.35-.65*dot(v,placeSun));
  rgb+=(placeSky*.20+placeKey*.62*behind*(.25+.75*sun))*rim*(.12+paint*1.5+F0*1.2)*cavity;
  // After dark a frame would be a black cut-out against its own floor. What its flares and the wet air throw back
  // stands in for the missing sky: a broad light over the viewer's shoulder and a cool line along the outline.
  if(placeDusk>0.){
    vec3 tint=mix(vec3(1.),placeSky/max(.03,dot(placeSky,vec3(.30,.55,.15))),.7),over=normalize(v+vec3(0.,1.15,0.));
    float soft=pSat(dot(n,over)*.74+.26),fo=pSat(dot(n,normalize(over+v))),od=fo*fo*(a2-1.)+1.;
    // A dark machine far off keeps a body: its own fill grows with the distance, before the haze takes over.
    rgb+=placeDusk*tint*mix(.35+.35*away,1.,sky)*(soft*(.235*(1.+1.1*away)*max(paint+base*metal*.45,vec3(.060,.063,.070)*away)+.24*min(vec3(1.2),F0*a2/max(.00001,3.14159*od*od)*.25))
      +.30*rim*(.09+paint*1.1+F0));
  }
  // Quay lamps close enough to matter.
  vec3 lamp=placeLantern-P;float ld=dot(lamp,lamp);
  if(ld<2500.){vec3 L=lamp*inversesqrt(max(ld,.01));rgb+=placeLamp*(.5+.94*placeSignal)*(paint*pSat(dot(n,L)*.8+.2)+sheen*pow(pSat(dot(R,L)),26.)*.6)*sky*28./(4.+ld);}
  lamp=placeSpot-P;ld=dot(lamp,lamp);
  if(ld<4200.){vec3 L=lamp*inversesqrt(max(ld,.01));rgb+=placeSpotGain*vec3(.77,.89,1.)*(paint*pSat(dot(n,L)*.85+.15)+sheen*pow(pSat(dot(R,L)),30.)*.5)*sky*68./(10.+ld);}
  rgb+=placeLampLight(P,n,v,paint+base*metal*.33,F0,sheen,rough)*mix(.45,1.,sky);
  // What burns nearby: its own guns, a blast, a round going past.
  rgb+=fireOn(P,n,R,paint+base*metal*.35,F0*.8+sheen*.2,rough)*mix(.45,1.,ao);
  rgb+=placeFlash*(paint*.34+sheen*.3)*sky;
  return rgb;
}
`;
