import {campaignWorld} from './campaign-world.mjs';
import * as T from 'three';
import {Batch} from './geometry.mjs';
import {addPerimeter,attachDistrict} from './field-districts.mjs';
import {makeSky} from './sky.mjs';
import {opticalBox} from './optics.mjs';
import {addRavenRamps,cutWalls} from './deck-relief.mjs';
import {addDeck} from './yard-deck.mjs';
import {addFieldObjects,civilWorks,isOutcrop,outcrop,rockMaterial} from './login-terrain.mjs';
import {addHarbor,portStructure} from './harbor-works.mjs';

const dark=0x34474f,deep=0x24363e,mid=0x647982,edge=0xa6b1ac,cream=0xd4ceb3;
const rust=0xa76d4e,amber=0xffa247,cyan=0x89e5d8,red=0xfb7852;
const bodyColor={rack:0x536875,control:0x71817e,cooler:0x99a9a6,vent:0x697c82,relay:0x465b69,gate:0x596d73,ruin:0x806f5f};

function roofFan(b,x,y,z,diam){
  b.part('round',x,y+.06,z,diam,.24,diam,deep);
  b.part('ring',x,y+.25,z,diam*1.05,diam*1.05,diam*.46,edge,-Math.PI/2);
  for(let n=0;n<5;n++)b.part('box',x,y+.24,z,diam*.69,.16,diam*.10,mid,0,n*Math.PI/5);
  b.part('round',x,y+.31,z,diam*.20,.26,diam*.20,cream);
}
function frontPanels(b,box){
  const {x,z,w,h,d,kind}=box;
  for(const side of [-1,1]){
    const face=z+side*(d/2+.04);
    b.part('box',x,h*.49,face,w*.81,h*.62,.18,deep);
    if(kind==='rack'||kind==='vent'||kind==='cooler'){
      const layers=kind==='rack'?5:8;
      for(let i=0;i<layers;i++){
        const y=h*(.22+.56*i/layers);
        b.part('box',x,y,face+side*.11,w*.76,Math.max(.21,h*.018),.35,mid);
      }
      for(let i=-1;i<=1;i++)b.part('box',x+i*w*.25,h*.50,face+side*.24,.40,h*.62,.33,edge);
    }else if(kind==='control'){
      for(let n=0;n<4;n++){
        b.part('box',x,h*(.31+n*.113),face+side*.17,w*.76,h*.040,.20,0x36555f);
        b.part('box',x+(n%2?-.18:.18)*w,h*(.31+n*.113),face+side*.31,w*.19,h*.018,.10,cyan,0,0,0,.32);
      }
    }else if(kind==='ruin'){
      for(let i=-1;i<=1;i++){
        const xx=x+i*w*.22;
        b.part('box',xx,h*.51,face+side*.11,w*.044,h*.76,.4,rust);
        b.link([xx-w*.08,h*.22,face+side*.28],[xx+w*.08,h*.64,face+side*.28],.59,mid);
      }
    }else{
      const light=kind==='gate'?amber:cyan;
      for(const s of [-1,1]){
        b.part('box',x+s*w*.34,h*.57,face+side*.18,w*.055,h*.64,.39,edge);
        for(let i=0;i<6;i++)
          b.part('box',x+s*w*.26,h*(.30+i*.086),face+side*.30,w*.055,h*.066,.23,light,0,0,0,.82);
      }
      for(let i=1;i<=3;i++)b.part('box',x,h*i*.235,face+side*.17,w*.72,h*.018,.34,mid);
    }
    b.part('box',x,h*.16,face+side*.17,w*.72,.23,.31,kind==='relay'?cyan:amber,0,0,0,.44);
  }
}
function blockBody(b,box){
  const {x,z,w,d,h,kind}=box,col=bodyColor[kind]||mid;
  // The solid walls, roof and four outside uprights follow the physics box.
  b.part('box',x,h*.50,z,w-.12,h-.16,d-.12,col);
  b.part('box',x,h*.08,z,w,h*.16,d,dark);
  b.part('box',x,h-.14,z,w,.28,d,edge);
  const rib=Math.min(1.35,w*.05);
  for(const side of [-1,1]){
    const xx=x+side*w*.487;
    for(const end of [-1,1])
      b.part('box',xx,h*.51,z+end*d*.456,rib,h*.96,d*.044,edge);
    b.part('box',xx,h*.55,z,rib,h*.51,d*.72,mid);
    for(let j=-1;j<=1;j++)b.part('box',xx+side*rib*.36,h*.44,z+j*d*.20,rib*.53,h*.63,d*.026,col);
    b.part('box',xx+side*rib*.40,h*.78,z,rib*.51,h*.018,d*.65,kind==='relay'?cyan:cream,0,0,0,.19);
  }
  frontPanels(b,box);
  if(kind==='cooler'||kind==='vent'){
    const diam=Math.min(w*.74,d*.36);
    for(const side of [-1,1])roofFan(b,x,h,z+side*d*.23,diam);
  }else{
    for(const side of [-1,1]){
      b.part('box',x+side*w*.25,h+.04,z,w*.37,.14,d*.75,dark);
      for(let i=-1;i<=1;i++)b.part('box',x+side*w*.25,h+.16,z+i*d*.23,w*.31,.14,d*.044,mid);
    }
    if(kind==='relay'||kind==='gate')
      for(const side of [-1,1])b.part('box',x+side*w*.41,h+.22,z,w*.08,.38,d*.54,kind==='relay'?cyan:amber,0,0,0,.94);
  }
}
function coolingPlant(b,plant){
  const [base,...stacks]=plant.volumes;
  blockBody(b,{...base,kind:'vent'});
  for(const stack of stacks){
    const {x,z,w,d,h}=stack,rise=h-base.h;
    b.part('round',x,base.h+rise*.49,z,w*.86,rise,d*.86,0xabb3aa);
    // Corner columns and the upper fan surround share the stack's collision envelope.
    for(const sx of [-1,1])for(const sz of [-1,1])
      b.part('box',x+sx*w*.453,base.h+rise*.50,z+sz*d*.453,w*.085,rise,d*.085,mid);
    for(const t of [.14,.45,.81]){
      b.part('round',x,base.h+t*rise,z,w*.97,rise*.087,d*.97,t===.45?rust:edge);
      b.part('box',x,base.h+t*rise,z,w,rise*.046,d,mid);
    }
    b.part('box',x,h-.45,z,w,.9,d,cream);
    roofFan(b,x,h,z,w*.90);
  }
}
function relayArray(b,plant){
  const [base,equipment,array]=plant.volumes;
  blockBody(b,{...base,kind:'rack'});
  const [x,z]=[array.x,array.z],midH=equipment.h,span=array.h-midH;
  b.part('box',x,(midH+base.h)/2,z,equipment.w,midH-base.h,equipment.d,mid);
  b.part('box',x,midH-.65,z,equipment.w,1.3,equipment.d,cream);
  for(const side of [-1,1]){
    const face=z+side*(equipment.d/2+.07);
    for(let i=-2;i<=2;i++)
      b.part('box',x+i*equipment.w*.16,(midH+base.h)*.50,face,equipment.w*.061,(midH-base.h)*.64,.26,dark);
  }
  b.part('box',x,midH+span*.50,z,array.w,span,array.d,dark);
  for(const side of [-1,1]){
    const front=z+side*(array.d*.5+.08);
    b.part('box',x,midH+span*.53,front,array.w*.82,span*.87,.40,deep);
    for(let n=0;n<6;n++){
      const yy=midH+span*(.16+n*.13);
      b.part('box',x,yy,front+side*.26,array.w*.78,span*.037,.25,edge);
      b.part('box',x,yy+.35,front+side*.44,array.w*.61,.27,.12,cyan,0,0,0,.83);
    }
    const xx=x+side*(array.w*.5+.12);
    b.part('box',xx,midH+span*.51,z,.32,span*.87,array.d*.74,cream);
    b.part('box',xx+side*.21,midH+span*.54,z,.23,span*.68,array.d*.19,cyan,0,0,0,.85);
  }
  b.part('box',x,array.h-.45,z,array.w+.3,.95,array.d+.4,cream);
  b.part('box',x,array.h+.27,z,array.w*.65,.40,array.d*.43,red,0,0,0,.9);
}
function controlHouse(b,plant){
  const [base,cabin]=plant.volumes;
  blockBody(b,{...base,kind:'rack'});
  const {x,z,w,d,h}=cabin,rise=h-base.h;
  b.part('box',x,base.h+rise*.5,z,w,rise,d,0x9baba7);
  b.part('box',x,base.h+rise*.59,z,w+.1,rise*.34,d+.1,0x365562);
  b.part('box',x,base.h+rise*.81,z,w+.5,rise*.055,d+.45,cream);
  for(const side of [-1,1]){
    const face=z+side*(d*.5+.13);
    for(let n=-3;n<=3;n++)b.part('box',x+n*w*.142,base.h+rise*.57,face,.40,rise*.41,.38,edge);
    b.part('box',x,base.h+rise*.38,face,w*.84,.35,.25,amber,0,0,0,.38);
  }
  b.part('box',x,h-.25,z,w,.5,d,cream);
}
function gantryLeg(b,box){
  const {x,z,w,d,h}=box;
  b.part('box',x,h*.50,z,w,h,d,0x886e53);
  for(const side of [-1,1]){
    const zz=z+side*(d/2+.11);
    b.part('box',x,h*.55,zz,w*.70,h*.82,.32,dark);
    for(let i=1;i<7;i++)
      b.link([x-w*.36,h*(i*.12),zz+side*.24],[x+w*.36,h*(i*.12+.085),zz+side*.24],.65,edge);
    for(const s of [-1,1])b.part('box',x+s*w*.41,h*.51,zz,w*.12,h*.98,.59,rust);
  }
  b.part('box',x,h*.91,z,w,h*.036,d+.2,amber);
}
function bulkhead(b,box){
  const {x,z,w,d,h}=box,face=z+d/2+.25;
  b.part('box',x,h/2,z,w,h,d,mid);
  b.part('box',x,h*.43,face,w*.83,h*.77,.58,deep);
  for(const side of [-1,1]){
    const xx=x+side*w*.209;
    b.part('box',xx,h*.42,face+.38,w*.394,h*.73,.31,0x748181);
    for(let j=0;j<9;j++)
      b.part('box',xx,h*(.11+.071*j),face+.6,w*.37,h*.028,.31,dark);
    b.link([xx-side*w*.165,h*.16,face+.87],[xx+side*w*.155,h*.64,face+.87],1.45,edge,.82);
    for(let i=0;i<7;i++){
      const yy=h*(.13+.102*i);
      b.part('box',x+side*w*.451,yy,face+.47,w*.035,h*.074,.6,i%3?cream:amber,0,0,0,i%3?0:.6);
    }
    b.part('box',x+side*.92,h*.42,face+1.02,.52,h*.77,.35,amber,0,0,0,.72);
  }
  b.part('box',x,h*.83,face+.5,w*.90,1.5,1.2,edge);
  b.part('box',x,h-.48,z,w,.96,d,cream);
}
function pipeStation(b,box){
  const [base,...ducts]=box.volumes;
  blockBody(b,{...base,kind:'rack'});
  for(const duct of ducts){
    const {x,z,w,d,h}=duct,rise=h-base.h,y=base.h+rise*.5;
    b.part('round',x,y,z,w,d,rise,0xa67851,Math.PI/2);
    for(let n=-2;n<=2;n++){
      const zz=z+n*d*.21;
      b.part('round',x,y,zz,w,1.45,rise,cream,Math.PI/2);
      for(const side of [-1,1])b.part('box',x+side*w*.47,y,zz,.62,rise,1.04,dark);
    }
    b.part('box',x,h-.3,z,w*.16,.59,d*.88,amber);
  }
}
function freightHold(b,box){
  const [base,...holds]=box.volumes;
  blockBody(b,{...base,kind:'rack'});
  for(const [i,hold] of holds.entries()){
    const {x,z,w,h,d}=hold,rise=h-base.h,paint=i?0x78888b:0xaa7159;
    b.part('box',x,base.h+rise*.5,z,w,rise,d,paint);
    for(const side of [-1,1]){
      const xx=x+side*(w*.5+.07);
      for(let row=-4;row<=4;row++)
        b.part('box',xx,base.h+rise*.50,z+row*d*.11,.28,rise*.89,.53,mid);
      const zz=z+side*(d*.5+.12);
      b.part('box',x,base.h+rise*.52,zz,w*.78,rise*.72,.18,dark);
      b.part('box',x,base.h+rise*.54,zz+side*.16,.43,rise*.67,.23,amber);
    }
    b.part('box',x,h-.19,z,w,.38,d,edge);
  }
}
function trackside(b,box){
  const {x,z,w,d,h,kind}=box;
  if(kind==='terminal'){
    b.part('box',x,h*.5,z,w,h,d,dark);
    b.part('plate',x,h*.19,z,w,h*.32,d,mid);
    for(const s of [-1,1]){
      b.part('box',x+s*w*.49,h*.61,z,.34,h*.70,d*.75,cream);
      b.part('box',x+s*w*.50,h*.66,z,.36,h*.54,d*.25,cyan,0,0,0,.96);
    }
    b.part('box',x,h*.90,z,w+.12,.86,d+.12,cyan,0,0,0,.9);
  }else if(kind==='valve'){
    b.part('box',x,h*.38,z,w,h*.76,d,0x997352);
    b.part('round',x,h*.78,z,w*.87,d,h*.42,0xe09556,Math.PI/2);
    const diameter=Math.min(h*.59,d*.48);
    for(const s of [-1,1]){
      const face=x+s*w*.502;
      b.part('box',face,h*.43,z,.26,h*.54,d*.80,dark);
      b.part('ring',face+s*.22,h*.40,z,diameter,diameter,diameter*.40,amber,0,Math.PI/2);
      for(let i=0;i<3;i++)
        b.part('box',face+s*.34,h*.40,z,.27,.38,diameter*.77,cream,i*Math.PI/3);
      for(const end of [-1,1])
        b.part('box',face,h*.52,z+end*d*.44,.37,h*.95,.51,edge);
    }
    b.part('box',x,h-.24,z,w*.67,.49,d*.90,0xedac64);
  }else{
    b.part('box',x,h*.50,z,w,h,d,0x9e654f);
    b.part('box',x,h*.12,z,w,h*.24,d,dark);
    for(const s of [-1,1]){
      const face=x+s*w*.506;
      for(let i=-3;i<=3;i++)b.part('box',face,h*.59,z+i*d*.142,.29,h*.75,.58,edge);
      b.part('box',face+s*.05,h*.64,z,.29,.38,d*.85,amber,0,0,0,.58);
    }
    b.part('box',x,h-.19,z,w,.38,d,cream);
  }
}
function building(b,box){
  if(!box.volumes&&['cooler','control','relay','pipeline','freight'].includes(box.kind))return blockBody(b,box);
  switch(box.kind){
    case 'valve':case 'terminal':case 'wagon':return trackside(b,box);
    case 'pipeline':return pipeStation(b,box);
    case 'freight':return freightHold(b,box);
    case 'cooler':return coolingPlant(b,box);
    case 'relay':return relayArray(b,box);
    case 'control':return controlHouse(b,box);
    case 'pylon':return gantryLeg(b,box);
    case 'bulkhead':return bulkhead(b,box);
    default:return blockBody(b,box);
  }
}
function transferGantry(b,stage,span,solids){
  const [a,c]=span.posts.map(id=>stage.blocks.find(s=>s.id===id));
  const x=(a.x+c.x)/2,z=a.z,width=c.x-a.x,h=Math.min(a.h,c.h)-1.3,depth=11;
  for(const side of [-1,1]){
    const zz=z+side*depth*.5;
    b.part('box',x,h,zz,width,1.4,1.05,0x8a654d);
    b.part('box',x,h+6.3,zz,width,.91,1.05,cream);
    for(let xx=a.x;xx<c.x-1;xx+=14){
      const right=Math.min(c.x,xx+14),center=(xx+right)/2;
      b.link([xx,h+.2,zz],[center,h+6.1,zz],.61,edge);
      b.link([center,h+6.1,zz],[right,h+.2,zz],.61,rust);
    }
  }
  b.part('box',x,h-.05,z,width,.53,depth,mid);
  b.part('box',a.x+width*.36,h-1.7,z,25,3.4,depth+1.0,0xa6754b);
  for(const side of [-1,1])
    b.part('round',a.x+width*.36+side*6,h-4.1,z,3.1,depth*.91,3.1,dark,Math.PI/2);
  solids.push(opticalBox(x,h+1.3,z,width,3.5,depth));
}
function gateHeader(b,stage,solids){
  const gate=stage.field?.gate;
  if(!gate)return null;
  const [left,right]=gate.posts.map(id=>stage.blocks.find(block=>block.id===id));
  if(!left||!right)return null;
  const x=(left.x+right.x)/2,z=(left.z+right.z)/2,width=right.x-left.x,h=Math.min(left.h,right.h)-1.5,d=Math.min(left.d,right.d)*.72;
  // The lintel clears the physical ceiling and each post is already a solid stage block.
  solids.push(opticalBox(x,h+3.2,z,width,7.8,d));
  const badge={x,y:h+3.1,z:z+d*.5+.7};
  if(stage.buildingPlacements?.['gate-01-lintel'])return badge;
  b.part('box',x,h+3.2,z,width,5.8,d,mid);
  b.part('box',x,h+.05,z,width,1.0,d,deep);
  b.part('box',x,h+6.6,z,width+3,.72,d+.8,cream);
  for(const side of [-1,1]){
    const zz=z+side*(d*.5+.26);
    for(let t=-width*.5+4;t<width*.5-6;t+=12){
      b.link([x+t,h+.7,zz],[x+t+6.2,h+5.9,zz],.68,edge);
      b.part('box',x+t+4,h+1.7,zz+side*.16,4.4,.38,.25,amber,0,0,0,.85);
    }
  }
  return badge;
}
function harborSigns(parent,signs){
  if(!signs.length)return;
  const w=768,h=144,pad=8,rows=Math.min(12,signs.length);
  const canvas=document.createElement('canvas');canvas.width=(w+2*pad)*Math.ceil(signs.length/rows);canvas.height=(h+2*pad)*rows;
  const c=canvas.getContext('2d');c.fillStyle='#26383d';c.fillRect(0,0,canvas.width,canvas.height);
  c.textAlign='center';c.textBaseline='middle';c.font='bold 84px sans-serif';
  const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=4;
  const finish=new T.MeshBasicMaterial({map:texture});
  for(const [i,{text,pos,width,accent}] of signs.entries()){
    const x=Math.floor(i/rows)*(w+2*pad)+pad,y=(i%rows)*(h+2*pad)+pad;
    c.fillStyle=accent;c.fillRect(x-pad,y-pad,16+pad,h+2*pad);c.fillRect(x+26,y+12,716,3);
    c.fillStyle='#eee9d3';c.fillText(text,x+390,y+77,685);
    const geometry=new T.PlaneGeometry(width,width*h/w),uv=geometry.attributes.uv;
    for(let j=0;j<uv.count;j++)uv.setXY(j,(x+uv.getX(j)*w)/canvas.width,1-(y+(1-uv.getY(j))*h)/canvas.height);
    const sign=new T.Mesh(geometry,finish),lod=new T.LOD();lod.position.set(pos.x,pos.y,pos.z);
    lod.name='harbor-sign';sign.name=text;lod.addLevel(sign,0);lod.addLevel(new T.Group(),1150,.07);parent.add(lod);
  }
}
function deckMarkings(b,polygon,arena){
  const xMin=Math.min(...polygon.map(p=>p[0])),xMax=Math.max(...polygon.map(p=>p[0]));
  const zMin=Math.min(...polygon.map(p=>p[1])),zMax=Math.max(...polygon.map(p=>p[1]));
  const color=arena?rust:cream,span=arena?14:6;
  for(const x of [xMin,xMax]){
    const sx=x===xMin?1:-1;
    for(let z=zMin+12;z<zMax-3;z+=arena?17:10)
      b.part('box',x,.11,z,.42,.09,arena?10:4,color);
    for(const z of [zMin,zMax]){
      const sz=z===zMin?1:-1;
      b.part('box',x+sx*span*.5,.12,z,span,.10,.64,color);
      b.part('box',x,.12,z+sz*span*.5,.64,.10,span,color);
    }
  }
  for(const z of [zMin,zMax]){
    const s=z===zMin?1:-1;
    for(let x=xMin+13;x<=xMax-9;x+=arena?15:9)
      b.part('box',x,.10,z+s*2.4,1.0,.08,3.4,color,0,-s*.38);
  }
}
function routeLights(batchAt,from,to,width){
  const dx=to[0]-from[0],dz=to[1]-from[1],length=Math.hypot(dx,dz);
  const tx=dx/length,tz=dz/length,nx=-tz,nz=tx,rotation=Math.atan2(tx,tz);
  for(let d=14;d<length-6;d+=26){
    const x=from[0]+tx*d,z=from[1]+tz*d,b=batchAt(x,z);
    for(const side of [-1,1]){
      const xx=x+side*(width/2+.5)*nx,zz=z+side*(width/2+.5)*nz;
      b.part('plate',xx,.10,zz,.97,.18,4.4,deep,0,rotation);
      b.part('box',xx,.21,zz,.40,.095,2.42,side>0?0xffb166:0x9cddf6,0,rotation,0,1);
    }
  }
}
function recoveryBeacon(b,zone){
  b.part('plate',zone.x,.33,zone.z,3.6,.68,3.6,dark);
  b.part('plate',zone.x,1.22,zone.z,1.7,1.6,1.4,cream);
  b.part('box',zone.x,1.35,zone.z+.71,1.15,.59,.11,cyan,0,0,0,1);
  for(let i=0;i<24;i++){
    const a=i*Math.PI/12,r=zone.radius;
    b.part('box',zone.x+r*Math.cos(a),.10,zone.z+r*Math.sin(a),.4,.12,1.65,cyan,0,-a,0,.58);
  }
}

