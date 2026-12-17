// S10-A chapter 10 · 가비지 소각로 강습 저지. World layout and collision.
// World units are metres (the HUD shows distances x3). The route runs toward -z; `s` is the route distance.
// Zone A 0~650 burning data avenue, B 650~1,050 the broken Apex defence crossing, C the cooling-fountain plaza
// (diameter 520 m, centre s 1,325) where C-01 stands. Every building is an axis-aligned box drawn from the same numbers.
export const cap=43.4;
const origin=820;
export const station=z=>origin-z;
export const point=(s,x=0,height=0)=>({s,x,z:origin-s,height});
export const zones={A:[0,650],B:[650,1050],C:[1050,1600]};
export const ink={charcoal:0x18181b,lava:0xea580c,crimson:0xef4444,sapphire:0x3b82f6,amber:0xf59e0b,ivory:0xe8e2d4,teal:0x2dd4bf};
export const plaza={...point(1325,0,0),radius:260,duel:246,entry:1068};
export const inPlaza=(p,pad=0)=>Math.hypot(p.x-plaza.x,p.z-plaza.z)<=plaza.radius+pad;
export const plazaRange=p=>Math.hypot(p.x-plaza.x,p.z-plaza.z);
export const limits={x:300,z:832,ceiling:170};

// Deterministic street generator (same seed, same city every run and in every tool).
function seeded(seed){let s=seed>>>0;return ()=>((s=(s*1664525+1013904223)>>>0)/4294967296);}
const box=(id,s,x,w,d,h,extra={})=>{const p=point(s,x);return {id,x:p.x,z:p.z,w,d,h,...extra};};
const crossings=[[292,326],[808,884]];
const inCrossing=(s0,s1)=>crossings.some(([a,b])=>s1>a&&s0<b);
// Blocks never stand on the plaza floor (fountain and the six high-rises apart) or on the avenue (|x| < 36).
const plazaClear=(b,pad)=>{
  const dx=Math.max(Math.abs(b.x-plaza.x)-b.w/2,0),dz=Math.max(Math.abs(b.z-plaza.z)-b.d/2,0);
  return Math.hypot(dx,dz)>plaza.radius+pad;
};
function street(){
  const rand=seeded(10477),out=[];
  // Row 1 faces the avenue (x 38+), row 2 behind it, row 3 the far blocks up to the flight limit.
  const rows=[{near:38,width:[22,32],gap:[8,13],height:[30,74],ruin:3},{near:84,width:[26,36],gap:[10,16],height:[56,112],ruin:5},
    {near:150,width:[40,60],gap:[14,22],height:[44,96],ruin:0},{near:226,width:[44,64],gap:[16,26],height:[60,120],ruin:0}];
  for(const side of [-1,1])for(const [r,row] of rows.entries()){
    let s=-40+rand()*20,n=0;
    while(s<1700){
      const d=24+rand()*22,w=row.width[0]+rand()*(row.width[1]-row.width[0]);
      const s0=s,s1=s+d;s=s1+row.gap[0]+rand()*(row.gap[1]-row.gap[0]);
      if(inCrossing(s0,s1)&&r<3)continue;
      const ruin=row.ruin&&n++%row.ruin===row.ruin-1;
      const h=Math.round(ruin?14+rand()*12:row.height[0]+rand()*(row.height[1]-row.height[0]));
      const x=side*(row.near+w/2);
      if(Math.abs(x)+w/2>limits.x+60)continue;
      const b=box(`plaza-tower-${side<0?'w':'e'}${r}-${out.length}`,(s0+s1)/2,x,Math.round(w*2)/2,Math.round(d*2)/2,h,
        {row:r,ruin,kind:ruin?'ruin':'tower'});
      if(plazaClear(b,10))out.push(b);
    }
  }
  return out;
}
export const towers=street();
// The plaza wall: blocks on a ring just outside the plaza floor, the avenue mouth (north) left open.
export const rim=Array.from({length:22},(_,i)=>{
  const a=(i+.5)/22*Math.PI*2,r=plaza.radius+24+(i%3)*9;
  const x=plaza.x+Math.sin(a)*r,z=plaza.z-Math.cos(a)*r;
  return {id:'plaza-rim-'+i,x:Math.round(x),z:Math.round(z),w:30+(i%4)*6,d:30+((i+1)%4)*6,h:52+(i*37%5)*13,row:4,kind:'rim',angle:a};
}).filter(b=>!(Math.abs(b.x)<46&&b.z>plaza.z));
// Six plaza high-rises (원안 '외곽 6개 고층 빌딩'): cover from the rotating beam, flat roofs to stand on.
export const highRises=[40,100,160,200,260,320].map((deg,i)=>{
  const a=deg*Math.PI/180,r=182;
  return {id:'plaza-highrise-'+(i+1),x:Math.round(plaza.x+Math.sin(a)*r),z:Math.round(plaza.z+Math.cos(a)*r),w:34,d:34,
    h:[96,78,108,104,82,92][i],row:5,kind:'highrise',angle:a};
});
// The cooling fountain (three drums) under C-01's body. Collision: cylinders (native/solids/stage10.mjs).
export const fountain=[{r:30,h:2.6},{r:17,h:6.4},{r:6.5,h:12.5}].map((d,i)=>({id:'plaza-fountain-'+i,x:plaza.x,z:plaza.z,...d,bottom:0}));
// Zone B · the broken Apex defence line: civilian server evacuation pods across the road and wrecked carriers.
export const evacPods=[-22,-13,-4,5,14].map((x,i)=>({...box('plaza-evac-pod-'+i,930+(i%2)*3,x,6.4,9.2,4.6),kind:'pod'}));
export const wrecks=[[742,-18,0],[776,16,1],[858,-26,1],[902,24,0],[968,-8,1]].map(([s,x,t],i)=>
  ({...box('plaza-wreck-'+i,s,x,t?7.2:5.6,t?12:9,t?4.2:3.4),kind:'carrier'}));
