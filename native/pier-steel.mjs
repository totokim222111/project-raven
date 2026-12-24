// Steelwork the outer harbour shares: the berth sign, the portal frame, the tuning ring and the moored hull.
// Everything is drawn with the quay's own plates, so the collision survey and the lamp chart read it as it stands.
const black=0x151d2b,iron=0x344052,steel=0x728899,pale=0xacc1c9,hazard=0xc86d2e,lead=0x5d2a22;
const warm=0xffd6a0,alarm=0xff5a2c,footing=0x626d73,PI=Math.PI;

// The berth number over the road. A recessed case in a steel frame on two laced columns.
export function berthSign(b,l,z,c,low){
  const y=14;
  b.box(0,y,z,31,3.3,1,black);
  for(const s of [-1,1]){
    b.box(0,y+s*1.79,z+.06,31.7,.3,1.5,steel);
    b.box(s*15.68,y,z+.06,.36,3.88,1.5,steel);
  }
  b.box(0,y+2.05,z+.84,32,.13,1.55,iron);
  for(const x of low?[-9,0,9]:[-12,-6,0,6,12]){
    b.box(x,y-2.05,z+.12,1.7,.24,.78,iron);
    b.box(x,y-2.19,z+.12,1.32,.07,.5,warm,3.4);
    l.add(x,y-2.36,z+.2,warm,3.1,1.5);
  }
  for(const e of [-1,1]){
    const x=e*14.6;
    b.box(x,.5,z,3.4,1,3.6,iron,0,0,0,.86);
    b.box(x,1.1,z,2.5,.22,2.7,steel);
    b.box(x,6.9,z,1.02,11.4,.22,iron);
    for(const u of [-1,1])for(const v of [-1,1])b.box(x+u*.64,6.7,z+v*.54,.27,11.1,.27,steel);
    b.box(x,12,z,1.95,.44,1.75,steel);
    b.box(x,1.92,z,1.66,.66,1.46,hazard);
    b.beam(x-e*.6,9.5,z,x-e*3.5,12.2,z,.34,steel);
    b.tube(x,16.6,z,.1,1.3,steel,6);
    b.box(x,17.4,z,.36,.42,.36,alarm,6);
    l.add(x,17.4,z,alarm,2.6,2.6,true);
    if(low)continue;
    // Battens and lacing on all four faces, bolted down through the base plate.
    const bays=7,foot=2.5,rise=1.32;
    for(let i=0;i<=bays;i++){
      const h=foot+i*rise;
      for(const v of [-1,1]){
        b.box(x,h,z+v*.56,1.02,.12,.08,steel);
        b.box(x+v*.66,h,z,.08,.12,.82,steel);
        if(i===bays)continue;
        const d=(i%2?1:-1)*v;
        b.beam(x-d*.5,h,z+v*.57,x+d*.5,h+rise,z+v*.57,.1,steel);
        b.beam(x+v*.67,h,z-d*.42,x+v*.67,h+rise,z+d*.42,.09,iron);
      }
    }
    for(const u of [-1,1])for(const v of [-1,1])b.tube(x+u*1.02,1.34,z+v*1.12,.11,.3,pale,6);
    b.tube(x+e*.92,6.8,z-.24,.1,10.9,black,6);
    b.tube(x+e*.92,6.8,z+.08,.07,10.9,hazard,6);
    for(let i=0;i<5;i++)b.box(x+e*.9,2.9+i*2.05,z-.08,.32,.1,.62,iron);
    b.box(x,3.6,z+.82,1.02,1.5,.44,iron);
    b.box(x,3.6,z+1.06,.82,1.26,.05,black);
    b.box(x+.24,4.05,z+1.1,.2,.1,.04,c,3);
    for(const v of [-.26,.26])b.box(x-e*.98,7.2,z+v,.06,10,.06,pale);
    for(let i=0;i<18;i++)b.box(x-e*.98,2.6+i*.54,z,.05,.05,.52,pale);
  }
  if(low)return;
  // Lamp modules, the service walk behind the case and an aerial wire between the two masts.
  for(let i=-4;i<=4;i++)b.box(i*3.1,y,z+.5,.08,3.24,.05,iron);
  b.box(0,12.36,z-1.36,30.2,.13,1.36,steel);
  for(let i=0;i<=10;i++)b.box(-15+i*3,12.98,z-1.98,.07,1.12,.07,steel);
  for(const h of [12.98,13.54])b.box(0,h,z-1.98,30.1,.07,.07,steel);
  for(let i=0;i<10;i++)b.beam(-15+i*3,i%2?15.6:12.5,z-.62,-12+i*3,i%2?12.5:15.6,z-.62,.14,steel);
  b.line(-14.6,17,z,14.6,17,z,.05,.5,black,14);
  b.tube(9.4,17.05,z,.06,1.7,steel,5);b.box(9.4,17.8,z,1.1,.06,.06,pale);
  b.box(-6.8,16.46,z+.7,.5,.5,1.1,iron);b.box(-6.8,16.46,z+1.28,.34,.34,.06,black);
}

