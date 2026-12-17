// Wrecks share the harbor's spatial batches and its deck lighting.
export function salvageScenery(batchAt,scans,wreck,ravineSalvage){
  const steel=0x576976,dark=0x293b47,alloy=0x9aa9a4,copper=0x986d4e;
  for(const [i,z] of [1090,1040,980,924,860,790,739].entries()){
    for(const side of [-1,1]){
      const x=side*(26+i%3*10),b=batchAt(x,z),yaw=side*(.24+i*.29);
      b.part('plate',x,.39,z,10,.8,5,dark,.05,yaw,.04);
      b.part('box',x,1.74,z,7,2.6,3.6,steel,.08,yaw,side*.12);
      b.part('plate',x+side*5,.82,z-4,6,.48,2.4,alloy,.09,-yaw,side*.15);
      b.part('box',x,2.93,z+.7,5.1,.13,.8,0xd69551,0,yaw,0,.5);
    }
  }
  for(const {x,z,yaw} of ravineSalvage){
    const b=batchAt(x,z),c=Math.cos(yaw),s=Math.sin(yaw);
    const part=(u,y,v,w,h,d,color,glow=0)=>b.part('box',x+u*c+v*s,y,z-u*s+v*c,w,h,d,color,0,yaw,0,glow);
    part(0,.21,0,7.4,.42,4.9,dark);
    part(0,.95,0,6.6,1.16,4.25,steel);
    for(const u of [-2.3,0,2.3]){
      part(u,1.61,0,.78,.30,3.93,alloy);
      part(u,1.03,2.16,.42,.23,.11,0x9be9cd,.65);
    }
  }
  for(const [i,{site:s}] of scans.entries()){
    const b=batchAt(s.x,s.z),angle=[.48,-.65,.94,-.17][i],co=Math.cos(angle),si=Math.sin(angle);
    const light=[0xe9a146,0x8fcbd0,0xe47b60,0x9be9cd][i];
    const at=(x,y,z)=>[s.x+x*co+z*si,s.height+y,s.z-x*si+z*co];
    const part=(shape,x,y,z,w,h,d,color,rx=0,ry=0,rz=0,glow=0)=>b.part(shape,...at(x,y,z),w,h,d,color,rx,angle+ry,rz,glow);
    const link=(a,e,r,color)=>b.link(at(...a),at(...e),r,color);
    part('plate',0,.28,0,6.8,.72,4.4,dark,.04,0,.09);
    for(const side of [-1,1]){
      part('plate',side*2.65,.80,.1,.65,1.4,4.2,steel,-.14,0,side*.29);
      part('plate',side*2.32,1.25,.4,.29,.37,3.55,alloy,-.14);
      for(let n=0;n<3;n++)part('round',side*2.26,.66,n*.96-.96,.47,.22,.47,copper,0,0,Math.PI*.5);
    }
    if(i===0||i===2){
      part('round',-.31,1.21,.1,2.4,3.8,2.4,steel,Math.PI*.51);
      for(const z of [-1.3,-.35,.65,1.48])part('ring',-.31,1.20,z,2.45,2.45,.35,dark,0);
      for(let n=0;n<5;n++)part('plate',-.94+.38*n,1.99,-.28,.16,.25,2.43,alloy);
      part('round',-.31,1.20,-1.90,1.06,.15,1.06,light,Math.PI*.5,0,0,.62);
    }else{
      for(let n=0;n<4;n++){
        part('plate',-.26,1.08+n*.33,.1,3.6,.26,2.85,n%2?steel:alloy,.07);
        part('box',.52,1.10+n*.33,-1.34,.68,.055,.065,light,0,0,0,.65);
      }
      part('plate',-1.47,1.65,.4,.45,2.36,2.8,copper,-.14,0,-.24);
    }
    link([1.1,.39,-1.6],[2.9,.10,-3.4],.13,dark);
    link([2.9,.10,-3.4],[3.5,.16,-4.9],.13,copper);
    part('plate',3.6,.51,-5.1,1.10,.94,.74,steel,-.23);
    part('box',3.6,.97,-5.28,.69,.08,.44,light,-.23,0,0,.8);
  }
  const {x,z}=wreck,b=batchAt(x,z);
  b.part('plate',x,.1,z,7,1.5,23,steel,.12,.25,.32);
  b.part('plate',x-3,1.2,z,1,3.4,22,dark,.12,.25,.48);
  b.part('plate',x+3,1.6,z,1,4.2,17,steel,.07,.25,-.38);
  b.part('box',x-1,1.4,z+4,2.5,2.5,3.6,dark,.17,.25,.12);
  b.part('box',x-1,2.7,z+4,1.2,.12,1.4,0x9be9cd,0,.25,0,.8);
}
