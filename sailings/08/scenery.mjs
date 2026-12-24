import * as T from 'three';
import {Plates,stencil} from '../tide-surface.mjs';
import {groups,wing,layout,pitch,depth,liftAt,topOfPress} from './mission.mjs';

const {PI,sin,cos}=Math;
const ebony=0x282e33,shell=0xf2e9d3,bronze=0x926431,tarnish=0x574135,brass=0xd8a652;
const cedar=0x642c1e,blood=0x953923,ink=0x141e23,lacquer=0x203541,jade=0x295453;
const wall=0xa09a89,glass=0x35454e,fire=0xffc273,ice=0x8fefec;
export function weather(){
  return {skyLight:new T.Vector3(.547,.647,.757),waterLight:new T.Vector3(1.,.618,.351),
    air:new T.Vector3(.249,.212,.202),sunDir:new T.Vector3(-.625,.34,-.71).normalize(),
    fog:.00364,wet:.58,spot:new T.Vector3(0,8,-116),lantern:new T.Vector3(0,6,71),
    portLight:new T.Vector3(1.76,.793,.258),moveSide:0,lastPoint:new T.Vector3(0,-10,0)};
}
function stone(b,i,j,side,low){
  const x=i*pitch,z=j*pitch,mode=side===0?-45:side===1?-43.5:-42.5;
  const n=low?12:28,color=side===1?shell:ebony;
  const turn=(r,end,base,high,mat,m=0,cap=false)=>{
    b.tube(x,(base+high)*.5,z,r,high-base,mat,n,m,end,cap);
  };
  // The ceramic crown and the moving iron carriage are separate surfaces.
  turn(2.77,3.2,-.11,.526,tarnish);
  turn(3.2,3.26,.526,2.053,ink);
  turn(3.26,3.258,2.053,2.284,brass);
  // A polished stone is one curve from its girdle to its crown. The crown itself is flat: machines stand on it.
  b.turned(x,z,low?[[3.258,2.284],[3.575,2.99],[3.28,3.84],[2.45,4.27],[0,4.27]]:
    [[3.258,2.284],[3.462,2.5],[3.561,2.79],[3.58,3.09],[3.51,3.4],[3.36,3.69],[3.12,3.95],[2.84,4.14],[2.62,4.23],[2.45,4.27],[0,4.27]],color,low?14:36,mode);
  if(!low){
    for(let n=0;n<6;n++){
      const a=PI*n/3,c=cos(a),s=sin(a);
      b.box(x+3.247*s,1.246,z+3.247*c,.367,1.31,.104,jade,0,a);
      b.box(x+3.319*s,1.51,z+3.319*c,.22,.417,.071,fire,2.84,a);
    }
  }
}
function eaves(b,x,y,z,width,depth,low){
  // Raked metal leaves over a bowed hip. Each roof step can arrest a fall.
  const n=low?5:10,half=width/2,pitch=depth*.395;
  for(const side of [-1,1]){
    for(let i=0;i<n;i++){
      const f=i/n,g=(i+1)/n,t=.5*(f+g);
      const za=z+side*depth*t*.5;
      const h=y+pitch*((1-t)**1.83+.122*t**6);
      const span=half-(1-t)*depth*.287;
      const thick=.95+depth/(2*n);
      const dip=depth*.098*t**1.71;
      const rib=t=>h+dip*t**3;
      for(const s of [-1,1]){
        const leaf=(a,d)=>b.beam(x+s*a*span,rib(a),za,x+s*d*span,rib(d),za,
          thick*.811,ink,0,thick);
        if(low)leaf(0,1);else{leaf(0,.72);leaf(.72,1);}
        if(!low){
          b.beam(x+s*.70*span,rib(.7)+thick*.412,za,x+s*span,rib(1)+thick*.412,za,.138,glass,0,.196);
          b.beam(x,rib(0)+thick*.413,za,x+s*.7*span,rib(.7)+thick*.413,za,.138,glass,0,.196);
        }
        if(i===n-1){
          const outer=z+side*(.5*depth+.47);
          for(const [lift,scale,tone,mode] of [[-.96,1.13,jade,0],[-1.629,.333,cedar,0],[-1.72,.095,fire,2.9]]){
            const edge=outer+side*scale*.34;
            b.beam(x,rib(0)+lift,edge,x+s*.7*span,rib(.7)+lift,edge,scale,tone,mode,1.346);
            b.beam(x+s*.7*span,rib(.7)+lift,edge,x+s*span,rib(1)+lift,edge,scale,tone,mode,1.346);
          }
          b.tube(x+s*(span-.34),rib(1)+.71,za,.801,2.351,bronze,7,0,.373);
        }
      }
    }
  }
  const ridgeW=width-depth*.538;
  b.box(x,y+pitch,z,ridgeW,1.94,1.69,lacquer);
  b.box(x,y+pitch+1.014,z,ridgeW+.48,.231,1.984,bronze);
  for(const s of [-1,1]){
    b.beam(x+s*ridgeW*.434,y+pitch+.54,z,x+s*ridgeW*.521,y+pitch+3.219,z,1.4,jade,0,1.786);
    b.box(x+s*ridgeW*.511,y+pitch+3.612,z,1.01,2.777,2.006,brass);
  }
}
function hall(b,l,low){
  const z=-119,span=118;
  for(const gap of [-1,1]){
    const c=z+gap*9.23;
    b.box(0,24.68,c,span+4,1.762,2.41,cedar);
    b.box(0,26.398,c,span+9,1.64,3.711,jade);
    b.box(0,27.45,c,span+7,.474,4.67,brass);
    b.box(0,23.446,c,span+3,.743,3.06,ink);
    for(let i=-4;i<=4;i++){
      if(i!==0){
        const x=(i-.5*Math.sign(i))*14.63;
        b.tube(x,.791,c,2.47,5.978,wall,low?6:12,0,2.173);
        b.tube(x,12.86,c,1.864,18.96,blood,low?7:16,0,1.42);
        b.box(x,3.09,c,4.9,1.181,4.91,glass);
        for(const y of [4.06,19.83])b.tube(x,y,c,1.989,.917,bronze,low?7:14);
        b.box(x,21.37,c,5.482,1.968,4.08,jade);
        b.box(x,22.76,c,7.784,.906,3.314,cedar);
        if(!low)for(const side of [-1,1]){
          b.beam(x,20.63,c,x+side*4.314,24.21,c,.928,jade,0,3.66);
          b.box(x+side*1.612,21.617,c+1.98,.959,.776,.369,brass);
        }
      }
      const x=i*14.63;
      if(gap>0){
        const y=i===0?19:17.7;
        b.tube(x,(24+y)*.5,c,.097,24-y,ink,5);
        b.box(x,y,c,1.447,3.32,1.447,cedar);
        b.box(x,y,c,1.573,2.671,1.573,fire,4.59);
        l.add(x,y,c+1.,fire,6.31,7.85);
      }else{
        b.box(x,10.72,c-1.28,14.21,25.27,2.11,ebony);
        for(let k=0;k<4;k++){
          const gx=x+(k-1.5)*3.168;
          b.box(gx,13,c-.17,2.793,17,.31,(i+k)%3?wall:brass);
          b.box(gx,17,c+.01,.52,7,.126,fire,(k+i)%2?2.72:.77);
        }
      }
    }
  }
  b.box(0,28.22,z,129,1.853,31.068,cedar);
  eaves(b,0,30.8,z,143.4,41.33,low);
  // One chair for a room that keeps two clocks.
  b.box(0,1.06,-117,5.11,2.51,4.94,ink);
  b.box(0,2.57,-116.6,5.513,.857,5.01,cedar);
  b.box(0,6.231,-118.72,5.12,7.471,.743,ebony);
  b.box(0,6.097,-118.273,3.456,6.81,.217,blood);
  for(const s of [-1,1]){
    b.box(2.63*s,5.628,-118.69,.45,9.592,1.29,bronze);
    b.box(2.623*s,3.44,-116.85,.611,2.238,4.171,lacquer);
    b.box(2.623*s,4.768,-116.85,.811,.415,4.83,brass);
  }
}
function timepiece(b,l,s,low){
  const x=s*19,y=8.723,z=67.31;
  const color=s===1?shell:ebony;
  b.box(x,1.67,z,15.47,3.71,5.26,ebony);
  b.box(x,1.774,z,15.694,.219,5.691,bronze);
  b.box(x,3.38,z,14.1,1.363,4.076,cedar);
  for(const a of [-1,1])b.box(x+a*6.33,5.631,z,1.651,9.17,4.68,glass);
  // A flush bezel meets the clock glass. A protruding ring used to trap a
  // climbing shoulder between its two arcs.
  const n=low?24:48;
  for(let i=0;i<n;i++){
    const a=i*2*PI/n,d=(i+1)*2*PI/n;
    const u=sin(a),v=cos(a);
    b.beam(x+u*6.664,y+v*6.664,z,x+sin(d)*6.664,y+cos(d)*6.664,z,.917,bronze,0,2.93);
    if(i%(n/12)===0)b.beam(x+u*5.128,y+v*5.128,z+1.554,x+u*6.279,y+v*6.279,z+1.554,.153,fire,2.46,.129);
    else if(!low)b.beam(x+u*5.8,y+v*5.8,z+1.532,x+u*6.11,y+v*6.11,z+1.532,.122,s<0?shell:ink,0,.131);
  }
  // A real circular dial. Its housing is built vertically, including the
  // tapered ferrule, so the survey captures the bezel and space above it.
  const count=low?9:21;
  for(let i=0;i<count;i++){
    const h=12.72/count,dy=h*(i+.5)-6.36,w=Math.sqrt(41.6-dy*dy)*2;
    b.box(x,y+dy,z,w,h+.009,2.938,color);
    if(!low){
      b.box(x,y+dy,z-1.51,w-.04,h*.967,.081,ink);
      b.box(x,y+dy,z-1.582,w*.83,h*.118,.045,(i%7===0)?brass:glass);
    }
  }
  b.box(x,y,z+1.551,.534,.534,.153,brass);
  for(const [a,r,w] of [[.508,4.917,.181],[1.717,3.879,.297]]){
    b.beam(x,y,z+1.735,x+r*sin(a),y+r*cos(a),z+1.735,w,s<0?fire:ink,s<0?2.35:0,.106);
  }
  b.box(x,.963,z+2.831,10.1,.21,.18,s===1?ice:fire,4.71);
  l.add(x,.95,z+3,s===1?ice:fire,4.97,1.86);
}
function bridge(b,l,x,low){
  const n=low?5:10;
  for(const s of [-1,1]){
    const X=x+s*6.85;
    b.box(X,1.596,104.5,.462,.423,37,cedar);
    b.box(X,1.884,104.5,.518,.155,37,bronze);
    b.box(X,.415,104.5,.621,.671,37,lacquer);
    for(let i=0;i<=n;i++){
      const z=86.5+36*i/n;
      b.box(X,1.17,z,.84,2.38,.814,jade);
      b.box(X,2.41,z,.77,.267,.776,brass);
      if(i%2===0){
        b.box(X,2.637,z,.604,.511,.61,fire,3.12);
        b.box(X,2.952,z,1.01,.176,1.03,ink);
        l.add(X,2.658,z+.41,fire,2.53,2.53);
      }
      if(!low&&i<n)for(let j=1;j<=3;j++)b.box(X,1.03,z+j*.901,.176,1.672,.211,cedar);
    }
  }
}
function archive(b,l,block,low){
  const {x,z,w,d,h}=block;
  b.box(x,h*.5-1.81,z,w,h+3.62,d,lacquer);
  if(block.id.startsWith('gallery-')){
    b.box(x,h*.611,z,w+.16,h*.528,d+.26,wall,-4);
    b.box(x,h-.87,z,w+.942,1.709,d+.971,jade);
    b.box(x,h+.03,z,w+.75,.113,d+.71,bronze);
    for(const s of [-1,1]){
      b.box(x+s*w*.457,h*.5,z,.64,h,d+.577,blood);
      b.box(x,h*.212,z+s*d*.517,w*1.21,1.03,.963,bronze);
      b.box(x,h*.864,z+s*d*.532,w+.11,.157,.317,fire,3.3);
      if(!low)for(let k=-4;k<=4;k++)b.box(x+k,h*.597,z+s*d*.522,.154,h*.514,.222,cedar);
    }
  }else{
    b.box(x,h-.17,z,w+.41,.571,d+.48,brass);
    b.tube(x,h+4.99,z,1.61,10.34,ebony,8,0,1.19);
    b.tube(x,h+7.42,z,2.63,3.9,fire,8,3.13);
    b.tube(x,h+10.12,z,3.47,1.55,jade,8,0,1.9);
    l.add(x,h+7.49,z+2.63,fire,8.5,10.56);
    l.add(x,h+7.49,z-2.63,fire,8.5,10.56);
  }
}
// The farther wharves are beyond the open channels. Repetition is broken by
// height, chimneys, long strip fenestration and a cold salt haze.
function outerCourt(b,l,low,random){
  for(const s of [-1,1]){
    for(let i=0;i<18;i++){
      const x=s*(180+random()*64),z=-285+31*i,y=16+random()*62;
      b.box(x,y*.5-7,z,33,y+14,28,glass,-1);
      b.box(x,y*.631,z,34,1.77,29,ebony);
      if(i%3===0){
        const h=y+22+random()*38;
        b.tube(x,h*.5,z,5.3,h,ink,low?5:9,0,3.76);
        b.tube(x,h-6,z,4.04,3.5,cedar,6);
        b.box(x,h+.57,z,1.04,1.26,1.04,fire,3.42);
        l.add(x,h+1.24,z,fire,7.54,7.54);
      }
      if(!low){
        for(let j=0;j<6;j++)b.box(x-17*s,y*.58+2*j,z,1.3,.76,26,jade);
        b.box(x+s*46,y*.536,z,30,y*1.76,27,ink,-4);
      }
    }
    for(let i=0;i<10;i++){
      const x=-186+40.3*i,z=s*(237+random()*44),h=19+48*random();
      b.box(x,h*.5-4,z,40,h+8,48,jade,-4);
      b.tube(x,h,z,6.7,18,glass,7);
      if(!low)for(let j=-2;j<=2;j++)b.box(x+6.3*j,h*.51,z-s*24.56,1.55,h*.96,1.61,ink);
    }
  }
}
function pressure(b,low){
  const n=low?8:16;
  b.tube(0,5.418,0,3.78,11.14,ink,n,0,3.78,false);
  for(const y of [4.61,9.42,10.86])b.tube(0,y,0,3.86,.517,bronze,n,0,3.86,false);
  b.tube(0,11.347,0,3.794,.733,blood,n,0,3.88,false);
  b.tube(0,12.731,0,3.88,2.178,lacquer,n,0,3.712,false);
  b.tube(0,14.025,0,3.712,.41,brass,n,0,3.367);
  for(let j=0;j<n;j+=2){
    const v=2*PI*(j+.5)/n;
    b.box(3.764*sin(v),8,3.764*cos(v),.267,9.822,.224,cedar,0,v);
    b.box(3.875*sin(v),9,3.875*cos(v),.155,6.481,.142,0xff4628,4.85,v);
  }
  b.tube(0,13.617,0,3.872,.261,0xff5427,n,4.08,3.825,false);
}
function attackSet(root,env,low){
  const presses=[];
  for(let i=0;i<4;i++){
    const b=new Plates();pressure(b,low);
    const q=b.mesh(root,env.alloy,'go-press-'+i);q.visible=false;presses.push(q);
  }
  // The intersection contains a lit cross during the tell. Two short
  // shutters close over it when the surrounding pieces have surfaced.
  const b=new Plates(),red=0xff3e1c;
  for(const s of [-1,1])for(const o of [-1,1]){
    b.box(s*5.711,.144,o*5.711,5.81,.088,.301,red,4.35,PI*.25*s*o);
    b.box(s*3.91,.171,o*1.162,5.426,.063,.174,red,3.);
    b.box(s*1.162,.171,o*3.91,.174,.063,5.426,red,3.);
  }
  const target=b.mesh(root,env.alloy,'active border');
  target.visible=false;
  return (s,t)=>{
    const net=s?.net,h=liftAt(net,t)*topOfPress;
    target.visible=!!net&&net.release==null&&t<net.fire+.23;
    if(target.visible){
      target.position.set(net.x,.03,net.z);
      const f=Math.min(1,(t-net.at)/(net.fire-net.at));
      target.scale.setScalar(1.37-f*.57);
    }
    for(let j=0;j<4;j++){
      const q=presses[j],at=net?.holes[j];
      q.visible=!!at&&h>.005;
      if(q.visible)q.position.set(at.x,h-topOfPress,at.z);
    }
  };
}

