export const archiveZones={A:[0,580],B:[580,1180],C:[1180,1620],D:[1620,2150]};
export const archiveInk={navy:0x111827,ivory:0xd6cbb0,ochre:0xd97706,gold:0xf59e0b,alarm:0xef4444};
export const gates=[156,324,498];
export const gateWidth=30,gateTop=14,ductX=46,ductTop=13;
export const watchScan={range:82,halfAngle:Math.acos(.82)};
export const station=z=>1080-z;
export const ground=s=>s<580?-30*Math.max(0,s)/580:-30;
export function archivePoint(s,x=0,height=ground(s)){return {s,x,z:1080-s,height};}
export const volume=(id,s,x,w,d,bottom,h)=>({id,x,z:1080-s,w,d,bottom,h,kind:'archive'});
export const shelves=Array.from({length:12},(_,i)=>volume('archive-stack-'+i,
  697+Math.floor(i/4)*182+(i%2?15:0),[-66,-23,23,66][i%4],14,103,-30,30));
export const terminals=[archivePoint(697,-66,30),archivePoint(894,23,30),archivePoint(1061,66,30)].map((p,i)=>({
  ...p,id:'archive-terminal-'+(i+1),name:'기밀 단말 '+(i+1),radius:16,
}));
export const court=archivePoint(1350);
export const constitution=archivePoint(1328,96);
export const columns=Array.from({length:8},(_,i)=>{
  const a=(i+.5)*Math.PI/4;
  return volume('archive-marble-'+i,court.s+76*Math.cos(a),76*Math.sin(a),10,10,-30,61);
});
export const doors={
  vault:volume('archive-vault-door',1175,0,88,6,-30,105),
  escape:volume('archive-escape-door',1494,0,89,7,-30,105),
};
export const shutters=[
  {s:1848,y:26,gap:-19},{s:1940,y:79,gap:19},{s:2024,y:132,gap:-19},
].map(({s,y,gap},i)=>({id:'archive-shutter-'+i,s,y,gap,depth:68,...archivePoint(s,0,y)}));
export const escapeRise=[archivePoint(1791,0,-24),...shutters.map(p=>archivePoint(p.s,p.gap,p.y+7)),
  archivePoint(2095,0,180),archivePoint(2150,0,180)];
export const exit=escapeRise.at(-1);
export const Shaft={start:1760,width:39,updraft:20,cycle:15};
// COLLIDE-5: the extraction deck (s 2070 on, top 180.3 m with its rails) is solid now. The updraft cap used to reach
// 180 m only at the deck's lip, so the way onto it was a 1 m engine step (a speed spike); over the last 15 m before
// the deck the cap is 181 m, so a frame flies over the lip.
export const shaftCeiling=s=>s>=2055?181:Math.min(180,-9+(s-Shaft.start)*.61);
export function shutterState(run,p){
  const phase=((run.time-run.archive.escapeAt-(p.s-shutters[0].s)*.011)%Shaft.cycle+Shaft.cycle)%Shaft.cycle;
  const close=run.time-run.archive.escapeAt<10?0:Math.max(0,Math.min(1,(phase-10)/1.4,(15-phase)/.75));
  return {close,gap:p.gap,width:39+(12-39)*close};
}
const sidewalls=[-1,1].flatMap(side=>[
  volume('archive-drain-wall',286,side*64,8,604,-45,52),
  volume('archive-reading-wall',879,side*103,6,600,-42,105),
  volume('archive-vault-bend',1190,side*73,56,56,-42,110),
  volume('archive-court-wall',1350,side*125,10,280,-42,110),
  volume('archive-egress-collar',1488,side*92,96,44,-42,110),
  volume('archive-egress-wall',1555,side*49,10,132,-42,105),
  volume('archive-cooling-wall',1890,side*45,10,530,-42,216),
]);
const ductGirders=gates.flatMap(s=>[-1,1].map(side=>volume('archive-duct',s,side*ductX,24,70,7,ductTop)));
const scanBaffles=[-1,1].map(side=>volume('archive-duct-baffle',345,side*37,2.7,490,-31,18));
const securityPiers=gates.flatMap(s=>[-1,1].map(side=>volume('archive-gate-pier',s,side*33,4,7,ground(s),gateTop)));
const endWall=volume('archive-back-wall',-22,0,144,5,-42,100);
const galleryWalks=[-1,1].flatMap(side=>[655,833,1011].map(s=>volume('archive-upper-gallery',s,side*87,14,80,42,45)));
export const galleryBridges=[756,937,1119].map(s=>volume('archive-gallery-bridge',s,0,180,12,42,45));
export const archiveBlocks=[endWall,...sidewalls,...ductGirders,...scanBaffles,...securityPiers,...galleryWalks,...galleryBridges,...shelves,...columns];
export const archiveClutter=Object.entries(archiveZones).flatMap(([zone,[start,end]])=>
  Array.from({length:Math.ceil((end-start)/100)*3},(_,i)=>({
    zone,s:Math.min(end-3,start+12+i*31),side:i%2?1:-1,style:i%3,
  })));
export const archiveMotion={
  A:['laser sweep','data motes','drone patrol','warning lamps'],
  B:['terminal rotors','data motes','server pulses'],
  C:['constitutional hologram','data motes','seal rotation'],
  D:['fire shutters','updraft tracers','exit strobes'],
};

