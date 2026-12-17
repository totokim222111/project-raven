import {iceSurface} from './campaign-ice.mjs';
import {campaignProjection} from './sky.mjs';
import {fieldLight,lightShader} from './environment-light.mjs';
import {airlight,marineLayer} from './airlight.mjs';
import * as T from 'three';
import {shadowVertexHeader,shadowVertex,shadowFragment,tiled} from './lighting.mjs';
import {spillUniforms,spillShader} from './optics.mjs';
import {harborUniforms,portLighting} from './harbor-light.mjs';
import {workshopParts} from './workshop.mjs';
import {armorFragment,armorVertex,exhaustIrradiance,panelEdges} from './armor-finish.mjs';
import {fieldGround,horizonBlend} from './field-horizon.mjs';

function armorPlate(){
  const points=[],indices=[];
  for(const [y,w,d,shift] of [[-.5,.83,.8,.06],[-.34,1,1,.035],[.28,.95,.91,0],[.5,.72,.73,-.065]]){
    for(const [x,z] of [[-.33,-.5],[.33,-.5],[.5,-.29],[.5,.30],[.31,.5],[-.31,.5],[-.5,.30],[-.5,-.29]])points.push(x*w,y,z*d+shift);
  }
  for(let j=0;j<3;j++)for(let i=0;i<8;i++){
    const a=j*8+i,b=j*8+(i+1)%8;indices.push(a,a+8,b,b,a+8,b+8);
  }
  for(let i=1;i<7;i++){indices.push(0,i,i+1,24,25+i,24+i);}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(points,3));g.setIndex(indices);
  const flat=g.toNonIndexed();flat.computeVertexNormals();g.dispose();return flat;
}
const shapes={
  box:new T.BoxGeometry(),plate:armorPlate(),round:new T.CylinderGeometry(.5,.5,1,12,1),
  cone:new T.CylinderGeometry(.14,.5,1,9,1),ball:new T.IcosahedronGeometry(.5,1),
  ring:new T.TorusGeometry(.4,.055,5,32),fin:new T.ConeGeometry(.56,1,3,1),
};
for(const [k,g] of Object.entries(shapes))if(g.index){shapes[k]=g.toNonIndexed();g.dispose();}

// These coarser rings and cylinders use vertices already present in the smooth shape. Preserve
// distinct cap and wall normals at shared positions, and keep a single index set per primitive.
function coarseIndices(shape,coarse){
  const p=shape.attributes.position,n=shape.attributes.normal,cp=coarse.attributes.position,cn=coarse.attributes.normal;
  const key=(v,i)=>[v.getX(i),v.getY(i),v.getZ(i)].map(x=>Math.round(x*100000)).join(',');
  const coincident=new Map();
  for(let i=0;i<p.count;i++){
    const k=key(p,i);if(!coincident.has(k))coincident.set(k,[]);coincident.get(k).push(i);
  }
  const indices=[],faces=coarse.index?.array;
  for(let i=0;i<(faces?.length??cp.count);i++){
    const j=faces?.[i]??i;
    const choices=coincident.get(key(cp,j)),score=k=>cn.getX(j)*n.getX(k)+cn.getY(j)*n.getY(k)+cn.getZ(j)*n.getZ(k);
    indices.push(choices.reduce((best,k)=>score(k)>score(best)?k:best));
  }
  coarse.dispose();return indices;
}
const distantShape={
  ring:coarseIndices(shapes.ring,new T.TorusGeometry(.4,.055,5,8)),
  round:coarseIndices(shapes.round,new T.CylinderGeometry(.5,.5,1,6,1)),
  ball:coarseIndices(shapes.ball,new T.IcosahedronGeometry(.5,0))
};

