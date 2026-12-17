// Outboard yard cranes and the sea approach. Everything is in the same
// opaque hull batch as the quay, including the support under each tower.
const tar=0x19252c,steel=0x364551,zinc=0x9ca6a2,primer=0x9a4925;
const sodium=0xffba68,red=0xff4932;
function derrick(b,l,x,z,dir,H,L,rise,paint,low){
  const tip=x+dir*L,head=H+rise,hip=H*.6;
  const X=u=>x+dir*u;
  b.box(x,1,z,22,9,22,steel,0,0,0,.81);
  for(const s of [-1,1]){
    const q=z+s*4;
    for(const d of [-1,1]){
      b.beam(x+d*7,4,q,x+d*2.4,hip,q,2.14,steel);
      b.beam(x+d*2.4,hip,q,x+d*2.4,H,q,1.82,paint);
    }
    b.beam(x-6,6,q,x+3,hip,q,.75,zinc);
    b.beam(x+6,6,q,x-3,hip,q,.75,zinc);
    b.beam(x-2.4,hip,q,x+2.4,H,q,.77,tar);
    b.beam(X(-9),H+5,q,X(-2),H+19,z+s*2,1.1,paint);
    b.beam(X(-2),H+19,z+s*2,X(4),H+3,q,.85,steel);
    b.beam(X(-2),H+19,z+s*2,tip,head+1,z+s*1.8,.207,tar);
    if(!low)b.beam(X(-2),H+19,z+s*2,X(L*.61),H+rise*.61+1,z+s*2,.15,tar);
  }
  b.box(x,hip,z,9,.93,11.9,tar);
  b.tube(x,H-1,z,6.34,1.56,tar,low?10:24);
  b.box(X(-2),H+.7,z,21,2.44,11.2,steel);
  b.box(X(-8),H+4,z,7.9,6,9.2,paint,0,0,0,.87);
  b.box(X(6),H+3.4,z+3,5,4.7,5.8,tar,0,0,0,1.19);
  b.box(X(6),H+6,z+3,6.34,.54,7,zinc);
  if(!low){
    for(let j=-1;j<=1;j++)b.box(X(6+j*1.66),H+4.5,z+6,1.43,1.73,.19,sodium,7);
    b.box(X(-8),H+7.22,z,8.83,.68,9.85,tar);
    b.tube(X(-7),H+9,z,1,4,steel);
    b.box(X(-2),H+19,z,3.5,1.4,6.3,tar);
  }
  l.add(X(6),H+4,z+6.27,sodium,6.7,3);
  // Triangular boom, with a tapered underside and a suspended spreader.
  b.beam(x,H+5,z,tip,head+3,z,.87,paint);
  const bays=low?5:10;
  for(const s of [-1,1]){
    b.beam(x,H,z+s*3,tip,head,z+s*1.6,1.17,paint);
    for(let i=0;i<bays;i++){
      const a=i/bays,c=(i+1)/bays;
      b.beam(X(L*a),H+rise*a,z+s*(3-a*1.4),X(L*c),H+rise*c+5-c*2,z,.38,zinc);
      if(!low)b.beam(X(L*c),H+rise*c,z+s*(3-c*1.4),X(L*c),H+rise*c+5-c*2,z,.38,paint);
    }
    b.beam(tip+s*.88,head,z,tip+s*.88,head-15,z,.138,tar);
  }
  b.box(tip,head-15,z,4.22,2,3.93,primer,0,0,0,.76);
  for(const [u,v] of [[tip,head+3],[X(-2),H+20]]){
    b.box(u,v,z,.74,1.21,.74,red,6);
    l.add(u,v+.5,z,red,6.3,3.1);
  }
}
function watch(b,l,x,z,h,sign,low){
  // Recessed ribbon windows below the antenna walk. Aim them into the basin.
  b.box(x,h*.5-1,z,15,h+2,13,steel,0,0,0,.72);
  b.box(x,h-3,z,16,1.5,14,primer);
  b.box(x,h,z,16.6,5.8,14.8,tar,0,0,0,1.16);
  b.box(x,h+3.41,z,20,.95,16.5,zinc);
  b.box(x,h+4.2,z,17,.88,15,steel);
  for(let j=-4;j<=4;j++){
    if(j===2)continue;
    const c=(sign+j)%3?sodium:0x90d5f3;
    b.box(x+j*2,h+.88,z+7.58,1.61,1.59,.31,c,8.2);
    if(j%3===0)l.add(x+j*2,h+.88,z+7.83,c,5,2.2);
  }
  for(const j of [-1,1]){
    const y=h+11+j*4;
    b.tube(x+j*4,(h+y+4)*.5,z,.19,y-h-4,zinc,7);
    b.box(x+j*4,y,z,.44,.69,.44,red,7);
    l.add(x+j*4,y,z,red,4.6,2.4);
    if(!low){
      b.beam(x+j*6,h-6,z+5,x+j*6,h-3,z+7,.79,tar);
      b.box(x+j*5.9,h*.45,z+6,1,h*.83,1.55,tar);
      for(let a=1;a<h-5;a+=5)b.box(x+j*5.9,a,z+6,1.42,.3,1.98,zinc);
    }
  }
}
export function channelWorks(b,l,ep,plan,low){
  const {x:X,z:Z}=plan.limits;
  // Each harbor has a different working horizon. Keep the axis of the
  // objective clear. Long jibs run behind the playable breakwater.
  if(ep===1){
    watch(b,l,-35,-Z-18,33,-1,low);
    derrick(b,l,58,-Z-14,-1,37,62,16,primer,low);
    if(!low)derrick(b,l,-78,-Z-36,1,55,43,-8,steel,false);
  }
  if(ep===2)watch(b,l,26,-Z-16,47,1,low);
  if(ep===3)derrick(b,l,-X-14,-Z-18,1,48,54,12,primer,low);
  if(ep===4){
    watch(b,l,-14,-Z-17,28,-1,low);
    derrick(b,l,51,-Z-24,-1,43,47,-5,steel,low);
  }
  if(ep===5){
    derrick(b,l,-58,-Z-19,1,41,47,13,primer,low);
    watch(b,l,10,-Z-20,27,1,low);
  }
  if(ep===6){
    derrick(b,l,58,-Z-23,-1,31,42,12,steel,low);
    watch(b,l,-36,-Z-20,26,-1,low);
  }
}