// Street barricades where the forward disposal batteries sit (turret mounts on their tops).
export const barricades=[[214,-17],[214,17],[838,-30],[838,30]].map(([s,x],i)=>({...box('plaza-barricade-'+i,s,x,8,4,3.2),kind:'barricade'}));

// S10-POLISH silhouettes. Each lot above keeps its footprint and full height (gameplay numbers: roofs, battery mounts,
// cover) and is built as stacked boxes, drawn and collided alike: a base, setback tiers, a broken top corner on burnt
// lots, gutted wall stubs on ruins, rooftop plant (fans, ducts) and water tanks. The lot centre always carries the
// full height (a frame landing on the middle of a roof stands at the drawn top).
const lotHash=(i,k)=>{const x=Math.sin(i*91.7+k*37.3+10477)*43758.5453;return x-Math.floor(x);};
export const zoneOf=s=>s<650?'A':s<1050?'B':'C';
// Zone burn: the avenue burns hardest, the defence crossing less, the cooling plaza least (steam instead).
export const zoneHeat={A:1,B:.62,C:.42};
function massing(lot,i){
  const pieces=[],s=station(lot.z),side=Math.sign(lot.x)||1,hot=zoneHeat[zoneOf(s)];
  const piece=(x0,x1,z0,z1,bottom,h,kind)=>pieces.push({id:`${lot.id}-${pieces.length}`,lot:lot.id,x:lot.x+(x0+x1)/2,z:lot.z+(z0+z1)/2,
    w:x1-x0,d:z1-z0,bottom,h,kind,row:lot.row,ruin:lot.ruin});
  const W=lot.w/2,Dz=lot.d/2;
  if(lot.ruin){
    piece(-W,W,-Dz,Dz,0,lot.h,'ruin');
    // Gutted wall stubs standing past the broken floor line on two edges.
    const t=1.6,rise=6+lotHash(i,1)*10,along=.45+lotHash(i,2)*.3;
    piece(-W,-W+t,-Dz,-Dz+lot.d*along,lot.h,lot.h+rise,'stub');
    piece(-W,W*(lotHash(i,3)-.2),Dz-t,Dz,lot.h,lot.h+rise*.6,'stub');
    return pieces;
  }
  // Insets per side (x-, x+, z-, z+); the street side of an avenue lot stays flush (its battery mounts sit there).
  const roll=lotHash(i,4),tiers=lot.h>=40&&roll<.78?(lot.h>=88&&lotHash(i,5)<.6?2:1):0;
  let box=[-W,W,-Dz,Dz],floor=0;
  const heights=tiers===2?[.46+.12*lotHash(i,6),.74+.1*lotHash(i,7)]:[.52+.22*lotHash(i,6)];
  for(let t=0;t<tiers;t++){
    const top=Math.round(lot.h*heights[t]);
    piece(box[0],box[1],box[2],box[3],floor,top,t?'tier':'base');
    floor=top;
    const ins=[0,1,2,3].map(k=>Math.min(.17*(k<2?lot.w:lot.d),2+lotHash(i,10+k+t*4)*4.5));
    if(lot.row===0){if(side<0)ins[1]=0;else ins[0]=0;}
    box=[box[0]+ins[0],box[1]-ins[1],box[2]+ins[2],box[3]-ins[3]];
  }
  // Broken top corner on burnt lots (the corner away from the street; the centre keeps the full height).
  const notch=lot.kind!=='highrise'&&hot*lotHash(i,20)>.42&&lot.h-floor>12;
  if(notch){
    const cw=(box[1]-box[0])*(.28+.14*lotHash(i,21)),cd=(box[3]-box[2])*(.28+.14*lotHash(i,22)),nh=Math.min(lot.h-floor-4,7+lotHash(i,23)*9);
    const sx=lot.row===0?side:(lotHash(i,24)<.5?-1:1),sz=lotHash(i,25)<.5?-1:1;
    piece(box[0],box[1],box[2],box[3],floor,lot.h-nh,'tier');
    // The L-shaped crown: the tier minus the broken corner.
    const cx=sx<0?box[0]+cw:box[1]-cw,cz=sz<0?box[2]+cd:box[3]-cd;
    if(sx<0){piece(cx,box[1],box[2],box[3],lot.h-nh,lot.h,'crown');piece(box[0],cx,sz<0?cz:box[2],sz<0?box[3]:cz,lot.h-nh,lot.h,'crown');}
    else{piece(box[0],cx,box[2],box[3],lot.h-nh,lot.h,'crown');piece(cx,box[1],sz<0?cz:box[2],sz<0?box[3]:cz,lot.h-nh,lot.h,'crown');}
  }else piece(box[0],box[1],box[2],box[3],floor,lot.h,tiers?'tier':'base');
  return pieces;
}
const lots=[...towers,...rim,...highRises];
export const massings=lots.map((lot,i)=>massing(lot,i)).flat();
// Rooftop plant on the full-height crown: fans and duct housings (boxes), water tanks (cylinders, see roofTanks).
// Kept 4.5 m off the lot centre and off the street-side 9 m strip of avenue roofs (battery mounts).
function plant(){
  const units=[],tanks=[];
  lots.forEach((lot,i)=>{
    if(lot.ruin)return;
    const crown=massings.filter(m=>m.lot===lot.id&&m.h===lot.h);
    const side=Math.sign(lot.x)||1,n=lot.kind==='highrise'?4:1+Math.floor(lotHash(i,30)*3);
    // k < n: plant boxes; k === n: a water tank on about half the roofs.
    for(let k=0;k<=n;k++){
      const tank=k===n;if(tank&&lotHash(i,40)>=.55)continue;
      const c=crown[Math.floor(lotHash(i,31+k)*crown.length)];if(!c)continue;
      const w=tank?0:2.6+lotHash(i,32+k)*3.6,d=tank?0:2.2+lotHash(i,33+k)*3,r=tank?1.8+lotHash(i,41)*1.4:0;
      const ex=(tank?r:w/2)+1.2,ez=(tank?r:d/2)+1.2;
      if(c.w<2*ex+1||c.d<2*ez+1)continue;
      const x=c.x+(lotHash(i,34+k)-.5)*(c.w-2*ex),z=c.z+(lotHash(i,35+k)-.5)*(c.d-2*ez);
      if(Math.hypot(x-lot.x,z-lot.z)<4.5+Math.max(ex,ez))continue;
      if(lot.row===0&&side*(x-lot.x)>lot.w/2-9-ex)continue;
      if(tank)tanks.push({id:`${lot.id}-tank`,x,z,r,bottom:lot.h,h:lot.h+3.2+lotHash(i,42)*2.4});
      else units.push({id:`${lot.id}-plant-${k}`,x,z,w,d,bottom:lot.h,h:lot.h+1.5+lotHash(i,36+k)*2.1,kind:'plant'});
    }
  });
  return {units,tanks};
}
export const {units:roofPlant,tanks:roofTanks}=plant();
// Zone A street wrecks: burnt-out cars along the curb lanes and rubble at the building feet (solid, low).
export const streetWrecks=(()=>{
  const out=[];
  for(let k=0;k<26;k++){
    const s=60+k*22+lotHash(k,50)*12;if(s>630||inCrossing(s-6,s+6))continue;
    const side=lotHash(k,51)<.5?-1:1,car=lotHash(k,52)<.62;
    const x=side*(car?18+lotHash(k,53)*9:31.5+lotHash(k,54)*4);
    const p=point(s,x);
    out.push(car?{id:'plaza-car-'+k,x:p.x,z:p.z,w:2.1,d:4.6,h:1.5,kind:'car'}
      :{id:'plaza-rubble-'+k,x:p.x,z:p.z,w:3+lotHash(k,56)*3,d:3+lotHash(k,57)*4,h:.9+lotHash(k,58)*1.3,kind:'rubble'});
  }
  return out;
})();
export const blocks=[...massings,...roofPlant,...streetWrecks,...evacPods,...wrecks,...barricades];

