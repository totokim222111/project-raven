import * as T from 'three';
import {airlight,marineLayer,nightHaze,nightHarbor} from './airlight.mjs';
import {fieldLight} from './environment-light.mjs';
import {spillShader,spillUniforms} from './optics.mjs';
import {pace} from './frame-budget.mjs';
import {placeShader,placeUniforms,setPlace} from './place-light.mjs';
import {plateShader,plateSheet} from './field-surface.mjs';


const atlasSize=1024,aoRow=512;
let pending;
export function finishLook(){
  const look=new URLSearchParams(globalThis.location?.search).get('look');
  return look==='flat'||look==='s1'?look:'s2';
}

export function loadFinishAtlas(){
  pending??=new T.ImageLoader().loadAsync(new URL('../../assets/art/raven-hangar-finish.webp',import.meta.url).href)
    .then(readAtlas).catch(error=>{pending=null;throw error;});
  return pending;
}

function readAtlas(image){
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=atlasSize;
  const ctx=canvas.getContext('2d');
  ctx.drawImage(image,0,0);
  const pixels=ctx.getImageData(0,0,atlasSize,atlasSize).data;
  const finish=new T.DataTexture(new Uint8Array(pixels.slice(0,4*atlasSize*aoRow)),atlasSize,aoRow);
  finish.generateMipmaps=true;
  finish.minFilter=T.LinearMipmapLinearFilter;
  finish.magFilter=T.LinearFilter;
  finish.needsUpdate=true;
  finish.name='raven-paint-masks';

  let y=260;
  const mips=Array.from({length:6},(_,level)=>{
    const width=32>>level;
    const faces=Array.from({length:6},(_,face)=>{
      const data=new Uint8Array(width*width*4);
      for(let row=0;row<width;row++){
        const first=4*((y+row)*atlasSize+512+face*width);
        data.set(pixels.subarray(first,first+width*4),row*width*4);
      }
      return new T.DataTexture(data,width,width);
    });
    y+=width;
    return faces;
  });
  const cube=new T.CubeTexture(mips[0]);
  cube.mipmaps=mips.slice(1).map(image=>({image}));
  cube.generateMipmaps=false;
  cube.minFilter=T.LinearMipmapLinearFilter;
  cube.needsUpdate=true;
  cube.name='raven-gantry-reflection';

  const weaponAO=new Map();
  const byte=i=>pixels[4*(atlasSize*aoRow+Math.floor(i/3))+i%3];
  for(let i=0;i<atlasSize*aoRow*3&&byte(i);){
    const id=String.fromCharCode(...Array.from({length:6},(_,j)=>byte(i+j)).filter(Boolean));
    const count=byte(i+6)+256*byte(i+7);
    i+=8;
    const exposure=new Uint8Array(count);
    for(let j=0;j<count;j++)exposure[j]=byte(i+j);
    weaponAO.set(id,new T.BufferAttribute(exposure,1,true));
    i+=count;
  }
  return {finish,cube,weaponAO};
}

