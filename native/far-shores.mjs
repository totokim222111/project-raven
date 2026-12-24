// Who works on the other side of the water. Every late chapter has its own neighbours: a list of plots, each a facility
// from harbor-works.mjs set on one of four shores, and the cranes that serve its quay.
// The shores begin outside the surveyed field, so a plot may be moved without a new contact survey. Cranes may not.
import * as T from 'three';
import {Plot,works} from './harbor-works.mjs';
import {crane} from './quay-cranes.mjs';
import {plumes} from './plume.mjs';
import {Plates} from './tide-surface.mjs';

const rust=0x85503a,blue=0x386987,amber=0xffbc74,ice=0x9fd2f2;
export const base={wall:0x6b7073,steel:0x31404a,dark:0x18232c,trim:blue,cap:0x899499,lit:amber,pad:0x565c60,sig:0x8ddaff};
export const tones={
  9:{wall:0x776c5f,steel:0x3a4248,trim:0x6d4a38,cap:0x968d7c,lit:0xffbd72,sig:0xffb35c},
  10:{wall:0x676d68,trim:0x7c5a2c,cap:0x8a928c},
  11:{wall:0x5f6e74,trim:0x2c6f80,cap:0x7f9298,lit:0x9fe0e6,sig:0x74f0ff},
  12:{wall:0x64574f,steel:0x3b3532,dark:0x1c1816,trim:rust,cap:0x8a7c70,lit:0xff9c4e,sig:0xff8a3c},
  13:{wall:0x73777f,trim:0x53597a,cap:0x9298a3,lit:0xd9d6ff,sig:0xb8a8ff},
  14:{wall:0x5c6a7c,steel:0x2b3d52,trim:0x39678f,cap:0x8ea4b8,lit:ice,sig:0x9fe6ff},
  15:{wall:0x6b6274,steel:0x3a3548,dark:0x1e1a28,trim:0x7c3f72,cap:0x95899f,lit:0xffb0d8,sig:0xff8ee0},
  16:{wall:0x7d878e,steel:0x4a5a66,trim:0x8d4231,cap:0xaeb9be,lit:0xffcf94,pad:0x7a858c,sig:0xa8e4ff},
  17:{wall:0x66706c,steel:0x35443f,trim:0x8a6a34,cap:0x93998c,lit:0xffcf8c,sig:0x9fe8c4},
  18:{wall:0x75808a,steel:0x44535f,trim:0x7e4a2e,cap:0xa3afb6,lit:0xffc88a,pad:0x737e86,sig:0x9adfff},
  19:{wall:0x6d675f,trim:rust,cap:0x8f8a80,lit:0xffb669,sig:0xffa247},
  20:{wall:0x675c62,trim:0x844636,cap:0x8d8488,lit:0xffa184,sig:0xff6479},
  21:{wall:0x737b8a,steel:0x3b4759,trim:0x4d6a94,cap:0x9ba8b8,lit:0xe4f2ff,sig:0x92eeff},
  22:{wall:0x4f5c5c,trim:0x2c6a58,cap:0x7b8c88,lit:0xb8ffd8,sig:0x82ffc4},
  23:{wall:0x73655b,trim:0x8b4a32,cap:0x968779,lit:0xffb27c,sig:0xff8245},
  24:{wall:0x626c76,trim:0x36658a,cap:0x8b98a2,lit:0xffcf94,sig:0x63e9ff},
  25:{wall:0x787c80,trim:0x8a4834,cap:0xb4babc,lit:0xffe2b4,sig:0x85cfff},
  26:{wall:0x5d5b66,trim:0x8f5f2c,cap:0x85838e,lit:0xffb861,sig:0xffb861},
  27:{wall:0x6c7370,trim:rust,cap:0x8d9a96,lit:amber,sig:0xc3ff91},
  28:{wall:0x4f5c62,trim:0x2e5f6e,cap:0x74858c,lit:0x9fe4f2,sig:0x52e0ff},
  29:{wall:0x57525a,steel:0x2c3038,trim:0x7a3a2c,cap:0x7c777e,lit:0xffa27c,sig:0xff6245},
  30:{wall:0x7c776c,trim:0x7a4b34,cap:0x9f9a8c,lit:0xffd59a,sig:0xffd98b}
};
// [facility, shore, along, options, further out, mirrored]. Shores: w e n s. Along: z on the sides, x on the ends.
const quilt=[0x8d5a77,0x5b6f93,0x9a8f7c,0x6c5a86,0x4a6f74,0xa0705a,0x7d8a93];
const programme={
  // Bonded warehouses, gasworks and the campanile of an old customs town.
  9:[['gables','w',-62,{n:6}],['gasholder','w',46],['campanile','e',-58,{},0,-1],['gables','e',52,{n:7}],['power','n',-104,{stacks:3}],['campanile','n',6,{h:76},18],['silos','n',112,{n:6}],['gables','s',-66,{n:5}],['gasholder','s',58,{r:20,h:38}]],
  // The listening post and the bridge that no longer crosses.
  10:[['dish','w',-54],['masts','w',58,{h:[78,95]}],['bunkers','e',-58],['boxes','e',56],['bridge','n',10,{broken:true,h:92},26],['masts','n',-128,{h:[96,82]}],['dish','n',136,{r:17,tilt:.8,yaw:-.5}],['bunkers','s',-60,{n:3}],['masts','s',62,{h:[88]}]],
  // Everything here exists to throw heat away.
  11:[['coolers','w',-56],['refinery','w',62,{},0,-1],['spheres','e',-62],['coolers','e',54,{h:52,r:18}],['coolers','n',0,{n:3,h:68,r:23,gap:54,k:[.86,1,.92]},14],['refinery','n',128,{n:7}],['power','n',-132,{stacks:2,h:96}],['spheres','s',-56,{n:3}],['yard','s',56,{n:4}]],
  // What the incinerator feeds on, and what it leaves.
  12:[['heaps','w',-58],['power','w',62,{stacks:2}],['power','e',-60,{stacks:3,h:98},0,-1],['silos','e',58,{n:6}],['power','n',0,{stacks:4,h:122},12],['heaps','n',-128,{n:3}],['refinery','n',126,{n:8}],['heaps','s',0,{n:4}]],
  // Everybody's data, nobody's flag.
  13:[['servers','w',-56],['domes','w',56,{r:[15,10,8]}],['domes','e',-58,{r:[13,10,13]}],['servers','e',54,{hs:[38,58,46,34]}],['servers','n',0,{hs:[50,72,60,86,66,46],w:19},14],['city','n',-126,{}],['city','n',128,{skyline:[30,46,62,50,36]}],['servers','s',0,{hs:[40,52,34]}]],
  14:[['mirrors','w',-54,{h:74}],['city','w',62,{skyline:[38,58,72,50,34],windows:-1}],['city','e',-60,{skyline:[36,52,66,78,48]}],['mirrors','e',56,{h:66}],['mirrors','n',0,{h:112,rows:4,cols:13},16],['city','n',-124,{skyline:[44,70,56,82,60]}],['terraces','n',122,{}],['terraces','s',0,{}]],
  // Domes sewn together from whatever came to hand.
  15:[['domes','w',-58,{quilt}],['gables','w',56,{n:5}],['boxes','e',-60,{bays:15}],['domes','e',54,{quilt,r:[12,16,9]}],['domes','n',0,{quilt,r:[17,29,18],base:12},8],['masts','n',-126,{h:[104,72]}],['city','n',128,{skyline:[28,44,36,52,30]}],['masts','s',0,{h:[84,70]}]],
  // Nobody lives here. They only listen, and wait for the ship.
  16:[['stilts','w',-56],['wind','w',58,{n:3}],['wind','e',-62,{n:3}],['stilts','e',54,{n:5}],['domes','n',0,{r:[10,21,10],base:10},4],['wind','n',-120,{n:3,h:72}],['dish','n',120,{r:24}],['masts','s',0,{h:[82,66]}]],
  17:[['terraces','w',-56],['campanile','w',54,{h:52}],['gables','e',-60,{n:5}],['terraces','e',52,{steps:5,w:66}],['terraces','n',0,{steps:8,w:104},4],['campanile','n',-118,{h:80}],['bridge','n',150,{h:74,span:84,ends:46},34],['city','s',0,{skyline:[26,38,48,34,24]}]],
  18:[['bunkers','w',-60],['dish','w',52],['hall','e',-60],['bunkers','e',58,{n:4},0,-1],['launch','n',0,{h:70},6],['bunkers','n',-128,{n:4}],['masts','n',124,{h:[96,80]}],['hall','s',0,{h:48}]],
  // The cable comes ashore here. Everything on this coast hangs from it.
  19:[['drums','w',-58],['yard','w',58],['power','e',-58,{stacks:2}],['drums','e',58,{r:[9,12,10]}],['pylons','n',0,{n:6,h:64,gap:52,drift:9}],['rig','n',-150,{h:74},10],['city','n',142,{skyline:[30,48,40,56,34]},16],['yard','s',0,{n:5}]],
  20:[['rig','w',-66,{},6],['rig','w',44,{h:70},10],['rig','e',-20,{h:86},6,-1],['refinery','e',92,{n:7},8],['fleet','s',-60,{n:2}],['rig','s',64,{h:74}]],
  21:[['organ','w',-56],['servers','w',58,{hs:[36,54,44]}],['servers','e',-58,{hs:[46,34,58]}],['organ','e',54,{n:15,h:66}],['organ','n',0,{n:27,h:118,r:2.9},10],['city','n',-134,{skyline:[34,58,48,70,40]}],['city','n',134,{skyline:[38,52,66,44,30]}],['organ','s',0,{n:13,h:58}]],
  // Indoors. Two neighbours show in the open end and none in the walls.
  22:[['city','s',-58,{skyline:[34,52,44,62,38]},30],['servers','s',62,{hs:[40,56,36]},30]],
  23:[['boxes','w',-60],['silos','w',60,{n:6}],['silos','e',-60,{n:7}],['boxes','e',58,{bays:15}],['barrier','n',0,{n:7,gap:32,h:50,up:[1,.55,.9,.2,1,.7]},4],['boxes','n',-150,{bays:13},18],['power','n',152,{stacks:2},10],['boxes','s',0,{bays:19}]],
  // The whole front, tied up side by side.
  24:[['drydock','w',-60],['fleet','w',62],['fleet','e',-60,{},0,-1],['drydock','e',60,{len:96}],['fleet','n',0,{n:3,len:96},16],['drydock','n',-134,{},10],['dish','n',132,{r:19},8],['bunkers','s',0,{n:4}]],
  // Where the rail ends and the sky is the next stop.
  25:[['spheres','w',-62],['hall','w',58,{h:54}],['yard','e',-60],['spheres','e',56,{n:3}],['launch','n',0,{h:98},2],['launch','n',-138,{h:54},6],['hall','n',132,{h:66},8,-1],['pylons','s',0,{n:4}]],
  26:[['rig','w',-60,{},4],['boxes','w',56,{bays:15}],['boxes','e',-60,{bays:16}],['rig','e',62,{h:72},4,-1],['anchor','n',0,{},4],['rig','n',-136,{h:88},16],['silos','n',134,{n:7},10],['fleet','s',0,{n:2}]],
  // One border, two faces: the boilers burn on one side for the lights on the other.
  27:[['boilers','w',-62],['boilers','w',62],['city','e',-60,{skyline:[38,60,48,74,56,34]}],['city','e',62,{skyline:[30,46,64,52,36]}],['boilers','n',-116,{h:44},4],['bridge','n',26,{h:88,span:96,ends:60},36],['city','n',142,{skyline:[42,66,54,80,50]},12],['boilers','s',-60,{n:4}],['city','s',62,{skyline:[28,44,36,26]}]],
  // Ships came here to die, and were too large to bury.
  28:[['ribs','w',-60,{}],['wreck','w',66,{h:46}],['wreck','e',-62,{},0,-1],['ribs','e',62,{n:13,len:98,r:20,list:-.1}],['ribs','n',0,{n:21,len:190,r:46,list:.05},4],['wreck','n',-146,{h:66},6],['wreck','n',150,{h:58},12,-1],['wreck','s',0,{h:44}]],
  29:[['drowned','w',-62],['drowned','w',70,{skyline:[22,40,18,30,26]}],['drowned','e',-58,{skyline:[26,18,44,60,36,24]}],['drowned','e',68,{skyline:[34,20,28,46,16]}],['barrier','n',0,{n:7,gap:30,h:46,up:[.12,.9,.3,.05,.5,1]},6],['drowned','n',-150,{skyline:[40,72,30,54]},14],['drowned','n',148,{skyline:[34,58,84,26]},18],['drowned','s',0,{skyline:[18,34,24,42,20,30]}]],
  // The place the boat goes home to.
  30:[['village','w',-52,{}],['gables','w',66,{n:5}],['village','e',46,{n:18},0,-1],['bridge','n',0,{span:130,h:78,ends:96},58],['village','n',-160,{h:28},26],['campanile','s',0,{h:48}]]
};
// [kind, side, z, options]. These reach over the field and are surveyed.
const quays={
  9:[['luffing','w',-8],['luffing','e',4,{swing:-3}],['luffing','w',92,{h:22}]],
  10:[['sts','e',6,{raised:true}],['sts','e',88],['aleg','w',4,{h:40}]],
  11:[['aleg','w',4],['aleg','e',-6,{h:38}]],
  12:[['hammerhead','w',2],['hammerhead','e',2,{h:48}]],
  13:[['luffing','e',-2]],
  14:[],
  15:[['luffing','w',2,{swing:4}],['sts','e',2,{raised:true}]],
  16:[['aleg','w',0,{h:36}]],
  17:[['hammerhead','w',0,{h:36}],['luffing','e',-6]],
  18:[['aleg','w',-4,{h:44}],['hammerhead','e',0]],
  19:[['sheerlegs','w',0,{load:0x6b4a34}],['sheerlegs','e',0,{h:40}]],
  20:[['sheerlegs','w',-12,{h:52,load:0x51606a}],['sheerlegs','e',36,{h:46}]],
  21:[['luffing','w',2,{h:32}],['luffing','e',-4,{h:32,swing:-4}]],
  22:[],
  23:[['sts','w',-4,{load:0x6e3226}],['sts','w',30,{raised:true}],['sts','e',-6,{load:0x274a63}],['sts','e',28]],
  24:[['hammerhead','w',4],['hammerhead','e',2,{h:38}],['luffing','w',96]],
  25:[],
  26:[['sheerlegs','w',2,{h:50,load:0x49383c}],['sts','e',4]],
  27:[['aleg','w',-2,{h:50}],['aleg','w',34,{h:38}],['luffing','e',0,{h:30}]],
  28:[['sheerlegs','e',0,{h:42}]],
  29:[['sts','w',2,{raised:true,h:29}]],
  30:[['luffing','w',12,{h:20}]]
};
const way={e:0,s:1,w:2,n:3};

