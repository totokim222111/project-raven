// COLLIDE-2: attach a chapter's colliders (native/solids/stageNN.mjs, written by tools/solids_extract.mjs)
// to its stage. One drawn object gives one collider, or a few for arches, rings and other compound forms.
// Renderers keep reading stage.blocks; only the physics index (gulf engine/space.mjs) reads stage.solids
// and the physics:false flag on authored blocks retired because no picture stands there.
import {boundary} from './collider-boundary.mjs';
export {boundary};

/** Plain solid records from the packed arrays (family index first in every row). */
export function decodeSolids(data){
  const out=[],fam=data.families??[],tag='ch'+data.episode;
  const box=data.box??[],cyl=data.cyl??[],prism=data.prism??[];
  for(let i=0,n=0;i<box.length;i+=8,n++)out.push({id:tag+'/'+fam[box[i]]+'/b'+n,family:fam[box[i]],shape:'box',
    x:box[i+1],z:box[i+2],w:box[i+3],d:box[i+4],bottom:box[i+5],h:box[i+6],yaw:box[i+7]});
  for(let i=0,n=0;i<cyl.length;i+=6,n++)out.push({id:tag+'/'+fam[cyl[i]]+'/c'+n,family:fam[cyl[i]],shape:'cyl',
    x:cyl[i+1],z:cyl[i+2],r:cyl[i+3],bottom:cyl[i+4],h:cyl[i+5]});
  for(let i=0,n=0;i<prism.length;i+=8,n++)out.push({id:tag+'/'+fam[prism[i]]+'/p'+n,family:fam[prism[i]],shape:'prism',
    x:prism[i+1],z:prism[i+2],w:prism[i+3],d:prism[i+4],bottom:prism[i+5],h:prism[i+6],taper:prism[i+7]});
  // COLLIDE-5: tilted boxes (centre, sizes, Euler XYZ) and cone/cylinder shells (axis, height range, radii, thickness).
  const tilt=data.tilt??[],shell=data.shell??[];
  for(let i=0,n=0;i<tilt.length;i+=10,n++)out.push({id:tag+'/'+fam[tilt[i]]+'/t'+n,family:fam[tilt[i]],shape:'tilt',
    x:tilt[i+1],y:tilt[i+2],z:tilt[i+3],sx:tilt[i+4],sy:tilt[i+5],sz:tilt[i+6],rx:tilt[i+7],ry:tilt[i+8],rz:tilt[i+9]});
  for(let i=0,n=0;i<shell.length;i+=8,n++)out.push({id:tag+'/'+fam[shell[i]]+'/s'+n,family:fam[shell[i]],shape:'shell',
    x:shell[i+1],z:shell[i+2],bottom:shell[i+3],h:shell[i+4],r0:shell[i+5],r1:shell[i+6],t:shell[i+7]});
  for(const s of out)if((data.slide??[]).includes(s.family))s.standable=false;
  return out;
}
/** Flags boundaries and retired blocks on the block objects themselves (doors and seals are found by identity). */
export function attachSolids(stage,data){
  const retired=new Set(data?.retired??[]);
  // Harbor installation volumes join the block list per sortie (gulf engine/harbor-props.mjs): flag them too.
  const volumes=(stage.harbor??stage.fragile)?.installations?.flatMap(y=>y.volumes??[])??[];
  for(const b of [...stage.blocks,...(Array.isArray(stage.overhangs)?stage.overhangs:[]),...volumes]){
    if(boundary(b))b.boundary=true;
    else if(retired.has(b.id))b.physics=false;
  }
  stage.solids=data?decodeSolids(data):[];
  stage.retiredBlocks=[...retired];
  return stage;
}
