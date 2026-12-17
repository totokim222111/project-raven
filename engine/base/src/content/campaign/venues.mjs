import {stationArchitecture} from './venue-stations.mjs';

// Build named landmarks once. Field meshes and collision are emitted together so openings remain real in flight.
const ink=0x34424b,steel=0x586771,silver=0xaeb9b9,brass=0xbb9562,cream=0xd6c8ad;
const layouts={
  library:[-1,1,1],highway:[1,-1,1],shipyard:[1,-1,-1],tidal:[-1,1,-1],market:[-1,-1,1],border:[1,-1,1],
  disc:[-1,1,-1],runway:[1,-1,-1],frost:[-1,1,-1],thaw:[1,-1,1],race:[1,1,-1],theatre:[-1,1,-1],core:[1,-1,1]
};
function fabricator(site,style,tint,signal,section,side,scale){
  const [x,z]=site,parts=[],blocks=[];
  function part(shape,X,Y,Z,w,h,d,color,rx=0,ry=0,rz=0,em=0){
    parts.push([shape,x+X*side*scale,Y*scale,z+Z*scale,w*scale,h*scale,d*scale,color,rx,ry*side,rz*side,em]);
  }
  function solid(X,Y,Z,w,h,d,color,shape='box'){
    part(shape,X,Y,Z,w,h,d,color);
    const bottom=(Y-h/2)*scale;
    blocks.push({kind:'landmark',pigment:color,x:x+X*side*scale,z:z+Z*scale,w:w*scale,d:d*scale,h:(Y+h/2)*scale,...(bottom>.01?{bottom}:{})});
  }
  function beam(a,b,w,c,depth=w){
    const world=v=>[x+v[0]*side*scale,v[1]*scale,z+v[2]*scale];
    parts.push(['beam',world(a),world(b),w*scale,c,depth*scale]);
  }
  function wheel(X,Y,Z,w,h,d,c,rx=0,ry=0){part('ring',X,Y,Z,w,h,d,c,rx,ry);}
  function panel(X,Y,Z,w,h,c,em=0){part('box',X,Y,Z,w,h,.23,c,0,0,0,em);}
  function foot(X,Z,w,d){solid(X,1.25,Z,w,2.5,d,steel,'plate');}
  function mast(X,Z,h,w,c=tint){solid(X,h*.5,Z,w,h,w,c);part('plate',X,h-.4,Z,w*1.28,1.1,w*1.24,silver);}
  function lattice(X,Z,h,span){
    for(const k of [-1,1])mast(X+k*span*.5,Z,h,1.2,silver);
    for(let i=0;i<4;i++){const j=h*i/4;
      beam([X-span/2,j,Z],[X+span/2,j+h/4,Z],.65,brass);
      beam([X+span/2,j,Z],[X-span/2,j+h/4,Z],.65,brass);}
  }
  if(stationArchitecture(style,section,{part,solid,beam,wheel,panel,foot,mast,lattice,tint,signal}))return {parts,blocks};
  if(style==='library'){
    // Open, multistorey stacks. Mechs can cross from one aisle to the next between the outer piers.
    for(const x of [-15,15])for(const z of [-6,6])mast(x,z,31,2,steel);
    for(let j=0;j<4;j++){
      const y=2+j*8;solid(0,y,0,34,1.2,16,cream);
      if(j>0)for(let i=0;i<10;i++){
        const height=3.3+((i*13+j*5)%8)*.39,X=-14+i*3.05;
        part('plate',X,y+height*.5+.6,-3.8,2.3,height,4.9,i%3===0?brass:i%3===1?0x66877f:0xb9ad8a,0,0,(i%3-1)*.09);
        panel(X,y+height*.35+.6,-1.29,1.5,.20,cream);
      }
    }
    for(const k of [-1,1])for(let i=0;i<4;i++)part('plate',k*(5+i*2.9),31+i*.49,0,7,.87,16,cream,0,0,k*.17);
  }else if(style==='highway'||style==='race'){
    const track=style==='race',dy=track?22:27;
    // The upper lane has an open underside. The lower ramp rises in driveable steps.
    for(const X of [-15,15]){foot(X,0,5,15);mast(X,0,dy,3.2);beam([X,dy-7,0],[X*.55,dy,0],2.4,silver);}
    solid(0,dy,0,40,2.3,17,steel);for(const k of [-1,1])solid(0,dy+1.65,k*8,40,1.05,.7,track?brass:silver);
    for(let j=0;j<4;j++)panel((j-1.5)*6.5,dy-.1,8.7,4.1,.36,signal,.76);
    if(track){
      for(const k of [-1,1]){mast(k*16,1,dy+13,2,ink);for(let j=0;j<5;j++)panel(k*16,dy+4+j*1.6,2.1,1.65,.55,j%2?cream:signal,.62);}
      solid(0,dy+12,1,33,1.5,2.2,brass);
    }else{
      for(const k of [-1,1])mast(k*11,-2,dy+7,1,steel);
      solid(0,dy+7,-2,25,4,1.1,ink);
      for(const k of [-1,1])for(let j=0;j<3;j++)for(const t of [-1,1])part('box',k*5+j*1.2,dy+7+t*.52,-1.39,.43,1.62,.15,signal,0,0,-t*.76,.82);
    }
  }else if(style==='shipyard'){
    // Dockside portal crane with a trolley and double hook hanging over open water.
    for(const X of [-15,15])for(const Z of [-7,7]){foot(X,Z,6,6);mast(X,Z,36,2.3,0xa6644c);}
    for(const Z of [-7,7]){
      solid(-2,35,Z,42,2.0,2.6,0xb9734e);solid(-2,40,Z,42,1.25,2.1,0xcb8260);
      for(let j=0;j<8;j++){const X=-23+j*5.24;beam([X,35,Z],[X+5.24,40,Z],.71,brass);}
    }
    solid(-10,38,0,6.7,4.2,15,steel);
    for(const X of [-12,-8])beam([X,36,0],[X,18,0],.27,ink);
    solid(-10,17.6,0,10,1.4,3.5,brass);wheel(-10,16.2,0,2.7,4,1.6,ink);
    solid(15,23,7,8,5,6,cream,'plate');panel(15,23.6,10.1,6.7,2.3,0x598889);
  }else if(style==='tidal'){
    // Working intake caissons break the waterline. Three-blade vanes sit inside each intake mouth.
    for(const k of [-1,1]){
      const X=k*9;solid(X,5.5,0,16,11,15,0x506f78,'round');solid(X,11.4,0,17,1.2,15.7,silver,'round');
      wheel(X,7,7.4,13,13,3.2,brass);part('round',X,6.8,7.2,10,.8,10,ink,Math.PI/2);
      for(let j=0;j<5;j++){const a=j*Math.PI/2.5;part('fin',X+Math.sin(a)*3,7+Math.cos(a)*3,7.7,3.7,4.9,.78,0x88aba8,0,0,-a-.6);}
      part('round',X,6.8,7.85,2.4,.9,2.4,signal,Math.PI/2,0,0,.42);
    }
    mast(9,-2,29,3.2,silver);solid(9,28,-2,10,3,9,0x3e656c,'round');
    for(let j=0;j<6;j++)part('box',9,30+j*.25,-2,8-j, .18,8-j,silver);
  }else if(style==='market'){
    // Cold-chain stalls face a continuous delivery rail. Recessed counters leave the canopy traversable.
    for(let j=0;j<3;j++){const Z=(j-1)*9;
      solid(5,3.8,Z,7.6,7.6,8.2,j%2?0x729094:0xb69371,'plate');
      solid(-3,2.1,Z,7,4.2,7.7,cream,'plate');
      solid(-.5,8.4,Z,17,.65,8.9,brass);
      for(let n=0;n<5;n++)part('plate',-1,8.9,Z+(n-2)*1.63,15,.31,1.61,n%2?0xe4c39a:0x985b50,0,0,.07);
      part('round',-8,4.3,Z-3.5,.45,8.5,.45,steel);
      for(let n=0;n<4;n++)part('ball',-4+n*1.2,4.8,Z,.98,1.35,1.1,n%2?0x8a985a:0xda9c62);
    }
    mast(6,-12,20,1.4,steel);mast(6,12,20,1.4,steel);solid(6,19,0,2.2,1.6,31,ink);solid(6,16.5,3,4.9,3.1,5.5,signal,'plate');
  }else if(style==='border'){
    solid(7,4.4,0,13,8.8,12,0x859486,'plate');solid(7,9.1,0,15,1,13,cream);
    panel(7,6.1,5.8,10,3,0x3e5f68);for(let j=0;j<4;j++)panel(2+j*3.25,6.0,6.2,.40,3.5,silver);
    mast(-8,1,24,2.5);solid(-8,23,1,8,3.3,8,steel,'plate');solid(-8,25.4,1,9,.72,9,cream);
    solid(-8,8.5,2,2,16,2.5,cream);for(let j=0;j<5;j++)panel(-8,4+j*2.7,3.4,2,.85,0xa46352);
    for(let j=0;j<3;j++)part('round',-8,15-j*1.3,3.55,1.0,.3,1.0,j===section?signal:ink,Math.PI/2,0,0,.6);
  }else if(style==='disc'){
    foot(0,0,22,22);solid(0,14,0,5.5,28,5.5,ink,'round');
    for(let j=0;j<5;j++){const y=6+j*4.5;solid(0,y,0,23,1.15,20,silver,'round');part('round',0,y+.65,0,19.5,.18,17.3,0x677a8d);
      wheel(0,y+.82,0,21.8,18.5,2.3,signal,Math.PI/2);}
    mast(17,0,31,2.1,ink);for(let j=0;j<3;j++){const y=10+j*8;solid(12,y,0,12,1.0,2.0,brass);part('plate',6.4,y-.7,0,3,1.5,3.4,signal,0,.36,0,.48);}
  }else if(style==='runway'){
    for(const Z of [-4,4])for(const k of [-1,1])lattice(k*15,Z,27,3.7);
    for(const Z of [-4,4]){solid(0,26,Z,34,1.8,2.1,steel);beam([-16,29,Z],[16,29,Z],.9,silver);
      for(let j=0;j<8;j++)beam([-16+j*4,26,Z],[-12+j*4,29,Z],.6,brass);}
    for(let j=0;j<5;j++){const X=(j-2)*5.8;
      part('round',X,23.6,4.3,2.75,4,2.75,ink,1.2,j*.18-.36);part('round',X,23,5.8,2.1,.3,2.1,[signal,0xffd091,0x87d5db][j%3],1.2,j*.18-.36,0,.86);}
    for(const k of [-1,1]){solid(k*12,17,0,4.3,11,3.4,ink,'plate');for(let j=0;j<4;j++)wheel(k*12,13+j*2.5,1.74,3.55,2.4,1,steel);}
    solid(0,1,0,29,2,13,tint);
  }else if(style==='frost'||style==='thaw'){
    const cold=style==='frost';
    for(let j=0;j<3;j++){
      const X=(j-1)*8,Z=(j%2)*5,h=(cold?31:19)-j*4;
      solid(X,2.8,Z,14,5.6,13,cold?0x6d8a9b:0x687b73,'plate');
      part('cone',X,h*.46,Z,13,h*.92,11,cold?0xb6d1d7:0x81958a,-.13,.6*j,(j-1)*.12);
      for(let k=0;k<2;k++)part('fin',X+4-k*7,h*.33,Z+3,4+k*2,h*.58,7,cold?0xdfdfda:0xb2c7b5,.12,j*.42,k*.16);
      blocks.push({kind:'ridge-spine',x:x+X*side*scale,z:z+Z*scale,w:5.0*scale,d:5.6*scale,h:h*.75*scale});
    }
    if(cold){part('plate',8,5.5,8,12,6.8,9,0x916d5b,.15,.22,.24);beam([6,6,7],[15,17,10],1.2,steel);}
    else{mast(11,7,23,2.1,silver);solid(11,21,7,7.4,2.2,6.5,cream,'round');
      for(const k of [-1,1]){part('plate',11+k*4,24,7,6.9,.64,5.9,0x6c9c9b,.42,0,k*.3);}}
  }else if(style==='theatre'){
    for(let i=0;i<5;i++){const h=3+i*2.7;
      solid(0,h/2,-i*3.5,32-i,h,3.7,0x726477,'plate');
      for(let j=0;j<7;j++)part('plate',-10+j*3.5,h+.7,-i*3.5,2.0,1.6,1.3,j%3?tint:0x998c9f,-.12,0,(j%3-1)*.1);}
    mast(-12,-13,33,1.9,steel);
    for(let i=0;i<4;i++){const X=-11+i*3.8;beam([-12,32,-13],[X,27-i,-9],.4,silver);part('plate',X,22-i,-9,3.4,10,2.1,0x98849d,.2,0,-.11*i);}
  }else if(style==='core'){
    // Segmented concentric iris. The empty centre and lower arch support flight and line of sight.
    for(const k of [-1,1]){foot(k*13,0,9,11);mast(k*13,0,16,4.3,cream);}
    for(let j=0;j<16;j++){
      const a=j*Math.PI/8,c=(j+1)*Math.PI/8,X=Math.cos(a)*14,Y=23+Math.sin(a)*14;
      beam([X,Y,0],[Math.cos(c)*14,23+Math.sin(c)*14,0],2.2,brass,2.5);
      part('plate',X,Y,.4,2.5,4.1,3,cream,0,0,a+.5);
      blocks.push({kind:'iris',x:x+X*side*scale,z,w:3.1*scale,d:3.4*scale,bottom:(Y-1.9)*scale,h:(Y+1.9)*scale});
      if(j%2===0)part('fin',Math.cos(a)*16,23+Math.sin(a)*16,0,6,8,3.2,0xc5bba8,.18,0,a-1.15);
    }
    wheel(0,23,-1.8,30,30,4,steel);
  }
  return {parts,blocks};
}

