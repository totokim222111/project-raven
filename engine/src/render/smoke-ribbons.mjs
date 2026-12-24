import * as T from 'three';
import {dustShader,dustUniforms,overcast} from './air-dust.mjs';

// TURRET-VISUAL: a soft smoke ribbon for missile and heavy-round trails. One shared vertex buffer and one draw
// for every smoke trail in view. Seen across, the ribbon is a tube of vapour: thick in the middle, torn at the rim,
// lit from the side the sun stands on. Its puffs are as large as the tube is wide, measured in metres both ways, so a
// trail that comes towards the eye never turns into stripes.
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
    this.points=attribute(3);this.paint=attribute(4);this.uv=attribute(3);
    geometry.setAttribute('position',this.points);geometry.setAttribute('rgba',this.paint);geometry.setAttribute('flowAt',this.uv);
    const indices=new Uint16Array(capacity*6);
    for(let i=0;i<capacity;i++){
      const v=i*4,k=i*6;
      indices[k]=v;indices[k+1]=v+1;indices[k+2]=v+2;indices[k+3]=v+2;indices[k+4]=v+1;indices[k+5]=v+3;
    }
    geometry.setIndex(new T.BufferAttribute(indices,1));geometry.setDrawRange(0,0);
    const material=new T.ShaderMaterial({transparent:true,depthTest:true,depthWrite:false,side:T.DoubleSide,toneMapped:false,
      uniforms:{flow:{value:0},...dustUniforms},
      vertexShader:`
        attribute vec4 rgba;attribute vec3 flowAt;
        uniform vec3 dustSun,fieldSun;uniform float dustPlace;
        varying vec4 ink;varying vec3 coords,at,sunward;
        void main(){
          vec4 eye=modelViewMatrix*vec4(position,1.);
          ink=rgba;coords=flowAt;at=eye.xyz;sunward=(viewMatrix*vec4(mix(fieldSun,dustSun,dustPlace),0.)).xyz;
          gl_Position=projectionMatrix*eye;
        }`,
      fragmentShader:dustShader+`
        uniform float flow;
        varying vec4 ink;varying vec3 coords,at,sunward;
        float hash(vec2 p){p=fract(p*vec2(.1031,.1130));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}
        float cloud(vec2 p){
          vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
          return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),f.x),f.y);
        }
        void main(){
          // Metres along the path, and across it. The size of a puff follows the width in steps of two, one step fading into the next.
          float eyeDepth=-at.z,wide=max(.10,coords.z),y=coords.y*2.-1.,size=log2(wide*1.3),whole=floor(size),part=size-whole,scale=exp2(-whole);
          vec2 p=vec2(coords.x*7.7,y*wide),drift=vec2(flow*.21,flow*.13);
          float big=mix(cloud(p*scale*1.5-drift+40.),cloud(p*scale*.75-drift+40.),part);
          float fine=mix(cloud(p*scale*4.1+drift+80.),cloud(p*scale*2.05+drift+80.),part);
          // Looked at along its length a trail shows many puffs behind one another. Drawn on the ribbon they would shrink to
          // hairs lying across it; there, and where a puff is smaller than a pixel, they melt into their mean.
          float along=length(vec2(dFdx(p.x),dFdy(p.x))),across=length(vec2(dFdx(p.y),dFdy(p.y)))+1e-6;
          float square=clamp(across/max(along,1e-6)*1.7-.12,0.,1.),grain=max(along,across)*scale;
          big=mix(.5,big,square*clamp(.75/(grain*1.5+1e-6),0.,1.));fine=mix(.5,fine,square*clamp(.60/(grain*4.1+1e-6),0.,1.));
          float puff=big*.60+fine*.40;
          // Torn from the outside in: the rim gives way first, the core only where the trail is old and thin.
          float torn=abs(y)+(puff-.5)*1.15,body=(1.-smoothstep(.38,.98,torn))*smoothstep(1.,.76,abs(y));
          float alpha=ink.a*body*(.50+.72*puff)*smoothstep(1.35,3.8,eyeDepth);
          if(alpha<.004)discard;
          // Across the ribbon, in eye space. A tube turns away from the eye towards its rims, and its folds a little more.
          vec3 dx=dFdx(at),dy=dFdy(at);
          vec3 side=dx*dFdx(coords.y)+dy*dFdy(coords.y);side*=inversesqrt(max(1e-12,dot(side,side)));
          vec3 look=normalize(-at);
          float bulge=clamp(y+(fine-big)*.9,-.96,.96);
          vec3 n=side*bulge+look*sqrt(1.-bulge*bulge);
          // Vapour has no light of its own. It takes the colour and the darkness of the harbour around it, and where it is
          // thin the sun shines through it from behind.
          float facing=.5+.5*dot(n,sunward),through=pow(max(0.,-dot(look,sunward)),5.)*(1.-body*.8);
          vec3 rgb=ink.rgb*dustLight(clamp(facing*(.55+.62*puff)+through*.9,0.,1.6),.42+.40*n.y+.22*puff)*(.60+.58*puff);
          gl_FragColor=vec4(dustHaze(rgb,eyeDepth),alpha);
          #include <colorspace_fragment>
        }`});
    material.forceSinglePass=true;overcast(material);
    this.mesh=new T.Mesh(geometry,material);this.mesh.name=name;this.mesh.frustumCulled=false;
    this.mesh.renderOrder=3;this.mesh.visible=false;scene.add(this.mesh);this.count=0;
  }
  quad(a,b,c,d,color,u0,u1,alpha0,alpha1=alpha0){
    if(this.count>=this.capacity)return;
    const base=this.count++*4,hue=ink(color);
    this.points.setXYZ(base,a.x,a.y,a.z);this.points.setXYZ(base+1,b.x,b.y,b.z);
    this.points.setXYZ(base+2,c.x,c.y,c.z);this.points.setXYZ(base+3,d.x,d.y,d.z);
    // Half the width at either end: it sets the size of the puffs.
    const w0=a.distanceTo(b)*.5,w1=c.distanceTo(d)*.5;
    this.uv.setXYZ(base,u0,0,w0);this.uv.setXYZ(base+1,u0,1,w0);this.uv.setXYZ(base+2,u1,0,w1);this.uv.setXYZ(base+3,u1,1,w1);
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
