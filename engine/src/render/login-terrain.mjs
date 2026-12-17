import {airlight,marineLayer} from './airlight.mjs';
import * as T from 'three';
import {seeded} from '../engine/space.mjs';
import {Batch} from './geometry.mjs';
import {shadowVertexHeader,shadowVertex,shadowFragment} from './lighting.mjs';
import {spillUniforms,spillShader} from './optics.mjs';
import {surfaceFilter} from './surface-filter.mjs';

const outcropColors={basalt:[0x344c57,0x57717a,0x789495],shale:[0x6b615c,0x9e8577,0xb49b83],
  levee:[0x3c625f,0x65827b,0x9baca0],slag:[0x554747,0x896657,0xad8772]};
export const isOutcrop=box=>Object.hasOwn(outcropColors,box.kind);

export const rockMaterial=new T.ShaderMaterial({
  lights:true,uniforms:{...T.UniformsUtils.clone(T.UniformsLib.lights),marineLayer,...spillUniforms},
  vertexShader:[shadowVertexHeader,`attribute vec3 tint;varying vec3 ink;varying vec3 P;varying vec3 N;
    void main(){`,shadowVertex,`ink=tint;P=worldPosition.xyz;N=normalize(mat3(modelMatrix)*normal);
    gl_Position=projectionMatrix*mvPosition;}`].join('\n'),
  fragmentShader:[shadowFragment,spillShader,airlight,surfaceFilter,`varying vec3 ink;varying vec3 P;varying vec3 N;
    float hash(vec2 p){return fract(sin(dot(mod(p,357.),vec2(13.52,71.63)))*4319.64);}
    float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
      return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
    void main(){
      vec3 n=normalize(N),v=normalize(cameraPosition-P),sun=normalize(vec3(-.69,.81,-.55));
      float large=noise(P.xz*.037+P.y*.011),grain=noise(vec2(P.x*.74+P.z*.47,P.y*.79+P.z*.16));
      float bed=P.y*.27+large*.92+noise(P.xz*.12)*.25;
      float side=1.-abs(n.y),seam=paintPulse(bed-.045,.09);
      float planes=.83+.17*smoothstep(.38,.56,large)+.075*smoothstep(.64,.76,grain);
      vec2 grainPlane=vec2(abs(n.x)>.55?P.z:P.x,P.y);
      float fissure=grainPlane.x*.072+grainPlane.y*.031+.65*noise(grainPlane*.062);
      float fault=paintPulse(fissure-.5,.060)*smoothstep(.34,.60,noise(grainPlane*.14));
      float rough=.74+.39*noise(grainPlane*.15)+.13*grain;
      vec3 rock=ink*planes*rough*(1.-side*(.30*seam+.35*fault));
      rock+=vec3(.033,.029,.022)*smoothstep(.58,.77,noise(grainPlane*.23+3.8))*(.55+.45*n.y);
      float lit=dot(n,sun),shadow=getShadowMask();
      rock*=mix(vec3(.57,.67,.74),vec3(1.22,1.09,.95),clamp(.18+shadow*(.50*smoothstep(-.18,.04,lit)+.32*smoothstep(.50,.62,lit)),0.,1.));
      rock+=.045*pow(1.-abs(dot(n,v)),3.)*vec3(.60,.78,.82);
      rock+=reflectedPulse(P,n,v,ink,.10);
      float fog=fogDepth(cameraPosition,P,.00107,30.);
      gl_FragColor=vec4(mix(rock,mix(vec3(.36,.44,.46),seaScatter(normalize(P-cameraPosition)),marineLayer),min(.94,fog)),1.);
      #include <colorspace_fragment>
    }`].join('\n'),
});

