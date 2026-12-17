import * as T from 'three';
import {nodes} from './worm-layout.mjs';
import {ratio} from './sounder.mjs';

// Flexible inner pressure shell. The armour is rigid, the ribbed sleeve
// bridges its outside bend and telescopes into the inside of the turn.
export function couplers(root,low){
  const sides=low?16:32,rings=low?4:6,stride=sides+1,links=nodes.length-1;
  const count=links*rings*stride,g=new T.BufferGeometry(),p=new T.BufferAttribute(new Float32Array(count*3),3);
  const uv=new T.BufferAttribute(new Float32Array(count*2),2),index=[];
  const sin=[],cos=[];
  for(let k=0;k<=sides;k++){sin.push(Math.sin(k/sides*Math.PI*2));cos.push(Math.cos(k/sides*Math.PI*2));}
  for(let i=0;i<links;i++)for(let j=0;j<rings;j++)for(let k=0;k<=sides;k++){
    const a=(i*rings+j)*stride+k;
    uv.setXY(a,k/sides,i+j/(rings-1));
    if(j&&k)index.push(a-1,a-stride,a,a-1,a-1-stride,a-stride);
  }
  g.setIndex(index);g.setAttribute('position',p.setUsage(T.DynamicDrawUsage));g.setAttribute('uv',uv);
  const mat=new T.ShaderMaterial({
    uniforms:{clock:{value:0}},side:T.DoubleSide,
    vertexShader:`varying vec2 lane; varying vec3 world;
    void main(){world=position;lane=uv;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 lane; varying vec3 world; uniform float clock;
    void main(){
      vec3 n=normalize(cross(dFdx(world),dFdy(world)));
      float light=max(0.,dot(n,vec3(.6,.55,-.58)));
      float corrugation=smoothstep(.15,.48,abs(fract(lane.y*9.)-.5));
      float spline=abs(fract(lane.x*19.)-.5);
      float duct=smoothstep(.31,.39,spline);
      float run=smoothstep(.39,.49,abs(fract(lane.y*.21-clock*.63)-.5));
      vec3 steel=mix(vec3(.031,.021,.035),vec3(.27,.155,.101),light);
      steel*=.63+.68*corrugation+.19*duct;
      steel+=vec3(.99,.22,.045)*duct*run*smoothstep(.29,.46,spline)*.62;
      gl_FragColor=vec4(mix(steel,vec3(.235,.129,.154),smoothstep(315.,1150.,distance(world,cameraPosition))*.74),1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`
  });
  const mesh=new T.Mesh(g,mat);
  mesh.name='C-03 · telescoping seals';mesh.frustumCulled=false;root.add(mesh);
  function edge(node,k,axis){
    return node.c[axis]+node.r*(node.up[axis]*cos[k]+node.side[axis]*sin[k])*(node.film?.75:.78);
  }
  return (frames,t,visible)=>{
    mesh.visible=visible;
    if(!visible)return;
    mat.uniforms.clock.value=t;
    let at=0;
    for(let i=0;i<links;i++){
      const a=frames[i],b=frames[i+1];
      for(let j=0;j<rings;j++){
        const q=j/(rings-1),m=q*ratio,l=ratio-m;
        for(let k=0;k<=sides;k++){
          p.setXYZ(at++,l*edge(a,k,'x')+m*edge(b,k,'x'),l*edge(a,k,'y')+m*edge(b,k,'y'),l*edge(a,k,'z')+m*edge(b,k,'z'));
        }
      }
    }
    p.needsUpdate=true;
  };
}