function rotors(root,env,list,low){
  // Three blades on one hub, turned in place. The alloy that paints the rest of the port paints these.
  const b=new Plates(-1);b.bevels=0;
  for(let i=0;i<3;i++){
    const a=i*Math.PI*2/3,s=Math.sin(a),c=Math.cos(a),n=low?1:3;
    for(let k=0;k<n;k++){
      const r0=.05+.95*k/n,r1=.05+.95*(k+1)/n,w=r=>.105*(1-.78*r)*(r<.14?.55:1);
      const x=(r0+r1)/2*s,y=(r0+r1)/2*c,W=w(r0);
      for(const e of [1,-1])b.face(x,y,e*.008,e*c*W,-e*s*W,0,(r1-r0)*s,(r1-r0)*c,0,k===n-1&&!low?0x9c3f2c:0xc4c9ca,0,w(r1)/W);
    }
  }
  b.tube(0,0,0,.045,.09,0xaab0b2,low?6:12);
  const one=b.mesh(new T.Group(),env.alloy,'rotor'),mesh=new T.InstancedMesh(one.geometry,env.alloy,list.length);
  mesh.name='wind rotors';mesh.frustumCulled=false;root.add(mesh);
  const M=new T.Matrix4(),P=new T.Vector3(),Q=new T.Quaternion(),R=new T.Quaternion(),S=new T.Vector3(),up=new T.Vector3(0,1,0),out=new T.Vector3(0,0,1);
  return t=>{
    list.forEach((o,i)=>{
      Q.setFromAxisAngle(up,Math.atan2(-o.ox,-o.oz)).multiply(R.setFromAxisAngle(out,t*o.rate+i*1.1));
      mesh.setMatrixAt(i,M.compose(P.set(o.x,o.y,o.z),Q,S.setScalar(o.r)));
    });
    mesh.instanceMatrix.needsUpdate=true;
  };
}
export function raiseShores(root,env,b,l,plan,n,low,rng){
  const tone={...base,...tones[n]},smoke=[],{x:X,z:Z}=plan.limits,held=b.bevels;
  smoke.rotors=[];b.bevels=0;
  const spot=(shore,along,off)=>shore==='w'?[-X-32-off,along]:shore==='e'?[X+32+off,along]:shore==='n'?[along,-Z-36-off]:[along,Z+36+off];
  for(const [name,shore,along,options={},off=0,flip=1] of programme[n]??[]){
    const [x,z]=spot(shore,along,off);
    works[name](new Plot(b,l,low,rng,tone,smoke,x,z,way[shore],flip),options);
  }
  for(const [kind,side,z,options={}] of quays[n]??[])crane(kind,b,l,low,rng,tone,smoke,(side==='w'?-1:1)*(X+17),z,way[side],1,options);
  b.bevels=held;
  if(!env)return null;
  plumes(root,env,smoke,low);
  return smoke.rotors.length?rotors(root,env,smoke.rotors,low):null;
}
