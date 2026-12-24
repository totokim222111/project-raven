import * as T from 'three';
import {Plates,stencil} from '../tide-surface.mjs';
import {clockTowers} from './mission.mjs';

const {PI,sin,cos}=Math;
const slate=0x26313a,iron=0x3f4a52,bronze=0x9c723c,brass=0xd9ad5e,ivory=0xe4dcc9,ink=0x141b20,amber=0xffc777,teal=0x7ce6e2;

export function weather(){
  return {
    skyLight:new T.Vector3(.52,.61,.74),
    waterLight:new T.Vector3(.82,.60,.36),
    air:new T.Vector3(.17,.20,.25),
    sunDir:new T.Vector3(-.48,.42,-.77).normalize(),
    fog:.0034,wet:.64,
    spot:new T.Vector3(0,18,-24),
    lantern:new T.Vector3(0,12,-24),
    portLight:new T.Vector3(1.52,.94,.42),
  };
}

// A local XY clock face. Its positive Z axis points into the courtyard.
// Tapered sectors are flushed into the same alloy batch as the station.
function dial(b,x,y,z,r,yaw,low,hero=false,clock=null){
  const c=cos(yaw),s=sin(yaw),N=hero?(low?36:72):(low?16:32);
  const point=(X,Y,Z)=>[x+c*X+s*Z,y+Y,z-s*X+c*Z];
  function ring(inner,outer,depth,tint,glow=0){
    const half=PI/N,span=2*r*inner*sin(half),thick=(outer-inner)*r*cos(half);
    for(let k=0;k<N;k++){
      const a=(k+.5)*2*half,ca=cos(a),sa=sin(a),m=.5*(inner+outer)*cos(half)*r;
      b.face(...point(sa*m,ca*m,depth),span*ca*c,-span*sa,-span*ca*s,
        thick*sa*c,thick*ca,-thick*sa*s,tint,glow,outer/inner);
    }
  }
  function stroke(a,start,end,width,depth,tint,power=0){
    const ca=cos(a),sa=sin(a),m=.5*(start+end)*r,len=(end-start)*r;
    b.face(...point(sa*m,ca*m,depth),width*ca*c,-width*sa,-width*ca*s,
      len*sa*c,len*ca,-len*sa*s,tint,power);
  }
  ring(.006,1.025,.01,0x0e161b);
  ring(.913,1,.055,bronze);
  ring(.89,.919,.09,amber,2.4);
  ring(.62,.65,.085,brass);
  if(hero){
    ring(.70,.848,.08,0x3c3429);
    ring(.26,.285,.1,brass);
    ring(.30,.32,.11,teal,1.66);
    if(!low)ring(.41,.43,.11,bronze);
    for(let k=0;k<12;k++){
      const a=k*PI/6,d=PI/12+2*a;
      stroke(a,.31,.64,.225,.12,bronze);
      if(!low&&k<6){
        const q=point(r*.46*sin(d),r*.46*cos(d),.135);
        dialGear(b,q,r*.142,d,k);
      }
    }
  }
  const marks=hero?60:12;
  for(let i=0;i<marks;i++){
    const major=i%(marks/12)===0,cardinal=i%(marks/4)===0;
    stroke(i*PI*2/marks,cardinal?.664:major?.716:.81,.875,r*(cardinal?.054:major?.032:.012),.17,
      major?ivory:brass,major?2.24:1.38);
  }
  if(clock){
    stroke((clock.initialHour+clock.initialMin/60)*PI/6,-.07,.43,r*.075,.19,amber,1.9);
    stroke(clock.initialMin*PI/30,-.13,.63,r*.042,.2,ivory,2.9);
  }
  ring(.001,.086,.24,brass);
}
function dialGear(b,[x,y,z],r,angle,parity){
  for(let i=0;i<16;i++){
    const a=angle+i*PI/8,sa=sin(a),ca=cos(a),l=i%2?.21:.38;
    b.face(x+sa*r*.84,y+ca*r*.84,z,r*.37*ca,-r*.37*sa,0,l*r*sa,l*r*ca,0,parity%2?brass:0x62818c);
    if(i%4===0)b.face(x+sa*r*.36,y+ca*r*.36,z,.088*ca,-.088*sa,0,.71*r*sa,.71*r*ca,0,bronze);
  }
}
function clockTower(b,l,t,low){
  const {x,z,angle}=t,yaw=-angle,stone=0x8a8071,ashlar=0x565d5f,verdigris=0x3f5d53;
  const local=(X,Y,Z,a=yaw)=>[x+cos(a)*X+sin(a)*Z,Y,z-sin(a)*X+cos(a)*Z];
  // One of the four sides: u along it, v out from the middle of the tower.
  const put=(q,u,y,v,w,h,d,tint,mode=0,taper=1)=>b.box(...local(u,y,v,yaw+q*PI/2),w,h,d,tint,mode,yaw+q*PI/2,0,taper);
  const pane=(q,u,y,v,w,h,tint,mode=0)=>{const a=yaw+q*PI/2;b.face(...local(u,y,v,a),w*cos(a),0,-w*sin(a),0,h,0,tint,mode);};
  b.box(x,-3.2,z,11.4,7.4,11.4,0x1d2930,0,yaw,0,.87);
  b.box(x,.23,z,10.18,.82,10.18,bronze,0,yaw);
  // A stone foot with a door to the quay, ashlar corners, the works behind iron louvres.
  b.box(x,3.4,z,9.4,6,9.4,ashlar,0,yaw,0,.91);
  b.box(x,1.02,z,10,.9,10,stone,0,yaw);
  b.box(x,6.55,z,9.5,.5,9.5,stone,0,yaw);
  b.box(x,14.5,z,7.7,29,7.7,slate,.35,yaw);
  for(let q=0;q<4;q++){
    put(q,3.66,15.9,3.66,1.18,18.6,1.18,ashlar);
    if(low){if(q)for(const u of [-1.2,1.2])pane(q,u,12.4,3.9,.86,7.6,q%2?0xffcf8c:ink,q%2?1.1:0);continue;}
    for(let j=0;j<9;j++)put(q,3.66,7.9+j*2.06,3.66,1.3,.98,1.3,stone);
    // Slit windows, some with a light on, each with a sill and a hood.
    for(let j=0;j<4;j++)for(const u of [-1.25,1.25]){
      const y=8.6+j*2.15,on=(q*7+j*3+(u>0?1:0)+Math.round(Math.abs(x)))%5<2;
      if(q===0&&j>2)continue;
      pane(q,u,y,3.87,.8,1.44,on?0xffd29a:ink,on?1.25:0);
      put(q,u,y-.8,3.97,1.06,.14,.34,stone);put(q,u,y+.8,3.93,1.06,.18,.22,stone);
      put(q,u,y,3.9,.07,1.44,.08,iron);put(q,u,y+.1,3.9,.8,.06,.08,iron);
    }
    if(q){
      put(q,0,20.7,3.86,5.1,6.9,.16,ink);
      for(let j=0;j<11;j++)put(q,0,17.7+j*.6,3.99,4.9,.16,.34,iron);
      for(const e of [-1,1])put(q,e*2.62,20.7,4,.3,7.2,.4,stone);
      put(q,0,24.35,4,5.5,.34,.46,stone);
      for(const u of [-2.3,2.3]){put(q,u,3.1,4.42,1.3,2.5,.14,ink);for(const e of [-.3,.3])put(q,u+e,3.1,4.5,.07,2.5,.08,iron);put(q,u,4.55,4.5,1.7,.26,.34,stone);}
    }else{
      // The keeper's door, two steps up.
      put(0,0,1.62,4.9,3,.34,1.5,stone);put(0,0,3.42,4.47,2.5,3.7,.3,stone);
      pane(0,0,3.25,4.64,1.7,3.1,0x4a2a20);put(0,0,3.25,4.66,.07,3.1,.05,ink);put(0,0,5.42,4.72,3,.34,.7,stone);
      for(const e of [-1,1]){put(0,e*1.72,4.5,4.72,.26,.44,.3,0xffe2b0,3.4);l.add(...local(e*1.72,4.5,5),0xffd29a,2.4,1.9);}
    }
    // The cornice stands on brackets.
    for(let j=0;j<6;j++)put(q,(j-2.5)*1.44,27.9,4.2,.42,.9,.9,stone);
  }
  for(const side of [-1,1]){
    b.box(...local(side*3.83,15.1,4.29),.5,25,.96,bronze,0,yaw);
    if(!low){
      b.box(...local(side*3.83,10.45,4.81),.34,6,.18,ink,0,yaw);
      b.box(...local(side*3.83,10.55,4.93),.15,5.25,.12,amber,2.44,yaw);
    }
  }
  for(const [y,w,h,tint] of [[16.3,9,.5,stone],[25,9.2,.6,bronze],[28.65,9.9,.7,stone],[29.2,10.3,.42,iron]])b.box(x,y,z,w,h,w,tint,0,yaw);
  // Eight copper hips over the bells, long since green.
  b.tube(x,32.3,z,4.5,6.2,verdigris,low?8:16,0,.95);
  if(!low){
    for(let i=0;i<8;i++){const a=i*PI/4;b.beam(x+4.52*sin(a),29.3,z+4.52*cos(a),x+.98*sin(a),35.4,z+.98*cos(a),.16,0x4d6e61);}
    for(let q=0;q<4;q++){put(q,0,30.9,3.55,1.3,1.5,1.4,ashlar);pane(q,0,30.9,4.27,.8,1,ink);put(q,0,31.75,3.6,1.6,.22,1.6,verdigris);}
    b.tube(x,37.6,z,.09,2.8,bronze,6,0,.03);b.tube(x,37.1,z,.26,.4,brass,8);
  }
  b.tube(x,35.83,z,.61,.94,amber,8,3.9);
  b.box(...local(0,20.52,4.16),7.5,7.9,.61,ink,0,yaw);
  dial(b,...local(0,20.52,4.49),3.56,yaw,low,false,t);
  if(!low)l.add(x,36,z,amber,3,2);
}
function belfry(b,l,low){
  for(const x of [-7,7])for(const z of [-31,-17]){
    const inward=-Math.sign(x);
    b.box(x,1.4,z,3.55,3.4,3.55,iron,0,0,0,.73);
    b.tube(x,9.45,z,1.17,13.4,slate,low?8:14,0,.97);
    for(const y of [3.1,4.12,13.84,15.9])b.tube(x,y,z,1.34,.43,bronze,low?8:16);
    b.beam(x,11.96,z,x+inward*3.4,16.68,z,.69,iron);
    b.beam(x,12.24,z,x,16.71,z-Math.sign(z+24)*3.4,.72,iron);
    if(!low){
      for(const j of [-1,1])b.tube(x+j*.76,9.04,z+.83,.155,10.47,brass,8);
      b.box(x,9.5,z+1.16,.22,6.22,.14,amber,2.48);
    }
  }
  b.box(0,17.36,-24,17.5,1.92,17.06,slate);
  b.box(0,18.57,-24,18.12,.53,17.74,bronze);
  b.box(0,16.48,-24,17.95,.4,17.74,bronze);
  for(const x of [-1,1]){
    b.beam(x*8,18.54,-18,x*4.42,24.1,-18,.79,iron);
    b.beam(x*5.2,18.57,-29,x*2.1,26.22,-18,.63,iron);
    b.box(x*7.25,19.12,-17,1.22,.73,1.39,ink);
    b.tube(x*7.25,19.82,-17,.37,.86,amber,8,3.22);
    l.add(x*7.25,19.76,-16.61,amber,3.12,2.7);
  }
  // Cast lip, waist and shoulder. The hollow bottom reveals the pendulum.
  const profile=[[9.05,3.08],[9.41,3.36],[9.7,3.28],[10.18,2.61],[10.76,2.29],
    [13.81,1.95],[14.3,1.68],[14.66,1.15],[14.83,.66]];
  for(let i=1;i<profile.length;i++){
    const [a,r]=profile[i-1],[d,end]=profile[i];
    b.tube(0,(a+d)*.5,-24,r,d-a,i===2?brass:i===3?0x614728:bronze,low?16:36,0,end,false);
  }
  b.tube(0,12.24,-24,.33,8.44,iron,10);
  b.tube(0,8.18,-24,.73,.89,brass,12,0,.58);
  b.tube(0,15.57,-24,.72,1.74,iron,10);
  for(const [y,r] of [[9.78,3.24],[10.68,2.45],[13.33,2.15],[13.88,2.1]])
    b.tube(0,y,-24,r,.13,brass,low?16:32);
  const n=low?20:48;
  for(let i=0;i<n;i++){
    const a=2*PI*i/n,c=cos(a),s=sin(a);
    if(!low)b.beam(2.3*s,10.78,-24+2.3*c,1.99*s,13.26,-24+1.99*c,.09,i%4?brass:ink);
    b.box(3.32*s,9.48,-24+3.32*c,low?.61:.246,.16,.08,amber,2.68,a);
  }
  l.add(0,8.91,-21,amber,6.21,2.17);
  // Structural rim is part of the collision survey. Small inlays lie on its face.
  const y=24.38,z=-16.6,R=5.54,segments=low?24:48;
  for(let k=0;k<segments;k++){
    const a=2*PI*k/segments,d=2*PI*(k+1)/segments;
    b.beam(R*sin(a),y+R*cos(a),z,R*sin(d),y+R*cos(d),z,.52,k%3?iron:bronze,0,1.83);
  }
  b.box(0,y,z,7.8,7.8,1.48,slate);
  dial(b,0,y,-15.58,R,0,low,true);
}