// A portal frame across the fairway: boxed legs with collars, a knee on each side and a trussed crosshead.
export function portal(b,l,x,z,width,height,c,low){
  for(const e of [-1,1]){
    const foot=x+e*width/2;
    b.box(foot,height/2,z,5,height,6,iron);
    b.box(foot,4,z,9,8,9,footing,0,0,0,.65);
    b.box(foot,height*.62,z+3.15,1,height*.56,.42,c,2.65);
    b.beam(foot,height-16,z,x+e*(width/2-16),height,z,2.8,steel);
    b.box(foot,height+3,z,7,4,7,hazard);
    b.box(foot,8.3,z,6.1,.55,7.1,hazard);
    const rings=low?2:Math.max(3,Math.round(height/8));
    for(let i=1;i<=rings;i++)b.box(foot,8.3+(height-12)*i/(rings+.4),z,5.8,.46,6.8,steel);
    b.box(foot,height+5.7,z,.6,1.3,.6,alarm,6);
    l?.add(foot,height+5.9,z,alarm,4.2,4.2,true);
    if(low)continue;
    for(const v of [-1,1]){
      const face=z+v*3.04;
      b.box(foot,height*.62,face,3.7,height*.6,.14,black);
      for(const u of [-1,1]){
        b.box(foot+u*2.42,height*.5+3.6,z+v*2.92,.42,height-9.6,.42,steel);
        for(let i=0;i<rings*2;i++){
          const h=10+(height-17)*i/(rings*2),up=(height-17)/(rings*2);
          b.beam(foot+u*(i%2?.8:2.1),h,face+v*.1,foot+u*(i%2?2.1:.8),h+up,face+v*.1,.2,steel);
        }
      }
    }
    b.tube(foot+e*2.86,height*.5+2,z-1.7,.26,height-5,black,8);
    b.tube(foot+e*2.86,height*.5+2,z-1.02,.16,height-5,hazard,6);
    for(let i=0;i<rings;i++)b.box(foot+e*2.8,11+i*(height-14)/rings,z-1.4,.7,.3,1.5,iron);
    // Work light on the shaft, throwing down on the footing.
    b.box(foot-e*3.1,12.6,z+1.4,1.6,.4,1.7,iron);b.box(foot-e*3.1,12.36,z+1.4,1.2,.1,1.3,warm,3.6);
    l?.add(foot-e*3.1,12.1,z+1.4,warm,4.6,2.4);
  }
  b.box(x,height,z,width+8,4,7,black);
  b.box(x,height-.8,z+3.65,width-6,.36,.42,c,3.2);
  for(let i=-4;i<=4;i++)b.box(x+i*width*.093,height+2.6,z,3,.93,5.8,steel);
  // The lower chord hangs between the knees.
  const span=width-23.2,chord=height-4.4;
  if(span>6){
    const bays=2*Math.max(2,Math.round(span/(low?16:9.4))),step=span/bays;
    b.box(x,chord,z,span,.62,1.5,iron);
    for(let i=0;i<bays;i++){
      const a=x-span/2+i*step;
      b.beam(a,i%2?height-2:chord,z,a+step,i%2?chord:height-2,z,.42,steel);
    }
  }
  if(low)return;
  for(const s of [-1,1]){
    b.box(x,height+1.96,z+s*3.36,width+7,.16,.3,steel);
    b.box(x,height-1.94,z+s*3.36,width-6,.2,.36,steel);
    for(let i=0;i<=Math.round(width/6);i++)b.box(x-width/2+i*width/Math.round(width/6),height,z+s*3.54,.36,3.7,.16,iron);
    b.box(x,height+3.2,z+s*3.3,width-8,.1,.1,pale);
    for(let i=0;i<=Math.round(width/8);i++)b.box(x-(width-8)/2+i*(width-8)/Math.round(width/8),height+2.62,z+s*3.3,.1,1.24,.1,pale);
  }
  const lamps=Math.max(2,Math.round((width-20)/18));
  for(let i=0;i<lamps;i++){
    const a=x+(i-(lamps-1)/2)*(width-16)/lamps;
    b.box(a,height-2.3,z+2.1,2.3,.5,1.3,iron);b.box(a,height-2.6,z+2.1,1.8,.1,.9,warm,3.6);
    l?.add(a,height-2.9,z+2.1,warm,4.6,2.2);
    b.line(a-6,height-2.1,z-2.7,a+6,height-2.1,z-2.7,.16,.9,black,8);
  }
}