export function world(stage,compact=false,compactSky=compact){
  if(stage.setting){
    const root=campaignWorld(stage,compact,compactSky);
    stage.addScenery?.(root,stage);
    return root;
  }
  const root=new T.Group(),solids=root.userData.opticalSolids=[];
  const sky=makeSky(stage,compact);root.add(sky);root.userData.panorama=sky.userData.panorama;
  root.userData.setFlightSky=sky.userData.setCompact;addDeck(root,stage,sky.userData.panorama);
  const span=460,districts=new Map();
  function batchAt(x,z,stone=false,mirror=false){
    const ix=Math.floor(x/span),iz=Math.floor(z/span),key=(stone?'rock/':mirror?'port/':'')+ix+','+iz;
    if(!districts.has(key))districts.set(key,{batch:new Batch('structure'),x:(ix+.5)*span,z:(iz+.5)*span,stone,mirror});
    return districts.get(key).batch;
  }
  const structures=(stage.structures||stage.blocks).filter(stage.sceneryFilter??(()=>true));
  for(const box of structures){
    if(stage.buildingPlacements?.[box.id])continue;
    const stone=isOutcrop(box),batch=batchAt(box.x,box.z,stone,box.kind.startsWith('port-')||box.kind==='gate');
    if(stone)outcrop(batch,box);
    else if(!portStructure(batch,box)&&!civilWorks(batch,box))building(batch,box);
  }
  for(const span of stage.field?.spans||[]){
    const pier=stage.blocks.find(b=>b.id===span.posts[0]);
    if(pier)transferGantry(batchAt(pier.x,pier.z),stage,span,solids);
  }
  for(const pad of (stage.features||[]).filter(f=>f.kind==='platform')){
    const [x,z]=pad.polygon[0];
    deckMarkings(batchAt(x,z),pad.polygon,pad.name==='게이트 건선거');
  }
  const road=stage.field?.road;
  if(road)for(let i=1;i<road.points.length;i++)routeLights(batchAt,road.points[i-1],road.points[i],road.width);
  const badges=[],gate=stage.field?.gate,post=gate&&stage.blocks.find(b=>b.id===gate.posts[0]);
  if(post){
    const header=gateHeader(batchAt(post.x,post.z),stage,solids);
    if(header)badges.push({text:stage.landmark||gate.sign,pos:header,width:49,accent:'#fb9d42'});
  }
  const signs=new Map([['launch-control',['QUARANTINE','#efa74e']],['cooling-north',['COOLANT  W','#8bddd8']],['relay-west',['RELAY  01','#8bddd8']]]);
  for(const box of structures){
    const fieldSign=/^transit-[0-2]-\d+$/.test(box.id);
    if(!fieldSign&&!signs.has(box.id))continue;
    const [text,accent]=signs.get(box.id)||[box.name,box.kind==='relay'?'#8bddd8':'#efa74e'];
    const face=box.kind==='control'?box.volumes?.at(-1)||box:box.volumes?.[0]||box;
    badges.push({text,accent,pos:{x:face.x,y:face.h*.75,z:face.z+face.d*.5+.65},width:face.w*.78});
  }
  harborSigns(root,badges);
  stage.salvageScenery?.(batchAt);
  for(const zone of stage.zones||[])if(zone.id==='relic'||zone.beacon)recoveryBeacon(batchAt(zone.x,zone.z),zone);
  for(const [key,{batch,x,z,stone,mirror}] of districts)attachDistrict(root,batch,x,z,'yard-district-'+key,stone?rockMaterial:null,mirror,!!stage.harbor);
  addFieldObjects(root,stage);
  addHarbor(root,stage);
  if(!stage.sceneryFilter)addPerimeter(root,stage,solids);
  if(stage.deckCut)cutWalls(root,stage.deckCut);
  if(stage.ramps)addRavenRamps(root,stage.ramps);
  stage.addScenery?.(root,stage);
  return root;
}