export function build(root,env,plan,b,l,low,rng,kit){
  // Monumental ring of 8 clock towers
  for(const t of clockTowers)clockTower(b,l,t,low);

  belfry(b,l,low);

  // Northern triumphal time-gate arch
  b.box(0,15.8,-82.2,18,2.6,.35,ink);
  stencil(root,'제17 시보국　·　０３：１６',0,15.8,-81.9,15.4,1.6,{plate:null,tone:'#ffe2a8',glow:2.5});

  // Side observation galleries matching mission blocks
  for(const side of [-1,1]){
    b.box(side*44,11.1,18,10.6,.5,24.6,bronze);
  }

  // Animated clock hands over central pavilion showing 03:16 convergence
  const dialGroup=new T.Group();
  dialGroup.position.set(0,24.38,-15.14);
  const handMat=new T.MeshBasicMaterial({color:0xffd88c,toneMapped:false});
  const hourHand=new T.Mesh(new T.BoxGeometry(.38,3.2,.2),handMat);
  hourHand.position.y=1.2;
  const hourPivot=new T.Group();hourPivot.add(hourHand);dialGroup.add(hourPivot);
  const minHand=new T.Mesh(new T.BoxGeometry(.24,4.8,.2),handMat);
  minHand.position.set(0,2.0,.21);
  const minPivot=new T.Group();minPivot.add(minHand);dialGroup.add(minPivot);
  root.add(dialGroup);

  // Harbor architectural accents
  for(const [x,z,ry] of [[-16,44,PI*.5],[16,44,-PI*.5],[-16,74,PI*.5],[16,74,-PI*.5]]){
    kit.add('bollard_heavy',x,0,z,{ry});
  }
  for(const [x,z,ry] of [[-38,-56,0],[38,-56,PI],[-38,8,0],[38,8,PI]]){
    kit.add('floodlight_mast',x,0,z,{ry});
  }
  for(const [x,z] of [[-15.6,46],[15.6,46],[-15.6,64],[15.6,64]]){
    kit.add('barrier_jersey',x,0,z,{ry:0});
  }

  return (run,t)=>{
    const locked=Boolean(run.route?.converged);
    // 03:16 => hour ~ 98 deg, minute ~ 96 deg
    const targetH=-(3+16/60)*PI/6,targetM=-16*PI/30;
    hourPivot.rotation.z=locked?targetH:-.72-(t*.041);
    minPivot.rotation.z=locked?targetM:-2.86-(t*.51);
  };
}