function painted(material,scale,fogDensity=.00195,forged=false,field=false){
 return new T.ShaderMaterial({
  lights:true,defines:forged?{FORGED_ARMOR:1}:field?{FIELD_FINISH:1}:{}, 
  uniforms:{...T.UniformsUtils.clone(T.UniformsLib.lights),marineLayer,fieldGround,...fieldLight,...spillUniforms,...harborUniforms,exhaustIrradiance,haze:{value:new T.Color(0x98ada9)},paint:{value:material},repeatScale:{value:scale},fogDensity:{value:fogDensity}},
  vertexShader:[
    shadowVertexHeader,'attribute vec3 tint; attribute float glow; varying vec3 c; varying float e; varying vec3 N; varying vec3 P; varying vec2 inkUV;',
    '#ifdef FIELD_FINISH','attribute float surface;varying float coatValue;','#endif',
    '#ifdef FORGED_ARMOR',armorVertex,'#endif',
    '#ifdef FLEET_POSE','attribute float joint; uniform highp sampler2D poses;',
    'mat4 jointFrame(){ivec2 p=ivec2(int(joint)*4,gl_InstanceID);return mat4(texelFetch(poses,p,0),texelFetch(poses,p+ivec2(1,0),0),texelFetch(poses,p+ivec2(2,0),0),texelFetch(poses,p+ivec2(3,0),0));}','#endif',
    'void main(){','#ifdef FLEET_POSE','mat4 plateFrame=jointFrame();','#elif defined(USE_INSTANCING)','mat4 plateFrame=modelMatrix*instanceMatrix;','#else','mat4 plateFrame=modelMatrix;','#endif',
    shadowVertex.replace('modelMatrix*vec4','plateFrame*vec4'),'P=worldPosition.xyz;c=tint;e=glow;N=normalize(mat3(plateFrame)*normal);inkUV=uv;',
    '#ifdef FIELD_FINISH','coatValue=surface;','#endif',
    '#ifdef FORGED_ARMOR','localEdge=edgeDistance;jetLight=thrusterLight(P,N);','#endif','gl_Position=projectionMatrix*mvPosition;}'
  ].join('\n'),
  fragmentShader:[
    shadowFragment,spillShader,portLighting,airlight,lightShader,'uniform vec3 haze; uniform sampler2D paint;uniform float repeatScale, fogDensity;varying vec3 c; varying float e; varying vec3 N; varying vec3 P; varying vec2 inkUV;',
    '#ifdef FIELD_FINISH',campaignProjection,horizonBlend,'varying float coatValue;uniform sampler2D portSky;','#endif',
    '#ifdef FIELD_FINISH',iceSurface,'#endif',
    '#ifdef FORGED_ARMOR',armorFragment,'#endif',
    'void main(){vec3 n=normalize(N),v=normalize(cameraPosition-P),sun=fieldSun;',
    'vec3 pat=texture2D(paint,inkUV*repeatScale).rgb;float value=dot(pat,vec3(.25,.55,.20));float detail=clamp((value-.41)*1.74+.69,.19,1.40);',
    '#ifdef FIELD_FINISH','float materialCoat=fract(coatValue);float grain=.5+.5*sin(P.x*.61+P.z*.38+sin(P.y*.37)*1.8);detail=mix(.94+.07*grain,detail,clamp((materialCoat-.18)*1.25,.06,.84));','#endif',
    'float nl=dot(n,sun),sh=getShadowMask();float band=.22+.19*smoothstep(-.44,-.35,nl)+sh*(.41*smoothstep(-.06,.03,nl)+.27*smoothstep(.55,.63,nl));',
    'vec3 sky=mix(fieldShade,fieldKey,smoothstep(-.24,.6,nl)*sh);',
    'float rim=pow(1.-clamp(dot(n,v),0.,1.),3.);float shine=dot(n,normalize(sun+v));float glint=smoothstep(.86,.985,shine);',
    'vec3 col=c*band*sky*detail+vec3(.14,.24,.30)*rim*(.31+.69*max(n.y,0.))+vec3(.41,.30,.18)*glint*sh;',
    'vec3 env=reflect(-v,n);float coat=.12+.88*rim;vec3 paintFilm=mix(vec3(.045,.07,.091),vec3(.23,.41,.48),smoothstep(-.10,.35,env.y));',
    'col+=paintFilm*coat*(.31+.19*detail)+vec3(.65,.47,.26)*pow(max(0.,shine),118.)*sh*(.48+.34*detail);',
    '#ifdef FIELD_FINISH','vec2 uv=fieldCoordinates(env);uv.y=clamp(uv.y,.025,.96);vec3 surroundings=sampleFieldSky(portSky,uv,(1.-materialCoat)*4.);col=mix(col,surroundings,materialCoat*(.06+.47*rim));col+=fieldKey*pow(max(0.,shine),mix(18.,112.,materialCoat))*materialCoat*.45*sh;if(coatValue>1.5)col=iceFractures(col,P,n);','#endif',
    '#ifdef FORGED_ARMOR','col=firedEnamel(col,c,n,v,P,rim,e);','#endif',
    'col+=max(vec3(0.),pat-vec3(value))*c*.4;col=mix(col,c*(1.1+e*.45),min(1.,e));float fog=fogDepth(cameraPosition,P,fogDensity,26.);',
    'if(fog<.19)col+=harborSpill(P,n,v,c,.24)*(1.-min(.88,e));col+=reflectedPulse(P,n,v,c,.26)*(1.-min(.85,e));col=mix(col,mix(haze,seaScatter(-v),marineLayer),min(.94,fog));',
    '#ifdef FIELD_FINISH','col=fadeField(col,-v,length(P-cameraPosition),portSky);','#endif','gl_FragColor=vec4(col,1.);',
    '#include <colorspace_fragment>','}'
  ].join('\n'),
 });}