// A segmented accelerator ring standing on edge. Collars close the joints; the lit track sits on brackets inside.
export function tuningRing(b,x,y,z,r,c,low){
  const count=low?24:44,da=2*PI/count;
  for(let i=0;i<count;i++){
    const a=i*da,co=Math.cos(a),si=Math.sin(a);
    const along=(d,w,depth,t,mode=0,dz=0)=>b.beam(x+d*co,y+d*si,z+dz,x+d*Math.cos(a+da),y+d*Math.sin(a+da),z+dz,w,t,mode,depth);
    const across=(d0,d1,w,depth,t,mode=0,dz=0)=>b.beam(x+d0*co,y+d0*si,z+dz,x+d1*co,y+d1*si,z+dz,w,t,mode,depth);
    along(r,3,5.8,i%4?iron:pale);
    if(i%6!==0)along(r-2.1,.46,2.4,c,3.6);
    if(i%4===0){
      across(r,r+5,1.8,1.8,steel);
      across(r+3.9,r+5.2,2.7,2.7,hazard);
    }
    if(low){if(i%2===0)across(r-1.72,r+1.72,1.1,6.4,steel);continue;}
    across(r-1.74,r+1.74,1.05,6.4,steel);
    for(const s of [-1,1]){
      along(r+.62,.72,.2,black,0,s*2.94);
      if(i%3)along(r-.62,.14,.16,c,1.7,s*2.96);
      if(i%4===0)across(r+1.4,r+4.4,.5,.5,iron,0,s*1.7);
    }
    along(r+1.72,.46,.46,black,0,-1.9);
    along(r+1.68,.26,.26,hazard,0,-1.2);
    if(i%6!==0){
      const m=a+da*.5;
      b.beam(x+(r-2.3)*Math.cos(m),y+(r-2.3)*Math.sin(m),z,x+(r-1.4)*Math.cos(m),y+(r-1.4)*Math.sin(m),z,.42,steel,0,3.1);
    }
  }
}

