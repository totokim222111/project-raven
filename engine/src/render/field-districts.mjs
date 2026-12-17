import * as T from 'three';
import {Batch} from './geometry.mjs';
import {opticalBox} from './optics.mjs';
import {seeded} from '../engine/space.mjs';
import {enamelHarbor} from './harbor-metal.mjs';
import {deckReflectionLayer} from './deck-mirror.mjs';

const steel=0x647982,coal=0x35464f,pale=0xb2b4a2,rust=0x966e53,amber=0xff9e47,cyan=0x82dacc;

export function attachDistrict(parent,batch,cx,cz,name,material,mirror=false,harbor=false){
  const lod=new T.LOD(),near=batch.mesh(lod);
  if(material)near.material=material;
  else if(harbor)enamelHarbor(near);
  if(mirror)near.layers.enable(deckReflectionLayer);
  near.name=name;lod.position.set(cx,0,cz);near.position.set(-cx,0,-cz);
  lod.addLevel(near,0);lod.addLevel(new T.Group(),2250,.055);
  parent.add(lod);
}

function skyline(b,t,detailed){
  const {x,z,w,h,d,warm,profile}=t,color=warm?0x947e6e:0x72838a;
  if(t.facility==='quayside'){
    const top=h*.84;
    for(const s of [-1,1]){
      const xx=x+s*w*.37;
      b.part('plate',xx,h*.073,z,w*.21,h*.14,d*.82,coal);
      b.part('box',xx,top*.50,z,w*.12,top,d*.19,rust);
      if(detailed)for(let n=0;n<4;n++)b.link([xx-w*.055,h*(.15+n*.16),z-d*.09],[xx+w*.065,h*(.29+n*.16),z+d*.09],1.7,pale);
    }
    b.part('box',x,top,z,w,.07*h,d*.28,steel);
    for(const side of [-1,1])b.part('box',x+w*.26,h*(.88+side*.03),z+side*d*.085,w*1.40,1.9,2.0,rust,0,0,.14);
    b.part('plate',x-w*.26,top-3,z,w*.26,8,d*.32,pale);
    b.part('box',x+w*.86,h*.72,z,1.0,h*.38,1.0,coal);
    b.part('box',x+w*.86,h*.53,z,w*.19,2.7,d*.14,amber);
    if(detailed)for(let n=0;n<8;n++)
      b.link([x+w*(n*.17-.39),h*(.832+n*.012),z-d*.07],[x+w*(n*.17-.23),h*(.90+n*.012),z+d*.07],1.35,pale);
    return;
  }
  if(t.facility==='tankfarm'){
    for(const s of [-1,1]){
      const xx=x+s*w*.22,diam=w*(s>0?.47:.58),rise=h*(s>0?.53:.66);
      b.part('round',xx,rise*.46,z,diam,rise*.92,diam,color);
      b.part('cone',xx,rise*.945,z,diam,rise*.09,diam,pale);
      if(detailed)for(const j of [.19,.52,.83])b.part('round',xx,rise*j,z,diam*1.014,1.4,diam*1.014,j===.52?rust:steel);
    }
    const xx=x+w*.38,zz=z-d*.44;
    b.part('round',xx,h*.49,zz,w*.13,h*.98,w*.13,steel);
    b.part('round',xx,h*.88,zz,w*.15,h*.08,w*.15,rust);
    return;
  }
  if(t.facility==='power'){
    b.part('plate',x,h*.095,z,w,h*.19,d*.57,coal);
    for(const side of [-1,1]){
      const xx=x+side*w*.35;
      b.link([xx-side*w*.1,h*.16,z],[xx+side*w*.035,h*.81,z],w*.10,steel);
      if(detailed)for(const y of [.35,.46,.57,.68])b.part('round',xx,h*y,z,w*.18,1.5,w*.18,pale);
    }
    b.part('box',x,h*.80,z,w*.91,2.8,3.0,pale);
    b.part('box',x,h*.76,z,w*.91,1.3,2.7,rust);
    return;
  }
  b.part('plate',x,h*.47,z,w,h*.94,d,color);
  b.part('box',x,h*.32,z,w*.87,h*.62,d*.95,coal);
  b.part('plate',x+w*.075,h*.91,z,w*(profile ? .56 : .76),h*.27,d*.68,steel);
  if(profile)b.part('box',x-w*.11,h*1.06,z,.86,h*.23,.86,pale);
  if(!detailed)return;
  for(const side of [-1,1]){
    const face=z+side*d*.48;
    b.part('box',x+w*.09,h*.51,face,w*.49,h*.54,.45,steel);
    for(let j=0;j<4;j++){
      const yy=h*(.23+j*.15);
      b.part('box',x,yy,face+side*.31,w*.76,.83,.35,pale);
      b.part('box',x+(j%2?-.20:.17)*w,yy+1,face+side*.5,w*.18,.45,.22,warm?amber:cyan,0,0,0,.64);
    }
  }
}
function distantRidge(b,edge,detail){
  const {axis,side,x,z}=edge,along=axis==='z'?z:x;
  const rnd=seeded(Math.floor((along+7500)*19)+(side+2)*571);
  const width=axis==='z'?edge.d:edge.w,height=135+rnd()*156,tint=[0x536772,0x748389,0x948f88].map(h=>new T.Color(h));
  const point=(s,h,l)=>axis==='z'?[x+l*side,h,z+s]:[x+s,h,z+l*side];
  const toe=[],bench=[],crest=[];
  for(let i=0;i<=6;i++){
    const s=width*(i/6-.5);
    toe.push(point(s,0,68+rnd()*48));
    bench.push(point(s+12*(rnd()-.5),height*(.24+.23*rnd()),167+rnd()*48));
    crest.push(point(s,height*(.41+.63*rnd()),272+rnd()*42));
  }
  const triangle=(a,c,d,col)=>{
    const ab=new T.Vector3(c[0]-a[0],c[1]-a[1],c[2]-a[2]),ac=new T.Vector3(d[0]-a[0],d[1]-a[1],d[2]-a[2]);
    const n=ab.cross(ac).normalize();
    if((axis==='z'?n.x:n.z)*side>0){n.negate();[c,d]=[d,c];}
    for(const p of [a,c,d])b.vertex(...p,n.x,n.y,n.z,col,0);
  };
  const rows=detail?[toe,bench,crest]:[toe,crest];
  for(let j=1;j<rows.length;j++)for(let i=0;i<6;i++){
    const a=rows[j-1],c=rows[j];
    triangle(a[i],c[i],a[i+1],tint[(i+j)%3]);triangle(a[i+1],c[i],c[i+1],tint[(i+j+1)%3]);
  }
}
function boundary(b,edge,detailed){
  const {x,z,w,d,axis,side}=edge;
  b.part('box',x,1.15,z,w,2.3,d,steel);
  b.part('box',x,2.45,z,w,.32,d,pale);
  if(!detailed)return;
  const span=axis==='z'?d:w;
  for(let t=-span*.5+14;t<span*.5;t+=78){
    const xx=axis==='z'?x:x+t,zz=axis==='z'?z+t:z;
    b.part('box',xx,6,zz,.68,12,.75,coal);
    b.part('box',xx,12.1,zz,2.2,.42,1.7,amber,0,0,0,.68);
    const faceX=xx-(axis==='z'?side*1.8:0),faceZ=zz-(axis==='x'?side*1.8:0);
    b.part('box',faceX,1.4,faceZ,axis==='z' ? .20 : 5.0,.35,axis==='z'?5.0:.20,rust);
  }
}

