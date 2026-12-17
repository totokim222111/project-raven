// Two shorelines beyond the flight perimeter. The high and low index lists
// share every crest vertex, so a load change never cuts a hole in the horizon.
import * as T from 'three';
const tau=Math.PI*2;
const vs=/*glsl*/`
varying vec2 rockUV;
varying vec3 point, norm;
void main(){
  point=position;norm=normal;rockUV=uv;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`;
const fs=/*glsl*/`
uniform vec3 air,skyLight,waterLight,sunDir;
uniform float detail,ice,time,fog;
uniform sampler2D field;
varying vec2 rockUV;
varying vec3 point, norm;
void main(){
  vec3 d=normalize(point-cameraPosition);
  float sun=pow(max(0.,dot(sunDir,d)),12.);
  vec3 cliff=texture2D(field,rockUV).rgb;
  float vein=cliff.g-.5,chip=cliff.r-.5;
  #ifndef SMALL
  if(detail>.5){
    vec3 scale=texture2D(field,rockUV*vec2(5.,3.6)+chip*.04).rgb;
    vec3 transverse=texture2D(field,point.zy*vec2(.021,.035)+vein*.05).rgb;
    chip+=.44*(scale.g-.5)+.53*(transverse.r-.5);
    vein+=.57*(scale.r-.5)+.42*(transverse.g-.5);
  }
  #endif
  vec3 n=normalize(norm+vec3(vein,.86*chip,-chip)*.67);
  float slope=clamp(n.y,0.,1.);
  float snow=ice*smoothstep(.36,.65,slope+.45*chip+.18*vein+point.y*.0022)
    *smoothstep(8.,59.,point.y+chip*48.);
  float side=clamp(.44+.68*dot(n,sunDir),.0,1.);
  vec3 rock=(skyLight*.12+waterLight*(.035+.23*side*side))*(.82+chip*.53+vein*.29);
  vec3 wind=skyLight*vec3(.48,.53,.62)+waterLight*(.18+.93*side);
  vec3 stone=mix(rock,wind,snow);
  float dist=length(point-cameraPosition);
  float shelf=1.-smoothstep(-12.,75.+ice*43.,point.y+chip*34.+vein*20.);
  float cloud=texture2D(field,point.xz*.0033+vec2(time*.00074,.13)).r;
  float haze=1.-exp(-dist*fog*(.34+.26*shelf));
  haze=clamp(haze+shelf*(.20+.38*cloud),.0,1.);
  vec3 mist=air*1.19+waterLight*.72*sun;
  gl_FragColor=vec4(mix(stone,mist,haze)+waterLight*sun*.13,1.);
  #include <colorspace_fragment>
}`;

function relief(seed,samples,low,ice,radius){
  const positions=[],coords=[],full=[],lean=[];
  // Continuous noise in turns. Integer periods close the join even when
  // the camera is behind the approach and facing back out to sea.
  const noise=(turn,period,salt)=>{
    const i=turn*period,base=Math.floor(i),t=i-base;
    const rand=j=>{
      let x=Math.imul(((j%period+period)%period)+salt*149+seed,0x45d9f3b);
      x=Math.imul(x^(x>>>16),0x45d9f3b);
      return ((x^(x>>>16))>>>0)/4294967296;
    };
    const a=rand(base);
    return a+(rand(base+1)-a)*t*t*(3-2*t);
  };
  const rows=low?4:8;
  for(let layer=0;layer<2;layer++){
    const offset=positions.length/3;
    for(let i=0;i<=samples;i++){
      const u=(i%samples)/samples,angle=tau*u,salt=layer*17;
      const f=(n,s)=>noise(u,n,salt+s);
      const tooth=(n,s)=>1-Math.abs(2*f(n,s)-1);
      const shoulders=.22+.78*Math.min(1,Math.abs(Math.sin(angle*1.5+layer*.071))*1.73);
      const summit=.12+.49*f(11,1)+.31*tooth(27,3)+.18*tooth(85,4)+.09*f(137,5);
      const peaks=ice?(.21+shoulders*.85)*summit:(.33+.72*f(5,6))*summit;
      const h=peaks*(layer?(ice?205:112):(ice?107:56))-(ice?0:10);
      const base=radius+layer*97+21*f(9,10);
      const fold=24*tooth(49,8)+14*f(16,9)+7*f(119,4);
      for(let j=0;j<=rows;j++){
        const s=j/rows;
        const r=base+s*s*58+fold*(.3+.7*s)+s*(1-s)*22*noise(u,63,30+j*8/rows);
        const y=-19+(h+19)*s+(s*(1-s))*(noise(u,77,49+j*8/rows)-.5)*34;
        positions.push(Math.sin(angle)*r,y,-Math.cos(angle)*r);
        // Follow the arc around the inlet. A planar projection stretches
        // snow into horizontal stripes where a cliff turns parallel to it.
        coords.push((i/samples)*(layer?20:15),y*.0105+(r-base)*.0026+Math.sin(angle*7)*.072);
      }
    }
    const strip=(out,stride)=>{
      for(let i=0;i<samples;i++){
        const a=offset+i*(rows+1),b=a+rows+1;
        for(let j=0;j<rows;j+=stride){
          out.push(a+j,b+j,a+j+stride,b+j,b+j+stride,a+j+stride);
        }
      }
    };
    strip(full,1);strip(lean,rows/2);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(coords,2));
  g.setIndex(full);g.computeVertexNormals();
  const normals=g.attributes.normal,first=new T.Vector3(),last=new T.Vector3();
  for(let layer=0;layer<2;layer++)for(let j=0;j<=rows;j++){
    const a=layer*(samples+1)*(rows+1)+j,b=a+samples*(rows+1);
    first.fromBufferAttribute(normals,a).add(last.fromBufferAttribute(normals,b)).normalize();
    normals.setXYZ(a,first.x,first.y,first.z);normals.setXYZ(b,first.x,first.y,first.z);
  }
  g.setIndex(full.concat(lean));g.setDrawRange(0,full.length);
  return {g,fine:full.length,coarse:lean.length};
}

export function coastalRange(root,env,stage,low){
  if(stage.episode<9)return null;
  const {x,z}=stage.berth.limits;
  const ice=stage.episode>=16&&stage.episode<=18;
  const {g,fine,coarse}=relief(stage.episode*97,low?160:384,low,ice,Math.max(204,Math.hypot(x,z)+23));
  const detail={value:low?0:1};
  const uniforms={...env.uniforms,ice:{value:ice?1:0},detail};
  const m=new T.ShaderMaterial({vertexShader:vs,fragmentShader:fs,uniforms,defines:low?{SMALL:1}:{}});
  const range=new T.Mesh(g,m);
  range.name='outer coastline';range.renderOrder=1;
  root.add(range);
  let reduced=false;
  return view=>{
    const xr=view?.renderer?.xr?.isPresenting;
    const trim=xr?(view.xrGovernor?.relief??0)>0:(view?.governor?.tier??3)<2;
    detail.value=low||trim||xr?0:1;
    if(trim===reduced)return;
    reduced=trim;
    g.setDrawRange(trim?fine:0,trim?coarse:fine);
  };
}
