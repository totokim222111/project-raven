// The cranes at the water's edge. Their arms reach over the flight limit, so unlike the works behind them they are
// drawn with the surveyed members only: what stops a shell here is what can be seen.
import {Plot} from './harbor-works.mjs';
const red=0xff4a2a,soot=0x0a0d10;

// Same axes as a plot: u along the quay, v away from the water, so an arm reaches out toward -v.
class Stand extends Plot{
  strut(u0,y0,v0,u1,y1,v1,w,tint,mode=0,d=w){
    const [a,c]=this.at(u0,v0),[e,f]=this.at(u1,v1);this.b.beam(a,y0,c,e,y1,f,w,tint,mode,d);
  }
  // Two flat trusses side by side: the arm of a crane. n: panels.
  truss(from,to,wide,high,n,tint,size=.34){
    const [u0,y0,v0]=from,[u1,y1,v1]=to,at=(t,e,k)=>[u0+(u1-u0)*t+e*wide/2,y0+(y1-y0)*t+k*high*(1-.45*t),v0+(v1-v0)*t];
    if(this.low)n=Math.max(2,Math.round(n*.45));
    for(const e of [-1,1]){
      this.strut(...at(0,e,0),...at(1,e,0),size*2.1,tint);this.strut(...at(0,e,1),...at(1,e,1),size*1.5,tint);
      for(let i=0;i<n;i++)this.strut(...at(i/n,e,i%2),...at((i+1)/n,e,1-i%2),size,tint);
    }
    for(let i=0;i<=n;i+=this.low?n:2)this.strut(...at(i/n,-1,0),...at(i/n,1,0),size,tint);
  }
  footing(du,dv){
    const {pad,steel,lit}=this.tone;
    this.box(0,-.7,0,du,6.4,dv,pad);this.box(0,2.2,0,du+.8,.7,dv+.8,steel);this.box(0,-1.9,0,du+.3,1.1,dv+.3,soot);
    for(const e of [-1,1]){this.box(e*(du/2-1),3,-dv/2+.9,.5,.9,.5,lit,3.2);this.lamp(e*(du/2-1),3.4,-dv/2+.6,3.2,1.8);}
  }
}