export function armorBevels(position,index,tint,widthScale=1){
  // The packed hull keeps a separate vertex for every triangle corner. Weld only
  // for adjacency, and join coplanar triangles to measure the size of the plate.
  const weld=new Map(),points=[],ids=[],edges=new Map(),faces=[];
  for(let i=0;i<position.count;i++){
    const point=new T.Vector3().fromBufferAttribute(position,i);
    const key=point.toArray().map(value=>Math.round(value*10000)).join('/');
    if(!weld.has(key)){weld.set(key,points.length);points.push(point);}
    ids[i]=weld.get(key);
  }
  function plate(face){
    while(face.plate!==face){face.plate=face.plate.plate;face=face.plate;}
    return face;
  }
  for(let i=0;i<(index?.count??position.count);i+=3){
    const corners=index?[index.getX(i),index.getX(i+1),index.getX(i+2)]:[i,i+1,i+2];
    const [a,b,c]=corners.map(corner=>points[ids[corner]]);
    const normal=new T.Vector3().subVectors(b,a).cross(new T.Vector3().subVectors(c,a));
    if(normal.lengthSq()<1e-12)continue;
    normal.normalize();
    const color=corners[0],r=tint?.getX(color)??1,g=tint?.getY(color)??0,bTint=tint?.getZ(color)??1;
    const painted=(r>.99&&g<.01&&bTint>.99)||(r<.01&&g>.99&&bTint<.01);
    const face={corners,normal,painted};face.plate=face;faces.push(face);
    for(let k=0;k<3;k++){
      const from=ids[corners[(k+1)%3]],to=ids[corners[(k+2)%3]];
      const key=Math.min(from,to)*points.length+Math.max(from,to);
      if(!edges.has(key))edges.set(key,[]);
      edges.get(key).push({face,k,from,to});
    }
  }
  for(const pair of edges.values()){
    if(pair.length!==2)continue;
    const [a,b]=pair;
    if(a.from===b.to&&a.face.painted&&b.face.painted&&a.face.normal.dot(b.face.normal)>.9995)
      plate(a.face).plate=plate(b.face);
  }
  const patches=new Map();
  for(const face of faces){
    if(!face.painted)continue;
    const root=plate(face);
    if(!patches.has(root))patches.set(root,{vertices:new Set(),bevels:[]});
    for(const corner of face.corners)patches.get(root).vertices.add(points[ids[corner]]);
  }
  // Distances are interpolated in bevel-width units. An unused component stays
  // at the sentinel so the shader never rounds a triangulation diagonal.
  const scale=512,full=65535,dist=new Uint16Array(position.count*4).fill(full);
  const delta=new T.Vector3();
  for(const pair of edges.values()){
    if(pair.length!==2)continue;
    const [a,b]=pair;
    const turn=a.face.normal.dot(b.face.normal);
    if(a.from!==b.to||turn>.965||turn<-.8)continue;
    const origin=points[a.from];
    const other=points[ids[b.face.corners[b.k]]];
    if(delta.subVectors(other,origin).dot(a.face.normal)>-.00015)continue;
    for(const {face,from,to} of pair){
      if(!face.painted)continue;
      const start=points[from];
      const axis=new T.Vector3().subVectors(points[to],start),length=axis.length();
      if(length<.0001)continue;
      axis.divideScalar(length);
      const inward=new T.Vector3().crossVectors(face.normal,axis),patch=patches.get(plate(face));
      let depth=0;
      for(const point of patch.vertices)depth=Math.max(depth,delta.subVectors(point,start).dot(inward));
      const width=Math.min(.050,depth*.037)*widthScale;
      if(width<.0025)continue;
      patch.bevels.push({start,axis,inward,width,length});
    }
  }
  for(const face of faces){
    if(!face.painted)continue;
    const corners=face.corners.map(corner=>points[ids[corner]]),candidates=[];
    for(const {start,axis,inward,width,length} of patches.get(plate(face)).bevels){
      const distances=corners.map(point=>delta.subVectors(point,start).dot(inward));
      if(Math.min(...distances)<-.0002||Math.min(...distances)>1.65*width)continue;
      const along=corners.map(point=>delta.subVectors(point,start).dot(axis));
      if(Math.max(...along)<0||Math.min(...along)>length)continue;
      const normalized=distances.map(value=>Math.max(0,value)/width);
      candidates.push(normalized);
    }
    candidates.sort((a,b)=>a[0]+a[1]+a[2]-b[0]-b[1]-b[2]);
    for(let k=0;k<Math.min(4,candidates.length);k++)for(let j=0;j<3;j++)
      dist[face.corners[j]*4+k]=Math.round(Math.min(1,candidates[k][j]/scale)*full);
  }
  return new T.BufferAttribute(dist,4,true);
}

// Keep the S2 equations shared with the art-approved hangar material.
export const finishVariation=`
    vec3 an=abs(local);
    vec2 plane=an.y>max(an.x,an.z)?Q.xz:an.x>an.z?Q.zy:Q.xy;
    #ifdef WEAPON
      plane*=2.45;
    #endif
    vec2 tile=plane*.70+vec2(.271,.369);
    vec2 uv=(fract(tile)*510.+1.)/vec2(1024.,512.);
    vec3 variation=textureGrad(finish,uv,dFdx(tile)*vec2(.5,1.),dFdy(tile)*vec2(.5,1.)).rgb;
    float ao=mix(.32,1.,pow(clamp(ambient,0.,1.),1.35));
`;

export const finishBevel=`
        float xy=min(edge.x,edge.y),zw=min(edge.z,edge.w);
        // A border pixel is shaded at its centre, which may lie outside the triangle. Measure from where it is covered.
        float edgeReach=min(xy,zw)*512.,edgePixel=fwidth(edgeReach),distanceToEdge=max(edgeReach,edgePixel*.25);
        vec4 edgeAxis=xy<=zw?(edge.x<=edge.y?vec4(1,0,0,0):vec4(0,1,0,0)):
          (edge.z<=edge.w?vec4(0,0,1,0):vec4(0,0,0,1));
        vec3 right=cross(dFdy(P),n),up=cross(n,dFdx(P));
        vec3 gradient=right*dot(dFdx(edge*512.),edgeAxis)+up*dot(dFdy(edge*512.),edgeAxis);
        vec3 inward=gradient*inversesqrt(max(dot(gradient,gradient),1e-15));
        float bevel=(1.-smoothstep(.11,1.,distanceToEdge))*painted;
`;

