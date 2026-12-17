const stations={
  library:[null,'portico','index'],highway:[null,'helix','fork'],shipyard:[null,'lighter','flagship'],
  tidal:[null,'buoys','floodgate'],market:[null,'reefer','relay'],border:[null,'laboratory','tribunal'],
  disc:[null,'mirror-dock','reader'],runway:['lanterns',null,'turntable'],frost:[null,'wind-gap','evacuation'],
  thaw:[null,'sluice','basin'],race:[null,'replay','seed-tower'],theatre:[null,'receiver','carapace'],core:['rewards','applause',null]
};
const dark=0x37454f,steel=0x657682,pale=0xd3cbb7,brass=0xb79762;
export function stationArchitecture(style,section,k){
  const type=stations[style]?.[section];if(!type)return false;
  const {part,solid,beam,wheel,panel,foot,mast,lattice,tint,signal}=k;
  const drum=(X,Y,Z,w,h,d,c)=>solid(X,Y,Z,w,h,d,c,'round');
  const diodes=(X,Y,Z,n,step,c)=>{for(let i=0;i<n;i++)panel(X+(i-(n-1)/2)*step,Y,Z,step*.54,.28,c,.76);};
  const casework=(X,Y,Z,w,h,d,c)=>solid(X,Y,Z,w,h,d,c,'plate');
  if(type==='portico'){
    for(const z of [-4,5])for(const x of [-14,-9,9,14]){
      drum(x,.75,z,3.0,1.5,3,pale);drum(x,10.8,z,2.2,19.4,2.2,0xa7a493);drum(x,20.8,z,3.4,1.3,3.4,brass);}
    solid(0,22,0,35,2.2,14,pale);
    for(let i=0;i<8;i++){const X=(i-3.5)*4.2;casework(X,24+4*(1-Math.abs(X)/17),0,4.25,2.0,13,0x81988a);}
    wheel(0,25.6,7.1,5,5,1.8,brass);
  }else if(type==='index'||type==='seed-tower'){
    const archive=type==='index',base=archive?0x759081:0xa47376;
    foot(0,0,20,20);mast(0,0,38,6,base);
    for(let i=0;i<7;i++){
      const y=5+i*4.3,a=i*(archive?.51:.88),X=Math.sin(a)*5,Z=Math.cos(a)*5;
      solid(X,y,Z,archive?15:10,1.6,9,archive?pale:brass,'plate');
      part('plate',X,y+1.05,Z,13,.40,7.5,dark,0,a);
      for(let j=0;j<3;j++)part('box',X+(j-1)*2.4,y+1.37,Z+2.7,1.2,.23,.6,signal,0,0,0,.78);
    }
    drum(0,37,0,11,4.0,11,dark);wheel(0,42,0,archive?10:13,archive?10:13,3,signal,0,.35);
  }else if(type==='helix'||type==='fork'){
    // A climbing half-turn viaduct and a branching two-level flyover share road engineering, but have different flight openings.
    for(let i=0;i<7;i++){
      const t=i/6,a=t*Math.PI*.94+.14,X=type==='helix'?Math.cos(a)*13:(i<3?0:(i-2)*3.25),Z=type==='helix'?Math.sin(a)*13-5:(i-3)*3.6,y=9+i*2.1;
      solid(X,y,Z,8.5,1.55,8.8,steel);
      if(i%2===0){mast(X,Z,y-.45,1.9,pale);beam([X-3,y-.8,Z],[X,y-3,Z],.82,brass);}
      if(type==='fork'&&i>2){solid(-X,y-2.3,Z,8.5,1.55,8.8,steel);if(i%2===0)mast(-X,Z,y-2.8,1.9,pale);}
      part('box',X-3.7,y+1,Z,.27,.34,6.6,signal,0,0,0,.60);
    }
  }else if(type==='lighter'||type==='flagship'){
    const navy=type==='flagship';
    casework(0,2.8,0,17,5.6,32,dark);casework(0,5.9,0,18,1.1,33,0x9d7b69);
    for(const end of [-1,1]){casework(0,3.3,end*17.8,11.3,4.8,4.5,steel);casework(0,4.1,end*20.6,6.0,3.3,2.2,steel);}
    if(navy){
      casework(0,9,-5,11,6,10,pale);casework(0,13,-6,8,2.3,9,dark);panel(0,13.1,-1.27,7,.86,signal,.58);
      mast(-2,-8,29,1.2,brass);beam([-2,28,-8],[0,5,17],.14,steel);beam([-2,28,-8],[0,5,-19],.14,steel);
      part('fin',1.1,25,-8,7,4,1.2,0xc78166,0,.4,-1.2);
      for(const k of [-1,1]){drum(k*4,7.8,8,4.5,2.6,4.5,steel);part('round',k*4,9.2,11,.88,6,.88,brass,1.32);}
    }else for(let i=0;i<3;i++)for(const k of [-1,1]){
      const X=k*4.1,Z=(i-1)*8.8,H=(i+k+1)%2?4.6:7.2;
      solid(X,6.5+H/2,Z,7.2,H,8.2,[0x9a604c,0x63868a,0xae936f][i]);for(let j=0;j<4;j++)panel(X+(j-1.5)*1.58,6.6+H/2,Z+4.15,.15,H*.8,dark);}
  }else if(type==='buoys'){
    for(let i=0;i<3;i++){const X=(i-1)*11,Z=i%2?7:-6,h=11+i*3;
      drum(X,1.4,Z,8,2.8,8,0x8a6956);drum(X,3.1,Z,6.8,.9,6.8,pale);
      mast(X,Z,h,1.4,steel);wheel(X,h+1.5,Z,5,5,2,brass,0,i*.55);
      part('ball',X,h+4.2,Z,1.2,1.2,1.2,signal,0,0,0,.86);}
  }else if(type==='floodgate'||type==='sluice'){
    const ice=type==='sluice';
    for(const side of [-1,1]){const X=side*12;casework(X,8,0,5,16,19,ice?0x748e88:steel);
      solid(X,16.5,0,6.1,1.1,20,pale);diodes(X,11.4,9.7,3,1,signal);}
    solid(0,18,-3,27,2.45,4,ice?pale:dark);
    for(let j=0;j<4;j++){const X=(j-1.5)*5.3;
      if(ice){part('fin',X,3.0,3,5,6.2,8,0xbcd8d5,.14,.2*j,.3);beam([X,17,-3],[X,12,-3],.33,steel);}
      else {solid(X,10,-3,4.9,11.5,2.2,tint);panel(X,10.7,-1.85,3.8,.40,signal,.65);}}
    for(const side of [-1,1])wheel(side*11,21,-3,4.1,4.1,1.2,brass);
  }else if(type==='reefer'){
    for(const k of [-1,1]){const X=k*7.6;
      casework(X,4.0,0,9,8,18,k<0?0x98a6a1:0xb99e82);panel(X,4,9.3,7.7,6,pale);
      for(let j=0;j<3;j++)wheel(X+(j-1)*2.35,4.8,9.55,2.45,2.45,1.1,steel);
      for(let j=0;j<4;j++)panel(X,2.3+j*.34,9.56,6.5,.12,dark);}
    for(const k of [-1,1])mast(k*13,-6,16,1.2,steel);solid(0,15.5,-6,27,1.35,2.5,brass);
    part('round',0,12,-6,1.25,24,1.25,0xaeb9b9,0,0,Math.PI/2);
  }else if(type==='relay'||type==='receiver'){
    const dish=type==='receiver';
    casework(0,3.7,0,18,7.4,14,tint);lattice(0,-1,32,5.4);
    for(let j=0;j<3;j++){const X=(j-1)*6.1,Y=20+j*4;
      beam([0,Y-2,-1],[X,Y,1],.84,steel);
      if(dish){part('cone',X,Y+1,1,7.5,2.0,7.5,0xb1a1bc,1.05,.30*(j-1));wheel(X,Y+1.8,2.2,8,7,2,brass,.52);}
      else {part('plate',X,Y+1.8,1.4,2.0,6.4,1.1,pale,0,(j-1)*.4,-.09*j);panel(X,Y+2,2.2,1.2,.3,signal,.84);}}
    part('ball',0,33,-1,1.3,1.3,1.3,signal,0,0,0,.88);
  }else if(type==='laboratory'){
    for(const k of [-1,1]){
      const X=k*8.1;casework(X,2.5,0,12,5,12,steel);drum(X,7.7,0,10.5,6,10.5,0x779e9c);
      drum(X,11,0,12,1.2,12,pale);part('ball',X,12.2,0,10.3,5.6,10.3,0x9eb8b2);
      for(let j=0;j<6;j++){const a=j*Math.PI/3;part('round',X+Math.cos(a)*5.4,7.4,Math.sin(a)*5.4,.60,6.9,.60,brass);}}
    solid(0,4.7,0,10,2.2,3.1,dark);
  }else if(type==='tribunal'){
    for(let j=0;j<5;j++)solid(0,(j+1)*.72,-j*2.3,25-j,(j+1)*1.44,2.5,0xa1a899);
    for(const X of [-11,11]){mast(X,-8,21,2.2,steel);part('plate',X,12,-7,4.1,9.3,.57,signal,0,0,X*.01);}
    solid(0,21,-8,26,1.4,4,pale);solid(0,8,-6,13,3.2,3.5,tint);panel(0,8.1,-4.1,9.5,.41,signal,.62);
  }else if(type==='mirror-dock'){
    for(let j=0;j<3;j++){const X=(j-1)*9;
      foot(X,0,8,9);solid(X,10.4,0,6.7,17,2.4,0x6c8d9a);
      for(const s of [-1,1])mast(X+s*3.65,0,21,.72,pale);
      panel(X,10.6,1.42,5.8,14.3,0x87b7be,.18);panel(X,2.8,1.55,4.1,.33,signal,.82);}
    solid(0,21,0,29,1.3,3.1,steel);
  }else if(type==='reader'||type==='turntable'||type==='basin'){
    const mirror=type==='reader',warm=type==='basin';
    drum(0,1.0,0,34,2.0,31,warm?0x8a9a83:steel);drum(0,2.4,0,31,.95,28,mirror?0x95afb9:warm?0x83b6ac:0x9e7f91);
    for(let j=0;j<12;j++){const a=j*Math.PI/6;
      part('plate',Math.cos(a)*13.8,3.02,Math.sin(a)*12.4,1.85,.18,.8,j%3?brass:signal,0,-a,0,.32);}
    if(mirror){mast(13,-5,10,2.3,dark);solid(5.5,10,-5,16,1,2.3,brass);casework(-2,8.5,-5,3.2,2.2,3.2,signal);}
    else if(warm){for(const s of [-1,1]){mast(s*10,-5,11,.8,brass);part('plate',s*10,11.3,-5,5.5,.43,4.1,0xb5d5c3,.46,0,.14*s);}}
    else {solid(0,3.7,0,5,1.6,29,pale);solid(0,4.55,0,27,.35,4.6,pale);for(const s of [-1,1]){lattice(s*13,-8,12,2);part('round',s*13,12.1,-7,2.2,2.7,2.2,signal,1);}}
  }else if(type==='lanterns'||type==='applause'){
    const festival=type==='lanterns';
    for(const k of [-1,1]){mast(k*13,2,18,1.45,festival?brass:pale);foot(k*13,2,4.6,4.6);}
    for(let j=0;j<8;j++){const X=-13+3.25*j,Y=17-4*Math.sin(j*Math.PI/8),yn=17-4*Math.sin((j+1)*Math.PI/8);
      beam([X,Y,2],[X+3.25,yn,2],.23,steel);
      if(festival){part('round',X+1.6,Y-1.8,2,2.4,3.1,2.4,j%2?0xe7a787:0xe1c987,0,0,0,.22);part('round',X+1.6,Y-.38,2,2.55,.3,2.55,brass);}
      else {part('plate',X+1.5,Y-2.7,2,2.1,5.0,.55,pale,0,0,(j%2?1:-1)*.21);}}
    if(!festival)for(let j=0;j<3;j++)casework(0,j+1,-j*3,28-j*1.4,2+j*2,3.4,tint);
  }else if(type==='wind-gap'||type==='evacuation'){
    for(const k of [-1,1]){const X=k*12;
      casework(X,3.2,0,9,6.4,14,0x839da8);
      for(let j=0;j<4;j++)part('fin',X+(j-1.5)*2.1,7.8+j*1.4,-j*1.8,6.2,13+j*2.1,8,0xb4cfd1,.14,.5*j,.23*k);}
    if(type==='evacuation'){
      for(const X of [-7,7]){mast(X,0,15,1.2,steel);panel(X,12,.75,1.1,2.1,signal,.78);}
      solid(0,14.4,0,15,1.4,3.2,0x956f60);casework(0,2.2,-4,8.1,4.4,11,0x957b70);
    }
  }else if(type==='replay'||type==='rewards'){
    for(let j=0;j<3;j++){const X=(j-1)*10,Y=j%2?7.4:4.8;
      casework(X,1.3,0,8.6,2.6,8.4,steel);drum(X,3.1,0,6.1,1.2,6.1,brass);
      if(type==='replay'){part('round',X,Y,0,7,.9,7,dark,Math.PI/2);wheel(X,Y,.68,7.4,7.4,1.4,signal);panel(X,Y,.75,4.1,.44,pale,.38);}
      else {for(const k of [-1,1])mast(X+k*2.8,-2.7,9,.52,brass);part('fin',X,Y+.6,0,4.6,6.0,4.4,pale,0,j*.8,-.29);solid(X,9.2,0,7,.44,6.8,0xa9ad9e);}}
  }else if(type==='carapace'){
    for(const k of [-1,1])for(let j=0;j<5;j++){const X=k*(13-j*.9),Z=(j-2)*5.1,H=15+j*2.6;
      foot(X,Z,6.5,5.6);mast(X,Z,H*.49,2.5,dark);
      part('fin',X-k*1.6,H*.60,Z,6.6,H*.85,5.6,0x836c88,.11,Math.PI*.13*j,k*.44);
      part('plate',X-k*3.2,H*.86,Z,3.6,H*.35,2.6,0xb7a2b4,-.1,.1*j,k*.89);}
  }
  return true;
}

