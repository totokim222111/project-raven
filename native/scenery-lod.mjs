import * as T from 'three';

// All views use the same world-space cells. There is no pixel-coordinate seed or frame jitter.
export const lodMask=`
  float lodNoise(vec3 world){
    vec3 p=fract(floor(world*8.)*vec3(.1031,.1030,.0973));
    p+=dot(p,p.yzx+33.33);
    return fract((p.x+p.y)*p.z);
  }
`;
export const lodWeight=(range,near,belt=30)=>1-T.MathUtils.smoothstep(range,Math.max(0,near-belt*.5),near+belt*.5);
export const sceneryFade=`
  float sceneryCoverage(float position,vec3 band){
    return smoothstep(band.x,band.x+band.z,position)*(1.-smoothstep(band.y-band.z,band.y,position));
  }
`;
export const sceneryWeight=(value,from,to,fade)=>
  T.MathUtils.smoothstep(value,from,from+fade)*(1-T.MathUtils.smoothstep(value,to-fade,to));
const duration=.45;
export function approachDetail(value,target,dt){
  return T.MathUtils.clamp(target,value-dt/duration,value+dt/duration);
}

export function sceneryRange(){
  const observer={value:0},variants=new Map(),bands=[];
  function add(root,from,to,fade=40){
    root.traverse(mesh=>{
      if(!mesh.isMesh)return;
      const source=mesh.material;
      let material=variants.get(source);
      if(!material){
        material=source.clone();
        material.alphaHash=!source.transparent;
        const compile=source.onBeforeCompile;
        material.onBeforeCompile=(shader,renderer)=>{
          compile.call(source,shader,renderer);
          shader.uniforms.sceneryStation=observer;
          shader.vertexShader='attribute vec3 sceneryBand; varying vec3 vSceneryBand;\n'+
            shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
              vSceneryBand=sceneryBand;
              #ifdef USE_ALPHAHASH
                vec4 rangePosition=vec4(transformed,1.);
                #ifdef USE_INSTANCING
                  rangePosition=instanceMatrix*rangePosition;
                #endif
                vPosition=(modelMatrix*rangePosition).xyz;
              #endif
            `);
          shader.fragmentShader='uniform float sceneryStation; varying vec3 vSceneryBand;\n'+sceneryFade+
            shader.fragmentShader.replace('#include <alphatest_fragment>',`#include <alphatest_fragment>
              diffuseColor.a*=sceneryCoverage(sceneryStation,vSceneryBand);
            `);
        };
        material.customProgramCacheKey=()=>source.customProgramCacheKey()+'-scenery-range';
        variants.set(source,material);
      }
      mesh.material=material;
      const band=new Float32Array(mesh.geometry.attributes.position.count*3);
      for(let i=0;i<band.length;i+=3){
        band[i]=from;band[i+1]=to;band[i+2]=fade;
      }
      mesh.geometry.setAttribute('sceneryBand',new T.BufferAttribute(band,3));
    });
    bands.push({root,from,to});
  }
  return {add,update(value){
    observer.value=value;
    for(const {root,from,to} of bands)root.visible=observer.value>from&&observer.value<to;
  },dispose(){
    for(const material of variants.values())material.dispose();
    variants.clear();bands.length=0;
  }};
}

export function opaqueDetail(lods,materials,point){
  const amount={value:0},clones=new Map();
  lods[0].traverse(mesh=>{
    if(!mesh.isMesh)return;
    const source=mesh.material;
    let copy=clones.get(source);
    if(!copy){
      copy=source.clone();
      copy.polygonOffset=true;copy.polygonOffsetFactor=-1;copy.polygonOffsetUnits=-1;
      const compile=source.onBeforeCompile;
      copy.onBeforeCompile=(shader,renderer)=>{
        compile.call(source,shader,renderer);
        shader.uniforms.detailCoverage=amount;
        shader.fragmentShader=lodMask+'uniform float detailCoverage;\n'+
          shader.fragmentShader.replace('#include <opaque_fragment>',
            'if(detailCoverage<1. && lodNoise('+point+')>=detailCoverage)discard;\n#include <opaque_fragment>');
      };
      copy.customProgramCacheKey=()=>source.customProgramCacheKey()+'-progressive-detail';
      clones.set(source,copy);materials.add(copy);
    }
    mesh.material=copy;
  });
  return {amount,set(weight){
    amount.value=weight;
    lods[0].visible=weight>0;
    lods[1].visible=weight<1;
  }};
}