// A vessel moored parallel to the quay, bow toward the open water.
export function mooredHull(b,l,x,z,h,c,low){
  const shore=-Math.sign(x)||1,beam=t=>10.5*(1+.19*t);
  // .75: ship's plating, see steelWork in quay-skin.mjs.
  b.box(x,h*.5-2,z,21,h,112,iron,.75,0,0,1.19);
  b.box(x,h-1.35,z,25,1.4,116,pale);
  b.box(x,1.1,z,22.2,3.6,112.4,lead,.75);
  b.box(x,3.06,z,22.4,.34,112.6,pale);
  b.box(x,h*.62-2,z,2*beam(.62)+.7,.8,113,black);
  // Bow plates close to a stem, under a short foredeck with its own bulwark.
  for(const s of [-1,1]){
    b.box(x+s*5.45,h*.5-2,z+62.5,17.4,h,1.1,iron,.75,Math.atan2(13,s*10.9));
    // The bulwark laps the plate below it and rises toward the stem.
    b.beam(x+s*11.7,h-1.5,z+56.4,x,h-.7,z+70.2,2.7,pale,0,.5);
    b.box(x+s*5.6,1.1,z+62.65,17.8,3.6,1.3,lead,0,Math.atan2(13.3,s*11.2));
  }
  b.face(x,h-1.3,z+63.4,-23.6,0,0,0,0,13,steel,0,.06);
  b.box(x,h+5,z-17,16,12,36,steel,.75);
  b.box(x,h+14,z-14,20,6,18,black);
  b.box(x,h+14,z-4.8,18,1.3,.75,c,2.8);
  b.box(x,h+17.3,z-14,21.4,.6,19.6,steel);
  b.tube(x,h+27,z-14,1.1,20,iron,8);
  b.box(x,h+31,z-14,9.4,.42,.7,steel);b.box(x,h+34.4,z-14,5.6,.32,.5,steel);
  b.box(x,h+28.4,z-12.5,6.4,.9,.5,pale);
  b.box(x,h+37.6,z-14,.8,1.1,.8,alarm,6);l?.add(x,h+37.8,z-14,alarm,4.6,4.6,true);
  b.tube(x,h+14.6,z-31,3.1,8.4,iron,low?8:16,0,2.7);
  b.tube(x,h+16.2,z-31,3.08,1.7,hazard,low?8:16,0,2.92);
  for(let k=0;k<8;k++)b.box(x,h,z+8+5*k,15,.72,4.1,k%2?iron:steel);
  for(const s of [-1,1]){
    b.box(x+s*10.1,h+14.7,z-12,.2,1.1,13,c,2.2);
    if(low)b.box(x+s*8.08,h+7.2,z-17,.2,.8,31,warm,1.5);
    // Deck cranes, topped up to seaward and hooked over the hatches.
    const at=z+(s<0?18:36);
    b.tube(x+s*8.4,h+4.4,at,.9,9.6,steel,low?6:10);
    b.box(x+s*8.4,h+9.7,at,2.6,1.8,2.6,hazard);
    b.beam(x+s*8.4,h+9.6,at,x-s*5,h+17,at+4,.8,hazard);
  }
  if(low)return;
  for(const s of [-1,1]){
    for(let i=0;i<9;i++)for(const row of [3.4,7.2]){
      if((i*5+row*10+s*3|0)%7===0)continue;
      b.box(x+s*8.08,h+row,z-32+i*3.7,.18,.9,1.7,warm,1.9);
    }
    b.box(x+s*9.6,h+4.2,z-20,2.2,1.9,8.4,hazard);b.box(x+s*9.6,h+5.3,z-20,1.7,.5,8,pale);
    for(const q of [-3,3])b.beam(x+s*8,h+7.2,z-20+q,x+s*10.2,h+5.4,z-20+q,.26,steel);
    for(const t of [.5,1.1])b.box(x+s*12.3,h-.65+t,z,.1,.1,113,pale);
    for(let i=0;i<=28;i++)b.box(x+s*12.3,h-.1,z-56+i*4,.12,1.2,.12,pale);
    b.line(x-s*5,h+17,z+(s<0?22:40),x-s*5,h+.6,z+(s<0?22:40),.1,0,black,1);
    b.line(x,h+37,z-14,x+s*11.6,h,z-46,.12,1.4,black,10);
    b.beam(x+s*5.4,h+22,z-31,x+s*2.6,h+18.4,z-31,.3,steel);
  }
  b.line(x,h+37,z-14,x,h+.4,z+68,.13,2.6,black,14);
  for(let i=0;i<8;i++){
    b.box(x,h+.42,z+8+5*i,15.3,.12,.34,hazard);
    b.box(x,h+.42,z+6.4+5*i,15.3,.1,.16,black);
  }
  // Portholes and overboard scuppers on the side the quay can see.
  const row=h*.68,half=beam((row+2)/h);
  for(let i=0;i<17;i++){
    if(i%5===3)continue;
    b.box(x+shore*half,row,z-50+i*6.1,.4,.62,.62,warm,1.7);
  }
  for(let i=0;i<9;i++)b.box(x+shore*(half-.1),h*.8,z-46+i*11.2,.5,.8,2.4,black);
  b.box(x+shore*(beam(.8)-.1),h*.72-.4,z+50,1,2.6,2.2,black);
}
