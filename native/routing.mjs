// Scene and simulation share the same units and device anchors.
export const clamp=x=>Math.min(1,Math.max(0,x));
export const inside=(a,o,pad=0)=>Math.abs(a.x-o.x)<=o.w*.5+pad&&Math.abs(a.z-o.z)<=o.d*.5+pad;
export const gap=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
export const barrier=(id,x,z,w,d,h)=>({id,kind:'data-block',x,z,w,d,h,bottom:-3});
export const flight=(id,type,x,z,altitude=0)=>({id,type,x,z,altitude,faction:'enemy'});
export const hull=(x,z,w,d,y=0)=>({x,z,w,d,y});
export const station=(id,name,verb,x,z,y=2,yaw=0)=>({id,name,verb,x,z,y,height:y,yaw,w:3.2,d:1.66,reach:12.6});
export const control=(site,line)=>({kind:'use',site,label:site.verb,line});
export const wave=(id,units,label,line)=>({kind:'flight',id,units,label,line});
export const plate=(site,label,line)=>({kind:'weigh',site,label,line});
export const release=(site,label,line)=>({kind:'release',site,label,line});
export const delay=(seconds,label,line)=>({kind:'wait',seconds,label,line});
