// What the drawing of C-01 (tools/c01/forge.mjs) and the machine in the field (c01-armour.mjs) must agree on:
// the bones each part rides on, where they rest, and how one leg's drawing fits legs of other lengths.
export const limbBones=['coxa','femur','tibia','tarsus'];
export const trunkBones=['body','head','hub','race0','race1','race2','race3','race4','race5','race6','cage','balance','valve'];
// Bone lengths of the front leg the drawing is made for. The other legs are shorter; stretch() takes that out of the middle.
export const reach=[5.88557,21.46719,34.12111,9.17878];
export function stretch(bone,z,long){
  const full=reach[bone],lead=[2.7,3.4,7.5,2.6][bone],tail=[3.2,5.2,3.9,4.9][bone];
  if(z<=lead)return z;
  if(z>=full-tail)return z+long-full;
  return z+(long-full)*(z-lead)/(full-tail-lead);
}
// Where the trunk's bones rest in the model.
export const seats={body:[0,23,0],head:[0,24.05,10.8]};
export const spindleAt=[0,39,-16],valveAt=[0,14.65,1.64],valveLean=1.34,dialAt=[0,11.68,21.44],dialLean=-.49;
