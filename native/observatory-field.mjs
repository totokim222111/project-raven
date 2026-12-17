import {deckRamp} from './field-terrain.mjs';

export const ink={ivory:0xf4efdc,violet:0x1b1528,gold:0xfde047,pastel:0xc084fc,sapphire:0x2563eb,starlight:0xe0f2fe,amber:0xf59e0b};
export const point=(id,name,d,height,x=0,radius=24)=>({id,name,x,z:975-d,height,radius});
export const entry=[
  point('walkway','환각 회랑 진입로',0,0),
  point('gallery','중앙 렌더링 갤러리',500,30),
  point('dome','상부 유리 돔',1100,48),
  point('deck','궤도 망원경 데크',1550,68)
];
export const library=point('library','출처 요정의 서재',825,50,79,19);
export const projectorPoints=[
  point('projector-1','환각 프로젝터',555,30,-41),
  point('projector-2','환각 프로젝터',690,30,40),
  point('projector-3','환각 프로젝터',870,30,-45),
  point('projector-4','환각 프로젝터',1005,30,40)
];
const frame=0x584d69, stone=0xaaa2a3, metal=0x171c33;
const venues=[],blocks=[],ramps=[],disks=[],pigmentPanels=[],buildingKit=[],cameraWalls=[];
// Bottom-pivot placements in metres, yaw in radians. The ids also identify the collision shells.
export const stage4AColumnPlacements={};
function panel(color,corners){pigmentPanels.push({ink:color,corners});}
function floorInk(a,b,x0,x1,color,offset=.065){
  panel(color,[[x0,a.height+offset,a.z],[x1,a.height+offset,a.z],[x1,b.height+offset,b.z],[x0,b.height+offset,b.z]]);
}
function venue(p,fixture){
  const site={anchor:[p.x,p.z],parts:[],blocks:[],...fixture};venues.push(site);
  return site.parts;
}
function box(parts,x,y,z,w,h,d,color,emission=0){
  parts.push(['box',x,y,z,w,h,d,color,0,0,0,emission]);
}
function solid(parts,id,x,floor,z,w,h,d,color){
  if(color!==undefined)box(parts,x,floor+h/2,z,w,h,d,color);
  blocks.push({id,kind:'landmark',x,z,w,d,bottom:floor,h:floor+h});
}
function beam(parts,from,to,w,color,emission=0){
  parts.push(['beam',from,to,w,color,w,emission]);
}
function fitting(module,id,x,y,z,yaw,scale=[1,1,1],roll=0){
  buildingKit.push({module,id,position:[x,y,z],yaw,scale,roll,focus:9*scale[1]});
  if(id.startsWith('dome-wall/'))cameraWalls.push({x,z,w:24*scale[0],d:3.4*scale[2],bottom:y,h:y+20*scale[1],yaw});
}
function arcade(id,side,x,y,z,count,grade=0,scaleY=1){
  for(let i=0;i<count;i++){
    const along=(i-(count-1)*.5)*16;
    fitting('marble-arcade',id+'/'+i,side*x,y-along*grade,z+along,side*-Math.PI/2,
      [Math.hypot(1,grade),scaleY,1],-side*Math.atan(grade));
  }
}
function runwayLine(x,z,length,width,color){
  const cuts=[0,.08,.92,1],weights=[0,1,1,0];
  for(let i=0;i<3;i++){
    const a=z+(cuts[i]-.5)*length,b=z+(cuts[i+1]-.5)*length;
    pigmentPanels.push({ink:color,corners:[[x-width/2,68.068,a],[x+width/2,68.068,a],
      [x+width/2,68.068,b],[x-width/2,68.068,b]],fade:[weights[i],weights[i],weights[i+1],weights[i+1]]});
  }
}
function ramp(a,b,width,color){
  if(!a.x&&!b.x){
    const band=color===ink.violet?ink.violet:color===metal?0x232d3e:ink.ivory;
    floorInk(a,b,-width/2+.15,width/2-.15,band);
    const accent=color===metal?ink.starlight:ink.ivory;
    for(const s of [-1,1])floorInk(a,b,Math.min(s*(width/2-2.6),s*(width/2-2.2)),Math.max(s*(width/2-2.6),s*(width/2-2.2)),accent,.085);
  }
  const x=b.x-a.x,z=b.z-a.z,length=Math.hypot(x,z),depth=3;
  ramps.push({a,b,width,color,length,depth,dx:x/length,dz:z/length,grade:(b.height-a.height)/length,
    bottom:Math.min(a.height,b.height)-depth,top:Math.max(a.height,b.height),local:{x:0,z:0,w:width,d:length,h:0,bottom:-depth}});
}
function marker(parts,p,color=ink.amber){
  for(const side of [-1,1]){
    const x=p.x+side*5,y=p.height;
    beam(parts,[x,y+.2,p.z-5],[x,y+.2,p.z+5],.34,color,1);
    beam(parts,[x,y+.2,p.z+5],[x-side*3,y+.2,p.z+5],.34,color,1);
    beam(parts,[x,y+.1,p.z],[x,y+13,p.z],.32,color,1);
  }
}

