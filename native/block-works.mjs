// What the blocks inside a late chapter's flight limits are built as.
// The plan gives each block a footprint and a height. Here it becomes the thing it is in that place: a customs tower,
// a cooling column, a wall of boxes, a stack of loudspeakers. Every solid part goes through the Plates calls that
// tools/dock_structures.mjs records, so a hull meets what is drawn and nothing else.
// A railing stands .74 and a door 1.6: small enough to make a machine look like one.
import {Plot} from './harbor-works.mjs';
const {PI,sin,cos,max,min,round,abs,hypot}=Math,TAU=2*PI;
const soot=0x0d1013,ink=0x12181c,red=0xff4a2a;

// One face of a block, or its roof. u runs along the wall, v out of it, y up.
class Wall extends Plot{
  constructor(b,l,low,rng,tone,x,z,dir,w,h){super(b,l,low,rng,tone,null,x,z,dir);this.w=w;this.h=h;}
  // w: across the member in the plane of the wall. d: out of it.
  strut(u0,y0,v0,u1,y1,v1,w,tint,mode=0,d=w){
    const [ax,az]=this.at(u0,v0),[bx,bz]=this.at(u1,v1);
    if(w!==d&&this.ox&&abs(bz-az)<=.9*hypot(bx-ax,y1-y0,bz-az))[w,d]=[d,w];
    this.b.beam(ax,y0,az,bx,y1,bz,w,tint,mode,d);
  }
  plate(u,y,v,du,h,tint,mode=0,taper=1){const [x,z]=this.at(u,v);this.b.face(x,y,z,this.oz*du,0,-this.ox*du,0,h,0,tint,mode,taper);}
  disc(u,y,v,r,tint,mode=0,seg=this.low?8:20){
    this.skin([Array.from({length:seg+1},(_,j)=>[u+r*sin(j*TAU/seg),y+r*cos(j*TAU/seg),v]),Array.from({length:seg+1},()=>[u,y,v])],tint,1,{ring:true,mode});
  }
  // A cone of paper or a rim of steel, from one ring to the next.
  cone(u,y,v0,r0,v1,r1,tint,seg=this.low?8:20){
    const ring=(r,v)=>Array.from({length:seg+1},(_,j)=>[u+r*sin(j*TAU/seg),y+r*cos(j*TAU/seg),v]);
    this.skin([ring(r0,v0),ring(r1,v1)],tint,1,{ring:true});
  }
  rail(u0,u1,y,v,tint=this.tone.trim){
    const c=(u0+u1)/2,L=abs(u1-u0),n=max(1,round(L/1.8));
    this.box(c,y+.74,v,L,.08,.08,tint);
    if(this.low)return;
    this.box(c,y+.40,v,L,.05,.05,tint);
    for(let i=0;i<=n;i++)this.box(u0+(u1-u0)*i/n,y+.37,v,.06,.74,.06,tint);
  }
  walk(u0,u1,y,out,tint=this.tone.trim){
    const c=(u0+u1)/2,L=abs(u1-u0),{steel,dark}=this.tone,n=max(1,round(L/3.4));
    this.box(c,y-.08,out/2,L,.16,out,dark);
    this.box(c,y-.13,out,L+.06,.32,.1,steel);
    this.rail(u0,u1,y,out-.05,tint);
    for(const u of [u0,u1])this.box(u,y+.74,out/2,.08,.08,out,tint);
    if(!this.low)for(let i=0;i<=n;i++){const u=c+(i/n-.5)*(L-.5);this.strut(u,y-.2,out-.15,u,y-1.05,.04,.12,steel);}
  }
  flight(u0,y0,u1,y1,v,wide,tint=this.tone.trim){
    const {steel,dark}=this.tone,m=this.low?0:max(4,round(abs(y1-y0)/.44));
    this.strut(u0,y0-.14,v,u1,y1-.14,v,.08,dark,0,wide);
    for(const e of [-1,1])this.strut(u0,y0,v+e*wide/2,u1,y1,v+e*wide/2,.28,steel,0,.07);
    this.strut(u0,y0+.8,v+wide/2,u1,y1+.8,v+wide/2,.07,tint);
    for(let i=1;i<m;i++){const t=i/m;this.box(u0+(u1-u0)*t,y0+(y1-y0)*t+.02,v,.34,.05,wide-.1,steel);}
    if(m)for(const t of [.03,.5,.97])this.box(u0+(u1-u0)*t,y0+(y1-y0)*t+.4,v+wide/2,.06,.8,.06,tint);
  }
  door(u,y,v=0,tint=this.tone.trim){
    const {dark,lit}=this.tone;
    this.box(u,y+.9,v+.07,1.24,1.96,.16,dark);
    this.box(u,y+.82,v+.13,.86,1.62,.12,tint);
    this.box(u,y+2.04,v+.24,.66,.12,.4,lit,3.1);
    this.lamp(u,y+1.96,v+.46,2.3,1.5);
  }
  // A roller shutter with its box, its guides and the light over it.
  shutter(u,y,w,h,v=0,tint=this.tone.trim){
    const {dark,steel,lit}=this.tone;
    this.box(u,y+h/2,v+.05,w,h,.14,tint);
    for(const e of [-1,1])this.box(u+e*(w/2+.14),y+h/2,v+.14,.3,h+.2,.36,dark);
    this.box(u,y+h+.32,v+.24,w+.7,.7,.62,steel);
    if(!this.low)for(let i=1;i<7;i++)this.box(u,y+h*i/7,v+.14,w-.1,.07,.08,dark);
    this.box(u,y+h+.02,v+.66,w*.5,.11,.2,lit,2.9);
    this.lamp(u,y+h-.05,v+.8,min(5,w),1.7);
  }
  // A main running up the wall on its saddles.
  main(u,y0,y1,v,r,tint){
    const seg=this.low?7:14,{steel}=this.tone,n=this.low?1:max(1,round((y1-y0)/5.2));
    this.tube(u,(y0+y1)/2,v,r,y1-y0,tint,seg);
    for(let i=0;i<=n;i++){const y=y0+.4+(y1-y0-.8)*i/n;this.tube(u,y,v,r+.13,.24,steel,seg);if(!this.low)this.box(u,y-.3,v/2,r*1.5,.16,v,steel);}
  }
  ladder(u,y0,y1,v,tint=this.tone.trim){
    for(const e of [-1,1])this.box(u+e*.24,(y0+y1)/2+.4,v,.06,y1-y0+.8,.06,tint);
    if(this.low)return;
    for(let y=y0+.3;y<y1;y+=.62)this.box(u,y,v,.46,.05,.05,tint);
    for(let y=y0+2.4;y<y1;y+=1.9){
      const k=[[-.36,0],[-.3,.5],[0,.72],[.3,.5],[.36,0]];
      for(let i=1;i<5;i++)this.strut(u+k[i-1][0],y,v+k[i-1][1],u+k[i][0],y,v+k[i][1],.05,tint);
    }
  }
}