function facet(b,a,c,d,color){
  const ax=c[0]-a[0],ay=c[1]-a[1],az=c[2]-a[2],bx=d[0]-a[0],by=d[1]-a[1],bz=d[2]-a[2];
  const nx=ay*bz-az*by,ny=az*bx-ax*bz,nz=ax*by-ay*bx,len=Math.hypot(nx,ny,nz)||1;
  for(const p of [a,c,d])b.vertex(...p,nx/len,ny/len,nz/len,color,0);
}
export function outcrop(b,box){
  if(box.volumes){
    for(const v of box.volumes)outcrop(b,{...v,id:box.id+'/'+v.part,kind:box.kind});
    return;
  }
  const {x,z,w,d,h}=box;
  if(box.part==='crown'){
    const w2=w*.5,d2=d*.5,lo=box.crownBase,palette=outcropColors[box.kind].map(c=>new T.Color(c));
    const toe=[[x-w2*.84,lo,z-d2*.78],[x+w2*.36,lo,z-d2],[x+w2,lo,z-d2*.47],[x+w2*.79,lo,z+d2*.63],[x+w2*.12,lo,z+d2],[x-w2*.94,lo,z+d2*.48]];
    const ridge=[x-w2*.27,h,z-d2*.39],notch=[x+w2*.25,lo+(h-lo)*.61,z+d2*.29];
    for(let i=0;i<toe.length;i++)facet(b,toe[i],i<3?ridge:notch,toe[(i+1)%toe.length],palette[i%3]);
    facet(b,toe[0],notch,ridge,palette[1]);facet(b,toe[3],ridge,notch,palette[2]);return;
  }
  const seed=Array.from(box.id).reduce((sum,ch)=>Math.imul(sum,31)+ch.charCodeAt(0)|0,13),rng=seeded(seed);
  const palette=outcropColors[box.kind].map(c=>new T.Color(c));
  // Very small clipped corners keep visible ledges and the collision footprint coincident at hull scale.
  const layered=/^(toe|stratum)-/.test(box.part??'');
  const bevel=layered?Math.min(3.7,w*.20,d*.16):Math.min(2.25,w*.054,d*.054);
  const x0=x-w/2,x1=x+w/2,z0=z-d/2,z1=z+d/2;
  const corners=[[x0+bevel,z0],[x1-bevel,z0],[x1,z0+bevel],[x1,z1-bevel],
    [x1-bevel,z1],[x0+bevel,z1],[x0,z1-bevel],[x0,z0+bevel]];
  const outline=[];
  for(let j=0;j<corners.length;j++){
    const a=corners[j],c=corners[(j+1)%corners.length],count=Math.max(1,Math.ceil(Math.hypot(c[0]-a[0],c[1]-a[1])/27));
    for(let i=0;i<count;i++)outline.push([a[0]+(c[0]-a[0])*i/count,a[1]+(c[1]-a[1])*i/count]);
  }
  const layers=[0,.30,.57,.82,1].map((t,k)=>outline.map(([ox,oz])=>{
    const rim=k===0||k===4,inset=layered?(.13+t*t*Math.min(2.1,w*.10)+Math.sin(Math.PI*t)*rng()*.91):rim?.08:rng()*.82;
    const shift=rim ? 0 : (rng()-.5)*Math.min(2.8,h*.06);
    return [ox+Math.sign(x-ox)*inset,h*t+shift,oz+Math.sign(z-oz)*inset];
  }));
  for(let level=1;level<layers.length;level++){
    const lo=layers[level-1],hi=layers[level];
    for(let j=0;j<lo.length;j++){
      const next=(j+1)%lo.length,[xx,yy,zz]=hi[j];
      const striation=.45+.16*Math.sin(xx*.035+zz*.029+yy*.064)+.12*Math.sin(zz*.017-xx*.013+yy*.081);
      const col=palette[0].clone().lerp(palette[1],striation);
      facet(b,lo[j],hi[j],lo[next],col);facet(b,lo[next],hi[j],hi[next],col);
    }
  }
  const top=layers.at(-1);
  for(let j=0;j<top.length;j++)facet(b,[x,h,z],top[(j+1)%top.length],top[j],palette[2]);
}
const dark=0x304551,blue=0x82dded,amber=0xffad55,metal=0x80939a,cream=0xc8cbb7;
export function civilWorks(b,o){
  const {x,z,w,d,h}=o;
  if(o.kind==='viaduct'){
    // End the dark body below the fascia and separate the outer truss faces.
    const y=o.bottom,t=h-y-.92;
    b.part('box',x,y+t*.5,z,w,t,d,dark);
    b.part('box',x,h-.46,z,w,.92,d,metal);
    for(const side of [-1,1]){
      const face=z+side*(d*.5+.12);
      for(let xx=x-w*.5+2;xx<x+w*.5-10;xx+=13){
        b.link([xx,y+.7,face],[xx+6,h-.92,face],.66,cream);
        b.link([xx+6,h-.92,face+side*.12],[xx+12,y+.7,face+side*.12],.66,metal);
        b.part('box',xx+5,y+.72,face+side*.28,3.9,.37,.22,amber,0,0,0,.72);
      }
      b.part('box',x,h+.07,z+side*d*.43,w-.8,.15,.35,cream);
    }
    for(let xx=x-w*.5+8;xx<x+w*.5;xx+=16)b.part('box',xx,y-.10,z,.41,.16,d-.4,metal);
    return true;
  }
  if(o.kind==='shelf'||o.kind==='abutment'){
    b.part('box',x,h*.5,z,w,h,d,metal);
    for(const side of [-1,1]){
      b.part('box',x,h*.31,z+side*d*.493,w*.96,h*.42,d*.025,dark);
      b.part('box',x+side*w*.492,h*.30,z,w*.024,h*.40,d*.95,dark);
      for(let i=-2;i<=2;i++)b.part('box',x+i*w*.207,h*.41,z+side*d*.496,.7,h*.68,.45,cream);
      b.part('box',x,h-.09,z+side*d*.45,w*.92,.32,.46,amber,0,0,0,.48);
    }
    return true;
  }
  if(o.kind==='instrument'){
    b.part('box',x,h*.50,z,w*.80,h,d*.80,dark);
    for(const s of [-1,1]){
      b.part('box',x+s*w*.46,h*.48,z,w*.08,h*.91,d*.91,metal);
      b.part('box',x,h*.66,z+s*d*.43,w*.61,h*.41,.32,blue,0,0,0,.82);
    }
    b.part('plate',x,h-.47,z,w,.94,d,cream);
    return true;
  }
  return false;
}

