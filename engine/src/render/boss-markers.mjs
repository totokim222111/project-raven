import * as T from 'three';
import {Instances} from './instances.mjs';

const rimColors={
  'rival-grok':0xff483c,'rival-vicuna':0x83e8ff,'rival-hyperclova':0xb9f377,
  'rival-muse':0xff697a,vivace:0xffb8c8,'rival-midjourney':0xff5169,'rival-sd':0xffeee6,
  stella:0x9eceff,shrimp:0xffb46b,
  'rival-gem-neon':0x5ceeff,'rival-gem-carbon':0xffa142,'rival-claude-fable':0xf4d39c,
  'rival-claude-mythos':0xff6b7a,'rival-gpt-astra62':0x78c8ff,'rival-jepa':0x62ffda,
  'rival-gpt-astra63':0xa6fff8,
};
export const bossRimColor=model=>rimColors[model];

export function bossMarkers(scene,eyeCenter){
  // The ring and chevron share one instance. Height is set per contact from camera depth.
  const indexedRing=new T.RingGeometry(.91,1,32).rotateX(-Math.PI/2);
  const ring=indexedRing.toNonIndexed();
  indexedRing.dispose();
  const positions=Array.from(ring.attributes.position.array);
  const marks=Array(ring.attributes.position.count).fill(0);
  ring.dispose();
  for(const [x,y] of [[-.55,1.18],[0,.88],[0,1.01],[-.55,1.18],[0,1.01],[-.55,1.31],
    [0,.88],[.55,1.18],[.55,1.31],[0,.88],[.55,1.31],[0,1.01]]){
    positions.push(x,y,0);marks.push(1);
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('chevron',new T.Float32BufferAttribute(marks,1));
  const material=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    side:T.DoubleSide,forceSinglePass:true,uniforms:{eyeCenter:{value:eyeCenter}},vertexShader:`
      uniform vec3 eyeCenter;
      attribute float chevron;
      varying vec3 ink;
      varying float marker;
      void main(){
        vec4 origin=instanceMatrix[3];
        vec2 facing=eyeCenter.xz-origin.xz;
        vec2 right=length(facing)>.001?normalize(vec2(facing.y,-facing.x)):vec2(1.,0.);
        vec3 p=position;
        vec4 world=instanceMatrix*vec4(p,1.);
        if(chevron>.5){
          world.xz=origin.xz+right*p.x*max(instanceMatrix[0].x,instanceMatrix[1].y*.36);
          world.y=origin.y+p.y*instanceMatrix[1].y;
        }
        ink=instanceColor;marker=chevron;
        gl_Position=projectionMatrix*viewMatrix*world;
      }`,fragmentShader:`
      varying vec3 ink;
      varying float marker;
      void main(){
        gl_FragColor=vec4(mix(ink,vec3(1.,.95,.92),marker*.42),mix(.38,.67,marker));
        #include <colorspace_fragment>
      }`});
  const batch=new Instances(scene,geometry,material,12);
  batch.mesh.name='raven-boss-world-markers';
  batch.mesh.renderOrder=5;
  return batch;
}