// Only the deterministic layout is retained outside the camera's neighbourhood.
// Three updates LODs with the active camera, including an immersive stereo camera.
class PerimeterDistrict extends T.LOD{
  constructor(layout){
    super();
    this.layout=layout;
    this.name='perimeter-district';
    const {x,z}=layout.edge;
    this.position.set(x,0,z);
    this.near=new T.Group();this.far=new T.Group();
    this.near.position.set(-x,0,-z);this.far.position.set(-x,0,-z);
    this.addLevel(this.near,0);this.addLevel(this.far,1170,.06);this.addLevel(new T.Group(),2420,.05);
  }
  populate(group,detail){
    if(group.children.length)return;
    const b=new Batch('structure');
    boundary(b,this.layout.edge,detail);
    if(this.layout.ridge)distantRidge(b,this.layout.edge,detail);
    for(const t of this.layout.towers)skyline(b,t,detail);
    const mesh=b.mesh(group);mesh.castShadow=false;mesh.receiveShadow=false;
    mesh.name=detail?'perimeter-facades':'perimeter-silhouette';
    group.updateWorldMatrix(true,true);
  }
  release(group){
    const mesh=group.children[0];
    if(mesh){group.remove(mesh);mesh.geometry.dispose();}
  }
  update(camera){
    const m=camera.matrixWorld.elements;
    const distance=Math.hypot(m[12]-this.position.x,m[13],m[14]-this.position.z);
    if(distance<1310)this.populate(this.near,true);
    if(distance>1670)this.release(this.near);
    if(distance>965&&distance<2540)this.populate(this.far,false);
    if(distance<755||distance>2860)this.release(this.far);
    super.update(camera);
  }
}
export function addPerimeter(parent,stage,solids){
  const lim=stage.limits;
  const rnd=seeded(stage.seed+533);
  for(const axis of ['x','z']){
    const length=axis==='x'?lim.x:lim.z;
    for(const side of [-1,1])for(let from=-length;from<length;from+=550){
      const to=Math.min(length,from+550),center=(from+to)*.5,span=to-from;
      const x=axis==='z'?side*(lim.x+3):center,z=axis==='x'?side*(lim.z+3):center;
      const edge={axis,side,x,z,w:axis==='x'?span-.24:3.8,d:axis==='z'?span-.24:3.8};
      const towers=[];
      for(let t=from+28;t<to-10;t+=145+rnd()*53){
        for(let bank=0;bank<2;bank++){
          const offset=side*(70+bank*132+rnd()*53),along=t+(bank?28:-12);
          const tx=axis==='z'?x+offset:along,tz=axis==='x'?z+offset:along;
          const w=37+rnd()*33,d=38+rnd()*28,h=44+bank*54+rnd()*85;
          const facility=stage.harbor?['quayside','tankfarm','power','warehouse'][Math.abs(Math.round(along/107)+bank*2)%4]:'warehouse';
          towers.push({x:tx,z:tz,w,d,h,warm:rnd()>.74,profile:rnd()>.42,facility});
          if(facility==='quayside'){
            for(const dir of [-1,1])solids.push(opticalBox(tx+dir*w*.37,h*.42,tz,w*.13,h*.84,d*.2));
          }else solids.push(opticalBox(tx,h*(facility==='warehouse'?.46:.25),tz,w*.84,h*(facility==='warehouse'?.92:.50),d*.76));
        }
      }
      const ridge=stage.field?.bridges?.length&&((axis==='z'&&center>900)||(axis==='z'&&side===-1&&center>-3800));
      parent.add(new PerimeterDistrict({edge,towers,ridge}));
    }
  }
}
