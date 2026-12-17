import * as T from 'three';
import {surfaceFilter} from './surface-filter.mjs';

// Build the ice in the existing sector mesh. Each ledge has a dark fracture face, a lip of
// compressed snow and a broad landing cap. Nothing is drawn in a separate transparent pass.
const cliff = [[-.50,-.26],[-.32,-.48],[.14,-.50],[.47,-.34],[.50,.21],[.29,.48],[-.24,.50],[-.49,.32]];
const blue = [0x2d637b,0x468495,0x72adb8,0x9dcdd0];
const moraine = [0x46585c,0x566565,0x78776d,0x939284];
const green = [0x35777c,0x6b9c94,0x9bb8ae,0xbdc8b5];
// Values above two encode natural ice in the same vertex stream as the other field finishes.
export const iceSurface = surfaceFilter + /* glsl */ `
vec3 iceFractures(vec3 lit,vec3 point,vec3 n){
  vec2 q=vec2(dot(point.xz,vec2(.73,.68)),point.y);
  float angle=sin(dot(point.xz,vec2(.047,.033)))*.44;
  float layer=q.y*.31+q.x*.083+sin(q.x*.29+sin(q.y*.20))*.39;
  float vein=paintPulse(layer-.5,.048);
  float split=q.x*.091+q.y*angle+.10*sin(q.y*.55);
  float edge=paintPulse(split-.5,.060);
  float region=smoothstep(-.38,.68,sin(q.x*.21-q.y*.09)+cos(q.x*.09+q.y*.24));
  float antialias=1.-smoothstep(.16,.70,max(fwidth(layer),fwidth(split)));
  float wall=1.-smoothstep(.42,.94,abs(n.y));
  vec3 chilled=lit*vec3(.83,1.02,1.08)+vec3(.002,.020,.031)*region;
  return mix(lit,chilled+vec3(.10,.26,.32)*(vein*.68+edge*.49)*region*antialias,wall);
}`;
const powder = [0xc1dedf,0xe1efea,0xf5f8ee];
const tint = new T.Color(), ab = new T.Vector3(), ac = new T.Vector3(), normal = new T.Vector3();
// Keep the real footprint, the broken middle shelf and all eight snow-cap vertices in the distance.
// Offsets address the exact wall/cap vertex stream emitted by slab(), including its painted normals.
const bandStride=cliff.length*6;
function distantSlab(levels){
  const out=[];
  for(let j=1;j<levels.length;j++)for(let i=0;i<cliff.length;i++){
    const a=levels[j-1]*bandStride+i*6,b=(levels[j]-1)*bandStride+i*6;
    out.push(a,b+1,a+2,a+2,b+1,b+5);
  }
  for(let i=0;i<cliff.length*3;i++)out.push(7*bandStride+i);
  return out;
}
const distantLedge=distantSlab([0,3,6,7]),distantShard=distantSlab([0,3,7]);
function face(batch,a,b,c,ink,finish,gain=1){
  normal.crossVectors(ab.subVectors(b,a),ac.subVectors(c,a)).normalize();
  tint.setHex(ink).multiplyScalar(gain);batch.activeFinish=finish;
  for(const p of [a,b,c])batch.vertex(p.x,p.y,p.z,normal.x,normal.y,normal.z,tint,0);
}
function slab(batch,x,z,width,depth,height,phase,thaw,satellite){
  const first=batch.pos.length/3;
  const rand=k=>{const f=Math.sin(phase*72.17+k*37.1)*31724.5967;return f-Math.floor(f);};
  const lean=(rand(1)-.5)*.26,slant=(rand(2)-.5)*.34,tilt=(rand(3)-.5)*.35;
  const corner=cliff.map(([u,v],i)=>[u*(.87+.13*rand(10+i)),v*(.88+.12*rand(24+i)),rand(38+i)-.5]);
  const bands=thaw?[0,.23,.38,.53,.67,.85,.92,1]:[0,.16,.32,.55,.64,.84,.91,1];
  const widths=thaw?[1,.97,.83,.89,.76,.74,.77,.61]:[1,.94,.87,.91,.77,.75,.78,.62];
  const azimuth=rand(66)*Math.PI*2,cutX=Math.cos(azimuth),cutZ=Math.sin(azimuth);
  const cutDepth=.2+.52*rand(67),blade=.17+.57*rand(68);
  const rings=bands.map((level,j)=>corner.map(([u,v,w])=>{
    const radius=widths[j];
    const relief=(u*slant+v*tilt+w*.19)*Math.sin(level*Math.PI*.86);
    const along=u*cutX+v*cutZ,across=-u*cutZ+v*cutX;
    const lip=Math.max(0,.46-along)*cutDepth*level*level;
    const shear=across*blade*level*level;
    return new T.Vector3(x+width*(u*radius+lean*level+shear*cutZ),height*(level+relief-lip),
      z+depth*(v*radius+w*.06*level-shear*cutX));
  }));
  const ice=thaw?green:blue;
  const buriedSnow=rand(73)>.5?powder:ice;
  const palettes=thaw?[moraine,moraine,green,moraine,green,ice,powder]:[blue,blue,ice,buriedSnow,blue,ice,powder];
  for(let j=1;j<rings.length;j++){
    const palette=palettes[j-1],snow=palette===powder,stone=palette===moraine;
    for(let i=0;i<cliff.length;i++){
      const k=(i+1)%cliff.length,base=rings[j-1],top=rings[j];
      const pick=Math.min(palette.length-1,Math.floor(rand(i+97)*1.6+(j%3)*.44));
      const speck=.93+.10*rand(i+j*11),coat=snow?.11:stone?.13:2+(thaw?.57:.43);
      face(batch,base[i],top[i],base[k],palette[pick],coat,speck);
      face(batch,base[k],top[i],top[k],palette[pick],coat,speck+.038);
    }
  }
  const cap=rings.at(-1),centre=new T.Vector3(x+lean*width,height,z);
  for(let i=0;i<cliff.length;i++)
    face(batch,cap[i],centre,cap[(i+1)%cliff.length],powder[(i+Math.floor(rand(70)*3))%3],.12);
  batch.fittings?.push({first,last:batch.pos.length/3,x,y:height*.5,z,
    reach:Math.max(150,width*8,depth*8,height*10),distant:satellite?distantShard:distantLedge});
  if(satellite)return;
  // One subsidiary sheet is tilted up against the wall and protrudes at its foot.
  const sign=rand(78)>.5?1:-1;
  slab(batch,x+sign*width*.34,z+depth*(rand(84)-.5)*.24,width*.27,depth*.74,height*(.29+.20*rand(83)),phase+3.35,thaw,true);
}
export function glacierCover(batch,box,style){
  const {x,z,w,d,h}=box,phase=x*.031+z*.057,thaw=style==='thaw';
  slab(batch,x,z,w,d,h,phase,thaw,false);
}
export function surveyStake(batch,x,z,thaw,side){
  const amber=thaw?0xc99151:0xe8863c,metal=0x637981;
  batch.part('round',x,.30,z,1.6,.60,1.6,metal);
  batch.part('box',x,2.24,z,.46,4.2,.46,amber);
  for(const y of [1.5,2.25,3.65])batch.part('box',x,y,z,.49,.24,.49,0xe6ece5);
  batch.part('fin',x+side*.71,3.51,z,1.27,1.25,.41,amber,0,0,-side*.54,.18);
}

