import {approachWake} from './approach-wake.mjs';
import {flexibleQuay,footprints} from './footprints.mjs';
import {isWalkway} from './footfall.mjs';
import {primePatina} from './patina.mjs';
import * as T from 'three';
import {Plates,Lenses,stencil,dockAir,sequence,fieldMap} from './tide-surface.mjs';
import {terminal,returnBoat,pier,curb,gantry,crown,farWharf} from './tide-terminal.mjs';
import {ports} from './return-ports.mjs';
import {crossLight,inspectionYard} from './customs.mjs';
import {nightPrint,screening} from './screenhouse.mjs';
import {spillSite,spillWeather} from './spillway.mjs';
import {ferryMotion,berthZ,haulGate} from './vessel-support.mjs';
import {stationSet} from './berth-hardware.mjs';
import {channelWorks} from './channel-works.mjs';
import {coastalRange} from './skyline.mjs';
import {skyChart,skyMood} from './cloudscape.mjs';
import {probeView} from './probe-sheet.mjs';
import {nextSlot} from '../render/frame-budget.mjs';
import {lampChart} from '../render/lamp-chart.mjs';
import {finishDocks} from './dock-finish.mjs';
import {KitPlacer,classicScenery} from './harbor-kit.mjs';
const ink=0x151b1e,iron=0x414b4e,hard=0x2c363f,basalt=0x373b40,orange=0xa95935,white=0xcdc7b6,base=0x525a5b;
const {sin,cos,PI}=Math;
const ease=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};
function apron(b,lamps,o,low,seed,moving){
  const {x,y,z,w,d}=o;
  if(moving)b.box(x,y-2.4725,z,w,2.305,d,hard);
  else b.box(x,y-1.89,z,w,3.47,d,hard);
  const nx=Math.ceil(w/8),nz=Math.ceil(d/7),dx=w/nx,dz=d/nz;
  for(let i=0;i<nx;i++)for(let j=0;j<nz;j++){
    const q=seed(),color=q<.22?0x555856:q<.53?0x4d5558:0x505758;
    if(moving)moving.tile(i,j,color);
    else b.face(x-w/2+dx*(i+.5),y,z-d/2+dz*(j+.5),dx-.021,0,0,0,0,-dz+.021,color,o.goban?-41:-31);
  }
  for(const s of [-1,1]){
    b.box(x+s*(w*.5-.19),-.137,z,.38,.27,d,white);
    b.box(x,-.141,z+s*(d*.5-.17),w,.275,.33,hard);
    for(let j=0;j<d/6-1;j++){
      const dx=x+s*(w*.5-.54),dz=z-d*.5+j*6+2.69;
      b.box(dx,y+.012,dz,.248,.024,3.419,0xc98639);
      if(j%2)continue;
      b.box(dx,y+.11,dz,.39,.24,.59,ink);
      b.box(dx,y+.27,dz,.28,.11,.38,0xffbb71,4.46);
      lamps.add(dx,y+.36,dz,0xff8034,1.58,.682);
    }
  }
}
function warehouse(b,lamp,o,compact,rng){
  const {x,z,w,d,h}=o,pattern=rng(),tint=pattern<.4?iron:pattern<.8?0x5f605c:0x59514d;
  b.box(x,h*.42-.4,z,w-.316,h*.84+1,d-.416,hard);
  b.box(x,h*.78,z,w*.98,h*.37,d-.29,tint,-1);
  b.box(x,h*.964,z,w,h*.071,d,basalt);
  const band=Math.min(h*.095,.98);
  b.box(x,h*.624,z,w+.18,band,d+.17,pattern>.47?orange:base);
  b.box(x,h*.625+band*.38,z,w+.31,.098,d+.34,white);
  for(const j of [-1,1]){
    const sx=x+j*(w*.5-.38),sz=z+j*(d*.5-.37);
    b.box(sx,h*.46,z,1.28,h*.97,d*.25,tint);
    b.box(x,h*.36,sz,w*.576,h*.72,1.003,ink);
    const nb=17;
    for(let k=0;k<nb;k++){
      const y=(k+.5)*h*.53/nb;
      b.box(x,y,sz+j*.507,w*.501,h*.46/nb,.134,base);
    }
    b.box(x,h*.55,sz+j*.583,w*.527,.19,.199,0xffce88,2.53);
    lamp.add(x,h*.54,sz+j*.716,0xffbd69,3.71,1.16);
    for(const k of [-1,1]){
      b.box(sx,h*.497,z+k*(d*.5-.6),1.46,h*1.024,1.74,tint);
      b.box(sx,h*.133,z+k*(d*.5-.6),1.607,h*.296,1.94,basalt);
      b.box(sx,h*.3,z+k*(d*.5-.6),1.658,.37,1.992,orange);
      const px=x+k*(w*.367);
      b.box(px,h*.298,sz+j*.27,1.11,h*.657,.977,iron);
      {
        b.tube(px,h*.3,sz+j*.84,.17,h*.625,ink,6);
        b.box(px,h*.55,sz+j*1.07,.18,.42,.073,0xff793d,2.28);
      }
    }
    for(let i=0;i<Math.min(10,d*.26);i++){
      const dz=z-d*.5+(i+1)*d/(Math.min(10,d*.26)+1);
      b.box(sx+j*.527,h*.46,dz,.371,h*.89,.528,iron);
      if(i%2===0)b.box(sx+j*.75,h*.781,dz,.064,.26,.483,0xffbb75,2.79);
    }
  }
  if(h>6&&o.id!=='customs'&&!o.id.startsWith('signal')){
    b.box(x-.14*w,h+.77,z+.14*d,.47*w,1.56,.34*d,basalt);
    b.box(x-.14*w,h+1.57,z+.14*d,.49*w,.33,.36*d,iron);
    for(let k=0;k<4;k++)b.box(x-.14*w,h+.42+.238*k,z+.311*d,.4*w,.128,.19,ink);
    const px=x+w*.21,pz=z-d*.316;
    b.tube(px,h+1.51,pz,.491,3.16,white,8);
    b.tube(px,h+3.13,pz,.59,.48,iron,8);
    b.box(px,h+3.6,pz,.231,.29,.231,0xff4527,7.18);
    if(classicScenery())lamp.add(px,h+3.61,pz,0xff4020,3.34,2.87);
  }
}
const warehouseTints=[0xffffff,0xe6ecef,0xecdfd4,0xd6dfe4];
function placeWarehouseKit(kit,lamp,o,rng){
  const tint=warehouseTints[Math.floor(rng()*warehouseTints.length)];
  const flatTop=o.id==='customs'||o.id.startsWith('signal');
  if(flatTop){
    kit.add('bldg_customs_pad',o.x,0,o.z,{sx:o.w/18,sy:o.h/18,sz:o.d/20,tint});
    return;
  }
  if(o.d>o.w*1.45){
    kit.add('bldg_warehouse_long',o.x,0,o.z,{sx:o.w/18,sy:o.h/16,sz:o.d/48,tint});
    if(!classicScenery())lamp.add(o.x+o.w*.21,o.h+3.61*(o.h/16),o.z-o.d*.316,0xff4020,3.2,2.7);
  }else if(o.w>o.d*1.45){
    kit.add('bldg_warehouse_long',o.x,0,o.z,{sx:o.d/18,sy:o.h/16,sz:o.w/48,ry:PI*.5,tint});
    if(!classicScenery())lamp.add(o.x-o.w*.316,o.h+3.61*(o.h/16),o.z-o.d*.21,0xff4020,3.2,2.7);
  }else if(o.h>=11.5){
    kit.add('bldg_customs_tower',o.x,0,o.z,{sx:o.w/18,sy:o.h/18,sz:o.d/20,tint});
    if(!classicScenery())lamp.add(o.x-4.2*(o.w/18),o.h+7.6*(o.h/18),o.z-3.5*(o.d/20),0xff4020,3.2,2.7);
  }else{
    kit.add('bldg_shed_compact',o.x,0,o.z,{sx:o.w/16,sy:o.h/8,sz:o.d/16,tint});
  }
}
function dressOuterHarbor(kit,low){
  const cTints=[0x4c6e82,0xb9583c,0x5d7254,0xc88d42,0x6e7b84,0x467274];
  // 1. Heavy cast-iron quay bollards lining the inner & outer shipping channel edges
  for(const z of [-14,-30,-46,-62,-78]){
    kit.add('bollard_heavy',-18.8,0,z,{ry:PI*.5});
    kit.add('bollard_heavy',19.8,0,z,{ry:-PI*.5});
  }
  for(const z of [-142,-166,-190,-214,-238]){
    kit.add('bollard_heavy',-20.4,0,z,{ry:PI*.5});
    kit.add('bollard_heavy',20.4,0,z,{ry:-PI*.5});
  }
  // 2. South & inner quay cargo staging yards (strictly flanking buildings, clear of rails/spawn/stations)
  const containers40=[
    [-35.2,0,58.5,0,0],[-32.4,0,58.5,0,1],[-35.2,2.62,58.5,0,2],
    [35.2,0,58.5,0,3],[32.4,0,58.5,0,4],[35.2,2.62,58.5,0,5],
    // Visible courtyard edge stacks flanking yard-office & ticket-office
    [-34.5,0,22.5,0,1],[-37.3,0,22.5,0,0],[-34.5,2.62,22.5,0,3],
    [34.5,0,14.5,0,2],[37.3,0,14.5,0,1],[34.5,2.62,14.5,0,0],
    // West quay cargo yard tucked behind/south of warehouse (clear of weighbridge at x=-31.6, z=-37)
    [-58.5,0,18.5,PI*.5,1],[-58.5,0,21.3,PI*.5,0],[-58.5,2.62,19.8,PI*.5,3],
    [-68.5,0,-22,0,4],[-68.5,0,-38,0,2],[-68.5,2.62,-22,0,1],
    // East quay container staging (flanking crane-room & office-2)
    [60.5,0,-4,0,0],[63.3,0,-4,0,3],[60.5,2.62,-4,0,4],
    [56.5,0,-66,0,2],[59.3,0,-66,0,1],[56.5,2.62,-66,0,5],
    // Outer harbor breakwater cargo blocks flanking shed-a & shed-b
    [-41.5,0,-152,0,0],[-38.7,0,-152,0,1],[-41.5,2.62,-152,0,3],
    [41.5,0,-152,0,4],[38.7,0,-152,0,2],[41.5,2.62,-152,0,5],
    [-44.5,0,-230,0,1],[-41.7,0,-230,0,4],[-44.5,2.62,-230,0,0],
    [44.5,0,-230,0,3],[41.7,0,-230,0,2],[44.5,2.62,-230,0,1],
  ];
  for(let i=0;i<containers40.length;i++){
    if(low&&i%3===2)continue;
    const [x,y,z,ry,ti]=containers40[i];
    kit.add('container_40',x,y,z,{ry,tint:cTints[ti%cTints.length]});
  }
  const containers20=[
    [-24.2,0,18.2,PI*.5,2],[-25.5,0,59.5,PI*.5,5],
    [25.5,0,59.5,PI*.5,1],[23.5,0,14.5,PI*.5,3],
    [-44.5,0,-8.5,0,0],[46.8,0,-16.5,0,4],
    [-65.5,0,-58.5,PI*.5,5],[66.5,0,-52.5,PI*.5,2],
  ];
  for(let i=0;i<containers20.length;i++){
    if(low&&i%2===1)continue;
    const [x,y,z,ry,ti]=containers20[i];
    kit.add('container_20',x,y,z,{ry,tint:cTints[ti%cTints.length]});
  }
  // 3. Skid-mounted pressurized fuel/coolant tank racks
  for(const [x,z,ry] of [[-29.5,68.5,PI*.5],[29.5,68.5,PI*.5],[-48.5,14.5,0],[50.5,-10.5,0],[-36.5,-138.5,PI*.5],[36.5,-138.5,PI*.5]]){
    kit.add('cargo_tanks',x,0,z,{ry});
  }
  // 4. Beveled concrete Jersey blast barriers framing apron margins (wide clear lanes)
  for(const [x,z,ry] of [
    [-19.5,26,0],[-19.5,58,0],[-19.5,64,0],[19.5,26,0],[19.5,58,0],[19.5,64,0],
    [-21.2,-16,0],[-21.2,-54,0],[22.2,-18,0],[22.2,-52,0],
    [-22.5,-154,0],[22.5,-154,0],[-22.5,-218,0],[22.5,-218,0],
  ]){
    kit.add('barrier_jersey',x,0,z,{ry});
  }
  // 5. Outer harbor floodlight truss towers framing the Breakwater Guardian arena (wide clear flight corridor)
  for(const [x,z,ry] of [[-36,-142,0],[36,-142,PI],[-36,-218,0],[36,-218,PI]]){
    kit.add('floodlight_mast',x,0,z,{ry,sx:1.05,sy:1.15,sz:1.05});
  }
}
function rails(b,rep,lamps,parent,compact,kit){
  for(const side of [-1,1]){
    const x=side*4.47;
    b.box(x,.013,46,.184,.026,57,white);
    b.box(x+side*.58,.012,46,.089,.025,57,0xc78033);
    for(let k=0;k<19;k++){
      const z=17.62+k*3.21;
      b.box(x,.033,z,.553,.033,.143,0xe3c18c);
      if(k%4===0){
        b.box(x+side*2,.156,z,.338,.322,.672,ink);
        b.box(x+side*2,.31,z,.232,.157,.411,0xbedeeb,2.71);
        lamps.add(x+side*2,.452,z,0x97cdee,1.36,.63);
      }
    }
  }
  for(let i=0;i<4;i++){
    const z=10+i*20.2;
    b.box(-27.67,.011,z,16.44,.024,.211,0xc9c2a8);
    b.box(17.56,.01,z,17.86,.021,.167,0xc9c2a8);
  }
  for(let i=0;i<7;i++){
    const z=6.04+i*10.23;
    b.box(10.97,.129,z,.485,.345,10.21,iron);
    b.box(10.97,.331,z,.17,.115,8.27,basalt);
  }
  {
    for(const [x,z,h] of [[-26,10,17],[17,5,16],[-40,-59,14],[30,70,18],[-8,70,11]]){
      rep.tube(x,h*.5,z,.226,h,ink,9,0,.171);
      rep.beam(x,h-.86,z,x+3.21,h+.18,z,.194,iron);
      rep.box(x+3,h+.09,z,2.55,.373,.549,basalt);
      rep.box(x+3,h-.19,z,2.35,.13,.517,0xfce5ca,4.45);
      if(kit)kit.add('floodlight_mast',x,0,z,{sx:1.05,sy:h/16,sz:1.05});
      lamps.add(x+3,h-.31,z+.321,0xfce5ca,3.45,1.51);
    }
    b.line(-26,15.76,10,17,14.95,5,.062,3.61,ink);
    b.line(-26,14.6,10,17,13.45,5,.049,3.4,ink);
  }
  stencil(parent,'K – 17',28,7.11,40.24,8.32,2.88,{plate:null,tone:'#bcc6ba',glow:.92});
  stencil(parent,'로그인항',-23,4.15,41.98,8.01,1.38,{plate:null,tone:'#dadac3',glow:.87});
}
// The bridge frame straddles a real shipping channel. The leaf, rails and
// stair landings are separate solids, inside and outside the shutter.
function fairway(b,rep,hot,root,env,low,kit){
  const z=-99.84,brass=0xb88241,seal=0x1b292d,worn=0x4b605e,oxide=0x9b482c;
  const leaf=new Plates(low?0:1);
  leaf.box(0,4.22,z,28.88,14.22,2.38,worn,-1);
  for(const s of [-1,1]){
    const q=z+1.41*s;
    for(let k=-4;k<=4;k++){
      leaf.box(k*3.13,4.31,q,.42,14.1,.571,hard);
      if(!low)leaf.box(k*3.13,4.31,q+.319*s,.603,14.11,.093,base);
    }
    for(const h of [-1,3.1,7.2,11.25])leaf.box(0,h,q,28.59,.586,.804,seal);
    for(const d of [-1,1]){
      leaf.beam(0,3.1,q,6.22*d,7.2,q,.32,base,-1,.492);
      leaf.beam(6.22*d,7.2,q,12.5*d,3.1,q,.32,base,-1,.492);
      leaf.box(12.81*d,8.35,q+.29*s,.13,4.4,.131,0xf04b1d,3.75);
      for(let i=0;i<7;i++)leaf.box(d*(1.92+i*1.58),10.18,q+.21*s,.743,1.1,.18,i%2?seal:brass,0,-.02,.52);
    }
    leaf.box(0,11.46,q,29.12,.413,1.16,oxide);
    const x=16.44*s;
    rep.box(x,17.1,z,4.95,40.5,8.32,0x5e6363,-1);
    // Keep the entire crown traversable with the leaf fully raised.
    for(const s of [-1,1]){
      rep.box(x,40.55,z+s*2.98,4.06,11.7,1.07,hard);
      rep.box(x,40.55,z+s*3.58,1.7,11.83,.33,seal);
      rep.box(x,40.55,z+s*3.84,.197,7.91,.18,0xffbb67,3.3);
    }
    rep.box(x,36.2,z,5.63,.62,8.83,oxide);
    rep.box(x,45.1,z,6.18,3.48,10.31,seal);
    rep.box(x,48.4,z,6.44,2.48,8.2,worn);
    rep.box(x,49.8,z,6.95,.619,8.8,brass);
    for(const d of [-1,1]){
      rep.box(x,16.28,z+d*4.14,3.47,35.73,1.06,hard);
      rep.box(x,16.67,z+d*4.73,1.64,33.62,.247,seal);
      rep.box(x,15.72,z+d*4.92,.137,24.6,.164,0xffd28f,3.64);
      rep.box(x,32.13,z+d*4.69,3.76,1.73,.88,oxide);
      for(let i=0;i<(low?4:8);i++){
        rep.box(x,2+i*(low?8:4),z+d*4.77,3.66,.288,.65,iron);
      }
      rep.box(x-s*2.29,17.24,z+d*2.03,.69,36.57,.754,ink);
      hot.add(x,28.35,z+d*5.01,0xeac17e,5.12,1.41);
    }
    rep.tube(x,51.13,z,.134,2.25,white,6);
    rep.box(x,52.32,z,.348,.36,.348,0xff4224,6.);
    if(kit)kit.add('seagate_tower',x,0,z,{ry:s<0?PI:0});
    hot.add(x,52.39,z,0xff4224,4.95,3.54);
    // A braced control platform connects the climbing route to the lifting frame.
    const deckX=-38.77;
    b.box(deckX,28.95,z+3.18*s,39.82,.47,1.44,iron);
    b.box(deckX,26.67,z+3.18*s,39.82,.37,1.33,hard);
    for(let k=0;k<10;k++){
      const u=-58.44+k*3.94;
      b.beam(u,26.67,z+3.18*s,u+1.97,28.96,z+3.18*s,.32,iron);
      b.beam(u+1.97,28.96,z+3.18*s,u+3.94,26.67,z+3.18*s,.32,iron);
    }
    b.box(-58.48,14.7,z+s*6.57,2.39,30.61,2.49,worn,-1);
    b.box(-58.48,16.73,z+s*6.57,2.56,2.4,2.67,oxide);
    b.box(-58.48,30.39,z+s*6.57,2.88,1.34,2.83,worn);
    b.beam(-58.48,30.88,z+s*6.57,-53.9,45.42,z+s*4.34,1.35,hard,0,1.94);
    b.beam(-53.9,45.42,z+s*4.34,-40.93,29.67,z+3.18*s,.94,hard,0,1.73);
    b.line(-53.9,45.84,z+s*4.34,-16.78,49.44,z+s*3.46,.18,2.21,ink,low?7:13);
    b.line(-53.9,45.84,z+s*4.34,-52,30.37,z+3.17*s,.206,.3,ink,3);
  }
  for(const h of [48.44,51.62]){
    b.box(0,h,z,33,.52,4.84,iron);
    for(const d of [-1,1])b.box(0,h+.32,z+d*2.42,33,.71,.63,oxide);
  }
  for(let i=0;i<8;i++){
    for(const d of [-1,1])b.beam(-15.5+3.88*i,i%2?48.4:51.8,z+d*2.26,-15.5+3.88*(i+1),i%2?51.8:48.4,z+d*2.26,.55,iron);
  }
  b.box(-38.9,29.14,z,40.21,.47,6.4,hard,-31);
  b.box(-51.82,29.13,z+4.4,17.14,.74,15.8,iron,-31);
  b.box(-53.88,45.43,z,3.06,2.38,11.83,oxide);
  b.box(-53.88,46.77,z,3.44,.44,12.46,hard);
  b.box(-53.88,47.18,z,.57,.52,.57,0xff5b42,6.61);
  hot.add(-53.88,47.64,z,0xff5432,6.8,3.9);
  b.box(-55.32,32.1,z+2,5.44,5.4,7.22,worn);
  b.box(-55.32,35.1,z+2,5.83,.61,7.82,ink);
  for(let i=-1;i<=1;i++)b.box(-55.32+i*1.35,33.48,z+5.684,1.18,1.28,.165,0xffc589,2.06);
  b.box(-55.32,32.37,z+5.7,5.56,.5,.3,brass);
  b.box(0,46.47,z-.6,13.22,3.41,4.11,seal);
  stencil(root,'K  1  7',0,46.54,z+1.51,7.12,1.99,{plate:null,tone:'#ecd9b5',glow:1.17});
  const doorPivot=new T.Group();root.add(doorPivot);
  const legacyLeaf=leaf.mesh(doorPivot,env.alloy,'sea-gate');
  kit?.upgrade(doorPivot,legacyLeaf,'seagate_leaf',{z,name:'seagate-leaf-kit'});
  const door=doorPivot;
  // Low, sheltered landing to disembark under the freight bridge.
  for(const j of [-1,1]){
    const x=j*12.35;
    b.box(x,4.37,-252.86,1.69,9.37,16.85,hard);
    b.box(x,2.68,-245.09,1.92,5.51,2.16,iron);
    b.box(x,7.82,-244.39,1.98,1.13,.87,oxide);
    for(let k=0;k<4;k++){
      const t=-249.19-3.26*k;
      b.box(x,6.25,t,1.83,2.18,2.62,ink);
      b.box(x-j*.98,6.25,t,.247,1.94,2.32,0xd4cab1,1.34);
    }
    for(let i=0;i<5;i++){
      const t=-145.7-19*i;
      b.box(j*18.726,.04,t,.878,5.28,2.24,ink);
      b.box(j*18.726,2.67,t,.924,.437,2.36,brass);
      b.box(j*18.726,2.83,t,.958,.12,1.13,0xf9b968,3.42);
      hot.add(j*18.67,2.97,t,0xfdb675,2.46,1.8);
    }
  }
  b.box(0,4.01,-259.26,24.58,9.4,3.15,worn,-1);
  b.box(0,4.03,-257.56,9.54,8.46,.32,ink);
  for(let k=-3;k<=3;k++)b.box(k*1.12,4.16,-257.35,.94,8.67,.31,base);
  b.box(0,9.01,-256.12,28.66,.83,11.14,iron,-31);
  b.box(0,8.84,-250.85,28.83,1.12,.63,oxide);
  b.box(0,8.11,-250.88,17.33,.219,.62,0xffcd94,3.3);
  b.box(0,6.38,-250.98,14.5,2.87,.33,ink);
  stencil(root,'도　착　　０３：１６',0,6.41,-250.78,11.74,1.35,{plate:null,tone:'#ffe1ad',glow:2.4});
  return door;
}
function mooring(stage,root,env,compact,b,rep,hot,kit){
  const door=fairway(b,rep,hot,root,env,compact,kit);
  const port=new T.Group();port.position.y=-curb;root.add(port);pier(port,env,compact,kit);
  const ferry=returnBoat(port,env,compact,kit);
  ferry.root.position.z=berthZ;
  const q=new Plates(compact?0:1);
  for(const side of [-1,1])q.line(6.62*side,1.95,-5.59,7.94*side,1.34,-.51,.116,.469,0x292c2a);
  const cables=q.mesh(root,env.alloy,'mooring cables');
  return (run,dt)=>{
    const f=ferryMotion(run,run.route);
    door.position.y=haulGate(run.route,run.time);
    cables.visible=f.ropes;
    ferry.root.position.set(0,f.y,berthZ+f.z);
    ferry.pose(run.time,f.open,curb+f.y,true);
    env.uniforms.lantern.value.set(0,4.84,ferry.root.position.z+11.42);
  };
}
// Chapters under an open sky, or built dry. In chapter 26 it rains on both sides, the script says so. Hiding the rain alone does not last: the quality governor shows it again.
const dry=new Set([2,3,4,5,8,9,14,21,25,30]);
// Where air and sky are both red or both violet, every surface takes the one hue and a machine sinks into the ground behind it.
// The sun keeps its colour. What fills the shadows turns towards the cool of an open sky, at the same brightness.
function partHues({air,skyLight}){
  for(const [c,most,tint] of [[air.value,.36,[.95,1.,1.10]],[skyLight.value,.62,[.84,1.,1.24]]]){
    const high=Math.max(c.x,c.y,c.z),L=.2126*c.x+.7152*c.y+.0722*c.z,red=Math.max(0,c.x-c.y)/high;
    const k=most*T.MathUtils.smoothstep(red,.10,.42);
    if(k>0)c.set(...[c.x,c.y,c.z].map((v,i)=>v+(L*tint[i]*1.06-v)*k));
  }
}
export function crossingWorld(stage,compact=false,cheap=compact){
  const root=new T.Group(),plan=stage.berth,low=cheap||/OculusBrowser|Android/.test(globalThis.navigator?.userAgent??'');
  root.name='return-line/'+stage.episode;
  // Packed solar elevation + sky visibility. No shadow pass or camera
  // reprojection on the headset. Mobile uses one tap for the direct term.
  const local=ports[stage.episode-5],baked=stage.episode>=1&&stage.episode<=30;
  const mood=skyMood(stage.episode);
  const env=dockAir(root,low,{
    ...(baked?{clouds:fieldMap(),cloudsReady:0,skyMood:new T.Vector4(...mood),sunSize:mood[4]}:{}),
    ...(stage.episode<=6?{launchLane:new T.Vector3(plan.start.x,plan.start.z,stage.episode===3?1:0)}:{}),
    ...(baked?{harborView:fieldMap(),viewReady:0}:{}),
    ...(plan.decks?.length?{shores:plan.decks.slice(0,12).map(o=>new T.Vector4(o.x,o.z,o.w/2,o.d/2))}:{}),
    ...(baked?{berthLight:fieldMap(),berthBlend:0,berthSpan:plan.outer?new T.Vector2(96,464):new T.Vector2(0,320),lampChart:fieldMap(),lampGain:0}:{}),
    skyLight:new T.Vector3(.432,.536,.667),waterLight:new T.Vector3(.459,.341,.229),
    air:new T.Vector3(.112,.151,.194),sunDir:new T.Vector3(-.412,.214,-1.).normalize(),fog:.00427,
    ...(local?local.weather():plan.landscape==='sluice'?spillWeather():plan.landscape==='exposure'?nightPrint():plan.landscape==='parallax'?crossLight():{}),...plan.air
  });
  if(dry.has(stage.episode))env.rain.visible=env.rain.userData.enabled=false;
  if(baked)partHues(env.uniforms);
  const refit=stage.episode>=9;
  if(refit){
    env.uniforms.fog.value*=.66;
    env.uniforms.air.value.multiplyScalar(.78);
  }
  const coastline=coastalRange(root,env,stage,low);
  let atlas=null,probe=null;
  const overcast=baked?skyChart(stage.episode,low):null;
  overcast?.loaded.then(t=>{if(t&&!root.userData.gone){env.uniforms.clouds.value=t;env.uniforms.cloudsReady.value=1;}});
  if(baked){
    const resource='./assets/flight/tide/exposure'+String(stage.episode).padStart(2,'0')+(low?'-m':'')+'.webp';
    atlas=new T.TextureLoader().load(resource,t=>{
      if(!atlas){t.dispose();return;}
      env.uniforms.berthLight.value=t;
      env.uniforms.berthBlend.value=1;
    });
    atlas.name='berth illumination';atlas.flipY=false;
    atlas.generateMipmaps=false;atlas.minFilter=atlas.magFilter=T.LinearFilter;
    root.userData.lightChart=atlas;
    // Mip levels approximate rough reflections of the same landscape on both eyes.
    probe=probeView(stage.episode,t=>{
      if(!probe){t.dispose();return;}
      env.uniforms.harborView.value=t;env.uniforms.viewReady.value=1;
    });
  }
  env.water.position.y=-2.192;
  const b=new Plates(low?0:1),rep=new Plates(low?0:1),lamp=new Lenses(),rng=sequence(stage.seed);
  if(low)env.fixedLights=[];
  const kit=new KitPlacer(root,env,low);
  kit.packWharf=low&&stage.episode===1;
  const moving=isWalkway(stage.episode,1)?flexibleQuay(root,env.alloy,plan.decks[1]):null;
  for(const [i,o] of plan.decks.entries())apron(b,lamp,o,low,rng,i===1?moving:null);
  const settle=moving?.finish(),dust=moving?footprints(root,low,stage.episode):null;
  let tide;
  if(local){
    tide=local.build(root,env,plan,b,lamp,low,rng,kit);
  }else if(plan.landscape==='parallax'){
    tide=inspectionYard(root,env,plan,b,lamp,low,rng,kit);
  }else if(plan.landscape==='exposure'){
    tide=screening(root,env,plan,b,lamp,low,rng);
  }else if(plan.landscape==='sluice'){
    tide=spillSite(root,env,plan,b,lamp,low,rng);
  }else{
    const city=new T.Group();city.position.y=-2.45;city.scale.setScalar(2.178);
    root.add(city);terminal(city,env,low,kit);
    for(const block of plan.blocks){
      warehouse(rep,lamp,block,low,rng);
      placeWarehouseKit(kit,lamp,block,rng);
    }
    tide=mooring(stage,root,env,low,b,rep,lamp,kit);
    rails(b,rep,lamp,root,low,kit);
    dressOuterHarbor(kit,low);
  }
  if(stage.episode<=6)channelWorks(b,lamp,stage.episode,plan,low);
  const traffic=refit?finishDocks(root,b,lamp,plan,stage.episode,low,rng,env):null;
  b.mesh(root,env.alloy,'wet docks');
  if(rep.vertices.length)kit.replace(rep.mesh(root,env.alloy,'harbor-structures-legacy'));
  const wakes=approachWake(root,low);
  const stations=stationSet(root,env,plan,low,kit);
  lamp.collect(root,env);lamp.mesh(root,env);
  const data=root.userData;
  const prevPrepare=data.prepareEquipment;
  let pools=null;
  data.prepareEquipment=async (isCompact,renderer)=>{
    await Promise.all([prevPrepare?.(isCompact,renderer),kit.apply(),
      stage.episode===21?primePatina(low,renderer):null,coastline?.prepare(renderer)]);
    // The sky goes up behind the shutter, so its upload never lands on a frame in flight.
    const t=await Promise.race([overcast?.loaded,new Promise(done=>setTimeout(done,6000))]);
    if(t&&!data.gone){await nextSlot(120);renderer?.initTexture?.(t);await nextSlot(120);}
    if(baked&&!pools&&!data.gone){
      const span=env.uniforms.berthSpan.value;
      pools=await lampChart({lamps:lamp.field(),solids:stage.solids,offset:span.x,length:span.y,low});
      if(data.gone){pools.dispose();pools=null;return;}
      renderer?.initTexture?.(pools);
      const air=env.uniforms.air.value,day=T.MathUtils.smoothstep(.2126*air.x+.7152*air.y+.0722*air.z,.16,.36);
      env.uniforms.lampChart.value=pools;env.uniforms.lampGain.value=1-.72*day;
    }
  };
  data.harborKit=kit;
  if(coastline)data.mirrorTrim=coastline.mirrored;
  data.dockLevel=low;
  if(!low){data.daylight=env.uniforms;data.lampField=lamp.field();}
  data.updateFieldObjects=(run,view)=>{
    const t=run.flightTime??run.time;
    env.tick(t,Math.pow(Math.max(0,Math.sin(t*2.89)),4.3),view?.camera?.position);
    coastline?.(view);
    traffic?.(t);tide(run,t,view);stations(run,view);wakes(run,view);
    settle?.(run.stage.pressure);dust?.update(run);
  };
  let direct=null;
  data.setFlightSky=mobile=>{
    const next=Boolean(low||mobile);
    if(next===direct)return;
    direct=next;
    if(direct){
      env.clearMirror();
      if(env.uniforms.skinLevel)env.uniforms.skinLevel.value=0;
      if(!low&&mobile)env.setRainDensity(.15);
    }
  };
  data.setRainDensity=ratio=>env.setRainDensity(ratio);
  data.preWater=(r,scene,cam,actor,full,opts=null)=>{
    if(opts){
      if(env.uniforms.skinLevel&&env.uniforms.skin?.value)env.uniforms.skinLevel.value=opts.skin?1:0;
      env.shadows?.update(r,scene,actor,opts.shadowMode>0,opts.shadowMode||1);
      env.reflect(r,scene,cam,env.water.position.y,opts.reflectScale??0,opts.reflectMode??0);
      return;
    }
    env.shadows?.update(r,scene,actor,full);
    env.reflect(r,scene,cam,env.water.position.y);
  };
  data.dispose=()=>{
    data.gone=true;overcast?.release();coastline?.retire();pools?.dispose();pools=null;
    dust?.dispose();kit.dispose();
    env.clearMirror();
    data.retireLandscape?.();
    atlas?.dispose();atlas=null;
    probe?.dispose();probe=null;
    const dispose=new Set();
    root.traverse(o=>{
      if(o.geometry&&!o.userData?.sharedKitGeom)dispose.add(o.geometry);if(o.material)dispose.add(o.material);
      if(o.material?.map?.isCanvasTexture)dispose.add(o.material.map);
    });
    for(const o of dispose)o.dispose();
  };
  return root;
}