// Dielectric paint, work-hardened edges and rubbed exposed metal share the same linear light rig.
// The atlas and bevel distances are baked. There is no screen-space noise on the armor.
export const finishCoat=`
    vec2 grainST=plane*vec2(1.81,2.73)+vec2(.054,.121);
    vec3 grain=textureGrad(finish,(fract(grainST)*510.+1.)/vec2(1024.,512.),
        dFdx(grainST)*vec2(.5,1.),dFdy(grainST)*vec2(.5,1.)).rgb;
    float mottling=smoothstep(.34,.78,variation.r*.60+grain.g*.40);
    color*=mix(.69,1.19,mottling)*(1.-.65*seam);
    color=mix(color,vec3(.044,.036,.027),dirt*.84);
    color=mix(color,vec3(.205,.224,.233),chip*.88);
    metal=mix(mix(metal,.88,chip),.018,rubber);
    rough=mix(clamp(rough+.22*dirt+.14*seam-.13*chip+.22*(variation.r-.52)+.14*(grain.g-.55),.22,.77),.86,rubber);
`;
export const finishLighting=finishCoat+`
    float key=smoothstep(-.21,.78,face);
    float occl=clamp(ao*ao*1.20,.19,1.);
    vec3 sourceHalf=normalize(v+direction);
    float specNV=clamp(dot(n,v),.04,1.),specNL=clamp(face,0.,1.);
    float specVH=clamp(dot(v,sourceHalf),0.,1.);
    float specNH=clamp(dot(n,sourceHalf),0.,1.);
    vec3 baseF=mix(vec3(.038),clamp(color*.73+.21,.052,.88),metal);
    vec3 fs=baseF+(1.-baseF)*pow(1.-specVH,5.);
    float r2=rough*rough,r4=r2*r2;
    float d0=specNH*specNH*(r4-1.)+1.;
    float ggx=r4/(3.141593*d0*d0+.000018);
    float k0=(1.+rough)*(1.+rough)*.125;
    float g0=.25/(mix(specNV,1.,k0)*mix(specNL,1.,k0));
    float glint=min(5.,ggx*g0*specNL);
    vec3 rEnv=reflect(-v,n);
    vec3 reflection=textureLod(gantry,rEnv,rough*5.).rgb;
    vec3 finishIrradiance=mix(vec3(.041,.056,.074),vec3(.267,.345,.433),clamp(.43+.57*n.y,0.,1.));
    vec3 keyTint=vec3(1.16,1.10,1.00);
    vec3 back=normalize(vec3(.66,.78,-.73));
    float rimK=max(dot(n,back),0.);
    vec3 diffuse=color*(1.-.66*metal)*(finishIrradiance*occl+keyTint*(.12*key+.98*specNL)*mix(.44,1.,occl));
    vec3 lit=diffuse+fs*glint*keyTint*ao;
    lit+=reflection*(baseF*.76+vec3(.15,.19,.225)*fresnel)*(1.-rubber*.76)*occl;
    lit+=vec3(.38,.64,.93)*(.25*rimK*color+pow(rimK,6.)*(.065+.24*fresnel))*(1.-rubber*.75);
    lit+=vec3(.21,.25,.31)*bevelLight*(.56+.44*occl);
`;
export const finishShoulder=`
      float peak=max(lit.r,max(lit.g,lit.b));
      if(peak>.55)lit*= (.55+.40*(1.-exp(-2.5*(peak-.55))))/peak;
`;


export function combatFinishEnabled(){
  return finishLook()!=='flat';
}

// XR-TRANSITION: armorBevels depends only on the welded positions and the index. A restart or a
// second sortie rebuilds the same hull geometry (same stage, same equipment), so the plate widths
// are reused by content. Different equipment yields different positions and a new entry.
const bevelCache=new Map();
export const finishCache={hits:0,misses:0,bytes:0,limit:48e6};
export function finishCacheKey(position,index){
  const source=position?.array;
  if(!(source instanceof Float32Array)||position.isInterleavedBufferAttribute)return null;
  const words=new Uint32Array(source.buffer,source.byteOffset,source.length);
  let h=2166136261;
  for(let i=0;i<words.length;i++){h^=words[i];h=Math.imul(h,16777619);}
  let g=2166136261;
  const order=index?.array;
  if(order)for(let i=0;i<order.length;i++){g^=order[i];g=Math.imul(g,16777619);}
  return position.count+':'+(order?order.length:0)+':'+(h>>>0).toString(36)+':'+(g>>>0).toString(36);
}
export function cachedBevels(position,index){
  const key=finishCacheKey(position,index);
  const hit=key&&bevelCache.get(key);
  if(hit){finishCache.hits++;return hit;}
  const edge=armorBevels(position,index,null,1.7);
  finishCache.misses++;
  if(key&&finishCache.bytes+edge.array.byteLength<=finishCache.limit){
    bevelCache.set(key,edge);finishCache.bytes+=edge.array.byteLength;
  }
  return edge;
}

// Procedural batches already have independent triangle corners. Use the same
// convex plate widths as the hangar and interpolate occlusion across the hull.
export function prepareFinishGeometry(geometry,weaponAO=null){
  if(geometry.hasAttribute('finishAO'))return;
  const {position,normal,tint}=geometry.attributes;
  if(tint)geometry.setAttribute('finishEdge',cachedBevels(position,geometry.index));
  if(weaponAO?.count===position.count){
    geometry.setAttribute('finishAO',weaponAO.clone());
    return;
  }
  geometry.computeBoundingBox();
  const {min,max}=geometry.boundingBox;
  const heights=Math.max(.001,max.y-min.y);
  const ao=new Uint8Array(position.count);
  for(let i=0;i<ao.length;i++){
    const height=(position.getY(i)-min.y)/heights;
    const underside=Math.max(0,-normal.getY(i));
    ao[i]=255*T.MathUtils.clamp(.76+.18*height-.19*underside,0,1);
  }
  geometry.setAttribute('finishAO',new T.BufferAttribute(ao,1,true));
}