class Site{
  constructor(b,l,low,rng,tone,sig,o){
    Object.assign(this,{b,l,low,rng,tone,sig,o});
    const {x,z,w,d,h}=o,side=(dir,X,Z,wide)=>new Wall(b,l,low,rng,tone,X,Z,dir,wide,h);
    const front=side(1,x,z+d/2,w),right=side(0,x+w/2,z,d),back=side(3,x,z-d/2,w),left=side(2,x-w/2,z,d);
    this.walls=[front,right,back,left];this.front=front;
    // The two faces that look at the fight. The rest are there for whoever flies round.
    this.inner=abs(x)<4?right:x<0?right:left;this.shown=[front,this.inner];
    this.roof=side(1,x,z,w);
  }
  // One course right round the block.
  belt(y,h,out,tint,mode=0){const {x,z,w,d}=this.o;this.b.box(x,y,z,w+2*out,h,d+2*out,tint,mode);}
  corners(f){const {x,z,w,d}=this.o;for(const e of [-1,1])for(const g of [-1,1])f(x+e*w/2,z+g*d/2,e,g);}
  parapet(high,thick,tint){for(const p of this.walls)p.box(0,this.o.h+high/2,-thick/2,p.w,high,thick,tint);}
  beacons(y=0){const {w,d,h}=this.o,p=this.roof;for(const e of [-1,1]){p.box(e*(w/2-.4),h+y+.5,e*(d/2-.4),.26,1,.26,this.tone.steel);p.box(e*(w/2-.4),h+y+1.15,e*(d/2-.4),.36,.4,.36,red,5);p.lamp(e*(w/2-.4),h+y+1.2,e*(d/2-.4),2.6,2.6,red,true);}}
}
// Plant on a flat roof: housings with a grille and a hub, a hut, a rack of aerials.
function fans(s,n,r,y=0){
  const p=s.roof,{w,d,h}=s.o,{steel,dark,cap}=s.tone,along=w>=d,L=max(w,d);
  for(let i=0;i<n;i++){
    const t=(i-(n-1)/2)*min(r*2.7,(L-1)/n),u=along?t:0,v=along?0:t;
    p.tube(u,h+y+.75,v,r,1.5,steel,s.low?9:20,0,r*.93);
    p.tube(u,h+y+1.5,v,r*.82,.12,soot,s.low?9:20);
    if(s.low)continue;
    for(let k=0;k<5;k++)p.box(u+(k-2)*r*.32,h+y+1.6,v,.07,.07,r*1.5,cap);
    p.tube(u,h+y+1.6,v,r*.22,.2,dark,10);
  }
}
function hut(s,u,v,w,d,high,y=0){
  const p=s.roof,{h}=s.o,{wall,cap,lit}=s.tone;
  p.box(u,h+y+high/2,v,w,high,d,wall);p.box(u,h+y+high+.1,v,w+.5,.24,d+.5,cap);
  p.box(u,h+y+high*.62,v+d/2+.03,w*.6,.5,.08,lit,1.7);
}
function aerials(s,u,v,k,y=0){
  const p=s.roof,{h}=s.o,{steel,trim}=s.tone;
  for(let i=0;i<k.length;i++){
    const e=(i-(k.length-1)/2)*.9;
    p.box(u+e,h+y+k[i]/2,v+(i%2)*.7,.13,k[i],.13,i%2?trim:steel);
    if(!s.low)for(const t of [.62,.8])p.box(u+e,h+y+k[i]*t,v+(i%2)*.7,.9-.3*t,.06,.06,steel);
  }
  p.lamp(u,h+y+max(...k)+.2,v,2.2,2.2,red,true);
}

