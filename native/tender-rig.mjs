// What the drawing of S-09 (tools/s09/forge.mjs) and the craft over the deck (tender-armour.mjs) must agree on: which
// bones there are and where they rest. World units, x to its left, y up, z ahead. deck-tender.mjs flies it.
import * as T from 'three';

// One lift fan, worn four times: the arm points at the fuselage along -x.
export const limbBones=['duct','rotor','vane'];
export const trunkBones=['hull','mast0','mast1','mast2','cord','plug','jawL','jawR','lid0','lid1'];
export const fans=[[5.38,0,2.13],[5.38,0,-3.02],[-5.38,0,2.13],[-5.38,0,-3.02]];
// Where the mast leaves the belly, how long each of its three lengths is, and where the jaws hinge on the plug.
export const root=[0,-1.32,2.52],section=3.0,jawAt=[1.69,0,-.22];

const e=new T.Euler(),q=new T.Quaternion(),one=new T.Vector3(1,1,1),p=new T.Vector3(),up=new T.Vector3(0,1,0),d=new T.Vector3(),s=new T.Vector3();
const place=(out,x,y,z,rx=0,ry=0,rz=0)=>out.compose(p.set(x,y,z),q.setFromEuler(e.set(rx,ry,rz)),one);

/** The bones of fan i in the frame of the hull. m: {spin, tilt} */
export function limbPose(out,i,m={}){
  const [x,y,z]=fans[i],turn=x<0?Math.PI:0,side=x<0?-1:1;
  place(out[0],x,y,z,0,turn,0);
  place(out[1],0,0,0,0,(i%2?1:-1)*(m.spin??0),0).premultiply(out[0]);
  place(out[2],0,-1.36,0,side*(m.tilt??0),0,0).premultiply(out[0]);
  return out;
}
/** The rest of it in the frame of the site. m: {hull: Matrix4, plug: Vector3, yaw, grip, lids} */
export function trunkPose(out,m={}){
  const g=name=>out[trunkBones.indexOf(name)],hull=g('hull');
  if(m.hull)hull.copy(m.hull);else hull.makeTranslation(0,6.63,-2.73);
  const plug=m.plug??p.clone().set(0,0,0),grip=m.grip??0;
  const start=s.fromArray(root).applyMatrix4(hull).clone(),foot=new T.Vector3(plug.x,plug.y+1.55,plug.z);
  d.subVectors(foot,start);const long=Math.max(.2,d.length());d.divideScalar(long);
  // Each length slides out of the one above it. Drawn in, they stand inside the fuselage.
  const lean=new T.Quaternion().setFromUnitVectors(up,d.clone().negate());
  [.36,.70,1].forEach((k,i)=>g('mast'+i).compose(new T.Vector3().copy(start).addScaledVector(d,long*k),lean,one));
  g('cord').compose(new T.Vector3().copy(start).addScaledVector(d,long),lean,new T.Vector3(1,long,1));
  place(g('plug'),plug.x,plug.y,plug.z,0,m.yaw??0,0);
  for(const [name,side] of [['jawL',1],['jawR',-1]])
    place(g(name),side*(jawAt[0]-.76*grip),jawAt[1],jawAt[2]+.525*grip,0,side*(.558*(1-grip)-.14*grip),0).premultiply(g('plug'));
  for(const [name,side] of [['lid0',1],['lid1',-1]])place(g(name),side*1.02,-1.52,2.52,0,0,side*(1.92*(m.lids??1))).premultiply(hull);
  return out;
}
