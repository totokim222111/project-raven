// Salt, scale, ochre and signal glass. Metres in world space. Vertex colours are linear.
import * as T from 'three';
import {boardLight} from './court-material.mjs';
import {facade} from './facade.mjs';
import {cloudscape,skyTone,headsUniform} from './cloudscape.mjs';
import {berthFinish,brine,movingShadows} from './quay-skin.mjs';
import {lampShader} from '../render/lamp-chart.mjs';
import {cutUniforms,cutChunk,cutTest,lensUniforms} from '../render/cutaway.mjs';
import {placeUniforms} from '../render/place-light.mjs';
import {fireShaderBy,fireUniforms} from '../render/fire-light.mjs';
const V=()=>new T.Vector3(),a=V(),b=V(),c=V(),u=V(),v=V(),n=V(),p=V(),s=V(),rgb=new T.Color();
const PI=Math.PI;
export function sequence(seed=3105){
  let x=seed>>>0;
  return ()=>{x=Math.imul(x,1664525)+1013904223>>>0;return x/4294967296;};
}
let lookup;
export function fieldMap(){
  if(!lookup){
    lookup=new T.TextureLoader().load(new URL('../../assets/flight/tide/field.png',import.meta.url).href);
    lookup.wrapS=lookup.wrapT=T.RepeatWrapping;lookup.anisotropy=2;
  }
  return lookup;
}
// One indexed draw for an entire rigid subassembly, including its lights. The
// basis accepts a slant and a taper, so the profile survives even on headset.
// Members slimmer than this, and nine times as long as they are thick, are drawn as wires.
const SLIM=.45;
export class Plates{
  constructor(detail=-1){
    this.detail=detail;this.bevels=detail>0?480:58;
    this.vertices=[];this.tex=[];this.normals=[];this.paint=[];this.index=[];
  }
  point(x,y,z,r,g,b,mode,dx,dy,w,h){
    this.vertices.push(x,y,z);this.normals.push(n.x,n.y,n.z);
    this.tex.push(dx,dy,w,h);this.paint.push(r,g,b,mode);
  }
  face(x,y,z,ux,uy,uz,vx,vy,vz,tint,mode=0,taper=1){
    u.set(ux,uy,uz);v.set(vx,vy,vz);n.crossVectors(u,v).normalize();
    const w=u.length(),h=v.length(),i=this.vertices.length/3,{r,g,b}=rgb.set(tint);
    const ax=ux*.5,ay=uy*.5,az=uz*.5;
    const x0=x-vx*.5,y0=y-vy*.5,z0=z-vz*.5,x1=x+vx*.5,y1=y+vy*.5,z1=z+vz*.5;
    this.point(x0-ax,y0-ay,z0-az,r,g,b,mode,0,0,w,h);
    this.point(x0+ax,y0+ay,z0+az,r,g,b,mode,w,0,w,h);
    this.point(x1+ax*taper,y1+ay*taper,z1+az*taper,r,g,b,mode,w,h,w,h);
    this.point(x1-ax*taper,y1-ay*taper,z1-az*taper,r,g,b,mode,0,h,w,h);
    this.index.push(i,i+1,i+2,i,i+2,i+3);return this;
  }
  // A chamfered solid with six flat faces, twelve bevel strips and eight
  // closed corner triangles. Trim inside the surveyed collision envelope.
  // X, Y and Z are full-length local axes, including the girder orientation.
  bevel(x,y,z,X,Y,Z,radius,tint,mode,lean=0,taper=1){
    const axes=[X,Y,Z],size=axes.map(q=>Math.hypot(...q));
    const edge=size.map(v=>.5-radius/v);
    const {r,g,b}=rgb.set(tint);
    const vector=(i,offset,j,d,k,e)=>{
      const w=[0,0,0];w[i]=offset;w[j]=d;w[k]=e;
      const h=w[1];w[0]*=1+(h+.5)*(taper-1);
      return new T.Vector3(x+X[0]*w[0]+Y[0]*h+Z[0]*w[2]+lean*h,
        y+X[1]*w[0]+Y[1]*h+Z[1]*w[2],z+X[2]*w[0]+Y[2]*h+Z[2]*w[2]);
    };
    const normal=new T.Vector3(),ac=new T.Vector3();
    const patch=(corners,axis,sign,w,h,strip=false)=>{
      const start=this.vertices.length/3;
      normal.subVectors(corners[1],corners[0]).cross(ac.subVectors(corners[2],corners[0])).normalize();
      const flip=normal.dot(ac.fromArray(axes[axis]))*sign<0;
      if(flip)normal.negate();
      for(let i=0;i<corners.length;i++){
        const q=corners[i];
        n.copy(normal);
        if(strip){
          // A rolled lip catches a narrow highlight at grazing angles.
          const h=i===0||i===3?axis:(axis+1)%3;
          const tangent=ac.fromArray(axes[h]).normalize();
          n.addScaledVector(tangent,Math.sign(tangent.dot(n))*.37).normalize();
        }
        this.point(q.x,q.y,q.z,r,g,b,mode,i===1||i===2?w:0,i>=2?h:0,w,h);
      }
      for(let j=1;j+1<corners.length;j++)
        this.index.push(start,start+j+(flip?1:0),start+j+(flip?0:1));
    };
    for(let i=0;i<3;i++){
      const j=(i+1)%3,k=(i+2)%3;
      for(const si of [-1,1]){
        const outer=.5*si,near=edge[i]*si;
        const face=(a,b)=>vector(i,outer,j,a*edge[j],k,b*edge[k]);
        // On upright walls, keep the second texture coordinate vertical.
        const vertical=k===1||i===1;
        patch([face(-1,-1),vertical?face(1,-1):face(-1,1),face(1,1),vertical?face(-1,1):face(1,-1)],
          i,si,size[vertical?j:k]-2*radius,size[vertical?k:j]-2*radius);
        for(const sj of [-1,1]){
          const outerJ=.5*sj,innerJ=edge[j]*sj;
          const a=side=>vector(i,outer,j,innerJ,k,side*edge[k]);
          const b=side=>vector(i,near,j,outerJ,k,side*edge[k]);
          patch([a(-1),b(-1),b(1),a(1)],i,si,radius*Math.SQRT2,size[k]-2*radius,true);
          if(i===0)for(const sk of [-1,1])
            patch([a(sk),b(sk),vector(i,near,j,innerJ,k,.5*sk)],i,si,radius,radius);
        }
      }
    }
    return this;
  }
  edgeSize(w,h,d){
    if(this.detail<0||this.bevels<=0)return 0;
    const slim=Math.min(w,h,d),wide=Math.max(w,h,d);
    if(slim<(this.detail?.17:.85)||wide<(this.detail?1.66:6.4))return 0;
    this.bevels--;
    return Math.min(.46,.19*slim,.022*wide+.018);
  }
  box(x,y,z,w,h,d,tint,mode=0,turn=0,lean=0,taper=1){
    const si=Math.sin(turn),co=Math.cos(turn),xx=w*co,zz=-w*si,dx=d*si,dz=d*co;
    const radius=mode<=1&&taper>.38?this.edgeSize(w*Math.min(1,taper),h,d):0;
    if(radius)return this.bevel(x,y,z,[xx,0,zz],[0,h,0],[dx,0,dz],radius,tint,mode,lean,taper);
    if(mode>=0&&mode<=1&&!lean&&taper===1){
      // A post or a rail.
      const long=Math.max(w,h,d);
      if((h===long?Math.max(w,d):w===long?Math.max(h,d):Math.max(w,h))<Math.min(SLIM,long/9)){
        const X=[xx,0,zz],Y=[0,h,0],Z=[dx,0,dz],[C,P,S]=h===long?[Y,X,Z]:w===long?[X,Z,Y]:[Z,Y,X];
        this.wire(x,y,z,...P,...S,...C,tint,mode);
        this.face(x+C[0]*.5,y+C[1]*.5,z+C[2]*.5,...S,...P,tint,mode);
        this.face(x-C[0]*.5,y-C[1]*.5,z-C[2]*.5,...P,...S,tint,mode);
        return this;
      }
    }
    const fh=lean*.5,f=(taper-1)*.5,off=(1+taper)*.25;
    this.face(x+dx*.5,y,z+dz*.5,xx,0,zz,lean,h,0,tint,mode,taper);
    this.face(x-dx*.5,y,z-dz*.5,-xx,0,-zz,lean,h,0,tint,mode,taper);
    this.face(x+xx*off,y,z+zz*off,-dx,0,-dz,lean+xx*f,h,zz*f,tint,mode);
    this.face(x-xx*off,y,z-zz*off,dx,0,dz,lean-xx*f,h,-zz*f,tint,mode);
    this.face(x+fh,y+h*.5,z,xx*taper,0,zz*taper,-dx,0,-dz,tint,mode);
    this.face(x-fh,y-h*.5,z,xx,0,zz,dx,0,dz,tint,mode);
    return this;
  }
  beam(ax,ay,az,bx,by,bz,width,tint,mode=0,depth=width){
    a.set(ax,ay,az);b.set(bx,by,bz);b.sub(a);
    if(b.lengthSq()<1e-6)return this;
    c.copy(b).normalize();
    const ref=Math.abs(c.z)>.9?[1,0,0]:[0,0,1];
    p.set(...ref).cross(c).normalize().multiplyScalar(width);
    s.crossVectors(p,c).normalize().multiplyScalar(depth);
    a.addScaledVector(b,.5);
    const radius=mode<=1?this.edgeSize(width,b.length(),depth):0;
    if(radius)return this.bevel(a.x,a.y,a.z,p.toArray(),b.toArray(),s.toArray(),radius,tint,mode);
    const thick=Math.max(width,depth);
    if(mode>=0&&mode<=1&&thick<Math.min(SLIM,b.length()/9)){
      this.wire(a.x,a.y,a.z,p.x,p.y,p.z,s.x,s.y,s.z,b.x,b.y,b.z,tint,mode);
      if(thick>=.18)for(const m of [1,-1])
        this.face(a.x+b.x*m*.5,a.y+b.y*m*.5,a.z+b.z*m*.5,-p.x*m,-p.y*m,-p.z*m,s.x,s.y,s.z,tint,mode);
      return this;
    }
    for(const m of [1,-1]){
      this.face(a.x+s.x*m*.5,a.y+s.y*m*.5,a.z+s.z*m*.5,p.x*m,p.y*m,p.z*m,b.x,b.y,b.z,tint,mode);
      this.face(a.x-p.x*m*.5,a.y-p.y*m*.5,a.z-p.z*m*.5,s.x*m,s.y*m,s.z*m,b.x,b.y,b.z,tint,mode);
      // A severed girder ends in a solid web. Fine continuous cable
      // segments share end faces and do not need additional geometry.
      if(Math.max(width,depth)>=.18)
        this.face(a.x+b.x*m*.5,a.y+b.y*m*.5,a.z+b.z*m*.5,-p.x*m,-p.y*m,-p.z*m,s.x,s.y,s.z,tint,mode);
    }
    return this;
  }
  // A slim member, a rail or a wire: eight corners and no end plates. Its width is handed on as a negative number. The shader
  // reads from it how far a corner lies from the middle, and from there it never draws the member narrower than the eye can
  // follow. p, s and c: its full width, depth and length as vectors.
  wire(x,y,z,px,py,pz,sx,sy,sz,cx,cy,cz,tint,mode=0){
    if((sy*pz-sz*py)*cx+(sz*px-sx*pz)*cy+(sx*py-sy*px)*cz<0)[px,py,pz,sx,sy,sz]=[sx,sy,sz,px,py,pz];
    const {r,g,b}=rgb.set(tint),k=this.vertices.length/3,R=Math.hypot(px+sx,py+sy,pz+sz)*.5,L=Math.hypot(cx,cy,cz);
    for(let j=0;j<4;j++){
      const e=j===0||j===3?.5:-.5,f=j<2?.5:-.5,qx=px*f+sx*e,qy=py*f+sy*e,qz=pz*f+sz*e;
      n.set(qx/R,qy/R,qz/R);
      for(const h of [-.5,.5])this.point(x+qx+cx*h,y+qy+cy*h,z+qz+cz*h,r,g,b,mode,(j&1)*R*Math.SQRT2,(h+.5)*L,-2*R,L);
      const i=k+2*j,o=k+2*((j+1)%4);
      this.index.push(i,o,o+1,i,o+1,i+1);
    }
    return this;
  }
  line(ax,ay,az,bx,by,bz,width,sag,tint,steps=12){
    if(width>=.3)return this.rope(ax,ay,az,bx,by,bz,width,sag,tint,steps);
    let x=ax,y=ay,z=az;
    for(let i=1;i<=steps;i++){
      const t=i/steps,X=ax+(bx-ax)*t,Y=ay+(by-ay)*t-4*sag*t*(1-t),Z=az+(bz-az)*t;
      this.beam(x,y,z,X,Y,Z,width,tint);x=X;y=Y;z=Z;
    }
    return this;
  }
  // A heavy cable is round. One skin, for no more triangles than the square bar it replaces; surveyed as the line it is.
  // Its negative length says that it is round (see wire). tip: its width at the far end.
  rope(ax,ay,az,bx,by,bz,width,sag,tint,steps,tip=width,mode=0){
    const {r,g,b}=rgb.set(tint),sides=this.detail>0?8:6,row=sides+1,first=this.vertices.length/3;
    const at=i=>{const t=i/steps;return [ax+(bx-ax)*t,ay+(by-ay)*t-4*sag*t*(1-t),az+(bz-az)*t];};
    const L=Math.hypot(bx-ax,by-ay,bz-az);let run=0;
    for(let i=0;i<=steps;i++){
      const q=at(i),lo=at(Math.max(0,i-1)),hi=at(Math.min(steps,i+1));
      if(i)run+=Math.hypot(q[0]-lo[0],q[1]-lo[1],q[2]-lo[2]);
      const c=new T.Vector3(hi[0]-lo[0],hi[1]-lo[1],hi[2]-lo[2]).normalize();
      const e=new T.Vector3(...(Math.abs(c.y)>.9?[1,0,0]:[0,1,0])).cross(c).normalize(),f=new T.Vector3().crossVectors(c,e);
      const R=(width+(tip-width)*i/steps)*.5;
      for(let j=0;j<=sides;j++){
        const a=j*2*PI/sides,si=Math.sin(a),co=Math.cos(a);
        n.set(e.x*co+f.x*si,e.y*co+f.y*si,e.z*co+f.z*si);
        this.point(q[0]+n.x*R,q[1]+n.y*R,q[2]+n.z*R,r,g,b,mode,.06,run,-2*R,-L);
        if(i<steps&&j<sides){const k=first+i*row+j;this.index.push(k,k+1,k+row+1,k,k+row+1,k+row);}
      }
    }
    return this;
  }
  tube(x,y,z,rad,h,tint,segments=12,mode=0,end=rad,cap=true){
    const fillet=cap&&mode<=1&&this.detail>=0&&this.bevels>0&&Math.min(rad,end)>(this.detail?.69:4)&&h>(this.detail?.41:3)?
      Math.min(.31,.16*h,.096*Math.min(rad,end)):0;
    // A mast, a lamp post, an aerial: a round bar with two caps.
    const pole=!fillet&&mode>=0&&mode<=1&&Math.max(rad,end)<=SLIM*.5&&h>rad*14&&end>rad*.3;
    if(pole){
      segments=this.detail>0?8:6;
      this.rope(x,y-h*.5,z,x,y+h*.5,z,rad*2,0,tint,1,end*2,mode);
    }
    if(fillet){
      this.bevels-=this.detail?2:5;
      segments=Math.max(segments,this.detail?Math.min(40,12+Math.floor(rad*2)):12);
    }
    for(let i=0;i<segments;i++){
      const q=(i+.5)*2*PI/segments,si=Math.sin(q),co=Math.cos(q),l=Math.cos(PI/segments);
      const w=rad*2*Math.sin(PI/segments),d=(rad+end)*l*.5;
      const halfAngle=Math.sin(PI/segments);
      const wallStart=this.normals.length,sheet=this.tex.length;
      if(pole)rgb.set(tint);
      else this.face(x+d*si,y,z+d*co,w*co,0,-w*si,(end-rad)*l*si,h-2*fillet,(end-rad)*l*co,tint,mode,end/rad);
      // Anything with enough sides is meant to be round, so it is lit as round.
      if(!pole&&(fillet||mode<=1&&segments>=10)){
        const slope=(rad-end)*l/(h-2*fillet);
        const f=1/Math.sqrt(1+slope*slope);
        for(let j=0;j<4;j++){
          const sign=j===1||j===2?1:-1,id=wallStart+3*j;
          this.normals[id]=f*(si*l+sign*co*halfAngle);
          this.normals[id+1]=f*slope;
          this.normals[id+2]=f*(co*l-sign*si*halfAngle);
        }
      }
      const wrap=(from,W)=>{for(let j=from;j<this.tex.length;j+=4){this.tex[j]+=i*W;this.tex[j+2]=segments*W;}};
      // One sheet round the whole drum, closed by a single upright weld. A joint at every facet makes a barrel of it.
      const drum=!pole&&mode>-.5&&mode<=1&&segments>=8;
      if(drum)wrap(sheet,w);
      if(fillet){
        for(const side of [-1,1]){
          const R=side>0?end:rad,L=side>0?R:R-fillet,ring=this.tex.length;
          const mid=(R-fillet*.5)*l,W=2*halfAngle*L;
          this.face(x+mid*si,y+side*(h-fillet)*.5,z+mid*co,W*co,0,-W*si,
            -side*fillet*l*si,fillet,-side*fillet*l*co,tint,mode,(L-side*fillet)/L);
          if(drum)wrap(ring,W);
        }
      }
      // Two true triangles use the same triangle budget as the old
      // degenerate top quad. A drum stays closed from either direction.
      if(cap){
        const {r,g,b}=rgb,half=Math.sin(PI/segments);
        for(const side of [-1,1]){
          const R=(side>0?end:rad)-fillet;
          if(R<=0)continue;
          const x0=x+R*l*si,z0=z+R*l*co,Y=y+side*h*.5,d=R*half*side;
          const k=this.vertices.length/3,H=mode>1&&mode<50?-R*l:R*l;
          n.set(0,side,0);
          this.point(x0-d*co,Y,z0+d*si,r,g,b,mode,0,0,R*2*half,H);
          this.point(x0+d*co,Y,z0-d*si,r,g,b,mode,R*2*half,0,R*2*half,H);
          this.point(x,Y,z,r,g,b,mode,R*half,R*l,R*2*half,H);
          this.index.push(k,k+1,k+2);
        }
      }
    }
    return this;
  }
  // A turned body: one skin over rings of [radius,height], bottom to top, lit as the curve it stands for.
  turned(x,z,profile,tint,segments=24,mode=0){
    const {r,g,b}=rgb.set(tint),last=profile.length-1,row=segments+1,first=this.vertices.length/3;
    let run=0;const along=profile.map((q,i)=>run+=i?Math.hypot(q[0]-profile[i-1][0],q[1]-profile[i-1][1]):0);
    const round=2*PI*Math.max(...profile.map(q=>q[0]));
    for(let i=0;i<=last;i++){
      const lo=profile[Math.max(0,i-1)],hi=profile[Math.min(last,i+1)],[R,Y]=profile[i];
      const dr=hi[0]-lo[0],dy=hi[1]-lo[1],q=Math.hypot(dr,dy)||1;
      for(let j=0;j<=segments;j++){
        const t=j*2*PI/segments,si=Math.sin(t),co=Math.cos(t);
        if(R>0)n.set(si*dy/q,-dr/q,co*dy/q);else n.set(0,Math.sign(-dr)||1,0);
        this.point(x+R*si,Y,z+R*co,r,g,b,mode,round*j/segments,along[i],round,run);
        if(i<last&&j<segments){
          const k=first+i*row+j;
          this.index.push(k,k+1,k+row+1);
          if(profile[i+1][0]>0)this.index.push(k,k+row+1,k+row);
        }
      }
    }
    return this;
  }
  mesh(parent,material,name){
    const g=new T.BufferGeometry();
    for(const [key,data,size] of [['position',this.vertices,3],['normal',this.normals,3],['plates',this.tex,4],['alloy',this.paint,4]])
      g.setAttribute(key,new T.Float32BufferAttribute(data,size));
    g.setIndex(this.index);g.computeBoundingSphere();
    const mesh=new T.Mesh(g,material);mesh.name=name;parent.add(mesh);return mesh;
  }
}
// Everything that stands in a chapter's air is written on this: its light, its haze, its small helpers.
export const airShader=/*glsl*/`
uniform sampler2D field;
#ifdef LAUNCH_LANE
uniform vec3 launchLane;
#endif
uniform vec3 waterLight,air,skyLight,sunDir,portLight,lantern,spot;
uniform float time,fog,signal,wet,flash,downpour,sunMist;
varying vec3 wp;
float sat(float x){return clamp(x,.0,1.);}
float pow3(float x){float v=max(.0,x);return v*v*v;}
float pow4(float x){float v=max(.0,x);v*=v;return v*v;}
float pow8(float x){float v=max(.0,x);v*=v;v*=v;return v*v;}
float pow9(float x){float v=max(.0,x);float v2=v*v,v4=v2*v2;return v4*v4*v;}
float power(float x,float e){return pow(max(.0,x),e);}
#ifdef CLOUDSCAPE
`+skyTone+/*glsl*/`
#ifdef VEIL_VERTEX
varying vec3 veilSky;
#endif
#endif
#ifdef GIANT
// The train of chapter 20 lies between the harbour and the sun. bulk: height and z of its axis, how thick it is, how much of
// it is there. What is left of the light that comes to p from the direction way.
uniform vec4 bulk;
float daylight(vec3 p,vec3 way){
  vec2 q=bulk.xy-p.yz,w=way.yz/max(length(way.yz),.0001);float s=dot(q,w),off=sqrt(max(0.,dot(q,q)-s*s));
  return 1.-bulk.w*step(0.,s)*(1.-smoothstep(bulk.z*.90,bulk.z*1.03+.01,off));
}
#else
float daylight(vec3 p,vec3 way){return 1.;}
#endif
vec3 haze(vec3 rgb,vec3 dir,float depth,float height){
  float local=exp(-max(0.,height)*.040);
  float optical=max(.0,depth-7.)*fog;
  float weight=1.-exp(-optical*(.65+local*.81));
  float scatter=pow9(dot(dir,sunDir))*sunMist;
  vec3 veil=air*(.83+local*.34);
  #ifdef CLOUDSCAPE
    // Air in front of a tower takes the tone of the sky behind it. One haze colour for all heights turns whatever
    // stands above the horizon into a pale cut-out against darker cloud.
    if(dir.y>.015){
      float low=exp(-dir.y*6.5);
      #ifdef VEIL_VERTEX
        veil=mix(veilSky,veil,low);
      #else
        veil=mix(skyOver(dir,4.5),veil,low);
      #endif
      scatter*=.35+.65*low;
    }
  #endif
  return mix(rgb,veil+waterLight*scatter,weight);
}
#ifndef MOBILE
// Raindrops on standing water: one ring to a cell, a new place each time it is spent.
vec2 rings(vec2 p){
  vec2 slope=vec2(0.);
  for(int i=0;i<2;i++){
    vec2 q=p*(2.3+1.1*float(i))+float(i)*17.3,id=floor(q);
    float own=fract(52.98*fract(dot(id,vec2(.0671,.00584)*7.3))),turn=time*(1.15+.7*own)+own*9.;
    vec3 h=fract(vec3(id.xyx+floor(turn)*3.17)*vec3(.1031,.1030,.0973));h+=dot(h,h.yzx+33.33);h=fract((h.xxy+h.yzz)*h.zyx);
    float age=fract(turn);
    vec2 r=fract(q)-.5-(h.xy-.5)*.42;
    float d=length(r),w=(d-age*.40)*30.;
    slope+=r/max(d,.02)*sin(w)*exp(-w*w*.16)*(1.-age)*(1.-age)*step(.25,h.z);
  }
  return slope;
}
#endif
`;
const whole=/*glsl*/`
varying vec3 wp;
void main(){
  vec4 w=modelMatrix*vec4(position,1.);
  wp=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;
}
`;
// In the headset the sky behind a structure is read at its corners, not at every pixel.
export const veilVertex=/*glsl*/`
#ifdef VEIL_VERTEX
uniform vec3 waterLight,air,skyLight,sunDir;
float sat(float x){return clamp(x,.0,1.);}
float power(float x,float e){return pow(max(.0,x),e);}
float pow9(float x){float v=max(.0,x);float v2=v*v,v4=v2*v2;return v4*v4*v;}
`+skyTone+/*glsl*/`
varying vec3 veilSky;
#endif
`;
const platesVertex=/*glsl*/`
attribute vec4 plates,alloy;
varying vec4 plate,metal;
varying vec3 wp,normalW,rest;
uniform float hair;
`+veilVertex+/*glsl*/`
void main(){
  #ifdef USE_INSTANCING
    mat4 m=modelMatrix*instanceMatrix;
    vec4 w=m*vec4(position,1.);
    vec3 nScale=vec3(dot(m[0].xyz,m[0].xyz),dot(m[1].xyz,m[1].xyz),dot(m[2].xyz,m[2].xyz));
    wp=w.xyz;rest=w.xyz;
    normalW=normalize(mat3(m)*(normal/max(nScale,vec3(1e-6))));
  #else
    vec4 w=modelMatrix*vec4(position,1.);
    wp=w.xyz;rest=position;
    normalW=normalize(mat3(modelMatrix)*normal);
  #endif
  #ifdef USE_INSTANCING_COLOR
    metal=vec4(alloy.rgb*(alloy.w>1.?vec3(1.):instanceColor),alloy.w);
  #else
    metal=alloy;
  #endif
  plate=plates;
  // A rail or a wire never gets narrower than a pixel and a half. It thins out instead (Plates.wire, Plates.rope).
  if(plates.z<0.&&alloy.w>-.5){
    #ifdef USE_INSTANCING
      vec3 rim=mat3(m)*normal*(-.5*plates.z);
    #else
      vec3 rim=mat3(modelMatrix)*normal*(-.5*plates.z);
    #endif
    float away=max(.1,-(viewMatrix*vec4(w.xyz-rim,1.)).z);
    float thin=clamp(length(rim)*.8/(.75*away*hair/projectionMatrix[1][1]),.04,1.);
    w.xyz+=rim*(1./thin-1.);wp=w.xyz;
    plate.z=-(floor((plates.w<0.?.12:-plates.z*.7071)*500.+.5)+thin*.98);
  }
  gl_Position=projectionMatrix*viewMatrix*w;
  #ifdef VEIL_VERTEX
    vec3 ray=normalize(wp-cameraPosition);veilSky=ray.y>.0?skyOver(ray,4.5):air;
  #endif
  #ifdef MOBILE
    // Insets and lamp faces can quantize to the same depth as the steel behind
    // them. Pull only emissive faces forward by up to four D24 units. Cap the
    // view-space shift at long range so lights stay behind other buildings.
    if(metal.w>1.&&gl_Position.w>0.)gl_Position.z-=min(4.*1.1921e-7*gl_Position.w,.016/max(.24,gl_Position.w));
  #endif
}
`;
const platesFragment=airShader+fireShaderBy('MOBILE')+brine+boardLight+/*glsl*/`
#ifdef COLLARS
uniform vec3 collarLight;
#endif
#ifdef QUAY_VIEW
uniform sampler2D harborView;
uniform float viewReady;
vec3 portScene(vec3 r,float rough){
  float lod=.7+rough*3.8;
  vec2 panel=vec2(.5+atan(r.x,-r.z)*.159154943,.5+asin(clamp(r.y,-1.,1.))*.318309886);
  vec2 pad=exp2(ceil(lod))*.55/vec2(256.,128.);
  vec2 uv=.5*clamp(panel,pad,1.-pad);
  vec2 blend=smoothstep(vec2(-48.,-65.),vec2(48.,35.),wp.xz);
  #ifdef MOBILE
    vec3 a=textureLod(harborView,uv,lod+.36).rgb;
  #else
    vec3 a=mix(mix(textureLod(harborView,uv,lod).rgb,
                   textureLod(harborView,uv+vec2(.5,0.),lod).rgb,blend.x),
               mix(textureLod(harborView,uv+vec2(0.,.5),lod).rgb,
                   textureLod(harborView,uv+vec2(.5),lod).rgb,blend.x),blend.y);
  #endif
  return 4.*a*a*viewReady;
}
#endif
#if defined(BERTH_LIGHT)||defined(LAMP_POOLS)
uniform vec2 berthSpan;
#endif
#ifdef BERTH_LIGHT
uniform sampler2D berthLight;
uniform float berthBlend;
float receives(vec2 coord,float threshold){
  float height=dot(texture2D(berthLight,coord).rg,vec2(127.5,.498046875));
  return 1.-smoothstep(threshold,threshold+.28,height);
}
vec2 shelter(vec3 p,vec3 normal){
  vec2 span=vec2(320.,berthSpan.y);
  vec2 xz=p.xz+vec2(0.,berthSpan.x);
  vec2 w=(xz+.31*normal.xz)/span+.5;
  vec4 deckSample=texture2D(berthLight,w);
  float ao=deckSample.b;
  ao=mix(ao,1.,smoothstep(.0,4.9,p.y));
  // Re-project receivers of any elevation onto the deck along the sun.
  vec2 q=(xz-p.y*sunDir.xz/sunDir.y)/span+.5;
  float y=p.y+mix(.33,.068,max(0.,dot(sunDir,normal)));
  #ifdef MOBILE
    // A flat apron reads both AO and filtered visibility in the same tap.
    // Raised machinery must still compare its own depth along the sun ray.
    float light=abs(p.y)<.095&&normal.y>.975 ?
      clamp((deckSample.a*255.-128.)/127.,0.,1.) : receives(q,y+.19);
  #else
    vec2 d=vec2(.89,.27)/2048.;
    float light=receives(q,y)*.29;
    light+=.1775*(receives(q+d,y)+receives(q-d,y)+receives(q+vec2(d.y,-d.x),y)+receives(q+vec2(-d.y,d.x),y));
  #endif
  vec2 fade=smoothstep(vec2(.477),vec2(.5),abs(q-.5));
  light=mix(light,1.,max(fade.x,fade.y));
  vec2 margin=smoothstep(vec2(.4),vec2(.48),abs(w-.5));
  float blend=berthBlend*(1.-max(margin.x,margin.y))*smoothstep(-.23,.02,p.y);
  return mix(vec2(1.),vec2(.255+.745*ao,.096+.904*light),blend);
}
#endif
varying vec4 plate,metal;
varying vec3 normalW,rest;
vec4 tile;
#ifdef LAMP_POOLS
uniform sampler2D lampChart;uniform float lampGain;
`+lampShader+/*glsl*/`
#endif
`+facade+/*glsl*/`
#ifdef BREAKWATER
`+cutChunk+/*glsl*/`
#endif
void main(){
  #ifdef BREAKWATER
  `+cutTest+/*glsl*/`
  #endif
  // The size of a face reaches every pixel with a different last digit. Rounded here, so that nothing decided by it can flicker.
  tile=plate;
  // A wire brings its width in thousandths and, after the point, how much of it there is where it is thinner than it is drawn.
  float slim=1.;bool wire=plate.z<0.&&metal.w>-.5;
  if(wire){slim=min(1.,fract(-plate.z)*1.0205);tile.z=floor(-plate.z)*.002;tile.w=abs(plate.w);}
  tile.zw=floor(tile.zw*251.3+.5)/251.3;
  vec3 delta=wp-cameraPosition;
  float depth=length(delta);
  vec3 dir=delta/depth;
  vec3 m=metal.rgb,N=normalize(normalW);
  // From near a square bar has four flat sides. Only a cable stays round.
  if(wire&&plate.w>0.&&slim>.99){
    // Seen dead along its edge a side has no slope to read. The normal of its corners stays then: an undefined one would
    // turn the pixel black, and through the smaller copies of the mirror picture a whole patch of the wet deck with it.
    vec3 flank=cross(dFdx(wp),dFdy(wp));float reach=dot(flank,flank);
    if(reach>1e-18){N=flank*inversesqrt(reach);if(dot(N,dir)>0.)N=-N;}
  }
  float mode=metal.w;
  if(mode>1.){
    vec3 lit;
    if(mode<=50.5||mode>=52.5)lit=fitting(m,mode>20.?mix(.025,mode-20.,signal):mode,dir,N);
    else{
      // Ribbed glass, gasket and individually spaced bulbs. Average the
      // small features into one light before they fall below a pixel.
      vec2 st=tile.xy/max(tile.zw,vec2(.001));
      float span=mode<51.5?4.:2.;
      float detail=1.-smoothstep(.075,.34,max(fwidth(st.x)*span,fwidth(st.y)));
      vec2 lens=abs(st-.5);
      float gasket=1.-smoothstep(.38,.48,max(lens.x,lens.y));
      float bulb=1.-smoothstep(.16,.47,abs(fract(st.x*span)-.5));
      float hot=(.34+3.75*bulb*exp(-9.*lens.y*lens.y))*gasket;
      lit=mix(.017*skyLight+(m+.058)*mix(1.69,hot,detail),m*.038,step(.85,abs(N.y)));
    }
    gl_FragColor=vec4(haze(lit,dir,depth*.69,wp.y),1.);
  }else{
    vec3 axis=abs(N);
    vec2 uv=axis.y>.65?rest.xz:(axis.x>axis.z?rest.zy:rest.xy);
    vec4 dirt=texture2D(field,uv*.061);
    #ifdef LAUNCH_LANE
    // Filter in surface space. No extra geometry or coplanar decals in stereo.
    if(mode< -30.&&N.y>.92){
      vec2 road=rest.xz-launchLane.xy;
      float x=abs(road.x),along=-road.y;
      vec2 span=fwidth(road);
      float aa=max(.018,max(span.x,span.y)*.65);
      float zone=smoothstep(-9.,-6.,along)*(1.-smoothstep(26.,29.,along));
      float rail=abs(x-5.43),track=abs(x-4.34);
      float wear=smoothstep(.19,.66,.6*dirt.r+.5*dirt.a);
      float seam=1.-smoothstep(.08,.11+aa,abs(rail-.41));
      float ink=1.-smoothstep(.09,.12+aa,track);
      float ticks=1.-smoothstep(.32,.37+aa,abs(mod(road.y+.3,4.)-2.));
      float slash=1.-smoothstep(.41,.45+aa,abs(mod(road.y+x*.65,2.08)-1.04));
      float bars=slash*(1.-smoothstep(.32,.36+aa,rail));
      float stop=1.-smoothstep(.14,.18+aa,abs(abs(along-15.3)-.49));
      float pigment=max(max(bars,ink),stop*(1.-step(4.45,x)));
      float rim=max(seam,ticks*(1.-smoothstep(.48,.52+aa,track)));
      float fade=zone*(1.-smoothstep(.085,.53,aa));
      m*=1.-fade*.58*(1.-smoothstep(.43,.66,rail));
      vec3 varnish=mix(vec3(.77,.32,.049),vec3(.49,.17,.086),launchLane.z);
      m=mix(m,mix(varnish,vec3(.64,.64,.52),rim),max(rim,pigment)*fade*(.26+.67*wear));
    }
    #endif
    vec2 gap=min(tile.xy,tile.zw-tile.xy);
    float bevel=min(gap.x,gap.y);
    float edge=1.-smoothstep(.0,.037,bevel);
    float rise=smoothstep(-.4,.92,N.y);
    // A ship's side is sprayed paint over welded plate: smoother and far more even than any quay wall.
    float even=mode>.6&&mode<=1.?1.:0.;
    // .35: brickwork. It has courses, not panels.
    float laid=abs(mode-.35)<.02?1.:0.;
    #ifdef BREAKWATER
    vec4 patina=texture2D(field,uv*.0127);
    vec2 finish=deckSkin(m,N,mode,tile,rest,dirt,patina,edge,depth,1.);
    #endif
    if(mode<-.5&&mode> -8.&&abs(normalW.y)<.47){
      vec3 wall=normalize(normalW);
      windowBay(m,wall,dir,mode,dirt);
      #ifndef MOBILE
        N=normalize(mix(N,wall,bayGlass));
        #ifdef BREAKWATER
          finish=mix(finish,vec2(.075,.0),bayGlass);
        #endif
      #endif
    }
    float key=max(.0,dot(N,sunDir)),level=0.;
    vec2 visibility=vec2(1.);
    #ifdef BERTH_LIGHT
      // A sun as low as these hardly warms a flat deck, and where it does not, nothing throws a shadow either. The eye reads
      // the place by its shadows: the deck takes a little more sun than it should and pays for it with sky.
      level=rise*rise;key=mix(key,max(key,.27+.55*key),level);
    #endif
    #ifdef BERTH_LIGHT
      visibility=shelter(wp,N);
    #endif
    #ifdef BREAKWATER
    float occluder=movingShade(wp);
    visibility.y*=occluder;
    visibility.x*=.62+.38*occluder;
    #endif
    key*=visibility.y;
    vec3 lamp=lantern-wp;
    float distance2=dot(lamp,lamp);
    vec3 side=spot-wp;
    float nearSide=dot(side,side);
    vec3 R=reflect(dir,N);
    float fresnel=pow4(1.+dot(N,dir));
    float rib=.0;
    // The upright strokes of the noise sheet are where water ran down. Laid everywhere they turn steel into planks,
    // so a wall keeps only the strongest of them, in the places that are dirty anyway.
    float runs=mode< -30.?dirt.b:mix(.40+.58*smoothstep(.60,.90,dirt.b)*smoothstep(.40,.68,dirt.r),dirt.b,rise*rise);
    float stain=runs*(1.-.64*rise)+dirt.g*.34;
    float grit=dirt.a;
    #ifdef MOBILE
      // The headset stands an arm's length above this floor. One closer look at the same sheet keeps it from reading as
      // painted card, and the slabs it was cast in give the eye something to measure by.
      float closer=texture2D(field,uv*.29).a;
      grit=mix(dirt.a,closer,.58);m*=.80+.40*closer;
      if(mode< -30.&&N.y>.92){
        vec2 bed=vec2(6.2,7.4),slab=rest.xz/bed,px=fwidth(rest.xz),id=floor(slab),off=(.5-abs(fract(slab)-.5))*bed;
        vec2 cut=(1.-smoothstep(vec2(.016),.016+px*1.2,off))*min(vec2(1.),.035/px);
        float own=fract(dot(id,vec2(.6180,.3670))+.5*fract(id.x*.5));
        m*=(.90+.20*own)*(1.-.42*max(cut.x,cut.y));
      }
    #endif
    #ifndef MOBILE
      vec4 small=texture2D(field,uv*.248);
      #ifdef BREAKWATER
    vec4 large=patina;
    #else
    vec4 large=texture2D(field,uv*.0127);
    #endif
      float broken=smoothstep(.76,.9,large.g*.66+dirt.r*.38+small.g*.28);
      vec2 footprint=fwidth(tile.xy);
      float fine=1.-smoothstep(.012,.146,max(footprint.x,footprint.y));
      float joint=1.-smoothstep(.0,.023,abs(fract(tile.x*.345+.5)-.5));
      float bolt=1.-smoothstep(.016,.027,length(vec2(min(gap.x,gap.y)-.087,mod(max(gap.x,gap.y)+.071,.533)-.266)));
      float pressed=1.-smoothstep(.005,.012,abs(min(gap.x,gap.y)-.109));
      rib=fine*(.53*bolt+.28*pressed+joint*.27*step(4.,tile.z));
      stain=(stain*.69+large.r*.34+(mode< -30.?small.b:small.g)*.19+broken*.12)*(1.-.34*even);
      grit=mix(mix(dirt.a,small.a,.56),.5,even*.72);
      m*=mix(mix(.64,1.31,large.r),mix(.90,1.09,large.r),even);
      m=mix(m,vec3(.099,.041,.022),broken*smoothstep(.44,.79,dirt.b)*(mode< -30.?.09:.41-.33*even));
      #ifdef BREAKWATER
    rib*=mode< -30.?.05:.87;
    #endif
    #endif
    #ifndef BREAKWATER
    if(mode>-.5&&max(tile.z,tile.w)>5.){
      // Panels and lengths: a joint every few metres, and no two pieces quite the same colour.
      vec2 count=max(vec2(1.),floor(tile.zw/vec2(5.7,4.6)+.5)),q=tile.xy*count/tile.zw,span=tile.zw/count,id=floor(q);
      float own=fract(dot(id,vec2(.6180,.3670))+dot(floor(tile.zw+.0005),vec2(.2310,.5470)));
      vec2 off=(.5-abs(fract(q)-.5))*span,px=fwidth(tile.xy),cut2=(1.-smoothstep(vec2(.045),.045+px*1.3,off))*min(vec2(1.),.09/px)*step(vec2(1.5),count);
      m*=mix((.84+.30*own)*(1.-.50*max(cut2.x,cut2.y)),(.95+.10*own)*(1.-.16*max(cut2.x,cut2.y)),max(even,laid));
    }
    #endif
    float pit=smoothstep(.46,.84,stain);
    float water=smoothstep(-.24,.65,wp.y);
    float streak=smoothstep(.63,.89,stain);
    float damp=wet*(.62+.38*rise)*smoothstep(.31,.71,dirt.r*.53+grit*.47);
    m*=1.28-.37*pit-.17*damp-.44*rib+.344*(grit-.5);
    #ifdef BREAKWATER
    m=mix(m,m*vec3(.62,.52,.45)+vec3(.010,.0045,.002),streak*.55*(1.-rise));
    #else
    m=mix(m,vec3(.111,.053,.03),streak*.32*(1.-rise));
    #endif
    m+=vec3(.048,.055,.058)*edge*(.27+.89*grit);
    #ifdef FROST
      // Snow settles on the lee side of the ties and in the corners of
      // service roads. Leave traffic-worn tracks and yellow signals legible.
      vec2 drift=texture2D(field,rest.xz*vec2(.037,.011)+.257).rg;
      float sweep=drift.r*.54+dirt.b*.36+grit*.22;
      float grainBank=smoothstep(.653,.798,sweep+.075*edge);
      if(mode< -30.)grainBank*=.41+.59*smoothstep(.4,2.21,abs(rest.x+2.));
      float frost=smoothstep(.86,.99,normalW.y)*(.044+.89*grainBank);
      m=mix(m,vec3(.52,.634,.728)*(.57+grit*.55),frost);
      damp*=1.-frost;
    #endif
    // Black paint, dirt and all, still scatters three parts in a hundred. Anything darker reads as a hole in the picture.
    if(mode> -30.)m+=max(0.,.030-dot(m,vec3(.30,.55,.15)))*vec3(.92,1.01,1.11);
    // Dark under the lip of the quay. The sea hides everything below that; where there is no sea, daylight comes back.
    float fall=mix(.24,1.,max(smoothstep(-.85,1.5,wp.y),.76*smoothstep(-2.3,-7.5,wp.y)))*(.55+rise*.6);
    vec3 color=m*fall*(skyLight*(.25+.72*rise)*(1.-level*(.08+.10*visibility.y))+waterLight*key*1.7+flash*.25);
    color*=visibility.x*mix(.635,1.,visibility.y);
    #ifdef LAMP_POOLS
    color+=(m*.92+.006)*fall*lampGain*lampPool(lampChart,berthSpan,wp,normalW,1.2)*mix(.5,1.,visibility.x);
    #endif
    float bend=power(dot(R,sunDir),mix(14.,120.,damp))*visibility.y*daylight(wp,R);
    float sky=pow3(R.y*.52+.52);
    float spec=(.008+.084*fresnel+.070*edge)*(.33+.67*grit);
    color+=spec*(.71+.73*damp)*visibility.x*(sky*skyLight*.88+waterLight*(bend*3.+.09));
    if(distance2<2500.){
      vec3 L=lamp*inversesqrt(max(distance2,.0001));
      float rl=max(.0,dot(R,L));rl*=rl;rl*=rl;rl*=rl;rl*=rl;rl*=rl;
      color+=portLight*(.5+.94*signal)*(m*(.24+max(.0,dot(N,L)))+.33*rl)*(28./(4.+distance2));
    }
    if(nearSide<4200.){
      color+=vec3(.77,.89,1.)*m*(.05+max(0.,dot(N,side*inversesqrt(max(nearSide,.0001)))))*68./(10.+nearSide);
    }
    #ifdef BREAKWATER
    color=wetLight(color,N,dir,R,visibility.x,visibility.y,finish.x,finish.y,depth,edge);
    // The chase camera brings a little light along. It fills only what is close and gets next to none of its own: the
    // underside of a deck, and the inner faces an opened wall shows, where no lamp was ever meant to shine.
    const vec3 eye=vec3(.30,.55,.15);
    float had=dot(color,eye)/((dot(m,eye)+.004)*(dot(skyLight,eye)+.02));
    float lack=max(0.,.52-had);
    color+=(m+.006)*(skyLight+.08)*lack*lack*(2.3+.7*cutOn)*(.40+.60*abs(dot(N,dir)))*min(1.,190./(70.+depth*depth));
    #endif
    if(fireCount>0){
      // Blasts, muzzles, engines and rounds in flight. A wet slab shows the fire itself in its mirror, so it scatters less.
      #ifdef BREAKWATER
        float matt=1.-.45*finish.y,rough=clamp(finish.x,.16,.92);
      #else
        float matt=1.-.25*damp,rough=.62-.30*damp;
      #endif
      color+=fireOn(wp,N,R,(m*1.35+.012)*fall*matt,vec3(.020+.26*fresnel+.050*damp),rough)*mix(.35,1.,visibility.x);
    }
    #if defined(QUAY_VIEW)&&!defined(BREAKWATER)
    // The headset has no mirror. One look at the baked surroundings stands in for it: sharp in a puddle, smeared on damp slabs.
    if(mode< -30.&&normalW.y>.92&&wet>.05){
      // The slabs have sunk in places: a few broad pools with a wide damp shore, not specks everywhere.
      vec2 low=texture2D(field,uv*.0127+vec2(.31,.77)).rg;
      float hollow=low.r*.88+low.g*.12+(dirt.g-.5)*.045,nv=max(.03,-dir.y);
      float soaked=wet*(.20+.56*smoothstep(.36,.66,hollow)),standing=wet*smoothstep(.585,.70,hollow);
      vec3 bounce=normalize(vec3(dir.x+(dirt.r-.5)*.05,nv+.012,dir.z+(dirt.a-.5)*.05));
      color*=(1.-.36*standing)*(1.-.30*soaked);
      color=mix(color,portScene(bounce,mix(.62,.05,standing))*mix(.18,1.,visibility.x),
        clamp(mix((.03+.55*power(1.-nv,3.2))*soaked,.03+.90*power(1.-nv,5.),standing),0.,.88));
    }
    #endif
    #ifdef QUAY_VIEW
    // Keep the apron on its planar reflection. Rigid cast metal samples
    // the precomputed world, with a rough lobe and a grazing sky reflection.
    if(mode> -30.&&wp.y>.12){
      #ifdef BREAKWATER
        float brushed=clamp(finish.x*.84+.08-.17*damp,.14,.89);
      #else
        float brushed=.6-.23*damp;
      #endif
      float glancing=pow3(1.-max(.0,-dot(N,dir)));
      float flake=clamp(grit*.63+.56-rib*.62,.16,1.23);
      float polished=(1.-brushed*.82)*flake;
      #ifdef OPTICAL
      bool optic=abs(mode+26.)<.1;
      if(optic)brushed=.085;
      #endif
      brushed*=1.-.93*bayGlass;
      vec3 reflected=portScene(R,brushed);
      #ifdef OPTICAL
      if(optic){
        color=mix(color,reflected*vec3(.69,.92,1.13)+skyLight*.054,.89);
        color+=waterLight*pow(max(0.,dot(R,sunDir)),61.)*1.4;
      }
      #endif
      float painted=mode<-.5&&mode> -8.?mix(.36,1.75,bayGlass):1.;
      color+=reflected*polished*painted*visibility.x*(.104+.51*glancing+.065*edge);
      float wrap=pow4(.5+.5*dot(N,sunDir));
      float sideLight=.03+.27*glancing+.028*edge;
      color+=waterLight*wrap*sideLight*flake*visibility.y*(.26+.74*wet);
      color+=skyLight*.019*rise*visibility.x*(.55+.74*grit);
    }
    #endif
    #ifdef COLLARS
    if(abs(mode+21.)<.1||abs(mode+22.)<.1){
      // Near-field bounce from a row of navigation lamps; falloff is in
      // physical metres, so the light stays on the wall as the eye moves.
      bool drum=mode> -21.5;
      float dz=drum?(fract((tile.y-1.58)*6./max(1.,tile.w))-.5)*tile.w/6.:
                     max(.0,tile.w-tile.y);
      float spill=drum?1./(1.+dz*dz*1.13):exp(-dz*2.2);
      if(drum&&tile.w<7.)spill=0.;
      float specStripe=pow4(1.-min(1.,abs(R.y+clamp(dz,-1.,1.)*.43)));
      color+=collarLight*spill*(.066+.105*specStripe+.06*edge)*(.36+grit);
      if(!drum)color*=.62+.38*smoothstep(.0,.48,tile.y);
    }
    #endif
    #ifdef GO_BOARD
      color=underGlass(color,N,dir,R,visibility,mode,dirt,grit);
    #endif
    color+=bayLight;
    gl_FragColor=vec4(haze(color,dir,depth,wp.y),1.);
  }
  #ifdef BREAKWATER
  gl_FragColor.a=cover;
  if(cutSteps>1.5){gl_FragColor.a*=slim;slim=1.;}
  #endif
  // Without samples to leave out, the air behind a thin wire is mixed into it.
  if(slim<.98)gl_FragColor.rgb=mix(haze(vec3(0.),dir,900.,wp.y),gl_FragColor.rgb,slim);
  gl_FragColor.rgb=min(max(gl_FragColor.rgb,vec3(0.)),vec3(6e4));
  #include <colorspace_fragment>
}
`;

