import {Matrix4,Quaternion,Vector3} from 'three';

// One aligned front for the whole XR session: yaw 0 of the reference space plus
// the in-game 「정면·높이 다시 맞추기」 offset. Cockpit, briefing, hangar, loading
// card, title and menus all face this direction, so the head direction at the
// moment a scene is placed never becomes a new front. Yaw uses Three's
// rotation.y convention: 0 looks down -Z and positive turns to the left.
const state={yaw:0,space:null,epoch:0};
const UP=new Vector3(0,1,0);
// Eye centre to neck pivot in head coordinates, metres.
export const neckOffset=Object.freeze([0,-.07,.09]);
const ray=new Vector3(),point=new Vector3(),neck=new Vector3(),turn=new Quaternion(),other=new Quaternion();
const toWorld=new Matrix4(),scratch=new Vector3(),scale=new Vector3();

function changed(yaw){state.yaw=yaw;state.epoch++;}
function headsetReset(){changed(0);}

// A new reference space (new session, new space) starts from its own yaw 0 and
// the headset's own view reset clears the in-game offset as well.
export function trackFrontSpace(space){
  space??=null;
  if(space===state.space)return false;
  state.space?.removeEventListener?.('reset',headsetReset);
  state.space=space;
  space?.addEventListener?.('reset',headsetReset);
  changed(0);return true;
}
export function frontYaw(xr){
  if(xr)trackFrontSpace(xr.getReferenceSpace?.());
  return state.yaw;
}
// Changes whenever the front changes, so placed scenes can tell they are stale.
export function frontEpoch(){return state.epoch;}

export function headYaw(quaternion){
  ray.set(0,0,-1).applyQuaternion(quaternion);
  // Looking straight up or down still provides a heading through the top of the head.
  if(ray.x*ray.x+ray.z*ray.z<1e-5)ray.set(0,1,0).applyQuaternion(quaternion);
  return Math.atan2(-ray.x,-ray.z);
}

// Head centre and orientation of the presented eyes in reference space.
export function headPose(eyes,center,quaternion){
  center.set(0,0,0);
  for(const eye of eyes)center.add(point.setFromMatrixPosition(eye.matrix));
  if(eyes.length)center.divideScalar(eyes.length);
  if(eyes[0])quaternion.setFromRotationMatrix(eyes[0].matrix);
  if(eyes[1])quaternion.slerp(other.setFromRotationMatrix(eyes[1].matrix),.5);
  return center;
}

// 「정면·높이 다시 맞추기」: the current head yaw becomes the aligned front.
export function realignFront(xr){
  trackFrontSpace(xr?.getReferenceSpace?.());
  const eyes=xr?.getCamera?.().cameras??[];
  if(!eyes.length)return false;
  headPose(eyes,point,turn);
  changed(headYaw(turn));return true;
}

// Seat eye for a seat placed while the head may be turned. The neck pivot lies
// (0,-0.07,+0.09) m from the eye centre in head coordinates; turning back to the
// aligned front about that pivot gives the eye position of a front-facing pilot.
// A level head already facing the front returns the eye centre unchanged.
export function seatEye(center,headQuaternion,yaw,out=new Vector3()){
  neck.fromArray(neckOffset).applyQuaternion(headQuaternion).add(center);
  return out.fromArray(neckOffset).applyAxisAngle(UP,yaw).negate().add(neck);
}

// Level placement on the aligned front. `offset` is in front coordinates
// (x right, y up, -z ahead) from the eye centre. Results are in world space,
// following the eyes' parent transform, so the plate can sit in any scene.
export function frontPlacement(eyes,yaw,offset,position,quaternion){
  headPose(eyes,position,turn);
  turn.setFromAxisAngle(UP,yaw);
  position.add(scratch.copy(offset).applyQuaternion(turn));
  const eye=eyes[0];
  toWorld.copy(eye.matrix).invert().premultiply(eye.matrixWorld);
  position.applyMatrix4(toWorld);
  toWorld.decompose(scratch,quaternion,scale);
  return quaternion.multiply(turn);
}