const kinds={
  // The old twin-leg derrick with its fan of jibs.
  aleg(p,{h=44}={}){
    const {steel,dark,trim,cap}=p.tone;
    p.box(0,0,0,23,6,21,steel);
    for(const s of [-1,1]){
      p.strut(s*8,1,0,s*1.8,h,0,2.7,trim);p.strut(0,h,0,s*1.6,h+8,-22,.93,cap);p.strut(0,h+12,0,s*1.6,h+8,-22,.22,dark);
    }
    p.box(0,h,0,8,3.8,14,steel);p.box(0,h+.18,-5.91,6.5,2.47,3.1,dark);p.box(0,h+1.55,-6.34,7.1,.34,3.53,cap);
    for(const d of [-2,-1,0,1,2])p.box(d,h+.62,-7.54,.81,1.06,.16,0xffcc8d,52);
    p.lamp(0,h+.62,-7.86,6.5,3.4,0xffb169);
    if(!p.low)for(const d of [-1,1]){
      for(let k=0;k<7;k++){
        const a=k/7,c=(k+1)/7;
        p.strut(d*a*1.6,h+a*8+2.43,-22*a,d*c*1.6,h+c*8+2.43,-22*c,.28,trim);
        p.strut(d*a*1.6,h+a*8+(k%2?2.43:0),-22*a,d*c*1.6,h+c*8+(k%2?0:2.43),-22*c,.28,cap);
      }
      p.strut(d*6,2,0,-d*4,h*.6,0,.62,steel);
    }
    p.box(0,h+6,0,1.7,13,1.7,cap);p.beacon(0,h+13.4,0,.8,5);
    p.line(0,h+10,0,24,-1,0,.23,2.3,dark,8);
    if(!p.low){p.strut(0,h+7.8,-21,0,h-2,-21,.12,dark);p.box(0,h-2,-21,1.23,.9,1.23,trim);}
  },
  // Ship-to-shore gantry. raised: the boom is up, nothing to unload.
  sts(p,{h=33,raised=false,load=0}={}){
    const {steel,dark,trim,cap,lit}=p.tone,w=8.4;
    p.footing(24,26);
    for(const e of [-1,1]){
      p.strut(e*w,2.4,-7,e*w,h,-7,1.9,trim);p.strut(e*w,2.4,9,e*(w-1),h,8,1.7,trim);
      p.strut(e*w,14,-7,e*w,14,9,1.4,trim);p.strut(e*w,14.6,8.4,e*w,h-1,-6.4,.8,cap);
      p.box(e*w,3.2,1,2.4,1.6,20,steel);
      p.strut(e*w,h,-7,e*2.2,h+19,-6,1.2,trim);p.strut(e*(w-1),h,8,e*2.2,h+19,-6,.7,trim);
      p.strut(e*2.6,h+.6,27,e*2.6,h+.6,-7,1.5,trim,0,2.2);p.strut(e*2.2,h+19,-6,e*2.6,h+1.6,25,.34,cap);
    }
    p.strut(-w,14,-7,w,14,-7,1.3,trim);p.strut(-w,h,-7,w,h,-7,1.7,trim);p.strut(-w,h,8,w,h,8,1.5,trim);p.strut(-2.8,h+19,-6,2.8,h+19,-6,1.1,trim);
    // The boom hinges at the water-side legs.
    const tip=raised?[h+27,-15]:[h+1.6,-32];
    for(const e of [-1,1]){
      p.strut(e*2.6,h+.6,-8,e*2.4,tip[0],tip[1],.74,trim,0,1.5);
      p.strut(e*2.2,h+19,-6,e*2.4,h+.6+(tip[0]-h-.6)*(raised?.9:.62),-8+(tip[1]+8)*(raised?.9:.62),.32,cap);
      if(!raised)p.strut(e*2.2,h+19,-6,e*2.4,tip[0],tip[1]+1,.3,cap);
    }
    const n=p.low?2:6;for(let i=1;i<=n;i++){const t=i/n;p.strut(-2.6,h+.6+(tip[0]-h-.6)*t,-8+(tip[1]+8)*t,2.6,h+.6+(tip[0]-h-.6)*t,-8+(tip[1]+8)*t,.34,trim);}
    p.box(0,h+4.4,15,8.4,6,12,cap,-1.4);p.box(0,h+7.8,15,9,.7,12.8,dark);
    p.beacon(0,h+20.4,-6,.7,4.6);p.beacon(0,tip[0]+1.4,tip[1],.6,4);
    const at=raised?-3:-19;
    p.box(3.6,h-2.4,at+3,2.4,3,3,steel);p.box(3.6,h-2.3,at+1.45,2,1.5,.16,lit,2.2);p.lamp(3.6,h-2.4,at+1,4.4,2.6);
    p.box(0,h-.6,at,5,1.3,4,dark);
    if(!raised){for(const e of [-1,1])p.strut(e*1.7,h-1,at,e*1.7,h-13,at,.13,dark);p.box(0,h-13.4,at,6,.7,1.8,0xc08a2c);if(load)p.box(0,h-15.4,at,7.6,3,2.9,load);}
    // Stair tower up the land-side leg.
    if(!p.low){const m=4;for(let i=0;i<m;i++){const y=3+(h-5)*i/m,z=3+(h-5)*(i+1)/m;p.strut(w+1.8,y,i%2?10.4:6,w+1.8,z,i%2?6:10.4,.9,cap,0,.3);p.box(w+1.8,z,i%2?5.4:11,2.2,.24,1.8,steel);}}
    for(const e of [-1,1])p.lamp(e*w,h-1.4,-8,5,3);
    for(const e of [-1,1])p.box(e*w,h-1.6,-8.2,1.8,.7,.6,lit,3);
  },
  // Giant cantilever: a lattice tower with a level jib across its head.
  hammerhead(p,{h=43}={}){
    const {steel,dark,trim,cap,lit}=p.tone;
    p.footing(22,22);
    const a=7.4,c=3.7,y0=2.4,rows=p.low?2:4,at=t=>a+(c-a)*t;
    for(const e of [-1,1])for(const g of [-1,1])p.strut(e*a,y0,g*a,e*c,h,g*c,1.5,trim);
    for(let i=0;i<rows;i++){
      const s=i/rows,t=(i+1)/rows,q=at(s),r=at(t),y=y0+(h-y0)*s,z=y0+(h-y0)*t;
      for(const e of [-1,1]){
        p.strut(-q,y,e*q,r,z,e*r,.55,cap);p.strut(e*q,y,-q,e*r,z,r,.55,cap);
        if(!p.low){p.strut(q,y,e*q,-r,z,e*r,.55,cap);p.strut(e*q,y,q,e*r,z,-r,.55,cap);}
        p.strut(-r,z,e*r,r,z,e*r,.8,trim);p.strut(e*r,z,-r,e*r,z,r,.8,trim);
      }
    }
    p.tube(0,h+1.4,0,5.4,2.4,dark,p.low?10:20);
    p.truss([0,h+3,2],[0,h+4.4,-27],5,6.4,p.low?6:10,trim,.4);p.truss([0,h+3,-2],[0,h+3,17],5,6.4,p.low?4:6,trim,.4);
    p.box(0,h+7,13.5,8,7.4,9,steel,-1.4);p.box(0,h+11,13.5,8.8,.7,9.8,dark);p.box(0,h+1.4,17,6.4,3.8,3,dark);
    p.strut(-1.6,h+9,0,-1.6,h+17,0,.9,trim);p.strut(1.6,h+9,0,1.6,h+17,0,.9,trim);p.box(0,h+17.2,0,4.6,1,1.6,trim);
    for(const e of [-1,1]){p.strut(e*1.6,h+17,0,e*2,h+8,-22,.3,dark);p.strut(e*1.6,h+17,0,e*2,h+10,12,.3,dark);}
    p.box(0,h+2.4,-17,5.4,1.6,4,dark);for(const e of [-1,1])p.strut(e*.9,h+2,-17,e*.9,h-15,-17,.16,dark);p.box(0,h-16.2,-17,2.4,2.8,1.8,0xc08a2c);
    p.box(3.4,h+.4,-4.6,3,3.4,3.4,steel);p.box(3.4,h+.6,-6.35,2.5,1.6,.16,lit,2.3);p.lamp(3.4,h+.4,-6.9,5,3);
    p.beacon(0,h+18.4,0,.8,5);p.beacon(0,h+8.2,-27,.6,4);
  },
  // Level-luffing portal crane.
  luffing(p,{h=27,swing=0}={}){
    const {steel,dark,trim,cap,lit}=p.tone,w=6.6,y=15;
    p.footing(20,20);
    for(const e of [-1,1])for(const g of [-1,1]){p.strut(e*w,2.4,g*w,e*4.2,y,g*4.2,1.5,trim);p.box(e*w,3.1,g*w,3.4,1.6,2.2,steel);}
    for(const e of [-1,1]){p.strut(-w+.8,7,e*(w-.8),w-.8,7,e*(w-.8),.8,trim);p.strut(e*(w-.8),7,-w+.8,e*(w-.8),7,w-.8,.8,trim);}
    p.box(0,y+.6,0,10.6,1.6,10.6,trim);p.tube(0,y+2.6,0,3.6,2.6,dark,p.low?8:16);
    p.box(0,y+7,3.2,7,7,8.6,cap,-1.4);p.box(0,y+10.9,3.2,7.8,.8,9.4,dark);p.box(0,y+5.6,9.4,6,4.6,3.6,dark);
    p.box(-2.4,y+6.4,-2.6,2.6,3.6,3.4,steel);p.box(-2.4,y+6.8,-4.36,2.2,1.8,.16,lit,2.3);p.lamp(-2.4,y+6.4,-4.9,5,3);
    for(const e of [-1,1]){p.strut(e*2.4,y+10.6,5.6,e*1.2,y+21,1.4,.8,trim);p.strut(e*2.4,y+10.6,-.6,e*1.2,y+21,1.4,.8,trim);}
    // Jib, fly and the tie that keeps the hook level.
    const tip=[swing,h+18,-20],nose=[swing*1.4,h+13,-29];
    p.truss([0,y+5.6,-1.6],tip,3.4,2.6,p.low?5:9,trim,.34);
    for(const e of [-1,1]){p.strut(e*1.2,y+21,1.4,tip[0]+e*.7,tip[1]+4.6,tip[2]+4.6,.26,dark);p.strut(tip[0]+e*.7,tip[1]+4.6,tip[2]+4.6,nose[0]+e*.4,...nose.slice(1),.66,trim);p.strut(tip[0]+e*.8,tip[1],tip[2],nose[0]+e*.4,...nose.slice(1),.5,trim);p.strut(tip[0]+e*.8,tip[1],tip[2],tip[0]+e*.7,tip[1]+4.6,tip[2]+4.6,.5,trim);}
    p.strut(...nose,nose[0],nose[1]-17,nose[2],.15,dark);p.box(nose[0],nose[1]-17.8,nose[2],1.5,2,1.5,0xc08a2c);
    p.beacon(0,y+22,1.4,.6,4);p.beacon(tip[0],tip[1]+5.8,tip[2]+4.6,.6,4);
  },
  // Floating sheerlegs, made fast at the quay.
  sheerlegs(p,{h=46,load=0}={}){
    const {wall,steel,dark,trim,cap,lit}=p.tone;
    p.box(0,-.4,6,25,5.4,40,dark);p.box(0,2.5,6,26,.6,41,steel);p.box(0,-1.9,6,25.3,.9,40.3,0x5a2a22);
    for(const e of [-1,1]){
      p.strut(e*10,3,-11,e*3,h,-28,1.9,trim);p.strut(e*8,3,8,e*3,h-2,-27,.42,dark);p.strut(e*8,3,17,e*3,h-2,-27,.42,dark);
      p.box(e*10,4,-11,3.6,2.4,3.6,steel);
      if(!p.low)for(const [a,c] of [[.12,.34],[.34,.56],[.56,.78],[.78,.97]]){const q=t=>[10-7*t,3+(h-3)*t,-11-17*t],s=q(a),r=q(c);p.strut(e*s[0],s[1],s[2],-e*r[0],r[1],r[2],.5,cap);}
    }
    for(const t of p.low?[.5]:[.3,.62,.9])p.strut(-(10-7*t),3+(h-3)*t,-11-17*t,10-7*t,3+(h-3)*t,-11-17*t,1,trim);
    p.box(0,h+.8,-28,8,2.2,3.4,trim);p.beacon(0,h+3,-28,.8,5);
    p.box(0,7.4,19,19,9.2,11,cap,-1.4);p.box(0,12.4,19,20.4,.8,12.4,dark);p.box(0,15,16,9,4.6,6,wall,-1.4);p.tube(6,16,22,1.4,6,dark,p.low?7:12);
    p.box(0,15.2,12.9,8,1.5,.2,lit,2);p.lamp(0,15,12.4,7,4);
    for(const e of [-1,1])p.strut(e*1.3,h-.4,-28,e*1.3,h-19,-28,.17,dark);p.box(0,h-20.6,-28,3.4,3.4,2,0xc08a2c);
    if(load){for(const e of [-1,1])p.strut(e*.6,h-22,-28,e*6,h-29,-28,.18,dark);p.box(0,h-31,-28,15,4,6,load);}
    for(const e of [-1,1])for(const v of [-12,24]){p.box(e*11.6,3.6,v,.7,1.7,.7,dark);p.box(e*11.6,4.7,v,.5,.5,.5,lit,3.2);}
    p.lamp(-11.6,4.8,-12.4,3.4,2);p.lamp(11.6,4.8,-12.4,3.4,2);
  }
};
export function crane(kind,...rest){
  const [b,l,low,rng,tone,plumes,x,z,dir,flip,opt]=rest;
  kinds[kind](new Stand(b,l,low,rng,tone,plumes,x,z,dir,flip),opt);
}
