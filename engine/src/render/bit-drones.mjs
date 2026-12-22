// Orbit bits: small gun drones of dark scale and bare steel. One sensor slit burns in the owner's colour,
// one nozzle keeps them aloft. All of them share one draw and take the light of the field.
import * as T from 'three';
import {Instances} from './instances.mjs';
import {fieldLight} from './environment-light.mjs';

const nose=new T.Vector3(0,0,-1),aim=new T.Vector3(),face=new T.Quaternion(),spin=new T.Quaternion();
const up=new T.Vector3(0,1,0),right=new T.Vector3(1,0,0);
const scale=0x5b6262,steel=0x8f9493,soot=0x2b2e30,oxide=0x7d5b43;

// Nose toward -Z, 2.1 m from muzzle to nozzle at size 1. `part` is 0 for metal, 1 for the sensor, 2 for the nozzle.
export function bitGeometry(){
  const points=[],colors=[],part=[],paint=new T.Color();
  // A tapered box from z0 to z1: half width and half height at each end, moved by (x,y), rolled about its own axis.
  const beam=(z0,z1,w0,h0,w1,h1,hex,{x=0,y=0,x1=x,y1=y,roll=0,kind=0}={})=>{
    const c=Math.cos(roll),s=Math.sin(roll),at=(px,py,z,ox,oy)=>[ox+px*c-py*s,oy+px*s+py*c,z];
    const a=[[-w0,-h0],[w0,-h0],[w0,h0],[-w0,h0]].map(([u,v])=>at(u,v,z0,x,y)),b=[[-w1,-h1],[w1,-h1],[w1,h1],[-w1,h1]].map(([u,v])=>at(u,v,z1,x1,y1));
    paint.setHex(hex);
    const tri=(p0,p1,p2)=>{for(const p of [p0,p2,p1]){points.push(...p);colors.push(paint.r,paint.g,paint.b);part.push(kind);}};
    for(let i=0;i<4;i++){const j=(i+1)%4;tri(a[i],b[j],a[j]);tri(a[i],b[i],b[j]);}
    tri(a[0],a[1],a[2]);tri(a[0],a[2],a[3]);tri(b[0],b[2],b[1]);tri(b[0],b[3],b[2]);
  };
  beam(-.62,-.10,.13,.09,.27,.19,scale);beam(-.10,.52,.27,.19,.20,.15,scale);          // keel
  beam(-.46,.36,.10,.05,.17,.06,steel,{y:.17,y1:.21});                                  // spine plate
  beam(-1.16,-.30,.045,.045,.055,.055,soot,{y:-.10});beam(-1.22,-1.02,.07,.07,.07,.07,steel,{y:-.10});  // barrel and brake
  beam(-.52,.06,.10,.10,.13,.12,oxide,{y:-.13});                                        // receiver
  for(const s of [-1,1]){
    beam(-.50,.60,.03,.05,.05,.24,scale,{x:s*.30,x1:s*.52,y:.02,y1:.02,roll:s*-1.12});  // folded side plates
    beam(-.06,.86,.018,.05,.018,.13,steel,{x:s*.44,x1:s*.66,y:-.06,y1:-.14,roll:s*-1.12});
    beam(.20,.66,.07,.07,.05,.05,steel,{x:s*.17,y:-.02});
  }
  beam(.50,.74,.13,.13,.17,.17,soot);beam(.742,.75,.12,.12,.12,.12,0xffffff,{kind:2});  // nozzle
  beam(-.635,-.60,.085,.018,.085,.018,0xffffff,{y:.045,kind:1});                         // sensor slit
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(points,3));g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  g.setAttribute('part',new T.Float32BufferAttribute(part,1));g.computeVertexNormals();g.computeBoundingSphere();return g;
}

export function bitMaterial(){
  return new T.ShaderMaterial({name:'orbit-bit',vertexColors:true,toneMapped:false,uniforms:{...fieldLight,clock:{value:0}},
    vertexShader:`
      attribute float part;varying vec3 paint,ink,worldNormal,place,view;varying float kind;
      void main(){
        mat4 frame=modelMatrix;
        #ifdef USE_INSTANCING
          frame=frame*instanceMatrix;
        #endif
        vec4 world=frame*vec4(position,1.);
        paint=color;kind=part;place=position;ink=vec3(1.);
        #ifdef USE_INSTANCING_COLOR
          ink=instanceColor;
        #endif
        worldNormal=normalize(mat3(frame)*normal);view=cameraPosition-world.xyz;
        gl_Position=projectionMatrix*viewMatrix*world;
      }`,
    fragmentShader:`
      uniform vec3 fieldSun,fieldKey,fieldShade;uniform float clock;
      varying vec3 paint,ink,worldNormal,place,view;varying float kind;
      float hash(vec3 p){p=fract(p*vec3(.1031,.1130,.0973));p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);}
      float cloud(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
        return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
          mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);}
      void main(){
        if(kind>.5){
          float beat=kind>1.5?.80+.20*sin(clock*41.+place.x*30.):.82+.18*sin(clock*3.1);
          gl_FragColor=vec4((kind>1.5?vec3(1.,.72,.42):mix(ink,vec3(1.),.42))*beat,1.);
          #include <colorspace_fragment>
          return;
        }
        vec3 n=normalize(worldNormal),v=normalize(view);
        // Broad stains and small chips. Chips show bare metal, stains go to rust.
        float stain=cloud(place*5.+3.),chip=smoothstep(.66,.74,cloud(place*17.+9.));
        vec3 base=mix(paint*(.62+.62*stain),vec3(.105,.045,.020),smoothstep(.60,.86,stain)*.8);base=mix(base,vec3(.30,.31,.31),chip*.65);
        float sun=max(0.,dot(n,fieldSun)),sky=.5+.5*n.y,rim=pow(1.-max(0.,dot(n,v)),3.);
        float shine=pow(max(0.,dot(n,normalize(fieldSun+v))),mix(18.,46.,chip))*(.12+.55*chip);
        vec3 lit=base*(fieldKey*sun*1.15+fieldShade*(.34+.50*sky))+fieldKey*shine*sun+fieldShade*rim*.10;
        gl_FragColor=vec4(lit,1.);
        #include <colorspace_fragment>
      }`});
}

// Turns a drone at `p` so its barrel points at `target`; without one it looks along `heading` (radians, 0 = -Z).
// Yaw first, then pitch, so it keeps its back to the sky.
export function aimBit(p,target,heading,out){
  if(target)aim.set(target.x-p.x,target.y+(target.center??0)-p.y,target.z-p.z);else aim.set(Math.sin(heading),0,-Math.cos(heading));
  if(aim.lengthSq()<1e-6)aim.copy(nose);
  aim.normalize();
  spin.setFromAxisAngle(right,Math.asin(Math.max(-1,Math.min(1,aim.y))));
  return out.setFromAxisAngle(up,Math.atan2(-aim.x,-aim.z)).multiply(spin);
}

export class OrbitBits extends Instances{
  constructor(scene,count=24){super(scene,bitGeometry(),bitMaterial(),count);this.mesh.name='orbit-bits';}
  setClock(time){this.mesh.material.uniforms.clock.value=time%600;}
  bit(p,target,heading,color,size=1){this.add(p.x,p.y,p.z,size,size,size,color,aimBit(p,target,heading,face));}
}
