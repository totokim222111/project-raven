// Generate verge structures from the authored flight line. Keep all sites and spawn clearances free.
export function routeStructures(plan){
 const out=[],reserved=[...plan.sites.map(s=>s.at),...plan.sites.flatMap(s=>s.groups.map(g=>g.at)),...plan.services.map(s=>[s.x,s.z]),
  ...plan.detours.flatMap(d=>[...d.via,...(d.activities||[]).map(a=>a.at)]),...plan.patrols.flatMap(p=>p.units.map(u=>[u.x,u.z]))];
 const points=plan.route.legs.flatMap(l=>l.points.slice(1));points.unshift(plan.start);
 const segments=points.slice(1).map((b,i)=>[points[i],b]);
 const nearLane=(x,z,a,b)=>{
  const dx=b[0]-a[0],dz=b[1]-a[1],u=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz||1)));
  return Math.hypot(x-a[0]-u*dx,z-a[1]-u*dz);
 };
 for(const [i,[a,b]] of segments.entries()){
  const dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz);
  const count=Math.max(1,Math.floor(length/175));
  for(let j=0;j<count;j++){
   const t=(j+.50)/count,side=(i+j)%2?1:-1;
   const offset=59+(i*19+j*31)%49,w=15+(i*13+j*7)%25,d=17+(i*7+j*17)%24,h=13+(i*11+j*13)%47;
   const x=a[0]+dx*t-side*dz/Math.max(1,length)*offset,z=a[1]+dz*t+side*dx/Math.max(1,length)*offset;
   if(Math.abs(x)+w/2>plan.field.limits.x||Math.abs(z)+d/2>plan.field.limits.z||reserved.some(p=>Math.hypot(x-p[0],z-p[1])<Math.max(w,d)*.72+11)||
    segments.some(([l,r])=>nearLane(x,z,l,r)<Math.hypot(w,d)*.5+13))continue;
   out.push({id:'verge-'+i+'-'+j,kind:'scenic',x,z,w,d,h});
  }
 }
 // Each story pocket has an enclosing skyline. Leave two aligned gates on the original flight line.
 for(const [i,s] of plan.sites.entries()){
  if(!s.storyIndex)continue;
  const final=i===plan.sites.length-1||plan.episode===15&&s.storyIndex>=3;
  const anchor=final&&s.groups.length?s.groups[0].at:s.at,radius=final?96:83,count=final?16:8;
  const offset=i*.43+plan.episode*.27;
  for(let j=0;j<count;j++){
   const angle=offset+j/count*Math.PI*2,rr=radius+(j%3)*8;
   const x=anchor[0]+Math.sin(angle)*rr,z=anchor[1]+Math.cos(angle)*rr;
   const w=final?22+(j%3)*8:16,d=final?21+(j%2)*10:19,h=(final?39:19)+(j*13+i*7)%48;
   if(Math.abs(x)+w/2>plan.field.limits.x||Math.abs(z)+d/2>plan.field.limits.z)continue;
   if(reserved.some(p=>Math.hypot(x-p[0],z-p[1])<Math.hypot(w,d)/2+6)||segments.some(([a,b])=>nearLane(x,z,a,b)<Math.hypot(w,d)/2+15)||
      out.some(o=>Math.abs(x-o.x)<(w+o.w)/2+2&&Math.abs(z-o.z)<(d+o.d)/2+2)||
      plan.cover.some(c=>Math.abs(x-c.at[0])<(w+c.size[0])/2+2&&Math.abs(z-c.at[1])<(d+c.size[1])/2+2))continue;
   out.push({id:'parapet-'+i+'-'+j,kind:'parapet',x,z,w,d,h,azimuth:angle,ring:final});
  }
 }
 return out;
}