export function addFieldObjects(root,stage){
  const props=[];
  for(const wave of stage.waves){
    const t=wave.task;if(!t)continue;
    const lod=new T.LOD(),parts=new T.Group(),base=new Batch('structure'),payload=new Batch('structure');
    lod.name='fieldwork-station';lod.position.set(t.x,t.height,t.z);lod.addLevel(parts,0);lod.addLevel(new T.Group(),680,.08);root.add(lod);
    if(t.kind==='recover'){
      base.part('plate',0,.24,0,6.2,.5,4.8,dark);
      for(const s of [-1,1])base.part('box',s*2.52,.47,0,.25,.5,4.2,metal);
      payload.part('plate',0,1.07,0,3.35,1.72,2.5,0xc38246);
      for(const s of [-1,1]){
        payload.part('box',s*.99,1.16,0,.33,1.84,2.54,dark);
        payload.part('box',s*1.4,1.27,1.17,.31,1.03,.17,amber,0,0,0,1);
      }
      payload.part('box',0,1.99,0,1.32,.16,.75,cream);
      payload.part('box',0,1.04,1.24,1.28,.53,.16,amber,0,0,0,.82);
    }else{
      for(let i=0;i<4;i++){
        const theta=i*Math.PI/2,sx=Math.sin(theta),sz=Math.cos(theta);
        base.part('box',sx*4.7,.25,sz*4.7,1.7,.42,.54,metal,0,theta);
        base.part('box',sx*4.7,.53,sz*4.7,1.24,.15,.32,blue,0,theta,0,1);
      }
      payload.part('ring',0,2.3,0,5.2,5.2,4.0,blue,0,0,0,.85);
      payload.part('ring',0,2.3,0,3.7,3.7,2.4,cream,0,Math.PI/2,0,.63);
      payload.part('ball',0,2.3,0,.92,.92,.92,blue,0,0,0,1);
    }
    base.mesh(parts).name='fieldwork-foundation';
    const signal=payload.mesh(parts);
    signal.name='field-object-'+wave.id;
    signal.userData.recoverable=t.kind==='recover';
    props.push({id:wave.id,t,signal});
  }
  root.userData.updateFieldObjects=run=>{
    root.userData.updateWater?.(run);
    for(const p of props){
      p.signal.visible=!run.completedTasks.has(p.id)&&(p.t.signalVisible?.(run)??true);
      if(p.signal.visible&&p.t.kind==='scan')p.signal.rotation.y=run.time*(run.task===p.t?1.2:.32);
    }
  };
}
