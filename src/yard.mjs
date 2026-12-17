import * as T from 'three';
import {metalSurface} from './finish.mjs';
import {scanSites,terrainHeight,wreck,cover} from './field.mjs';
const simple=(c,r=.73,m=.25)=>new T.MeshStandardMaterial({color:c,roughness:r,metalness:m});
function bevelBox(){
 const s=new T.Shape(),a=.5,b=.12;s.moveTo(-a+b,-a);s.lineTo(a-b,-a);s.lineTo(a,-a+b);s.lineTo(a,a-b);
 s.lineTo(a-b,a);s.lineTo(-a+b,a);s.lineTo(-a,a-b);s.lineTo(-a,-a+b);s.closePath();
 const g=new T.ExtrudeGeometry(s,{depth:.86,bevelEnabled:true,bevelSegments:1,steps:1,bevelSize:.05,bevelThickness:.07,curveSegments:1});g.center();return g;
}
const geom={block:bevelBox(),flat:new T.BoxGeometry(1,1,1),pipe:new T.CylinderGeometry(.5,.5,1,9),orb:new T.IcosahedronGeometry(.5,1),ring:new T.TorusGeometry(.5,.022,5,40)};
class YardBatches{
 constructor(){this.groups=new Map();this.temp=new T.Object3D();}
 add(kind,x,y,z,w,h,d,color,rx=0,ry=0,rz=0,lit=false){
   const key=kind+(lit?':light':'');if(!this.groups.has(key))this.groups.set(key,[]);
   const o=this.temp;o.position.set(x,y,z);o.scale.set(w,h,d);o.rotation.set(rx,ry,rz);o.updateMatrix();
   this.groups.get(key).push([o.matrix.clone(),new T.Color(color)]);
 }
 beam(a,b,width,color,lit=false){
   const x=b[0]-a[0],y=b[1]-a[1],z=b[2]-a[2],len=Math.hypot(x,y,z);
   const key='pipe'+(lit?':light':'');if(!this.groups.has(key))this.groups.set(key,[]);
   const o=this.temp;o.position.set((a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2);o.scale.set(width,len,width);
   o.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),new T.Vector3(x,y,z).normalize());o.updateMatrix();
   this.groups.get(key).push([o.matrix.clone(),new T.Color(color)]);
 }
 build(parent,flight=false){
   const cull=[];
   for(const [key,rows] of this.groups){
     const [kind,lit]=key.split(':');const mat=lit?new T.MeshBasicMaterial({color:0xffffff}):metalSurface(simple(0xffffff));
     const mesh=new T.InstancedMesh(geom[kind],mat,rows.length);rows.forEach(([m,c],i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,c);});
     mesh.computeBoundingSphere();mesh.name='yard-'+key;parent.add(mesh);
     if(flight){const list=rows.map(([matrix,color])=>{const e=matrix.elements;
       const reach=(Math.abs(e[2])+Math.abs(e[6])+Math.abs(e[10]))*.60;
       const landmark=Math.hypot(e[4],e[5],e[6])>30||Math.hypot(e[0],e[1],e[2])>44;
       return {matrix,color,z:e[14],reach,landmark};});
       mesh.frustumCulled=false;mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);mesh.instanceColor.setUsage(T.DynamicDrawUsage);cull.push({mesh,list});}
   }
   let tile=Infinity;
   return z=>{const cell=Math.floor(z/92);if(!flight||tile===cell)return;tile=cell;
     const center=cell*92+46;
     for(const {mesh,list} of cull){let n=0;for(const row of list){
       // Both eyes share this body-centred cell. Landmark silhouettes survive the detail cutoff.
       if(!row.landmark&&Math.abs(row.z-center)>535+row.reach)continue;
       mesh.setMatrixAt(n,row.matrix);mesh.setColorAt(n++,row.color);}
       mesh.count=n;mesh.instanceMatrix.needsUpdate=true;mesh.instanceColor.needsUpdate=true;}
   };
 }
}
function rng(seed){return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};}
function floor(){
 const pos=[],cols=[],idx=[],c=new T.Color();const nx=28,nz=145;
 for(let k=0;k<=nz;k++)for(let j=0;j<=nx;j++){
   // Offset and stagger the slab grid. Long adjacent edges coplanar with an eye's
   // near plane produced an untextured triangular patch at the seated spawn.
   const x=-354.25+j*25+(k%2)*.85,z=76.25-k*14+(j%2)*.75;
   pos.push(x,terrainHeight(x,z),z);
   const d=-z,h=terrainHeight(x,z),a=.78+.09*Math.sin(x*.23)+.1*Math.cos(k*.62+j*.8);
   c.set(d>480&&d<980&&h<0?0x34535a:d<480?0x485052:d<1400?0x575e5c:0x655b53).multiplyScalar(a);
   cols.push(c.r,c.g,c.b);
   if(k<nz&&j<nx){const i=k*(nx+1)+j;idx.push(i,i+1,i+nx+1,i+1,i+nx+2,i+nx+1);}
 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('color',new T.Float32BufferAttribute(cols,3));g.setIndex(idx);g.computeVertexNormals();
 return new T.Mesh(g,metalSurface(new T.MeshStandardMaterial({vertexColors:true}),true));
}
function rack(b,x,z,h,w,tilt,accent){
 const base=terrainHeight(x,z),y=base+h*.5;
 b.add('block',x,y,z,w,h,14,0x38464a,0,0,tilt);b.add('flat',x,y,z+7.3,w*.79,h*.90,.8,0x253337,0,0,tilt);
 for(let j=0;j<8;j++){
   const off=(j-3.5)*h*.095,xx=x-Math.sin(tilt)*off,yy=y+Math.cos(tilt)*off;
   b.add('block',xx,yy,z+8,w*.72,h*.068,1.8,j%3?0x606b69:0x825f43,0,0,tilt);
   b.add('flat',xx+w*.22,yy,z+9,w*.09,.3,.22,accent,0,0,tilt,true);
 }
 b.beam([x-w*.53,base,z+6],[x-w*.53-Math.sin(tilt)*h,base+h*.98,z+6],.85,0x916e4b);
}
function crane(b,x,z,h,side){
 const ground=terrainHeight(x,z);const y=ground+h;
 for(const dz of [-3.3,3.3]){b.beam([x-3.4,ground,z+dz],[x-1,y,z+dz],1.45,0x976d4e);b.beam([x+3.4,ground,z+dz],[x+1,y,z+dz],1.4,0x705747);}
 for(let n=0;n<6;n++)b.beam([x-3,ground+n*h/6,z+3.4],[x+3,ground+(n+1)*h/6,z+3.4],.8,0xad8760);
 const end=x+side*(h*.65);b.beam([x,y,z],[end,y+6,z],2.3,0xbb8d56);b.beam([x,y+10,z],[end,y+6,z],.82,0x805f4a);
 b.beam([end,y+6,z],[end,y-10,z],.19,0x897968);b.add('block',x,y-2,z,7,3.6,8,0x535a55);b.add('orb',x,y+11,z,1.2,1.2,1.2,0xff8c55,0,0,0,true);
}
export function makeField(){
 const root=new T.Group(),b=new YardBatches(),rand=rng(13017);root.name='graveyard';root.add(floor());
 for(let i=0;i<33;i++){const side=i%2?1:-1,z=40-i*16, x=side*(108+rand()*55);
   rack(b,x,z,28+rand()*49,13+rand()*24,side*(.08+rand()*.38),0x5ac1c7);
   if(i%3===0)b.beam([x,terrainHeight(x,z)+25,z],[x+side*6,8,z-42],.65,0xa07149);
 }
 // A collapsed service bridge frames the first signal without obstructing the scan path.
 for(const side of [-1,1]){
   const xx=side*45,zz=side<0?-95:-122,h=side<0?31:24;
   b.beam([xx-3,2,zz],[xx-1,h,zz],2.1,0x5e6969);b.beam([xx+3,2,zz],[xx+1,h,zz],2.1,0x5e6969);
   b.beam([xx,h,zz],[side*14,h+2,zz-8],2.9,0x947b56);
   b.beam([xx,h-6,zz],[side*16,h+2,zz-8],1.05,0x866b4f);
   for(let lamp=0;lamp<4;lamp++)b.add('flat',xx-side*lamp*7,h+.4,zz-lamp*1.8,2.8,.42,.8,0xdb9953,0,0,0,true);
 }
 // Collapsed cable gantries show passage scale and break the canyon skyline.
 for(const [x,z,h,lean] of [[-61,-76,31,.19],[74,-237,42,-.21],[-62,-366,39,.28]]){
   b.beam([x-3,2,z],[x+lean*55,h,z-9],2.5,0x8c7660);
   b.beam([x+3,2,z-3],[x+lean*55+4,h-1,z-9],1.4,0x6d7c77);
   const end=-x*.70;for(let j=0;j<3;j++){let last=[x+lean*55,h-j,z-7+j*2.6];
     for(let k=1;k<=8;k++){const t=k/8,cur=[x+(end-x)*t,h+(6-h)*t-Math.sin(t*Math.PI)*6,z-7-31*t+j*2.6];
       b.beam(last,cur,j===1?.55:.28,j===1?0x8d6646:0x455253);last=cur;}}
 }
 for(let i=0;i<77;i++){const side=i%2?1:-1,z=15-rand()*939,x=side*(31+rand()*95),floor=terrainHeight(x,z);
   b.add('block',x,floor+.3,z,2+rand()*6,.45+rand(),1.1+rand()*2.0,i%3===0?0x946e51:0x617578,0,rand()*3,rand()*.14);
   if(i%7===0)b.add('flat',x,floor+1.1,z,2.9,.12,.28,0x86bab4,0,rand()*3,0,true);
 }
 for(const s of scanSites){
   const y=terrainHeight(s.x,s.z);b.add('block',s.x,y+2.4,s.z,12,4.8,8,0x494c4b,0,.3);
   b.add('block',s.x,y+4.9,s.z,8,.65,5,0xbdd3cf,0,.3);b.add('pipe',s.x-6,y+3,s.z,1,6,1,0xa27648);
   b.add('block',s.x,y+7.6,s.z,5.0,4.3,.62,0x39575b,-.18,.16);b.add('flat',s.x,y+7.7,s.z+.43,4.2,2.8,.22,0x6dc2c0,-.18,.16,0,true);
 }
 for(let j=0;j<15;j++){
   const z=-500-j*32;if(j===4||j===5)continue;
   b.add('block',57,12,z,39,3.0,31,0x6b7472,0,.018,(j===7?.055:0));
   b.add('flat',75,14,z,1.25,1.6,31,0xa7a29a);
   if(j%2===0){b.add('block',48,4.6,z,4.5,14,8,0x535e5d);b.add('block',69,4.6,z,4.5,14,8,0x535e5d);}
 }
 b.add('block',wreck.x,-11.4,wreck.z,34,13,89,0x875d45,.05,.20,.15);
 b.add('block',wreck.x-2,-4.6,wreck.z-17,22,9,22,0x71807a,.05,.20,.15);
 b.add('block',wreck.x-1,1,wreck.z-16,20,2,17,0x343f46,.05,.20,.15);
 b.beam([wreck.x,1,wreck.z-20],[wreck.x-4,21,wreck.z-18],.8,0x846f58);
 b.add('orb',wreck.x-4,21,wreck.z-18,1.9,1.9,1.9,0x60dcd0,0,0,0,true);
 for(const box of cover){
   if(box.crane){crane(b,box.x,box.z,box.h,box.x>0?-1:1);continue;}
   const y=terrainHeight(box.x,box.z);
   b.add('block',box.x,y+box.h/2,box.z,box.w,box.h,box.d,box.z< -980?0x656c62:0x6e6455);
   for(let j=0;j<5;j++){const xx=box.x+(j-2)*box.w*.18;b.add('flat',xx,y+box.h*.51,box.z+box.d*.5+.2,.52,box.h*.88,.38,0x9b8b72);}
   b.add('flat',box.x,y+box.h*.79,box.z+box.d*.5+.48,box.w*.91,.55,.22,0xa67c48);
 }
 for(let j=0;j<3;j++)for(const side of [-1,1]){
   const z=-1020-j*111,x=side*(137+j*3);b.add('block',x,21+j*4,z,70,44+j*8,25,0x596262,0,side*.13);
   crane(b,x+side*7,z-15,45+j*8,-side);
 }
 for(let n=0;n<110;n++){
   const theta=n/110*Math.PI*2,x=Math.cos(theta)*130,z=-1592+Math.sin(theta)*130;
   b.add('flat',x,3.16,z,3.6,.18,1.25,n%11===0?0xe2a466:0x9e9180,0,-theta);
 }
 for(let i=0;i<42;i++){const x=(i%2?1:-1)*(185+rand()*270),z=60-rand()*2010,h=35+rand()**2*123;
   b.add('block',x,h*.5,z,15+rand()*23,h,16+rand()*24,0x394a50,0,rand()*.3);
   b.add('flat',x,h*.86,z+10,8,.7,1.1,0x79b0b2,0,0,0,true);
 }
 for(let i=0;i<60;i++){
   const z=-i*29,x=(i%2?1:-1)*(38+Math.sin(i*.7)*14);b.add('flat',x,terrainHeight(x,z)+.13,z,1.1,.2,6,0xbb9b65);
 }
 const updateVisibility=b.build(root,true);
 const gates=[-1,1].map(sign=>{const door=new T.Mesh(geom.block,simple(0x994e3c,.58,.39));door.position.set(sign*32,31,-1758);door.scale.set(65,59,12);root.add(door);return door;});
 const frame=new YardBatches();for(const sign of [-1,1]){frame.add('block',sign*77,41,-1758,26,83,29,0x4b5758);frame.add('flat',sign*67,42,-1743,2.9,72,.75,0xf27655,0,0,0,true);}
 frame.add('block',0,79,-1758,160,13,25,0x5e6664);frame.build(root);
 const water=new T.Mesh(new T.PlaneGeometry(126,448),new T.MeshStandardMaterial({color:0x416a70,metalness:.63,roughness:.24,transparent:true,opacity:.78}));
 water.rotation.x=-Math.PI/2;water.position.set(-105,-6.8,-732);root.add(water);
 return {root,gates,updateVisibility};
}
export function makeBay(){
 const root=new T.Group(),b=new YardBatches();root.name='maintenance bay';
 b.add('flat',0,-.25,0,45,.5,45,0x747d77);b.add('pipe',0,.15,0,13,.3,13,0x363f40);
 b.add('ring',0,.37,0,14,14,7,0xe6a662,-Math.PI/2,0,0,true);
 for(const x of [-15,15])for(const z of [-13,0,13]){b.add('block',x,6,z,1.35,12,1.35,0x6a6c62);b.beam([x,8,z],[x*.68,12,z],.78,0xb5986f);}
 for(const z of [-13,0,13]){b.add('block',0,12,z,31,.68,1.1,0x526567);b.add('flat',0,11.61,z,19,.14,.5,0xcbe7da,0,0,0,true);}
 for(let n=-6;n<=6;n++){b.add('flat',n*2.4,.02,0,.04,.06,34,0x324043);b.add('flat',0,.02,n*2.4,34,.06,.04,0x324043);}
 for(let i=0;i<12;i++){const x=-13+i*2.32;b.add('block',x,3.4,-14,1.93,6.8,2.1,0x536464);b.add('flat',x,4.9,-12.9,1.42,.14,.1,0x7ec0c2,0,0,0,true);}
 for(const x of [-10,10])b.add('flat',x,.072,0,.24,.10,21,0xc4a062);
 for(const side of [-1,1])for(let j=0;j<4;j++){
   const z=-10+j*6;b.add('block',side*15,4.8,z,1.05,9,5.4,0x53676c);
   for(let k=0;k<5;k++)b.add('flat',side*14.4,3+k*.64,z,.2,.29,4.4,0x78847d);
   b.beam([side*14,1,z-2],[side*14,8,z+2],.29,0xb09263);
 }
 for(let j=0;j<9;j++){
   const x=-13+j*3.25;b.add('block',x,12.3,-.3,3.1,.29,29,0x536063);
   if(j%2===0)b.add('flat',x,12.09,-2,2.35,.05,19,0x839b98);
 }
 b.build(root);return root;
}
