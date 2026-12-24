// What flies off a machine that is destroyed: torn pieces of its own plating. One instanced draw for every kill on the
// field. Each piece bends, tears and burns in its own way, decided by its seed, and stands in the chapter's light.
import * as T from 'three';
import {placeShader,placeUniforms} from './place-light.mjs';
import {uploadActive} from './instances.mjs';

const object=new T.Object3D(),tint=new T.Color();

// A sheet of 6 x 4 fields with an outer face, an inner face and a rim. x and z run from -.5 to .5, y is the thickness.
export function scrapGeometry(cols=6,rows=4){
  const at=[],face=[],index=[],id=(i,j)=>j*(cols+1)+i,n=(cols+1)*(rows+1);
  for(const side of [1,-1])for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){at.push(i/cols-.5,side*.5,j/rows-.5);face.push(side,0,0);}
  for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
    const a=id(i,j),b=id(i+1,j),c=id(i+1,j+1),d=id(i,j+1);
    index.push(a,d,c,a,c,b,n+a,n+b,n+c,n+a,n+c,n+d);
  }
  const loop=[];
  for(let i=0;i<cols;i++)loop.push([i/cols-.5,-.5,0,-1]);for(let j=0;j<rows;j++)loop.push([.5,j/rows-.5,1,0]);
  for(let i=cols;i>0;i--)loop.push([i/cols-.5,.5,0,1]);for(let j=rows;j>0;j--)loop.push([-.5,j/rows-.5,-1,0]);
  loop.forEach(([x,z,ox,oz],k)=>{
    const [u,w]=loop[(k+1)%loop.length],o=at.length/3;
    at.push(x,.5,z,u,.5,w,u,-.5,w,x,-.5,z);for(let q=0;q<4;q++)face.push(0,ox,oz);
    index.push(o,o+1,o+2,o,o+2,o+3);
  });
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(at,3));g.setAttribute('face',new T.Float32BufferAttribute(face,3));g.setIndex(index);
  g.boundingSphere=new T.Sphere(new T.Vector3(),.95);
  return g;
}
const noise=/*glsl*/`
float grain(vec2 p){vec3 a=fract(vec3(p.xyx)*.1031);a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
float cloudy(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(grain(i),grain(i+vec2(1.,0.)),f.x),mix(grain(i+vec2(0.,1.)),grain(i+1.),f.x),f.y);}
`;
const vertex=/*glsl*/`
attribute vec3 face;
attribute vec3 scrap; // seed, heat, sheet thickness
varying vec3 P,N,coat;
varying vec2 seat,burn;
varying float side,torn;
${noise}
// Two sides keep the straight cut of the panel they were welded into. The other two are torn.
vec3 shape(vec2 q){
  float s=scrap.x*61.7;
  vec2 rip=smoothstep(vec2(.10),vec2(.5),q);
  vec2 pull=vec2(cloudy(vec2(q.y*5.1+s,s*1.7)),cloudy(vec2(q.x*4.3-s,s*2.3)))-vec2(.38);
  vec2 at=q-rip*(max(pull,-.10)*vec2(.62,.70)+.05);
  float curl=(fract(scrap.x*7.13)-.42)*1.15,twist=(fract(scrap.x*13.7)-.5)*.9;
  // The torn corner is wrenched up, the rest of the sheet only sags.
  float lift=curl*(at.x*at.x-.08)+twist*at.x*at.y+rip.x*rip.y*(.30+.35*fract(scrap.x*3.3))*sign(curl+.01)
    +(cloudy(at*4.2+s)-.5)*.13;
  return vec3(at.x,lift,at.y);
}
void main(){
  vec2 q=position.xz;const float e=.045;
  vec3 a=shape(q),u=normalize(shape(q+vec2(0.,e))-a),v=normalize(shape(q+vec2(e,0.))-a),up=normalize(cross(u,v));
  vec3 p=a+up*position.y*scrap.z,n=abs(face.x)>.5?up*face.x:normalize(face.y*v+face.z*u);
  mat3 turn=mat3(instanceMatrix);
  vec4 w=modelMatrix*instanceMatrix*vec4(p,1.);
  P=w.xyz;N=normalize(mat3(modelMatrix)*(turn*(n/max(vec3(1e-4),vec3(dot(turn[0],turn[0]),dot(turn[1],turn[1]),dot(turn[2],turn[2]))))));
  seat=q;side=face.x;burn=scrap.xy;
  vec2 far=smoothstep(vec2(.08),vec2(.5),q);torn=max(far.x,far.y);
  #ifdef USE_INSTANCING_COLOR
    coat=instanceColor;
  #else
    coat=vec3(.3);
  #endif
  gl_Position=projectionMatrix*viewMatrix*w;
}`;
const fragment=/*glsl*/`
#define PLACE_LITE
varying vec3 P,N,coat;
varying vec2 seat,burn;
varying float side,torn;
${placeShader}
${noise}
void main(){
  vec3 toward=cameraPosition-P;float depth=length(toward);vec3 v=toward/max(depth,.01),n=normalize(N);
  if(dot(n,v)<0.)n=-n;
  float s=burn.x*61.7,broad=cloudy(seat*5.+s),fine=cloudy(seat*23.+s),rag=cloudy(vec2(seat.x*11.+s,seat.y*13.)),heat=burn.y;
  vec3 base;float metal,rough,ao=1.;
  float rim=1.-abs(side),lip=smoothstep(.52,1.,torn+(rag-.5)*.34);
  if(side>.5){
    // The painted side: worn coat, a weld line with its bolts, bare steel where the sheet broke.
    base=coat*(.62+.55*broad);metal=.12;rough=.58;
    vec2 line=abs(seat+.5-vec2(.10,.12));
    float groove=smoothstep(.016,.006,min(line.x,line.y));
    vec2 row=vec2(seat.x+.5-.045,seat.y+.5-.055),pitch=vec2(fract((seat.x+.5)*5.),fract((seat.y+.5)*4.))-.5;
    float bolt=min(length(vec2(row.x,pitch.y*.25)),length(vec2(pitch.x*.2,row.y)));
    base*=1.-.62*groove;base=mix(base,vec3(.115,.11,.105),smoothstep(.021,.015,bolt));base*=1.-.6*smoothstep(.006,.0,abs(bolt-.022));
    float chip=smoothstep(.60,.74,fine*.6+broad*.25+lip*.32);
    base=mix(base,vec3(.115,.051,.023)*(.6+.8*fine),smoothstep(.48,.70,fine*.6+broad*.25+lip*.30)*.8);
    base=mix(base,vec3(.21,.212,.215),chip);metal=mix(metal,.80,chip);rough=mix(rough,.42,chip);
  }else if(side<-.5){
    // The side nobody was meant to see: primer over ribs.
    float rib=smoothstep(.36,.50,abs(fract((seat.x+.5)*3.)-.5));
    base=mix(vec3(.066,.063,.058),vec3(.105,.099,.090),rib)*(.6+.8*broad);metal=.35;rough=.68;ao=.62+.38*rib;
  }else{base=vec3(.235,.225,.215)*(.55+.8*fine);metal=.85;rough=.38;}
  // Soot runs inward from the tear.
  float soot=smoothstep(.18,.85,lip*.85+broad*.55-.16+rim*.25)*(1.-.35*rim);
  base*=1.-.80*soot;rough=mix(rough,.86,soot*.8);metal*=1.-.5*soot;
  vec3 rgb=placeRadiance(P,n,n,v,base,metal,rough,ao);
  // Fresh from the fire the broken edge still glows, and cools from the outside in.
  float glow=heat*smoothstep(1.-.62*heat,1.08,lip+rim*.55+(fine-.5)*.35);
  rgb+=mix(vec3(.75,.055,.004),vec3(2.1,.72,.16),glow)*glow*1.35;
  gl_FragColor=vec4(placeHaze(rgb,P,depth,n.y*.5+.5,1.-.6*glow),1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export class ArmorScrap{
  constructor(parent,count){
    const g=scrapGeometry(),material=new T.ShaderMaterial({name:'torn-plate',vertexShader:vertex,fragmentShader:fragment,uniforms:{...placeUniforms}});
    this.trait=new T.InstancedBufferAttribute(new Float32Array(count*3),3).setUsage(T.DynamicDrawUsage);g.setAttribute('scrap',this.trait);
    this.mesh=new T.InstancedMesh(g,material,count);this.mesh.name='detached-armor-plates';this.mesh.frustumCulled=false;
    this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);this.mesh.setColorAt(0,tint.set(0xffffff));
    this.mesh.count=0;this.mesh.visible=false;this.capacity=count;this.n=0;parent.add(this.mesh);
  }
  /** size: width, thickness and length in metres of the field. */
  add(x,y,z,size,color,quat,seed=0,heat=0){
    if(this.n>=this.capacity)return;
    const mean=(size.x+size.z)*.5;
    object.position.set(x,y,z);object.scale.set(size.x,mean,size.z);object.quaternion.copy(quat);object.updateMatrix();
    this.mesh.setMatrixAt(this.n,object.matrix);this.mesh.setColorAt(this.n,tint.set(color));
    this.trait.setXYZ(this.n,seed,heat,Math.min(.14,size.y/mean));this.n++;
  }
  end(){
    this.mesh.count=this.n;this.mesh.visible=this.n>0;
    if(this.n)for(const a of [this.mesh.instanceMatrix,this.mesh.instanceColor,this.trait])uploadActive(a,this.n);
    this.n=0;
  }
}
