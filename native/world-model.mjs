// 제파 · 월드 모델 구체 (chapter 16). The big sister of the machine in chapter 21: the same worn ivory shell and the same
// dark mosaic dome split by one amber slit, grown to the size of a building. The ball pitches in a cradle, the cradle
// hangs in two gimbal rings, and the outer ring carries four phased arrays.
// The rules own the size: what is drawn as the ball is the sphere a round can hit, `reach` across its radius.
// One opaque draw for the whole machine (joints are a small matrix table), one for the dome, one for its glow.
import * as T from 'three';
import {placeShader,placeUniforms} from '../render/place-light.mjs';
import {hushSeconds} from './boss-hush.mjs';
import {Foundry,add,dir,dot,cross,sub,unit,noise} from './foundry.mjs';

const R=11,{PI,sin,cos,abs,min,max,hypot}=Math,TAU=2*PI,deg=PI/180;
const joint={ball:0,inner:1,outer:2,brow:3,jaw:4,cradle:5,moon:6};
const frame=2,steel=3,ivory=4,slate=5,lamp=6,soot=8,beacon=9,alloy=10,furnace=11,ochre=12,cells=13,pupil=14;
// ---- the drawing ----
function forge(low){
  const f=new Foundry(low,joint),fine=!low;
  f.on('ball',()=>{
    // Dark machinery under the armour. It shows in every gap.
    const n=low?16:28;
    for(let t=36;t<150;t+=low?28.5:19)f.lathe([0,0,0],[0,0,1],[[10.25*sin(t*deg),-10.25*cos(t*deg)],[10.25*sin((t+(low?28.5:19))*deg),-10.25*cos((t+(low?28.5:19))*deg)]].reverse(),n,slate,{cell:'works',repeat:low?8:14,open:.36});
    // The housing of the dome: a stepped barrel, sixteen wedge blocks and a lamp in every fourth gap.
    f.lathe([0,0,0],[0,0,-1],[[7.55,8.0],[7.55,9.15],[7.0,9.7],[6.35,10.15],[5.95,10.55],[5.55,10.55],[5.4,10.2],[5.4,9.5],[5.75,9.35],[5.75,8.6],[5.5,8.45],[5.5,7.6]],low?24:48,
      [steel,frame,steel,steel,alloy,alloy,frame,soot,frame,soot,frame],{cell:['clean','grille','plate','hatch','tread','clean','tread','tread','clean','tread','clean'],repeat:12,open:[1,.9,1,1,1,.9,.6,.45,.4,.35,.3]});
    if(fine)for(let k=0;k<24;k++){
      const a=(k*15+7.5)*deg,c=cos(a),q=sin(a),n=unit([c*.53,q*.53,-.85]);
      f.lathe(add([c*6.62,q*6.62,-9.96],n,-.03),n,[[.17,0],[.17,.13],[.11,.17],[0,.17]],6,alloy,{repeat:1});
    }
    for(let k=0;k<16;k++){
      const a=k*22.5+11.25,gate=k%4===3;
      f.plate(39.4,47.4,a-9.6,a+9.6,{r:11.3,deep:2.1,cut:.2,nip:.22,coat:gate?ochre:slate,cell:gate?'clean':k%3?'hatch':'grille'});
      if(k%2)f.plate(41.2,45.6,a+10.4,a+12.1,{r:10.9,deep:.8,cut:.05,nip:.1,coat:lamp,open:1,mark:k*.11});
      if(fine){const d=dir(37.2*deg,(a+11.25)*deg);f.lathe(d.map(v=>v*10.6),d,[[0,.42],[.26,.42],[.3,.36],[.3,0]].reverse(),8,alloy,{repeat:1});}
    }
    // Two courses of ivory in front of the waist, two behind it. Every plate stands at its own height.
    const course=(t0,t1,n,shift,seed,o={})=>{
      for(let k=0;k<n;k++){
        const pitch=360/n,a=shift+k*pitch,h=noise(seed+k*3.7),gap=.075/(R*sin((t0+t1)/2*deg))/deg;
        // The trunnions come out at 90 and 270.
        const near=abs(((a+pitch/2+90)%180)-90);
        if(o.gate&&abs(near-90)<o.gate)continue;
        const r=R-.02-.26*Math.floor(h*3)/2,pick=noise(seed*1.7+k*9.1);
        const split=o.split&&pick>.52,coat=pick>.86?slate:pick<.07?ochre:ivory;
        const cell=pick>.7?'hatch':pick<.16?'grille':'plate';
        const mark=o.marks?.[k]??-1;
        if(split&&mark<0){
          const m=t0+(t1-t0)*(.36+.3*h);
          f.plate(t0,m-.3,a+gap,a+pitch-gap,{r,coat,cell});
          f.plate(m+.3,t1,a+gap,a+pitch-gap,{r:r-.12,coat:pick>.8?slate:ivory,cell:h>.5?'hatch':'plate'});
        }else f.plate(t0,t1,a+gap,a+pitch-gap,{r,coat:mark<0?coat:ivory,cell:mark<0?cell:'clean',mark,at:[.5,.5,.74]});
        // A second skin over some of them, bolted on after the first winter.
        if(fine&&pick>.07&&pick<.30&&mark<0)for(const s of [.24,.62])f.plate(t0+(t1-t0)*.10,t1-(t1-t0)*.10,a+pitch*s,a+pitch*(s+.13),{r:r+.15,deep:.3,cut:.07,nip:.3,coat:h>.5?slate:steel,cell:'clean'});
        if(fine&&pick>.30&&pick<.52&&mark<0)f.plate(t0+(t1-t0)*.22,t1-(t1-t0)*.2,a+pitch*.2,a+pitch*.78,{r:r+.24,deep:.4,cut:.1,nip:.24,coat:pick>.45?slate:ivory,cell:'hatch'});
      }
    };
    course(48.4,61.6,14,0,2.3);
    course(62.5,83.4,12,15,5.1,{split:true,gate:20,marks:{1:0,9:0,4:4}});
    course(97,118.5,12,0,8.9,{split:true,gate:20,marks:{0:5,7:5}});
    course(119.4,136,10,18,13.7);
    // The waist: two proud rails and a lit trench between them.
    for(const [a,b] of [[84.1,86.2],[94,96.1]])f.lathe([0,0,0],[0,0,1],[[9.6*sin(a*deg),-9.6*cos(a*deg)],[11.12*sin(a*deg),-11.12*cos(a*deg)],[11.12*sin(b*deg),-11.12*cos(b*deg)],[9.6*sin(b*deg),-9.6*cos(b*deg)]],low?28:60,[frame,steel,frame],{cell:['clean','clean','clean'],repeat:12,open:[.4,1,.4]});
    f.lathe([0,0,0],[0,0,1],[[10.05,-.72],[10.05,.72]],low?24:48,soot,{cell:'tread',repeat:16,open:.42});
    for(let k=0;k<(low?20:40);k++){const a=(k+.5)*(low?18:9);if(abs(abs(((a+90)%180)-90)-90)<16)continue;const d=dir(90*deg,a*deg);
      f.block(d.map(v=>v*10.12),[.52,.14,.16],k%5?soot:lamp,{basis:[unit(cross(d,[0,0,1])),[0,0,1],d],extra:k*.05,cut:.03});}
    // Stern: a ring of wedges and two bells, as on the smaller machine.
    for(let k=0;k<10;k++)f.plate(137.2,150,k*36+1.5,k*36+34.5,{r:10.7,deep:1.6,cut:.18,nip:.2,coat:k%5===2?ochre:k%2?slate:steel,cell:k%2?'hatch':'grille'});
    f.lathe([0,0,0],[0,0,1],[[5.5,8.2],[5.5,9.5],[4.9,10.1],[0,10.3]],low?18:36,[frame,steel,frame],{cell:['tread','plate','works'],repeat:8,open:[.5,1,.75]});
    for(const s of [-1,1])f.lathe([s*2.55,.35,9.2],[s*.10,0,1],[[1.5,0],[1.85,.5],[1.85,1.1],[2.2,1.35],[2.35,2.9],[2.12,3.0],[1.85,1.7],[1.15,.95],[0,.8]],low?14:28,
      [frame,steel,alloy,steel,alloy,soot,furnace,furnace],{cell:['clean','tread','clean','tread','clean','tread','bore','bore'],repeat:4,open:[.6,1,1,1,1,.6,.8,1]});
    // Three caps and a mast stand on the crown.
    for(const [t,a,r] of [[92,0,1.75],[70,-21,1.2],[70,21,1.2],[116,16,1.05]]){
      const d=dir(t*deg,a*deg);
      f.lathe(d.map(v=>v*10.6),d,[[r*1.18,0],[r*1.18,.5],[r,.62],[r,1.05],[r*.72,1.25],[r*.3,1.3],[0,1.3]],low?10:20,[steel,alloy,frame,steel,frame,lamp],{cell:['tread','clean','grille','clean','bore','clean'],repeat:5,extra:t*.01});
    }
    for(const [x,z,h,r] of [[.7,1.9,5.2,.15],[-.8,2.3,3.7,.11],[.1,2.7,2.5,.09]]){
      f.rod([x,10.2,z],[x,10.9+h*.45,z],r*1.7,frame,{n:8});f.rod([x,10.9+h*.45,z],[x*1.05,10.9+h,z],r,steel,{n:6,tip:r*.5});
      f.lathe([x*1.05,10.9+h,z],[0,1,0],[[0,0],[.17,.05],[.17,.3],[0,.36]],6,beacon,{repeat:1,extra:h*.13});
    }
    if(fine){
      // Two conduits a side, clamped over the shoulders, and the crew deck on the crown. A rail is a metre high.
      for(const s of [-1,1])for(const [a,k] of [[52,0],[118,1]]){
        const on=(t,r,w=0)=>dir(t*deg,s*(a+w)*deg).map(v=>v*r);
        f.hose([on(46,10.2),on(49,11.5),on(56,11.62,1.5),on(66,11.6,-1),on(75,11.55,.6),on(82,11.3),on(85,10.3)],.24,k?frame:steel);
        f.hose([on(46,10.2,3.4),on(49,11.4,3.2),on(56,11.5,4.2),on(66,11.46,2.2),on(75,11.4,3.4),on(82,11.2,3),on(85,10.2,3)],.15,frame);
        for(const t of [54,71]){const d=dir(t*deg,s*(a+2)*deg),v=unit(sub(dir((t+1)*deg,s*(a+2)*deg),d));f.block(d.map(q=>q*11.42),[1.35,.3,.62],alloy,{basis:[cross(v,d),v,d],cut:.05});}
      }
      const y=11.36,x1=2.75,z0=-2.55,z1=3.5;
      f.block([0,y,(z0+z1)/2],[x1*2,.14,z1-z0],steel,{cell:'tread',cut:.03});
      for(const [x,z] of [[-2.2,-1.9],[2.2,-1.9],[-2.2,2.8],[2.2,2.8]])f.rod([x*.8,9.9,z*.8],[x,y,z],.13,frame,{n:5});
      for(const h of [.2,.38]){
        for(const x of [-x1,x1])f.block([x,y+h,(z0+z1)/2],[.035,.035,z1-z0],alloy,{cut:.005});
        for(const z of [z0,z1])f.block([0,y+h,z],[x1*2,.035,.035],alloy,{cut:.005});
      }
      for(let k=0;k<=5;k++)for(const x of [-x1,x1])f.block([x,y+.2,z0+(z1-z0)*k/5],[.045,.4,.045],alloy,{cut:.005});
      for(let k=1;k<5;k++)for(const z of [z0,z1])f.block([-x1+x1*2*k/5,y+.2,z],[.045,.4,.045],alloy,{cut:.005});
      // Cable runs and junction boxes in the front gaps: the parts a crew would touch.
      for(const [t,a] of [[54,38],[57,-64],[72,-32],[66,142],[74,214],[108,48],[104,-46],[126,8],[112,196]]){
        const d=dir(t*deg,a*deg),e=dir((t+1)*deg,a*deg),v=unit(sub(e,d)),u=cross(v,d);
        f.block(d.map(q=>q*11.12),[.95,.62,.4],steel,{basis:[u,v,d],cell:'grille',cut:.06});
        f.block(add(d.map(q=>q*11.12),u,.82),[.34,.44,.3],frame,{basis:[u,v,d],cut:.04});
        f.block(add(d.map(q=>q*11.36),u,-.22),[.18,.1,.08],lamp,{basis:[u,v,d],cut:.02,extra:t*.07});
      }
    }
  });
  // The brows: two heavy shutters over the dome. Closed they leave the slit a sliver, open they frame it.
  for(const [name,s] of [['brow',1],['jaw',-1]])f.on(name,()=>{
    const e=(a,b)=>s>0?[a,b]:[-b,-a],put=(e0,e1,b0,b1,o)=>f.plate(...e(e0,e1),b0,b1,{lid:true,r:13,deep:.72,...o});
    put(1.1,6.6,-33,33,{r:12.92,coat:slate,cell:'clean',nip:.3});
    [[-35,-12.4],[-12,12],[12.4,35]].forEach(([a,b],k)=>put(7,20,a,b,{coat:ivory,cell:k===1?'plate':'hatch',nip:.10}));
    [[-33,-.2],[.2,33]].forEach(([a,b],k)=>put(20.4,31,a,b,{r:12.86,coat:s>0===!k?slate:ivory,cell:k?'grille':'hatch',nip:.12}));
    if(fine)for(const b of [-24,24])put(10.4,16.6,b-6.4,b+6.4,{r:13.2,deep:.3,cut:.08,nip:.2,coat:slate,cell:'grille'});
    if(fine)put(3,4.7,-20,20,{r:13.0,deep:.2,cut:.03,nip:.1,coat:soot,cell:'tread'});
    // Its arms run back to a collar on the trunnion. The two collars sit side by side.
    for(const x of [-1,1]){
      put(9,17.5,x>0?35.6:-74,x>0?74:-35.6,{r:12.8,deep:.5,cut:.1,nip:.12,coat:steel,cell:'grille'});
      const at=s>0?12.05:11.5;
      f.lathe([x*at,0,0],[x,0,0],[[3.06,0],[3.72,.06],[3.72,.40],[3.06,.46]],low?14:32,[steel,alloy,steel],{cell:['clean','tread','clean'],repeat:8});
    }
  });
  f.on('cradle',()=>{
    // The fork that carries the ball, the trunnions, and the field coils under it.
    for(let k=0;k<7;k++)f.arc(11.75,12.85,2.3,-166+k*21.8,-166+k*21.8+20.4,k%3===1?slate:ivory,{cell:k%2?'hatch':'plate',side:'plate'});
    f.arc(11.9,12.6,1.5,-174,-6,frame,{cell:'works',open:.4,side:'works'});
    for(const s of [-1,1]){
      f.lathe([s*10.4,0,0],[s,0,0],[[2.95,0],[2.95,.7],[2.7,.95],[2.7,1.9],[2.35,2.2],[1.55,2.2],[1.5,2.55],[.95,2.7],[0,2.7]],low?16:32,[steel,alloy,ivory,steel,frame,alloy,steel,frame],{cell:['tread','clean','plate','clean','works','clean','bore','bore'],repeat:6});
      if(fine)for(let k=0;k<8;k++){const a=k*45*deg;f.rod([s*12.5,1.98*cos(a),1.98*sin(a)],[s*12.86,1.98*cos(a),1.98*sin(a)],.2,alloy,{n:6});}
      for(const z of [-1,1])f.block([s*11.95,-2.9,z*.95],[1.5,2.6,.5],frame,{cell:'works',cut:.08});
      for(let k=0;k<3;k++)f.block([s*12.90,-3.1-k*.52,0],[.12,.2,1.15],lamp,{cut:.03,extra:.2+k*.3});
    }
    const n=8;
    for(let k=0;k<n;k++){
      const a=k*45+22.5,c=cos(a*deg),q=sin(a*deg),b=[[-q,0,c],[0,1,0],[c,0,q]];
      f.block([c*6.6,-12.1,q*6.6],[4.3,1.5,1.9],k%4===1?ochre:k%2?slate:ivory,{basis:b,cut:.16,cell:k%2?'hatch':'plate',face:{2:{coat:frame,cell:'bore',open:.7}}});
      f.block([c*6.6,-12.9,q*6.6],[3.1,.16,.72],lamp,{basis:b,cut:.04,extra:-2-k});
      if(fine)f.block([c*7.62,-12.1,q*7.62],[1.5,.7,.24],frame,{basis:b,cell:'grille',cut:.04});
      f.rod([c*5.2,-11.7,q*5.2],[c*3.4,-10.9,q*.8],.28,steel,{n:6});
    }
    f.lathe([0,-13.2,0],[0,1,0],[[0,0],[1.6,.2],[2.3,1.0],[2.3,1.9],[1.6,2.3]],low?12:24,[furnace,steel,slate,frame],{cell:['bore','tread','hatch','clean'],repeat:6});
  });
  const ringed=(name,r0,r1,w,count,draw)=>f.on(name,()=>{
    const pitch=360/count;
    f.arc(r0+.26,r1-.26,w*.55,0,360,frame,{cell:'works',side:'works',open:.42,ends:false,n:low?28:64,cut:.05});
    for(let k=0;k<count;k++){
      const h=noise(count*3.1+k*5.3);
      f.arc(r0+(h>.6?.12:0),r1-(h<.3?.14:0),w,k*pitch+pitch*.055,(k+1)*pitch-pitch*.055,k%9===4&&count>14?ochre:h>.55?slate:h<.2?steel:ivory,{cell:h>.5?'hatch':h<.2?'grille':'plate',side:h>.4?'plate':'hatch'});
      // A joint: dark steel, and on every other one a thin light across the outer face.
      f.arc(r0+.18,r1-.16,w*.84,(k+1)*pitch-pitch*.05,(k+1)*pitch+pitch*.05,frame,{ends:false,n:1,cut:.05,cell:'tread',open:.6});
      if(k%2)f.arc(r1-.2,r1-.06,w*.62,(k+1)*pitch-.42,(k+1)*pitch+.42,lamp,{ends:false,n:1,extra:k*.09,cut:.02,cell:'clean'});
    }
    if(fine)for(const s of [-1,1])f.arc(r1-.05,r1+.11,.2,0,360,alloy,{ends:false,n:96,cut:.03,cell:'clean',z:s*w*.30});
    draw();
  });
  ringed('inner',13.45,14.7,1.95,14,()=>{
    for(const s of [-1,1]){
      f.lathe([s*13.0,0,0],[s,0,0],[[1.25,-.4],[1.25,.3],[1.7,.4],[1.7,2.0],[1.2,2.25],[0,2.25]],low?12:22,[alloy,frame,steel,frame,frame],{cell:['clean','clean','tread','clean','bore'],repeat:4});
      f.lathe([0,s*14.3,0],[0,s,0],[[1.5,-.9],[1.5,.6],[.8,.75],[.8,1.9]],low?10:20,[steel,frame,alloy],{cell:['tread','clean','clean'],repeat:4});
    }
    // Lamp pods on short arms, the same ones the smaller machine holds out from its shoulders.
    for(const a of [34,146,214,326]){
      const c=cos(a*deg),q=sin(a*deg),out=[c,q,0],along=[-q,c,0],up=[0,0,1];
      for(const s of [-1,1]){
        const root=add(out.map(v=>v*14.1),up,s*.9),tip=add(out.map(v=>v*14.5),up,s*2.7);
        f.rod(root,tip,.2,steel,{n:6});
        f.block(add(tip,up,s*.35),[2.5,.62,1.15],steel,{basis:[along,up.map(v=>v*s),out],cut:.12,cell:'hatch'});
        f.block(add(add(tip,up,s*.35),out,.62),[1.9,.17,.1],lamp,{basis:[along,up,out],cut:.03,extra:a*.01});
      }
    }
  });
  ringed('outer',15.95,17.0,1.5,18,()=>{
    for(const s of [-1,1])f.block([0,s*16.4,0],[2.6,1.7,2.2],steel,{cut:.18,cell:'hatch'});
    [42,138,222,318].forEach((a,k)=>{
      const c=cos(a*deg),q=sin(a*deg),out=[c,q,0],along=[-q,c,0],up=[0,0,1],lean=unit(add(up,out,.34)),flat=unit(cross(along,lean));
      f.rod(out.map(v=>v*16.6),add(out.map(v=>v*18.6),up,.5),.34,steel,{n:8});
      f.block(add(out.map(v=>v*18.0),up,.35),[1.1,1.1,1.0],frame,{basis:[along,out,up],cell:'works',cut:.1});
      const at=add(out.map(v=>v*19.7),up,.85),basis=[along,flat,lean];
      f.block(at,[4.9,3.5,.34],frame,{basis,cut:.08,cell:'works',face:{5:{coat:cells,cell:'clean',extra:k+1},4:{coat:slate,cell:'grille'}}});
      // The frame of the panel, thicker at its corners.
      for(const s of [-1,1]){
        f.block(add(at,flat,s*1.82),[5.3,.36,.62],ivory,{basis,cut:.09,cell:'plate'});
        f.block(add(at,along,s*2.52),[.36,3.5,.62],slate,{basis,cut:.09,cell:'plate'});
        if(fine)for(const v of [-1,1])f.block(add(add(at,flat,s*1.82),along,v*2.5),[.66,.6,.78],steel,{basis,cut:.1});
        if(fine)f.block(add(add(at,flat,s*.75),lean,-.36),[4.4,.24,.42],steel,{basis,cut:.05});
      }
      f.block(add(add(at,flat,-1.82),lean,.36),[1.5,.13,.1],lamp,{basis,cut:.02,extra:k*.25});
    });
  });
  f.on('moon',()=>{
    // The small eye it sends round itself.
    f.lathe([0,0,0],[0,0,-1],[[.55,-1.0],[1.12,-.62],[1.3,0],[1.12,.62],[.86,.92],[.72,.92],[.68,.7],[0,.98]],low?10:20,[frame,ivory,ivory,steel,alloy,soot,pupil],{cell:['bore','plate','hatch','tread','clean','clean','clean'],repeat:5});
    for(const a of [0,120,240]){const c=cos(a*deg),q=sin(a*deg);
      f.block([c*1.75,q*1.75,.25],[.95,.16,.8],slate,{basis:[[c,q,0],[-q,c,0],[0,0,1]],cut:.04,cell:'hatch'});
      f.block([c*2.25,q*2.25,.25],[.1,.2,.62],lamp,{basis:[[c,q,0],[-q,c,0],[0,0,1]],cut:.03,extra:a*.01});}
  });
  return f.geometry();
}
// The dome: a cap of a smaller sphere, bulging out of its housing.
const dome={z:-3.7,r:7.0,edge:51.5};
function glass(low){
  const n=low?20:40,m=low?7:14,at=[],normal=[],index=[];
  for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){
    const d=dir(dome.edge*deg*j/m,i/n*TAU);
    normal.push(...d);at.push(d[0]*dome.r,d[1]*dome.r,d[2]*dome.r+dome.z);
    if(j&&i){const a=j*(n+1)+i,b=a-n-1;index.push(b-1,a-1,b,b,a-1,a);}
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(at,3));g.setAttribute('normal',new T.Float32BufferAttribute(normal,3));
  g.setIndex(index);g.boundingSphere=new T.Sphere(new T.Vector3(),14);
  return g;
}

