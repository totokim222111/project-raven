// S10-POLISH: C-01's solid hull outside the renderer. A plain-number copy of the drawn skeleton (assets/bosses/c01-manifest.json)
// and of the leg solver in incinerator.mjs (same foot targets, same 3-pass CCD with the same joint limits), so the
// simulation knows where the eight legs stand without three.js. Used for the pilot's moving collision against the
// body and legs (원안 '등 위 탑승': the back stays a standable top) and for the camera-clearance probe in tests.
// Model metres: +X left, +Y up, +Z forward; the drawn group is scaled by c01Scale, turned by PI-yaw (YXZ with pitch).
import {c01Scale} from './plaza-layout.mjs';

const K=c01Scale,STRIDE=14,STANCE=.6,LIFT=4.6,D=Math.PI/180;
// Leg chains: hip (on the body bone at y 23), the hip's yaw, rest X turns of coxa/femur/tibia/tarsus, bone lengths.
const left={
  L1:{hip:[9.2,0,10.1],yaw:[.40446,.91456],rest:[[-.08526,.99636],[-.20965,.97778],[.70173,.71244],[.04795,.99885]],len:[5.88557,21.46719,34.12111,9.17878],foot:[44.41,0,42.13]},
  L2:{hip:[10,-.9,3.1],yaw:[.61646,.78738],rest:[[-.01886,.99982],[-.28372,.95891],[.71412,.70002],[.01363,.99991]],len:[5.30377,21.02974,32.56133,8.76641],foot:[54.07,0,13.99]},
  L3:{hip:[11,-2,-5.4],yaw:[.78746,.61637],rest:[[-.05475,.9985],[-.25301,.96746],[.7126,.70157],[.04319,.99907]],len:[5.03016,19.67492,31.62278,8.06226],foot:[52.74,0,-15.73]},
  L4:{hip:[11.1,-2.6,-13.8],yaw:[.9279,.37283],rest:[[.06344,.99799],[-.39392,.91914],[.73213,.68116],[.04577,.99895]],len:[4.73814,19.33494,30.51639,8.06226],foot:[39.61,0,-43.55]},
};
const mirror=l=>({...l,hip:[-l.hip[0],l.hip[1],l.hip[2]],yaw:[-l.yaw[0],l.yaw[1]],foot:[-l.foot[0],l.foot[1],l.foot[2]]});
export const c01Legs=['L1','L2','L3','L4','R1','R2','R3','R4'].map((id,i)=>{
  const l=id[0]==='L'?left[id]:mirror(left['L'+id[1]]);
  return {id,...l,phaseShift:(i%2===Math.floor(i/4)?0:.5)+(i%4)*.04};
});
const LIMITS=[[[0,1,0,-25,25],[1,0,0,-12,18]],[[1,0,0,-38,34]],[[1,0,0,-48,37]],[[1,0,0,-30,36]]];
// Leg radii (world metres) from the drawn cross sections: femur, tibia, tarsus. Body boxes in model metres
// [x0,x1,y0,y1,z0,z1]: the hull up to the standable back plate, the head, the stacks.
export const legRadius=[2.6*K,3.3*K,1.7*K];
export const bodyBoxes=[[-13.8,13.8,16.1,31.15,-22.8,15.2],[-8.8,8.8,19.3,31.4,8.4,21.6],[-7,7,31.15,39.7,-19.1,-3.6]];

// --- small vector and quaternion helpers ([x,y,z], [x,y,z,w]) ---------------------------------------------------------
const qmul=(a,b)=>[a[3]*b[0]+a[0]*b[3]+a[1]*b[2]-a[2]*b[1],a[3]*b[1]-a[0]*b[2]+a[1]*b[3]+a[2]*b[0],
  a[3]*b[2]+a[0]*b[1]-a[1]*b[0]+a[2]*b[3],a[3]*b[3]-a[0]*b[0]-a[1]*b[1]-a[2]*b[2]];
function rot(q,v){
  const [x,y,z,w]=q,ix=w*v[0]+y*v[2]-z*v[1],iy=w*v[1]+z*v[0]-x*v[2],iz=w*v[2]+x*v[1]-y*v[0],iw=-x*v[0]-y*v[1]-z*v[2];
  return [ix*w+iw*-x+iy*-z-iz*-y,iy*w+iw*-y+iz*-x-ix*-z,iz*w+iw*-z+ix*-y-iy*-x];
}
const axisAngle=(a,t)=>{const s=Math.sin(t/2);return [a[0]*s,a[1]*s,a[2]*s,Math.cos(t/2)];};
const add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]],sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const scale=(a,k)=>[a[0]*k,a[1]*k,a[2]*k];
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));

