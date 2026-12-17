import * as T from 'three';
import {Batch} from './geometry.mjs';
import {panoramaMapping} from './sky.mjs';

// Both yard deck shaders use the same opening. The water and retaining walls fill it from below.
export const deckOpening={value:new T.Vector4()};
export const deckOpeningShader=`
  uniform vec4 deckOpening;
  bool insideDeckOpening(vec2 p){
    return p.x>deckOpening.x&&p.x<deckOpening.y&&p.y>deckOpening.z&&p.y<deckOpening.w;
  }`;

export function cutWalls(root,cut){
  const {left,right,far,near,depth,rampEnd=near}=cut;
  const batch=new Batch('structure'),ink=new T.Color(0x39444b);
  const wall=(a,b,ya,yb)=>{
    const n=new T.Vector3(a[1]-b[1],0,b[0]-a[0]).normalize();
    const A=[...a],B=[...b];
    for(const [p,y] of [[A,0],[A,ya],[B,0],[B,0],[A,ya],[B,yb]])
      batch.vertex(p[0],y,p[1],n.x,n.y,n.z,ink,0);
  };
  wall([left,far],[right,far],depth,depth);
  if(rampEnd===near)wall([right,near],[left,near],depth,depth);
  for(const [x,sign] of [[left,1],[right,-1]]){
    const edge=(a,b,ya,yb)=>sign===1?wall([x,a],[x,b],ya,yb):wall([x,b],[x,a],yb,ya);
    edge(rampEnd,far,depth,depth);
    if(rampEnd!==near)edge(near,rampEnd,0,depth);
    for(let z=far+6;z<rampEnd;z+=12){
      batch.part('box',x+sign*.18,depth/2,z,.58,-depth,.55,0x303d45);
      if(z%24===((far+6)%24))batch.part('box',x+sign*.45,-1.4,z,.32,.31,1.8,cut.water==null?0xd29654:0x57adbb,0,0,0,.7);
    }
  }
  const skin=batch.mesh(root);
  skin.name='raven-deck-retaining-walls';
}

export function addRavenRamps(root,ramps){
  if(!ramps.length)return;
  const batch=new Batch('structure');
  for(const {a,b,width,depth,color,length,grade} of ramps)
    batch.part('box',a.x,(a.height+b.height-depth)/2,(a.z+b.z)/2,width,depth,
      Math.hypot(length,b.height-a.height)+.12,color,-Math.atan(grade),Math.atan2(b.x-a.x,b.z-a.z));
  const mesh=batch.mesh(root);mesh.name='raven-raised-aprons';
}

export function campaignRampPose({a,b,length,depth,grade}){
  const center=[(a.x+b.x)/2,(a.height+b.height-depth)/2,(a.z+b.z)/2];
  const rotation=new T.Euler(-Math.atan(grade),Math.atan2(b.x-a.x,b.z-a.z),0,'YXZ');
  return {center,rotation,run:Math.hypot(length,b.height-a.height)+.45};
}

export function spillwayWater(root,cut,panorama,clock){
  const {left,right,far,near,water}=cut;
  const geometry=new T.PlaneGeometry(right-left,near-far).rotateX(-Math.PI/2);
  geometry.translate((left+right)/2,water,(near+far)/2);
  const material=new T.ShaderMaterial({uniforms:{sky:{value:panorama},clock},vertexShader:`
    varying vec3 world;
    void main(){world=position;gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);}
  `,fragmentShader:panoramaMapping+`
    uniform sampler2D sky;uniform float clock;varying vec3 world;
    void main(){
      vec3 v=normalize(cameraPosition-world);
        float longWave=dot(world.xz,vec2(.16,.41))-clock*.94;
        float crossWave=dot(world.xz,vec2(-.54,.28))+clock*.69;
        float capillary=dot(world.xz,vec2(.81,1.64))-clock*1.27;
        float detail=1.-smoothstep(.10,1.45,fwidth(capillary));
        float wave=sin(longWave),crossing=sin(crossWave);
        vec2 slope=vec2(.024,.056)*wave+vec2(-.034,.017)*crossing+
          vec2(.010,.017)*detail*sin(capillary+crossing*.8);
        vec3 n=normalize(vec3(slope.x,1.,slope.y));
      vec3 ray=reflect(-v,n);vec2 uv=skyCoordinates(ray);
      vec3 reflection=texture2D(sky,vec2(uv.x,clamp(uv.y,.02,.98))).rgb;
      float f=pow(1.-clamp(dot(v,n),0.,1.),2.);
        float ripple=.5+.5*cos(longWave+crossing*.66);
        vec3 c=vec3(.004,.016,.022)+reflection*(.09+.34*f+.09*ripple);
        c+=vec3(.063,.087,.101)*pow(ripple,7.)*(.16+.50*f);
      float signal=exp(-abs(world.x+84.+wave*1.3)*.26-abs(world.z-365.)*.077);
        c+=vec3(.012,.26,.35)*signal*(.54+.29*sin(clock*2.0+world.z*.55)+.13*ripple);
      gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
    }`});
  const mesh=new T.Mesh(geometry,material);mesh.name='raven-spillway-water';root.add(mesh);
}

