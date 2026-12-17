import * as T from 'three';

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
      uniforms:{flow:{value:0}},
      vertexShader:`
        attribute vec4 rgba;
        varying vec4 ink;varying vec2 coords;varying float eyeDepth;
        void main(){
          vec4 eye=modelViewMatrix*vec4(position,1.);
          ink=rgba;coords=uv;eyeDepth=-eye.z;gl_Position=projectionMatrix*eye;
        }`,
      fragmentShader:`
        uniform float flow;
        varying vec4 ink;varying vec2 coords;varying float eyeDepth;
        void main(){
          // The trail coordinate measures distance along the path. Small
          // vortices roll in place while older sections swell and rise.
          float x=coords.x,y=coords.y*2.-1.;
          float eddy=sin(x*3.71-y*2.+flow*.93);
          float cloud=.54*eddy+.32*sin(x*8.4+y*3.9+eddy*1.37-flow*.85)
                            +.14*sin(x*16.5-y*6.2+flow*1.4);
          float across=1.-abs(y+cloud*.20);
          float shear=sin(19.8*x+3.1*eddy-flow*.65+9.*y);
          float curl=sin(33.1*x+8.*cloud+shear+6.7*y);
          float body=smoothstep(.04,.85,across+cloud*.23+.074*curl)*smoothstep(.0,.29,1.-abs(y));
          float billow=.74+.21*cloud+.087*shear+.075*curl;
          float alpha=ink.a*body*billow*smoothstep(1.35,3.8,eyeDepth);
          if(alpha<.004)discard;
          gl_FragColor=vec4(ink.rgb*(.68+.28*across-.21*y+.21*cloud+.09*curl),alpha);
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
export const smokeWidth=(t,body=1)=>body*(.62+2.3*t);
// Opacity at trail fraction t: thickest just behind the motor, fading to nothing at the tail.
export const smokeAlpha=(t,alpha=1)=>alpha*.7*Math.min(1,t*6+.25)*(1-t)**1.2;
