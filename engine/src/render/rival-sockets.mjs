// Bells, fins and arm bearing of a named boss hull. The hull has these parts in its own shell,
// so a socket here is only a place and a direction: nothing in this file draws.
import * as T from 'three';
import {node} from './geometry.mjs';
const forward=new T.Vector3(0,0,1),axis=new T.Vector3();
const {lerp,clamp}=T.MathUtils;
// Where a hull names no bells of its own: flat outlets under the shoulders, at the flanks and on the back.
const spare={brake:[.62,.80,-.42,0,-.04,-1,.10],side:[.72,.42,.10,1,0,.05,.11],dorsal:[.40,1.25,.52,.11,1,.10,.09]};
export function bossSockets(rig,head){
  const k=head.tall,{bones}=rig,main=[],lift=[],maneuver=[];
  rig.root.updateMatrixWorld(true);
  for(const n of rig.nozzles)n.removeFromParent();
  // jets: role, part, x, y, z, aim x, y, z, radius. Heights of the machine, drawing axes; x>0 stands for both sides.
  for(const [role,part,x,y,z,ax,ay,az,r] of head.jets??[])for(const side of x>0?[1,-1]:[1]){
    const bone=bones[part]??bones[part+(side>0?'.R':'.L')]??bones.core,at=bone.getWorldPosition(new T.Vector3());
    const n=node(bone,side*x*k-at.x,y*k-at.y,-z*k-at.z);
    n.quaternion.setFromUnitVectors(forward,axis.set(side*ax,ay,-az).normalize());
    n.name=role+'-nozzle-'+(x>0?side>0?'right':'left':'centre');n.userData.role=role;n.userData.throatRadius=r*k;
    (role==='main'?main:role==='lift'?lift:maneuver).push(n);
  }
  if(!main.length)throw Error('boss hull without a main bell: '+head.id);
  for(const [role,[x,y,z,ax,ay,az,r]] of Object.entries(spare)){
    if(maneuver.some(n=>n.userData.role===role))continue;
    for(const side of [1,-1]){
      const n=node(rig.body,side*x,y,z);
      n.quaternion.setFromUnitVectors(forward,axis.set(side*ax,ay,az).normalize());
      n.name=role+'-nozzle-'+(side>0?'right':'left');n.userData.role=role;n.userData.throatRadius=r;maneuver.push(n);
    }
  }
  for(const leg of rig.legs)leg.lift.position.set(0,leg.heel.y*.55,.16+Math.max(0,leg.heel.z*.5));
  rig.nozzles=main;
  if(lift.length)rig.liftNozzles.splice(0,rig.liftNozzles.length,...lift);
  rig.maneuverNozzles=maneuver;rig.exhaustPorts=[...main,...rig.liftNozzles,...maneuver];
  for(let i=2;i<4;i++)rig.grips[i].userData.seatZ=rig.grips[i].position.z;
  const fin=rig.bones.core.parent,stance=head.stance;
  rig.fins=[-1,1].map(s=>{
    const g=node(fin,s*stance.fin[0],stance.fin[1],stance.fin[2]);
    g.name='boss-fin-'+(s>0?'R':'L');
    return g;
  });
}
const q=new T.Quaternion(),aimed=new T.Quaternion(),turn=new T.Euler();
// The drawing stands with level forearms. The common gait expects them hanging, so the elbow gives that angle back,
// and whatever the limbs do the weapon keeps the line it is aimed along.
export function poseHull(rig,u,time){
  const s=rig.signal,m=rig.motor,loose=rig.finPlay??1;
  const fold=clamp(m.dash*.737+m.rush*.752+m.glide*.246+m.brake*.156,0,1);
  const cast=s.brace,rebound=s.recoil*4.65,cover=s.cover,footed=1-m.flying;
  const drop=(u.defeatKneel??0)*.97+s.fracture*.499+s.slump*.57,age=m.age+(u.seed??0);
  rig.body.rotation.x+=-.095*cast*footed+.107*rebound+.221*drop;
  rig.body.rotation.z+=.109*s.slump+.11*(s.swing-s.bank)*m.flying;
  rig.head.rotation.x+=s.pitch*.73+.187*drop;
  const ready=clamp(.35+cast*.8+m.dash*.3,0,1);
  for(let i=0;i<2;i++){
    const side=i?1:-1,arm=rig.arms[i],elbow=rig.forearms[i],hand=rig.hands[i],held=u.swings?.[1-i];
    const gate=i===0?cover:cast*.2,brake=(m.quickX||0)*m.dash*side,sag=s.slump*(i===0?1:.35);
    if(!held){
      arm.rotation.x+=-.16+gate*.30+s.pitch*.30-.40*drop-.20*s.approach+.12*s.flare;
      arm.rotation.z=arm.rotation.z*.55+side*(.14*s.flare+.07*s.approach-.081*sag);
      arm.rotation.y=arm.rotation.y*.6+side*(.14*gate+.03*cast);
      elbow.rotation.x+=-.42-.34*(1-ready)*footed+.14*gate+s.pitch*.30-.10*rebound-.35*drop;
      elbow.rotation.z=elbow.rotation.z*.6+side*(.08*s.approach-.095*sag);
      // Pitch of the barrel in the trunk's own space, eased from a low carry up to the line of fire.
      const low=-.30*(1-ready)*footed-.55*drop;
      q.copy(rig.body.quaternion).multiply(arm.quaternion).multiply(elbow.quaternion).invert();
      aimed.setFromEuler(turn.set(low+s.pitch+.16*rebound,rig.body.rotation.y,0,'YXZ'));
      hand.quaternion.multiplyQuaternions(q,aimed);
    }
    const fin=rig.fins[i],collar=rig.grips[i===0?3:2],drift=Math.sin(age*1.83+side*.38)*.012;
    fin.rotation.set((-.02-.20*fold+.10*rebound-.18*drop+.07*brake+.05*m.flying)*loose,
      side*(-.05*cast-.22*fold+.10*drop)*loose,side*(.10*cast+.06*fold+.10*m.brake+drift-.16*drop)*loose,'YXZ');
    collar.rotation.x=(s.pitch*.6*cast+.10*rebound)*(rig.rackPlay??1);
    collar.position.z=collar.userData.seatZ+(.16*rebound)*(rig.rackPlay??1);
  }
}
