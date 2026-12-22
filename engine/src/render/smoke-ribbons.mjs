import * as T from 'three';
import {fieldLight} from './environment-light.mjs';

// TURRET-VISUAL: a soft smoke ribbon for missile and heavy-round trails. One shared vertex buffer and one draw
// for every smoke trail in view. The cross-section is a smooth bell with a slow low-frequency billow; there is
// no high-frequency grain, so a distant trail reads as one ribbon rather than a scatter of bright points.
const colors=new Map();
function ink(hex){
  if(!colors.has(hex))colors.set(hex,new T.Color(hex));
  return colors.get(hex);
}

export class SmokeRibbons{
  constructor(scene,name,capacity){
    this.capacity=capacity;
    const geometry=new T.BufferGeometry(),vertices=capacity*4;
    const attribute=size=>new T.BufferAttribute(new Float32Array(vertices*size),size).setUsage(T.DynamicDrawUsage);
    this.points=attribute(3);this.paint=attribute(4);this.uv=attribute(2);
    geometry.setAttribute('position',this.points);geometry.setAttribute('rgba',this.paint);geometry.setAttribute('uv',this.uv);
    const indices=new Uint16Array(capacity*6);
    for(let i=0;i<capacity;i++){
      const v=i*4,k=i*6;
      indices[k]=v;indices[k+1]=v+1;indices[k+2]=v+2;indices[k+3]=v+2;indices[k+4]=v+1;indices[k+5]=v+3;
    }
    geometry.setIndex(new T.BufferAttribute(indices,1));geometry.setDrawRange(0,0);
    const material=new T.ShaderMaterial({transparent:true,depthTest:true,depthWrite:false,side:T.DoubleSide,toneMapped:false,
      uniforms:{flow:{value:0},fieldKey:fieldLight.fieldKey,fieldShade:fieldLight.fieldShade},
      vertexShader:`
        attribute vec4 rgba;
        varying vec4 ink;varying vec2 coords;varying float eyeDepth;
        void main(){
          vec4 eye=modelViewMatrix*vec4(position,1.);
          ink=rgba;coords=uv;eyeDepth=-eye.z;gl_Position=projectionMatrix*eye;
        }`,
      fragmentShader:`
        uniform float flow;uniform vec3 fieldKey,fieldShade;
        varying vec4 ink;varying vec2 coords;varying float eyeDepth;
        float hash(vec2 p){p=fract(p*vec2(.1031,.1130));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}
        float cloud(vec2 p){
          vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
          return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),f.x),f.y);
        }
        void main(){
          // Metres along the path. Puffs about a metre long, broken by a finer curl.
          float x=coords.x*7.7,y=coords.y*2.-1.;
          float big=cloud(vec2(x*.62-flow*.22,y*1.25+x*.11+40.)),fine=cloud(vec2(x*1.9+flow*.16,y*3.1-flow*.31+80.));
          float puff=big*.62+fine*.38,edge=1.-y*y;
          float body=smoothstep(.16,.74,edge*(.40+.95*puff));
          float alpha=ink.a*body*(.46+.62*puff)*smoothstep(1.35,3.8,eyeDepth);
          if(alpha<.004)discard;
          // Vapour has no light of its own. It takes the colour and the darkness of the harbour around it.
          vec3 air=min(vec3(1.),fieldKey*.46+fieldShade*.72);
          gl_FragColor=vec4(ink.rgb*air*(.50+.56*puff+.10*edge),alpha);
          #include <colorspace_fragment>
        }`});
    material.forceSinglePass=true;
    this.mesh=new T.Mesh(geometry,material);this.mesh.name=name;this.mesh.frustumCulled=false;
    this.mesh.renderOrder=3;this.mesh.visible=false;scene.add(this.mesh);this.count=0;
  }
  quad(a,b,c,d,color,u0,u1,alpha0,alpha1=alpha0){
    if(this.count>=this.capacity)return;
    const base=this.count++*4,hue=ink(color);
    this.points.setXYZ(base,a.x,a.y,a.z);this.points.setXYZ(base+1,b.x,b.y,b.z);
    this.points.setXYZ(base+2,c.x,c.y,c.z);this.points.setXYZ(base+3,d.x,d.y,d.z);
    this.uv.setXY(base,u0,0);this.uv.setXY(base+1,u0,1);this.uv.setXY(base+2,u1,0);this.uv.setXY(base+3,u1,1);
    for(let i=0;i<4;i++)this.paint.setXYZW(base+i,hue.r,hue.g,hue.b,i<2?alpha0:alpha1);
  }
  setFlow(time,reduced){this.mesh.material.uniforms.flow.value=reduced?0:time;}
  finish(){
    const count=this.count;this.count=0;
    this.mesh.visible=count>0;this.mesh.geometry.setDrawRange(0,count*6);
    if(!count)return;
    for(const attr of [this.points,this.paint,this.uv]){
      attr.clearUpdateRanges();attr.addUpdateRange(0,count*4*attr.itemSize);attr.needsUpdate=true;
    }
  }
}
// Width (m) of a smoke ribbon at trail fraction t (0 = the round, 1 = the oldest sample): it spreads with age.
export const smokeWidth=(t,body=1)=>body*(.27+1.30*t**.82);
// Opacity at trail fraction t: thickest just behind the motor, fading to nothing at the tail.
export const smokeAlpha=(t,alpha=1)=>alpha*.52*Math.min(1,t*7+.22)*(1-t)**1.75;