const finishVertex=`
  attribute float finishAO;
  varying vec3 P,N,Q,L;
  centroid varying float ambient;
  #ifdef WEAPON
    varying vec2 printUV;
  #else
    attribute vec3 tint;
    attribute float glow;
    attribute vec4 finishEdge;
    varying vec4 pigment,edge;
    #ifdef BOSS_ATLAS
      varying vec2 printUV;
    #endif
    #ifdef PLAYER_PAINT
      uniform vec3 armorPaint,trimPaint,sensorPaint;
      attribute float paintRole;
      varying float liveryCoat;
    #endif
  #endif
  #ifdef FLEET_POSE
    attribute float joint;
    uniform highp sampler2D poses;
    mat4 jointFrame(){
      ivec2 p=ivec2(int(joint)*4,gl_InstanceID);
      return mat4(texelFetch(poses,p,0),texelFetch(poses,p+ivec2(1,0),0),
        texelFetch(poses,p+ivec2(2,0),0),texelFetch(poses,p+ivec2(3,0),0));
    }
  #endif
  void main(){
    #ifdef FLEET_POSE
      mat4 frame=jointFrame();
    #elif defined(USE_INSTANCING)
      mat4 frame=modelMatrix*instanceMatrix;
    #else
      mat4 frame=modelMatrix;
    #endif
    Q=position;L=normal;ambient=finishAO;
    P=(frame*vec4(position,1.)).xyz;N=mat3(frame)*normal;
    #ifdef WEAPON
      printUV=uv;
    #else
      vec3 color=tint;
      #ifdef PLAYER_PAINT
        if(paintRole==1.)color=armorPaint;
        if(paintRole==2.)color=trimPaint;
        if(paintRole==3.)color=sensorPaint;
        liveryCoat=paintRole==1.||paintRole==2.?1.:0.;
      #endif
      pigment=vec4(color,glow);edge=finishEdge;
      #ifdef BOSS_ATLAS
        printUV=uv;
      #endif
    #endif
    gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
  }`;

const response=`
  float luminance=dot(paintColor,vec3(.25,.60,.15));
  float rubber=(1.-smoothstep(.018,.058,luminance))*(1.-painted);
  float metal=mix(.76,.12,painted),rough=mix(.255,.405,painted);
  vec3 color=mix(paintColor*mix(.58,.78,rubber),paintColor,painted);
  float bevelLight=bevel*(.10+.90*smoothstep(-.16,.70,dot(n,direction)));
  float face=dot(n,direction),facing=clamp(dot(n,v),0.,1.);
  float fresnel=pow(max(0.,1.-facing),4.);
`;

const surfaceDetail=`
  #if defined(WEAPON) || defined(RAVEN_COMBAT_FINISH)
    float chip=bevel*smoothstep(.65,.79,variation.g)*(1.-rubber);
    float seam=0.;
  #else
    // The seam is a third of a bevel wide. Once a pixel is wider it takes its share of the pixel, not all of it:
    // at full strength only the samples just outside a triangle hit it, and every plate looked stitched.
    float seamPixel=edgePixel,antialias=min(.5,seamPixel);
    float chip=(1.-smoothstep(.72,1.65,distanceToEdge))*smoothstep(.49,.65,variation.g)*painted/(1.+max(0.,seamPixel-1.)*.45);
    float seam=(1.-smoothstep(.10,.36+antialias,distanceToEdge))*smoothstep(.11,.38,variation.r)*painted*.52*min(1.,.30/max(.30,seamPixel));
  #endif
  bevelLight+=bevel*smoothstep(.42,.7,variation.r)*.14;
  float lower=1.-smoothstep(-.9,.8,Q.y);
  float dirt=(.12*lower+.16*(1.-ambient))*smoothstep(.30,.72,variation.b);
`;