const corridor=venue(entry[0]);
ramp(point('','',-35,0),entry[0],85,stone);
ramp(entry[0],point('','',480,30),85,ink.violet);
for(let d=47;d<480;d+=59){
  const z=975-d,y=d/16;
  for(const s of [-1,1]){
    const x=s*34;
    for(const offset of [15,22]){
      const a=point('','',d-7,(d-7)/16),b=point('','',d+8,(d+8)/16),rail=s*offset;
      floorInk(a,b,rail-1.15,rail+1.15,ink.ivory,.094);
    }
    const id='marble/'+s+'/'+d;
    stage4AColumnPlacements[id]={position:[x,y-1,z],yaw:0,size:[7.5,24,8]};
    solid(corridor,id,x,y-1,z,7.5,24,8);
    fitting('marble-column',id,x,y-.13,z,0,[1.78,1.05,1.84]);
    arcade('violet-panel/'+s+'/'+d,s,41,y-.18,z+3,s===1&&d%2?3:2,1/16,[.91,1.02,1.13][(d+s+1)%3]);
    if([106,165,342,460].includes(d)){
      fitting('gallery-wall','corridor-inlay/'+s+'/'+d,s*43.65,y+.10,z+3,s*-Math.PI/2,[.72,.92,.53]);
    }
  }
}
for(const [i,[x,z,level]] of [[-25,878,1.05],[24,736,1.32],[-27,604,.82]].entries()){
  const y=(975-z)/16;
  ramps.push(deckRamp(x,z+13,z,10,y-13/16,y+level,stone),
    deckRamp(x,z,z-13,10,y+level,y+13/16,stone));
  solid(corridor,'corridor-apron/'+i,x+Math.sign(x)*4,y+level-.1,z,2.2,1.2,5.8,frame);
}

