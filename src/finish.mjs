import * as T from 'three';
const images=new Map();
function tile(name){
 if(!images.has(name)){const tex=new T.TextureLoader().load('./assets/art/'+name+'.webp');tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.anisotropy=2;images.set(name,tex);}
 return images.get(name);
}
export function metalSurface(mat,ground=false){
 const texture=tile(ground?'deck-plates':'server-panel');mat.roughness=ground?.52:.65;mat.metalness=ground?.33:.28;
 mat.onBeforeCompile=s=>{
   s.uniforms.yardPlate={value:texture};s.vertexShader='varying vec3 yardPosition; varying vec3 yardNormal;\n'+s.vertexShader;
   s.vertexShader=s.vertexShader.replace('#include <project_vertex>',`vec4 yardP=vec4(transformed,1.);
      vec3 yardN=objectNormal;
      #ifdef USE_INSTANCING
      yardP=instanceMatrix*yardP; yardN=mat3(instanceMatrix)*yardN;
      #endif
      yardPosition=(modelMatrix*yardP).xyz;yardNormal=normalize(mat3(modelMatrix)*yardN);
      #include <project_vertex>`);
   s.fragmentShader='uniform sampler2D yardPlate; varying vec3 yardPosition; varying vec3 yardNormal;\n'+s.fragmentShader;
   const detail=ground?`vec2 plateUV=yardPosition.xz*.060;float grime=dot(texture2D(yardPlate,plateUV).rgb,vec3(.29,.53,.18));
     vec2 linePos=abs(fract(yardPosition.xz/vec2(7.6,10.8))-.5);
     vec2 aa=max(fwidth(linePos)*1.2,vec2(.0015));vec2 edge=smoothstep(vec2(.496)-aa,vec2(.496)+aa,linePos);
     float seam=max(edge.x,edge.y)*clamp(1.-length(fwidth(plateUV))*.7,0.,1.);
     diffuseColor.rgb*=mix(.54,1.48,grime)*mix(1.,.61,seam);
     float damp=.5+.5*sin(yardPosition.z*.047+3.*sin(yardPosition.x*.031));
     diffuseColor.rgb+=vec3(.01,.018,.017)*damp;`:
     `vec3 n=abs(normalize(yardNormal));vec2 plateUV=n.y>.72?yardPosition.xz:n.x>n.z?yardPosition.zy:yardPosition.xy;
       vec3 panel=texture2D(yardPlate,plateUV*vec2(.066,.055)).rgb;
       float grime=dot(panel,vec3(.29,.53,.18));
       diffuseColor.rgb*=.72+grime*.96;diffuseColor.rgb+=panel*.024;`;
   s.fragmentShader=s.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\n'+detail);
 };
 mat.customProgramCacheKey=()=>ground?'yard-deck-2':'yard-steel-2';return mat;
}