// Armour without a print of its own borrows the drawn panels of the frames. A printed weapon keeps them faint.
export const combatPlates=`
          #ifndef BOSS_ATLAS
          {
            // Mounts and housings are blackened steel: rolled plate, rubbed corners, an oily sheen. Only true black stays a hole.
            float black=rubber*smoothstep(.0125,.019,luminance);
            color=mix(color,vec3(.036,.039,.044)*mix(.66,1.34,mottling),black);
            color=mix(color,vec3(.17,.18,.19),black*bevel*smoothstep(.40,.62,variation.g)*.75);
            metal=mix(metal,.60,black);rough=mix(rough,clamp(.47+.46*(variation.r-.52)+.20*(grain.g-.5)+.2*dirt,.26,.74),black);
            float solid=1.-rubber*(1.-.92*black);
            #ifdef WEAPON
              vec2 pv=plane*.35+vec2(.31,.17);float worn=.62*solid;
            #else
              vec2 pv=plane*.78+vec2(.13,.07);float worn=solid;
            #endif
            vec2 dh;vec4 marks;plateMarks(pv,marks,dh);marks*=worn;
            color=mix(color,color*.80+vec3(.003),marks.y*.8);
            color=mix(color,vec3(.013,.012,.011),marks.x*.80);
            color=mix(color,vec3(.40,.37,.31),marks.z*.55);
            ao*=1.-.55*marks.x;rough=clamp(rough+.16*marks.x+.05*marks.y,.13,.86);
            n=slope(n,pv,dh*worn);
          }
          #endif
`;

// Broad bands remain visible before the atlas detail drops out. Derivatives
// soften edges in each eye without switching material at a distance threshold.
const combatBevel=finishBevel.replace(
  'float bevel=(1.-smoothstep(.11,1.,distanceToEdge))*painted;',
  `float footprint=max(edgePixel,.01);
   float bevel=(1.-smoothstep(.10,1.+min(.75,footprint*.5),distanceToEdge))
     *painted/(1.+max(0.,footprint-1.)*.45);`);

const hostileEdge=`
  float turn=1.-clamp(dot(baseN,v),0.,1.);
  float width=max(.025,fwidth(turn));
`;
const bossEdge=`
  float rim=smoothstep(.69-width,.86+width,turn);
  float separation=smoothstep(.40-width,.65+width,turn);
  lit=mix(lit,lit*.40,separation);
  lit=mix(lit,finishRim,rim*.93);
`;