// ---- stencils: the emblem it shares with its sister, the four signs of its instruments, its number ----
function stencils(emblems){
  const c=document.createElement('canvas');c.width=1024;c.height=512;
  const g=c.getContext('2d'),cell=(i,draw)=>{g.save();g.translate((i%4)*256+128,(i>>2)*256+128);g.strokeStyle=g.fillStyle='#fff';g.lineCap='butt';draw();g.restore();};
  if(emblems){const s=emblems.width/6;cell(0,()=>g.drawImage(emblems,5*s,s,s,s,-112,-112,224,224));}
  cell(1,()=>{g.lineWidth=11;g.beginPath();g.arc(0,0,66,0,TAU);g.stroke();for(let k=0;k<4;k++){g.rotate(PI/2);g.fillRect(-5,-104,10,66);}});
  cell(2,()=>{g.lineWidth=11;g.beginPath();g.moveTo(0,-84);g.lineTo(84,66);g.lineTo(-84,66);g.closePath();g.stroke();g.beginPath();g.arc(0,16,13,0,TAU);g.fill();});
  cell(3,()=>{g.fillRect(-78,-5,156,10);for(const s of [-1,1]){g.beginPath();g.moveTo(s*104,0);g.lineTo(s*66,-26);g.lineTo(s*66,26);g.fill();}});
  const font=(size,weight=800)=>{g.font=weight+' '+size+'px "Raven KR","Malgun Gothic",sans-serif';g.textAlign='center';g.textBaseline='middle';};
  cell(4,()=>{font(150);g.fillText('16',0,-28);g.fillRect(-98,64,196,9);font(25,700);g.fillText('WORLD-MODEL',0,97);});
  cell(5,()=>{font(66);g.fillText('JEPA',0,-52);font(27,700);g.fillText('극지 관측 구체',0,6);for(let k=0;k<7;k++){g.beginPath();g.moveTo(-98+k*28,48);g.lineTo(-84+k*28,48);g.lineTo(-98+k*28,84);g.lineTo(-112+k*28,84);g.fill();}});
  const t=new T.CanvasTexture(c);t.colorSpace=T.NoColorSpace;t.flipY=false;t.anisotropy=4;return t;
}