export function campaignVenues(plan,setting){
  const style=setting.style;if(!layouts[style])return [];
  const sites=plan.sites.filter(s=>s.storyIndex);
  const selected=[0,Math.floor((sites.length-1)/2),sites.length-1];
  const out=[],reserved=[plan.start,...plan.sites.flatMap(s=>[s.at,...s.groups.map(g=>g.at),...(s.task?[s.task.at]:[])]),
    ...plan.services.map(p=>[p.x,p.z]),...plan.detours.flatMap(d=>d.via)];
  for(const [j,i] of selected.entries()){
    const s=sites[i],mirror=layouts[style][j],scale=[1,1.12,1.34][j];
    const prev=i?sites[i-1].at:plan.start,dx=s.at[0]-prev[0],dz=s.at[1]-prev[1],len=Math.hypot(dx,dz)||1;
    let chosen=null;
    for(const offset of [45,62,79,96,117,148])for(const shift of [11,-14,30]){
      if(chosen)continue;
      const x=Math.round(s.at[0]+mirror*(-dz/len)*offset+dx/len*shift),z=Math.round(s.at[1]+mirror*(dx/len)*offset+dz/len*shift);
      if(Math.abs(x)+24*scale>plan.field.limits.x||Math.abs(z)+24*scale>plan.field.limits.z)continue;
      if(reserved.some(p=>p&&Math.hypot(x-p[0],z-p[1])<24*scale)||
         plan.cover.some(c=>Math.abs(x-c.at[0])<(c.size[0]/2+20*scale)&&Math.abs(z-c.at[1])<(c.size[1]/2+15*scale)))continue;
      chosen=[x,z];
    }
    if(!chosen)continue;
    const v=fabricator(chosen,style,setting.metal,setting.signal,j,mirror,scale);
    v.anchor=chosen;v.clearance=26*scale;v.site=s.name;v.blocks.forEach((b,k)=>b.id='venue-'+i+'-'+k);out.push(v);
  }
  return out;
}