function combatFragment(){
  return airlight+spillShader+placeShader+`
    varying vec3 P,N,Q,L;
    `+plateShader+`
    uniform sampler2D finish;
    uniform samplerCube gantry;
    uniform vec3 finishRim;
    uniform vec3 fieldSun;
    uniform float rimStyle;
    centroid varying float ambient;
    #ifdef WEAPON
      uniform sampler2D factory;
      varying vec2 printUV;
    #else
      varying vec4 pigment,edge;
      #ifdef PLAYER_PAINT
        varying float liveryCoat;
      #endif
      #ifdef BOSS_ATLAS
        uniform sampler2D bossAtlas;
        varying vec2 printUV;
      #endif
    #endif
    void main(){
      vec3 delta=cameraPosition-P;
      float range=length(delta),midRange=smoothstep(30.,73.,range);
      vec3 n=normalize(N),baseN=n,local=normalize(L),v=delta/max(range,.001);
      vec3 direction=fieldSun;
      #ifdef WEAPON
        vec3 paintColor=texture2D(factory,printUV).rgb;
        float painted=smoothstep(.05,.20,dot(paintColor,vec3(.25,.60,.15)));
        vec3 an=abs(local);
        float bevel=smoothstep(.12,.45,1.-max(an.x,max(an.y,an.z)));
      #else
        vec3 paintColor=pigment.rgb;
        #ifdef BOSS_ATLAS
          // BOSS-MECH-1: a dedicated boss GLB paints from its 2K atlas; alpha below 1 marks lamp texels.
          vec4 print=texture2D(bossAtlas,printUV);
          paintColor=print.rgb;
          float atlasGlow=1.-print.a;
        #endif
        float painted=smoothstep(.065,.16,dot(paintColor,vec3(.25,.60,.15)));
        #ifdef PLAYER_PAINT
          painted=max(painted,liveryCoat);
        #endif
        ${combatBevel}
        n=normalize(n-mix(.61,.44,midRange)*bevel*inward);
      #endif
      ${response}
      bevelLight*=mix(.91,1.58,midRange);
      bool field=placeOn>.5;
      #ifdef LOW_FINISH
        float ao=.54+.46*ambient;
        if(field)color=placeRadiance(P,baseN,n,v,color*.86,metal,rough+.08,ao);
        else{
        vec3 lit=color*(.62+.38*face)*ao;
        lit+=textureLod(gantry,reflect(-v,n),mix(2.7,4.1,rubber)).rgb*(.11+.09*fresnel)*(1.-.90*rubber)*ao;
        lit+=bevelLight*.16;
        color=lit;
        }
        vec3 lit=color;
      #else
        {
        ${finishVariation}
        ${surfaceDetail}
        rough=mix(rough,max(.40,rough),midRange*.72);
        chip*=1.-midRange*.70;
        if(field){
          // The chapter lights the plate. Rain keeps running down it while the weather lasts.
          ${finishCoat}
          ${combatPlates}
          float drop=smoothstep(.60,.74,textureGrad(finish,(fract(vec2(plane.x*2.9,plane.y*.44+placeClock*.13))*510.+1.)/vec2(1024.,512.),
            dFdx(plane)*vec2(1.4,.44),dFdy(plane)*vec2(1.4,.44)).r)*placeWet*(1.-baseN.y*baseN.y);
          rough=mix(rough,.17,drop*.7*(1.-rubber));
          color=placeRadiance(P,baseN,n,v,color*(.84-.10*drop),metal,rough,ao);
        }else{
        ${finishLighting}
        ${finishShoulder}
        color=lit;
        }
        }
        vec3 lit=color;
      #endif
      #ifdef WEAPON
        // Factory artwork packs bright amber ports and cyan sensors into the
        // base-color map. Keep their original enamel response across mip levels.
        float peak=max(paintColor.r,max(paintColor.g,paintColor.b));
        float chroma=peak-min(paintColor.r,min(paintColor.g,paintColor.b));
        float factoryLight=smoothstep(.42,.62,peak)*smoothstep(.37,.55,chroma);
        if(factoryLight>0.){
          vec3 sun=normalize(vec3(-.54,.77,-.42));
          float nl=dot(baseN,sun);
          float band=.22+.19*smoothstep(-.44,-.35,nl)+.41*smoothstep(-.06,.03,nl)+.27*smoothstep(.55,.63,nl);
          vec3 sky=mix(vec3(.58,.70,.82),vec3(1.07,1.,.88),smoothstep(-.24,.60,nl));
          vec3 enamel=paintColor*(sky*band+vec3(.12,.14,.15));
          float nv=dot(baseN,v),shine=dot(baseN,normalize(sun+v));
          enamel*=mix(.62,1.,smoothstep(.025,.14,abs(nv)));
          enamel+=vec3(.064,.096,.112)*pow(1.-clamp(nv,0.,1.),3.)+vec3(.18,.16,.12)*smoothstep(.93,.981,shine);
          lit=mix(lit,field?paintColor*2.1:enamel,factoryLight);
        }
      #endif
      #if !defined(PLAYER_PAINT) && !defined(WEAPON)
        ${hostileEdge}
        if(field){
          float rim=rimStyle==2.?pow(turn,2.4):smoothstep(.30,.95,turn);
          lit=mix(lit,lit*.7+finishRim*.55,rim*.42);
        }else if(rimStyle==1.){
          ${bossEdge}
        }else{
          float rim=rimStyle==2.?pow(turn,2.4):.86*smoothstep(.08,.88,turn*turn*turn);
          lit=mix(lit,lit*.46+finishRim,rim);
        }
      #endif
      bool farHull=rimStyle==2.;
      #ifndef WEAPON
        // Authoring uses nonzero glow for lamps, vents and sensor glass.
        // Their display color is independent of armor lighting and the hostile rim.
        #ifdef BOSS_ATLAS
          lit=mix(lit,paintColor*(1.1+atlasGlow*.45),smoothstep(.04,.45,atlasGlow));
          float lamp=step(.04,atlasGlow);
        #else
          if(pigment.a>0.)lit=paintColor*(1.1+pigment.a*.45);
          float lamp=step(.001,pigment.a);
        #endif
        if(dot(pulseColor[0]+pulseColor[1],vec3(1.))+beamStart.w>0.)
          lit+=reflectedPulse(P,baseN,v,paintColor,farHull?.20:.26)*(1.-lamp);
      #endif
      if(field)lit=placeHaze(lit,P,range,.5+.5*n.y,farHull?.86:1.);
      else{
      float fog=fogDepth(cameraPosition,P,farHull?.00106:.00195,farHull?32.:26.);
      vec3 haze=farHull?vec3(.32,.39,.47):vec3(.314,.417,.397);
      lit=mix(lit,mix(haze,seaScatter(-v),max(nightHarbor,marineLayer)),min(farHull?.96:.94,fog));
      }
      gl_FragColor=vec4(lit,1.);
      #include <colorspace_fragment>
    }`;
}

export function combatMaterial(asset,{factory=null,player=false,low=false,distant=false,bossColor,atlas=null}={}){
  const uniforms={marineLayer,nightHaze,nightHarbor,...spillUniforms,...placeUniforms,fieldSun:fieldLight.fieldSun,finish:{value:asset.finish},gantry:{value:asset.cube},plating:{value:low?null:plateSheet()},
    finishRim:{value:new T.Color()},rimStyle:{value:0}};
  uniforms.finishRim.value.setRGB(0,0,0);
  if(!player&&!factory){
    if(bossColor!==undefined){
      uniforms.finishRim.value.setHex(bossColor);
      const rim=uniforms.finishRim.value;
      if(rim.r>rim.g&&rim.r>rim.b)rim.setRGB(.88,.023,.041);
      uniforms.rimStyle.value=1;
    }else if(distant){
      uniforms.finishRim.value.setRGB(.79,.025,.032);uniforms.rimStyle.value=2;
    }else uniforms.finishRim.value.setRGB(1.14,.018,.026);
  }
  const defines={};
  if(factory){defines.WEAPON=1;uniforms.factory={value:factory};}
  if(player){
    defines.PLAYER_PAINT=1;
    for(const key of ['armorPaint','trimPaint','sensorPaint'])uniforms[key]={value:new T.Color()};
  }
  if(low)defines.LOW_FINISH=defines.PLACE_LITE=1;
  // BOSS-MECH-1: a hull dressed from a dedicated GLB hands its atlas here (hull paths only, never with a factory print).
  if(atlas&&!factory){defines.BOSS_ATLAS=1;uniforms.bossAtlas={value:atlas};}
  const material=new T.ShaderMaterial({name:factory?'sortie-weapon-finish':'sortie-armor-finish',defines,uniforms,
    vertexShader:finishVertex,fragmentShader:combatFragment(),toneMapped:false});
  return material;
}