// Disposal batteries (자동 폐기 포대 = EM·EG). Rooftop EM mortars and street EG guns.
const roof=(s,x)=>{
  const hit=towers.find(b=>Math.abs(b.x-x)<b.w/2-3&&Math.abs(b.z-(origin-s))<b.d/2-3);
  return hit?{...point(s,x),top:hit.h,on:hit.id}:null;
};
const roofMount=(id,s,side,kind)=>{
  // The nearest row-1 roof to the asked station on that side.
  const pick=towers.filter(b=>b.row===0&&!b.ruin&&Math.sign(b.x)===side).sort((a,b)=>Math.abs(station(a.z)-s)-Math.abs(station(b.z)-s))[0];
  return {id,kind,x:pick.x-side*(pick.w/2-4),z:pick.z,top:pick.h,on:pick.id};
};
export const batteries=[
  {id:'plaza-eg-1',kind:'EG',...point(214,-17),top:3.2,on:'plaza-barricade-0'},
  {id:'plaza-eg-2',kind:'EG',...point(214,17),top:3.2,on:'plaza-barricade-1'},
  roofMount('plaza-em-1',380,-1,'EM'),
  roofMount('plaza-em-2',540,1,'EM'),
  {id:'plaza-eg-3',kind:'EG',...point(838,-30),top:3.2,on:'plaza-barricade-2'},
  {id:'plaza-eg-4',kind:'EG',...point(838,30),top:3.2,on:'plaza-barricade-3'},
];
export {roof};

