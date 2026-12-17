import * as T from 'three';

// The Blender exporter stores joint-local positions in millimetres and one paint role per triangle.
function readParts(buffer){
  const data=new DataView(buffer);
  if(data.getUint32(0)!==0x47464b31)throw new Error('Unknown workshop mesh format');
  const count=data.getUint16(4,true),parts=new Map(),decoder=new TextDecoder();
  let offset=6;
  for(let part=0;part<count;part++){
    const length=data.getUint8(offset),vertices=data.getUint16(offset+1,true),faces=data.getUint16(offset+3,true);
    offset+=5;
    const name=decoder.decode(new Uint8Array(buffer,offset,length));offset+=length;
    const xyz=new Float32Array(vertices*3),indices=new Uint16Array(faces*3);
    const roles=new Uint8Array(faces),normals=new Float32Array(faces*3);
    for(let i=0;i<xyz.length;i++){xyz[i]=data.getInt16(offset,true)/1000;offset+=2;}
    for(let f=0;f<faces;f++){
      const i=f*3;
      for(let k=0;k<3;k++){indices[i+k]=data.getUint16(offset,true);offset+=2;}
      roles[f]=data.getUint8(offset++);
      const a=indices[i]*3,b=indices[i+1]*3,c=indices[i+2]*3;
      const ux=xyz[b]-xyz[a],uy=xyz[b+1]-xyz[a+1],uz=xyz[b+2]-xyz[a+2];
      const vx=xyz[c]-xyz[a],vy=xyz[c+1]-xyz[a+1],vz=xyz[c+2]-xyz[a+2];
      const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;
      const divisor=Math.hypot(nx,ny,nz)||1;
      normals[i]=nx/divisor;normals[i+1]=ny/divisor;normals[i+2]=nz/divisor;
    }
    parts.set(name,{xyz,indices,roles,normals});
  }
  if(offset!==buffer.byteLength)throw new Error('Incomplete workshop mesh');
  return parts;
}

async function loadWorkshop(){
  try{
    const response=await fetch(new URL('../../assets/models/gulf-workshop.bin',import.meta.url));
    if(!response.ok)throw new Error(String(response.status));
    return readParts(await response.arrayBuffer());
  }catch(error){
    console.warn('Workshop unavailable, using local joint geometry.',error);
    return new Map();
  }
}

export const workshopParts=await loadWorkshop();
// Blender's two gauge triangles mark the mouth and one point farther along its outward axis.
export function exhaustSocket(parent,fit,role,side){
  const gauge=workshopParts.get(role+'-axis-'+fit),lift=role==='lift',socket=new T.Object3D();
  const mouth=new T.Vector3(...(lift?[.035,-.622,.567]:[.46,.86,1.28]));
  const axis=new T.Vector3(0,lift?-.71:0,lift?.70:1).normalize();let radius=lift?.132:.158;
  if(gauge){
    const centers=[new T.Vector3(),new T.Vector3()],point=new T.Vector3();
    for(let i=0;i<gauge.roles.length;i++){
      const center=centers[gauge.roles[i]];
      for(let k=0;k<3;k++)center.add(point.fromArray(gauge.xyz,gauge.indices[3*i+k]*3));
      center.multiplyScalar(1/3);
    }
    mouth.copy(centers[0]);axis.subVectors(centers[1],mouth).normalize();
    const face=gauge.roles.indexOf(0);
    radius=point.fromArray(gauge.xyz,gauge.indices[face*3]*3).distanceTo(mouth);
  }
  mouth.x*=side;axis.x*=side;socket.position.copy(mouth);
  socket.quaternion.setFromUnitVectors(new T.Vector3(0,0,1),axis);
  socket.name=role+'-nozzle-'+(side<0?'left':'right');socket.userData.role=role;socket.userData.throatRadius=radius;
  parent.add(socket);return socket;
}
export function workshopPalette(paint,trim,accent,sensor){
  return [0x172534,0x435365,paint,trim,0xb9cdd1,accent,sensor,0xddab59,0x419daa].map(value=>new T.Color(value));
}