export function build(root,env,plan,b,l,low,rng){
  const strike=attackSet(root,env,low);
  env.rain.visible=false;
  for(const x of [-54,0,54])bridge(b,l,x,low);
  for(const s of [-1,1])timepiece(b,l,s,low);
  for(const block of plan.blocks)archive(b,l,block,low);
  hall(b,l,low);
  outerCourt(b,l,low,rng);
  // Active stones move in four small batches. All untouched stones remain
  // in the fixed field and cast into the precomputed daylight map.
  const dials=Object.fromEntries(groups.map(id=>[id,new Plates()]));
  for(const [i,j,side] of layout()){
    const set=Math.abs(i)===4&&Math.abs(j)<=1?dials['go-drop-'+wing(i)]:b;
    stone(set,i,j,side,low);
  }
  for(const i of [-4,4])stone(dials['go-lift-'+wing(i)],i,2,0,low);
  const moving=groups.map(id=>dials[id].mesh(root,env.alloy,id));
  const aperture=new Plates();
  const slots=low?12:20;
  for(let j=0;j<slots;j++){
    const a=j*2*PI/slots,t=(j+.88)*2*PI/slots;
    aperture.beam(3.43*sin(a),.082,3.43*cos(a),3.43*sin(t),.082,3.43*cos(t),.151,fire,5.36,.13);
  }
  const ring=aperture.mesh(root,env.alloy,'active border');
  ring.visible=false;
  stencil(root,'100',0,25.847,-107.65,13.421,4.712,{plate:'#201d1a',tone:'#f4deb6',glow:1.49});
  b.box(0,25.849,-108.121,13.48,4.764,.93,ebony);
  for(const x of [-75.43,75.43]){
    for(const z of [-72,0,72]){
      b.box(x,1.28,z,.465,2.57,.513,jade);
      b.box(x,2.61,z,.578,.26,.596,fire,3.12);
      l.add(x,2.65,z+.311,fire,2.751,2.751);
    }
  }
  return r=>{
    const s=r.route;
    strike(s,r.time);
    for(let i=0;i<groups.length;i++){
      const q=moving[i],y=depth(s,groups[i],r.time);
      q.position.y=y;q.visible=y> -4.27;
    }
    env.uniforms.moveSide.value=s?.first??0;
    const mark=s?.lastPoint;
    if(mark)env.uniforms.lastPoint.value.set(mark.x,mark.at,mark.z);
    ring.visible=s?.step?.kind==='stamp';
    if(ring.visible){
      const o=s.step.choices(s)[0];ring.position.set(o.x,0,o.z);
      ring.rotation.y=r.time*.19;
    }
  };
}