export function preparePaintRoles(geometry,frame){
  const {tint}=geometry.attributes,roles=new Uint8Array(tint.count);
  const palette=[frame.armorColor,frame.trim,frame.sensor].map(hex=>new T.Color(hex));
  for(let i=0;i<roles.length;i++){
    const r=tint.getX(i),g=tint.getY(i),b=tint.getZ(i);
    const role=palette.findIndex(c=>Math.abs(c.r-r)+Math.abs(c.g-g)+Math.abs(c.b-b)<.00001);
    roles[i]=role+1;
  }
  geometry.setAttribute('paintRole',new T.BufferAttribute(roles,1));
}

export function updateCombatPaint(material,frame){
  const {armorPaint,trimPaint,sensorPaint}=material.uniforms;
  armorPaint.value.setHex(frame.armorColor);
  trimPaint.value.setHex(frame.trim);
  sensorPaint.value.setHex(frame.sensor);
}

export function finishPlayerRig(rig,frame,paint,weapons,asset){
  rig.root.traverse(mesh=>{
    if(!mesh.isMesh||mesh.userData.flightPlate)return;
    const {geometry}=mesh,slot=mesh.userData.ravenSlot,factory=mesh.material?.map;
    if(slot!=null&&factory){
      const model=frame.weapons[slot].part?.model;
      prepareFinishGeometry(geometry,asset.weaponAO.get(model));
      if(!weapons.has(factory))weapons.set(factory,combatMaterial(asset,{factory}));
      mesh.material=weapons.get(factory);
    }else if(geometry.hasAttribute('tint')){
      prepareFinishGeometry(geometry);preparePaintRoles(geometry,frame);
      mesh.material=paint;
    }
  });
}

export function finishCockpit(hull,asset){
  if(hull.userData.flatFinish)return;
  const source=hull.material,material=source.clone();
  material.name='sortie-cockpit-finish';
  material.toneMapped=false;
  material.uniforms={...source.uniforms,gantry:{value:asset.cube}};
  // The mech's own reflection room sharpens what the plain finish only guesses.
  material.fragmentShader=material.fragmentShader.replace('uniform sampler2D livery,illumination;',
    'uniform sampler2D livery,illumination;uniform samplerCube gantry;').replace('/*room*/',
    'seen=mix(seen,textureLod(gantry,wr,3.4-2.2*gloss).rgb*(.35+.9*dome),.55);');
  hull.userData.flatFinish=source;
  hull.material=material;
}

export function finishSkinnedMaterial(material,asset,profile='armor'){
  const before=material.onBeforeCompile,key=material.customProgramCacheKey();
  material.userData.finishTextures=[asset.finish,asset.cube];
  material.onBeforeCompile=shader=>{
    before.call(material,shader);
    Object.assign(shader.uniforms,{finish:{value:asset.finish},gantry:{value:asset.cube}});
    shader.vertexShader=`attribute float finishAO;varying vec3 Q,L;centroid varying float ambient;\n`+shader.vertexShader;
    shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>',`
      Q=position;L=normal;ambient=finishAO;
      #include <project_vertex>`);
    shader.fragmentShader=`#define RAVEN_COMBAT_FINISH\nuniform sampler2D finish;uniform samplerCube gantry;varying vec3 Q,L;centroid varying float ambient;\n`+shader.fragmentShader;
    const exposure=profile==='incinerator'?`
      lit=totalDiffuse*.92+min(lit*.07,vec3(.009));
      float steelPeak=max(lit.r,max(lit.g,lit.b));
      lit*=min(1.,.026/max(steelPeak,.001));`:profile==='shrimp'?`
      float paintPeak=max(paintColor.r,max(paintColor.g,paintColor.b));
      vec3 enamel=paintColor*(.45+.63*smoothstep(-.49,.72,face));
      lit=mix(enamel,lit,.32)*vec3(1.10,.90,.75);
      float finishPeak=max(lit.r,max(lit.g,lit.b));
      lit*=min(1.,(.071+paintPeak*1.10)/max(finishPeak,.001));`:'';
    // Metallic response only affects opaque, non-emitting paint.
    shader.fragmentShader=shader.fragmentShader.replace('vec3 outgoingLight = totalDiffuse + totalSpecular + totalEmissiveRadiance;',`
      vec3 n=inverseTransformDirection(normalize(normal),viewMatrix);
      vec3 v=inverseTransformDirection(normalize(vViewPosition),viewMatrix);
      vec3 local=normalize(L),direction=normalize(vec3(-4.,7.,1.5)),paintColor=diffuseColor.rgb;
      float painted=1.-metalnessFactor;
      vec3 absNormal=abs(local);
      float bevel=smoothstep(.12,.45,1.-max(absNormal.x,max(absNormal.y,absNormal.z)));
      ${response}
      ${finishVariation}
      ${surfaceDetail}
      ${finishLighting}
      ${finishShoulder}
      ${exposure}
      float emission=max(totalEmissiveRadiance.r,max(totalEmissiveRadiance.g,totalEmissiveRadiance.b));
      vec3 outgoingLight=mix(lit,totalDiffuse+totalSpecular,smoothstep(.005,.055,emission))+totalEmissiveRadiance;`);
  };
  material.customProgramCacheKey=()=>key+'-semireal-'+profile;
  return material;
}

