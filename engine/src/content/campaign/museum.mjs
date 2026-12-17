// Vaults span story pockets. The wing walls and curved glazed roof leave the ground route and lower flight lane open.
export function museumSites(plan){
  const shapes=[
    {kind:'ticket',width:79,spring:23,rise:18,depth:25,dz:-23},
    {kind:'arcade',width:96,spring:27,rise:24,depth:44,dz:-35},
    {kind:'conservation',width:77,spring:25,rise:14,depth:23,dz:-26},
    {kind:'garden',width:117,spring:26,rise:20,depth:14,dz:-48}
  ];
  return plan.sites.filter(s=>s.storyIndex).map((s,i)=>{
    const shape=shapes[i];return {...shape,x:s.at[0],z:s.at[1]+shape.dz};
  });
}
export function vaultPoint(site,t,z){
  const bay=t*2%1;
  const arch=site.kind==='conservation'?(bay<2/3?bay*1.5:(1-bay)*3):Math.sin(Math.PI*t);
  return [site.x+(t-.5)*site.width,site.spring+site.rise*arch,z];
}
export function gardenFingers(s,side){
  const x=s.x+side*(s.width*.5+4),z=s.z,h=s.spring;
  return Array.from({length:6},(_,i)=>{
    const fan=(i-2.5)/2.5,length=13+10*(1-Math.abs(fan))+(side>0?2:0);
    const a=[x+fan*4,h*.94,z],b=[x+fan*8+side*2,h+length*.53,z+3.4],c=[x+fan*11+side*4,h+length,z+9-3*Math.abs(fan)];
    return [a,b,c];
  });
}
export function museumBlocks(sites){
  const boxes=[];
  for(const s of sites){
    if(s.kind==='garden'){
      for(const side of [-1,1]){
        const x=s.x+side*(s.width*.5+4),z=s.z;
        boxes.push({kind:'sculpture',id:'garden-plinth-'+side,x,z,w:17,d:16,h:8},
          {kind:'sculpture',id:'garden-wrist-'+side,x,z,w:7,d:7,h:19},
          {kind:'sculpture',id:'garden-palm-'+side,x,z,w:13,d:7,bottom:17,h:s.spring+1});
        for(const [i,f] of gardenFingers(s,side).entries())for(let j=1;j<f.length;j++){
          const a=f[j-1],b=f[j];boxes.push({kind:'sculpture',id:'finger-'+side+'-'+i+'-'+j,x:(a[0]+b[0])/2,z:(a[2]+b[2])/2,w:Math.abs(a[0]-b[0])+1.2,d:Math.abs(a[2]-b[2])+1.2,bottom:a[1]-.7,h:b[1]+.7});
        }
      }
      continue;
    }
    if(s.kind==='ticket')boxes.push({kind:'museum-marquee',id:'ticket-clock',x:s.x,z:s.z+s.depth/2+1,w:21,d:1.8,bottom:s.spring+2,h:s.spring+11});
    for(const side of [-1,1])boxes.push({id:s.kind+'-wing-'+side,kind:'museum-wing',x:s.x+side*(s.width/2+4),z:s.z,w:8,d:s.depth+5,h:s.spring+.8});
    // Each strip follows the actual glazed or sawtooth roof.
    const sections=[{z:s.z,d:s.depth}];
    for(const [j,part] of sections.entries())for(let i=0;i<18;i++){
      const a=vaultPoint(s,i/18,part.z),b=vaultPoint(s,(i+1)/18,part.z);
      boxes.push({id:s.kind+'-vault-'+j+'-'+i,kind:'museum-roof',x:(a[0]+b[0])/2,z:part.z,w:s.width/18,d:part.d,bottom:Math.min(a[1],b[1])-.42,h:Math.max(a[1],b[1])+.45});
    }
  }
  return boxes;
}
