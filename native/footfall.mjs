import {center,displayMeters} from '../engine/space.mjs';
import {legIds,legPose,toWorld,toLocal} from './camel-layout.mjs';
import {magnification,worldLink} from './widow-layout.mjs';

const sat=x=>Math.max(0,Math.min(1,x));
const smooth=x=>sat(x)**2*(3-2*sat(x));
const feet=[[44.41469,42.12633],[54.07368,13.99359],[52.74132,-15.72775],[39.60651,-43.54592]];
export const isWalkway=(episode,i)=>i===1&&(episode===12||episode===18||episode===28);
export function deckGrid(deck){
  const nx=Math.ceil(deck.w/8)*4,nz=Math.ceil(deck.d/7)*4;
  return {nx,nz,stride:nx+1,x:deck.x-deck.w/2,z:deck.z-deck.d/2,dx:deck.w/nx,dz:deck.d/nz};
}
// Deck dents live with a sortie. The CPU support query, swept projectile
// test and the render mesh use the same vertices and diagonal.
export function pressureDeck(deck){
  const grid=deckGrid(deck),{nx,nz,stride,x,z,dx,dz}=grid;
  const heights=new Float32Array(stride*(nz+1));
  function height(X,Z){
    const u=(X-x)/dx,v=(Z-z)/dz;
    if(u<0||v<0||u>=nx||v>=nz)return 0;
    const i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j,k=i+stride*j;
    return a+b<=1?heights[k]*(1-a-b)+heights[k+1]*a+heights[k+stride]*b:
      heights[k+stride+1]*(a+b-1)+heights[k+stride]*(1-a)+heights[k+1]*(1-b);
  }
  function entry(a,b){
    if(Math.min(a.y,b.y)>.42||Math.max(a.y,b.y)<-1.32)return Infinity;
    let t=0,end=1;
    const U=(a.x-x)/dx,V=(a.z-z)/dz,du=(b.x-a.x)/dx,dv=(b.z-a.z)/dz;
    for(const [v,d,m] of [[U,du,nx],[V,dv,nz]]){
      if(Math.abs(d)<1e-9){if(v<0||v>m)return Infinity;continue;}
      const lo=-v/d,hi=(m-v)/d;
      t=Math.max(t,Math.min(lo,hi));end=Math.min(end,Math.max(lo,hi));
    }
    if(t>end)return Infinity;
    const next=(v,d)=>Math.abs(d)<1e-9?Infinity:((d>0?Math.floor(v+1e-8)+1:Math.ceil(v-1e-8)-1)-v)/d;
    const gap=f=>a.y+(b.y-a.y)*f-height(a.x+(b.x-a.x)*f,a.z+(b.z-a.z)*f);
    let last=gap(t);
    if(last<=0)return t;
    while(t<end){
      const u=U+du*t,v=V+dv*t;
      const to=Math.min(end,t+Math.min(next(u,du),next(v,dv),next(u+v,du+dv)));
      const h=gap(to);
      if(h<=0)return t+(to-t)*last/(last-h);
      if(to<=t)break;
      last=h;t=to;
    }
    return Infinity;
  }
  let revision=0;
  function stamp(p,r,force){
    const u=(p.x-x)/dx,v=(p.z-z)/dz;
    if(u<0||v<0||u>nx||v>nz)return false;
    const bound=r*1.46;
    for(let j=Math.max(1,Math.floor(v-bound/dz));j<=Math.min(nz-1,v+bound/dz);j++)
      for(let i=Math.max(1,Math.floor(u-bound/dx));i<=Math.min(nx-1,u+bound/dx);i++){
        const k=i+j*stride,q=Math.hypot((i-u)*dx,(j-v)*dz)/r;
        const chip=.85+.15*Math.sin(i*57.41+j*28.86);
        const basin=-.97*force*(1-smooth((q-.34)/.58))*(.87+chip*.13);
        const lip=.37*chip*force*(1-smooth(Math.abs(q-1)/.39));
        heights[k]=basin<0?Math.min(heights[k],basin):heights[k]<0?heights[k]:Math.max(heights[k],lip);
      }
    revision++;return true;
  }
  return {grid,heights,stamp,height,entry,get revision(){return revision;}};
}
// One travelling front shared by gameplay, the cockpit and the deck renderer.
// The origin is the last foot plant, even when the hull has already moved.
export function releaseFront(r,u,attack,cold){
  const fierce=attack.phase>=2;
  const w=r.route.deckFront={x:u.x,z:u.z,y:.34,at:r.time,radius:0,cold,owner:u.id,attack,
    speed:cold?41:37,limit:cold?92:84,damage:cold?(fierce?2200:1820):(fierce?2100:1750)};
  const pos={x:w.x,y:w.y,z:w.z};
  r.emit('bossFire',{id:u.id,kind:'ring',pos,radius:7});
  r.emit('blast',{pos,radius:7,size:9,owner:'enemy',ownerId:u.id});
}
export function advanceFront(r,s,boss){
  const w=s.deckFront;
  if(!w)return;
  if(!boss||boss.hp<=0||boss.departed){s.deckFront=null;return;}
  w.radius=(r.time-w.at)*w.speed;
  const a=r.actor,d=Math.hypot(a.x-w.x,a.z-w.z);
  if(!w.crossed&&d<=Math.min(w.limit,w.radius)+1){
    w.crossed=true;
    if(a.y<=5.5&&!(a.qb>0))r.hit(a,w.damage,w.cold?600:580,'enemy',center(a),1,'ring',
      {x:w.x,y:w.y,z:w.z},{bossAttack:w.attack},w.owner);
  }
  if(w.radius>w.limit+4)s.deckFront=null;
}
export function frontReadout(r,s,boss){
  const w=s.deckFront,attack=boss?.duelCombat?.attack;
  if(attack?.weapon?.kind==='ring')return {text:'지면 충격파 준비　·　상승',color:'#ffb665'};
  if(!w||w.crossed)return;
  const d=Math.hypot(r.actor.x-w.x,r.actor.z-w.z);
  if(d>w.limit+1)return;
  const safe=r.actor.y>5.5;
  return {text:(safe?'회피 고도 확보':'상승　·　지면 충격파')+'　'+Math.ceil(displayMeters(Math.max(0,d-w.radius)))+'m',color:safe?'#8be8df':'#ffb665'};
}

