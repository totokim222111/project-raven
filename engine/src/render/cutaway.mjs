// The chase camera keeps its place when a wall comes between it and the machine: the part of that wall nearer than the
// machine is left out of the picture. Desktop only. A headset sits in the cockpit and never needs it, and a world
// without these uniforms keeps the folding arm (camera-boom.mjs).
import * as T from 'three';
import {forSolidsAlong,solidEntry} from '../engine/space.mjs';
export const OPENINGS=6;
export const cutUniforms={
  cutBoxes:{value:Array.from({length:OPENINGS},()=>new T.Matrix4().makeScale(0,0,0))},
  cutPlane:{value:new T.Vector4()},cutLine:{value:new T.Vector4()},cutOn:{value:0},cutSteps:{value:1}
};
// How the lens sees steel: the height of one pixel of the picture on a glass of height 2 (tide-surface.mjs, wires).
export const lensUniforms={hair:{value:2/1080}};
export const cutChunk=/*glsl*/`
uniform mat4 cutBoxes[${OPENINGS}];
uniform vec4 cutPlane,cutLine;
uniform float cutOn,cutSteps;
float cutaway(vec3 p){
  if(cutOn<.004)return 0.;
  // Positive: nearer to the camera than the machine's back.
  float ahead=dot(cutPlane,vec4(p,1.));
  if(ahead<=0.)return 0.;
  // How far the place lies from the line of sight to the machine.
  vec3 way=cutLine.xyz-cameraPosition,off=p-cameraPosition;
  float t=clamp(dot(off,way)/dot(way,way),0.,1.);
  off-=way*t;off.y*=.60;
  float d=length(off),reach=mix(.95,2.15,t);
  // In front of the machine a wall is gone at once. Away from it the wall ends within two metres: short enough that
  // it never stands there as a veil of dots, long enough that no girder ends in a cut edge.
  float gone=smoothstep(0.,mix(.3,1.9,smoothstep(reach,reach*3.,d)),ahead);
  // Poles, braces and rails: only the stretch in front of the machine, whatever else the lattice holds.
  float open=cutLine.w*(1.-smoothstep(reach*.85,reach*1.9,d));
  for(int i=0;i<${OPENINGS};i++){
    vec4 q=cutBoxes[i]*vec4(p,1.);
    if(q.w<=0.)continue;
    float m=max(abs(q.x),max(abs(q.y),abs(q.z)));
    if(m<1.)open=max(open,(1.-smoothstep(.9,1.,m))*smoothstep(0.,1.,(q.w*q.w*54.-d)/7.));
  }
  // Either there or not there: half of a wall is worse than none.
  return smoothstep(.30,.70,open*gone);
}`;
// Samples of a multisampled picture are left out one by one (alpha to coverage); a plain picture drops whole points.
export const cutTest=/*glsl*/`float cover=1.;{float open=cutaway(wp);if(open>0.){
    cover=floor((1.-open)*cutSteps+fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))))/cutSteps;
    if(cover<=0.)discard;}}`;

// The volume of a collider, a little larger so that what is bolted to the wall goes with it, and taller for the roof gear.
const SIDE=1.15,UP=2.6;
export function openingBox(r,weight,out){
  let x=[1,0,0],y=[0,1,0],z=[0,0,1],cx=r.x,cy,cz=r.z,hx,hy,hz;
  if(r.form===1||r.form===3){
    // Columns of the box's turn are its own axes seen from the world.
    x=[r.ax[0],r.ay[0],r.az[0]];y=[r.ax[1],r.ay[1],r.az[1]];z=[r.ax[2],r.ay[2],r.az[2]];
    cy=r.y;[hx,hy,hz]=r.e;hx+=SIDE;hy+=SIDE;hz+=SIDE;
  }else{
    x=[r.c,0,-r.s];z=[r.s,0,r.c];
    const low=r.hasBottom?r.bottom-SIDE:Math.min(r.bottom,-1)-40,top=r.h+UP;
    cy=(low+top)/2;hy=(top-low)/2;hx=r.hx+SIDE;hz=r.hz+SIDE;
  }
  const row=(v,h)=>[v[0]/h,v[1]/h,v[2]/h,-(v[0]*cx+v[1]*cy+v[2]*cz)/h];
  return out.set(...row(x,hx),...row(y,hy),...row(z,hz),0,0,0,weight);
}
/** What the machine stands on is never opened, however the camera is turned. */
export const underfoot=(r,a)=>r.h<=a.y+1.35;
const p0={x:0,y:0,z:0},p1={x:0,y:0,z:0};
export class Cutaway{
  constructor(){this.items=[];this.line=0;}
  /** Nothing is open in a cut scene, a headset or a mirror; the next chase frame turns it on again. */
  clearView(){cutUniforms.cutOn.value=0;}
  /** After the camera has its final place: find what hides the machine a from it. */
  update(stage,a,camera,dt,snap=false){
    const c=camera.position;for(const o of this.items)o.want=0;
    let slim=0;
    const look=(x,y,z,pad)=>{
      p0.x=c.x;p0.y=c.y;p0.z=c.z;p1.x=x;p1.y=y;p1.z=z;
      forSolidsAlong(stage,p0,p1,pad,r=>{
        if(r.form===2||underfoot(r,a)||solidEntry(p0,p1,r,pad)===Infinity)return;
        // How thick it is on the way tells a wall from a lattice bar.
        const back=solidEntry(p1,p0,r,0),front=solidEntry(p0,p1,r,0),far=Math.hypot(p1.x-p0.x,p1.y-p0.y,p1.z-p0.z);
        const thin=r.form===1||r.form===3?Math.min(...r.e):Math.min(r.hx,r.hz,(r.h-r.bottom)/2);
        if(thin<.85&&(back===Infinity||front===Infinity||(1-back-front)*far<2.6)){slim=1;return;}
        // A turning or sailing part answers with a shared record: keep its source as the name of the opening.
        let o=this.items.find(o=>o.key===r.source);
        if(!o){o={key:r.source,want:0,w:0,box:new T.Matrix4()};this.items.push(o);}
        o.want=1;openingBox(r,1,o.box);
      });
    };
    look(a.x,a.y+2.3,a.z,.75);look(a.x,a.y+4.4,a.z,.6);
    for(const o of this.items)o.w=snap?o.want:o.want>o.w?Math.min(1,o.w+dt*9):Math.max(0,o.w-dt*5);
    for(let i=this.items.length-1;i>=0;i--)if(this.items[i].w<=0&&!this.items[i].want)this.items.splice(i,1);
    this.items.sort((p,q)=>q.w-p.w);
    this.line=snap?slim:slim>this.line?Math.min(1,this.line+dt*9):Math.max(0,this.line-dt*5);
    cutUniforms.cutLine.value.set(a.x,a.y+2.5,a.z,this.line);
    let on=this.line;
    for(let i=0;i<OPENINGS;i++){
      const o=this.items[i],m=cutUniforms.cutBoxes.value[i];
      if(o){m.copy(o.box);m.elements[15]=o.w;on=Math.max(on,o.w);}else m.elements[15]=0;
    }
    // Eye depth of the machine's back, along the view.
    const e=camera.matrixWorld.elements,fx=-e[8],fy=-e[9],fz=-e[10];
    const deep=(a.x-c.x)*fx+(a.y+2.4-c.y)*fy+(a.z-c.z)*fz-.55;
    cutUniforms.cutPlane.value.set(-fx,-fy,-fz,deep+c.x*fx+c.y*fy+c.z*fz);
    cutUniforms.cutOn.value=on;
    return on;
  }
}
