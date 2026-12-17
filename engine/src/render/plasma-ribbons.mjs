import * as T from 'three';

// Shared vertex buffers make a group of simultaneous world-space cuts or exhaust trails one draw per material.
const colors=new Map();
function ink(hex){
  if(!colors.has(hex))colors.set(hex,new T.Color(hex));
  return colors.get(hex);
}

export class PlasmaRibbons{
  constructor(scene,name,capacity,blade){
    this.capacity=capacity;
    const geometry=new T.BufferGeometry(),vertices=capacity*4;
    function attribute(size){
      return new T.BufferAttribute(new Float32Array(vertices*size),size).setUsage(T.DynamicDrawUsage);
    }
    this.points=attribute(3);this.paint=attribute(4);this.uv=attribute(2);
    geometry.setAttribute('position',this.points);geometry.setAttribute('rgba',this.paint);geometry.setAttribute('uv',this.uv);
    const indices=new Uint16Array(capacity*6);
    for(let i=0;i<capacity;i++){
      const v=i*4,k=i*6;
      indices[k]=v;indices[k+1]=v+1;indices[k+2]=v+2;indices[k+3]=v+2;indices[k+4]=v+1;indices[k+5]=v+3;
    }
    geometry.setIndex(new T.BufferAttribute(indices,1));geometry.setDrawRange(0,0);
    const material=new T.ShaderMaterial({transparent:true,depthTest:true,depthWrite:false,side:T.DoubleSide,toneMapped:false,
      // A hot filament adds light, while the much thinner gas only weakly attenuates the background.
      blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor,
      blendSrcAlpha:T.OneFactor,blendDstAlpha:T.OneMinusSrcAlphaFactor,
      defines:blade?{CREW_BLADE:1}:{},
      uniforms:{blade:{value:blade?1:0},flow:{value:0},inCockpit:{value:0}},
      vertexShader:`
        attribute vec4 rgba;
        varying vec4 ink;varying vec2 coords;varying float eyeDepth;
        #ifdef CREW_BLADE
        varying vec2 eyeXY;
        #endif
        void main(){
          vec4 eye=modelViewMatrix*vec4(position,1.);
          #ifdef CREW_BLADE
          eyeXY=eye.xy;
          #endif
          ink=rgba;coords=uv;eyeDepth=-eye.z;gl_Position=projectionMatrix*eye;
        }`,
      fragmentShader:`
        uniform float blade,flow;
        varying vec4 ink;varying vec2 coords;varying float eyeDepth;
        #ifdef CREW_BLADE
        varying vec2 eyeXY;uniform float inCockpit;
        #endif
        void main(){
          float u=coords.x,v=coords.y;
          #ifdef CREW_BLADE
          if(inCockpit>.5){
            // One pass for both the cool, translucent ion wake and the narrow white cutting edge.
            // The depth-tested surface ends outside the canopy; leave the centre dot legible in each eye.
            float nearGlass=smoothstep(1.15,2.45,eyeDepth);
            float aim=smoothstep(.032,.11,length(eyeXY)/max(.1,eyeDepth));
            float across=abs(v-.35);
            float gas=smoothstep(.0,.16,v)*(1.-smoothstep(.41,.99,v));
            float ridge=1.-smoothstep(.024,.16+min(.08,fwidth(v)),across);
            float light=ink.a*nearGlass*mix(.035,1.,aim)*(.34*gas+.72*ridge);
            if(light<.004)discard;
            gl_FragColor=vec4(mix(ink.rgb*1.15,vec3(1.23,1.26,1.20),ridge*.64),light*.52);
            #include <colorspace_fragment>
            gl_FragColor.rgb*=light;
            return;
          }
          #endif
          float shear=sin(u*17.+flow*.60)*.52+sin(u*29.-flow*.35)*.22;
          // A blade's hot ridge leans into the cut; an exhaust plume expands and wanders downstream.
          float middle=mix(.50+.065*u*shear,.235+.022*shear,blade);
          float x=(v-middle)*mix(2.,2.35,blade);
          float width=mix(.11+.095*u,.066,blade);
          float aa=max(.007,min(.13,fwidth(x)*.63));
          float filament=exp(-x*x/(width*width+aa*aa));
          float sheath=exp(-x*x*mix(7.6-3.*u,5.2,blade));
          float eddy=.69+.31*cos(20.*u+10.*v+shear*2.-flow*.62);
          float split=.53+.47*sin(u*12.+v*22.+shear-flow*.43);
          float vein=v-.48-.072*sin(6.5*u+shear)-.032*cos(13.*u-flow*.38);
          float striation=exp(-vein*vein*285.)*split;
          float gauze=(.057+.16*eddy+.13*split)*sheath;
          float gas=exp(-abs(x)*3.8)*.17+gauze+.14*striation*blade;
          float aperture=smoothstep(0.,mix(.16,.105,blade),v)*(1.-smoothstep(.73,1.,v));
          float residual=mix(1.,.68+.32*smoothstep(.025,.90,u),blade);
          float density=ink.a*aperture*residual*smoothstep(.90,2.25,eyeDepth);
          float light=(gas+filament*mix(.52,.51+.085*eddy,blade))*density;
          if(light<.003)discard;
          vec3 heat=mix(ink.rgb*1.20,vec3(1.32,1.18,1.02)+ink.rgb*.26,filament*mix(.45,.57,blade));
          float extinction=(gas*.55+filament*.56)*density;
          gl_FragColor=vec4(heat,clamp(extinction,0.,.85));
          #include <colorspace_fragment>
          gl_FragColor.rgb*=light;
        }`});
    material.forceSinglePass=true;
    this.mesh=new T.Mesh(geometry,material);this.mesh.name=name;this.mesh.frustumCulled=false;
    this.mesh.renderOrder=4;this.mesh.visible=false;scene.add(this.mesh);this.count=0;
  }
  quad(a,b,c,d,color,u0,u1,alpha0,alpha1=alpha0,v0=0,v1=1){
    if(this.count>=this.capacity)return;
    const base=this.count++*4,hue=ink(color);
    this.points.setXYZ(base,a.x,a.y,a.z);this.points.setXYZ(base+1,b.x,b.y,b.z);
    this.points.setXYZ(base+2,c.x,c.y,c.z);this.points.setXYZ(base+3,d.x,d.y,d.z);
    this.uv.setXY(base,u0,v0);this.uv.setXY(base+1,u0,v1);this.uv.setXY(base+2,u1,v0);this.uv.setXY(base+3,u1,v1);
    for(let i=0;i<4;i++)this.paint.setXYZW(base+i,hue.r,hue.g,hue.b,i<2?alpha0:alpha1);
  }
  setFlow(time,reduced,inCockpit=false){
    this.mesh.material.uniforms.flow.value=reduced?0:time;
    this.mesh.material.uniforms.inCockpit.value=inCockpit?1:0;
  }
  finish(){
    const count=this.count;this.count=0;
    this.mesh.visible=count>0;this.mesh.geometry.setDrawRange(0,count*6);
    if(!count)return;
    for(const attr of [this.points,this.paint,this.uv]){
      attr.clearUpdateRanges();attr.addUpdateRange(0,count*4*attr.itemSize);attr.needsUpdate=true;
    }
  }
}