export function contactTrack(){
  const hits=[],legs=new Map();
  let lastPulse=-10,serial=0;
  function strike(r,p,radius,kind,force){
    const water=kind==='wash',heavy=kind==='titan'||kind==='stride';
    if(!water&&!r.stage.pressure?.stamp(p,radius,force))return;
    const a=r.actor,time=r.time,d=Math.hypot(p.x-a.x,p.z-a.z,(a.y??0)-p.y);
    const gain=sat(force*(water||heavy?1.18:.95)/(1+(d/(water||heavy?185:78))**2));
    const hit={...p,radius,at:time,kind,gain,serial:++serial};
    hits.push(hit);if(hits.length>24)hits.shift();
    if(time-lastPulse>.235&&gain>.045){
      lastPulse=time;
      r.emit('borderLanding',{id:kind,pos:{...p},sfxGain:heavy?1.2:.88,side:(p.x-a.x)/Math.max(1,d),
        feedback:{power:gain*.84,ms:Math.round(72+gain*91),pitch:heavy?.51:water?.56:kind==='ice'?.67:.81,
          both:true,echo:gain>.46?{power:.21*gain,ms:48,after:198}:null}});
    }
  }
  function shake(camera,t){
    let strongest=0,age=0;
    for(let i=hits.length-1;i>=0;i--){
      const hit=hits[i],dt=t-hit.at;
      if(dt>.85)break;
      const a=dt*dt;
      const impulse=hit.gain*(Math.exp(-dt*7.7)+.23*Math.exp(-((dt-.19)**2)/.004))*(1-smooth(a/.69));
      if(dt>=0&&impulse>strongest){age=dt;strongest=impulse;}
    }
    camera.y+=strongest*(.325*Math.cos(age*48)+.085*Math.cos(age*81));
    camera.x+=strongest*.145*Math.sin(age*69);
    camera.z+=strongest*.19*Math.sin(age*34);
  }
  return {hits,legs,strike,shake};
}

