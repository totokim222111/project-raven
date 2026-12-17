import * as T from 'three';
import {panoramaMapping} from './sky.mjs';

const lampCount=3,proxyCount=5;
const vectors=n=>Array.from({length:n},()=>new T.Vector4());
export const harborUniforms={
  portSky:{value:null},
  portLamp:{value:vectors(lampCount)},portColor:{value:Array.from({length:lampCount},()=>new T.Color(0))},
  portSolid:{value:vectors(proxyCount)},portExtent:{value:vectors(proxyCount)},
  portPigment:{value:Array.from({length:proxyCount},()=>new T.Color())},
};
export function setHarborLights(lamps,blocks){
  for(let i=0;i<lampCount;i++){
    const p=lamps[i],v=harborUniforms.portLamp.value[i],c=harborUniforms.portColor.value[i];
    if(p){v.set(p.x,p.y,p.z,1/(p.radius*p.radius));c.setHex(p.color).multiplyScalar(p.power);}
    else{v.set(0,0,0,0);c.set(0);}
  }
  for(let i=0;i<proxyCount;i++){
    const p=blocks[i],v=harborUniforms.portSolid.value[i],e=harborUniforms.portExtent.value[i];
    if(p){
      const bottom=p.bottom??0,half=(p.h-bottom)*.5;
      v.set(p.x,bottom+half,p.z,1);harborUniforms.portPigment.value[i].setHex(p.pigment??0x697780);
      const shape=/^(drum|silo)/.test(p.part||'')?1:p.part==='truss'?2:p.kind==='cassette'?.85:0;
      e.set(p.w*.5,half,p.d*.5,shape);
    }
    else{v.set(0,0,0,0);e.set(0,0,0,0);}
  }
}
export const portLighting=/* glsl */`
uniform vec4 portLamp[3];uniform vec3 portColor[3];
vec3 harborSpill(vec3 P,vec3 n,vec3 V,vec3 pigment,float smoothness){
  vec3 sum=vec3(0.);
  for(int i=0;i<3;i++){
    vec4 lamp=portLamp[i];vec3 d=lamp.xyz-P;float len2=max(.005,dot(d,d));
    float falloff=max(0.,1.-len2*lamp.w);vec3 L=d*inversesqrt(len2);
    float halfVector=clamp(dot(n,normalize(V+L+vec3(0.,.0001,0.))),0.,1.);
    float spec=pow(halfVector,mix(24.,86.,smoothness));
    sum+=portColor[i]*falloff*falloff*(pigment*(.11+.76*max(0.,dot(n,L)))+spec*(.12+1.48*smoothness));
  }
  return sum;
}`;
export const reflectedStructures=/* glsl */`
uniform vec4 portSolid[5];uniform vec4 portExtent[5];
#ifdef FIELD_FLOOR
uniform vec3 portPigment[5];
#endif
vec3 reflectStructures(vec3 P,vec3 reflection,vec3 sky,int limit){
  vec3 travel=sign(reflection+vec3(.00001))/max(abs(reflection),vec3(.001));
  float closest=190.;vec3 shaded=sky;
  for(int i=0;i<5;i++){
    if(i>=limit)break;
    vec3 rel=portSolid[i].xyz-P,extent=portExtent[i].xyz;
    vec3 a=(rel-extent)*travel,b=(rel+extent)*travel;
    vec3 lo=min(a,b),hi=max(a,b);
    float enter=max(max(lo.x,lo.y),max(lo.z,.01)),leave=min(min(hi.x,hi.y),hi.z);
    if(portSolid[i].w>.5 && leave>=enter && enter<closest){
      if(portExtent[i].w>.95&&portExtent[i].w<1.5){
        // A vertical silo has a curved shell and a finite roof. Keep its air gap under the pipework.
        vec2 o=-rel.xz/extent.xz,d=reflection.xz/extent.xz;
        float aa=max(.00001,dot(d,d)),bb=dot(o,d),disc=bb*bb-aa*(dot(o,o)-1.);
        if(disc<0.)continue;
        float root=sqrt(max(0.,disc));
        enter=max(enter,(-bb-root)/aa);leave=min(leave,(-bb+root)/aa);
        if(leave<enter||enter>=closest)continue;
      }
      vec3 hit=P+reflection*enter;
      if(portExtent[i].w>1.5){
        float height=(hit.y-portSolid[i].y)/extent.y;
        float span=extent.x>extent.z?hit.x:hit.z;
        if(abs(height)<.67&&abs(fract(span*.21-height*.43)-.5)>.095)continue;
      }
      closest=enter;
      float face=lo.y>=max(lo.x,lo.z)?1.:lo.x>=lo.z?.37:.15;
      float rib=1.-smoothstep(.016,.091,abs(fract((lo.x>lo.z?hit.z:hit.x)*.32)-.5));
      float eave=1.-smoothstep(.07,.50,abs(hit.y-portSolid[i].y-extent.y));
      vec3 iron=mix(vec3(.023,.036,.062),vec3(.25,.32,.39),face)+rib*.055+eave*vec3(.50,.28,.09);
      if(portExtent[i].w>.80&&(portExtent[i].w<.95||portExtent[i].w>1.5))iron=mix(iron,vec3(.36,.17,.056),.34);
      #ifdef FIELD_FLOOR
      iron=portPigment[i]*mix(fieldShade*.52,fieldKey*.75,face)+rib*.027+eave*fieldKey*.14;
      vec3 inset=extent-abs(hit-portSolid[i].xyz);
      float margin=lo.y>=max(lo.x,lo.z)?min(inset.x,inset.z):lo.x>=lo.z?min(inset.y,inset.z):min(inset.x,inset.y);
      float silhouette=smoothstep(.01,.55+enter*.032,max(0.,margin));
      shaded=mix(sky,iron,silhouette*(.59-.46*smoothstep(25.,150.,enter)));
      #else
      shaded=mix(iron,sky,smoothstep(55.,178.,enter)*.76);
      #endif
    }
  }
  return shaded;
}
`;
export const portReflection=panoramaMapping+reflectedStructures+/* glsl */`
uniform sampler2D portSky;
vec3 harborReflection(vec3 P,vec3 reflection){
  vec2 uv=skyCoordinates(reflection);
  vec3 paint=texture2D(portSky,vec2(uv.x,clamp(uv.y,.015,.99)),1.).rgb;
  vec3 sky=mix(vec3(.085,.205,.35),paint,1.-smoothstep(.90,.99,uv.y))*vec3(.55,.59,.64);
  vec3 sun=normalize(vec3(-.69,.81,-.55));
  sky+=vec3(1.,.66,.32)*pow(max(0.,dot(sun,reflection)),42.)*.77;
  return reflectStructures(P,reflection,sky,5);
}
// A reflected eye ray intersects the finite image of a lamp or a muzzle flash.
// Its footprint naturally lengthens across a puddle at grazing angles.
float waterLight(vec3 ray,vec3 delta,float radius,float blur){
  float travel=dot(delta,ray);
  vec3 miss=delta-ray*travel;
  vec3 lateral=vec3(-ray.z,0.,ray.x)/max(.04,length(ray.xz));
  float across=dot(miss,lateral),along2=max(0.,dot(miss,miss)-across*across);
  float width=.15+travel*.31*blur,spread=.38+travel*blur;
  return smoothstep(0.,.6,travel)*exp(-across*across/max(.035,width*width)-along2/max(.12,spread*spread))
      /(1.+dot(delta,delta)*radius*.62);
}`;