async function warmCombatFinish(renderer,scene,camera,roots,asset){
  const batch=new T.Group(),indices=new Set(),vertices=new Set(),textures=new Set([asset.finish,asset.cube]);
  const variants=new Map();
  for(const root of roots)root.traverse(mesh=>{
    const material=mesh.material;
    if(!mesh.isMesh||!(material?.name?.startsWith('sortie-')||material?.userData.finishTextures))return;
    const variant=Number(!!mesh.isInstancedMesh)|Number(!!mesh.isSkinnedMesh)<<1|Number(mesh.geometry.hasAttribute('color'))<<2;
    const key=variants.get(material)??new Set();
    if(!key.has(variant)){
      key.add(variant);variants.set(material,key);batch.children.push(mesh);
    }
    if(mesh.geometry.index)indices.add(mesh.geometry.index);
    for(const attr of Object.values(mesh.geometry.attributes))vertices.add(attr);
    if(mesh.instanceMatrix)vertices.add(mesh.instanceMatrix);
    for(const [key,texture] of Object.entries(material)){
      if(key.toLowerCase().endsWith('map')&&texture?.isTexture)textures.add(texture);
    }
    for(const {value} of Object.values(material.uniforms??{}))if(value?.isTexture)textures.add(value);
    if(mesh.skeleton){
      if(!mesh.skeleton.boneTexture)mesh.skeleton.computeBoneTexture();
      textures.add(mesh.skeleton.boneTexture);
    }
  });
  for(const texture of textures){await pace();renderer.initTexture(texture);}
  await pace();
  renderer.prepareXRBuffers?.(indices,vertices);
  await pace();
  if(batch.children.length)await renderer.compileAsync(batch,camera,scene);
}

export async function prepareSortieFinish(view,frame,models,needed){
  const {renderer,traffic,scene,camera,run,stage}=view;
  const [finish,settled]=await Promise.all([
    stage.ravenLook&&combatFinishEnabled()?loadFinishAtlas():null,
    Promise.allSettled(needed)
  ]);
  if(view.stage!==stage||view.run!==run)return;
  setPlace(view.fieldBatches.field);
  traffic.finish=finish;
  await traffic.preparePilots?.(stage,renderer,!view.flightBudget&&view.quality!=='low',view.fieldBatches.field);
  await pace();
  if(view.stage!==stage||view.run!==run)return;
  if(view.flightBudget||finish||stage.squadrons)await traffic.prepareStageAsync(stage,frame,view.flightBudget);
  if(view.stage!==stage||view.run!==run)return;
  await pace();
  if(!finish)return;
  view.playerFinish??=combatMaterial(finish,{player:true});
  view.weaponFinishes??=new WeakMap();
  const roots=[view.fieldBatches.field,...(traffic.pilotWarmups??[])];
  let player;
  if(run){
    await run.frame.prepareWeaponModels?.();
    if(view.stage!==stage||view.run!==run)return;
    await pace();
    player=view.actor('player',run.frame.id);
    roots.push(player.root);
  }
  if(renderer.xr.isPresenting){
    const hull=view.cabin.userData.hull;
    finishCockpit(hull,finish);roots.push(hull);
  }
  if(run&&models.length){
    const {mountArmor}=await import('./articulated-armor.mjs');
    if(view.stage!==stage||view.run!==run)return;
    for(const [index,model] of models.entries()){
      if(settled[index].status!=='fulfilled')continue;
      const boss=model==='boss',rig=boss?view.actor('shrimp','shrimp'):player;
      if(boss){
        rig.root.visible=rig.shadow.visible=false;
        roots.push(rig.root);
      }
      await pace();
      await mountArmor(rig,boss?'shrimp':'luna',view.compactArmor(),finish);
      if(view.stage!==stage||view.run!==run)return;
    }
  }
  for(const rig of traffic.templates.values())roots.push(rig.root);
  for(const {batch} of traffic.near.values())roots.push(batch);
  for(const batch of traffic.pools.values())roots.push(batch);
  await warmCombatFinish(renderer,scene,camera,roots,finish);
}