const dress={
  // Dressed stone, tall arched windows and a copper hat.
  masonry(s,{hat=true}={}){
    const {b,o,tone,low}=s,{wall,cap,trim,steel,dark,lit}=tone,{x,z,w,d,h}=o,first=min(5.6,h*.4),copper=0x4c6a5e,stone=0x8b8171;
    b.box(x,h/2,z,w-.2,h,d-.2,wall,.35);
    s.belt(1,2,.42,stone);s.belt(first,.5,.34,stone);s.belt(h-2.1,.4,.3,stone);s.belt(h-.4,.8,.72,stone);s.belt(h-1.05,.5,.44,cap);
    for(const p of s.walls){
      const n=max(2,round((p.w-1.4)/(low?4.8:3.5))),pitch=(p.w-1.1)/n,W=pitch-1.35,y0=first+.9,y1=h-3.2-W/2;
      for(let i=0;i<=n;i++){
        const u=(i-n/2)*pitch;
        p.box(u,(first+h-2.3)/2,.18,.8,h-2.3-first,.42,stone);
        if(!low){p.box(u,h-2.75,.24,1.06,.4,.6,cap);p.box(u,first+.5,.24,1.06,.5,.6,cap);}
      }
      for(let i=0;i<n;i++){
        const u=(i+.5-n/2)*pitch;
        if(y1-y0>1.4){
          p.plate(u,(y0+y1)/2,.05,W,y1-y0,ink,-1.4);p.disc(u,y1,.035,W/2,ink);
          if(!low){p.cone(u,y1,.10,W/2+.26,.10,W/2,stone,24);for(const e of [-1,1])p.box(u+e*(W/2+.12),(y0+y1)/2,.08,.26,y1-y0,.16,stone);p.box(u,y1+W/2+.12,.2,.42,.7,.36,cap);}
          p.box(u,y0-.14,.26,W+.7,.24,.56,cap);
        }
        // The arcade at the foot: shutters and lit doors by turns.
        const top=first-.5,H=top-2.2;
        if(H>1.2){p.plate(u,2.1+H/2,.05,W,H,(i+n)%2?dark:trim,(i+n)%3===0?-1.2:0);}
        if(!low&&i%2===0){p.box(u+pitch/2,3.3,.6,.12,.5,.7,steel);p.box(u+pitch/2,3,.9,.3,.42,.3,lit,3.2);p.lamp(u+pitch/2,3,1.1,2.4,2.4);}
      }
      if(!low)for(let u=-p.w/2+.3;u<p.w/2;u+=.92)p.box(u,h-1.36,.5,.36,.3,.5,cap);
    }
    // A copper roof, but never over something that already stands up there.
    if(hat){
      b.box(x,h+.9,z,w*.94,1.8,d*.94,copper,0,0,0,.5);
      if(!low)for(let i=0;i<7;i++)b.box(x,h+1.02,z+(i-3)*d/7.6,w*.95,1.66,.18,0x3b5449,0,0,0,.52);
    }
  },
  // The gate at the head of the old quay: two piers, a lintel with its brackets, a parapet.
  gate(s){
    const {b,l,low,rng,tone,sig,o}=s,{cap,wall}=tone,{x,z,d,h}=o,stone=0x8b8171,W=9.2,foot=h-4.6;
    for(const e of [-1,1])dress.masonry(new Site(b,l,low,rng,tone,sig,{id:'pier',x:x+e*(o.w/2-W/2+.4),z,w:W,d,h:foot}),{hat:false});
    const L=o.w+1.6;
    b.box(x,h-2.2,z,L,3.6,d+.9,wall);b.box(x,h-4.2,z,L+.5,.5,d+1.4,stone);b.box(x,h-.1,z,L+1.3,.8,d+2.3,stone);b.box(x,h+.8,z,L*.62,1.2,d*.6,stone);b.box(x,h+1.55,z,L*.64,.3,d*.66,cap);
    for(const p of [s.front,s.walls[2]]){
      const n=low?8:26;for(let i=0;i<n;i++)p.box((i+.5-n/2)*L/n,h-.75,.85,.42,.5,.6,cap);
      for(const e of [-1,1]){p.box(e*(o.w/2-W-.3),h-5.6,-1.4,1.1,2.2,1.6,cap,0,1);p.box(e*(o.w/2-W-1),h-4.9,-1.4,.9,.9,1.4,cap);}
    }
    for(const e of [-1,1])b.box(x+e*L*.44,h+1.1,z,2.2,1.8,2.2,stone,0,0,0,.8);
  },
  // A works building: bays of shutters, tall glass and louvres under a canopy.
  hall(s,{sign=0,snow=false,eaves=0,roof=true}={}){
    const {b,o,tone,low}=s,{wall,cap,trim,steel,dark,lit,pad}=tone,{x,z,w,d,h}=o,long=w>=d;
    s.belt(.7,1.4,.4,pad);s.belt(h-.5,.5,.5,steel);
    for(const p of s.walls){
      const wide=p.w>=max(w,d)-.1,n=max(1,round(p.w/(low?9:6.4))),pitch=p.w/n,main=s.shown.includes(p)&&wide;
      for(let i=0;i<=n;i++)p.box((i-n/2)*(p.w-.7)/n,h/2,.22,.6,h,.5,steel);
      for(let i=0;i<n;i++){
        const u=(i+.5-n/2)*pitch,W=pitch-1.5,quiet=sign&&p===s.front&&abs(u)<sign,kind=(i+(p===s.front?0:1))%3;
        if(main&&(kind===0||quiet))p.shutter(u,1.4,W,min(4.4,h*.36),.02,trim);
        else if(h>9)p.plate(u,1.6+min(4.4,h*.36)/2,.05,W,min(4.4,h*.36),wall,-4);
        if(quiet)continue;
        const base=min(6.6,h*.52),tiers=h>24?2:1,H=(h-1.5-base)/tiers-(tiers-1)*.7;
        if(H<1.6)continue;
        for(let t=0;t<tiers;t++){
          const y0=base+t*(H+1.4),y1=y0+H;
          if((kind+t)%3===1){
            // Louvres: blades over a dark mouth.
            p.plate(u,(y0+y1)/2,.04,W,H,soot);
            const m=low?3:max(4,round(H/.62));
            for(let j=0;j<m;j++)p.box(u,y0+(j+.5)*H/m,.18,W,low?.5:.2,.34,steel);
          }else{
            p.plate(u,(y0+y1)/2,.05,W,H,wall,-4);
            if(!low){p.box(u,y1+.1,.2,W+.4,.18,.4,cap);p.box(u,y0-.1,.24,W+.4,.18,.46,cap);}
          }
        }
      }
      if(h>24)p.box(0,min(6.6,h*.52)+(h-1.5-min(6.6,h*.52))/2,.24,p.w,.6,.5,steel);
      if(!main)continue;
      const y=min(6,h*.46);
      p.box(0,y,1.02,p.w-.4,.24,2.04,dark);p.box(0,y-.02,2.06,p.w-.2,.44,.14,trim);
      const m=low?3:max(3,round(p.w/6));
      for(let i=0;i<m;i++){const u=(i+.5-m/2)*p.w/m;p.box(u,y-.18,1.3,1.5,.1,.26,lit,2.5);if(!low)p.strut(u,y+1.5,.1,u,y+.1,1.9,.08,steel);}
    }
    if(!roof)return;
    // Clerestory along the ridge, ventilators beside it.
    const L=long?w:d,D=long?d:w,R=s.roof,H=h+eaves,put=(t,q,y,a,hh,c,tint,mode=0)=>R.box(long?t:q,y,long?q:t,long?a:c,hh,long?c:a,tint,mode);
    put(0,0,H+1.1,L*.82,2.2,D*.34,steel);put(0,0,H+1.25,L*.8,1.1,D*.34+.1,lit,1.5);put(0,0,H+2.36,L*.84,.3,D*.46,snow?0xd9e2e6:cap);
    for(let i=0,m=low?2:max(2,round(L/11));i<m;i++)for(const e of low?[1]:[-1,1]){
      const t=(i+.5-m/2)*L/m,q=e*D*.36,u=long?t:q,v=long?q:t;
      R.tube(u,H+.6,v,.5,1.2,cap,low?7:12);R.tube(u,H+1.4,v,.82,.5,steel,low?7:12,0,.3);
    }
  },
  // Mains, a pressure vessel and the galleries that serve them.
  piped(s,{open=false}={}){
    const {b,o,tone,low,rng}=s,{wall,cap,trim,steel,dark,pad,lit}=tone,{h}=o,n=max(2,round(h/6)),lift=h/n;
    s.corners((X,Z)=>{b.box(X,h/2+.5,Z,.72,h+1,.72,steel);b.box(X,.7,Z,1.5,1.4,1.5,pad,0,0,0,.72);});
    for(let i=1;i<=n;i++)for(const p of s.walls)p.box(0,i*lift-.3,0,p.w,.5,.44,steel);
    for(const p of s.walls){
      const main=s.shown.includes(p),r=[.62,.36,.36,.5,.26,.36],tints=[cap,trim,cap,trim,wall,steel];
      let u=-p.w/2+1.4;
      for(let i=0;u<p.w/2-(main?4:1.2);i++){
        const R=r[(i+(main?0:2))%6]*(low?1.15:1),top=i%3===1?h*(.42+.3*rng()):h+.9;
        p.main(u+R,.3,top,.62+R,R,tints[i%6]);
        if(top<h)p.pipe([[u+R,top,.62+R],[u+R,top+R*1.4,.5+R*.6],[u+R,top+R*1.6,-.2]],R,tints[i%6]);
        else p.pipe([[u+R,top,.62+R],[u+R,top+.7,.3],[u+R,top+.8,-1.6]],R,tints[i%6]);
        if(!low&&i%2===0){p.cone(u+R,2.1,.62+2*R+.3,.42,.62+2*R+.3,.32,red);p.box(u+R,2.1,.62+2*R+.14,.1,.1,.3,dark);p.box(u+R,2.1,.62+2*R+.3,.7,.06,.05,red);}
        u+=2*R+(low?1.5:.5)+rng()*.5;
      }
      if(!main){for(let i=0;i<n;i++){const e=i%2?1:-1;p.strut(-e*p.w/2,i*lift+.2,.1,e*p.w/2,(i+1)*lift-.5,.1,.3,steel);}continue;}
      // The vessel hangs at the open end of the wall.
      const V=p.w/2-2.3,a=h*.2,c=h*.66,R=1.45;
      const [X,Z]=p.at(V,1.95),dome=[0,.45,.8,1].map(t=>[R*Math.sqrt(1-t*t),t*.8]);
      b.turned(X,Z,[...dome.slice().reverse().map(([q,y])=>[q,a-y]),...dome.map(([q,y])=>[q,c+y])],p===s.front?cap:wall,low?10:24);
      for(const t of low?[.5]:[.12,.5,.88])b.tube(X,a+(c-a)*t,Z,R+.09,.3,trim,low?10:24);
      p.box(V,a-1.2,1.3,2.2,.4,2.6,steel);if(!low)p.main(V,.2,a-.8,1.95,.24,trim);
      // Galleries on the ring beams, and a ladder between them.
      for(let i=1;i<n;i++){
        if(low&&i%2===0)continue;
        p.walk(-p.w/2+.3,p.w/2-4.1,i*lift,2.5);
        p.box(0,i*lift-.3,2.1,1,.1,.24,lit,2.6);p.lamp(0,i*lift-.4,2.2,2.6,1.5);
      }
      p.ladder(p.w/2-4,.2,(n-1)*lift,2.4);
    }
    if(!open){hut(s,-o.w*.2,0,o.w*.4,o.d*.5,2.1);}
    // A flare, and the header the mains run into.
    const R=s.roof;
    R.tube(o.w*.28,h+4.2,-o.d*.2,.34,8.4,cap,low?7:12);R.tube(o.w*.28,h+8.6,-o.d*.2,.6,.8,dark,low?7:12,0,.42);
    if(!low)for(const e of [-1,1])R.strut(o.w*.28+e*2.2,h,-o.d*.2+e*1.4,o.w*.28,h+5.6,-o.d*.2,.1,steel);
    R.strut(-o.w*.42,h+1.3,o.d*.16,o.w*.42,h+1.3,o.d*.16,.9,trim,0,.9);
    s.beacons();
  },
  // Poured to be shot at.
  bulwark(s){
    const {b,o,tone,low}=s,{wall,cap,trim,steel,dark,pad,lit}=tone,{x,z,w,d,h}=o;
    b.box(x,h/2,z,w-.04,h,d-.04,wall);
    b.box(x,min(2.4,h*.16),z,w+2.6,min(4.8,h*.32),d+2.2,pad,0,0,0,.84);
    s.belt(h-1.1,2.2,.55,wall);s.belt(h-2.5,.5,.3,cap);
    const rows=max(1,round((h-6)/6));
    for(const p of s.walls){
      const n=max(2,round(p.w/4.6)),pitch=(p.w-1.2)/n;
      for(let i=0;i<=n;i++)p.box((i-n/2)*pitch,h*.44,.34,.95,h*.88,.9,wall,0,i===0||i===n?1:.72);
      for(let j=0;j<rows;j++){
        const y=min(4.8,h*.32)+1.3+(j+.35)*(h-min(4.8,h*.32)-4)/rows;
        for(let i=0;i<n;i++){
          const u=(i+.5-n/2)*pitch;
          p.plate(u,y,.05,pitch-1.1,.5,soot);
          p.box(u,y+.55,.5,pitch-.8,.34,1.05,cap);p.box(u,y-.42,.3,pitch-.8,.26,.6,cap);
          if((i+j)%2===0)p.box(u,y-.14,.08,(pitch-1.4)*.7,.09,.06,lit,2.3);
        }
      }
      if(!s.shown.includes(p))continue;
      // Blast door in its splayed porch.
      for(const e of [-1,1])p.box(e*2.3,1.9,1.35,.7,3.8,1.5,cap);
      p.box(0,3.95,1.4,5.3,.7,1.7,cap);p.box(0,1.75,1.2,3.9,3.5,.4,trim);
      if(!low){for(const e of [-1,1]){p.box(e*.98,1.75,1.45,1.7,3.1,.14,steel);p.box(e*.2,1.75,1.56,.14,.9,.14,cap);}for(let i=0;i<7;i++)p.box((i-3)*.56,.32,1.46,.3,.34,.06,i%2?0xc9a43a:soot);}
      p.box(0,3.5,2,2.4,.12,.3,lit,3);p.lamp(0,3.4,2.2,4.4,2);
    }
    // Merlons, a sighting hood, and the search lights.
    for(const p of s.walls){const n=max(2,round(p.w/3.4));for(let i=0;i<n;i++)p.box((i+.5-n/2)*p.w/n,h+.65,-.1,p.w/n*.58,1.3,1,wall);}
    const R=s.roof;
    b.box(x,h+1.1,z,w*.42,2.2,d*.42,wall,0,0,0,.72);R.box(0,h+1.5,d*.21+.05,w*.24,.3,.3,s.sig,2.2);
    b.tube(x,h+2.9,z,1.5,1.4,steel,low?8:16,0,1.1);R.box(0,h+3,1.4,1.7,.42,.5,soot);
    for(const e of [-1,1]){
      R.tube(e*w*.34,h+1.8,d*.3,.16,3.4,steel,6);R.box(e*w*.34,h+3.6,d*.3+.2,1.1,.8,.8,dark);R.box(e*w*.34,h+3.6,d*.3+.64,.86,.56,.1,lit,4.2);R.lamp(e*w*.34,h+3.6,d*.3+.9,5,3);
    }
    aerials(s,-w*.28,-d*.3,[5.6,7.4,4.4]);
  },
  // An open works tower: floors of grating, a stair that climbs it, sheds hung in the frame.
  gallery(s,{top='sheave',skin=0}={}){
    const {b,o,tone,low}=s,{wall,cap,trim,steel,dark,pad,lit}=tone,{w,d,h}=o,n=max(2,round(h/4.3)),lift=h/n;
    s.corners((X,Z)=>{b.box(X,h/2+.5,Z,.78,h+1,.78,trim);b.box(X,.6,Z,1.7,1.2,1.7,pad,0,0,0,.76);});
    for(const p of s.walls){
      const main=s.shown.includes(p),mid=p.w>16;
      if(mid)p.box(0,h/2,.16,.6,h,.5,trim);
      for(let i=0;i<n;i++){
        const y=i*lift,c=y+lift/2,kind=(i*2+skin+(main?0:1))%5;
        p.box(0,y+lift-.2,.14,p.w,.5,.44,trim);
        if(kind===1||kind===4)p.plate(0,c+.1,.05,p.w-1.2,lift-1,wall,-4);
        else if(kind===2)p.box(0,c,.12,p.w-1.1,lift-.7,.24,cap);
        else if(!low){for(let k=0,m=round((p.w-1.6)/1.1);k<m;k++)p.box((k+.5-m/2)*1.1,c,.12,.16,lift-.9,.24,dark);}
        if(main&&i<n-1&&(!low||i%2===0)){
          p.walk(-p.w/2+.4,p.w/2-.4,y+lift+.06,1.5);
          p.door(((i*3+skin)%3-1)*p.w*.28,y+lift+.06,.06);
        }
        if(!main){const e=i%2?1:-1;p.strut(-e*(p.w/2-.3),y+.1,.3,e*(p.w/2-.3),y+lift-.4,.3,.3,trim);}
      }
    }
    const p=s.inner,run=min(p.w-3.2,5.4);
    for(let i=0;i<n-1;i++){
      if(low&&i%2)continue;
      const e=i%2?1:-1;p.flight(-e*run/2,i*lift+.06,e*run/2,(i+(low?2:1))*lift+.06>h-1?h-lift+.06:(i+(low?2:1))*lift+.06,2.05,.92);
    }
    s.front.shutter(0,.1,min(5.4,w*.5),min(3.3,lift-.9),.1);
    s.parapet(.24,.6,steel);for(const q of s.walls)q.rail(-q.w/2+.3,q.w/2-.3,h+.2,-.3);
    const R=s.roof;
    if(top==='sheave'){
      // The wheel the lines come over.
      const along=w>=d,r=min(2.5,min(w,d)*.24),q=along?s.front:s.inner,V=-(along?d:w)/2;
      for(const e of [-1,1]){for(const g of [-1,1])q.strut(g*r*1.15,h,V+e*.9,0,h+r+1.6,V+e*.55,.34,trim);}
      for(const e of [-1,1]){q.cone(0,h+r+1.3,V+.2*e,r,V+.2*e,r*.72,e>0?cap:cap);}
      for(let j=0,m=low?8:20;j<m;j++){const a=j*TAU/m,c=(j+1)*TAU/m;q.strut(r*sin(a),h+r+1.3+r*cos(a),V,r*sin(c),h+r+1.3+r*cos(c),V,.24,cap,0,.44);}
      for(let j=0;j<4;j++){const a=j*PI/4;q.strut(-r*sin(a),h+r+1.3-r*cos(a),V,r*sin(a),h+r+1.3+r*cos(a),V,.16,steel);}
      hut(s,along?-w*.32:0,along?0:-d*.32,2.6,2.6,2.4,.2);
    }else if(top==='mast'){
      R.mast(0,0,2.4,.8,h,h+11,5,trim,.16);R.box(0,h+11.3,0,1.3,.5,1.3,steel);R.box(0,h+11.8,0,.4,.5,.4,red,5);R.lamp(0,h+11.9,0,3.6,3.6,red,true);
      hut(s,-w*.28,d*.2,2.6,2.2,2,.2);
    }else if(top==='fans')fans(s,2,min(w,d)*.17,.2);
    s.beacons(.2);
  },
  // Brick held together with iron, and something burning inside.
  kiln(s){
    const {b,o,tone,low}=s,{wall,cap,trim,steel,dark}=tone,{x,z,w,d,h}=o,ember=0xff7a2a,brick=0x6a4334,n=max(3,round(h/3.9));
    b.box(x,h/2,z,w-.06,h,d-.06,brick,.35);b.box(x,h*.89,z,w+.08,h*.2,d+.08,0x1c1512,.35);
    s.corners((X,Z,e,g)=>{b.box(X-e*.2,h*.37,Z-g*.2,2.1,h*.74,2.1,wall,0,0,0,.62);b.box(X-e*.2,h*.76,Z-g*.2,1.3,.5,1.3,cap);});
    for(let i=0;i<n;i++)s.belt((i+.62)*h/n,.4,.22,steel);
    for(const p of s.walls){
      const main=s.shown.includes(p);
      // The mouth, barred.
      const W=min(4.6,p.w*.38),H=min(3.8,h*.2);
      p.box(0,H/2+.5,.22,W+1.5,H+1.5,.6,dark);
      p.plate(0,H/2+.5,.54,W,H,ember,main?2.5:1.7);
      for(let i=0,m=low?3:6;i<m;i++)p.box((i+.5-m/2)*W/m,H/2+.5,.7,.24,H+.3,.2,soot);
      p.box(0,H*.62+.5,.74,W+.5,.24,.24,soot);p.box(0,H+1.5,.62,W+2.1,.5,1.3,steel);
      if(main)p.lamp(0,H/2+.5,1.1,W*1.7,H*1.5,ember);
      // Draught slots higher up, and the clinker they drip.
      for(const t of [.46,.62]){
        const m=low?3:5;
        for(let i=0;i<m;i++){const u=(i-(m-1)/2)*1.35;p.plate(u,h*t,.06,.34,h*.075,ember,1.7);p.box(u,h*t-h*.047,.16,.62,.2,.34,dark);p.box(u,h*t+h*.047,.2,.62,.18,.42,dark);}
      }
      if(!low)for(const e of [-1,1])for(let i=0;i<n-1;i++)p.box(e*p.w*.3,(i+1.12)*h/n,.1,.7,.7,.22,steel);
    }
    // The charge goes up the outside and in at the top.
    const p=s.walls[abs(x)<4?2:x<0?3:1];
    p.strut(-1,.2,3.6,-1,h+2.6,.4,2,steel,0,1.7);
    for(let i=1,m=low?3:7;i<m;i++){const t=i/m;p.strut(-2.1,.2+(h+2.4)*t,3.6-3.2*t,.1,.2+(h+2.4)*t,3.6-3.2*t,.36,trim,0,2);}
    const R=s.roof;
    b.box(x,h+1.1,z,w*.72,2.2,d*.72,steel,0,0,0,.7);
    for(const e of low?[1]:[-1,1]){R.tube(e*w*.2,h+4.4,-d*.12,1.15,6.6,brick,low?9:18,.35,.92);R.tube(e*w*.2,h+7.3,-d*.12,1.12,.7,0x1c1512,low?9:18);R.tube(e*w*.2,h+7.7,-d*.12,.8,.14,ember,low?9:18,2.6);R.lamp(e*w*.2,h+8,-d*.12,4,2.4,ember);}
    s.beacons();
  },
  // Blades. Whatever is behind them runs hot.
  fins(s,{banks=3,sign=0,white=false,top=true}={}){
    const {b,o,tone,low}=s,{wall,cap,trim,steel,dark}=tone,{x,z,w,d,h}=o,sig=s.sig,m=low?1:banks;
    s.belt(.7,1.4,.42,tone.pad);
    s.corners((X,Z,e,g)=>b.box(X-e*.35,h/2,Z-g*.35,1.7,h,1.7,white?cap:steel));
    for(let j=0;j<=m;j++)s.belt(1.6+(h-2.2)*j/m,.6,.66,white?cap:steel);
    for(const p of s.walls){
      const y0=2,H=(h-2.6)/m,n=max(3,round((p.w-2.6)/(low?1.9:.92))),W=p.w-2.5;
      for(let j=0;j<m;j++){
        const a=y0+j*H,c=a+H/2-.1;
        // A sign on the front keeps its stretch of wall to itself.
        const calm=sign&&p===s.front&&a<16.4&&a+H>11.4,clear=u=>!(calm&&abs(u)<sign);
        for(let i=0;i<=n;i++){const u=(i/n-.5)*W;if(clear(u))p.box(u,c,.36,.13,H-.5,.74,i%4?steel:cap);}
        if(!calm){p.box(0,a+.42,.08,W,.16,.1,sig,2.4);if(!low)p.box(0,a+H-.7,.08,W,.08,.1,sig,1.4);}
      }
      if(s.shown.includes(p)&&!sign){
        // Status lamps in a column by the corner.
        for(let i=0,k=low?4:9;i<k;i++)p.box(p.w/2-.34,3+i*(h-6)/k,.56,.34,.62,.12,i%3===1?sig:i%3?tone.lit:sig,i%4===2?24:2.6);
        p.door(-p.w/2+.36,1.4,.5,trim);
      }
    }
    const k=max(2,min(6,round(max(w,d)/(min(w,d)*.62))));
    if(!top)return;
    b.box(x,h+.3,z,w*.9,.6,d*.9,dark);fans(s,k,min(w,d)*.21,.6);s.beacons();
  },
  // The stage towers: cabinets on cabinets, between two ribbons of light.
  speaker(s){
    const {b,o,tone,low}=s,{cap,trim,steel}=tone,{h}=o,shell=0x17141d,rim=0x5b5468,cone=0x2a2632;
    const field=[[1,h*.31-.2],[h*.39+.3,h*.68-.3],[h*.76+.3,h-.3]];
    for(const p of s.walls){
      const main=s.shown.includes(p)||p===s.walls[2];
      // Flat trusses up both corners.
      for(const e of [-1,1]){
        const u=e*(p.w/2-.1),t=u-e*1.15,m=low?5:12;
        p.box(u,h/2+.7,.62,.2,h+1.4,.2,steel);p.box(t,h/2+.7,.62,.2,h+1.4,.2,steel);
        for(let i=0;i<m;i++){const a=(h+1)*i/m,c=(h+1)*(i+1)/m;p.strut(i%2?u:t,a+.1,.62,i%2?t:u,c+.1,.62,.11,steel);}
      }
      if(!main){for(const [a,c] of field)p.box(0,(a+c)/2,.2,p.w-3,c-a,.4,shell);continue;}
      field.forEach(([a,c],f)=>{
        const rows=max(1,round((c-a)/3.4)),cols=2,W=(p.w-3)/cols,H=(c-a)/rows;
        for(let r=0;r<rows;r++)for(let k=0;k<cols;k++){
          const u=(k-.5)*W,y=a+(r+.5)*H,R=min(W,H)*.40,horn=r===rows-1&&f!==1;
          p.box(u,y,.34,W-.14,H-.14,.68,shell);
          if(horn){
            // A horn: four walls into a dark throat.
            p.plate(u,y,.70,W*.74,H*.52,soot);
            for(const e of [-1,1]){p.box(u,y+e*H*.29,.78,W*.8,.16,.2,rim);p.box(u+e*W*.39,y,.78,.16,H*.6,.2,rim);}
            if(!low)for(let q=-1;q<2;q++)p.box(u+q*W*.18,y,.74,.07,H*.5,.1,rim);
          }else{
            p.cone(u,y,.72,R+.2,.80,R,rim);p.cone(u,y,.80,R,.70,R*.42,cone);p.disc(u,y,.71,R*.42,rim);
            if(!low)for(const [e,g] of [[1,1],[1,-1],[-1,1],[-1,-1]])p.box(u+e*W*.42,y+g*H*.42,.7,.2,.2,.1,cap);
          }
        }
      });
    }
    // Moving heads along the top truss, and the cans under it.
    const R=s.roof;
    for(const p of s.walls){for(let i=0,m=low?2:4;i<m;i++){const u=(i+.5-m/2)*p.w/m;p.box(u,h+2.1,-.2,.5,.8,.5,shell);p.box(u,h+2.1,.1,.36,.36,.16,i%2?tone.sig:tone.lit,5);p.lamp(u,h+2.1,.3,2.8,2.8,i%2?tone.sig:tone.lit);}}
    aerials(s,0,0,[3.4,5.2,3.4],1.7);
  },
  // A heat exchanger that lost: blades round the drum, a ring to walk on, ice on everything.
  frost(s){
    const {b,o,tone,low}=s,{wall,cap,trim,steel,dark,lit}=tone,{x,z,w,h}=o,ice=0xc9dde8,snow=0xdde6ea,seg=low?10:20;
    const r=y=>5.6+(4.2-5.6)*y/h,ring=(y,R,t,tint,n=seg)=>b.tube(x,y,z,R,t,tint,n);
    b.turned(x,z,[[7.6,0],[6.9,.55],[6.2,.9],[5.4,1.05]],snow,seg);
    const m=low?10:22;
    for(const [a,c] of [[1,h*.36-.3],[h*.36+.4,h*.65-.7],[h*.65+.7,h-.6]])for(let i=0;i<m;i++){
      const q=i*TAU/m,R=r((a+c)/2)+.45;b.box(x+R*sin(q),(a+c)/2,z+R*cos(q),.15,c-a,1.15,i%3?steel:cap,0,q);
    }
    ring(h*.36,7.4,.3,dark);ring(h*.36+.02,7.5,.16,snow);ring(h*.65-.52,5.6,.3,steel);ring(h*.65+.52,5.6,.3,steel);
    const k=low?8:16;
    for(let i=0;i<k;i++){
      const q=i*TAU/k,q2=(i+1)*TAU/k,R=7.3;
      b.beam(x+R*sin(q),h*.36+.86,z+R*cos(q),x+R*sin(q2),h*.36+.86,z+R*cos(q2),.09,trim);
      if(low)continue;
      b.box(x+R*sin(q),h*.36+.45,z+R*cos(q),.07,.8,.07,trim);
      b.beam(x+R*sin(q2),h*.36+.5,z+R*cos(q2),x+R*sin(q),h*.36+.5,z+R*cos(q),.05,trim);
      b.beam(x+7.1*sin(q),h*.36-.2,z+7.1*cos(q),x+(r(h*.25)+.1)*sin(q),h*.25,z+(r(h*.25)+.1)*cos(q),.14,steel);
    }
    // What melts by day hangs there by night.
    for(let i=0,n=low?12:40;i<n;i++){
      const q=i*TAU/n+s.rng()*.1,up=i%3===0,L=.5+1.5*s.rng(),R=up?4.6:7.2,y=(up?h+.4:h*.36-.18)-L/2;
      b.tube(x+R*sin(q),y,z+R*cos(q),.015,L,ice,5,0,.13+.06*s.rng(),false);
    }
    // Four legs brace the drum. The mains come in between them.
    for(const e of [-1,1])for(const g of [-1,1]){b.beam(x+e*w*.52,0,z+g*w*.52,x+e*3.4,h*.62,z+g*3.4,.72,trim);b.box(x+e*w*.52,.5,z+g*w*.52,1.7,1,1.7,tone.pad,0,0,0,.8);}
    const p=s.inner;
    for(const e of [-1,1])p.pipe([[e*1.1,.2,2.4],[e*1.1,3.1,2.4],[e*1.1,3.9,1.6],[e*1.1,3.9,-1.6]],.46,e>0?trim:cap);
    p.ladder(0,.4,h*.36,.9);
    const R=s.roof;R.box(0,h+1.75,0,9.6,.3,9.6,snow);hut(s,-1.8,0,3,3.4,1.7,1.8);R.tube(2.2,h+3.4,0,1,3,cap,low?8:14);R.tube(2.2,h+5,0,1.2,.3,snow,low?8:14);
    aerials(s,3.6,2.6,[3,5.4],1.8);
  },
  // Offices: slabs, glass, and somebody still at a desk.
  glazed(s,{sign=0,glass=0x26343a,roof=true}={}){
    const {b,o,tone,low}=s,{wall,cap,trim,steel,dark,lit}=tone,{x,z,w,d,h}=o,n=max(2,round((h-4)/3.7)),lift=(h-4.2)/n;
    s.belt(.4,.8,.5,cap);s.belt(h-.3,.6,.7,cap);s.belt(4.1,.44,.62,cap);
    for(let i=1;i<n;i++)s.belt(4.1+i*lift,.3,.44,cap);
    s.corners((X,Z,e,g)=>b.box(X-e*.3,h/2,Z-g*.3,1.05,h,1.05,wall));
    for(const p of s.walls){
      const quiet=sign&&p===s.front,m=max(2,round((p.w-1.2)/(low?4.4:2.2))),W=p.w-1.2;
      for(let i=0;i<n;i++){
        const y=4.1+(i+.5)*lift;
        if(quiet)for(const e of [-1,1])p.plate(e*(sign+W/2)/2,y,.05,W/2-sign,lift-.36,glass,-1.3);
        else p.plate(0,y,.05,W,lift-.36,glass,-1.3);
      }
      for(let i=0;i<=m;i++){const u=(i/m-.5)*W;if(!(quiet&&abs(u)<sign))p.box(u,(4.2+h)/2,.16,.12,h-4.6,.3,i%3?steel:trim);}
      // The lobby.
      for(let i=0,k=max(1,round(W/5));i<k;i++){
        const u=(i+.5-k/2)*W/k;p.plate(u,2.4,.04,W/k-.6,2.9,glass,s.shown.includes(p)?-4:0);
        if(!low)p.box(u-W/k/2,2.3,.2,.36,3.4,.36,cap);
      }
      if(s.shown.includes(p)){p.box(0,3.75,1.1,min(9,W*.7),.2,2.2,dark);p.box(0,3.62,1.6,min(8,W*.6),.08,.3,lit,2.6);p.lamp(0,3.5,1.9,min(8,W*.6),1.8);}
    }
    if(!roof)return;
    s.parapet(.9,.22,steel);
    const R=s.roof;hut(s,-w*.12,0,w*.44,d*.44,2.6);b.box(x+w*.24,h+1.4,z,w*.2,2.8,d*.3,steel);
    if(!low)for(let i=0;i<5;i++)R.box(w*.24,h+.5+i*.5,d*.15+.06,w*.18,.24,.12,dark);
    aerials(s,w*.3,-d*.28,[4.2,7.8,3.2]);
  },
  // Boxes, as the crane left them.
  modular(s){
    const {b,o,tone,low,rng}=s,{steel,dark,cap,trim,lit}=tone,{x,z,w,d,h}=o,coat=[0x3f5f72,0x8f4a34,0x4b6350,0xa0763a,0x6d7176,trim,0x5a4a52];
    const rows=max(2,round(h/2.7)),H=h/rows;
    for(const p of s.walls){
      const ends=p===s.walls[0]||p===s.walls[2],cols=max(1,round(p.w/(ends?2.6:(low?11:7.4)))),W=p.w/cols;
      for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
        const u=(i+.5-cols/2)*W,y=(j+.5)*H,tint=coat[(rng()*coat.length)|0],out=.1+(low?.1:rng()*.26);
        if(low){p.plate(u,y,.12,W-.12,H-.12,tint);continue;}
        p.box(u,y,out/2,W-.12,H-.1,out,tint);
        // Corner posts and door gear on the ends, stiffeners down the sides.
        if(ends){for(const e of [-1,1]){p.box(u+e*(W/2-.13),y,out+.03,.14,H-.1,.08,dark);p.box(u+e*W*.15,y,out+.05,.07,H-.3,.08,cap);}p.box(u,y,out+.02,.05,H-.2,.05,dark);}
        else for(let k=0,m=round(W/.9);k<m;k++)p.box(u+(k+.5-m/2)*.9,y,out+.02,.3,H-.4,.06,tint);
      }
    }
    // The lashing bridges between the bays.
    const p=s.front;
    for(const e of [-1,1]){p.box(e*(w/2+.1),h/2+.4,.7,.36,h+.8,.36,steel);p.box(e*(w/2+.1),h/2+.4,1.7,.3,h+.8,.3,steel);}
    for(let j=2;j<=rows;j+=low?4:2)p.walk(-w/2,w/2,j*H,1.8);
    p.box(0,2*H-.3,1.2,1.4,.1,.24,lit,2.6);p.lamp(0,2*H-.5,1.4,3.4,1.8);
    s.inner.ladder(d*.5-.7,.2,h,.5);
    // A few more on top, not quite square.
    const k=max(2,round(w/2.7)),L=min(d-1,12);
    for(let i=0;i<k;i++){
      const g=((rng()*3)|0)-(i===(k>>1)?1:0);
      for(let j=0;j<g;j++){
        const cx=x+(i+.5-k/2)*w/k,y=h+(j+.5)*2.66,cz=z+(rng()-.5)*.8,W=w/k-.16,tint=coat[(rng()*coat.length)|0];
        b.box(cx,y,cz,W,2.6,L,tint);
        if(low)continue;
        for(const e of [-1,1]){
          const f=cz+e*(L/2+.03);
          for(const q of [-1,1]){b.box(cx+q*(W/2-.1),y,f,.2,2.6,.1,dark);b.box(cx,y+q*1.22,f,W,.16,.1,dark);b.box(cx+q*W*.15,y,f+e*.05,.07,2.3,.08,cap);}
          b.box(cx,y,f,.05,2.4,.07,dark);
          for(let m=0,n=round(L/1.1);m<n;m++)b.box(cx+e*(W/2+.02),y,cz+(m+.5-n/2)*L/n,.07,2.2,.44,tint);
        }
      }
    }
    s.beacons();
  },
  // A slice of a ship. The frames show where the plating was cut.
  hull(s){
    const {b,o,tone,low,rng}=s,{steel,dark,cap,trim,lit}=tone,{x,z,w,d,h}=o,rustA=0x6d3f2b,rustB=0x87502f,paint=0x31434c,n=max(4,round(h/4.4)),H=h/n;
    const coat=[0x3a2620,rustA,rustA,paint,paint,rustB,0x47565c];
    for(let j=0;j<n;j++)s.belt((j+.5)*H,H-.1,.08+.13*(j%2),coat[round(j*(coat.length-1)/(n-1))]);
    for(const p of s.walls){
      const m=max(3,round(p.w/(low?3:1.5)));
      for(let i=0;i<=m;i++){const u=(i/m-.5)*(p.w-.5),up=h+.6+rng()*rng()*7.5;p.strut(u,h-H*.8,.24,u+(rng()-.5)*.5,up,.1-rng()*.7,.2,i%3?rustB:dark,0,.5);}
      // Torn plates still hanging on them.
      for(let i=0,k=low?2:4;i<k;i++){const u=(rng()-.5)*(p.w-3),W=1.4+rng()*2.4,L=1+rng()*2.8;p.box(u,h+L/2-.2,.05,W,L,.14,i%2?rustA:paint,0,.35+.6*rng());}
      if(!s.shown.includes(p))continue;
      // Ports, the draught marks, and the gang still at work on it.
      for(const t of [.52,.68])for(let i=0,k=low?4:max(4,round(p.w/2.1));i<k;i++){const u=(i+.5-k/2)*(p.w-2)/k;p.cone(u,h*t,.26,.46,.34,.36,dark);p.disc(u,h*t,.27,.36,(i*5+round(t*50))%4===0?lit:ink,(i*5+round(t*50))%4===0?1.7:0);}
      if(!low)for(let i=0;i<14;i++)p.plate(-p.w/2+1,1+i*.62,.24,i%5?.34:.8,.12,0xb9bdb8);
      const a=p.w*.08,c=p.w*.46,hi=min(3,round(h/5));
      for(let j=1;j<=hi;j++){p.box((a+c)/2,j*3.4,1.15,c-a+.4,.12,1.5,0x7d6a4a);p.rail(a,c,j*3.4,1.86,cap);if(!low)p.strut(a,j*3.4-3.3,1.8,c,j*3.4-.1,1.8,.08,cap);}
      for(const u of [a,c])for(const v of [.45,1.85])p.box(u,hi*1.7+.6,v,.1,hi*3.4+1.2,.1,cap);
      p.box((a+c)/2,hi*3.4+1.5,1.8,.8,.5,.3,dark);p.box((a+c)/2,hi*3.4+1.5,1.62,.66,.36,.1,0xfff0d0,5);p.lamp((a+c)/2,hi*3.4+1.5,1.7,4.6,3);
    }
    // The deck, opened: a hatch coaming and the stump of a mast.
    b.box(x,h+.3,z,w*.5,1.3,d*.5,dark);b.box(x,h+.98,z,w*.42,.1,d*.42,soot);
    s.roof.tube(-w*.3,h+2.6,d*.2,.5,5.2,trim,low?7:12,0,.42);s.roof.strut(-w*.3,h+4.2,d*.2,-w*.3+3,h+6.4,d*.2+.6,.24,trim);
    s.beacons();
  },
  // It stood in the sea too long. The tide line is painted on.
  drowned(s){
    const {b,o,tone,low,rng}=s,{wall,cap,trim,steel,dark}=tone,{x,z,w,d,h}=o,weed=0x2d3a2a,shellTint=0x8d8a7c,n=max(3,round(h/3.4)),lift=h/n;
    b.box(x,h/2,z,w-.06,h,d-.06,wall);
    for(let i=1;i<=n;i++)s.belt(i*lift-.2,.4,.4,cap);
    s.belt(2.3,4.6,.3,weed);s.belt(4.7,.34,.36,shellTint);s.belt(.8,1.6,.55,0x20291f);
    for(const p of s.walls){
      const m=max(2,round(p.w/4)),W=(p.w-.9)/m;
      for(let i=0;i<=m;i++)p.box((i-m/2)*W,h/2,.18,.7,h,.42,cap);
      for(let j=1;j<n;j++)for(let i=0;i<m;i++){
        const u=(i+.5-m/2)*W,y=(j+.42)*lift,q=rng();
        if(y<5.2)continue;
        // Glass, a hole, or a sheet of ply.
        if(q<.50)p.plate(u,y,.05,W-.9,lift-1,0x1a2022,-1.3);
        else if(q<.80){p.plate(u,y,.05,W-.9,lift-1,0x07090a);if(!low)p.box(u-W*.2+q*W*.3,y-.3,.1,.1,lift-1.4,.1,steel);}
        else p.box(u,y,.12,W-1,lift-1.2,.16,0x6a5a42);
      }
      // Weed hangs where the water left it.
      for(let i=0,k=low?4:11;i<k;i++){const u=(rng()-.5)*(p.w-1),L=.8+rng()*2.6;p.plate(u,4.7-L/2,.48,.3+rng()*.7,L,i%3?weed:0x3d4a2e);}
      if(!low)for(let i=0;i<5;i++){const u=(rng()-.5)*(p.w-1);p.strut(u,h-.1,-.1,u+rng()-.5,h+1.2+rng()*1.6,.3*rng(),.07,trim);}
    }
    // Half the parapet went with the storm. Someone still keeps a lamp up here.
    s.walls.forEach((p,i)=>{const a=i%2?.5:.32;p.box((i%2?-1:1)*p.w*(.5-a/2),h+.6,-.2,p.w*a,1.2,.4,cap);});
    hut(s,-w*.16,-d*.1,w*.36,d*.36,2.4);
    const R=s.roof;R.tube(w*.26,h+1.4,d*.2,1.3,2.8,0x5a4636,low?8:14);R.turned(w*.26,d*.2,[[1.45,h+2.8],[0,h+3.7]],0x4a3a2e,low?8:14);
    aerials(s,w*.32,-d*.32,[3,6.4]);s.beacons();
  }
};
// Which of them each chapter builds. Keys are the first word of a block's id; w and e are the two banks of the arena.
const plan={
  9:{tower:['masonry',{hat:false}],arch:'gate',gallery:'masonry'},
  10:{bunker:'bulwark',crane:['gallery',{top:'mast'}],pier:'modular',wall:['hall',{sign:14,eaves:1}]},
  11:{pipe:['piped',{open:true}],pump:['hall',{eaves:.9}],manifold:['hall',{sign:14,eaves:1}]},
  12:{pillar:'kiln',ruin:['hall',{sign:15,eaves:1.1}]},
  13:{rib:'fins',server:['fins',{sign:14}]},
  15:{stage:'speaker',spire:['fins',{sign:14,top:false}]},
  16:{ice:'frost',cooling:['hall',{sign:14,snow:true,eaves:1.2}]},
  17:{dome:'glazed',cliff:['glazed',{roof:false}],seawall:['hall',{sign:15,roof:false}]},
  19:{break:'piped',wall:['gallery',{top:'sheave'}],stack:['gallery',{top:'mast',skin:1}]},
  20:{break:'bulwark',wall:'modular',stack:['gallery',{top:'mast'}]},
  21:{break:'fins',wall:'glazed',stack:['fins',{banks:2,white:true}]},
  23:{break:'modular',wall:['gallery',{top:'sheave',skin:1}],stack:'fins'},
  24:{break:'bulwark',wall:'modular',stack:['gallery',{top:'mast',skin:2}]},
  25:{break:'piped',wall:'bulwark',stack:['gallery',{top:'mast',skin:1}]},
  26:{break:['gallery',{top:'sheave'}],wall:'hull',stack:'piped'},
  27:{w:'kiln',e:'glazed'},
  28:{break:'hull',wall:'modular',stack:'hull'},
  29:{break:'drowned',wall:'drowned',stack:['gallery',{top:'mast',skin:2}]}
};
export function dressed(n,o){
  const row=plan[n];
  if(!row||o.dynamic||o.h<7||o.d<5||o.w<5)return null;
  const pick=row[o.id.split('-')[0]]??(row.w&&/^(?:break|wall|stack)/.test(o.id)?row[o.x<0?'w':'e']:null);
  return pick?Array.isArray(pick)?pick:[pick]:null;
}
export function dressBlocks(b,l,list,n,low,rng,tone,sig){
  const works=list.map(o=>[o,dressed(n,o)]).filter(q=>q[1]),held=b.bevels,share=Math.floor((low?96:900)/max(1,works.length));
  for(const [o,[name,options]] of works){
    // Edges that catch the light are dealt out evenly, or the first block takes them all.
    b.bevels=share;dress[name](new Site(b,l,low,rng,tone,sig,o),options);
  }
  b.bevels=held;
}