// Center the sky in each view, including XR subcameras parented to the rig.
// Project to the far depth value so the horizon never cuts into the dome.
const skyVertex=/*glsl*/`
varying vec3 wp;
void main(){
  wp=cameraPosition+position;
  gl_Position=(projectionMatrix*vec4(mat3(viewMatrix)*position,1.)).xyww;
}
`;
const skyFragment=airShader+`
#ifdef CLOUDSCAPE
`+cloudscape+/*glsl*/`
void main(){
  gl_FragColor=vec4(chapterSky(normalize(wp-cameraPosition)),1.);
  #include <colorspace_fragment>
}
#else
void main(){
  vec3 d=normalize(wp-cameraPosition);
  float h=sat(d.y+.045);
  float arc=max(.0,dot(d,sunDir)),dawn=power(arc,12.);
  vec2 plane=d.xz/(h+.065);
  vec2 uv=plane*.057-vec2(.0011*time,.0);
  vec4 a=texture2D(field,uv);
  vec4 b=texture2D(field,uv*2.22+.52);
  float cloud=a.r*.53+b.r*.24+a.g*.17+b.g*.06;
  #ifndef MOBILE
    vec2 drift=vec2(-.008*time,.0);
    vec4 fast=texture2D(field,uv*6.37+drift);
    float tendrils=texture2D(field,uv*11.+vec2(fast.r,dawn)*.14+drift).g;
    cloud+=.080*(fast.r+fast.g-1.)+.076*(tendrils-.51);
    cloud+=.111*(texture2D(field,uv*.53+.226).r-.36);
  #endif
  float hole=smoothstep(.28,.695,cloud+h*.01);
  float rim=smoothstep(.29,.48,cloud)*(1.-smoothstep(.50,.58,cloud));
  vec3 bottom=air*1.19+waterLight*.72*dawn;
  vec3 high=skyLight*(.24+.22*h)+waterLight*(.064+1.57*dawn+power(arc,85.)*1.7);
  vec3 cover=skyLight*vec3(.119,.147,.196)*(.32+.7*cloud)+waterLight*rim*(.08+dawn*.37);
  vec3 shade=mix(high,cover,hole);
  vec3 color=mix(bottom,shade,smoothstep(.0,.39,h));
  if(flash>.001)color+=vec3(.65,.84,1.)*flash*hole*(.22+pow8(dot(d,normalize(vec3(-.39,.24,-1.)))));
  gl_FragColor=vec4(color,1.);
  #include <colorspace_fragment>
}
#endif
`;
const tideFragment=airShader+fireShaderBy('MOBILE')+`
#ifdef CLOUDSCAPE
`+cloudscape+`
#endif
`+/*glsl*/`
uniform mat4 mirrorVP;
uniform sampler2D lake;
uniform float reflectance;
#ifdef SHORES
// The quays: centre and half size of each. The water knows how far it is from the nearest wall.
uniform vec4 shores[SHORES];
float offshore(vec2 p){
  float best=1e3;
  for(int i=0;i<SHORES;i++){vec2 q=abs(p-shores[i].xy)-shores[i].zw;best=min(best,length(max(q,0.))+min(max(q.x,q.y),0.));}
  return best;
}
#endif
// One train of waves: narrow crests, wide troughs. Where it is finer than a pixel it fades, and what it no longer tilts
// is handed on in lost.
vec2 train(vec2 p,vec2 way,float k,float steep,float bend,inout float crest,inout float lost){
  float phase=dot(p,way)*k-time*2.1*sqrt(k)+bend,keep=1.-smoothstep(.8,2.4,fwidth(phase)),h=exp(sin(phase)-1.);
  crest+=h*steep*keep;lost+=steep*steep*(1.-keep);
  return way*(cos(phase)*h*steep*keep);
}
void main(){
  vec3 ray=wp-cameraPosition;float depth=length(ray);
  vec3 d=ray/depth;
  vec2 p=wp.xz;
  // Gusts roughen the water in broad patches. From low down they draw the long dark streaks one sees out to the horizon.
  vec4 wide=texture2D(field,p*vec2(.0023,.0058)+vec2(-time*.0011,.0016*time));
  float gust=smoothstep(.34,.64,wide.r*.6+wide.g*.4);
  vec4 a=texture2D(field,p*vec2(.017,.036)+vec2(-time*.015,.009*time));
  vec4 b=texture2D(field,p*vec2(.048,.109)+vec2(.024*time,-.033*time));
  vec2 swell=((a.rg-.50)*vec2(.13,.21)+(b.rg-.5)*vec2(.085,.14))*(.50+.85*gust);
  float chips=b.a,crest=0.,lost=.0012+.0035*gust,bow=(a.r-.5)*3.4+(wide.g-.5)*13.;
  swell+=train(p,vec2(.342,.940),.31,.115,bow,crest,lost)+train(p,vec2(-.194,.981),.63,.135,bow*1.7+1.3,crest,lost);
  #ifndef MOBILE
    swell+=train(p,vec2(.588,.809),1.13,.13,bow*2.1+4.,crest,lost)+train(p,vec2(-.53,.848),2.05,.11,bow*2.9+(b.g-.5)*4.,crest,lost);
    vec4 c=texture2D(field,p*vec2(.139,.211)+vec2(-time*.035,.047*time));
    swell+=(c.ra-.5)*vec2(.125,.20)*(.50+.7*gust)*(1.-smoothstep(14.,120.,depth));
    chips=mix(chips,c.a,.73);
    if(downpour>.01&&depth<44.)swell+=rings(p)*.17*downpour*(1.-smoothstep(16.,44.,depth));
  #endif
  // Waves smaller than a pixel do not vanish, they widen the glint. Without this they sparkle.
  vec2 tilt=fwidth(swell);
  float hush=1./(1.+dot(tilt,tilt)*420.+lost*90.);
  vec3 n=normalize(vec3(swell.x,1.,swell.y));
  // Seen flat, only the sides of waves that lean towards the eye are left to see. They show the sky higher up, and less of it:
  // that is why the sea ends darker than the sky above it.
  float flat1=smoothstep(8.,150.,depth),chop=.35+.65*gust;
  vec3 r=reflect(d,n),up=normalize(vec3(r.x,abs(r.y)+(.05+.15*chop)*flat1,r.z));
  float facing=max(dot(n,-d),mix(.03,.10+.13*chop,flat1)),grip=1.-sat(facing),fresnel=.022+.978*grip*grip*grip*grip*grip;
  float lee=1.,foam=0.;
  #ifdef SHORES
    // Under a quay wall the water is dark. It laps against the stone and leaves a broken seam of foam.
    float off=offshore(p);
    lee=smoothstep(-1.,8.5,off);
    if(off<7.){
      float lap=off-.30-.42*sin(time*.83+(a.g-.5)*9.+dot(p,vec2(.21,.17)));
      foam=smoothstep(.95,.05,lap)*smoothstep(.34,.62,b.a*.55+a.b*.45)+.55*smoothstep(.30,.0,abs(lap-1.7-1.6*a.r))*smoothstep(.46,.66,b.r*.5+chips*.5);
    }
  #endif
  vec3 base=(skyLight*vec3(.0085,.0200,.0265)+waterLight*vec3(.0040,.0065,.0055))*(.40+.60*lee);
  // Light comes through the thin tops of the waves.
  base+=(skyLight*vec3(.006,.022,.024)+waterLight*vec3(.010,.021,.015)*(.3+.7*power(dot(d,sunDir),3.)))*smoothstep(.10,.30,crest)*lee;
  vec3 refl=mix(air,skyLight*.22,sat(up.y*2.));
  #ifdef CLOUDSCAPE
    // The real clouds, softened by the chop. The headset has no mirror, so this is what its water shows.
    refl=mix(refl,skyOver(vec3(up.x,max(.02,up.y),up.z),2.6),cloudsReady);
  #endif
  float day=daylight(wp,r);
  refl=mix(skyLight*.050+waterLight*.012,refl,day);
  #ifdef MOBILE
    refl*=.38+.62*lee;
  #else
    if(reflectance>.0){
      vec4 t=mirrorVP*vec4(wp,1.);
      vec2 uv=t.xy/t.w*.5+.5;
      uv+=(swell+vec2(.0,.017))*vec2(.12,.36)*(1.-.47*smoothstep(8.,135.,depth));
      uv.y-=(.012+.050*chop)*flat1;
      if(min(uv.x,uv.y)>.0&&max(uv.x,uv.y)<1.){
        float soft=1.1+1.5*smoothstep(20.,150.,depth);
        refl=textureLod(lake,uv,soft).rgb*.5+(textureLod(lake,uv+vec2(0.,.014),soft).rgb+textureLod(lake,uv-vec2(0.,.014),soft).rgb)*.25;
      }
    }
  #endif
  vec3 bulb=lantern-wp;
  float bulb2=dot(bulb,bulb);
  vec3 color=mix(base,refl,min(.92,.030+fresnel*1.12));
  float gleam=mix(9.,64.,hush);
  // The sun lies on the water as a broken road, not as a tan on the whole of it: what is spread wide is kept faint,
  // and only the facets that lean the right way flash.
  float road=max(0.,dot(r,sunDir)),facet=smoothstep(.50,.80,chips*.6+a.b*.4);
  color+=waterLight*day*(.74*(gleam+2.)/49.*power(road,gleam)*mix(.34,1.,hush)*(.55+1.1*facet)+.035*pow9(road))*(.45+.55*lee);
  if(bulb2<9000.){
    float tight=mix(9.,69.,hush),glint=(tight+2.)/71.*power(dot(r,bulb*inversesqrt(max(bulb2,.0001))),tight);
    vec3 copper=portLight*glint*79./(60.+bulb2);
    color+=copper*(.78+signal*1.75);
  }
  if(fireCount>0)color+=fireOn(wp,n,r,vec3(.010,.017,.021)+.05*smoothstep(.80,.97,chips),vec3(.10+.5*fresnel),mix(.72,.34,hush));
  // Crests break where the wind is hardest.
  foam=max(foam,smoothstep(.80,.97,chips+(crest-.16)*.55)*(.10+.75*gust)*hush);
  color=mix(color,skyLight*.150+waterLight*.085,min(.62,foam));
  gl_FragColor=vec4(haze(color,d,depth*.46,.0),1.);
  #include <colorspace_fragment>
}
`;
const rainVertex=fireShaderBy('MOBILE')+/*glsl*/`
uniform float time;
varying float light;varying vec3 warm;
void main(){
  vec3 w=position;
  float speed=19.+fract(w.x*.243)*11.;
  w.y-=time*speed;w.x-=time*3.6;
  w=mod(w+vec3(18.,12.,18.)-cameraPosition,vec3(36.,24.,36.))-vec3(18.,12.,18.);
  vec3 pin=w+cameraPosition;
  pin.y+=uv.y;pin.x+=uv.y*3.6/speed;
  float depth=length(w);
  light=step(.18,pin.y)*smoothstep(.46,2.8,depth)*(1.-smoothstep(5.,18.,depth))*(1.-abs(uv.x)*.33);
  #ifdef RAIN_ROOF
  // Follow the drop back up the wind to the roof it had to pass.
  vec3 entry=pin+vec3(max(0.,RAIN_ROOF-pin.y)*3.6/speed,0.,0.);
  if(pin.y<RAIN_ROOF)light*=1.-RAIN_COVER(entry);
  #endif
  // A drop is a lens: it carries the light of whatever burns near it.
  warm=fireIn(pin);
  vec4 mv=viewMatrix*vec4(pin,1.);
  mv.x+=uv.x*(.0023+.00029*depth);
  gl_Position=projectionMatrix*mv;
}
`;
const rainFragment=/*glsl*/`
varying float light;varying vec3 warm;
void main(){
  float glow=max(warm.r,max(warm.g,warm.b));
  gl_FragColor=vec4(vec3(.46,.59,.68)+warm*.55,min(.55,.137*light*(1.+.8*glow)));
  #include <colorspace_fragment>
}
`;
// Each eye projects the same small wind-carried particle in world space.
// No streaks through the dashboard, no full-screen snow texture.
const spindriftVertex=/*glsl*/`
uniform float time;
varying float amount;
varying vec2 pointUV;
void main(){
  float seed=fract(position.x*.2423+position.z*.531);
  float turn=sin(time*(1.9+seed)+position.y*4.6);
  vec3 p=position;
  p.y-=time*(.94+.83*seed);
  p.x-=time*1.851+.48*turn;
  p.z+=time*.38+.38*sin(position.x+time+turn);
  vec3 size=vec3(36.,24.,36.);
  vec3 relative=mod(p+.5*size-cameraPosition,size)-.5*size;
  vec3 source=relative+cameraPosition;
  float dist=length(relative);
  amount=smoothstep(1.89,3.45,dist)*(1.-smoothstep(7.,12.,dist))*(.44+.31*turn+.25*seed);
  amount*=smoothstep(-13.,-5.,source.y);
  vec4 view=viewMatrix*vec4(source,1.);
  pointUV=vec2(uv.x,(uv.y*2.-1.));
  view.xy+=pointUV*(.013+.012*seed+dist*.00083);
  gl_Position=projectionMatrix*view;
}
`;
const spindriftFragment=/*glsl*/`
varying float amount;
varying vec2 pointUV;
void main(){
  gl_FragColor=vec4(.81,.89,.97,.72*amount*(1.-smoothstep(.0,1.,dot(pointUV,pointUV))));
  #include <colorspace_fragment>
}
`;
// A roof over the whole field: `over` is its outline and `wells` its openings, each [x0,z0,x1,z1].
const metre=v=>Number.isInteger(v)?v+'.':String(v);
const inside=([x0,z0,x1,z1])=>`step(abs(p.x-(${metre((x0+x1)/2)})),${metre((x1-x0)/2)})*step(abs(p.z-(${metre((z0+z1)/2)})),${metre((z1-z0)/2)})`;
const roofed=roof=>roof?{RAIN_ROOF:metre(roof.y),'RAIN_COVER(p)':`(${inside(roof.over)}*(1.-min(1.,${roof.wells.map(inside).join('+')||'0.'})))`}:{};
function rainfall(root,uniforms,compact,roof=null){
  const snow=!!uniforms.frost?.value;
  const random=sequence(90),pos=[],tex=[],idx=[];
  for(let i=0;i<(compact?510:3990);i++){
    const x=random()*36,y=random()*24,z=random()*36,l=snow?1:.085+random()*.53,j=i*4;
    for(let k=0;k<4;k++)pos.push(x,y,z);
    tex.push(-1,0,1,0,1,l,-1,l);idx.push(j,j+1,j+2,j,j+2,j+3);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('uv',new T.Float32BufferAttribute(tex,2));g.setIndex(idx);
  const rain=new T.Mesh(g,new T.ShaderMaterial({vertexShader:snow?spindriftVertex:rainVertex,fragmentShader:snow?spindriftFragment:rainFragment,uniforms,defines:{...compact?{MOBILE:1}:{},...roofed(roof)},transparent:true,depthWrite:false}));
  rain.name=snow?'blowing snow':'slant-rain';rain.frustumCulled=false;rain.renderOrder=4;root.add(rain);return rain;
}
export function dockAir(root,compact=false,config={}){
  // sunMist: how much the low air glows toward the sun. A chapter whose sun stands behind something huge has less of it.
  const values={field:fieldMap(),time:0,signal:0,fog:.0082,wet:.86,flash:0,downpour:0,sunMist:.68,
    portLight:new T.Vector3(1.67,.475,.13),
    skyLight:new T.Vector3(.66,.803,.97),waterLight:new T.Vector3(.78,.615,.481),
    air:new T.Vector3(.165,.212,.257),sunDir:new T.Vector3(-.304,.195,-1.).normalize(),
    lantern:new T.Vector3(0,5,-17),spot:new T.Vector3(3,10,8),...config};
  const uniforms=Object.fromEntries(Object.entries(values).map(([key,value])=>[key,{value}]));
  Object.assign(uniforms,fireUniforms,lensUniforms);
  const defines={...compact?{MOBILE:1}:{},...config.bulk?{GIANT:1}:{}};
  const shelf={...defines,...roofed(config.roof)};
  if(config.optical)shelf.OPTICAL=1;
  if(config.launchLane)shelf.LAUNCH_LANE=1;
  if(config.frost)shelf.FROST=1;
  if(config.lastPoint)shelf.GO_BOARD=1;
  if(config.berthLight)shelf.BERTH_LIGHT=1;
  if(config.lampChart)shelf.LAMP_POOLS=1;
  if(config.harborView)shelf.QUAY_VIEW=1;
  if(config.collarLight)shelf.COLLARS=1;
  if(config.clouds){shelf.CLOUDSCAPE=1;if(compact)shelf.VEIL_VERTEX=1;uniforms.billow=headsUniform;}
  const alloy=new T.ShaderMaterial({uniforms,defines:shelf,vertexShader:platesVertex,fragmentShader:platesFragment});
  const sky=new T.Mesh(new T.SphereGeometry(580,32,14),new T.ShaderMaterial({uniforms,defines:config.clouds?{...defines,CLOUDSCAPE:1,...'clearing' in config?{CLEARING:1}:{}}:defines,
    side:T.BackSide,depthWrite:false,vertexShader:skyVertex,fragmentShader:skyFragment}));
  sky.name='salt-clouds';sky.frustumCulled=false;sky.renderOrder=2;root.add(sky);
  const wu={...uniforms,lake:{value:null},mirrorVP:{value:new T.Matrix4()},reflectance:{value:0}};
  const finish=Boolean(!compact&&config.berthLight);
  const shadows=finish?movingShadows(uniforms):null;
  if(finish){
    shelf.BREAKWATER=1;
    Object.assign(uniforms,{lake:wu.lake,mirrorVP:wu.mirrorVP,reflectance:wu.reflectance},cutUniforms);
    alloy.alphaToCoverage=true;
    root.userData.prepareEquipment=berthFinish(uniforms);
  }
  if(config.shores)wu.shores=uniforms.shores;
  const water=new T.Mesh(new T.PlaneGeometry(1590,1590),new T.ShaderMaterial({uniforms:wu,defines:{...sky.material.defines,...config.shores?{SHORES:config.shores.length}:{}},
    vertexShader:whole,fragmentShader:tideFragment}));
  water.rotation.x=-PI/2;water.name='floodplain';root.add(water);
  const rain=rainfall(root,uniforms,compact,config.roof);
  const rainMax=rain.geometry.index.count;
  let reflection=null,mirror=null,reflectFrame=0;
  const f=new T.Vector3(),up=new T.Vector3(),surface=new T.Plane(),plane=new T.Vector4(),q=new T.Vector4();
  return {alloy,uniforms,water,sky,rain,shadows,
    tick(t,signal,at=null,flash=0){
      uniforms.time.value=t;uniforms.signal.value=signal;uniforms.flash.value=flash;
      uniforms.downpour.value=rain.visible&&!uniforms.frost?.value?1:0;
    },
    setRainDensity(ratio=1){
      const clamped=Math.max(0,Math.min(1,ratio));
      const quads=Math.floor((rainMax/6)*clamped);
      rain.geometry.setDrawRange(0,quads*6);
      rain.visible=quads>0&&rain.userData.enabled!==false;
    },
    reflect(renderer,scene,camera,pivot=0,scale=.45,stride=1){
      if(compact||renderer.xr.isPresenting||!water.visible||scale<=0||stride<=0||!renderer.extensions.has('EXT_color_buffer_float')){
        if(wu.reflectance.value){wu.reflectance.value=0;}
        return;
      }
      if(stride>1&&reflection&&wu.lake.value&&(reflectFrame%stride)!==0){
        reflectFrame++;wu.reflectance.value=1;return;
      }
      reflectFrame++;
      const w=Math.max(128,Math.min(940,Math.ceil(renderer.domElement.width*scale))),h=Math.max(72,Math.round(w/camera.aspect));
      if(!reflection){
        reflection=new T.WebGLRenderTarget(w,h,{type:T.HalfFloatType,colorSpace:T.LinearSRGBColorSpace,
          generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter});
        mirror=new T.PerspectiveCamera();
      }
      reflection.setSize(w,h);
      camera.updateMatrixWorld();
      camera.getWorldPosition(mirror.position);
      const eye=mirror.position.y;
      mirror.position.y=2*(finish?0:pivot)-eye;
      camera.getWorldDirection(f);f.y*=-1;f.add(mirror.position);
      up.set(0,1,0).transformDirection(camera.matrixWorld);up.y*=-1;
      mirror.up.copy(up);mirror.lookAt(f);
      mirror.projectionMatrix.copy(camera.projectionMatrix);mirror.updateMatrixWorld();
      if(finish&&eye>.08){
        // Replace the mirror near plane with y=+0.018 in camera space.
        // Otherwise the undercroft fills every puddle when the eye is low.
        surface.normal.set(0,1,0);surface.constant=-.018;
        surface.applyMatrix4(mirror.matrixWorldInverse);
        plane.set(surface.normal.x,surface.normal.y,surface.normal.z,surface.constant);
        q.set(Math.sign(plane.x),Math.sign(plane.y),1,1).applyMatrix4(camera.projectionMatrixInverse);
        const dot=plane.dot(q);
        if(dot>.0001){
          plane.multiplyScalar(2/dot);
          const p=mirror.projectionMatrix.elements;
          p[2]=plane.x;p[6]=plane.y;p[10]=plane.z+1;p[14]=plane.w;
          mirror.projectionMatrixInverse.copy(mirror.projectionMatrix).invert();
        }
      }
      wu.mirrorVP.value.multiplyMatrices(mirror.projectionMatrix,mirror.matrixWorldInverse);
      wu.lake.value=null;wu.reflectance.value=0;
      const target=renderer.getRenderTarget(),wet=rain.visible,cut=cutUniforms.cutOn.value,hair=lensUniforms.hair.value;
      water.visible=rain.visible=false;cutUniforms.cutOn.value=0;lensUniforms.hair.value=2/h;root.userData.mirrorTrim?.(true);
      try{renderer.setRenderTarget(reflection);renderer.render(scene,mirror);}
      finally{
        root.userData.mirrorTrim?.(false);
        renderer.setRenderTarget(target);water.visible=true;rain.visible=wet;cutUniforms.cutOn.value=cut;lensUniforms.hair.value=hair;
        wu.lake.value=reflection.texture;wu.reflectance.value=1;
      }
    },
    clearMirror(){shadows?.clear();reflection?.dispose();reflection=mirror=null;wu.reflectance.value=0;wu.lake.value=null;}
  };
}


// All lenses of a rigid assembly share one additive impostor draw. The light
// centres are actual mesh locations and pass depth tests in each eye.
export class Lenses{
  constructor(){this.positions=[];this.radiance=[];this.extent=[];this.index=[];}
  add(x,y,z,col,w,h=w,signal=false){
    const i=this.positions.length/3,{r,g,b}=rgb.set(col);
    for(let k=0;k<4;k++){
      this.positions.push(x,y,z);this.radiance.push(r,g,b);
      this.extent.push(k===0||k===3?-w:w,k<2?-h:h,signal?1:0);
    }
    this.index.push(i,i+1,i+2,i,i+2,i+3);return this;
  }
  // Collect only opt-in fixtures. The ferry, service arms and other moving
  // assemblies keep their own transform and follow their original parent.
  collect(parent,env){
    if(!env.fixedLights)return;
    const pt=new T.Vector3(),local=new T.Matrix4();
    parent.updateWorldMatrix(true,false);
    const inv=parent.matrixWorld.clone().invert();
    for(const [host,lights] of env.fixedLights){
      host.updateWorldMatrix(true,false);local.multiplyMatrices(inv,host.matrixWorld);
      const base=this.positions.length/3;
      for(let i=0;i<lights.positions.length;i+=3){
        pt.fromArray(lights.positions,i).applyMatrix4(local);
        this.positions.push(pt.x,pt.y,pt.z);
      }
      this.radiance.push(...lights.radiance);this.extent.push(...lights.extent);
      for(const i of lights.index)this.index.push(i+base);
    }
    env.fixedLights=null;
  }
  // The same lamps for the air pass: place, colour, strength, blinking or not.
  field(){
    const count=this.positions.length/12,data=new Float32Array(count*8);
    for(let i=0;i<count;i++){
      const k=i*12,w=Math.abs(this.extent[k]),h=Math.abs(this.extent[k+1]);
      data.set([this.positions[k],this.positions[k+1],this.positions[k+2],this.radiance[k],this.radiance[k+1],this.radiance[k+2],
        Math.min(6,Math.sqrt(w*h)),this.extent[k+2]],i*8);
    }
    return {data,count};
  }
  mesh(parent,env,fixed=false){
    if(fixed&&env.fixedLights){env.fixedLights.push([parent,this]);return;}
    const geo=new T.BufferGeometry();
    for(const [name,array] of [['position',this.positions],['light',this.radiance],['extent',this.extent]])geo.setAttribute(name,new T.Float32BufferAttribute(array,3));
    geo.setIndex(this.index);
    // A lamp on a wall that is left out of the picture goes dark with it.
    const mesh=new T.Mesh(geo,new T.ShaderMaterial({uniforms:env.uniforms,transparent:true,blending:T.AdditiveBlending,
      defines:env.uniforms.cutOn?{CUTAWAY:1}:{},depthWrite:false,vertexShader:/*glsl*/`
      #ifdef CUTAWAY
      `+cutChunk+/*glsl*/`
      #endif
      attribute vec3 light,extent;
      varying vec3 power;
      varying vec2 off;
      uniform float signal;
      void main(){
        vec4 pt=modelViewMatrix*vec4(position,1.);
        pt.xy+=extent.xy;pt.z+=.084;
        gl_Position=projectionMatrix*pt;
        off=sign(extent.xy);
        power=light*mix(1.,signal,extent.z)*(.32+.68*smoothstep(-170.,.0,pt.z));
        #ifdef CUTAWAY
        power*=1.-cutaway((modelMatrix*vec4(position,1.)).xyz);
        #endif
      }`,fragmentShader:/*glsl*/`
      varying vec2 off;
      varying vec3 power;
      void main(){
        float r=dot(off,off);
        float haze=(.012/(.018+r))*(1.-smoothstep(.28,1.,r));
        gl_FragColor=vec4(power,haze);
        #include <colorspace_fragment>
      }`}));
    mesh.name='mist-halos';mesh.renderOrder=3;parent.add(mesh);return mesh;
  }
}
// Lettering stands in the same air as the wall that carries it: painted signs take the chapter's daylight, and both kinds
// sink into its haze with distance.
function weatherInk(material,lit){
  const {placeSky,placeKey,placeAir,placeFog}=placeUniforms;
  material.defines={FIELD_INK:'',...lit?{INK_LIT:''}:{}};
  material.customProgramCacheKey=()=>'field-ink'+(lit?'-lit':'');
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{placeSky,placeKey,placeAir,placeFog});
    shader.vertexShader='varying vec3 inkAt;\n'+shader.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\ninkAt=(modelMatrix*vec4(transformed,1.)).xyz;');
    shader.fragmentShader='varying vec3 inkAt;uniform vec3 placeSky,placeKey,placeAir;uniform float placeFog;\n'+
      shader.fragmentShader.replace('#include <opaque_fragment>',`
      float inkFog=min(.93,1.-exp(-max(0.,distance(cameraPosition,inkAt)-11.)*placeFog*(.58+.62*exp(-.04*max(inkAt.y,0.)))));
      #ifndef INK_LIT
        outgoingLight*=clamp(placeSky*.95+placeKey*.52+.09,vec3(.34),vec3(1.));
      #endif
      outgoingLight=mix(outgoingLight,placeAir*1.05,inkFog*(1.-.35*step(1.01,max(outgoingLight.r,max(outgoingLight.g,outgoingLight.b)))));
      #include <opaque_fragment>`);
  };
}
export function stencil(parent,label,x,y,z,w,h,{tone='#e98a43',angle=0,glow=1,plate='#101417',weight=800,flat=false}={}){
  const c=document.createElement('canvas');c.width=768;c.height=Math.max(92,Math.round(768*h/w));
  const g=c.getContext('2d');
  if(plate){g.fillStyle=plate;g.fillRect(0,0,c.width,c.height);}
  g.textBaseline='middle';g.textAlign='center';g.fillStyle=tone;
  g.font=weight+' '+Math.round(c.height*.789)+'px "Raven KR","Malgun Gothic",sans-serif';
  if(label==='\u23fb'){
    // The power mark is drawn, not typed: few fonts carry it.
    const r=c.height*.33,cx=c.width*.5,cy=c.height*.53;
    g.strokeStyle=tone;g.lineWidth=c.height*.085;g.lineCap='round';
    g.beginPath();g.arc(cx,cy,r,-Math.PI*.5+.62,Math.PI*1.5-.62);g.stroke();
    g.beginPath();g.moveTo(cx,cy-r*1.18);g.lineTo(cx,cy-r*.12);g.stroke();
  }else g.fillText(label,c.width*.5,c.height*.548,c.width*.92);
  if(glow>1){
    // The cell lines belong to the lit letters. Without a plate there is nothing else to draw them on.
    if(!plate)g.globalCompositeOperation='source-atop';
    g.fillStyle='#14131da8';
    for(let j=0;j<c.height;j+=7)g.fillRect(0,j,c.width,2);
    for(let j=0;j<c.width;j+=7)g.fillRect(j,0,2,c.height);
  }
  const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;
  const m=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map:t,transparent:!plate,depthWrite:!!plate}));
  m.material.color.multiplyScalar(glow);m.position.set(x,y,z);weatherInk(m.material,glow>1);
  if(flat){m.rotation.set(-PI*.5,0,angle);m.material.polygonOffset=true;m.material.polygonOffsetFactor=-2;m.material.polygonOffsetUnits=-2;}else m.rotation.y=angle;
  m.name='enamel '+label;parent.add(m);return m;
}
