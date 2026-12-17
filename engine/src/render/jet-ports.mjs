import * as T from 'three';
import {machinedMouth} from './machined-mouth.mjs';
import {addBatch,node} from './geometry.mjs';

// Meter-scale mouth positions on the modeled hull. The lift bells on the nine crew frames articulate with the shins.
const designs={
  prism:{brake:[.581,.51,-.294,.073],side:[.614,.312,.332,.074],dorsal:[.627,1.068,.79,.087]},
  raven:{brake:[.628,.986,-.38,.068],side:[.59,.554,.354,.087],dorsal:[.674,1.526,.718,.076]},
  frame:{brake:[1.29,1.48,-.46,.177],side:[.94,.24,.61,.157],dorsal:[.47,1.53,1.00,.147]},
  spam:{main:[1.03,2.43,1.34,.190],brake:[.77,1.48,-.70,.135],side:[1.16,2.08,.58,.160],dorsal:[.88,2.92,.53,.146],lift:[.78,1.51,.65,.148]},
  drone:{main:[.68,1.32,1.21,.149],brake:[.66,1.26,-1.17,.128],side:[1.02,1.32,.34,.134],dorsal:[1.63,1.87,.08,.144],lift:[1.63,1.56,.08,.173]},
  bulwark:{main:[.64,2.64,1.97,.225],brake:[.81,1.50,-.80,.190],side:[1.29,2.27,.72,.222],dorsal:[.72,3.49,1.22,.187],lift:[.94,.62,.72,.201]},
  shrimp:{main:[2.08,3.46,4.03,.397],brake:[2.03,2.87,-1.69,.294],side:[2.66,2.62,.91,.331],dorsal:[1.63,6.95,2.69,.306],lift:[2.31,.75,1.04,.314]},
};
const forward=new T.Vector3(0,0,1),up=new T.Vector3(0,1,0),axis=new T.Vector3(),rot=new T.Quaternion(),euler=new T.Euler();

export function fitJetPorts(rig,model){
  const main=rig.nozzles||[],lift=rig.liftNozzles||[],maneuver=[];
  addBatch(rig.body,b=>{
    for(const [name,[x,y,z,r]] of Object.entries(designs[rig.family==='spark'?'prism':rig.ravenFrame?'raven':model])){
      for(const side of [-1,1]){
        if(name==='brake')axis.set(side*.12,-.04,-1);
        else if(name==='side')axis.set(side,0,.05);
        else if(name==='dorsal')axis.set(side*.11,1,.10);
        else if(name==='lift')axis.set(side*.10,-1,.18);
        else axis.set(side*.06,-.05,1);
        axis.normalize();
        const socket=node(rig.body,side*x,y,z);
        socket.quaternion.setFromUnitVectors(forward,axis);
        socket.name=name+'-nozzle-'+(side<0?'left':'right');
        socket.userData.role=name;socket.userData.throatRadius=r;
        (name==='main'?main:name==='lift'?lift:maneuver).push(socket);
        // A short ceramic collar and recessed dark valve remain physical even with the engine shut down.
        rot.setFromUnitVectors(up,axis);euler.setFromQuaternion(rot);
        const p=socket.position;
        if(model==='frame'&&name==='main')machinedMouth(b,p.x+axis.x*r*.62,p.y+axis.y*r*.62,p.z+axis.z*r*.62,axis.x,axis.y,axis.z,r,14);
        for(const [offset,radius,depth,tint] of [[-.68,1.46,1.30,0x45515a],[-.25,1.28,.57,0x829196],[-.01,1.01,.13,0x18242d]]){
          b.part('round',p.x+axis.x*r*offset,p.y+axis.y*r*offset,p.z+axis.z*r*offset,
                 r*radius*2,r*depth,r*radius*2,tint,euler.x,euler.y,euler.z);
        }
      }
    }
  });
  rig.nozzles=main;rig.liftNozzles=lift;rig.maneuverNozzles=maneuver;
  rig.exhaustPorts=[...main,...lift,...maneuver];
  return rig;
}

// Calves and dorsal housings author only the recessed valve caps in the lamp material.
// Luna also has two octagonal rear apertures above its independent wingtip camera lenses.
export function coldHousing(batch,name,palette,side=1){
  const first=batch.glow.length;
  if(!batch.form(name,palette,side))return false;
  const valve=new T.Color(0x152832);
  for(let i=first;i<batch.glow.length;i++){
    if(!batch.glow[i])continue;
    if(name==='pack-luna'&&(Math.abs(Math.abs(batch.pos[i*3])-1.30)>.19||Math.abs(batch.pos[i*3+1]-2.29)>.19))continue;
    batch.glow[i]=0;
    batch.tint[i*3]=valve.r;batch.tint[i*3+1]=valve.g;batch.tint[i*3+2]=valve.b;
  }
  return true;
}