const vertex=/*glsl*/`
attribute vec4 info;attribute vec2 ink;
uniform mat4 joints[7];
varying vec3 at,facing,seat,seatN;varying vec2 st,dec;varying float open;
flat varying vec3 kind;
void main(){
  mat4 j=modelMatrix*joints[int(info.x+.5)];
  vec4 w=j*vec4(position,1.);
  at=w.xyz;facing=mat3(j)*normal;seat=position;seatN=normal;st=uv;dec=ink;open=info.z;kind=vec3(info.x,info.y,info.w);
  gl_Position=projectionMatrix*viewMatrix*w;
}`;
const shared=/*glsl*/`
uniform float clock,charge,struck,hurt,fade;uniform vec3 theme;
float dice(vec2 p){p=fract(p*vec2(.1031,.1130));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}
`;
const fragment=placeShader+shared+/*glsl*/`
uniform sampler2D trim,marks;
varying vec3 at,facing,seat,seatN;varying vec2 st,dec;varying float open;
flat varying vec3 kind;
void main(){
  vec3 toward=cameraPosition-at;float depth=length(toward);
  vec3 V=toward/max(depth,.01),g=normalize(facing),N=g,own=normalize(seatN);
  vec3 sheet=texture2D(trim,vec2(st.x,st.y*.5)).rgb;
  #ifndef PLACE_LITE
  {
    vec3 relief=texture2D(trim,vec2(st.x,st.y*.5+.5)).rgb*2.-1.;
    vec2 sx=dFdx(st),sy=dFdy(st);
    vec3 a=cross(dFdy(at),N),b=cross(N,dFdx(at)),tx=a*sx.x+b*sy.x,ty=a*sx.y+b*sy.y;
    float k=max(dot(tx,tx),dot(ty,ty));
    if(k>0.)N=normalize(N*max(.35,relief.z)+(tx*relief.x-ty*relief.y)*inversesqrt(k)*1.25);
  }
  #endif
  float id=kind.y,shade=sheet.r,wear=sheet.b,metal=.04,rough=.62,paint=0.,flare=0.;
  vec3 base;
  if(id<2.5){base=vec3(.040,.043,.048);metal=.55;rough=.52;}
  else if(id<3.5){base=vec3(.135,.138,.142);metal=.72;rough=.42;}
  else if(id<4.5){base=vec3(.300,.276,.226);paint=1.;}
  else if(id<5.5){base=vec3(.074,.080,.090);paint=1.;rough=.56;}
  else if(id<6.5){
    // A tube behind ribbed glass: hot along the middle, dim at its frame.
    vec2 q=fract(st*4.),e=min(q,1.-q);float rib=abs(fract(q.x*7.)-.5),fw=fwidth(q.x)*7.;
    base=theme;flare=kind.z<-1.?.35+2.6*pSat(.35+.65*sin(clock*2.2+kind.z*.785)+charge):1.5+.5*sin(clock*1.7+kind.z*21.)+charge*1.4;
    flare*=mix(.16,1.,smoothstep(.02,.36,e.y)*smoothstep(.0,.05,e.x))*mix(1.,mix(.42,1.,smoothstep(.02,.02+max(.13,fw),rib)),1.-smoothstep(.35,.9,fw));
  }
  else if(id<8.5){base=vec3(.020,.021,.023);metal=.2;rough=.82;}
  else if(id<9.5){base=vec3(1.,.13,.035);flare=5.*step(.82,fract(clock*.55+kind.z));}
  else if(id<10.5){base=vec3(.42,.40,.36);metal=.92;rough=.27;}
  else if(id<11.5){base=mix(vec3(.9,.26,.05),theme,.35);flare=.35+1.1*pow(1.-pSat(length(st-floor(st*4.)*.25-.125)*8.),1.5)+.8*charge;}
  else if(id<12.5){base=vec3(.285,.142,.030);paint=1.;}
  else if(id<13.5){base=vec3(.012,.014,.019);metal=.1;rough=.16;}
  else {base=theme;float w=.05+.13*charge;flare=.05+(3.4+2.*charge)*(1.-smoothstep(w,w+.05+fwidth(seat.x),abs(seat.x)))*smoothstep(.66,.5,abs(seat.y));}
  if(flare==0.){
    if(kind.z>-.5&&paint>0.&&dec.x>0.&&dec.x<1.&&dec.y>0.&&dec.y<1.){
      vec2 slot=vec2(mod(kind.z,4.),floor(kind.z*.25));
      float ink=texture2D(marks,(slot+dec)*vec2(.25,.5)).a;
      base=mix(base,vec3(.038,.040,.044),ink*(1.-smoothstep(.10,.34,wear))*.92);
    }
    base*=mix(1.,shade*shade,.95);
    float bloom=smoothstep(.04,.40,wear)*mix(.35,.86,paint),flake=smoothstep(.50,.66,wear)*mix(.3,.8,paint);
    base=mix(base,vec3(.150,.062,.024)*(.6+.7*shade),bloom);rough=mix(rough,.82,bloom);metal*=1.-.6*bloom;
    base=mix(base,vec3(.17,.172,.175),flake);metal=mix(metal,.78,flake);rough=mix(rough,.40,flake);
    if(id>12.5){
      // Phased array: hexagonal cells under dark glass, a few of them awake.
      vec2 q=(st-vec2(.5,.25))*vec2(4.)*vec2(9.,6.5),r=vec2(1.,1.7320508),h=r*.5,a=mod(q,r)-h,b=mod(q-h,r)-h,c=dot(a,a)<dot(b,b)?a:b;
      vec2 cell=q-c;vec2 e=abs(c);float rim=max(dot(e,vec2(.5,.8660254)),e.x),fw=fwidth(q.x)+.001;
      vec2 ab=(st-vec2(.5,.25))*4.,border=min(ab,1.-ab);float within=smoothstep(.0,.035,min(border.x,border.y));
      float line=smoothstep(.40-fw,.47,rim)*(1.-smoothstep(.25,.7,fw)),beat=dice(floor(cell*7.)+floor(clock*1.5+dice(cell)*9.));
      base=mix(base,vec3(.115,.105,.085),line);rough=mix(rough,.4,line);
      sheet.g=within*(1.-line)*(1.-smoothstep(.0,.42,rim)*.55)*(step(.95,beat)*.5+charge*step(.62,dice(floor(cell*5.)+floor(clock*4.)))*.75);
    }else sheet.g=0.;
    #ifndef PLACE_LITE
    if(placeOn>.5){
      float edge=placeEdge(facing,at);
      placeWeather(seat*.34+kind.x*3.1,own,open-.22,edge,mix(.75,1.2,paint),base,metal,rough);
      // Thaw water runs down the ball and leaves rust under every joint.
      float round_=atan(seat.x,-seat.z)*4.2,run=texture2D(placeGrain,vec2(round_*.31,seat.y*.030)).g*.62+texture2D(placeGrain,vec2(round_*.83,seat.y*.052)+.37).b*.38;
      float drip=smoothstep(.54,.76,run)*(1.-smoothstep(.55,.95,abs(own.y)))*paint*open;
      base=mix(base,vec3(.215,.088,.030)*(.55+.8*shade),drip*.62);rough=mix(rough,.85,drip*.5);
    }
    #endif
    // Snow keeps to what never turns over.
    if(kind.x<.5||kind.x>4.5&&kind.x<5.5||kind.x>2.5&&kind.x<3.5){
      float lie=own.y+.55*(dice(floor(seat.xz*1.7))-.5)*.3;
      #ifndef PLACE_LITE
        lie+=(texture2D(placeGrain,seat.xz*.115+.19).r-.5)*.95;
      #endif
      float snow=smoothstep(.58,.84,lie)*smoothstep(.25,.7,open);
      base=mix(base,vec3(.50,.54,.59),snow*.92);metal*=1.-snow;rough=mix(rough,.9,snow);
    }
  }else sheet.g=0.;
  vec3 rgb;
  if(flare>0.)rgb=base*flare;
  else{
    rgb=placeRadiance(at,g,N,V,base,metal,rough,open*mix(.62,1.,shade));
    // The slit lights its own housing and the inner lips of the brows.
    if(kind.x<.5||kind.x>2.5&&kind.x<4.5){
      vec3 L=vec3(0.,clamp(seat.y,-3.4,3.4),-10.9)-seat;float far2=dot(L,L);
      rgb+=theme*base*(.8+2.2*charge)*pSat(dot(own,L*inversesqrt(max(far2,.01)))*.8+.2)*9./(3.+far2)*step(seat.z,-6.);
    }
    rgb+=theme*sheet.g*1.3;
    float rim=pow(1.-pSat(dot(g,V)),2.5);
    rgb+=struck*(theme*(.03+.10*open)+vec3(1.,.86,.66)*rim*.8);
    if(hurt>.25)rgb+=vec3(1.,.24,.03)*smoothstep(.55,.2,shade)*smoothstep(.25,.6,hurt)*(.9+.5*sin(clock*9.+seat.y*2.));
  }
  rgb=placeHaze(rgb,at,depth,g.y*.5+.5,flare>0.?.72:1.);
  rgb=mix(rgb,placeAir*1.05,fade);
  gl_FragColor=vec4(rgb,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const domeVertex=/*glsl*/`
