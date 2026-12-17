import {Vector4} from 'three';

// A face's three flags refer to its opposite edges. Welded, coplanar triangles
// within a Blender plate therefore leave no diagonal in the enamel.
export function panelEdges(part){
  if(part.lipMasks)return part.lipMasks;
  const {indices,roles,normals}=part,owners=new Map(),masks=new Uint8Array(roles.length);
  masks.fill(7);
  for(let face=0;face<roles.length;face++){
    for(let opposite=0;opposite<3;opposite++){
      const i=indices[3*face+(opposite+1)%3],j=indices[3*face+(opposite+2)%3];
      const key=Math.min(i,j)*65536+Math.max(i,j),previous=owners.get(key);
      if(previous===undefined){owners.set(key,face*3+opposite);continue;}
      const other=Math.floor(previous/3),a=face*3,b=other*3;
      const dot=normals[a]*normals[b]+normals[a+1]*normals[b+1]+normals[a+2]*normals[b+2];
      if(roles[face]===roles[other]&&dot>.91){
        masks[face]&=~(1<<opposite);masks[other]&=~(1<<(previous%3));
      }
    }
  }
  part.lipMasks=masks;return masks;
}

export const exhaustIrradiance={value:Array.from({length:4},()=>new Vector4(0,0,0,0))};

// Sample the four emitters at mesh vertices. Only armor uses these uniforms.
export const armorVertex=`
attribute vec3 edgeDistance;
uniform vec4 exhaustIrradiance[4];
varying vec3 localEdge;
varying float jetLight;
float thrusterLight(vec3 p,vec3 n){
  vec3 nearDrive=exhaustIrradiance[0].xyz-p;
  if(dot(nearDrive,nearDrive)>45. || exhaustIrradiance[0].w==0.)return 0.;
  float energy=0.;
  for(int i=0;i<4;i++){
    vec3 d=exhaustIrradiance[i].xyz-p;float squared=dot(d,d);
    float facing=max(0.,dot(n,d*inversesqrt(max(.001,squared))));
    energy+=exhaustIrradiance[i].w*facing*max(0.,1.-squared*.18)/(.52+squared*2.4);
  }
  return min(1.3,energy);
}`;

export const armorFragment=`
varying vec3 localEdge;
varying float jetLight;
vec3 firedEnamel(vec3 lit,vec3 tint,vec3 n,vec3 v,vec3 p,float rim,float glow){
  // Antialias hard seams in screen pixels and keep distant silhouettes quiet.
  vec3 dist=localEdge/max(fwidth(localEdge),vec3(.0001));
  float seam=(1.-smoothstep(.15,1.15,min(min(dist.x,dist.y),dist.z)))*
    (1.-smoothstep(24.,64.,distance(cameraPosition,p)))*(1.-min(1.,glow));
  vec3 sunset=normalize(vec3(.76,.34,-.55));
  float shoulder=smoothstep(-.15,.70,dot(n,sunset))*smoothstep(-.30,.74,reflect(-v,n).y);
  vec3 polish=mix(vec3(.11,.18,.24),vec3(1.10,.56,.24),shoulder);
  vec3 reflection=reflect(-v,n);
  float overhead=smoothstep(.10,.34,reflection.y)*(1.-smoothstep(.55,.86,reflection.y));
  float enamel=(.025+.10*rim)*(1.-min(1.,glow));
  lit+=enamel*overhead*mix(vec3(.21,.35,.44),vec3(.78,.49,.31),shoulder);
  lit*=1.-seam*.20*(1.-shoulder);
  lit+=seam*polish*(.14+.48*shoulder)*(.35+.65*rim);
  lit+=vec3(.018,.55,.78)*jetLight*(.47+.50*sqrt(tint.g))*(1.-min(1.,glow));
  return lit;
}`;