const panelTexture=tiled('armor-panel');
const sceneryTile=tiled('server-panel');
const paints={field:painted(sceneryTile,.075,.00105,false,true),armor:painted(panelTexture,.77,.00195,true),interior:painted(panelTexture,.77),structure:painted(sceneryTile,.075,.00105)};
const coatings=new Map([
  ...[0xd6bea1,0xf2d9b4,0xd6c8ad,0x98765e,0x98849d,0x859486].map(c=>[c,.15]),
  ...[0x497b80,0x598889,0x66877f,0x77a5a6].map(c=>[c,.62]),
  ...[0xb68b52,0xbb9562,0xbd9766,0xc5aa77,0xaeb9b9].map(c=>[c,.78]),
  ...[0xb6d1d7,0x9ab4ac,0xc4d9d5].map(c=>[c,.60]),
  ...[0xdfdfda,0xb5c1a3,0x687b73].map(c=>[c,.12])
]);
const obj=new T.Object3D(),col=new T.Color(),v=new T.Vector3(),n=new T.Vector3(),nm=new T.Matrix3();
export class Batch {
  constructor(kind='armor'){this.kind=kind;this.pos=[];this.norm=[];this.tint=[];this.glow=[];this.uv=[];this.edges=kind==='armor'?[]:null;this.fittings=kind==='structure'||kind==='field'?[]:null;this.surfaces=kind==='field'?[]:null;this.finish=.36;this.activeFinish=.36;}
  vertex(x,y,z,nx,ny,nz,color,em,mask=0,corner=0){
    if(this.surfaces)this.surfaces.push(this.activeFinish);
    if(this.edges)this.edges.push(corner===0||!(mask&1)?1:0,corner===1||!(mask&2)?1:0,corner===2||!(mask&4)?1:0);
    this.pos.push(x,y,z);this.norm.push(nx,ny,nz);this.tint.push(color.r,color.g,color.b);this.glow.push(em);
    const ax=Math.abs(nx),ay=Math.abs(ny),az=Math.abs(nz);
    if(ay>ax&&ay>az)this.uv.push(x,z);
    else if(ax>az)this.uv.push(z,y);
    else this.uv.push(x,y);
  }
  form(name,palette,side=1){
    const part=workshopParts.get(name);if(!part)return false;
    const {xyz,indices,roles,normals}=part,edges=this.edges?panelEdges(part):null;
    for(let f=0;f<roles.length;f++){
      const i=f*3,role=roles[f],color=palette[role];
      for(let k=0;k<3;k++){
        const corner=side<0?2-k:k,v=3*indices[i+corner];
        this.vertex(side*xyz[v],xyz[v+1],xyz[v+2],side*normals[i],normals[i+1],normals[i+2],color,role===6?1:0,edges?.[f]??0,corner);
      }
    }
    return true;
  }
  part(shape,x,y,z,w,h,d,color,rx=0,ry=0,rz=0,em=0){
    if(this.surfaces)this.activeFinish=coatings.get(color)??this.finish;
    obj.position.set(x,y,z);obj.rotation.set(rx,ry,rz);obj.scale.set(w,h,d);obj.updateMatrix();nm.getNormalMatrix(obj.matrix);
    const data=shapes[shape],p=data.attributes.position,normal=data.attributes.normal;col.set(color);
    if(this.fittings){
      // A whole fitting can disappear in the distance without opening holes in a neighbouring wall.
      const span=Math.max(w,h,d),face=Math.max(Math.min(w,h),Math.min(w,d),Math.min(h,d));
      const trim=(span<75&&face<3.8)||(span<20&&face<8.5);
      if(trim||distantShape[shape]){
        const first=this.pos.length/3;
        this.fittings.push({first,last:first+p.count,x,y,z,reach:Math.max(span*8,face*35,em>.25?145:0),distant:trim?null:distantShape[shape]});
      }
    }
    for(let i=0;i<p.count;i++){
      v.fromBufferAttribute(p,i).applyMatrix4(obj.matrix);n.fromBufferAttribute(normal,i).applyMatrix3(nm).normalize();
      this.vertex(v.x,v.y,v.z,n.x,n.y,n.z,col,em);
    }
    return this;
  }
  link(a,b,width,color,depth=width){
    const dir=new T.Vector3(b[0]-a[0],b[1]-a[1],b[2]-a[2]);
    const q=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),dir.clone().normalize());
    const rot=new T.Euler().setFromQuaternion(q);
    return this.part('box',(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2,width,dir.length(),depth,color,rot.x,rot.y,rot.z);
  }
  mesh(parent){
    if(!this.pos.length)return null;
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(this.pos,3));g.setAttribute('normal',new T.Float32BufferAttribute(this.norm,3));
    g.setAttribute('tint',new T.Float32BufferAttribute(this.tint,3));g.setAttribute('glow',new T.Float32BufferAttribute(this.glow,1));g.computeBoundingSphere();
    g.setAttribute('uv',new T.Float32BufferAttribute(this.uv,2));
    if(this.surfaces)g.setAttribute('surface',new T.Float32BufferAttribute(this.surfaces,1));
    if(this.edges)g.setAttribute('edgeDistance',new T.Uint8BufferAttribute(this.edges,3));
    if(this.fittings?.length)g.userData.fittings=this.fittings;
    const m=new T.Mesh(g,paints[this.kind]);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m;
  }
}
export function node(parent,x=0,y=0,z=0){const g=new T.Group();g.position.set(x,y,z);parent.add(g);return g;}
export function addBatch(parent,draw,kind='armor'){const b=new Batch(kind);draw(b);return b.mesh(parent);}
