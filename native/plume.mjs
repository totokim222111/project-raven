// Steam from the towers and smoke from the stacks: one lit sheet to a mouth, bent down the wind and turned to the eye.
// A sheet is crossed once by a ray, so a chapter full of chimneys costs the headset no more than a cloud would.
import * as T from 'three';
import {airShader} from './tide-surface.mjs';
const rows=14;
const vertex=/*glsl*/`
attribute vec4 mouth,make; // mouth: xyz and radius. make: weight, soot, rise, seed.
varying vec3 wp,own;varying vec2 sheet;varying vec4 about;varying vec3 across;varying float len;
uniform vec3 wind;
void main(){
  float s=uv.y,r=mouth.w;
  len=r*(9.+6.*make.z)*(.7+.3*make.x);
  // Up first, then along the wind.
  vec3 to=vec3(0.,1.,0.)*len*make.z*.62*(1.-pow(1.-s,1.8))+wind*len*.86*pow(s,1.55);
  vec3 way=vec3(0.,1.,0.)*make.z*1.116*pow(1.-s,.8)+wind*1.333*pow(s+.002,.55);
  vec3 at=mouth.xyz+to,eye=normalize(at-cameraPosition);
  across=normalize(cross(normalize(way),eye));
  float wide=r*(1.02+3.1*pow(s,.72));
  wp=at+across*uv.x*wide;
  sheet=vec2(uv.x,s);about=vec4(wide,make.xyw);own=normalize(way);
  gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
}`;
const fragment=airShader+/*glsl*/`
varying vec3 own,across;varying vec2 sheet;varying vec4 about;varying float len;
// Two sizes of eddy, both carried by the same wind: the small ones die out as the column widens.
float body(vec2 q,float s){
  vec2 a=vec2(q.x*about.x,s*len-time*2.2);
  float seed=about.w;
  float big=texture2D(field,a*.0102+seed,1.).r,mid=texture2D(field,a*.027+seed*2.3,2.).g;
  #ifndef MOBILE
    mid=mix(mid,texture2D(field,a*.071+vec2(seed*3.1,time*.012),2.4).b,.30*(1.-.5*s));
  #endif
  float turb=big*.62+mid*.38;
  float edge=1.-abs(q.x+(big-.5)*.62*smoothstep(0.,.3,s));
  return smoothstep(-.02,.86,edge*1.22-.40+(turb-.5)*1.25*smoothstep(-.05,.22,s));
}
void main(){
  // Samples at the rim of a sheet are read a little outside it.
  float s=clamp(sheet.y,0.,1.),d=body(sheet,s);
  float fade=smoothstep(0.,.018,s)*pow(1.-s,1.35)*about.y;
  float alpha=d*fade;
  if(alpha<.004)discard;
  vec3 dir=normalize(wp-cameraPosition);
  // Light comes in from the side of the sun; what lies toward it has already taken some.
  vec2 lit=vec2(dot(sunDir,across),dot(sunDir,own));
  float shade=body(sheet+lit*vec2(.42,.05),clamp(s+lit.y*.05,0.,1.));
  float open=clamp(.52+(d-shade)*.85+.30*sheet.x*lit.x+.22*lit.y,.05,1.2);
  float ahead=pow4(max(0.,dot(dir,sunDir)))*(1.-.7*d);
  vec3 tone=mix(vec3(.72,.74,.76),vec3(.055,.050,.048),about.z);
  vec3 rgb=tone*(skyLight*(.36+.34*open)+waterLight*(.10+.66*open)*(.45+.55*downshade())+waterLight*ahead*.9);
  rgb+=flash*vec3(.05,.06,.08);
  float depth=length(wp-cameraPosition);
  gl_FragColor=vec4(haze(rgb,dir,depth,wp.y),alpha*mix(.86,.78,about.z));
  #include <colorspace_fragment>
}`;
// Over rain cloud the sun never comes through clean.
const helper='float downshade(){return 1.-.6*clamp(downpour,0.,1.);}\n';
export function plumes(root,env,list,low){
  if(!list.length)return null;
  // The headset keeps the great ones.
  const kept=[...list].sort((a,b)=>b.r*b.weight-a.r*a.weight).slice(0,low?7:26);
  const g=new T.InstancedBufferGeometry(),uv=[],index=[],n=low?8:rows;
  for(let i=0;i<=n;i++){uv.push(-1,i/n,1,i/n);if(i<n){const k=i*2;index.push(k,k+1,k+2,k+2,k+1,k+3);}}
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(index);
  g.setAttribute('position',new T.Float32BufferAttribute(new Float32Array(uv.length/2*3),3));
  const mouth=[],make=[];
  kept.forEach((p,i)=>{mouth.push(p.x,p.y,p.z,p.r);make.push(Math.min(1,.55+.3*p.weight),p.dark,p.rise,(i*.6180339)%1);});
  g.setAttribute('mouth',new T.InstancedBufferAttribute(new Float32Array(mouth),4));
  g.setAttribute('make',new T.InstancedBufferAttribute(new Float32Array(make),4));
  g.instanceCount=kept.length;
  const material=new T.ShaderMaterial({name:'plume',vertexShader:vertex,fragmentShader:fragment.replace('// Two sizes',helper+'// Two sizes'),
    uniforms:{...env.uniforms,wind:{value:new T.Vector3(-.86,.10,.34)}},
    transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
    defines:{...(low?{MOBILE:1}:{}),...(env.uniforms.clouds&&!low?{CLOUDSCAPE:1}:{})}});
  const mesh=new T.Mesh(g,material);
  mesh.name='steam and smoke';mesh.frustumCulled=false;mesh.renderOrder=2;root.add(mesh);
  return mesh;
}
