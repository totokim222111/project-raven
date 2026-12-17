// A bounded triangular height field per ridge. The mesh, landing height and projectile intersection use the same diagonal.
const profiles={
  museum:[126,85,22,.42],library:[92,130,37,.51],highway:[156,72,48,.24],shipyard:[172,48,16,.75],
  tidal:[146,62,24,.65],market:[88,101,24,.72],border:[162,125,44,.28],disc:[140,100,22,.84],
  runway:[128,79,18,.80],frost:[164,108,53,.15],thaw:[141,118,40,.28],race:[155,66,33,.60],
  theatre:[127,99,51,.31],core:[119,121,35,.68]
};
const nx=8,nz=6;
const clamp01=x=>Math.min(1,Math.max(0,x));

export function fieldRelief(plan,style){
  const [w,d,height,shelf]=profiles[style],out=[];
  const routes=[...plan.route.legs.map(l=>l.points),...plan.detours.map(t=>[plan.sites[t.from-1]?.at??plan.start,...t.via,plan.sites[t.to-1]?.at??plan.start])];
  const protectedSpots=[plan.start,...plan.sites.flatMap(s=>[s.at,...s.groups.map(g=>g.at)]),...plan.cover.map(c=>c.at),...plan.services.map(s=>[s.x,s.z]),...plan.features.flatMap(f=>f.polygon),...plan.patrols.flatMap(p=>p.units.map(u=>[u.x,u.z]))];
  const clearance=Math.hypot(w,d)/2+23;
  function laneClear(x,z){
    return routes.every(pts=>pts.slice(1).every(([bx,bz],i)=>{
      const [ax,az]=pts[i],dx=bx-ax,dz=bz-az,t=clamp01(((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz||1));
      return Math.hypot(x-ax-t*dx,z-az-t*dz)>clearance;
    }));
  }
  for(const [i,site] of plan.sites.entries()){
    if(!site.storyIndex)continue;
    for(const side of [-1,1]){
      for(let k=0;k<11;k++){
        const a=plan.episode*.41+i*1.33+side*(.52+k*.47),r=147+((k*31+i*19)%94);
        const x=Math.round(site.at[0]+Math.cos(a)*r),z=Math.round(site.at[1]+Math.sin(a)*r);
        if(Math.abs(x)+w/2>plan.field.limits.x||Math.abs(z)+d/2>plan.field.limits.z||
          protectedSpots.some(p=>Math.hypot(x-p[0],z-p[1])<clearance)||
          out.some(p=>Math.abs(p.x-x)<w*.88&&Math.abs(p.z-z)<d*.88)||!laneClear(x,z))continue;
        const heights=[],phase=i*3.21+side*1.4+plan.episode;
        for(let row=0;row<=nz;row++)for(let col=0;col<=nx;col++){
          const u=col/nx*2-1,v=row/nz*2-1;
          const edge=Math.max(0,Math.min(1-Math.abs(u),1-Math.abs(v)));
          const crest=Math.min(1,edge*(2.5+shelf*3));
          const fold=.76+.16*Math.sin(4.1*u+2.1*v+phase)+.08*Math.cos(6*v-2*u+phase);
          heights.push(Math.round(crest*fold*height*10)/10);
        }
        out.push({x,z,w,d,nx,nz,height,heights,style});break;
      }
    }
  }
  return out;
}
export function patchHeight(p,x,z){
  const u=(x-p.x)/p.w+.5,v=(z-p.z)/p.d+.5;
  if(u<=0||v<=0||u>=1||v>=1)return 0;
  const gx=u*p.nx,gz=v*p.nz,i=Math.floor(gx),j=Math.floor(gz),fx=gx-i,fz=gz-j,at=j*(p.nx+1)+i;
  const h=p.heights,stride=p.nx+1;
  if(fx+fz<=1)return h[at]+fx*(h[at+1]-h[at])+fz*(h[at+stride]-h[at]);
  return h[at+stride+1]+(1-fx)*(h[at+stride]-h[at+stride+1])+(1-fz)*(h[at+1]-h[at+stride+1]);
}
export function reliefHeight(patches,x,z){
  let h=0;
  if(patches)for(const p of patches)h=Math.max(h,patchHeight(p,x,z));
  return h;
}
export function reliefEntry(a,b,patches){
  let hit=Infinity;if(!patches)return hit;
  for(const p of patches){
    if(Math.min(a.y,b.y)>p.height||Math.min(a.x,b.x)>p.x+p.w/2||Math.max(a.x,b.x)<p.x-p.w/2||
       Math.min(a.z,b.z)>p.z+p.d/2||Math.max(a.z,b.z)<p.z-p.d/2)continue;
    const x=((a.x-p.x)/p.w+.5)*p.nx,z=((a.z-p.z)/p.d+.5)*p.nz;
    const dx=(b.x-a.x)/p.w*p.nx,dz=(b.z-a.z)/p.d*p.nz,stops=[0,1];
    function crossings(from,delta,count){
      if(Math.abs(delta)<1e-8)return;
      for(let k=0;k<=count;k++){const t=(k-from)/delta;if(t>0&&t<1)stops.push(t);}
    }
    crossings(x,dx,p.nx);crossings(z,dz,p.nz);crossings(x+z,dx+dz,p.nx+p.nz);stops.sort((l,r)=>l-r);
    const above=t=>a.y+(b.y-a.y)*t-patchHeight(p,a.x+(b.x-a.x)*t,a.z+(b.z-a.z)*t);
    for(let i=1;i<stops.length;i++){
      const u=stops[i-1],v=stops[i],m=(u+v)*.5;
      if(v-u<1e-8||Math.abs(a.x+(b.x-a.x)*m-p.x)>p.w/2||Math.abs(a.z+(b.z-a.z)*m-p.z)>p.d/2)continue;
      const first=above(u),last=above(v);
      if(first<=0||last<=0){hit=Math.min(hit,first<=0?u:u+(v-u)*first/(first-last));break;}
    }
  }
  return hit;
}
