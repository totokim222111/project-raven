// Pools of light under the harbour's lamps.
// Worked out once per chapter from where the lamps hang and what stands between them and the floor, then read with
// one texture lookup by the deck, the walls and every machine. No real-time light is added to the scene.
import * as T from 'three';
import {pace} from './frame-budget.mjs';

export const chartWidth=320;
// Lamp heights are stored in the fourth channel between these two.
const LOW=-8,TALL=56;
const ramp=(a,b,x)=>{x=Math.min(1,Math.max(0,(x-a)/(b-a)));return x*x*(3-2*x);};

/** Heights of everything that rises from the floor. Roofs, gantries and cables hang free and are left out. */
export async function standing(solids,W,L,length,offset){
  const cx=chartWidth/W,cz=length/L,ground=new Float32Array(W*L);
  const list=[...(solids??[])].filter(s=>s&&(s.shape??'box')!=='tilt'&&s.shape!=='shell'&&s.h>.45&&(s.bottom??0)<34&&
    (s.shape==='cyl'?s.r>.35:Math.min(s.w,s.d)>.45)).sort((a,b)=>(a.bottom??0)-(b.bottom??0));
  for(const s of list){
    await pace();
    const yaw=s.shape==='cyl'?0:s.yaw??0,c=Math.cos(yaw),n=Math.sin(yaw),hx=s.shape==='cyl'?s.r:s.w/2,hz=s.shape==='cyl'?s.r:s.d/2;
    const ex=Math.abs(c)*hx+Math.abs(n)*hz,ez=Math.abs(n)*hx+Math.abs(c)*hz,bottom=(s.bottom??0)-.8;
    const i0=Math.max(0,Math.ceil((s.x-ex+chartWidth/2)/cx-.5)),i1=Math.min(W-1,Math.floor((s.x+ex+chartWidth/2)/cx-.5));
    const j0=Math.max(0,Math.ceil((s.z-ez+offset+length/2)/cz-.5)),j1=Math.min(L-1,Math.floor((s.z+ez+offset+length/2)/cz-.5));
    for(let j=j0;j<=j1;j++){
      const dz=(j+.5)*cz-length/2-offset-s.z;
      for(let i=i0;i<=i1;i++){
        const dx=(i+.5)*cx-chartWidth/2-s.x,k=j*W+i;
        if(s.shape==='cyl'?dx*dx+dz*dz>hx*hx:Math.abs(dx*c-dz*n)>hx||Math.abs(dx*n+dz*c)>hz)continue;
        if(bottom<=ground[k]&&s.h>ground[k])ground[k]=s.h;
      }
    }
  }
  return ground;
}