const gallery=venue(entry[1]);
ramp(point('','',480,30),point('','',695,30),134,ink.violet);
ramp(point('','',695,30),point('','',751,32.2),134,ink.violet);
ramp(point('','',751,32.2),point('','',814,30),134,ink.violet);
ramp(point('','',814,30),point('','',1015,30),134,ink.violet);
ramp(point('','',1015,30),entry[2],89,stone);
ramp(point('','',675,30,49),point('','',805,50,77),25,stone);
solid(gallery,'library-floor',79,47,library.z-5,43,3,57,ink.ivory);
for(const x of [59,99])solid(gallery,'library-side/'+x,x,50,library.z-11,3,17,45,ink.violet);
marker(gallery,library);
for(const [i,[x,z,y,h]] of [[-26,408,30,.8],[24,350,30,1.36],[-31,114,30,1.65]].entries()){
  ramps.push(deckRamp(x,z+12,z,11,y,y+h,stone),deckRamp(x,z,z-12,11,y+h,y,stone));
  solid(gallery,'gallery-apron/'+i,x+Math.sign(x)*4,y+h-.12,z,2.5,1.1,6,frame);
}
for(const d of [535,650,770,900,990]){
  const z=975-d;
  for(const s of [-1,1]){
    const id='gallery-buttress/'+s+'/'+d;
    solid(gallery,id,s*57,29,z,7,28,7);
    fitting('marble-column',id,s*57,30,z,0,[1.65,1.22,1.65]);
    if(d!==770||s<0)arcade('gallery-arcade/'+s+'/'+d,s,63,d===770?31.5:29.9,z,d===650||d===900?3:2,0,d===650&&s<0?1.25:1.47);
  }
  beam(gallery,[-64,67,z],[64,67,z],2.4,frame);
  solid(gallery,'gallery-canopy/'+d,0,67,z,130,2.2,88,ink.violet);
  for(const x of [-39,39])beam(gallery,[x,66.85,z-39],[x,66.85,z+39],1.05,ink.pastel,.72);
}
for(const [i,d] of [593,728,922].entries()){
  const z=975-d,side=i%2?1:-1;
  const id='gallery-wall/'+i;
  solid(gallery,id,side*41,30,z,50,21,3);
  fitting('gallery-wall',id,side*41,30,z,0,[50/24,1.05,.98]);
  venue(point('','',d,30),{fixture:'illusion'});
  const edge=venue(point('','',d,30),{fixture:'passage'});
  for(const x of [-side*15-30,-side*15+30])beam(edge,[x,30,z],[x,52,z],.6,ink.amber,1);
  beam(edge,[-side*15-30,52,z],[-side*15+30,52,z],.6,ink.amber,1);
}
for(const p of projectorPoints){
  solid(gallery,p.id+'-base',p.x,p.height-1,p.z,6,1.2,6,stone);
  const parts=venue(p,{fixture:'projector',target:p.id});
  marker(parts,p);
}
const sourceFairy=venue(library);
for(const side of [-1,1]){
  const x=79+side*18.37;
  for(let bay=0;bay<5;bay++){
    const z=library.z+7-bay*8.5;
    box(sourceFairy,x,58.5,z,.34,15.7,7.8,bay%2?0x494057:0x574960);
    box(sourceFairy,x-side*.21,58.55,z+3.6,.21,15.54,.30,0xaca2ad);
    box(sourceFairy,x-side*.24,60.65,z,.14,.16,6.65,ink.gold,.64);
    box(sourceFairy,x-side*.24,64.55,z,.19,1.1,6.8,0x3e364d);
    for(let shelf=0;shelf<3;shelf++){
      box(sourceFairy,x-side*.42,52.2+shelf*2.1,z,1.05,.16,6.5,0x282436);
      box(sourceFairy,x-side*.57,52.7+shelf*2.1,z+(bay%2?1:-1),.63,.86,2.2,
        [0x557294,0x725b8f,0x9b7a59][(bay+shelf)%3]);
    }
  }
  box(sourceFairy,x-side*.40,50.66,library.z-11,1.0,1.28,43,0x222335);
  box(sourceFairy,x-side*1.04,50.045,library.z-11,1.35,.08,42.7,0x2d2738);
  const entranceZ=library.z+11.6;
  box(sourceFairy,x+side*1.95,58.45,entranceZ,2.72,16.5,.27,0x625268);
  box(sourceFairy,x+side*1.55,58.53,entranceZ+.15,.21,16.4,.13,0xab8e64,.38);
  box(sourceFairy,x+side*1.95,50.7,entranceZ+.18,2.85,1.27,.40,0x252331);
  floorInk({height:50,z:library.z+17},{height:50,z:library.z-31},x-side*1.82-.12,x-side*1.82+.12,0xbda260);
}
for(const x of [64,92])for(const y of [52,55,58,61])
  box(sourceFairy,x,y,library.z-18,8,.26,3,ink.gold,.83);
box(sourceFairy,79,53,library.z-19,5,5,2,ink.pastel,.84);

const dome=point('','',1300,48,0,110), deck=point('','',1750,68,0,140);
ramp(entry[2],point('','',1200,48),90,ink.violet);
disks.push({...dome,depth:4,color:ink.violet,deckInk:ink.violet},{...deck,depth:4,color:metal,deckInk:0x171d2b});
ramp(point('','',1398,48),point('','',1490,48),86,ink.violet);
ramp(point('','',1490,48),point('','',1608,68),80,metal);
ramps.push(deckRamp(47,-301,-321,16,48,50,0x363244),deckRamp(47,-321,-340,16,50,48,0x363244));
ramps.push(deckRamp(59,-737,-757,16,68,70.3,0x252c3e),deckRamp(59,-757,-776,16,70.3,68,0x252c3e));
ramps.push(deckRamp(-32,-708,-725,12,68,68.82,0x252c3e),deckRamp(-32,-725,-744,12,68.82,68,0x252c3e));
const truss=venue(dome);
solid(truss,'armillary-base',0,48,dome.z,15,4,15,stone);
for(const side of [-1,1])for(const end of [-1,1]){
  fitting('gallery-wall',`dome-wall/${side}/${end}`,side*51,48,dome.z+end*64,
    end===1?side*-Math.PI*.29:side*-Math.PI*.69,[1.27,1.17,1]);
}