/** The drawn group's frame for a body pose {x,y,z,yaw,crouch,pitch}. */
export function c01Frame(p){
  const y=(Math.PI-p.yaw)/2,x=(p.pitch??0)/2;
  return {pos:[p.x,p.y-(p.crouch??0),p.z],q:[Math.sin(x)*Math.cos(y),Math.cos(x)*Math.sin(y),-Math.sin(x)*Math.sin(y),Math.cos(x)*Math.cos(y)]};
}
export const toWorld=(f,v)=>add(f.pos,rot(f.q,scale(v,K)));
function toModel(f,v){const inv=[-f.q[0],-f.q[1],-f.q[2],f.q[3]];return scale(rot(inv,sub(v,f.pos)),1/K);}
// Bone origins and world turns of one leg for the given joint angles (coxa: [Y,X], others: [X]).
function chain(f,leg,angles){
  let p=toWorld(f,[leg.hip[0],23+leg.hip[1],leg.hip[2]]),q=qmul(f.q,[0,leg.yaw[0],0,leg.yaw[1]]);
  const origins=[],turns=[];
  for(let j=0;j<4;j++){
    let local=[leg.rest[j][0],0,0,leg.rest[j][1]];
    LIMITS[j].forEach((axis,k)=>{local=qmul(local,axisAngle(axis,angles[j][k]));});
    q=qmul(q,local);origins.push(p);turns.push(q);
    p=add(p,rot(q,[0,0,leg.len[j]*K]));
  }
  origins.push(p);
  return {origins,turns};
}
// The four breakable drums use the same angles for gameplay, the skinned
// leg and its bearing. Pad positions are in the harbour's scale, while the
// solver above was authored for the plaza. Convert only around the hip.
export function followBearing(body,pitch,pad,id,size){
  const chainState=body.bearings??={};
  const arm=chainState[id]??={angles:[[0,0],[0],[0],[0]],wait:0};
  const leg=c01Legs.find(v=>v.id===id),f=c01Frame({x:body.x,y:body.y,z:body.z,yaw:body.yaw,crouch:body.crouch,pitch});
  if(arm.wait--<=0){
    arm.wait=1;
    const goal=add(f.pos,scale(sub([pad.x,pad.y,pad.z],f.pos),K/size));
    alignFoot(f,leg,arm.angles,goal);
  }
  const {origins,turns}=chain(f,leg,arm.angles);
  const drum=origins[2],axis=rot(turns[2],[1,0,0]);
  const sign=dot(axis,sub(drum,f.pos))>0?1:-1;
  // The illuminated cap sits on the outward face of the cylinder.
  const at=add(add(f.pos,scale(sub(drum,f.pos),size/K)),scale(axis,sign*size*5.23));
  return {x:at[0],y:at[1],z:at[2]};
}
export function freshPose(){return {legs:c01Legs.map(()=>({angles:[[0,0],[0],[0],[0]],planted:false,contactX:0})),walking:false,gait:null};}
function alignFoot(f,leg,angles,goal){
    for(let pass=0;pass<3;pass++)for(let j=3;j>=0;j--)LIMITS[j].forEach((axis,k)=>{
      const {origins,turns}=chain(f,leg,angles),pivot=origins[j],w=rot(turns[j],axis);
      let a=sub(origins[4],pivot),b=sub(goal,pivot);
      a=sub(a,scale(w,dot(a,w)));b=sub(b,scale(w,dot(b,w)));
      const step=Math.atan2(dot(cross(a,b),w),dot(a,b));
      angles[j][k]=clamp(angles[j][k]+step,axis[3]*D,axis[4]*D);
    });
}
/** One solver step for every leg, as incinerator.mjs update() with S10 options (ground 0, default stride). */
export function solvePose(state,body,{walking=false,limp=null}={}){
  const f=c01Frame(body),reset=!walking&&state.walking;
  state.legs.forEach((s,i)=>{
    const leg=c01Legs[i],phase=(((body.gait??0)+leg.phaseShift)%1+1)%1,landed=phase<STANCE;
    if(reset)s.angles=[[0,0],[0],[0],[0]];
    if(limp?.has(leg.id)){
      s.angles=[[0,0],[clamp(.55,LIMITS[1][0][3]*D,LIMITS[1][0][4]*D)],[clamp(-.75,LIMITS[2][0][3]*D,LIMITS[2][0][4]*D)],[clamp(.5,LIMITS[3][0][3]*D,LIMITS[3][0][4]*D)]];
      s.planted=false;return;
    }
    const swing=clamp((phase-STANCE)/(1-STANCE),0,1),smooth=swing*swing*(3-2*swing);
    const offset=!walking?0:landed?STRIDE*(STANCE/2-phase):STRIDE*STANCE*(smooth-.5);
    const goal=toWorld(f,[leg.foot[0],leg.foot[1],leg.foot[2]+offset]);
    if(s.planted&&landed)goal[0]=s.contactX;
    goal[1]=walking?Math.sin(swing*Math.PI)*LIFT*K:0;
    alignFoot(f,leg,s.angles,goal);
    if(landed&&!s.planted)s.contactX=goal[0];
    s.planted=landed;
  });
  state.walking=walking;
  return state;
}
/** World segments of the legs ([femur, tibia, tarsus] per leg, each {a,b,r}) and the body boxes in the pose frame. */
export function poseHull(state,body){
  const f=c01Frame(body),segments=[];
  state.legs.forEach((s,i)=>{
    const {origins}=chain(f,c01Legs[i],s.angles);
    for(let j=1;j<4;j++)segments.push({a:origins[j],b:origins[j+1],r:legRadius[j-1],leg:c01Legs[i].id});
  });
  return {frame:f,segments,boxes:bodyBoxes};
}
// Closest points between segments p0-p1 and q0-q1 (parameters clamped).
function closest(p0,p1,q0,q1){
  const d1=sub(p1,p0),d2=sub(q1,q0),r=sub(p0,q0),a=dot(d1,d1),e=dot(d2,d2),ff=dot(d2,r);
  let s=0,t=0;
  if(a<1e-9&&e<1e-9)return [p0,q0];
  if(a<1e-9){t=clamp(ff/e,0,1);}
  else{
    const c=dot(d1,r);
    if(e<1e-9){s=clamp(-c/a,0,1);}
    else{
      const b=dot(d1,d2),den=a*e-b*b;
      s=den>1e-9?clamp((b*ff-c*e)/den,0,1):0;
      t=(b*s+ff)/e;
      if(t<0){t=0;s=clamp(-c/a,0,1);}else if(t>1){t=1;s=clamp((b-c)/a,0,1);}
    }
  }
  return [add(p0,scale(d1,s)),add(q0,scale(d2,t))];
}
/** How far the vertical capsule (x,z, y0..y1, radius) sits inside the hull, with the push that frees it (or null). */
export function hullContact(hull,x,z,y0,y1,radius,{boxes=true,floor=-Infinity}={}){
  let best=null;
  for(const g of hull.segments){
    const [p,q]=closest([x,y0,z],[x,y1,z],g.a,g.b),d=sub(p,q),n=Math.hypot(...d),depth=g.r+radius-n;
    // Out along the shortest way (a leg passing over or under the frame lifts or lowers it).
    if(depth>0&&(!best||depth>best.depth))best=n>1e-6?{depth,push:scale(d,depth/n),part:g.leg}:{depth,push:[depth,0,0],part:g.leg};
  }
  if(boxes)for(const [bi,b] of hull.boxes.entries()){
    // Horizontal push only: the back plate stays a top to stand on (supportHeight), the belly is open underneath.
    const r=radius/K,lo=toModel(hull.frame,[x,y0,z]),hi=toModel(hull.frame,[x,y1,z]);
    const yMin=Math.min(lo[1],hi[1]),yMax=Math.max(lo[1],hi[1]);
    if(yMax<b[2]||yMin>b[3]-.35/K)continue;
    const m=lo,px=Math.min(m[0]-(b[0]-r),b[1]+r-m[0]),pz=Math.min(m[2]-(b[4]-r),b[5]+r-m[2]);
    if(px<=0||pz<=0)continue;
    // ACT2-FINAL (A-03): a capsule that rose into the belly from beneath goes back down (the belly is a ceiling), and one
    // a fraction under the back plate goes up onto it, whenever that is shorter than the horizontal way out. Before, the
    // horizontal push alone threw a pilot climbing under the crouched body up to 14.7 m sideways in one tick.
    const down=yMax-b[2],up=b[3]-yMin,downOk=y0-down*K>=floor;
    const flat=Math.min(px,pz),vertical=Math.min(downOk?down:Infinity,up);
    const depth=Math.min(flat,vertical)*K;
    if(best&&best.depth>=depth)continue;
    let w;
    if(vertical<flat){
      // Straight down or up in the world (the body's pitch is small; the pilot's own motion is vertical there).
      w=[0,(downOk&&down<=up?-down-1e-3:up+1e-3)*K,0];
    }else{
      const local=px<pz?[m[0]<(b[0]+b[1])/2?-px:px,0,0]:[0,0,m[2]<(b[4]+b[5])/2?-pz:pz];
      w=rot(hull.frame.q,scale(local,K));w[1]=0;
    }
    best={depth,push:[w[0],w[1],w[2]],part:'body-'+bi};
  }
  return best;
}
/** True when the point lies inside the drawn hull (leg cylinders or body boxes), with an optional inward margin. */
export function insideHull(hull,point,margin=0){
  const p=Array.isArray(point)?point:[point.x,point.y,point.z];
  for(const g of hull.segments){const [q]=closest(g.a,g.b,p,p);if(Math.hypot(...sub(p,q))<g.r-margin)return g.leg;}
  const m=toModel(hull.frame,p),k=margin/K;
  for(const [i,b] of hull.boxes.entries())
    if(m[0]>b[0]+k&&m[0]<b[1]-k&&m[1]>b[2]+k&&m[1]<b[3]-k&&m[2]>b[4]+k&&m[2]<b[5]-k)return 'body-'+i;
  return null;
}
// --- camera walls ---------------------------------------------------------------------------------------------------------
// The chase camera (view.mjs cameraClearance / camera-boom.mjs armClear) keeps clear of stage.cameraWalls: turned
// vertical boxes {x,z,w,d,bottom,h,yaw} whose local z runs along (sin yaw, cos yaw). The hull becomes such boxes: each
// leg bone in slices of at most 3 m (a slanted bone stays tight), each body box in three slices along its length (so a pitched wreck stays tight).
// A box holding the camera pivot (the frame's head) is left out: the arm starts there and the clamp would fold it.
const WALL_PAD=.7;
function wallHolds(w,p){
  const s=Math.sin(w.yaw),c=Math.cos(w.yaw),x=p.x-w.x,z=p.z-w.z,lx=x*c-z*s,lz=x*s+z*c;
  return Math.abs(lx)<w.w/2+WALL_PAD&&Math.abs(lz)<w.d/2+WALL_PAD&&p.y>w.bottom-WALL_PAD&&p.y<w.h+WALL_PAD;
}
function wall(points,yaw,list,pivots){
  const s=Math.sin(yaw),c=Math.cos(yaw);
  let x0=Infinity,x1=-Infinity,z0=Infinity,z1=-Infinity,y0=Infinity,y1=-Infinity;
  for(const [px,py,pz,r=0] of points){
    const lx=px*c-pz*s,lz=px*s+pz*c;
    x0=Math.min(x0,lx-r);x1=Math.max(x1,lx+r);z0=Math.min(z0,lz-r);z1=Math.max(z1,lz+r);y0=Math.min(y0,py-r);y1=Math.max(y1,py+r);
  }
  const mx=(x0+x1)/2,mz=(z0+z1)/2;
  const w={x:mx*c+mz*s,z:-mx*s+mz*c,w:x1-x0,d:z1-z0,bottom:y0,h:y1,yaw,c01:true};
  if(!pivots.some(p=>wallHolds(w,p)))list.push(w);
}
/** Camera walls for the hull near `near` (the actor); `pivots` are the camera arm roots to keep outside. */
export function hullWalls(hull,near,pivots=[],list=[]){
  list.length=0;
  for(const g of hull.segments){
    const [a,b]=[g.a,g.b];
    if(Math.min(Math.hypot(a[0]-near.x,a[2]-near.z),Math.hypot(b[0]-near.x,b[2]-near.z))>160)continue;
    const dx=b[0]-a[0],dz=b[2]-a[2],H=Math.hypot(dx,dz),yaw=H>.5?Math.atan2(dx,dz):0;
    const n=Math.max(1,Math.ceil(Math.hypot(dx,b[1]-a[1],dz)/3));
    for(let i=0;i<n;i++){
      const p=add(a,scale(sub(b,a),i/n)),q=add(a,scale(sub(b,a),(i+1)/n));
      wall([[...p,g.r],[...q,g.r]],yaw,list,pivots);
    }
  }
  const f=hull.frame,zAxis=rot(f.q,[0,0,1]),yaw=Math.atan2(zAxis[0],zAxis[2]);
  for(const b of hull.boxes){
    for(let i=0;i<3;i++){
      const z0=b[4]+(b[5]-b[4])*i/3,z1=b[4]+(b[5]-b[4])*(i+1)/3,corners=[];
      for(const x of [b[0],b[1]])for(const y of [b[2],b[3]])for(const z of [z0,z1])corners.push(toWorld(f,[x,y,z]));
      wall(corners,yaw,list,pivots);
    }
  }
  return list;
}
