import * as T from 'three';
import {casting,alloy,escapement,blue,gold,nickel,bronze,ice,turn} from './clockwork.mjs';

const winding=(u,t)=>T.MathUtils.smoothstep(t-(u?.duelCombat?.attack?.at??t+2),-.93,-.13);

// The shin carries the sun gear. The eccentric is clocked by the same
// gait as the foot IK, so a sheared knee cannot keep cranking.
export function suspension(kit,low){
  const mat=alloy(low,'ice'),gear=escapement(low,ice);
  const plate=casting(low);
  plate.rim(7.82,.49,-.5,blue);
  plate.rim(7.08,.2,-.28,nickel);
  plate.teeth(7.47,.37,.64,-.04,.32,low?12:32,bronze);
  for(const side of [-1,1]){
    plate.add(new T.CylinderGeometry(.75,.75,17.4,8).translate(side*3.7,-12,-1.26),nickel);
    plate.add(new T.CylinderGeometry(1.19,1.07,8,8).translate(side*3.7,-17,-1.26),bronze);
    if(!low)for(let i=0;i<4;i++)
      plate.add(new T.CylinderGeometry(1.31,1.31,.39,8).translate(side*3.7,-15.48-i*1.41,-1.26),blue);
  }
  const housing=plate.geometry(),cases=new T.InstancedMesh(housing,mat,4),wheels=new T.InstancedMesh(gear,mat,4);
  cases.frustumCulled=wheels.frustumCulled=false;
  kit.root.add(cases,wheels);
  const transform=new T.Matrix4(),axis=new T.Matrix4(),drum=new T.Matrix4(),rot=new T.Matrix4(),size=new T.Vector3(6.69,6.69,6.69);
  const joints=['fl','fr','rl','rr'].map(id=>{
    const sign=id.endsWith('l')?-1:1;
    return {id,link:kit.bones['C02_Leg_'+id.toUpperCase()+'_Shin'],
      offset:new T.Matrix4().makeRotationY(sign*Math.PI/2).setPosition(sign*11.26,0,0),frozen:null};
  });
  return {update(f,t,u){
    const charge=winding(u,t);
    for(let i=0;i<4;i++){
      const j=joints[i];j.link.updateMatrix();
      transform.multiplyMatrices(j.link.matrix,j.offset);
      cases.setMatrixAt(i,transform);
      const a=f.gait*turn+.32*Math.sin(t*2.2)+charge*1.64;
      if(f.broken.has(j.id))j.frozen??=a;
      else j.frozen=null;
      axis.makeTranslation(0,0,.46+charge*.83);
      rot.makeRotationZ((i===1||i===2?-1:1)*(j.frozen??a));
      drum.copy(transform).multiply(axis).multiply(rot).scale(size);
      wheels.setMatrixAt(i,drum);
    }
    cases.instanceMatrix.needsUpdate=wheels.instanceMatrix.needsUpdate=true;
  },dispose(){
    for(const o of [cases,wheels]){o.removeFromParent();o.dispose();o.geometry.dispose();}
    mat.dispose();
  }};
}

// C-04 is a mechanical ephemeris carried on the back of the observer.
// At the lock point its three axes coincide. JEPA rides outside the drive.
export function ephemeris(root,low){
  const mount=new T.Group(),mat=alloy(low,'orbit');mount.name='C-04 · ephemeris';root.add(mount);
  const cages=[];
  for(let i=0;i<3;i++){
    const b=casting(low),r=7.48-i*1.09;
    b.rim(r,.235,0,i===1?bronze:blue);
    b.rim(r+.29,.076,0,i===2?nickel:gold);
    b.teeth(r,.126,.63,0,.23,low?20:60,i===1?gold:nickel,.18);
    b.teeth(r,.33,.69,.185,.13,6,ice);
    for(const side of [-1,1]){
      b.add(new T.SphereGeometry(.61,low?8:16,8).translate(side*r,0,0),bronze);
      b.add(new T.CylinderGeometry(.28,.37,.3,10).rotateX(Math.PI/2).translate(side*r,0,.56),ice);
    }
    if(!i)for(const s of [-1,1])b.add(new T.CylinderGeometry(.15,.29,6.7,6).rotateZ(1.57).translate(3.75*s,0,0),blue);
    const wheel=new T.Mesh(b.geometry(),mat);mount.add(wheel);cages.push(wheel);
  }
  const planet=new T.Mesh(escapement(low,ice),mat);mount.add(planet);planet.scale.setScalar(2.55);
  return (run,t)=>{
    const u=run.units.find(v=>v.type==='jepa'&&v.hp>0&&!v.departed);
    mount.visible=!!u;
    if(!u)return;
    mount.position.set(u.x-Math.sin(u.yaw)*2.2,u.y+u.center+.6,u.z+Math.cos(u.yaw)*2.2);
    mount.rotation.y=Math.PI-u.yaw;
    const lock=Math.max(winding(u,t),T.MathUtils.smoothstep((u.attackWarningUntil??0)-t,0,.35));
    for(let i=0;i<3;i++){
      const a=(i%2?-1:1)*t*(.17+i*.2);
      cages[i].rotation.set((1-lock)*Math.sin(a)*.77,(1-lock)*Math.cos(a)*.71,a+lock*turn/6);
    }
    planet.rotation.z=-t*1.76+lock;
  };
}