const scope=venue(deck), metalDeck=0x24293e;
for(const side of [-1,1]){
  const x=side*83,z=deck.z-14;
  runwayLine(x,deck.z,194,.65,0x788594);
  solid(scope,'scope-base/'+side,x,68,z,22,10,22,ink.starlight);
  arcade('scope-arcade/'+side,side,49,68,deck.z+side*8,3,0,1.18);
  for(const end of [-1,1])fitting('marble-column',`scope-column/${side}/${end}`,side*49,68,deck.z+end*36+side*8,0,[1.18,1.22,1.18]);
  const hatch=venue(deck,{fixture:'hatch',side});
  for(const n of [-29,-17,-5,7,19,31]){
    box(hatch,side*21,91,entry[3].z+n,42,1.8,10.7,n%3===0?0x9b929b:0x827b88);
    beam(hatch,[side*3,89.94,entry[3].z+n+4.3],[side*41,89.94,entry[3].z+n+4.3],.66,0x49445a);
    box(hatch,side*35,89.88,entry[3].z+n,5.8,.22,3.7,0x48475d);
    box(hatch,side*4,89.91,entry[3].z+n,2,.24,1.6,0x89a8dd,.66);
  }
}
for(const [x0,x1,color] of [[-60,-59,0x496591],[-15.8,-12,0x879bac],[-12,-11.2,ink.sapphire],
  [11.2,12,ink.sapphire],[12,15.8,0x879bac],[60,61,0x496591]]){
  for(let offset=-108;offset<=108;offset+=18)
    runwayLine((x0+x1)/2,deck.z+offset,13,(x1-x0)*(color===ink.sapphire?1.5:.5),
      color===ink.sapphire?ink.sapphire:0x637180);
}
// Runway lights follow the rail edges, clear of the deck's panel seams.
for(const x of [-27,-13.6,13.6,27])for(let offset=-93;offset<=93;offset+=15.5)
  runwayLine(x,deck.z+offset,10.2,1.275,0x8392a5);
for(const x of [-31,31])for(let offset=-94;offset<=113;offset+=23)
  runwayLine(x,deck.z+offset,17,3.5,ink.sapphire);
for(const x of [-61,61])for(let offset=-93;offset<=93;offset+=31)
  runwayLine(x,deck.z+offset,23,3.2,ink.sapphire);
for(const x of [-5.5,5.5])for(let offset=-82;offset<=100;offset+=26)
  runwayLine(x,deck.z+offset,14,1.45,ink.sapphire);
for(const [i,offset] of [-76,-51,-26,-1,24,49,74,99].entries()){
  const start=point('','',1750-offset,68),end=point('','',1751.1-offset,68);
  for(const x of i%2?[-47,24]:[-23,46])
    floorInk(start,end,x-7.6,x+7.6,ink.sapphire,.075);
}
for(let i=0;i<24;i++){
  const a=i*Math.PI/12;
  scope.push(['plate',Math.sin(a)*131,69,deck.z+Math.cos(a)*131,13,1.25,3,i%3?0x59687f:metalDeck,0,a]);
  scope.push(['box',Math.sin(a)*129.4,69.1,deck.z+Math.cos(a)*129.4,3,.20,.26,0x83b2fc,0,a,0,.70]);
}
marker(truss,entry[2]);
marker(scope,entry[3]);
for(const [x0,x1,color] of [[-40,-38,0xb6965d],[39,41,0x8c73ac]]){
  floorInk(point('','',1105,48),point('','',1387,48),x0,x1,color,.095);
  for(const d of [1135,1173,1220,1270,1320,1370])
    floorInk(point('','',d,48),point('','',d+2,48),x0,x1,ink.violet,.108);
}
for(const side of [-1,1])for(const d of [1103,1147,1197,1257,1317,1367]){
  const x=side*24;
  floorInk(point('','',d,48),point('','',d+24,48),x-1.65,x+1.65,0xca89ff,.097);
}
export const observatoryField={venues,blocks,ramps,disks,pigmentPanels,buildingKit,cameraWalls};