// Allies at the crossing (Zone B): Sonnet holds the pod line, Gem covers from above.
export const sonnetPost=point(922,-6,6);
export const gemPost=point(890,26,62);
export const joinPoint=point(905,0,0);

export const start=point(0,0,0);
export const checkpointsAt={
  b:{...point(650,0,0),id:'plaza-b-checkpoint'},
  supply:{...point(944,0,0),id:'plaza-c01-supply'},
};
// The wreck scan (T-10): the burnt armour at the collapsed body.
export const scanRadius=48,scanSeconds=1.6;

// C-01 (scale 1.3 of the six-chapter model = 52 m with its stacks). Model-local metres (+X left, +Z forward).
export const c01Scale=1.3;
// C-01 stands just north of the fountain (its legs straddle the basin; its own position stays off the drums).
export const c01Start={...point(1288,0,0),yaw:0};
// Standing body: the boss unit's sphere sits on the thorax; the back plate is a standable top.
export const c01Body={center:30,radius:13.5,back:{along:-5,length:17,width:11.5,top:40.5},crouch:13};
// Body push-out (the thorax and abdomen are solid to the pilot; the thin legs are not).
export function bodyTop(u){return c01Body.back.top-(u?.crouch??0);}
export function onBack(body,u){
  if(!u||u.hp<=0||u.departed)return false;
  const yaw=u.yaw,fx=Math.sin(yaw),fz=-Math.cos(yaw);
  const dx=body.x-u.x,dz=body.z-u.z,along=dx*fx+dz*fz-c01Body.back.along,across=dx*fz-dz*fx;
  return (along/c01Body.back.length)**2+(across/c01Body.back.width)**2<=1;
}