export function collisionBoxes(box,style){
 if(box.bottom!=null||!['highway','race','disc','shipyard'].includes(style))return [box];
 const {x,z,w,d,h}=box,marine=style==='shipyard';
 const cap=marine?.84:.72,p=marine?.32:.27;
 return [{...box,id:box.id+'/plinth',h:h*(marine?.36:.09)},
  ...[-1,1].map(n=>({...box,id:box.id+'/pier'+n,x:x+n*w*p,z:z+(marine?.17:0)*d,w:w*(marine?.16:.31),d:d*(marine?.19:.52),h:h*cap})),
  {...box,id:box.id+'/canopy',w:w*.96,d:d*(marine?.88:.69),bottom:h*cap,h:h*(marine?.95:.96)}];
}

// World heights in metres. Service and field job surfaces take their elevations directly from the route.
const landmarkHeight={'겹그림 회랑 유리다리':9,'서쪽 전시 단상':14,'동관 공중 선로':7,'역주행 고가 순환로':8,'비상 요금소 옥상':8,'반잠수 적재선 갑판':3,'프리덤 알파카 주 갑판':6,'상부 점검통로':19,'동쪽 간판 배송 레일':12,'상층 조명 발판':15,'바깥 고가 뱅크':14,'중앙 수집탑 정비 데크':4,'심포니 조율 원판':20,'갈라진 극장 좌석':6,'가면 보너스 무대':3,'두 층의 안전 헌법교':14};
export function surfaceFeatures(plan){
 return plan.features.map(f=>({...f,top:f.height??plan.services.find(p=>p.name===f.name)?.height??landmarkHeight[f.name]??0}));
}
export function deckColliders(features){
 const out=[];
 for(const [i,f] of features.entries()){
  if(!f.top)continue;
  const poly=f.polygon,xs=poly.map(p=>p[0]),zs=poly.map(p=>p[1]),lo=Math.min(...zs),hi=Math.max(...zs);
  const surface={kind:'deck-surface',h:f.top,bottom:Math.max(0,f.top-1.05)};
  if(new Set(xs).size===2&&new Set(zs).size===2){
   const x=Math.min(...xs),X=Math.max(...xs);out.push({...surface,id:'surface-'+i,x:(x+X)/2,z:(lo+hi)/2,w:X-x,d:hi-lo});continue;
  }
  const steps=Math.max(1,Math.ceil((hi-lo)/2.4)),d=(hi-lo)/steps;
  for(let j=0;j<steps;j++){
   const z=lo+(j+.5)*d,hits=[];
   for(let k=0;k<poly.length;k++){const a=poly[k],b=poly[(k+1)%poly.length];
    if((a[1]>z)!==(b[1]>z))hits.push(a[0]+(b[0]-a[0])*(z-a[1])/(b[1]-a[1]));}
   hits.sort((a,b)=>a-b);
   for(let h=0;h+1<hits.length;h+=2)out.push({...surface,id:'surface-'+i+'-'+j+'-'+h,x:(hits[h]+hits[h+1])/2,z,w:hits[h+1]-hits[h],d});
  }
 }
 return out;
}

export function waysideProps(plan,blocks){
 const props=[];
 for(const [i,s] of plan.sites.entries())for(const side of [-1,1]){
  const options=[[17,13],[22,-15],[28,9],[-22,-16]];
  for(const [ox,oz] of options){
   const x=s.at[0]+side*ox,z=s.at[1]+side*oz;
   if(Math.abs(x)>plan.field.limits.x-6||Math.abs(z)>plan.field.limits.z-6||
      blocks.some(b=>Math.abs(x-b.x)<b.w/2+4&&Math.abs(z-b.z)<b.d/2+4)||
      s.groups.some(g=>Math.hypot(x-g.at[0],z-g.at[1])<14)||
      plan.services.some(p=>Math.hypot(x-p.x,z-p.z)<15)||props.some(p=>Math.hypot(x-p.x,z-p.z)<11))continue;
   const tank=(i+side+1)%3!==0;
   props.push({id:s.id+(side===1?'-east':'-west'),x,z,kind:tank?'coolant':'switchbox',w:tank?3.2:4,d:tank?3.2:2.1,h:tank?4.4:2.6,hp:tank?590:360});break;
  }
 }
 return props;
}