// A giant that only turns has to step round as well, or its planted feet end up behind it. One cycle of steps carries the
// feet `pace` along the circle they stand on (radius `span`), or the hull `cycle` straight ahead.
export function tread(u,walk,turned,dt,{cycle,span,pace}){
  const step=Math.max(Math.abs(walk)*dt/cycle,Math.abs(turned)*span/pace),going=step>dt*.05;
  u.gait=(u.gait??0)+step;
  u.veer=going?turned/step:0;
  // Standing still, a foot caught in mid-step comes down.
  u.tread=(u.tread??1)+(Number(going)-(u.tread??1))*(1-Math.exp(-dt*5));
}

// A planted foot stays fixed in world space until the next lift. The solver
// and the impact event are both driven by this state, independent of eye count.
export function advanceFeet(r,u,broken,scale){
  const camel=scale!=null,track=r.route.contacts;
  const gait=u.gait??0;
  const targets=u.pads??={};
  const stance=camel?.64:.60;
  const f=camel?{...u,pads:null,broken:new Set(),heave:0}:null;
  for(let i=0;i<(camel?4:8);i++){
    const name=camel?legIds[i]:(i<4?'L':'R')+(1+i%4);
    const code=camel?'c02-leg-'+name:'c01-leg-'+(i%4===0?'f':'r')+(i<4?'l':'r');
    if((camel||i%4===0||i%4===3)&&broken.has(code)){delete targets[name];continue;}
    const phase=camel?(name[1]==='r'?.5:0):((i%2===Math.floor(i/4)?0:.5)+(i%4)*.04);
    const cycle=Math.floor(gait+phase),ph=gait+phase-cycle;
    const airborne=ph>=stance;
    let state=track.legs.get(name);
    const slot=(gait===0?0:stance*.5)*Math.sign((u.vx??0)*Math.sin(u.yaw)-(u.vz??0)*Math.cos(u.yaw));
    const yaw=u.yaw+stance*.5*(u.veer??0);
    let target;
    if(camel){
      const base=legPose({...f,gait:1-phase},name).foot;
      target=toWorld({...f,yaw},(base.along-17)*scale+slot*12.5,base.across*scale);
    }else{
      const [x,z]=feet[i%4];
      target=worldLink({...u,yaw},broken,{x:i<4?x:-x,y:0,z:z+slot*12/magnification});
    }
    target.y=r.stage.pressure.height(target.x,target.z);
    if(!state){
      state={cycle,anchor:target};track.legs.set(name,state);
    }else if(cycle>state.cycle){
      state.cycle=cycle;
      track.strike(r,target,camel?6.4:4.3,camel?'ice':'cinder',camel?1.14:.86);
      target.y=r.stage.pressure.height(target.x,target.z);
      state.anchor=target;
    }
    const foot=targets[name]??={};
    if(airborne){
      const t=(ph-stance)/(1-stance),u1=smooth(t),v=state.anchor;
      foot.x=v.x+(target.x-v.x)*u1;foot.z=v.z+(target.z-v.z)*u1;
      foot.y=v.y+(target.y-v.y)*u1+Math.sin(t*Math.PI)*(camel?4.82:6.1)*(u.tread??1);
    }else Object.assign(foot,state.anchor);
    if(camel){
      const local=toLocal(f,foot);
      foot.along=local.along/scale;foot.across=local.across/scale;foot.up=foot.y/scale;
    }
  }
}