/** lamps: eight numbers each, see Lenses.field(). Returns RGBA bytes: square root of the light, height of its lamps. */
export async function poolsOfLight({lamps,solids,length=320,offset=0,low=false}){
  const W=low?256:512,L=Math.max(64,Math.round(W*length/chartWidth)),cx=chartWidth/W,cz=length/L;
  const ground=await standing(solids,W,L,length,offset);
  const light=new Float32Array(W*L*4),{data,count}=lamps;
  const at=(x,z)=>{
    const i=Math.floor((x+chartWidth/2)/cx),j=Math.floor((z+offset+length/2)/cz);
    return i<0||j<0||i>=W||j>=L?0:ground[j*W+i];
  };
  for(let n=0;n<count;n++){
    await pace();
    const o=n*8,x=data[o],y=data[o+1],z=data[o+2],r=data[o+3],g=data[o+4],b=data[o+5],size=data[o+6];
    if(data[o+7]>0||y>TALL)continue;
    // The lamp hangs on something. Its light falls to the lowest floor around it.
    let floor=1e9;
    for(const [dx,dz] of [[0,0],[2.4,0],[-2.4,0],[0,2.4],[0,-2.4]])floor=Math.min(floor,at(x+dx,z+dz));
    const lift=y-floor;if(lift<.12)continue;
    // Red obstruction lights warn, they do not illuminate. Small bollards only mark an edge.
    const beacon=g<r*.25&&b<r*.25,flood=.07+.93*ramp(1.2,9,lift),power=Math.min(3.5,size)**2*flood*(beacon?.012:1)*104,rise=lift+.9;
    const reach=Math.min(44,Math.sqrt(Math.max(0,rise*Math.sqrt(power/.03)-rise*rise)));
    if(reach<1.5)continue;
    const i0=Math.max(0,Math.floor((x-reach+chartWidth/2)/cx)),i1=Math.min(W-1,Math.ceil((x+reach+chartWidth/2)/cx));
    const j0=Math.max(0,Math.floor((z-reach+offset+length/2)/cz)),j1=Math.min(L-1,Math.ceil((z+reach+offset+length/2)/cz));
    for(let j=j0;j<=j1;j++){
      const pz=(j+.5)*cz-length/2-offset,dz=z-pz;
      for(let i=i0;i<=i1;i++){
        const px=(i+.5)*cx-chartWidth/2,dx=x-px,d2=dx*dx+dz*dz;
        if(d2>reach*reach)continue;
        const k=j*W+i,own=ground[k],dy=y-own;
        if(dy<.1)continue;
        const h=dy+.9,window=1-d2/(reach*reach);
        // A shade above the bulb: the light falls in a cone, brightest straight below.
        // A roof or a ledge right under a lamp meant for the yard gets only what a lamp at that height would give.
        let e=power*h*h/((d2+h*h)*(d2+h*h))*window*window*Math.min(1,(.07+.93*ramp(1.2,9,dy))/flood);
        if(e<.002)continue;
        const far=Math.sqrt(d2),steps=Math.min(18,Math.ceil(far/(cx*1.5)));
        let blocked=0;
        for(let q=1;q<steps&&blocked<1;q++){
          const t=q/steps;if(far*(1-t)<1.7)break;
          const over=at(px+dx*t,pz+dz*t)-(own+.25+dy*t);
          // Shadows soften with the distance from what casts them.
          if(over>0)blocked=Math.max(blocked,Math.min(1,over/(.25+.10*far*t)));
        }
        e*=1-blocked;if(e<.002)continue;
        const m=k*4,weight=e*(r*.4+g*.5+b*.1);
        light[m]+=e*r;light[m+1]+=e*g;light[m+2]+=e*b;light[m+3]+=weight*y;
      }
    }
  }
  const out=new Uint8Array(W*L*4);
  const read=(i,j,c)=>light[4*(Math.min(L-1,Math.max(0,j))*W+Math.min(W-1,Math.max(0,i)))+c];
  for(let j=0;j<L;j++){
    if(!(j&15))await pace();
    for(let i=0;i<W;i++){
      const s=[0,0,0,0];
      for(let c=0;c<4;c++)s[c]=read(i,j,c)*.36+(read(i-1,j,c)+read(i+1,j,c)+read(i,j-1,c)+read(i,j+1,c))*.12+
        (read(i-1,j-1,c)+read(i+1,j-1,c)+read(i-1,j+1,c)+read(i+1,j+1,c))*.04;
      const k=4*(j*W+i),sum=s[0]*.4+s[1]*.5+s[2]*.1;
      for(let c=0;c<3;c++)out[k+c]=Math.round(255*Math.sqrt(Math.min(4,s[c]/(1+s[c]*.42))/4));
      out[k+3]=Math.round(255*Math.min(1,Math.max(0,((sum>1e-5?s[3]/sum:6)-LOW)/TALL)));
    }
  }
  return {pixels:out,width:W,height:L};
}
export async function lampChart(options){
  const {pixels,width,height}=await poolsOfLight(options);
  const t=new T.DataTexture(pixels,width,height,T.RGBAFormat,T.UnsignedByteType);
  t.name='lamp pools';t.minFilter=t.magFilter=T.LinearFilter;t.generateMipmaps=false;t.flipY=false;t.needsUpdate=true;
  return t;
}

// p: where. n: the way it faces. spread: how far out to look for the light a face receives.
export const lampShader=/*glsl*/`
vec3 lampPool(sampler2D chart,vec2 span,vec3 p,vec3 n,float spread){
  vec2 q=(p.xz+n.xz*spread+vec2(0.,span.x))/vec2(${chartWidth}.,span.y)+.5;
  vec4 c=texture2D(chart,q);
  float high=c.a*${TALL}.+(${LOW}.);
  vec2 rim=smoothstep(vec2(.5),vec2(.47),abs(q-.5));
  // The floor value grows as a wall or a machine rises towards the lamp, and ends above it.
  float climb=1.+.9*smoothstep(0.,1.,p.y/max(1.,high)),above=smoothstep(-3.2,.5,high-p.y);
  float face=n.y>0.?mix(.62,1.,n.y):mix(.62,.10,-n.y);
  return 4.*c.rgb*c.rgb*climb*above*face*rim.x*rim.y;
}
`;
