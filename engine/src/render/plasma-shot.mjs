// A plasma round: white-hot heart, a crust of slower gas that splits and darkens, a few short arcs.
// One billboard a round and one draw for all of them. The crust ends at the given radius.
import * as T from 'three';
import {Instances} from './instances.mjs';
const reach=1.55;
export class PlasmaShots extends Instances{
  constructor(scene,count){
    const material=new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,toneMapped:false,uniforms:{clock:{value:0}},
      blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor,blendSrcAlpha:T.OneFactor,blendDstAlpha:T.OneMinusSrcAlphaFactor,
      vertexShader:`
        varying vec2 at;varying vec3 ink;varying float seed,eyeDepth;
        void main(){
          vec4 eye=modelViewMatrix*instanceMatrix*vec4(position,1.);
          at=(uv*2.-1.)*${reach};eyeDepth=-eye.z;seed=length(instanceMatrix[2].xyz);
          ink=vec3(1.);
          #ifdef USE_INSTANCING_COLOR
            ink=instanceColor;
          #endif
          gl_Position=projectionMatrix*eye;
        }`,
      fragmentShader:`
        uniform float clock;varying vec2 at;varying vec3 ink;varying float seed,eyeDepth;
        float hash(vec2 p){p=fract(p*vec2(.1031,.1130)+seed*.137);p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}
        float cloud(vec2 p){
          vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
          return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),f.x),f.y);
        }
        void main(){
          float r=length(at);if(r>=${reach})discard;
          vec2 roll=at+vec2(clock*1.1,-clock*.7);
          float big=cloud(roll*1.9+20.),fine=cloud(roll*4.1+big*2.2-clock*2.3+60.);
          float rim=1.-.26*fine-.10*big,crust=1.-smoothstep(rim-.26,rim+.04,r);
          // Cracks show the heat under the crust. Between them the gas is almost dark.
          float crack=1.-abs(2.*(big*.6+fine*.4)-1.);crack*=crack;
          float heart=1.-smoothstep(.10,.62,r+.40*(fine-.5)+.22*(big-.5));
          // Two hair-thin discharges leave the crust, bend and die within half a radius. They jump 14 times a second.
          float beat=floor(clock*14.),arc=0.;
          for(int i=0;i<2;i++){
            float k=float(i),turn=6.2832*hash(vec2(beat*.37+k*5.1,seed*3.+k)),q=cos(turn)*at.y-sin(turn)*at.x,l=cos(turn)*at.x+sin(turn)*at.y;
            float bend=(cloud(vec2(l*5.+beat*1.7,k*9.))-.5)*.62*(l-.8);
            arc+=(1.-smoothstep(.012,.05,abs(q-bend)))*smoothstep(.74,.86,l)*(1.-smoothstep(1.02,1.42,l));
          }
          float halo=exp(-r*r*2.6)*(1.-crust)*smoothstep(1.5,.8,r)*(.55+.45*big)*.85;
          float fade=smoothstep(.7,2.4,eyeDepth);
          vec3 color=ink*(crust*(.16+1.02*crack)+halo+arc*1.25)+vec3(1.12,1.04,.94)*heart*(.78+.22*fine);
          gl_FragColor=vec4(color,(crust*.82+arc*.3)*fade);
          #include <colorspace_fragment>
          gl_FragColor.rgb*=fade;
        }`});
    material.forceSinglePass=true;
    super(scene,new T.PlaneGeometry(1,1),material,count);
    this.mesh.name='plasma-shots';this.mesh.renderOrder=5;
  }
  put(x,y,z,radius,color,facing,seed){this.add(x,y,z,radius*2*reach,radius*2*reach,1+seed%1,color,facing);}
  setClock(time){this.mesh.material.uniforms.clock.value=time%600;}
}