uniform mat4 joints[7];varying vec3 at,facing,seat,eye;
void main(){
  mat4 j=modelMatrix*joints[0];vec4 w=j*vec4(position,1.);at=w.xyz;facing=mat3(j)*normal;seat=normal;
  eye=(cameraPosition-w.xyz)*mat3(j);
  gl_Position=projectionMatrix*viewMatrix*w;
}`;
const domeFragment=placeShader+shared+/*glsl*/`
varying vec3 at,facing,seat,eye;
void main(){
  vec3 toward=cameraPosition-at;float depth=length(toward);
  vec3 V=toward/max(depth,.01),d=normalize(seat),E=normalize(eye),g=normalize(facing);
  vec2 a=vec2(atan(d.x,-d.z),asin(clamp(d.y,-1.,1.)));
  const float pitch=.112;
  vec2 q=a/pitch+vec2(.5,.0),cell=floor(q),f=q-cell;
  float fw=max(length(dFdx(a)),length(dFdy(a)))/pitch,fine=1.-smoothstep(.22,.6,fw);
  vec2 e=min(f,1.-f);
  float joint=1.-smoothstep(.022,.055+fw,min(e.x,e.y)),r1=dice(cell),r2=dice(cell+17.3);
  // Every tile leans a little its own way, and its edge is ground round.
  vec3 T1=normalize(cross(vec3(0.,1.,0.),g)),B1=cross(g,T1);
  vec2 lean=(vec2(r1,r2)-.5)*.10*fine+(smoothstep(.86,1.,f)-smoothstep(.14,0.,f))*.22*fine;
  vec3 N=normalize(g+T1*lean.x*-1.+B1*lean.y);
  vec3 base=mix(vec3(.010,.012,.016)*(.6+.8*r2),vec3(.030,.027,.022),joint);
  float rough=mix(mix(.10,.22,r1),.7,joint);
  float rho=length(d.xy)/sin(.899);
  vec3 rgb=placeRadiance(at,g,N,V,base,.0,rough,mix(1.,.35,smoothstep(.78,1.,rho)));
  // The slit stands behind the glass: it slides a little against the joints as the pilot moves.
  float shift=E.x/max(.35,-E.z)*.045,x=a.x+shift,tall=a.y/.76;
  float half_=(.017+.052*charge)*sqrt(max(0.,1.-tall*tall)),s=abs(x)-half_,wide=fwidth(a.x)*1.2+.004;
  float ends=1.-smoothstep(.86,1.02,abs(tall)),slit=(1.-smoothstep(-wide,wide,s))*ends*smoothstep(.0,.004,half_);
  float flow=.86+.14*sin(a.y*46.-clock*7.)*(1.-smoothstep(.05,.3,fwidth(a.y)*46.));
  float heart=exp(-abs(x)*(80.-52.*charge));
  rgb*=1.-slit;
  rgb+=slit*(theme*3.1+vec3(1.2,.95,.55)*heart*2.2)*flow*(1.+charge*1.1);
  // Light that leaks into the neighbouring tiles, and the forecast: columns wake outward from the slit as it aims.
  float leak=exp(-max(0.,s)*(15.-6.*charge))*ends*(1.-slit);
  rgb+=theme*leak*(.32+.7*charge)*(.35+.65*r1)*(1.-joint*.6);
  float reachOut=charge*1.15,front=smoothstep(.16,.0,abs(abs(cell.x*pitch)-reachOut)),awake=step(.55,dice(cell+floor(clock*3.)))*step(abs(cell.x*pitch),reachOut);
  rgb+=theme*(front*.9+awake*.30)*charge*(1.-joint)*(1.-slit);
  float idle=step(.965,dice(cell+floor(clock*.8+r1*7.)));
  rgb+=theme*idle*.20*(1.-joint);
  rgb+=struck*(theme*.05+vec3(1.,.86,.66)*pow(1.-pSat(dot(g,V)),2.)*.6);
  rgb=placeHaze(rgb,at,depth,.5,mix(1.,.55,max(slit,leak*.5)));
  rgb=mix(rgb,placeAir*1.05,fade);
  gl_FragColor=vec4(rgb,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
// The slit's light in the wet air. A flat card that always faces the lens, just clear of the brows.
const glowVertex=/*glsl*/`
uniform mat4 joints[7];uniform float charge,fade,glowFog;varying vec2 p;varying float power;
void main(){
  mat4 j=modelMatrix*joints[0];
  vec3 c=(j*vec4(0.,0.,-10.9,1.)).xyz,front=normalize((j*vec4(0.,0.,-1.,0.)).xyz),to=cameraPosition-c;float far=length(to);
  vec4 v=viewMatrix*vec4(c+to/far*1.6,1.);vec3 up=normalize((viewMatrix*j*vec4(0.,1.,0.,0.)).xyz);
  p=uv*2.-1.;
  vec2 u=normalize(up.xy+vec2(1e-5,0.));
  v.xy+=(p.x*vec2(u.y,-u.x)*8.5+p.y*u*10.5);
  power=smoothstep(-.05,.75,dot(front,to/far))*(.20+.60*charge)*exp(-far*glowFog)*(1.-fade)*smoothstep(9.,26.,far);
  gl_Position=projectionMatrix*v;
}`;
const glowFragment=/*glsl*/`
uniform vec3 theme;varying vec2 p;varying float power;
void main(){
  float r=dot(p,p),veil=exp(-r*5.)*.13+exp(-p.x*p.x*150.)*exp(-p.y*p.y*4.4)*.75;
  gl_FragColor=vec4(theme*veil*power*(1.-smoothstep(.7,1.,r)),1.);
  #include <colorspace_fragment>
}`;

const root=new URL('../../assets/flight/',import.meta.url);
const clamp=T.MathUtils.clamp,ease=(a,b,dt,k)=>a+(b-a)*(1-Math.exp(-dt*k));
/** Build the machine for one chapter. low: the headset and the light tiers. */
export async function loadWorldModel({low=false,theme=0xffb52e}={}){
  const picture=async name=>{const im=new Image();im.src=new URL(name,root).href;await im.decode();return im;};
  const [plain,emblems]=await Promise.all([picture('watch/trim.webp'),picture('rivals/emblems.webp').catch(()=>null)]);
  let sheet=plain;
  if(low){sheet=document.createElement('canvas');sheet.width=512;sheet.height=1024;sheet.getContext('2d').drawImage(plain,0,0,512,1024);}
  const trim=new T.Texture(sheet);
  trim.flipY=false;trim.colorSpace=T.NoColorSpace;trim.anisotropy=low?2:8;trim.minFilter=T.LinearMipmapLinearFilter;trim.needsUpdate=true;
  const marks=stencils(emblems);
  const joints=Array.from({length:7},()=>new T.Matrix4());
  const own={joints:{value:joints},clock:{value:0},charge:{value:0},struck:{value:0},hurt:{value:0},fade:{value:0},theme:{value:new T.Color(theme)}};
  const defines=low?{PLACE_LITE:1}:{};
  // The name lets the moving-shadow pass pick it up: its shadow crosses the caldera floor.
  const hull=new T.ShaderMaterial({name:'sortie-rigid-world-model',vertexShader:vertex,fragmentShader:fragment,defines,uniforms:{...placeUniforms,...own,trim:{value:trim},marks:{value:marks}}});
  const pane=new T.ShaderMaterial({name:'world-model-dome',vertexShader:domeVertex,fragmentShader:domeFragment,defines,uniforms:{...placeUniforms,...own}});
  const halo=new T.ShaderMaterial({name:'world-model-glow',vertexShader:glowVertex,fragmentShader:glowFragment,transparent:true,depthWrite:false,blending:T.AdditiveBlending,uniforms:{...own,glowFog:{value:.0062}}});
  const group=new T.Group(),geometries=[forge(low),glass(low),new T.PlaneGeometry(1,1)];
  group.name='world model';group.visible=false;
  const meshes=[hull,pane,halo].map((m,i)=>{const mesh=new T.Mesh(geometries[i],m);group.add(mesh);return mesh;});
  meshes[2].frustumCulled=false;meshes[2].renderOrder=5;
  const pose=new T.Euler(),q=new T.Quaternion(),v=new T.Vector3(),one=new T.Vector3(1,1,1),m=new T.Matrix4();
  // The rings start where both flanks of the face are clear: that is where the entrance looks from.
  const s={at:null,hp:null,struck:0,charge:0,wave:0,open:.05,pitch:0,inner:0,outer:.02,left:null,last:null};
  const turn=(i,x,y,z,parent=null)=>{joints[i].compose(v.set(0,0,0),q.setFromEuler(pose.set(x,y,z,'XYZ')),one);if(parent!=null)joints[i].premultiply(joints[parent]);};
  function update(u,run,t){
    // Its entrance: shut through the silence, wide open on the beat. The sortie's clock stands still in a film.
    const film=run.route?.director?.film,hush=run.route?.hush,filmed=film?.kind==='arrival'&&film.unit===u;
    const entry=filmed?film.age:hush&&hush.age<1.66&&hush.cast.includes(u)?hush.age:null,beat=entry==null?null:entry-hushSeconds;
    if(filmed)t+=film.age;
    const live=!!u&&u.hp>0&&!u.departed,dt=clamp(t-(s.last??t),0,.1);s.last=t;
    if(live){s.at={x:u.x,y:u.y+(u.center??12),z:u.z,yaw:u.yaw,reach:u.radius??R};s.left=null;}
    else if(s.at&&s.left==null)s.left=t;
    // It is never brought down here. When the transmission ends it closes its brows and climbs out through the cloud.
    const gone=s.left==null?0:t-s.left;
    group.visible=!!s.at&&gone<6.5;
    if(!group.visible)return;
    const attack=live?u.duelCombat?.attack:null,want=attack?clamp(1-(attack.at-t)/.9,0,1):0;
    s.charge=ease(s.charge,attack?want:beat>0&&beat<.5?.8:0,dt,attack||beat>0&&beat<.5?30:3.2);
    s.wave=ease(s.wave,attack?.key==='orbitRing'?want:0,dt,attack?20:1.1);
    if(live){if(s.hp!=null&&u.hp<s.hp)s.struck=1;s.hp=u.hp;}
    s.struck*=Math.exp(-dt*9);
    const a=run.actor,dx=a.x-s.at.x,dz=a.z-s.at.z,dy=s.at.y-(a.y+2);
    s.pitch=ease(s.pitch,live?clamp(Math.atan2(dy,hypot(dx,dz)),-.35,.62):-.18,dt,2.4);
    // Knocked off balance its lids sag and every lamp on it stutters.
    const reeling=live&&u.stagger>0;
    s.open=ease(s.open,!live?0:beat!=null?(beat<0?.07:1):reeling?.24:attack?1:.56+.08*sin(t*.37),dt,beat>0?11:attack?8:2.6);
    own.theme.value.set(theme).multiplyScalar(reeling?.22+.5*(sin(t*41)*sin(t*17.3)>.1):1);
    s.inner+=dt*(.075+1.9*s.wave);s.outer+=dt*(.085+3.1*s.wave);
    group.position.set(s.at.x,s.at.y+gone*gone*2.1,s.at.z);group.rotation.y=-s.at.yaw;group.scale.setScalar(s.at.reach/R);
    turn(joint.ball,-s.pitch+.012*sin(t*1.3),.02*sin(t*.61),0);
    turn(joint.brow,s.open*.55,0,0,joint.ball);turn(joint.jaw,-s.open*.55,0,0,joint.ball);
    turn(joint.cradle,.02*sin(t*.5),0,.025*sin(t*.43));
    turn(joint.inner,.80+.20*sin(s.inner*2.4),0,0,joint.cradle);
    turn(joint.outer,0,s.outer,0,joint.inner);
    joints[joint.moon].compose(v.set(19.4*cos(t*.31),4.6*sin(t*.47)-3.,19.4*sin(t*.31)),q.setFromEuler(pose.set(0,-t*.31-PI/2,0)),one);
    own.clock.value=t%3600;own.charge.value=s.charge;own.struck.value=s.struck;own.hurt.value=live?1-u.hp/(u.maxHp||u.hp):.5;
    own.fade.value=clamp((gone-2.2)/3.6,0,1);
  }
  return {group,update,low,faces:geometries.map(g=>g.index.count/3),
    lens:new T.Vector3(0,0,-10.7),
    prepare(renderer){renderer?.initTexture(trim);renderer?.initTexture(marks);},
    dispose(){group.removeFromParent();for(const g of geometries)g.dispose();for(const x of [hull,pane,halo,trim,marks])x.dispose();}};
}
